'use strict';
// Disposable files, an in-memory registry and fake stdio. The regular test
// harness must never set up a real extension or change Windows registration.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { randomUUID } = require('node:crypto');
const { manifest: extensionManifest } = require('../browser-extension/build');
const { createHost, controller } = require('../src/main/browser-link/host');
const { createSetup, manifest, choices } = require('../src/main/browser-link/host-setup');
const { frame, decoder, command, session } = require('../src/main/browser-link/host-wire');

test('a partial app or a test profile cannot access Windows registration', async () => {
  let quit;
  const ctx = { isWin: true, app: { getPath() { assert.fail(); } }, onQuit(fn) { quit = fn; } };
  const bob = createHost(ctx);
  assert.deepEqual(bob.status(), { supported: false, connected: [], configured: [], warning: '' });
  assert.equal((await bob.setup('chrome')).ok, false);
  assert.equal((await bob.remove('chrome')).ok, false);
  await assert.rejects(bob.request('chrome', { op: 'tabs' }), { code: 'offline' });
  quit();
  bob.close();
});

function files(overrides = {}) {
  const root = fs.mkdtempSync(path.join(home, 'Bob Δ '));
  const entries = new Map(), launched = [], opened = [];
  const setup = createSetup({
    app: { getPath: () => root },
    agent: { browsers: { launch: (...args) => launched.push(args) } },
    shell: { showItemInFolder: (file) => opened.push(file) },
  }, root, {
    read: (key) => entries.get(key) ?? null,
    write: (key, value) => entries.set(key, value),
    remove: (key) => entries.delete(key),
    ...overrides,
  });
  fs.mkdirSync(path.dirname(setup.exe));
  fs.writeFileSync(setup.exe, 'fixture');
  const extension = (name, manifest) => {
    const folder = path.join(root, 'browser-63', name);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest));
  };
  for (const target of ['firefox', 'chromium']) extension(target, extensionManifest(target));
  return { setup, root, entries, launched, opened, extension };
}

test('register exactly one extension, verify, detect a stale file and remove without the old exe', async () => {
  const { setup, entries, launched, opened } = files();
  for (const browser of choices) assert.equal(setup.check(browser).configured, false);
  assert.equal(setup.install('firefox'), '');
  const [[key, file]] = entries;
  assert.equal(key, 'Software\\Mozilla\\NativeMessagingHosts\\com.skyplunge.bob');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), {
    name: 'com.skyplunge.bob', description: 'Bob for Browser', type: 'stdio', path: setup.exe,
    allowed_extensions: ['bob-browser@skyplunge.com'],
  });
  assert.deepEqual(setup.check('firefox'), { configured: true, ready: true });
  assert.equal(setup.install('firefox'), '');
  assert.equal(entries.size, 1);
  assert.deepEqual(launched, []);
  const guide = await setup.guide('firefox', false);
  assert.match(guide.message, /Temporary Add-on/);
  assert.equal(path.join(guide.path, 'manifest.json'), opened[0]);
  assert.deepEqual(launched, [['firefox', 'about:debugging#/runtime/this-firefox']]);
  fs.writeFileSync(file, manifest('firefox', setup.exe + '.old'));
  assert.deepEqual(setup.check('firefox'), { configured: true, ready: false });
  fs.rmSync(setup.exe);
  assert.equal(setup.uninstall('firefox'), '');
  assert.equal(entries.size, 0);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await setup.guide('firefox', true)).page, 'about:debugging#/runtime/this-firefox');
  assert.equal(opened.length, 1);
});

test('a failed registration rolls back and a failed removal cannot opt in again on restart', () => {
  const broken = () => { throw new Error('access denied'); };
  const bad = files({ write: broken });
  assert.throws(() => bad.setup.install('chrome'), /access denied/);
  assert.equal(bad.entries.size, 0);
  assert.equal(bad.setup.check('chrome').configured, false);
  const { setup, entries } = files({ remove: broken });
  assert.equal(setup.install('edge'), '');
  assert.throws(() => setup.uninstall('edge'), /access denied/);
  assert.equal(entries.size, 1);
  assert.equal(fs.existsSync([...entries.values()][0]), false);
  assert.equal(setup.check('edge').configured, false);
});

test('a first launch failure leaves no active registration or automatic retry', async (t) => {
  const { setup, entries, launched } = files();
  const host = controller(setup, {}, () => { throw new Error('launch refused'); });
  t.after(host.close);
  assert.equal((await host.setup('firefox')).ok, false);
  assert.equal(entries.size, 0);
  assert.deepEqual(host.status().configured, []);
  assert.deepEqual(launched, []);
});

test('Chrome and Edge use their actual shared extension key but have independent opt-ins', () => {
  const { setup, entries } = files();
  assert.equal(setup.install('chrome'), '');
  assert.equal(setup.check('chrome').ready, true);
  assert.equal(setup.check('edge').configured, false);
  assert.equal(setup.install('edge'), '');
  assert.deepEqual([...entries.keys()], [
    'Software\\Google\\Chrome\\NativeMessagingHosts\\com.skyplunge.bob',
    'Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.skyplunge.bob',
  ]);
  assert.equal(setup.uninstall('edge'), '');
  assert.equal(setup.check('edge').configured, false);
  assert.equal(setup.check('chrome').ready, true);
});

test('leave other registrations intact and reject a mismatched extension or unsupported browser', async () => {
  const { setup, entries, extension, launched } = files();
  const key = 'Software\\Mozilla\\NativeMessagingHosts\\com.skyplunge.bob';
  assert.equal(setup.install('firefox'), '');
  const file = entries.get(key);
  entries.set(key, 'other');
  assert.ok(setup.install('firefox'));
  assert.ok(setup.uninstall('firefox'));
  assert.equal(entries.get(key), 'other');
  assert.equal(fs.readFileSync(file, 'utf8'), manifest('firefox', setup.exe));
  extension('chromium', { key: 'AAAA', permissions: ['nativeMessaging'] });
  for (const browser of ['chrome', 'edge']) {
    assert.ok(setup.install(browser));
    const data = JSON.parse(manifest(browser, setup.exe));
    assert.deepEqual(data.allowed_origins, ['chrome-extension://jijickbbihkinhfaedbphfjhelpidnhi/']);
    assert.equal(Object.hasOwn(data, 'allowed_extensions'), false);
    const guide = await setup.guide(browser, false);
    assert.equal(guide.page, browser + '://extensions/');
    assert.match(guide.message, /Load unpacked/);
    assert.equal(launched.at(-1)[1], guide.page);
  }
  for (const name of ['constructor', '../chrome', 'chrome ', 'all', null]) assert.throws(() => setup.install(name));
  assert.equal(entries.size, 1);
});

test('native frames count bytes, support fragmented reads and reject oversized, invalid or binary input', () => {
  const message = { text: 'café ☀️\n' }, data = frame(message), seen = [];
  const feed = decoder((v) => seen.push(v));
  assert.equal(data.readUInt32LE(), Buffer.byteLength(JSON.stringify(message)));
  for (const n of data) feed(Buffer.from([n]));
  feed(Buffer.concat([data, data]));
  assert.deepEqual(seen, [message, message, message]);
  assert.throws(() => frame({ text: '-'.repeat(512 * 1024) }));
  for (const bytes of [Buffer.alloc(4), Buffer.from([1, 0, 8, 0]), Buffer.from([1, 0, 0, 0, 255]),
    Buffer.from([1, 0, 0, 0, 123]), frame([]), frame(null)]) {
    assert.throws(() => decoder(() => {})(bytes));
  }
});

const site = { tabId: 3, origin: 'https://example.test' };
test('wire accepts only the eight operations and their exact fields, with approved edits bound to a document', () => {
  const doc = randomUUID(), click = { op: 'click', ...site, doc, approved: true, ref: 2 };
  const fill = { ...click, op: 'fill', value: 'A sentence.' };
  for (const request of [
    { op: 'tabs' }, { op: 'grants' }, { op: 'read', ...site }, { op: 'end', ...site },
    { op: 'scroll', ...site, doc, direction: 'down' }, { op: 'revoke', origin: site.origin }, click, fill,
  ]) {
    const { id, ...sent } = command(request);
    assert.equal(id.length, 36);
    assert.deepEqual(sent, request);
  }
  for (const request of [
    { op: 'run', value: 'open' }, { op: 'constructor' }, { op: 'read', tabId: 1 },
    { op: 'read', ...site, id: randomUUID() }, { op: 'scroll', ...site, direction: 'up' },
    { ...fill, value: '\0' }, { ...fill, value: 'x'.repeat(4001) }, { ...fill, approved: false },
    { ...click, ref: 0 }, { ...click, ref: 251 }, { ...click, tabId: -1 }, { ...click, doc: '' },
    ...['file:///x', 'http://site.test', 'https://example.test/x', 'https://a@example.test', 'https://127.0.0.1',
      'https://site.lan', 'https://site.test:8443'].map((origin) => ({ ...click, origin })),
  ]) assert.throws(() => command(request), { code: 'invalid' });
});

function fakeChild() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), sent: [], kills: 0,
    kill() { this.kills++; this.emit('exit', 0); },
    send(...items) { this.stdout.write(Buffer.concat(items.map(frame))); },
    hello(browser) { this.send({ event: 'attached' }, { event: 'hello', browser, version: 1 }); },
  });
  child.stdin.on('data', decoder((m) => child.sent.push(m)));
  return child;
}

function rig(t, installed = []) {
  const active = new Set(installed), children = [], changes = [], disconnects = [], stops = [];
  const host = controller({
    check: (name) => ({ configured: active.has(name), ready: active.has(name) }),
    install(name) { active.add(name); },
    uninstall(name) { active.delete(name); },
    guide: (browser) => ({ ok: true, browser }),
  }, {
    onStop: (...stop) => stops.push(stop),
    onChange: () => changes.push(host.status()),
    onDisconnect: (browser) => disconnects.push(browser),
  }, () => {
    const child = fakeChild();
    children.push(child);
    queueMicrotask(() => child.send({ event: 'waiting' }));
    return child;
  });
  t.after(host.close);
  return { host, children, changes, stops, disconnects };
}

test('only opted-in browsers run, a mismatched greeting never attaches and removal closes one link', async (t) => {
  const { host, children, disconnects } = rig(t);
  assert.equal((await host.setup('other')).ok, false);
  assert.equal(children.length, 0);
  for (const name of ['chrome', 'edge']) {
    assert.equal((await host.setup(name)).ok, true);
    await assert.rejects(host.request(name, { op: 'tabs' }), { code: 'offline' });
    children.at(-1).hello(name);
    assert.deepEqual(children.at(-1).sent, [{ event: 'ready', version: 1 }]);
  }
  await host.setup('firefox');
  children[2].hello('chrome');
  assert.equal(children[2].kills, 1);
  assert.deepEqual(host.status().connected, ['chrome', 'edge']);
  const inFlight = host.request('chrome', { op: 'tabs' });
  await host.remove('chrome');
  await assert.rejects(inFlight, { code: 'offline' });
  assert.equal(children[0].kills, 1);
  assert.deepEqual(disconnects, ['chrome']);
  assert.deepEqual(host.status().connected, ['edge']);
  assert.deepEqual(host.status().configured, ['edge', 'firefox']);
  host.close();
  assert.equal(children[1].kills, 1);
  assert.deepEqual(disconnects, ['chrome', 'edge']);
});

test('only the pending request can resolve, Stop and cancellation ignore late replies', async (t) => {
  const { host, children: [relay], stops } = rig(t, ['chrome']);
  await Promise.resolve();
  relay.hello('chrome');
  const call = (options) => host.request('chrome', { op: 'read', ...site }, options);
  const signal = new AbortController();
  signal.abort();
  await assert.rejects(call({ signal: signal.signal }), { code: 'stopped' });
  assert.equal(relay.sent.length, 1);
  const stop = call();
  relay.send({ event: 'stop', tabId: 3 });
  await assert.rejects(stop, { code: 'stopped' });
  assert.deepEqual(stops, [['chrome', 3]]);
  const cancel = new AbortController(), aborted = call({ signal: cancel.signal });
  cancel.abort();
  await assert.rejects(aborted, { code: 'stopped' });
  const current = call();
  const reply = (n, result) => ({ id: relay.sent[n].id, ok: true, result });
  relay.send(reply(1, 'stale'), reply(2, 'cancelled'), reply(3, 'fresh'));
  assert.equal(await current, 'fresh');
  const refused = call();
  relay.send({ id: relay.sent.at(-1).id, ok: false, code: 'PERMISSION', error: 'untrusted content' });
  await assert.rejects(refused, (e) => e.code === 'PERMISSION' && !e.message.includes('untrusted'));
  const last = call();
  relay.send({ event: 'run', text: 'do something else' });
  await assert.rejects(last, { code: 'offline' });
  assert.equal(relay.kills, 1);
});

test('timeouts reject without replaying a command', async (t) => {
  const relay = fakeChild();
  const link = session('edge', relay, { waiting() {}, connected() {}, fail() { assert.fail(); } }, 15);
  t.after(() => { relay.removeAllListeners('exit'); link.close(); });
  relay.send({ event: 'waiting' });
  relay.hello('edge');
  await assert.rejects(link.request({ op: 'tabs' }), { code: 'timeout' });
  assert.equal(relay.sent.length, 2);
});

test('a new session cannot complete requests from the previous connection', async (t) => {
  const { host, children, disconnects } = rig(t, ['edge']);
  await Promise.resolve();
  children[0].hello('edge');
  const old = host.request('edge', { op: 'tabs' }), firstId = children[0].sent.at(-1).id;
  children[0].emit('exit', 0);
  await assert.rejects(old, { code: 'offline' });
  assert.deepEqual(disconnects, ['edge']);
  await host.setup('edge');
  const current = children[1];
  current.hello('edge');
  const fresh = host.request('edge', { op: 'tabs' });
  const secondId = current.sent.at(-1).id;
  assert.notEqual(firstId, secondId);
  current.send({ id: firstId, ok: true, result: 'old' }, { id: secondId, ok: true, result: 'fresh' });
  assert.equal(await fresh, 'fresh');
});
