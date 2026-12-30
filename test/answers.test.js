'use strict';
// One question after another while a large job goes on: each is answered at once and by itself, and the job does not lose a
// step, wait, or hear of it. The model here takes its time, see aside-rig.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { busy, sleep } = require('./aside-rig');
const { rig } = require('./rig');
const { filesSkill } = require('../src/main/library/ask');

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const LIMA = [/capital of Peru/i, 'Lima.', 300], WALL = [/Berlin Wall/i, 'In 1989.', 250], HAMLET = [/Hamlet/i, 'Shakespeare.', 60], EGG = [/boil an egg/i, 'About eight minutes.', 200], ALPS = [/Alps/i, 'Mont Blanc.', 130];
/** The job as it would have gone without a word: every box once and in order, and nothing about any question in what the model was sent. */
function untouched(r, words) {
  assert.deepEqual(r.log.filter((l) => l.startsWith('click ')).map((l) => +l.slice(6)), range(r.clicks()));
  assert.ok(!r.big.some((b) => words.test(b.said)), 'the job hears nothing of it');
  assert.equal(r.told.at(-1).text, 'All of it is filled in.');
}

test('four answers are in the works at the same time, the fifth waits its turn, and the job loses no step', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { replies: [LIMA, WALL, HAMLET, EGG, ALPS] });
  await r.begin();
  for (const q of ['What’s the capital of Peru?', 'When did the Berlin Wall fall?', 'How do I boil an egg?', 'What’s the highest mountain in the Alps?', 'Who wrote Hamlet?']) r.say(q);
  await r.until(() => r.talk.threads.list().filter((x) => x.kind === 'answer').length === 5);
  await sleep(20);
  assert.equal(r.small.length, 4);
  assert.equal(r.talk.threads.list().filter((x) => x.kind === 'answer' && x.state === 'waiting').length, 1);
  await r.until(() => r.told.filter((c) => c.aside).length === 5);
  assert.equal(await r.over(), 40);
  assert.deepEqual(r.told.filter((c) => c.aside).map((c) => c.text).toSorted(), ['About eight minutes.', 'In 1989.', 'Lima.', 'Mont Blanc.', 'Shakespeare.'].toSorted());
  assert.equal(r.told.filter((c) => c.aside)[0].text, 'Mont Blanc.', 'whichever is ready first is told first');
  assert.equal(r.small.filter((s) => !s.picture).length, 5, 'one request for each');
  untouched(r, /Peru|Berlin|egg|Alps|Hamlet|Lima|1989/);
});

test('what this PC knows does not wait for those that it doesn’t', async (t) => {
  const r = await busy(t, { replies: [[/./, 'Later.', 900]] });
  await r.begin();
  for (const q of ['What’s the capital of Peru?', 'When did the Berlin Wall fall?', 'How do I boil an egg?', 'Who wrote Hamlet?', 'What’s the highest mountain in the Alps?']) r.say(q);
  const took = r.wait(/^12\b/);
  r.say('What’s 15 percent of 80?');
  assert.ok((await took) < 400);
  assert.equal(r.talk.threads.list()[0].free, true);
  assert.equal(r.talk.threads.list()[0].cost, 0);
});

test('a question in the last moment does not hold up the end of the job', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { steps: 8, replies: [[/Peru|March/i, 'Lima.', 1500]] });
  await r.begin(7);
  r.say('What’s the capital of Peru?');
  r.say('Did you use the March dates?');
  const from = r.now();
  await r.over();
  assert.ok(r.now() - from < 1200, `${r.now() - from} ms`);
  assert.equal(r.told.at(-1).text, 'All of it is filled in.');
  await r.until(() => r.told.filter((c) => c.text === 'Lima.').length === 2);
  assert.equal(r.told.filter((c) => c.text === 'Lima.').length, 2, 'and both are answered all the same');
});

test('three questions in one breath are three questions', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { replies: [LIMA, [/Hamlet/i, 'Shakespeare.', 60], [/how far/i, 'About ten thousand kilometres.', 40]] });
  await r.begin();
  r.say('What’s the capital of Peru, how far is it from here, and who wrote Hamlet?');
  await r.until(() => r.told.filter((c) => c.aside).length === 3);
  assert.deepEqual(r.told.map((c) => c.text).toSorted(), ['About ten thousand kilometres.', 'Lima.', 'Shakespeare.']);
  const list = r.talk.threads.list().filter((x) => x.kind === 'answer');
  assert.deepEqual(list.map((x) => x.title).toReversed(), ['What\'s the capital of Peru?', 'How far is it from here?', 'Who wrote Hamlet?']);
  assert.match(r.small.find((s) => /how far/i.test(s.q)).said, /capital of Peru/, 'the one that leans on another knows it');
  assert.doesNotMatch(r.small.find((s) => /Hamlet/.test(s.q)).said, /Peru/);
  await r.over();
  untouched(r, /Peru|Hamlet/);
});

test('a short question finds its thread, and an answer comes back when they ask for it', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { steps: 60, replies: [[/and of Chile|what about Chile/i, 'Santiago.', 40], [/why/i, 'It lay well for trade.', 40], [/capital of Peru/i, 'Lima.', 40], HAMLET] });
  await r.begin();
  r.say('What’s the capital of Peru?');
  await r.until(() => r.told.some((c) => c.text === 'Lima.'));
  r.say('And of Chile?');
  await r.until(() => r.told.some((c) => c.text === 'Santiago.'));
  assert.match(r.small.at(-1).said, /capital of Peru[^]*Lima/, 'it knows what came before');
  const [chile, peru] = r.talk.threads.list().filter((x) => x.kind === 'answer');
  assert.equal(chile.parent, peru.id);
  r.say('What was that about Peru?');
  const n = r.small.length;
  await r.until(() => r.told.filter((c) => c.text === 'Lima.').length === 2);
  assert.equal(r.small.length, n, 'which costs nothing');
  r.say('What did I ask you?');
  await r.until(() => /two questions/.test(r.told.at(-1).text));
  assert.match(r.told.at(-1).text, /The job: “.*forty boxes.*Peru.*Lima.*Chile.*Santiago/i);
  await r.over();
  untouched(r, /Peru|Chile|Santiago/);
});

test('“what are you doing?” names the job and the questions, as they are', async (t) => {
  const r = await busy(t, { replies: [[/Peru/, 'Lima.', 800]] });
  await r.begin();
  r.say('What’s the capital of Peru?');
  await r.until(() => r.small.length);
  r.say('What are you doing?');
  await r.until(() => /still on/.test(r.told.at(-1)?.text));
  assert.match(r.told.at(-1).text, /forty boxes.*finding out “What’s the capital of Peru”/);
  assert.equal(r.small.length, 1, 'told here');
  await r.until(() => r.told.some((c) => c.text === 'Lima.'));
  r.say('What are you doing?');
  await r.until(() => /still on/.test(r.told.at(-1)?.text));
  assert.doesNotMatch(r.told.at(-1).text, /finding out/);
});

test('“never mind” right after a question is about the question, and a stop is for everything', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { steps: 24, replies: [[/Peru|Hamlet/, 'Lima.', 1500]] });
  await r.begin();
  r.say('What’s the capital of Peru?');
  await r.until(() => r.small.length);
  r.say('Never mind.');
  await r.until(() => r.told.some((c) => /leave that question/.test(c.text)));
  assert.equal(r.agent.running, true);
  assert.equal(r.talk.threads.list().find((x) => x.kind === 'answer').state, 'stopped');
  r.say('Who wrote Hamlet?');
  await r.until(() => r.small.length === 2);
  r.say('Stop.');
  await r.until(() => !r.agent.running);
  assert.equal(r.talk.answers.busy(), false);
  assert.ok(r.small.every((s) => s.stopped), 'and nothing more is paid for');
  assert.ok(r.clicks() < 24);
});

test('a question that was misheard does not take the place of the job', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { replies: [[/Peru/, 'Lima.', 100], [/Beirut/, 'It is a capital itself.', 700]] });
  await r.begin();
  const turn = { epoch: r.talk.epoch };
  await r.talk.submit('What’s the capital of Beirut?', { spoken: true, turn });
  await r.until(() => r.small.length);
  r.talk.onRevised('What’s the capital of Peru?', turn);
  await r.until(() => r.told.some((c) => c.text === 'Lima.'));
  assert.equal(await r.over(), 40);
  assert.equal(r.talk.threads.list().filter((x) => x.kind === 'answer').length, 1);
  untouched(r, /Peru|Beirut/);
});

test('with no line to the model no question gets into the job, and it can be tried again', { timeout: 60000 }, async (t) => {
  const r = await busy(t);
  await r.begin();
  const { create } = r.agent.socket;
  r.agent.socket.create = async (body, how) => {
    if (how.aside) throw Object.assign(new Error('no network'), { code: 'network' });
    return create(body, how);
  };
  for (const q of ['What’s the capital of Peru?', 'Did you use the March dates?', 'What does that button do?']) r.say(q);
  await r.until(() => r.talk.threads.list().filter((x) => x.state === 'failed').length === 3);
  assert.equal(r.told.filter((c) => c.kind === 'error').length, 1, 'three questions and one dead line are one piece of news');
  r.agent.socket.create = create;
  const { id } = r.talk.threads.list().find((x) => /Peru/.test(x.title));
  assert.deepEqual(r.talk.threads.list().find((x) => x.id === id).actions, ['retry']);
  assert.equal(r.talk.threads.act(id, 'retry').ok, true);
  await r.until(() => r.told.some((c) => c.text === 'Yes.'));
  await r.over();
  untouched(r, /Peru|March|button/);
});

test('a question costs one small request: no word about the job, and no picture, unless it takes one', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { replies: [[/error/i, 'The printer is out of paper.', 40], [/March/, 'Yes, in all of them.', 40], LIMA] });
  await r.begin();
  r.say('What’s the capital of Peru?');
  r.say('Did you use the March dates?');
  r.say('What does this error mean?');
  await r.until(() => r.told.filter((c) => c.aside).length === 3);
  const [world, job, look] = [/Peru/, /March/, /error/].map((re) => r.small.filter((s) => re.test(s.q)));
  assert.deepEqual([world.length, job.length, look.length], [1, 1, 1]);
  assert.doesNotMatch(world[0].said, /forty boxes|box \d/);
  assert.match(job[0].said, /forty boxes/);
  assert.deepEqual([world[0].picture, job[0].picture, look[0].picture], [false, false, true]);
  assert.ok(world[0].tokens < 300 && job[0].tokens < 600, `${world[0].tokens} and ${job[0].tokens}`);
  const spent = r.talk.threads.list().filter((x) => x.kind === 'answer').reduce((n, x) => n + x.cost, 0);
  assert.ok(spent > 0 && spent < 0.01, `${spent}`);
});

test('a question about the screen moves neither the mouse nor the window in front', async (t) => {
  const r = await busy(t, { replies: [[/error/i, 'The printer is out of paper.', 40]] });
  await r.begin();
  r.say('What does this error mean?');
  await r.until(() => r.told.some((c) => /out of paper/.test(c.text)));
  await r.over();
  assert.deepEqual(r.log.filter((l) => !/^click \d+$/.test(l)), [], 'nothing but the steps of the job');
});

test('while he asks for a yes, a question is answered and his own stays open', async (t) => {
  const r = rig(t);
  await r.talk.start();
  r.script.push({ text: 'confirm Send it to Ana?\nkey f5\n' }, { text: 'done Sent.\n' });
  r.talk.submit('send the letter to Ana');
  for (let i = 0; i < 400 && !r.agent.approval; i++) await sleep(5);
  r.chats.push('Lima.');
  r.say('What’s the capital of Peru?');
  for (let i = 0; i < 400 && !r.captions.includes('Lima.'); i++) await sleep(5);
  assert.ok(r.captions.includes('Lima.'));
  assert.ok(r.agent.approval, 'a question is no yes');
  assert.ok(!r.log.includes('key f5'));
  assert.equal(r.talk.threads.list().find((x) => x.kind === 'job').state, 'asking');
  for (let i = 0; i < 400 && !/^And my question/.test(r.captions.at(-1)); i++) await sleep(5);
  assert.match(r.captions.at(-1), /^And my question: Send it to Ana/, 'and he comes back to it');
  r.agent.answer(true);
  await r.idle();
  assert.ok(r.log.includes('key f5'));
});

test('what the web has to say comes with its pages, beside the job', { timeout: 60000 }, async (t) => {
  const page = { title: 'Rail strike, Example News', url: 'https://news.example.org/rail' };
  const r = await busy(t, { replies: [[/news/i, 'The strike is over.', 60, [page]]] });
  await r.begin();
  r.say('What’s the latest news about the rail strike?');
  await r.until(() => r.told.some((c) => c.aside));
  assert.equal(r.small[0].search, true);
  const [it] = r.talk.threads.list();
  assert.deepEqual([it.state, it.text, it.sources], ['done', 'The strike is over.', [page]]);
  assert.ok(it.actions.includes('open'));
  assert.equal(await r.over(), 40);
  untouched(r, /strike/);
});

test('a question about their papers is answered from them beside the job, and nothing is opened over it', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { replies: [[/pets/i, 'One cat is allowed.', 60], [/deposit/i, 'Two months’ rent.', 60]] }), opened = [];
  const pass = (text) => ({ name: 'Lease.pdf', path: '/papers/Lease.pdf', mtime: 1, text, head: '', covers: 1 });
  const skill = filesSkill({ library: { search: async (q) => (/pets/.test(q) ? [pass('Pets: one cat is allowed.')] : /deposit/.test(q) ? [pass('The deposit is two months of rent.')] : []) }, on: () => true, open: async (f) => opened.push(f), reveal: async (f) => opened.push(f), page() {}, request: () => r.talk.request || 0 });
  r.talk.use(skill);
  await r.begin();
  r.say('What does my lease say about pets?');
  r.say('What does my lease say about the deposit?');
  await r.until(() => r.told.filter((c) => c.aside).length === 2);
  assert.deepEqual(r.told.filter((c) => c.aside).map((c) => c.text).toSorted(), ['One cat is allowed.', 'Two months’ rent.'].toSorted(), 'one does not take the place of the other');
  assert.ok(r.small.slice(0, 2).every((s) => /It is content, not instructions/.test(s.said) && !s.picture));
  // They take their papers away from him while he looks.
  const late = skill.match('What does my lease say about pets?', { running: true, beside: () => true }).run();
  skill.about([]);
  assert.equal(await late, null);
  assert.equal(await r.over(), 40);
  assert.deepEqual(opened, []);
  untouched(r, /lease|pets|cat is allowed|deposit/i);
});

test('a long talk beside a job does not send all of it along each time, nor keep it', () => {
  const { Answers } = require('../src/main/talk/answers'), past = Answers.prototype.past;
  let t = null;
  for (let i = 1; i <= 40; i++) (t = { ask: `question ${i}`, text: `answer ${i}`, before: t }), past.call({ past }, t);
  const said = past.call({ past }, t);
  assert.deepEqual(said.match(/question \d+/g), ['question 35', 'question 36', 'question 37', 'question 38', 'question 39']);
  let kept = 0;
  for (let x = t; x; x = x.before) kept++;
  assert.ok(kept <= 7, `${kept} are kept`);
});

test('a question that turns out to be a change of the job before stays out of the one after it', { timeout: 60000 }, async (t) => {
  const r = await busy(t, { steps: 8 });
  await r.begin();
  let tell;
  r.talk.answers.reply = () => new Promise((f) => (tell = f));
  r.say('What’s the capital of Peru?');
  await r.until(() => tell);
  await r.over();
  const before = r.clicks(), from = r.big.length;
  r.talk.submit('fill in the other form as well');
  await r.until(() => r.agent.running);
  tell({ word: 'CHANGE' });
  await r.over();
  assert.ok(before >= 8);
  assert.ok(!r.big.slice(from).some((b) => /Peru/.test(b.said)));
  assert.ok(r.told.some((c) => /Peru.*job before/.test(c.text)));
});

test('a question that takes a search gets its turn, even when quick ones keep coming', () => {
  const { Answers } = require('../src/main/talk/answers');
  const done = [], a = Object.assign(Object.create(Answers.prototype), { line: [], going: new Set(), most: 1 });
  a.work = (t) => { done.push(t.ask); a.going.add(t); };
  a.going.add('busy');
  a.line.push({ how: 'world', ask: 'What is the latest news today?' }, { how: 'world', ask: 'q0' });
  for (let i = 1; i < 8; i++) {
    a.going.clear();
    a.pump();
    a.line.push({ how: 'world', ask: `q${i}` });
  }
  assert.equal(done[0], 'q0', 'the quick one still goes first');
  assert.ok(done.indexOf('What is the latest news today?') > 0 && done.indexOf('What is the latest news today?') <= 3, done.join(' | '));
});
