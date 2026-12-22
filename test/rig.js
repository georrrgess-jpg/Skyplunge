'use strict';
// The real agent and session on a pretend computer, with a scripted model.
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { Agent } = require('../src/main/agent');
const { Session } = require('../src/main/session');
const { Voice } = require('../src/main/voice');
const { Chat } = require('../src/main/chat');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(t, { approval = 'risky', budget = 1 } = {}) {
  const values = { approval, budget, instructions: '', mouse: 'fast', inkSize: 21 };
  const log = [], requests = [], script = [];
  const input = Object.assign(new EventEmitter(), {
    idle: 1e6, title: 'App', combo: async (k) => log.push(`key ${k.join('+')}`),
    click: async (x, y) => log.push(`click ${x}`), type: async (s) => log.push(`type ${s}`),
    glide: async () => {}, scroll: async () => log.push('scroll'), releaseAll() {}, startWatching() {}, stopWatching() {},
    windows: [], listWindows: () => input.windows, refuse: false, foreground: () => input.windows.find((w) => w.front)?.id,
    focusWindow: (id) => {
      log.push(`focus ${id}`);
      if (!input.refuse) input.windows = input.windows.map((w) => ({ ...w, front: w.id === id }));
    }, windowInfo: () => ({ y: 0, scale: 1 }), closeWindow: (id) => log.push(`close ${id}`), foregroundTitle: () => input.title, userIdleFor: () => input.idle,
  });
  const socket = {
    generation: 1, ready: async () => {},
    create(body, { onDelta, signal, aside }) {
      if (aside) return speak(body, onDelta, signal);
      requests.push(body);
      const reply = script.shift() ?? { text: 'done ok\n' };
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { code: 'aborted' })));
        onDelta('tool', reply.text);
        setTimeout(() => resolve({ id: `r${requests.length}`, usage: { input_tokens: reply.tokens || 10, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: `c${requests.length}` }] }), reply.ms || 5);
      });
    },
  };
  // The quick lane: `chats` holds the answers, written out a few letters at a time.
  const chats = [], asides = [];
  const speak = async (body, onDelta, signal) => {
    asides.push(body);
    const text = chats.shift() ?? 'Sure.';
    if (text instanceof Error) throw text;
    for (const part of text.match(/[^]{1,5}/g)) {
      await sleep(2);
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('text', part);
    }
    return { usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'message', content: [{ text }] }] };
  };
  const views = []; // what the screen looks like, one letter per picture; the last one stays
  const screen = { grab: async () => ({ w: 1000, h: 500, screens: 1, index: 1, dataUrl: 'data:', look: views.length ? new Uint8Array(400).fill((views.length > 1 ? views.shift() : views[0]).charCodeAt(0)) : undefined }), settle: ({ max }) => sleep(max > 5000 ? max : 5), toPhysical: (_s, x, y) => ({ x, y }), followCursor() {}, ensure: async () => {}, release() {}, crop: async () => 'data:' };
  const settings = { get: (k) => values[k], pace: () => ({ effort: 'none', tier: 'fast' }), key: () => 'k' };
  const uia = { name: '', nameAt: async () => uia.name, focusedName: async () => uia.name, focusedIsPassword: async () => false, editable: true, focusedIsEditable: async () => uia.editable, strip: [], tabs: async () => uia.strip, buttons: {}, find: async (_w, names) => { const n = names.find((x) => uia.buttons[x]); return n ? { name: n, wanted: n, ...uia.buttons[n] } : null; } };
  const voice = new Voice({ getKey: () => 'k', mode: () => 'windows', dir: '/nowhere' });
  voice.speak = (line, playing = true) => (voice.noteSaid(line, 2000), voice.heardPlaying(playing));
  const apps = { list: [], find: (n) => (/^(chrome|spotify)$/i.test(n) ? { name: n } : null), launch: async (a) => log.push(`launch ${a.name}`) };
  const composer = { on: false, focused: () => composer.on, close: () => (composer.on = false) };
  const browsers = { launch: async (name, url = '') => {
    log.push(`browser ${name || 'usual'} ${url}`.trim());
    if (!input.windows?.some((w) => w.exe === 'chrome')) input.windows = [{ id: 1, title: 'New Tab - Google Chrome', exe: 'chrome', front: true }];
    return { exe: 'chrome' };
  } };
  const agent = new Agent({ browsers, socket, input, screen, uia, settings, composer, apps, openUrl: async (u) => log.push(`url ${u}`), saveScreenshot: async () => (log.push('shot'), 'x') });
  const chat = new Chat({ socket, settings, history: () => agent.history, place: () => ({ city: 'Ottawa' }) });
  const weather = { prepare: (q) => log.push(`prepare ${q.place}`), answer: async (q) => { log.push(`weather ${q.place || 'home'} ${q.when}`); return { answer: 'It’s 20 degrees.', card: { type: 'weather' } }; } };
  const talk = new Session({ chat, weather, agent, socket, screen, input, settings, uia, voice, apps, saveScreenshot: agent.saveScreenshot });
  Object.assign(talk.stt, { start: async () => {}, commit() {}, discard() {} });
  const questions = [], captions = [], spoken = [], plans = [];
  talk.on('speak', (s) => spoken.push(s.text));
  talk.on('plan', (p) => plans.push(p));
  talk.on('approval', (a) => a && questions.push(a));
  talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && captions.push(c.text));
  const idle = async () => {
    for (let i = 0; i < 400 && agent.running; i++) await sleep(5);
    assert.ok(!agent.running, 'the job should have finished');
  };
  /** Waits for a quick answer to finish; timers are coarse on Windows. */
  const answered = async () => {
    await sleep(5);
    for (let i = 0; i < 400 && talk.busy > 0; i++) await sleep(5);
    await sleep(5);
  };
  const say = (text) => {
    talk.speechStart();
    talk.speechEnd(true);
    talk.onFinal(text);
  };
  const lastText = () => JSON.stringify(requests.at(-1).input);
  t.after(() => talk.end());
  return { agent, talk, input, voice, uia, composer, script, requests, log, questions, captions, spoken, plans, chats, asides, views, weather, idle, answered, say, lastText };
}

module.exports = { rig, sleep };
