'use strict';
// "Carry over" into the boxes of a page: what is filled in, what is left to the user, and that nothing is ever pressed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { desk, row, wish } = require('./carry-over/desk');
const { page, COMBO, CHECK } = require('./carry-over/page');
const { whose } = require('../src/main/carry-over/to/form');

const BOXES = () => [
  { heading: 'Expense' }, { name: 'Supplier *' }, { name: 'DD/MM/YYYY', words: 'Invoice date' }, { words: 'Invoice number:' }, { name: 'Total amount (EUR)' },
  { name: 'Category', type: COMBO, mouse: true }, { name: 'IBAN' }, { name: 'Password', password: true, value: 'hunter2' }, { name: 'I agree to the terms', type: CHECK }, { button: 'Submit' },
];
async function form(t, boxes = BOXES(), options) {
  const d = await desk(t, options?.desk), p = page(d, boxes, options);
  d.windows(p.win);
  const refs = await d.to.find(wish('form'));
  return { d, p, ref: refs[0], refs };
}

test('boxes are told by what stands beside them, and what is the user’s is marked', async (t) => {
  const { d, ref } = await form(t), target = await d.to.open(ref);
  assert.equal(target.kind, 'form');
  assert.equal(target.name, 'Expense report');
  assert.equal(target.many, false);
  assert.deepEqual(target.fields.map((f) => [f.label, f.type, !!f.yours]), [['Supplier', 'name', false], ['Invoice date', 'date', false], ['Invoice number', 'code', false], ['Total amount (EUR)', 'amount', false], ['Category', 'text', false], ['IBAN', target.fields[5].type, true], ['Password', target.fields[6].type, true]]);
  assert.equal(target.fields[0].need, true);
  assert.deepEqual([target.fields[1].form.order, target.fields[1].form.year], ['dmy/', 4]);
  assert.equal(target.fields[6].was, '', 'what is in a password box is never told');
  assert.doesNotMatch(JSON.stringify(target), /hunter2/);
  assert.equal(JSON.stringify((await d.to.open(ref)).stamp), JSON.stringify(target.stamp));
});

test('each box is filled from the inside and read back; one that needs the mouse is left and named', async (t) => {
  const { d, p, ref } = await form(t), target = await d.to.open(ref);
  const r = row(target, { Supplier: 'Harbour Print', 'Invoice date': '2026-12-09', 'Invoice number': '000317', 'Total amount (EUR)': '1190.00', Category: 'Print' });
  const got = await d.beside(() => d.to.write(target, [r], {}));
  assert.deepEqual(p.puts, [['Supplier *', 'Harbour Print'], ['DD/MM/YYYY', '09/12/2026'], ['Invoice number:', '000317'], ['Total amount (EUR)', r.cells[3].put]]);
  assert.equal(got.by, 'boxes');
  assert.deepEqual(got.rows.map((x) => [x.ok, x.wrong.map((w) => w.key)]), [[true, []], [false, [target.fields[4].key]]]);
  assert.match(got.said, /Left for you: Category/);
  assert.deepEqual(p.pressed, []);
  const said = await d.tell('undo that');
  assert.match(said, /4 boxes/);
  assert.deepEqual(p.boxes.filter((b) => 'value' in b).map((b) => b.value), ['', '', '', '', '', '', 'hunter2', '']);
});

test('a page that writes a number its own way is no mistake, one that empties a box again is', async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'Vendor' }, { name: 'Total', shows: (s) => `€ ${s}` }, { name: 'Date', eats: true }]), target = await d.to.open(ref);
  const got = await d.beside(() => d.to.write(target, [row(target, { Vendor: 'Kern', Total: '12.50', Date: '2026-12-09' })], {}));
  assert.deepEqual(got.rows.map((x) => x.ok), [true, false]);
  assert.equal(got.rows[1].wrong[0].key, target.fields[2].key);
  await d.tell('undo that');
  assert.deepEqual(p.boxes.map((b) => b.value), ['', '', ''], 'also the one that looked different afterwards');
});

test('what somebody has typed since is not written over, and another form gets nothing', async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'Vendor' }, { name: 'Total' }, { name: 'City' }]), target = await d.to.open(ref);
  p.boxes[1].value = '99';
  const got = await d.beside(() => d.to.write(target, [row(target, { Vendor: 'Kern', Total: '12.50' })], {}));
  assert.equal(p.boxes[1].value, '99');
  assert.deepEqual(got.rows[1].wrong.map((w) => w.found), ['99']);
  p.boxes[2].name = p.list[2].name = 'Card number';
  await assert.rejects(d.beside(() => d.to.write(target, [row(target, { Vendor: 'Mori' })], {})), { code: 'changed' });
  assert.equal(p.boxes[0].value, 'Kern');
  d.windows();
  d.input.windows = [];
  await assert.rejects(d.to.open(ref), { code: 'closed' });
});

test('ordinary numbers of an invoice may go in, but are to be looked at; private ones never', () => {
  for (const l of ['Customer number', 'Policy number', 'Reference no.', 'Your reference number', 'Client no']) assert.deepEqual([l, whose(l).yours, !!whose(l).doubt], [l, '', true]);
  for (const l of ['Tax', 'VAT amount', 'Order number', 'PO number', 'Invoice number', 'Total', 'Date', 'City']) assert.deepEqual([l, whose(l).yours], [l, '']);
  for (const l of ['Card number', 'IBAN', 'Passport number', 'Tax ID', 'Account number', 'CVV', 'Security code', 'Password', 'Signature', 'I agree', 'Social security number', 'Kontonummer', 'Verification code', 'Date of signature']) assert.ok(whose(l).yours, l);
  assert.ok(whose('Number', 'Card details').yours || whose('Name', 'Card number').yours);
});

test('a chat, a search, a private window or a sheet is no form', async (t) => {
  assert.equal((await form(t, [{ name: 'Message Dana' }])).ref, undefined);
  assert.equal((await form(t, [{ name: 'Search' }, { name: 'Find in page' }])).ref, undefined);
  assert.equal((await form(t, BOXES(), { title: 'Expense report - Google Chrome (Incognito)' })).ref, undefined);
  assert.equal((await form(t, BOXES(), { exe: 'excel', title: 'Book1 - Excel' })).ref, undefined);
});

test('boxes with the same name are told apart by their heading', async (t) => {
  const { d, p, ref } = await form(t, [{ heading: 'Supplier' }, { name: 'City' }, { name: 'Name' }, { heading: 'Customer' }, { name: 'City' }, { name: 'Name' }]), target = await d.to.open(ref);
  assert.deepEqual(target.fields.map((f) => f.label), ['Supplier City', 'Supplier Name', 'Customer City', 'Customer Name']);
  await d.beside(() => d.to.write(target, [row(target, { 'Supplier City': 'Bremen', 'Customer City': 'Kiel' })], {}));
  assert.deepEqual([p.boxes[1].value, p.boxes[4].value], ['Bremen', 'Kiel']);
  await d.tell('undo that');
  assert.deepEqual([p.boxes[1].value, p.boxes[4].value], ['', '']);
});

test('nothing in form.js can click, press a key or bring a button to life', () => {
  const text = fs.readFileSync(require.resolve('../src/main/carry-over/to/form'), 'utf8').replace(/\/\/.*|\/\*[^]*?\*\//g, '');
  assert.ok(!(/pressIn|\.act\(|clicks?\(|combo\(|\.keys?\(|key(?:Down|Up)|tap\(|\.press|typeText|scrollIn|mouse\w*\(|submit\(/i).test(text));
  assert.deepEqual([...new Set([...text.matchAll(/uia\.(\w+)/g)].map((m) => m[1]))].sort(), ['called', 'find', 'outline', 'setIn']);
  assert.deepEqual([...new Set([...text.matchAll(/input\.(\w+)/g)].map((m) => m[1]))].sort(), ['listWindows', 'ownWindow']);
});

test('when the page changes in the middle, the next record gets nothing, neither a value nor what was taken back', async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'Vendor' }, { name: 'Total' }, { name: 'City' }]), target = await d.to.open(ref), put = d.ctx.uia.setIn;
  d.ctx.uia.setIn = async (...a) => { const got = await put(...a); d.input.listWindows().find((w) => w.id === p.win.id).title = 'Another report - Google Chrome'; return got; };
  const got = await d.beside(() => d.to.write(target, [row(target, { Vendor: 'Kern', Total: '12.50', City: 'Northwick' })], {}));
  assert.deepEqual(p.puts, [['Vendor', 'Kern']]);
  assert.ok(got.rows.every((r) => !r.ok) && got.stuck, 'and he says that it is not done, and still stands there');
});

/** A page that puts what is typed into its title, a moment later as Chrome does. */
function liveTitle(d, p, title, late = 0) {
  const put = d.ctx.uia.setIn, win = () => d.input.listWindows().find((w) => w.id === p.win.id), show = () => (win().title = title(p.boxes.map((b) => b.value)));
  d.ctx.uia.setIn = async (...a) => { const got = await put(...a); late ? setTimeout(show, late) : show(); return got; };
}
for (const late of [0, 40]) test(`a page that shows in its title what is typed is still the same page, ${late ? 'also when the title comes late' : 'box after box'}`, async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'First name' }, { name: 'Last name' }, { name: 'E-mail' }], { title: 'New contact - Google Chrome' }), target = await d.to.open(ref);
  liveTitle(d, p, ([a, b]) => `${`${a} ${b}`.trim() || 'New contact'} - Google Chrome`, late);
  const got = await d.beside(() => d.to.write(target, [row(target, { 'First name': 'Dana', 'Last name': 'Fox', 'E-mail': 'dana.fox@example.com' })], {}));
  assert.deepEqual([got.rows.map((r) => r.ok), !!got.stuck], [[true], false]);
  assert.deepEqual(p.boxes.map((b) => b.value), ['Dana', 'Fox', 'dana.fox@example.com']);
  await d.tell('undo that');
  assert.deepEqual(p.boxes.map((b) => b.value), ['', '', '']);
});

test('a title with the same name over other boxes is another record, and gets nothing', async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'Vendor' }, { name: 'Total' }, { name: 'City' }], { title: 'New bill - Google Chrome' }), target = await d.to.open(ref), put = d.ctx.uia.setIn;
  // The next record comes to the front, which is for the same vendor and has a city of its own.
  d.ctx.uia.setIn = async (...a) => { const got = await put(...a); d.input.listWindows().find((w) => w.id === p.win.id).title = 'Bill for Kern - Google Chrome'; p.boxes[2].value = 'Kiel'; return got; };
  const got = await d.beside(() => d.to.write(target, [row(target, { Vendor: 'Kern', Total: '12.50' })], {}));
  assert.deepEqual(p.puts, [['Vendor', 'Kern']]);
  assert.ok(got.rows.every((r) => !r.ok) && got.stuck);
});

test('what did not all arrive goes out again, also where the title has followed the typing', async (t) => {
  const { d, p, ref } = await form(t, [{ name: 'First name' }, { name: 'Last name' }, { name: 'City', eats: true }], { title: 'New contact - Google Chrome' }), target = await d.to.open(ref);
  liveTitle(d, p, ([a, b]) => `${`${a} ${b}`.trim() || 'New contact'} - Google Chrome`, 30);
  const got = await d.beside(() => d.to.write(target, [row(target, { 'First name': 'Dana', 'Last name': 'Fox', City: 'Kiel' })], {}));
  assert.ok(got.rows.some((r) => !r.ok) && !got.stuck);
  // And once more a moment later: the title is that of a while ago.
  d.input.listWindows().find((w) => w.id === p.win.id).title = 'Fox, Dana - Google Chrome';
  await d.beside(() => d.to.takeOut(target));
  assert.deepEqual(p.boxes.map((b) => b.value), ['', '', '']);
});
