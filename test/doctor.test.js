'use strict';
// The spreadsheet check: what counts as a mistake and what does not, before and after, the changed copy, and the way back
// from a number to its sources.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { make, book } = require('../src/main/rules/pages');
const { Session } = require('../src/main/doctor/session');
const { parse, write, relative, moved } = require('../src/main/doctor/formula');
const { asNumber, asDay, convert } = require('../src/main/doctor/checks');
const { command } = require('../src/main/doctor/voice');
const { checked, packet } = require('../src/main/doctor/plain');
const { Calc } = require('../src/main/doctor/calc');
const { links, Room } = require('../src/main/doctor/room');
const { letters } = require('../src/main/doctor/refs');
const { example } = require('../src/main/doctor/example');
const { home } = require('./own-home');

const CODES = ['', '"$"#,##0.00', 'yyyy-mm-dd', '0%', '#,##0.00 "€"', '0'], MARK = 'macro bytes that nobody may touch';
/** A workbook from rows: numbers, words, '=formula' with its result as ['=A1*2', 4], and { v, s } with a look from CODES. */
function wb(sheets, { names = '', links: outside = [], extra = {} } = {}) {
  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const cell = (it, r, c) => {
    if (it === null || it === undefined || it === '') return '';
    const { v, s = 0 } = it?.constructor === Object ? it : { v: it }, [f, value] = Array.isArray(v) ? v : [null, v], ref = letters(c) + r;
    const t = typeof value === 'string' ? (value.startsWith('#') ? 'e' : 'str') : '';
    return `<c r="${ref}" s="${s}"${t && ` t="${t}"`}>${f ? `<f>${x(f.slice(1))}</f>` : ''}${value === undefined ? '' : `<v>${x(value)}</v>`}</c>`;
  };
  const files = {
    '[Content_Types].xml': '<Types><Override PartName="/xl/calcChain.xml" ContentType="calc"/></Types>', '_rels/.rels': '<Relationships><Relationship Id="r" Type="x/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${outside.length ? `<externalReferences>${outside.map((_, i) => `<externalReference r:id="rX${i}"/>`).join('')}</externalReferences>` : ''}${names}</workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rS" Type="x/styles" Target="styles.xml"/><Relationship Id="rC" Type="x/calcChain" Target="calcChain.xml"/>${outside.map((_, i) => `<Relationship Id="rX${i}" Type="x/externalLink" Target="externalLinks/e${i}.xml"/>`).join('')}</Relationships>`,
    'xl/styles.xml': `<styleSheet><numFmts count="${CODES.length - 1}">${CODES.slice(1).map((c, i) => `<numFmt numFmtId="${170 + i}" formatCode="${x(c)}"/>`).join('')}</numFmts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><cellXfs count="${CODES.length}">${CODES.map((c, i) => `<xf numFmtId="${c ? 169 + i : 0}" fontId="0" fillId="0" borderId="0"/>`).join('')}</cellXfs></styleSheet>`,
    'xl/calcChain.xml': '<calcChain/>', 'xl/vbaProject.bin': MARK,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet>${s.cols || ''}<sheetData>${s.rows.map((row, r) => `<row r="${r + 1}"${s.off?.includes(r + 1) ? ' hidden="1"' : ''}>${row.map((it, c) => cell(it, r + 1, c + 1)).join('')}</row>`).join('')}</sheetData>${s.after || ''}</worksheet>`; });
  outside.forEach((t, i) => { files[`xl/externalLinks/e${i}.xml`] = '<externalLink/>'; files[`xl/externalLinks/_rels/e${i}.xml.rels`] = `<Relationships><Relationship Id="rId1" Type="x/externalLinkPath" Target="${t}" TargetMode="External"/></Relationships>`; });
  return make({ ...files, ...extra });
}
const look = (sheets, more) => new Session(wb(sheets, more), 'xlsx', { links: more?.states || [] });
const kinds = (s) => s.found.map((f) => `${f.kind} ${s.view(f).where}`);
/** Ten orders: price, pieces, amount, and their total. */
const orders = (change = () => {}, n = 10) => {
  const rows = [['Article', 'Price', 'Pieces', 'Amount']];
  for (let i = 0; i < n; i++) rows.push([`Thing ${'abcdefghijklmnop'[i]}`, { v: 10 + i, s: 1 }, 2 + (i % 4), { v: [`=B${i + 2}*C${i + 2}`, (10 + i) * (2 + (i % 4))], s: 1 }]);
  const sum = () => rows.slice(1, n + 1).reduce((s, r) => s + (Array.isArray(r[3].v) ? r[3].v[1] : r[3].v), 0);
  rows.push([], ['Total', null, null, { v: [`=SUM(D2:D${n + 1})`, sum()], s: 1 }]);
  change(rows, sum);
  return [{ name: 'Orders', rows }];
};

test('formulas are read, written and moved without a change in their meaning', () => {
  for (const f of ['SUM(A1:B2)*2', 'VLOOKUP($A2,Prices!$A$1:$C$9,3)', 'IF(A1>=5,"x ""y",-B2%)', "'My sheet'!A:A", 'SUM(Table1[Price])+[@Qty]', '_xlfn.XLOOKUP(A1,B:B,C:C,,1)', '{1,2;3,4}', '[1]Sheet1!$A$1+Jan:Mar!B2', '-2^2']) assert.equal(write(parse(f)), f);
  assert.equal(relative(parse('B2*$F$1'), 2, 4), relative(parse('B9*$F$1'), 9, 4));
  assert.equal(write(moved(parse('B2*$F$1+C$1'), 3, 1)), 'C5*$F$1+D$1');
});
test('text that is a number, and text that only has digits', () => {
  assert.deepEqual([asNumber('1,234.50 ').v, asNumber('1.234,5').v, asNumber('12\u00a0').v, asNumber('(40)').v, asNumber('5%').v], [1234.5, 1234.5, 12, -40, 0.05]);
  assert.deepEqual([asNumber('1.234').v, asNumber('1.234').other], [1.234, 1234]);
  for (const s of ['0071', '12-34', 'A4', '3.4.5', '']) assert.equal(asNumber(s), null, s);
  assert.equal(asDay('31/12/2026').v, 46387);
  assert.equal(typeof asDay('03/04/2026').other, 'number');
  assert.equal(asDay('40/40/2026'), null);
  assert.deepEqual([convert(500, 'g', 'kg'), convert(1, 'kg', 'm')], [0.5, null]);
});
test('a clean sheet has no findings, and is still not called correct', () => {
  const s = look(orders());
  assert.deepEqual(kinds(s), []);
  const words = JSON.stringify([s.report(), s.explain(), s.why(0, 'D13')]);
  assert.doesNotMatch(words, /\b(?:correct|error-free|no errors|no mistakes|all right)\b/i);
  assert.match(s.report().not.at(-1), /only you can tell/);
  assert.equal(s.report().checked.length, 12);
});
test('each of the mistakes, and what would be there instead', () => {
  const one = (change, more) => { const s = look(orders(change), more), f = s.found[0]; return [s, f ? s.view(f) : {}, s.found.length]; };
  let [s, f] = one((r) => { r[5][3] = { v: 999, s: 1 }; });
  assert.deepEqual([f.kind, f.where, f.neighbor, f.change.words], ['typed', 'D6', '=B6*C6', '$971.00']);
  [s, f] = one((r) => { r[5][3] = { v: ['=B6*C5', 70], s: 1 }; });
  assert.deepEqual([f.kind, f.where], ['odd', 'D6']);
  [s, f] = one((r) => { r[12][3].v[0] = '=SUM(D2:D9)'; });
  assert.deepEqual([f.kind, f.neighbor], ['short', '=SUM(D2:D11)']);
  [s, f] = one((r) => { r[4][2] = '5 '; });
  assert.deepEqual([f.kind, f.where], ['text', 'C5']);
  [s, f] = one((r) => { r[4][1] = { v: 13, s: 4 }; });
  assert.deepEqual([f.kind, f.options.length], ['units', 0]);
  assert.match(f.why, /rate/);
  [s, f] = one((r) => { r[12][3].v[0] = '=SUM(D2:D13)'; });
  assert.deepEqual([f.kind, f.options[0].label], ['ring', 'Leave its own cell out']);
  assert.equal(s.step(f.id).cells[0].after, '=SUM(D2:D12)');
});
test('hidden rows, hidden sheets and files that are gone', () => {
  const [sheet] = orders();
  let s = look([{ ...sheet, off: [4, 5] }]);
  assert.deepEqual(kinds(s), ['hidden D13']);
  assert.match(s.view(s.found[0]).effect, /make up/);
  assert.equal(s.step(1, 'leave').totals[0].same, false);
  s = look([{ name: 'Front', rows: [['Rate', ['=Rates!B1', 3]]] }, { name: 'Rates', hidden: true, rows: [['Base', 3]] }]);
  assert.match(s.found[0].what, /hidden sheet “Rates”/);
  const rows = [['Rate', ['=[1]Sheet1!B2', 7]], ['Twice', ['=B1*2', 14]]];
  s = look([{ name: 'A', rows }], { links: ['old.xlsx'], states: [{ state: 'gone', name: 'old.xlsx' }] });
  assert.deepEqual([s.found[0].kind, s.step(1).cells[0].after], ['links', '7']);
  s = look([{ name: 'A', rows }], { links: ['old.xlsx'], states: [{ state: 'unknown', name: 'old.xlsx' }] });
  assert.equal(s.found.length, 0);
  assert.match(s.report().not.join(' '), /did not look for/);
});
test('linked files are only looked for on this PC', async () => {
  const dir = fs.mkdtempSync(path.join(home, 'links-'));
  fs.writeFileSync(path.join(dir, 'here.xlsx'), 'x');
  const got = await links(['here.xlsx', 'gone%20away.xlsx', '\\\\server\\share\\a.xlsx', 'file://server/share/a.xlsx', 'https://example.com/a.xlsx', 'file://///server/a.xlsx'], dir);
  assert.deepEqual(got.map((l) => l.state), ['here', 'gone', 'unknown', 'unknown', 'unknown', 'unknown']);
  assert.equal(got[1].name, 'gone away.xlsx');
});
test('lookups: a price list wants the exact article, a tax table the nearest step', () => {
  const list = [['Lamp', 48], ['Desk', 310], ['Chair', 95], ['Rug', 75]], rows = [['Article', 'Price', null, 'Name', 'Price']];
  list.forEach(([n, p], i) => rows.push([list[3 - i][0], [`=VLOOKUP(A${i + 2},$D$2:$E$5,2)`, 48], null, n, p]));
  let s = look([{ name: 'A', rows }]);
  assert.deepEqual([s.found[0].kind, s.view(s.found[0]).neighbor], ['nearest', '=VLOOKUP(A2,$D$2:$E$5,2,FALSE)']);
  const tax = [['Wage', 'Rate', null, 'From', 'Rate'], ...[[500, 0], [900, 0.1], [1700, 0.2], [2500, 0.2]].map(([w, q], i) => [w, [`=VLOOKUP(A${i + 2},$D$2:$E$4,2)`, q], null, [0, 800, 1600][i], [0, 0.1, 0.2][i]])];
  s = look([{ name: 'A', rows: tax }]);
  assert.deepEqual(kinds(s), []);
});
test('many small roundings are measured against one at the end', () => {
  const rows = [['Hours', 'Pay']];
  let sum = 0;
  for (let i = 0; i < 12; i++) { const v = 10.4 + i; rows.push([v, [`=ROUND(A${i + 2},0)`, Math.round(v)]]); sum += Math.round(v); }
  rows.push(['Total', ['=SUM(B2:B13)', sum]]);
  const s = look([{ name: 'A', rows }]);
  assert.deepEqual([s.found[0].kind, s.found[0].off.toFixed(1)], ['rounding', '-4.8']);
  assert.equal(s.step(1).totals[0].after, '191');
});
test('what only looks like a mistake is left alone', () => {
  // A running total, subtotals between the lines, years over the numbers, and codes with a nought in front.
  const run = [['Day', 'In', 'So far'], ...[5, 6, 7, 8, 9].map((v, i, a) => [i + 1, v, [`=SUM($B$2:B${i + 2})`, a.slice(0, i + 1).reduce((x, y) => x + y)]])];
  assert.deepEqual(kinds(look([{ name: 'A', rows: run }])), []);
  const balance = [['Paid', 'Left'], [null, 100], ...[10, 20, 30, 5].map((v, i, a) => [v, [`=B${i + 2}-A${i + 3}`, 100 - a.slice(0, i + 1).reduce((x, y) => x + y)]])];
  assert.deepEqual(kinds(look([{ name: 'A', rows: balance }])), []);
  const parts = [['Q1', 1], ['Q1', 2], ['Q1', 3], ['Q2', 4], ['Q2', 5], ['Q2', 6], [], ['First', ['=SUM(B1:B3)', 6]], ['Second', ['=SUM(B4:B6)', 15]]];
  assert.deepEqual(kinds(look([{ name: 'A', rows: parts }])), []);
  const years = [['Year', 2024, 2025, 2026], ['Sales', 5, 6, 7], ['Costs', 1, 2, 3], ['Left', ['=B2-B3', 4], ['=C2-C3', 4], ['=D2-D3', 4]], ['Sum', ['=SUM(B2:B3)', 6], ['=SUM(C2:C3)', 8], ['=SUM(D2:D3)', 10]]];
  assert.deepEqual(kinds(look([{ name: 'A', rows: years }])), []);
  assert.deepEqual(kinds(look([{ name: 'A', rows: [['Code', 'Pieces'], ['0012', 3], ['0013', 4], ['0014', 5], ['Total', ['=SUM(B2:B4)', 12]]] }])), []);
});
test('repairs go into a copy: changed cells, their results, the list, and nothing else', () => {
  const bytes = wb(orders((r) => { r[5][3] = { v: 999, s: 1 }; r[12][3].v = ['=SUM(D2:D9)', 1200]; })), s = new Session(bytes, 'xlsx', { links: [] });
  assert.throws(() => s.save(), /no changes/);
  for (const f of s.found) s.accept(f.id);
  assert.equal(s.progress().totals[0].after, '$481.00');
  const got = s.save(), z = book(got.bytes), old = book(bytes);
  assert.equal(got.cells, 2);
  assert.equal(z.get('xl/vbaProject.bin'), MARK);
  assert.ok(!z.names.includes('xl/calcChain.xml') && !/calcChain/.test(z.get('[Content_Types].xml') + z.get('xl/_rels/workbook.xml.rels')));
  assert.match(z.get('xl/workbook.xml'), /fullCalcOnLoad="1"/);
  const strip = (xml) => xml.replace(/<c r="D(?:6|13)"[^]*?<\/c>/g, '');
  assert.equal(strip(z.get('xl/worksheets/sheet1.xml')), strip(old.get('xl/worksheets/sheet1.xml')));
  const again = new Session(got.bytes, 'xlsx', { links: [] });
  assert.deepEqual(again.found.filter((f) => f.n === 0), []);
  assert.deepEqual([again.model.sheets.at(-1).name, again.model.cell(0, 13, 4).v], ['Changes by Bob', 481]);
  const list = [...again.model.sheets.at(-1).cells.values()].map((c) => c.v);
  assert.ok(list.includes('$999.00') && list.includes('=B6*C6'));
  s.undo(s.found[0].id);
  assert.equal(s.progress().done.length, 1);
});
test('a formula that was filled down keeps its neighbors when its first cell changes', () => {
  const rows = '<row r="1"><c r="A1"><v>1</v></c><c r="B1"><f t="shared" ref="B1:B5" si="0">A1*2</f><v>2</v></c><c r="C1"><f>SUM(B1:B4)</f><v>20</v></c></row>' + [2, 3, 4, 5].map((n) => `<row r="${n}"><c r="A${n}"><v>${n}</v></c><c r="B${n}"><f t="shared" si="0"/><v>${n * 2}</v></c></row>`).join('');
  const s = new Session(wb([{ name: 'A', rows: [] }], { extra: { 'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${rows}</sheetData></worksheet>` } }), 'xlsx', { links: [] });
  assert.equal(s.model.cell(0, 4, 2).f, 'A4*2');
  const f = s.found[0];
  s.accepted = [{ id: f.id, option: { id: 'x', label: 'Test', edits: [{ cell: s.model.cell(0, 1, 2), tree: parse('A1*3') }] } }];
  const next = new Session(s.save().bytes, 'xlsx', { links: [] });
  assert.deepEqual([1, 2, 5].map((r) => next.model.cell(0, r, 2).f), ['A1*3', 'A2*2', 'A5*2']);
});
test('the way back from a number, and a sheet explained in under a minute', () => {
  const s = new Session(example().data, 'xlsx', { links: [] });
  assert.equal(s.found.length, 5);
  const why = s.why(1, 'B6');
  assert.match(why.words, /^What is left is \$11,888\.00\./);
  assert.ok(why.found.some((f) => f.title === 'A sum that stops too early'));
  assert.deepEqual(s.find('the total for gross'), { n: 0, at: 'F17', sure: true });
  assert.equal(s.find('cell D8').at, 'D8');
  assert.throws(() => s.why(0, 'Z99'), /empty/);
  const story = s.explain();
  assert.ok(story.words < 150, String(story.words));
  assert.match(story.spoken, /What goes in: .+What is calculated: .+What comes out: /);
  const map = s.map(0, 1);
  assert.ok(map.cells.some((c) => c.id === 1) && map.other.length === 3);
});
test('a list as text has only its entries checked, and cannot be repaired', () => {
  const s = new Session(Buffer.from('Name,Paid\nA,12\nB,14\nC,"1,250.00"\nD,19\nE,11\n'), 'csv', { links: [] });
  assert.deepEqual(kinds(s), ['text B4']);
  assert.throws(() => s.accept(1), /Save it as \.xlsx/);
});
test('the model sees headings and the cells around, and only fitting sentences come back', () => {
  const [sheet] = orders((r) => { r[0].push('Password'); r[5][3] = { v: 999, s: 1 }; r[5].push('hunter2'); r[1][0] = 'Far away'; });
  const s = look([sheet]), { items } = packet(s), text = JSON.stringify(items);
  assert.ok(text.includes('Amount') && text.includes('$999.00'));
  assert.ok(!text.includes('hunter2') && !text.includes('Far away'));
  assert.equal(checked({ lines: [] }, items), null);
  const say = (t) => checked({ lines: items.map((i) => ({ id: i.id, text: t })) }, items);
  assert.equal(say('The amount in D6 was typed in, so the total is off.').length, items.length);
  assert.deepEqual([say('This adds 4,711 dollars.'), say('The sheet is correct.')], [[], []]);
});
test('the thread answers, and stops when it is told to', async () => {
  const room = new Room({ data: example().data, kind: 'xlsx', file: 'a.xlsx' });
  assert.deepEqual(await room.ask('open'), []);
  assert.equal((await room.ask('examine', { links: [] })).findings.length, 5);
  await assert.rejects(room.ask('why', { n: 0, at: 'Z9' }), /empty/);
  const stop = new AbortController(), late = room.ask('explain', {}, { signal: stop.signal });
  stop.abort();
  await assert.rejects(late, /Stopped/);
  await assert.rejects(room.ask('explain'), /again/);
  const bad = new Room({ data: Buffer.from('no zip at all, just words in a file'), kind: 'xlsx', file: 'b.xlsx' });
  await assert.rejects(bad.ask('open'), /damaged/);
  bad.close();
});
test('what one says', () => {
  const page = { page: true }, front = { front: true };
  for (const s of ['Check this spreadsheet', 'Bob, please look through my Excel file for mistakes', 'are there any errors in this sheet?', 'What’s wrong with this workbook?', 'open the spreadsheet doctor', 'does this spreadsheet add up', 'can I trust this spreadsheet', 'double-check this excel table for me']) assert.equal(command(s)?.action, 'check', s);
  for (const s of ['explain this sheet', 'what does this workbook do', 'walk me through this spreadsheet']) assert.equal(command(s)?.action, 'explain', s);
  for (const s of ['why is B12 so low', 'why is the number in cell F17 so big', 'why is this number so high in my spreadsheet']) assert.equal(command(s)?.action, 'why', s);
  // With another program in front it may be the number on a bill there, so then it is not for the spreadsheet check.
  for (const s of ['Why is this number so high?', 'where does this number come from', 'why is that so high', 'why is profit so low in March', 'why is my total negative', 'what makes up this number']) { assert.equal(command(s), null, s); for (const near of [page, front]) assert.equal(command(s, near)?.action, 'why', s); }
  assert.equal(command('why is that so high', front).what, 'this number');
  assert.equal(command('why is profit so low in March', front).what, 'profit in march');
  for (const s of ['check my budget spreadsheet', 'does this spreadsheet have any errors', 'have a look at my excel sheet and see if anything’s wrong']) assert.equal(command(s)?.action, 'check', s);
  assert.equal(command('show me the mistakes', front).action, 'check');
  for (const s of ['what’s going on in this spreadsheet', 'explain this sheet in one minute']) assert.equal(command(s)?.action, 'explain', s);
  for (const s of ['show me the mistakes', 'check my new bed sheet', 'what makes up this team', 'why is the sea so high in March']) assert.equal(command(s), null, s);
  assert.deepEqual(command('why is the total for March so high', front), { action: 'why', what: 'the total for march' });
  assert.equal(command('fix it', page).action, 'fix');
  for (const s of ['fix it', 'why is the rent so high', 'why is the total so high', 'skip this one', 'check the weather', 'explain this sheet music', 'check my list', 'what does this word mean', 'where does coffee come from', 'why is the sky so high', 'create a spreadsheet', 'check this document for mistakes']) assert.equal(command(s), null, s);
  assert.equal(command('where does the money come from', page), null);
});
test('a value of one’s own is read as it is meant, and with two readings one chooses', () => {
  const { readings } = require('../src/main/doctor/session');
  for (const [typed, ...want] of [['12,5', 12.5], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1,5e3', 1500], ['1.5e3', 1500], ['$1,200', 1200], ['1.200 €', 1200], ['€ 50', 50], ['50 euros', 50], ['10%', 0.1], ['(5)', -5], ['-7', -7], ['.5', 0.5], ['1,234,567', 1234567], ['0,125', 0.125], ['1200', 1200], ['1,234', 1234, 1.234], ['-1.234', -1234, -1.234], ['Lamp'], ['0071'], ['12/5']]) assert.deepEqual(readings(typed), want, typed);
  const s = look(orders((r) => { r[5][3] = { v: 999, s: 1 }; })), id = s.found[0].id, set = (own) => s.typed(s.found[0], own).edits[0].v;
  assert.deepEqual([set({ v: '1.234' }), set({ v: '1.234', as: 1 }), set({ v: 'Lamp' })], [1234, 1.234, 'Lamp']);
  assert.equal(s.step(id, null, { v: '1.234' }).readings.length, 2);
  assert.equal(s.step(id, null, { v: '12,5' }).readings, undefined);
});
test('a lookup is not blamed for the next table on the sheet, only for a column it asks for and does not have', () => {
  const list = [['Lamp', 48], ['Desk', 310], ['Chair', 95], ['Rug', 75], ['Vase', 12]], made = (range, column) => look([{ name: 'A', rows: [['Article', 'Price', null, 'Order', 'Costs'], ...list.map(([n, p], i) => [n, p, null, list[4 - i][0], [`=VLOOKUP(D${i + 2},${range},${column},FALSE)`, list[4 - i][1]]])] }]);
  assert.deepEqual(kinds(made('$A$2:$B$6', 2)), []);
  const wide = [['Article', 'Size', 'Price', null, 'Order', 'Costs'], ...list.map(([n, p], i) => [n, i + 1, p, null, list[4 - i][0], [`=VLOOKUP(E${i + 2},$A$2:$B$6,3,FALSE)`, '#REF!']])], s = look([{ name: 'A', rows: wide }]);
  assert.ok(s.found.some((f) => f.kind === 'short' && /=VLOOKUP\(E2,\$A\$2:\$C\$6,3,FALSE\)/.test(s.view(f).neighbor)), JSON.stringify(kinds(s)));
});
test('a list as text with a comma before the cents is a list of numbers', () => {
  const s = new Session(Buffer.from('Name;Betrag\nA;1.234,50\nB;999,00\nC;2.000,00\nD;12,50\n'), 'csv', { links: [] });
  assert.deepEqual([2, 3, 4, 5].map((r) => s.model.cell(0, r, 2).v), [1234.5, 999, 2000, 12.5]);
  assert.deepEqual(kinds(s), []);
});
test('a sheet with 20,000 formulas is explained without a wait', () => {
  const rows = [['Article', 'Price', 'Amount']];
  for (let i = 0; i < 20000; i++) rows.push([`Thing ${i}`, 1 + (i % 9), [`=B${i + 2}*2`, 2 + 2 * (i % 9)]]);
  const s = look([{ name: 'A', rows }]), at = Date.now(), { spoken } = s.explain();
  assert.ok(Date.now() - at < 3000, `${Date.now() - at} ms`);
  assert.match(spoken, /What comes out: /);
});

/** The same workbook with its days counted from 1904, as old Macs did. */
const from1904 = (sheets) => { const b = book(wb(sheets)); return b.with({ 'xl/workbook.xml': b.get('xl/workbook.xml').replace('<sheets>', '<workbookPr date1904="1"/><sheets>') }); };
const dayAt = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5 + 25569;
test('AGGREGATE that leaves hidden rows out is no finding, one that counts them is', () => {
  const sum = (f) => { const l = orders((r) => { r.at(-1)[3] = { v: [f, 1], s: 1 }; }); l[0].off = [4]; return look(l).found.filter((x) => x.kind === 'hidden').length; };
  for (const f of ['=AGGREGATE(9,5,D2:D11)', '=AGGREGATE(9,7,D2:D11)', '=AGGREGATE(14,5,D2:D11,1)', '=SUBTOTAL(109,D2:D11)']) assert.equal(sum(f), 0, f);
  for (const f of ['=AGGREGATE(9,4,D2:D11)', '=AGGREGATE(9,6,D2:D11)', '=AGGREGATE(9,,D2:D11)', '=SUBTOTAL(9,D2:D11)', '=SUM(D2:D11)']) assert.equal(sum(f), 1, f);
  // Neither of them ever leaves out a hidden column.
  const wide = [{ name: 'S', cols: '<cols><col min="2" max="2" hidden="1"/></cols>', rows: [['Jan', 'Feb', 'Mar', 'Sum'], [5, 6, 7, ['=SUBTOTAL(109,A2:C2)', 18]]] }];
  assert.equal(look(wide).found.filter((x) => x.kind === 'hidden').length, 1);
});
test('in a workbook that counts from 1904 days are worked out, checked and shown as they are', () => {
  const at = (...d) => dayAt(...d) - 1462, rows = [['Day', 'Year', 'Next', 'Made']];
  for (let i = 0; i < 6; i++) rows.push([{ v: at(2026, 3, 2 + i), s: 2 }, [`=YEAR(A${i + 2})`, 2026], { v: [`=EDATE(A${i + 2},1)`, at(2026, 4, 2 + i)], s: 2 }, { v: ['=DATE(2026,3,2)', at(2026, 3, 2)], s: 2 }]);
  const s = new Session(from1904([{ name: 'S', rows }]), 'xlsx', { links: [] }), calc = new Calc(s.model), v = (r, c) => calc.value(s.model.cell(0, r, c));
  assert.deepEqual([v(2, 2), v(2, 3), v(2, 4)], [2026, at(2026, 4, 2), at(2026, 3, 2)]);
  const more = (f, want) => { const x = new Session(from1904([{ name: 'S', rows: [[{ v: at(2026, 3, 2), s: 2 }, { v: at(2026, 3, 13), s: 2 }, [f, 0]]] }]), 'xlsx', { links: [] }); assert.equal(new Calc(x.model).value(x.model.cell(0, 1, 3)), want, f); };
  more('=WEEKDAY(A1,2)', 1); more('=NETWORKDAYS(A1,B1)', 10); more('=DATEDIF(A1,B1,"d")', 11); more('=EOMONTH(A1,0)', at(2026, 3, 31)); more('=MONTH(A1)', 3); more('=DAYS(B1,A1)', 11);
  // Days as headings, and two that were swapped.
  const swapped = [['Day', 'Sum'], ...[[2026, 3, 2], [2026, 3, 3], [2026, 5, 3], [2026, 3, 6], [2026, 3, 9], [2026, 3, 10]].map((d, i) => [{ v: at(...d), s: 2 }, i])];
  const f = new Session(from1904([{ name: 'S', rows: swapped }]), 'xlsx', { links: [] }).found[0];
  assert.match(f.what, /A4 says May 3, 2026, which is out of order\. Mar 5, 2026 would fit/);
  assert.equal(f.options[0].edits[0].v, at(2026, 3, 5));
  const head = new Session(from1904([{ name: 'S', rows: [['', { v: at(2026, 3, 2), s: 2 }], ['Tea', 5]] }]), 'xlsx', { links: [] });
  assert.equal(head.labels.head(0, 2, 2), 'Mar 2, 2026');
});
test('a comma before three figures is asked about, unless the other entries of the column tell', () => {
  assert.deepEqual([asNumber('1,234').v, asNumber('1,234').other, asNumber('$1,234').other, asNumber('1,234,567').other, asNumber('0,234').v], [1234, 1.234, undefined, undefined, 0.234]);
  const col = (...extra) => { const rows = [['Item', 'Weight'], ['a', 5], ['b', 6], ['c', 7], ['d', '1,234'], ...extra.map((x, i) => [`e${i}`, x]), ['Total', ['=SUM(B2:B9)', 18]]]; return look([{ name: 'S', rows }]).found.find((x) => x.kind === 'text'); };
  assert.deepEqual(col().options.map((o) => o.label), ['Read “1,234” as 1234', 'Read “1,234” as 1.234']);
  assert.deepEqual(col('12,50').options.map((o) => o.edits[0].v), [1.234]);
  assert.deepEqual(col('1,250.75').options.map((o) => o.edits[0].v), [1234]);
  assert.equal(col('12,50', '12.50').options.length, 2, 'entries that disagree settle nothing');
});
test('a year of two figures is read as Excel reads it', () => {
  const y = (s, late) => { const d = asDay(s, late); return d && new Date((d.v - 25569 + (late ? 1462 : 0)) * 864e5).getUTCFullYear(); };
  assert.deepEqual(['25/12/98', '25/12/29', '25/12/30', '25 Dec 45', '25/12/1998', '25.12.07'].map((s) => y(s)), [1998, 2029, 1930, 1945, 1998, 2007]);
  assert.deepEqual([y('25/12/98', true), y('25/12/1903', true)], [1998, null], 'and a workbook from 1904 has no day before it');
});
test('two ranges with a blank between them mean the cells in both', () => {
  for (const f of ['SUM(A1:C5 B2:D8)', 'A:A 3:3', 'SUM(North Sales,B1)', 'S!A1:C3 S!B1:B9']) assert.equal(write(parse(f)), f);
  assert.equal(write(parse('SUM( A1 , B2 ) + C1 * 2')), 'SUM(A1,B2)+C1*2');
  assert.throws(() => parse('A1 5')); assert.throws(() => parse('5 A1'));
  const s = look([{ name: 'S', rows: [[1, 2, 3, ['=SUM(A1:C2 B1:B3)', 7]], [4, 5, 6, ['=SUM(A1:A2 C1:C2)', { e: 1 }]], [0, 9, 0, ['=1:1 B:B', 2]]] }]), v = (r) => new Calc(s.model).value(s.model.cell(0, r, 4));
  assert.deepEqual([v(1), v(2), v(3)], [7, { e: '#NULL!' }, 2]);
  assert.deepEqual([...s.model.users(s.model.cell(0, 1, 2))].map((c) => c.r).sort(), [1, 3]);
  assert.equal(s.model.users(s.model.cell(0, 3, 2)).size, 0, 'a cell in only one of the two is not read');
  assert.equal(s.model.unread, 0);
});
test('the copy drops the old order of calculation however the file closes its entries', () => {
  const b = book(wb(orders((r) => { r[5][3] = { v: 999, s: 1 }; }))), open = (s) => s.replace(/<(Relationship|Override)\b([^>]*?)\/>/g, '<$1$2></$1>');
  const bytes = b.with({ 'xl/_rels/workbook.xml.rels': open(b.get('xl/_rels/workbook.xml.rels')), '[Content_Types].xml': open(b.get('[Content_Types].xml')) }), s = new Session(bytes, 'xlsx', { links: [] });
  s.accept(1);
  const out = book(Buffer.from(s.save().bytes));
  assert.doesNotMatch(out.get('xl/_rels/workbook.xml.rels') + out.get('[Content_Types].xml') + out.names.join(), /calcChain/);
  assert.match(out.get('xl/_rels/workbook.xml.rels'), /styles\.xml/);
});
test('what stands under a private heading stays here, and the look at the request says so', () => {
  const [sheet] = orders((r) => { r[0] = ['Patient name', 'Price', 'Pieces', 'Amount', 'SSN']; r[5][0] = 'Nora Example'; r[5][3] = { v: 999, s: 1 }; for (let i = 1; i < 11; i++) r[i][4] = 700100200 + i; });
  const { items, held } = packet(look([sheet])), text = JSON.stringify(items);
  assert.ok(text.includes('$999.00'));
  assert.doesNotMatch(text, /Nora|Thing [a-j]|7001002/);
  assert.deepEqual(items[0].headings, ['Patient name', 'Price', 'Pieces', 'Amount', 'SSN'], 'and the name above is no heading');
  assert.match(items[0].finding, /\(left out\), Amount \(D6\) is \$999/);
  assert.deepEqual(held.map((x) => [x.name, x.why]).sort(), [['Patient name', 'personal details'], ['SSN', 'a private number or code']]);
  const births = ['1990-03-01', '1980-05-02', '1985-07-03', '1970-09-04'].map((d, i) => [`p${i}`, { v: Date.parse(d) / 864e5 + 25569, s: 2 }]), own = packet(look([{ name: 'S', rows: [['Row', 'Date of birth'], ...births, ['p5', '13/11/1977']] }]));
  assert.ok(own.items.length);
  assert.doesNotMatch(JSON.stringify(own.items), /1977|1990|1970/, 'and of a private cell itself only the kind of finding is told');
  assert.deepEqual(own.held.map((x) => x.name), ['Date of birth']);
  assert.deepEqual(packet(look(orders((r) => { r[5][3] = { v: 999, s: 1 }; }))).held, []);
});
