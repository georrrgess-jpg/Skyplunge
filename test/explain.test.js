'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { LineStream, parseLine } = require('../src/main/parser');
const { Story, mentions, cues } = require('../src/main/drawing/story');
const { stepOf, toCome, guidePhrase } = require('../src/main/showme/steps');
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
  const captions = [];
  agent.on('caption', (c) => captions.push(c));
  return { captions, skills, api, agent, talk, speaker, input, overlay, shown, told, submitted, heard, value: (v) => value(v), say: (text) => skills.find((s) => s.order === 15).match(text), other: () => ((item = { id: 'x' }), change(item)), last: () => told.at(-1) };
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
  assert.ok(pack.section.trim().split(/\s+/).length < 530, `${pack.section.trim().split(/\s+/).length} words`);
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
  const drawn = () => b.shown.filter((s) => s.source); // before it there may be the title alone, see depth.test.js
  assert.ok(drawn().length === 1 && drawn()[0].growing, 'but it can be seen already, without its words');
  b.api.add(LINES[3]);
  assert.ok(drawn().length === 2 && !drawn()[1].growing && drawn()[1].id === drawn()[0].id);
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

test('its steps can be put in another order, and it stays at the one that is on', async (t) => {
  const b = bench(t);
  b.api.begin('How it heats');
  LINES.forEach((l) => b.api.add(l));
  assert.equal(b.api.reorder({ from: 3, to: 1 }), null, 'not while it is being written');
  b.api.finish();
  const titles = () => b.api.now().scenes.map((s) => s.title), was = titles(), on = was[b.api.now().i];
  assert.deepEqual(b.api.reorder({ from: 3, to: 1 }), { title: was[2], n: 1, of: was.length });
  assert.deepEqual(titles().slice(0, 3), [was[2], was[0], was[1]]);
  assert.equal(titles()[b.api.now().i], on);
  b.api.reorder({ from: 1, after: 3 });
  assert.deepEqual(titles(), was);
  b.api.reorder({ swap: [1, -1] });
  assert.deepEqual([titles()[0], titles().at(-1)], [was.at(-1), was[0]]);
  assert.equal(b.api.reorder({ from: 9, to: 1 }), null);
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

test('the steps of a guide are told from the titles of explanations', () => {
  assert.deepEqual(stepOf('click Insert | Einfügen: Open it'), { act: 'click', words: 'Open it', names: ['Insert', 'Einfügen'] });
  assert.deepEqual(stepOf('right 640 300 80 24: Right-click it'), { act: 'right', words: 'Right-click it', place: [640, 300, 80, 24] });
  assert.deepEqual(stepOf('type B15 = =SUM(B1:B14): Add them up'), { act: 'type', words: 'Add them up', text: '=SUM(B1:B14)', names: ['B15'] });
  assert.deepEqual(stepOf('type = 10:30: The time'), { act: 'type', words: 'The time', text: '10:30', names: [] });
  assert.deepEqual(stepOf('press Ctrl + Shift+S: Save a copy'), { act: 'press', words: 'Save a copy', keys: ['ctrl', 'shift', 's'] });
  assert.deepEqual(stepOf('look Status bar:'), { act: 'look', words: '', names: ['Status bar'] });
  for (const title of ['Type 2 diabetes: what it is', 'type 2 diabetes: what it is', 'Press freedom: a history', 'press freedom: a history', 'Look who’s talking: babies', 'How it heats', 'Double entry: the idea']) assert.equal(stepOf(title), null, title);
  const out = [], s = new LineStream((l) => out.push(l));
  s.push('explain press ctrl+s: Save it\ndone Saved.\nexplain press freedom: a history\n# Early days\n');
  s.end();
  assert.deepEqual(out, ['explain press ctrl+s: Save it', 'done Saved.', 'explain press freedom: a history', '| # Early days', 'explain end']);
  assert.equal(toCome(['explain click A: a', 'say hm', 'explain press f5: b', 'done Yes', 'explain click C: c']), 2);
  assert.equal(toCome(['explain click A: a']), -1, 'more may follow');
});

test('what people say while a guide waits for them', () => {
  const says = { next: ['next', 'Okay, done.', 'I did it', 'skip this step', 'what’s next?', 'got it'], back: ['go back', 'previous step'], again: ['again', 'where is it?', 'I can’t find it', 'show me again', 'say that again'], yours: ['do it for me', 'can you do it?', 'just do it for me please', 'you click it', 'Bob, do this step for me'], wait: ['hold on', 'one moment'] };
  for (const [what, list] of Object.entries(says)) for (const t of list) assert.equal(guidePhrase(t), what, t);
  for (const t of ['do it again tomorrow', 'open notepad', 'what does this button do', 'where is my document', 'start over', 'it says there is an error']) assert.equal(guidePhrase(t), '', t);
});

test('a guide waiting for a step takes the plain ways to say done, lost and skip', () => {
  // As they come from the microphone: without the apostrophe, and in whole words.
  const says = { next: ['I’m done', 'I am done', 'it is done', 'finished', 'all done', 'I have done it', 'I clicked it', 'I pressed it', 'I typed it', 'whats next', 'what next', 'move on', 'just skip it', 'skip that one', 'the next one please'], again: ['I cant see it', 'I can not find it', 'I do not see it', 'I dont see that'] };
  for (const [what, list] of Object.entries(says)) for (const t of list) assert.equal(guidePhrase(t), what, t);
  for (const t of ['I am done with this app', 'I clicked the wrong thing', 'it is not there', 'finish the letter', 'skip the song', 'I can not find my keys', 'next week']) assert.equal(guidePhrase(t), '', t);
});

test('a guide counts its steps, shows the end, and goes back, on and over to him when told', async (t) => {
  const b = bench(t), signal = new AbortController().signal, hit = { x: 100, y: 100, w: 60, h: 20, name: 'Insert' }, ops = () => b.overlay.sent.map((d) => Object.keys(d)[1]);
  let many = 0, how = b.api.clicked;
  b.api.spot(hit, 'Open Insert', { n: 1, act: 'right' });
  const first = b.api.clicked(hit, signal, { act: 'right', words: 'Open Insert', total: () => many });
  many = 3;
  await sleep(100);
  assert.deepEqual(b.overlay.sent.at(-1), { op: 'spot', total: 3 }, 'how many there are came later');
  const say = async (text) => b.skills.find((s) => s.match(text)).match(text).run();
  await say('where is it?');
  await sleep(90);
  assert.equal(b.overlay.sent.at(-1).again, true);
  assert.deepEqual(b.captions.at(-1), { kind: 'say', text: 'Open Insert' });
  await say('done');
  assert.equal(await first, 'there');
  assert.equal(b.overlay.sent.at(-1).done, true);
  assert.ok(!b.skills.some((s) => s.match('done')), 'and then the word means what it always does');
  for (const [text, what] of [['back', 'back'], ['do it for me', 'yours']]) {
    how = b.api.clicked(hit, signal);
    await say(text);
    assert.equal(await how, what);
  }
  b.api.spot(null, 'Save it', { n: 2, act: 'press', keys: ['ctrl', 's'] });
  assert.deepEqual(b.overlay.sent.at(-1), { op: 'spot', n: 2, act: 'press', label: 'Save it', keys: ['ctrl', 's'] }, 'keys are nowhere on the screen');
  let down = false;
  b.input.holding = (k) => down && k.join('+') === 'ctrl+s';
  how = b.api.clicked(null, signal, { act: 'press', keys: ['ctrl', 's'] });
  b.input.emit('user', { x: 5, y: 5, pressed: true });
  await sleep(60);
  down = true;
  assert.equal(await how, 'there');
  b.agent.ended = { op: 'done' };
  b.agent.emit('finished');
  assert.deepEqual(b.overlay.sent.at(-1), { op: 'spot', end: true, count: 2 });
  b.api.spot(hit, 'Again');
  assert.equal(b.overlay.sent.at(-1).n, 1, 'the next guide begins anew');
  b.agent.emit('finished');
  assert.equal(b.overlay.sent.at(-1).off, true, 'one that was left has no end to be glad of');
  assert.ok(ops().length);
});

test('the light follows a window that is moved, a click beside it is told, and typing has to be over', async (t) => {
  const b = bench(t), signal = new AbortController().signal, hit = { x: 100, y: 100, w: 60, h: 20, name: 'Name' };
  let frame = { x: 0, y: 0, w: 500, h: 400 }, button = true, value = '';
  Object.assign(b.input, { frame: () => frame, raw: { buttonDown: () => button }, holding: () => false });
  b.agent.findNamed = async () => hit;
  b.agent.uia = { focused: async () => ({ value }) };
  b.api.spot(hit, 'Click Name');
  let how = b.api.clicked(hit, signal);
  frame = { ...frame, x: 40, y: 30 };
  await sleep(150);
  const moved = b.overlay.sent.at(-1);
  assert.deepEqual([moved.move, moved.x, moved.y], [true, 110, 120]);
  b.input.emit('user', { x: 100, y: 90, pressed: true });
  await sleep(1150);
  assert.equal(b.overlay.sent.at(-1).miss, true, 'it is still there, so they are shown once more');
  button = false;
  b.input.emit('user', { x: 140, y: 130, pressed: true });
  await sleep(100);
  button = true;
  b.input.emit('user', { x: 140, y: 130, pressed: true });
  assert.equal(await how, 'there', 'where it is now');
  button = false;
  let done = '';
  how = b.api.clicked(hit, signal, { act: 'type', text: 'Budget 2026' }).then((x) => (done = x));
  value = 'Bud';
  b.input.emit('user', { x: 140, y: 130, pressed: true });
  await sleep(1250);
  assert.equal(done, '', 'they are thinking');
  value = 'budget  2026';
  await sleep(200);
  assert.equal(done, 'there');
});

test('back shows the step before once more, a place gets the thing that is there, and he does a step when asked', async (t) => {
  const r = rig(t), seen = [], answers = ['there', 'back', 'there', 'there', 'yours'];
  r.agent.findNamed = async ([n]) => ({ name: n, x: 1, y: 1, w: 9, h: 9 });
  r.uia.lookAt = async () => ({ name: 'Bold', type: 50000, x: 205, y: 102, w: 24, h: 24 });
  r.agent.screen.toPhysical = (_s, x, y) => ({ x, y });
  r.agent.explainer = { spot: (h, w, o) => seen.push([o.n, o.total, h.name, h.w]), clicked: async () => answers.shift(), dark() {}, pause: () => seen.push('pause') };
  r.script.push({ text: 'explain click Home: Go to Home\nexplain click 200 100: Make it bold\nexplain click Save: Save it\ndone That is how.\n' }, { text: 'done Saved it.\n' });
  r.talk.submit('show me how to make it bold');
  for (let i = 0; i < 100 && (r.agent.running || !seen.length); i++) await sleep(30);
  assert.deepEqual(seen.map((x) => (x === 'pause' ? x : [x[0], x[2], x[3]])), [[1, 'Home', 9], [2, 'Bold', 24], [1, 'Home', 9], [2, 'Bold', 24], [3, 'Save', 9], 'pause']);
  assert.equal(seen.at(-2)[1], 3, 'three in all');
  assert.match(r.lastText(), /They want you to do this step for them: “Save it”/);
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
  const n = b.shown.length;
  assert.ok(n >= 1);
  b.other();
  LINES.slice(2).forEach((l) => b.api.add(l));
  b.api.finish();
  await sleep(5);
  assert.equal(b.shown.length, n);
});

test('a part makes its entrance as its name is spoken, with the line that leads to it', () => {
  const s = new Story('Photosynthesis');
  ['# What goes in and out', 'Sunlight -> Leaf', 'Water -> Leaf', 'Leaf -> Sugar', 'Leaf -> Oxygen', 'say Sunlight and water go in. Sugar and oxygen come out.', '# bar Yield', 'Sun: 4', 'Shade: 1', 'say In the sun it is four, in the shade one.', '# Again', 'Sugar -> Root', 'say Nothing here has a name in it.'].forEach((l) => s.add(l));
  const at = (i) => {
    const f = s.frame(i, {}), text = s.spoken(i);
    return { text, cues: cues(text, f, mentions(text, f.parts)) };
  };
  const { text, cues: c } = at(0);
  assert.equal(c['n:sunlight'], undefined, 'the first one is there from the beginning');
  assert.equal(c['n:leaf'], undefined, 'and what it leads to with it');
  assert.equal(c['n:water'], text.indexOf('water'));
  assert.equal(c['e:water>leaf'], c['n:water'], 'a line comes when both of its ends are there');
  assert.ok(c['n:sugar'] > c['n:water'] && c['n:oxygen'] >= c['n:sugar']);
  assert.ok(Object.values(c).every((v) => v <= text.length * 0.67), 'nobody waits for the end of the sentence');
  assert.equal(at(1).cues, null, 'a chart is one picture and comes as one');
  assert.equal(at(2).cues, null, 'without a name in the words everything is there at once');
});

test('what waits for its name is hidden, comes when the voice is there, and all of it when they stop', async () => {
  const { SceneView } = await import('../src/renderer/canvas-scene.js'), view = Object.create(SceneView.prototype), came = [];
  const fake = (id) => ({ spec: { id, els: [], enter: 'fade' }, els: [], g: { style: { visibility: 'hidden' } }, inner: { animate: () => came.push(id) } });
  const all = { a: fake('a'), b: fake('b') };
  view.waiting = [[10, all.a], [30, all.b]];
  view.reach(9);
  assert.deepEqual(came, []);
  view.reach(12);
  view.reach(13);
  assert.deepEqual([came, all.a.g.style.visibility, all.b.g.style.visibility], [['a'], '', 'hidden']);
  view.reach(Infinity, true);
  assert.deepEqual([came, all.b.g.style.visibility, view.waiting.length], [['a'], '', 0]);
});

test('the board is told when each part comes, and nothing waits once they go through it by hand', async (t) => {
  const b = bench(t);
  write(b, ['# In', 'Air -> Fan', 'Fan -> Coil', 'say The air meets the fan, and then the coil.', '# Out', 'Coil -> Room', 'say The coil and the room.']);
  assert.ok(b.shown.at(-1).cues?.['n:coil'] > 0);
  b.heard.play({ id: b.shown.at(-1).id, name: 'pause' });
  assert.equal(b.last().playing, false);
});

test('a line that leaves below a picture keeps clear of the name that stands there', () => {
  const s = new Story('How a heat pump works');
  for (const l of ['# Round and round', 'Outside air @wind -> Evaporator: heat', 'Evaporator -> Compressor: warm gas', 'Compressor -> Condenser: hot gas', 'Condenser -> Expansion valve: warm liquid', 'Expansion valve -> Evaporator: cold liquid', 'say Round it goes.']) s.add(l);
  const { scene } = s.frame(0, {}), all = (els) => els.flatMap((e) => (e.t === 'g' ? all(e.els).map((q) => ({ ...q, x: (q.x || 0) + e.x, y: (q.y || 0) + e.y })) : [e]));
  const names = scene.items.filter((it) => it.id.startsWith('n:')).flatMap((it) => all(it.els).filter((e) => e.t === 'text').map((e) => ({ x: it.x + e.x, y: it.y + e.y, size: e.s })));
  let seen = 0;
  for (const it of scene.items.filter((q) => q.id.startsWith('e:'))) {
    const d = it.els.find((e) => e.t === 'path').d, [x, y] = /^M(-?[\d.]+) (-?[\d.]+)/.exec(d).slice(1).map(Number), at = [it.x + x, it.y + y];
    for (const n of names) if (Math.abs(n.x - at[0]) < 30 && at[1] > n.y - 4 && at[1] < n.y + 60) (seen++, assert.ok(at[1] - n.y > n.size * 0.25 + 6, `the line begins ${(at[1] - n.y).toFixed(1)} below its line of writing`));
  }
  assert.ok(seen > 0, 'a line goes down from a name');
});

test('words on the lines of a chain of four or five can be read from afar', () => {
  const wishes = [
    ['How banks lend money', '# Where it goes', 'You @person -> Bank: deposit', 'Bank -> Business: loan', 'Business -> Workers: wages', 'Workers -> Shops: spending'],
    ['How a crash is found', '# The way', 'Crash sensor -> Control unit: a strong signal', 'Control unit -> Gas generator: current for the igniter', 'Gas generator -> Airbag: hot nitrogen', 'Airbag -> Driver: a soft landing'],
  ];
  for (const [title, ...lines] of wishes) {
    const s = new Story(title);
    [...lines, 'say So it goes.'].forEach((l) => s.add(l));
    const words = s.frame(0, {}).scene.items.filter((i) => /^l:/.test(i.id));
    assert.ok(words.length >= 4, title);
    for (const w of words) assert.ok(14.5 * (w.k || 1) >= 12, `${title}: ${(14.5 * (w.k || 1)).toFixed(1)} px`); // 10.4 when all stood in one long row
  }
});

test('while a step waits, back and skip on the bar do what the words do', async (t) => {
  const b = bench(t), signal = new AbortController().signal, hit = { x: 100, y: 100, w: 60, h: 20, name: 'Insert' }, bar = { sent: [] };
  let press;
  const made = require('../src/main/showme/show')({ agent: Object.assign(new EventEmitter(), { running: false }), talk: Object.assign(new EventEmitter(), { use() {} }), input: b.input, windows: () => ({ overlay: b.overlay, island: bar }), send: (w, c, d) => w.sent.push(d), toDip: (p) => p, screen: { getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) }, listen: (_from, ch, fn) => (press = ch === 'island:guide' ? fn : press) });
  made.spot(hit, 'Open Insert', { n: 2 });
  const how = made.clicked(hit, signal);
  assert.deepEqual(bar.sent.at(-1), { back: true });
  press('something else');
  press('back');
  assert.equal(await how, 'back');
  assert.equal(bar.sent.at(-1), null, 'and then they go');
});

test('while a guide waits, his bar has keys for it that do what the words do, and with the microphone off the card says so', async () => {
  const overlay = { sent: [], getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1079 }), setBounds() {} }, island = { sent: [] }, heard = new Map();
  const talk = Object.assign(new (require('node:events'))(), { muted: true, use() {} }), input = Object.assign(new (require('node:events'))(), { foreground: () => 1, foregroundTitle: () => 'Word' });
  const api = require('../src/main/showme/show')({ agent: Object.assign(new (require('node:events'))(), { findNamed: async () => null }), talk, input, windows: () => ({ overlay, island }), send: (w, c, d) => w.sent.push([c, d]), listen: (_w, c, fn) => heard.set(c, fn), toDip: (p) => p, screen: { getDisplayNearestPoint: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) } });
  const hit = { x: 100, y: 100, w: 60, h: 20, name: 'Insert' }, signal = new AbortController().signal;
  heard.get('island:guide')('back'); // nobody waits: nothing comes of it
  api.spot(hit, 'Open Insert', { n: 2 });
  assert.match(overlay.sent.at(-1)[1].ways, /on my bar/);
  let how = api.clicked(hit, signal);
  assert.deepEqual(island.sent.at(-1), ['guide', { back: true }]);
  await sleep(90);
  heard.get('island:guide')('back');
  assert.equal(await how, 'back');
  assert.deepEqual(island.sent.at(-1), ['guide', null], 'and then his tools again');
  how = api.clicked(hit, signal);
  heard.get('island:guide')('next');
  assert.equal(await how, 'there');
});

test('a guide takes Enter on the thing it shows for a click, and Enter elsewhere for none', async (t) => {
  const b = bench(t), signal = new AbortController().signal, hit = { x: 100, y: 100, w: 60, h: 20, name: 'Insert' };
  let focus = 'Search', title = 'Book', how = null;
  Object.assign(b.input, { raw: { buttonDown: () => false }, holding: (k) => k.join() === 'enter', foregroundTitle: () => title });
  b.agent.uia = { focused: async () => ({ name: focus }) };
  b.api.spot(hit, 'Open Insert');
  b.api.clicked(hit, signal).then((x) => (how = x));
  b.input.emit('user', { x: 700, y: 400, pressed: true });
  await sleep(200);
  assert.equal(how, null);
  focus = 'Insert';
  b.input.emit('user', { x: 700, y: 400, pressed: true });
  title = 'Book, Insert';
  await sleep(200);
  assert.equal(how, 'there', 'although the title has changed and the pointer is far away');
});

test('a guide skips a step that they have done already, without waiting for its button to come back', async (t) => {
  const r = rig(t), seen = [], there = new Set(['Insert']);
  r.agent.findNamed = async (names, _signal, { tries = 6 } = {}) => {
    const n = names.find((x) => there.has(x));
    if (n) return { name: n, x: 1, y: 1, w: 9, h: 9 };
    await sleep(tries * 30);
    throw Object.assign(new Error('not there'), { missing: true });
  };
  r.agent.explainer = { spot: (h, w) => seen.push(w), clicked: async () => {
    there.delete('Insert');
    there.add('Title'); // they were two steps ahead
    return 'there';
  }, dark() {} };
  r.script.push({ text: 'explain click Insert: Open Insert\nexplain click Chart: Now choose Chart\nexplain click Title: Click the title\ndone That is how.\n' });
  const at = Date.now();
  r.talk.submit('show me how to add a chart');
  for (let i = 0; i < 100 && (r.agent.running || !seen.length); i++) await sleep(30);
  assert.deepEqual(seen, ['Open Insert', 'Click the title']);
  assert.ok(Date.now() - at < 1000);
  assert.equal(r.requests.length, 1);
});
