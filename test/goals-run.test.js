'use strict';
// Bob's steps, done beside whatever else he does: how many at once, who goes first, what is handed on, what happens when a
// result will not do, when the money ends, when somebody says stop, and when he is closed in the middle of it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { desk, until, step, HOTELS, NOW, QUIET } = require('./goals-rig');
const { apply } = require('../src/main/goals/change');

const GOOD = 'It is done.\n\nHere is all of it.';
const hotels = (id = 's1', more = {}) => step(id, 'Compare three hotels', 'bob', { what: 'Compare three hotels in {city}, none above {budget}.', uses: ['city', 'budget'], check: { say: 'three hotels with price and area', count: 3, fields: ['price', 'area'], max: 'budget' }, ...more });
const plain = (id, title, more = {}) => step(id, title, 'bob', { what: `${title}.`, ...more });
const orders = (r) => r.sent.map((x) => /The job: (.*?)[\\"]/.exec(x.text)?.[1]);

test('a goal from its yes to its end: done, checked, paid for and handed on, and not a word said', async (t) => {
  const r = await desk(t);
  r.reply(/The job: Compare three hotels/, HOTELS);
  r.reply(/The job: Write a page/, 'The page about the hotels is written.\n\nAlfama Rooms is in the old town. Rossio Stay is in the middle.');
  const id = r.goal([hotels(), plain('s2', 'Write a page about the hotels', { needs: ['s1'] })]);
  assert.equal(r.store.get(id).state, 'draft');
  r.run.tick();
  await r.sleep(30);
  assert.deepEqual(r.sent, [], 'nothing before the yes');
  r.run.begin(id);
  assert.equal(r.state(id, 's1').state, 'going');
  assert.ok(r.state(id, 's1').hold > 0 && r.run.doing(id).includes('s1'));
  await until(() => r.store.get(id).state === 'done');
  const [a, b] = r.store.get(id).steps;
  assert.deepEqual([a.state, a.out.checked, a.out.table.rows.length, a.tries, a.hold], ['done', true, 3, 1, 0]);
  assert.deepEqual([b.state, b.out.checked], ['done', true]);
  assert.ok(a.usd > 0 && Math.abs(r.store.get(id).spent - a.usd - b.usd) < 1e-6, 'what it cost stands on the goal, and the judging too');
  assert.match(r.sent[1].text, /Alfama Rooms/, 'the rows go along whole');
  assert.match(r.sent[0].text, /None above 100 euros/);
  assert.match(r.sent[0].text, /You only prepare\. Never book/);
  assert.ok(!/due|departure/i.test(r.sent[0].text), 'only the facts that the step names');
  assert.equal(r.asked.length, 1, 'only the page needs a reader');
  assert.deepEqual(r.silent(), QUIET);
  assert.deepEqual([r.talk.jobs.results || [], r.talk.jobs.recent.length, r.agent.history.length], [[], 0, 0]);
});

test('three side by side, never more, and one of each goal in turn', async (t) => {
  const r = await desk(t, { places: 6 }), open = r.gate(/The job/, GOOD);
  const one = r.goal([1, 2, 3, 4, 5].map((n) => plain(`s${n}`, `Look into thing ${n}`))), two = r.goal([plain('s1', 'Look into the other')], { title: 'Science fair' });
  r.run.begin(one);
  r.run.begin(two);
  await until(() => r.talk.jobs.asides.filter((j) => j.goal).length === 3);
  await r.sleep(60);
  assert.equal(r.talk.jobs.asides.length, 3);
  open();
  await until(() => r.store.get(one).state === 'done' && r.store.get(two).state === 'done');
  assert.deepEqual(r.silent(), QUIET);
});

test('what the user asks for goes first, and always finds a place', async (t) => {
  const r = await desk(t, { places: 2 }), open = r.gate(/Look into thing/, GOOD), mine = r.gate(/poem|limerick/, 'Here it is.\n\nRoses are red.');
  const id = r.goal([1, 2, 3].map((n) => plain(`s${n}`, `Look into thing ${n}`)));
  r.run.begin(id);
  await until(() => r.run.doing(id).length === 1);
  const a = r.crew.start({ kind: 'think', title: 'A poem', text: 'write a poem' });
  await until(() => a.state === 'background');
  const b = r.crew.start({ kind: 'think', title: 'A limerick', text: 'write a limerick' });
  open();
  await until(() => b.state === 'background', 3000);
  assert.ok(r.store.get(id).steps.filter((s) => s.state === 'done').length >= 1);
  await r.sleep(60);
  assert.equal(r.run.doing(id).length, 0, 'both places are theirs');
  mine();
  await until(() => r.store.get(id).state === 'done');
});

test('not good enough: once more with what is missing, then the best of it, marked', async (t) => {
  const r = await desk(t), less = HOTELS.split('\n').slice(0, -1).join('\n'), dear = HOTELS.replace('70 euros', '170 euros');
  r.reply(/The job/, dear, HOTELS);
  const id = r.goal([hotels()]);
  r.run.begin(id);
  await until(() => r.store.get(id).state === 'done');
  assert.match(r.sent[1].text, /not enough: Graça View costs more than 100 euros/);
  assert.deepEqual([r.state(id, 's1').tries, r.asked.length], [2, 0]);

  r.reply(/The job/, less);
  const again = r.goal([hotels(), plain('s2', 'Write about them', { needs: ['s1'] })]);
  r.run.begin(again);
  await until(() => r.state(again, 's1').state === 'part');
  await r.sleep(40);
  assert.deepEqual([r.state(again, 's1').why, r.state(again, 's1').out.table.rows.length, r.state(again, 's2').state, r.sent.length], ['only two of three', 2, 'open', 4], 'the lane has gone back once by itself, and what builds on it waits for a word');

  // A second try that brings nothing does not lose the first.
  r.reply(/The job/, dear, 'I couldn’t find any.', 'I couldn’t find any.');
  const third = r.goal([hotels()]);
  r.run.begin(third);
  await until(() => ['part', 'failed'].includes(r.state(third, 's1').state));
  assert.deepEqual([r.state(third, 's1').state, r.state(third, 's1').out?.table.rows.length], ['part', 3]);

  r.reply(/The job/, 'I couldn’t find any.');
  const none = r.goal([hotels()]);
  r.run.begin(none);
  await until(() => r.state(none, 's1').state === 'failed');
  assert.ok(r.state(none, 's1').why);
  assert.equal(r.state(none, 's1').out, null);
  assert.deepEqual(r.silent(), QUIET);
});

test('a reader looks at what cannot be counted; without an answer it is said that nobody has checked it', async (t) => {
  const r = await desk(t), id = r.goal([plain('s1', 'Write a letter', { check: { say: 'a letter with a greeting', count: 0, fields: [], max: '' } })]), seen = [];
  r.reply(/The job/, 'The letter is there.\n\nDear team, we come on Tuesday.');
  r.options.judge = async (payload) => { seen.push(payload); return seen.length === 1 ? { ok: false, missing: 'the greeting' } : { ok: true, missing: '' }; };
  r.run.begin(id);
  await until(() => r.store.get(id).state === 'done');
  assert.match(seen[0].check, /a letter with a greeting/);
  assert.match(r.sent[1].text, /the greeting/);
  assert.equal(r.state(id, 's1').out.checked, true);
  for (const bad of [async () => { throw new Error('no answer'); }, async () => ({}), async () => 'yes', async () => null]) {
    r.options.judge = bad;
    const next = r.goal([plain('s1', 'Write a letter')]);
    r.run.begin(next);
    await until(() => r.store.get(next).state === 'done');
    assert.equal(r.state(next, 's1').out.checked, false);
  }
});

test('the limit of a goal holds: a step that does not fit is not begun, and what is left has a price', async (t) => {
  const r = await desk(t), id = r.goal([plain('s1', 'Write one page'), plain('s2', 'Write a second page', { needs: ['s1'] }), plain('s3', 'Write a third page', { needs: ['s2'] })], { limit: 0.05 });
  r.reply(/The job/, { say: GOOD, tokens: 2500 });
  r.run.begin(id);
  await until(() => r.run.left(id), 4000);
  await r.sleep(60);
  const g = r.store.get(id), left = r.run.left(id);
  assert.ok(g.steps.some((s) => s.state === 'open') && g.spent <= g.limit, `${g.spent}`);
  assert.equal(left.steps, g.steps.filter((s) => s.state === 'open').length);
  assert.ok(left.usd > 0);
  const { goal } = apply(g, [{ op: 'limit', usd: 1 }], { rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: NOW });
  r.store.put(goal);
  r.run.tick();
  await until(() => r.store.get(id).state === 'done');
  assert.equal(r.run.left(id), null);
  assert.deepEqual(r.silent(), QUIET);
});

test('one that gets far too dear is stopped before it breaks the limit', async (t) => {
  const r = await desk(t), id = r.goal([plain('s1', 'Write one page')], { limit: 0.05 });
  r.reply(/The job/, async () => {
    const job = r.talk.jobs.asides.find((j) => j.goal);
    job.spent.usd = 0.2;
    r.talk.addCost(0.0001, true, null, 'think');
    await r.sleep(30);
    return GOOD;
  });
  r.run.begin(id);
  await until(() => r.state(id, 's1').state === 'failed');
  assert.match(r.state(id, 's1').why, /more than you allowed/);
  assert.ok(r.store.get(id).spent >= 0.2, 'what it has cost is said, whatever it was');
});

test('it needs hands: said at once, and nothing goes to the mouse', async (t) => {
  const r = await desk(t), id = r.goal([plain('s1', 'Sort the photos')]);
  r.reply(/The job/, 'SCREEN');
  r.run.begin(id);
  await until(() => r.state(id, 's1').state === 'failed');
  assert.deepEqual([r.state(id, 's1').why, r.sent.length, r.talk.jobs.queue.length, r.requests.length], ['It needs your hands', 1, 0, 0]);
  assert.deepEqual(r.silent(), QUIET);
});

test('stop stops, and is not worked around; going on is one word; rest is no stop', async (t) => {
  const r = await desk(t), id = r.goal([1, 2, 3, 4].map((n) => plain(`s${n}`, `Look into thing ${n}`)));
  let open = r.gate(/The job/, GOOD);
  r.run.begin(id);
  await until(() => r.run.doing(id).length >= 1);
  const running = r.run.doing(id);
  await r.sleep(10);
  r.talk.stopEverything();
  await until(() => running.every((s) => r.state(id, s).state === 'held'));
  await r.sleep(60);
  assert.deepEqual([r.state(id, running[0]).why, r.run.doing(id).length], ['You stopped it', 0], 'no other step takes its place');
  open();
  r.reply(/The job/, GOOD);
  r.run.go(id);
  await until(() => r.store.get(id).state === 'done');

  const next = r.goal([plain('s1', 'Write a page')]);
  open = r.gate(/The job/, GOOD);
  r.run.begin(next);
  await until(() => r.sent.at(-1).text.includes('Write a page'));
  r.talk.end();
  await until(() => r.state(next, 's1').state === 'open');
  await r.sleep(40);
  assert.deepEqual([r.state(next, 's1').tries, r.run.doing(next).length], [0, 0]);
  open();
  r.reply(/The job/, GOOD);
  await r.talk.start();
  await until(() => r.store.get(next).state === 'done');
});

test('one stopped in the Workshop is held alone, the others go on', async (t) => {
  const r = await desk(t, { places: 6 }), id = r.goal([plain('s1', 'Look into thing 1'), plain('s2', 'Look into thing 2')]), open = r.gate(/The job/, GOOD);
  r.run.begin(id);
  await until(() => r.run.doing(id).length === 2);
  r.talk.jobs.drop(r.talk.jobs.asides.find((j) => j.goal?.step === 's1').id);
  await until(() => r.state(id, 's1').state === 'held');
  open();
  await until(() => r.state(id, 's2').state === 'done');
  await r.sleep(30);
  assert.equal(r.state(id, 's1').state, 'held');
});

test('pause and going on; a change under a running step; undo and deletion leave no job behind', async (t) => {
  const r = await desk(t), id = r.goal([hotels()]);
  let open = r.gate(/The job/, HOTELS);
  r.run.begin(id);
  await until(() => r.sent.length === 1);
  r.run.pause(id);
  assert.deepEqual([r.store.get(id).state, r.state(id, 's1').state, r.talk.jobs.asides.length, r.run.doing(id)], ['paused', 'open', 0, []]);
  await r.sleep(40);
  assert.equal(r.sent.length, 1);
  r.run.go(id);
  await until(() => r.sent.length === 2);
  assert.equal(r.run.doing(id).length, 1);

  const { goal, did } = apply(r.store.get(id), [{ op: 'set', key: 'city', value: 'Porto' }], { rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: NOW });
  assert.deepEqual(did.halt, ['s1']);
  r.store.put(goal);
  r.run.halt(id, did.halt);
  r.run.tick();
  await until(() => r.sent.length === 3);
  assert.match(r.sent[2].text, /in Porto/);
  assert.equal(r.talk.jobs.asides.length, 1, 'only the new one');

  r.store.back(id); // nobody told the runner
  r.run.tick();
  await until(() => r.sent.length === 4);
  assert.match(r.sent[3].text, /in Lisbon/);
  assert.equal(r.talk.jobs.asides.length, 1);
  r.run.halt(id);
  r.store.drop(id);
  await r.sleep(30);
  assert.deepEqual([r.talk.jobs.asides.length, r.run.doing(id), r.store.list().length], [0, [], 0]);
  open();
  await r.sleep(30);
  assert.equal(r.store.list().length, 0, 'a late answer brings nothing back');
  assert.deepEqual(r.silent(), QUIET);
});

test('closed at any write: nothing is lost, nothing is done twice for nothing, and it goes on', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-goals-shut-')), first = await desk(t, { dir }), copies = [], put = first.store.put.bind(first.store);
  first.reply(/The job: Compare/, HOTELS);
  const id = first.goal([hotels(), plain('s2', 'Write a page', { needs: ['s1'] })]), write = first.store.write.bind(first.store);
  first.store.write = () => { write(); copies.push(fs.readdirSync(dir).filter((f) => /goals/.test(f)).map((f) => [f, fs.readFileSync(path.join(dir, f))])); };
  assert.ok(put);
  first.run.begin(id);
  await until(() => first.store.get(id).state === 'done');
  first.run.stop();
  assert.ok(copies.length >= 5, String(copies.length));
  const { Goals } = require('../src/main/goals/store'), { record } = require('../src/main/daily/common');
  const hide = (s) => Buffer.from(Buffer.from(s).map((b) => b ^ 90)), safeStorage = { isEncryptionAvailable: () => true, encryptString: hide, decryptString: (b) => hide(b).toString() };
  let spent = 0;
  for (const files of copies) {
    const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-goals-cut-'));
    for (const [f, data] of files) fs.writeFileSync(path.join(at, f), data);
    const g = new Goals({ db: () => record({ app: { getPath: () => at }, electron: { safeStorage } }, 'goals') }).get(id);
    fs.rmSync(at, { recursive: true, force: true });
    assert.ok(g, 'there after every write');
    for (const s of g.steps) {
      assert.notEqual(s.state, 'going');
      assert.equal(s.hold, 0);
      if (s.state === 'done') assert.ok(s.out.line);
    }
    assert.ok(g.spent >= spent - 0.2 && g.spent < 0.5);
    spent = Math.max(spent, g.spent);
  }
});

test('closing Bob while a step runs: billed, rested and written, and nothing goes on behind his back', async (t) => {
  const r = await desk(t), id = r.goal([hotels()]), open = r.gate(/The job/, HOTELS);
  r.run.begin(id);
  await until(() => r.sent.length === 1);
  r.talk.jobs.asides[0].spent.usd = 0.02;
  r.run.stop();
  assert.deepEqual([r.state(id, 's1').state, r.state(id, 's1').hold, Math.round(r.store.get(id).spent * 100)], ['open', 0, 2]);
  open();
  r.run.tick();
  await r.sleep(40);
  assert.equal(r.sent.length, 1);
});

test('without a line, with a wrong key or a busy service: no try is counted, and it is tried later and later', async (t) => {
  const r = await desk(t, { times: { minute: 1e6 } }), id = r.goal([plain('s1', 'Write a page')]);
  let n = 0;
  r.reply(/The job/, () => { n++; throw Object.assign(new Error('OpenAI does not take this key.'), { code: 'auth' }); });
  r.run.begin(id);
  await until(() => n === 1 && r.state(id, 's1').state === 'open');
  for (let i = 0; i < 4; i++) { r.run.tick(); await r.sleep(15); }
  assert.deepEqual([n, r.state(id, 's1').tries], [1, 0]);
  r.clock.at += 61e3;
  r.run.tick();
  await until(() => n === 2);
  await until(() => r.state(id, 's1').state === 'open');
  r.clock.at += 61e3;
  r.run.tick();
  await r.sleep(30);
  assert.equal(n, 2, 'the second time it waits longer');
  r.reply(/The job/, GOOD);
  r.clock.at += 5 * 60e3;
  r.run.tick();
  await until(() => r.store.get(id).state === 'done');
  assert.deepEqual(r.silent(), QUIET);
});

test('nothing begins while he rests, is private, is paused, has no key, or his own limit is reached', async (t) => {
  const r = await desk(t), id = r.goal([plain('s1', 'Write a page')]), { key } = r.ctx.settings;
  r.ctx.settings.key = () => '';
  r.run.begin(id);
  await r.sleep(30);
  r.ctx.settings.key = key;
  const was = r.agent.limit;
  Object.defineProperty(r.agent, 'limit', { value: 0, configurable: true, writable: true });
  r.run.tick();
  await r.sleep(30);
  Object.defineProperty(r.agent, 'limit', { value: was, configurable: true, writable: true });
  r.agent.assistPrivate = () => true;
  r.run.tick();
  await r.sleep(30);
  assert.equal(r.sent.length, 0);
  r.agent.assistPrivate = () => false;
  r.run.tick();
  await until(() => r.store.get(id).state === 'done');
});

test('slides are made from the rows before them; a tool that is not there and an empty file are said', async (t) => {
  const r = await desk(t);
  r.reply(/The job/, HOTELS);
  const id = r.goal([hotels(), step('s2', 'Make slides', 'bob', { make: 'slides', what: 'Make slides about the hotels.', needs: ['s1'] })]);
  r.run.begin(id);
  await until(() => r.store.get(id).state === 'done');
  const out = r.state(id, 's2').out;
  assert.deepEqual([out.files.length, out.project, out.checked], [1, 'm1', true]);
  assert.equal(r.asked.length, 0, 'the tool has looked at it itself');

  r.craft.bytes = '';
  const empty = r.goal([step('s1', 'Make slides', 'bob', { make: 'slides', what: 'Make slides.' })]);
  r.run.begin(empty);
  await until(() => ['part', 'failed'].includes(r.state(empty, 's1').state));
  assert.match(r.state(empty, 's1').why, /empty/);

  const gone = r.goal([step('s1', 'Make a video', 'bob', { make: 'video', what: 'Make a video.' })]);
  r.run.begin(gone);
  assert.equal(r.state(gone, 's1').state, 'failed');
  assert.deepEqual(r.silent(), QUIET);
});

test('what needs a yes is held until they press, asks then, and a no is a no', async (t) => {
  const r = await desk(t), make = () => r.goal([step('s1', 'Make a model', 'bob', { make: 'blender', what: 'Make a model of a tram.' })]), id = make();
  r.run.begin(id);
  await r.sleep(40);
  assert.deepEqual([r.state(id, 's1').state, r.state(id, 's1').why, r.craft.made], ['held', 'press', 0]);
  assert.deepEqual(r.silent(), QUIET);
  const answered = [];
  r.ctx.parts.crew.ask = async (q) => { answered.push(q); return answered.length > 1; };
  assert.equal(r.run.press(id, 's1'), true);
  await until(() => r.state(id, 's1').state === 'held' && answered.length === 1);
  assert.equal(r.state(id, 's1').why, 'You said no to it');
  assert.equal(r.run.press(id, 's1'), false);
  r.run.go(id);
  assert.equal(r.state(id, 's1').why, 'press', 'the question comes only after another press');
  r.run.press(id, 's1');
  await until(() => r.store.get(id).state === 'done');
  assert.equal(answered.length, 2);
});

test('options for all decisions at once, from what was found; nothing readable twice, then they say it themselves', async (t) => {
  const r = await desk(t);
  r.reply(/The job/, HOTELS);
  r.options.choose = async () => ({ decisions: [{ id: 's2', options: [{ label: 'Alfama Rooms', why: 'In the old town' }, { label: 'Graça View', why: 'The cheapest' }], pick: 1 }, { id: 's3', options: [{ label: 'only one' }], pick: 0 }] });
  const id = r.goal([hotels(), step('s2', 'Which hotel do you take?', 'decide', { needs: ['s1'] }), step('s3', 'Which part of town?', 'decide', { needs: ['s1'] }), step('s4', 'Book {s2}', 'you', { needs: ['s2'], what: 'Book {s2}.' }), plain('s5', 'Write about the hotel', { needs: ['s2'], what: 'Write about {s2}.' })]);
  r.run.begin(id);
  await until(() => r.state(id, 's2').options.length === 2);
  await r.sleep(40);
  const chosen = r.asked.filter((a) => a.payload.decisions);
  assert.deepEqual([chosen.length, chosen[0].payload.decisions.length, r.state(id, 's2').pick, r.state(id, 's3').options.length, r.state(id, 's3').tries], [1, 2, 1, 0, 1]);
  const { goal } = apply(r.store.get(id), [{ op: 'answer', step: 's2', pick: 0 }], { rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: r.clock.at });
  r.store.put(goal);
  r.run.tick();
  await until(() => r.state(id, 's5').state === 'done');
  assert.match(r.sent.at(-1).text, /Write about Alfama Rooms/);
  assert.match(r.sent.at(-1).text, /90 euros/, 'what the choice was made from goes along');

  r.options.choose = async () => { throw new Error('Unexpected token'); };
  const next = r.goal([hotels(), step('s2', 'Which?', 'decide', { needs: ['s1'] })]);
  r.run.begin(next);
  await until(() => r.state(next, 's2').tries === 1);
  await r.sleep(40);
  assert.equal(r.asked.filter((a) => a.payload.decisions).length, 3);
  assert.deepEqual(r.silent(), QUIET);
});

test('on its last day a decision is made for them, only once they could see it, and it is written that he did', async (t) => {
  const r = await desk(t), id = r.goal([step('s1', 'Which music?', 'decide', { options: [{ label: 'Classical' }, { label: 'Silence' }], pick: 1, latest: 5 }), plain('s2', 'Write about it', { needs: ['s1'], what: 'Write about {s1}.', latest: 5 })], { due: { day: '2027-02-23', is: 'hand-in' } });
  r.run.begin(id);
  await r.sleep(40);
  assert.equal(r.state(id, 's1').state, 'open', 'they have only just seen it');
  r.clock.at += 4 * 3600e3;
  r.run.tick();
  await until(() => r.store.get(id).state === 'done');
  const s = r.state(id, 's1');
  assert.deepEqual([s.answer, s.assumed], ['Silence', true]);
  assert.match(r.store.get(id).log.map((l) => l.text).join('\n'), /Goes on with “Silence” until you say otherwise/);
  assert.match(r.sent[0].text, /Write about Silence/);
  assert.deepEqual(r.silent(), QUIET);

  const never = r.goal([step('s1', 'Which music?', 'decide', { options: [{ label: 'A' }, { label: 'B' }] }), step('s2', 'Buy it', 'you', { needs: ['s1'] })], { due: null });
  r.run.begin(never);
  r.clock.at += 40 * 864e5;
  r.run.tick();
  await r.sleep(60);
  assert.equal(r.state(never, 's1').state, 'open', 'without a last day nothing is ever assumed');
});

test('midnight: what was missed moves on, without a word and without a place in the undo', async (t) => {
  const r = await desk(t), id = r.goal([step('s1', 'Buy seeds', 'you', { day: '2027-02-18' }), step('s2', 'Plant them', 'you', { needs: ['s1'], day: '2027-02-19' })], { due: { day: '2027-04-01', is: 'hand-in' } });
  r.run.begin(id);
  await r.sleep(30);
  const before = r.store.get(id).steps.map((s) => s.day), changed = r.store.get(id).changed;
  r.clock.at += 6 * 864e5;
  r.run.tick();
  await until(() => r.state(id, 's1').day !== before[0] || r.state(id, 's2').day !== before[1]);
  assert.ok(r.state(id, 's2').day > '2027-02-24', r.state(id, 's2').day);
  assert.equal(r.store.get(id).changed, changed);
  r.store.back(id);
  assert.equal(r.store.get(id).state, 'draft', 'the last thing that they did was to begin it');
  assert.deepEqual(r.silent(), QUIET);
});

test('nothing runs and no clock ticks without a goal that is on', async (t) => {
  const r = await desk(t), set = global.setInterval;
  let clocks = 0;
  global.setInterval = (...a) => { clocks++; return set(...a); };
  t.after(() => { global.setInterval = set; });
  r.goal([plain('s1', 'Write a page')]);
  r.run.tick();
  await r.sleep(20);
  assert.equal(clocks, 0);
  assert.equal(r.sent.length + r.asked.length, 0);
});

test('the line goes away in the middle: it waits without a word, and goes on where it was', async (t) => {
  const r = await desk(t, { times: { minute: 20 } }), id = r.goal([plain('s1', 'Write a page'), plain('s2', 'Write another', { needs: ['s1'] })]);
  let down = true, tries = 0;
  Object.assign(r.talk.jobs.line.times, { first: 20, most: 40, say: 60, tries: 4 }); // it gives up soon, as after a night without a line
  const { ready } = r.agent.socket;
  r.agent.socket.ready = async () => { if (down) throw Object.assign(new Error('no line'), { code: 'network' }); return ready?.call(r.agent.socket); };
  r.reply(/The job/, () => { tries++; if (down) throw Object.assign(new Error('Can’t reach OpenAI. Check your internet connection.'), { code: 'network' }); return GOOD; });
  r.run.begin(id);
  await until(() => r.run.offline());
  await until(() => r.state(id, 's1').state === 'open', 8000);
  await r.sleep(150);
  assert.equal(r.store.get(id).steps.filter((s) => s.state === 'failed' || s.tries).length, 0);
  assert.ok(tries < 6, String(tries));
  assert.equal(r.run.offline(), true);
  assert.deepEqual(r.silent(), QUIET);
  const [{ steps }, at] = [r.store.get(id), tries];
  assert.deepEqual([steps[0].tries, steps[0].why, at < 6], [0, '', true]);
  down = false;
  r.clock.at += 20 * 60e3;
  await until(() => r.store.get(id).state === 'done', 20000);
  assert.deepEqual([r.run.offline(), r.run.seen(id)], [false, {}]);
  assert.deepEqual(r.silent(), QUIET);
});

test('whatever they do in whatever order: one job a step at most, nothing held for a step that rests, and it ends', async (t) => {
  const r = await desk(t, { places: 5 });
  let seed = 7;
  const chance = (n) => (seed = (seed * 48271) % 2147483647) % n, lie = () => ({ rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: r.clock.at });
  let n = 0;
  r.reply(/The job/, async () => { await r.sleep(chance(25)); return ++n % 5 ? { say: GOOD, tokens: 50 } : 'I couldn’t find that.'; });
  r.options.choose = async (p) => ({ decisions: p.decisions.map((d) => ({ id: d.id, options: [{ label: 'One' }, { label: 'Two' }], pick: 0 })) });
  const make = (k) => r.goal([plain('s1', 'Look one up', { uses: ['city'], what: 'Look up {city}.' }), plain('s2', 'Look two up'), step('s3', 'Which?', 'decide', { needs: ['s1'] }), plain('s4', 'Write it', { needs: ['s3', 's2'], what: 'Write about {s3} in {city}.', uses: ['city'] }), step('s5', 'Read it', 'you', { needs: ['s4'] })], { title: `Goal ${k}`, limit: 5 });
  const ids = [make(1), make(2)], ops = [(g) => ({ op: 'set', key: 'city', value: ['Porto', 'Lisbon', 'Faro'][chance(3)] }), () => ({ op: 'again', step: ['s1', 's2', 's4'][chance(3)] }), () => ({ op: 'tick', step: 's5', on: !!chance(2) }), () => ({ op: 'answer', step: 's3', text: ['One', 'Two', 'Neither'][chance(3)] }), () => ({ op: 'skip', step: 's2', on: !!chance(2) }), () => ({ op: 'drop', step: 's2' }), () => ({ op: 'give', step: 's2', who: chance(2) ? 'you' : 'bob' }), () => ({ op: 'due', day: chance(2) ? '2027-03-20' : '2027-02-20' })];
  ids.forEach((id) => r.run.begin(id));
  for (let i = 0; i < 160; i++) {
    const id = ids[chance(2)], g = r.store.get(id), what = chance(14);
    if (what < 9) { const { goal, did } = apply(g, [ops[chance(ops.length)](g)], lie()); r.store.put(goal); r.run.halt(id, did.halt); r.run.tick(); }
    else if (what === 9) r.run.pause(id);
    else if (what === 10) r.run.go(id);
    else if (what === 11) { r.store.back(id); r.run.tick(); }
    else if (what === 12) r.talk.stopEverything();
    else r.clock.at += chance(20) * 3600e3;
    if (chance(3)) await r.sleep(chance(12));
    const mine = r.talk.jobs.asides.filter((j) => j.goal && !j.ended).map((j) => `${j.goal.id} ${j.goal.step}`);
    assert.equal(new Set(mine).size, mine.length, `two jobs for one step after ${i}`);
    for (const x of ids) for (const s of r.store.get(x)?.steps || []) if (s.state !== 'going') assert.equal(s.hold, 0);
  }
  for (const id of ids) {
    if (r.store.get(id).state === 'draft') r.run.begin(id);
    r.run.go(id);
  }
  for (let i = 0; i < 40; i++) {
    for (const id of ids) {
      const { goal } = apply(r.store.get(id), r.store.get(id).steps.flatMap((s) => (['failed', 'part'].includes(s.state) ? [{ op: 'skip', step: s.id }] : s.state === 'stale' && !s.redo ? [{ op: 'again', step: s.id }] : s.who === 'decide' && s.state === 'open' && s.options.length ? [{ op: 'answer', step: s.id, pick: 0 }] : s.who === 'you' && s.state !== 'done' ? [{ op: 'tick', step: s.id }] : [])), lie());
      r.store.put(goal);
      r.run.go(id);
    }
    await r.sleep(40);
    if (ids.every((id) => r.store.get(id).state === 'done')) break;
  }
  assert.deepEqual(ids.map((id) => r.store.get(id).state), ['done', 'done'], JSON.stringify(r.store.get(ids[0]).steps.map((s) => [s.id, s.state, s.why])));
  await until(() => !r.talk.jobs.asides.some((j) => j.goal));
  assert.deepEqual({ ...r.silent(), captions: r.captions.filter((c) => c !== 'Stopped.') }, QUIET, 'only their own “stop” has an answer');
});

test('at the start of Bob the file is left alone for a moment, and then what was on goes on', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-goals-again-')), first = await desk(t, { dir }), id = first.goal([plain('s1', 'Write a page')]), open = first.gate(/The job/, GOOD);
  first.run.begin(id);
  await until(() => first.sent.length === 1);
  first.run.stop();
  open();
  const r = await desk(t, { dir, times: { first: 60 } });
  r.reply(/The job/, GOOD);
  r.run.tick();
  r.run.tick();
  assert.equal(r.store.goals, null);
  await until(() => r.store.goals && r.store.get(id).state === 'done');
  assert.equal(r.sent.length, 1);
  assert.deepEqual(r.silent(), QUIET);
});

test('never more than the limit, however dear the answers get, and what is paid for is kept', async (t) => {
  for (const tokens of [20000, 38000, 60000]) {
    const r = await desk(t, { places: 5 }), id = r.goal([plain('s1', 'Research hotels'), plain('s2', 'Research trams'), plain('s3', 'Research museums')], { limit: 0.35 });
    r.reply(/The job/, { say: GOOD, tokens });
    r.run.begin(id);
    await until(() => r.run.left(id) && !r.run.doing(id).length, 4000);
    const g = r.store.get(id);
    assert.ok(g.spent <= g.limit, `${tokens}: ${g.spent}`);
    assert.ok(g.steps.every((s) => ['done', 'open'].includes(s.state)) && g.steps[0].state === 'done', g.steps.map((s) => s.state).join());
  }
});
