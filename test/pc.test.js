'use strict';
// Shut down, restart, sleep, dark mode and his own voice at a word: see src/main/parts/pc.js.
const { rig } = require('./rig');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ears, utter } = require('./speech');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ready(t, { approval, voice = 'natural' } = {}) {
  const b = rig(t), did = [], set = { voice };
  await b.talk.start({ voice: false });
  if (approval) b.agent.settings.set?.({ approval });
  const pc = { power: async (k) => (did.push(k), true), setDark: async (on) => (did.push(on ? 'dark' : 'light'), true), getVolume: () => ({ level: 40, muted: false }), setVolume: (n) => did.push(`volume ${n}`), setMuted() {} };
  b.talk.on('prefer', (p) => Object.assign(set, p));
  require('../src/main/parts/pc')({ agent: b.agent, talk: b.talk, pc, graceMs: 40, settings: { get: (k) => set[k] } });
  const lines = [];
  b.talk.on('caption', (c) => c.text && lines.push(c.text));
  const tell = async (text) => { const p = b.talk.submit(text); await sleep(15); return p; };
  return { ...b, did, set, lines, tell };
}
const asked = async (b, text) => {
  const p = b.talk.submit(text);
  for (let i = 0; i < 50 && !b.agent.approval; i++) await sleep(5);
  return { p, question: b.agent.approval?.question };
};

test('what ends the work on the PC is asked first, and done only after a yes', async (t) => {
  for (const [text, kind] of [['shut down the computer', 'off'], ['turn off the laptop please', 'off'], ['restart my pc', 'restart'], ['put the computer to sleep', 'sleep']]) {
    for (const approval of [undefined, 'never']) {
      const b = await ready(t, { approval }), { p, question } = await asked(b, text);
      assert.ok(question, text);
      assert.deepEqual(b.did, [], text);
      b.agent.answer(false);
      await p;
      await sleep(80);
      assert.deepEqual(b.did, [], `no: ${text}`);
      const again = await asked(b, text);
      b.agent.answer(true);
      await again.p;
      assert.deepEqual(b.did, [], 'there is a moment for a stop');
      await sleep(80);
      assert.deepEqual(b.did, [kind], text);
    }
  }
});

test('a stop after the yes still counts', async (t) => {
  const b = await ready(t), { p } = await asked(b, 'shut down the computer');
  b.agent.answer(true);
  await p;
  await b.talk.submit('stop');
  await sleep(90);
  assert.deepEqual(b.did, []);
});

test('dark mode, and back', async (t) => {
  const b = await ready(t);
  for (const text of ['turn on dark mode', 'switch to light mode', 'turn dark mode off']) await b.tell(text);
  assert.deepEqual(b.did, ['dark', 'light', 'light']);
  assert.equal(b.lines.at(-1), 'Light mode is on.');
});

test('his own voice: off, on, louder, and honest about what he cannot do', async (t) => {
  const b = await ready(t);
  await b.tell('mute yourself');
  assert.equal(b.set.voice, 'off');
  await b.tell('you can talk again');
  assert.equal(b.set.voice, 'natural');
  await b.tell('speak up');
  assert.deepEqual(b.did, ['volume 55']);
  await b.tell('talk slower please');
  assert.match(b.lines.at(-1), /can’t change how fast/);
});

test('what only sounds like it is not for him', () => {
  let match;
  const { darkness } = require('../src/main/parts/pc')({ agent: {}, settings: {}, talk: { use: (s) => (match = s.match) } });
  for (const text of ["don't shut down the computer", 'why does my laptop restart by itself', 'the kids won’t go to sleep', 'restart the numbering in this list', 'speak to me about the French revolution', 'if I shut down the computer will I lose this', 'he told me to shut the computer down', 'is dark mode better for your eyes', 'turn off dark mode in Word', 'shut down the argument in paragraph two', 'turn off the lights', 'speak louder is what the teacher said']) assert.equal(match(text), null, text);
  assert.equal(darkness('make this darker'), null);
});

test('that he has heard it shows before it is acted on, and goes again when nothing comes of it', async (t) => {
  const { Transcriber } = require('../src/main/openai');
  const b = rig(t);
  await b.talk.start();
  b.input.windows = [{ id: 1, title: 'News - Google Chrome', exe: 'chrome', front: true }];
  ears(b.talk, Transcriber);
  const seen = [];
  b.talk.on('state', (s) => seen.push([s.detail, Date.now()]));
  b.log.length = 0;
  const marks = await utter(b.talk, 'Close this window.', { lag: 60, official: 400 });
  await sleep(700);
  const sign = seen.find(([d]) => d === 'One moment');
  assert.ok(sign && sign[1] - marks.last < 600, JSON.stringify(seen));
  assert.equal(b.talk.state, 'ready');
  b.talk.onCaught('Close this window.');
  assert.equal(b.talk.state, 'thinking');
  b.talk.stt.emit('final', '', {});
  await sleep(5);
  assert.equal(b.talk.state, 'ready');
});

test('a reason behind a request is left out of it, and one that says which is not', () => {
  const { readings } = require('../src/main/plainer');
  for (const [said, meant] of [["turn it down the kids are asleep", 'turn it down'], ["lock my computer I'm going for tea", 'lock my computer'], ["turn the volume right down the baby's asleep", 'turn the volume down'], ['have I got any mail', 'any new emails'], ['did the school email me', 'any emails from school'], ['close youtube', 'close the youtube tab'], ['turn the music off', 'pause the music']]) assert.ok(readings(said, {}).includes(meant), `${said}: ${readings(said, {})}`);
  for (const said of ["close the window it's freezing", 'did tom like my email', 'delete the one the kids are in', "write that I'm on the phone"]) assert.deepEqual(readings(said, {}), [], said);
});
