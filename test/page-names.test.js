'use strict';
// Which names of Bob's window are pages, and which are only what the window asks for beside its pages (how his name is heard,
// what is broken, what was changed by voice, …). Nobody may be led to one of those: the window would come up empty.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeHome } = require('../src/main/home');

const src = path.join(__dirname, '..', 'src'), read = (...f) => fs.readFileSync(path.join(src, ...f), 'utf8');
const list = read('renderer', 'home.js').match(/const PAGES = \[\n(.*?)\n\];/s)[1];
const PAGES = [...list.matchAll(/\{ name: '([\w-]+)'([^\n]*)/g)].map(([, name, more]) => ({ name, panel: more.includes('panel: true'), house: more.includes('house: true'), to: /to: '(\w+)/.exec(more)?.[1] }));
const files = (dir) => fs.readdirSync(path.join(src, dir), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => read(dir, f));

test('what has no page of its own leads to the page it belongs to', async () => {
  let handler;
  const sent = [], wc = {}, win = { isDestroyed: () => false, webContents: wc, once() {}, isVisible: () => true, isMinimized: () => false, show() {}, focus() {} };
  const home = makeHome({ ipcMain: { handle: (_c, fn) => (handler = fn) }, makeWindow: () => win, send: (_w, ...what) => sent.push(what), screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }) }, ROOT: '/', isWin: true });
  const call = (page, name, data) => handler({ sender: wc }, { page, name, data });
  home.page('memory', { list: () => [1] });
  home.page('trouble', { report: () => 'all is well' }, { of: 'settings#s-voice' });
  assert.deepEqual([home.pages(), home.beside()], [['memory'], [['trouble', 'settings#s-voice']]]);
  home.open('trouble');
  assert.deepEqual(await call('home', 'start'), { page: 'settings#s-voice', pages: ['memory'] });
  assert.deepEqual(await call('trouble', 'report'), { ok: true, value: 'all is well' }, 'it still answers the window');
  assert.equal(await call('home', 'there'), 'settings#s-voice');
  home.open('trouble');
  assert.deepEqual(sent.at(-1), ['home:go', 'settings#s-voice']);
});

test('every name is one or the other, with the whole of Bob', async (t) => {
  const { everyone } = require('./all-parts');
  const pages = new Map(), { beside } = await everyone(t, { pages }), known = new Set(PAGES.map((p) => p.name));
  assert.ok(pages.size > 30 && beside.size >= 5, `${pages.size} and ${beside.size}`);
  const settings = read('renderer', 'settings.html');
  for (const name of pages.keys()) {
    const of = beside.get(name);
    if (!of) {
      assert.ok(known.has(name), `${name} is in the list of the window, or says to which page it belongs: home.page('${name}', { … }, { of })`);
      continue;
    }
    const [page, spot] = of.split('#');
    assert.ok(!known.has(name), `${name} is no page`);
    assert.ok(known.has(page) && !beside.has(page), `${name} leads to ${page}`);
    if (spot) assert.ok(settings.includes(`id="${spot}"`), `${name} leads to ${spot}`);
  }
  const mounts = (name) => assert.match(read('renderer', 'home', `${name}.js`), /export (?:async )?function mount\b|export \{[^}]*\bmount\b/, name);
  mounts('overview'); // which is what the houses of the list show; that of the documents has a page of its own
  for (const { name, panel, house, to } of PAGES) {
    if (panel || name === 'settings' || (house && name !== 'documents')) continue;
    assert.ok(pages.has(name) && !beside.has(name), `${name} has somebody who fills it`);
    to ? assert.ok(known.has(to), `${name} has moved to ${to}`) : mounts(name);
  }
});

test('whatever leads somewhere in his window leads to a page', async () => {
  const known = new Set(PAGES.map((p) => p.name)), to = new Map();
  const add = (where, ...names) => names.forEach((n) => n && to.set(n.split('#')[0], where));
  const all = (code, re) => [...code.matchAll(re)].map((m) => m[1]);
  for (const code of files('main')) {
    add('home.open', ...all(code, /\bhome\??\.open\??\.?\('([a-z-]+)/g));
    add('go', ...all(code, /\bgo: \[?'([a-z-]+)/g));
  }
  for (const code of files('renderer')) add('visit', ...all(code, /\bvisit\('([a-z-]+)/g), ...all(code, /'island:home', (?:data: )?[`']([a-z-]+)/g));
  add('go', ...all(read('renderer', 'home.js'), /\bgo\('([a-z-]+)/g));
  add('features', ...require('../src/main/features').FEATURES.map((f) => f.page));
  add('wayfinder', ...Object.keys(require('../src/main/daily/wayfinder').pages));
  add('by word', ...require('../src/main/self/pages').all().pages.map((p) => p.name));
  add('tray', ...all(read('main', 'tray.js').match(/const PAGES = .*/)[0], /\['([a-z]+)'/g));
  add('trouble', ...all(read('main', 'parts', 'trouble.js').match(/const PAGES = .*/)[0], /: '([a-z]+)/g));
  const { COMMANDS } = await import('../src/renderer/palette.js');
  add('palette', ...COMMANDS.map((c) => c.page));
  assert.ok(to.size > 30, `${to.size}`);
  assert.deepEqual([...to].filter(([name]) => !known.has(name)), []);
});
