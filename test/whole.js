'use strict';
// Bob with all his parts on a pretend computer: the real agent, session, jobs,
// task list and books, with stand-ins for the windows and a scripted model.
process.env.TZ = 'America/Toronto';
process.env.BOB_TEST = 'whole'; // no waiting for the start of Bob
const Module = require('node:module');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');

const power = Object.assign(new EventEmitter().setMaxListeners(0), { getSystemIdleTime: () => 0 }); // all the Bobs of a test listen to it
const load = Module._load;
Module._load = function (name, ...rest) {
  return name === 'electron' ? { Notification: { isSupported: () => false }, powerMonitor: power, ipcMain: new EventEmitter() } : load.call(this, name, ...rest);
};
const part = require('../src/main/parts/tasks');
const widgetsPart = require('../src/main/parts/widgets');
Module._load = load;
const spending = require('../src/main/parts/spending');
const canvas = require('../src/main/parts/canvas');
const art = require('../src/main/parts/art');
const music = require('../src/main/parts/music');

const { Player } = require('../src/main/music/player');
const big = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };

/** @returns the rig with the parts of the task list, `api`, `books`, page(channel, data) as if the panel had sent it, and what was `sent` to the windows */
async function whole(t, options) {
  const r = rig(t, options);
  const dir = options?.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'bob-tasks-')); // `dir`: the folder of an earlier Bob, who was closed
  const heard = new Map(), sent = [], quit = [], made = [], settled = [];
  const win = new Proxy({ isDestroyed: () => false, isVisible: () => true, getBounds: () => big.bounds, webContents: { focus() {}, on() {} } }, { get: (o, k) => (k in o ? o[k] : k === 'then' ? undefined : () => {}) });
  const settings = Object.assign(r.agent.settings, { view: () => ({ accent: 'blue' }), set() {}, try() {} });
  const island = { isFocusable: () => false }; // only told apart from the panel, and asked whether its text box is open
  const ctx = {
    app: { getPath: (n) => options?.folders?.[n] || dir, getVersion: () => require('../package.json').version, isPackaged: false }, ROOT: dir, FLOATING: {},
    screen: Object.assign(new EventEmitter(), { getAllDisplays: () => [big], getDisplayNearestPoint: () => big, getCursorScreenPoint: () => ({ x: 5, y: 900 }) }),
    eyes: { current: () => big, displays: () => [big], physicalBounds: (d) => d.bounds, turnTo: () => false, ensure: async () => {}, full: async () => Buffer.alloc(0) }, input: r.input, agent: r.agent, talk: r.talk, settings, speaker: { rest() {} },
    windows: () => ({ island }),
    makeWindow: (name) => {
      made.push(name);
      if (name === 'canvas') setImmediate(() => page('canvas:ready'));
      if (name === 'art-easel') setImmediate(() => page('canvas:easelready'));
      return win;
    },
    parts: {}, ClipboardItem: class {}, clipboard: { read: async () => [], readText: async () => '', write: async () => {}, writeText: async () => {} },
    clip: { isSecret: async () => false, keep() {}, leave: async () => {}, pasted() {}, lend: async () => {}, giveBack: async () => {} },
    send: (w, channel, data) => {
      sent.push({ to: w === island ? 'island' : 'panel', channel, data: structuredClone(data) });
      // The pages answer at once: the board with a picture, the easel that it cannot paint here.
      if (channel === 'canvas:export') setImmediate(() => page('canvas:made', { job: data.job, data: new Uint8Array([1]) }));
      if (options?.answers?.[channel]) setImmediate(() => options.answers[channel](data, page));
      if (channel === 'canvas:easel') setImmediate(() => page('canvas:easeldone', { job: data.job, error: 'only pretending' }));
    },
    listen: (_, channel, fn) => heard.set(channel, fn),
    home: { page: (n, handlers) => options?.pages?.set(n, handlers), tell() {}, open() {}, window: () => null, ask: async () => null },
    onSettings: (fn) => settled.push(fn), onQuit: (fn) => quit.push(fn),
  };
  const books = spending(ctx);
  const api = part(ctx);
  const board = (ctx.parts.canvas = canvas(ctx));
  const { studio } = art(ctx);
  ctx.parts.tasks = api;
  const widgets = (ctx.parts.widgets = widgetsPart(ctx));
  // A pretend player, see pretend-player.js; without one it is a PC where nothing can be asked about the music.
  const spotify = options?.spotify;
  if (!spotify) ctx.player = new Player({ make: null }); // on a real Windows as well
  if (spotify) Object.assign(ctx, { player: spotify.player, openLink: spotify.openLink, musicTimes: { look: 5, page: 60, begins: 500, launch: 800, find: 60, opens: 400, took: 100 } });
  if (spotify) Object.assign(r.uia, { links: spotify.uia.links, called: spotify.uia.called, act: spotify.uia.act });
  Object.assign(ctx, { uia: r.uia, apps: r.apps, shell: { openExternal: async (u) => void r.log.push(`url ${u}`) } });
  ctx.parts.music = music(ctx);
  if (spotify) {
    const { listWindows } = r.input;
    r.input.listWindows = () => [...listWindows(), ...spotify.windows()];
    r.input.windowInfo = () => ({ x: 0, y: 0, width: 1600, height: 1040, scale: 1 });
  }
  const off = () => quit.splice(0).forEach((fn) => fn());
  const lastToClose = require('./own-home').shareProfile(dir);
  t.after(async () => {
    api.close();
    board.close();
    page('canvas:gone'); // its clock stops
    off();
    await api.inside.list.writing;
    await ctx.parts.skills?.store?.writing;
    await ctx.parts.crew?.saving?.(); // a queued job may still be flushing the Workshop history
    await ctx.parts.web?.saving?.();
    await ctx.parts.long?.settled?.();
    if (!lastToClose()) return;
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); // the list may just be saving
    } catch {} // Windows sweeps its folder for temporary files itself
  });
  const page = (channel, data) => heard.get(channel.includes(':') ? channel : `tasks:${channel}`)(data);
  if (!options?.asleep) api.inside.panel.create(); // without a task it is made only when there is need of it
  if (!options?.asleep) page('ready');
  await sleep(5);
  sent.length = 0;
  const last = (channel) => sent.filter((s) => s.channel === channel).at(-1)?.data;
  return { ...r, ctx, settled, music: ctx.parts.music, api, books, board, studio, widgets, ...api.inside, page, sent, last, made, quit: off };
}

/** Notes who takes each sentence: the first of those that do something about it. @returns a function that gives the name and starts afresh */
function takers({ talk, agent, skill, board, studio, widgets, music }) {
  const seen = [];
  const tap = (o, method, name) => {
    const was = o[method].bind(o);
    o[method] = (...args) => {
      const said = typeof name === 'function' ? name(...args) : name;
      if (said) seen.push(said);
      return was(...args);
    };
  };
  tap(talk, 'stopEverything', 'stop');
  tap(agent, 'answer', 'approval');
  tap(widgets.inside.skill, 'act', 'widgets');
  tap(skill, 'act', (r) => (['dismiss', 'snooze', 'skip', 'now', 'putOff'].includes(r.act) ? 'ringing' : 'tasks'));
  const { jobs } = talk;
  tap(jobs, 'enqueue', 'in line');
  tap(jobs, 'aside', 'alongside');
  tap(talk.during, 'opens', 'between'); // a program, between two steps of the job
  tap(talk.answers, 'put', 'alongside'); // a question that is answered beside the job
  tap(jobs, 'status', 'jobs');
  tap(talk.during, 'ask', 'weighed'); // a small request finds out what it is
  tap(agent.routines, 'forget', 'jobs');
  tap(agent, 'follow', 'again');
  for (const does of ['close', 'copy', 'save', 'view', 'look', 'lend']) tap(board, does, 'board');
  tap(studio, 'told', 'art');
  const { match } = music.skill;
  music.skill.match = (...args) => {
    const found = match(...args);
    return found && { ...found, run: () => (seen.push('music'), found.run()) };
  };
  tap(talk, 'perform', 'here');
  tap(talk, 'answer', 'question');
  tap(talk, 'sky', 'quick');
  tap(agent, 'send', 'agent');
  // What only says something: the books, or one of the quick answers.
  tap(talk, 'say', (_, told) => (/Since you woke me|^Nothing so far/.test(told.answer) ? 'books' : 'quick'));
  return () => seen.splice(0)[0] || 'nobody';
}

module.exports = { whole, takers, sleep };
