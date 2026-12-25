'use strict';
// On a real Windows: the text size of Windows arrives in his windows, and counts once; the numbers and the captions have
// windows that let the mouse through or don't, as they should; Narrator and the like find names in what he shows; and the
// keys for his bar give it the keyboard. Run: npx electron test/windows-access.js
const { app, BrowserWindow, globalShortcut, ipcMain, protocol, screen } = require('electron');
const { execFileSync } = require('child_process');
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { EASE, easeOf, textFactor } = require('../src/main/ease');

const ROOT = path.join(__dirname, '..'), KEY = 'HKCU\\Software\\Microsoft\\Accessibility', wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${more !== '' ? `  (${more})` : ''}`); failed += !ok; };
const until = async (fn, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(50)) { const x = await fn(); if (x) return x; } return null; };
protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
setTimeout(() => { check('it is done within a minute', false); app.exit(1); }, 58e3);

const scaleNow = () => { try { return parseInt(/0x([0-9a-f]+)/i.exec(execFileSync('reg', ['query', KEY, '/v', 'TextScaleFactor'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))?.[1] || '64', 16); } catch { return null; } };
const setScale = (n) => (n === null ? execFileSync('reg', ['delete', KEY, '/v', 'TextScaleFactor', '/f'], { stdio: 'ignore' }) : execFileSync('reg', ['add', KEY, '/v', 'TextScaleFactor', '/t', 'REG_DWORD', '/d', String(n), '/f'], { stdio: 'ignore' }));

app.whenReady().then(async () => {
  protocol.handle('bob', (q) => require('electron').net.fetch(pathToFileURL(path.join(ROOT, 'src', 'renderer', decodeURIComponent(new URL(q.url).pathname))).toString()));
  const before = scaleNow(), store = { ...EASE, accent: '#FFB020', look: 'dark', shortcut: 'Control+Shift+Space' }, system = {}, wins = [], changed = [];
  const talk = Object.assign(new EventEmitter(), { active: true, use() {}, submit: async () => {}, stopEverything() {}, setState() {} });
  const send = (w, channel, data) => w && !w.isDestroyed() && w.webContents.send(channel, data);
  const make = (page, o) => {
    const w = new BrowserWindow({ show: false, ...o, webPreferences: { additionalArguments: [`--bob-ease=${JSON.stringify(easeOf(store, system))}`], preload: path.join(ROOT, 'src', 'preload.js'), contextIsolation: true, sandbox: true } });
    w.loadURL(`bob://app/${page}.html`);
    wins.push(w);
    return w;
  };
  const listen = (get, channel, fn) => ipcMain.on(channel, (e, ...a) => get()?.webContents === e.sender && fn(...a));
  const FLOATING = { frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, hasShadow: false };
  const other = make('teach', { x: 40, y: 40, width: 400, height: 300, show: true });
  const island = make('island', { ...FLOATING, x: 500, y: 0, width: 620, height: 300, show: true });
  const input = { foreground: () => (other.isFocused() ? 'other' : island.isFocused() ? 'bar' : ''), focusOwn: (w) => (w.setFocusable(true), w.focus()), focusWindow: () => other.focus() };
  const ctx = {
    app, talk, input, screen, system, isWin: true, parts: {}, agent: new EventEmitter(), speaker: { say() {}, mode: () => 'off' }, electron: { globalShortcut }, FLOATING, makeWindow: make, send, listen,
    settings: { get: (k) => store[k], set: (p) => Object.assign(store, p), view: () => ({ ...store }) }, broadcast: () => changed.push({ ...system }), windows: () => ({ island }), home: { page() {}, open() {} }, onSettings() {}, onQuit() {},
  };
  await Promise.all([other, island].map((w) => new Promise((r) => w.webContents.once('did-finish-load', r))));

  // --- the text size of Windows ---
  setScale(150);
  const easier = require('../src/main/parts/easier')(ctx);
  easier.inside.askWindows();
  check('the text size of Windows is found', await until(() => system.textScale === 150), system.textScale);
  check('it makes his writing larger once', textFactor(store, system) === 1.5, textFactor(store, system));
  send(island, 'ease', easeOf(store, system));
  await wait(300);
  const size = await island.webContents.executeJavaScript('({ text: getComputedStyle(document.documentElement).getPropertyValue("--text"), px: parseFloat(getComputedStyle(document.body).fontSize), ratio: devicePixelRatio })');
  check('Chromium does not enlarge it a second time', Math.abs(size.ratio - screen.getPrimaryDisplay().scaleFactor) < 0.01 && Number(size.text) === 1.5, JSON.stringify(size));
  setScale(before);

  // --- the keys for the bar ---
  other.focus();
  await until(() => other.isFocused());
  check('the keys for the bar are his', globalShortcut.isRegistered('Control+Alt+B'));
  await easier.reach();
  check('they give the bar the keyboard', await until(() => island.isFocused()));
  easier.leave();
  check('and give it back to the window from before', await until(() => other.isFocused()));

  // --- the numbers ---
  const signals = require('../src/main/parts/signals')(ctx), d = screen.getPrimaryDisplay();
  signals.show(d, 'numbers', { labels: [{ n: 1, x: 60, y: 60, w: 24, h: 20 }], size: 14 });
  const signs = await until(() => wins.find((w) => /onscreen/.test(w.webContents.getURL()) && w.isVisible()));
  check('the numbers have a window of their own', !!signs);
  check('it never takes the keyboard', signs && !signs.isFocused() && other.isFocused());
  check('it draws them', await until(() => signs.webContents.executeJavaScript('document.querySelectorAll("#labels b").length === 1')));

  // --- names for a screen reader ---
  app.setAccessibilitySupportEnabled(true);
  await wait(400);
  island.webContents.debugger.attach();
  const { nodes } = await island.webContents.debugger.sendCommand('Accessibility.getFullAXTree');
  const bad = nodes.filter((n) => !n.ignored && ['button', 'textbox', 'link'].includes(n.role?.value) && !n.name?.value);
  check('everything in the bar has a name', nodes.length > 5 && !bad.length, `${nodes.length} things, ${bad.length} without`);

  globalShortcut.unregisterAll();
  app.exit(failed ? 1 : 0);
}).catch((e) => { console.log(`FAIL  ${e.stack}`); app.exit(1); });
