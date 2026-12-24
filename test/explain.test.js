'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { LineStream, parseLine } = require('../src/main/parser');
const { Story, mentions } = require('../src/main/drawing/story');
const { tourPhrase } = require('../src/main/drawing/tour');
const { isQuestion } = require('../src/main/quick');
const pack = require('../src/main/packs/explain');
const explainPart = require('../src/main/parts/explain');
const { rig } = require('./rig');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LINES = ['# Air comes in', 'Air -> Fan: cold', 'say The fan pulls in air.', '# It is warmed', 'Fan -> Coil: air', 'say The coil warms the air.', '# bar The cost', 'Gas: 1400', 'Pump: 900', 'say It costs less.'];

/** The player with a pretend board, voice and session. */
function bench(t, { mode = 'off' } = {}) {
  const heard = {}, shown = [], told = [], submitted = [], skills = [];
  let item = null, change = () => {}, value = () => {};
  const board = {
    warm() {}, isDark: () => false, accent: () => '#ffb020', current: () => item, listen: (n, fn) => (heard[n] = fn),
    show: (s) => ((item = s), shown.push(s), s.id), tell: (c, d) => told.push(d), onChange: (fn) => (change = fn), onValue: (fn) => (value = fn), onLook() {},
  };
  const speaker = Object.assign(new EventEmitter(), { next: 1, said: [], stops: 0, playing: false, playedBy: 0, mode: () => mode, say: (text) => (speaker.said.push(text), speaker.next++), stop: () => (speaker.stops++, speaker.emit('silence')) });
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s), submit: (x) => submitted.push(x) });
  const agent = Object.assign(new EventEmitter(), { running: false });
  const overlay = { sent: [], getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1079 }), setBounds() {} };
  const input = Object.assign(new EventEmitter(), { title: 'App', foregroundTitle: () => input.title, foreground: () => 1 });
  const api = explainPart({ agent, talk, speaker, input, parts: { canvas: board }, windows: () => ({ overlay }), send: (w, c, d) => w.sent.push(d), toDip: (p) => p, screen: { getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) } });
  t.after(() => talk.emit('stopped'));
  return { api, agent, talk, speaker, input, overlay, shown, told, submitted, heard, value: (v) => value(v), say: (text) => skills[0].match(text), other: () => ((item = { id: 'x' }), change(item)), last: () => told.at(-1) };
}
const write = (b, lines = LINES, end = true) => {
  b.api.begin('How it heats');
  lines.forEach((l) => b.api.add(l));
  if (end) b.api.finish();
};
const pcm = (ms) => Buffer.alloc(ms * 48);

test('the lines of an explanation belong to it, spoken ones as well, and its end is noticed', () => {
  const out = [], s = new LineStream((l) => out.push(l));
  s.push('explain How it heats\n# Air comes in\nAir -> Fan\nsay The fan pulls in air.\n| # Next\n| Fan -> Coil\ndone Bye\n');
  s.end();
  assert.deepEqual(out, ['explain How it heats', '| # Air comes in', '| Air -> Fan', '| say The fan pulls in air.', '| # Next', '| Fan -> Coil', 'explain end', 'done Bye']);
  const one = [], q = new LineStream((l) => one.push(l));
  q.push('explain click File: Open the File menu\nexplain click Save | Save as: Then save it\nsay Well done.\n');
  q.end();
  assert.deepEqual(one, ['explain click File: Open the File menu', 'explain click Save | Save as: Then save it', 'say Well done.'], 'a click to show is a single line');
  assert.deepEqual(parseLine(one[1]).names, ['Save', 'Save as']);
});

test('what the model must know about explaining is short, and its example can be drawn', () => {
  assert.ok(pack.section.trim().split(/\s+/).length < 230, `${pack.section.trim().split(/\s+/).length} words`);
  const s = new Story('Example');
  pack.section.split('\n').filter((l) => l.startsWith('| ')).forEach((l) => s.add(l.slice(2)));
  assert.deepEqual([s.scenes.length, s.problems.length], [3, 0]);
  s.scenes.forEach((_, i) => s.frame(i, {}));
  for (const yes of ['explain how a heat pump works', 'walk me through this formula', 'how does a car engine work?', 'show me how to add a chart', 'visualize the water cycle']) assert.match(yes, pack.when);
  for (const no of ['open notepad', 'how do you do', 'reply that I am late']) assert.doesNotMatch(no, pack.when);
  assert.ok(!isQuestion('explain how a heat pump works') && !isQuestion('How does a car engine work?'), 'these are shown, not only told');
  assert.ok(!isQuestion('what if I take a loan of 200,000 for 20 years?') && isQuestion('what is a mortgage?'));
  for (const t of ['Say hello in the letter', 'say good morning in the group chat', 'tell Sam I will be late', 'say thanks at the end of the reply']) assert.ok(!isQuestion(t), t);
  for (const t of ['say hello in Spanish', 'tell me a joke', 'tell a story', 'say something nice', 'spell necessary']) assert.ok(isQuestion(t), t);
  assert.ok(isQuestion('what is a heat pump?') && isQuestion('how do people get to work?'));
});

test('a scene keeps what was there: the same part has the same name in the next one', () => {
  const s = new Story('T');
  LINES.forEach((l) => s.add(l));
  const [a, b] = [0, 1].map((i) => s.frame(i, {}));
  const ids = (f) => f.scene.items.map((it) => it.id);
  const shared = ids(a).filter((id) => ids(b).includes(id) && /^n:/.test(id));
  assert.ok(shared.length === 2, 'both parts of the first scene are still there');
  assert.ok(b.scene.items.find((it) => it.id === 'n:air').dim < 1 && !(b.scene.items.find((it) => it.id === 'n:coil').dim < 1), 'what it is about now is clear, the rest is pale');
  assert.ok(b.scene.motion.length, 'something travels along the arrow');
  const [m] = mentions('First the fan turns.', b.parts);
  assert.equal('First the fan turns.'.slice(m.from, m.to).toLowerCase(), 'fan');
});

test('it begins while the model still writes, and waits for a scene that is not there yet', async (t) => {
  const b = bench(t);
  write(b, LINES.slice(0, 3), false);
  assert.equal(b.told.length, 0, 'the first scene may still be growing');
  await sleep(5);
  assert.ok(b.shown.length === 1 && b.shown[0].growing, 'but it can be seen already, without its words');
  b.api.add(LINES[3]);
  assert.ok(b.shown.length === 2 && !b.shown[1].growing && b.shown[1].id === b.shown[0].id);
  assert.ok(b.last().more && b.last().playing);
  LINES.slice(4).forEach((l) => b.api.add(l));
  b.api.finish();
  assert.ok(!b.last().more && b.last().n === 3);
  assert.throws(() => (b.api.begin('Nothing'), b.api.finish()), /scenes are missing/);
});

test('the voice sets the pace, and the next sentence is ordered before this one is over', async (t) => {
  const b = bench(t, { mode: 'natural' });
  write(b);
  assert.deepEqual(b.speaker.said, ['The fan pulls in air.']);
  assert.ok(b.last().hold, 'the words wait for the voice');
  b.speaker.playedBy = Date.now() + 300;
  b.speaker.emit('audio', { id: 1, pcm: pcm(300) });
  b.speaker.emit('end', 1);
  assert.equal(b.last().ms, 300);
  assert.equal(b.speaker.said.length, 2);
  b.speaker.playedBy = Date.now() + 700;
  b.speaker.emit('audio', { id: 2, pcm: pcm(400) });
  b.speaker.emit('end', 2);
  assert.equal(b.api.now().i, 0, 'it is not heard yet');
  await sleep(520);
  assert.equal(b.api.now().i, 1);
  assert.equal(b.last().text, 'The coil warms the air.');
});

test('the voice of Windows takes one sentence after the other, and none is skipped', async (t) => {
  const b = bench(t, { mode: 'natural' });
  b.speaker.say = (text) => (b.speaker.said.push(text), queueMicrotask(() => b.speaker.emit('windows', text)), b.speaker.next++); // no connection
  write(b);
  await sleep(500);
  assert.equal(b.api.now().i, 0);
  assert.ok(b.speaker.said.length <= 2);
});

test('pause, back, a step by its number and once more, clicked or said', async (t) => {
  const b = bench(t);
  write(b);
  const id = b.shown[0].id;
  b.heard.play({ id, name: 'pause' });
  assert.ok(!b.api.now().playing);
  await b.say('go on').run();
  assert.ok(b.api.now().playing);
  await b.say('Okay Bob, go to step three please').run();
  assert.equal(b.api.now().i, 2);
  await b.say('go back').run();
  assert.equal(b.api.now().i, 1);
  await b.say('start over').run();
  assert.equal(b.api.now().i, 0);
  b.heard.play({ id: 'another', name: 'next' });
  assert.equal(b.api.now().i, 0, 'a button of an old board does nothing');
  assert.equal(b.say('go to step nine'), null);
  b.other();
  assert.equal(b.say('next'), null, 'nothing is meant by it when something else is on the board');
  assert.ok(!b.api.now().playing);
});

test('only whole sentences steer it', () => {
  for (const no of ['go to the next meeting in my calendar', 'play some music', 'open the next tab', 'wait for the download', 'go back to the report', 'repeat the last email']) assert.equal(tourPhrase(no, { steps: 5 }), null, no);
  assert.deepEqual(tourPhrase('go deeper on step 3', { steps: 5 }), { act: 'deeper', i: 2 });
  assert.equal(tourPhrase('wait', { playing: false, steps: 5 }), null);
});

test('a question about a part, and going deeper with a way back', (t) => {
  const b = bench(t);
  write(b);
  const id = b.shown[0].id;
  b.heard.ask({ id, how: 'what', name: 'Fan' });
  assert.match(b.submitted.at(-1), /^What is “Fan” in the explanation “How it heats”\?$/);
  assert.ok(!b.api.now().playing);
  b.heard.play({ id, name: 'deeper', i: 1 });
  assert.match(b.submitted.at(-1), /^Go deeper on step 2, “It is warmed”,/);
  b.api.begin('Inside the coil');
  LINES.slice(0, 3).forEach((l) => b.api.add(l));
  b.api.finish();
  assert.equal(b.last().home, 'How it heats');
  b.heard.play({ id: b.api.now().id, name: 'home' });
  assert.equal(b.api.now().title, 'How it heats');
});

test('when they speak it falls silent; after a cough it goes on, after stop it does not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const b = bench(t, { mode: 'natural' });
  write(b);
  b.speaker.emit('silence');
  assert.ok(!b.api.now().playing);
  t.mock.timers.tick(2700);
  assert.ok(b.api.now().playing);
  b.speaker.emit('silence');
  b.talk.request++; // they have asked for something
  t.mock.timers.tick(9000);
  assert.ok(!b.api.now().playing);
  await b.say('continue').run();
  b.speaker.emit('silence');
  b.talk.emit('stopped');
  t.mock.timers.tick(9000);
  assert.ok(!b.api.now().playing);
});

test('a handle that is pulled stops the talking and moves the picture', (t) => {
  const b = bench(t);
  write(b, ['# calc A loan', 'Loan: 1000, 0 - 5000', '= Half: Loan / 2', 'say Try it.']);
  b.value({ id: b.api.now().id, name: 'loan', value: 4000 });
  assert.ok(b.shown.at(-1).live && !b.api.now().playing);
  assert.match(b.shown.at(-1).svg, /2,000/);
});

test('an explanation ends the job, plays by itself and is remembered in short', async (t) => {
  const r = rig(t);
  const calls = [];
  r.agent.explainer = { begin: (x) => calls.push(`begin ${x}`), add: (l) => calls.push(l), writing: () => true, finish: () => calls.push('end'), now: () => ({ title: 'Tea', scenes: [{ title: 'Boil' }, { title: 'Pour' }] }) };
  r.script.push({ text: `explain Tea\n| # Boil\n| Water -> Kettle\n| say Boil it.\n| # Pour\n| Kettle -> Cup\n| say Pour it.\n` });
  r.talk.submit('walk me through making tea');
  for (let i = 0; i < 100 && (r.agent.running || !calls.includes('end')); i++) await sleep(30);
  assert.deepEqual(calls, ['begin Tea', '# Boil', 'Water -> Kettle', 'say Boil it.', '# Pour', 'Kettle -> Cup', 'say Pour it.', 'end']);
  assert.equal(r.requests.length, 1, 'one turn is enough');
  assert.match(JSON.stringify(r.agent.history), /Explained “Tea”.*1 Boil; 2 Pour/);
});

test('show me how waits for the click on the right thing, not for a moving mouse', async (t) => {
  const b = bench(t), hit = { x: 100, y: 100, w: 60, h: 20, name: 'Insert' };
  b.api.spot(hit, 'Open Insert');
  const [d] = b.overlay.sent;
  assert.deepEqual([d.op, d.n, d.x, d.y, d.w, d.h, d.label], ['spot', 1, 70, 90, 60, 20, 'Open Insert']);
  let how = null;
  b.api.clicked(hit, new AbortController().signal).then((x) => (how = x));
  b.input.emit('user', { x: 400, y: 300, pressed: false });
  b.input.emit('user', { x: 100, y: 100, pressed: false });
  await sleep(150);
  assert.equal(how, null, 'pointing at it is not clicking');
  b.input.emit('user', { x: 104, y: 98, pressed: true });
  await sleep(150);
  assert.equal(how, 'there');
  b.agent.findNamed = async () => { throw new Error('gone'); };
  b.api.clicked(hit, new AbortController().signal).then((x) => (how = x));
  b.input.emit('user', { x: 800, y: 500, pressed: true });
  await sleep(1300);
  assert.equal(how, 'elsewhere');
  const stop = new AbortController(), going = b.api.clicked(hit, stop.signal);
  stop.abort();
  await assert.rejects(going);
  assert.equal(b.input.listenerCount('user'), 0);
});

test('several steps of showing how need one turn of the model', async (t) => {
  const r = rig(t), seen = [];
  r.agent.findNamed = async ([n]) => ({ name: n, x: 1, y: 1, w: 9, h: 9 });
  r.agent.explainer = { spot: (h, w) => seen.push(`${h.name}: ${w}`), clicked: async () => 'there', dark: () => seen.push('light') };
  r.script.push({ text: 'explain click Insert: Open Insert\nexplain click Chart: Now choose Chart\ndone That is how.\n' });
  r.talk.submit('show me how to add a chart');
  for (let i = 0; i < 100 && (r.agent.running || !seen.length); i++) await sleep(30);
  assert.deepEqual(seen.slice(0, 2), ['Insert: Open Insert', 'Chart: Now choose Chart']);
  assert.equal(r.requests.length, 1);
});

test('Next while the next scene is still being written goes there as soon as it can be seen', (t) => {
  const b = bench(t);
  write(b, LINES.slice(0, 5), false); // the second one has no words yet
  assert.equal(b.last().i, 0);
  b.heard.play({ id: b.shown[0].id, name: 'next' });
  assert.deepEqual([b.last().i, b.last().playing, b.last().hold], [0, true, true], 'it waits, and does not show half a scene');
  LINES.slice(5).forEach((l) => b.api.add(l));
  assert.equal(b.last().i, 1, 'and goes on by itself');
  b.heard.play({ id: b.shown[0].id, name: 'go', i: 2 });
  b.api.finish();
  assert.equal(b.last().i, 2);
  b.heard.play({ id: b.shown[0].id, name: 'next' });
  assert.equal(b.last().i, 2, 'after the last one there is none');
});

test('put away while its first scene is being written, an explanation does not come back by itself', async (t) => {
  const b = bench(t);
  write(b, LINES.slice(0, 2), false);
  await sleep(5);
  assert.equal(b.shown.length, 1);
  b.other();
  LINES.slice(2).forEach((l) => b.api.add(l));
  b.api.finish();
  await sleep(5);
  assert.equal(b.shown.length, 1);
});
