'use strict';
// What has a sound can be seen and what is only to be seen can be heard, when somebody wants that, and nothing of it
// otherwise. The light is slow enough for everybody.
const test = require('node:test');
const assert = require('node:assert');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const signalsPart = require('../src/main/parts/signals');
const { EASE } = require('../src/main/ease');

function bench(settings = {}) {
  const store = { ...EASE, ...settings }, sent = [], made = [], quit = [], heard = new Map();
  const d = [{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }, { id: 2, bounds: { x: 1920, y: 0, width: 1280, height: 1024 } }];
  const makeWindow = (page, o) => {
    const win = { page, o, isDestroyed: () => false, setAlwaysOnTop() {}, setContentProtection: (x) => (win.hidden = x), setIgnoreMouseEvents: (x) => (win.through = x), setBounds() {}, showInactive: () => (win.up = true), isVisible: () => win.up, once() {}, close() {} };
    made.push(win);
    return win;
  };
  const talk = new EventEmitter(), agent = new EventEmitter();
  const ready = [];
  const api = signalsPart({ talk, agent, settings: { get: (k) => store[k], view: () => ({ accent: 'x', look: 'dark' }) }, screen: { getAllDisplays: () => d }, makeWindow, send: (w, channel, data) => sent.push([made.indexOf(w), channel, data]), listen: (_w, _c, fn) => ready.push(fn), FLOATING: {}, onSettings() {}, onQuit: (fn) => quit.push(fn) });
  return { api, talk, agent, sent, made, d, start: () => ready.splice(0).forEach((fn) => fn()), end: () => quit.forEach((fn) => fn()), flashes: () => sent.filter(([, c]) => c === 'signs:flash').map(([w, , x]) => ({ w, ...x })) };
}

test('a timer lights up every monitor with its words, and makes no second sound', (t) => {
  const b = bench({ flash: true, signalSounds: true });
  t.after(b.end);
  b.api.timer(['Tea']);
  b.start();
  const f = b.flashes();
  assert.deepStrictEqual(f.map((x) => [x.w, x.kind, x.text, x.sound]), [[0, 'timer', 'Tea: it’s time.', 0], [1, 'timer', 'Tea: it’s time.', 0]]);
  assert.ok(b.made.every((w) => w.through === true && w.hidden === true && w.o.height < 1080), 'the mouse goes through, he doesn’t see them himself, and they are no program in full screen');
});

test('a question and an error light up, once each; with nothing chosen there is not even a window', (t) => {
  const b = bench({ flash: true }), off = bench();
  t.after(() => (b.end(), off.end()));
  for (const x of [b, off]) {
    x.talk.emit('approval', { question: 'Send it?' });
    x.talk.emit('approval', { question: 'Send it?' });
    x.talk.emit('caption', { kind: 'error', text: 'No connection.' });
    x.start();
  }
  assert.deepStrictEqual(b.flashes().filter((x) => x.w === 0).map((x) => x.kind), ['question', 'error']);
  assert.strictEqual(off.made.length, 0);
});

test('the sounds come from one monitor only: heard, muted, a question', (t) => {
  const b = bench({ signalSounds: true, voiceVolume: 0.8 });
  t.after(b.end);
  b.talk.emit('hearing', true);
  b.talk.emit('hearing', false);
  b.api.muted();
  b.start();
  const f = b.flashes();
  assert.deepStrictEqual(f.filter((x) => x.sound).map((x) => [x.w, x.kind, x.sound, x.light]), [[0, 'heard', 0.8, false], [0, 'muted', 0.8, false]]);
});

test('the light comes twice in 2.6 seconds: never near the three a second that are dangerous', () => {
  const js = fs.readFileSync(path.join(__dirname, '../src/renderer/onscreen.js'), 'utf8');
  const ms = Number(/duration: (\d+)/.exec(js)[1]), peaks = (/calm\(\) \? \[[^\]]*\] : (\[.*?\]), \{ duration/.exec(js)[1].match(/opacity: 1\b/g) || []).length;
  assert.ok(peaks === 2 && peaks / (ms / 1000) < 1, `${peaks} in ${ms} ms`);
});
