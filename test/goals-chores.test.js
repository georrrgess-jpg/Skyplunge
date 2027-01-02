'use strict';
// The user's own steps on their task list and in their calendar: when they get there, ticks both ways, what they have changed or
// taken off themselves, and that nothing of it can ever ring.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, step, NOW, QUIET } = require('./goals-rig');
const { TaskList } = require('../src/main/tasks/list');
const { apply } = require('../src/main/goals/change');

const LIE = { rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: NOW };
const you = (id, title, day, more = {}) => step(id, title, 'you', { day, ...more });
/** A goal that goes on, without a runner: only the list is looked at here. */
async function put(t, steps, more = {}) {
  const r = await desk(t), id = r.goal(steps, { due: { day: '2027-04-20', is: 'departure' }, ...more });
  r.store.put({ ...r.store.get(id), state: 'on', begun: NOW });
  r.chores.sync(r.store.get(id));
  const tasks = () => r.list.items.filter((x) => !x.done).map((x) => x.title), change = (...ops) => { const { goal, did } = apply(r.store.get(id), ops, LIE); r.store.put(goal); r.chores.sync(r.store.get(id)); return did; };
  return { ...r, id, tasks, change, of: (s) => r.list.get(r.state(id, s).task) };
}

test('on the list when it is their turn within a week, at most three, with a day and nothing that rings', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20', { minutes: 45 }), you('s2', 'Ask for days off', '2027-02-19'), you('s3', 'Check your passport', '2027-02-25'), you('s4', 'Get insurance', '2027-02-24'), you('s5', 'Pack', '2027-04-18'), you('s6', 'Plant them', '2027-02-21', { needs: ['s1'] })]);
  assert.deepEqual(r.tasks().sort(), ['Ask for days off', 'Buy seeds', 'Get insurance']);
  const task = r.of('s1');
  assert.deepEqual([task.by, task.goal, task.when, task.prompt, r.list.next(task)], ['2027-02-20', r.id, null, '', null]);
  assert.equal(r.list.overdue().length, 0);
  r.chores.sync(r.store.get(r.id));
  assert.equal(r.list.items.length, 3, 'once');
  r.list.tick(r.of('s1').id, true); // on the list
  assert.deepEqual([r.state(r.id, 's1').state, r.state(r.id, 's1').at > 0], ['done', true]);
  assert.ok(r.changes.length);
  r.chores.sync(r.store.get(r.id));
  assert.ok(r.tasks().includes('Plant them'));
  assert.ok(!r.tasks().includes('Pack'));
  assert.deepEqual(r.silent(), QUIET);
});

test('a tick is one tick, wherever it is made, and can be taken back on both sides', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Call the school', '2027-02-21')]);
  r.change({ op: 'tick', step: 's1' });
  assert.ok(r.of('s1').done);
  r.change({ op: 'tick', step: 's1', on: false });
  assert.ok(!r.of('s1').done);
  r.list.tick(r.of('s1').id, true);
  assert.equal(r.state(r.id, 's1').state, 'done');
  r.list.tick(r.of('s1').id, false);
  assert.equal(r.state(r.id, 's1').state, 'open');
  r.list.tick(r.of('s1').id, true);
  r.list.tick(r.of('s2').id, true);
  assert.equal(r.store.get(r.id).state, 'done', 'the last tick ends the goal');
  r.list.tick(r.of('s2').id, false);
  assert.equal(r.store.get(r.id).state, 'on');
});

test('what they take off the list stays off, and the step stays', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20')]);
  r.list.remove(r.of('s1').id);
  r.chores.sync(r.store.get(r.id));
  r.chores.sync(r.store.get(r.id));
  assert.deepEqual([r.tasks(), r.state(r.id, 's1').state], [[], 'open']);
});

test('a new day, a new name, another hand: the list follows, but not over what they wrote themselves', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Write the cards', '2027-02-21')], { due: { day: '2027-02-28', is: 'departure' } });
  r.change({ op: 'move', step: 's1', day: '2027-02-23' });
  assert.equal(r.of('s1').by, '2027-02-23');
  r.change({ op: 'edit', step: 's1', title: 'Buy bean seeds' });
  assert.equal(r.of('s1').title, 'Buy bean seeds');
  r.list.edit(r.of('s1').id, { title: 'Seeds from the garden shop' });
  r.change({ op: 'edit', step: 's1', title: 'Buy seeds and pots' });
  assert.equal(r.of('s1').title, 'Seeds from the garden shop');
  r.list.edit(r.of('s1').id, { when: { type: 'at', at: NOW + 86400e3 } });
  r.change({ op: 'move', step: 's1', day: '2027-02-25' });
  assert.deepEqual([r.of('s1').by, r.of('s1').when.type], [undefined, 'at'], 'their own hour stands');
  r.change({ op: 'give', step: 's2', who: 'bob' });
  assert.deepEqual([r.tasks(), r.state(r.id, 's2').task], [['Seeds from the garden shop'], '']);
  r.change({ op: 'give', step: 's2', who: 'you' });
  assert.equal(r.tasks().length, 2);
});

test('skipped, dropped and back again', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Call the school', '2027-02-21'), you('s3', 'Ask Sam', '2027-02-22')]);
  r.change({ op: 'skip', step: 's1' });
  assert.deepEqual(r.tasks().sort(), ['Ask Sam', 'Call the school']);
  r.change({ op: 'skip', step: 's1', on: false });
  assert.equal(r.tasks().length, 3);
  r.change({ op: 'drop', step: 's2' });
  assert.deepEqual(r.tasks().sort(), ['Ask Sam', 'Buy seeds']);
  r.store.back(r.id);
  r.chores.sync(r.store.get(r.id));
  assert.equal(r.tasks().length, 3);
  assert.equal(new Set(r.list.items.map((x) => x.title)).size, r.list.items.length, 'no doubles');
});

test('the goal is dropped: what is open goes, what was ticked stays; brought back it has its tasks again', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Call the school', '2027-02-21')]);
  r.list.add({ title: 'Buy seeds' }); // their own, of the same name
  r.list.tick(r.of('s2').id, true);
  assert.equal(r.chores.calendar(r.store.get(r.id)), 1);
  const goal = r.store.get(r.id);
  r.store.drop(r.id);
  r.chores.drop(goal);
  assert.deepEqual([r.tasks(), r.list.items.filter((x) => x.done).length, r.cal.size], [['Buy seeds'], 1, 0]);
  assert.equal(r.list.items.find((x) => !x.done).goal, undefined);
  r.store.back(r.id);
  r.chores.sync(r.store.get(r.id));
  assert.equal(r.tasks().length, 2);
  assert.ok(r.of('s1'));
});

test('calendar only when they ask, each once, all day, without an alert, and moved with the step', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Pack', '2027-04-18'), you('s3', 'Was yesterday', '2027-02-17'), step('s4', 'Look it up', 'bob', { day: '2027-02-20' })]);
  assert.equal(r.cal.size, 0);
  assert.equal(r.chores.calendar(r.store.get(r.id)), 2);
  assert.equal(r.chores.calendar(r.store.get(r.id)), 0, 'they are there');
  const e = () => r.cal.get(r.state(r.id, 's1').event);
  assert.deepEqual([e().day, e().time, e().alert, e().title], ['2027-02-20', '', null, 'Buy seeds (Trip to Lisbon)']);
  r.change({ op: 'move', step: 's1', day: '2027-02-26' });
  assert.deepEqual([e().day, r.cal.size], ['2027-02-26', 2]);
  e().day = '2027-03-01'; // they have moved it there themselves
  r.change({ op: 'move', step: 's1', day: '2027-02-27' });
  assert.equal(e().day, '2027-03-01');
  r.change({ op: 'skip', step: 's2' });
  assert.equal(r.cal.size, 1);
  r.change({ op: 'skip', step: 's2', on: false });
  assert.equal(r.cal.size, 2);
});

test('paused, private or without those parts: nothing is put anywhere, and ticks still count', async (t) => {
  const r = await put(t, [you('s1', 'Buy seeds', '2027-02-20'), you('s2', 'Call the school', '2027-02-21', { needs: ['s1'] })]);
  r.store.put({ ...r.store.get(r.id), state: 'paused' });
  r.list.tick(r.of('s1').id, true);
  assert.equal(r.state(r.id, 's1').state, 'done');
  r.chores.sync(r.store.get(r.id));
  assert.deepEqual(r.tasks(), []);
  r.store.unsaid = () => true;
  const secret = r.goal([you('s1', 'Buy a present', '2027-02-20')], { title: 'A surprise' });
  r.store.put({ ...r.store.get(secret), state: 'on' });
  r.chores.sync(r.store.get(secret));
  assert.deepEqual(r.tasks(), [], 'the list is a file that is not encrypted');
  delete r.ctx.parts.tasks;
  delete r.ctx.parts.calendar;
  const g = r.store.get(r.id);
  assert.doesNotThrow(() => { r.chores.sync(g); r.chores.drop(g); r.chores.pull(); });
  assert.equal(r.chores.calendar(g), 0);
});

test('a task keeps its day and its goal in the file, and an hour takes the place of a day', async (t) => {
  const r = await desk(t), file = `${r.dir}/more.json`, a = new TaskList(file, { now: () => NOW }), x = a.add({ title: 'Buy seeds', by: '2027-02-20', goal: 'abcdefgh' });
  for (const bad of ['tomorrow', '2027-02-30', 5, null]) assert.equal(a.add({ title: `Odd ${bad}`, by: bad, goal: '../x' }).by, undefined);
  await a.flush(); // as when Bob is closed: a fixed wait was too short on a PC that has much to do
  const b = new TaskList(file, { now: () => NOW }).get(x.id);
  assert.deepEqual([b.by, b.goal], ['2027-02-20', 'abcdefgh']);
  a.edit(x.id, { when: { type: 'at', at: NOW + 3600e3 } });
  assert.deepEqual([a.get(x.id).by, a.get(x.id).goal], [undefined, 'abcdefgh']);
  a.stop?.();
});

test('the beginning was undone: what it had put on the list goes, and comes with the next one', async (t) => {
  const r = await put(t, [you('s1', 'Check your passport', '2027-02-19'), you('s2', 'Buy a plug', '2027-02-20')], { due: { day: '2027-02-28', is: 'departure' } }), own = r.list.add({ title: 'Milk' });
  r.store.put({ ...r.store.get(r.id), state: 'draft' });
  r.chores.sync(r.store.get(r.id));
  assert.deepEqual([r.tasks(), r.state(r.id, 's1').task], [['Milk'], '']);
  r.store.put({ ...r.store.get(r.id), state: 'on' });
  r.chores.sync(r.store.get(r.id));
  assert.equal(r.tasks().length, 3);
  assert.ok(r.list.get(own.id));
});

test('ticked on the page, and Bob ended before the list could follow: the tick stands', async (t) => {
  const r = await put(t, [you('s1', 'Check your passport', '2027-02-19'), you('s2', 'Buy a plug', '2027-02-20')]);
  r.clock.at += 60e3;
  r.store.mark(r.id, 's1', { state: 'done', at: r.clock.at });
  const next = require('../src/main/goals/chores')(r.ctx, { store: r.store, now: () => r.clock.at });
  t.after(() => next.stop());
  next.sync(r.store.get(r.id));
  assert.equal(r.state(r.id, 's1').state, 'done');
  assert.ok(r.list.items.find((x) => x.title === 'Check your passport').done);
});

test('“book the hotel” ticked on the list settles the choice before it', async (t) => {
  const r = await put(t, [step('s1', 'Which hotel do you take?', 'decide', { options: [{ label: 'Alfama Rooms', why: '' }, { label: 'Baixa House', why: '' }], pick: 0, tries: 1 }), you('s2', 'Book the hotel', '2027-02-20', { needs: ['s1'] }), you('s3', 'Pack', '2027-04-19')]), x = r.list.add({ title: 'Book the hotel', goal: r.id, by: '2027-02-20', foreign: true });
  r.store.mark(r.id, 's2', { task: x.id });
  r.list.tick(x.id, true);
  assert.deepEqual([r.state(r.id, 's2').state, r.state(r.id, 's1').state], ['done', 'skipped']);
});
