'use strict';
// Exercise physical dispatch against an in-memory pointer only.
require('./own-home');
const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const filename = require.resolve('../src/main/input');
const load = Module._load;
const raw = {};
let Input;
try {
  Module._load = function (name, parent, ...args) {
    if (parent?.filename === filename && ['./linux', './win32'].includes(name)) return raw;
    return load.call(this, name, parent, ...args);
  };
  ({ Input } = require(filename));
} finally { Module._load = load; }

function pointer() {
  const input = new Input(), at = { x: 20, y: 20 }, sent = [], control = new AbortController();
  Object.assign(raw, {
    cursor: () => ({ ...at }), moveTo: (x, y) => Object.assign(at, { x, y }),
    button: (key, down) => sent.push([key, down]), vkFor: () => 1,
    keyEvent: (key, down) => sent.push([key, down]), windowAt: () => 2, foreground: () => 2,
  });
  input.speed = 'instant';
  return { input, at, sent, control, signal: control.signal };
}

test('a stroke checks the canvas after landing and an interrupted hop never presses', async () => {
  const { input, sent, control, signal, at } = pointer();
  const line = [{ x: 26, y: 27 }, { x: 45, y: 42 }];
  const sure = () => {
    assert.deepEqual(at, line[0]);
    throw new Error('canvas changed');
  };
  await assert.rejects(input.stroke(line, signal, { sure }), /canvas changed/);
  raw.moveTo = (x, y) => { Object.assign(at, { x, y }); control.abort(); };
  await assert.rejects(input.stroke(line, signal, { hop: 10 }), { name: 'Aborted' });
  assert.deepEqual(sent, []);
});

test('a Stop on the approach prevents the first press for drag, click, shortcut and stroke', async () => {
  for (const act of [
    (i, s) => i.drag(20, 20, 80, 80, s),
    (i, s) => i.click(20, 20, { signal: s }),
    (i, s) => i.stroke([{ x: 20, y: 20 }], s),
    (i, s) => i.combo(['ctrl', 'a'], s),
  ]) {
    const { input, sent, control, signal } = pointer();
    input.glide = input.desk = async () => { control.abort(); return false; };
    await assert.rejects(act(input, signal), { name: 'Aborted' });
    assert.deepEqual(sent, []);
  }
});

test('a stop before an instant glide does not move the cursor', async () => {
  const { input, at, control, signal } = pointer();
  control.abort();
  await assert.rejects(input.glide(52, 62, signal), { name: 'Aborted' });
  assert.deepEqual(at, { x: 20, y: 20 });
});

test('an unreachable control and user movement between two presses cannot trigger a stray click', async () => {
  const { input, sent, at } = pointer();
  raw.moveTo = () => {}; // pointer confined by another window
  await assert.rejects(input.click(34, 34), /could not reach/);
  assert.deepEqual(sent, []);
  raw.button = (key, down) => { sent.push([key, down]); if (!down) at.x += 8; };
  await assert.rejects(input.click(20, 20, { count: 2 }), { name: 'Aborted' });
  assert.deepEqual(sent, [['left', true], ['left', false]]);
});

test('nearby moves take a fraction of the old minimum, preserve slow mode and land exactly', async () => {
  const { input, at } = pointer();
  let ms;
  input.on('glide', (event) => { ms = event.ms; });
  input.speed = 'fast';
  await input.glide(44, 20);
  assert.ok(ms <= 7 && ms > 0);
  assert.deepEqual(at, { x: 44, y: 20 });
  input.speed = 'balanced';
  await input.glide(20, 20);
  assert.ok(ms <= 21 && ms > 0);
  assert.deepEqual(at, { x: 20, y: 20 });
  input.speed = 'slow';
  await input.glide(44, 20);
  assert.ok(ms > 240);
  assert.deepEqual(at, { x: 44, y: 20 });
});
