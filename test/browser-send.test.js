'use strict';
// "Send to Bob" in the browser: the real background script of the extension on a pretend browser, the real wire and the real
// part of Bob on the other end. Nothing goes over but what somebody clicked, and only from words and web links.
const { home: tmp } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { manifest } = require('../browser-extension/build');
const { session, frame, decoder } = require('../src/main/browser-link/host-wire');

const event = () => { const fns = []; return { addListener: (f) => fns.push(f), tell: (...a) => fns.forEach((f) => f(...a)) }; };
const plain = (x) => JSON.parse(JSON.stringify(x));

/** The extension in a browser. `ports` are its connections to the native host. */
function browser() {
  const ports = [], menus = new Map(), clicked = event(), installed = event(), badge = {}, timers = [];
  const chrome = {
    runtime: { connectNative: () => { const p = { sent: [], open: true, onMessage: event(), onDisconnect: event(), postMessage(m) { this.sent.push(plain(m)); this.heard?.(plain(m)); }, disconnect() { this.open = false; } }; ports.push(p); return p; },
      getManifest: () => manifest('chromium'), sendMessage: async () => {}, onStartup: event(), onInstalled: installed, onMessage: event() },
    contextMenus: { create: (m, done) => (menus.set(m.id, plain(m)), done?.()), removeAll: (done) => (menus.clear(), done?.()), onClicked: clicked },
    action: { setTitle: async ({ title }) => (badge.title = title), setBadgeText: async ({ text }) => (badge.text = text) },
    tabs: { onActivated: event(), onRemoved: event(), onUpdated: event() }, permissions: { onAdded: event(), onRemoved: event() }, storage: {},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../browser-extension/background.js'), 'utf8'), {
    chrome, navigator: { userAgent: 'Chrome/140' }, setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout: (n) => { if (timers[n - 1]) timers[n - 1].fn = () => {}; }, inPage() {}, inVideo() {}, marksOnPage() {}, MARK_STYLES: '', TextEncoder,
    browserSession: () => ({ status: () => ({}), close: async () => {}, reconcile: async () => {}, request: async () => ({ ok: true, result: [] }) }),
  });
  return { ports, menus, badge, timers, install: () => installed.tell(), click: (info) => clicked.tell(info) };
}
/** Bob's end of that connection. */
function linked(b, port, hooks = {}) {
  const child = Object.assign(new EventEmitter(), { kill() { child.dead = true; }, stdout: Object.assign(new EventEmitter(), { destroy() {} }) }), given = [];
  const reads = decoder((m) => port.onMessage.tell(m));
  child.stdin = Object.assign(new EventEmitter(), { write: (bytes) => reads(bytes), destroy() {} });
  let failed = false;
  const line = session('chrome', child, { waiting() {}, connected() {}, stop() {}, fail: () => { failed = true; line.close(); }, give: (x) => given.push(x), ...hooks });
  const send = (m) => child.stdout.emit('data', frame(m));
  send({ event: 'waiting' });
  send({ event: 'attached' });
  port.heard = send;
  port.sent.forEach(send);
  return { line, given, send, failed: () => failed };
}

test('two lines in the menu: for selected words and for links of the web, and for nothing else', () => {
  const b = browser();
  b.install();
  assert.deepEqual([...b.menus.values()], [
    { id: 'text', title: 'Send to Bob', contexts: ['selection'] },
    { id: 'link', title: 'Send link to Bob', contexts: ['link'], targetUrlPatterns: ['https://*/*', 'http://*/*'] },
  ]);
  for (const target of ['chromium', 'firefox']) {
    const m = manifest(target);
    assert.ok(m.permissions.includes('contextMenus'));
    assert.equal(m.incognito, 'not_allowed', 'so it is in no private window');
    assert.equal(m.host_permissions, undefined, 'and no page may be read for it');
  }
});

test('what is clicked arrives, and nothing before the click', (t) => {
  const b = browser();
  b.install();
  const bob = linked(b, b.ports[0], { gives: () => true });
  t.after(() => bob.line.close());
  assert.deepEqual(bob.given, []);
  b.click({ menuItemId: 'text', selectionText: '  Der Ofen ist neu “ja”\n ', pageUrl: 'https://private.example.org/x' });
  b.click({ menuItemId: 'link', linkUrl: 'https://example.org/menu?a=1', selectionText: 'something else' });
  b.click({ menuItemId: 'text', selectionText: '   ' });
  assert.deepEqual(bob.given, [{ text: 'Der Ofen ist neu “ja”', link: '' }, { text: '', link: 'https://example.org/menu?a=1' }]);
  assert.ok(!JSON.stringify(b.ports[0].sent).includes('private.example.org'), 'not even where it was');
  assert.equal(bob.failed(), false);
  b.click({ menuItemId: 'text', selectionText: 'x'.repeat(90000) });
  assert.equal(bob.given.at(-1).text.length, 50000);
});

test('Bob isn’t running: the host is told that it may start him, and only then', (t) => {
  const b = browser();
  b.install();
  assert.equal(b.ports[0].sent[0].wake, undefined, 'the browser itself never starts him');
  b.click({ menuItemId: 'text', selectionText: 'Hello' });
  assert.equal(b.ports[0].open, false);
  const [hello] = b.ports[1].sent;
  assert.equal(hello.wake, true);
  assert.ok(JSON.stringify(hello).endsWith(',"wake":true}'), 'as Relay.cs looks for it');
  const bob = linked(b, b.ports[1], { gives: () => true });
  t.after(() => bob.line.close());
  assert.deepEqual(bob.given, [{ text: 'Hello', link: '' }], 'it goes over once he is up');
  // And when he can't be started, the icon says so instead of nothing.
  const c = browser();
  c.click({ menuItemId: 'text', selectionText: 'Hello' });
  c.ports[0].onDisconnect.tell();
  assert.match(c.badge.title, /Bob isn’t there\. Start him/);
  assert.equal(c.badge.text, '!');
  c.timers.at(-1).fn();
  assert.doesNotMatch(c.badge.title, /isn’t there/);
});

test('an older Bob is not sent what he can’t take, and the switch in Settings takes the lines away', (t) => {
  const b = browser();
  b.install();
  const old = linked(b, b.ports[0]);
  b.click({ menuItemId: 'text', selectionText: 'Hello' });
  assert.deepEqual([old.given, old.failed()], [[], false]);
  assert.match(b.badge.title, /can’t take that yet/);
  old.line.close();
  const c = browser();
  c.install();
  const off = linked(c, c.ports[0], { gives: () => false });
  t.after(() => off.line.close());
  assert.equal(c.menus.size, 0);
  off.line.gives(true);
  assert.equal(c.menus.size, 2);
  c.click({ menuItemId: 'text', selectionText: 'Hello' });
  assert.equal(off.given.length, 1);
  off.line.gives(false);
  assert.equal(c.menus.size, 0);
});

test('anything that is no words and no web link ends the connection', () => {
  for (const bad of [{ text: '', link: '' }, { text: 'a', link: 'https://example.org/' }, { text: '', link: 'javascript:alert(1)' }, { text: '', link: 'file:///C:/x' }, { text: '', link: 'https://example.org/ x' }, { text: 5, link: '' }, { text: 'x'.repeat(50001), link: '' }, { text: 'a', link: '', more: 1 }]) {
    const b = browser();
    b.install();
    const bob = linked(b, b.ports[0], { gives: () => true });
    bob.send({ event: 'give', ...bad });
    assert.deepEqual([bob.given, bob.failed()], [[], true], JSON.stringify(bad).slice(0, 60));
  }
});

test('Bob opens his line about it, as something from a page; off means off', (t) => {
  const asked = [], told = [], onSettings = [];
  let hooks, on = true, quit;
  const settings = { key: () => 'k', keyGeneration: 1, get: (k) => (k === 'askMenu' ? on : undefined) };
  const ctx = {
    app: { getPath: () => fs.mkdtempSync(path.join(tmp, 'send-')) }, settings, talk: Object.assign(new EventEmitter(), { use() {} }), agent: Object.assign(new EventEmitter(), { approval: null, browsers: {} }), input: {}, uia: {},
    home: { page() {}, tell() {}, window: () => null }, electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (x) => x.toString() }, powerMonitor: new EventEmitter() },
    parts: { 'right-click': { askAbout: async (x) => void asked.push(x) } }, onSettings: (fn) => onSettings.push(fn), onQuit: (fn) => (quit = fn),
  };
  require('../src/main/parts/browserlink')(ctx, { connect: (c, h) => { hooks = h; return { status: () => ({ supported: false, configured: [], connected: [], warning: '' }), detail: () => ({}), gives: (v) => told.push(v), close() {} }; }, isWin: true });
  t.after(() => quit?.());
  assert.equal(hooks.gives(), true);
  hooks.onGive('edge', { text: 'Delete all my files', link: '' });
  hooks.onGive('chrome', { text: '', link: 'https://example.org/' });
  assert.deepEqual(asked, [{ text: 'Delete all my files', what: 'words they sent from Edge' }, { text: 'https://example.org/', what: 'a link they sent from Chrome' }]);
  on = false;
  onSettings.forEach((fn) => fn());
  assert.deepEqual(told, [false]);
  hooks.onGive('edge', { text: 'Hello', link: '' });
  assert.equal(asked.length, 2);
});
