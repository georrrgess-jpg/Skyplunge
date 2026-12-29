// Booking times belong to their stops. Never parse a local clock in the PC's zone by accident.
'use strict';
const HOUR = 3600000, DAY = HOUR * 24;
const codes = {};
for (const [zone, list] of Object.entries({
  'America/New_York': 'JFK LGA EWR MIA BOS ATL PHL IAD DCA BWI CLT MCO FLL RDU',
  'America/Chicago': 'DFW ORD MDW IAH DAL MSP HOU AUS BNA', 'America/Denver': 'DEN SLC',
  'America/Los_Angeles': 'LAX SFO SJC SEA OAK LAS SAN PDX', 'America/Phoenix': 'PHX', 'Pacific/Honolulu': 'HNL',
  'America/Toronto': 'YYZ YUL', 'America/Vancouver': 'YVR', 'America/Mexico_City': 'MEX', 'America/Sao_Paulo': 'GRU',
  'Europe/London': 'LHR LGW LCY MAN STN EDI LTN', 'Europe/Paris': 'CDG ORY NCE', 'Europe/Berlin': 'FRA MUC BER',
  'Europe/Rome': 'FCO MXP', 'Europe/Madrid': 'MAD BCN', 'Europe/Dublin': 'DUB', 'Europe/Amsterdam': 'AMS',
  'Europe/Lisbon': 'LIS', 'Europe/Zurich': 'ZRH GVA', 'Europe/Copenhagen': 'CPH', 'Europe/Brussels': 'BRU',
  'Europe/Istanbul': 'IST', 'Asia/Dubai': 'DXB', 'Asia/Qatar': 'DOH', 'Asia/Kolkata': 'DEL BOM BLR',
  'Asia/Tokyo': 'HND NRT KIX', 'Asia/Singapore': 'SIN', 'Asia/Hong_Kong': 'HKG', 'Asia/Bangkok': 'BKK',
  'Asia/Seoul': 'ICN', 'Asia/Shanghai': 'PEK PVG', 'Australia/Sydney': 'SYD', 'Australia/Melbourne': 'MEL',
  'Pacific/Auckland': 'AKL', 'Africa/Johannesburg': 'JNB', 'Africa/Cairo': 'CAI',
})) for (const airport of list.split(' ')) codes[airport] = zone;
const airport = (s) => Object.hasOwn(codes, s) ? codes[s] : '';
const two = (n) => String(n).padStart(2, '0');
const formatters = new Map();
function zoneOf(name) {
  if (name === 'Z' || name === 'GMT') return 'UTC';
  if (/^[+-](?:0\d|1[0-3]):[0-5]\d$|^[+-]14:00$/.test(name)) return name;
  if (!/^(?:UTC|[A-Za-z_]+\/[a-zA-Z_+-]+(?:\/[A-Za-z_]+)?)$/.test(name)) return '';
  try {
    if (!formatters.has(name)) {
      const f = new Intl.DateTimeFormat('en-CA', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      if (formatters.size >= 20) formatters.delete(formatters.keys().next().value);
      formatters.set(name, f);
    }
    return name;
  } catch { return ''; }
}
function local(at, zone) {
  if (!zoneOf(zone) || !Number.isFinite(at)) throw Error('Choose a time zone for this stop.');
  if (/^[+-]/.test(zone)) {
    const minutes = (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(-2))) * (zone[0] === '-' ? -1 : 1);
    return new Date(at + minutes * 60000).toISOString().slice(0, 16);
  }
  const d = Object.fromEntries(formatters.get(zoneOf(zone)).formatToParts(at).map((p) => [p.type, p.value]));
  return d.year + '-' + d.month + '-' + d.day + 'T' + d.hour + ':' + d.minute;
}
function instant(value, zone) {
  if (!/^(?:20\d\d|21\d\d)-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw Error('Check the date, year and time for this stop.');
  const wall = Date.parse(value + 'Z');
  if (!Number.isFinite(wall) || local(wall, 'UTC') !== value) throw Error('Check the date and time on the booking.');
  const offsets = new Set([-DAY, 0, DAY].map((ms) => Date.parse(local(wall + ms, zone) + 'Z') - (wall + ms)));
  const hits = [...offsets].map((offset) => wall - offset).filter((at) => local(at, zone) === value);
  if (hits.length !== 1) throw Error('This time repeats or skips when the clocks change. Check the booking and use its UTC offset, for example −04:00.');
  return hits[0];
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
function dateOf(text) {
  const iso = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})(?=T|\b)/.exec(text);
  if (iso) return iso[1] + '-' + two(iso[2]) + '-' + two(iso[3]);
  const m = /\b(?:(\d{1,2})(?:st|nd|rd|th)?[\s-]+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:[\s-]+(\d{1,2})(?:st|nd|rd|th)?)?[, -]+\s*(20\d{2})\b/i.exec(text);
  if (m && !!m[1] !== !!m[3]) return m[4] + '-' + two(months.indexOf(m[2].toLowerCase()) + 1) + '-' + two(m[1] || m[3]);
  // A slash can mean a month or a day. Only accept it when the order is clear.
  const n = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/.exec(text);
  if (n && (+n[1] > 12 || +n[2] > 12 || n[1] === n[2])) return n[3] + '-' + two(Math.min(+n[1], +n[2])) + '-' + two(Math.max(+n[1], +n[2]));
  return '';
}
function clockOf(text) {
  const m = /(?:^|[^\d:+-])([01]?\d|2[0-3])(?::([0-5]\d)(?::[0-5]\d)?|(?=\s*[ap]\.?m\.?\b))\s*([ap]\.?m\.?)?(?!\d)/i.exec(text);
  if (!m || (m[3] && (+m[1] > 12 || !+m[1]))) return '';
  const hour = !m[3] ? +m[1] : +m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0);
  return two(hour) + ':' + (m[2] || '00');
}
function namedZone(text) {
  const m = text.match(/\b[A-Za-z_]{2,}\/[A-Za-z_+-]+(?:\/[A-Za-z_]+)?\b|(?:UTC|GMT)?[+-]\d\d:\d\d\b|\b(?:UTC|GMT)\b|(?<=\d)Z\b/g);
  return m?.map((z) => zoneOf(z.replace(/^(UTC|GMT)(?=[+-])/, ''))).find(Boolean) || '';
}
const dayName = (day) => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
module.exports = { DAY, HOUR, local, instant, dateOf, clockOf, zoneOf, namedZone, dayName, airport };
