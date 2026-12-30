'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const install = require('../src/main/parts/guard');
const { Mail } = require('../src/main/connect/mail');
const { Downloads } = require('../src/main/web/download');
const { Helper } = require('../src/main/web/helper');

function start(t, { box, fetch, once } = {}) {
  const root = fs.mkdtempSync(path.join(process.env.BOB_TEST_HOME, 'test-guard-'));
  const captures = [], opened = [], charged = [], models = [], urls = [], bars = [], notices = [];
  const visible = { on: true }, powerMonitor = new EventEmitter();
  const win = Object.assign(new EventEmitter(), {
    isVisible: () => visible.on, isFocused: () => visible.on, isDestroyed: () => false,
    setContentProtection: (value) => captures.push(value), webContents: new EventEmitter(),
  });
  const mail = new Mail({ accounts: () => [{ address: 'reader@example.org', id: 1, name: 'Test', box }] });
  let page, route, quit;
  const talk = Object.assign(new EventEmitter(), { use(fn) { route = fn; }, active: true, addCost(...v) { charged.push(v); } });
  const front = { title: 'PayPal', exe: 'chrome', id: 741 };
  const ctx = {
    talk, app: { getPath: () => root }, electron: { powerMonitor }, settings: { key: () => true },
    windows: () => ({ island: 'island' }), send: (_, channel, data) => { assert.equal(channel, 'caption'); notices.push(data); },
    home: { window: () => win, page: (_, fn) => { page = fn; }, open: (name) => opened.push(name), tell() {} },
    onQuit: (fn) => { quit = fn; }, parts: { connections: { mail } },
    agent: {
      spent: 0, limit: 1, thrift: { pick: () => ({ model: 'test' }), cost: () => 0.01 },
      socket: { once: async (body, options) => {
        models.push(body);
        if (once) return once(body, options);
        options.onDelta('text', '{"level":0,"reason":"none"}');
        return {};
      } },
    },
    input: { front: () => front, windowInfo: () => ({}) },
    uia: {
      address: async (...args) => { bars.push(args); return { address: 'https://wrong.example.com/private?secret=omitted', hidden: false }; },
      surroundings: async () => ({ items: [{ name: 'PRIVATE-FIELD', password: true }, { type: 50020, name: 'Sign in' }] }),
    },
  };
  const part = install(ctx, { fetch: async (url, opts) => {
    urls.push(url);
    if (fetch) return fetch(url, opts);
    return new Response(JSON.stringify({ ldhName: 'example.net', events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 2 * 86400000).toISOString() }] }));
  } });
  t.after(quit);
  const { session } = page.enter();
  const call = (op, args) => page[op]({ session, ...args });
  return { part, call, page, route, quit, root, visible, win, captures, opened, charged, models, urls, bars, notices, mail, powerMonitor, talk, front, ctx };
}
const danger = { page: { title: 'Microsoft', password: true }, url: 'https://wrong.example.org' };

test('the automatic check is never switched on by voice, by the start or without focus; what one asks works without it', async (t) => {
  const { part, call, route, root, visible, captures, bars, urls, models, opened, mail, quit } = start(t);
  assert.equal(part.enabled(), false);
  assert.equal(part.browser(danger), null);
  assert.equal(mail.guard, null);
  assert.deepEqual(captures, [true]);
  assert.equal(route.match('check this page'), null);
  assert.equal(route.match('scan this page'), null);
  assert.equal(route.match('is this real?', { practice: true }), null);
  assert.ok(route.match('check this message for phishing'));
  await route.match('Turn on scam guard').run();
  assert.equal(call('state').enabled, false);
  assert.deepEqual([opened.length, bars.length], [1, 0], 'nothing is looked at before somebody asks');
  // Asked, he looks at this one page, and only then.
  const asked = await route.match('Is this real?').run();
  assert.match(asked.answer, /^Stop\. This says it is PayPal, but the address belongs to someone else\.$/);
  assert.equal(call('state').enabled, false);
  assert.deepEqual(opened, ['guard', 'guard']);
  assert.equal(bars.length, 2, 'the address is read twice, in case the page changes meanwhile');
  assert.equal(urls.length + models.length, 0);
  assert.equal(call('check', { text: 'https://paypa1.test/login' }).items[0].level, 2);
  call('clear');
  assert.equal(part.browser(danger), null, 'pages he opens himself wait for the switch');
  assert.deepEqual(fs.readdirSync(root), []);
  visible.on = false;
  assert.throws(() => call('check', { text: 'example.org' }), /front/);
  assert.throws(() => call('toggle', { on: true }), /front/);
  visible.on = true;
  assert.throws(() => call('toggle', { on: 'true' }), /on or off/);
  assert.deepEqual(fs.readdirSync(root), []);
  call('toggle', { on: true });
  assert.equal(part.browser(danger).level, 2);
  assert.equal(opened.length, 3);
  assert.equal(part.browser(danger).level, 2);
  assert.equal(opened.length, 3, 'repeated observations are silent');
  assert.equal(call('state').items.length, 1);
  assert.deepEqual(fs.readdirSync(root), ['scam-guard.json']);
  assert.equal(fs.readFileSync(path.join(root, 'scam-guard.json'), 'utf8'), '{"enabled":true}');
  await route.match('turn off scam guard').run();
  assert.equal(part.enabled(), false);
  assert.equal(call('state').items.length, 0);
  assert.equal(mail.guard, null);
  assert.equal(fs.readFileSync(path.join(root, 'scam-guard.json'), 'utf8'), '{"enabled":false}');
  quit();
  assert.deepEqual(captures, [true, false]);
});

test('“Is this real?” says the verdict; asking OpenAI needs exact consent, once, and never softens it', async (t) => {
  const { route, call, page, models, urls, charged, visible, bars } = start(t);
  call('toggle', { on: true });
  const match = await route.match('Is this real?').run();
  assert.match(match.answer, /Stop/);
  assert.doesNotMatch(match.answer, /wrong\.example/);
  const state = page.enter(), { session, select } = state;
  assert.equal(bars.length, 2);
  assert.deepEqual(Object.keys(select), ['id'], 'no preview opens by itself');
  const id = select.id;
  assert.throws(() => call('state'), /front/);
  const grant = page.prepare({ session, id, kind: 'model' });
  assert.equal(grant.recipient, 'OpenAI');
  assert.match(grant.payload, /wrong\.example\.com/);
  assert.doesNotMatch(grant.payload + JSON.stringify(state), /private|omitted|secret|PRIVATE-FIELD/i);
  assert.equal(models.length + urls.length, 0);
  const args = { session, token: grant.token };
  visible.on = false;
  await assert.rejects(page.send(args), /front/);
  visible.on = true;
  await assert.rejects(page.send({ session, token: 'invalid' }), /would send/);
  assert.equal(models.length, 0);
  const next = await page.send(args);
  assert.equal(models[0].input[0].content[0].text, grant.payload);
  assert.equal(next.items[0].model.level, 0);
  assert.equal(next.items[0].level, 2);
  assert.equal(charged.length, 1);
  await assert.rejects(page.send(args), /would send/);
  assert.equal(models.length, 1);
  assert.equal(urls.length, 0);
});

test('mail links checked before responding and domain consent refers to the actual link', async (t) => {
  let reads = 0;
  const box = {
    list: async () => [{ ref: { id: 23 }, from: { address: 'news@studio.example.org' }, reply: [{ address: 'contact@example.org' }], subject: 'Meeting', date: 1000 }],
    read: async (_, inspect) => {
      reads++;
      inspect?.('<a href="https://click.example.net/PRIVATE-URL">https://studio.example.org</a>');
      return { text: 'The meeting is tomorrow.', files: [] };
    },
  };
  const { call, mail, urls, models, route } = start(t, { box });
  const { mails: [m] } = await mail.list();
  await mail.read(m.n); // The plain body is already cached before opt-in.
  call('toggle', { on: true });
  assert.equal(reads, 1);
  const item = await mail.read(m.n);
  assert.doesNotMatch(JSON.stringify(item), /click\.example|PRIVATE-URL/);
  const [out] = call('state').items;
  assert.equal(out.level, 2);
  assert.equal(out.address, 'click.example.net');
  assert.equal(out.domain, 'example.net');
  assert.deepEqual(out.domains, ['click.example.net']);
  assert.equal(out.sender, 'news@studio.example.org');
  assert.deepEqual(out.replies, ['contact@example.org']);
  await assert.rejects(mail.write({ reply: m.n, text: 'Yes' }), /Scam guard stopped this reply/);
  assert.equal(reads, 2, 'the original was checked once, then the guard reused its local result');
  assert.match((await route.match('Is this email a scam?').run()).answer, /Stop/);
  const grant = call('prepare', { id: out.id, kind: 'registry' });
  assert.equal(grant.payload, 'example.net');
  assert.equal(grant.recipient, 'rdap.verisign.com');
  assert.equal(urls.length + models.length, 0);
  const next = await call('send', { token: grant.token });
  assert.equal(next.items[0].ageDays, 2);
  assert.deepEqual(urls, ['https://rdap.verisign.com/net/v1/domain/example.net']);
  const model = call('prepare', { id: out.id, kind: 'model' });
  assert.doesNotMatch(model.payload, /PRIVATE|@/);
  assert.equal(JSON.parse(model.payload).checkedDomain, 'example.net');
  call('cancel');
  await assert.rejects(call('send', { token: model.token }), /would send/);
  assert.equal(models.length, 0);
});

test('automatic Windows scan halts only a matching active task and needs no network', async (t) => {
  const { call, front, ctx, bars, urls, models } = start(t);
  ctx.isWin = true;
  ctx.input.raw = { frontWindow: () => front };
  ctx.input.front = () => ({ id: 108, exe: 'editor' });
  ctx.input.foreground = () => BigInt(front.id);
  ctx.agent.running = true;
  let stopped = 0, timeout;
  ctx.agent.halt = () => stopped++;
  const observed = new Promise((resolve, reject) => {
    ctx.home.open = resolve;
    timeout = setTimeout(() => reject(new Error('no automatic warning')), 5000);
  });
  t.after(() => clearTimeout(timeout));
  assert.equal(bars.length, 0);
  call('toggle', { on: true });
  assert.equal(await observed, 'guard');
  assert.equal(stopped, 1);
  assert.equal(bars.length, 2);
  assert.equal(call('state').items[0].origin, 'Current browser');
  assert.equal(urls.length + models.length, 0);
});

test('“Is this real?” after a warning uses the selected address when Guard has focus', async (t) => {
  const { call, ctx, route, page, bars, urls, models } = start(t);
  ctx.input.raw = { frontWindow: () => ({ id: 22, title: 'Bob', exe: 'electron' }) };
  call('toggle', { on: true });
  const one = call('check', { text: 'login.paypal.com.example.org' }).items[0];
  call('check', { text: 'example.net' });
  call('select', { id: one.id });
  await route.match('Is this real?').run();
  const state = page.enter();
  assert.deepEqual(state.select, { id: one.id });
  assert.equal(bars.length + urls.length + models.length, 0);
});

test('a model call can be stopped in flight and cannot be repeated with the same consent', async (t) => {
  const { call, models, talk } = start(t, {
    once: (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
  });
  call('toggle', { on: true });
  const { id } = call('check', { text: 'example.org' }).items[0];
  const { token } = call('prepare', { kind: 'model', id });
  const waiting = call('send', { token });
  talk.emit('stopped');
  await assert.rejects(waiting, /stopped/);
  await assert.rejects(call('send', { token }), /would send/);
  assert.equal(models.length, 1);
  assert.equal(call('state').items[0].model, undefined);
});

test('an urgent change on the same page escalates the quiet warning even when the reason stays the same', (t) => {
  const { call, part, opened, notices } = start(t);
  call('toggle', { on: true });
  const visit = (text) => part.browser({ url: 'https://help.example.org', page: { lines: [{ p: [text] }] } });
  assert.equal(visit('Install remote access software.').level, 1);
  assert.equal(notices.length, 1);
  assert.equal(visit('Urgent! Install remote access software.').level, 2);
  assert.deepEqual(opened, ['guard']);
});

test('quiet warning, stopped transfer, rest, reactivation and cache limits', (t) => {
  const { call, part, notices, mail, talk } = start(t);
  call('toggle', { on: true });
  assert.equal(part.browser({ url: 'example.org/setup.exe', download: true }).level, 1);
  assert.equal(notices[0].kind, 'say');
  assert.match(notices[0].text, /Have a second look.*example.org/);
  const events = [];
  const transfers = new Downloads({
    of: () => ({ alive: true, url: 'https://store.example.org', offered: (m) => events.push(m) }),
    inspect: part.browser, ask: () => assert.fail('must stop before approval'),
  });
  transfers.receive({ preventDefault: () => events.push('prevented') }, {
    getURL: () => 'https://rnicrosoft.test/danger.exe', getFilename: () => 'test.exe', getTotalBytes: () => 20,
  }, { id: 1 });
  assert.deepEqual(events, ['prevented', { stopped: true }]);
  assert.equal(transfers.pending.size, 0);
  talk.active = false;
  talk.emit('state', { state: 'off' });
  assert.equal(call('state').items.length, 0);
  assert.equal(mail.guard, null);
  assert.equal(part.browser(danger), null);
  talk.active = true;
  talk.emit('state', { state: 'ready' });
  assert.ok(mail.guard);
  for (let i = 0; i < 12; i++) call('check', { text: i + '.example.org' });
  assert.equal(call('state').items.length, 8);
  assert.throws(() => call('check', { text: 'https://login:password@example.org' }), /password/);
  assert.equal(call('clear').items.length, 0);
});

test('locking during a lookup aborts the transport and prevents a stale result', async (t) => {
  const { call, powerMonitor, mail } = start(t, {
    fetch: (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
  });
  call('toggle', { on: true });
  const { id } = call('check', { text: 'example.com' }).items[0];
  const { token } = call('prepare', { kind: 'registry', id });
  const waiting = call('send', { token });
  powerMonitor.emit('lock-screen');
  await assert.rejects(waiting, /stopped/);
  assert.equal(call('state').items.length, 0);
  assert.equal(mail.guard, null);
  assert.throws(() => call('check', { text: 'example.org' }), /front/);
  powerMonitor.emit('unlock-screen');
  assert.ok(mail.guard);
  await assert.rejects(call('send', { token }), /would send/);
});

test('a guard stop aborts web search fallback, parallel pages and pagination before the next model turn', async () => {
  const stop = Object.assign(new Error('Scam guard stopped this page.'), { cancelled: true });
  const visits = [];
  const helper = new Helper({
    browser: { open: () => ({ go: async (url) => { visits.push(url); throw stop; } }) },
    ask: async () => assert.fail('the model should not be called after a guard stop'),
  });
  await assert.rejects(helper.run('Check prices', new AbortController().signal, '', 'search prices'), (e) => e === stop);
  assert.equal(visits.length, 1);
  await assert.rejects(helper.do_go({ urls: ['https://example.org', 'https://example.net'] }), (e) => e === stop);
  assert.equal(visits.length, 3);
  // Pagination ordinarily returns partial results when there is no next page.
  helper.onward = () => 2;
  helper.do_click = async () => { throw stop; };
  helper.lines = () => 'Page 1';
  helper.page.tab.run = async () => ({ keys: ['name'], rows: [{ cells: ['item'] }] });
  await assert.rejects(helper.do_extract({ text: 'row', next: 'more', pages: 2 }), (e) => e === stop);
});

test('a full stop invalidates an earlier download prompt before an answer can replay it', async (t) => {
  const { call, part } = start(t);
  call('toggle', { on: true });
  let answer, offered, sent = 0;
  const tab = { alive: true, url: 'https://example.org', offered: (data) => { offered = data; }, wc: { downloadURL: () => sent++ } };
  const transfers = new Downloads({ of: () => tab, inspect: part.browser, ask: () => new Promise((resolve) => { answer = resolve; }) });
  const receive = () => transfers.receive({ preventDefault() {} }, {
    getURL: () => 'https://example.net/file.pdf', getFilename: () => 'file.pdf', getTotalBytes: () => 88,
  }, { id: 2 });
  receive();
  const pending = offered.answer;
  tab.url = 'https://paypa1.test';
  receive();
  assert.equal(offered.stopped, true);
  answer(true);
  assert.equal(await pending, false);
  assert.equal(sent, 0);
  assert.equal(transfers.pending.size, 0);
});

test('once the age of an address is known, the whole link is judged again and not only its name', async (t) => {
  const { call, urls } = start(t, { fetch: async () => new Response(JSON.stringify({ ldhName: 'example.net', events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 20 * 86400000).toISOString() }] })) });
  const { items: [link] } = call('check', { text: 'https://files.example.net/wp-content/x/open.html' });
  assert.equal(link.level, 1, 'a page hidden in the inner folders');
  const grant = call('prepare', { id: link.id, kind: 'registry' });
  const { items: [after] } = await call('send', { token: grant.token });
  assert.deepEqual(urls, ['https://rdap.verisign.com/net/v1/domain/example.net'], 'only the name leaves the PC');
  assert.equal(after.level, 2, 'the hidden folder and the age count together');
  assert.doesNotMatch(JSON.stringify(after), /wp-content/, 'the page is not given the link back');
});

test('a page that is built inside the link itself gets a clear answer instead of an error', (t) => {
  const { call } = start(t);
  const { items: [item] } = call('check', { text: 'data:text/html,<form><input type=password></form>' });
  assert.equal(item.level, 2);
  assert.equal(item.address, 'data:');
  assert.equal(item.canDate, false);
  assert.throws(() => call('prepare', { id: item.id, kind: 'registry' }), /age/);
});
