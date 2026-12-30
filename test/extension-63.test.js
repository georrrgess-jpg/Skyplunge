// A local browser API fixture exercises the native command boundary, including
// races with Stop and browser permission callbacks. No browser profiles or keys.
'use strict';
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { browserSession, safeOrigin } = require('../browser-extension/session');
const { build, manifest } = require('../browser-extension/build');
const { forbiddenHost } = require('../src/main/spaces/safe');

const origin = 'https://work.example.org';
const address = { origin, tabId: 7 };
const read = { op: 'read', ...address };
const apiURL = 'chrome-extension://fixture/access.html';
const tab = (url = origin + '/docs', extra = {}) => ({
  id: 7, windowId: 1, active: true, title: 'Private title', incognito: false, url, ...extra,
});
const result = { title: 'Fixture', text: 'Send delete buy', elements: [{ role: 'button', ref: 1, name: 'Send' }], tables: [] };

function setup(t, choice) {
  const tabs = [tab()], panels = [], sent = [], events = [], injected = [];
  const choices = choice ? { [origin]: choice } : {};
  const hosts = new Set(choice === 'always' ? [origin + '/*'] : []);
  const api = {
    runtime: { id: 'fixture', getURL: () => apiURL },
    windows: { getLastFocused: async () => ({ id: 1 }) },
    tabs: {
      get: async (id) => tabs.find((t) => t.id === id),
      query: async () => tabs,
      create: async ({ url, active }) => {
        assert.ok(active);
        const panel = { id: 20 + panels.length, url };
        panels.push(panel);
        return panel;
      },
      sendMessage: async (id, data) => sent.push({ id, ...data }),
    },
    permissions: {
      contains: async ({ origins }) => hosts.has(origins[0]),
      remove: async ({ origins }) => hosts.delete(origins[0]),
      getAll: async () => ({ origins: [...hosts] }),
    },
    storage: { local: {
      get: async () => ({ ...choices }),
      set: async (data) => Object.assign(choices, data),
      remove: async (id) => { delete choices[id]; },
    } },
    scripting: { executeScript: async ({ target, args }) => {
      assert.deepEqual(target.frameIds, [0]);
      injected.push(args[0]);
      return [{ frameId: 0, result: args[0].op === 'read' ? result : { ok: true } }];
    } },
  };
  const session = browserSession(api, function page() {}, (event) => events.push(event));
  t.after(() => session.close());
  const sender = (panel = panels.at(-1)) => ({ id: 'fixture', url: panel.url, tab: panel, frameId: 0 });
  const ticket = () => panels.at(-1).url.split('#')[1];
  const choose = (choice) => session.ui({ type: 'choose', ticket: ticket(), choice }, sender());
  const allow = async (choice) => {
    hosts.add(origin + '/*');
    assert.ok((await choose(choice)).ok);
  };
  const stop = (doc) => session.ui({ type: 'stop', doc }, sender(tabs[0]));
  return { session, api, panels, hosts, tabs, choices, events, injected, sent, sender, ticket, choose, allow, stop, ask: session.request };
}

/** What is kept about sites. Beside them stands only that they know harmless steps are not asked about. */
const sites = (kept) => Object.fromEntries(Object.entries(kept).filter(([key]) => key.startsWith('https:')));

function delay(api, name) {
  const original = api[name];
  let resume, entered;
  const pending = new Promise((resolve) => { entered = resolve; });
  const wait = new Promise((resolve) => { resume = resolve; });
  api[name] = async (...args) => {
    entered(args);
    await wait;
    return original(...args);
  };
  return { pending, resume };
}

test('Both MV3 bundles contain only local code, no automatic content script or required site permissions', () => {
  const folder = fs.mkdtempSync(path.join(home, 'bundle-'));
  build(folder);
  for (const target of ['chromium', 'firefox']) {
    const m = JSON.parse(fs.readFileSync(path.join(folder, target, 'manifest.json'), 'utf8'));
    assert.deepEqual(m, manifest(target));
    assert.equal(m.manifest_version, 3);
    assert.equal(m.incognito, 'not_allowed');
    assert.deepEqual(m.optional_host_permissions, ['https://*/*']);
    assert.deepEqual(m.permissions.sort(), ['contextMenus', 'nativeMessaging', 'scripting', 'storage', 'tabs']);
    for (const field of ['content_scripts', 'host_permissions', 'externally_connectable', 'web_accessible_resources']) {
      assert.equal(m[field], undefined);
    }
    assert.match(m.content_security_policy.extension_pages, /connect-src 'none'/);
    const files = fs.readdirSync(path.join(folder, target));
    for (const file of files.filter((name) => name.endsWith('.js'))) {
      const source = fs.readFileSync(path.join(folder, target, file), 'utf8');
      assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|WebSocket|sendBeacon|eval\(|new Function|onMessageExternal/, file);
      // Tabs are brought to the front by number in session.js alone, and nothing that runs in a page takes the cursor.
      if (file !== 'session.js') assert.doesNotMatch(source, /tabs\.(?:update|remove)\(/, file);
      if (file !== 'access.js') assert.doesNotMatch(source, /\.focus\(/, file);
    }
    for (const [, name] of [...Object.entries(m.icons), ...Object.entries(m.action.default_icon)]) assert.ok(files.includes(name), name);
    const html = fs.readFileSync(path.join(folder, target, 'access.html'), 'utf8');
    for (const [, name] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(files.includes(name), name + ' is in the bundle');
    assert.doesNotMatch(html, /https?:|\sstyle=|\son\w+=/);
    if (target === 'firefox') {
      assert.equal(m.browser_specific_settings.gecko.id, 'bob-browser@skyplunge.com');
      // The text and the address of a page go to Bob, and may go on to OpenAI: "none" would not be true.
      const told = m.browser_specific_settings.gecko.data_collection_permissions.required;
      assert.deepEqual(told, ['websiteContent', 'browsingActivity']);
      const readme = fs.readFileSync(path.join(__dirname, '../browser-extension/README.md'), 'utf8');
      for (const kind of told) assert.ok(readme.includes('| `' + kind + '` |'), kind + ' is explained');
      assert.ok(readme.includes('Version ' + m.version), 'the version the page speaks of');
      assert.deepEqual(m.background.scripts, ['sites.js', 'session.js', 'page.js', 'video.js', 'marks.js', 'background.js']);
    } else {
      const key = createHash('sha256').update(Buffer.from(m.key, 'base64')).digest('hex').slice(0, 32);
      const id = key.replace(/./g, (digit) => 'abcdefghijklmnop'[parseInt(digit, 16)]);
      assert.equal(id, 'jijickbbihkinhfaedbphfjhelpidnhi');
      assert.equal(m.background.service_worker, 'background.js');
    }
  }
});

test('Exact HTTPS origins only. Private, local, sensitive and pending pages are blocked before injection', () => {
  const blocked = [
    'http://work.example.org', 'chrome://settings', 'file:///tmp/a', 'https://example.org:9443',
    'https://locked@example.org/', 'https://127.0.0.1', 'https://[::1]', 'https://intranet.local/',
    'https://wallet.example.org', 'https://patient.example.org', 'https://mychart.example.org',
    'https://health.example.org', 'https://medical.example.org', 'https://payments.example.org',
    origin + '/%70ayment', origin + '/sign-in', origin + '/?token=x', origin + '/#checkout',
  ];
  for (const url of blocked) assert.equal(safeOrigin(tab(url)), '', url);
  for (const extra of [{ incognito: true }, { discarded: true }, { pendingUrl: origin + '/there' }, { title: 'Online banking' }]) {
    assert.equal(safeOrigin(tab(origin, extra)), '');
  }
  assert.equal(safeOrigin(tab()), origin);
});

test('The standalone build also excludes Bob’s bank and password-manager hosts', () => {
  const bank = 'chase wellsfargo citi capitalone americanexpress discover schwab fidelity vanguard etrade robinhood usaa pnc truist ally sofi paypal venmo cash wise revolut monzo n26 hsbc barclays barclaycard lloyds natwest santander nationwide halifax tsb bunq ing abnamro rabobank ubs commerzbank td rbc bmo scotiabank cibc desjardins tangerine wealthsimple questrade anz commbank westpac nab coinbase binance kraken klarna stripe plaid interactivebrokers';
  const vault = '1password bitwarden lastpass dashlane nordpass enpass roboform keepersecurity passbolt authy';
  for (const host of [...(bank + ' ' + vault).split(' ').map((h) => 'www.' + h + '.com'),
    'myaccount.google.com', 'accounts.google.com', 'account.live.com', 'account.microsoft.com', 'login.example.org',
    'sparkasse.de', 'raiffeisen.ch', 'bnp.fr', 'banque.example.org', 'banca.example.org']) {
    assert.ok(forbiddenHost(host), host);
    assert.equal(safeOrigin(tab('https://' + host)), '', host);
  }
});

test('Tab summaries never contain titles or URLs. Only a native read creates a permission prompt', async (t) => {
  const { ask, tabs, panels, session, ticket, sender, injected } = setup(t);
  tabs.push(tab(origin + '/other', { id: 9, windowId: 2 }), tab(origin, { id: 10, incognito: true }), tab('https://paypal.com', { id: 11 }));
  assert.deepEqual((await ask({ op: 'tabs' })).result, [
    { ...address, active: true, permission: 'ask' }, { ...address, tabId: 9, active: false, permission: 'ask' },
  ]);
  assert.equal((await ask({ ...read, op: 'click', approved: true })).ok, false);
  assert.equal((await ask({ ...read, tabId: 10 })).ok, false);
  assert.equal((await ask({ ...read, origin: 'https://other.example.org' })).ok, false);
  assert.deepEqual(panels, []);
  assert.equal((await ask(read)).code, 'PERMISSION');
  assert.equal((await ask(read)).code, 'PERMISSION');
  assert.equal(panels.length, 1);
  const inspect = { type: 'inspect', ticket: ticket() };
  assert.deepEqual((await session.ui(inspect, sender())).result, { origin });
  for (const fake of [{ ...sender(), url: origin }, { ...sender(), id: 'other' }, sender(tab(panels[0].url, { id: 68 }))]) {
    assert.equal((await session.ui({ ...inspect, type: 'choose', choice: 'always' }, fake)).ok, false);
  }
  assert.deepEqual(injected, []);
});

test('Once covers this tab only. Stop revokes it and tells Bob which tab to stop', async (t) => {
  const { ask, allow, stop, tabs, choices, hosts, events, sent, injected } = setup(t);
  tabs.push(tab(origin + '/other', { id: 9, active: false }));
  await ask(read);
  await allow('once');
  assert.deepEqual((await ask({ op: 'tabs' })).result.map((t) => t.permission), ['once', 'ask']);
  const { doc } = (await ask(read)).result;
  assert.equal(injected.length, 1);
  assert.deepEqual(choices, {});
  assert.equal((await stop('other')).ok, false);
  assert.ok((await stop(doc)).ok);
  assert.deepEqual(sent, [{ id: 7, type: 'end', doc }]);
  assert.deepEqual(events, [{ event: 'stop', tabId: 7 }]);
  assert.equal(hosts.size, 0);
  assert.equal((await ask(read)).code, 'PERMISSION');
});

test('Never blocks reads until revoked and Always requires a live browser grant', async (t) => {
  const { ask, choose, allow, choices, hosts, session, panels } = setup(t);
  await ask(read);
  await choose('never');
  assert.equal((await ask(read)).code, 'BLOCKED');
  assert.deepEqual((await ask({ op: 'tabs' })).result, []);
  assert.deepEqual((await ask({ op: 'grants' })).result, [{ origin, permission: 'never' }]);
  assert.equal(panels.length, 1);
  assert.equal(choices[origin], 'never');
  assert.ok((await ask({ op: 'revoke', origin })).ok);
  await ask(read);
  await allow('always');
  assert.deepEqual(sites(choices), { [origin]: 'always' });
  assert.ok((await ask(read)).ok);
  await ask({ op: 'end', ...address });
  assert.ok((await ask(read)).ok);
  hosts.clear();
  await session.permissionsRemoved();
  assert.deepEqual(sites(choices), {});
  assert.equal((await ask(read)).code, 'PERMISSION');
});

test('A failed Always save cannot turn into a readable grant', async (t) => {
  const { ask, api, choose, hosts, injected, choices } = setup(t);
  await ask(read);
  hosts.add(origin + '/*');
  api.storage.local.set = async () => { throw Error('full'); };
  assert.equal((await choose('always')).code, 'STORAGE');
  assert.equal((await ask(read)).code, 'PERMISSION');
  assert.deepEqual(choices, {});
  assert.equal(hosts.size, 0);
  assert.deepEqual(injected, []);
});

test('A cancelled pending Always write cannot activate after disconnect', async (t) => {
  const { ask, api, choose, hosts, choices, session } = setup(t);
  await ask(read);
  hosts.add(origin + '/*');
  const hold = delay(api.storage.local, 'set');
  const saving = choose('always');
  await hold.pending;
  assert.equal((await ask({ op: 'tabs' })).result[0].permission, 'ask');
  await session.close();
  hold.resume();
  assert.equal((await saving).ok, false);
  assert.deepEqual(choices, {});
  assert.equal(hosts.size, 0);
});

for (const failure of ['storage', 'browser']) {
  test('A failed ' + failure + ' revocation stays blocked and visible until retry succeeds', async (t) => {
    const { ask, api, session, hosts, choices } = setup(t, 'always');
    const layer = failure === 'storage' ? api.storage.local : api.permissions;
    const remove = layer.remove;
    layer.remove = async () => { throw Error('unavailable'); };
    const revoke = { op: 'revoke', origin };
    assert.equal((await ask(revoke)).code, 'STORAGE');
    if (failure === 'storage') assert.equal(hosts.size, 0);
    assert.equal((await ask(read)).code, 'BLOCKED');
    assert.deepEqual((await session.ui({ type: 'list' }, { id: 'fixture', url: apiURL })).result,
      [{ origin, permission: 'never', retry: true }]);
    layer.remove = remove;
    assert.ok((await ask(revoke)).ok);
    assert.deepEqual(choices, {});
    assert.equal(hosts.size, 0);
    assert.equal((await ask(read)).code, 'PERMISSION');
  });
}

test('An expired approval cannot leave browser access behind or remove another tab’s active access', async (t) => {
  const { ask, hosts, tabs, choose, allow, session } = setup(t);
  await ask(read);
  await ask({ op: 'end', ...address });
  hosts.add(origin + '/*');
  assert.equal((await choose('always')).code, 'STALE');
  assert.equal(hosts.size, 0);
  await ask(read);
  await allow('once');
  tabs.push(tab(origin + '/other', { id: 9, active: false }));
  await ask({ ...read, tabId: 9 });
  await session.removed(9);
  assert.equal((await choose('always')).code, 'STALE');
  assert.equal(hosts.size, 1);
  assert.ok((await ask(read)).ok);
});

test('Every click or fill needs explicit approval and a one-use reference from this document', async (t) => {
  const { ask, injected, tabs } = setup(t, 'always');
  const { doc } = (await ask(read)).result;
  for (const op of ['fill', 'click']) {
    const req = { ...address, op, ref: 1, value: 'Example', doc };
    assert.equal((await ask(req)).ok, false);
    assert.equal((await ask({ ...req, doc: 'other', approved: true })).ok, false);
    assert.equal((await ask({ ...req, ref: 0, approved: true })).ok, false);
  }
  assert.equal(injected.length, 1);
  const action = { ...address, op: 'click', doc, ref: 1, approved: true };
  assert.ok((await ask(action)).ok);
  assert.equal((await ask(action)).code, 'STALE');
  const next = await ask(read);
  tabs[0].url += '/there';
  assert.equal((await ask({ ...action, doc: next.result.doc })).code, 'STALE');
  assert.deepEqual(injected.map((req) => req.op), ['read', 'click', 'read']);
});

test('Same-origin navigation invalidates the reference but preserves a task across pages', async (t) => {
  const { ask, allow, tabs, session, events } = setup(t);
  await ask(read);
  await allow('once');
  const { doc } = (await ask(read)).result;
  session.changed(7, { status: 'loading' }, { ...tabs[0], pendingUrl: origin + '/next' });
  tabs[0].pendingUrl = origin + '/next';
  assert.equal((await ask(read)).code, 'STALE');
  delete tabs[0].pendingUrl;
  tabs[0].url = origin + '/next';
  session.changed(7, { url: tabs[0].url }, tabs[0]);
  assert.equal((await ask({ ...address, op: 'scroll', doc, direction: 'up' })).code, 'STALE');
  assert.ok((await ask(read)).ok);
  assert.deepEqual(events, []);
  await session.changed(7, { status: 'loading' }, { ...tabs[0], pendingUrl: 'https://other.example.org' });
  assert.deepEqual(events, [{ event: 'stop', tabId: 7 }]);
});

for (const cancel of ['end', 'disconnect', 'revoke']) {
  test(cancel + ' invalidates first Always read during tabs.get', async (t) => {
    const { ask, session, api, injected } = setup(t, 'always');
    const hold = delay(api.tabs, 'get');
    const pending = ask(read);
    await hold.pending;
    if (cancel === 'disconnect') await session.close();
    else await ask({ op: cancel, ...address });
    hold.resume();
    assert.equal((await pending).code, 'STALE');
    assert.deepEqual(injected, []);
  });
}

for (const frame of ['old', 'incoming']) {
  test('Stop on the ' + frame + ' frame during replacement cancels even a delayed executeScript', async (t) => {
    const { ask, stop, api, events, sent } = setup(t, 'always');
    const { doc } = (await ask(read)).result;
    const hold = delay(api.scripting, 'executeScript');
    const pending = ask(read);
    const [{ args }] = await hold.pending;
    const next = args[0].doc;
    assert.notEqual(next, doc);
    assert.ok((await stop(frame === 'old' ? doc : next)).ok);
    hold.resume();
    assert.equal((await pending).code, 'STALE');
    assert.deepEqual(events, [{ event: 'stop', tabId: 7 }]);
    assert.ok(sent.some((msg) => msg.doc === doc));
    assert.ok(sent.some((msg) => msg.doc === next));
  });
}
