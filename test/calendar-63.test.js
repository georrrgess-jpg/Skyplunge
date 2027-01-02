'use strict';
// Local voice and private page round trips with a pretend encrypted store.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.TZ = 'America/Toronto';
const setup = require('../src/main/parts/calendar');
const { direct } = require('../src/main/daily/common');
const { command, entry } = require('../src/main/calendar/voice');
const { period } = require('../src/main/calendar/dates');
const { defaults, event, range } = require('../src/main/calendar/events');
const { intervals, openings, conflicts } = require('../src/main/calendar/planner');

const ms = (s) => +new Date(s);
const now = ms('2026-12-27T10:00');
const day = '2026-12-28';
function fixture(t, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendar-63-'))) {
  let page, account = 'a', focused = true, writable = true;
  const talk = Object.assign(new EventEmitter(), { use() {} });
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => focused });
  const agent = {}, parts = {}, messages = [];
  const ctx = { talk, parts, agent, settings: { key: () => account }, app: { getPath: () => dir },
    home: { window: () => win, page: (_, handlers) => { page = handlers; }, open() {}, tell: (_, data) => messages.push(data) },
    electron: { safeStorage: { isEncryptionAvailable: () => writable, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
    onQuit(fn) { t.after(fn); } };
  setup(ctx);
  let id = page.enter();
  const call = (name, data) => page[name]({ id, data });
  const view = (opts = {}) => call('view', opts);
  return { view, agent, parts, talk, dir, call, messages, say: (s) => direct(talk, s, 'spoken')?.run(),
    save: (data) => call('save', { revision: view().revision, item: { day, time: '10:00', title: 'Private appointment', ...data } }),
    change(key) { account = key; talk.emit('account-changed'); id = page.enter(); },
    focus(yes) { focused = yes; }, allow(yes) { writable = yes; } };
}
test.beforeEach((t) => t.mock.timers.enable({ apis: ['Date'], now }));

test('specific dates, week start, leap day, clock changes and ambiguous times', () => {
  assert.equal(period('the day after tomorrow', now).day, '2026-12-29');
  assert.equal(period('next week', now, 1).day, day);
  assert.equal(period('next week', now, 0).day, '2027-01-03');
  assert.equal(period('yesterday', now).day, '2026-12-26');
  assert.equal(period('February 29, 2028', now).day, '2028-02-29');
  assert.equal(period('February 29, 2027', now), undefined);
  assert.equal(period('Friday, January 7, 2027', now), undefined);
  const spring = range('2027-03-14', 'day'), fall = range('2027-11-07', 'day');
  assert.equal(spring.to - spring.from, 23 * 3600e3);
  assert.equal(fall.to - fall.from, 25 * 3600e3);
  const parse = (s) => entry(s, now, 'rose');
  assert.equal(parse('a 30-minute meeting tomorrow at 2 pm').minutes, 30);
  assert.equal(parse('rehearsal tomorrow from 9 to 10 PM').time, '21:00');
  assert.equal(parse('review tomorrow from 01:00 to 02:00').time, '01:00');
  assert.equal(parse('review tomorrow at 10 am for 1.5 hours').minutes, 90);
  assert.equal(parse('rehearsal June 1 2027 June 2 2027 at 5 pm'), undefined);
  assert.equal(parse('meeting tomorrow from 9 AM to 2 PM').minutes, 300);
  for (const text of ['call tomorrow or Friday at 2 pm', 'review tomorrow at 9 am at 11 am',
    'review tomorrow at 27:00', 'review on March 14, 2027 at 2:30 AM', 'review tomorrow for 30 minutes',
    'review Friday, January 7, 2027 at 10 am', 'review next week', 'review all day tomorrow at 9 am',
    'review tomorrow from 5 pm to 3 pm', 'review tomorrow at 10 am for 30 hours'])
    assert.equal(parse(text), undefined, text);
});

test('overlapping, touching and overnight events block exactly the right minutes', () => {
  const items = [['23:30', 600, '2026-12-27'], ['09:15', 45], ['10:00', 30], ['13:00', 60]].map(([time, minutes, d], id) =>
    ({ ...event({ title: 'Busy', day: d || day, time, minutes }), id }));
  const rows = intervals(items, range(day, 'day'));
  assert.equal(rows.length, 4);
  assert.equal(conflicts(rows).size, 2);
  const gaps = openings(rows, day, defaults, now, 60).gaps;
  assert.deepEqual(gaps.map((g) => [g.start, g.end]), [['10:30', '13:00'], ['14:00', '17:00']].map((pair) => pair.map((v) => ms(day + 'T' + v))));
  const all = intervals([{ ...event({ title: 'All day', day }), id: 'day' }], range(day, 'day'));
  assert.equal(openings(all, day, defaults, now).gaps.length, 0);
});

test('private queries, context, moves, time-only edits, locations and duration changes', (t) => {
  const b = fixture(t);
  b.say('Open my calendar for January 7, 2027');
  assert.equal(b.view().day, '2027-01-07');
  const lines = [
    b.say('Add a private appointment tomorrow at 10 am for 45 minutes'),
    b.say('What’s on my calendar tomorrow?'), b.say('Am I free tomorrow at 10:15 AM?'),
    b.say('Find me an hour tomorrow'), b.say('What’s my next event?'),
    b.say('Move it to Tuesday at 3 pm'), b.say('Move it to four pm'),
    b.say('Change the location of it to Private room'), b.say('Extend it by 15 minutes'),
    b.say('Rename it to Private session'),
  ];
  assert.ok(lines.every(Boolean), JSON.stringify(lines));
  assert.equal(lines[1].answer, 'Tomorrow: 10 AM Private appointment.');
  assert.equal(lines[2].answer, 'No, tomorrow at 10:15 AM you have Private appointment, until 10:45 AM.');
  assert.match(lines[3].answer, /You’re free tomorrow from 10:45 AM to 5 PM|free tomorrow from/);
  const state = b.view();
  assert.equal(state.items.length, 1);
  const item = state.items[0];
  assert.deepEqual([item.day, item.time, item.minutes, item.title, item.place], ['2026-12-29', '16:00', 60, 'Private session', 'Private room']);
  assert.doesNotMatch(JSON.stringify(b.messages), /private/i);
  t.mock.timers.tick(4 * 60000);
  b.focus(false);
  assert.equal(b.say('move it to Wednesday').answer, 'Private session is Wednesday at 4 PM now.');
  t.mock.timers.tick(5 * 60000 + 1);
  assert.equal(b.say('move it to Thursday'), undefined);
});

test('ambiguous, stale, recurring, unfocused, unavailable and rejected changes have no side effects', async (t) => {
  const b = fixture(t);
  b.save({}); b.save({ time: '12:00' });
  assert.match(b.say('Cancel my private appointment').answer, /more than one/);
  assert.match(b.say('Move my private appointment to Tuesday').answer, /more than one/);
  b.save({ title: 'Yoga lesson', repeat: 'weekly' });
  assert.match(b.say('Cancel my yoga lesson').answer, /series/);
  const asks = [];
  let resolve;
  b.agent.askApproval = (q, options) => new Promise((done) => { resolve = done; asks.push({ q, options }); });
  const pending = () => b.say('Cancel my private appointment tomorrow at 10 am');
  let result = pending();
  assert.equal(asks.length, 1);
  assert.equal(asks[0].options.local, true);
  assert.match(asks[0].q, /^Delete Private appointment, tomorrow at 10 AM/, 'the question says what it is about');
  resolve({ yes: false });
  assert.match((await result).answer, /kept/);
  result = pending();
  b.call('color', { revision: b.view().revision, color: 'teal' });
  resolve({ yes: true });
  assert.match((await result).answer, /Nothing was deleted/);
  result = pending();
  b.change('b'); b.change('a');
  resolve({ yes: true });
  assert.match((await result).answer, /Nothing was deleted/);
  assert.equal(b.view().items.length, 3);
  result = pending();
  b.focus(false); // the yes may come from the bar, with another window in front; what counts is that the event is the same
  resolve({ yes: true });
  assert.equal((await result).answer, 'Deleted Private appointment.', 'it had no reminder');
  b.focus(true);
  assert.equal(b.view().items.length, 2);
  b.allow(false);
  assert.doesNotMatch(b.say('Move my private appointment to next Thursday').answer, /Moved/);
  assert.equal(b.view().items.find((item) => item.repeat === 'once').day, day);
});

test('preferences are validated, encrypted per account, retained on restart and reset with clear', (t) => {
  const b = fixture(t);
  const prefs = { ...defaults, mode: 'day', clock: '24', first: 1, minutes: 45, density: 'compact', start: 8, end: 16 };
  assert.throws(() => b.call('preferences', { revision: 0, prefs: { ...prefs, end: 7 } }), /later/);
  b.call('preferences', { revision: 0, prefs });
  assert.throws(() => b.call('preferences', { revision: 0, prefs }), /changed/);
  assert.equal(b.view().mode, 'day');
  assert.equal(b.view({ day, mode: 'week', first: 0 }).from, ms(day + 'T00:00'));
  b.say('Add math lesson tomorrow at 9 am');
  assert.equal(b.view().items[0].minutes, 45);
  assert.doesNotMatch(fs.readFileSync(path.join(b.dir, 'calendar-private.json'), 'utf8'), /compact|math lesson/i);
  b.change('b');
  assert.deepEqual(b.view().prefs, defaults);
  const c = fixture(t, b.dir);
  assert.deepEqual(c.view().prefs, prefs);
  c.call('clear', { revision: 0 });
  assert.deepEqual(c.view().prefs, defaults);
});

test('linked calendars retain their own lookup and edit routes', (t) => {
  const b = fixture(t);
  b.parts.connections = { has: () => true };
  for (const s of ['What’s on my calendar today?', 'Show me my calendar for tomorrow', 'Am I free tomorrow?', 'Move the dentist to Friday', 'Cancel my next appointment',
    'Open Outlook Calendar', 'Add tea to Google Calendar tomorrow', 'Add a task tomorrow at 3 pm', 'Email my calendar to someone'])
    assert.equal(b.say(s), undefined, s);
  assert.match(b.say('What’s on my local calendar today?').answer, /Nothing in your calendar on this PC/);
  assert.equal(command('Delete the appointment file'), undefined);
  assert.equal(command('Move my meeting notes to Friday'), undefined);
});

test('connected calendars have their names and a color of their own that stays from week to week', async (t) => {
  const b = fixture(t), of = (day, more) => ({ title: 'Busy', start: ms(day + 'T10:00'), end: ms(day + 'T11:00'), account: { id: 'a@b', provider: 'google', name: 'Someone' }, ...more });
  let events = [of('2026-12-28', { calendar: 'Work', color: '#0b8043' }), of('2026-12-29', { calendar: 'Family', color: 'red; x' }), of('2026-12-30'), of('2026-12-31', { account: { id: 'c', provider: 'google' } })];
  b.parts.connections = { has: () => true, calendars: { accounts: () => [{ id: 'a@b' }], list: async () => ({ events, failed: [] }) } };
  const see = (day) => b.call('sources', { day, mode: 'week', first: 1, linked: true });
  const first = await see('2026-12-28'), color = (r, name) => r.calendars.find((c) => c.name === name)?.color;
  assert.deepEqual(first.calendars.map((c) => c.name).sort(), ['Family', 'Google', 'Google 2', 'Work'], 'the main calendar has the name of its provider');
  assert.equal(new Set(first.calendars.map((c) => c.color)).size, 4, 'no two are alike');
  assert.ok(!first.calendars.some((c) => c.color === 'blue'), 'and none has the color of new events of one’s own');
  assert.deepEqual(first.dates.map((d) => [d.source, d.tint]), [['Work', '#0b8043'], ['Family', undefined], ['Google', undefined], ['Google 2', undefined]], 'a color is only taken when it is one');
  assert.doesNotMatch(JSON.stringify(first), /a@b|Someone/);
  events = [of('2027-01-05', { calendar: 'Family' })];
  assert.equal(color(await see('2027-01-04'), 'Family'), color(first, 'Family'), 'the week after, alone');
});

test('what else is shown is remembered, and choices saved by an older Bob still count', (t) => {
  const b = fixture(t), { linked, tasks, ...old } = { ...defaults, mode: 'week' };
  assert.deepEqual([linked, tasks], [true, false], 'connected calendars are shown unless one says otherwise');
  b.call('preferences', { revision: 0, prefs: old });
  assert.deepEqual([b.view().prefs.mode, b.view().prefs.linked, b.view().prefs.tasks], ['week', true, false]);
  b.call('preferences', { revision: 1, prefs: { ...old, linked: false, tasks: true } });
  assert.deepEqual([b.view().prefs.linked, b.view().prefs.tasks], [false, true]);
  assert.throws(() => b.call('preferences', { revision: 2, prefs: { ...old, linked: 'yes' } }), /preferences/);
});

test('blocks: where they begin and end in a day, and which stand side by side', async () => {
  const { place, pack } = await import('../src/renderer/home/calendar-hours.js');
  const row = (from, to, d = day) => ({ time: '1', start: ms(d + 'T' + from), end: ms((to.includes('T') ? '' : d + 'T') + to) });
  const at = (r, d = day) => { const { from, to } = place(r, d); return [from, to]; };
  assert.deepEqual(at(row('09:15', '10:00')), [555, 600]);
  assert.deepEqual(at(row('22:30', '2026-12-29T07:30')), [1350, 1440], 'a night train goes to the end of its day');
  assert.deepEqual(at(row('22:30', '2026-12-29T07:30'), '2026-12-29'), [0, 450], 'and on in the next one');
  const lanes = pack([[540, 600], [540, 630], [600, 660], [700, 760], [710, 720]].map(([from, to]) => ({ from, to })));
  assert.deepEqual(Object.fromEntries(lanes.map((r) => [r.from + '-' + r.to, r.lane + ' of ' + r.lanes])),
    { '540-630': '0 of 2', '540-600': '1 of 2', '600-660': '1 of 2', '700-760': '0 of 2', '710-720': '1 of 2' }, 'the longer one first, and a lane is used again when it is free');
  assert.deepEqual(pack([{ from: 60, to: 120 }, { from: 120, to: 180 }]).map((r) => r.lanes), [1, 1], 'those that only touch have the whole width each');
});
