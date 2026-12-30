'use strict';
// The task list on disk, the rules for "when", and a clock that can be turned by hand.
process.env.TZ = 'America/Toronto';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TaskList, kindOf } = require('../src/main/tasks/list');
const { Clock } = require('../src/main/tasks/clock');
const { readWhen, nextAfter, whenText, valid } = require('../src/main/tasks/when');

const at = (...a) => new Date(a[0], a[1] - 1, ...a.slice(2)).getTime();
const say = (ms) => (ms === null ? null : new Date(ms).toLocaleString('sv').slice(0, 16));
const rule = (text, now) => readWhen(text, { now }).when;

/** Time that only passes when told to; timers fire on the way, or not at all while the PC sleeps. */
function time(start) {
  const t = {
    now: start, timers: new Map(), n: 0,
    later: (fn, ms) => (t.timers.set(++t.n, { fn, at: t.now + ms }), t.n),
    cancel: (id) => t.timers.delete(id),
    pass(ms) {
      const end = t.now + ms;
      for (;;) {
        const [id, first] = [...t.timers].sort((a, b) => a[1].at - b[1].at)[0] || [];
        if (!first || first.at > end) break;
        t.timers.delete(id);
        t.now = Math.max(t.now, first.at);
        first.fn();
      }
      t.now = end;
    },
    sleep: (ms) => (t.now += ms), // nothing runs meanwhile
  };
  return t;
}

const active = new WeakMap();
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tasks-'));
  active.set(t, []);
  t.after(async () => {
    await Promise.all(active.get(t).map((list) => list.writing));
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  return path.join(dir, 'tasks.json');
};

function world(t, start, { file = folder(t) } = {}) {
  const clockwork = time(start);
  const list = new TaskList(file, { now: () => clockwork.now });
  active.get(t)?.push(list);
  const clock = new Clock(list, { now: () => clockwork.now, later: clockwork.later, cancel: clockwork.cancel });
  const seen = [];
  clock.on('due', (task) => seen.push(`due ${task.title} ${say(clockwork.now).slice(5)}`));
  clock.on('missed', (all) => seen.push(`missed ${all.map((m) => `${m.task.title} ${say(m.at).slice(5)}`).join(', ')}`));
  t.after(() => clock.stop());
  return { clockwork, list, clock, seen, file };
}

// -------------------------------------------------------------------- when ---
test('a day that this month does not have is looked for in the next one that has it', () => {
  for (const [now, text, want] of [
    [at(2027, 2, 10, 9), 'on the 31st at noon', at(2027, 3, 31, 12)], // it was March 3
    [at(2028, 2, 29, 9), 'on the 30th at noon', at(2028, 3, 30, 12)],
    [at(2027, 1, 31, 13), 'on Friday the 31st at noon', at(2027, 12, 31, 12)],
    [at(2027, 4, 30, 9), 'on the last day at noon', at(2027, 4, 30, 12)],
  ]) assert.equal(nextAfter(rule(text, now), now), want, text);
});

test('the next moment of a rule, by the clock on the wall', () => {
  const now = at(2026, 12, 22, 10, 17); // a Tuesday
  for (const [text, ...want] of [
    ['every weekday at 9', '2026-12-23 09:00', '2026-12-24 09:00', '2026-12-25 09:00', '2026-12-28 09:00'],
    ['every other Friday at 10', '2026-12-25 10:00', '2027-01-08 10:00'],
    ['every other day at 8', '2026-12-23 08:00', '2026-12-25 08:00'],
    ['every 20 minutes', '2026-12-22 10:37', '2026-12-22 10:57'],
    ['every hour from 9 to 11', '2026-12-22 11:00', '2026-12-23 09:00', '2026-12-23 10:00'],
    ['on the 31st of every month at noon', '2026-12-31 12:00', '2027-01-31 12:00', '2027-02-28 12:00', '2027-03-31 12:00'],
    ['the last day of every month at 18:00', '2026-12-31 18:00', '2027-01-31 18:00', '2027-02-28 18:00'],
    ['the first Monday of every month at 9', '2027-01-04 09:00', '2027-02-01 09:00', '2027-03-01 09:00'],
    ['every March 3 at 9', '2027-03-03 09:00', '2028-03-03 09:00'],
    ['tomorrow at half past three', '2026-12-23 15:30', null],
    ['every day at 8 am and 8 pm', '2026-12-22 20:00', '2026-12-23 08:00', '2026-12-23 20:00'],
  ]) {
    const when = rule(text, now);
    assert.ok(valid(when), text);
    let from = now;
    for (const w of want) {
      from = nextAfter(when, from);
      assert.equal(say(from), w, text);
    }
  }
});

test('a monthly rule that begins later, comes every few months or needs a fifth Monday still finds its day', () => {
  const now = at(2026, 12, 22, 10), next = (more, from = now) => { const n = nextAfter({ type: 'month', n: 1, times: [540], anchor: '2026-12-22', ...more }, from); return n && say(n); };
  assert.equal(next({ dom: 5, anchor: '2027-08-05' }), '2027-08-05 09:00', 'more than three months ahead');
  assert.equal(next({ dom: 1, anchor: '2027-08-05' }), '2027-09-01 09:00', 'not before it begins');
  assert.equal(next({ n: 6, dom: 31, anchor: '2026-08-31' }), '2027-02-28 09:00');
  assert.equal(next({ n: 12, dom: 29, anchor: '2024-02-29' }), '2027-02-28 09:00');
  assert.equal(next({ n: 12, dom: 29, anchor: '2024-02-29' }, at(2027, 3, 1)), '2028-02-29 09:00');
  assert.equal(next({ nth: 5, wd: 1 }), '2027-03-29 09:00');
  let from = now;
  const fifths = [];
  for (let i = 0; i < 8; i++) { from = nextAfter({ type: 'month', n: 2, nth: 5, wd: 1, times: [540], anchor: '2026-12-01' }, from); fifths.push(new Date(from)); }
  assert.ok(fifths.every((d) => d.getDay() === 1 && d.getDate() > 28 && d.getMonth() % 2 === 1 && d.getHours() === 9), fifths.join());
  assert.equal(next({ n: 12, nth: 5, wd: 2, anchor: '2028-02-01' }), '2028-02-29 09:00', 'a February with five Tuesdays');
  assert.equal(next({ n: 12, nth: 5, wd: 2, anchor: '2028-02-01' }, at(2028, 3, 1)), '2056-02-29 09:00');
});

test('daylight saving: nine stays nine, and a missing or double hour counts once', () => {
  // In Toronto the clocks go from 2 to 3 on March 14, 2027, and from 2 back to 1 on November 7.
  const nine = rule('every day at 9', at(2027, 3, 13, 10));
  const first = nextAfter(nine, at(2027, 3, 13, 10));
  assert.equal(say(first), '2027-03-14 09:00');
  assert.equal(first - at(2027, 3, 13, 9), 23 * 3600e3);
  const half = rule('every day at 2:30 am', at(2027, 3, 13, 10));
  const gap = nextAfter(half, at(2027, 3, 13, 10));
  assert.equal(say(gap), '2027-03-14 03:30', 'half past two does not exist that night');
  assert.equal(say(nextAfter(half, gap)), '2027-03-15 02:30');
  const one = rule('every day at 1:30 am', at(2027, 11, 6, 10));
  const twice = nextAfter(one, at(2027, 11, 6, 10));
  assert.equal(say(twice), '2027-11-07 01:30');
  assert.equal(say(nextAfter(one, twice)), '2027-11-08 01:30');
});

// -------------------------------------------------------------------- list ---
test('the list is still there after a restart, in its order', async (t) => {
  const file = folder(t);
  const list = new TaskList(file);
  const milk = list.add({ title: 'Buy milk' });
  list.add({ title: 'Mail', prompt: 'read my mail', when: rule('every weekday at 9', Date.now()) });
  list.move(milk.id, list.items[0].id);
  list.keepPanel({ x: 5 });
  await list.save();
  const again = new TaskList(file);
  assert.deepEqual(again.items, list.items);
  assert.deepEqual(again.items.map((x) => x.title), ['Buy milk', 'Mail']);
  assert.equal(again.panel.x, 5);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).filter((f) => f.endsWith('.tmp')), []);
});

test('a broken file costs nobody their tasks', async (t) => {
  const file = folder(t);
  const list = new TaskList(file);
  list.add({ title: 'One' });
  await list.save();
  list.add({ title: 'Two' });
  await list.save();
  fs.writeFileSync(file, '{"items":[{"title":"Tw'); // the power went out
  const error = console.error;
  console.error = () => {};
  t.after(() => (console.error = error));
  const saved = new TaskList(file);
  assert.ok(saved.items.some((x) => x.title === 'One'));
  assert.ok(fs.existsSync(`${file}.broken`));
  fs.writeFileSync(file, 'nonsense');
  fs.writeFileSync(`${file}.bak`, 'nonsense');
  assert.deepEqual(new TaskList(file).items, []);
});

test('odd entries in the file are put right or left out', (t) => {
  const file = folder(t);
  fs.writeFileSync(file, JSON.stringify({ items: [null, 7, { title: '' }, { title: 'A', when: { type: 'day', n: 0, times: ['x'] } }, { title: 'B', id: '../../x', on: 'yes', last: { how: 'hacked' } }, { id: 'tabcde1', title: 'C' }, { id: 'tabcde1', title: 'D' }] }));
  const list = new TaskList(file);
  assert.deepEqual(list.items.map((x) => [x.title, x.when, x.last]), [['A', null, null], ['B', null, null], ['C', null, null]]);
  assert.match(list.items[1].id, /^t[a-z0-9]+$/);
});

test('what is left to write is written when Bob closes', async (t) => {
  const file = folder(t);
  const list = new TaskList(file);
  list.add({ title: 'Last thing' });
  list.flush();
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).items[0].title, 'Last thing');
  await list.writing;
});

test('a delayed backup of the old list cannot replace changes saved at shutdown', async (t) => {
  const file = folder(t), list = new TaskList(file);
  const copy = fs.promises.copyFile;
  let started, release;
  const copying = new Promise((resolve) => { started = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  t.mock.method(fs.promises, 'copyFile', async (a, b) => {
    if (a === file) { started(); await gate; }
    return copy(a, b);
  });
  list.add({ title: 'First' });
  await copying;
  list.add({ title: 'Last' });
  list.flush();
  release();
  await list.writing;
  assert.deepEqual(new TaskList(file).items.map((item) => item.title), ['Last', 'First']);
});

test('deleting can be undone, each to its own place', async (t) => {
  const list = new TaskList(folder(t));
  for (const title of ['C', 'B', 'A']) list.add({ title });
  const [a, b, c] = list.items.map((x) => x.id);
  list.remove(b);
  list.remove(a, c);
  assert.equal(list.items.length, 0);
  assert.deepEqual(list.undo().map((x) => x.title), ['A', 'C']);
  list.undo(b);
  assert.deepEqual(list.items.map((x) => x.title), ['A', 'B', 'C']);
  assert.deepEqual(list.undo(), []);
  await list.writing;
});

test('another name for a job is only another name', () => {
  const list = new TaskList('/nowhere/tasks.json');
  list.save = () => {};
  const t = list.add({ title: 'Check my email', prompt: 'Check my email', when: rule('every hour', Date.now()) });
  list.edit(t.id, { title: 'Inbox' });
  assert.deepEqual([t.title, t.prompt], ['Inbox', 'Check my email']);
});

test('what ran by itself today is remembered over a restart, and forgotten tomorrow', async (t) => {
  const { clockwork, list, file } = world(t, at(2026, 12, 22, 10, 0));
  list.spend(0.25);
  list.spend(0.5);
  await list.save();
  const again = new TaskList(file, { now: () => clockwork.now });
  assert.equal(again.spentToday(), 0.75);
  clockwork.sleep(86400e3);
  assert.equal(again.spentToday(), 0);
});

test('a paused timer keeps what was left of it', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 10, 0));
  const timer = list.add({ title: 'Tea', when: { type: 'timer', ms: 300e3, ends: clockwork.now + 300e3, left: null } });
  clock.start();
  clockwork.pass(120e3);
  list.turn(timer.id, false);
  clockwork.pass(3600e3);
  assert.deepEqual(seen, []);
  list.turn(timer.id, true);
  clockwork.pass(179e3);
  assert.deepEqual(seen, []);
  clockwork.pass(2e3);
  assert.deepEqual(seen, ['due Tea 12-22 11:05']);
});

// ------------------------------------------------------------------- clock ---
test('a task is due at its moment, once', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 24, 8, 0)); // a Thursday
  list.add({ title: 'Mail', prompt: 'x', when: rule('every weekday at 9', clockwork.now) });
  list.add({ title: 'Call', when: rule('today at 9:30', clockwork.now) });
  clock.start();
  clockwork.pass(5 * 86400e3);
  assert.deepEqual(seen, ['due Mail 12-24 09:00', 'due Call 12-24 09:30', 'due Mail 12-25 09:00', 'due Mail 12-28 09:00']);
});

test('it is on time to the second, and an empty list costs no timer', (t) => {
  const { clockwork, list, clock } = world(t, at(2026, 12, 24, 8, 0));
  clock.start();
  assert.equal(clockwork.timers.size, 0);
  list.add({ title: 'Call', when: rule('at 9', clockwork.now) });
  let when = 0;
  clock.on('due', () => (when = clockwork.now));
  clockwork.pass(2 * 3600e3);
  assert.equal(when, at(2026, 12, 24, 9, 0));
});

test('after sleep, what was missed is offered once and does not pile up', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 21, 8, 0)); // a Monday
  list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', clockwork.now) });
  list.add({ title: 'Breathe', when: rule('every 20 minutes', clockwork.now) });
  list.add({ title: 'Call', when: rule('today at 8:30', clockwork.now) });
  clock.start();
  clockwork.sleep(3 * 86400e3 + 2.1 * 3600e3); // Thursday, 10:06
  clock.look(); // Windows says that it woke up
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^missed /);
  assert.match(seen[0], /Mail 12-24 09:00/);
  assert.match(seen[0], /Call 12-21 08:30/);
  assert.doesNotMatch(seen[0], /Breathe/, 'nobody misses one of many');
  seen.length = 0;
  clockwork.pass(3600e3);
  assert.deepEqual(seen.map((s) => s.slice(0, 11)), ['due Breathe', 'due Breathe', 'due Breathe']);
});

test('a wake that nobody tells about is noticed within half a minute', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 0));
  list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', clockwork.now) });
  clock.start();
  // The timers of a sleeping PC stand still; only the clock goes on.
  for (const x of clockwork.timers.values()) x.at += 3 * 3600e3;
  clockwork.sleep(3 * 3600e3);
  clockwork.pass(30e3);
  assert.deepEqual(seen, ['missed Mail 12-22 09:00']);
});

test('a short nap past the moment still counts as on time', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 59));
  list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', clockwork.now) });
  clock.start();
  clockwork.sleep(100e3);
  clock.look();
  assert.deepEqual(seen, ['due Mail 12-22 09:00']);
});

test('what was missed while Bob was off is found when he starts', async (t) => {
  const file = folder(t);
  const a = world(t, at(2026, 12, 21, 20, 0), { file });
  a.list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', a.clockwork.now) });
  a.clock.start();
  await a.list.save();
  a.clock.stop();
  const b = world(t, at(2026, 12, 22, 13, 0), { file });
  b.clock.start();
  assert.deepEqual(b.seen, ['missed Mail 12-22 09:00']);
  await b.list.save();
  const c = world(t, at(2026, 12, 22, 14, 0), { file });
  c.clock.start();
  assert.deepEqual(c.seen, [], 'not a second time');
});

test('a clock that is set back or forward neither repeats nor loses a task', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 0));
  list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', clockwork.now) });
  clock.start();
  clockwork.pass(3600e3 + 30e3);
  assert.deepEqual(seen, ['due Mail 12-22 09:00']);
  clockwork.now -= 60e3; // the time server corrects it by a minute
  clock.look();
  clockwork.pass(120e3);
  assert.equal(seen.length, 1, 'nine o’clock came twice, the mail did not');
  clockwork.now = at(2026, 12, 20, 8, 0); // two days back
  clock.look();
  clockwork.pass(2 * 3600e3);
  assert.deepEqual(seen.slice(1), ['due Mail 12-20 09:00']);
});

test('tasks for when Bob starts, and not for when the PC only woke up', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 0));
  list.add({ title: 'Outlook', prompt: 'open Outlook', when: { type: 'start' } });
  list.add({ title: 'Off', prompt: 'x', when: { type: 'start' }, on: false });
  clock.start();
  clockwork.sleep(9 * 3600e3);
  clock.look();
  assert.deepEqual(seen, ['due Outlook 12-22 08:00']);
});

test('switched off means it does not come, and a new time clears the slate', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 0));
  const mail = list.add({ title: 'Mail', prompt: 'x', when: rule('every day at 9', clockwork.now) });
  clock.start();
  list.turn(mail.id, false);
  clockwork.pass(86400e3);
  assert.deepEqual(seen, []);
  list.turn(mail.id, true);
  clockwork.pass(3600e3);
  assert.deepEqual(seen, ['due Mail 12-23 09:00']);
  assert.equal(kindOf(mail), 'job');
  assert.equal(whenText(mail.when, { now: clockwork.now }), 'Every day at 9 AM');
});

test('“again in ten minutes” comes once, between the usual times', (t) => {
  const { clockwork, list, clock, seen } = world(t, at(2026, 12, 22, 8, 59));
  const water = list.add({ title: 'Water', when: rule('every day at 9', clockwork.now) });
  clock.start();
  clockwork.pass(61e3);
  list.mark(water.id, { again: clockwork.now + 600e3 });
  clockwork.pass(86400e3);
  assert.deepEqual(seen, ['due Water 12-22 09:00', 'due Water 12-22 09:10', 'due Water 12-23 09:00']);
});
