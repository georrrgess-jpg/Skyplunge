'use strict';
// What really leaves for Windows in a drag: the button, the keys held with it, and esc before the button is let go when the
// target has gone. No input leaves the test.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const sent = [];
let at = { x: 0, y: 0 };
const backend = {
  foreground: () => 1, windowAt: () => 1, cursor: () => at, vkFor: () => 1, typeChunk: () => {}, wheel: () => {},
  moveTo: (x, y) => (at = { x: Math.round(x), y: Math.round(y) }),
  keyEvent: (k, on) => sent.push(`${k} ${on ? 'down' : 'up'}`), button: (b, on) => sent.push(`${b} ${on ? 'down' : 'up'} ${at.x},${at.y}`),
};
const load = Module._load, filename = require.resolve('../src/main/input');
let Input;
try {
  Module._load = function (ref, parent, ...rest) {
    return parent?.filename === filename && ['./win32', './linux'].includes(ref) ? backend : load.call(this, ref, parent, ...rest);
  };
  ({ Input } = require('../src/main/input'));
} finally {
  Module._load = load;
}
const drag = async (more) => {
  sent.length = 0;
  at = { x: 5, y: 5 };
  const input = new Input();
  input.speed = 'instant';
  const error = await input.drag(10, 10, 60, 40, undefined, more).then(() => null, (e) => e);
  assert.equal(input.held.size, 0, 'no key stays down');
  return error;
};

test('a drag goes from one place to the other, with the key held all along', async () => {
  assert.equal(await drag(), null);
  assert.deepEqual(sent, ['left down 10,10', 'left up 60,40']);
  assert.equal(await drag({ mods: ['ctrl'] }), null);
  assert.deepEqual(sent, ['ctrl down', 'left down 10,10', 'left up 60,40', 'ctrl up']);
});

test('the target has moved while the thing was on its way: it goes there', async () => {
  let asked = 0;
  assert.equal(await drag({ landing: async () => (asked++ ? null : { x: 60, y: 70 }) }), null);
  assert.deepEqual(sent, ['left down 10,10', 'left up 60,70']);
});

test('the target is gone: esc comes before the button is let go, so nothing is dropped', async () => {
  const error = await drag({ landing: async () => { throw new Error('gone'); } });
  assert.equal(error.message, 'gone');
  assert.deepEqual(sent, ['left down 10,10', 'esc down', 'esc up', 'left up 60,40']);
});

test('what is no longer there is not taken hold of', async () => {
  const error = await drag({ sure: async () => { throw new Error('moved'); } });
  assert.equal(error.message, 'moved');
  assert.deepEqual(sent, []);
});
