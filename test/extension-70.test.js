// What the extension allows since version 7: All sites, sites added by hand, steps without a question,
// and tabs by their number. A pretend browser, with a grant that can come, go and take others with it.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { browserSession } = require('../browser-extension/session');
const { understand, safeOrigin, privateAddress, kindOf, fits } = require('../browser-extension/sites');

const A = 'https://work.example.org', B = 'https://other.example.org', EVERY = 'https://*/*';
const BASE = 'chrome-extension://fixture/access.html';
const report = () => ({ title: 'Work', text: 'Words', tables: [], elements: [{ ref: 1, role: 'button', name: 'Show more' }, { ref: 2, role: 'link', name: 'Other', to: B }, { ref: 3, role: 'link', name: 'Bank', to: 'https://bank.example.org' }] });

function browser(t, { stored = {}, granted = [], chromium = true } = {}) {
  const w = { store: { ...stored }, granted: new Set(granted), tabs: [], events: [], runs: [], sent: [], panels: [], closing: () => true, page: report };
  const tab = (id, url, extra) => ({ id, windowId: 1, active: id === 1, title: 'Work', incognito: false, url, ...extra });
  w.tabs.push(tab(1, A + '/list'), tab(2, B + '/mail', { title: 'Letters to the editor' }));
  w.tab = (id, url, extra) => w.tabs.push(tab(id, url, extra));
  w.get = (id) => w.tabs.find((v) => v.id === id);
  const covers = (pattern) => w.granted.has(pattern) || (w.granted.has(EVERY) && pattern.startsWith('https://'));
  const api = {
    runtime: { id: 'fixture', getURL: () => BASE },
    windows: { getLastFocused: async () => ({ id: 1 }), get: async (id) => ({ id, state: 'normal' }), update: async (id, how) => w.sent.push(['window', id, how.focused]) },
    tabs: {
      get: async (id) => { const found = w.get(id); if (!found) throw Error('gone'); return { ...found }; },
      query: async () => w.tabs.map((v) => ({ ...v })),
      create: async ({ url }) => { const made = tab(50 + w.panels.length, url, { title: '' }); w.panels.push(made); if (!url.startsWith(BASE)) w.tabs.push(made); return made; },
      update: async (id, { active }) => { for (const v of w.tabs) if (v.windowId === w.get(id).windowId) v.active = v.id === id && active; w.sent.push(['front', id]); },
      remove: async (id) => { if (w.closing(id)) { w.tabs.splice(w.tabs.indexOf(w.get(id)), 1); s.removed(id); } },
      sendMessage: async (id, m) => w.sent.push([m.type, id]),
    },
    permissions: {
      contains: async ({ origins }) => origins.every(covers),
      getAll: async () => ({ origins: [...w.granted] }),
      // Chromium takes the single sites back together with all of them.
      remove: async ({ origins: [pattern] }) => { if (w.sticky) throw Error('kept'); if (pattern === EVERY && chromium) w.granted.clear(); else w.granted.delete(pattern); },
    },
    storage: { local: {
      get: async () => ({ ...w.store }),
      set: async (data) => { if (w.full) throw Error('full'); Object.assign(w.store, data); },
      remove: async (key) => { delete w.store[key]; },
    } },
    scripting: { executeScript: async ({ args: [input], target }) => { w.runs.push({ ...input, target }); return [{ frameId: 0, documentId: 'document-1', result: input.op === 'read' ? w.page(input) : { ok: true, name: 'Show more' } }]; } },
  };
  const s = browserSession(api, () => {}, (event) => w.events.push(event));
  t.after(() => s.close());
  const panel = { id: 'fixture', url: BASE };
  Object.assign(w, { s, api, ask: s.request, ui: (type, extra) => s.ui({ type, ...extra }, panel), state: async (id = 1) => (await s.ui({ type: 'state', tabId: id }, panel)).result,
    read: (tabId = 1, origin = A) => s.request({ op: 'read', tabId, origin }),
    allow: async (what, choice) => {
      assert.ok((await w.ui('intend', what === EVERY ? { what: 'all' } : { what: 'site', origins: [].concat(what), choice })).ok);
      for (const origin of [].concat(what)) w.granted.add(origin === EVERY ? EVERY : origin + '/*');
      return w.ui('settle');
    } });
  return w;
}

test('All sites needs the press in the panel, the browser’s yes, and a place to be kept. Otherwise it stays off', async (t) => {
  const w = browser(t);
  // The browser alone does not turn it on: somebody may have given that permission in its settings.
  w.granted.add(EVERY);
  await w.s.reconcile();
  assert.deepEqual([...w.granted], []);
  assert.equal((await w.read()).code, 'PERMISSION');
  // Nor does the wish without the browser's yes, or a wish from a web page or from the page of a question.
  await w.ui('intend', { what: 'all' });
  assert.equal((await w.ui('settle')).code, 'PERMISSION');
  await w.ui('drop');
  for (const url of [A + '/list', w.panels[0].url]) assert.equal((await w.s.ui({ type: 'intend', what: 'all' }, { id: 'fixture', url, tab: w.get(1), frameId: 0 })).ok, false);
  assert.equal((await w.state()).all, false);
  w.full = true;
  assert.equal((await w.allow(EVERY)).code, 'STORAGE');
  assert.deepEqual([...w.granted], []);
  w.full = false;
  assert.ok((await w.allow(EVERY)).ok);
  assert.equal((await w.state()).all, true);
  assert.equal(w.store['all-sites'], true);
  assert.equal(w.s.status().all, true);
});

test('With All sites he reads and does harmless steps anywhere, and private sites, Never and private windows stay out', async (t) => {
  const w = browser(t, { stored: { [B]: 'never' } });
  w.tab(3, 'https://river-bank.example.org/'), w.tab(4, A + '/login'), w.tab(5, A, { incognito: true }), w.tab(6, 'http://plain.example.org/'), w.tab(7, 'https://id.gov.example.org/'), w.tab(8, 'https://www.login.gov/');
  await w.allow(EVERY);
  assert.deepEqual((await w.ask({ op: 'tabs' })).result.map((v) => [v.tabId, v.permission]), [[1, 'always'], [7, 'always']]);
  const { result } = await w.read();
  assert.equal(result.free, true);
  assert.deepEqual(result.elements.map((e) => [e.name, e.to]), [['Show more', undefined]], 'links only lead where he may go');
  assert.equal(w.runs[0].wide, true);
  for (const [id, origin] of [[2, B], [3, 'https://river-bank.example.org'], [4, A], [5, A], [6, 'http://plain.example.org'], [8, 'https://www.login.gov']]) assert.equal((await w.read(id, origin)).ok, false, origin);
  assert.equal(w.runs.length, 1);
  assert.ok((await w.ask({ op: 'click', tabId: 1, origin: A, doc: result.doc, ref: 1, approved: 'rule' })).ok);
  assert.deepEqual(w.runs.at(-1).target, { tabId: 1, documentIds: ['document-1'] }, 'the press goes to the document that was read');
  assert.equal((await w.ask({ op: 'click', tabId: 1, origin: A, doc: result.doc, ref: 3, approved: true })).ok, false);
  assert.deepEqual((await w.state()).recent.map((r) => [r.op, r.host]), [['click', 'work.example.org'], ['read', 'work.example.org']]);
});

test('Turning All sites off stops the work, gives the permission back, and holds single sites until they are allowed again', async (t) => {
  const w = browser(t, { stored: { [B]: 'always', 'asks-less': true }, granted: [B + '/*'] });
  await w.allow(EVERY);
  await w.read();
  await w.read(2, B);
  assert.ok((await w.ui('all-off')).ok);
  assert.deepEqual(w.events, [{ event: 'stop', tabId: 1 }]);
  assert.deepEqual([...w.granted], []);
  assert.equal(w.store['all-sites'], undefined);
  const state = await w.state(2);
  assert.deepEqual([state.all, state.paused, state.site.permission], [false, [B], 'ask']);
  assert.equal(w.store[B], 'always', 'their choice is not thrown away');
  assert.equal((await w.read()).code, 'PERMISSION');
  w.granted.add(B + '/*');
  await w.s.reconcile();
  assert.deepEqual((await w.state(2)).paused, []);
  await w.ask({ op: 'end', tabId: 2, origin: B });
  assert.ok((await w.read(2, B)).ok);
});

test('When the browser takes the permission away, or will not take it back, All sites is off all the same', async (t) => {
  const w = browser(t);
  await w.allow(EVERY);
  await w.read();
  w.granted.clear();
  await w.s.permissionsRemoved();
  assert.equal((await w.state()).all, false);
  assert.deepEqual(w.events, [{ event: 'stop', tabId: 1 }]);
  await w.allow(EVERY);
  w.sticky = true;
  assert.equal((await w.ui('all-off')).code, 'STORAGE');
  assert.equal((await w.state()).stuck, true);
  assert.equal((await w.read(2, B)).code, 'PERMISSION');
  assert.equal(w.runs.length, 1);
});

test('After a restart All sites is only on when both the switch and the browser say so', async (t) => {
  for (const [stored, granted, on] of [[{ 'all-sites': true }, [EVERY], true], [{ 'all-sites': true }, [], false], [{}, [EVERY], false], [{ 'all-sites': 'yes' }, [EVERY], false]]) {
    const w = browser(t, { stored, granted });
    assert.equal((await w.state()).all, on);
    assert.deepEqual([...w.granted], on ? [EVERY] : []);
    assert.equal(w.store['all-sites'], on ? true : undefined);
  }
});

test('A site can be added by name, both with and without www, and a private one only with its own words', async (t) => {
  const w = browser(t);
  const { origins } = understand('nytimes.com');
  assert.ok((await w.allow(origins, 'always')).ok);
  assert.deepEqual(Object.keys(w.store).filter((k) => k.startsWith('https')).sort(), origins.sort());
  const bank = 'https://bank.example.org';
  assert.equal((await w.ui('intend', { what: 'site', origins: [bank], choice: 'always' })).ok, false);
  assert.equal((await w.ui('intend', { what: 'site', origins: [bank + '/x'], choice: 'hand' })).ok, false);
  w.tab(3, bank + '/');
  assert.equal((await w.read(3, bank)).code, 'BLOCKED');
  assert.ok((await w.allow(bank, 'hand')).ok);
  assert.deepEqual((await w.ask({ op: 'grants' })).result.find((g) => g.origin === bank), { origin: bank, permission: 'always', hand: true });
  const { result } = await w.read(3, bank);
  assert.equal(result.free, undefined, 'he asks before every step there');
  assert.equal(w.runs[0].hand, true);
  const press = { op: 'click', tabId: 3, origin: bank, doc: result.doc, ref: 1 };
  assert.equal((await w.ask({ ...press, approved: 'rule' })).code, 'BLOCKED');
  const again = (await w.read(3, bank)).result;
  assert.ok((await w.ask({ ...press, doc: again.doc, approved: true })).ok);
});

test('A wish for a site ends with a new one, with a question from Bob, and after two minutes', async (t) => {
  const w = browser(t);
  await w.ui('intend', { what: 'site', origins: [A], choice: 'always' });
  await w.ui('intend', { what: 'site', origins: [B], choice: 'always' });
  w.granted.add(A + '/*');
  await w.s.reconcile();
  assert.equal((await w.state()).site.permission, 'ask');
  assert.deepEqual([...w.granted], [], 'a permission that nobody asked for is given back');
  await w.read();
  const ticket = w.panels[0].url.split('#')[1], sender = { id: 'fixture', url: w.panels[0].url, tab: w.panels[0] };
  await w.ui('intend', { what: 'site', origins: [A], choice: 'always' });
  await w.s.ui({ type: 'inspect', ticket }, sender);
  w.granted.add(A + '/*');
  assert.ok((await w.s.ui({ type: 'choose', ticket, choice: 'once' }, sender)).ok);
  assert.equal(w.store[A], undefined, 'Only this time does not become Always');
  await w.ui('intend', { what: 'site', origins: [B], choice: 'always' });
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 130000 });
  w.granted.add(B + '/*');
  await w.s.reconcile();
  assert.equal(w.store[B], undefined);
});

test('Sites from before version 7 keep asking about each step until the person has been told', async (t) => {
  const w = browser(t, { stored: { [A]: 'always' }, granted: [A + '/*'] });
  assert.deepEqual((await w.state()).early, [A]);
  const old = (await w.read()).result;
  assert.equal(old.free, undefined);
  assert.equal((await w.ask({ op: 'click', tabId: 1, origin: A, doc: old.doc, ref: 1, approved: 'rule' })).code, 'BLOCKED');
  await w.ui('agree');
  assert.equal((await w.read()).result.free, true);
  assert.deepEqual((await w.state()).early, []);
});

test('Only this time never does a step without a question', async (t) => {
  const w = browser(t);
  await w.read();
  const ticket = w.panels[0].url.split('#')[1];
  w.granted.add(A + '/*');
  w.get(1).active = false;
  await w.s.ui({ type: 'choose', ticket, choice: 'once' }, { id: 'fixture', url: w.panels[0].url, tab: w.panels[0] });
  assert.equal(w.get(1).active, true, 'and the page is in front again');
  const { result } = await w.read();
  assert.equal(result.free, undefined);
  assert.equal((await w.ask({ op: 'click', tabId: 1, origin: A, doc: result.doc, ref: 1, approved: 'rule' })).code, 'BLOCKED');
});

test('A link that Bob pressed may lead to another site under All sites. When the tab goes elsewhere by itself he stops', async (t) => {
  const w = browser(t);
  await w.allow(EVERY);
  const { doc } = (await w.read()).result;
  assert.ok((await w.ask({ op: 'click', tabId: 1, origin: A, doc, ref: 2, approved: 'rule' })).ok);
  w.get(1).url = B + '/next';
  await w.s.changed(1, { url: B + '/next' }, w.get(1));
  assert.deepEqual(w.events, []);
  assert.ok((await w.read(1, B)).ok);
  w.get(1).url = A + '/list';
  await w.s.changed(1, { url: A + '/list' }, w.get(1));
  assert.deepEqual(w.events, [{ event: 'stop', tabId: 1 }]);
});

test('A tab is found by words, and shown only while it is still the same page of the same site', async (t) => {
  const w = browser(t);
  w.tab(3, 'https://bank.example.org/letters', { title: 'Letters' }), w.tab(4, B + '/x', { title: 'Letters', incognito: true });
  const { tabs, more } = (await w.ask({ op: 'find', words: 'the letters tab' })).result;
  assert.equal(more, true, 'he hears that another fits, and not which');
  assert.deepEqual(tabs, [{ tabId: 2, origin: B, doc: tabs[0].doc, active: false, permission: 'ask' }]);
  assert.doesNotMatch(JSON.stringify([tabs, more]), /editor|bank|Letters/);
  const aim = { op: 'show', tabId: 2, origin: B, doc: tabs[0].doc };
  assert.equal((await w.ask({ ...aim, doc: 'b5429595-986c-48e5-8c24-940a93cc30bf' })).code, 'STALE');
  assert.equal((await w.ask({ ...aim, tabId: 1 })).code, 'STALE');
  assert.ok((await w.ask(aim)).ok);
  assert.equal(w.get(2).active, true);
  w.get(2).url = B + '/elsewhere';
  assert.equal((await w.ask(aim)).code, 'STALE');
  await w.ui('never', { origins: [B] });
  assert.deepEqual((await w.ask({ op: 'find', words: 'letters' })).result, { tabs: [], more: true });
});

test('Closing needs a yes, except for a tab that Bob opened and that is still where he opened it', async (t) => {
  const w = browser(t);
  const only = async (words) => { const { tabs } = (await w.ask({ op: 'find', words })).result; assert.equal(tabs.length, 1, words); return tabs[0]; };
  const shut = (v, approved) => w.ask({ op: 'shut', tabId: v.tabId, origin: v.origin, doc: v.doc, approved });
  const letters = await only('letters');
  assert.equal((await shut(letters, 'rule')).code, 'BLOCKED');
  assert.ok(w.get(2));
  w.closing = () => false; // the page asks something first
  assert.equal((await shut(letters, true)).code, 'ASKING');
  w.closing = () => true;
  assert.ok((await shut(letters, true)).ok);
  assert.equal(w.get(2), undefined);
  assert.equal((await w.ask({ op: 'open', url: 'https://bank.example.org/' })).code, 'BLOCKED');
  assert.equal((await w.ask({ op: 'open', url: 'http://plain.example.org/' })).code, 'BLOCKED');
  const opened = await w.ask({ op: 'open', url: 'https://maps.example.org/oslo' });
  assert.ok(opened.ok);
  assert.ok((await shut(await only('maps'), 'rule')).ok);
  await w.ask({ op: 'open', url: 'https://maps.example.org/oslo' });
  w.get(w.tabs.at(-1).id).url = 'https://moved.example.org/';
  assert.equal((await shut(await only('moved'), 'rule')).code, 'BLOCKED');
});

test('What somebody types is understood as a site, or refused in words that say why', () => {
  for (const [said, host, also = ''] of [
    ['nytimes.com', 'nytimes.com', 'www.nytimes.com'], ['https://www.nytimes.com/section/x?y=1', 'www.nytimes.com', 'nytimes.com'], ['docs.google.com', 'docs.google.com'],
    ['  NYTimes.com/ ', 'nytimes.com', 'www.nytimes.com'], ['bbc.co.uk', 'bbc.co.uk', 'www.bbc.co.uk'], ['Look at https://en.wikipedia.org/wiki/Bob.', 'en.wikipedia.org'], ['<https://example.org/a>', 'example.org', 'www.example.org'],
  ]) {
    const it = understand(said);
    assert.deepEqual([it.ok, it.host, it.also], [true, host, also], said);
  }
  for (const [said, why, instead] of [
    ['', /Type or paste/], ['new york times', /not one address/], ['nytimes', /ending/], ['http://example.org/a', /not protected/, 'example.org'], ['http://192.168.1.1', /own network/], ['localhost:3000', /own network/],
    ['printer.local', /own network/], ['8.8.8.8', /number/], ['chrome://settings', /browser itself/], ['file:///C:/a.html', /file on this PC/], ['C:\\a.html', /file on this PC/], ['me@example.org', /e-mail/],
    ['ftp://example.org', /https/], ['https://example.org:8443', /usual address/], ['https://me:key@example.org/', /name or a password/, 'example.org'], ['https://аррӏе.com', /other letters/], ['a.com b.com', /not one address/], ['..', /not (?:an|the) address/],
  ]) {
    const it = understand(said);
    assert.equal(it.ok, false, said);
    assert.match(it.why, why, said);
    assert.equal(it.instead, instead, said);
  }
  assert.equal(understand('paypal.com').what, 'a payment site');
  assert.equal(kindOf('www.nhs.uk'), 'health');
});

test('A headline about a private thing is no private page, and what a page does counts wherever it stands', () => {
  const fine = [['/2026/12/how-the-new-hospital-was-built', 'How the new hospital was built in three years | News'], ['/blog/why-we-moved-our-bank-to-the-river', 'Why we moved'], ['/list?sort=price', 'Shoes']];
  const out = [['/patient/7', 'x'], ['/a', 'Health'], ['/a', 'My wallet - Shop'], ['/account/sign-in', 'x'], ['/2026/how-to-reset-your-password-in-five-steps', 'x'], ['/a', 'Everything about online banking in one long headline'], ['/a', 'Zahlung'], ['/passport', 'x']];
  for (const [path, title] of fine) assert.equal(privateAddress(A + path, title), '', path + title);
  for (const [path, title] of out) assert.notEqual(privateAddress(A + path, title), '', path + title);
  assert.equal(safeOrigin({ id: 1, incognito: false, url: 'https://www.my.gov.au/' }), '');
});

test('The words for a tab have to be all there', () => {
  assert.ok(fits('the you tube tab', 'Music', 'www.youtube.com'));
  assert.ok(fits('calendars', 'My Calendar', 'calendar.example.org'));
  assert.ok(fits('', 'Anything', 'example.org'));
  for (const said of ['mail from anna', 'cal', 'the']) assert.ok(!fits(said, 'Inbox - Mail', 'mail.example.org'), said);
});
