'use strict';
// "Carry over" from the paper to the entry with everything real but Windows and the model: the finders of both sides, the
// engine between them, the pretend Excel, files on the disk, one question, and one undo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { reach, from, pdf, INVOICE } = require('./carry-over/reach');
const { workbook } = require('./carry-over/desk');
const { page } = require('./carry-over/page');
const { Engine } = require('../src/main/carry-over/engine');
const { table } = require('../src/main/rules/sheet');

/** @param yes what is answered to each card: a text for "no", or nothing for "yes" */
async function whole(t, options = {}) {
  const d = await reach(t, options), asked = [];
  d.agent.askApproval = async (question, more = {}) => { asked.push({ question, items: more.items }); return d.answer ? d.answer(question, more) : { yes: true, why: '' }; };
  const kept = {}, record = (id) => (kept[id] ||= { all: [], put(v) { this.all = [{ id: '1', ...v }]; return this.all[0]; }, list() { return this.all; }, drop() { this.all = []; }, read() { return this.all[0] || null; } });
  const engine = new Engine({ ctx: d.ctx, from: d.from, to: d.to, record, question: (c) => `Put this into ${c.to}?` });
  t.after(() => engine.close());
  const over = async () => { for (let i = 0; i < 400 && engine.batch?.running; i++) await new Promise((r) => setTimeout(r, 25)); };
  return Object.assign(d, { engine, asked, over });
}
const wish = (kind, name, more = {}) => ({ ...from(), to: { kind, name, sheet: '' }, ...more });
const cellsOf = (d, rows = 7, wide = 6) => Array.from({ length: rows }, (_, r) => Array.from({ length: wide }, (_, c) => d.programs.excel.books[0].front.look(`${'ABCDEF'[c]}${r + 1}`).f ?? null));

test('an invoice as a PDF goes into the open sheet, above its total, and "undo that" takes it out again', async (t) => {
  const d = await whole(t, { apps: { excel: true } }), file = d.put('Downloads/Harbour Print.pdf', pdf([INVOICE]));
  d.programs.excel.open([['Date', 'Supplier', 'Invoice no.', 'Net', 'VAT', 'Total'], [{ date: '2026-02-03' }, 'Willow Garden', '4502', 90, 18, 108], [{ date: '2026-02-20' }, 'Fern Stationery', '5512', 40, 8, 48], ['Total', '', '', 130, 26, 156]], 'Expenses.xlsx');
  const w = d.windows({ exe: 'sumatrapdf', title: 'Harbour Print.pdf - SumatraPDF' });
  w.forEach((x) => (x.front = x.exe === 'sumatrapdf'));
  d.set.shows[w.at(-1).id] = file;
  const before = JSON.stringify(cellsOf(d));
  const out = await d.engine.begin(wish('excel', 'expenses'));
  assert.equal(out.code, 'written', JSON.stringify(out));
  assert.equal(d.asked.length, 1);
  const got = cellsOf(d);
  assert.deepEqual(got[3].slice(1), ['Harbour Print Ltd', 'HP-2041', 165.5, 33.1, 198.6], JSON.stringify(got));
  assert.match(JSON.stringify(got[3][0]), /2026-03-14/);
  assert.equal(got[4][0], 'Total');
  d.answer = () => ({ yes: false, why: 'they said no' }); // he asks whether to add it all the same
  const again = await d.engine.begin(wish('excel', 'expenses'));
  assert.equal(again.code, 'twin', 'the same paper is not put in twice');
  await d.tell('undo that');
  assert.equal(JSON.stringify(cellsOf(d)), before);
});

test('a folder of invoices goes into a closed CSV file after one card, with one undo for all that followed', async (t) => {
  const d = await whole(t), bills = (n, who, day, net) => `${who}\nInvoice number: ${n}\nInvoice date: ${day}\nSubtotal    ${net.toFixed(2)}\nVAT 20%    ${(net * 0.2).toFixed(2)}\nTotal due    ${(net * 1.2).toFixed(2)}`;
  for (let i = 1; i <= 13; i++) d.put(`Bills/bill ${i}.pdf`, pdf([bills(`B-${100 + i}`, i % 2 ? 'Harbour Print Ltd' : 'Willow Garden Ltd', `${i + 1} March 2026`, 10 * i)]));
  d.put('Bills/readme.txt', 'These are the bills of March, please put them into the list.');
  const csv = d.put('Bills/Expenses.csv', 'Date;Supplier;Invoice no.;Net;VAT;Total\r\n03.02.2026;Willow Garden Ltd;4502;90,00;18,00;108,00\r\n20.02.2026;Fern Stationery;5512;40,00;8,00;48,00\r\n'), was = fs.readFileSync(csv, 'utf8');
  d.ctx.files.found = [{ file: csv, score: 3 }];
  const [w] = d.windows({ exe: 'explorer', title: 'Bills', front: true });
  d.set.explorer = [{ id: String(w.id), name: 'Bills', folder: path.dirname(csv), files: [] }];
  const out = await d.engine.many(wish('excel', 'expenses', { act: 'many', folder: 'this' }));
  assert.equal(out.code, 'batch', JSON.stringify(out));
  await d.engine.goOn();
  await d.over();
  const v = d.engine.batch.view();
  const { rows } = await table(csv);
  assert.equal(d.asked.length, 1, 'one yes');
  assert.equal(rows.length, 2 + 13, JSON.stringify([v.waiting, rows.slice(2)], null, 1).slice(0, 3000));
  assert.deepEqual([...new Set(rows.slice(2).map((r) => r.cells[2]))].length, 13);
  assert.match(fs.readFileSync(csv, 'utf8'), /02\.03\.2026;Harbour Print Ltd;B-101;10,00;2,00;12,00\r\n/, 'written as the file writes it');
  assert.equal(v.waiting.length, 1, 'the text about them waits for a look');
  for (const j of d.undo.journal.jobs.filter((x) => x.steps.some((s) => !s.undone))) await d.undo.undoJob(j.id);
  assert.equal(fs.readFileSync(csv, 'utf8'), was);
});

test('who wrote a mail goes into the boxes of a page; nothing is pressed there', async (t) => {
  const d = await whole(t), p = page(d, [{ name: 'First name *' }, { name: 'Last name *' }, { name: 'E-mail' }, { name: 'Phone' }, { name: 'IBAN' }, { button: 'Submit' }], { title: 'Register - Google Chrome', front: false });
  const w = d.windows({ exe: 'chrome', title: 'Mail from Dana - Google Chrome', front: true }, p.win);
  d.set.words[w[0].id] = 'Hello,\nplease add me to the course.\nFirst name: Dana\nLast name: Fox\nE-mail: dana.fox@example.com\nPhone: 020 5550 1234\nIBAN: XX00 0000 0000 0000';
  const out = await d.engine.begin(wish('form', 'register', { want: 'one' }));
  assert.ok(['written', 'partly'].includes(out.code), JSON.stringify(out));
  assert.deepEqual(p.boxes.slice(0, 5).map((b) => b.value), ['Dana', 'Fox', 'dana.fox@example.com', '020 5550 1234', '']);
  assert.deepEqual(p.pressed, []);
  await d.tell('undo that');
  assert.deepEqual(p.boxes.slice(0, 5).map((b) => b.value), ['', '', '', '', '']);
});

test('people out of a list in Excel go into a closed workbook; the source is not its own target', async (t) => {
  const d = await whole(t), a = d.put('Documents/New members.xlsx', workbook({ List: [['Name', 'Mail'], ['Dana Fox', 'dana.fox@example.com'], ['Lee Heron', 'lee.heron@example.com']] })), b = d.put('Documents/Members.xlsx', workbook({ Members: [['First name', 'Last name', 'E-mail'], ['Ann', 'Poe', 'ann.poe@example.com']] }));
  d.ctx.files.found = [{ file: a, score: 2 }, { file: b, score: 2 }];
  const out = await d.engine.begin({ ...wish('excel', 'members'), want: 'people', from: { kind: '', name: 'new members', what: 'table' } });
  assert.equal(out.code, 'written', JSON.stringify(out));
  assert.deepEqual((await table(b)).rows.slice(1).map((r) => r.cells), [['Dana', 'Fox', 'dana.fox@example.com'], ['Lee', 'Heron', 'lee.heron@example.com']]);
});

test('no paper, a blurry one, a sheet in use and a "no" leave everything as it was', async (t) => {
  const d = await whole(t), csv = d.put('Documents/Expenses.csv', 'Date,Supplier,Total\n2026-02-03,Willow Garden,108.00\n'), was = fs.readFileSync(csv, 'utf8');
  d.ctx.files.found = [{ file: csv, score: 3 }];
  assert.equal((await d.engine.begin(wish('excel', 'expenses'))).code, 'no-source');
  const photo = d.put('Pictures/slip.jpg', 'x'), w = d.windows({ exe: 'photos', title: 'slip.jpg - Photos', front: true });
  d.set.shows[w[0].id] = photo;
  assert.equal((await d.engine.begin(wish('excel', 'expenses'))).code, 'scan-bad');
  d.set.scans['slip.jpg'] = 'Harbour Print Ltd\nReceipt 77\nDate 12 May 2026\nNet\t2.50\nVAT 20%\t0.50\nTotal\t3.00';
  d.answer = () => ({ yes: false, why: 'they said no' });
  assert.equal((await d.engine.begin(wish('excel', 'expenses'))).code, 'kept');
  assert.equal(fs.readFileSync(csv, 'utf8'), was);
  d.answer = async () => { fs.appendFileSync(csv, '2026-05-01,Fern Stationery,48.00\n'); return { yes: true }; };
  const out = await d.engine.begin(wish('excel', 'expenses'));
  assert.match(fs.readFileSync(csv, 'utf8'), /Fern Stationery,48\.00\n2026-05-12,Harbour Print Ltd,3\.00\n$/, `it is put under what came meanwhile, ${JSON.stringify(out)}`);
});

test('the yes was for the record on the card: another one with the same boxes is asked about anew, by its name', async (t) => {
  const d = await whole(t), file = d.put('Downloads/bill.pdf', pdf([INVOICE])), p = page(d, [{ name: 'Supplier', value: '' }, { name: 'Invoice number', value: '' }, { name: 'Total', value: '' }], { title: 'New bill for Willow Garden - Books - Google Chrome' });
  d.windows(p.win);
  const win = () => d.input.listWindows().find((w) => w.id === p.win.id), mine = wish('form', '', { from: { kind: 'file', name: '', what: '', ref: { id: `file:${file}`, kind: 'file', name: 'bill.pdf', file } } });
  d.answer = () => { if (d.asked.length > 1) return { yes: false, why: 'they said no' }; win().title = 'New bill for Fern Stationery - Books - Google Chrome'; return { yes: true, why: '' }; };
  const out = await d.engine.begin(mine);
  assert.equal(out.code, 'kept', JSON.stringify(out));
  assert.deepEqual(p.boxes.map((b) => b.value), ['', '', ''], 'nothing went into the other record');
  assert.deepEqual(d.asked.map((a) => a.items[0].carry.to), ['New bill for Willow Garden - Books', 'New bill for Fern Stationery - Books']);
  // What only comes and goes in the title is still the same record.
  d.answer = () => { win().title = '(2) New bill for Fern Stationery - Books - Google Chrome'; return { yes: true, why: '' }; };
  const again = await d.engine.begin(mine);
  assert.equal(again.code, 'written', JSON.stringify(again));
  assert.equal(d.asked.length, 3);
});

test('people for a table in the browser take their addresses and numbers along', async (t) => {
  const d = await whole(t), file = d.put('Downloads/guests.txt', 'Guests\nDana Fox, dana@example.com, 030 1234567\nAnn Reed, ann@example.com, 030 1234568'), left = [];
  d.windows({ exe: 'chrome', title: 'Guests - Google Sheets - Google Chrome', front: true });
  d.ctx.clip = { leave: async (text) => { left.push(text); } };
  const out = await d.engine.begin(wish('paste', '', { want: 'people', from: { kind: 'file', name: '', what: '', ref: { id: `file:${file}`, kind: 'file', name: 'guests.txt', file } } }));
  assert.equal(out.code, 'cloud-sheet');
  assert.deepEqual(d.asked[0].items[0].carry.rows[0].cells.map((c) => c.label), ['Name', 'Email', 'Phone']);
  assert.equal(left[0], 'Dana Fox\tdana@example.com\t030 1234567\r\nAnn Reed\tann@example.com\t030 1234568');
});
