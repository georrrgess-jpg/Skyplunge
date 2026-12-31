'use strict';
// The conversations of section 2 of DESIGN-goals.md through the whole session with all parts, and how often the model was asked
// in each. What the stand-in plans is good; how good a real one is, no test can tell.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { hear, FAIR, PARTY, bob, you, pick, sleep } = require('./goals-heard');

const DECIDES = [pick('s5', 'Which hotel do you take?', [], [{ label: 'The hotel in Alfama', why: '84 a night and close to everything' }, { label: 'Baixa House', why: 'cheaper' }]), pick('s6', 'Where do you go for a day?', [], [{ label: 'Sintra', why: 'the palaces' }, { label: 'Cascais', why: 'the sea' }])];
const fact = (key, label, value, type) => ({ key, label, value, type, from: 'said' }), due = (day, is) => ({ day, is, sure: true, from: 'said' });
const LIS = (steps, more) => ({ title: 'Trip to Lisbon', names: ['lisbon', 'trip'], kind: 'trip', wish: 'Get me ready for Lisbon', due: due('2027-03-09', 'flight'), facts: [fact('city', 'City', 'Lisbon', 'text'), fact('budget', 'Budget', '900 euros', 'money')], limit: 0.5, guess: 0.3, steps, ...more });
const free = (r) => { r.work.gate = new Promise(() => {}); }; // his steps begin, and are not over during the test

test('1: a trip is planned while he asks for the day, one yes begins it, and three steps run side by side', async (t) => {
  const r = await hear(t);
  free(r);
  r.plans.ms = 900;
  const a = await r.say('Get me ready for my trip to Lisbon in March.');
  assert.equal(a.all[0], 'I’m planning it. Which day do you leave?');
  assert.match(r.opened[0], /^goals#[a-z]{8}$/);
  const [row] = (await r.page.view()).planning;
  assert.deepEqual([row.title, row.question, `goals#${row.id}`], ['Trip to Lisbon', 'Which day do you leave?', r.opened[0]]);
  const b = await r.say('The 9th.');
  assert.equal(b.said, 'Planned for 9 March: 11 steps, 5 of them yours. About 33 cents, never more than 55. Shall I begin?');
  const [goal] = r.store.list();
  assert.deepEqual([goal.id, goal.due.day, goal.state], [row.id, '2027-03-09', 'draft']);
  assert.equal(r.run.doing(goal.id).length, 0, 'nothing runs before the yes');
  assert.equal((await r.say('Yes.')).said, 'I’m on the first three.');
  assert.equal(r.run.doing(goal.id).length, 3);
  assert.deepEqual([r.asked.map((x) => x.kind), r.requests.length], [['plan'], 0]);
});

test('1: without an answer the plan stands on a guess, which is said; and what is in the calendar is not asked', async (t) => {
  const r = await hear(t);
  await r.say('Get me ready for my trip to Lisbon in March.');
  assert.equal(await r.planned(), 'Planned for 1 March: 11 steps, 5 of them yours. The day is my guess, as you didn’t name one. About 33 cents, never more than 55. Shall I begin?');
  assert.equal(r.store.list()[0].due.sure, false);
  r.goals.drop(r.store.list()[0].id);
  r.ctx.parts.calendar.add({ title: 'Lisbon with Anna', day: '2027-03-09', until: '', time: '', repeat: 'once' });
  const told = await r.say('Get me ready for my trip to Lisbon in March.');
  assert.match(told.all[0], /^I’m planning it\.$/);
  assert.match(await r.planned(), /I took 9 March from your calendar\./);
  assert.equal(JSON.stringify(r.asked).includes('Anna'), false, 'nothing of the calendar goes to the model');
});

test('2: a project without a subject waits for it', async (t) => {
  const r = await hear(t);
  r.plans.plan = FAIR;
  const a = await r.say('Help me with my science fair project, it is due on the 14th.');
  assert.deepEqual([a.said, a.asked], ['What is it about?', []]);
  const b = await r.say('Plants and music.');
  assert.equal(b.all[0], 'About plants and music. I’m planning it.');
  await r.planned();
  assert.match(r.last(), /^Planned for 14 March: 5 steps, 3 of them yours\./);
  assert.equal(r.asked.length, 1);
  assert.match(JSON.stringify(r.asked[0].payload.facts), /Plants and music/);
  assert.equal(r.store.list()[0].due.day, '2027-03-14');
});

test('3: a draft is changed in passing, without the model', async (t) => {
  const r = await hear(t);
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.planned();
  const a = await r.say('Leave out the museum, and I’ll pack myself.');
  assert.equal(a.said, 'All right. 10 steps, 5 of them yours. Shall I begin?');
  assert.deepEqual([a.asked, a.thought], [[], 0]);
  free(r);
  assert.match((await r.say('Go ahead.')).said, /^I’m on the first (?:one|two|three)\.$/);
});

test('4: what is next, his and hers, with the decisions', async (t) => {
  const r = await hear(t);
  free(r);
  r.put(LIS([you('s1', 'Check your passport', { day: '2027-02-19', fixed: true, minutes: 5 }), bob('s2', 'Compare hotels'), ...DECIDES]));
  r.run.tick();
  await r.wait(() => r.run.doing(r.store.list()[0].id).length);
  const a = await r.say('What’s next for the trip?');
  assert.equal(a.said, 'Check your passport, tomorrow. I’m comparing hotels. Two decisions are ready.');
  assert.deepEqual([a.asked, a.thought], [[], 0]);
});

test('5: the decisions are read out with what he would take, and one sentence answers them', async (t) => {
  const r = await hear(t), id = r.put(LIS([...DECIDES, you('s7', 'Book the hotel', { needs: ['s5'], day: '2027-02-25' })])).id;
  const a = await r.say('What do you need from me?');
  assert.equal(a.said, 'Two things for Lisbon. The hotel: I’d take the one in Alfama. 84 a night and close to everything. Where do you go for a day? I’d take Sintra. The palaces. Shall I go with both?');
  const b = await r.say('Yes, but Cascais.');
  assert.equal(b.said, 'Noted: the hotel in Alfama and Cascais.');
  assert.deepEqual(r.store.get(id).steps.slice(0, 2).map((s) => s.answer), ['The hotel in Alfama', 'Cascais']);
  assert.deepEqual([r.asked.length, r.requests.length], [0, 0]);
  await r.say('Undo that.');
  await r.say('What do you need from me?');
  assert.equal((await r.say('Yes.')).said, 'Noted: the hotel in Alfama and Sintra.', 'a plain yes is the yes to what he has offered');
});

test('6: a day that moves changes only what goes by it, and “undo that” brings it back', async (t) => {
  const r = await hear(t), out = (line) => ({ line, text: line, table: null, files: [], sources: [], project: '', checked: true, print: '' });
  const id = r.put(LIS([bob('s1', 'Look up the hotel dates', { what: 'Look up hotels in {city} from {due}.', uses: ['city', 'due'], state: 'done', at: r.at(), out: out('Three are free.') }), bob('s2', 'Find day trips', { state: 'done', at: r.at(), out: out('Sintra.') }), you('s3', 'Pack', { latest: 1, earliest: 1, day: '2027-03-08' })])).id;
  free(r);
  const a = await r.say('The flight is on the 11th now.');
  assert.equal(a.said, 'The flight is on 11 March now. Two steps change: “Look up the hotel dates” and “Pack”. The rest stays.');
  assert.deepEqual([a.asked, a.thought], [[], 0]);
  const now = r.store.get(id);
  assert.deepEqual([now.due.day, now.steps[1].state, now.steps[2].day], ['2027-03-11', 'done', '2027-03-10']);
  assert.match((await r.say('Undo that.')).said, /^Taken back\./);
  assert.equal(r.store.get(id).due.day, '2027-03-09');
});

test('7: two goals with a budget, so he asks for which', async (t) => {
  const r = await hear(t), id = r.put(LIS([you('s1', 'Check your passport')])).id;
  r.put({ ...PARTY, title: 'Birthday dinner', names: ['birthday', 'dinner'], due: due('2027-03-20', 'party'), facts: [fact('budget', 'Budget', '300 euros', 'money')], steps: [you('s1', 'Order the cake')] });
  assert.match((await r.say('The budget is 800 now.')).said, /^For (?:the birthday dinner or Lisbon|Lisbon or the birthday dinner)\?$/);
  const a = await r.say('Lisbon.');
  assert.match(a.said, /^Budget: 800 euros\./);
  assert.equal(r.store.get(id).facts.find((f) => f.key === 'budget').value, '800 euros');
  assert.equal(r.asked.length + r.requests.length, 0);
});

test('8: something made for a goal is a step of it', async (t) => {
  const r = await hear(t);
  free(r);
  const id = r.put({ ...FAIR, due: due('2027-03-14', 'hand-in'), facts: [fact('topic', 'Topic', 'plants and music', 'text')], limit: 1, steps: [you('s1', 'Buy seeds')] }).id;
  const a = await r.say('Make the poster for the science fair project.');
  assert.equal(a.said, 'I’ll make it with what we have, and keep it with the science fair project.');
  const made = r.store.get(id).steps.at(-1);
  assert.deepEqual([made.title, made.who], ['Make the poster', 'bob']);
});

test('9 and 10: nobody is told of what failed or of a limit, but whoever asks hears it with two ways on', async (t) => {
  const r = await hear(t), id = r.put(LIS([bob('s1', 'Find the opening times of the tile museum', { state: 'failed', tries: 2, why: 'the page did not open' }), you('s2', 'Pack')])).id;
  await sleep(60);
  assert.deepEqual(r.captions, []);
  assert.equal((await r.say('What do you need from me?')).said, 'I couldn’t find the opening times of the tile museum. The page did not open. The rest goes on. Shall I try again, or do you want to look yourself?');
  assert.equal((await r.say('I’ll do that myself.')).said, '“Find the opening times of the tile museum” is yours now.');
  assert.equal(r.store.get(id).steps[0].who, 'you');
  r.goals.drop(id);
  const dear = r.put(LIS([bob('s1', 'Compare hotels'), bob('s2', 'Compare flights')], { spent: 0.5, limit: 0.5 })).id;
  r.run.tick();
  await sleep(80);
  assert.equal(r.captions.length, 2);
  const a = await r.say('What do you need from me?');
  assert.match(a.said, /^Lisbon has used its 50 cents\. Two steps are left, about \d+ cents\. Go on\?$/);
  free(r);
  await r.say('Yes.');
  assert.ok(r.store.get(dear).limit > 0.5);
  assert.ok(await r.wait(() => r.run.doing(dear).length > 0));
});

test('11: how far all of them are', async (t) => {
  const r = await hear(t), done = (id, title) => you(id, title, { state: 'done', at: r.at() });
  r.put({ ...FAIR, due: due('2027-03-14', 'hand-in'), steps: [done('s1', 'Buy seeds'), DECIDES[1], you('s3', 'Hand it in', { day: '2027-03-13' })] });
  r.clock.more = 1000;
  r.put(LIS([done('s1', 'Check your passport'), you('s2', 'Pack', { day: '2027-03-08' })]));
  const a = await r.say('How far are my goals?');
  assert.equal(a.said, 'Lisbon: 1 of 2, on time. Science fair project: 1 of 3, one decision waits for you.');
  assert.equal(r.asked.length + a.thought, 0);
});

test('12: four days are tight, and he says what has to be done first', async (t) => {
  const r = await hear(t);
  r.plans.plan = PARTY;
  await r.say('Plan Mum’s 60th, it’s on Saturday.');
  await r.planned();
  assert.match(r.last(), /^Planned for .+: 6 steps, 4 of them yours\. That’s tight: “.+” has to be done (?:today|tomorrow)\. .*Shall I begin\?$/);
  assert.equal(r.store.list()[0].due.day, '2027-02-20');
});

test('13: forgetting asks once, takes the tasks along, leaves the files, and can be undone', async (t) => {
  const r = await hear(t), file = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-goal-file-')), 'cards.txt');
  fs.writeFileSync(file, 'x');
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));
  const g = r.put(LIS([bob('s1', 'Make cards', { state: 'done', at: r.at(), out: { line: 'Cards.', text: 'Cards.', files: [file] } }), you('s2', 'Check your passport', { day: '2027-02-20' }), you('s3', 'Buy a plug', { day: '2027-02-21' })]));
  r.goals.inside.chores.sync(g);
  const tasks = () => r.list.items.filter((x) => x.goal === g.id && !x.done).length;
  assert.equal(tasks(), 2);
  const ask = async (yes) => { const said = r.say('Forget the Lisbon trip.'); await r.wait(() => r.agent.approval); const { question } = r.agent.approval; r.agent.answer(yes); await said; await sleep(20); return question; };
  assert.equal(await ask(false), 'Delete the plan, its results and its 2 open tasks? The file stays in Documents.');
  assert.deepEqual([r.last(), r.store.list().length, tasks()], ['All right, Lisbon stays.', 1, 2]);
  await ask(true);
  assert.deepEqual([r.last(), r.store.list().length, tasks(), fs.existsSync(file)], ['Gone.', 0, 0, true]);
  assert.equal((await r.say('Undo that.')).said, 'It’s back.');
  assert.deepEqual([r.store.list().length, tasks()], [1, 2]);
});

test('14: small things go where they went, and nobody speaks of goals', async (t) => {
  const r = await hear(t);
  r.put(LIS([you('s1', 'Pack')]));
  const before = JSON.stringify(r.store.list());
  for (const text of ['Make me a poster', 'Remind me tomorrow to call the bank', 'Plan my day', 'How do I plan a wedding?', 'What’s next?', 'Open the Lisbon folder', 'Yes.', 'Undo that.', 'The 9th.']) {
    assert.equal(r.talk.daily.goals.match(text, { direct: 'typed' }), null, text);
  }
  assert.equal(JSON.stringify(r.store.list()), before);
});

// --- what is not in the design's list, and goes wrong if nobody looks ---------------------------------------------------------------

test('A plan is not spoken of once they have gone on to something else, and waits on the page', async (t) => {
  const r = await hear(t);
  r.plans.ms = 300;
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.say('What time is it?');
  const n = r.captions.length;
  await r.wait(() => r.store.list().length);
  await sleep(500);
  assert.equal(r.captions.length, n);
  assert.equal(r.agent.offered || null, null);
  assert.equal((await r.page.view()).goals[0].state, 'draft');
});

test('“No” to beginning leaves it on the page, and a yes much later begins nothing', async (t) => {
  const r = await hear(t);
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.planned();
  assert.equal((await r.say('No.')).said, 'Okay.');
  await r.say('Yes.');
  assert.equal(r.store.list()[0].state, 'draft');
  r.clock.more = 10 * 60e3;
  free(r);
  await r.say('Begin the Lisbon trip.');
  assert.equal(r.store.list()[0].state, 'on');
});

test('A plan that cannot be used is asked for once more, and after that the wish is kept with a way to try again', async (t) => {
  const r = await hear(t);
  r.plans.plan = [{ steps: [] }, FAIR];
  await r.say('Help me with my science fair project about plants and music, it is due on the 14th.');
  await r.planned();
  assert.equal(r.asked.length, 2);
  assert.ok(r.asked[1].payload.wrong);
  r.plans.plan = () => ({ steps: [] });
  await r.say('Help me move to Leeds by June.');
  await r.wait(() => /couldn’t make a good plan/.test(r.last()));
  assert.equal(r.last(), 'I couldn’t make a good plan just now. Your wish stays on the page until I’m closed, so you can try again there.');
  const [row] = (await r.page.view()).planning;
  assert.match(row.trouble, /^I couldn’t make a good plan/);
  r.plans.plan = PARTY;
  assert.equal((await r.page.start({ wish: row.wish, id: row.id })).id, row.id);
  assert.ok(await r.wait(() => r.store.get(row.id)));
});

test('A change that the PC cannot read is asked of the model once, and what is unclear is asked back', async (t) => {
  const r = await hear(t), id = r.put(LIS([bob('s1', 'Compare hotels', { state: 'failed', why: 'x' }), you('s2', 'Pack')])).id;
  r.plans.change = [{ ops: [{ op: 'add', step: { id: 'n1', title: 'Visit the oceanarium', who: 'you', needs: [], uses: [], minutes: 90 } }] }, { ask: 'Which day would suit you?' }, { ops: [{ op: 'drop', step: 's2' }] }];
  const a = await r.say('For Lisbon, add something nice for the children.');
  assert.deepEqual([a.said, a.asked, a.thought], ['I’ve added “Visit the oceanarium”. Nothing else changes.', ['change'], 0]);
  assert.ok(r.store.get(id).spent > 0, 'what it cost is counted with the goal');
  assert.equal((await r.say('For Lisbon, make it less stressful.')).said, 'Which day would suit you?');
  await r.say('Any day in the first week, just less to carry.');
  assert.equal(r.store.get(id).steps.some((s) => s.id === 's2'), false);
});

test('Eight goals are enough, and without a key nothing is lost', async (t) => {
  const r = await hear(t);
  for (let n = 0; n < 8; n++) r.put(LIS([you('s1', 'Pack')], { title: `Trip number ${n}`, names: [`place${n}`] }));
  const a = await r.say('Help me organise our wedding on the 20th of June.');
  assert.deepEqual([a.said, a.asked], ['Eight goals are open already. Finish or forget one, then I’ll take this on.', []]);
  r.goals.drop(r.store.list()[0].id);
  r.agent.settings.key = () => '';
  await r.say('Help me organise our wedding on the 20th of June.');
  await r.wait(() => /need your OpenAI key to plan this/.test(r.last()));
  assert.equal(r.asked.length, 0);
  assert.match((await r.page.view()).planning[0].trouble, /need your OpenAI key to plan this/);
});

test('The buttons on the bar do the same as the words, once', async (t) => {
  const r = await hear(t), pressed = r.press;
  free(r);
  await r.say('Get me ready for my trip to Lisbon on the 9th of March.');
  await r.planned();
  const { id } = r.store.list()[0];
  pressed({ id, do: 'begin' });
  await r.wait(() => /on the first/.test(r.last()));
  assert.equal(r.store.get(id).state, 'on');
  const n = r.captions.length;
  pressed({ id, do: 'begin' });
  await sleep(50);
  assert.equal(r.captions.length, n);
});

test('The line of the day, the row on the start page, and what the model is told of a goal', async (t) => {
  const r = await hear(t), id = r.put(LIS([you('s1', 'Check your passport', { day: '2027-02-18', minutes: 5 }), ...DECIDES])).id;
  assert.equal(r.goals.dayLine(), 'For Lisbon, check your passport today, and two decisions are ready.');
  assert.deepEqual(r.goals.waiting(), [{ id, title: 'Trip to Lisbon', sub: 'Check your passport, today. Two decisions are ready' }]);
  assert.equal(r.goals.about('How warm is it in Lisbon?').id, id);
  assert.equal(r.goals.about('How warm is it in Rome?'), null);
  assert.equal(r.goals.about('What is a trip wire?'), null);
  const lore = (text) => r.agent.lore.map((f) => f({ texts: [text], fresh: true, wish: text })).filter(Boolean).join(' ');
  assert.match(lore('Which shoes for Lisbon?'), /Their goal “Trip to Lisbon”/);
  assert.doesNotMatch(lore('Which shoes for Rome?'), /goal/);
});

test('What the page asks for: a result, its addresses and files only, a paper, and a plan that is tried without being kept', async (t) => {
  const r = await hear(t), url = 'https://example.com/hotels', out = { line: 'Three hotels.', text: 'See https://example.com/more.', table: { head: ['Hotel', 'Price'], rows: [{ cells: ['Alfama', '84'], href: url }] }, files: ['/nowhere/x.pdf'], sources: [{ title: 'A', url: 'https://example.com/a' }] };
  const id = r.put(LIS([bob('s1', 'Compare hotels', { state: 'done', at: r.at(), out }), you('s2', 'Pack'), ...DECIDES])).id, links = [];
  r.ctx.openLink = async (u) => links.push(u);
  for (const u of [url, 'https://example.com/a', 'https://example.com/more']) await r.page.open({ id, step: 's1', url: u });
  assert.equal(links.length, 3);
  await assert.rejects(r.page.open({ id, step: 's1', url: 'https://example.com/other' }), /not in the result/);
  await assert.rejects(r.page.open({ id, step: 's1', n: 0 }), /not there any more/);
  assert.equal(r.page.picture({ id, step: 's1', n: 0 }), '');
  assert.match(await r.page.paper({ id, step: 's1', as: 'csv' }), /^Compare hotels.*\.csv$/);
  const was = r.store.get(id), did = await r.page.try({ id, ops: [{ op: 'due', day: '2027-03-15' }] });
  assert.ok(Array.isArray(did.moved));
  assert.equal(r.store.get(id), was);
  await r.page.alter({ id, ops: [{ op: 'tick', step: 's2', on: true }] });
  assert.equal(r.store.get(id).steps[1].state, 'done');
  r.page.undo(id);
  assert.equal(r.store.get(id).steps[1].state, 'open');
  await r.page.answers({ id, list: [{ step: 's5', pick: 1 }, { step: 's6', text: 'Setúbal' }] });
  assert.deepEqual(r.store.get(id).steps.slice(2).map((s) => s.answer), ['Baixa House', 'Setúbal']);
  assert.match((await r.page.say({ id, text: 'the budget is 700' })).said, /^Budget: 700 euros\./);
  const whole = await r.page.get(id);
  assert.deepEqual([whole.id, whole.undo, whole.partial], [id, true, false]);
  assert.equal(await r.page.get('nothere1'), null);
  await r.page.withMe({ id, step: 's2' });
  assert.equal(r.store.get(id).steps[1].state, 'open', 'doing it together never ticks it');
  r.page.drop(id);
  assert.equal(r.store.list().length, 0);
  assert.equal(r.goals.restore(), true);
  assert.equal(r.store.get(id).title, 'Trip to Lisbon');
});
