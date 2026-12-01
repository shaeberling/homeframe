// The dashboard's texts in other languages than English, keyed by the English
// text. Which language comes from `language:` in the server's config, which
// the server writes into <html lang>. A text without a translation stays
// English.
//
// {name} in a text is filled in when it is shown. A key may end in "|context"
// where English uses the same words for what another language says
// differently; English shows the part before the "|".

const GERMAN = {
  // The page
  'Demo data': 'Demodaten',
  'History range': 'Verlaufszeitraum',
  'Keyboard shortcuts': 'Tastenkürzel',
  'Weather': 'Wetter',
  'People': 'Personen',
  'Connecting…': 'Verbinde …',
  'Attention': 'Meldungen',
  'Keyboard': 'Tastatur',
  'This dashboard opens with the link it was shared with': 'Dieses Dashboard öffnet sich nur mit dem Link, mit dem es geteilt wurde',

  // Top bar
  '6H': '6H',
  '24H': '24H',
  '7D': '7T',
  '30D': '30T',
  'Charts': 'Diagramme',
  'Live': 'Live',
  'Polling': 'Abfrage',
  'This screen': 'Dieser Bildschirm',
  'The server pushes door and motion changes to this screen as they happen': 'Der Server meldet Tür- und Bewegungsänderungen sofort an diesen Bildschirm',
  'The push connection to the server is down; this screen is polling and reconnecting': 'Die Push-Verbindung zum Server ist unterbrochen; dieser Bildschirm fragt regelmäßig ab und verbindet sich neu',
  '{name} pushes changes to the server as they happen': '{name} meldet Änderungen sofort an den Server',
  'The push connection to {name} is down; the server is polling and reconnecting': 'Die Push-Verbindung zu {name} ist unterbrochen; der Server fragt regelmäßig ab und verbindet sich neu',
  'No update for {span}': 'Kein Update seit {span}',
  '{n} entities': '{n} Entitäten',
  'Error': 'Fehler',
  'Connecting': 'Verbinde',
  'Dashboard server not reachable — showing the last known values': 'Dashboard-Server nicht erreichbar – angezeigt werden die letzten bekannten Werte',
  'No update from the dashboard server{span} — the values shown are old': 'Kein Update vom Dashboard-Server{span} – die angezeigten Werte sind veraltet',
  'No update from {names} — the values shown are old': 'Kein Update von {names} – die angezeigten Werte sind veraltet',
  ' for {span}': ' seit {span}',

  // Durations
  '{n} min': '{n} Min.',
  '{h} h {m} min': '{h} Std. {m} Min.',
  '{n} days': '{n} Tage',
  '{n} days|since': '{n} Tagen',
  'for {span}': 'seit {span}',
  'just now': 'gerade eben',
  '{span} ago': 'vor {span}',
  'now': 'jetzt',
  '{n} h': '{n} Std.',
  '{n} d': '{n} Tg.',
  '{n} s': '{n} s',

  // Weather
  'Sunny': 'Sonnig',
  'Clear night': 'Klare Nacht',
  'Partly cloudy': 'Teilweise bewölkt',
  'Cloudy': 'Bewölkt',
  'Fog': 'Nebel',
  'Rain': 'Regen',
  'Heavy rain': 'Starkregen',
  'Snow': 'Schnee',
  'Sleet': 'Schneeregen',
  'Hail': 'Hagel',
  'Thunderstorm': 'Gewitter',
  'Thunderstorm with rain': 'Gewitter mit Regen',
  'Windy': 'Windig',
  'Exceptional conditions': 'Außergewöhnliches Wetter',
  'Today': 'Heute',
  'Sunrise {rise} · Sunset {set}': 'Sonnenaufgang {rise} · Sonnenuntergang {set}',
  'Sunrise and sunset unknown': 'Sonnenauf- und -untergang unbekannt',
  'Humidity {n} %': 'Luftfeuchte {n} %',
  'Wind {n} {unit}': 'Wind {n} {unit}',
  'No forecast available': 'Keine Vorhersage verfügbar',
  'Local time': 'Ortszeit',
  'Unavailable': 'Nicht verfügbar',

  // People
  'position reported {when}': 'Position gemeldet {when}',

  // Sensors and panels
  'Nominal': 'Normal',
  'Low': 'Niedrig',
  'Critical': 'Kritisch',
  'Offline': 'Offline',
  'No data': 'Keine Daten',
  'Battery': 'Batterie',
  'Temperature': 'Temperatur',
  'Instance down': 'Home Assistant nicht erreichbar',
  'gauge {min}–{max} {unit}': 'Skala {min}–{max} {unit}',
  'Humidity': 'Luftfeuchte',
  'HUMIDITY': 'LUFTFEUCHTE',
  'Heating': 'Heizung',
  'Off': 'Aus',
  '{range} low {min} / high {max}': '{range} min. {min} / max. {max}',
  'No panels configured': 'Keine Panels eingerichtet',
  'History': 'Verlauf',
  'Stale — instance unreachable': 'Veraltet – Home Assistant nicht erreichbar',
  '{n} sensor': '{n} Sensor',
  '{n} sensors': '{n} Sensoren',
  'Instance unreachable — see Attention': 'Home Assistant nicht erreichbar – siehe Meldungen',
  'No temperature sensors found on this instance': 'Keine Temperatursensoren in diesem Home Assistant gefunden',
  'One line per sensor{unit} — point at the chart to tell them apart': 'Eine Linie pro Sensor{unit} – zum Unterscheiden auf das Diagramm zeigen',
  'Loading history…': 'Verlauf wird geladen …',
  'No history recorded for this range': 'Für diesen Zeitraum ist kein Verlauf aufgezeichnet',
  '{label}, last {hours} hours': '{label}, letzte {hours} Stunden',
  'LOW {value}': 'NIEDRIG {value}',
  'CRITICAL {value}': 'KRITISCH {value}',
  'MIN': 'MIN',
  'AVG': 'MITTEL',
  'MAX': 'MAX',

  // Thermostats: Home Assistant's presets and modes, shown as they come
  'comfort': 'Komfort',
  'eco': 'Eco',
  'boost': 'Boost',
  'away': 'Abwesend',
  'home': 'Zuhause',
  'sleep': 'Schlafen',
  'activity': 'Aktivität',
  'heat': 'Heizen',
  'cool': 'Kühlen',
  'auto': 'Automatisch',
  'heat_cool': 'Heizen/Kühlen',
  'dry': 'Entfeuchten',
  'fan_only': 'Lüften',

  // Batteries
  'Batteries': 'Batterien',
  '{flagged} of {total} to check': '{flagged} von {total} prüfen',
  '{n} · all good': '{n} · alle in Ordnung',
  'No battery sensors in {instance} yet. They will show up here once they are added.': 'Noch keine Batteriesensoren in {instance}. Sie erscheinen hier, sobald sie hinzugefügt sind.',
  'Battery low': 'Batterie schwach',
  'OK': 'OK',

  // Power
  'Power': 'Strom',
  '{kwh} kWh today': '{kwh} kWh heute',

  // Doors, motion and lights
  'Doors & motion': 'Türen & Bewegung',
  'Open': 'Offen',
  'Closed': 'Zu',
  'Motion': 'Bewegung',
  'Clear': 'Ruhig',
  'On': 'An',
  '{n} minute': '{n} Min.',
  '{n} minutes': '{n} Min.',
  '{n} hour': '{n} Std.',
  '{n} hours|ago': '{n} Std.',
  '{n} day': '{n} Tag',
  'No door or motion sensors in {instance} yet. They will show up here once they are added.': 'Noch keine Tür- oder Bewegungssensoren in {instance}. Sie erscheinen hier, sobald sie hinzugefügt sind.',
  'last change {when}': 'letzte Änderung {when}',
  'Lights': 'Licht',
  '{on} of {total} on': '{on} von {total} an',
  'none found': 'keine gefunden',
  '< {n} min': '< {n} Min.',
  '< {n} h': '< {n} Std.',
  '< {n} d': '< {n} Tg.',
  'offline': 'offline',
  'off': 'aus',
  'on': 'an',
  'on, {n} %': 'an, {n} %',

  // A sensor's events
  'Opened': 'Geöffnet',
  'Closed|event': 'Geschlossen',
  'Motion detected': 'Bewegung erkannt',
  'Motion cleared': 'Bewegung vorbei',
  'Turned on': 'Eingeschaltet',
  'Turned off': 'Ausgeschaltet',
  'Loading events…': 'Ereignisse werden geladen …',
  'Could not load the events': 'Die Ereignisse konnten nicht geladen werden',
  'open for {span}': '{span} offen',
  'lasted {span}': 'dauerte {span}',
  'Went offline': 'Ging offline',
  'No events recorded': 'Keine Ereignisse aufgezeichnet',
  'Home Assistant could not be asked for the history ({error}).': 'Home Assistant konnte nicht nach dem Verlauf gefragt werden ({error}).',
  'Times are {instance} local time.': 'Zeiten in Ortszeit von {instance}.',
  'Home Assistant only keeps recent history (10 days by default), so older events are not listed — apart from the most recent change.': 'Home Assistant bewahrt nur den jüngsten Verlauf auf (standardmäßig 10 Tage); ältere Ereignisse fehlen daher – bis auf die letzte Änderung.',

  // Attention
  '{n} critical': '{n} kritisch',
  '{n} warning': '{n} Warnung',
  '{n} warnings': '{n} Warnungen',
  'Nothing needs you right now': 'Gerade ist nichts zu tun',
  'All systems nominal': 'Alles in Ordnung',
  'Warning': 'Warnung',

  // Keyboard
  'Show or hide this help': 'Diese Hilfe ein- oder ausblenden',
  'Fullscreen on / off': 'Vollbild an / aus',
  'History charts on / off': 'Verlaufsdiagramme an / aus',
  'History range: {span}': 'Verlaufszeitraum: {span}',
  '{n} hours': '{n} Stunden',
  'Shorter history range': 'Kürzerer Zeitraum',
  'Longer history range': 'Längerer Zeitraum',
  'Refresh now': 'Jetzt aktualisieren',
  'Close help, history or events / leave fullscreen': 'Hilfe, Verlauf oder Ereignisse schließen / Vollbild verlassen',
};

// What the server writes into the dashboard's data, in English: attention
// items, where people are, why Home Assistant can't be reached. A text is
// matched against these keys, {name} standing for any text, which is kept.
const GERMAN_FROM_SERVER = {
  'Temperatures': 'Temperaturen',
  'Offline': 'Offline',
  'Battery low': 'Batterie schwach',
  'Battery at {level} %': 'Batteriestand {level} %',
  '{reading} · below {limit} — is the heating working?': '{reading} · unter {limit} – läuft die Heizung?',
  '{reading} · below {limit}': '{reading} · unter {limit}',
  'Entity not found in Home Assistant': 'Entität nicht in Home Assistant gefunden',
  'Home Assistant is not answering': 'Home Assistant antwortet nicht',
  'Home': 'Zuhause',
  'Away': 'Unterwegs',
  'Unknown': 'Unbekannt',
  '{km} km from home': '{km} km von zu Hause',
  '{url} answers plain HTTP on this port — should the URL start with http://?': '{url} antwortet auf diesem Port mit unverschlüsseltem HTTP – sollte die URL mit http:// beginnen?',
  'The TLS certificate of {url} could not be verified': 'Das TLS-Zertifikat von {url} konnte nicht geprüft werden',
  'Access denied — check the access token': 'Zugriff verweigert – Zugriffstoken prüfen',
  'Home Assistant answered HTTP {code}': 'Home Assistant antwortete mit HTTP {code}',
  'Timed out connecting to {url}': 'Zeitüberschreitung beim Verbinden mit {url}',
  'Cannot connect to {url} ({cause})': 'Keine Verbindung zu {url} ({cause})',
  'Cannot connect to {url}': 'Keine Verbindung zu {url}',
  'Timed out talking to Home Assistant': 'Zeitüberschreitung bei der Anfrage an Home Assistant',
};

const LANGUAGES = { de: [GERMAN, GERMAN_FROM_SERVER] };

export const language = document.documentElement.lang || 'en';
const [texts, serverTexts] = LANGUAGES[language] || [{}, {}];

// Dates as the language writes them; English keeps the browser's own way.
export const locale = language === 'en' ? undefined : language;

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (match, name) => (name in values ? values[name] : match));

export function t(text, values = {}) {
  return fill(texts[text] ?? text.split('|')[0], values);
}

const numberFormats = new Map();

// "12.5", or "12,5" in German. English keeps exactly what toFixed writes.
export function number(value, digits = 1) {
  if (language === 'en') return value.toFixed(digits);
  if (!numberFormats.has(digits)) {
    numberFormats.set(digits, new Intl.NumberFormat(language, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }));
  }
  return numberFormats.get(digits).format(value);
}

// A template as a pattern: the fixed parts literally, each {name} as any text.
const serverPatterns = Object.keys(serverTexts)
  .sort((a, b) => b.length - a.length) // "Cannot connect to {url} ({cause})" before "Cannot connect to {url}"
  .map((template) => {
    const names = [];
    const source = template.split(/(\{\w+\})/).map((part) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (!name) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(name);
      return '(.+?)';
    }).join('');
    return { pattern: new RegExp(`^${source}$`, 's'), names, translation: serverTexts[template] };
  });

// The numbers in what the server wrote ("12.5 °C", "1,234 km"), the way the
// language writes them. Only in the parts named here: a URL has dots too.
const NUMBERS = new Set(['level', 'reading', 'limit', 'km']);
const separators = Object.fromEntries(new Intl.NumberFormat(language === 'en' ? 'en-US' : language).formatToParts(1234.5)
  .filter((part) => part.type === 'group' || part.type === 'decimal').map((part) => [part.type, part.value]));
const localNumbers = (text) => text.replace(/\d[\d,]*(\.\d+)?/g,
  (found) => found.replace(/[.,]/g, (mark) => (mark === '.' ? separators.decimal : separators.group)));

// A text the server wrote, in the page's language.
export function fromServer(text) {
  if (!text) return text;
  for (const { pattern, names, translation } of serverPatterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const values = names.map((name, index) => [name, NUMBERS.has(name) ? localNumbers(match[index + 1]) : match[index + 1]]);
    return fill(translation, Object.fromEntries(values));
  }
  return text;
}

// The texts written into index.html: data-t names what of an element to
// translate, "text" for its text and otherwise an attribute; empty is "text".
export function translatePage() {
  document.title = t(document.title);
  for (const node of document.querySelectorAll('[data-t]')) {
    for (const what of (node.dataset.t || 'text').split(' ')) {
      if (what === 'text') node.textContent = t(node.textContent);
      else node.setAttribute(what, t(node.getAttribute(what)));
    }
  }
}
