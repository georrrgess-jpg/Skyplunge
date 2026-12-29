// Read booking messages as text. Nothing from the message can request a visit to a website.
'use strict';
const { randomUUID } = require('node:crypto');
const { airport, instant, dateOf, clockOf, namedZone } = require('./time');
const clean = (s, n = 120) => String(s ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const confirmation = /\b(?:(?:booking|reservation|confirmation|record)\s*(?:ref(?:erence)?|locator|number|code|id|no\.?|#)?|ticket\s+(?:number|code|id)|PNR)\s*[:#-]\s*([A-Z\d][A-Z\d-]{3,30})\b|\b(?:PNR|record locator|booking reference|confirmation number)\s+([A-Z\d-]{4,30})\b/i;
const flight = /\b([A-Z]{2}|[A-Z]\d|\d[A-Z])[ -]?(\d{1,4}[A-Z]?)\b/;
const train = /\b(?:train|rail|Eurostar|Amtrak|TGV|ICE)\s*(?:no\.?|number|#)?\s*:?\s*([A-Z]{0,4}\s?\d{1,5})\b/i;
const heading = /^\s*(flight|train|hotel|ticket|event)(?:\s*(?:\d{1,2}\s*)?[:#-]|\s+(?=(?:[a-z0-9]{1,3}\s?)?\d)|$)/i;
const route = /\b([A-Z]{3})\s*(?:→|[-–—]>?|\b[Tt][Oo]\b)\s*([A-Z]{3})\b/;
const split = (s) => s.replace(/\r\n?/g, '\n').replace(/\n[ \t]+/g, '\n').split('\n').map((line) => clean(line, 500)).filter(Boolean);
const get = (rows, label) => rows.find((r) => label.test(r))?.replace(label, '').trim() || '';
const codeOf = (s) => { const m = confirmation.exec(s); return m ? m[1] || m[2] : ''; };
const probablyBooking = (s) => /\b(?:flight|airlines?|train|rail|amtrak|eurostar|hotel|stay|check-in|reservation|itinerary|booking|confirmation|e-?tickets?|boarding|departure|arrival)\b/i.test(s);
const departure = /^(?:depart(?:ure|ing|s)?|leave(?:s)?|check[ -]?in|starts?|doors(?: open)?|(?:event )?date(?: and time)?)\b\s*[:–-]?\s*/i;
const arrival = /^(?:arriv(?:al|ing|es?)|end(?:s)?|check[ -]?out)\b\s*[:–-]?\s*/i;
function moment(lines, re) {
  const i = lines.findIndex((s) => re.test(s) && (clockOf(s) || !/^(?:event )?date\b/i.test(s)));
  if (i < 0) return '';
  let row = lines[i].replace(re, '');
  for (const next of lines.slice(i + 1, i + 4)) {
    if (departure.test(next) || arrival.test(next) || /^[\w ]+:/.test(next) && !clockOf(next)) break;
    if (!dateOf(row) && dateOf(next) || !clockOf(row) && clockOf(next) || !namedZone(row) && namedZone(next)) row += ' ' + next;
    else break;
  }
  return row;
}
function parseOne(lines, common) {
  const whole = lines.join('\n'), title = lines[0] || '', first = title.match(heading)?.[1]?.toLowerCase();
  const kind = first === 'event' ? 'ticket' : first || (/\b(?:hotel|check[ -]?in|accommodation)\b/i.test(whole) && !/\bflight\b/i.test(whole) ? 'hotel' :
    train.test(whole) || /\b(?:train|railway)\b/i.test(whole) ? 'train' : /\b(?:flight|airport|airlines?)\b/i.test(whole) || route.test(whole) ? 'flight' : 'ticket');
  const travel = ['flight', 'train'].includes(kind);
  const segment = lines.find((s) => route.test(s)) || '';
  const pair = segment.match(route);
  const label = get(lines, /^(?:name|event|hotel|accommodation|venue|ticket)\s*:\s*/i);
  const number = (kind === 'flight' ? whole.match(flight)?.[0] : kind === 'train' ? whole.match(train)?.[1] : '')?.replace(/[ -]/g, '').toUpperCase() || '';
  const outer = (s) => clean(s).match(/^(?:.*\()?([A-Z]{3})(?:\)|$)/)?.[1] || s;
  const begin = moment(lines, departure) || lines.find((l) => clockOf(l)) || '';
  const end = moment(lines, arrival);
  const stop = (s) => s.match(/(?:^|\()([A-Z]{3})(?=\)|\s|$)/)?.[1] || '';
  const from = travel ? outer(get(lines, /^from\s*:\s*/i)) || pair?.[1] || stop(begin) : '';
  const to = travel ? outer(get(lines, /^to\s*:\s*/i)) || pair?.[2] || stop(end) : '';
  const startDay = dateOf(begin) || dateOf(whole);
  const endDay = dateOf(end);
  const time = clockOf(begin), last = clockOf(end);
  const zone = namedZone(begin) || namedZone(get(lines, /^(?:time ?zone|zone)\s*:\s*/i)) || airport(from);
  const endZone = namedZone(end) || airport(to) || (!travel || kind === 'train' ? zone : '');
  return {
    kind, number, from, to, title: clean(label || (travel && number ? (kind === 'flight' ? 'Flight ' : 'Train ') + number : title), 90),
    address: clean(get(lines, /^(?:street address|address|location|venue)\s*:\s*/i), 250), code: clean(codeOf(whole) || common, 36),
    start: startDay && time ? startDay + 'T' + time : '', zone,
    end: last && (endDay || startDay) ? (endDay || startDay) + 'T' + last : '', endZone,
    hint: clean(whole, 420), statusUrl: '',
  };
}
function parse(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 100000) throw Error('Paste up to 100,000 characters from a booking.');
  const blocks = [], lines = split(text).flatMap((s) => s.split(/\s+(?=(?:Depart(?:ure|s)|Arriv(?:al|es)|Check[ -]in|Check[ -]out|Booking reference|Address)\s*:)/i));
  let chunk = [];
  for (const line of lines) {
    if ((heading.test(line) && !/^(?:ticket|flight|train)\s+(?:number|code|no\.?)\b/i.test(line) &&
      chunk.some((r) => heading.test(r) || departure.test(r) || clockOf(r))) || /^(?:[-=]{3,})$/.test(line)) {
      if (chunk.length) blocks.push(chunk);
      chunk = [];
      if (/^(?:[-=]{3,})$/.test(line)) continue;
    }
    chunk.push(line);
    if (blocks.length >= 24) throw Error('Review up to 24 bookings at a time.');
  }
  if (chunk.length) blocks.push(chunk);
  const common = [...new Set(lines.slice(0, lines.findIndex((l) => heading.test(l))).map(codeOf).filter(Boolean))];
  return blocks.filter((b) => blocks.length === 1 || b.some((s) => clockOf(s) || heading.test(s) || dateOf(s)))
    .map((block) => parseOne(block, common.length === 1 ? common[0] : ''));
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
