import { fromServer, locale, number, t, translatePage } from './i18n.js';

const POLL_MS = 5000;
const HISTORY_REFRESH_MS = 120000;
const RANGES = [
  { hours: 6, label: t('6H') },
  { hours: 24, label: t('24H') },
  { hours: 168, label: t('7D') },
  { hours: 720, label: t('30D') },
];
// The sensor overlay looks further back; six hours is too short to be worth a button there.
const DETAIL_RANGES = RANGES.filter((range) => range.hours >= 24);
const STATUS_LABEL = { ok: t('Nominal'), low: t('Low'), critical: t('Critical'), offline: t('Offline'), nodata: t('No data') };
const KIND_LABEL = { offline: t('Offline'), battery: t('Battery'), temperature: t('Temperature'), instance: t('Instance down') };
const ICONS = {
  offline: '<path d="M2 8.8a15 15 0 0 1 20 0"/><path d="M5 12.5a10.5 10.5 0 0 1 14 0"/><path d="M8.5 16a6 6 0 0 1 7 0"/><path d="M12 19.5h.01"/><path d="M3 3l18 18"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 10.5v3"/><path d="M5.5 10.5v3"/>',
  temperature: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 11v6"/>',
  instance: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  clear: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
};

// Home Assistant weather conditions → icon + label.
const CLOUD = 'M7 18.5a4 4 0 0 1-.6-7.95 5.5 5.5 0 0 1 10.7-.95A4.5 4.5 0 0 1 17 18.5z';
const CLOUD_HIGH = 'M7 15a3.5 3.5 0 0 1-.5-6.96 5 5 0 0 1 9.7-.84A4 4 0 0 1 16.5 15z';
const RAYS = '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
const WEATHER_ICONS = {
  sunny: `<circle cx="12" cy="12" r="4"/>${RAYS}`,
  'clear-night': '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  partlycloudy: '<circle cx="8" cy="8" r="3"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path class="occlude" d="M9 20a3.5 3.5 0 0 1-.5-6.96 5 5 0 0 1 9.7-.84A4 4 0 0 1 18.5 20z"/>',
  cloudy: `<path d="${CLOUD}"/>`,
  fog: `<path d="${CLOUD_HIGH}"/><path d="M5 18.5h14M7.5 21.5h9"/>`,
  rainy: `<path d="${CLOUD_HIGH}"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>`,
  pouring: `<path d="${CLOUD_HIGH}"/><path d="M8.5 17.5l-1.6 4.5M12.5 17.5l-1.6 4.5M16.5 17.5l-1.6 4.5"/>`,
  snowy: `<path d="${CLOUD_HIGH}"/><path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01"/>`,
  'snowy-rainy': `<path d="${CLOUD_HIGH}"/><path d="M8.5 18l-1 2.5M12 19.5h.01M16.5 18l-1 2.5"/>`,
  hail: `<path d="${CLOUD_HIGH}"/><path d="M8 19h.01M12 21h.01M16 19h.01"/>`,
  lightning: `<path d="${CLOUD_HIGH}"/><path d="M12.5 16.5l-2.5 3.2h3l-2 3"/>`,
  'lightning-rainy': `<path d="${CLOUD_HIGH}"/><path d="M12.5 16.5l-2.5 3.2h3l-2 3M7.5 18l-1 2.5M17.5 18l-1 2.5"/>`,
  windy: '<path d="M3 9h10a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>',
  exceptional: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
};
WEATHER_ICONS['windy-variant'] = WEATHER_ICONS.windy;
const WEATHER_LABEL = {
  sunny: t('Sunny'), 'clear-night': t('Clear night'), partlycloudy: t('Partly cloudy'), cloudy: t('Cloudy'), fog: t('Fog'),
  rainy: t('Rain'), pouring: t('Heavy rain'), snowy: t('Snow'), 'snowy-rainy': t('Sleet'), hail: t('Hail'),
  lightning: t('Thunderstorm'), 'lightning-rainy': t('Thunderstorm with rain'), windy: t('Windy'), 'windy-variant': t('Windy'),
  exceptional: t('Exceptional conditions'),
};

const GAUGE = { cx: 100, cy: 96, r: 76, from: 135, sweep: 270 };
const CHART = { height: 210, left: 40, right: 14, top: 14, bottom: 26 };

const state = {
  dash: null,
  history: null,
  hours: loadHours(),
  showCharts: loadFlag('show-charts'),
  structure: null,  // signature of the panel layout currently in the DOM
  attention: null,  // signature of the attention list currently in the DOM
  instances: null,
  weather: null,
  batteries: null,
  power: null,
  lights: null,
  people: null,
  stream: false,
  version: null,  // the server's, to reload when it changes
  locked: false,  // a shared dashboard opened without its key
  activity: null,
  detail: null,     // sensor overlay: { key, hours, history }
  receivedAt: Date.now(),  // last answer from the dashboard server (page load until there is one)
  unreachable: false,      // the latest request to the dashboard server failed
};

const $ = (selector, root = document) => root.querySelector(selector);
const tooltip = $('#tooltip');

// The layout is designed for a 1920px-wide viewport. Larger displays (a 4K
// screen at native resolution) get that same layout magnified, so everything
// stays on one screen and readable from a distance.
const DESIGN_WIDTH = 1920;
let scale = 1;

function applyScale() {
  scale = window.innerWidth >= 2400 ? window.innerWidth / DESIGN_WIDTH : 1;
  document.body.style.zoom = scale;
  document.documentElement.style.setProperty('--viewport-height', `${window.innerHeight / scale}px`);
  fitSide();
}

// The side column starts below the top bar (and the banner, when there is
// one); it may only be as tall as what is left of the screen from there.
function fitSide() {
  document.documentElement.style.setProperty('--side-top', `${document.querySelector('.side').offsetTop}px`);
}

// ── DOM helpers ──────────────────────────────────────────────

function setAttrs(node, attrs) {
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  setAttrs(node, attrs);
  node.append(...children.filter((c) => c != null));
  return node;
}

function s(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  setAttrs(node, attrs);
  node.append(...children.filter((c) => c != null));
  return node;
}

function strokeIcon(markup, strokeWidth) {
  const node = s('svg', {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': strokeWidth, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  });
  node.innerHTML = markup;
  return node;
}

const icon = (name) => strokeIcon(ICONS[name] || ICONS.offline, 1.8);
const weatherIcon = (condition) => strokeIcon(WEATHER_ICONS[condition] || WEATHER_ICONS.cloudy, 1.4);

// ── Formatting ───────────────────────────────────────────────

const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
const dateFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

// The same two formats for a place in another time zone than the browser's.
const zoneFormats = new Map();
function formatsIn(zone) {
  if (!zone) return { time: timeFormat, day: dayFormat };
  if (!zoneFormats.has(zone)) {
    zoneFormats.set(zone, {
      time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone }),
      day: new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone }),
    });
  }
  return zoneFormats.get(zone);
}

// Minutes into the day it is at `when` in a time zone.
function minutesIn(zone, when) {
  const [hours, minutes] = formatsIn(zone).time.format(when).split(':').map(Number);
  return (hours % 24) * 60 + minutes;
}

const num = (value, digits = 1) => (value == null ? '—' : number(value, digits));
const withUnit = (value, unit) => (value == null ? '—' : `${num(value)}${unit ? ' ' + unit : ''}`);
const clamp01 = (value) => Math.min(1, Math.max(0, value));

// "12 min", "3 h 05 min", "4 days"; nothing for less than a minute and a half.
// Some languages say days differently after "for" or "ago", where it is used
// unless `since` is false.
function elapsed(seconds, { since = true } = {}) {
  if (seconds < 90) return null;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('{n} min', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('{h} h {m} min', { h: hours, m: String(minutes % 60).padStart(2, '0') });
  const n = Math.floor(hours / 24);
  return since ? t('{n} days|since', { n }) : t('{n} days', { n });
}

const duration = (seconds) => { const span = elapsed(seconds); return span ? t('for {span}', { span }) : t('just now'); };
const ago = (seconds) => { const span = elapsed(seconds); return span ? t('{span} ago', { span }) : t('just now'); };

function loadHours() {
  try {
    const saved = Number(localStorage.getItem('history-hours'));
    if (RANGES.some((r) => r.hours === saved)) return saved;
  } catch { /* storage unavailable */ }
  return 24;
}

function loadFlag(name) {
  try { return localStorage.getItem(name) === '1'; } catch { return false; }
}

// ── Top bar ──────────────────────────────────────────────────

function renderRange() {
  const toggle = h('button', { type: 'button', 'aria-pressed': String(state.showCharts), onclick: toggleCharts }, t('Charts'));
  const ranges = RANGES.map((range) => h('button', {
    type: 'button',
    'aria-pressed': String(range.hours === state.hours),
    onclick: () => setHours(range.hours),
  }, range.label));
  $('#range').replaceChildren(...ranges, toggle);
}

function toggleCharts() {
  state.showCharts = !state.showCharts;
  try { localStorage.setItem('show-charts', state.showCharts ? '1' : '0'); } catch { /* storage unavailable */ }
  document.body.classList.toggle('charts', state.showCharts);
  renderRange();
  tooltip.hidden = true;
  renderHistory();
}

function setHours(hours) {
  if (hours === state.hours) return;
  state.hours = hours;
  try { localStorage.setItem('history-hours', hours); } catch { /* storage unavailable */ }
  renderRange();
  // Keep the old curves on screen, dimmed, until the new range arrives.
  document.querySelectorAll('.chart').forEach((chart) => chart.classList.add('loading'));
  refreshHistory();
}

// Seconds without a word from the dashboard server, and from an instance's Home Assistant.
const serverSilence = () => (Date.now() - state.receivedAt) / 1000;
const dataAge = (instance) => instance.age + serverSilence();
const staleAfter = () => state.dash?.stale_after ?? 900;
const span = (seconds) => elapsed(seconds) || t('{n} min', { n: 1 });
const forSpan = (seconds) => (seconds < 60 ? '' : t(' for {span}', { span: span(seconds) }));

function renderInstances(instances) {
  const stale = (instance) => (dataAge(instance) >= staleAfter() ? span(dataAge(instance)) : null);
  const signature = JSON.stringify([state.stream, ...instances.map((i) => [i.id, i.name, i.status, i.error, i.entities, i.push, stale(i)])]);
  if (signature === state.instances) return;
  state.instances = signature;
  // Whether changes are pushed over a connection that is up right now, or
  // only picked up by polling until it is back. A shared dashboard only polls.
  const shared = state.dash?.shared;
  const link = (live, title) => h('span', { class: 'chip-link', 'data-live': live ? 'yes' : 'no', title }, live ? t('Live') : t('Polling'));
  const screen = shared ? [] : [h('div', { class: 'chip', 'data-status': state.stream ? 'online' : 'connecting' },
    h('span', { class: 'chip-dot' }),
    h('span', { class: 'chip-name' }, t('This screen')),
    link(state.stream, state.stream
      ? t('The server pushes door and motion changes to this screen as they happen')
      : t('The push connection to the server is down; this screen is polling and reconnecting')))];
  $('#instances').replaceChildren(...instances.map((instance) => {
    const old = stale(instance);
    const sub = old ? t('No update for {span}', { span: old })
      : { online: t('{n} entities', { n: instance.entities }), error: t('Error'), connecting: t('Connecting') }[instance.status];
    const { name } = instance;
    return h('div', { class: 'chip', 'data-status': instance.status, 'data-stale': old ? '' : null, title: fromServer(instance.error) || '' },
      h('span', { class: 'chip-dot' }),
      h('span', { class: 'chip-name' }, name),
      h('span', { class: 'chip-sub' }, sub),
      instance.status === 'online' && !shared ? link(instance.push, instance.push
        ? t('{name} pushes changes to the server as they happen', { name })
        : t('The push connection to {name} is down; the server is polling and reconnecting', { name })) : null);
  }), ...screen);
}

// Updates that stopped arriving are easy to miss, since the last values stay on
// screen. Past the limit, the banner and the instance's chip start to pulse.
function renderFreshness() {
  const instances = state.dash?.instances || [];
  const old = instances.filter((instance) => dataAge(instance) >= staleAfter());
  const waiting = state.unreachable || serverSilence() >= staleAfter();
  const stale = serverSilence() >= staleAfter() || old.length > 0;
  const text = !stale
    ? (state.unreachable ? t('Dashboard server not reachable — showing the last known values') : '')
    : waiting
      ? t('No update from the dashboard server{span} — the values shown are old', { span: forSpan(serverSilence()) })
      : t('No update from {names} — the values shown are old', { names: old.map((i) => `${i.name}${forSpan(dataAge(i))}`).join(' · ') });
  const banner = $('#banner');
  banner.hidden = !text;
  banner.classList.toggle('stale', stale);
  if (banner.textContent !== text) banner.textContent = text;
  renderInstances(instances);
}

function tickClock() {
  const now = new Date();
  $('#clock-time').textContent = now.toLocaleTimeString(locale, { hour12: false });
  $('#clock-date').textContent = dateFormat.format(now);
  document.querySelectorAll('.wx-local').forEach((node) => {
    node.textContent = timeIn(node.dataset.zone, now);
  });
  document.querySelectorAll('.wx-sun').forEach((node) => {
    node.style.setProperty('--now', dayFraction(node.dataset.zone, now) * 100);
  });
}

// ── Weather ──────────────────────────────────────────────────

// Each location is shown in its own time zone, which may differ from the browser's.
const timeIn = (zone, when) => formatsIn(zone).time.format(when);

function dayLabel(time, zone) {
  const key = (when) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(when);
  if (key(new Date(time)) === key(new Date())) return t('Today');
  return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: zone }).format(new Date(time));
}

// How far through its own day a location is, 0 at midnight to 1 at the next.
const dayFraction = (zone, when) => minutesIn(zone, when) / 1440;

const clockTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

// The day from midnight to midnight: night, daylight, and a mark for now.
function sunStrip(sun, zone) {
  const style = [`--now: ${dayFraction(zone, new Date()) * 100}`];
  if (sun) style.push(`--rise: ${sun.rise / 14.4}%`, `--set: ${sun.set / 14.4}%`);
  return h('div', {
    class: 'wx-sun', 'data-zone': zone, 'data-sun': sun ? 'known' : 'unknown', style: style.join('; '),
    title: sun ? t('Sunrise {rise} · Sunset {set}', { rise: clockTime(sun.rise), set: clockTime(sun.set) }) : t('Sunrise and sunset unknown'),
  }, h('span', { class: 'wx-sun-now' }));
}

const degrees = (value) => (value == null ? '—' : `${Math.round(value)}°`);

// ── People ───────────────────────────────────────────────────

// "now", "12 min", "3 h", "2 d": when a position was last reported.
function sinceShort(seconds) {
  if (seconds < 90) return null;
  if (seconds < 3600) return t('{n} min', { n: Math.round(seconds / 60) });
  if (seconds < 86400) return t('{n} h', { n: Math.floor(seconds / 3600) });
  return t('{n} d', { n: Math.floor(seconds / 86400) });
}

function renderPeople(people) {
  const now = Date.now() / 1000;
  // The ages are relative, so they change when the data doesn't.
  const signature = JSON.stringify(people) + Math.floor(now / 30);
  if (signature === state.people) return;
  state.people = signature;
  const root = $('#people');
  root.hidden = !people.length;
  root.replaceChildren(...people.map((person) => {
    const age = person.updated == null ? null : Math.max(0, now - person.updated);
    const reported = person.updated ? new Date(person.updated * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const short = age == null ? null : sinceShort(age);
    // Places and addresses are names; only "Home", "Away" and "Unknown" are the server's words.
    const where = ['home', 'away', 'unknown'].includes(person.kind) ? fromServer(person.where) : person.where;
    return h('div', { class: 'person', 'data-kind': person.kind, title: [person.entity, reported && t('position reported {when}', { when: reported })].filter(Boolean).join(' · ') },
      h('span', { class: 'person-name' }, person.name),
      h('span', { class: 'person-where' }, where),
      h('span', { class: 'person-age' }, age == null ? '' : short ? t('{span} ago', { span: short }) : t('now')));
  }));
}

function renderWeather(locations) {
  const root = $('#weather');
  const signature = JSON.stringify(locations) + new Date().toDateString();
  if (signature === state.weather) return;
  state.weather = signature;
  root.hidden = !locations.length;
  root.replaceChildren(...locations.map((location) => {
    const zone = location.time_zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const details = [
      location.humidity != null && t('Humidity {n} %', { n: Math.round(location.humidity) }),
      location.wind_speed != null && t('Wind {n} {unit}', { n: Math.round(location.wind_speed), unit: location.wind_unit }),
    ].filter(Boolean).join(' · ');
    const days = location.days.length
      ? h('ol', { class: 'wx-days' }, ...location.days.map((day) => {
        const wet = day.precipitation > 0;
        const rain = wet ? `${num(day.precipitation, day.precipitation < 10 ? 1 : 0)} ${location.precipitation_unit}` : '';
        return h('li', { class: 'wx-day', title: [WEATHER_LABEL[day.condition] || day.condition, rain].filter(Boolean).join(' · ') },
          h('span', { class: 'day' }, dayLabel(day.time, zone), ...(wet ? [h('em', {}, rain)] : [])),
          h('span', { class: 'wx-day-row' },
            weatherIcon(day.condition),
            h('span', { class: 'high' }, degrees(day.high)),
            h('span', { class: 'low' }, degrees(day.low))));
      }))
      : h('p', { class: 'wx-empty' }, t('No forecast available'));

    return h('article', { class: `wx frame${location.stale ? ' stale' : ''}`, title: [location.entity, details].filter(Boolean).join('\n') },
      h('div', { class: 'wx-now' },
        weatherIcon(location.condition),
        h('div', {},
          h('div', { class: 'wx-head' },
            h('span', { class: 'tag' }, location.instance),
            h('span', { class: 'label wx-local', 'data-zone': zone, title: t('Local time') }, timeIn(zone, new Date()))),
          h('div', { class: 'wx-line' },
            h('span', { class: 'wx-temp' }, num(location.temperature), h('small', {}, location.unit)),
            h('span', { class: 'wx-condition' }, WEATHER_LABEL[location.condition] || location.condition || t('Unavailable'))))),
      days,
      sunStrip(location.sun, zone));
  }));
}

// ── Gauge cards ──────────────────────────────────────────────

function gaugePoint(radius, fraction) {
  const angle = ((GAUGE.from + GAUGE.sweep * fraction) * Math.PI) / 180;
  return [GAUGE.cx + radius * Math.cos(angle), GAUGE.cy + radius * Math.sin(angle)];
}

function gaugeArc() {
  const [x0, y0] = gaugePoint(GAUGE.r, 0);
  const [x1, y1] = gaugePoint(GAUGE.r, 1);
  return `M${x0} ${y0}A${GAUGE.r} ${GAUGE.r} 0 1 1 ${x1} ${y1}`;
}

function buildCard(sensor) {
  const ticks = s('g', { class: 'g-ticks' });
  for (let i = 0; i <= 30; i++) {
    const major = i % 5 === 0;
    const [x1, y1] = gaugePoint(GAUGE.r + 9, i / 30);
    const [x2, y2] = gaugePoint(GAUGE.r + (major ? 15 : 12), i / 30);
    ticks.append(s('line', { x1, y1, x2, y2, class: major ? 'major' : null }));
  }
  return h('button', { class: 'card', type: 'button', 'data-key': sensor.key, onclick: () => openDetail(sensor.key) },
    h('span', { class: 'card-head' },
      h('span', { class: 'card-name' }),
      h('span', { class: 'card-status', role: 'img' })),
    s('svg', { class: 'gauge', viewBox: '0 0 200 158', role: 'img' },
      ticks,
      s('path', { class: 'g-track', d: gaugeArc() }),
      s('path', { class: 'g-fill', d: gaugeArc(), pathLength: 100 }),
      s('g', { class: 'g-marks' }),
      s('path', { class: 'spark-area' }),
      s('path', { class: 'spark-line' }),
      s('text', { class: 'g-value', x: 100, y: 100, 'text-anchor': 'middle' }),
      s('text', { class: 'g-unit', x: 100, y: 119, 'text-anchor': 'middle' })),
    h('span', { class: 'card-extra', hidden: true }));
}

function updateCard(card, sensor) {
  const live = sensor.value != null && sensor.status !== 'offline' && sensor.status !== 'nodata';
  const span = sensor.max - sensor.min;
  const fraction = (value) => (value - sensor.min) / span;

  card.dataset.status = sensor.status;
  card.title = fromServer(sensor.note)
    || [sensor.entity, t('gauge {min}–{max} {unit}', { min: num(sensor.min, 0), max: num(sensor.max, 0), unit: sensor.unit }), card.dataset.range].filter(Boolean).join(' · ');
  $('.card-name', card).textContent = sensor.name;
  $('.gauge', card).setAttribute('aria-label', `${sensor.name}: ${withUnit(live ? sensor.value : null, sensor.unit)}, ${STATUS_LABEL[sensor.status]}`);
  $('.g-value', card).textContent = live ? num(sensor.value) : '—';
  $('.g-unit', card).textContent = sensor.unit;
  // A dot when all is well, otherwise the icon the attention list uses for it;
  // the word is still there for a pointer or a screen reader.
  const status = $('.card-status', card);
  if (status.dataset.shown !== sensor.status) {
    status.dataset.shown = sensor.status;
    status.title = STATUS_LABEL[sensor.status];
    status.setAttribute('aria-label', STATUS_LABEL[sensor.status]);
    const kind = { offline: 'offline', low: 'temperature', critical: 'temperature' }[sensor.status];
    status.replaceChildren(kind ? icon(kind) : h('i', { class: 'card-dot' }));
  }

  const extras = [];
  if (sensor.humidity) {
    const { value, unit } = sensor.humidity;
    extras.push(h('span', {}, t('Humidity'), h('b', {}, value == null ? '—' : `${Math.round(value)} ${unit}`)));
  }
  if (sensor.climate) {
    const { mode, target, preset } = sensor.climate;
    const heating = mode && mode !== 'off';
    const setting = !mode ? '—'
      : !heating ? t('Off')
      : target == null ? t(mode) : `${num(target, target % 1 ? 1 : 0)} ${sensor.unit}`;
    // While heating, the preset (comfort, eco, …) stands in for the label.
    extras.push(h('span', { class: heating ? 'active' : null }, (heating && preset && t(preset)) || t('Heating'), h('b', {}, setting)));
  }
  const extra = $('.card-extra', card);
  extra.hidden = !extras.length;
  extra.replaceChildren(...extras);

  const fill = $('.g-fill', card);
  fill.style.strokeDasharray = `${live ? clamp01(fraction(sensor.value)) * 100 : 0} 100`;
  fill.style.opacity = live ? 1 : 0;

  const marks = $('.g-marks', card);
  const target = sensor.climate?.mode && sensor.climate.mode !== 'off' ? sensor.climate.target : null;
  const signature = `${sensor.low}|${sensor.critical}|${target}|${sensor.min}|${sensor.max}`;
  if (marks.dataset.signature !== signature) {
    marks.dataset.signature = signature;
    marks.replaceChildren();
    for (const [which, value] of [['low', sensor.low], ['critical', sensor.critical], ['target', target]]) {
      const at = value == null ? -1 : fraction(value);
      if (at <= 0 || at >= 1) continue;
      const [x1, y1] = gaugePoint(GAUGE.r - 8, at);
      const [x2, y2] = gaugePoint(GAUGE.r + 8, at);
      marks.append(s('line', { x1, y1, x2, y2, class: `mark-${which}` }));
    }
  }
}

// The sparkline sits inside the gauge, in the opening at the bottom of the arc.
const SPARK = { left: 55, right: 145, top: 130, bottom: 153 };

function renderSpark(card, points, history) {
  const values = points.map((p) => p[1]).filter((v) => v != null);
  if (!values.length) {
    $('.spark-line', card).setAttribute('d', '');
    $('.spark-area', card).setAttribute('d', '');
    delete card.dataset.range;
    return;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0.3, (max - min) * 0.15);
  const x = (t) => SPARK.left + ((t - history.start) / (history.end - history.start)) * (SPARK.right - SPARK.left);
  const y = (v) => SPARK.bottom - ((v - (min - pad)) / (max - min + 2 * pad)) * (SPARK.bottom - SPARK.top);
  const { line, area } = paths(points, x, y, SPARK.bottom + 2);
  $('.spark-line', card).setAttribute('d', line);
  $('.spark-area', card).setAttribute('d', area);
  const range = RANGES.find((r) => r.hours === history.hours)?.label ?? `${history.hours}H`;
  card.dataset.range = t('{range} low {min} / high {max}', { range, min: num(min), max: num(max) });
}

// ── Panels ───────────────────────────────────────────────────

// Cards per row so that rows come out even: 12 sensors → 6 + 6, not 9 + 3.
function gaugeColumns(count) {
  const rows = Math.ceil(count / 9);
  return Math.ceil(count / rows);
}

// A configured panel's title is the config's; one the server made up for a
// house without panels is in the server's words.
const panelTitle = (panel) => (panel.key.startsWith('auto-') ? fromServer(panel.title) : panel.title);

function buildPanels(panels) {
  const root = $('#panels');
  if (!panels.length) {
    root.replaceChildren(h('p', { class: 'placeholder' }, t('No panels configured')));
    return;
  }
  root.replaceChildren(...panels.map((panel) => {
    const body = panel.sensors.length
      ? [
        h('div', { class: 'gauges', style: `--columns: ${gaugeColumns(panel.sensors.length)}` },
          ...panel.sensors.map(buildCard)),
        h('div', { class: 'chart' },
          h('div', { class: 'chart-head' },
            h('span', { class: 'label' }, t('History')),
            h('span', { class: 'legend' })),
          h('div', { class: 'chart-plot' })),
      ]
      : [h('p', { class: 'placeholder' })];
    return h('section', { class: 'panel frame', 'data-key': panel.key },
      h('header', { class: 'panel-head' },
        h('h2', {}, panelTitle(panel)),
        h('span', { class: 'tag' }, panel.instance),
        h('span', { class: 'label panel-note' })),
      ...body);
  }));
}

const sensorCount = (n) => (n === 1 ? t('{n} sensor', { n }) : t('{n} sensors', { n }));

function panelElement(key) {
  return $(`.panel[data-key="${CSS.escape(key)}"]`);
}

function cardElement(root, key) {
  return $(`.card[data-key="${CSS.escape(key)}"]`, root);
}

function updatePanels(panels) {
  for (const panel of panels) {
    const section = panelElement(panel.key);
    section.classList.toggle('stale', panel.stale);
    $('.panel-note', section).textContent = panel.stale && panel.sensors.length
      ? t('Stale — instance unreachable')
      : sensorCount(panel.sensors.length);
    if (!panel.sensors.length) {
      $('.placeholder', section).textContent = panel.stale
        ? t('Instance unreachable — see Attention')
        : t('No temperature sensors found on this instance');
      continue;
    }
    for (const sensor of panel.sensors) {
      updateCard(cardElement(section, sensor.key), sensor);
    }
  }
}

function renderHistory() {
  if (!state.dash) return;
  for (const panel of state.dash.panels) {
    const section = panelElement(panel.key);
    if (!section) continue;
    if (state.history) {
      for (const sensor of panel.sensors) {
        renderSpark(cardElement(section, sensor.key), state.history.series[sensor.key] || [], state.history);
      }
    }
    renderChart(panel);
  }
}

// ── Batteries ────────────────────────────────────────────────

function renderBatteries(panels) {
  const signature = JSON.stringify(panels);
  if (signature === state.batteries) return;
  state.batteries = signature;
  const root = $('#batteries');
  root.replaceChildren(...panels.map((panel) => {
    const flagged = panel.items.filter((item) => item.status === 'low' || item.status === 'offline').length;
    return h('section', { class: `panel frame batteries${panel.stale ? ' stale' : ''}` },
      h('header', { class: 'panel-head' },
        h('h2', {}, t('Batteries')),
        h('span', { class: 'tag' }, panel.instance),
        h('span', { class: 'label panel-note' },
          flagged ? t('{flagged} of {total} to check', { flagged, total: panel.items.length })
            : panel.items.length ? t('{n} · all good', { n: panel.items.length }) : sensorCount(0))),
      // A house can have the panel before it has the sensors.
      panel.items.length === 0 ? h('p', { class: 'battery-empty' },
        t('No battery sensors in {instance} yet. They will show up here once they are added.', { instance: panel.instance })) :
      h('ul', { class: 'battery-grid' }, ...panel.items.map((item) => {
        // Offline and a bare "low" get the icon they have in the attention list
        // rather than a word; the title still says it for a pointer or a screen reader.
        const symbol = (kind, label) => h('span', { class: 'battery-icon', role: 'img', 'aria-label': label, title: label }, icon(kind));
        const value = item.status === 'offline' ? symbol('offline', t('Offline'))
          : item.level != null ? `${Math.round(item.level)} %`
          : item.status === 'low' ? symbol('battery', t('Battery low')) : item.status === 'ok' ? t('OK') : '—';
        const width = item.status === 'offline' ? 0 : item.level ?? (item.status === 'ok' ? 100 : 0);
        return h('li', { class: 'battery', 'data-status': item.status, title: item.entity },
          h('span', { class: 'battery-name' }, item.name),
          h('span', { class: 'battery-value' }, value),
          h('span', { class: 'battery-meter' }, h('i', { style: `width:${clamp01(width / 100) * 100}%` })));
      })));
  }));
}

// ── Power ────────────────────────────────────────────────────

// "462 W", "1.03 kW": watts read as they would on the meter.
function formatWatts(watts) {
  if (watts == null) return '—';
  if (Math.abs(watts) < 1000) return `${Math.round(watts)} W`;
  return `${num(watts / 1000, watts < 10000 ? 2 : 1)} kW`;
}

function renderPower(panels) {
  const signature = JSON.stringify(panels);
  if (signature === state.power) return;
  state.power = signature;
  $('#power').replaceChildren(...panels.map((panel) => {
    const total = panel.total;
    // Each circuit's bar is its share of the house; without a total, of the largest circuit.
    const scale = total || Math.max(0, ...panel.circuits.map((c) => c.watts ?? 0)) || 1;
    return h('section', { class: `panel frame power${panel.stale ? ' stale' : ''}` },
      h('header', { class: 'panel-head' },
        h('h2', {}, t('Power')),
        h('span', { class: 'tag' }, panel.instance),
        h('span', { class: 'label panel-note' }, panel.today != null ? t('{kwh} kWh today', { kwh: num(panel.today, 1) }) : '')),
      h('div', { class: 'power-total' },
        h('span', { class: 'power-now' }, formatWatts(total)),
        h('span', { class: 'label' }, t('now'))),
      h('ul', { class: 'power-grid' }, ...panel.circuits.map((circuit) => {
        const status = circuit.status ? circuit.status.toLowerCase() : null;
        return h('li', {
          class: 'power-circuit', 'data-offline': circuit.offline ? '' : null,
          'data-active': status === 'charging' ? '' : null,
          title: [circuit.entity, circuit.status].filter(Boolean).join(' · '),
        },
          h('span', { class: 'power-name' }, circuit.name),
          h('span', { class: 'power-value' }, formatWatts(circuit.watts)),
          status ? h('span', { class: 'power-status' }, circuit.status) : null,
          h('span', { class: 'power-meter' }, h('i', { style: `width:${clamp01((circuit.watts ?? 0) / scale) * 100}%` })));
      })));
  }));
}

// ── History chart ────────────────────────────────────────────

// Line and area paths for a series, lifting the pen over gaps (null values).
function paths(points, x, y, baseline) {
  let line = '';
  let area = '';
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const body = run.map(([px, py]) => `${px.toFixed(1)} ${py.toFixed(1)}`).join('L');
    line += `M${body}`;
    area += `M${run[0][0].toFixed(1)} ${baseline}L${body}L${run.at(-1)[0].toFixed(1)} ${baseline}Z`;
    run = [];
  };
  for (const [t, v] of points) {
    if (v == null) flush();
    else run.push([x(t), y(v)]);
  }
  flush();
  return { line, area };
}

function niceStep(rough) {
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = rough / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
}

function timeTicks(start, end, maxTicks, hourOf = (when) => when.getHours()) {
  const spanHours = (end - start) / 3600e3;
  const step = [1, 2, 3, 6, 12, 24].find((hours) => spanHours / hours <= maxTicks) || 24;
  const ticks = [];
  const cursor = new Date(start);
  cursor.setMinutes(0, 0, 0);
  for (; cursor.getTime() <= end; cursor.setHours(cursor.getHours() + 1)) {
    if (cursor.getTime() >= start && hourOf(cursor) % step === 0) ticks.push(new Date(cursor));
  }
  // At most one label per day beyond that: drop days evenly if still too dense.
  const keepEvery = Math.ceil(ticks.length / maxTicks);
  return ticks.filter((_, index) => (ticks.length - 1 - index) % keepEvery === 0);
}

function nearest(points, t) {
  let best = null;
  for (const point of points) {
    if (point[1] == null) continue;
    if (!best || Math.abs(point[0] - t) < Math.abs(best[0] - t)) best = point;
  }
  return best;
}

// Value of a series at time t, read off the drawn line: interpolated between
// the neighbouring readings, and empty inside a gap.
function valueAt(points, t) {
  let before = null;
  let after = null;
  for (const point of points) {
    if (point[0] <= t) before = point;
    else { after = point; break; }
  }
  if (!before || before[1] == null) return null;
  if (!after || after[1] == null) return before[1];
  return before[1] + ((after[1] - before[1]) * (t - before[0])) / (after[0] - before[0]);
}

function renderChart(panel) {
  const section = panelElement(panel.key);
  const plot = section && $('.chart-plot', section);
  if (!plot || !state.showCharts) return;
  const unit = panel.sensors[0]?.unit;
  $('.legend', section).replaceChildren(
    h('span', {}, h('i', { class: 'swatch' }), t('One line per sensor{unit} — point at the chart to tell them apart', { unit: unit ? ` (${unit})` : '' })));
  if (state.history) $('.chart', section).classList.remove('loading');
  drawChart(plot, panel.sensors, state.history, { label: panelTitle(panel) });
}

// Draws the history of one or more sensors into `plot`. A single sensor gets
// a filled line; several get one line each, highlighted by pointing at them.
// With a `zone` the time axis is in that place's time, not the browser's; `sun`
// adds its daylight under the axis, and `other` a second row of times for the
// same moments somewhere else. `extra` is a second measurement of the same
// sensor, drawn as its own line against a scale on the right.
function drawChart(plot, sensors, history, { label, height = CHART.height, tip = tooltip, zone, place, sun, other, extra } = {}) {
  const empty = (message) => plot.replaceChildren(h('p', { class: 'chart-empty' }, message));
  if (!history) return empty(t('Loading history…'));

  const solo = sensors.length === 1;
  const seriesOf = (sensor) => history.series[sensor.key] || [];
  const allPoints = sensors.flatMap(seriesOf).filter((point) => point[1] != null);
  if (!allPoints.length) return empty(t('No history recorded for this range'));

  const width = plot.getBoundingClientRect().width / scale;
  if (!width) return;
  const formats = formatsIn(zone);
  const elsewhere = other && formatsIn(other.zone);
  const twoRows = Boolean(elsewhere) && elsewhere.time.format(history.end) !== formats.time.format(history.end);
  const rowNames = twoRows ? [place.toUpperCase(), `(${other.name.toUpperCase()})`] : [];
  const sunBand = sun && zone ? 8 : 0;
  const extraSeries = (extra && history.series[extra.key]) || [];
  const extraPoints = extraSeries.filter((point) => point[1] != null);
  const { top } = CHART;
  const right = extraPoints.length ? 46 : CHART.right;
  const left = Math.max(CHART.left, ...rowNames.map((name) => 16 + name.length * 6.1));
  const innerWidth = width - left - right;
  const baseline = height - CHART.bottom - sunBand - (twoRows ? 13 : 0);
  const timeRow = baseline + 18 + sunBand;

  let lo = Math.min(...allPoints.map((point) => point[1]));
  let hi = Math.max(...allPoints.map((point) => point[1]));
  if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const step = niceStep((hi - lo) / 4);
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;

  const x = (t) => left + ((t - history.start) / (history.end - history.start)) * innerWidth;
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (baseline - top);

  const svg = s('svg', {
    viewBox: `0 0 ${width} ${height}`, role: 'img', class: solo ? 'solo' : null, style: `height: ${height}px`,
    'aria-label': t('{label}, last {hours} hours', { label, hours: history.hours }),
  });

  for (let i = 0; i <= Math.round((hi - lo) / step); i++) {
    const value = lo + i * step;
    svg.append(
      s('line', { class: 'grid-line', x1: left, x2: width - right, y1: y(value), y2: y(value) }),
      s('text', { class: 'axis-label', x: left - 8, y: y(value) + 3.5, 'text-anchor': 'end' }, num(value, step < 1 ? 1 : 0)));
  }

  // The second scale has its own range, labelled on the right.
  let y2 = null;
  if (extraPoints.length) {
    let lo2 = Math.min(...extraPoints.map((point) => point[1]));
    let hi2 = Math.max(...extraPoints.map((point) => point[1]));
    if (hi2 - lo2 < 1) { lo2 -= 0.5; hi2 += 0.5; }
    const step2 = niceStep((hi2 - lo2) / 4);
    lo2 = Math.floor(lo2 / step2) * step2;
    hi2 = Math.ceil(hi2 / step2) * step2;
    y2 = (v) => top + (1 - (v - lo2) / (hi2 - lo2)) * (baseline - top);
    for (let i = 0; i <= Math.round((hi2 - lo2) / step2); i++) {
      const value = lo2 + i * step2;
      svg.append(s('text', { class: 'axis-label extra', x: width - right + 8, y: y2(value) + 3.5 }, `${num(value, step2 < 1 ? 1 : 0)} ${extra.unit}`));
    }
  }

  const hourOf = (when) => Math.floor(minutesIn(zone, when) / 60);
  for (const tick of timeTicks(history.start, history.end, Math.max(2, Math.floor(innerWidth / 84)), hourOf)) {
    const label = hourOf(tick) === 0 ? formats.day.format(tick) : formats.time.format(tick);
    svg.append(s('text', { class: 'axis-label', x: x(tick.getTime()), y: timeRow, 'text-anchor': 'middle' }, label));
    if (twoRows) {
      svg.append(s('text', { class: 'axis-label other', x: x(tick.getTime()), y: timeRow + 13, 'text-anchor': 'middle' }, `(${elsewhere.time.format(tick)})`));
    }
  }
  rowNames.forEach((name, row) => {
    svg.append(s('text', { class: `axis-label axis-place${row ? ' other' : ''}`, x: left - 8, y: timeRow + row * 13, 'text-anchor': 'end' }, name));
  });

  // Daylight under the axis: one run per stretch of day or night.
  if (sunBand) {
    const isDay = (when) => {
      const minutes = minutesIn(zone, when);
      return sun.rise <= sun.set ? minutes >= sun.rise && minutes < sun.set : minutes >= sun.rise || minutes < sun.set;
    };
    const stride = Math.max(60e3, (history.end - history.start) / (innerWidth * 2));
    const band = s('g', {}, s('title', {}, `Sunrise ${clockTime(sun.rise)} · Sunset ${clockTime(sun.set)}`));
    let from = history.start;
    let day = isDay(from);
    for (let t = from + stride; ; t += stride) {
      const done = t >= history.end;
      if (!done && isDay(t) === day) continue;
      const until = done ? history.end : t;
      band.append(s('rect', { class: day ? 'sun-up' : 'sun-down', x: x(from), y: baseline + 4, width: Math.max(0, x(until) - x(from)), height: 4 }));
      if (done) break;
      from = t;
      day = !day;
    }
    svg.append(band);
  }

  // A threshold line only makes sense when the whole panel shares it.
  const thresholdLabel = { low: (value) => t('LOW {value}', { value }), critical: (value) => t('CRITICAL {value}', { value }) };
  for (const which of ['low', 'critical']) {
    const values = new Set(sensors.map((sensor) => sensor[which]));
    const [value] = values;
    if (values.size !== 1 || value == null || value <= lo || value >= hi) continue;
    svg.append(
      s('line', { class: `threshold ${which}`, x1: left, x2: width - right, y1: y(value), y2: y(value) }),
      s('text', { class: `threshold-label ${which}`, x: left + 6, y: y(value) - 5 }, thresholdLabel[which](num(value, 0))));
  }

  if (solo) {
    svg.append(
      s('defs', {}, s('linearGradient', { id: 'chart-fade', x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': 0.24 }),
        s('stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': 0 }))),
      s('path', { d: paths(seriesOf(sensors[0]), x, y, baseline).area, fill: 'url(#chart-fade)' }));
  }
  const lines = new Map(sensors.map((sensor) => [
    sensor.key, s('path', { class: 'line', d: paths(seriesOf(sensor), x, y, baseline).line }),
  ]));
  if (y2) svg.append(s('path', { class: 'line extra', d: paths(extraSeries, x, y2, baseline).line }));
  svg.append(...lines.values());

  const crosshair = s('line', { class: 'crosshair', y1: top, y2: baseline, visibility: 'hidden' });
  const marker = s('circle', { class: 'end-dot', r: 4.5, visibility: 'hidden' });
  const highlight = (key) => {
    svg.classList.toggle('pointing', !solo && key != null);
    for (const [sensorKey, line] of lines) line.classList.toggle('hot', sensorKey === key);
  };
  const hide = () => {
    crosshair.setAttribute('visibility', 'hidden');
    marker.setAttribute('visibility', 'hidden');
    highlight(null);
    tip.hidden = true;
  };
  const hover = (event) => {
    const bounds = svg.getBoundingClientRect();
    const pointerX = ((event.clientX - bounds.left) / bounds.width) * width;
    const pointerY = ((event.clientY - bounds.top) / bounds.height) * height;
    const point = nearest(allPoints, history.start + ((pointerX - left) / innerWidth) * (history.end - history.start));
    if (!point) return hide();

    // The sensor whose line passes closest to the pointer gets the highlight.
    const readings = sensors
      .map((sensor) => ({ sensor, value: valueAt(seriesOf(sensor), point[0]) }))
      .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
    const closest = readings
      .filter((reading) => reading.value != null)
      .reduce((best, reading) => (!best || Math.abs(y(reading.value) - pointerY) < Math.abs(y(best.value) - pointerY) ? reading : best), null);

    setAttrs(crosshair, { x1: x(point[0]), x2: x(point[0]), visibility: 'visible' });
    setAttrs(marker, closest ? { cx: x(point[0]), cy: y(closest.value), visibility: 'visible' } : { visibility: 'hidden' });
    highlight(closest?.sensor.key);

    const when = new Date(point[0]);
    tip.replaceChildren(
      h('div', { class: 'tt-time' }, `${formats.day.format(when)} · ${formats.time.format(when)}${twoRows ? ` (${elsewhere.time.format(when)} ${other.name})` : ''}`),
      ...readings.map(({ sensor, value }) => h('div', { class: `tt-row${sensor === closest?.sensor ? ' hot' : ''}` },
        h('i', { class: 'swatch' }), sensor.name, h('b', {}, withUnit(value, sensor.unit)))),
      ...(y2 ? [h('div', { class: 'tt-row extra' }, h('i', { class: 'swatch' }), extra.name, h('b', {}, withUnit(valueAt(extraSeries, point[0]), extra.unit)))] : []));
    tip.hidden = false;
    const box = tip.getBoundingClientRect();
    const tx = event.clientX + 18 + box.width > window.innerWidth ? event.clientX - 18 - box.width : event.clientX + 18;
    const ty = Math.min(window.innerHeight - box.height - 8, Math.max(8, event.clientY - box.height / 2));
    tip.style.left = `${tx / scale}px`;
    tip.style.top = `${ty / scale}px`;
  };

  svg.append(crosshair, marker,
    s('rect', {
      x: left, y: top, width: innerWidth, height: baseline - top, fill: 'transparent',
      onpointermove: hover, onpointerdown: hover, onpointerleave: hide,
    }));
  plot.replaceChildren(svg);
}

// ── Sensor detail overlay ────────────────────────────────────

const findSensor = (key) => state.dash?.panels.flatMap((panel) => panel.sensors.map((sensor) => ({ sensor, panel })))
  .find((entry) => entry.sensor.key === key);

function openDetail(key) {
  const hours = DETAIL_RANGES.some((range) => range.hours === state.hours) ? state.hours : DETAIL_RANGES[0].hours;
  state.detail = { key, hours, history: null };
  $('#detail').showModal();
  renderDetail();
  loadDetail();
}

function closeDetail() {
  $('#detail').close();
}

function setDetailHours(hours) {
  if (!state.detail || state.detail.hours === hours) return;
  state.detail.hours = hours;
  renderDetail();
  loadDetail();
}

function stepDetailRange(delta) {
  const index = DETAIL_RANGES.findIndex((range) => range.hours === state.detail.hours);
  setDetailHours(DETAIL_RANGES[Math.min(DETAIL_RANGES.length - 1, Math.max(0, index + delta))].hours);
}

async function loadDetail() {
  const detail = state.detail;
  const { hours } = detail;
  $('#detail-plot').classList.add('loading');
  try {
    // The page already holds this range when it matches the sparklines.
    let history = state.history?.hours === hours ? state.history : null;
    if (!history) {
      const response = await fetch(`/api/history?hours=${hours}`);
      if (!response.ok) throw new Error(response.statusText);
      history = await response.json();
    }
    if (state.detail !== detail || detail.hours !== hours) return; // closed or switched meanwhile
    detail.history = history;
  } catch (error) {
    console.error('detail history failed', error);
  }
  $('#detail-plot').classList.remove('loading');
  drawDetail();
}

// Header of the overlay; follows the live values while it is open.
function renderDetail() {
  const entry = state.detail && findSensor(state.detail.key);
  if (!entry) return;
  const { sensor, panel } = entry;
  const live = sensor.value != null && sensor.status !== 'offline' && sensor.status !== 'nodata';
  $('#detail-title').textContent = sensor.name;
  $('#detail-instance').textContent = panel.instance;
  const status = $('#detail-status');
  status.textContent = STATUS_LABEL[sensor.status];
  status.dataset.status = sensor.status;
  $('#detail-now').replaceChildren(live ? num(sensor.value) : '—', h('small', {}, sensor.unit));
  $('#detail-range').replaceChildren(...DETAIL_RANGES.map((range) => h('button', {
    type: 'button',
    'aria-pressed': String(range.hours === state.detail.hours),
    onclick: () => setDetailHours(range.hours),
  }, range.label)));
}

function drawDetail() {
  const entry = state.detail && findSensor(state.detail.key);
  if (!entry || !$('#detail').open) return;
  const { sensor, panel } = entry;
  // Times are the house's own; a house other than the home one also gets the home's.
  const here = state.dash.instances.find((instance) => instance.name === panel.instance);
  const home = state.dash.instances.find((instance) => instance.id === state.dash.home);
  const other = here && home && here !== home && home.time_zone ? { zone: home.time_zone, name: home.name } : null;
  const history = state.detail.history?.hours === state.detail.hours ? state.detail.history : null;
  const values = (history?.series[sensor.key] || []).map((point) => point[1]).filter((value) => value != null);
  const humidity = sensor.chart_humidity && { ...sensor.chart_humidity, name: t('Humidity') };
  const damp = (humidity && history?.series[humidity.key] || []).map((point) => point[1]).filter((value) => value != null);
  const stats = (numbers, unit) => {
    const stat = (label, value) => h('span', {}, label, h('b', {}, withUnit(value, unit)));
    return [
      stat(t('MIN'), Math.min(...numbers)),
      stat(t('AVG'), numbers.reduce((a, b) => a + b, 0) / numbers.length),
      stat(t('MAX'), Math.max(...numbers)),
    ];
  };
  $('#detail-stats').replaceChildren(
    ...(values.length ? stats(values, sensor.unit) : []),
    ...(damp.length ? [h('span', { class: 'chart-stats extra' }, h('span', {}, h('i', { class: 'swatch' }), t('HUMIDITY')), ...stats(damp, humidity.unit))] : []));
  drawChart($('#detail-plot'), [sensor], history, {
    label: sensor.name, height: 460, tip: $('#detail-tooltip'),
    zone: here?.time_zone, place: here?.name, sun: here?.sun, other, extra: humidity,
  });
}

// ── Doors & motion ───────────────────────────────────────────

const ACTIVITY_LABEL = {
  door: [t('Open'), t('Closed')], shade: [t('Open'), t('Closed')], motion: [t('Motion'), t('Clear')], other: [t('On'), t('Off')],
};

// How long ago the last change was, in whole units that read at a glance:
// "now", "12 minutes", "5 hours", and from a day on "3 days".
const AGE_UNITS = [
  [60, (n) => (n === 1 ? t('{n} minute', { n }) : t('{n} minutes', { n }))],
  [3600, (n) => (n === 1 ? t('{n} hour', { n }) : t('{n} hours|ago', { n }))],
  [86400, (n) => (n === 1 ? t('{n} day', { n }) : t('{n} days', { n }))],
];

function activityAge(item, now) {
  if (item.since == null) return '';
  const span = Math.max(0, now - item.since);
  if (span < 60) return t('now');
  const [size, words] = AGE_UNITS[span < 3600 ? 0 : span < 86400 ? 1 : 2];
  return words(Math.floor(span / size));
}

// How strongly a sensor that has gone quiet still glows: full the moment it
// was last triggered, nothing after a day. The fall is logarithmic, so most
// of it happens in the first hour (about half is left by then) and the rest
// is a long tail: a glance tells "just now" from "this morning".
const GLOW_SPAN = 24 * 3600;
const GLOW_KNEE = 2 * 60;

function activityGlow(item, now) {
  if (item.since == null) return 0;
  const age = Math.max(0, now - item.since);
  if (age >= GLOW_SPAN) return 0;
  return 1 - Math.log1p(age / GLOW_KNEE) / Math.log1p(GLOW_SPAN / GLOW_KNEE);
}

function renderActivity(panels) {
  const now = Date.now() / 1000;
  // The texts are relative times, so they also change when the data doesn't.
  const signature = JSON.stringify(panels) + Math.floor(now / 30);
  if (signature === state.activity) return;
  state.activity = signature;
  $('#activity').replaceChildren(...panels.map((panel) => h('section', { class: `panel frame activity${panel.stale ? ' stale' : ''}` },
    h('header', { class: 'panel-head' },
      h('h2', {}, t('Doors & motion')),
      h('span', { class: 'tag' }, panel.instance),
      h('span', { class: 'label panel-note' }, sensorCount(panel.items.length))),
    // A house can have the panel before it has the sensors.
    panel.items.length === 0 ? h('p', { class: 'activity-empty' },
      t('No door or motion sensors in {instance} yet. They will show up here once they are added.', { instance: panel.instance })) :
    // Most recent change first, so the latest event is always on the left.
    h('ul', { class: 'activity-grid' }, ...[...panel.items].sort((a, b) => (b.since ?? 0) - (a.since ?? 0)).map((item) => {
      const [on, off] = ACTIVITY_LABEL[item.kind] || ACTIVITY_LABEL.other;
      const label = item.status === 'offline' ? t('Offline') : item.active == null ? '—' : item.active ? on : off;
      const changed = item.since ? new Date(item.since * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '';
      // A shade is open for hours on an ordinary day: that is a state, not something to blink about.
      const state = item.status === 'offline' ? 'offline' : item.active && item.kind !== 'shade' ? 'active' : 'idle';
      const glow = state === 'idle' ? activityGlow(item, now) : 0;
      return h('li', {}, h('button', {
        class: 'activity-item', type: 'button', 'data-state': state,
        ...(glow > 0 ? { 'data-recent': '', style: `--glow:${glow.toFixed(3)}` } : {}),
        title: [item.entity, changed && t('last change {when}', { when: changed })].filter(Boolean).join(' · '),
        onclick: () => openEvents(panel, item, label, state),
      },
        h('span', { class: 'activity-name' }, item.name),
        h('span', { class: 'activity-state' }, label),
        h('span', { class: 'activity-time' }, activityAge(item, now))));
    })))));
  // The panels were just rebuilt, which starts every blink from the top. Put
  // them all on the page's own clock instead, so the beat carries on across
  // rebuilds and all active sensors blink together.
  for (const animation of document.getAnimations()) {
    if (animation.animationName === 'detect') animation.startTime = 0;
  }
}

// ── Lights ───────────────────────────────────────────────────

// "< 12 min", "< 5 h", "< 3 d": how long ago a light was last switched, as an upper bound.
function lightAge(light, now) {
  if (light.since == null) return '';
  const span = Math.max(0, now - light.since);
  if (span < 3600) return t('< {n} min', { n: Math.floor(span / 60) + 1 });
  if (span < 86400) return t('< {n} h', { n: Math.floor(span / 3600) + 1 });
  return t('< {n} d', { n: Math.floor(span / 86400) + 1 });
}

function renderLights(panels) {
  const now = Date.now() / 1000;
  // The ages are relative, so they change when the data doesn't.
  const signature = JSON.stringify(panels) + Math.floor(now / 30);
  if (signature === state.lights) return;
  state.lights = signature;

  // One box per light: its name, then its room and since when it has been as
  // it is. How far it is on is the bar on its left edge, not a word.
  const lightNode = (room) => (light) => {
    const changed = light.since ? new Date(light.since * 1000).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '';
    const level = light.status !== 'on' ? 0 : light.brightness ?? 100;
    const said = light.status === 'offline' ? t('offline') : light.status === 'off' ? t('off')
      : light.brightness != null ? t('on, {n} %', { n: light.brightness }) : t('on');
    return h('li', {
      class: 'light', 'data-status': light.status,
      // Lit in the colour the light itself reports; the stylesheet has a warm white for the rest.
      style: `--level: ${level}${light.color ? `; --lit: rgb(${light.color.join(' ')})` : ''}`,
      title: [light.full_name, said, light.entity, changed && t('last change {when}', { when: changed })].filter(Boolean).join(' · '),
    },
      h('span', { class: 'light-name' }, light.name),
      h('span', { class: 'light-room' }, room.name || ''),
      h('span', { class: 'light-state' }, light.status === 'offline' ? t('Offline') : null, h('span', { class: 'light-age' }, lightAge(light, now))));
  };

  const floorNode = (floor) => h('div', { class: 'light-floor' },
    floor.name ? h('h3', { class: 'light-floor-name' }, floor.name) : null,
    h('ul', { class: 'light-grid' }, ...floor.rooms.flatMap((room) => room.lights.map(lightNode(room)))));

  $('#lights').replaceChildren(...panels.map((panel) => h('section', { class: `panel frame lights${panel.stale ? ' stale' : ''}` },
    h('header', { class: 'panel-head' },
      h('h2', {}, t('Lights')),
      h('span', { class: 'tag' }, panel.instance),
      h('span', { class: 'label panel-note' }, panel.total ? t('{on} of {total} on', { on: panel.on, total: panel.total }) : t('none found'))),
    h('div', { class: 'light-floors' }, ...panel.floors.map(floorNode)))));
}

// What a change to this state is called, per kind of sensor.
const EVENT_LABEL = {
  door: { on: t('Opened'), off: t('Closed|event') },
  shade: { on: t('Opened'), off: t('Closed|event') },
  motion: { on: t('Motion detected'), off: t('Motion cleared') },
  other: { on: t('Turned on'), off: t('Turned off') },
};

// "45 s" for brief spans, otherwise the usual "3 min" / "2 h 05 min".
const briefly = (seconds) => elapsed(seconds, { since: false }) || t('{n} s', { n: Math.max(1, Math.round(seconds)) });

async function openEvents(panel, item, label, state) {
  const list = $('#events-list');
  $('#events-title').textContent = item.name;
  $('#events-instance').textContent = panel.instance;
  const badge = $('#events-state');
  badge.textContent = label;
  badge.dataset.state = state;
  $('#events-note').textContent = '';
  list.replaceChildren(h('li', { class: 'events-empty' }, t('Loading events…')));
  $('#events').showModal();

  let data;
  try {
    const query = new URLSearchParams({ instance: panel.instance_id, entity: item.entity });
    const response = await fetch(`/api/events?${query}`);
    if (!response.ok) throw new Error(response.statusText);
    data = await response.json();
  } catch (error) {
    console.error('events failed', error);
    list.replaceChildren(h('li', { class: 'events-empty' }, t('Could not load the events')));
    return;
  }
  if ($('#events-title').textContent !== item.name) return; // another sensor was opened meanwhile

  const zone = data.time_zone || undefined;
  const when = new Intl.DateTimeFormat(locale, {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone,
  });
  const names = EVENT_LABEL[data.kind] || EVENT_LABEL.other;
  const now = Date.now() / 1000;
  list.replaceChildren(...(data.events.length ? data.events.map((event) => {
    const offline = event.state === 'unavailable' || event.state === 'unknown';
    const lasted = event.after == null ? null : briefly(event.after);
    const span = lasted && (data.kind === 'door' ? t('open for {span}', { span: lasted }) : t('lasted {span}', { span: lasted }));
    return h('li', { class: 'event', 'data-state': offline ? 'offline' : event.state === 'on' ? 'active' : 'idle' },
      h('span', { class: 'event-dot' }),
      h('span', { class: 'event-label' }, offline ? t('Went offline') : names[event.state] || event.state, ...(span ? [h('small', {}, span)] : [])),
      h('span', { class: 'event-ago' }, ago(now - event.time)),
      h('span', { class: 'event-when' }, when.format(new Date(event.time * 1000))));
  }) : [h('li', { class: 'events-empty' }, t('No events recorded'))]));
  $('#events-note').textContent = [
    data.error && t('Home Assistant could not be asked for the history ({error}).', { error: fromServer(data.error) }),
    t('Times are {instance} local time.', { instance: data.instance }),
    t('Home Assistant only keeps recent history (10 days by default), so older events are not listed — apart from the most recent change.'),
  ].filter(Boolean).join(' ');
}

// ── Attention ────────────────────────────────────────────────

function renderAttention(items) {
  const root = $('#attention');
  const critical = items.filter((item) => item.severity === 'critical').length;
  const warnings = items.length - critical;
  root.dataset.level = critical ? 'critical' : warnings ? 'warning' : 'clear';
  $('#attention-count').textContent = items.length;
  $('#attention-summary').textContent = items.length
    ? [
      critical && t('{n} critical', { n: critical }),
      warnings && (warnings === 1 ? t('{n} warning', { n: warnings }) : t('{n} warnings', { n: warnings })),
    ].filter(Boolean).join(' · ')
    : t('Nothing needs you right now');

  const signature = JSON.stringify(items.map((i) => [i.severity, i.kind, i.instance, i.entity, i.title, i.detail, i.key]));
  if (signature !== state.attention) {
    state.attention = signature;
    const list = $('#attention-list');
    if (!items.length) {
      list.replaceChildren(h('li', { class: 'att-clear' }, icon('clear'), h('strong', {}, t('All systems nominal'))));
    } else {
      list.replaceChildren(...items.map((item) => {
        const row = h(item.key ? 'button' : 'div', {
          class: 'att-row',
          type: item.key ? 'button' : null,
          onclick: item.key ? () => revealSensor(item.key) : null,
          // The colour says how serious and the icon what kind; spelled out here for a pointer.
          title: `${item.severity === 'critical' ? t('Critical') : t('Warning')} · ${KIND_LABEL[item.kind] || item.kind}`,
        },
          h('span', { class: 'att-icon' }, icon(item.kind)),
          h('span', { class: 'att-text' },
            h('span', { class: 'att-title' }, item.title),
            h('span', { class: 'att-where' }, item.instance),
            h('span', { class: 'att-detail' })));
        return h('li', { class: `att-item ${item.severity}` }, row);
      }));
    }
  }

  // Durations keep counting between rebuilds.
  const details = document.querySelectorAll('#attention-list .att-detail');
  items.forEach((item, index) => {
    const since = item.since ? ` ${duration(Date.now() / 1000 - item.since)}` : '';
    details[index].textContent = `${fromServer(item.detail) || ''}${since}`;
  });
}

function revealSensor(key) {
  const panel = state.dash.panels.find((p) => p.sensors.some((sensor) => sensor.key === key));
  if (!panel) return;
  const card = cardElement(panelElement(panel.key), key);
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.remove('flash');
  void card.offsetWidth; // restart the animation
  card.classList.add('flash');
}

// ── Keyboard ─────────────────────────────────────────────────

function stepRange(delta) {
  const index = RANGES.findIndex((range) => range.hours === state.hours);
  const next = RANGES[Math.min(RANGES.length - 1, Math.max(0, index + delta))];
  setHours(next.hours);
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => { /* blocked by the browser */ });
}

function toggleHelp() {
  const help = $('#help');
  if (help.open) help.close();
  else help.showModal();
}

// One table drives both the key handling and the help panel.
const SHORTCUTS = [
  { keys: ['?'], label: t('Show or hide this help'), run: toggleHelp },
  { keys: ['F'], label: t('Fullscreen on / off'), run: toggleFullscreen },
  { keys: ['H'], label: t('History charts on / off'), run: toggleCharts },
  ...RANGES.map((range, index) => ({
    keys: [String(index + 1)],
    label: t('History range: {span}', {
      span: range.hours < 48 ? t('{n} hours', { n: range.hours }) : t('{n} days', { n: range.hours / 24 }),
    }),
    run: () => setHours(range.hours),
  })),
  { keys: ['←'], codes: ['arrowleft'], label: t('Shorter history range'), run: () => stepRange(-1) },
  { keys: ['→'], codes: ['arrowright'], label: t('Longer history range'), run: () => stepRange(1) },
  { keys: ['R'], label: t('Refresh now'), run: () => { refreshDashboard(); refreshHistory(); } },
  { keys: ['Esc'], codes: [], label: t('Close help, history or events / leave fullscreen') },
];

function setupKeyboard() {
  const actions = new Map();
  for (const shortcut of SHORTCUTS) {
    for (const code of shortcut.codes || shortcut.keys.map((key) => key.toLowerCase())) actions.set(code, shortcut.run);
  }
  $('#help-keys').replaceChildren(...SHORTCUTS.flatMap((shortcut) => [
    h('dt', {}, ...shortcut.keys.map((key) => h('kbd', {}, key))),
    h('dd', {}, shortcut.label),
  ]));
  $('#detail-close').addEventListener('click', closeDetail);
  $('#detail').addEventListener('click', (event) => { if (event.target === event.currentTarget) closeDetail(); });
  $('#detail').addEventListener('close', () => { state.detail = null; $('#detail-tooltip').hidden = true; });
  $('#events-close').addEventListener('click', () => $('#events').close());
  $('#events').addEventListener('click', (event) => { if (event.target === event.currentTarget) $('#events').close(); });
  $('#help-open').addEventListener('click', toggleHelp);
  $('#help-close').addEventListener('click', toggleHelp);
  // A click on the dimmed backdrop lands on the dialog element itself.
  $('#help').addEventListener('click', (event) => { if (event.target === event.currentTarget) toggleHelp(); });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.target.closest?.('input, textarea, select')) return;
    const key = event.key.toLowerCase();
    // While the help is open only "?" acts; Esc is handled by the dialog itself.
    if ($('#help').open && key !== '?') return;
    if ($('#events').open) return;
    // In the sensor overlay the arrows step through its own ranges.
    if ($('#detail').open) {
      if (key === 'arrowleft' || key === 'arrowright') {
        event.preventDefault();
        stepDetailRange(key === 'arrowleft' ? -1 : 1);
      }
      return;
    }
    const action = actions.get(key);
    if (!action) return;
    event.preventDefault();
    action();
  });
}

// ── Data loop ────────────────────────────────────────────────

function render() {
  const dash = state.dash;
  $('#demo-badge').hidden = !dash.demo;
  renderInstances(dash.instances);
  renderWeather(dash.weather || []);
  renderPeople(dash.people || []);

  const structure = JSON.stringify(dash.panels.map((p) => [p.key, p.title, p.instance, p.sensors.map((sensor) => sensor.key)]));
  const rebuilt = structure !== state.structure;
  if (rebuilt) {
    state.structure = structure;
    buildPanels(dash.panels);
  }
  updatePanels(dash.panels);
  if (rebuilt) {
    renderHistory();
    refreshHistory();
  }
  renderActivity(dash.activity || []);
  renderLights(dash.lights || []);
  renderBatteries(dash.batteries || []);
  renderPower(dash.power || []);
  renderAttention(dash.attention);
  fitSide();
  if ($('#detail').open) renderDetail();
}

async function refreshDashboard() {
  try {
    const response = await fetch('/api/dashboard');
    if (response.status === 403) return lockOut();
    if (!response.ok) throw new Error(response.statusText);
    state.dash = await response.json();
    state.receivedAt = Date.now();
    state.unreachable = false;
    if (state.dash.version) followVersion(state.dash.version);
    render();
  } catch (error) {
    console.error('dashboard refresh failed', error);
    state.unreachable = true;
  }
  renderFreshness();
}

// A shared link carries its key after '#', which browsers never send, so no
// request log keeps it. Trade it for a cookie once, and drop it from the
// address bar.
async function unlock() {
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  if (!key) return;
  try {
    const response = await fetch('/api/key', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
    });
    if (response.ok) history.replaceState(null, '', location.pathname + location.search);
  } catch (error) {
    console.error('unlocking failed', error);
  }
}

// A shared dashboard without its key (or whose key has changed): keep nothing
// of the house on screen.
function lockOut() {
  if (state.dash) {
    location.reload();
    return;
  }
  state.locked = true;
  $('#panels').replaceChildren(h('p', { class: 'placeholder' }, t('This dashboard opens with the link it was shared with')));
}

// The server's version changes when it restarts (new config or code) or a
// file of this page is edited: reload to show that without a manual refresh.
function followVersion(version) {
  if (state.version && version !== state.version) location.reload();
  state.version = version;
}

// Push changes when the server has a stream for them, poll otherwise.
function startUpdates() {
  if (state.dash.shared) {
    // Without people, doors or lights there is room for the history charts,
    // unless the viewer has turned them off.
    let chosen = null;
    try { chosen = localStorage.getItem('show-charts'); } catch { /* storage unavailable */ }
    if (chosen === null && !state.showCharts) toggleCharts();
    // A shared dashboard asks Home Assistant at most once per poll interval
    // anyway, and reports its version with every answer.
    setInterval(refreshDashboard, state.dash.poll_interval * 1000);
    return;
  }
  setInterval(refreshDashboard, POLL_MS);
  // The server says so the moment a door or motion sensor changes; the poll
  // above stays as the fallback. EventSource reconnects on its own.
  const stream = new EventSource('/api/stream');
  stream.addEventListener('change', refreshDashboard);
  // Shown in the top bar, next to the houses' own connections.
  const streamIs = (open) => () => { state.stream = open; if (state.dash) renderInstances(state.dash.instances); };
  stream.addEventListener('open', streamIs(true));
  stream.addEventListener('error', streamIs(false));
  stream.addEventListener('version', (event) => followVersion(JSON.parse(event.data)));
}

async function refreshHistory() {
  const hours = state.hours;
  try {
    const response = await fetch(`/api/history?hours=${hours}`);
    if (!response.ok) throw new Error(response.statusText);
    const history = await response.json();
    if (hours !== state.hours) return; // range changed while loading
    state.history = history;
    renderHistory();
  } catch (error) {
    console.error('history refresh failed', error);
    document.querySelectorAll('.chart.loading').forEach((chart) => chart.classList.remove('loading'));
  }
}

translatePage();
applyScale();
window.addEventListener('resize', applyScale);
document.body.classList.toggle('charts', state.showCharts);
renderRange();
setupKeyboard();
tickClock();
setInterval(tickClock, 1000);
setInterval(renderFreshness, 1000);

// What kind of server this is only shows in its first answer.
await unlock();
await refreshDashboard();
while (!state.dash && !state.locked) {
  await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  await refreshDashboard();
}
if (state.dash) {
  startUpdates();
  setInterval(refreshHistory, HISTORY_REFRESH_MS);
}

let resizeFrame = 0;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    state.dash?.panels.forEach(renderChart);
    drawDetail();
  });
}).observe($('#board'));
