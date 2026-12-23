'use strict';
// What is to be seen of his ears: the test in the settings (renderer/wake-try.js)
// and the bar (renderer/wake-bar.js), on a page that is only pretended.
const test = require('node:test');
const assert = require('node:assert/strict');

class El {
  constructor(tag) {
    Object.assign(this, { tag, children: [], heard: {}, style: {}, classes: new Set(), textContent: '', shown: [] });
    this.classList = { toggle: (c, on) => (on ? this.classes.add(c) : this.classes.delete(c)) };
  }
  get isConnected() { return !!this.parent; }
  setAttribute() {}
  addEventListener(name, fn) { this.heard[name] = fn; }
  append(...all) {
    for (const c of all) typeof c === 'string' ? (this.textContent += c) : (this.children.push(c), (c.parent = this));
  }
  animate(frames) { this.shown.push(frames); }
  find(fn) { return fn(this) ? this : this.children.map((c) => c.find(fn)).find(Boolean); }
}
const heard = {}, calls = [];
global.document = { createElement: (tag) => new El(tag) };
global.bobApi = { on: (channel, fn) => (heard[channel] = [...(heard[channel] || []), fn]), invoke: async (_c, what) => (calls.push([what.name, what.data]), { ok: true }) };
const tell = (data) => heard['home:event'].forEach((fn) => fn({ page: 'wake', data }));

test('the test in the settings says what he heard, how well, and what would help', async () => {
  const { tryIt } = await import('../src/renderer/wake-try.js'), conf = { wakeEase: 'balanced', wakeWord: false };
  const { el, stop } = tryIt({ get: () => conf }), go = el.find((e) => e.tag === 'button'), said = el.find((e) => e.className === 'note'), bars = el.find((e) => e.className === 'meter');
  const talks = (n) => { for (let i = 0; i < n; i++) tell({ level: 0.5 }); };
  const quiet = () => { for (let i = 0; i < 25; i++) tell({ level: 0.001 }); };
  go.heard.click();
  await new Promise(setImmediate);
  assert.deepEqual(calls, [['try', true]]);
  talks(10);
  assert.ok(bars.children.some((b) => b.classes.has('on')), 'the bars follow the voice');
  tell({ call: 'okay', first: -0.5, score: -0.3 });
  assert.match(said.textContent, /“Okay Bob”, loud and clear/);
  talks(20);
  quiet();
  assert.match(said.textContent, /“Okay Bob”/, 'what they go on to say is no second try');
  talks(20);
  quiet();
  assert.match(said.textContent, /not my name/);
  tell({ call: 'hey', first: -11, score: -9 }); // enough for “Easily” only
  assert.match(said.textContent, /not close enough.*“Easily”/);
  tell({ call: 'hey', first: -2, score: -2 });
  tell({ call: 'hey', first: -7.5, score: -5.5 });
  assert.match(said.textContent, /all three times, and nearly once more.*“Easily” would suit you/);
  assert.deepEqual(calls.at(-1), ['try', false], 'and the microphone goes off');
  assert.ok(!bars.children.some((b) => b.classes.has('on')));

  Object.assign(conf, { wakeEase: 'easy', wakeWord: true });
  go.heard.click();
  await new Promise(setImmediate);
  for (let i = 0; i < 3; i++) tell({ call: 'hey', first: -1, score: -1 });
  assert.match(said.textContent, /You can call me from now on/);
  go.heard.click();
  await new Promise(setImmediate);
  tell({ over: true });
  assert.match(said.textContent, /That was a minute/);
  stop(); // twice does no harm
  tell({ call: 'hey', first: -1, score: -1 });
  assert.match(said.textContent, /That was a minute/, 'nothing more after that');
});

test('the bar lights up the moment he hears his name, with a sound only for whoever wants one', async () => {
  const { showEars, ears } = await import('../src/renderer/wake-bar.js'), slab = new El('div');
  let changed = 0, rooms = 0;
  ears.changed = () => changed++;
  global.AudioContext = class { constructor() { rooms++; } resume() {} get currentTime() { return 0; } };
  const node = { connect: () => node, start() {}, stop() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } };
  global.OscillatorNode = global.GainNode = function () { return node; };
  heard.ears.forEach((fn) => fn('on'));
  showEars(slab, true);
  const glow = slab.children[0];
  heard.ears.forEach((fn) => fn('called'));
  assert.equal(glow.shown.length, 1);
  assert.ok(glow.shown[0][0].opacity > 0.9, 'at its brightest in the very first frame');
  assert.deepEqual([ears.state, changed, rooms], ['on', 1, 0]);
  heard.settings.forEach((fn) => fn({ wakeSound: true }));
  heard.ears.forEach((fn) => fn('called'));
  assert.equal(rooms, 1);
});
