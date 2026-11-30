"""Keeps the latest state of every instance in memory and serves history."""

from __future__ import annotations

import asyncio
import logging
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from .config import Config, Instance
from .dashboard import (
    OFFLINE_STATES, InstanceState, activity_item, activity_state, build_dashboard, humidity_of, last_real_change,
    resolve_panels, shown_error,
)
from .demo import DemoClient
from .ha import HAClient, Series, describe_error, parse_time
from .lights import light_entities
from .people import watched as watched_people
from .screen import ScreenSwitch
from .services import entities_of, fetch_agenda, fetch_todos
from .weather import days_from_daily, days_from_hourly, supports_daily, weather_entity

log = logging.getLogger("homeframe")

HISTORY_POINTS = 240
# Beyond this the recorder has usually purged raw history; use hourly statistics instead.
RAW_HISTORY_HOURS = 240
FORECAST_TTL = 30 * 60
FORECAST_RETRY = 5 * 60
REGISTRY_TTL = 30 * 60
REGISTRY_RETRY = 5 * 60
# How far back to ask for door/motion events; Home Assistant returns what it still has.
EVENT_DAYS = 30
EVENT_LIMIT = 100
# A change younger than this may not be in the recorder's history yet.
CHANGE_SETTLE = 30
AGENDA_TTL = 5 * 60
TODO_TTL = 5 * 60
SERVICE_RETRY = 60
# Reconnecting the push connection: quickly at first, then backing off.
PUSH_RETRY = 5
PUSH_RETRY_MAX = 60


class Hub:
    def __init__(self, config: Config):
        self.config = config
        client_type = DemoClient if config.demo else HAClient
        self._clients = {i.id: client_type(i) for i in config.instances}
        self._live = {i.id: InstanceState() for i in config.instances}
        self._tasks: list[asyncio.Task] = []
        # Never switch the real screen off for synthetic data.
        self.screen = ScreenSwitch(config.screen) if config.screen and not config.demo else None
        self._switching: set[asyncio.Task] = set()
        # One event per open browser stream, set when something worth an
        # immediate refresh has changed.
        self._watchers: set[asyncio.Event] = set()
        self.closing = False
        self._history_cache: dict[int, tuple[float, dict, dict]] = {}
        self._history_locks: defaultdict[int, asyncio.Lock] = defaultdict(asyncio.Lock)
        # Last good answer of each service; None until it has answered once, or
        # when there is nothing to ask (no calendar or to-do list entities).
        self.agenda: list[dict] | None = None
        self.todos: list[dict] | None = None
        self._agenda_key: tuple | None = None
        self._agenda_at: float = 0
        self._todos_key: tuple | None = None
        self._todos_at: float = 0
        self._refresh_lock = asyncio.Lock()
        self._refreshed_at: float = 0

    async def start(self) -> None:
        if self.config.shared:
            return  # refreshed by the requests themselves, see refresh()
        self._tasks = [asyncio.create_task(self._poll(i)) for i in self.config.instances]
        # Polling stays as the safety net; pushed changes make doors and motion immediate.
        self._tasks += [
            asyncio.create_task(self._listen(i)) for i in self.config.instances
            if hasattr(self._clients[i.id], "listen")
        ]

    async def stop(self) -> None:
        self.closing = True
        self._notify()  # lets the open browser streams finish
        for task in self._tasks:
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        await asyncio.gather(*(c.close() for c in self._clients.values()))

    async def refresh(self) -> None:
        """Bring a shared dashboard up to date, at most once per poll interval.

        It runs nothing in the background: a host that bills by request, such
        as Cloud Run, may freeze the process between requests. Requests that
        come in meanwhile wait for the same answer.
        """
        if not self.config.shared:
            return
        async with self._refresh_lock:
            if time.time() - self._refreshed_at < self.config.poll_interval:
                return
            await asyncio.gather(*(self._update(i) for i in self.config.instances))
            self._refreshed_at = time.time()

    async def _poll(self, instance: Instance) -> None:
        while True:
            await self._update(instance)
            await asyncio.sleep(self.config.poll_interval)

    async def _update(self, instance: Instance) -> None:
        live = self._live[instance.id]
        try:
            states = await self._clients[instance.id].states()
            live.states = merge_states(live.states, states)
            if live.error or not live.last_ok:
                log.info("%s: connected, %d entities", instance.name, len(states))
            live.last_ok = time.time()
            live.error = None
        except Exception as error:  # keep polling whatever goes wrong
            message = describe_error(error, instance)
            if message != live.error:
                log.warning("%s: %s", instance.name, message)
            live.error = message
            return
        await self._follow_screen(instance)
        await self._refresh_activity_times(instance)
        await self._refresh_time_zone(instance)
        await self._refresh_devices(instance)
        await self._refresh_rooms(instance)
        await self._refresh_forecast(instance)
        await self._refresh_agenda(instance)
        await self._refresh_todos(instance)

    async def _listen(self, instance: Instance) -> None:
        """Keep a push connection to the instance open and apply what it reports."""
        live = self._live[instance.id]
        delay = PUSH_RETRY

        def ready() -> None:
            nonlocal delay
            delay = PUSH_RETRY
            live.push = True
            log.info("%s: live updates connected", instance.name)

        while True:
            try:
                await self._clients[instance.id].listen(lambda e, s: self._apply(instance, e, s), ready)
                reason = "connection closed"
            except Exception as error:  # keep trying whatever goes wrong
                reason = describe_error(error, instance)
            if live.push:
                log.warning("%s: live updates lost (%s), falling back to polling", instance.name, reason)
            live.push = False
            await asyncio.sleep(delay)
            delay = min(PUSH_RETRY_MAX, delay * 2)

    def _apply(self, instance: Instance, entity_id: str, state: dict | None) -> None:
        """Take over one pushed state change."""
        live = self._live[instance.id]
        if not live.last_ok:
            return  # nothing to update yet; the first poll brings everything
        previous = live.states.get(entity_id)
        if state is None:
            live.states.pop(entity_id, None)
        else:
            live.states[entity_id] = state
        if self.screen and (instance.id, entity_id) == (self.screen.setting.instance, self.screen.setting.entity):
            task = asyncio.create_task(self.screen.follow(state))
            self._switching.add(task)
            task.add_done_callback(self._switching.discard)
        # Doors, motion, lights and where people are is what one watches
        # happen; everything else is fine with the browser's own refresh.
        watched = (
            any(item.entity == entity_id for item in instance.activity or [])
            or entity_id in watched_people(self.config, instance.id)
            or entity_id in light_entities(instance, {entity_id: state or {}})
        )
        if watched and (previous or {}).get("state") != (state or {}).get("state"):
            self._notify()

    def _notify(self) -> None:
        for watcher in self._watchers:
            watcher.set()

    def watch(self) -> asyncio.Event:
        """An event that is set whenever a browser should refresh right away."""
        watcher = asyncio.Event()
        self._watchers.add(watcher)
        return watcher

    def unwatch(self, watcher: asyncio.Event) -> None:
        self._watchers.discard(watcher)

    @property
    def time_zone(self) -> str | None:
        """The zone the frame tells time in."""
        return self.config.frame.time_zone or self._live[self.config.home.id].time_zone

    def live(self, instance_id: str) -> InstanceState:
        return self._live[instance_id]

    async def _follow_screen(self, instance: Instance) -> None:
        """Catch up on the screen entity after a restart or a lost push connection."""
        if self.screen and self.screen.setting.instance == instance.id:
            await self.screen.follow(self._live[instance.id].states.get(self.screen.setting.entity))

    async def _refresh_activity_times(self, instance: Instance) -> None:
        """Look up when each door and motion sensor really last changed, once
        per change: after a restart, Home Assistant reports its restart time."""
        live = self._live[instance.id]
        now = time.time()
        if now < live.changed_retry:
            return
        due = []
        for item in instance.activity or []:
            state = live.states.get(item.entity) or {}
            stamp = state.get("last_changed")
            changed = parse_time(stamp)
            if changed is None or state.get("state") in OFFLINE_STATES:
                continue
            if (live.changed.get(item.entity) or (None,))[0] == stamp or now - changed < CHANGE_SETTLE:
                continue
            due.append((item.entity, stamp, changed))
        if not due:
            return

        end = datetime.now(timezone.utc)
        client = self._clients[instance.id]
        results = await asyncio.gather(
            *(client.state_changes(entity, end - timedelta(days=EVENT_DAYS), end) for entity, _, _ in due),
            return_exceptions=True,
        )
        for (entity, stamp, changed), result in zip(due, results):
            if isinstance(result, Exception):
                live.changed_retry = now + REGISTRY_RETRY
                continue
            # What we knew before goes first: Home Assistant only keeps about ten
            # days of history, and a door can stay shut for longer than that.
            known = live.changed.get(entity)
            if known:
                result = [(known[1], known[2])] + [change for change in result if change[0] > known[1]]
            since = last_real_change(result)
            # Without history (purged, or not recorded) Home Assistant's own time stands.
            since = min(since, changed) if since else changed
            live.changed[entity] = (stamp, since, activity_state(live.states[entity].get("state")))

    async def _refresh_time_zone(self, instance: Instance) -> None:
        live = self._live[instance.id]
        if live.time_zone is not None:
            return
        try:
            live.time_zone = await self._clients[instance.id].time_zone()
        except Exception as error:  # asked again on the next poll
            log.warning("%s: reading the time zone failed: %s", instance.name, describe_error(error, instance))

    async def _refresh_agenda(self, instance: Instance) -> None:
        calendar = self.config.calendar
        if instance.id != (calendar.instance or self.config.home.id):
            return
        states = self._live[instance.id].states
        entities = entities_of(calendar.entities, states, "calendar.")
        if not entities:
            self.agenda = None
            return
        # A calendar entity changes state when an event starts or ends.
        key = tuple((e, (states.get(e) or {}).get("last_changed")) for e in entities)
        if key == self._agenda_key and time.time() - self._agenda_at < AGENDA_TTL:
            return
        try:
            self.agenda = await fetch_agenda(self._clients[instance.id], entities, calendar, self.time_zone)
            self._agenda_at = time.time()
        except Exception as error:  # keep showing the last good agenda
            log.warning("%s: reading the calendar failed: %s", instance.name, describe_error(error, instance))
            self._agenda_at = time.time() - AGENDA_TTL + SERVICE_RETRY
        self._agenda_key = key

    async def _refresh_todos(self, instance: Instance) -> None:
        todo = self.config.todo
        if instance.id != (todo.instance or self.config.home.id):
            return
        states = self._live[instance.id].states
        entities = entities_of(todo.entities, states, "todo.")
        if not entities:
            self.todos = None
            return
        # A to-do entity's state is its number of open items, so adding or
        # ticking one off shows up on the next poll rather than after the TTL.
        key = tuple((e, (states.get(e) or {}).get("state")) for e in entities)
        if key == self._todos_key and time.time() - self._todos_at < TODO_TTL:
            return
        try:
            self.todos = await fetch_todos(self._clients[instance.id], entities, todo)
            self._todos_at = time.time()
        except Exception as error:  # keep showing the last good list
            log.warning("%s: reading the to-do list failed: %s", instance.name, describe_error(error, instance))
            self._todos_at = time.time() - TODO_TTL + SERVICE_RETRY
        self._todos_key = key

    async def _refresh_devices(self, instance: Instance) -> None:
        live = self._live[instance.id]
        if time.time() - live.devices_at < REGISTRY_TTL:
            return
        try:
            live.devices = await self._clients[instance.id].entity_devices()
            live.devices_at = time.time()
        except Exception as error:  # without it entities are simply not grouped by device
            log.warning("%s: reading the device list failed: %s", instance.name, describe_error(error, instance))
            live.devices_at = time.time() - REGISTRY_TTL + REGISTRY_RETRY

    async def _refresh_rooms(self, instance: Instance) -> None:
        """Rooms and floors, which only the lights are sorted by."""
        live = self._live[instance.id]
        if instance.lights is None or time.time() - live.rooms_at < REGISTRY_TTL:
            return
        try:
            live.rooms = await self._clients[instance.id].entity_rooms()
            live.rooms_at = time.time()
        except Exception as error:  # without it the lights are listed without rooms
            log.warning("%s: reading rooms and floors failed: %s", instance.name, describe_error(error, instance))
            live.rooms_at = time.time() - REGISTRY_TTL + REGISTRY_RETRY

    async def _refresh_forecast(self, instance: Instance) -> None:
        live = self._live[instance.id]
        entity = weather_entity(instance, live.states)
        if not entity:
            return
        if entity == live.forecast_entity and time.time() - live.forecast_at < FORECAST_TTL:
            return
        client = self._clients[instance.id]
        try:
            if live.time_zone is None:
                live.time_zone = await client.time_zone()
            days = days_from_daily(await client.forecast(entity, "daily")) if supports_daily(live.states[entity]) else []
            if not days:
                days = days_from_hourly(await client.forecast(entity, "hourly"), live.time_zone)
            live.forecast = days
            live.forecast_at = time.time()
        except Exception as error:  # the forecast is optional, never take the instance down with it
            log.warning("%s: forecast for %s failed: %s", instance.name, entity, describe_error(error, instance))
            live.forecast_at = time.time() - FORECAST_TTL + FORECAST_RETRY
        live.forecast_entity = entity

    def dashboard(self) -> dict:
        return build_dashboard(self.config, self._live)

    async def events(self, instance_id: str, entity_id: str) -> dict | None:
        """Recent state changes of a door or motion sensor, newest first."""
        instance = next((i for i in self.config.instances if i.id == instance_id), None)
        live = self._live.get(instance_id)
        item = activity_item(instance, live, entity_id) if instance else None
        if not item:
            return None  # only sensors that are on the dashboard can be queried

        client = self._clients[instance_id]
        end = datetime.now(timezone.utc)
        error = None
        try:
            changes = await client.state_changes(entity_id, end - timedelta(days=EVENT_DAYS), end)
            if live.time_zone is None:
                live.time_zone = await client.time_zone()
        except Exception as failure:
            changes, error = [], describe_error(failure, instance)

        # Covers move through "opening" and "closing"; as events those are one "open".
        states = [(when, activity_state(state)) for when, state in changes]
        changes = [change for index, change in enumerate(states) if index == 0 or states[index - 1][1] != change[1]]

        # The current state is known even when its change is older than the recorded history.
        raw = activity_state((live.states.get(entity_id) or {}).get("state"))
        if raw and item["since"] and (not changes or changes[-1][1] != raw):
            changes.append((item["since"], raw))

        events = []
        for index, (when, state) in enumerate(changes):
            previous = changes[index - 1] if index else None
            events.append({
                "time": when,
                "state": state,
                # how long the door was open / the motion lasted before this change
                "after": when - previous[0] if previous and previous[1] == "on" and state == "off" else None,
            })
        return {
            "entity": entity_id,
            "name": item["name"],
            "kind": item["kind"],
            "instance": instance.name,
            "time_zone": live.time_zone,
            "events": events[::-1][:EVENT_LIMIT],
            "error": error,
        }

    async def history(self, hours: int) -> dict:
        ttl = 60 if hours <= 24 else 300
        async with self._history_locks[hours]:
            wanted = self._displayed_entities()
            cached = self._history_cache.get(hours)
            # Auto-discovered panels fill in after startup, so the cache is
            # only good for the set of sensors it was fetched for.
            if cached and cached[1] == wanted and time.time() - cached[0] < ttl:
                return cached[2]
            payload = await self._fetch_history(hours, wanted)
            # Don't pin a failed fetch for the whole TTL.
            if not payload["errors"]:
                self._history_cache[hours] = (time.time(), wanted, payload)
            return payload

    def _displayed_entities(self) -> dict[str, list[str]]:
        wanted: dict[str, list[str]] = {}
        for _key, panel in resolve_panels(self.config, self._live):
            entities = wanted.setdefault(panel.instance, [])
            for sensor in panel.sensors:
                # The humidity that goes with a sensor is charted next to it.
                for entity in (sensor.entity, humidity_of(sensor, self._live[panel.instance])):
                    if entity and entity not in entities:
                        entities.append(entity)
        return wanted

    async def _fetch_history(self, hours: int, wanted: dict[str, list[str]]) -> dict:
        end = datetime.now(timezone.utc)
        start = end - timedelta(hours=hours)

        instance_ids = list(wanted)
        results = await asyncio.gather(
            *(
                self._clients[i].history(wanted[i], start, end) if hours <= RAW_HISTORY_HOURS
                else self._clients[i].statistics(wanted[i], start, end)
                for i in instance_ids
            ),
            return_exceptions=True,
        )

        series: dict[str, list] = {}
        errors: dict[str, str] = {}
        for instance_id, result in zip(instance_ids, results):
            if isinstance(result, Exception):
                errors[instance_id] = shown_error(self.config, describe_error(result, self.config.instance(instance_id)))
                continue
            for entity_id, points in result.items():
                series[f"{instance_id}:{entity_id}"] = downsample(points, start.timestamp(), end.timestamp())

        return {
            "hours": hours,
            "start": int(start.timestamp() * 1000),
            "end": int(end.timestamp() * 1000),
            "series": series,
            "errors": errors,
        }


def merge_states(held: dict[str, dict], polled: list[dict]) -> dict[str, dict]:
    """The polled states, except where a pushed change is newer than the poll.

    A poll takes a moment, and a change pushed meanwhile must not be undone
    by the older answer.
    """
    merged = {}
    for state in polled:
        entity_id = state["entity_id"]
        ours = held.get(entity_id)
        newer = (
            ours is not None
            and ours.get("last_updated") != state.get("last_updated")
            and (parse_time(ours.get("last_updated")) or 0) > (parse_time(state.get("last_updated")) or 0)
        )
        merged[entity_id] = ours if newer else state
    return merged


def downsample(points: Series, start: float, end: float, buckets: int = HISTORY_POINTS) -> list[list]:
    """Average readings into at most `buckets` evenly spaced [ms, value] points.

    A bucket holding only unusable readings becomes [ms, null] so the chart
    shows a gap; buckets without any reading are skipped, because Home
    Assistant only records changes and the last value still holds.
    """
    width = (end - start) / buckets
    sums = [0.0] * buckets
    counts = [0] * buckets
    gaps = [False] * buckets
    last: float | None = None
    for when, value in points:
        index = min(buckets - 1, max(0, int((when - start) / width)))
        if value is None:
            gaps[index] = True
        else:
            sums[index] += value
            counts[index] += 1
        last = value

    out: list[list] = []
    for index in range(buckets):
        when = int((start + (index + 0.5) * width) * 1000)
        if counts[index]:
            out.append([when, round(sums[index] / counts[index], 2)])
        elif gaps[index]:
            out.append([when, None])
    # Carry the last reading to the right edge so slow sensors don't end early.
    if last is not None and out:
        out.append([int(end * 1000), out[-1][1] if out[-1][1] is not None else round(last, 2)])
    return out
