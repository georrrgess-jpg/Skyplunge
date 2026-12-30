// How shops around the world write a price, and what is left blank because it can be read in two ways.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { amounts } = require('../src/main/compare-tabs/amounts');
const { prepare, verify, display } = require('../src/main/compare-tabs/table');
const { saved, track, current } = require('../src/main/compare-tabs/saved');
const { closeOthers, publicLink, fetchText } = require('../src/main/compare-tabs/sources');

// [as written, currency, amount, payments in a year (0 is once)]
const WRITTEN = [
  ['$10', '$', 10, 0], ['$0.125', '$', 0.125, 0], ['$1,299', '$', 1299, 0], ['$1,240.99', '$', 1240.99, 0], ['$1,234,567', '$', 1234567, 0],
  ['US $15', 'USD', 15, 0], ['US$15.50', 'USD', 15.5, 0], ['$15 USD', 'USD', 15, 0], ['USD 1,299', 'USD', 1299, 0], ['$45k', '$', 45000, 0], ['$1.2M', '$', 1200000, 0],
  ['C$15', 'CAD', 15, 0], ['CA$1,299.00', 'CAD', 1299, 0], ['$15 CAD', 'CAD', 15, 0], ['A$20', 'AUD', 20, 0], ['AU$1,020', 'AUD', 1020, 0], ['NZ$8', 'NZD', 8, 0],
  ['HK$1,299', 'HKD', 1299, 0], ['S$20', 'SGD', 20, 0], ['NT$1,200', 'TWD', 1200, 0], ['MX$1,299.00', 'MXN', 1299, 0], ['R$ 1.299,90', 'BRL', 1299.9, 0], ['R$49,90', 'BRL', 49.9, 0],
  ['1.299 €', 'EUR', 1299, 0], ['1.299,50 €', 'EUR', 1299.5, 0], ['€1,299.50', 'EUR', 1299.5, 0], ['1 299,50 €', 'EUR', 1299.5, 0], ['99,- €', 'EUR', 99, 0], ['1.234.567 €', 'EUR', 1234567, 0], ['EUR 20', 'EUR', 20, 0], ['20 Euro', 'EUR', 20, 0],
  ['£1,250.00', 'GBP', 1250, 0], ["CHF 1'299.50", 'CHF', 1299.5, 0], ['CHF 15.-', 'CHF', 15, 0], ['1.299 kr', 'kr', 1299, 0], ['12 zł', 'PLN', 12, 0], ['10 000 Ft', 'HUF', 10000, 0], ['249 Kč', 'CZK', 249, 0],
  ['₹1,25,000', 'INR', 125000, 0], ['₹12,34,567.50', 'INR', 1234567.5, 0], ['₹1.25 lakh', 'INR', 125000, 0], ['₹2 crore', 'INR', 20000000, 0], ['Rs. 1,299', 'Rs', 1299, 0],
  ['¥1,299', 'JPY', 1299, 0], ['JPY 1299', 'JPY', 1299, 0], ['1,299円(税込)', 'JPY', 1299, 0], ['价格 ¥299', '¥', 299, 0], ['RMB 299', 'CNY', 299, 0], ['₩12,000', 'KRW', 12000, 0], ['KWD 1.250', 'KWD', 1.25, 0],
  ['$12/month', '$', 12, 12], ['£850 pcm', 'GBP', 850, 12], ['£9.99 p/m', 'GBP', 9.99, 12], ['€10 im Monat', 'EUR', 10, 12], ['月額980円', 'JPY', 980, 12], ['$30 quarterly', '$', 30, 4], ['$30 per quarter', '$', 30, 4], ['12 €/an', 'EUR', 12, 1], ['$100/year', '$', 100, 1], ['$8 a week', '$', 8, 52],
];
test('prices from many countries are read as they are meant there', () => {
  assert.ok(WRITTEN.length >= 50);
  for (const [text, unit, n, rate] of WRITTEN) {
    const found = amounts(text);
    assert.equal(found.length, 1, text);
    assert.deepEqual([found[0].unit, found[0].n, found[0].rate], [unit, n, rate], text);
    assert.equal(found[0].about || found[0].other, false, text);
  }
});
test('a price that can be read in two ways gets no number at all', () => {
  // Chile or a petrol pump; four digits after a comma; a price for each litre.
  for (const text of ['$1.299', '$1,2345', '1,799 €/l', '$1.299.5']) assert.equal(amounts(text)[0].n, null, text);
  for (const text of ['$120 a night', '$5/member', '$20 each', '€4 per kg', '$30 every 3 months', '$3 for 6 months', '$50 per person', '$10 biweekly']) assert.equal(amounts(text)[0].rate, null, text);
  for (const text of ['from $20', 'starting at $20', '$10-$20', '$10–20', 'ab 20 €', 'up to $20']) assert.equal(amounts(text)[0].about, true, text);
  for (const text of ['Save $20', '$20 off', 'was $20', 'statt 20 €', '-$20', 'free shipping over $50', '$20 or more']) assert.equal(amounts(text)[0].other, true, text);
});

/** Two offers, the first as given, the second a plain one for 500. @returns the table as shown, sorted by total */
function offers(text, rows, title = 'Oak chair') {
  const items = [{ id: 'a', title, kind: 'tab', text }, { id: 'b', title: 'Elm chair', kind: 'tab', text: '$500.00\nFree shipping' }];
  const packet = prepare(items);
  const cell = (v, i) => v && [packet.input[i].findIndex((s) => s.includes(v)), v, 'seller'];
  const table = verify(items, packet, { rows: [...Object.entries(rows).map(([label, v]) => [label, [cell(v, 0), label === 'Price' ? cell('$500.00', 1) : null]])] });
  const shown = display({ ...table, priority: { label: 'Total', direction: 'low' } });
  return { ...shown, a: shown.columns.find((c) => c.id === 'a') };
}
test('a plain price makes a total, and an unclear one leaves it blank', () => {
  assert.equal(offers('$100.00\nIn stock', { Price: '$100.00' }).a.cells.Total.q.n, 100);
  assert.equal(offers('$100.00 incl. VAT', { Price: '$100.00' }).a.cells.Total.q.n, 100);
  for (const [text, price] of [
    ['$100.00 + VAT', '$100.00'], ['$100.00 plus tax', '$100.00'], ['$100.00 excl. GST', '$100.00'], ['$100.00 zzgl. MwSt.', '$100.00'],
    ['$100.00\n+ shipping', '$100.00'], ['$100.00 zzgl. Versand', '$100.00'], ['From $100.00', '$100.00'], ['$100.00 a night', '$100.00'], ['$100.00/member', '$100.00'],
    ['$10.00/month, billed yearly', '$10.00'], ['$10.00/month\nBilled annually', '$10.00'], ['$1.299', '$1.299'], ['$100.00\nMandatory resort fee: $40.00', '$100.00'],
  ]) {
    const r = offers(text, { Price: price });
    assert.equal(r.a?.cells.Total ?? null, null, text);
    assert.equal(r.best, null, text);
  }
});
test('a discount, an old price or “not free shipping” is not taken for what it costs', () => {
  assert.equal(offers('Was $180.00 now $100.00', { Price: '$180.00', Brand: 'now' }).a.cells.Price, undefined);
  assert.equal(offers('Was $180.00 now $100.00', { Price: '$100.00' }).a.cells.Total.q.n, 100);
  assert.equal(offers('Save $20.00 today\n$100.00', { Price: '$20.00', Brand: 'today' }).a.cells.Price, undefined);
  assert.equal(offers('$100.00\nNot free shipping', { Price: '$100.00', Shipping: 'free shipping' }).a.cells.Shipping, undefined);
  assert.equal(offers('$100.00\nFree shipping', { Price: '$100.00', Shipping: 'Free shipping' }).a.cells.Total.q.n, 100);
  // Free from some amount on is worth showing, but no zero in the sum.
  const some = offers('$100.00\nFree shipping on orders over $150', { Price: '$100.00', Shipping: 'Free shipping' }).a;
  assert.equal(some.cells.Shipping.value, 'Free shipping');
  assert.equal(some.cells.Total, null);
});
test('one size that is gone does not make the whole product sold out', () => {
  const sold = (text, title) => offers('$100.00\n' + text, { Price: '$100.00' }, title).a.sold;
  for (const text of ['Size M: sold out', 'Black sold out', 'Pickup unavailable', 'Gift wrapping not available', 'S M L sold out\nAdd to cart', 'Almost sold out', 'Add to cart Size 42 sold out', 'Notify me if sold out'])
    assert.equal(sold(text), false, text);
  for (const text of ['Sold out', 'Buy now Sold out', 'Oak chair is sold out', 'Currently unavailable', 'Ausverkauft', 'Sorry, this item is out of stock.', 'Agotado Avísame', 'Not in stock. Sold out'])
    assert.equal(sold(text), true, text);
  assert.equal(sold('Navy blazer sold out', 'Navy blazer'), true);
});

const at = 'https://work.example.org/oak';
const watched = (line, price) => {
  const items = [{ id: 'a', title: 'Oak', kind: 'tab', text: line, url: at }, { id: 'b', title: 'Pine', kind: 'tab', text: 'Pine $10' }];
  const packet = prepare(items);
  return track(verify(items, packet, { rows: [['Price', [[0, price, 'seller'], [0, '$10', 'seller']]]] }).columns[0]);
};
test('a price alert lives through small changes of the page, and never takes another product for this one', () => {
  const w = watched('Oak chair, black, 40 cm: $50', '$50');
  for (const [text, n] of [['Oak chair, black, 40 cm: $40', 40], ['Oak chair black 40 cm – now only $40', 40], ['Oak chair, black, 40 cm: was $50 now $40', 40], ['Oak chair, black, 40 cm: $40 (1,204 reviews)', 40], ['Oak chair, black, 40 cm: $40\nOak chair, black, 40 cm: $40', 40]])
    assert.equal(current(text, w)?.n, n, text);
  for (const text of ['Oak chair, white, 40 cm: $40', 'Oak chair, black, 30 cm: $40', 'Used oak chair, black, 40 cm: $40', 'Pine chair, black, 40 cm: $40', 'Oak chair, black, 40 cm: from $40', 'Oak chair, black, 40 cm: €40', 'Oak chair, black, 40 cm: $40/month', 'Oak chair, black, 40 cm: $40\nOak chair, black, 40 cm: $30', 'Cushion for oak chair, black, 40 cm: $4'])
    assert.equal(current(text, w), null, text);
});
test('up to 120 and back to 100 is no price drop; below 100 is', async (t) => {
  const { EventEmitter } = require('node:events');
  const fs = require('node:fs'), folder = fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'compare-money-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const said = [], ctx = { app: { getPath: () => folder }, agent: {}, settings: { key: () => 'synthetic' }, home: { tell() {} }, onQuit: (fn) => t.after(fn),
    talk: Object.assign(new EventEmitter(), {}), electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } } };
  ctx.talk.on('local-caption', (v) => said.push(v.text));
  let price = '$120', time = Date.now();
  const store = saved(ctx, { now: () => time, get: async () => 'Oak ' + price });
  const items = [{ id: 'a', title: 'Oak', kind: 'tab', text: 'Oak $100', url: at }, { id: 'b', title: 'Pine', kind: 'tab', text: 'Pine $10' }];
  const id = store.put(verify(items, prepare(items), { rows: [['Price', [[0, '$100', 'seller'], [0, '$10', 'seller']]]] }));
  store.watch(id, true);
  for (const [next, drops] of [['$120', 0], ['$100', 0], ['$90', 1], ['$110', 1], ['$95', 1], ['$80', 2]]) {
    price = next;
    time += 7 * 3600000;
    await store.poll();
    assert.equal(store.status(id).drops.length, drops, next);
  }
  assert.match(said.at(-1), /from \$90\.00 to \$80\.00/);
});
test('a product page that moved is followed to its new public address, and only there', async () => {
  const page = 'https://shop.example.org/100%-wool', asked = [];
  assert.equal(publicLink(page), page);
  const net = (pages) => async (url) => { asked.push(url); return { status: 404, headers: {}, text: '', ...pages[url] }; };
  const to = (location) => ({ status: 301, headers: { location } }), html = { status: 200, headers: { 'content-type': 'text/html' }, text: '<main>Wool blanket $40</main>' };
  const signal = new AbortController().signal, next = 'https://www.shop.example.org/wool';
  assert.match(await fetchText(page, signal, net({ [page]: to(next), [next]: html })), /\$40/);
  assert.ok(asked.includes('https://www.shop.example.org/robots.txt'), 'the rules of the new address are asked too');
  for (const bad of ['http://shop.example.org/wool', 'https://192.168.1.1/wool', 'https://localhost/wool', 'https://shop.example.org/login?token=x']) {
    asked.length = 0;
    await assert.rejects(fetchText(page, signal, net({ [page]: to(bad), [bad]: html })), undefined, bad);
    assert.equal(asked.includes(bad), false, bad);
  }
  await assert.rejects(fetchText(page, signal, net({ [page]: to(next), [next]: html, 'https://www.shop.example.org/robots.txt': { status: 200, text: 'User-agent: *\nDisallow: /' } })));
  await assert.rejects(fetchText(page, signal, net({ [page]: to(page) })), undefined, 'round and round');
});
test('when only some of the tabs could be closed, the rest is reported', async () => {
  const tab = (tabId) => ({ id: 't' + tabId, source: 'shop', tab: { tabId, browser: 'chrome', windowId: 1, origin: 'https://shop.example.org', doc: 'd' + tabId } });
  const run = async (fails) => {
    let n = 0;
    const ch = { request: async () => { if (++n === fails) throw Error('changed'); } }, told = {};
    const ctx = { agent: { askApproval: async () => ({ yes: true }) }, parts: { browserlink: { reach: () => ({ browsers: ['chrome'], ch }) } } };
    return [await closeOthers(ctx, [1, 2, 3, 4].map(tab), 't1', new AbortController().signal, () => {}, '', told), told.left];
  };
  assert.deepEqual(await run(0), [['t2', 't3', 't4'], 0]);
  assert.deepEqual(await run(2), [['t2'], 2]);
});
