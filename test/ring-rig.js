'use strict';
// parts/ring.js on a pretend PC: a pointer that can be moved, a key that can be held, things under the pointer, and a
// window that writes down what it is told.
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { DEFAULTS } = require('../src/main/settings');
const { rig } = require('./rig');

const sleep = (ms) => new Promise((go) => setTimeout(go, ms));

/** @param more { counts: how often it was used before, settings, thing: what is under the pointer, eyeMs, screens, parts, article, ask, key } */
function ring(t, more = {}) {
  const r = rig(t), dir = fs.mkdtempSync(path.join(home, 'ring-'));
  const values = { ...DEFAULTS, ringSets: {}, ...more.settings }, handlers = [], said = [], shown = [], pages = {}, quits = [], keys = new Map(), taken = new Set(), opened = [], copied = [], submitted = [], drafts = [], aloud = [], asked = [], deeds = [];
  if (more.counts) fs.writeFileSync(path.join(dir, 'ring.json'), JSON.stringify(more.counts));
  const pc = { x: 500, y: 400, down: false, thing: more.thing || { kind: 'empty' }, front: 77 };
  let count = 0;
  class Win extends EventEmitter {
    constructor() { super(); this.id = ++count; this.seen = false; this.gone = false; this.webContents = { id: this.id }; }
    isDestroyed() { return this.gone; }
    isVisible() { return this.seen; }
    showInactive() { this.seen = true; }
    show() { this.seen = true; }
    hide() { this.seen = false; }
    focus() { this.focused = true; }
    setBounds(b) { this.box = b; }
    getBounds() { return this.box; }
    close() { this.gone = true; this.emit('closed'); }
    setAlwaysOnTop() {} setContentProtection() {} setIgnoreMouseEvents(v) { this.through = v; } moveTop() {} blur() {} setFocusable() {} setOpacity() {} getNativeWindowHandle() { return Buffer.alloc(8); }
  }
  const heard = new Map(), view = () => ({ ...values, accent: '#FFB020', look: 'dark' });
  const settings = { get: (k) => values[k], set: (p) => { Object.assign(values, p); for (const fn of handlers) fn(view()); }, view, key: () => (more.key === undefined ? 'test' : more.key), pace: () => ({ effort: 'none' }) };
  const screen = { getDisplayNearestPoint: () => ({ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1 }), getAllDisplays: () => Array.from({ length: more.screens || 1 }, () => ({})), getCursorScreenPoint: () => ({ x: pc.x, y: pc.y }) };
  r.talk.submit = async (text, how) => void submitted.push([text, how]);
  const ctx = {
    app: { getPath: (n) => (n === 'userData' ? dir : path.join(dir, n)), getLocaleCountryCode: () => 'US', getSystemLocale: () => 'en-US', getPreferredSystemLanguages: () => ['en-US'], getName: () => 'Bob', getVersion: () => '0.0.0' },
    talk: r.talk, agent: r.agent, settings, input: r.input, uia: r.uia, screen, FLOATING: {}, isWin: false, eyes: { locked: false, asleep: false },
    makeWindow: () => (ctx.win = new Win()), listen: (win, channel, fn) => heard.set(channel, fn),
    send: (win, channel, data) => void shown.push([channel.replace('ring:', ''), data]),
    speaker: { mode: () => 'windows', say: (text) => void aloud.push(text) }, home: { page: (name, fns) => (pages[name] = fns), show() {} },
    clip: { leave: async (text, html) => void copied.push(text, ...(html ? [html] : [])) }, onSettings: (fn) => handlers.push(fn), onQuit: (fn) => quits.push(fn),
    openLink: (url) => void opened.push(url), write: (text) => void drafts.push(text), shell: { openPath: async (f) => (opened.push(f), ''), showItemInFolder: (f) => void opened.push(f) },
    electron: { globalShortcut: { register: (k, fn) => (taken.has(k) ? false : (keys.set(k, fn), true)), unregister: (k) => keys.delete(k) } },
    parts: {}, broadcast() {},
    ringTest: {
      warm: more.warm ?? 1e9, cursor: () => ({ x: pc.x, y: pc.y }), held: () => pc.down, explorer: async () => more.explorer || [],
      eye: { window: () => ({ id: 5, title: 'Notes', exe: 'notes', x: 0, y: 0, w: 900, h: 700 }), see: async () => (await sleep(more.eyeMs ?? 5), structuredClone(pc.thing)) },
      ask: async (c, say, payload) => (asked.push([say, payload]), more.ask ?? 'The answer.'), article: async () => more.article ?? '', ...more.test,
    },
  };
  ctx.parts['right-click'] = { status: () => ({ on: values.askMenu, where: 'more', says: 'On this PC it stands under “Show more options”.' }), settled: async () => {}, settle: async () => {}, cost: (i, o) => (i * 0.2 + o * 1.2) / 1e6, awake: async () => true, askAbout: async (x) => (asked.push(x), { answer: 'It is a lighthouse.' }), deeds: { run: async (id, files) => void deeds.push([id, files]) } };
  Object.assign(ctx.parts, more.parts);
  const api = require('../src/main/parts/ring')(ctx);
  t.after(() => quits.forEach((fn) => fn()));
  const b = {
    api, ctx, pc, values, pages, keys, taken, shown, opened, copied, submitted, drafts, aloud, asked, deeds, dir, talk: r.talk, r, said, set: settings.set,
    page: (channel, data) => heard.get(channel)(data),
    last: (name) => shown.filter(([n]) => n === name).at(-1)?.[1],
    /** Holds the key, moves the pointer and lets go. */
    async flick(dx, dy, { hold = 90, how = 'key' } = {}) {
      pc.down = true;
      const ok = api.press(how);
      await sleep(hold / 2);
      pc.x += dx; pc.y += dy;
      await sleep(hold / 2);
      pc.down = false;
      await sleep(60);
      return ok;
    },
    async ready() { api.warm(); heard.get('ring:ready')(); },
    sleep,
  };
  return b;
}

module.exports = { ring, sleep };
