'use strict';
// Calendars on PCs in other time zones: Outlook's times and whole days, and the days on which the clocks are changed.
// Node reads the zone once, so each of these runs in a process of its own.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', 'src', 'main', 'connect');
const ZONES = ['America/Los_Angeles', 'America/New_York', 'Europe/Berlin', 'Asia/Tokyo', 'Pacific/Auckland', 'UTC'];

/** Runs a function there and gives what it returns. */
function inZone(zone, fn, ...args) {
  const code = `(${fn})((name) => require(${JSON.stringify(ROOT)} + '/' + name), ...${JSON.stringify(args)}).then((v) => process.stdout.write(JSON.stringify(v)))`;
  const r = spawnSync(process.execPath, ['-e', code], { env: { ...process.env, TZ: zone }, encoding: 'utf8', timeout: 60000 });
  assert.equal(r.status, 0, `${zone}: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

const outlook = async (load, answers, doing) => {
  const { OutlookCalendar } = load('graph.js'), calls = [];
  const cal = new OutlookCalendar({ about: { who: 'Microsoft' }, async request(url, { method = 'GET', headers = {}, body }) {
    calls.push({ method, prefer: headers.Prefer, body: body && JSON.parse(body) });
    const got = answers[calls.length - 1] ?? { id: 'e', ...JSON.parse(body) };
    return { ok: true, status: 200, text: '1', json: () => got };
  } });
  const e = { title: 'x' }, ref = { id: 'e' };
  let told;
  if (doing === 'inspect') told = await cal.inspect(ref);
  if (doing === 'add' || doing === 'move') {
    const { readWhen } = load('calendar.js'), when = readWhen('2026-07-15 to 2026-07-16');
    told = cal.saved(await (doing === 'add' ? cal.add({ ...e, ...when }) : cal.change({ ref, start: 0 }, when)));
  }
  if (doing === 'day') {
    const { dayOf } = load('days.js');
    told = (await cal.events(dayOf('2026-07-15').getTime(), dayOf('2026-07-15', 1).getTime())).map((x) => x.title);
  }
  return { told, calls };
};
const graph = (start, end, more = {}) => ({ id: 'e', subject: 'x', start, end, ...more });
const t = (dateTime, timeZone = 'UTC') => ({ dateTime: `${dateTime}:00.0000000`, timeZone });

test('An Outlook event keeps its hour, whichever zone its times are written in', () => {
  const noon = Date.UTC(2026, 6, 15, 16); // noon in New York
  for (const here of ZONES) for (const [from, to] of [
    [t('2026-07-15T16:00'), t('2026-07-15T17:00')],
    [t('2026-07-15T12:00', 'Eastern Standard Time'), t('2026-07-15T13:00', 'Eastern Standard Time')],
    [t('2026-07-16T01:00', 'Asia/Tokyo'), t('2026-07-16T02:00', 'Tokyo Standard Time')],
    [t('2026-07-15T16:00', 'tzone://Microsoft/Utc'), t('2026-07-15T17:00', 'tzone://Microsoft/Utc')],
  ]) {
    const { told, calls } = inZone(here, outlook, [graph(from, to)], 'inspect');
    assert.deepEqual([told.start, told.end], [noon, noon + 3600e3], `${here}, ${from.timeZone}`);
    assert.equal(calls[0].prefer, 'outlook.timezone="UTC"');
  }
});

test('A whole day in Outlook stays on its date everywhere, also when it comes converted', () => {
  for (const here of ZONES) {
    for (const [e, why] of [
      [graph(t('2026-07-15T00:00'), t('2026-07-17T00:00')), 'as a date'],
      [graph(t('2026-07-15T00:00', 'Tokyo Standard Time'), t('2026-07-17T00:00', 'Tokyo Standard Time')), 'in its own zone'],
      [graph(t('2026-07-14T15:00'), t('2026-07-16T15:00')), 'converted from Tokyo'],
      [graph(t('2026-07-15T07:00'), t('2026-07-17T07:00')), 'converted from Los Angeles'],
      [graph(t('2026-07-14T11:00'), t('2026-07-16T11:00'), { originalStartTimeZone: 'UTC+13', originalEndTimeZone: 'UTC+13' }), 'converted from Tonga'],
    ]) {
      const { told } = inZone(here, outlook, [{ ...e, isAllDay: true }], 'inspect');
      assert.deepEqual([told.day, told.lastDay], ['2026-07-15', '2026-07-16'], `${here}, ${why}`);
    }
    for (const doing of ['add', 'move']) {
      const { told, calls } = inZone(here, outlook, [], doing);
      assert.deepEqual([told.day, told.lastDay], ['2026-07-15', '2026-07-16'], `${here}, ${doing}`);
      assert.deepEqual([calls[0].body.start, calls[0].body.end, calls[0].prefer], [{ dateTime: '2026-07-15T00:00:00', timeZone: 'UTC' }, { dateTime: '2026-07-17T00:00:00', timeZone: 'UTC' }, 'outlook.timezone="UTC"']);
    }
  }
});

test('Asked about one day, Outlook does not bring the holidays of the day before or after', () => {
  const day = (n) => ({ ...graph(t(`2026-07-${n}T00:00`), t(`2026-07-${n + 1}T00:00`)), subject: String(n), isAllDay: true });
  for (const here of ZONES) assert.deepEqual(inZone(here, outlook, [{ value: [day(14), day(15), day(16)] }], 'day').told, ['15'], here);
});

const answers = async (load, now, asked, events) => {
  Date.now = () => new Date(now).getTime();
  const { Skill } = load('skill.js'), { Calendars } = load('calendar.js'), done = [];
  const list = events.map(([title, start, end], i) => ({ uid: String(i), title, start: new Date(start).getTime(), end: new Date(end).getTime(), allDay: false, busy: true, place: '', text: '', others: [] }));
  const cal = { writable: true, events: async (from, to) => list.filter((e) => e.start < to && e.end > from), change: async (old, e) => done.push(new Date(e.start).getHours()) };
  const s = new Skill({ now: Date.now, calendars: new Calendars({ now: Date.now, accounts: () => [{ id: 'c', name: 'Work', cal }] }), mail: { list: async () => ({ mails: [], failed: [] }) }, hasMail: () => false, hasCalendar: () => true, openPage() {} });
  const told = [];
  for (const words of asked) told.push((await s.match(words, {})?.run())?.answer?.replace(/\u202f/g, ' ') ?? null);
  return { told, done };
};

test('On a day when the clocks are changed, nine o’clock is nine o’clock', () => {
  for (const [zone, days] of [
    ['America/Los_Angeles', ['2026-03-08', '2026-11-01']], ['America/New_York', ['2026-03-08', '2026-11-01']], ['Europe/Berlin', ['2026-03-29', '2026-10-25']],
    ['Pacific/Auckland', ['2026-04-05', '2026-09-27']], ['Asia/Tokyo', ['2026-03-08']],
  ]) for (const day of days) {
    const on = (hour) => `${day}T${hour}:00`, where = `${zone} ${day}`;
    const { told, done } = inZone(zone, answers, on('00:10'), [
      'when am I free today', 'am I free today at 3 pm', 'what do I have at 10 am', 'am I free today from 1 pm to 2 pm', 'do I have anything after 5 today', 'what do I have this morning', 'move my dentist to 4 pm', 'block off this afternoon',
    ], [['Dentist', on('10:00'), on('11:00')], ['Lunch', on('12:00'), on('13:00')], ['Dinner', on('19:00'), on('20:00')]]);
    assert.match(told[0], /between 9 AM and 6 PM/, where);
    assert.match(told[0], /from 9 AM to 10 AM.*from 1 PM/, where);
    assert.match(told[1], /free today at 3 PM/, where);
    assert.match(told[2], /Dentist, 10 AM to 11 AM/, where);
    assert.match(told[3], /free today from 1 PM to 2 PM/, where);
    assert.match(told[4], /Dinner at 7 PM, today after 5 PM/, where);
    assert.match(told[5], /10 AM Dentist/, where);
    assert.doesNotMatch(told[5], /Lunch/, where);
    assert.deepEqual(done, [16], where);
    assert.match(told[7], /^Today at 12 PM you already have Lunch/, where);
  }
});
