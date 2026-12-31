'use strict';
// Bob's window in Chromium with the real parts of Documents behind it: real little files, real readers and writers, pretend
// dialogs of Windows and a pretend model. For the tests of the pages, and to look at them by hand.
const { home } = require('./own-home');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { faint, look, nameless, playwright, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');

const tool = playwright(), PARTS = ['changes', 'manuscript', 'comments', 'doctor', 'evidence', 'paperwork', 'pdf', 'documents'], ROOT = path.join(__dirname, '..');
/** @param options.also other parts whose pages are wanted  @param options.once answers for the model  @param options.key whether there is a key */
async function open(t, { page = 'documents', width = 1180, height = 860, theme = 'dark', key = true, dir = fs.mkdtempSync(path.join(home, 'docs-ui-')), once, parts = {}, also = [], ctx: more = {} } = {}) {
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width, height } }), errors = [], calls = [], said = [], pages = {}, state = { picked: [], target: '', sent: [], opened: [] };
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection() {}, show() {}, focus() {}, getNativeWindowHandle: () => Buffer.alloc(8) });
  const talk = Object.assign(new EventEmitter(), { use() {}, addCost() {}, say: (s) => said.push(s) });
  const ctx = { parts: { ...parts }, app: { getPath: () => dir }, talk, onQuit() {},
    settings: { get: (k) => (k === 'documentsCloud' ? true : undefined), key: () => (key ? 'synthetic' : ''), keyGeneration: 1 },
    agent: { limit: 5, spent: 0, socket: { once: async (body, opts = {}) => { opts.beforeSend?.(); state.sent.push(body); return once(body); } }, thrift: { session: 5, pick: () => ({ model: 'gpt-6.1-terra', tier: 'standard', effort: 'low' }), cost: () => 0.002, add() {} } },
    home: { window: () => win, open: (name) => state.opened.push(name), page: (name, api) => { pages[name] = api; }, tell: (name, data) => p.evaluate((d) => window.tell?.(d), { page: name, data }).catch(() => {}) },
    electron: { dialog: { showOpenDialog: async () => (state.picked.length ? { canceled: false, filePaths: state.picked } : { canceled: true, filePaths: [] }), showSaveDialog: async () => (state.target ? { canceled: false, filePath: state.target } : { canceled: true }) },
      shell: { openPath: async () => '', showItemInFolder() {} },
      safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('#' + Buffer.from(s).toString('base64')), decryptString: (b) => Buffer.from(b.toString().slice(1), 'base64').toString() } },
    ...more };
  for (const name of [...PARTS, ...also]) ctx.parts[name] = require('../src/main/parts/' + name)(ctx) || {};
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bob.invalid' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(url.pathname)) { errors.push('Asked for ' + url.origin); return route.abort(); }
    const f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404 });
    // Until the list of pages has the door in it, it is put in here.
    if (url.pathname === '/home.js' && !/name: 'documents'/.test(fs.readFileSync(f, 'utf8'))) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f, 'utf8').replace("  { name: 'changes',", "  { name: 'documents', title: 'Documents', icon: 'page', words: '' },\n  { name: 'changes',") });
    return route.fulfill({ path: f });
  });
  await p.exposeFunction('askBob', async (req) => {
    if (req.page !== 'home') calls.push(req);
    if (req.page === 'home') return req.name === 'start' ? { page, pages: ['start', 'settings', ...PARTS, ...also], state: { state: 'ready' } } : {};
    if (!pages[req.page]) return { ok: true };
    try {
      if (!Object.hasOwn(pages[req.page], req.name)) throw Error('Unknown action ' + req.name);
      return { ok: true, value: structuredClone(await pages[req.page][req.name](req.data)) };
    } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript(({ settings, ease, dir }) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send() {}, paths: (files) => [...files].map((f) => dir + '/' + f.name),
      async invoke(name, req) {
        if (name === 'settings:get') return settings;
        if (name !== 'home:call') throw Error('Unexpected ' + name);
        if (req.page === 'home' && req.name === 'there') window.ready = true;
        return window.askBob(req);
      } };
  }, { settings: { ...require('../src/main/settings').DEFAULTS, look: theme, shortcutsWork: true }, ease: easeOf({}), dir: dir.replaceAll('\\', '/') });
  await p.goto('https://bob.invalid/home.html');
  await p.waitForFunction(() => window.ready).catch(() => { throw Error('The window did not open. ' + errors.join(' | ')); });
  const file = (name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, body); return f; };
  return { p, ctx, dir, state, errors, calls, said, pages, file, talk, win,
    /** Files put into the drop area of the page. */
    drop: (...files) => p.locator('.k-drop input[type=file]').first().setInputFiles(files),
    press: (name, options) => p.getByRole('button', { name, ...options }).first().click(),
    fine: () => assert.deepEqual(errors, []),
    shot: async (name) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(350); await p.screenshot({ path: name }); } };
}
/** What holds for every page and every size: names, sizes, nothing cut off or wider than its place, readable writing. */
async function clean(r, name, { least = 4.5 } = {}) {
  const { p } = r;
  await p.evaluate(() => document.fonts.ready);
  await settle(p);
  r.fine();
  assert.deepEqual((await nameless(p)).bad, [], name + ': without a name');
  assert.doesNotMatch(await p.locator('#page:not([data-shell])').innerText(), /\b(?:undefined|null|NaN|\[object)\b/, name);
  const seen = await p.evaluate(look);
  assert.ok(seen.wide <= 1, `${name}: ${seen.wide} px wider than the window`);
  // A mark in the middle of a sentence is as large as its words, as a link is.
  const inline = await p.evaluate(() => [...document.querySelectorAll('.dk-mark')].map((e) => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 50)));
  assert.deepEqual([seen.cut, seen.small.filter((s) => !inline.some((x) => s.startsWith(x)))], [[], []], name + ': cut off, or too small to press');
  r.reader ||= await p.context().browser().newPage();
  // Words that lie half under an open card are read when it is closed.
  const over = await p.evaluate(() => { const b = document.querySelector('.dk-bubble, .tp-bubble')?.getBoundingClientRect(); return b && { x: b.x, y: b.y, r: b.right, b: b.bottom }; });
  const read = seen.words.filter((w) => !over || (w.x >= over.x && w.x + w.w <= over.r && w.y >= over.y && w.y + w.h <= over.b) || w.x > over.r || w.x + w.w < over.x || w.y > over.b || w.y + w.h < over.y);
  assert.deepEqual(await faint(p, r.reader, read, least), [], name + ': hard to read');
  if (process.env.BOB_DOCUMENTS_SHOTS) await r.shot(path.join(process.env.BOB_DOCUMENTS_SHOTS, name.replace(/\W+/g, '-') + '.png'));
}
module.exports = { open, clean, tool, skip: tool ? false : 'Playwright is not installed' };
