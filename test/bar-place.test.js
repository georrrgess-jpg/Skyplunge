'use strict';
// The bar goes out of the way: drawn along the top edge or told to, and it stays there on every monitor.
const test = require('node:test');
const assert = require('node:assert/strict');
const { barBounds, barShare, barWish } = require('../src/main/bar-place');
const { open } = require('./bar-page');
const SIZE = { width: 620, height: 560 }, big = { x: 0, y: 0, width: 1920, height: 1080 }, left = { x: -1280, y: 200, width: 1280, height: 720 };

test('the bar stands in the middle until it is moved, never off the screen, and finds its place again', () => {
  assert.deepEqual(barBounds(big, SIZE), { x: 650, y: 0, ...SIZE });
  assert.deepEqual(barBounds(left, SIZE, 1), { x: -620, y: 200, ...SIZE });
  for (const at of [0, 0.2, 0.5, 0.83, 1]) assert.ok(Math.abs(barShare(big, barBounds(big, SIZE, at)) - at) < 0.001);
  for (const wrong of [NaN, undefined, null, -4, 9]) {
    const b = barBounds(left, SIZE, wrong);
    assert.ok(b.x >= left.x && b.x + b.width <= left.x + left.width);
  }
  assert.equal(barShare(big, { x: 670, width: 620 }), 0.5, 'close to the middle is the middle');
  assert.deepEqual(barBounds({ x: 0, y: 0, width: 600, height: 400 }, SIZE, 1), { x: 0, y: 0, width: 600, height: 400 });
  assert.equal(barShare({ x: 0, width: 600 }, { x: 0, width: 600 }), 0.5);
});

test('it is told to go in plain words, and other sentences are left alone', () => {
  for (const [said, at] of [['move your bar to the left', 0], ['Bob, move yourself to the right side of my screen please', 1], ['put the bar back in the middle', 0.5], ['get out of the way', 1], ['You’re in my way.', 1], ['slide bob over to the left corner', 0]]) assert.equal(barWish(said, 0.5), at, said);
  assert.equal(barWish('move out of my way', 1), 0, 'it goes to the other side');
  for (const said of ['move the window to the left', 'go to the left', 'put chrome in the middle of the screen', 'what is in the way of progress', 'move the search bar to the left column', 'go to the bar']) assert.equal(barWish(said, 0.5), null, said);
});

test('it follows the pointer while it is held, stays where it is let go, and the list of tasks goes with it', async () => {
  const heard = {}, kept = { barAt: 0.5 }, uses = [];
  let at = { x: 650, y: 0, ...SIZE }, pointer = 900, beside = 0, quit;
  const win = { isDestroyed: () => false, getBounds: () => at, setBounds: (b) => (at = b) };
  const settings = { get: (k) => kept[k], set: (p) => Object.assign(kept, p) };
  const part = require('../src/main/parts/bar')({
    settings, talk: { use: (s) => uses.push(s) }, eyes: { current: () => ({ bounds: big }) }, screen: { getCursorScreenPoint: () => ({ x: pointer, y: 9 }) },
    windows: () => ({ island: win }), listen: (_, ch, fn) => (heard[ch] = fn), parts: { tasks: { beside: () => beside++ } }, onQuit: (fn) => (quit = fn),
    placeBar: () => (at = barBounds(big, SIZE, kept.barAt)),
  });
  const soon = () => new Promise((r) => setTimeout(r, 60));
  heard['island:grab']();
  pointer = 1100;
  await soon();
  assert.equal(at.x, 850);
  assert.ok(part.moving());
  pointer = 9000;
  await soon();
  assert.equal(at.x, 1300, 'it stops at the edge');
  pointer = 1160;
  heard['island:drop']();
  assert.deepEqual([at.x, at.width, beside, part.moving()], [910, 620, 1, false]);
  assert.ok(Math.abs(kept.barAt - 0.7) < 0.001);
  heard['island:middle']();
  assert.deepEqual([at.x, kept.barAt], [650, 0.5]);
  const told = await uses[0].match('get out of the way', {}).run();
  assert.equal(at.x, 1300);
  assert.match(told.answer, /right/);
  assert.equal(uses[0].match('open chrome', {}), null);
  quit();
});

test('a drag begins on the bar, not on its buttons, and is not a click', async (t) => {
  const p = await open(t), { bar, face, line } = p.byId, sent = () => p.sent.map(([ch]) => ch).filter((ch) => /grab|drop|face|middle/.test(ch));
  const on = (target, x) => ({ target, button: 0, screenX: x, pointerId: 1 });
  bar.onpointerdown(on(face, 100));
  bar.onpointermove(on(face, 103));
  bar.onpointerup();
  assert.deepEqual(sent(), [], 'an unsteady hand still clicks');
  p.press(face);
  assert.deepEqual(sent(), ['island:face']);
  bar.onpointerdown(on(face, 100));
  bar.onpointermove(on(face, 120));
  bar.onpointerup();
  p.press(face);
  assert.deepEqual(sent(), ['island:face', 'island:grab', 'island:drop'], 'he is not woken by being moved');
  p.tell('state', { state: 'ready', detail: '' });
  bar.onpointerdown(on(p.byId.mic, 100));
  bar.onpointermove(on(p.byId.mic, 160));
  assert.equal(sent().length, 3);
  bar.ondblclick(on(line, 100));
  assert.equal(sent().at(-1), 'island:middle');
});

test('with everybody around, the sentences come here', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t);
  for (const s of ['move your bar to the left', 'get out of the way', 'put your bar back in the middle']) assert.equal((await b.route(s)).who, 'bar', s);
  for (const s of ['move the window to the left', 'pause the music']) assert.notEqual((await b.route(s)).who, 'bar', s);
});
