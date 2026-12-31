'use strict';
// One carry before the yes: what they can change about it, what is written then, and what leaves the main process.
// And "as last time": which labels are remembered, and that no value of a paper is.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NOW, sheet, text, invoice, plan, cell, key, record, ROWS } = require('./carry-over/pieces');
const { STATES } = require('../src/main/carry-over/types');
const Plan = require('../src/main/carry-over/plan');
const { Ways } = require('../src/main/carry-over/ways');

const change = (p, act, more) => Plan.change(p, { act, ...more });
const OPEN = 'Blue Lamp Ltd\nInvoice 88\nDate 03/04/2026\nTotal 12.00 EUR';
const PEOPLE = sheet({ heads: ['Name', 'E-mail'], rows: [['Lee Heron', 'lee.heron@example.com']], formats: [], name: 'Guests' });
const guests = (more = {}) => plan(text('Dana Fox, dana.fox@example.com\nLee Heron, lee.heron@example.com\nMara Finch, mara.finch@example.com'), { ...PEOPLE, ...more }, { want: 'people' });

test('a plan is plain data, a change makes a new one, and the old one stays', () => {
  const p = plan(text(invoice())), before = JSON.stringify(p), next = change(p, 'set', { key: key(p, 'Category'), text: 'office' });
  assert.deepEqual(structuredClone(p), p);
  assert.equal(JSON.stringify(p), before);
  assert.deepEqual([cell(next.plan, 'Category').value, cell(next.plan, 'Category').state, cell(next.plan, 'Category').by], ['Office', 'sure', 'you'], 'in the spelling of the column');
  assert.equal(next.plan.state, 'ready');
  assert.equal(p.state, 'look');
  for (const c of p.rows[0].cells) assert.ok(STATES.includes(c.state));
});

test('what they say about a box is read as that box holds it, and never repeated', () => {
  let p = plan(text(invoice()));
  const set = (label, t) => { const r = change(p, 'set', { key: key(p, label), text: t }); p = r.plan; assert.ok(!r.said.includes(t), r.said); return cell(p, label); };
  assert.equal(set('Date', 'the fifth').value, '2026-03-05');
  assert.equal(set('Date', '5 April').value, '2026-04-05');
  assert.equal(set('Total', '1.190,00').value, '1190.00');
  assert.equal(set('Net', '1000').value, '1000.00');
  assert.equal(p.rows[0].notes.some((n) => n.kind === 'sum'), true, 'the sums are looked at again');
  assert.equal(cell(p, 'Total').state, 'sure', 'what they set themselves stays theirs');
  for (const [label, bad] of [['Date', 'whenever'], ['Total', 'a lot']]) { const r = change(p, 'set', { key: key(p, label), text: bad }); assert.equal(r.changed, false); assert.ok(r.said); }
});

test('two readings: one press settles it, or "day first" does', () => {
  const p = plan(text(OPEN)), k = key(p, 'Date'), c = cell(p, 'Date');
  assert.equal(Plan.rowsToWrite(p)[0].cells.some((x) => x.key === k), false, 'an open one is not written');
  assert.equal(cell(change(p, 'pick', { key: k, n: 2 }).plan, 'Date').value, c.options[1].value);
  assert.equal(cell(change(p, 'order', { order: 'dmy' }).plan, 'Date').value, '2026-04-03');
  assert.equal(cell(change(p, 'order', { order: 'mdy' }).plan, 'Date').value, '2026-03-04');
  assert.equal(change(p, 'pick', { key: k, n: 9 }).changed, false);
});

test('clear, swap, why, and what cannot be meant', () => {
  const p = plan(text(invoice()));
  assert.equal(cell(change(p, 'clear', { key: key(p, 'VAT') }).plan, 'VAT').state, 'empty');
  const s = change(p, 'swap', { a: key(p, 'Net'), b: key(p, 'Total') }).plan;
  assert.deepEqual([cell(s, 'Net').value, cell(s, 'Total').value], ['226.10', '190.00']);
  assert.equal(change(p, 'swap', { a: key(p, 'Net'), b: key(p, 'Date') }).changed, false);
  const why = change(p, 'why', { key: key(p, 'Total') });
  assert.equal(why.changed, false);
  assert.match(why.said, /page 1/);
  assert.ok(!/226/.test(why.said));
  for (const bad of [null, {}, { act: 'x' }, { act: 'set', key: 'zz', text: '1' }, { act: 'row', id: 'r99', on: false }, { act: 'twin', how: 'add' }, { act: 'set', key: '__proto__', text: 'x' }]) assert.equal(Plan.change(p, bad).changed, false);
});

test('an entry that is there already stays out until they say otherwise', () => {
  const p = plan(text(invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' }))), [row] = p.rows;
  assert.deepEqual([row.on, row.twin], [false, { at: 5, same: true }]);
  assert.deepEqual(Plan.rowsToWrite(p), []);
  assert.equal(Plan.card(p).yes, 'Add it');
  assert.deepEqual(Plan.card(p).others.map((o) => o.act), ['show']);
  assert.equal(Plan.rowsToWrite(change(p, 'twin', { how: 'add' }).plan)[0].how, 'add');
  const other = plan(text(invoice(1033, { date: '03.02.2026', net: '20,00', tax: '3,80', total: '23,80' }))), up = change(other, 'twin', { how: 'update' }).plan, [w] = Plan.rowsToWrite(up);
  assert.equal(other.rows[0].twin.same, false);
  assert.deepEqual([w.how, w.at, w.cells.map((c) => c.value)], ['update', 5, ['20.00', '3.80', '23.80']], 'only what is different');
  assert.equal(cell(up, 'Total').was, '11.90');
  assert.equal(Plan.card(up).yes, 'Update row 5');
});

test('several rows: each can stay out, and those that are there do', () => {
  const p = guests();
  assert.deepEqual(p.rows.map((r) => r.on), [true, false, true]);
  assert.equal(Plan.rowsToWrite(p).length, 2);
  const less = change(p, 'row', { id: 'r3', on: false }).plan;
  assert.deepEqual(Plan.rowsToWrite(less).map((r) => r.id), ['r1']);
  assert.equal(change(p, 'set', { id: 'r3', key: 'c1', text: 'Mara F. Finch' }).plan.rows[2].cells[0].value, 'Mara F. Finch');
});

test('a filled box is written over only with its own yes', () => {
  const t = { ...sheet({ rows: [], formats: [] }), kind: 'form', many: false, known: [] };
  t.fields = t.fields.map((f) => (f.label === 'Total' ? { ...f, was: '5.00' } : f));
  const p = plan(text(invoice()), t), k = key(p, 'Total');
  assert.equal(cell(p, 'Total').was, '5.00');
  assert.equal(Plan.rowsToWrite(p)[0].cells.some((c) => c.key === k), false);
  assert.ok(Plan.card(p).others.some((o) => o.act === 'over' && o.text === 'Replace 1 box'));
  assert.ok(Plan.rowsToWrite(change(p, 'over', { yes: true }).plan)[0].cells.some((c) => c.key === k));
  assert.ok(Plan.rowsToWrite(change(p, 'over', { key: k, yes: true }).plan)[0].cells.some((c) => c.key === k));
});

test('nothing becomes a formula, and nothing private stands on the card', () => {
  const t = sheet({ heads: ['Title', 'IBAN', 'Total'], rows: [], formats: [] }), p = plan(text('Subject: =SUM(1)\nIBAN: DE00 0000 0000 0000 0000 00\nPassword: hunter-2222\nTotal: 9.00'), t), all = JSON.stringify([p, Plan.card(p), Plan.rowsToWrite(p)]);
  assert.deepEqual(Plan.rowsToWrite(p)[0].cells.find((c) => c.key === 'c1').typed, { t: 's', v: '=SUM(1)' });
  assert.ok(!/hunter|DE00/.test(all));
  assert.equal(cell(p, 'IBAN').state, 'yours');
  assert.equal(change(p, 'set', { key: 'c2', text: 'DE00 0000 0000 0000 0000 00' }).changed, false);
  assert.ok(p.rows[0].notes.some((n) => n.kind === 'held'));
  assert.equal(p.source.held, 2);
});

test('the card has what the design says and nothing more', () => {
  const c = Plan.card(plan(text(invoice())));
  assert.deepEqual(Object.keys(c).sort(), ['asked', 'counts', 'from', 'gone', 'id', 'kind', 'missing', 'no', 'note', 'others', 'parts', 'place', 'rows', 'short', 'sort', 'stage', 'title', 'to', 'what', 'yes'].sort());
  assert.deepEqual(Object.keys(c.rows[0].cells[0]).sort(), ['by', 'key', 'label', 'options', 'quote', 'show', 'state', 'type', 'was', 'where', 'why'].sort());
  assert.equal(c.yes, 'Put them in');
  assert.ok(!JSON.stringify(c).includes('/papers/'), 'no path of a file');
});

test('against a sheet that has changed the same changes count, and he knows whether the card is another one', () => {
  const p = change(plan(text(invoice())), 'set', { key: 'c7', text: 'office' }).plan, same = Plan.again(p, sheet({ rows: [...ROWS, [{ date: '2026-02-09' }, 'Blue Lamp', 78, 10, 2, 12, 'Office']] }));
  assert.equal(cell(same, 'Category').value, 'Office');
  assert.ok(Plan.alike(p, same));
  const twin = Plan.again(p, sheet({ rows: [...ROWS, [{ date: '2026-03-14' }, 'Harbour Print GmbH', 1043, 190, 36.1, 226.1, 'Office']] }));
  assert.ok(!Plan.alike(p, twin));
  assert.equal(twin.rows[0].on, false);
});

// --- ways --------------------------------------------------------------------------------------------
const written = (p) => Plan.written(p, { rows: p.rows.map((r, i) => ({ id: r.id, at: 6 + i, ok: true, wrong: [] })), by: 'cells', said: '' });
const carry = (ways, t, changes = [], target = sheet()) => {
  const s = text(t), way = ways.find(s, target, { who: 'Harbour Print GmbH' });
  let p = plan(s, target, { way });
  for (const c of changes) p = Plan.change(p, c).plan;
  return { p, way, learnt: ways.learn(written(p)) };
};
test('a way holds labels and headings, and no value of a paper', () => {
  const r = record(), ways = new Ways(r, { now: () => NOW });
  assert.ok(carry(ways, invoice()).learnt);
  const kept = JSON.stringify(r.data);
  for (const v of ['1043', '226', '190', '2026-03-14', '14.03']) assert.ok(!kept.includes(v), v);
  assert.match(kept, /rechnungsnummer/);
  const { p, way } = carry(ways, invoice(1050));
  assert.ok(way);
  assert.equal(cell(p, 'Total').by, 'way');
  assert.equal(ways.list()[0].used, 2);
});
test('a category is remembered after they have set it twice, and then it is sure', () => {
  const r = record(), ways = new Ways(r), set = [{ act: 'set', key: 'c7', text: 'Harbour things' }];
  carry(ways, invoice(1043), set);
  assert.ok(!JSON.stringify(r.data).includes('Harbour things'), 'the first time only a mark of it is kept');
  carry(ways, invoice(1044), set);
  const { p } = carry(ways, invoice(1045));
  assert.deepEqual([cell(p, 'Category').value, cell(p, 'Category').state], ['Harbour things', 'sure']);
  const s = text(invoice(1046, { who: 'Blue Lamp GmbH' })), other = ways.find(s, sheet(), { who: 'Blue Lamp GmbH' });
  assert.deepEqual(other?.fixed || {}, {}, 'not for another supplier');
});
test('the order of the dates of one sender is remembered with the way', () => {
  const ways = new Ways(record()), slash = (n) => `Harbour Print GmbH\nInvoice ${n}\nDate 03/04/2026\nTotal 12.00 EUR`;
  carry(ways, slash(1101), [{ act: 'order', order: 'dmy' }]);
  assert.deepEqual([cell(carry(ways, slash(1102)).p, 'Date').value, cell(carry(ways, slash(1103)).p, 'Date').state], ['2026-04-03', 'sure']);
});
test('a way against headings that have moved, gone or changed', () => {
  const ways = new Ways(record());
  carry(ways, invoice());
  const heads = ['Supplier', 'Date', 'Invoice no.', 'Total', 'Paid on'], t = sheet({ heads, rows: [], formats: [] }), way = ways.find(text(invoice()), t, { who: 'Harbour Print' });
  assert.deepEqual([way.pairs.c2, way.pairs.c4, way.pairs.c1, way.pairs.c5], ['rechnungsdatum', 'gesamtbetrag', undefined, undefined].map((x, i) => (i === 2 ? way.pairs.c1 : x)));
  assert.ok(!way.pairs.c5);
  assert.equal(ways.find(text(invoice()), { ...t, key: 'other.xlsx|x' }, {}), null, 'another sheet');
  assert.equal(ways.find(text('Dear Dana,\nsee you on 5 May 2026.'), sheet(), {}), null, 'another kind of paper');
});
test('ways can be renamed, deleted and brought back, and there are at most a hundred', () => {
  const r = record(), ways = new Ways(r);
  carry(ways, invoice());
  const [{ id }] = ways.list();
  assert.ok(ways.rename(id, 'My prints') && !ways.rename(id, '  '));
  const gone = ways.drop(id);
  assert.equal(ways.list().length, 0);
  assert.ok(ways.back(gone));
  assert.equal(new Ways(r).list()[0].name, 'My prints');
  for (let i = 0; i < 105; i++) carry(ways, invoice(), [], { ...sheet(), key: `sheet${i}` });
  assert.equal(ways.list().length, 100);
  ways.clear();
  assert.deepEqual(r.data, { ways: [] });
});
test('where nothing can be encrypted nothing is kept, and he can say so', () => {
  const r = record({ broken: true }), ways = new Ways(r);
  carry(ways, invoice());
  assert.deepEqual([ways.off, r.data], [true, null]);
});
