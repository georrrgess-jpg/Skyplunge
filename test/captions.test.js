'use strict';
// Captions: word for word in time with his voice, both of them by name, the last hour, and nothing at all while they are off.
const test = require('node:test');
const assert = require('node:assert');
const EventEmitter = require('node:events');
const captionsPart = require('../src/main/parts/captions');
const { EASE } = require('../src/main/ease');

function bench(settings = {}) {
  const store = { ...EASE, captions: 'both', ...settings }, sent = [], heard = new Map(), made = [], changed = [];
  const win = { dead: false, isDestroyed: () => win.dead, isVisible: () => true, setAlwaysOnTop() {}, setContentProtection: (x) => (win.hidden = x), setBounds: (b) => (win.at = b), getBounds: () => win.at, showInactive: () => (win.up = true), hide: () => (win.up = false), close: () => (win.dead = true), once() {} };
  const talk = new EventEmitter(), speaker = Object.assign(new EventEmitter(), { play: () => 'played', saying: () => 'said', say() {}, mode: () => 'natural' });
  const ctx = {
    talk, speaker, screen: new EventEmitter(), FLOATING: { frame: false },
    settings: { get: (k) => store[k], view: () => ({ ...store, accent: 'blue', look: 'dark' }) },
    eyes: { current: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1040 }, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }) },
    makeWindow: (page, o) => { made.push([page, o]); win.dead = false; win.at = o; setImmediate(() => heard.get('captions:ready')()); return win; },
    send: (_w, channel, data) => sent.push([channel, structuredClone(data)]), listen: (_w, channel, fn) => heard.set(channel, fn), onSettings: (fn) => changed.push(fn), onQuit() {},
  };
  const copied = [];
  let joined = null;
  Object.assign(ctx, { clipboard: { writeText: (x) => copied.push(x) }, reach: { add: (one) => (joined = one) } });
  const api = captionsPart(ctx);
  const set = (p) => { Object.assign(store, p); changed.forEach((fn) => fn()); };
  return { api, copied, get joined() { return joined; }, talk, speaker, sent, heard, made, win, set, lines: () => sent.filter(([c]) => c === 'captions:line').map(([, l]) => l) };
}
const soon = () => new Promise((r) => setTimeout(() => setImmediate(() => setImmediate(r)), 5)); // the window is there an instant later, however busy the PC is

test('the words come with the sound, and it still plays', async () => {
  const b = bench();
  const line = { id: 1, text: 'Your meeting is at three.' };
  assert.strictEqual(b.speaker.play(line, Buffer.alloc(48000)), 'played');
  await soon();
  b.speaker.play(line, Buffer.alloc(24000));
  b.speaker.emit('end', 1);
  const l = b.lines();
  assert.deepStrictEqual([l[0].who, l[0].text, l[0].ms, l[0].done], ['bob', line.text, 1000, false]);
  assert.deepStrictEqual([l.at(-1).ms, l.at(-1).done], [1500, true]);
  assert.strictEqual(new Set(l.map((x) => x.id)).size, 1, 'it is one sentence, not three');
});

test('what was heard is there as well, when both are wanted, and in the last hour', async () => {
  const b = bench();
  b.talk.emit('hearing', true);
  b.talk.emit('transcript', { text: 'what is next' });
  b.talk.emit('asked', 'What is next today?');
  b.speaker.play({ id: 2, text: 'Nothing.' }, Buffer.alloc(4800));
  await soon();
  assert.deepStrictEqual(b.api.past().map((s) => [s.who, s.text]), [['you', 'What is next today?'], ['bob', 'Nothing.']]);
  assert.ok(b.lines().some((l) => l.who === 'you' && l.text === 'What is next today?'));
  b.set({ captions: 'his' });
  const n = b.lines().filter((l) => l.who === 'you').length;
  b.talk.emit('hearing', true);
  b.talk.emit('asked', 'And tomorrow?');
  assert.strictEqual(b.lines().filter((l) => l.who === 'you').length, n);
});

test('F6 leads to them, Alt and the arrows move them, and one sentence or all can be copied', async () => {
  const b = bench();
  b.speaker.play({ id: 1, text: 'Nothing.' }, Buffer.alloc(4800));
  await soon();
  assert.ok(b.joined && b.joined.shown(), 'they are not among what F6 goes round');
  const { x, y } = b.win.at;
  b.joined.move(24, -24);
  assert.deepStrictEqual([b.win.at.x, b.win.at.y], [x + 24, y - 24]);
  b.talk.emit('hearing', true);
  b.talk.emit('asked', 'And tomorrow?');
  b.heard.get('captions:copy')(1);
  b.heard.get('captions:copy')(null);
  assert.deepStrictEqual(b.copied, ['And tomorrow?', 'Bob: Nothing.\nYou: And tomorrow?']);
  b.set({ captions: 'off' });
  assert.ok(!b.joined.shown());
});

test('while they are off there is no window at all, and on again it shows itself', async () => {
  const b = bench({ captions: 'off' });
  b.speaker.play({ id: 1, text: 'Hello.' }, Buffer.alloc(4800));
  await soon();
  assert.strictEqual(b.made.length, 0);
  b.set({ captions: 'his' });
  await soon();
  assert.strictEqual(b.made.length, 1);
  assert.ok(b.sent.some(([c]) => c === 'captions:hello'), 'they see at once where to look');
  b.set({ captions: 'off' });
  assert.ok(b.win.dead);
});

test('it stands inside the screen: at the bottom, at the top, and where it was dragged', async () => {
  const b = bench();
  const inside = (r) => assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 1920 && r.y + r.height <= 1040, JSON.stringify(r));
  const low = b.api.bounds();
  inside(low);
  assert.ok(low.y > 700);
  b.set({ captionPlace: 'top' });
  assert.ok(b.api.bounds().y < 200);
  b.set({ captionSize: 48, captionLines: 3, captionPlace: 'bottom' });
  inside(b.api.bounds());
  b.speaker.play({ id: 1, text: 'Hello.' }, Buffer.alloc(4800));
  await soon();
  b.win.at = { x: 1500, y: 900, width: 900, height: 200 };
  b.heard.get('captions:moved')();
  inside(b.api.bounds());
  b.heard.get('captions:past')(true);
  inside(b.api.bounds());
});

test('his own eyes don’t see them, unless they want others to', async () => {
  const b = bench();
  b.speaker.play({ id: 1, text: 'Hello.' }, Buffer.alloc(4800));
  assert.strictEqual(b.win.hidden, true);
  b.set({ seen: true });
  assert.strictEqual(b.win.hidden, false);
});

test('each word has its time: in order, within the sound, and slower for a slower voice', async () => {
  const { when } = await import('../src/renderer/caption-times.js');
  const words = 'Your meeting with the accountant is at three, in the small room.'.split(' ');
  const known = when(words, { ms: 4000, done: true });
  assert.strictEqual(known[0], 0);
  known.forEach((t, i) => assert.ok(!i || t > known[i - 1]));
  assert.ok(known.at(-1) < 4000);
  assert.ok(when(words, { pace: 0.7 }).at(-1) > when(words, { pace: 1.4 }).at(-1) * 1.6);
  // More sound has come than was guessed: the words wait for it
  assert.ok(when(words, { ms: 9000 }).at(-1) > when(words, { ms: 100 }).at(-1));
});
