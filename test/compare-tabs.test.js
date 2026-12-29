// Independent, synthetic comparisons. The model response is a fixture and every quotation is checked against its own source.
'use strict';
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { EventEmitter } = require('node:events');
const { prepare, verify, display } = require('../src/main/compare-tabs/table');
const { exchange } = require('../src/main/compare-tabs/numbers');
const { saved, current, track } = require('../src/main/compare-tabs/saved');
const { group, options, publicLink, fetchText, identify, tabs, read, closeOthers } = require('../src/main/compare-tabs/sources');
const { browser, A, B, EVERY } = require('./fake-browser');
const { command } = require('../src/main/browser-link/host-wire');
const { channel } = require('../src/main/browser-link/channel');
const part = require('../src/main/parts/compare-tabs');

function pair(left, right, field = 'Price', values = [left, right], title = 'Offer', extra = []) {
  const items = [left, right].map((text, i) => ({ id: String(i), title, text, kind: 'tab', url: A + '/' + i, source: 'work.example.org' }));
  const packet = prepare(items);
  return verify(items, packet, { rows: [[field, values.map((v, i) => [0, v, i ? 'third' : 'seller'])], ...extra] });
}
function ranked(table, label, direction = 'low', months = 12, value) {
  return display({ ...table, months, priority: { label, direction, value } });
}
const sets = [
  ['US laptops', 'Price', '$1,240.99', '$995.90', '1'],
  ['German rent', 'Price', '1.299,50 €', '1.305,10 €', '0'],
  ['French rent', 'Price', '1 350,00 €', '1 310,50 €', '1'],
  ['Spanish flats', 'Price', '900 €/mes', '850 €/mes', '1'],
  ['UK deals', 'Price', '£30.99', '£31', '0'],
  ['CAD plans', 'Price', 'CAD 15', 'CA$12', '1'],
  ['Incompatible currencies', 'Price', 'EUR 20', 'USD 12', null],
  ['Unclear dollar zone', 'Price', '$9', 'CAD 11', null],
  ['Unlike billing', 'Price', '$12/month', '$100/year', null],
  ['Discounted service', 'Price', 'from $5', '$10', null],
  ['Luggage', 'Size', '800 g', '1 kg', '0'],
  ['Monitors', 'Size', '22 inches', '50 cm', '1'],
  ['Flats', 'Size', '1000 sq ft', '90 m²', '1'],
  ['Bottles', 'Size', '500 ml', '1 L', '0'],
  ['Storage', 'Size', '1 TB', '512 GB', '1'],
  ['TV warranty', 'Warranty', '2 years', '24 months', null],
  ['German warranty', 'Warranty', '2 Jahre', '12 Monate', '1'],
  ['Spanish return policy', 'Returns', '14 días', '30 días', '0'],
  ['French course', 'Duration', '3 semaines', '15 jours', '1'],
  ['Training duration', 'Duration', '2 hours', '90 min', '1'],
  ['Flat bedrooms', 'Bedrooms', '3', '4', '0'],
  ['Mixed dimensions', 'Size', '2 kg', '5 cm', null],
  ['Customer scores', 'Rating', '4.7/5', '9.6/10', '0'],
  ['Review volume', 'Rating count', '1,200', '800', '1'],
  ['German courses', 'Duration', '100 Stunden', '90 Stunden', '1'],
  ['Job pay', 'Salary', '$100,000/year', '$95,000/year', '1'],
  ['Apartment deposits', 'Deposit', '€1.000,00', '€1.100,00', '0'],
];
for (const [title, field, a, b, winner] of sets) test('Comparable evidence · ' + title, () => {
  const shown = ranked(pair(a, b, field, [a, b], title), field);
  assert.equal(shown.best, winner);
  assert.ok(shown.reason);
  assert.equal(shown.columns.find((c) => c.id === '0').cells[field].by, 'Seller');
  assert.equal(shown.columns.find((c) => c.id === '1').cells[field].by, 'Third party');
});

test('Sold out, agotado, ausverkauft and épuisé overrule a cheaper price even if omitted by the model', () => {
  for (const word of ['Sold out', 'Agotado', 'Ausverkauft', 'Épuisé', 'Out of stock']) {
    const t = pair('$1\n' + word, '$10', 'Price', ['$1', '$10']);
    assert.equal(ranked(t, 'Price').best, '1', word);
    assert.equal(t.columns[0].cells.Availability.quote, word);
  }
  assert.equal(ranked(pair('$1 sold out', '$10 sold out', 'Price', ['$1', '$10']), 'Price').best, null);
});
test('A monthly fee buried in fine print changes the total and choice, including shipping', () => {
  const t = pair('Price $10.\nShipping $2.\nRequired monthly fee: $8.', 'Price $50.', 'Price', ['$10', '$50'], 'Offer', [['Shipping', [[1, '$2', 'seller'], null]]]);
  const short = ranked(t, 'Total', 'low', 1), long = ranked(t, 'Total', 'low', 12);
  assert.equal(short.columns[0].cells.Total.q.n, 20);
  assert.equal(long.columns[1].cells.Total.q.n, 108);
  assert.equal(short.best, '0');
  assert.equal(long.best, '1');
  assert.match(long.reason, /trade-off/);
  assert.equal(ranked(pair('$4/month', '$45/year'), 'Total', 'low', 12).best, '1');
  assert.equal(ranked(pair('$4/month', '$45/year'), 'Total', 'low', 13).best, '0');
  assert.equal(ranked(pair('$10\nRequired monthly fee applies.', '$20', 'Price', ['$10', '$20']), 'Total').best, null);
});
test('A shorter stay still incurs a confirmed minimum contract term, with the quote kept for review', () => {
  const t = pair('Price $10/month.\nMinimum commitment 12 months.', '$20/month', 'Price', ['$10/month', '$20/month'], 'Plan',
    [['Contract', [[1, '12 months', 'seller'], null]]]);
  const result = ranked(t, 'Total', 'low', 2);
  assert.equal(result.best, '1');
  assert.equal(result.columns[1].cells.Total.q.n, 120);
  assert.match(result.columns[1].cells.Total.quote, /Minimum term 12 months/);
  assert.equal(result.columns[1].cells.Contract.quote, 'Minimum commitment 12 months.');
  assert.equal(ranked(t, 'Total', 'low', 14).columns[0].cells.Total.q.n, 140);
});

test('Only user rates convert money. Source evidence, alert amounts and billing units survive ranking and reset', () => {
  const t = pair('Price €12/month', 'Price USD 14/month', 'Price', ['€12/month', 'USD 14/month']);
  const before = structuredClone(t.columns[0].cells.Price);
  assert.equal(ranked(t, 'Total').best, null);
  t.fx = exchange(t, { unit: 'USD', rates: { EUR: 1.25 } });
  assert.equal(ranked(t, 'Price').best, '1');
  const view = ranked(t, 'Total', 'low', 4);
  assert.equal(view.best, '1');
  const { Price, Total } = view.columns[1].cells;
  assert.equal(Price.q.text, 'USD 15.00/month');
  assert.equal(Price.original, 'EUR 12.00/month');
  assert.equal(Price.quote, before.quote);
  assert.equal(Price.value, before.value);
  assert.equal(Total.q.text, 'USD 60.00');
  assert.equal(Total.original, 'EUR 48.00');
  assert.equal(track(t.columns[0]).q.unit, 'EUR');
  assert.deepEqual(t.columns[0].cells.Price, before);
  t.fx = exchange(t, { unit: 'EUR', rates: { USD: 1 } });
  assert.equal(ranked(t, 'Total').best, '0');
  t.fx = exchange(t, null);
  assert.equal(ranked(t, 'Total').best, null);
});
test('Rates reject partial, mismatched, non-numeric, zero, negative or unrepresentable conversions', () => {
  const t = pair('€12', '$15');
  for (const rates of [{}, { EUR: 1, CAD: 1 }, { CAD: 1 }, { $: 1 }, ...[0, -1, Infinity, NaN, '2', 1e300, 1e-20].map((EUR) => ({ EUR }))]) {
    assert.throws(() => exchange(t, { unit: '$', rates }), /rate|range/);
  }
  assert.throws(() => exchange(t, { unit: 'USD', rates: { EUR: 1 } }), /currency/);
  assert.equal(display(t).fx, undefined);
  const small = pair('€0.29', '$1');
  small.fx = exchange(small, { unit: '$', rates: { EUR: 1.5 } });
  const { Price, Total } = display(small).columns[0].cells;
  assert.equal(Price.q.n, .44);
  assert.equal(Total.q.n, Price.q.n);
});
test('Shipping, setup and monthly charges in different currencies use the same rates and round only the final total', () => {
  const t = pair('USD 20\nShipping £2\nSetup €4\nMonthly service charge of €1.', 'USD 40', 'Price', ['USD 20', 'USD 40'], 'Plan',
    [['Shipping', [[1, '£2'], null]], ['Setup fee', [[2, '€4'], null]]]);
  assert.equal(ranked(t, 'Total').best, null);
  t.fx = exchange(t, { unit: 'USD', rates: { EUR: 1.125, GBP: 1.5 } });
  const short = ranked(t, 'Total', 'low', 2);
  assert.equal(short.best, '0');
  assert.equal(short.columns[0].cells.Total.q.n, 29.75);
  assert.match(short.columns[0].cells.Total.quote, /EUR 1.00\/month × 2 × 1.125/);
  assert.equal(ranked(t, 'Total', 'low', 12).best, '1');
});
test('Omitted subscriptions, ambiguous monthly costs and full billing periods', () => {
  for (const fee of ['Monthly membership fee of $4', 'Subscription $4 each month', 'Plus $4 a month', 'Required charge $4 every month']) {
    const t = pair('$10\n' + fee, '$30', 'Price', ['$10', '$30']);
    assert.equal(ranked(t, 'Total', 'low', 3).columns[0].cells.Total.q.n, 22, fee);
  }
  for (const fee of ['A monthly service charge applies', 'Monthly fee varies', '$4/month', 'Mandatory monthly fee $3\nMembership $4 per month']) {
    const t = pair('$10\n' + fee, '$30', 'Price', ['$10', '$30']);
    assert.equal(ranked(t, 'Total').best, null, fee);
  }
  const t = pair('£1/week', '£40/year');
  assert.equal(display({ ...t, months: 1 }).columns[0].cells.Total.q.n, 5);
  assert.equal(display({ ...t, months: 13 }).columns[1].cells.Total.q.n, 80);
});
test('Unknown or ungrounded facts stay empty, including invented numerals, partial amounts and misplaced quotes', () => {
  const t = pair('$120.50', '$10', 'Price', ['$120', '$10'], 'Jobs', [
    ['Rating', [[1, '5/5'], [0, '$120.50']]], ['Returns', [[0, '10'], [0, '1']]], ['Warranty', [[0, '$12'], null]],
    ['__proto__', [[0, '$120.50'], [0, '$10']]], ['Size', [[0, '50'], [0, '0']]],
  ]);
  assert.deepEqual(Object.keys(t.columns[0].cells), []);
  assert.deepEqual(Object.keys(t.columns[1].cells), ['Price']);
  assert.equal(ranked(t, 'Price').best, null);
  assert.ok(t.labels.includes('Benefits'));
});
test('Mixed categories get specific rows, custom rows, literal priorities and folded equivalents', () => {
  const items = ['Apartment', 'Job', 'Course'].map((title, i) => ({ title, id: String(i), text: ['Paris\n1 kg', 'Rome\n1000 g', 'Rome\n1 kg'][i] }));
  const packet = prepare(items);
  for (const name of ['Deposit', 'Salary', 'Certificate', 'Rating count', 'Contents', 'Contract']) assert.ok(packet.labels.includes(name));
  const t = verify(items, packet, { rows: [['Campus', [[0, 'Paris'], [0, 'Rome'], [0, 'Rome']]], ['Size', [[1, '1 kg'], [1, '1000 g'], [1, '1 kg']]]] });
  assert.ok(display(t).rows.find((r) => r.label === 'Size').same);
  assert.equal(ranked(t, 'Campus', 'match', 12, 'Paris').best, '0');
  assert.equal(ranked(t, 'Campus', 'match', 12, 'Rome').best, null);
});
test('Group titles locally, cap selections, remove secrets and accept only public passive links', async () => {
  const items = options('Apartment 1\nFlat 2\nJob 1\nJob 2\nCourse 1\nCurso 2').map(identify);
  assert.deepEqual(group(items).map((g) => g.name), ['Homes', 'Jobs', 'Courses']);
  assert.throws(() => prepare([...items, ...items]), /eight/);
  assert.equal(options('https://a.example/item https://b.example/page', true).length, 2);
  assert.equal(options('password is example\nSmall pack\nLarge pack').length, 2);
  for (const bad of ['https://localhost/a', 'file:///tmp/a', 'http://shop.example', 'https://shop.example/checkout', 'https://shop.example/a?token=x', 'https://127.0.0.1/item', 'https://user:pw@shop.example/']) assert.equal(publicLink(bad), '');
  const signal = new AbortController().signal;
  const body = await fetchText(A, signal, async (url) => url.endsWith('robots.txt') ? { status: 404 } : { status: 200, headers: { 'content-type': 'text/html' }, text: '<form>password</form><script>buy()</script><p>price €12</p>' });
  assert.equal(body.trim(), 'price €12');
  await assert.rejects(fetchText(A, signal, async () => ({ status: 200, text: 'User-agent: *\nDisallow: /' })), /declined/);
});

function rig(t) {
  const win = Object.assign(new EventEmitter(), { isFocused: () => true, isVisible: () => true });
  const folder = fs.mkdtempSync(path.join(home, 'compare-'));
  const ctx = { app: { getPath: () => folder }, agent: { front: () => ({ exe: 'chrome.exe', id: 123, title: 'Work' }), askApproval: async () => ({ yes: true }) },
    talk: Object.assign(new EventEmitter(), { use(skill) { this.skill = skill; } }), settings: { key: () => 'synthetic' },
    input: { windowInfo: () => ({}) }, uia: { address: async () => ({ address: A, hidden: false }) },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
    home: { page: (_, api) => { ctx.api = api; }, window: () => win, open() {}, tell() {} }, parts: {}, onQuit: (fn) => t.after(fn) };
  return ctx;
}
function connect(ctx, w) {
  const host = { request: async (_, body) => {
    const r = await w.ask(command(body));
    if (!r.ok) throw Object.assign(Error(r.code), { code: r.code });
    return r.result;
  } };
  ctx.parts.browserlink = { reach: () => ({ browsers: ['chrome'], ch: channel(ctx, host, { add() {} }, () => {}) }) };
}
test('The real extension and channel isolate the foreground, read only selected tabs and refuse unsafe closes', async (t) => {
  const ctx = rig(t), w = browser(t);
  await w.allow(EVERY);
  w.tab(3, A + '/elsewhere', { windowId: 2 });
  w.tab(4, B + '/private', { incognito: true });
  w.tab(5, B + '/pinned', { pinned: true });
  connect(ctx, w);
  const signal = new AbortController().signal;
  const items = (await tabs(ctx, signal)).map(identify);
  assert.deepEqual(items.map((i) => i.tab.tabId), [1, 2, 5]);
  assert.equal(w.runs.length, 0);
  assert.match((await read(ctx, items[1], signal)).text, /Words/);
  assert.deepEqual(w.runs.map((r) => r.op), ['read']);
  const close = () => closeOthers(ctx, items, items[0].id, signal, () => {});
  ctx.agent.askApproval = async () => ({ yes: false });
  assert.deepEqual(await close(), []);
  ctx.agent.askApproval = async () => ({ yes: true });
  w.get(2).audible = true;
  assert.deepEqual(await close(), []);
  w.get(2).audible = false;
  w.get(2).windowId = 2;
  assert.deepEqual(await close(), []);
  w.get(2).windowId = 1;
  w.get(1).url = A + '/different';
  assert.deepEqual(await close(), []);
  w.get(1).url = A + '/list';
  assert.deepEqual(await close(), [items[1].id]);
  assert.deepEqual(w.tabs.map((v) => v.id), [1, 3, 4, 5]);
  w.s.changed(1, { status: 'loading' }, w.get(1));
  await assert.rejects(read(ctx, items[0], signal), /changed/);
  ctx.uia.address = async () => ({ hidden: true });
  await assert.rejects(tabs(ctx, signal), /verify/);
});
test('A one-time browser grant can be answered and is relinquished after the read', async (t) => {
  const ctx = rig(t), w = browser(t), signal = new AbortController().signal;
  connect(ctx, w);
  const [item] = await tabs(ctx, signal);
  assert.equal(item.tab.permission, 'ask');
  const task = read(ctx, item, signal);
  await new Promise((resolve) => setImmediate(resolve));
  const panel = w.panels[0], ticket = panel.url.split('#')[1];
  w.granted.add(A + '/*');
  const result = await w.s.ui({ type: 'choose', ticket, choice: 'once' }, { id: 'fixture', url: panel.url, tab: panel });
  assert.equal(result.ok, true);
  assert.match((await task).text, /Words/);
  assert.equal((await w.state()).site.permission, 'ask');
});
test('File chooser hands out opaque handles and the worker reads only chosen local documents', async (t) => {
  const ctx = rig(t), folder = ctx.app.getPath();
  const filePaths = ['Oak $20', 'Elm $55'].map((s, i) => {
    const file = path.join(folder, 'product-' + i + '.txt');
    fs.writeFileSync(file, s);
    return file;
  });
  ctx.electron.dialog = { showOpenDialog: async () => ({ filePaths }) };
  part(ctx, { ask: async (_ctx, _prompt, packet) => {
    assert.deepEqual(packet.input, [{ 0: 'Oak $20' }, { 0: 'Elm $55' }]);
    return { rows: [['Price', [[0, '$20'], [0, '$55']]]] };
  } });
  const id = ctx.api.enter(), preview = await ctx.api.add({ id, data: { kind: 'files' } });
  assert.equal(preview.items[0].file, undefined);
  const result = await ctx.api.compare({ id, data: { ids: preview.items.map((x) => x.id) } });
  assert.equal(result.table.columns[0].cells.Price.q.n, 20);
});
test('Leaving during a slow read revokes consent before the model request', async (t) => {
  const ctx = rig(t);
  let finish, sent = false;
  part(ctx, { read: () => new Promise((resolve) => { finish = resolve; }), ask: async () => { sent = true; } });
  const id = ctx.api.enter(), preview = await ctx.api.add({ id, data: { kind: 'list', text: 'A $20\nB $30' } });
  const pending = ctx.api.compare({ id, data: { ids: preview.items.map((x) => x.id) } });
  ctx.api.leave(id);
  finish({ text: 'A $20' });
  await assert.rejects(pending, /stopped/);
  assert.equal(sent, false);
});
test('Alerts are opt-in, match price context, survive reload, deduplicate and stop on removal', async (t) => {
  const ctx = rig(t), messages = [];
  ctx.talk.on('local-caption', (v) => messages.push(v.text));
  const table = pair('Oak $50', 'Pine $10', 'Price', ['$50', '$10']);
  const w = track(table.columns[0]);
  assert.equal(current('Oak €40', w), null);
  assert.equal(current('Pine $40', w), null);
  assert.equal(current('Oak $40\nOak $30', w), null);
  let calls = 0, at = Date.now();
  const store = saved(ctx, { now: () => at, get: async () => { calls++; return 'Oak $40'; } });
  const id = store.put(table);
  await store.poll();
  assert.equal(calls, 0);
  store.watch(id, true);
  await store.poll();
  assert.equal(messages.length, 1);
  assert.equal(saved(ctx).read(id).drops[0].price, '$40.00');
  at += 7 * 3600000;
  await store.poll();
  assert.equal(messages.length, 1);
  store.drop(id);
  assert.deepEqual(store.list(), []);
  await store.poll();
  assert.equal(calls, 4);
});
test('Voice to preview and one extraction, no arbitrary file paths, no rereads or model calls on changing priorities', async (t) => {
  const ctx = rig(t), seen = [], reads = [];
  const api = part(ctx, { read: async (_, item) => { reads.push(item.text); return item; }, ask: async (_ctx, _prompt, packet) => {
    seen.push(packet);
    return { rows: [['Price', [[0, '$90'], [0, '$30']]]] };
  } });
  const id = ctx.api.enter(), call = (op, data = {}) => ctx.api[op]({ id, data });
  const match = (text) => ctx.talk.skill.match(text);
  assert.equal(match('buy the cheapest'), null);
  await match('compare these options: Oak $90 versus Pine $30 versus Ash $50').run();
  const ids = call('view').items.map((i) => i.id);
  assert.equal(ids.length, 3);
  assert.equal(reads.length, 0);
  await assert.rejects(call('compare', { ids: [ids[0], 'file:///a.txt'] }), /again/);
  await assert.rejects(call('compare', { ids: Array(9).fill('x') }), /eight/);
  await call('compare', { ids: ids.slice(0, 2) });
  assert.deepEqual(reads, ['Oak $90', 'Pine $30']);
  assert.doesNotMatch(JSON.stringify(seen), /Ash/);
  assert.equal(call('choose', { label: 'Total', direction: 'low', months: 3 }).table.best, ids[1]);
  for (const months of [0, -1, 121, 2.5, '12', NaN]) assert.throws(() => call('choose', { months }), /120 months/);
  assert.equal(call('view').table.months, 3);
  assert.match(match('highest price').run().answer, /first column/);
  assert.equal(seen.length, 1);
  call('save');
  assert.equal(api.list().length, 1);
  ctx.api.leave(id);
  assert.throws(() => call('view'), /Return/);
  api.drop(api.list()[0].id);
  assert.deepEqual(api.list(), []);
});

test('The usual voice router keeps tab comparisons distinct from document revisions', async (t) => {
  const { route, ctx } = await require('./all-parts').everyone(t);
  ctx.electron.dialog = { showOpenDialog: async () => ({ canceled: true }) };
  for (const request of ['compare my open tabs', 'compare my copied links', 'compare my files', 'compare these options Oak versus Ash']) {
    assert.equal((await route(request)).who, 'compare-tabs', request);
  }
  assert.equal((await route('compare two documents')).who, 'changes');
});

test('Spoken and typed follow-ups go through the session, use local approvals and affect only compared tabs', async (t) => {
  const pages = new Map(), win = rig(t).home.window();
  const { talk, ctx, agent } = await require('./all-parts').everyone(t, { pages, homeWindow: () => win, real: true });
  const w = browser(t);
  await w.allow(EVERY);
  w.tab(3, A + '/unselected');
  const request = w.ask;
  w.ask = (body) => body.op === 'text' ? { ok: true, result: { ok: true, url: w.get(body.tabId).url } } : request(body);
  w.page = ({ origin }) => ({ title: 'Desk', text: origin === A ? 'Oak $25' : 'Elm $15', elements: [], tables: [] });
  connect(ctx, w);
  agent.front = () => ({ id: 123, exe: 'chrome.exe', title: 'Work' });
  ctx.input.windowInfo = () => ({});
  ctx.uia.address = async () => ({ address: A, hidden: false });
  let calls = 0;
  agent.socket.once = async () => {
    calls++;
    return { usage: { input_tokens: 100, output_tokens: 40 }, output: [{ type: 'message', content: [{ text: JSON.stringify({
      rows: [['Price', [[1, '$25'], [1, '$15']]]],
    }) }] }] };
  };
  const api = pages.get('compare-tabs'), id = api.enter(), call = (op, data = {}) => api[op]({ id, data });
  const captions = [];
  talk.on('caption', (caption) => captions.push(caption.text));
  const say = async (text, direct = 'spoken') => {
    captions.length = 0;
    await talk.submit(text, { direct, spoken: direct === 'spoken' });
    return captions.at(-1);
  };
  assert.match(await say('close the others'), /comparison first/);
  assert.ok(!agent.approval);
  await say('compare my open tabs');
  const ids = call('view').items.slice(0, 2).map((i) => i.id);
  await call('compare', { ids });
  const approvals = [];
  agent.on('approval', (a) => {
    approvals.push(a);
    queueMicrotask(() => agent.answer(true, '', a.id));
  });
  assert.match(await say('close the others'), /Which tab should I keep/);
  assert.equal(approvals.length, 0);
  await say('save the table', 'typed');
  assert.equal(call('view').saved.length, 1);
  assert.match(await say('tell me when it gets cheaper'), /lower prices/);
  assert.equal(call('view').status.watching, true);
  assert.match(approvals[0].question, /Check 2 public pages.*every six hours/);
  await say('stop price alerts', 'typed');
  assert.equal(call('view').status.watching, false);
  await say('lowest price');
  await say('close the others');
  assert.equal(approvals.length, 2);
  assert.ok(approvals.every((a) => a.local));
  assert.match(approvals[1].question, /top choice in column 1 \(tab #2 on other.example.org\).*#1 work.example.org/);
  assert.deepEqual(w.tabs.map((v) => v.id), [2, 3]);
  assert.equal(calls, 1);
  api.leave(id);
});

test('Close only after an explicit choice or a clear winner, with the same focused ranking at approval', async (t) => {
  const ctx = rig(t), w = browser(t);
  await w.allow(EVERY);
  connect(ctx, w);
  part(ctx, { read: async (_, item) => ({ text: item.tab.tabId === 1 ? '$20' : '$30' }),
    ask: async () => ({ rows: [['Price', [[0, '$20'], [0, '$30']]]] }) });
  const id = ctx.api.enter(), call = (op, data = {}) => ctx.api[op]({ id, data });
  const preview = await call('add', { kind: 'tabs' });
  await call('compare', { ids: preview.items.map((i) => i.id) });
  const say = (text) => ctx.talk.skill.match(text, { direct: 'typed' }).run();
  assert.match((await say('close the others')).answer, /Which tab/);
  const choose = (direction) => call('choose', { label: 'Price', direction });
  const explicit = 'keep column two and close the others';
  let asked;
  ctx.agent.askApproval = async (question) => { asked = question; return { yes: false }; };
  await say(explicit);
  assert.match(asked, /Keep column 2 \(tab #2 on other.example.org\)/);
  assert.equal(w.tabs.length, 2);
  choose('low');
  ctx.agent.askApproval = async () => { choose('high'); return { yes: true }; };
  assert.match((await say('close the others')).answer, /ask again/);
  assert.equal(w.tabs.length, 2);
  const win = ctx.home.window();
  ctx.agent.askApproval = async () => { win.isFocused = () => false; return { yes: true }; };
  assert.match((await say('close the others')).answer, /ask again/);
  assert.equal(w.tabs.length, 2);
  win.isFocused = () => true;
  ctx.agent.askApproval = async () => ({ yes: true });
  assert.match((await say(explicit)).answer, /closed 1/);
  assert.deepEqual(w.tabs.map((item) => item.id), [1], 'keep the second displayed column, even after sorting');
});

test('A fresh direct request, focused table and explicit permission are required to save and start alerts', async (t) => {
  const ctx = rig(t), win = ctx.home.window();
  const api = part(ctx, { read: async (_, item) => ({ url: item.url, text: '$25' }),
    ask: async () => ({ rows: [['Price', [[0, '$25'], [0, '$25']]]] }) });
  const match = (text, info = {}) => ctx.talk.skill.match(text, { direct: 'spoken', ...info });
  const watch = 'tell me when it gets cheaper', wishes = [watch, 'save the table', 'close the others', 'stop price alerts'];
  for (const text of wishes) assert.equal(match(text), null);
  const id = ctx.api.enter(), call = (op, data = {}) => ctx.api[op]({ id, data });
  const preview = await call('add', { kind: 'list', text: A + '/desk\n' + B + '/desk' });
  await call('compare', { ids: preview.items.map((i) => i.id) });
  let approved = false;
  const questions = [];
  ctx.agent.askApproval = async (question) => { questions.push(question); return { yes: approved }; };
  for (const text of wishes) {
    const stale = match(text);
    win.isFocused = () => false;
    assert.equal(match(text), null);
    assert.ok((await stale.run()).failed);
    win.isFocused = () => true;
    win.isVisible = () => false;
    assert.equal(match(text), null);
    win.isVisible = () => true;
    assert.equal(match(text, { practice: true }), null);
    for (const info of [{ direct: null }, { direct: 'task' }, { wasAsked: true }, { running: true }]) assert.ok((await match(text, info).run()).failed);
  }
  assert.equal(questions.length, 0);
  assert.deepEqual(api.list(), []);
  ctx.talk.jobs = { submitting: () => true };
  assert.ok((await match(watch).run()).failed);
  ctx.talk.jobs = null;
  ctx.agent.approval = {};
  assert.ok((await match(watch).run()).failed);
  ctx.agent.approval = null;
  assert.equal(questions.length, 0);
  await match(watch).run();
  assert.match(questions[0], /Save this comparison.*check 2 public pages.*without signing in/);
  assert.deepEqual(api.list(), []);
  approved = true;
  await match(watch).run();
  assert.equal(api.list().length, 1);
  assert.ok(call('view').status.watching);
  await match('stop price alerts').run();
  assert.equal(call('view').status.watching, false);
  ctx.agent.askApproval = async () => { ctx.api.leave(id); return { yes: true }; };
  assert.ok((await match(watch).run()).failed);
  assert.equal(api.list()[0].watching, false);
  for (const text of wishes) assert.equal(match(text), null);
});
