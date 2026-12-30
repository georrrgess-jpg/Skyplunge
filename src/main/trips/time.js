// Booking times belong to their stops. Never parse a local clock in the PC's zone by accident.
'use strict';
const HOUR = 3600000, DAY = HOUR * 24;
const codes = {};
for (const [zone, list] of Object.entries({
  'America/New_York': 'JFK LGA EWR MIA BOS ATL PHL IAD DCA BWI CLT MCO FLL RDU',
  'America/Chicago': 'DFW ORD MDW IAH DAL MSP HOU AUS BNA', 'America/Denver': 'DEN SLC',
  'America/Los_Angeles': 'LAX SFO SJC SEA OAK LAS SAN PDX', 'America/Phoenix': 'PHX', 'Pacific/Honolulu': 'HNL',
  'America/Toronto': 'YYZ YUL', 'America/Vancouver': 'YVR', 'America/Mexico_City': 'MEX', 'America/Sao_Paulo': 'GRU',
  'Europe/London': 'LHR LGW LCY MAN STN EDI LTN GLA BHX BRS NCL BFS', 'Europe/Paris': 'CDG ORY NCE LYS MRS TLS BOD NTE', 'Europe/Berlin': 'FRA MUC BER HAM DUS CGN STR HAJ LEJ NUE',
  'Europe/Rome': 'FCO MXP LIN VCE NAP BLQ', 'Europe/Madrid': 'MAD BCN AGP PMI ALC VLC SVQ IBZ', 'Europe/Dublin': 'DUB', 'Europe/Amsterdam': 'AMS',
  'Europe/Lisbon': 'LIS OPO FAO', 'Europe/Zurich': 'ZRH GVA', 'Europe/Copenhagen': 'CPH', 'Europe/Brussels': 'BRU CRL',
  'Europe/Istanbul': 'IST SAW AYT', 'Asia/Dubai': 'DXB AUH', 'Asia/Qatar': 'DOH', 'Asia/Kolkata': 'DEL BOM BLR',
  'Asia/Tokyo': 'HND NRT KIX', 'Asia/Singapore': 'SIN', 'Asia/Hong_Kong': 'HKG', 'Asia/Bangkok': 'BKK',
  'Asia/Seoul': 'ICN GMP', 'Asia/Shanghai': 'PEK PVG CAN SZX', 'Asia/Taipei': 'TPE', 'Asia/Manila': 'MNL', 'Asia/Kuala_Lumpur': 'KUL',
  'Asia/Jakarta': 'CGK', 'Asia/Riyadh': 'RUH JED', 'Asia/Jerusalem': 'TLV', 'Europe/Oslo': 'OSL BGO', 'Europe/Stockholm': 'ARN GOT',
  'Europe/Helsinki': 'HEL', 'Europe/Vienna': 'VIE', 'Europe/Prague': 'PRG', 'Europe/Warsaw': 'WAW KRK', 'Europe/Budapest': 'BUD',
  'Europe/Athens': 'ATH', 'Europe/Bucharest': 'OTP', 'Atlantic/Reykjavik': 'KEF', 'Atlantic/Canary': 'LPA TFS ACE',
  'America/Bogota': 'BOG', 'America/Lima': 'LIM', 'America/Santiago': 'SCL', 'America/Argentina/Buenos_Aires': 'EZE AEP',
  'America/Edmonton': 'YYC YEG', 'Africa/Nairobi': 'NBO', 'Africa/Casablanca': 'CMN', 'Australia/Brisbane': 'BNE', 'Australia/Perth': 'PER', 'Australia/Sydney': 'SYD', 'Australia/Melbourne': 'MEL',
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
// A confirmation comes in the language of the airline. Names are compared without accents; the first three or four letters do as well.
const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '');
const months = {}, english = {};
[
  'january januar januari janvier enero gennaio janeiro', 'february februar februari fevrier febrero febbraio fevereiro',
  'march marz maerz mars marts marzo maart marco mrt', 'april avril abril aprile', 'may mai maj mayo maggio maio mei',
  'june juni juin junio giugno junho', 'july juli juillet julio luglio julho', 'august augusti augustus aout agosto',
  'september septembre septiembre settembre setembro', 'october oktober octobre octubre ottobre outubro',
  'november novembre noviembre novembro', 'december dezember decembre diciembre dicembre dezembro',
].forEach((names, i) => names.split(' ').forEach((name, first) => {
  for (const short of [name, name.slice(0, 3), name.slice(0, 4)]) {
    // "jui" is two French months, and "set" and "out" are plain English words.
    if (/^(?:jui|set|out)$/.test(short)) continue;
    months[short] ??= i + 1;
    if (!first) english[short] ??= i + 1;
  }
}));
const NUMERIC = /(?<![\d./-])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d)(?!\d)/;
/** The day as 2027-06-03, or nothing when there is no such day. */
function calendar(year, month, day) {
  const text = year + '-' + two(month) + '-' + two(day), at = Date.parse(text + 'T00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === text ? text : '';
}
/** What a date in figures can mean. With dots the day comes first everywhere; a slash or a dash can mean either. */
function readings(text) {
  const m = NUMERIC.exec(text);
  if (!m) return [];
  const [, a, mark, b, year] = m, dayFirst = calendar(year, b, a), monthFirst = calendar(year, a, b);
  if (mark === '.' && dayFirst) return [dayFirst];
  return [...new Set([dayFirst, monthFirst])].filter(Boolean);
}
const unsureDate = (text) => readings(String(text ?? '')).length > 1;
function dateOf(text) {
  const s = plain(text);
  const iso = /(?<!\d)(20\d{2})(?:[-/.]|\s?年\s?)(\d{1,2})(?:[-/.]|\s?月\s?)(\d{1,2})(?=T|\b|日)/.exec(s);
  if (iso) return calendar(iso[1], iso[2], iso[3]);
  for (const m of s.matchAll(/(?<![\d:.])(\d{1,2})(?:st|nd|rd|th|er|\.|º)?[\s-]*(?:(?:de|of)\s+)?([a-z]{3,10})\.?[\s,-]*(?:del?\s+)?(20\d\d)(?!\d)/gi)) {
    const month = months[m[2].toLowerCase()];
    if (month) return calendar(m[3], month, m[1]);
  }
  for (const m of s.matchAll(/(?<![a-z])([a-z]{3,10})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?[\s,-]+(20\d\d)(?!\d)/gi)) {
    const month = months[m[1].toLowerCase()];
    if (month) return calendar(m[3], month, m[2]);
  }
  // Airline shorthand is always day, month, year: 03JUN27.
  const short = /(?<![\dA-Z])(\d{2})([A-Z]{3})(\d{2})(?![\dA-Z])/.exec(s);
  if (short && english[short[2].toLowerCase()]) return calendar('20' + short[3], english[short[2].toLowerCase()], short[1]);
  // A slash can mean a month or a day. Only accept it when the order is clear.
  const days = readings(s);
  if (days.length) return days.length === 1 ? days[0] : '';
  const brief = /(?<![\d.])(\d{2})\.(\d{2})\.(2\d)(?!\.?\d)/.exec(s);
  return brief ? calendar('20' + brief[3], brief[2], brief[1]) : '';
}
/** A date on a page about these days: it may leave out the year, or only make sense as one of two days. */
function dateNear(text, near) {
  const full = dateOf(text);
  if (full) return full;
  const s = plain(text), close = (day) => Math.abs(Date.parse(day + 'T12:00Z') - near);
  const days = readings(s).filter((day) => close(day) < 4 * DAY);
  if (days.length) return days.length === 1 ? days[0] : '';
  const m = /(?<![\d:.])(\d{1,2})(?:st|nd|rd|th|\.)?[\s-]*([a-z]{3,9})(?![a-z])/gi, n = /(?<![a-z])([a-z]{3,9})\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?(?![\d:])/gi;
  const named = [...[...s.matchAll(m)].map((x) => [english[x[2].toLowerCase()], x[1]]), ...[...s.matchAll(n)].map((x) => [english[x[1].toLowerCase()], x[2]])].find(([month]) => month);
  if (!named) return '';
  const year = new Date(near).getUTCFullYear();
  return [year - 1, year, year + 1].map((y) => calendar(y, ...named)).filter(Boolean).sort((a, b) => close(a) - close(b))[0] || '';
}
function clockOf(text) {
  const m = /(?:^|[^\d:+-])([01]?\d|2[0-3])(?::([0-5]\d)(?::[0-5]\d)?|(?=\s*[ap]\.?m\.?\b))\s*([ap]\.?m\.?)?(?!\d)/i.exec(text);
  if (!m) {
    // 20.15 Uhr and à 20h15. Without those words it may be a date or how long it takes.
    const other = /(?<![\d.:])([01]?\d|2[0-3])(?:\.([0-5]\d))?\s*Uhr\b/i.exec(text) || /(?<!\p{L})(?:à|a|at|um)\s+([01]?\d|2[0-3])\s?h\s?([0-5]\d)(?!\d)/iu.exec(text);
    return other ? two(other[1]) + ':' + (other[2] || '00') : '';
  }
  if (m[3] && (+m[1] > 12 || !+m[1])) return '';
  const hour = !m[3] ? +m[1] : +m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0);
  return two(hour) + ':' + (m[2] || '00');
}
function namedZone(text) {
  const m = text.match(/\b[A-Za-z_]{2,}\/[A-Za-z_+-]+(?:\/[A-Za-z_]+)?\b|(?:UTC|GMT)?[+-]\d\d:\d\d\b|\b(?:UTC|GMT)\b|(?<=\d)Z\b/g);
  return m?.map((z) => zoneOf(z.replace(/^(UTC|GMT)(?=[+-])/, ''))).find(Boolean) || '';
}
const nextDay = (day, more = 1) => new Date(Date.parse(day + 'T12:00Z') + more * DAY).toISOString().slice(0, 10);
const dayName = (day) => new Date(day + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });
module.exports = { DAY, HOUR, local, instant, dateOf, dateNear, unsureDate, nextDay, clockOf, zoneOf, namedZone, dayName, airport };
