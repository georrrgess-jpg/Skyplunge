'use strict';
// "Carry over", what kind of paper it is: money back, quotations and reminders, whose paper it is when two firms stand on it,
// receipts off a photo, several invoices in one file, long lists, days with their format in the label, and an entry that was moved.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { sheet, text, plan, cell, world, record, ROWS, NOW } = require('./carry-over/pieces');
const { fieldsOf } = require('../src/main/carry-over/match');
const Plan = require('../src/main/carry-over/plan');
const { read } = require('../src/main/carry-over/follow');
const { question, said } = require('../src/main/carry-over/said');

const BODY = 'Invoice number: Q-77\nDate: 14 March 2026\nNet 100.00\nVAT 20% 20.00\nTotal 120.00';
const of = (label) => (p) => { const c = cell(p, label); return [c.state, c.value || c.options.map((o) => o.value)]; };
const vendor = of('Supplier'), total = of('Total');
const columns = (heads, rows = [], more = {}) => ({ ...sheet(), ...fieldsOf({ heads, rows: rows.map((cells, i) => ({ n: i + 2, cells })) }), ...more });

test('money back gets a minus, says so, and is never put in unseen', () => {
  for (const [title, body] of [['CREDIT NOTE', BODY], ['REFUND RECEIPT', BODY], ['Gutschrift', BODY], ['Stornorechnung Nr. 77', BODY], ['Facture d’avoir', BODY], ['Credit note no: C-77', BODY.replace(/^.*\n/, '').replace('Total', 'Total credit')]]) {
    const p = plan(text(`Quay Tools Ltd\n${title}\n${body}`));
    assert.deepEqual([total(p), of('Net')(p), of('VAT')(p)], [['doubt', '-120.00'], ['doubt', '-100.00'], ['doubt', '-20.00']], title);
    assert.equal(p.state, 'look', title);
    assert.deepEqual(vendor(p), ['sure', 'Quay Tools Ltd'], title);
    assert.ok(!p.rows[0].notes.some((n) => n.kind === 'sum'), 'its sums still add up');
  }
  const p = plan(text(`Quay Tools Ltd\nCREDIT NOTE\n${BODY}`)), card = Plan.card(p);
  assert.match(question(card), /^The credit note goes into Expenses with a minus/);
  assert.equal(card.others.find((o) => o.act === 'sign:plus').text, 'Without the minus');
  for (const s of ['without the minus', 'no minus', 'make it positive', 'with a plus', 'it should be positive']) assert.equal(read(s, card)?.act, 'sign:plus', s);
  const plus = Plan.change(p, { act: 'sign', how: 'plus' }).plan;
  assert.deepEqual([total(plus), of('Net')(plus)], [['sure', '120.00'], ['sure', '100.00']]);
  assert.equal(read('with a minus', Plan.card(plus))?.act, 'sign:minus');
  assert.deepEqual(total(Plan.change(plus, { act: 'sign', how: 'minus' }).plan), ['sure', '-120.00']);
});
test('what only mentions a refund or a credit card is an ordinary paper', () => {
  for (const more of ['Refunds within 28 days with this receipt', 'Refund policy: see our site', 'Credit card 120.00', 'Paid by credit card']) assert.deepEqual(total(plan(text(`Quay Tools Ltd\nInvoice\n${BODY}\n${more}`))), ['sure', '120.00'], more);
  assert.equal(read('without the minus', Plan.card(plan(text(`Quay Tools Ltd\n${BODY}`))))?.act, undefined);
});
test('a sheet of refunds takes them as they are printed', () => {
  assert.deepEqual(total(plan(text(`Quay Tools Ltd\nCREDIT NOTE\n${BODY}`), { ...sheet(), name: 'Refunds 2026' })), ['sure', '120.00']);
});

test('a quotation, a pro forma and a reminder are named, and are no sure invoice', () => {
  for (const [title, word, why] of [['Quotation', /The quotation goes into/, /only a quotation/], ['Kostenvoranschlag Nr. 12', /quotation/, /only a quotation/], ['PRO FORMA INVOICE', /pro forma invoice/, /pro forma/], ['Second reminder', /reminder/, /may be there already/]]) {
    const p = plan(text(`Quay Tools Ltd\n${title}\n${BODY}`));
    assert.equal(p.state, 'look', title);
    assert.equal(cell(p, 'Total').value, '120.00');
    assert.match(cell(p, 'Total').why, why);
    assert.match(question(Plan.card(p)), word);
  }
  assert.equal(plan(text(`Quay Tools Ltd\nQuotation\n${BODY}`), { ...sheet(), name: 'Quotes' }).state, 'ready');
});
test('until when it holds is never the day of the invoice', () => {
  const p = plan(text('Quay Tools Ltd\nInvoice number: Q-77\nValid until 14 March 2026\nTotal 45.00'));
  assert.equal(cell(p, 'Date').value, '');
  assert.equal(plan(text('Offer\nValid until: 14 March 2026\nTotal 45.00'), columns(['Valid until', 'Total'])).rows[0].cells[0].value, '2026-03-14');
});

test('the firm that the paper is addressed to is not taken for its sender', () => {
  const me = 'Willow Garden Ltd\n1 Moss Lane\nNorthwick NW9 9ZZ\n\nInvoice\n';
  for (const foot of ['Quay Tools Ltd, 5 Quay Road, thank you', 'Quay Tools Ltd · 5 Quay Road · Northwick NW8 1AA · www.quaytools.example', 'Please pay Quay Tools Ltd within 14 days', 'Quay Tools Ltd, 5 Quay Road\nVAT reg no. 77']) assert.deepEqual(vendor(plan(text(`${me}${BODY}\n${foot}`))), ['sure', 'Quay Tools Ltd'], foot);
  const open = plan(text(`${me}${BODY}\nQuay Tools Ltd, 5 Quay Road`));
  assert.deepEqual(vendor(open), ['doubt', ['Willow Garden Ltd', 'Quay Tools Ltd']]);
  assert.match(cell(open, 'Supplier').why, /nothing says which one sent it/);
  // The sender above, and the reader without a label below: the same doubt, the other way round.
  assert.equal(cell(plan(text(`Quay Tools Ltd\n5 Quay Road\n\nWillow Garden Ltd\n1 Moss Lane\n\nInvoice\n${BODY}`)), 'Supplier').options.length, 2);
  assert.deepEqual(vendor(plan(text(`Quay Tools Ltd\n\nBill to:\nWillow Garden Ltd\n1 Moss Lane\n\nInvoice\n${BODY}`))), ['sure', 'Quay Tools Ltd']);
});
test('who has rows in the sheet already is known as a sender', () => {
  assert.deepEqual(vendor(plan(text(`Willow Garden Ltd\n1 Moss Lane\n\nInvoice\n${BODY}\nHarbour Print GmbH, 5 Quay Road`))), ['sure', 'Harbour Print GmbH']);
  assert.deepEqual(vendor(plan(text(`BLUE LAMP\n${BODY}`))), ['sure', 'Blue Lamp']);
  assert.equal(cell(plan(text(`GREEN LAMP\n${BODY}`)), 'Supplier').state, 'doubt');
});

const SLIP = 'CORNER SHOP\n14 High Street\nMilk\t1.20\nBread\t2.10\nCheese\t4.35\nTOTAL\t7.65\n13/08/26 14:33\nThank you';
const SHOPS = [['01.08.2026', 'Cinema', 9.5, 'Fun'], ['03.08.2026', 'Corner Shop', 12.3, 'Food'], ['05.08.2026', 'Corner Shop', 3.1, 'Food'], ['06.08.2026', 'Corner Shop', 8, 'Food']];
test('a photographed receipt that adds up needs no second look', () => {
  const t = columns(['Date', 'Shop', 'Amount'], SHOPS.map((r) => r.slice(0, 3))), states = (s) => { const p = Plan.make(s, require('../src/main/carry-over/values').find(s, { near: '2026-08-20' }), t, { now: Date.parse('2026-08-20') }); return p.rows[0].cells.map((c) => c.state).join(); };
  assert.equal(states(text(SLIP, { scanned: true })), 'sure,sure,sure', 'its articles make the sum');
  assert.equal(states(text('CORNER SHOP\nTOTAL\t7.65\nCASH\t10.00\nCHANGE\t2.35\n13/08/26', { scanned: true })), 'sure,sure,sure', 'cash less change is the sum');
  assert.equal(states(text('CORNER SHOP\nTOTAL\t7.65\nCASH\t10.00\nCHANGE\t2.30\n13/08/26', { scanned: true })), 'doubt,sure,doubt', 'and where it does not fit he says so');
  assert.equal(states(text(SLIP, { scanned: true, unsure: ['13/08/26'] })), 'doubt,sure,sure', 'a day that was hard to read stays a doubt');
});
test('a column is known by what stands in it, whatever its heading says', () => {
  const s = text(SLIP), p = Plan.make(s, require('../src/main/carry-over/values').find(s, { near: '2026-08-20' }), columns(['Date', 'Where', 'Amount', 'What for'], SHOPS), { now: Date.parse('2026-08-20') });
  assert.deepEqual([cell(p, 'Where').value, cell(p, 'What for').value], ['Corner Shop', 'Food']);
});

test('several invoices in one file are a row each, and he says how many', () => {
  const s = text('Quay Tools Ltd\nInvoice number: Q-77\nDate: 14 March 2026\nTotal 45.00\nQuay Tools Ltd, 5 Quay Road\n\nBlue Lamp\nInvoice number: Q-78\nDate: 15 March 2026\nTotal 46.00'), p = plan(s);
  assert.deepEqual(p.rows.map((r) => r.cells.slice(0, 6).map((c) => c.value).filter(Boolean)), [['2026-03-14', 'Quay Tools Ltd', 'Q-77', '45.00'], ['2026-03-15', 'Blue Lamp', 'Q-78', '46.00']]);
  assert.match(question(Plan.card(p)), /two invoices in this file/);
  // A statement lists old invoices, and is one paper.
  assert.equal(plan(text('Quay Tools Ltd\nInvoice number: Q-79\nCredit for invoice number: Q-70\nDate: 14 March 2026\nTotal 45.00')).rows.length, 1);
});

test('a list that is too long for one go says so before the yes, and goes on with the rest', async () => {
  const { Engine } = require('../src/main/carry-over/engine'), w = world({ 'list.xlsx': { tables: [{ heads: ['Date', 'Supplier', 'Total'], where: 'Sheet 1', rows: Array.from({ length: 450 }, (_, i) => ({ cells: [`${String((i % 28) + 1).padStart(2, '0')}.03.2026`, `Firm ${i + 1}`, `${i + 1}.00`] })) }], passages: [] } }), asked = [], outs = [];
  const agent = Object.assign(new (require('node:events'))(), { approval: null, askApproval: async (q) => { asked.push(q); return { yes: true }; }, answer() {} });
  const e = new Engine({ ctx: { agent, parts: {}, settings: { get: () => 'risky', key: () => '' } }, from: w.from, to: w.to, record: () => record(), now: () => NOW });
  outs.push(await e.begin({ from: { name: '' }, to: { name: 'Expenses' }, want: 'rows' }));
  for (let next; (next = e.further());) outs.push(await e.begin(next));
  assert.equal(w.rows.length - ROWS.length, 450, 'every line went in once');
  assert.match(asked[0], /Only the first 200 of 450 fit into one go/);
  assert.match(said(outs[0], {}).answer, /200 entries are in Expenses.*250 of the 450 are still to do: say “do the rest”/);
  assert.doesNotMatch(said(outs[0], {}).answer, /^Done/);
  assert.match(said(outs[2], {}).answer, /^Done\. 50 entries.*That was the last of the 450/);
  assert.equal(e.further(), null);
});

test('a box that says how it wants its day still is the box for that day', () => {
  const form = (label) => ({ ...columns(['Name', label]), kind: 'form', many: false }), at = (label) => plan(text('Name: Dana Fox\nDate of birth: 14/11/2006'), form(label)).rows[0].cells[1];
  assert.deepEqual(['Date of birth (MM/DD/YYYY)', 'Date of birth DD.MM.YYYY', 'DOB', 'Date of birth'].map((l) => at(l).put || at(l).show), ['11/14/2006', '14.11.2006', '2006-11-14', '2006-11-14']);
  const p = plan(text('Client name: Harbour Print Ltd\nStart date: 1 September 2026\nEnd date: 31 August 2027'), columns(['Client name', 'Start date', 'End date']));
  assert.deepEqual(p.rows[0].cells.map((c) => c.value), ['Harbour Print Ltd', '2026-09-01', '2027-08-31']);
  const twice = plan(text('Name: Dana Fox\nDate of birth: 14/11/2006'), { ...columns(['Name', 'Date of birth', 'DOB']), kind: 'form', many: false }).rows[0].cells[2];
  assert.deepEqual([twice.value, twice.state], ['2006-11-14', 'doubt'], 'a form can ask for it twice');
});
test('a name right above an address is whose it is', () => {
  const p = plan(text('Hello,\nplease call me back about the tour.\n\nDana Fox\ndana.fox@example.com'), columns(['Name', 'Mail']));
  assert.deepEqual(p.rows[0].cells.map((c) => c.value), ['Dana Fox', 'dana.fox@example.com']);
});

test('the same on the same day at another time waits for a word', () => {
  const t = columns(['Date', 'Start', 'Title'], [['24.06.2026', '11:00', 'Summer concert']], { kind: 'excel' }), at = (clock) => plan(text(`24.06.2026 ${clock} Summer concert`), t, { want: 'dates' }).rows[0];
  const moved = at('18:00');
  assert.deepEqual([moved.on, moved.twin.at, moved.twin.same], [false, 2, false]);
  assert.match(moved.notes[0].text, /that day already, at 11:00/);
  assert.equal(at('11:00').twin.same, true);
});
