'use strict';
// Example cards of "Carry over" for the tests of the bar and of the page, made by the real plan out of made-up papers.
//   cards() -> { sure, doubt, twin, dates, long, wrong, busy }, each a Card as in section 10 of DESIGN-carry.md
const Plan = require('../../src/main/carry-over/plan');
const { text, invoice, plan } = require('./pieces');

const cellOf = (card, label) => card.rows[0].cells.find((c) => c.label === label);
/** Another state for one value, as the plan would give it. */
const put = (card, label, more) => Object.assign(cellOf(card, label), more);
const recount = (card) => {
  const all = card.rows.filter((r) => r.on).flatMap((r) => r.cells);
  card.counts = Object.fromEntries(['sure', 'doubt', 'empty', 'yours'].map((s) => [s, all.filter((c) => c.state === s).length]));
  return card;
};
const cellMade = (key, label, show, more = {}) => ({ key, label, show, state: 'sure', why: '', where: 'page 1', quote: show, by: 'pc', was: '', type: 'text', options: [], ...more });

function cards() {
  const sure = structuredClone(Plan.card(plan(text(invoice(), { name: 'Harbour Print 1043.pdf', what: 'invoice' }))));
  put(sure, 'Category', { state: 'sure', by: 'way', why: '' });

  const doubt = structuredClone(Plan.card(plan(text(invoice(1044, { date: '03/04/2026' }), { name: 'Harbour Print 1044.pdf', what: 'invoice' }))));
  doubt.asked = { lines: 3 };

  const twin = structuredClone(Plan.card(plan(text(invoice(1033, { date: '03.02.2026', net: '10,00', tax: '1,90', total: '11,90' }), { name: 'Harbour Print 1033.pdf', what: 'invoice' }))));

  const calendar = { stage: 'ready', title: 'Practice plan → Calendar', from: 'Practice plan.png', to: 'Calendar', place: 'as new appointments', note: '', asked: { lines: 0 }, yes: 'Put them in', others: [], id: 'cal-1',
    rows: [['Practice, hall 2', 'Tue 6 Oct', '18:30'], ['Home game against Northwick', 'Sat 10 Oct', '15:00'], ['Team dinner', 'Fri 30 Oct', '19:00']].map(([name, day, time], i) => ({ id: `d${i}`, name, on: true, how: 'add', at: '', twin: null, notes: [],
      cells: [cellMade('title', 'Title', name), cellMade('date', 'Date', day, { type: 'date' }), cellMade('time', 'Time', time, i === 1 ? { state: 'doubt', type: 'time', why: 'The picture is hard to read here.', options: [{ n: 1, show: '15:00' }, { n: 2, show: '16:00' }] } : { type: 'time' })] })) };
  recount(calendar);

  const form = { id: 'form-1', stage: 'ready', title: 'Harbour Print → Expense claim', from: 'Harbour Print 1043.pdf', to: 'Expense claim', place: 'in the page in front', note: 'I don’t send it', asked: { lines: 0 }, yes: 'Put them in', others: [],
    rows: [{ id: 'r1', name: 'Harbour Print', on: true, how: 'add', at: '', twin: null, notes: [], cells: [
      cellMade('a', 'Supplier', 'Harbour Print GmbH'), cellMade('b', 'Invoice number', '1043', { quote: 'Rechnungsnummer: 1043' }), cellMade('c', 'Date of purchase', '14/03/2026', { type: 'date', quote: 'Rechnungsdatum: 14.03.2026' }),
      cellMade('d', 'Net amount', '€190.00', { type: 'amount' }), cellMade('e', 'VAT', '€36.10', { type: 'amount' }), cellMade('f', 'Total', '€226.10', { type: 'amount', quote: 'Gesamtbetrag 226,10 €' }),
      cellMade('g', 'Cost centre', 'Marketing', { state: 'doubt', by: 'habit', why: 'As in the last three rows of this supplier.', where: '', quote: '' }),
      cellMade('h', 'Currency', 'EUR'), cellMade('i', 'Purpose of the purchase', '', { state: 'empty', where: '', quote: '' }),
      cellMade('k', 'Card number', '', { state: 'yours', why: 'yours', where: '', quote: '' }), cellMade('l', 'Signature', '', { state: 'yours', why: 'yours', where: '', quote: '' })] }] };
  recount(form);

  const wrong = structuredClone(sure);
  Object.assign(wrong, { stage: 'done', place: 'row 13' });
  put(wrong, 'Total', { state: 'doubt', why: 'It did not arrive as it should.' });
  recount(wrong);
  return { sure, doubt, twin, dates: calendar, long: form, wrong };
}
module.exports = { cards, cellOf, put, recount, cellMade };
