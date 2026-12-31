'use strict';
// Who wants something carried over, and who only says something that sounds like it; and what is a correction of the card. The
// sentences stand in carry-over/sentences.js. How they score is not blind: the 100 there were known when the rules were
// finished. The last 60 were written after the rules, by the same hand; of these, 18 of 20 and 40 of 40 were right at first.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand, choose } = require('../src/main/carry-over/phrases');
const { read, clock } = require('../src/main/carry-over/follow');
const S = require('../src/main/carry-over/said');
const Plan = require('../src/main/carry-over/plan');
const { plan, text, invoice } = require('./carry-over/pieces');
const { YES, FRESH, WAITING, NO, LATER_YES, LATER_NO } = require('./carry-over/sentences');

const AROUND = [(s) => s, (s) => `${s}, please`, (s) => `Bob, ${s}`, (s) => `can you ${s}`, (s) => `Hey Bob, ${s}, thanks`, (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`];

test('sixty wishes, with the source, the target and what of it', () => {
  assert.ok(YES.length + LATER_YES.length >= 60);
  for (const [say, act, from, to, want] of [...YES, ...LATER_YES]) {
    const w = understand(say);
    assert.ok(w, say);
    assert.equal(w.act, act, say);
    if (from) assert.ok([w.from.kind, w.from.what].includes(from), `${say}: from ${JSON.stringify(w.from)}`);
    if (to) assert.equal(w.to.kind, to, say);
    if (want) assert.equal(w.want, want, say);
  }
});

test('what is something else stays something else, however it is said', () => {
  let n = 0;
  for (const say of [...NO, ...LATER_NO]) for (const as of AROUND) { assert.equal(understand(as(say)), null, as(say)); n++; }
  assert.ok(n >= 600);
});

test('names, folders, numbers and the boxes that are wanted', () => {
  const w = understand('take the last five receipts from the folder March and enter them in my travel costs sheet');
  assert.deepEqual([w?.act, w?.folder, w?.count, w?.to.name], ['many', 'March', 5, 'travel costs']);
  assert.deepEqual(understand('put the total and the date from this invoice into my expenses sheet').only, ['total', 'date']);
  assert.deepEqual(understand('enter all the receipts in the March folder into my expenses sheet').from, { kind: '', name: '', what: 'receipt' });
  assert.equal(understand('put this invoice into my expenses sheet').to.name, 'expenses');
  assert.equal(understand('put the invoice into Expenses.xlsx').to.kind, 'sheet-file');
  assert.equal(understand('add the people in this mail to my guest list').want, 'people');
  assert.equal(understand('put this invoice into my expenses sheet and then send it to Anna'), null, 'the second half would be lost');
  assert.equal(understand('put this invoice into my expenses sheet and open Word'), null);
  for (const bad of [null, undefined, 7, '', ' ', 'x'.repeat(500), 'put this invoice\ninto my expenses sheet']) assert.equal(understand(bad), null);
});

test('“do that for the rest” only means something right after a card', () => {
  for (const [say, act] of FRESH) { assert.equal(understand(say, { fresh: true })?.act, act, say); }
  for (const say of ['do that for the rest', 'the same for the others', 'as last time', 'carry on', 'do the rest']) assert.equal(understand(say), null, say);
  for (const say of ['the next page', 'others', 'the next one please', 'with pictures', 'and what about Anna', 'thanks']) assert.equal(understand(say, { fresh: true }), null, say);
  for (const [say, act] of WAITING) { assert.equal(understand(say, { waiting: true })?.act, act, say); assert.notEqual(understand(say)?.act, act, say); }
  assert.equal(understand('hold on with the receipts', { waiting: true })?.act, 'pause');
  assert.equal(understand('hold on with the receipts'), null);
  assert.equal(understand('put them in', { ready: true }).act, 'write');
  assert.equal(understand('put them in'), null);
  assert.equal(understand('put them in the bin', { ready: true }), null);
});

test('the answer to “which one?”', () => {
  const list = [{ id: 1, name: 'Guests' }, { id: 2, name: 'Club members.xlsx' }, { id: 3, name: 'Club costs' }];
  for (const [say, id] of [['Guests', 1], ['the guests list please', 1], ['the second one', 2], ['the last', 3], ['club members', 2], ['into the club costs sheet', 3]]) assert.equal(choose(say, list)?.id, id, say);
  for (const say of ['the club one', 'the sixth', 'what is the time', 'no', '', 'open guests of Anna']) assert.equal(choose(say, list), null, say);
});

// --- corrections -------------------------------------------------------------------------------------------------------------------
const NEAR = { near: '2026-06-01' };
const card = Plan.card(plan(text(invoice()))), open = Plan.card(plan(text('Harbour Print GmbH\nInvoice number: 2001\nInvoice date: 03/04/2026\nTotal 50.00 EUR')));
const cell = (key, label, type, show) => ({ key, label, show, state: 'sure', why: '', where: '', quote: '', by: 'pc', was: '', type, options: [] });
const three = { rows: [['Parents evening', '05.03.2026', '19:00'], ['Dentist', '12.03.2026', '09:30'], ['School trip', '20.03.2026', '']].map(([name, day, hour], i) => ({ id: `r${i + 1}`, name: `${name}, ${day}`, on: true, how: 'add', at: '', twin: null, notes: [], cells: [cell('title', 'Title', 'text', name), cell('day', 'Day', 'date', day), cell('time', 'Time', 'time', hour)] })) };
const labelled = (on, c) => c && Object.fromEntries(Object.entries(c).map(([k, v]) => [k, ['key', 'a', 'b'].includes(k) ? on.rows[0].cells.find((x) => x.key === v).label : k === 'more' ? v.map((x) => labelled(on, x)) : v]));

test('a correction names a box of the card, and what goes into it', () => {
  for (const [say, want] of [
    ['the date is the fifth', { act: 'set', key: 'Date', text: 'the fifth' }],
    ['yes, but the date is the fifth', { act: 'set', key: 'Date', text: 'the fifth' }],
    ['no, it’s the fifth of March', { act: 'set', key: 'Date', text: '2026-03-05' }],
    ['category is office', { act: 'set', key: 'Category', text: 'office' }],
    ['can you change the category to bed and breakfast', { act: 'set', key: 'Category', text: 'bed and breakfast' }],
    ['the total is wrong, it should be 220', { act: 'set', key: 'Total', text: '220' }],
    ['make the total 300', { act: 'set', key: 'Total', text: '300' }],
    ['it’s 1044, not 1043', { act: 'set', key: 'Invoice no.', text: '1044' }],
    ['office instead of print', { act: 'set', key: 'Category', text: 'office' }],
    ['the category is right', { act: 'set', key: 'Category', text: 'Print' }],
    ['leave out the VAT', { act: 'clear', key: 'VAT' }],
    ['without net and VAT', { act: 'clear', key: 'Net', more: [{ act: 'clear', key: 'VAT' }] }],
    ['swap net and total', { act: 'swap', a: 'Net', b: 'Total' }],
    ['net is 190,00 and VAT is 36,10', { act: 'set', key: 'Net', text: '190,00', more: [{ act: 'set', key: 'VAT', text: '36,10' }] }],
    ['where does the total come from?', { act: 'why', key: 'Total' }],
    ['the total is wrong', { act: 'why', key: 'Total' }],
    ['show me row 12', { act: 'show', at: 12 }],
    ['set the date to soon', { act: 'set', key: 'Date', text: 'soon' }], // he says that it is no date
  ]) assert.deepEqual(labelled(card, read(say, card, NEAR)), want, say);
  for (const [say, want] of [['day first', { act: 'order', order: 'dmy' }], ['it’s the American way', { act: 'order', order: 'mdy' }], ['American', { act: 'order', order: 'mdy' }], ['the second one', { act: 'pick', key: 'Date', n: 2 }], ['the third of April', { act: 'set', key: 'Date', text: '2026-04-03' }]]) assert.deepEqual(labelled(open, read(say, open, NEAR)), want, say);
});

test('rows of a card, and one that is there already', () => {
  const row = (id, on = false, more) => ({ act: 'row', id, on, ...(more && { more }) });
  for (const [say, want] of [
    ['without the second', row('r2')], ['leave out the dentist', row('r2')], ['only the first two', row('r3')], ['only the dentist', row('r1', false, [row('r3')])],
    ['the time of the dentist is ten', { act: 'set', key: 'time', text: '10:00', id: 'r2' }], ['the dentist is at half past three', { act: 'set', key: 'time', text: '15:30', id: 'r2' }],
    ['the second title is Doctor', { act: 'set', key: 'title', text: 'Doctor', id: 'r2' }], ['the time is 3 pm', { act: 'which' }],
  ]) assert.deepEqual(read(say, three, NEAR), want, say);
  const twin = { rows: [{ ...card.rows[0], on: false, twin: { at: 12, same: false } }] }, how = (h) => ({ act: 'twin', id: 'r1', how: h });
  for (const [say, want] of [['add it anyway', how('add')], ['yes, add it anyway', how('add')], ['I want it twice', how('add')], ['leave it out', how('leave')], ['update row 12', how('update')], ['update row 13', null]]) assert.deepEqual(read(say, twin, NEAR), want, say);
});

test('everything else is no correction, and a plain answer never is', () => {
  const twin = { rows: [{ ...card.rows[0], on: false, twin: { at: 12, same: false } }] };
  for (const say of ['yes', 'yes please', 'no', 'no thanks', 'stop', 'undo', 'cancel', 'okay', 'put them in', 'what time is it', 'open Spotify', 'the weather is nice', 'the date is the fifth and then open Word', 'make the title bigger',
    'change the date on the flyer to the ninth', 'search my files for the invoice', 'put bike ride on my calendar on January 7', 'my name is Tim', 'put this picture into the document', 'how much did that cost', 'the day is gone', 'set a timer for five minutes', 'turn my name into 3D text',
    'listen for your name', 'the name is still there', 'do it again', 'forget it']) for (const c of [card, open, three, twin]) assert.equal(read(say, c, NEAR), null, say);
  assert.equal(read('the date is the fifth', null), null);
  assert.equal(read(null, card), null);
});

test('a time as it is said', () => {
  for (const [say, is] of [['ten', '10:00'], ['three', '15:00'], ['half past three', '15:30'], ['quarter to four', '15:45'], ['at eight in the evening', '20:00'], ['08:00', '08:00'], ['seven in the morning', '07:00'], ['noon', '12:00'], ['later', 'later']]) assert.equal(clock(say), is, say);
});

test('a long hum or a page of text costs no time', () => {
  for (const u of ['u', 'put the ', ', ', 'the date is ']) for (const n of [90, 260, 4000]) {
    const say = u.repeat(Math.ceil(n / u.length)).slice(0, n), all = () => { understand(say, { fresh: true, waiting: true, ready: true }); read(say, card, NEAR); choose(say, [{ id: 1, name: 'Guests' }]); };
    all();
    const times = [1, 2, 3].map(() => { const at = process.hrtime.bigint(); all(); return Number(process.hrtime.bigint() - at) / 1e6; });
    assert.ok(Math.min(...times) < 150, `${u}×${n}: ${Math.min(...times).toFixed(1)} ms`);
  }
});

// --- what he says -------------------------------------------------------------------------------------------------------------------
test('every outcome has its sentence; “done” only after reading back', () => {
  const data = { to: 'Expenses', name: 'March', kind: 'excel', what: 'receipt', rows: 1, of: 1, cells: 7, at: 13, wrong: [], options: [{ name: 'Guests' }, { name: 'Club members' }], count: 3, total: 84, in: 8, there: 1, wait: 3, failed: 1, text: 'It went wrong.', said: 'Changed.' };
  for (const code of ['written', 'partly', 'twin', 'kept', 'nothing', 'no-source', 'which-source', 'which-target', 'no-target', 'locked', 'open-elsewhere', 'changed', 'closed', 'scan-bad', 'cloud-sheet', 'too-many', 'batch', 'batch-over', 'stopped', 'busy', 'trouble', 'asked']) {
    const { answer, voice } = S.said({ code, data });
    assert.ok(answer && voice, code);
    assert.equal(/\bdone\b/i.test(answer), code === 'written', code);
    assert.doesNotMatch(answer + voice, /undefined|null|NaN|\[object/, code);
    assert.ok(answer.split(' ').length < 34, `${code} is short`);
  }
  assert.equal(S.said({ code: 'partly', data: { ...data, rows: 6, of: 7, wrong: ['Total'] } }).answer, 'Six of seven are in. “Total” didn’t arrive as it should, so I took that row out again.');
  assert.match(S.said({ code: 'partly', data: { ...data, rows: 0, wrong: ['Total'], stuck: true } }).answer, /couldn’t take that out again/);
  assert.equal(S.said({ code: 'batch-over', data: { in: 19, there: 1, wait: 0, failed: 0 } }).answer, '19 are in and 1 was there already.');
  assert.match(S.said({ code: 'nothing', data: { to: 'Expenses', unasked: 'limit' } }).answer, /spending limit/);
  assert.doesNotMatch(S.said({ code: 'no-source', data: { name: 'A very long private name of a letter from the clinic' } }).voice, /clinic/);
  assert.match(S.said({ code: 'written', data: { kind: 'form', cells: 9, rows: 1 } }).answer, /I haven’t sent it/);
});
