'use strict';
// A PC with one field in it, for the tests of the proofreader and the templates: what UI Automation would say about the field,
// keys that change its text, Bob's windows, his vault. It answers as uia.js does, so both controllers run as they are.
require('./own-home');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { context } = require('../src/main/writing/context');

function pc(t, { exe = 'outlook.exe', title = 'Offer - Message', name = 'Message body', type = 50030, text = '', key = 'a-key', outline = [], values = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-write-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const talk = Object.assign(new EventEmitter().setMaxListeners(40), { skills: [], use(s) { this.skills.push(s); }, addCost: (usd) => r.cost.push(usd) });
  const home = Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isFocused: () => true, setContentProtection() {}, webContents: new EventEmitter() });
  const r = { dir, text, caret: text.length, stamp: 1, clock: 1e6, reads: 0, spots: true, wins: [], events: {}, sent: [], bound: new Map(), combos: [], pages: {}, opened: [], said: [], cost: [], shut: [], values: { ...values }, mouse: { x: 5000, y: 5000 }, exe, title, field: { name, type }, outline, clip: { text: 'something of theirs' } };
  const begin = () => { let i = r.text.slice(0, r.caret).search(/[^\n]*$/); return i; };
  const end = () => { const i = r.text.indexOf('\n', r.caret); return i < 0 ? r.text.length : i; };
  const around = () => ({ from: Math.max(0, begin() - 900), to: Math.min(r.text.length, end() + (r.text[end()] === '\n' ? 1 : 0)) });
  r.type = (s) => { r.stamp++; const [a, b] = r.selected || [r.caret, r.caret]; r.selected = null; r.text = r.text.slice(0, a) + s + r.text.slice(b); r.caret = a + s.length; };
  const hwnd = 77;
  const raw = r.raw = {
    foreground: () => r.front || hwnd, frontWindow: () => ({ id: r.front || hwnd, exe: r.exe, title: r.title }), pidOf: () => 30, titleOf: () => r.title, popupsOver: () => [], anyKeyDown: () => false,
    inputStamp: () => r.stamp, inputAge: () => 40, cursor: () => r.mouse, buttonDown: () => false, ownWindow: () => false,
  };
  const rects = (from, to) => [[100 + (from % 60) * 8, 100 + Math.floor(from / 60) * 20, Math.max(2, (to - from) * 8), 18]];
  Object.assign(r, { context: (ctx, o) => context(ctx, o) });
  const ctx = r.ctx = {
    isWin: true, ROOT: path.join(__dirname, '..'), app: { getPath: () => dir }, talk, agent: Object.assign(new EventEmitter(), { spent: 0, limit: 5 }), parts: {},
    settings: { key: () => key, get: (k) => r.values[k], set: (p) => Object.assign(r.values, p), view: () => ({}) },
    onSettings: (fn) => { r.settingsHeard = fn; }, broadcast: () => r.settingsHeard?.(), FLOATING: {},
    electron: {
      powerMonitor: new EventEmitter(),
      safeStorage: { isEncryptionAvailable: () => true, encryptString: (v) => Buffer.from(`x${Buffer.from(v).toString('base64')}`), decryptString: (b) => Buffer.from(b.toString().slice(1), 'base64').toString() },
      globalShortcut: { register(k, cb) { if (r.bound.has(k)) return false; r.bound.set(k, cb); return true; }, unregister: (k) => r.bound.delete(k) },
      shell: { openPath: async (p) => { r.opened.push(p); return ''; }, showItemInFolder: (p) => r.opened.push(p) },
    },
    input: {
      raw, foreground: () => raw.foreground(), focusOwn: (w) => { r.front = 900; r.focused = w; }, focusWindow: (id) => { r.front = Number(id) === hwnd ? null : id; return true; },
      complete: (h, words) => { r.type(words); return true; },
      async taps(k, n) { r.stamp++; if (k === 'backspace') { r.text = r.text.slice(0, r.caret - n) + r.text.slice(r.caret); r.caret -= n; } },
      async combo(keys) { r.combos.push(keys.join('+')); if (keys.join() === 'delete' && r.selected) r.type(''); if (keys.join('+') === 'ctrl+v') r.type(r.clip.text); },
      async click(x, y) { r.combos.push(`click ${x},${y}`); },
    },
    uia: {
      writing: async () => {
        r.reads++;
        const from = begin();
        return { ...r.field, id: '1.2', window: r.title, automationId: 'b', password: !!r.password, readonly: false, focused: true, known: true, text: r.text.slice(from, r.caret), after: r.text.slice(r.caret, end()), line: 1,
          caret: { x: 100, y: 100, w: 1, h: 18 }, box: { x: 90, y: 90, w: 600, h: 400 }, around: r.text.slice(around().from, around().to) };
      },
      async writingSpots(h, whole, places, { select } = {}) {
        const a = around();
        if (whole !== r.text.slice(a.from, a.to)) return null;
        if (select) { r.selected = [a.from + places[0][0], a.from + places[0][1]]; return { spots: [true] }; }
        return { box: { x: 90, y: 90, w: 600, h: 400 }, spots: places.map(([f, to]) => (r.spots ? rects(f, to) : null)) };
      },
      async writingWalk(h, words, { back }) {
        const now = back ? r.text.slice(r.caret - words.length, r.caret) : r.text.slice(r.caret, r.caret + words.length);
        if (now !== words) return false;
        r.caret += back ? -words.length : words.length;
        return true;
      },
      outline: async () => ({ items: r.outline }), focused: async () => ({ type: r.field.type, password: !!r.password }), focusedIsPassword: async () => !!r.password,
      before: async (s) => r.text.slice(0, r.caret).endsWith(s),
    },
    home: { page: (n, api) => { r.pages[n] = api; }, tell() {}, window: () => home, open: (n) => r.opened.push(n) },
    makeWindow(page, o) {
      const w = Object.assign(new EventEmitter(), { page, title: o.title, webContents: new EventEmitter(), isDestroyed() { return !!this.gone; }, setBounds(b) { this.at = b; }, getBounds() { return this.at; }, setIgnoreMouseEvents(v) { this.through = v; }, setContentProtection() {}, setAlwaysOnTop() {}, setFocusable(v) { this.keys = v; },
        hide() { this.visible = false; }, showInactive() { this.visible = true; }, destroy() { this.gone = true; this.visible = false; this.emit('closed'); } });
      r.wins.push(w);
      setImmediate(() => { for (const c of ['signs:cardready', 'signs:linesready']) r.emit(w, c); });
      return w;
    },
    listen(get, channel, fn) { const x = [get, fn]; (r.events[channel] ||= []).push(x); return () => { r.events[channel] = r.events[channel].filter((y) => y !== x); }; },
    // The page says at once how large the card has become, as writing-card.js does.
    send(w, channel, data) { r.sent.push([channel, data]); w[channel] = data; if (channel === 'signs:card' && data && !data.again) setImmediate(() => r.emit(w, 'signs:cardsize', { id: data.id, width: 340, height: 120 })); },
    toDip: (p) => p, screen: { getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1400, height: 1000 } }) }, onQuit: (fn) => r.shut.push(fn),
  };
  r.emit = (w, channel, data) => { for (const [get, fn] of r.events[channel] || []) if (get() === w && !w.gone) fn(data); };
  r.win = (page, has) => r.wins.findLast((w) => !w.gone && w.page === page && (!has || w[has]));
  r.card = () => r.win('writing-card')?.['signs:card'] || null;
  r.press = (what, data) => { const w = r.win('writing-card'); r.emit(w, 'signs:carddo', { id: w['signs:card'].id, do: what, data }); };
  r.lines = () => r.win('writing-lines')?.['signs:lines']?.marks || [];
  talk.on('local-caption', (c) => r.said.push(c.text));
  r.ask = (s, info = { direct: 'typed' }) => { for (const k of [...talk.skills].sort((a, b) => a.order - b.order)) { const m = k.match(s, info); if (m) return m.run(); } };
  r.visit = (name) => { const id = r.pages[name].enter(); return (what, data) => r.pages[name][what]({ id, data }); };
  t.after(() => r.shut.forEach((fn) => fn()));
  return r;
}
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(fn, what = 'it', ms = 6000) { for (const end = Date.now() + ms; Date.now() < end; await wait(15)) { const v = await fn(); if (v) return v; } throw Error(`Waited in vain for ${what}`); }

module.exports = { pc, wait, until };
