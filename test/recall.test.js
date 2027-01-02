'use strict';
// Bob knows his earlier tasks: which one is meant, how far it got, and that he goes on with what is open and with
// nothing else. The sentences are in recall-world.js, the numbers of all of them come from recall-bench.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob } = require('./undo-rig');
const { sleep } = require('./rig');
const { everyone } = require('./all-parts');
const { NOW, JOBS } = require('./recall-world');
const { run } = require('./recall-bench');
const { farOf, picture, worth } = require('../src/main/recall/picture');
const { recognise, choose } = require('../src/main/recall/match');
const tell = require('../src/main/recall/tell');
const { Journal } = require('../src/main/undo/journal');
const make = require('../src/main/parts/recall');

const DAY = 864e5;
const { LATER, LATER_NOT, LAST, LAST_NOT } = require('./recall-world');

test('of the sentences about 30 tasks he takes nearly all for the right one, and none for a wrong one', () => {
  for (const r of [run(), run(LATER, LATER_NOT), run(LAST, LAST_NOT)]) {
    assert.ok(r.right / r.of >= 0.95, `${r.right} of ${r.of}: ${r.faults.join('\n')}`);
    assert.equal(r.wrong, 0, r.faults.join('\n'));
    assert.equal(r.falsely, 0, r.faults.join('\n'));
  }
});

test('one picture for a task that was taken up several times', () => {
  const job = (id, at, more) => ({ id, at, end: at + 6e4, text: 'plan the trip to Lisbon', how: 'job', steps: [], outcome: 'stopped', turns: 9, ...more });
  const plan = (at) => ({ list: ['Find the flight', 'Book the hotel', 'Rent a car'], proof: [[], [], []], before: [], at });
  const all = picture({ jobs: [job('c', 3e9, { far: { plan: plan(3), of: 'b' } }), job('b', 2e9, { far: { plan: plan(2) } }), job('a', 1e9, { outcome: 'ignore' })] });
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].ids, all[0].count, all[0].at, all[0].state], [['c', 'b'], { done: 2, of: 3 }, 2e9, 'open']);
  assert.ok(worth(all[0]));
  assert.ok(!worth(picture({ jobs: [job('x', 1, { turns: 1 })] })[0]), 'a stop after a moment is nothing to come back to');
  // Where the books of a long job are kept, they tell more than the plan does.
  const kept = { wish: 'x', facts: [], made: [], deeds: [], plan: null, ledger: { turns: 80, saved: ['Out.xlsx'], left: [], tally: { own: false, items: [['a', 1], ['b', 2, 'no address'], ['c', 0]] } } };
  const far = farOf({ kept: () => kept, goal: { said: [{ text: 'only the open ones' }] } });
  const [t] = picture({ jobs: [job('d', 1, { far })] });
  assert.deepEqual([t.count, t.words, t.results[0].name, t.parts[1].state], [{ done: 1, of: 3 }, ['only the open ones'], 'Out.xlsx', 'left']);
});

test('what is kept of a job is small and without secrets', () => {
  const far = farOf({ steps: { list: Array(12).fill('x'.repeat(200)), proof: [], before: [], at: 2 }, facts: Array(30).fill('the password is Tulip-77 and ' + 'y'.repeat(900)), made: [], deeds: Array(50).fill('z'.repeat(300)) });
  assert.ok(JSON.stringify(far).length <= 8000, String(JSON.stringify(far).length));
  assert.doesNotMatch(JSON.stringify(far), /Tulip/);
});

test('progress is told in parts and numbers', () => {
  const tasks = picture({ jobs: JOBS }), of = (id) => tasks.find((t) => t.id === id);
  const lisbon = tell.answer(of('lisbon'), 'far', { now: NOW }).answer;
  assert.match(lisbon, /^Four of six are done\. Open: book the hotel and rent the car\. You stopped it on Monday\.$/);
  assert.match(tell.answer(of('lisbon'), 'far', { now: NOW, unnamed: true }).answer, /^“.*Lisbon.*”: four of six are done\. /);
  assert.match(tell.answer(of('packing'), 'done', { now: NOW }).answer, /^Yes, that was done on Tuesday\./);
  for (const t of tasks) for (const ask of ['far', 'left', 'done', 'where', 'when', 'why', 'what', 'changed', 'many']) {
    const { answer } = tell.answer(t, ask, { now: NOW });
    assert.ok(answer.length < 420 && !/undefined|null|NaN|\.\.|  | \./.test(answer), `${t.id} ${ask}: ${answer}`);
    if (t.state === 'open') assert.doesNotMatch(answer, /^Yes/, `${t.id} ${ask}`);
  }
  for (const t of tasks) assert.ok(tell.line(t, 'on', { now: NOW }).length < 1500);
});

test('the answer to “which one?”', () => {
  const tasks = picture({ jobs: JOBS }), two = ['april', 'march'].map((id) => tasks.find((t) => t.id === id));
  assert.equal(choose('the second one', two), two[1]);
  assert.equal(choose('the one for March', two), two[1]);
  assert.equal(choose('neither', two), 'none');
  assert.equal(choose('what is the weather like in Rome', two), null);
});

test('a job that comes again is only mentioned when nothing that matters is different', () => {
  const tasks = picture({ jobs: [{ id: 'a', at: 1, end: 2, text: 'make a budget sheet for April', how: 'job', outcome: 'done', turns: 9, steps: [{ op: 'made', to: '/x/Budget.xlsx' }] }] });
  assert.equal(recognise('make a budget sheet for April', tasks)?.how, 'like');
  assert.equal(recognise('please make a budget spreadsheet for April', tasks)?.how, 'like');
  for (const s of ['make a budget sheet for May', 'make a budget sheet for April 2027', 'make a packing sheet for April', 'open the budget sheet']) assert.equal(recognise(s, tasks), null, s);
});

test('the journal: how far a job got does not say that it is over, and can be taken off the disk', (t) => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-far-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const one = new Journal(dir), job = one.begin({ text: 'log in with password: Tulip-77', how: 'job' });
  one.step(job, { op: 'page', name: 'x' });
  one.far(job, { plan: { list: ['Secret plan'], at: 1 } });
  let [j] = Object.assign(new Journal(dir), {}).jobs.length ? [] : ((n) => (n.load(), n.jobs))(new Journal(dir));
  assert.deepEqual([j.cut, j.far.plan.at], [true, 1]);
  one.far(job, null);
  const file = fs.readFileSync(one.fileOf(job), 'utf8');
  assert.doesNotMatch(file, /Secret plan|Tulip/);
  [j] = ((n) => (n.load(), n.jobs))(new Journal(dir));
  assert.deepEqual([j.steps.length, j.far], [1, undefined]);
  one.close(job);
});

/** Bob with his history and this part, and what an earlier Bob has left behind, made `days` older. */
async function again(t, was = null, { days = 1, settings } = {}) {
  const b = await bob(t, {}, { settings }), quit = [];
  if (was) {
    const to = path.join(b.own, 'undo');
    fs.mkdirSync(to, { recursive: true });
    for (const n of fs.readdirSync(path.join(was.own, 'undo')).filter((x) => x.endsWith('.jsonl'))) fs.writeFileSync(path.join(to, n), fs.readFileSync(path.join(was.own, 'undo', n), 'utf8').split(JSON.stringify(was.user).slice(1, -1)).join(JSON.stringify(b.user).slice(1, -1)).replace(/"(at|end|time)":(\d{13})/g, (_, k, v) => `"${k}":${v - days * DAY}`));
    for (const f of was.ls('Documents')) b.put(`Documents/${f}`, was.read(`Documents/${f}`), Date.now() - days * DAY);
  }
  b.parts.undo = { inside: b.undo };
  b.settings = b.agent.settings;
  b.recall = make({ app: { getPath: (n) => (n === 'userData' ? b.own : b.at(n.charAt(0).toUpperCase() + n.slice(1))) }, agent: b.agent, talk: b.talk, input: b.input, uia: b.uia, settings: b.agent.settings, files: b.files, parts: b.parts, shell: {}, home: { tell() {}, open: (n) => b.opened.push(n) }, onQuit: (fn) => quit.push(fn), wake: async () => {} }, { times: { offer: 1e6, look: 1e6 } });
  t.after(() => quit.forEach((fn) => fn()));
  await b.talk.start();
  return b;
}
const WISH = 'compare three laptops and write a list, a table and a summary of them';
test('that a window is private may come out after the job: the note on it goes, and nobody had to wait for that', async (t) => {
  const b = await again(t), asked = [];
  let tell;
  b.input.windows = [{ id: 7, title: 'Laptops - Google Chrome', exe: 'chrome', front: true }];
  b.uia.address = (_id, _info, how) => (asked.push(how), new Promise((r) => (tell = r)));
  b.script.push({ text: 'plan: First | Second\nkey f2\n' }, { text: 'done Finished.\n' });
  await b.talk.submit(WISH);
  await b.idle();
  for (let i = 0; i < 60 && !tell; i++) await sleep(20);
  const job = b.undo.journal.jobs.at(-1);
  assert.ok(job.far, 'it was noted');
  assert.deepEqual(asked, [{ aside: true }]);
  tell({ hidden: true, address: '' });
  await sleep(20);
  assert.equal(job.far, undefined);
});

test('a task narrowed in preview keeps its history but cannot replay the original wish after restart', async (t) => {
  const b = await again(t);
  b.agent.once('begin', () => b.talk.jobs.declinedPreview());
  b.script.push({ text: 'key f2\ndone I did the selected part.\n' });
  await b.talk.submit(WISH);
  await b.idle();
  await b.undo.settled();
  const c = await again(t, b), [task] = c.recall.tasks();
  assert.equal(task.noReplay, true);
  assert.match((await c.recall.goOn(task)).answer, /preview/);
  await c.talk.submit('do that laptop comparison again');
  assert.match(c.captions.at(-1), /preview/);
  assert.equal(c.requests.length, 0);
  assert.equal(c.recall.offer(task, 'Go on?'), false);
});

/** Yesterday: a plan of four, of which two were done when it was stopped. */
async function yesterday(t) {
  const b = await again(t);
  b.script.push({ text: 'plan Find the laptops | Write the list | Write the table | Write the summary\nnote cheapest is the Nova at 699\n' }, { text: 'step 2\ndisk text Documents\\Laptops.txt: Nova 699\n' }, { text: 'step 3\nwait 30\n', ms: 3000 });
  await b.talk.submit(WISH);
  for (let i = 0; i < 400 && b.requests.length < 3; i++) await sleep(5);
  await sleep(20);
  b.agent.halt();
  await b.idle();
  await b.undo.settled();
  assert.deepEqual(b.ls('Documents'), ['Laptops.txt']);
  return b;
}

test('stopped halfway yesterday, Bob started again: “carry on with …” does only what is open', async (t) => {
  const b = await again(t, await yesterday(t));
  assert.match(await b.tell('how far did you get with the laptops?'), /^Two of four are done\. Open: write the table and write the summary\. You stopped it yesterday\. Should I go on with it\?$/);
  assert.equal(b.requests.length, 0, 'that takes no model');
  b.script.push({ text: 'step 3\ndisk text Documents\\Table.txt: Nova | 699\nstep 4\ndisk text Documents\\Summary.txt: Take the Nova\ndone All four parts are done.\n' });
  const from = b.captions.length;
  await b.tell('carry on with the laptop comparison from yesterday');
  const first = JSON.stringify(b.requests[0].input.filter((i) => i.role !== 'developer'));
  assert.match(b.captions.slice(from).join('|'), /Going on with “.*”: two of four are done\. Next: write the table\./);
  assert.match(first, /You go on with your job/);
  assert.match(first, /Begin with “Write the table” and do nothing of the rest again/);
  assert.match(first, /Laptops\.txt[^"]*still there, unchanged/);
  assert.match(first, /cheapest is the Nova at 699/, 'he knows what he had found out');
  assert.equal(b.requests.length, 1);
  assert.deepEqual(b.ls('Documents'), ['Laptops.txt', 'Summary.txt', 'Table.txt']);
  assert.equal(b.read('Documents/Laptops.txt'), 'Nova 699', 'what was done is not done again');
  // One task, and it is finished now.
  const [task, ...others] = b.recall.tasks().filter((x) => /laptop/i.test(x.text));
  assert.deepEqual([others.length, task.state, task.text, task.count], [0, 'done', WISH, { done: 4, of: 4 }]);
  assert.match(await b.tell('did you ever finish the laptop comparison?'), /^Yes, that was done/);
  assert.equal(b.recall.open().length, 0);
});

test('where the agent can take up a job itself, it gets all that it kept', async (t) => {
  const b = await again(t, await yesterday(t)), sent = [];
  Object.assign(b.agent, { takeUp() {}, send: (text, how) => sent.push([text, how]) });
  await b.talk.submit('carry on with the laptop comparison');
  const [[text, { from }]] = sent;
  assert.match(text, /^Go on with this, which broke off: compare three laptops/);
  assert.deepEqual([from.wish, from.plan.at, from.plan.list.length, from.plan.proof.length, from.plan.before], [WISH, 3, 4, 4, []]);
  assert.match(from.facts.join(), /cheapest is the Nova/);
  assert.ok(from.at < Date.now() - DAY / 2 && from.ledger);
});

test('what was done is gone: he says so and begins again', async (t) => {
  const b = await again(t, await yesterday(t));
  fs.rmSync(b.at('Documents/Laptops.txt'));
  b.script.push({ text: 'done ok\n' });
  const from = b.captions.length;
  await b.tell('carry on with the laptop comparison');
  assert.match(b.captions.slice(from).join('|'), /is gone, so I begin again/);
  assert.match(JSON.stringify(b.requests[0].input), /once more: “Laptops\.txt”, which held what was done of it yesterday, is gone/);
});

test('he offers it once, and never again after a no', async (t) => {
  const was = await yesterday(t), b = await again(t, was);
  b.undo.journal.load();
  assert.equal(b.recall.welcome(), true);
  assert.match(b.captions.at(-1), /is not finished yet: \w+ of four .*Should I go on with it\?$/);
  await b.tell('no');
  assert.equal(b.requests.length, 0);
  assert.equal(b.recall.welcome(), false);
  assert.equal(b.recall.look(), false);
  const later = await again(t, b);
  later.undo.journal.load();
  assert.equal(later.recall.welcome(), false, 'nor on the next day');
  // A yes goes on with it.
  const c = await again(t, was);
  c.undo.journal.load();
  c.recall.welcome();
  c.script.push({ text: 'done ok\n' });
  await c.tell('yes');
  assert.match(JSON.stringify(c.requests[0].input), /You go on with your job/);
});

test('nothing is written down in a private window, or when no history is wanted', async (t) => {
  const b = await again(t);
  b.input.windows = [{ id: 1, title: 'Clinic - Google Chrome (Incognito)', exe: 'chrome', front: true }];
  b.script.push({ text: 'plan Open the clinic | Find a time | Book it\nnote room 4\n' }, { text: 'step 2\nwait 1\n' }, { text: 'done ok\n' });
  await b.tell('book a visit for me here');
  assert.equal(b.undo.journal.jobs[0].far, undefined);
  assert.ok(b.recall.secret(), 'parts/long.js asks for it');
  for (const n of fs.readdirSync(path.join(b.own, 'undo')).filter((x) => x.endsWith('.jsonl'))) assert.doesNotMatch(fs.readFileSync(path.join(b.own, 'undo', n), 'utf8'), /Find a time|room 4/);
  const c = await again(t, null, { settings: { keepUndo: 0 } });
  c.script.push({ text: 'plan One thing | Two thing | Three thing\n' }, { text: 'done ok\n' });
  await c.tell('make three things for the fair');
  assert.ok(!fs.existsSync(path.join(c.own, 'undo')) || !fs.readdirSync(path.join(c.own, 'undo')).length);
});

test('“the same as last time but for …” goes to the model with what there was', async (t) => {
  const b = await again(t);
  b.script.push({ text: 'disk text Documents\\Packing Lisbon.txt: socks\ndone The list is made.\n' }, { text: 'done ok\n' });
  await b.tell('make a packing list for Lisbon');
  await b.tell('make the same packing list as last time, but for Rome');
  const said = JSON.stringify(b.requests[1].input);
  assert.match(said, /They mean your earlier job “make a packing list for Lisbon”/);
  assert.match(said, /with this difference: for Rome/);
  assert.match(said, /Packing Lisbon\.txt/);
  assert.match(await b.tell('where did you save the packing list for Lisbon?'), /“Packing Lisbon\.txt” in .*Documents/);
  const { opened } = b;
  await b.tell('open the packing list you made for Lisbon');
  assert.match(b.captions.at(-1), /Here is “Packing Lisbon\.txt”/);
  assert.ok(opened);
});

test('two that fit: one short question, and the answer to it counts', async (t) => {
  const b = await again(t);
  for (const place of ['Lisbon', 'Rome']) {
    b.script.push({ text: `disk text Documents\\Packing ${place}.txt: socks\ndone The list is made.\n` });
    await b.tell(`make a packing list for ${place}`);
  }
  const n = b.requests.length;
  assert.match(await b.tell('where did you save the packing list?'), /^Which one: “.*” or “.*”\?$/);
  assert.match(await b.tell('the one for Lisbon'), /Packing Lisbon\.txt/);
  assert.match(await b.tell('no, the other one'), /Packing Rome\.txt/);
  assert.equal(b.requests.length, n, 'none of it takes a model');
});

test('neighbours keep what is theirs', async (t) => {
  const b = await everyone(t, { bare: true });
  const { journal } = b.ctx.parts.undo.inside;
  for (const text of ['plan the trip to Lisbon', 'make a budget sheet for the household']) {
    const job = journal.begin({ text, how: 'job' });
    journal.step(job, { op: 'made', to: `/nowhere/${text.slice(-6)}.xlsx`, how: 'new' });
    journal.patch(job, { end: Date.now() - 1000, outcome: 'stopped', turns: 9 });
    journal.far(job, { plan: { list: ['A part', 'B part', 'C part'], proof: [[], [], []], before: [], at: 2 } });
  }
  // The last one begins the budget again. Whether it is finished is then known by those who hold the jobs at work, see crew/stand.js.
  for (const s of ['how far did you get with the trip to Lisbon', 'did you finish the budget', 'what did you leave unfinished', 'carry on with the household budget']) {
    const { who, all } = await b.route(s);
    assert.ok(who === 'recall' || (who === 'agent' && all.includes('recall')), `${s}: ${all}`);
  }
  for (const s of ['stop', 'what time is it', 'did you hear that', 'undo that', 'what did you do yesterday', 'continue', 'open the budget', 'remind me to finish the budget tomorrow', 'delete that', 'how far is Lisbon', 'what is left on my list', 'play the same song again', 'where is my phone']) assert.notEqual((await b.route(s)).who, 'recall', s);
});

test('asked in passing, as people do: by the time alone, with a tag at the end, and to be left alone', () => {
  const { asked } = require('../src/main/recall/ask'), { recognise } = require('../src/main/recall/match'), { lately } = require('../src/main/talk/lately');
  const day = 864e5, one = (id, ago, text, more = {}) => ({ id, at: NOW - ago * day, end: NOW - ago * day + 6e5, text, how: 'job', steps: [], said: 'Done.', outcome: 'done', turns: 9, ...more });
  const plan = { plan: { list: ['Look at one', 'Look at two', 'Compare'], proof: [[], [], []], before: [], at: 2 } };
  const tasks = picture({ jobs: [one('receipts', 0.1, 'sort the receipts by month', { outcome: 'stopped', far: plan }), one('laptops', 1, 'find three laptops under 800 dollars'), one('flights', 3, 'look up flights to Denver', { outcome: 'stopped', far: plan })] });
  const got = (s) => { const r = recognise(s, tasks, { now: NOW }); return r && [r.how, r.task?.id, ...(r.ask ? [r.ask] : [])].join(' '); };
  assert.equal(got('pick up where you left off'), 'on receipts');
  assert.equal(got('you never finished the flights did you'), 'about flights done', 'a question starts nothing');
  assert.equal(got('forget about the Denver flights I don’t need em anymore'), 'leave flights');
  assert.equal(got('do that laptop search again but cheaper'), 'again laptops');
  assert.equal(got('uh what happened with the thing from yesterday'), 'about laptops what');
  for (const s of ['what’s still on your plate', 'which of my things are still unfinished']) assert.equal(asked(s)?.how, 'unfinished', s);
  for (const s of ['what were you doing for me yesterday', 'what have you got done today']) assert.ok(lately(s, NOW), s);
  for (const s of ['forget about the laptop charger', 'I don’t need this window anymore', 'never mind', 'what happened yesterday in the news', 'pick up the phone', 'remember that Dana is my manager', 'you never call me', 'do that again']) assert.equal(got(s), null, s);
});

test('“you did X already, right?” asks, and a weekday says when', () => {
  const { asked } = require('../src/main/recall/ask'), { lately } = require('../src/main/talk/lately');
  assert.deepEqual([asked('you did my packing list already, right')].map((a) => a && [a.how, a.ask]), [['about', 'done']]);
  const saturday = new Date(2026, 11, 26, 14).getTime(), got = lately('what did I have you do on Wednesday', saturday);
  assert.equal(got?.name, 'On Wednesday');
  assert.equal(new Date(got.from).getDate(), 23);
  assert.equal(new Date(lately('what did you do on Saturday', saturday).from).getDate(), 19, 'a day of that name that is over');
  assert.equal(lately('what do you do on Wednesday', saturday), null);
});
