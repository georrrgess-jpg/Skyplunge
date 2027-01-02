'use strict';
// The real part of the live typing with a stand-in for the desktop: a program to write in (pen-paper.js), monitors,
// and a window for the panel that only notes what is sent to it. For the tests of the part, the panel and its page.
require('./own-home');
const EventEmitter = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { paper } = require('./pen-paper');
const { DEFAULTS } = require('../src/main/settings');
const install = require('../src/main/parts/live-typing');

const MONITOR = { id: 1, scaleFactor: 1, bounds: { x: 0, y: 0, width: 1600, height: 900 }, workArea: { x: 0, y: 0, width: 1600, height: 860 } };
const SECOND = { id: 2, scaleFactor: 1, bounds: { x: 1600, y: 0, width: 1280, height: 1024 }, workArea: { x: 1600, y: 0, width: 1280, height: 984 } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000, what = String(fn)) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) {
    const v = await fn();
    if (v) return v;
  }
  throw new Error(`It never came to this: ${what}`);
}

/** @param o { doc: options of the paper, settings, displays, windows, caret: { x, y, w, h }, writer, folder, bridge: gets { channel, data } for the page } */
function rig(o = {}) {
  const doc = paper(o.doc), { input } = doc, values = { ...DEFAULTS, liveStyle: 'demo', ...o.settings }, heard = {}, quits = [], settingsHeard = [], pages = {}, captions = [];
  const desk = { displays: o.displays || [MONITOR], pointer: { x: 5, y: 5 }, windows: o.windows || [{ id: 7, exe: 'winword', title: 'Letter.docx - Word', x: 80, y: 20, w: 900, h: 800 }, { id: 8, exe: 'excel', title: 'Numbers.xlsx - Excel', x: 60, y: 60, w: 700, h: 500 }], caret: o.caret === undefined ? null : o.caret, cost: 0 };
  Object.assign(input, {
    listWindows: () => desk.windows.map((w) => ({ ...w, front: w.id === input.window })), foregroundTitle: () => desk.windows.find((w) => w.id === input.window)?.title || 'Bob',
    programOf: (id) => (String(id) === '99' ? { pid: process.pid } : { pid: 1 }), windowAt: () => desk.under || 7, startWatching() {}, stopWatching() {}, bobMovedLast: false,
    focusOwn: (win) => ((win.focused = true), (input.window = 99)),
  });
  const agent = Object.assign(new EventEmitter(), {
    front: () => desk.windows.find((w) => w.id === input.window) || null, appInFront: () => ({ 7: doc.app || 'word', 8: 'excel' })[input.window] || '', insert: ({ text }) => doc.insert(text), running: false,
  });
  const talk = Object.assign(new EventEmitter(), {
    active: true, busy: 0, state: 'ready', stopped: new AbortController(), skills: [], use: (s) => talk.skills.push(s), setState(state, label) { talk.state = state; talk.label = label; }, addCost: (usd) => (desk.cost += usd),
    stopEverything() { talk.stopped.abort(); talk.stopped = new AbortController(); talk.emit('stopped'); },
  });
  talk.on('caption', (c) => captions.push(c));
  const settings = { values, get: (k) => values[k], view: () => ({ ...values, hasKey: true }), set: (patch) => Object.assign(values, patch) };
  const wins = [], screen = {
    getAllDisplays: () => desk.displays, getCursorScreenPoint: () => desk.pointer,
    getDisplayNearestPoint: (p) => desk.displays.reduce((a, d) => {
      const off = ({ bounds: b }) => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.width + 1), Math.max(b.y - p.y, 0, p.y - b.y - b.height + 1));
      return off(d) < off(a) ? d : a;
    }),
  };
  const makeWindow = (page, options) => {
    const win = Object.assign(new EventEmitter(), {
      page, options, sent: [], visible: false, focusable: options.focusable, bounds: { x: options.x || 0, y: options.y || 0, width: options.width, height: options.height }, webContents: {},
      isDestroyed: () => false, isFocused: () => !!win.focused, setAlwaysOnTop() {}, setContentProtection: (on) => (win.hidden = on), setIgnoreMouseEvents: (on) => (win.through = on), moveTop() {},
      setBounds: (b) => (win.bounds = b), getBounds: () => win.bounds, showInactive: () => (win.visible = true), hide: () => (win.visible = false), setFocusable: (on) => ((win.focusable = on), on || (win.focused = false)),
    });
    wins.push(win);
    if (!o.bridge) setImmediate(() => page === 'pen-panel' && says('ready'));
    return win;
  };
  const says = (channel, data) => heard[`pen:${channel}`]?.(data);
  const uia = {
    before: (text, more) => doc.before(text, more), selection: () => doc.selection(), behind: (n) => doc.behind(n), again: (text) => doc.again(text), text: async () => (doc.blind ? null : doc.text),
    focused: async () => ({ type: 50004, runtime: '1.2' }), focusedIsPassword: async () => !!doc.secret, writing: async () => (desk.caret ? { caret: desk.caret } : null),
  };
  const folder = o.folder || fs.mkdtempSync(path.join(os.tmpdir(), 'pen-'));
  const ctx = {
    agent, input, settings, talk, uia, screen, app: { getPath: () => folder }, eyes: { current: () => desk.displays[0] }, FLOATING: { focusable: false }, makeWindow, large: () => o.large || 1, toDip: (p) => ({ ...p }),
    send: (win, channel, data) => (o.bridge ? o.bridge(channel, data) : win.sent.push({ channel, data })), listen: (win, channel, fn) => (heard[channel] = fn), onSettings: (fn) => settingsHeard.push(fn), onQuit: (fn) => quits.push(fn),
    broadcast: () => settingsHeard.forEach((fn) => fn(settings.view())), reach: { all: [], add: (one) => ctx.reach.all.push(one) }, home: { page: (name, handlers) => (pages[name] = handlers) },
    parts: { text: { inside: { writer: o.writer } }, placing: { everything: () => [], about: (key) => (desk.about = key) } },
  };
  const part = install(ctx), by = [...talk.skills].filter((s) => s.order > 2).sort((a, b) => a.order - b.order);
  const skill = { match: (text, more) => by.reduce((found, s) => found || s.match(text, more), null) };
  /** Says something to him. @returns what he answers, or null when it is not for the typing */
  const said = async (text, more = {}) => {
    const found = skill.match(text, more);
    if (!found) return null;
    const did = await found.run();
    return did && typeof did === 'object' ? did.answer : did;
  };
  const last = (channel) => wins[0]?.sent.filter((s) => s.channel === `pen:${channel}`).at(-1)?.data;
  return { doc, desk, input, agent, talk, settings, values, wins, says, uia, ctx, part, pen: part.pen, panel: part.panel, skill, said, last, pages, captions, folder, heard, quit: () => quits.forEach((fn) => fn()), end: () => (talk.stopEverything(), part.panel.close(), doc.end(), clearInterval(part.panel.timer)) };
}

module.exports = { rig, until, sleep, MONITOR, SECOND };
