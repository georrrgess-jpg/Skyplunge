'use strict';
// The real agent and session on a pretend computer, with a scripted model.
require('./own-home'); // before anything of Bob's asks where the user's files are
// Whatever a test forgets to replace stays on this machine: nobody answers at this address. The real address must never be the default here.
process.env.BOB_API_BASE ||= 'http://127.0.0.1:9';
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { Agent } = require('../src/main/agent');
const { Session } = require('../src/main/session');
const { Voice } = require('../src/main/voice');
const { Chat } = require('../src/main/chat');
const { Clip } = require('../src/main/clip');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function rig(t, { approval = 'risky', budget = 1 } = {}) {
  const values = { approval, budget, instructions: '', mouse: 'fast', inkSize: 21 };
  const log = [], requests = [], script = [], pasted = [], opened = [];
  const board = {
    held: {},
    read: async () => [{ types: Object.keys(board.held), getType: async (type) => new Blob([board.held[type]], { type }) }],
    readText: async () => { const v = board.held['text/plain'] ?? ''; return typeof v === 'string' ? v : v.text(); },
    write: async ([item]) => void (board.held = item.parts),
    writeText: async (text) => void (board.held = { 'text/plain': text }),
    clear: () => (board.held = {}),
  };
  const clip = new Clip({ clipboard: board, ClipboardItem: class { constructor(parts) { this.parts = parts; } } });
  const files = { found: [], find: async () => files.found, open: async (f) => opened.push(f) };
  const input = Object.assign(new EventEmitter(), {
    idle: 1e6, title: 'App', combo: async (k) => {
      const keys = k.join('+');
      log.push(`key ${keys}`);
      if (keys === 'ctrl+v') pasted.push(Object.fromEntries(await Promise.all(Object.entries(board.held).map(async ([t, v]) => [t, typeof v === 'string' ? v : await v.text()]))));
      if (keys === 'ctrl+c' && input.selected) board.held = { 'text/plain': input.selected };
      input.onKey?.(keys);
    },
    click: async (x) => {
      log.push(`click ${x}`);
      const front = input.windows.find((w) => w.front);
      const tab = front && (await uia.tabs(front.id)).find?.((s) => s.x === x);
      if (tab && !input.deaf) front.title = `${tab.name} - Google Chrome`;
    }, foregroundExe: () => input.windows.find((w) => w.front)?.exe || '', type: async (s) => log.push(`type ${s}`),
    taps: async (key, n) => { for (let i = 0; i < n; i++) await input.combo([key]); },
    glide: async () => {}, scroll: async () => log.push('scroll'), releaseAll() {}, startWatching() {}, stopWatching() {},
    windows: [], listWindows: () => input.windows, front: () => input.windows.find((w) => w.front), refuse: false, foreground: () => input.windows.find((w) => w.front)?.id,
    focusOwn: (w) => w.focus?.(),
    focusWindow: (id) => {
      log.push(`focus ${id}`);
      if (!input.refuse) input.windows = input.windows.map((w) => ({ ...w, front: w.id === id }));
    }, windowInfo: () => ({ y: 0, scale: 1 }), area: (id) => (input.windows.some((w) => w.id === id) ? input.windows.find((w) => w.id === id).area || { x: 0, y: 0, w: 1000, h: 500 } : null), closeWindow: (id) => (log.push(`close ${id}`), (input.windows = input.windows.filter((w) => w.id !== id))), foregroundTitle: () => input.windows.find((w) => w.front && w.exe === 'chrome')?.title || input.title, userIdleFor: () => input.idle,
  });
  const socket = {
    generation: 1, ready: async () => {},
    create(body, { onDelta, signal, aside }) {
      if (aside) return speak(body, onDelta, signal);
      requests.push(body);
      const reply = script.shift() ?? { text: 'done ok\n' };
      return new Promise((resolve, reject) => {
        const answer = setTimeout(() => resolve({ id: `r${requests.length}`, usage: { input_tokens: reply.tokens || 10, output_tokens: 1 }, output: [{ type: 'custom_tool_call', call_id: `c${requests.length}` }] }), reply.ms || 5);
        signal.addEventListener('abort', () => {
          clearTimeout(answer);
          reject(Object.assign(new Error('aborted'), { code: 'aborted' }));
        });
        onDelta('tool', reply.text);
      });
    },
  };
  // The quick lane: `chats` holds the answers, written out a few letters at a time.
  const chats = [], asides = [];
  const speak = async (body, onDelta, signal) => {
    asides.push(body);
    const text = chats.shift() ?? 'Sure.';
    if (text instanceof Error) throw text;
    // At most sixty pieces: a timer on Windows takes at least 16 ms.
    for (const part of text.match(new RegExp(`[^]{1,${Math.max(5, Math.ceil(text.length / 60))}}`, 'g'))) {
      await sleep(2);
      if (signal.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' });
      onDelta('text', part);
    }
    return { usage: { input_tokens: 10, output_tokens: 1 }, output: [{ type: 'message', content: [{ text }] }] };
  };
  const views = []; // what the screen looks like, one letter per picture; the last one stays
  const screen = { grab: async () => ({ w: 1000, h: 500, screens: 1, index: 1, dataUrl: 'data:', look: views.length ? new Uint8Array(400).fill((views.length > 1 ? views.shift() : views[0]).charCodeAt(0)) : undefined }), settle: ({ max }) => sleep(max > 5000 ? max : 5), toPhysical: (_s, x, y) => ({ x, y }), followCursor() {}, ensure: async () => {}, release() {}, crop: async () => 'data:' };
  const settings = { get: (k) => values[k], pace: () => ({ effort: 'none', tier: 'fast' }), key: () => 'k' };
  // Cheapest for today, as in settings.js, without a file.
  settings.today = () => (settings.sessionSaver ? 'cheapest' : '');
  settings.forToday = (level) => { settings.sessionSaver = level === 'cheapest'; };
  const uia = { name: '', nameAt: async () => uia.name, focusedName: async () => uia.name, focusedIsPassword: async () => false, editable: true, focusedIsEditable: async () => uia.editable, strip: [], tabs: async (id) => (Array.isArray(uia.strip) ? uia.strip : uia.strip[id]), words: '', text: async () => uia.words, asked: [], sees: async (_w, names) => names.some((n) => uia.words.includes(n)), focus: { name: 'cell', type: 1 }, focused: async () => uia.focus, buttons: {}, find: async (_w, names) => { const n = names.find((x) => uia.buttons[x]); return n ? { name: n, wanted: n, ...uia.buttons[n] } : null; } };
  const voice = new Voice({ getKey: () => 'k', mode: () => 'windows', dir: '/nowhere' });
  voice.speak = (line, playing = true) => (voice.noteSaid(line, 2000), voice.heardPlaying(playing));
  const apps = { list: [], find: (n) => (/^(chrome|spotify)$/i.test(n) ? { name: n } : null), launch: async (a) => log.push(`launch ${a.name}`) };
  const composer = { on: false, focused: () => composer.on, close: () => (composer.on = false) };
  const browsers = { launch: async (name, url = '') => {
    log.push(`browser ${name || 'usual'} ${url}`.trim());
    if (!input.windows?.some((w) => w.exe === 'chrome')) input.windows = [{ id: 1, title: 'New Tab - Google Chrome', exe: 'chrome', front: true }];
    return { exe: 'chrome' };
  } };
  const agent = new Agent({ clip, files, openFolder: async (f) => log.push(`folder ${f}`), browsers, socket, input, screen, uia, settings, composer, apps, openUrl: async (u) => log.push(`url ${u}`), saveScreenshot: async () => (log.push('shot'), 'x') });
  const chat = new Chat({ socket, settings, history: () => agent.history, place: () => ({ city: 'Ottawa' }) });
  const weather = { find: async () => { throw new Error('no network here'); }, prepare: (q) => log.push(`prepare ${q.place}`), answer: async (q) => { log.push(`weather ${q.place || 'home'} ${q.when}`); return { answer: 'It’s 20 degrees.', card: { type: 'weather' } }; } };
  const talk = new Session({ chat, weather, agent, socket, screen, input, settings, uia, voice, apps, saveScreenshot: agent.saveScreenshot });
  Object.assign(talk.stt, { start: async () => {}, commit() {}, discard() {} });
  const questions = [], captions = [], maybes = [], spoken = [], plans = [];
  talk.on('speak', (s) => spoken.push(s.text));
  talk.on('plan', (p) => plans.push(p));
  talk.on('approval', (a) => a && questions.push(a));
  talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && (c.maybe && c.acts ? maybes : captions).push(c.text));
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
  const lastText = () => JSON.stringify(requests.at(-1).input.filter((i) => i.role !== 'developer')); // without the instructions
  /** How hard each request really thinks: set at the start of a conversation, changed by an item of its own. */
  const efforts = () => {
    let now;
    return requests.map((q) => {
      if (!q.previous_response_id || now === undefined) now = q.reasoning.effort;
      return (now = q.input.find((i) => i.type === 'configuration_update')?.reasoning.effort || now);
    });
  };
  t.after(() => talk.end());
  return { board, pasted, files, opened, screen, agent, talk, input, voice, uia, apps, composer, script, requests, log, questions, captions, maybes, spoken, plans, chats, asides, views, weather, idle, answered, say, lastText, efforts };
}

module.exports = { rig, sleep };
