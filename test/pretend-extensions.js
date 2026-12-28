'use strict';
// A pretend Chrome, Edge or Firefox with its extensions page and the window for choosing a folder, as Windows would
// tell of them, and a link that connects once the extension has been loaded. Used where setting up is tested.
const { CHROMIUM, FIREFOX } = require('../src/main/browser-link/host-setup');
const { older } = require('../src/main/browser-link/folder');

const NAMES = { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Mozilla Firefox' }, EXE = { chrome: 'chrome', edge: 'msedge', firefox: 'firefox' };
const FOLDER = { chrome: 'C:\\Users\\me\\AppData\\Roaming\\Bob\\browser-extension\\chromium', firefox: 'C:\\Users\\me\\AppData\\Roaming\\Bob\\browser-extension\\firefox\\manifest.json' };

/**
 * @param more how this one behaves: { developer, locked, loaded: '6.3.0', deaf: ['developer', 'load', 'choose'], shy: controls
 *        without ids, silent: it never connects, tabs }
 */
function pretend(browser = 'chrome', more = {}) {
  const pc = { log: [], idle: 0, page: false, running: true, developer: false, locked: false, loaded: '', on: true, picker: null, field: '', tabs: [], connected: false, registered: false, latest: '8.0.0', stale: false, copied: '', marks: [], spoken: [], other: false, ...more };
  const place = (n) => ({ x: 100 * n, y: 300, w: 80, h: 30 }), chromium = browser !== 'firefox', path = chromium ? FOLDER.chrome : FOLDER.firefox;
  const deaf = (what) => pc.deaf?.includes(what);
  const wake = () => { if (pc.loaded && pc.registered && !pc.silent) Object.assign(pc, { connected: true, running: true, stale: false, version: pc.loaded }); };
  const input = {
    listWindows: () => [
      ...(pc.picker ? [{ id: 9, title: 'Select the extension directory', exe: EXE[browser], front: !pc.other, className: '#32770' }] : []),
      ...(pc.running ? [{ id: 5, title: (pc.page ? 'Extensions' : 'New Tab') + ' - ' + NAMES[browser], exe: EXE[browser], front: !pc.picker && !pc.other, className: 'Chrome_WidgetWin_1' }] : []),
      { id: 2, title: 'Notes', exe: 'notepad', front: pc.other || !pc.running, className: 'Notepad' }],
    front: () => input.listWindows().find((w) => w.front), foreground: () => input.front()?.id, foregroundExe: () => input.front()?.exe,
    windowInfo: () => ({ x: 0, y: 0, width: 1200, height: 800, scale: 1 }), userIdleFor: () => pc.idle, windowAt: () => input.foreground(),
    combo: async (k) => {
      pc.log.push('keys ' + k.join('+'));
      if (k.join('+') === 'enter' && /extensions$/.test(pc.typed || '')) pc.page = !deaf('page');
    },
    type: async (s) => { pc.log.push('type ' + s); if (pc.picker) pc.field = s; else pc.typed = s; },
    click: async () => pc.log.push('click'),
  };
  const words = (name, at) => ({ name, type: 50020, ...place(at) });
  const id = (automationId) => (pc.shy ? {} : { automationId });
  const uia = {
    address: async () => ({ address: !pc.page ? 'https://example.com/a' : chromium ? browser + '://extensions/' : 'about:debugging#/runtime/this-firefox', hidden: false }),
    async outline(hwnd) {
      pc.looks = (pc.looks || 0) + 1;
      if (hwnd === 9) return { items: [{ name: 'Folder:', type: 50004, automationId: chromium ? '1152' : '1148', value: pc.field, ...place(1) }, { name: 'Select Folder', type: 50000, automationId: '1', ...place(2) }, { name: 'Cancel', type: 50000, automationId: '2', ...place(3) }], notes: [], headings: [], grey: [] };
      if (pc.unread) return null;
      const items = [], grey = [], notes = [];
      if (chromium) (pc.locked ? grey : items).push({ name: pc.shy ? 'Entwicklermodus' : 'Developer mode', type: 50000, on: pc.developer, ...id('devMode'), ...place(1) });
      if (!chromium) items.push({ name: 'Load Temporary Add-on…', type: 50000, ...place(2) });
      else if (pc.developer) items.push({ name: pc.shy ? 'Entpackte Erweiterung laden' : 'Load unpacked', type: 50000, ...id('loadUnpacked'), ...place(2) });
      if (pc.other3) { notes.push(words('Other', 3), words('1.2.3', 3)); items.push({ name: 'Reload', type: 50000, ...id('dev-reload-button'), ...place(3) }, { name: 'Remove', type: 50000, ...id('removeButton'), ...place(3) }); }
      if (pc.loaded) {
        notes.push(words('Bob for Browser', 7));
        if (pc.developer || !chromium) notes.push(words(pc.loaded, 7), words(chromium ? 'ID: ' + CHROMIUM : FIREFOX, 7));
        if (chromium) items.push({ name: 'On', type: 50000, on: pc.on, ...id('enableToggle'), ...place(8) }, { name: 'Remove', type: 50000, ...id('removeButton'), ...place(8), y: 320 });
        if (pc.developer || !chromium) items.push({ name: 'Reload', type: 50000, ...id('dev-reload-button'), ...place(8), y: 340 });
      }
      return { items, notes, headings: [], grey };
    },
    async pressIn(hwnd, it) {
      pc.log.push('press ' + (it.automationId || it.name));
      if (hwnd === 9 && it.automationId === '1') {
        pc.chosen = pc.field;
        pc.picker = null;
        if (pc.field === path && !deaf('choose')) (pc.loaded = pc.latest), (pc.on = true), wake();
      }
      if (it.automationId === 'devMode' && !deaf('developer')) pc.developer = !pc.developer;
      if ((it.automationId === 'loadUnpacked' || /^Load Temp/.test(it.name)) && !deaf('load')) pc.picker = true, (pc.field = '');
      if (it.name === 'Reload' && it.x === 800) (pc.loaded = pc.latest), wake();
      if (it.automationId === 'enableToggle') pc.on = true, wake();
      return { quiet: true, sure: true };
    },
    async setIn(_h, _it, text) {
      if (deaf('field')) return { needsMouse: true };
      pc.log.push('put ' + text);
      pc.field = pc.wrong ? 'C:\\elsewhere' : text;
      return { quiet: true };
    },
    focused: async () => ({ type: 50004, w: 10 }),
  };
  const agent = {
    input, uia, running: false, vet: async (what, signal) => { signal.throwIfAborted(); pc.log.push('may I: ' + what); if (pc.refuses?.test(what)) throw Object.assign(new Error('the user said no'), { refused: true }); },
    steady: () => () => { if (pc.takeover) throw Object.assign(new Error('user'), { name: 'Aborted' }); },
    bring: async () => {}, raise: async () => {}, cursor: async () => {}, front: () => input.front(),
    browsers: { launch: async (name, url) => { pc.log.push('launch ' + name + (url ? ' ' + url : '')); pc.running = true; if (url?.startsWith('about:debugging')) pc.page = !deaf('page'); return { exe: EXE[name] }; }, find: (name) => (name === browser ? { key: name, exe: EXE[name], file: '' } : null), usual: () => browser },
  };
  const host = {
    status: () => ({ supported: true, connected: pc.connected ? [browser] : [], configured: pc.registered ? [browser] : [], warning: '' }),
    detail: () => ({ link: pc.link || (pc.registered ? 'ours' : 'none'), program: true, trouble: '', running: pc.connected ? pc.version || '' : '', latest: pc.latest, reload: pc.connected ? older(pc.version, pc.latest) : pc.stale }),
    place: () => ({ name: NAMES[browser], page: chromium ? browser + '://extensions/' : 'about:debugging#/runtime/this-firefox', path }),
    setup: async (b) => { pc.log.push('register ' + b); if (pc.taken) return { ok: false, message: 'Another copy of Bob has this link.' }; pc.registered = true; return { ok: true, path }; },
    remove: async (b) => { pc.log.push('unregister ' + b); Object.assign(pc, { registered: false, connected: false }); return { ok: true }; },
    request: async (_b, { op }) => (op === 'tabs' ? pc.tabs : {}), close() {},
  };
  const light = { spot: (it, text, how) => pc.marks.push({ x: it?.x, text, ...how }), pause: () => pc.marks.push('pause'), off: () => pc.marks.push('off'), done: () => pc.marks.push('done'), end: (n) => pc.marks.push('end ' + n) };
  return Object.assign(pc, { browser, path, input, uia, agent, host, light, wake });
}

module.exports = { pretend, FOLDER };
