'use strict';
// Exercise the shared worker's single-frame dispatch with a fake GDI. Both
// Translation and Game Sidekick use this mode. No desktop handles are opened.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

function windows() {
  const state = { id: 13, painted: [], reads: 0, ok: false };
  const functions = {
    CoInitializeEx: () => 0,
    CoCreateInstance: () => -1, // picture also works when COM is unavailable
    GetForegroundWindow: () => state.id,
    GetWindowRect: (_hwnd, out) => { out.set([0, 0, 32, 16]); state.before?.(); return true; },
    PrintWindow: (hwnd, _dc, flags) => {
      state.painted.push([hwnd, flags]);
      state.during?.();
      return state.ok || flags === 0;
    },
    GetDIBits: () => ++state.reads,
  };
  const koffi = {
    load: () => ({ func: (signature) => functions[/(\w+)\(/.exec(signature)[1]] || (() => 1) }),
    struct() {}, proto() {},
  };
  let onMessage, reply;
  const port = { on: (_event, fn) => { onMessage = fn; }, postMessage: (m) => { reply = m.result; } };
  const load = Module._load, file = require.resolve('../src/main/uia-worker'), old = require.cache[file];
  delete require.cache[file];
  Module._load = function (name, ...args) {
    if (name === 'worker_threads') return { parentPort: port };
    if (name === 'koffi') return koffi;
    return load.call(this, name, ...args);
  };
  try { require(file); }
  finally {
    Module._load = load;
    if (old) require.cache[file] = old;
    else delete require.cache[file];
  }
  state.shot = (hwnds = [13], single = true, expected) => {
    Module._load = function (name, ...args) {
      if (name === './input/win32') return { pidOf: () => state.pid, titleOf: () => state.title };
      return load.call(this, name, ...args);
    };
    try { onMessage({ id: 1, kind: 'picture', hwnds, single, expected, width: 32, area: { x: 0, y: 0, w: 32, h: 16 } }); }
    finally { Module._load = load; }
    return reply;
  };
  return state;
}

test('one requested frame can never capture multiple handles, an unrelated window, or a window in the background', () => {
  const s = windows();
  for (const handles of [[], [13, 13], [13, 19], [19], [0]]) assert.equal(s.shot(handles), null);
  s.before = () => { s.id = 19; };
  assert.equal(s.shot(), null);
  assert.deepEqual(s.painted, []);
  assert.equal(s.reads, 0);
});

test('single frame dispatch never retries PrintWindow, drops a late window switch, and respects bigint handles', () => {
  const s = windows();
  assert.equal(s.shot(), null);
  assert.deepEqual(s.painted.splice(0), [[13, 2]]);
  s.ok = true;
  s.during = () => { s.id = 19; };
  assert.equal(s.shot(), null);
  assert.equal(s.reads, 0);
  assert.deepEqual(s.painted.splice(0), [[13, 2]]);
  s.during = null;
  s.id = 13n;
  const frame = s.shot();
  assert.deepEqual([frame.w, frame.h, frame.bits.length], [32, 16, 32 * 16 * 4]);
  assert.equal(s.reads, 1);
  assert.deepEqual(s.painted, [[13, 2]]);
});

test('ordinary window pictures retain the existing fallback', () => {
  const s = windows();
  assert.ok(s.shot([15], false));
  assert.deepEqual(s.painted, [[15, 2], [15, 0]]);
});

test('a Workshop preview rechecks its window owner and title before painting, retrying and returning', () => {
  const s = windows(), expected = { pid: 42, title: 'Example' };
  const capture = () => s.shot([13], false, expected);
  s.pid = 41;
  s.title = expected.title;
  assert.equal(capture(), null);
  s.pid = expected.pid;
  s.before = () => { s.title = 'Other'; };
  assert.equal(capture(), null);
  assert.deepEqual(s.painted, []);
  s.before = null;
  s.title = expected.title;
  s.during = () => { s.pid++; };
  assert.equal(capture(), null);
  assert.deepEqual(s.painted.splice(0), [[13, 2]]);
  s.pid = expected.pid;
  s.ok = true;
  assert.equal(capture(), null);
  s.pid = expected.pid;
  s.during = null;
  assert.ok(capture());
});
