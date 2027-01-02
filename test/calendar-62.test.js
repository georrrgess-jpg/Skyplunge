'use strict';
// Bob's calendar on a synthetic PC, with a real Session and a pretend vault.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
process.env.TZ = 'America/Toronto';
const { event, range, occurrences, reminder } = require('../src/main/calendar/events');
const { command, entry } = require('../src/main/calendar/voice');
const { dayKey } = require('../src/main/tasks/when');
const { direct } = require('../src/main/daily/common');
const setup = require('../src/main/parts/calendar');

const appointment = "Add my doctor's appointment for Tuesday at 3 p.m.";
const item = { title: 'Robotics', day: '2030-07-20', time: '12:30' };
const at = (s) => +new Date(s);
function fixture(t, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calendar-'))) {
  let page, key = 'first', focused = true, available = true;
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => focused });
  const events = [], opened = [];
  const ctx = {
    app: { getPath: () => dir }, settings: { key: () => key }, parts: {},
    talk: Object.assign(new EventEmitter(), { use() {} }),
    home: { page: (_, handlers) => { page = handlers; }, tell: (_, data) => events.push(data), window: () => win, open: (name) => opened.push(name) },
    electron: { safeStorage: { isEncryptionAvailable: () => available, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
    onQuit: (fn) => t.after(fn),
  };
  const api = setup(ctx), id = page.enter();
  return { dir, ctx, opened, events, page, api, id, call: (what, data) => page[what]({ id, data }),
    focus: (yes) => { focused = yes; }, allow: (yes) => { available = yes; },
    change: (next) => { key = next; ctx.talk.emit('account-changed'); } };
}

test('direct speech opens Calendar and saves the Tuesday appointment without model history or connected writes', async (t) => {
  require('./daytime').at('2026-09-17T10:00-04:00'); // on a Tuesday he would name the date as well, as today might be meant
  const { everyone } = require('./all-parts');
  const pages = new Map(), b = await everyone(t, { pages, real: true });
  assert.ok(pages.has('calendar'));
  const heard = [];
  b.talk.on('transcript', (line) => heard.push(line.text));
  b.say('Bob, bring up the calendar.');
  await b.answered();
  assert.equal(b.opened.at(-1), 'calendar');
  b.say(appointment);
  await b.answered();
  assert.match(b.captions.at(-1), /^Added Doctor's appointment to your calendar, Tuesday at 3 PM\.$|^Added Doctor's appointment to your calendar on this PC, Tuesday at 3 PM\.$/);
  assert.equal(b.parts.calendar.list().length, 1);
  assert.doesNotMatch(JSON.stringify([b.agent.history, heard, b.log, b.parts.calendar.list()]), /doctor/i);
  assert.equal(b.requests.length, 0);
  await b.talk.submit(appointment, { direct: 'typed' });
  assert.match(b.captions.at(-1), /already/);
  assert.equal(b.parts.calendar.list().length, 1);
});

test('plain words resolve to local dates and preserve the event name, duration and reminders', () => {
  const parse = (text) => entry(command(text).words, at('2026-12-27T10:00'), 'teal');
  assert.deepEqual(parse(appointment), event({ title: "Doctor's appointment", day: '2026-12-29', time: '15:00', color: 'teal' }));
  assert.equal(parse('Add chess practice tomorrow at noon for 30 minutes').minutes, 30);
  assert.equal(parse('Add hiking for 2028-11-01').day, '2028-11-01');
  assert.equal(parse('Add a haircut Tuesday at 10 a.m., remind me 15 minutes before').alert, 15);
  assert.equal(parse('Schedule a rehearsal on Wednesday from 2 to 4 PM').minutes, 120);
  assert.equal(parse('Add yoga every Tuesday at 6 AM').repeat, 'weekly');
  assert.equal(parse('Put bike ride on my calendar on January 7, 2027').time, '');
  assert.equal(parse('Add fishing with friends tomorrow at 3 pm in River Park').place, 'River Park');
  assert.equal(parse('Add movie night to my calendar on February 30 at 5 pm'), undefined);
  for (const words of ['Add a task tomorrow at 9 am', 'Show my Google Calendar', 'Add this to my shopping list tomorrow',
    'Schedule my computer to restart every Friday', 'Create a meeting agenda', 'Add a sentence about my meeting tomorrow at noon',
    'Email my appointment to them', 'Schedule a reminder for Friday']) assert.equal(command(words), undefined, words);
});

test('local reminders and series keep wall time through a daylight saving transition', () => {
  const series = event({ ...item, day: '2027-03-07', repeat: 'weekly', until: '2027-03-21', alert: 15 });
  const dates = occurrences([series], range('2027-03-09', 'month', 0));
  assert.deepEqual(dates.map(({ start }) => dayKey(new Date(start))), ['2027-03-07', '2027-03-14', '2027-03-21']);
  assert.equal(reminder(series, at('2027-03-08T00:00')), at('2027-03-14T12:15'));
  assert.equal(reminder(series, at('2027-03-21T12:15')), null);
  assert.equal(reminder(event({ ...series, time: '', alert: 0 }), at('2027-03-08T00:00')), at('2027-03-14T09:00'));
  assert.throws(() => event({ ...item, day: '2027-03-14', time: '02:30' }), /exists/);
  assert.throws(() => event({ ...item, day: '2029-02-29' }), /valid date/);
  assert.throws(() => event({ ...item, minutes: -1 }), /duration/);
  assert.throws(() => event({ ...item, color: 'url()' }), /options/);
  assert.equal(range('2026-12-27', 'month', 0).count, 35);
  assert.equal(range('2027-05-17', 'month', 0).count, 42);
});

test('reminders ring once while running, name the event and its time, and name nothing while Windows is locked', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: at('2030-07-20T12:14:55') });
  const b = fixture(t), said = [];
  b.ctx.parts.tasks = { inside: { tell: (...args) => said.push(args) } };
  b.call('save', { revision: 0, item: { ...item, alert: 15 } });
  t.mock.timers.tick(4999);
  assert.equal(said.length, 0);
  t.mock.timers.tick(2);
  assert.equal(said.length, 1);
  assert.equal(said[0][2], true);
  assert.equal(said[0][0], 'Robotics: Today at 12:30 PM.');
  b.call('color', { revision: 1, color: 'rose' });
  t.mock.timers.tick(30000);
  assert.equal(said.length, 1);
});

test('while Windows is locked the reminder names nothing', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: at('2030-07-20T12:14:55') });
  const b = fixture(t), said = [];
  b.ctx.powerMonitor = { getSystemIdleState: () => 'locked' };
  b.ctx.parts.tasks = { inside: { tell: (...args) => said.push(args) } };
  b.call('save', { revision: 0, item: { ...item, alert: 15 } });
  t.mock.timers.tick(5001);
  assert.equal(said.length, 1);
  assert.doesNotMatch(JSON.stringify(said), /Robotics/);
});

test('read-only sources expose only display fields, and are fetched by opt-in', async (t) => {
  const b = fixture(t), start = at('2030-07-20T14:00');
  let requests = 0;
  b.ctx.parts.tasks = { list: () => [{ title: 'Water plants', next: start, on: true, prompt: 'Do not run' }] };
  b.ctx.parts.connections = { has: () => true, calendars: {
    accounts: () => [{ id: 'work' }], list: async () => {
      requests++;
      return { events: [{ title: 'Visit', start, end: start + 60000, account: { name: 'Private' }, guests: ['Private'] }] };
    },
  } };
  b.call('view', { day: item.day });
  assert.equal(requests, 0);
  const result = await b.call('sources', { day: item.day, mode: 'month', linked: true, tasks: true });
  assert.equal(requests, 1);
  assert.deepEqual(result.dates.map((i) => i.title), ['Water plants', 'Visit']);
  assert.doesNotMatch(JSON.stringify(result), /Private|Do not run/);
  assert.equal(b.api.list().length, 0);
});

test('edits require a current focused visit, survive restart, and never overwrite a newer edit', (t) => {
  const b = fixture(t);
  b.allow(false);
  assert.throws(() => b.call('save', { revision: 0, item }), /encrypt/);
  assert.equal(b.api.list().length, 0);
  b.allow(true);
  b.call('save', { revision: 0, item });
  const first = b.call('view').items[0];
  assert.throws(() => b.call('save', { revision: 0, item: first }), /changed/);
  b.call('color', { color: 'purple', revision: 1 });
  b.call('save', { revision: 2, item: { ...first, day: '2030-07-21', color: 'gold', notes: 'private' } });
  b.focus(false);
  assert.throws(() => b.call('remove', { id: first.id, revision: 3 }), /Return/);
  const file = path.join(b.dir, 'calendar-private.json');
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /Robotics|private|first/);
  const reopened = fixture(t, b.dir), view = reopened.call('view', { day: '2030-07-21' });
  assert.equal(view.color, 'purple');
  assert.equal(view.items[0].color, 'gold');
  assert.equal(view.dates[0].start, at('2030-07-21T12:30'));
  reopened.call('remove', { id: first.id, revision: 0 });
  assert.deepEqual(reopened.api.list(), []);
  assert.equal(fs.existsSync(file + '.bak'), false);
  reopened.page.leave(reopened.id);
  assert.throws(() => reopened.call('view'), /Return/);
});

test('private visits, pending speech and outstanding read-only responses expire on account change', async (t) => {
  const b = fixture(t);
  b.call('save', { revision: 0, item });
  const line = direct(b.ctx.talk, appointment, 'spoken');
  assert.equal(direct(b.ctx.talk, appointment).run(), null, 'what was not said in these words goes to the model, which asks');
  let resolve;
  b.ctx.parts.connections = { has: () => true, calendars: { accounts: () => [{ id: 1 }], list: () => new Promise((done) => { resolve = done; }) } };
  const late = b.call('sources', { day: item.day, mode: 'month', linked: true });
  b.change('second');
  assert.throws(() => b.call('view'), /Return/);
  assert.equal(b.events.at(-1).expired, true);
  assert.match(line.run().answer, /directly/);
  assert.deepEqual(b.api.list(), []);
  resolve({ events: [{ title: 'Private', start: Date.now() }] });
  await assert.rejects(late, /Return/);
  const id = b.page.enter();
  b.page.save({ id, data: { revision: 2, item: { ...item, title: 'Other' } } });
  b.change('first');
  const view = b.page.view({ id: b.page.enter() });
  assert.deepEqual(view.items.map((i) => i.title), ['Robotics']);
  b.api.drop(view.items[0].id);
  assert.equal(b.api.list().length, 0);
});
