'use strict';
// "Do that for all the receipts in the folder": what is sure goes in, what is not waits together at the end, and neither
// a stop, a crash nor a sheet that somebody else is typing in may leave a row twice or half.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NOW, sheet, text, invoice, plan, world, record, ROWS } = require('./carry-over/pieces');
const { Batch } = require('../src/main/carry-over/batch');
const { LIMITS, Trouble } = require('../src/main/carry-over/types');

const amount = (i) => ({ net: `${i}00,00`, tax: `${i * 19},00`, total: `${i * 119},00` });
const papers = (n, from = 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i + from}.pdf`, invoice(2000 + i + from, amount(i + from))]));
const store = () => { const r = record(); return { put: (d) => r.put({ batch: d }), clear: () => r.drop(), get data() { return r.data?.batch || null; } }; };
/** One that goes on after a card for the usual supplier was confirmed, so that "Print" is settled. */
function batch(w, more = {}) {
  const files = more.files || w.refs;
  return new Batch({ files, plan: plan(text(invoice(1990)), sheet()), from: w.from, to: w.to, ref: { id: 't1', kind: 'excel', name: 'Expenses' }, now: () => NOW, name: 'March', ...more });
}
const states = (b) => b.items.map((i) => i.state);
const numbers = (w) => w.rows.map((r) => r[2]);

test('23 files with an open date, one that is there and one that is broken', async () => {
  const w = world({ ...papers(20), 'open.pdf': 'Blue Lamp Ltd\nInvoice 88\nDate 03/04/2026\nTotal 12.00 EUR', 'there.pdf': invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' }), 'broken.pdf': new Trouble('It is damaged.', 'no') });
  const s = store(), b = batch(w, { store: s }), got = await b.run();
  assert.deepEqual([got.in, got.there, got.wait, got.failed, got.left], [20, 1, 1, 1, 0]);
  assert.equal(w.rows.length, ROWS.length + 20);
  assert.deepEqual(numbers(w).slice(4), Array.from({ length: 20 }, (_, i) => 2001 + i), 'in the order of the files');
  assert.equal(w.most, 2, 'two are read at the same time, and no more');
  assert.deepEqual(w.log.filter((l) => l.startsWith('write')).map((l) => l.split(',').length), [10, 10]);
  const v = b.view();
  assert.deepEqual([v.waiting.length, v.waiting[0].kind, v.failed[0].why], [1, 'order', 'It is damaged.']);
  assert.match(v.waiting[0].text, /^1 date/);
  assert.ok(s.data, 'what waits is kept');
});

test('a stop finishes the block and begins no other, and it can go on', async () => {
  const w = world(papers(25)), ctl = new AbortController(), b = batch(w);
  w.beforeWrite = () => ctl.abort();
  const got = await b.run({}, ctl.signal);
  assert.deepEqual([got.stopped, got.in, w.rows.length], [true, 10, 14]);
  w.beforeWrite = null;
  const rest = await b.run();
  assert.deepEqual([rest.in, rest.stopped, w.rows.length, new Set(numbers(w)).size], [25, false, 29, 29]);
});

test('a pause holds both hands', async () => {
  const w = world(papers(6));
  let go;
  const wait = new Promise((r) => (go = r)), b = batch(w);
  let held = 0;
  const run = b.run({ hold: () => { held++; return b.count('waiting') < 5 ? wait : null; } });
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(b.count('waiting') >= 3 && w.rows.length === 4, states(b).join());
  assert.ok(held > 1);
  go();
  assert.equal((await run).in, 6);
});

test('a crash between writing and noting leaves no row twice', async () => {
  for (const kind of ['half', 'lost']) {
    const w = world(papers(12)), s = store(), b = batch(w, { store: s });
    if (kind === 'half') w.crash = 6; else w.lose = 1;
    w.to.has = ((has) => async (...a) => { if (w.dead) throw new Error('gone'); return has(...a); })(w.to.has);
    await b.run();
    // Bob was closed here: only what is stored is left.
    const kept = JSON.parse(JSON.stringify(s.data));
    if (kind === 'half') kept.items.forEach((i) => (i.state = i.state === 'ready' ? 'writing' : i.state));
    Object.assign(w, { dead: false, crash: 0 });
    const next = Batch.back(kept, { from: w.from, to: w.to, store: s, now: () => NOW + 1000, note: () => {} });
    const got = await next.run();
    assert.deepEqual([got.in, numbers(w).length, new Set(numbers(w)).size], [12, 16, 16], kind);
    assert.equal(s.data, null, 'nothing is kept once it is done');
  }
});

test('a row that did not arrive is taken out again, and a second one in a row stops it', async () => {
  const w = world(papers(12));
  w.wrong.add('357.00');
  const b = batch(w), got = await b.run();
  assert.deepEqual([got.in, got.wait, got.code], [11, 1, '']);
  assert.ok(!numbers(w).includes(2003));
  assert.equal(b.view().waiting[0].kind, 'arrive');
  const w2 = world(papers(24));
  for (const n of [3, 4]) w2.wrong.add(`${n * 119}.00`);
  const b2 = batch(w2), stop = await b2.run();
  assert.equal(stop.code, 'mismatch');
  assert.deepEqual([stop.in, stop.wait, stop.left], [8, 2, 14]);
  assert.deepEqual(numbers(w2).slice(4), [2001, 2002, 2005, 2006, 2007, 2008, 2009, 2010], 'the right two went');
  assert.deepEqual(b2.items.filter((i) => i.state === 'in').map((i) => w2.rows[i.at - 2][2]), [2001, 2002, 2005, 2006, 2007, 2008, 2009, 2010], 'and he names the rows as they stand now');
});

const slash = (n, day = '03/04/2026', who = 'Blue Lamp Ltd') => `${who}\nInvoice ${n}\nDate ${day}\nTotal ${n}.00 EUR`;
test('one answer settles its kind, for that sender only', async () => {
  const w = world({ 'a.pdf': slash(81), 'b.pdf': slash(82, '05/06/2026'), 'c.pdf': slash(83, '07/08/2026'), 'd.pdf': slash(84, '03/04/2026', 'Copper Kettle Ltd') });
  const b = batch(w);
  await b.run();
  assert.deepEqual(states(b), ['look', 'look', 'look', 'look']);
  assert.equal(b.view().waiting.length, 2, 'two senders are two questions');
  const got = b.take('f1', { act: 'order', order: 'dmy' });
  assert.deepEqual([got.changed, got.also, b.count('ready')], [true, 2, 3]);
  const done = await b.run();
  assert.deepEqual([done.in, done.wait], [3, 1]);
  assert.deepEqual(w.rows.slice(4).map((r) => r[0].date), ['2026-04-03', '2026-06-05', '2026-08-07']);
});
test('a pick for one of two dates counts as the order for the others too', async () => {
  const w = world({ 'a.pdf': slash(81), 'b.pdf': slash(82, '05/06/2026') }), b = batch(w);
  await b.run();
  const c = b.card('f1').rows[0].cells.find((x) => x.label === 'Date');
  assert.equal(b.take('f1', { act: 'pick', key: c.key, n: 1 }).also, 1);
});
test('a value taken over that was not on the first card is asked about once', async () => {
  const w = world(papers(3)), b = batch(w, { plan: null });
  await b.run();
  assert.deepEqual([b.count('look'), b.view().waiting.length, b.view().waiting[0].kind], [3, 1, 'habit']);
  assert.equal(b.accept({ why: 'habit' }), 3);
  assert.equal((await b.run()).in, 3);
});
test('a wrong sum waits, and goes in only when they say so', async () => {
  const w = world({ 'a.pdf': invoice(3001, { total: '999,00' }) }), b = batch(w);
  await b.run();
  assert.equal(b.view().waiting[0].kind, 'sum');
  assert.equal(b.accept({ id: 'f1' }), 1);
  assert.equal((await b.run()).in, 1);
});
test('the same paper twice in the folder is one row', async () => {
  const same = invoice(3001), w = world({ 'a.pdf': same, 'copy of a.pdf': same, 'b.pdf': invoice(3002) }), b = batch(w), got = await b.run();
  assert.deepEqual([got.in, got.there, w.rows.length], [2, 1, 6]);
  const late = world({ ...papers(11), 'copy.pdf': invoice(2001, amount(1)) }), b2 = batch(late);
  assert.deepEqual([(await b2.run()).there, late.rows.length], [1, 15], 'also when the first one is in an earlier block');
});
test('somebody types into the sheet meanwhile: he looks again and goes on', async () => {
  const w = world(papers(12));
  let n = 0;
  w.beforeWrite = () => { if (n++ < 2) { w.rows.push([{ date: '2026-05-05' }, 'Somebody', 9000 + n, 1, 1, 2, 'Office']); w.moved++; } };
  assert.equal((await batch(w).run()).in, 12);
  assert.equal(new Set(numbers(w)).size, 18);
  const locked = world(papers(3));
  locked.locked = true;
  const got = await batch(locked).run();
  assert.deepEqual([got.code, got.left, locked.rows.length], ['open-elsewhere', 3, 4]);
});
test('the way of one sender says nothing about another: neither his category nor his labels', async () => {
  const w = world({ 'a.pdf': 'Copper Kettle Ltd\nInvoice 88\nDate 14 March 2026\nTotal 12.00 EUR', 'b.pdf': invoice(3001) });
  const way = { id: 'w', name: 'x', from: { what: 'invoice', labels: ['rechnungsdatum'], who: 'Harbour Print' }, to: { key: 'x' }, pairs: { c1: 'rechnungsdatum', c6: 'gesamtbetrag' }, fixed: { c7: 'Print things' }, order: 'dmy' }, b = batch(w, { way });
  assert.equal((await b.run()).in, 2);
  assert.deepEqual(w.rows.slice(4).map((r) => [r[0].date, r[5], r[6]]), [['2026-03-14', 12, ''], ['2026-03-14', 226.1, 'Print things']]);
});
test('leave, retry, and what waits is let go of after seven days', async () => {
  const w = world({ 'a.pdf': slash(81), 'b.pdf': new Trouble('In use.', 'no') }), s = store(), b = batch(w, { store: s });
  await b.run();
  const [a, c] = b.items;
  w.from.read = async (ref) => ({ ...text(slash(90, '14 March 2026')), name: ref.name });
  assert.ok(b.retry(c.id) && b.leave(a.id) && !b.leave('nobody'));
  const kept = structuredClone(s.data);
  assert.equal((await b.run()).in, 1);
  assert.equal(s.data, null);
  assert.equal(Batch.back(kept, { now: () => NOW + LIMITS.keep + 1000 }), null);
  assert.equal(Batch.back({ junk: 1 }, { now: () => NOW }), null);
});
test('no more than sixty at a time, and what is stored names no path outside its files', async () => {
  const w = world(papers(70)), b = batch(w);
  assert.equal(b.items.length, LIMITS.files);
  assert.ok(!JSON.stringify(b.view()).includes('/papers/'));
});

test('what was taken back is not in any more, each time for its own papers', async () => {
  const w = world(papers(4)), b = batch(w), one = { id: 'j1' }, two = { id: 'j2' };
  await b.run();
  b.wrote(one, b.items.slice(0, 3));
  b.wrote(two, b.items.slice(3));
  b.wrote({ id: 'j3' }, []);
  assert.deepEqual([b.entries.length, b.lapse(), b.view().undo], [2, 0, true]);
  two.undone = 1;
  assert.deepEqual([b.lapse(), b.lapse(), b.view().in, b.view().out, b.view().done], [1, 0, 3, 1, 4]);
  one.undone = 1;
  assert.deepEqual([b.lapse(), b.view().in, b.view().out, b.view().undo], [3, 0, 4, false]);
});
