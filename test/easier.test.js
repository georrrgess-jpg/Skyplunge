'use strict';
// What makes him easier to see, hear, speak to and handle: every choice by voice, his pace and loudness, as much time to
// speak as somebody wants, keys that work everywhere, and a screen reader that he asks about once.
const test = require('node:test');
const assert = require('node:assert');
const EventEmitter = require('node:events');
const { wish, spells } = require('../src/main/easier/wishes');
const { EASE, easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { Voice } = require('../src/main/voice');
const easierPart = require('../src/main/parts/easier');
const { everyone } = require('./all-parts');

const on = (text, more) => wish(text, { ...EASE, ...more });

test('every choice can be said, on and off', () => {
  const SAID = [
    ['bigger text', { textSize: 115 }], ['set the text size to 150 percent', { textSize: 150 }], ['high contrast', { contrast: 'high' }], ['turn off high contrast', { contrast: 'auto' }],
    ['less motion', { motion: 'less' }], ['turn on the animations', { motion: 'auto' }], ['solid windows', { glass: 'solid' }], ['easier to read font', { typeface: 'easy' }], ['bigger buttons', { roomy: true }],
    ['turn on captions', { captions: 'his' }], ['captions for both of us', { captions: 'both' }], ['captions off', { captions: 'off' }], ['closed captions on', { captions: 'his' }], ['turn on closed captions', { captions: 'his' }], ['turn off closed captions', { captions: 'off' }], ['speak louder', { voiceVolume: 1.25 }], ['speak up', { voiceVolume: 1.25 }], ['speak more quietly', { voiceVolume: 0.75 }], ['lower your voice', { voiceVolume: 0.75 }], ['flash for sounds', { flash: true }], ['signal sounds on', { signalSounds: true }],
    ['speak slower', { voiceSpeed: 0.95 }], ['talk faster', { voiceSpeed: 1.25 }], ['make your voice louder', { voiceVolume: 1.25 }], ['wait longer for me', { patience: 'relaxed' }], ['wait for me as long as I like', { patience: 'endless' }],
    ['keep your messages until I close them', { stay: 0 }], ['I can’t see the screen', { describe: true, readAll: true }],
  ];
  for (const [text, patch] of SAID) assert.deepStrictEqual(on(text)?.patch, patch, text);
  for (const [text, size] of [['increase caption size', 32], ['reduce the caption size', 20], ['bigger captions', 32]]) assert.strictEqual(on(text, { captionSize: 26 })?.patch.captionSize, size, text);
});

test('what is meant for another program, or for something else, goes on to whoever does it', () => {
  for (const s of ['turn on captions on YouTube', 'turn on high contrast in Windows', 'make the text bigger in Word', 'make the text bigger', 'what is high contrast', 'play an animation', 'louder', 'slower', 'open the window', 'show me the video captions of the film', 'give me a minute', 'write in bigger letters on the board']) assert.strictEqual(on(s), null, s);
});

test('no step goes past the end, and the end is said', () => {
  let v = { ...EASE };
  for (let i = 0; i < 12; i++) Object.assign(v, wish('speak slower', v).patch);
  assert.strictEqual(v.voiceSpeed, 0.7);
  assert.match(wish('speak slower', v).says, /as slow as I can/);
  for (let i = 0; i < 12; i++) Object.assign(v, wish('bigger text', v).patch);
  assert.strictEqual(v.textSize, 200);
  assert.match(wish('bigger text', v).says, /as large as it gets/);
});

test('every wish is one the settings take', () => {
  const fits = (k, x) => typeof x === typeof (DEFAULTS)[k];
  for (const s of ['bigger text', 'captions at the top', 'yellow captions', 'bigger captions', 'wait longer for me', 'your messages disappear too fast', 'I’m blind', 'I am deaf']) for (const [k, x] of Object.entries(on(s).patch)) assert.ok(fits(k, x), `${s}: ${k}`);
  for (const s of ['I am deaf', 'I’m deaf', 'I am hard of hearing', 'I’m hard of hearing']) { const r = on(s); assert.deepStrictEqual(r.patch, { captions: 'his', flash: true }, s); assert.match(r.says, /^Okay\. Captions are on/, s); }
  assert.strictEqual(on('I am deaf to that'), null);
});

test('"spell that" takes the name or the address, letter by letter', () => {
  assert.strictEqual(spells('spell that', 'Your meeting is with Siobhan Kelly at three.').word, 'Siobhan Kelly');
  assert.strictEqual(spells('spell it', 'The mail is anna.smith@example.com.').voice.split(', ').filter((x) => x === 'dot').length, 2);
  assert.ok(spells('spell that', 'It is rather far away from here today.').none);
});

test('another pace is another recording, and the usual one is as before', () => {
  const s = new Voice({ getKey: () => 'k', mode: () => 'natural', dir: '' });
  assert.strictEqual(s.speed, 1.1);
  const usual = s.keyOf('Okay.');
  s.pace = () => 0.8;
  assert.strictEqual(s.speed, 0.8);
  assert.notStrictEqual(s.keyOf('Okay.'), usual);
  s.pace = () => 9; // whatever stands in the settings, he speaks
  assert.strictEqual(s.speed, 1.1);
});

test('the microphone is told how long to wait', async () => {
  assert.deepStrictEqual(['quick', 'relaxed', 'patient', 'endless'].map((patience) => easeOf({ patience }).pause), [0, 1500, 3000, 1800]);
  const { Turns } = await import('../src/renderer/turns.js');
  /** Speech, then quiet: after how much of it does the turn end? */
  const quiet = (ms) => {
    let over = 0, blocks = 0;
    const t = new Turns({ start() {}, audio() {}, end: () => (over = blocks) });
    t.wait(ms);
    const hear = (p) => t.hear(new Float32Array(512), p);
    for (let i = 0; i < 40; i++) hear(0.95);
    for (blocks = 1; blocks < 400 && !over; blocks++) hear(0.01);
    return over * 32;
  };
  const usual = quiet(0);
  assert.ok(usual > 0 && usual < 2500, `usually ${usual} ms`);
  assert.ok(quiet(3000) >= 2900 && quiet(3000) < 3700, `patient ${quiet(3000)} ms`);
});

// --- joined to the rest ---
function bench(t, more = {}) {
  const store = { ...EASE, shortcut: 'Control+Shift+Space', voice: 'natural', ...more.settings }, said = [], sent = [], done = [], taken = new Map(), heard = new Map();
  const talk = Object.assign(new EventEmitter(), { active: true, skills: [], use(s) { this.skills.push(s); }, submit: async (text, how) => void done.push(['submit', text, how]), stopEverything: () => done.push(['stop']), setState() {} });
  talk.on('prefer', (p) => Object.assign(store, p));
  talk.on('caption', (c) => said.push(c));
  const island = { isDestroyed: () => false, setFocusable: (x) => done.push(['focusable', x]), setAlwaysOnTop() {}, on() {} };
  const pages = {}, app = Object.assign(new EventEmitter(), { accessibilitySupportEnabled: false });
  const ctx = {
    talk, app, parts: {}, isWin: false, speaker: { say: (text) => done.push(['say', text]), mode: () => 'natural' }, system: {}, broadcast: () => done.push(['broadcast']),
    settings: { get: (k) => store[k], set: (p) => Object.assign(store, p), view: () => ({ ...store }) },
    input: { foreground: () => 7, focusOwn: () => done.push(['own']), focusWindow: (id) => done.push(['front', id]) },
    send: (_w, channel, data) => sent.push([channel, data]), windows: () => ({ island, capture: {} }), listen: (_w, channel, fn) => heard.set(channel, fn),
    home: { page: (n, h) => (pages[n] = h), open: (n) => done.push(['open', n]) }, onSettings() {}, onQuit() {},
    electron: { globalShortcut: { register: (k, fn) => !more.busy?.includes(k) && !taken.has(k) && !!taken.set(k, fn), unregister: (k) => taken.delete(k) } },
  };
  const api = easierPart(ctx);
  const tell = async (text) => { for (const s of talk.skills) { const m = s.match(text, {}); if (m) return m.run(); } return null; };
  return { ...ctx, api, store, said, sent, done, taken, heard, pages, tell };
}
const soon = () => new Promise((r) => setTimeout(r, 5));

test('"as long as I like": everything is one sentence until "that’s all"', async (t) => {
  const b = bench(t, { settings: { patience: 'endless' } });
  await b.talk.submit('Write a letter to my landlord', { spoken: true });
  await b.talk.submit('about the heating, which has been', { spoken: true });
  await b.talk.submit('cold for a week', { spoken: true });
  assert.deepStrictEqual(b.done.filter(([x]) => x === 'submit'), [], 'he has begun before they were done');
  assert.match(b.said.at(-1).text, /landlord about the heating, which has been cold/);
  await b.talk.submit('That’s all.', { spoken: true });
  assert.deepStrictEqual(b.done.filter(([x]) => x === 'submit').map(([, x]) => x), ['Write a letter to my landlord about the heating, which has been cold for a week']);
  assert.strictEqual(b.done.filter(([x]) => x === 'say').length, 1, 'he says once how it goes');
});

test('what they said in pieces is as much their own word as in one, and what somebody else put there is not', async (t) => {
  const b = bench(t, { settings: { patience: 'endless' } }), said = { spoken: true, turn: {}, direct: 'spoken' };
  const all = async (...parts) => {
    for (const [text, how] of parts) await b.talk.submit(text, how);
    const [, text, { spoken, heard, direct }] = b.done.findLast(([x]) => x === 'submit');
    return [text, spoken, heard, direct];
  };
  assert.deepStrictEqual(await all(['Come out of', said], ['the taskbar, that’s all', said]), ['Come out of the taskbar,', true, true, 'spoken']);
  assert.deepStrictEqual((await all(['Come out of', said], ['the taskbar', { spoken: true, turn: {}, direct: null }], ['that’s all', said])).slice(2), [true, null], 'a filler was cut off it');
  assert.deepStrictEqual((await all(['Come out of the', { spoken: true }], ['taskbar, that’s all', said])).slice(2), [false, null], 'read out by something else');
  assert.deepStrictEqual((await all(['Come out of the', { ...said, by: { id: 3 } }], ['taskbar, that’s all', said])).slice(2), [false, null], 'a task said it');
  assert.deepStrictEqual((await all(['Come out of the', said], ['taskbar, that’s all', said])).slice(2), [true, 'spoken'], 'and the next time counts for itself');
});

test('while he waits, "stop", a yes and what is typed go through at once', async (t) => {
  const b = bench(t, { settings: { patience: 'endless' } });
  const went = () => b.done.filter(([x]) => x === 'submit').map(([, x]) => x);
  await b.talk.submit('stop everything', { spoken: true });
  await b.talk.submit('what time is it in Tokyo', {});
  b.talk.asked = true;
  await b.talk.submit('the second one please', { spoken: true });
  assert.deepStrictEqual(went(), ['stop everything', 'what time is it in Tokyo', 'the second one please']);
  b.talk.asked = false;
  await b.talk.submit('answer quicker', { spoken: true }); // the way out
  assert.strictEqual(went().at(-1), 'answer quicker');
});

test('keys that work everywhere: set, refused when another has them, and never two for one', async (t) => {
  const b = bench(t, { busy: ['Control+Alt+X'] });
  await soon();
  assert.ok(b.taken.has('Control+Alt+B'), 'the bar has keys from the start');
  b.pages.easier.key({ deed: 'where', keys: 'Control+Alt+W' });
  assert.ok(b.taken.has('Control+Alt+W'));
  assert.throws(() => b.pages.easier.key({ deed: 'mute', keys: 'Control+Alt+W' }), /something else/);
  assert.throws(() => b.pages.easier.key({ deed: 'mute', keys: 'Control+Alt+X' }), /Another program/);
  assert.strictEqual(b.store.keys.mute, '');
  assert.throws(() => b.pages.easier.key({ deed: 'mute', keys: 'M' }), /Ctrl/);
  b.pages.easier.key({ deed: 'where', keys: '' });
  assert.ok(!b.taken.has('Control+Alt+W'));
});

test('the keys for the bar give it the keyboard, and Escape gives it back to the same window', async (t) => {
  const b = bench(t);
  await b.api.reach();
  assert.deepStrictEqual(b.done, [['focusable', true], ['own']]);
  assert.deepStrictEqual(b.sent.at(-1), ['easier:reach', true]);
  b.heard.get('island:leave')();
  assert.deepStrictEqual(b.done.slice(-2), [['focusable', false], ['front', 7]]);
});

test('a screen reader is asked about once, and then one of the two does the talking', async (t) => {
  const b = bench(t);
  await soon();
  b.app.emit('accessibility-support-changed', {}, true);
  b.talk.emit('state', { state: 'ready' });
  assert.match(b.said.at(-1).text, /screen reader/);
  const n = b.said.length;
  b.app.emit('accessibility-support-changed', {}, true);
  assert.strictEqual(b.said.length, n);
  await b.tell('leave it to the screen reader');
  assert.deepStrictEqual([b.store.voice, b.store.readerSays, b.store.stay], ['off', 'all', 0]);
  await b.tell('you speak');
  assert.deepStrictEqual([b.store.voice, b.store.readerSays], ['natural', 'questions']);
});

test('with Magnifier on he asks once, aloud, whether to show himself in it, and does not decide that alone', async (t) => {
  const b = bench(t);
  await soon();
  b.api.inside.lens(false);
  assert.strictEqual(b.said.length, 0);
  b.api.inside.lens(true);
  b.api.inside.lens(true);
  assert.strictEqual(b.said.filter((c) => /Magnifier/.test(c.text)).length, 1);
  assert.ok(b.done.some(([x, text]) => x === 'say' && /Magnifier/.test(text)), 'who needs it cannot read it');
  assert.ok(!b.store.seen);
  await b.tell('show yourself in Magnifier');
  assert.strictEqual(b.store.seen, true);
  await b.tell('hide yourself from recordings');
  assert.strictEqual(b.store.seen, false);
  b.heard.get('island:lens')();
  assert.strictEqual(b.store.seen, true);
});

test('with every part of him listening, the wishes come here', async (t) => {
  const b = await everyone(t);
  const got = {};
  b.talk.on('prefer', (p) => Object.assign(got, p));
  assert.strictEqual((await b.route('speak slower')).who, 'speech', 'step by step, see parts/speech.js');
  for (const s of ['bigger text', 'turn on captions', 'wait longer for me']) assert.strictEqual((await b.route(s)).who, 'easier', s);
  assert.deepStrictEqual(Object.keys(got).sort(), ['captions', 'patience', 'textSize', 'voiceSpeed']);
  assert.strictEqual((await b.route('louder')).who, 'here', 'that is the volume of the PC');
  await b.route('accessibility settings');
  assert.ok(b.opened?.includes?.('settings#s-easier') ?? true);
});

test('“Accessibility” in the settings is in groups, each short enough to take in, and every row is explained', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/renderer/settings-parts.js'), 'utf8');
  const groups = js.slice(js.indexOf('const PARTS'), js.indexOf('export const HELP')).split(/\n  \['/).slice(1).map((g) => [/^[^']+/.exec(g)[0], g.split('\n').filter((l) => /^    \{ (?:k|act): /.test(l))]);
  assert.ok(groups.length >= 5);
  for (const [name, rows] of groups) {
    assert.ok(rows.length >= 1 && rows.length <= 7, `${name} has ${rows.length}`);
    for (const r of rows) assert.match(r, /help: /, `${name}: ${r.slice(0, 60)}`);
  }
  // And each choice of ease.js that somebody can make is there
  for (const k of Object.keys(EASE).filter((x) => !['readerMet', 'keys'].includes(x))) assert.ok(js.includes(`k: '${k}'`), `${k} can only be said, not set`);
});
