// Read booking messages as text. Nothing from the message can request a visit to a website.
'use strict';
const { randomUUID } = require('node:crypto');
const { airport, instant, dateOf, clockOf, namedZone, unsureDate, nextDay, HOUR } = require('./time');
const clean = (s, n = 120) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const confirmation = /\b(?:(?:booking|reservation|confirmation|record)\s*(?:ref(?:erence)?|locator|number|code|id|no\.?|#)?|ticket\s+(?:number|code|id)|PNR|Buchungs(?:code|nummer|referenz)|r[ée]f[ée]rence(?: de r[ée]servation)?|code de r[ée]servation|localizador|c[óo]digo de reserva|codice (?:di )?prenotazione|boekings(?:code|nummer))\s*[:#-]\s*([A-Z\d][A-Z\d-]{3,30})\b|\b(?:PNR|record locator|booking reference|confirmation number)\s+([A-Z\d-]{4,30})\b/i;
// Two letters and some figures are often something else: a gate, a plane, a road. Airlines that are known count for more.
const flight = /(?<![A-Z\d/-])([A-Z]{2}|[A-Z]\d|\d[A-Z])[ -]?(\d{1,4}[A-Z]?)(?![A-Z\d:.]|-\d)/g;
const labelled = /\b(?:[Ff]light|FLIGHT|[Ff]lug|FLUG|[Vv]ol|VOL|[Vv]uelo|VUELO|[Vv]olo|VOLO|[Vv]lucht|[Vv]oo)\s*(?:[Nn]umber|[Nn]ummer|[Nn]o\.?|[Nn]r\.?|[Nn][°º]|#)?\s*[:#]?\s*((?:[A-Z]{2}|[A-Z]\d|\d[A-Z])[ -]?\d{1,4}[A-Z]?)\b/;
const airlines = new Set(('AA UA DL WN B6 BA LH AC AF KL EK QF AS VS SQ NK F9 HA G4 WS TS AM Y4 VB CM AV LA G3 AD AR JJ H2 IB VY I2 UX TP LX OS SN EW 4Y DE X3 FR U2 W6 W9 LS BY MT EI AZ ' +
  'SK DY D8 AY FI WF BT LO OK RO JU OU A3 PC TK XQ PS SU LY QR EY GF WY SV FZ G9 RJ ME MS AT TU ET KQ SA CX HX UO KA NH JL MM GK KE OZ 7C LJ TW BR CI JX CA CZ MU HU MF 3U 9C ZH HO TG FD PG VN VJ MH AK OD GA QG JT ID PR 5J TR AI 6E SG QP UK IX JQ VA NZ FJ').split(' '));
const beside = /(?:\b(?:gate|seat|terminal|aircraft|boeing|airbus|embraer|zone|group|row|room|car|coach|platform|suite|floor|exit|hall|zip|tel|usd|eur|gbp|total|price|sitz|platz|si[èe]ge|asiento|gleis|wagen|fare|apt|po box)\s*[:#]?\s*|[$€£]\s*)$/i;
const plane = /^(?:A[23]\d\d|B7\d\d|E1\d\d|E2\d\d|CRJ?\d|Q400)[A-Z]?$/;
const never = /^(?:AM|PM|AT|ON|IN|TO|OF|NO|OR|BY|IS|IT|WE|MY|US|EU|UK|ID|TV|PO|NR|CM|KG|KM|LB|ST|RD|GB|MB|T\d|\dH|\dK|\dT|\dN|\dS|\dR)$/;
function numberOf(text) {
  const said = labelled.exec(text);
  if (said) return said[1];
  const rest = text.replace(new RegExp(confirmation.source, 'gi'), ' ');
  const all = [...rest.matchAll(flight)].filter((m) => !beside.test(rest.slice(Math.max(0, m.index - 14), m.index)) && !plane.test(m[0].replace(/[ -]/g, '')));
  return (all.find((m) => airlines.has(m[1]) && !(never.test(m[1]) && / /.test(m[0]))) || all.find((m) => !never.test(m[1])) || [''])[0];
}
const train = /\b(?:train|rail|Eurostar|Amtrak|TGV|ICE|Zug|treno|tren|trein)\s*(?:no\.?|nr\.?|number|#)?\s*:?\s*([A-Z]{0,4}\s?\d{1,5})\b/i;
const heading = /^\s*(?:(?:outbound|inbound|return|connecting|onward)\s+)?(flight|flug|vol|vuelo|volo|vlucht|voo|train|zug|treno|tren|trein|h[oô]tel|ticket|event)(?:\s*(?:\d{1,2}\s*)?[:#-]|\s+(?=(?:[a-z0-9]{1,3}\s?)?\d)|$)/i;
const kinds = { flug: 'flight', vol: 'flight', vuelo: 'flight', volo: 'flight', vlucht: 'flight', voo: 'flight', zug: 'train', treno: 'train', tren: 'train', trein: 'train', 'hôtel': 'hotel', event: 'ticket' };
const kindOf = (line) => { const m = heading.exec(line)?.[1].toLowerCase(); return m && (kinds[m] || m); };
// Three capital letters are also a weekday, a month or a currency.
const words = new Set(('MON TUE WED THU FRI SAT SUN JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC USD EUR GBP CHF CAD AUD JPY SEK NOK DKK PLN CZK INR SGD HKD NZD ' +
  'VAT TAX PNR REF NON NOT THE AND FOR YOU ALL ANY NEW ONE TWO DAY VIP PDF APP WEB URL FAQ PIN SMS TEL FAX GMT UTC CET EST PST CST MST BST ETA ETD ARR DEP DIR MIN MAX ADT CHD INF').split(' '));
const stopCode = (s) => s && !words.has(s) ? s : '';
const pairs = [
  /(?<![A-Z\d-])([A-Z]{3})\s*(?:→|[-–—]>?|\b[Tt][Oo]\b)\s*([A-Z]{3})(?![A-Z\d-])/g,
  /\(([A-Z]{3})\)\s*(?:→|[-–—]>?|to|nach|vers|naar|a|à)\s*[\p{L} .,'’-]{2,50}\(([A-Z]{3})\)/gu,
];
function routeOf(text) {
  const all = pairs.flatMap((re) => [...text.matchAll(re)]).map((m) => [m[1], m[2]]).filter(([a, b]) => a !== b && stopCode(a) && stopCode(b));
  return all.find((pair) => pair.every(airport)) || all[0];
}
const split = (s) => s.replace(/\r\n?/g, '\n').replace(/\n[ \t]+/g, '\n').split('\n').map((line) => clean(line, 500)).filter(Boolean);
// "From:" at the head of a forwarded message is a person, not a stop.
const get = (rows, label) => rows.find((r) => label.test(r) && !r.includes('@'))?.replace(label, '').trim() || '';
const codeOf = (s) => {
  const m = confirmation.exec(s), code = m ? m[1] || m[2] : '';
  return /\d/.test(code) || code === code.toUpperCase() ? code : ''; // "Booking: confirmed" is no code
};
const probablyBooking = (s) => /\b(?:flights?|airlines?|train|rail|amtrak|eurostar|hotel|stay|check-in|reservation|itinerary|booking|confirmation|e-?tickets?|boarding|departure|arrival|flug|buchung|reise|vol|vuelo|reserva|volo|prenotazione|vlucht|boeking)\b|r[ée]servation|buchungsbest/i.test(s);
const leaving = /^(?:depart(?:ure|ing|s)?|leave(?:s)?|abflug|abfahrt|d[ée]part|salida|partenza|partida|vertrek|avg[åa]ng)(?!\p{L})/iu;
const departure = /^(?:depart(?:ure|ing|s)?|leave(?:s)?|abflug|abfahrt|d[ée]part|salida|partenza|partida|vertrek|avg[åa]ng|check[ -]?in|anreise|starts?|doors(?: open)?|(?:event )?date(?: and time)?|datum|fecha)(?!\p{L})(?:\s+(?:date|time|airport|station|city|day))?\s*[:–-]?\s*/iu;
const arrival = /^(?:arriv(?:al|ing|es?)|ankunft|arriv[ée]e|llegada|arrivo|chegada|aankomst|ankomst|end(?:s)?|check[ -]?out|abreise)(?!\p{L})(?:\s+(?:date|time|airport|station|city|day))?\s*[:–-]?\s*/iu;
const notTravel = /^(?:book(?:ed|ing)|issu(?:ed|e)|order(?:ed)?|purchased?|invoice|paid|payment|created|sent|printed|valid|expires?|date of (?:issue|birth)|gebucht|ausgestellt|rechnung|[ée]mis)\b/i;
const word = (s) => /^\p{L}+/u.exec(s)?.[0].toLowerCase();
function moment(lines, re) {
  const hits = lines.flatMap((s, i) => re.test(s) && (clockOf(s) || !/^(?:event )?date\b/i.test(s)) ? [i] : []);
  const from = (i) => {
    let row = lines[i].replace(re, '');
    // Some airlines put the date, the time and the airport in lines of their own, under the same word.
    const add = (next) => {
      if (!(!dateOf(row) && dateOf(next) || !clockOf(row) && clockOf(next) || !namedZone(row) && namedZone(next))) return false;
      row += ' ' + next;
      return true;
    };
    for (const next of lines.slice(i + 1, i + 4)) {
      if (departure.test(next) || arrival.test(next) || /^[\w ]+:/.test(next) && !clockOf(next)) break;
      if (!add(next)) break;
    }
    if (!clockOf(row) || !dateOf(row)) for (const j of hits) if (j !== i && word(lines[j]) === word(lines[i])) add(lines[j].replace(re, ''));
    return row;
  };
  const rows = hits.map(from);
  return rows.find(clockOf) || rows[0] || '';
}
/** "+1" or "next day" behind an arrival time. */
const later = (s) => /(?:^|[\s(\d])\+\s?([12])(?!\d|:)(?:\s*(?:days?|tage?|jours?|d[ií]as?))?/i.exec(s)?.[1] || (/\bnext day\b|\bfolgetag\b|\blendemain\b|d[ií]a siguiente|giorno (?:dopo|successivo)/i.test(s) ? 1 : 0);
/**
 * The day of an arrival that only has a time. The time zones settle it: one day alone gives a journey of less than 24 hours.
 * Without them the day of departure stays, and the review asks when that cannot be.
 */
function arrivalDay(row, start, zone, time, endZone) {
  const day = start.slice(0, 10);
  if (+later(row)) return nextDay(day, +later(row));
  if (!zone || !endZone) return day;
  try {
    const begin = instant(start, zone);
    return [0, 1, -1].map((n) => nextDay(day, n)).find((d) => {
      const length = instant(d + 'T' + time, endZone) - begin;
      return length > 0 && length < 24 * HOUR;
    }) || day;
  } catch { return day; }
}
function parseOne(lines, common, before) {
  const whole = lines.join('\n'), title = lines[0] || '', first = lines.map(kindOf).find(Boolean);
  const code = numberOf(whole), pair = lines.map(routeOf).find(Boolean);
  const stops = new Set([...whole.matchAll(/(?<![A-Z\d])[A-Z]{3}(?![A-Z\d])/g)].map(([s]) => s).filter((s) => stopCode(s) && airport(s)));
  const kind = first || (code && (pair || stops.size > 1) && airlines.has(code.slice(0, 2)) ? 'flight' :
    /\b(?:hotel|check[ -]?in|accommodation)\b/i.test(whole) && !/\bflight\b/i.test(whole) ? 'hotel' :
    train.test(whole) || /\b(?:train|railway)\b/i.test(whole) ? 'train' : /\b(?:flight|airport|airlines?)\b/i.test(whole) || pair ? 'flight' :
      before && lines.some((s) => leaving.test(s)) ? before : 'ticket');
  const travel = ['flight', 'train'].includes(kind);
  const label = get(lines, /^(?:name|event|h[oô]tel|accommodation|venue|ticket)\s*:\s*/i);
  const number = (kind === 'flight' ? code : kind === 'train' ? whole.match(train)?.[1] : '')?.replace(/[ -]/g, '').toUpperCase() || '';
  const outer = (s) => stopCode(clean(s).match(/^(?:.*\()?([A-Z]{3})(?:\)|$)/)?.[1]) || s;
  const stop = (s) => [...s.matchAll(/(?:^|\(|\s)([A-Z]{3})(?=\)|\s|,|$)/g)].map((m) => m[1]).find((c) => stopCode(c) && airport(c)) || stopCode(s.match(/(?:^|\()([A-Z]{3})(?=\)|\s|$)/)?.[1]);
  let begin = moment(lines, departure), end = moment(lines, arrival);
  if (!begin) {
    const i = lines.findIndex((l) => clockOf(l));
    begin = lines[i] || '';
    // "20:00 New York (JFK)" above "08:00 London (LHR)", or both in one line. Only when each time has a stop of its own.
    const halves = begin.split(/\s*(?:→|[-–—]>|\s[-–—]\s|\bto\b)\s*/), next = lines[i + 1] || '';
    if (travel && !end) {
      if (halves.length === 2 && halves.every((s) => clockOf(s) && stop(s))) [begin, end] = halves;
      else if (stop(begin) && clockOf(next) && stop(next) && stop(next) !== stop(begin)) end = next;
    }
  }
  const from = travel ? outer(get(lines, /^(?:from|origin|von|de|da|desde|van|departure airport)\s*:\s*/i)) || pair?.[0] || stop(begin) : '';
  const to = travel ? outer(get(lines, /^(?:to|destination|nach|[àa]|hasta|para|naar|arrival airport)\s*:\s*/i)) || pair?.[1] || stop(end) : '';
  // A day that can be two days stays empty. The user is asked, and no other date in the message stands in for it.
  const anywhere = () => { const rows = lines.filter((s) => !notTravel.test(s)); return rows.some(unsureDate) ? '' : dateOf(rows.find((s) => dateOf(s)) || ''); };
  const startDay = dateOf(begin) || (unsureDate(begin) ? '' : anywhere());
  const time = clockOf(begin), last = clockOf(end);
  const zone = namedZone(begin) || namedZone(get(lines, /^(?:time ?zone|zone)\s*:\s*/i)) || airport(from);
  const endZone = namedZone(end) || airport(to) || (!travel || kind === 'train' ? zone : '');
  const start = startDay && time ? startDay + 'T' + time : '';
  const endDay = dateOf(end) || (unsureDate(end) ? '' : travel && start && last ? arrivalDay(end, start, zone, last, endZone) : startDay);
  return {
    kind, number, from, to, title: clean(label || (travel && number ? (kind === 'flight' ? 'Flight ' : 'Train ') + number : title), 90),
    address: clean(get(lines, /^(?:street address|address|location|venue|adresse?|direcci[óo]n|indirizzo)\s*:\s*/i), 250), code: clean(codeOf(whole) || common, 36),
    start, zone, end: last && endDay ? endDay + 'T' + last : '', endZone,
    hint: clean(whole, 420), statusUrl: '',
  };
}
/** Whether a line begins another leg although nothing says "Flight" again. Only once the leg before it has both its times. */
function anotherLeg(line, chunk) {
  const timed = (re) => chunk.some((s) => re.test(s) && clockOf(s));
  const flown = chunk.some(routeOf) || numberOf(chunk.join('\n')), clocks = chunk.filter((s) => clockOf(s)).length;
  const both = timed(leaving) && timed(arrival) || flown && !chunk.some((s) => leaving.test(s)) && clocks > 1;
  if (!both) return false;
  const number = numberOf(line).replace(/[ -]/g, ''), route = routeOf(line);
  if (number && line.replace(/[ -]/g, '').startsWith(number) && airlines.has(number.slice(0, 2)) && !chunk.join('\n').replace(/[ -]/g, '').includes(number)) return true;
  if (route && line.indexOf(route[0]) < 40 && !chunk.map(routeOf).some((r) => r?.join() === route.join())) return true;
  if (leaving.test(line) && timed(leaving)) return true;
  return !!dateOf(line) && !clockOf(line) && /^(?:\p{L}{2,10}\.?,?\s+)?[\d\p{L}.,/ -]{6,28}$/u.test(line) && !departure.test(line) && !arrival.test(line) && !notTravel.test(line);
}
function parse(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 100000) throw Error('Paste up to 100,000 characters from a booking.');
  const blocks = [], lines = split(text).flatMap((s) => s.split(/\s+(?=(?:Depart(?:ure|s)|Arriv(?:al|es)|Abflug|Ankunft|D[ée]part|Arriv[ée]e|Salida|Llegada|Partenza|Arrivo|Check[ -]in|Check[ -]out|Booking reference|Address)\s*:)/i));
  let chunk = [];
  for (const line of lines) {
    if ((heading.test(line) && !/^(?:ticket|flight|train)\s+(?:number|code|no\.?)\b/i.test(line) &&
      chunk.some((r) => heading.test(r) || departure.test(r) || clockOf(r))) || /^(?:[-=]{3,})$/.test(line) || anotherLeg(line, chunk)) {
      if (chunk.length) blocks.push(chunk);
      chunk = [];
      if (/^(?:[-=]{3,})$/.test(line)) continue;
    }
    chunk.push(line);
    if (blocks.length >= 24) throw Error('Review up to 24 bookings at a time.');
  }
  if (chunk.length) blocks.push(chunk);
  const common = [...new Set(lines.slice(0, lines.findIndex((l) => heading.test(l))).map(codeOf).filter(Boolean))];
  let before = '';
  return blocks.filter((b) => blocks.length === 1 || b.some((s) => clockOf(s) || heading.test(s) || dateOf(s)))
    .map((block) => {
      const row = parseOne(block, common.length === 1 ? common[0] : '', before);
      before = ['flight', 'train'].includes(row.kind) ? row.kind : '';
      return row;
    });
}
function reviewed(raw) {
  const kind = raw?.kind;
  if (!['flight', 'train', 'hotel', 'ticket'].includes(kind)) throw Error('Choose a booking type.');
  const take = (key, n) => clean(raw[key], n);
  const row = { id: randomUUID(), kind, title: take('title', 90), number: take('number', 20).toUpperCase().replace(/\s/g, ''),
    from: take('from', 80), to: take('to', 80), address: take('address', 250), code: take('code', 36),
    start: take('start', 25), zone: take('zone', 70), end: take('end', 25), endZone: take('endZone', 70) };
  if (!row.title) throw Error('Give the booking a name.');
  if (row.kind === 'flight' && !/^(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?$/.test(row.number)) throw Error('Check the flight number, for example AA123.');
  if (['flight', 'train'].includes(kind) && !(row.from && row.to && row.end && row.endZone)) throw Error('Check both stops, times and time zones.');
  row.begin = instant(row.start, row.zone);
  row.finish = row.end ? instant(row.end, row.endZone || (row.endZone = row.zone)) : row.begin;
  if (row.end && row.finish <= row.begin) throw Error('Check the arrival date and time zones. An overnight journey may arrive the next day.');
  if (kind === 'flight' && raw.statusUrl?.trim()) {
    row.statusUrl = require('./status').statusAddress(raw.statusUrl, row.number, row.code);
    if (!row.statusUrl) throw Error('Use a public flight status page on this airline’s own site. Leave out booking codes, names and sign-in links.');
  }
  return row;
}

// The file picker supplies bytes. Skip attachments, nested messages and remote resources.
function email(bytes, depth = 0) {
  if (depth > 6 || bytes.length > 2000000) throw Error('Choose a small booking email or paste its text.');
  const mime = require('../connect/mime');
  const text = bytes.toString('latin1'), gap = /\r?\n\r?\n/.exec(text);
  if (!gap) return depth ? '' : bytes.toString('utf8');
  const head = text.slice(0, gap.index).replace(/\r?\n[ \t]/g, ' '), body = text.slice(gap.index + gap[0].length);
  if (/^content-disposition:\s*attachment|^content-type:.*\bname=/im.test(head)) return '';
  const type = head.match(/^content-type:\s*(.+)/im)?.[1] || 'text/plain';
  if (/^multipart\//i.test(type)) {
    const boundary = type.match(/\bboundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i);
    if (!boundary) return '';
    const children = body.split('--' + (boundary[1] || boundary[2])).slice(1, 32).filter((s) => !s.startsWith('--'));
    const pieces = children.map((s) => email(Buffer.from(s.replace(/^\r?\n/, ''), 'latin1'), depth + 1)).filter(Boolean);
    return /^multipart\/alternative/i.test(type) ? pieces[0] || '' : pieces.join('\n');
  }
  if (!/^text\/(?:plain|html)\b/i.test(type)) return '';
  const encoding = head.match(/^content-transfer-encoding:\s*(.+)/im)?.[1];
  const decoded = mime.decode(mime.unpack(Buffer.from(body, 'latin1'), encoding), type.match(/charset="?([^";\s]+)/i)?.[1] || 'utf-8');
  return /^text\/html/i.test(type) ? mime.fromHtml(decoded) : decoded;
}
module.exports = { parse, reviewed, email, clean, probablyBooking };
