'use strict';
require('./own-home');
// Going into an explanation and out of it again: which words mean it, where the camera is sent, what is known here and so
// costs no call, that the same place is not asked for twice, and that the page moves, shows the small map and leads back.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { partIn, besideIn, levelIn } = require('../src/main/explain/levels');
const { tourPhrase } = require('../src/main/drawing/tour');
const { moreOf } = require('../src/main/explain/wishes');
const { inside, INSIDE } = require('../src/main/explain/inside');
const { wayOf, STAYS } = require('../src/main/explain/ways');
const { Story } = require('../src/main/drawing/story');
const { open, blind } = require('./board-rig');

const CELL = `# parts The cell
Nucleus: keeps the plans
Mitochondrion: gives the energy
Golgi: packs and sends
say The nucleus keeps the plans. Each mitochondrion gives the energy.
# The other way
Nucleus -> Golgi: orders
say The nucleus sends its orders to the Golgi.`.split('\n');

/** The part itself with a board that only writes down what it is told, as in depth.test.js. */
function bench(t, parts = {}) {
  const heard = {}, shown = [], told = [], sent = [], spread = [], skills = [];
  let item = null;
  const board = { warm() {}, isDark: () => false, accent: () => '#ffb020', current: () => item, listen: (n, fn) => (heard[n] = fn), show: (s) => ((item = s), shown.push(s), s.id), close: () => (item = null), tell: (c, d) => told.push([c, d]), onChange() {}, onValue() {}, onLook() {} };
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s), submit: (x) => (talk.emit('asked', x), sent.push(x)) }), agent = Object.assign(new EventEmitter(), { running: false, lore: [] });
  const api = require('../src/main/parts/explain')({ agent, talk, input: new EventEmitter(), windows: () => ({}), send() {}, parts: { canvas: board, ...parts } });
  t.after(() => talk.emit('stopped'));
  const say = async (text) => (await skills.filter((s) => s.order > 1 && s.order < 40).sort((a, b) => a.order - b.order).map((s) => s.match(text)).find(Boolean)?.run()) ?? null;
  const play = (lines, title) => (api.begin(title), lines.forEach((l) => api.add(l)), api.finish());
  return { api, talk, agent, shown, told, sent, heard, say, play };
}

test('to look inside, to stand beside and to come back up is said in many ways', () => {
  for (const s of ['zoom into that', 'zoom in on that', 'zoom in there', 'what happens inside', 'What happens inside it?', "what's inside", 'what is in there', 'go inside', 'look inside', "I want to see what's inside", 'open it up', 'let me see inside']) assert.deepEqual([partIn(s)?.how, partIn(s)?.name, partIn(s)?.here], ['deeper', '', true], s);
  for (const [s, name] of [['zoom in on the compressor', 'compressor'], ['zoom into the mitochondrion', 'mitochondrion'], ['what happens inside the compressor?', 'compressor'], ["what's inside the nucleus", 'nucleus'], ['take me inside the cell', 'cell'], ['show me the inside of the heart', 'heart'], ['what goes on inside the leaf', 'leaf'], ['more detail on the valve', 'valve'], ['tell me more about the valve', 'valve']]) assert.deepEqual([partIn(s)?.how, partIn(s)?.name], ['deeper', name], s);
  for (const s of ['back up', 'go back up', 'zoom out', 'zoom back out', 'take me back up', 'back to the whole picture', 'one level up', 'out again']) assert.equal(tourPhrase(s, { steps: 3 })?.act, 'home', s);
  for (const [s, about] of [['put it next to a plant cell', 'plant cell'], ['versus a diesel engine', 'diesel engine'], ['show it beside a dog', 'dog']]) assert.equal(besideIn(s), about, s);
  // What they were before, they still are.
  for (const s of ['zoom in', 'zoom in more', 'go into more detail', 'what is in my calendar', 'open my files', 'put it back']) assert.ok(partIn(s)?.how !== 'deeper' && !besideIn(s), s);
  assert.equal(tourPhrase('go back', { steps: 3 }).act, 'back');
  assert.equal(moreOf('go into more detail').kind, 'deeper');
  assert.equal(levelIn('the details'), 4);
});

test('every level that is ready draws itself: no problem, a question at the end, and the words fit the pictures', () => {
  assert.ok(INSIDE.length >= 18);
  for (const { title, text } of INSIDE) {
    const s = new Story(title.replace(/\s+@\w+$/, ''));
    text.trim().split('\n').forEach((l) => s.add(l));
    assert.ok(s.scenes.length >= 2, title);
    s.scenes.forEach((c, i) => {
      for (const dark of [false, true]) assert.deepEqual(s.frame(i, { dark }).problems, [], `${title}, scene ${i + 1}`);
      assert.ok(c.say.length > 20, `${title}, scene ${i + 1} is told`);
    });
  }
  assert.equal(inside('exhaust pipe', { title: 'How a car works' }), null);
});

test('into the part that is meant without a call where it is known, back up, and in again to the same place', async (t) => {
  const b = bench(t);
  b.play(CELL, 'What a cell does @body');
  await b.say('pause');
  assert.ok(await b.say('zoom into that'), 'nothing is pointed at: the part that was spoken of');
  assert.equal(b.sent.length, 0, 'known here, so nobody is asked');
  const now = b.api.now(), way = b.shown.at(-1).way;
  assert.match(now.title, /mitochond/i);
  assert.deepEqual([way.how, way.name], ['in', 'Mitochondrion']);
  assert.ok(way.ids.length, 'the camera knows where the part is in the picture');
  assert.ok(await b.say('back up'));
  assert.equal(b.api.now().title, 'What a cell does');
  assert.equal(b.shown.at(-1).way.how, 'out');
  assert.ok(await b.say("what's inside the mitochondrion"));
  assert.equal(b.api.now().title, now.title);
  assert.equal(b.sent.length, 0);
});

test('what is not known is asked for once, with little to write, and is kept', async (t) => {
  const b = bench(t);
  b.play(CELL, 'What a cell does @body');
  await b.say('pause');
  assert.ok(await b.say('what happens inside the golgi'));
  assert.equal(b.sent.length, 1);
  assert.deepEqual(b.told.filter(([c]) => c === 'canvas:near').length, 1, 'the camera goes ahead while it is written');
  b.play(['# Sorting', 'Sacs -> Edge: proteins', 'say The sacs sort the proteins.'], 'Inside the Golgi @body');
  assert.equal(b.shown.at(-1).way.how, 'in');
  await b.say('back up');
  assert.equal(b.api.now().title, 'What a cell does');
  await b.say('what happens inside the golgi');
  assert.equal(b.sent.length, 1, 'they were in there: no second call');
  assert.equal(b.api.now().title, 'Inside the Golgi');
});

test('an example and a comparison stand beside the picture, and the model is told not to draw it again', async (t) => {
  const b = bench(t);
  b.play(CELL, 'What a cell does @body');
  await b.say('pause');
  const lore = () => b.agent.lore.map((f) => f({ texts: [b.sent.at(-1)] })).filter(Boolean).join('\n');
  assert.ok(await b.say('put it next to a plant cell'));
  assert.ok(lore().includes(STAYS.compare), 'with the brief');
  b.play(['# The plant cell', 'Wall: keeps it stiff', 'say A plant cell has a wall.'], 'Animal or plant @body');
  assert.equal(b.shown.at(-1).way.how, 'beside');
  assert.equal(wayOf('example', {}).how, 'beside');
  assert.equal(wayOf('simpler', {}).how, 'up');
});

test('on the page the camera moves without a cut, the small map leads back, and with less motion it is there at once', { skip: blind(), timeout: 100e3 }, async (t) => {
  for (const calm of [false, true]) {
    const b = await open({ calm });
    t.after(() => b.close());
    b.write('What a cell does @body', CELL.join('\n'));
    await b.settled();
    b.api.act('pause');
    await b.settled();
    b.say('zoom into the mitochondrion');
    await b.page.waitForFunction(() => document.querySelector('.mapped:not([hidden])'), null, { timeout: 8000 });
    if (!calm) assert.ok(await b.page.evaluate(() => document.querySelectorAll('#layers svg').length >= 2 || !document.querySelector('#stage').classList.contains('moving')), 'old and new are both there while it moves');
    await b.page.waitForFunction(() => !document.querySelector('#stage').classList.contains('moving'), null, { timeout: 8000 });
    const map = await b.page.evaluate(() => { const m = document.querySelector('.mapped'), r = m.getBoundingClientRect(), i = m.querySelector('i').getBoundingClientRect(); return { tag: m.tagName, words: m.getAttribute('aria-label'), w: r.width, inside: i.left >= r.left - 2 && i.right <= r.right + 2 && i.top >= r.top - 2 && i.bottom <= r.bottom + 2 }; });
    assert.equal(map.tag, 'BUTTON', 'it is reached with the keyboard');
    assert.match(map.words, /^Back up to “What a cell does”\. You are inside Mitochondrion/);
    assert.ok(map.w > 60 && map.inside, 'the ring is on the part');
    await b.page.focus('.mapped');
    await b.page.keyboard.press('Enter');
    await b.page.waitForFunction(() => document.querySelector('.mapped').hidden, null, { timeout: 8000 });
    assert.equal(b.api.now().title, 'What a cell does');
    assert.deepEqual(b.errors, []);
    await b.close();
  }
});
