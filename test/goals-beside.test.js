'use strict';
// Goals beside the rest of Bob: a job that runs keeps its own sentences, the pack for the model, the start page, the morning.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { hear, you, bob, pick, sleep } = require('./goals-heard');
const { needs } = require('../src/main/day');
const pack = require('../src/main/packs/goals');

const LIS = (steps, more) => ({ title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip', wish: 'Get me ready for Lisbon', due: { day: '2027-03-09', is: 'flight', sure: true, from: 'said' }, facts: [{ key: 'budget', label: 'Budget', value: '900 euros', type: 'money', from: 'said' }], limit: 0.5, steps, ...more });
const STEPS = [you('s1', 'Check your passport', { day: '2027-02-18' }), you('s2', 'Visit the museum', { day: '2027-03-08' })];

test('“It” is the goal only while nothing else has come between, and never for a job that runs', async (t) => {
  const r = await hear(t), own = r.talk.daily.goals, takes = (s) => !!own.match(s, { direct: 'typed' });
  r.put(LIS(STEPS));
  await r.say('What’s next for the trip?');
  assert.equal(takes('Leave out the museum'), true);
  assert.equal(takes('Make it cheaper'), true);
  await r.say('What time is it?');
  assert.equal(takes('Make it cheaper'), false);
  assert.equal(takes('Undo that'), false);
  assert.equal(takes('How is the trip going?'), true, 'by what it is called it can still be meant');
  await r.say('What’s next for the trip?');
  r.script.push({ text: 'say On it.\n', ms: 60000 });
  r.talk.submit('format the letter nicely');
  await r.wait(() => r.agent.running);
  assert.equal(takes('Make it cheaper'), false);
  assert.equal(takes('Leave out the museum'), false);
  assert.equal(takes('For Lisbon, leave out the museum'), true);
  assert.equal(takes('How far are my goals?'), true);
});

test('A sentence that is only tried, or comes from a task or a rule, does nothing and is not taken', async (t) => {
  const r = await hear(t), own = r.talk.daily.goals, wish = 'Help me organise our wedding on the 20th of June.';
  assert.equal(own.match(wish, { direct: 'typed', practice: true }), null);
  assert.equal(own.match(wish, {}), null);
  assert.ok(own.match(wish, { direct: 'spoken' }));
  assert.deepEqual([r.asked.length, r.store.list().length, r.agent.offered || null], [0, 0, null]);
});

test('The model may offer a goal and change one by name, and nothing more; its lines come only when goals are spoken of', async (t) => {
  const r = await hear(t), op = pack.ops.goal, run = async (line, agent = {}) => { const batch = { notes: [] }; await op.run(Object.assign(agent, { by: agent.by || null }), op.parse(line), { batch }); return { notes: batch.notes, agent }; };
  assert.deepEqual(['What is on my goals?', 'Which shoes for Lisbon?', 'Who scored the first goal?', 'What is the goal difference?', 'Open Word'].map((s) => pack.when.test(s)), [true, false, false, false, false]);
  const id = r.put(LIS(STEPS)).id;
  assert.equal(pack.when.test('Which shoes for Lisbon?'), true);
  assert.deepEqual((await run('Lisbon: the budget is 700')).notes, ['Budget: 700 euros. Nothing else changes.']);
  assert.equal(r.store.get(id).facts[0].value, '700 euros');
  assert.match((await run('Lisbon: the budget is 5', { by: { id: 'task' } })).notes[0], /^Nobody is there/);
  assert.equal(r.store.get(id).facts[0].value, '700 euros');
  await assert.rejects(run('Rome and Paris: the budget is 5'), /only these goals: Trip to Lisbon/);
  assert.deepEqual((await run('the trip: the budget is 700')).notes.length, 1);
  assert.throws(() => op.parse('Lisbon'), /NAME: CHANGE/);
  const { agent } = await run('new: renovate the garden by June');
  assert.match(agent.offered.question, /^Shall I make a goal of it\?/);
  assert.equal(r.store.list().length + r.asked.length, 1, 'offered, and neither planned nor paid');
  // The yes comes back as the request of the offer.
  r.agent.offered = agent.offered;
  await r.say('Yes.');
  await r.planned();
  assert.deepEqual(r.asked.map((x) => x.kind), ['plan']);
});

test('“Make a goal of it” takes what was said before', async (t) => {
  const r = await hear(t);
  r.agent.remember('user', 'I would love to see Lisbon in May');
  r.agent.remember('bob', 'It is lovely then.');
  await r.say('Make a goal of it.');
  await r.planned();
  assert.equal(r.asked[0].payload.wish, 'I would love to see Lisbon in May');
});

test('The start page has one row for all goals, after what presses, and a step of today among the tasks', async (t) => {
  const r = await hear(t), id = r.put(LIS([STEPS[0], pick('s3', 'Which hotel do you take?', [], [{ label: 'A', why: '' }, { label: 'B', why: '' }])])).id, [row] = needs({ hasKey: true, goals: r.goals.waiting() });
  assert.deepEqual([row.title, row.sub, row.acts[0].go], ['Trip to Lisbon', 'Check your passport, today. One decision is ready.', `goals#${id}`]);
  r.put(LIS([STEPS[0]], { title: 'Garden', names: ['garden'] }));
  const two = needs({ hasKey: true, goals: r.goals.waiting() }, r.at());
  assert.deepEqual([two.length, two[0].title, two[0].acts[0].go], [1, '2 goals wait for you', 'goals']);
  assert.deepEqual(needs({ hasKey: true, goals: [] }), []);
  const { today, undated } = require('../src/main/parts/start'), task = (day) => ({ id: day, title: 'Check your passport', on: true, kind: 'todo', by: day });
  const list = [task('2027-02-17'), task('2027-02-18'), task('2027-02-19'), { id: 'x', title: 'Some time', on: true, kind: 'todo' }];
  assert.deepEqual(today(list, r.at()).map((x) => x.id), ['2027-02-17', '2027-02-18']);
  assert.deepEqual(undated(list).map((x) => x.id), ['x']);
});

test('“Start my day” ends with one line about goals, and with none when nothing is for today', async (t) => {
  const r = await hear(t);
  const id = r.put(LIS([STEPS[0]])).id;
  const a = await r.say('Start my day');
  assert.match(a.said, /For Lisbon, check your passport today\.$/);
  await r.page.alter({ id, ops: [{ op: 'tick', step: 's1', on: true }] });
  assert.doesNotMatch((await r.say('Start my day')).said, /Lisbon/);
});

test('Bob closed in the middle of planning: nothing is said, and no goal is half there', async (t) => {
  const r = await hear(t);
  r.plans.ms = 200;
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  const n = r.captions.length;
  await r.say('Never mind.');
  assert.equal(r.last(), 'All right, no plan then.');
  await sleep(300);
  assert.deepEqual([r.store.list().length, r.captions.length, (await r.page.view()).planning.length], [0, n + 1, 0]);
});

test('A day in which nobody speaks of goals asks the model for nothing, and tells it nothing', async (t) => {
  const r = await hear(t);
  r.put(LIS([you('s1', 'Pack', { day: '2027-03-08' })]));
  for (const s of ['What time is it?', 'Set a timer for 10 minutes', 'Add milk to my shopping list']) await r.say(s);
  assert.equal(r.asked.length, 0);
  const lore = r.agent.lore.map((f) => f({ texts: ['Write a letter to my landlord'], wish: 'x', fresh: true })).filter(Boolean).join(' ');
  assert.doesNotMatch(lore, /Lisbon|goal/i);
});

test('His page opens by its name, and “the goals” of a match are not his', () => {
  const { pageFor } = require('../src/main/self/pages');
  for (const said of ['open the goals page', 'show me my goals', 'open goals']) assert.equal(pageFor(said)?.page, 'goals', said);
  for (const said of ['show me the goals', 'show me the goals of the match', 'show me the goals from last night']) assert.equal(pageFor(said), null, said);
  assert.equal(pageFor('show me the goals', { here: true })?.page, 'goals');
});

test('In a private session nothing of a goal is written down or remembered, and he says so', async (t) => {
  const r = await hear(t);
  r.agent.assistPrivate = () => true;
  const before = JSON.stringify(r.agent.history || []);
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  assert.match(await r.planned(), /I’ll keep it only until I’m closed\./);
  const [g] = r.store.list();
  assert.deepEqual([g.private, r.store.kept], [true, false]);
  assert.equal(JSON.stringify(r.agent.history || []), before);
});

test('“Just do it” is a yes to “Shall I begin?”', async (t) => {
  const r = await hear(t);
  r.work.gate = new Promise(() => {});
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.planned();
  await r.say('Just do it.');
  assert.equal(r.store.list()[0]?.state, 'on');
});

test('“No plan, just do it” drops the draft and does the wish as any other', async (t) => {
  const r = await hear(t), sent = [];
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.planned();
  const submit = r.talk.submit;
  r.talk.submit = async (text, how) => (text.startsWith('Get me ready') ? (sent.push(text), r.talk.daily.goals.match(text, { direct: 'typed' })) : submit.call(r.talk, text, how));
  await r.say('No plan, just do it.');
  await sleep(50);
  assert.deepEqual([r.store.list().length, sent.length], [0, 1]);
  assert.match(sent[0], /^Get me ready for my trip to Lisbon/);
});

test('A change of a goal stands in the one order of undo, and a step on the list and in the calendar is told once', async (t) => {
  const r = await hear(t, { now: Date.now() }), day = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const id = r.put(LIS([you('s1', 'Check your passport', { day: day(0) }), you('s2', 'Visit the museum', { day: day(3) })], { due: { day: day(40), is: 'flight', sure: true, from: 'said' }, facts: [{ key: 'budget', label: 'Budget', value: '900 euros', type: 'money' }] })).id;
  await r.say('The budget for the trip is 700');
  assert.match(r.store.get(id).facts[0].value, /^700/);
  await r.say('Add dentist to my calendar tomorrow at 3 pm');
  assert.match((await r.say('Undo that')).said, /^Took Dentist out of your calendar/);
  assert.match((await r.say('And the one before')).said, /^Taken back\. Lisbon is as it was/);
  assert.equal(r.store.get(id).facts[0].value, '900 euros');
  await r.say('The budget for the trip is 700');
  await r.say('Put my Lisbon steps in the calendar');
  assert.equal(r.ctx.parts.calendar.items().length, 2);
  const { said } = await r.say('What do I need to do today?');
  assert.equal(said.match(/passport/gi).length, 1, said);
});
