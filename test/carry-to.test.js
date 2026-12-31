'use strict';
// Where "Carry over" puts things: open and closed workbooks, text files, forms, Word documents, calendars, lists and
// tables in the browser. Everything runs on the pretend programs; what real Excel does is in windows-carry.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { desk, row, wish, workbook } = require('./carry-over/desk');
const Sheet = require('../src/main/rules/sheet');
const { tablesIn, best } = require('../src/main/office/lines');
const { book } = require('../src/main/rules/pages');

const EXPENSES = [['Date', 'Vendor', 'Invoice no.', 'Net', 'VAT', 'Total'], [{ date: '2026-12-03' }, 'Kern Papier', 'KP-104', 10.5, 2, 12.5], [{ date: '2026-12-04' }, 'Alder Tools', 'A-77', 83.19, 15.81, 99], [{ date: '2026-12-05' }, 'Mori', '0042', 1, 0, 1]];
const NEW = { Date: '2026-12-09', Vendor: 'Harbour Print', 'Invoice no.': '000317', Total: '1190.00' };
const cellsOf = (sheet, r, n) => Array.from({ length: n }, (_, i) => sheet.cell(r, i + 1));

// --- which table it is ---------------------------------------------------------------------------
test('the table in a sheet is found as people really lay it out', () => {
  const at = (values, formulas) => { const t = best(tablesIn(values, formulas)); return t && [t.top, t.first, t.last, t.left, t.right, !!t.total]; };
  assert.deepEqual(at([['Date', 'Vendor', 'Total'], ['1.2.26', 'A', 5], ['2.2.26', 'B', 6]]), [0, 1, 2, 0, 2, false]);
  assert.deepEqual(at([['Our expenses 2026'], [], ['Date', 'Vendor', 'Total'], ['1.2.26', 'A', 5], ['2.2.26', 'B', 6], ['', 'Total', 11]]), [2, 3, 4, 0, 2, true], 'under a title and above its total');
  assert.deepEqual(at([[], ['', 'Datum', 'Lieferant', 'Betrag'], ['', '1.2.26', 'A', 5], ['', 'Summe', '', 5]]), [1, 2, 2, 1, 3, true], 'not in the first column, in German');
  assert.deepEqual(at([['Date', 'Vendor', 'Total']]), [0, 1, 0, 0, 2, false], 'only headings yet');
  assert.deepEqual(at([['Vendor', 'Amount'], ['Total Energies', 5], ['Kern', 6], ['Total', 11]]), [0, 1, 2, 0, 1, true], 'a firm that is called Total is no total');
  assert.equal(best(tablesIn([[], []])), null);
  assert.equal(best(tablesIn([])), null);
});

// --- Excel, open ---------------------------------------------------------------------------------
async function withExcel(t, rows = EXPENSES, more = {}) {
  const d = await desk(t, { apps: { excel: true } }), b = d.programs.excel.open(rows, 'Expenses.xlsx', 'C:\\Docs');
  d.windows();
  return { d, b, ...more };
}

test('a row goes under the table of an open workbook, wherever the cursor is, and is read back', async (t) => {
  const { d } = await withExcel(t), [ref] = await d.to.find(wish('excel', 'expenses')), target = await d.to.open(ref);
  assert.equal(ref.kind, 'excel');
  assert.equal(target.name, 'Expenses');
  assert.equal(target.place, 'below row 4');
  assert.deepEqual(target.fields.map((f) => [f.label, f.type]).slice(0, 3), [['Date', 'date'], ['Vendor', 'name'], ['Invoice no.', 'code']]);
  assert.equal(target.known.length, 3);
  const r = row(target, NEW), got = await d.beside(() => d.to.write(target, [r], {}));
  assert.deepEqual(got.rows, [{ id: r.id, at: 5, ok: true, wrong: [] }]);
  assert.equal(got.by, 'cells');
  const now = await d.to.open(ref);
  assert.equal(now.known.length, 4);
  assert.deepEqual(now.known.at(-1).cells.c1, '2026-12-09', 'a day is a day');
  assert.equal(now.known.at(-1).cells.c3, '000317', 'zeros in front stay');
  assert.deepEqual([...(await d.to.has(now, [r, row(now, { ...NEW, Total: '1190.01' })]))], [r.id]);
});

test('names that begin like a formula stay what they are, and a workbook that has changed gets nothing', async (t) => {
  const { d } = await withExcel(t), [ref] = await d.to.find(wish('excel', 'Expenses.xlsx')), target = await d.to.open(ref);
  const odd = row(target, { ...NEW, Vendor: '=SUM(1) & Co' }), got = await d.beside(() => d.to.write(target, [odd], {}));
  assert.equal(got.rows[0].ok, true);
  assert.equal((await d.to.open(ref)).known.at(-1).cells.c2, '=SUM(1) & Co');
  await assert.rejects(d.beside(() => d.to.write(target, [row(target, NEW)], {})), { code: 'changed' });
  assert.equal((await d.to.open(ref)).known.length, 4, 'nothing more was written');
});

test('a wrong row is taken out again without touching the good ones', async (t) => {
  const { d } = await withExcel(t), [ref] = await d.to.find(wish('excel', 'expenses')), target = await d.to.open(ref);
  const rows = [row(target, NEW), row(target, { ...NEW, Vendor: 'Wrong one' }), row(target, { ...NEW, Vendor: 'Last one' })];
  await d.beside(async () => {
    const got = await d.to.write(target, rows, {});
    await d.to.takeOut(target, [{ ...rows[1], at: got.rows[1].at }]);
  });
  assert.deepEqual((await d.to.open(ref)).known.slice(3).map((k) => k.cells.c2), ['Harbour Print', 'Last one']);
  assert.match(await d.tell('undo that'), /^Taken back: .*is as it was/);
  assert.equal((await d.to.open(ref)).known.length, 3, 'one undo takes the two others out');
});

test('two workbooks that fit are a question, one that is not there is none, and a sheet is found by its name', async (t) => {
  const { d } = await withExcel(t);
  d.programs.excel.open(EXPENSES, 'Expenses 2025.xlsx', 'C:\\Docs');
  d.windows();
  assert.deepEqual((await d.to.find(wish('excel', 'expenses'))).map((r) => r.name), ['Expenses'], 'the one that is called exactly that');
  d.programs.excel.open(EXPENSES, 'Travel costs.xlsx', 'C:\\Docs');
  d.programs.excel.open(EXPENSES, 'Office costs.xlsx', 'C:\\Docs');
  d.windows();
  assert.equal((await d.to.find(wish('excel', 'costs'))).length, 2);
  assert.deepEqual(await d.to.find(wish('excel', 'inventory')), []);
});

// --- closed files --------------------------------------------------------------------------------
async function closed(t, name, bytes, options) {
  const d = await desk(t, options), file = d.at(`Documents/${name}`);
  fs.writeFileSync(file, bytes);
  d.ctx.files.found = [{ file, score: 5, time: 1 }];
  const [ref] = await d.to.find(wish('excel', path.basename(name).replace(/\.\w+$/, '')));
  return { d, file, ref };
}

test('rows go into a closed workbook with one writing: days, money, texts, and nothing else changes', async (t) => {
  const { d, file, ref } = await closed(t, 'Expenses.xlsx', workbook({ Costs: EXPENSES, Notes: [['a', 'b'], ['c', 'd']] }, { table: 'A1:F4' }));
  const before = book(fs.readFileSync(file)), target = await d.to.open(ref);
  assert.equal(target.kind, 'sheet-file');
  assert.equal(target.note, '');
  assert.deepEqual(target.known[0].cells, { c1: '2026-12-03', c2: 'Kern Papier', c3: 'KP-104', c4: '10.50', c5: '2.00', c6: '12.50' });
  const got = await d.beside(() => d.to.write(target, [row(target, NEW), row(target, { ...NEW, Vendor: 'Mori & <Söhne>' })], {}));
  assert.deepEqual(got.rows.map((r) => [r.at, r.ok]), [[5, true], [6, true]]);
  assert.equal(got.by, 'file');
  const now = await Sheet.table(file), after = book(fs.readFileSync(file));
  assert.deepEqual(now.rows.at(-1).cells, [{ date: '2026-12-09' }, 'Mori & <Söhne>', '000317', '', '', 1190]);
  assert.match(after.get('xl/tables/table1.xml'), /ref="A1:F6"/, 'the table grows with it');
  assert.equal(after.get('xl/worksheets/sheet2.xml'), before.get('xl/worksheets/sheet2.xml'));
  assert.match(after.get('xl/worksheets/sheet1.xml'), /<c r="A5" s="2"><v>46365<\/v>/, 'with the look of the days above');
  await d.tell('undo that');
  assert.deepEqual(book(fs.readFileSync(file)).get('xl/worksheets/sheet1.xml'), before.get('xl/worksheets/sheet1.xml'));
});

test('without Excel a list with a total, with formulas or with joined cells is not written in', async (t) => {
  const total = [...EXPENSES, ['', 'Total', '', { f: 'SUM(D2:D4)', v: 94.69 }, { f: 'SUM(E2:E4)', v: 17.81 }, { f: 'SUM(F2:F4)', v: 112.5 }]];
  const works = EXPENSES.map((r, i) => (i ? [...r.slice(0, 5), { f: `D${i + 1}+E${i + 1}`, v: r[5] }] : r));
  for (const [name, bytes, words] of [['Total', workbook({ A: total }), /total row/], ['Works', workbook({ A: works }), /Without Excel/], ['Joined', workbook({ A: EXPENSES }, { merge: 'A3:B3' }), /Without Excel/], ['Locked', workbook({ A: EXPENSES }, { protect: true }), /protected|Without Excel/]]) {
    const { d, file, ref } = await closed(t, `${name}.xlsx`, bytes), was = fs.readFileSync(file);
    await assert.rejects(d.to.open(ref), (e) => e.name === 'Trouble' && words.test(e.message), name);
    assert.deepEqual(fs.readFileSync(file), was);
  }
});

test('a closed list with a total is opened in Excel for it, and the row goes above the total', async (t) => {
  const total = [...EXPENSES.map((r) => r.map((c) => c?.date || c)), ['', 'Total', '', 94.69, 17.81, 112.5]];
  const { d, file, ref } = await closed(t, 'Costs.xlsx', workbook({ Costs: [...EXPENSES, ['', 'Total', '', { f: 'SUM(D2:D4)', v: 94.69 }, 17.81, 112.5]] }), { apps: { excel: true } });
  const target = await d.to.open(ref);
  assert.match(target.note, /open it in Excel/);
  // What stands on the card has to be there still once Excel has it.
  d.ctx.files.open = async () => { d.programs.excel.open([['Something', 'else'], [1, 2]], 'Costs.xlsx', path.dirname(file)); d.windows(); };
  await assert.rejects(d.beside(() => d.to.write(target, [row(target, NEW)], {})), { code: 'changed' });
  d.programs.excel.books.length = 0;
  d.windows();
  const again = await d.to.open(ref);
  d.ctx.files.open = async () => { const b = d.programs.excel.open(EXPENSES.map((r) => r.map((c) => c)).concat([total.at(-1)]), 'Costs.xlsx', path.dirname(file)); b.front.Name = 'Costs'; d.windows(); };
  const got = await d.beside(() => d.to.write(again, [row(again, NEW)], {}));
  assert.deepEqual(got.rows.map((r) => [r.at, r.ok]), [[5, true]]);
  assert.match((await d.to.open((await d.to.find(wish('excel', 'costs')))[0])).place, /above the total/);
});

test('text files keep their separator, their letters, their line ends and their way of writing', async (t) => {
  const write = async (name, bytes, values) => {
    const { d, file, ref } = await closed(t, name, bytes), target = await d.to.open(ref), got = await d.beside(() => d.to.write(target, [row(target, values)], {}));
    assert.ok(got.rows[0].ok, JSON.stringify(got));
    const now = fs.readFileSync(file);
    await d.tell('undo that');
    assert.deepEqual(fs.readFileSync(file), Buffer.from(bytes), `${name} is as it was`);
    return now;
  };
  const v = { Datum: '2026-12-09', Lieferant: 'Müller; Söhne', Betrag: '1190.50' };
  assert.equal((await write('Bills one.csv', 'Datum;Lieferant;Betrag\r\n03.12.2026;Kern;12,50\r\n04.12.2026;Alder;1.099,00\r\n', v)).toString(), 'Datum;Lieferant;Betrag\r\n03.12.2026;Kern;12,50\r\n04.12.2026;Alder;1.099,00\r\n09.12.2026;"Müller; Söhne";1.190,50\r\n');
  assert.equal((await write('Bills two.csv', Buffer.from('Datum;Lieferant;Betrag\n03.12.2026;Käfer;12,50\n04.12.2026;Mori;9,00', 'latin1'), v)).toString('latin1'), 'Datum;Lieferant;Betrag\n03.12.2026;Käfer;12,50\n04.12.2026;Mori;9,00\n09.12.2026;"Müller; Söhne";1190,50\n', 'an old file in its old letters, without a last line end');
  assert.equal((await write('Bills three.csv', '"Date","Vendor","Total"\n"2026-12-03","Kern","12.50"\n"2026-12-04","A ""B"" C","3.00"\n', { Date: '2026-12-09', Vendor: '-Kern', Total: '5.00' })).toString().split('\n')[3], '"2026-12-09","\'-Kern","5.00"');
  assert.equal((await write('Bills four.tsv', 'Date\tVendor\tTotal\n12/03/2026\tKern\t12.50\n12/24/2026\tMori\t3.00\n\n\n', { Date: '2026-12-09', Vendor: 'Harbour', Total: '5.00' })).toString(), 'Date\tVendor\tTotal\n12/03/2026\tKern\t12.50\n12/24/2026\tMori\t3.00\n12/09/2026\tHarbour\t5.00\n\n\n');
  const wide = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Date\tVendor\nx\ty\n', 'utf16le')]);
  assert.equal((await write('Bills five.csv', wide, { Vendor: 'Žižek' })).toString('utf16le').slice(1), 'Date\tVendor\nx\ty\n\tŽižek\n');
});

test('a closed file that was changed, is held or is in an old form is not written in', async (t) => {
  const { d, file, ref } = await closed(t, 'Expenses.csv', 'Date,Vendor,Total\n2026-12-03,Kern,12.50\n'), target = await d.to.open(ref);
  fs.appendFileSync(file, '2026-12-04,Mori,1.00\n');
  await assert.rejects(d.beside(() => d.to.write(target, [row(target, { Vendor: 'x' })], {})), { code: 'changed' });
  fs.rmSync(file);
  await assert.rejects(d.to.open(ref), { code: 'no-target' });
  const old = d.at('Documents/Old.xls');
  fs.writeFileSync(old, 'x');
  await assert.rejects(d.to.open({ id: 'file:x', kind: 'sheet-file', name: 'Old', file: old }), /older form/);
  await assert.rejects(d.to.open(ref, { like: { file: file.toUpperCase() } }), { code: 'no-target' }, 'a document is never its own target');
});
