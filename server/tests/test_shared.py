import asyncio

from fastapi.testclient import TestClient

from homeframe.app import KEY_COOKIE, create_app
from homeframe.config import Shared, load_config, share
from homeframe.dashboard import InstanceState, build_dashboard, private_entities
from homeframe.demo import DemoClient, demo_config
from homeframe.hub import Hub

CONFIG = """
instances:
  - id: home
    name: Home
    url: https://ha.example.com
    token: secret
    activity: [binary_sensor.front_door]
people: [person.alex]
services:
  calendar: {entities: [calendar.family]}
shared:
  key: open-sesame
"""


def test_a_shared_config_leaves_out_people_doors_and_the_calendar(tmp_path):
    path = tmp_path / "config.yaml"
    path.write_text(CONFIG)
    config = load_config(path)

    assert config.shared == Shared(key="open-sesame")
    assert config.people == [] and config.instances[0].activity is None
    assert config.calendar.entities == [] and config.todo.entities == []

    path.write_text(CONFIG.replace("shared:\n  key: open-sesame\n", ""))
    assert load_config(path).shared is None


def entity(entity_id, device_class=None):
    return {"entity_id": entity_id, "state": "on", "attributes": {"device_class": device_class} if device_class else {}}


def test_batteries_of_sensors_that_see_people_are_private():
    states = [
        entity("binary_sensor.hall_motion", "motion"), entity("sensor.hall_motion_battery", "battery"),
        entity("binary_sensor.back_door", "door"), entity("sensor.back_door_battery", "battery"),
        entity("device_tracker.alex_phone"), entity("sensor.alex_phone_battery", "battery"),
        entity("sensor.attic_temperature", "temperature"), entity("sensor.attic_battery", "battery"),
        entity("sensor.template_battery", "battery"),
    ]
    live = InstanceState(states={s["entity_id"]: s for s in states}, last_ok=1.0)
    live.devices = {
        "binary_sensor.hall_motion": "hall", "sensor.hall_motion_battery": "hall",
        "binary_sensor.back_door": "door", "sensor.back_door_battery": "door",
        "device_tracker.alex_phone": "phone", "sensor.alex_phone_battery": "phone",
        "sensor.attic_temperature": "attic", "sensor.attic_battery": "attic",
    }
    private = private_entities(live)

    assert [s["entity_id"] for s in states if s["entity_id"].endswith("_battery") and not private(s["entity_id"])] == [
        "sensor.attic_battery",  # the one of no known device is left out too
    ]


def test_a_shared_dashboard_lists_no_door_batteries_and_does_not_say_where_home_assistant_is():
    config = share(demo_config())
    home = config.instance("home")
    client = DemoClient(home)
    live = {i.id: InstanceState() for i in config.instances}

    async def fill():
        live["home"].states = {s["entity_id"]: s for s in await client.states()}
        live["home"].devices = await client.entity_devices()
    asyncio.run(fill())
    live["home"].last_ok = 1.0
    live["cabin"].error = "Cannot connect to https://ha.example.com"

    dashboard = build_dashboard(config, live)

    names = [item["name"] for item in dashboard["batteries"][0]["items"]]
    assert {"Remote", "Door lock", "Smoke alarm"} <= set(names)
    assert not {"Front door sensor", "Back door sensor", "Patio door sensor", "Hallway motion", "Basement motion"} & set(names)
    assert dashboard["people"] == [] and dashboard["activity"] == []
    shown = [dashboard["instances"][1]["error"]] + [a["detail"] for a in dashboard["attention"] if a["kind"] == "instance"]
    assert shown == ["Home Assistant is not answering"] * 2


class Counting(DemoClient):
    asked = 0

    async def states(self):
        Counting.asked += 1
        await asyncio.sleep(0.01)
        return await super().states()


def test_a_shared_dashboard_asks_home_assistant_at_most_once_per_poll_interval():
    async def run():
        hub = Hub(share(demo_config()))
        hub._clients = {i.id: Counting(i) for i in hub.config.instances}
        await hub.start()
        assert hub._tasks == []  # nothing in the background

        await asyncio.gather(hub.refresh(), hub.refresh(), hub.refresh())
        await hub.refresh()
        assert Counting.asked == 2  # once for each instance
        assert hub.live("home").status == "online"

        hub._refreshed_at -= hub.config.poll_interval
        await hub.refresh()
        assert Counting.asked == 4

    asyncio.run(run())


def test_a_shared_dashboard_answers_only_what_the_page_needs_and_only_with_its_key():
    config = share(demo_config(), Shared(key="open-sesame"))
    with TestClient(create_app(config, 8080)) as client:
        # The page is as public as the repository; the house is not.
        for path in ("/", "/app.js", "/style.css", "/healthz"):
            assert client.get(path).status_code == 200, path
        assert client.get("/api/dashboard").status_code == 403
        assert client.get("/api/history?hours=24").status_code == 403
        # A key in the address would end up in request logs: it counts for nothing.
        assert client.get("/api/dashboard?key=open-sesame").status_code == 403

        assert client.post("/api/key", json={"key": "wrong"}).status_code == 403
        assert client.post("/api/key", json=["open-sesame"]).status_code == 403
        assert client.post("/api/key", content=b"open-sesame").status_code == 403
        assert KEY_COOKIE not in client.cookies

        assert client.post("/api/key", json={"key": "open-sesame"}).status_code == 204
        assert client.cookies.get(KEY_COOKIE) == "open-sesame"
        dashboard = client.get("/api/dashboard").json()
        assert dashboard["shared"] and dashboard["version"]
        assert client.get("/api/history?hours=24").status_code == 200
        for path in ("/api/stream", "/api/frame", "/frame.bin", "/preview.png", "/images", "/openapi.json",
                     "/api/events?instance=home&entity=binary_sensor.front_door"):
            assert client.get(path).status_code == 404, path
