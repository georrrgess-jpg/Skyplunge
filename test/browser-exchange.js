'use strict';
// The whole exchange between Bob and his extension, with the two real modules and a stand-in browser: permission, reading, a
// press that is refused and one that is allowed, and Stop. What carries the messages is given by whoever calls it: the compiled
// relay on Windows (browser-host-63-windows.test.js), or two pipes in this process anywhere else (browser-host-63.test.js).
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { PassThrough } = require('node:stream');
const { frame, decoder } = require('../src/main/browser-link/host-wire');
const { controller } = require('../src/main/browser-link/host');

/** What the test waits for, or the name of the step that did not come: a promise that never settles says nothing. */
async function comes(what, name, ms = 8000) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(Error(`it stopped here: ${name}`)), ms); });
  try { return await Promise.race([what, late]); } finally { clearTimeout(timer); }
}

/** The two ends of the relay as it is in ../browser-host, without Windows: what goes in at one end comes out at the other. */
function relay() {
  const end = () => Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill() {} });
  const bob = end(), ext = end(), say = (m) => bob.stdout.write(frame(m));
  bob.stdin.pipe(ext.stdout);
  return {
    server() { setImmediate(() => say({ event: 'waiting' })); return bob; },
    client() { say({ event: 'attached' }); ext.stdin.pipe(bob.stdout); return ext; },
  };
}

/**
 * @param server (browser) => the process that Bob starts  @param client (browser) => the one that the browser starts
 * @param hello what the extension says of itself: those up to 6.3 did not name their version  @param extends its module
 */
async function exchange(t, { exe = 'relay', server, client, hello = {}, extends: from = '../browser-extension/session' }) {
  const { browserSession } = require(from);
  const { channel } = require('../src/main/browser-link/channel');
  const ready = Promise.withResolvers(), stop = Promise.withResolvers(), listens = Promise.withResolvers(), browser = 'firefox';
  const setup = { exe, check: (name) => ({ configured: name === browser, ready: name === browser }), repair: () => null, inspect: () => ({ latest: '7.0.0' }), place: () => ({}) };
  const bob = controller(setup, { onStop: (...a) => stop.resolve(a) }, () => {
    const child = server(browser);
    child.stdout.once('data', () => listens.resolve());
    return child;
  });
  t.after(bob.close);
  await comes(listens.promise, 'Bob starts his end');
  const ext = client(browser), post = (m) => ext.stdin.write(frame(m));
  const origin = 'https://site.test', tab = { id: 5, windowId: 1, incognito: false, active: true, url: origin + '/index' };
  const injected = [], ledger = [];
  const api = {
    runtime: { id: 'bob-browser@skyplunge.com', getURL: (file) => 'moz-extension://local/' + file },
    windows: { getLastFocused: async () => ({ id: 1 }) },
    tabs: {
      query: async () => [tab, { ...tab, id: 6, incognito: true }],
      get: async () => tab, sendMessage: async () => {},
    },
    storage: { local: { get: async () => ({ [origin]: 'always' }) } },
    permissions: { getAll: async () => ({ origins: [origin + '/*'] }), contains: async () => true },
    scripting: {
      executeScript: async ({ args: [input] }) => {
        injected.push(input.op);
        const result = input.op === 'read' ? { title: 'Fixture', text: 'Example', tables: [],
          elements: [{ ref: 1, role: 'button', name: 'More' }] } : { ok: true };
        return [{ frameId: 0, result }];
      },
    },
  };
  const extension = browserSession(api, () => {}, post);
  t.after(extension.close);
  ext.stdout.on('data', decoder((m) => {
    if (m.event === 'ready') return ready.resolve();
    extension.request(m).then((result) => post({ id: m.id, ...result }));
  }));
  post({ event: 'hello', version: 1, browser, ...hello });
  await comes(ready.promise, 'the greeting');
  const link = channel({}, bob, { add: (...entry) => ledger.push(entry) }, () => {});
  const tabs = await comes(link.tabs(browser), 'the tabs');
  assert.deepEqual(tabs, [{ browser, tabId: 5, origin, active: true, permission: 'always' }]);
  const page = await comes(link.read(tabs[0]), 'reading the page');
  assert.equal(ledger.length, 1);
  await assert.rejects(comes(link.action(page, 'click', { ref: 1, approve: async () => false }), 'a press that is refused'), /left the page unchanged/);
  await comes(link.action(page, 'click', { ref: 1, approve: async () => true }), 'a press that is allowed');
  assert.deepEqual(injected, ['read', 'click']);
  await comes(extension.ui({ type: 'stop', doc: page.doc }, { id: api.runtime.id, tab, frameId: 0 }), 'Stop in the browser');
  assert.deepEqual(await comes(stop.promise, 'Stop at Bob'), [browser, 5]);
  await comes(link.close(), 'the end');
}

module.exports = { exchange, relay, comes };
