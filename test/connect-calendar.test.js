'use strict';
// Calendars by their private address: repeating events, time zones and changed times.
process.env.TZ = 'America/New_York';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parse, events } = require('../src/main/connect/ical');
const { IcalCalendar, Calendars, icalUrl, readWhen, readGuests, formUrl, lines, range } = require('../src/main/connect/calendar');
const { span, stamp, minutes, dayKey } = require('../src/main/connect/days');

const cal = (...entries) => parse(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Dana\\, work\r\n${entries.map((e, i) => (/^BEGIN/.test(e) ? e : `BEGIN:VEVENT\r\nUID:${i}@x\r\nSUMMARY:E\r\n${e.replace(/\n/g, '\r\n')}\r\nEND:VEVENT`)).join('\r\n')}\r\nEND:VCALENDAR\r\n`);
const at = (s) => new Date(s).getTime();
const when = (c, from, to) => events(c, at(from), at(to)).sort((a, b) => a.start - b.start).map((e) => (e.allDay ? e.day : stamp(e.start)));

test('"every Monday at 9" stays at 9 when the clocks change', () => {
  const c = cal('DTSTART;TZID=America/New_York:20261019T090000\nDTEND;TZID=America/New_York:20261019T093000\nRRULE:FREQ=WEEKLY;BYDAY=MO');
  assert.equal(c.name, 'Dana, work');
  assert.deepEqual(when(c, '2026-10-20T00:00', '2026-11-12T00:00'), ['2026-10-26 09:00', '2026-11-02 09:00', '2026-11-09 09:00']); // the change was on November 1
  // One kept in Berlin moves for somebody in New York, in the week when only one of them has changed.
  const b = cal('DTSTART;TZID=Europe/Berlin:20261005T150000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY');
  assert.deepEqual(when(b, '2026-10-19T00:00', '2026-11-03T00:00'), ['2026-10-19 09:00', '2026-10-26 10:00', '2026-11-02 09:00']);
});

test('one time left out, one moved, one called off, one added', () => {
  const c = cal(
    'BEGIN:VEVENT\r\nUID:s\r\nSUMMARY:Standup\r\nDTSTART;TZID=America/New_York:20261207T090000\r\nDTEND;TZID=America/New_York:20261207T091500\r\nRRULE:FREQ=DAILY;COUNT=6\r\nEXDATE;TZID=America/New_York:20261208T090000\r\nRDATE;TZID=America/New_York:20261220T100000\r\nEND:VEVENT',
    'BEGIN:VEVENT\r\nUID:s\r\nSUMMARY:Standup, later\r\nRECURRENCE-ID;TZID=America/New_York:20261209T090000\r\nDTSTART;TZID=America/New_York:20261209T140000\r\nDTEND;TZID=America/New_York:20261209T141500\r\nEND:VEVENT',
    'BEGIN:VEVENT\r\nUID:s\r\nSUMMARY:Standup\r\nSTATUS:CANCELLED\r\nRECURRENCE-ID:20261210T140000Z\r\nDTSTART:20261210T140000Z\r\nEND:VEVENT',
  );
  assert.deepEqual(when(c, '2026-12-01T00:00', '2026-12-31T00:00'), ['2026-12-07 09:00', '2026-12-09 14:00', '2026-12-11 09:00', '2026-12-12 09:00', '2026-12-20 10:00']);
  assert.equal(events(c, at('2026-12-09T00:00'), at('2026-12-10T00:00'))[0].title, 'Standup, later');
});

test('the rules that people use, each counted out', () => {
  const rule = (start, r, from = '2026-01-01T00:00', to = '2027-01-01T00:00') => when(cal(`DTSTART:${start}\nDURATION:PT1H\nRRULE:${r}`), from, to).map((s) => s.slice(5, 10));
  assert.deepEqual(rule('20260131T120000', 'FREQ=MONTHLY;COUNT=4'), ['01-31', '03-31', '05-31', '07-31']); // short months have no 31st
  assert.deepEqual(rule('20260130T120000', 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=3'), ['01-30', '02-27', '03-27']);
  assert.deepEqual(rule('20260113T120000', 'FREQ=MONTHLY;BYDAY=2TU;UNTIL=20260401'), ['01-13', '02-10', '03-10']);
  assert.deepEqual(rule('20260130T120000', 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=3'), ['01-30', '02-27', '03-31']);
  assert.deepEqual(rule('20260105T120000', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;COUNT=5'), ['01-05', '01-09', '01-19', '01-23', '02-02']);
  assert.deepEqual(rule('20240229T120000', 'FREQ=YEARLY', '2024-01-01T00:00', '2033-01-01T00:00'), ['02-29', '02-29', '02-29']);
  assert.deepEqual(rule('20260226T120000', 'FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=3'), ['02-26', '02-28', '03-31']);
  assert.deepEqual(rule('20260906T120000', 'FREQ=YEARLY;BYMONTH=11;BYDAY=4TH'), ['09-06', '11-26']);
  // Began decades ago, and is found at once all the same.
  const begin = Date.now();
  assert.equal(rule('19700105T120000', 'FREQ=DAILY', '2026-06-01T00:00', '2026-06-08T00:00').length, 7);
  assert.ok(Date.now() - begin < 200);
});

test('whole days are days wherever one is, and end the day before the file says', () => {
  const c = cal('DTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261227');
  const [e] = events(c, at('2026-12-26T00:00'), at('2026-12-27T00:00'));
  assert.deepEqual([e.allDay, e.day, e.lastDay, dayKey(new Date(e.end))], [true, '2026-12-24', '2026-12-26', '2026-12-27']);
  assert.equal(events(c, at('2026-12-27T00:00'), at('2026-12-28T00:00')).length, 0);
});

test('zones of Outlook count by the rules in the file or by their Windows name', () => {
  const zone = 'BEGIN:VTIMEZONE\r\nTZID:Customized Time Zone\r\nBEGIN:STANDARD\r\nDTSTART:16010101T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nRRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nRRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE';
  const c = cal(zone, 'DTSTART;TZID=Customized Time Zone:20260701T150000\nDURATION:PT1H', 'DTSTART;TZID=Customized Time Zone:20261215T150000\nDURATION:PT30M', 'DTSTART;TZID=Pacific Standard Time:20261216T090000\nDURATION:PT1H');
  assert.deepEqual(when(c, '2026-01-01T00:00', '2027-01-01T00:00'), ['2026-07-01 09:00', '2026-12-15 09:00', '2026-12-16 12:00']);
});

test('names that Windows has for zones are known all over the world', () => {
  const start = (zone) => when(cal(`DTSTART;TZID=${zone}:20260701T120000\nDURATION:PT1H`), '2026-06-30T00:00', '2026-07-03T00:00')[0];
  for (const [zone, here] of [['AUS Eastern Standard Time', '06-30 22:00'], ['E. South America Standard Time', '07-01 11:00'], ['Korea Standard Time', '06-30 23:00'], ['FLE Standard Time', '07-01 05:00'], ['US Mountain Standard Time', '07-01 15:00'], ['Newfoundland Standard Time', '07-01 10:30'], ['Pacific Standard Time (Mexico)', '07-01 15:00'], ['UTC-11', '07-01 19:00'], ['UTC', '07-01 08:00'], ['constructor', '07-01 12:00']]) assert.equal(start(zone), `2026-${here}`, zone);
  for (const zone of require('../src/main/connect/windows-zones').ALL.values()) assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: zone }), zone);
});

test('a night shift ends at the same hour every night, whatever the clocks did in its first one', () => {
  const ends = (start, r, from, to, more = 'DTEND') => events(cal(`DTSTART;TZID=America/New_York:${start}\n${more}\nRRULE:${r}`), at(from), at(to)).sort((a, b) => a.start - b.start).map((e) => stamp(e.end).slice(5));
  // The clocks go back on November 1 and forward on March 8.
  assert.deepEqual(ends('20261031T230000', 'FREQ=DAILY;COUNT=3', '2026-10-31T00:00', '2026-11-05T00:00', 'DTEND;TZID=America/New_York:20261101T070000'), ['11-01 07:00', '11-02 07:00', '11-03 07:00']);
  assert.deepEqual(ends('20260307T230000', 'FREQ=DAILY;COUNT=3', '2026-03-07T00:00', '2026-03-11T00:00', 'DTEND;TZID=America/New_York:20260308T070000'), ['03-08 07:00', '03-09 07:00', '03-10 07:00']);
  // A day is a day, 24 hours are 24 hours.
  assert.deepEqual(ends('20260307T090000', 'FREQ=DAILY;COUNT=1', '2026-03-07T00:00', '2026-03-11T00:00', 'DURATION:P1D'), ['03-08 09:00']);
  assert.deepEqual(ends('20260307T090000', 'FREQ=DAILY;COUNT=1', '2026-03-07T00:00', '2026-03-11T00:00', 'DURATION:PT24H'), ['03-08 10:00']);
  // A flight begins in one zone and ends in another.
  const [flight] = events(cal('DTSTART;TZID=America/New_York:20260701T180000\nDTEND;TZID=Europe/Berlin:20260702T080000'), at('2026-07-01T00:00'), at('2026-07-03T00:00'));
  assert.equal((flight.end - flight.start) / 3600e3, 8);
});

test('a series that was deleted from its first time on is gone, and a rule that makes no sense says so', () => {
  const around = ['2026-01-01T00:00', '2026-03-01T00:00'];
  assert.deepEqual(when(cal('DTSTART;TZID=America/New_York:20260105T090000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;UNTIL=20260105T135959Z'), ...around), []);
  assert.deepEqual(when(cal('DTSTART;VALUE=DATE:20260105\nRRULE:FREQ=WEEKLY;UNTIL=20260104'), ...around), []);
  // One that ends with its first time still has that one.
  assert.deepEqual(when(cal('DTSTART;TZID=America/New_York:20260105T090000\nDURATION:PT1H\nRRULE:FREQ=WEEKLY;UNTIL=20260105T140000Z'), ...around), ['2026-01-05 09:00']);
  assert.deepEqual(when(cal('DTSTART;VALUE=DATE:20260105\nRRULE:FREQ=WEEKLY;UNTIL=20260105'), ...around), ['2026-01-05']);
  const [odd, ...rest] = events(cal('DTSTART:20260105T090000\nDURATION:PT1H\nRRULE:FREQ=MONTHLY;BYDAY=MO,TU;BYSETPOS=0'), at(around[0]), at(around[1]));
  assert.deepEqual([odd.unsure, rest.length], [true, 0]);
  assert.deepEqual(when(cal('DTSTART;VALUE=DATE:20251231\nRRULE:FREQ=YEARLY;BYYEARDAY=366,0'), '2026-01-01T00:00', '2028-01-10T00:00'), []);
});

test('lines that were folded, escaped or broken do not matter', () => {
  const c = cal('SUMMARY:x\nLOCATION:Room 4\\, 2nd\n  floor\nDTSTART:20261222T150000Z\nDTEND:20261222T160000Z\nNONSENSE\nX-A;B="c:d;e":f');
  const [e] = events(c, at('2026-12-22T00:00'), at('2026-12-23T00:00'));
  assert.equal(e.place, 'Room 4, 2nd floor');
  assert.equal(stamp(e.start), '2026-12-22 10:00');
  assert.equal(parse('<html>Sign in</html>'), null);
});

// --- several calendars together ---
const NOW = at('2026-12-22T10:07');
const answer = (status, body = '', headers = {}) => new Response(status === 304 ? null : body, { status, headers });
const file = (...e) => `BEGIN:VCALENDAR\r\n${e.map((x, i) => `BEGIN:VEVENT\r\nUID:${i}@f\r\n${x.replace(/\n/g, '\r\n')}\r\nEND:VEVENT\r\n`).join('')}END:VCALENDAR`;
const WEEK = file(
  'SUMMARY:Standup\nDTSTART;TZID=America/New_York:20261201T093000\nDURATION:PT15M\nRRULE:FREQ=DAILY',
  'SUMMARY:Dentist\nLOCATION:Main St 5\nDTSTART:20261222T200000Z\nDTEND:20261222T210000Z',
  'SUMMARY:Review\nDTSTART:20261223T190000Z\nDTEND:20261223T203000Z',
  'SUMMARY:Focus\nTRANSP:TRANSPARENT\nDTSTART:20261223T160000Z\nDTEND:20261223T170000Z',
  'SUMMARY:Mia’s birthday\nDTSTART;VALUE=DATE:20261223',
);
function put(replies) {
  const asked = [], heard = [];
  const clock = { now: NOW };
  const fetch = async (url, o) => {
    asked.push(o.headers);
    const r = replies.length > 1 ? replies.shift() : replies[0];
    return typeof r === 'function' ? r() : r.clone();
  };
  const one = new IcalCalendar({ fetch, url: 'https://calendar.example.com/x.ics', title: 'Google Calendar', now: () => clock.now });
  const all = new Calendars({ accounts: () => [{ id: 'a', name: 'Google Calendar', cal: one }], told: (_a, e) => heard.push(e?.code || 'ok'), now: () => clock.now });
  return { all, one, asked, heard, clock };
}

test('free time is what lies between the things that take time', async () => {
  const { all } = put([answer(200, WEEK)]);
  const { days } = await all.free(at('2026-12-22T00:00'), at('2026-12-24T00:00'));
  assert.deepEqual(days.map((d) => d.gaps.map((g) => `${stamp(g.start).slice(11)}-${stamp(g.end).slice(11)}`)), [['10:15-15:00', '16:00-18:00'], ['09:00-09:30', '09:45-14:00', '15:30-18:00']]);
  assert.deepEqual(days[1].allDay.map((e) => e.title), ['Mia’s birthday']);
  const list = lines((await all.list(at('2026-12-22T00:00'), at('2026-12-23T00:00'))).events);
  assert.match(list, /^.+ 2026-12-22\n\d+ 09:30-09:45 Standup \(repeats\)\n\d+ 15:00-16:00 Dentist @ Main St 5$/);
});

test('a calendar is fetched once, then only asked whether it changed, and still there for a while when offline', async () => {
  const { all, asked, heard, clock } = put([answer(200, WEEK, { etag: '"1"' }), answer(304), () => Promise.reject(new TypeError('fetch failed')), answer(404)]);
  const today = () => all.list(at('2026-12-22T00:00'), at('2026-12-23T00:00'));
  await Promise.all([today(), today()]);
  await today();
  assert.equal(asked.length, 1);
  clock.now += 5 * 60e3;
  assert.equal((await today()).events.length, 2);
  assert.equal(asked[1]['If-None-Match'], '"1"');
  clock.now += 5 * 60e3;
  const stale = await today();
  assert.deepEqual([stale.events.length, stale.old], [2, NOW + 5 * 60e3]);
  await assert.rejects(today(), /no longer knows this address\. Copy the current one/);
  assert.equal(heard.at(-1), 'auth');
});

test('what cannot be changed says so and gives the page where it can, filled in', async () => {
  const { all } = put([answer(200, WEEK)]);
  const e = { ...readWhen('2026-12-24 15:00 for 45'), title: 'Tea & cake', place: '', text: '', guests: [] };
  assert.throws(() => all.target(e), (x) => x.code === 'readonly' && x.message.includes('text=Tea+%26+cake') && x.message.includes('dates=20261224T200000Z%2F20261224T204500Z'));
  const { events: [first] } = await all.list(at('2026-12-22T00:00'), at('2026-12-23T00:00'));
  assert.throws(() => all.changeable(first), /can only be read here/);
  assert.match(formUrl({ provider: 'outlook' }, { ...e, ...readWhen('2026-12-24') }), /^https:\/\/outlook\.live\.com\/.*allday=true/);
});

test('times are taken as they are meant, or not at all', () => {
  assert.equal(range(readWhen('2030-12-24 22:00-01:00')), 'Tuesday, December 24, 2030, 10 PM to Wednesday, December 25, 2030 1 AM');
  assert.deepEqual([readWhen('2026-12-24 to 2026-12-26').lastDay, (readWhen('2026-12-24T09:00', 30).end - readWhen('2026-12-24 09:00').start) / 60e3], ['2026-12-26', 30]);
  for (const bad of ['tomorrow', '2026-02-30', '2026-12-24 25:00', '2026-12-26 to 2026-12-24', '2026-12-24 9:00 for 0']) assert.throws(() => readWhen(bad), /not a time I know/);
  assert.throws(() => readGuests('Dana'), /not a mail address/);
  assert.equal(icalUrl('webcal://p1-cal.icloud.com/x'), 'https://p1-cal.icloud.com/x');
  assert.throws(() => icalUrl('http://example.com/x.ics'));
  const day = (s) => { const d = span(s, NOW); return d && [dayKey(new Date(d.from)), d.days]; }; // it is a Tuesday
  assert.deepEqual(['today', 'tomorrow', 'friday', 'this week', 'next week', 'the weekend', 'january 8', 'next friday', 'whenever', 'tuesday'].map(day), [['2026-12-22', 1], ['2026-12-23', 1], ['2026-12-25', 1], ['2026-12-22', 6], ['2026-12-28', 7], ['2026-12-26', 2], ['2027-01-08', 1], null, null, ['2026-12-29', 1]]);
  assert.deepEqual(['3', '9', '9:30 pm', 'noon', '15:00', '13 pm'].map(minutes), [900, 540, 1290, 720, 900, null]);
});
