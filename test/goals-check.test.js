'use strict';
// Whether a result does what its step asked for: by counting where counting can tell, by a reader where it cannot, and never a
// guess in between. The odd ones here are how such results really look.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { measure, judge, priceIn, JUDGE } = require('../src/main/goals/check');
const { step, out, goals } = require('./goals-example');

const goal = { title: 'Trip', kind: 'trip', due: { day: '2027-03-09', is: 'departure' }, facts: [{ key: 'budget', label: 'Budget', value: '800 euros', type: 'money' }, { key: 'city', label: 'City', value: 'Lisbon' }], steps: [] };
const table = (head, ...rows) => ({ head, rows: rows.map((cells) => ({ cells })) });
const asks = (check, more = {}) => step('s1', 'Compare them', 'bob', { check: { say: 'as wanted', count: 0, fields: [], max: '', ...check }, ...more });
const see = (check, t, more = {}, g = goal) => measure(asks(check), out('Here they are.', { table: t, ...more }), g);
const three = table(['Hotel', 'Area', 'Price per night'], ['Alfama Rooms', 'Alfama', '90 €'], ['Rossio Stay', 'Baixa', '€ 110'], ['Graça View', 'Graça', '70 euros']);

test('enough of them, with what stands beside each', () => {
  assert.deepEqual(see({ count: 3, fields: ['price', 'area'], max: 'budget' }, three), { ok: true, missing: '' });
  assert.deepEqual(see({ count: 4 }, three), { ok: false, missing: 'only three of four' });
  assert.deepEqual(see({ count: 3, fields: ['rating'] }, three), { ok: false, missing: 'the rating is missing' });
  assert.equal(see({ count: 2, fields: ['neighbourhood', 'cost'] }, three).ok, true, 'other words for the same');
  const gap = structuredClone(three);
  gap.rows[1].cells[2] = '—';
  assert.deepEqual(see({ count: 3, fields: ['price'] }, gap), { ok: false, missing: 'the price of Rossio Stay is missing' });
  assert.equal(see({ count: 2, fields: ['price'] }, gap).ok, true, 'two good ones were wanted, and there are two');
  for (const word of ['', 'n/a', 'not listed', 'unknown', '…', '**-**']) { gap.rows[1].cells[2] = word; assert.equal(see({ count: 3, fields: ['price'] }, gap).ok, false, word); }
  assert.equal(see({ count: 3 }, table(['Hotel'], ['A'], ['B'], [''])).ok, false, 'an empty row is no row');
});

test('things side by side instead of one below the other', () => {
  const t = table(['', 'Alfama Rooms', 'Rossio Stay', 'Graça View'], ['Price', '90 €', '110 €', '70 €'], ['Area', 'Alfama', 'Baixa', 'Graça']);
  assert.equal(see({ count: 3, fields: ['price', 'area'], max: 'budget' }, t).ok, true);
  assert.equal(see({ count: 4, fields: ['price', 'area'] }, t).missing, 'only three of four');
});

test('nothing dearer than their budget, however a price is written', () => {
  for (const [text, value] of [['€1.299', 1299], ['1.299,00 €', 1299], ['1,299.50 USD', 1299.5], ['CHF 1’299.50', 1299.5], ['1 200 kr', 1200], ['from 90 euros', 90], ['3 nights, 950 euros', 950], ['$12', 12], ['£9.99 each', 9.99]]) assert.equal(priceIn(text)?.value, value, text);
  for (const text of ['', 'free', 'on request', null, undefined]) assert.equal(priceIn(text), null, String(text));
  const with_ = (price) => table(['Flight', 'Price'], ['One', price], ['Two', '100 €'], ['Three', '120 €']), look = (price) => see({ count: 3, fields: ['price'], max: 'budget' }, with_(price));
  assert.deepEqual(look('1.299 €'), { ok: false, missing: 'One costs more than 800 euros' });
  assert.equal(look('780–950 €').ok, true, 'it begins below');
  assert.equal(look('800 €').ok, true);
  assert.equal(look('$ 900').ok, null, 'another currency cannot be told here');
  assert.equal(see({ count: 2, fields: ['price'], max: 'budget' }, with_('5.000 €')).ok, true, 'two that fit are enough');
  const totals = table(['Hotel', 'Per night', 'Total'], ['A', '210 €', '840 €'], ['B', '100 €', '400 €']);
  assert.equal(see({ count: 2, fields: ['price'], max: 'budget' }, totals).missing, 'A costs more than 800 euros');
  assert.equal(see({ count: 3, max: 'gone' }, three).ok, true, 'a budget that is not there holds nobody up');
});

test('a day too late', () => {
  const late = table(['Shop', 'Price', 'Delivery'], ['One', '20 €', '8 March'], ['Two', '22 €', 'March 11'], ['Three', '25 €', '2027-03-20']);
  assert.deepEqual(see({ count: 3, fields: ['price'] }, late), { ok: false, missing: 'Two and Three are after 9 March' });
  assert.equal(see({ count: 1, fields: ['price'] }, late).ok, true);
  assert.equal(see({ count: 3, fields: ['price'] }, late, {}, { ...goal, due: null }).ok, true);
  const trains = table(['Train', 'Date'], ['Out', '9 March'], ['Back', '14 March']);
  assert.equal(see({ count: 2 }, trains).ok, true, 'the way back of a trip is after its first day, and right');
  const odd = table(['Shop', 'Delivery'], ['One', 'in 2–3 days'], ['Two', 'soon'], ['Three', '32 March']);
  assert.equal(see({ count: 3 }, odd).ok, true, 'what is no date is not guessed');
});

test('files that are there and not empty', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const good = path.join(dir, 'a.pptx'), empty = path.join(dir, 'b.pptx'), made = asks({ count: 20 }, { make: 'slides' });
  fs.writeFileSync(good, 'x');
  fs.writeFileSync(empty, '');
  assert.equal(measure(made, out('Ready.', { files: [good] }), goal).ok, true);
  assert.match(measure(made, out('Ready.', { files: [good, empty] }), goal).missing, /empty/);
  assert.match(measure(made, out('Ready.', { files: [path.join(dir, 'c')] }), goal).missing, /not there/);
  assert.match(measure(made, out('Ready.'), goal).missing, /no file/);
  assert.equal(measure(made, out('Ready.', { files: ['x'] }), goal, { exists: () => true }).ok, true);
});

test('what only a reader can tell is left to one', () => {
  assert.deepEqual(measure(asks({}), out('It is written.', { text: 'A letter.' }), goal), { ok: null, missing: '' });
  assert.equal(measure(asks({ count: 3 }), out('Three places are near.', { text: 'Sintra, Cascais and Setúbal.' }), goal).ok, null);
  assert.equal(see({ count: 3, fields: ['opening times'] }, three, { text: 'All of them have the same opening times, 10 to 18.' }).ok, null, 'it may stand in the text');
  assert.equal(measure(asks({}), null, goal).ok, false);
  assert.equal(measure(asks({}), out(''), goal).ok, false);
  // A table inside the text counts as one.
  assert.equal(measure(asks({ count: 2, fields: ['price'] }), out('Here.', { text: '| Name | Price |\n|---|---|\n| A | 5 € |\n| B | 6 € |' }), goal).ok, true);
  for (const g of goals) for (const s of g.steps) if (s.who === 'bob' && s.state === 'done' && s.make === 'text') assert.notEqual(measure(s, s.out, g).ok, false, `${g.title}: ${s.title}`);
});

test('the reader gets the order, what is good and the result; no answer is no verdict', async () => {
  const seen = [], s = asks({ say: 'three hotels in {city}', count: 3, fields: ['price'], max: 'budget' }, { what: 'Compare three hotels in {city}.' }), long = out('Here.', { text: 'x'.repeat(9000), table: three });
  const said = (answer) => judge(async (i, payload) => { seen.push([i, payload]); if (answer instanceof Error) throw answer; return answer; }, s, long, goal);
  assert.deepEqual(await said({ ok: true }), { ok: true, missing: '' });
  assert.equal(seen[0][0], JUDGE);
  assert.equal(seen[0][1].order, 'Compare three hotels in Lisbon.');
  assert.match(seen[0][1].check, /three hotels in Lisbon\. At least 3\. Beside each: price\. None above 800 euros/);
  assert.ok(JSON.stringify(seen[0][1]).length < 9500);
  assert.deepEqual(await said({ ok: false, missing: 'the prices' }), { ok: false, missing: 'the prices' });
  assert.equal((await said({ ok: false })).missing, 'not all of it is there');
  for (const odd of [new Error('x'), null, 'yes', {}, { ok: 'true' }, []]) assert.deepEqual(await said(odd), { ok: null, missing: '' });
});
