'use strict';
// No input leaves the test. The real dispatch and Start page handlers get
// synthetic native windows, including an unrelated window taking focus.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { protect } = require('../src/main/private-view');
const sent = [];
let front = 41, point = 41;
const backend = {
  foreground: () => front, windowAt: () => point, cursor: () => ({ x: 8, y: 8 }), vkFor: () => 1,
  typeChunk: (s) => sent.push(s), keyEvent: (k, on) => sent.push([k, on]), moveTo: () => {},
  wheel: () => sent.push('wheel'), button: () => sent.push('button'),
};
const load = Module._load, filename = require.resolve('../src/main/input');
let Input;
try {
  Module._load = function (ref, parent, ...rest) {
    if (parent?.filename === filename && ['./win32', './linux'].includes(ref)) return backend;
    return load.call(this, ref, parent, ...rest);
  };
  ({ Input } = require('../src/main/input'));
} finally { Module._load = load; }

test('input rechecks the real target before pressing, repeating, typing, clicking, holding or scrolling', async (t) => {
  const win = Object.assign(new EventEmitter(), { getNativeWindowHandle: () => Buffer.from([41, 0, 0, 0]) });
  const input = new Input(), done = protect(win);
  t.after(done);
  assert.equal(input.raw, backend);
  const stopped = /reserved for you/;
  for (const act of [() => input.combo(['ctrl', 'c']), () => input.combo(['enter']), () => input.taps('tab', 4),
    () => input.type('sample entry'), () => input.click(8, 8), () => input.drag(8, 8, 9, 9), () => input.scroll(null, null, 20)]) {
    await assert.rejects(act(), stopped);
  }
  assert.throws(() => input.button(true), stopped);
  assert.deepEqual(sent, []);
  front = 22;
  await assert.rejects(input.click(8, 8), stopped, 'the pointer can be on a different window');
  done();
  input.protectedGame = (id) => id === 60;
  point = front = 60;
  await assert.rejects(input.combo(['space']), stopped);
  await assert.rejects(input.type('test'), stopped);
  await assert.rejects(input.click(8, 8), stopped);
  assert.deepEqual(sent, []);
  front = point = 22;
  await assert.rejects(input.withMods(['shift'], async () => {
    front = 60;
    input.press('a', true);
  }), stopped);
  assert.deepEqual(sent, [['shift', true], ['shift', false]]);
  assert.equal(input.held.size, 0);
});

test('Start steps aside for a typed game question, checks focus and never assigns later replies to it', async (t) => {
  const pages = new Map();
  const { ctx, talk, parts } = await require('./all-parts').everyone(t, { pages, bare: true });
  const game = { id: 88, front: true, exe: 'SkyrimSE.exe', title: 'Skyrim Special Edition' };
  let foreground, other = false, lowered = 0;
  const requests = [], hints = [];
  ctx.input.raw = { listWindows: () => [game], pidOf: () => 5, frontWindow: () => foreground };
  const home = { minimize() { lowered++; foreground = other ? { ...game, title: 'Changed' } : game; } };
  ctx.home.window = () => home;
  ctx.home.tell = (name, data) => { if (data.answer) hints.push(data.answer); };
  talk.submit = (text, opt) => requests.push([text, opt.direct, foreground?.id]);
  for (const text of ['I’m stuck', 'Where’s the weak spot?', 'Give me a hint', 'What was I doing?']) {
    foreground = null;
    assert.ok(parts.sidekick.isGame(game));
    assert.deepEqual(await pages.get('start').run({ direct: 'typed', text }), { taken: true, stays: false });
    assert.deepEqual(requests.at(-1), [text, 'typed', game.id]);
  }
  assert.equal(lowered, 4);
  talk.emit('caption', { kind: 'done', text: 'Another task finished.' });
  assert.deepEqual(hints, []);
  other = true;
  await pages.get('start').run({ direct: 'typed', text: 'Weak spot?' });
  assert.equal(requests.length, 4, 'changing titles blocks dispatch');
});
