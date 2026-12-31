'use strict';
// Where "Carry over" takes values from: which paper is meant by what is said, and what each kind of it is read as.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { reach, from, picture, pdf, docx, INVOICE } = require('./carry-over/reach');
const { workbook } = require('./carry-over/desk');
const { find: valuesIn } = require('../src/main/carry-over/values');
const { cellText } = require('../src/main/carry-over/from/tables');

const roles = (source, want = 'one') => Object.fromEntries(valuesIn(source, { want, near: '2026-06-01' }).rows.flat().filter((v) => v.role && v.value).map((v) => [v.role, v.value]));
const names = (refs) => refs.map((r) => r.name);
const refOf = (file) => ({ id: `file:${file}`, kind: 'file', name: path.basename(file), file });

// --- files -----------------------------------------------------------------------------------------
test('the same invoice as text, PDF, Word, web page, mail file and Excel gives the same values', async (t) => {
  const d = await reach(t), want = { number: 'HP-2041', date: '2026-03-14', due: '2026-04-13', total: '198.60' };
  const files = [
    d.put('Documents/a1.txt', INVOICE), d.put('Documents/a2.pdf', pdf([INVOICE])), d.put('Documents/a3.docx', docx(INVOICE.split('\n'))), d.put('Documents/a4.html', `<html><body>${INVOICE.split('\n').map((l) => `<p>${l}</p>`).join('')}</body></html>`),
    d.put('Documents/a5.eml', `From: Harbour Print <billing@example.com>\r\nTo: office@example.com\r\nSubject: Your invoice\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${INVOICE.replace(/\n/g, '\r\n')}\r\n`),
    d.put('Documents/a6.xlsx', workbook({ Invoice: [['Harbour Print Ltd'], [], ['Invoice number', 'HP-2041'], ['Invoice date', { date: '2026-03-14' }], ['Due date', { date: '2026-04-13' }], [], ['Item', 'Amount'], ['500 flyers', 165.5], [], ['Subtotal', 165.5], ['VAT 20%', 33.1], ['Total', 198.6]] })),
  ];
  for (const f of files) {
    const s = await d.from.read(refOf(f)), got = roles(s);
    for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${path.basename(f)}: ${k}\n${JSON.stringify(s, null, 1).slice(0, 1500)}`);
    assert.equal(s.file, f);
    assert.equal(s.scanned, false);
    assert.equal(await d.from.fresh(s), true);
    fs.appendFileSync(f, ' ');
    assert.equal(await d.from.fresh(s), false, 'it has been changed since');
  }
});

test('cells stay cells: a list in Excel, CSV and Word is a table with its rows', async (t) => {
  const d = await reach(t), rows = [['Name', 'Email', 'Town'], ['Dana Fox', 'dana.fox@example.com', 'Northwick'], ['Lee Heron', '', 'Quayside'], ['Ann Poe', 'ann.poe@example.com', '']];
  const files = [d.put('Documents/g.xlsx', workbook({ Guests: [['Guest list 2026'], [], ...rows] })), d.put('Documents/g.csv', rows.map((r) => r.join(';')).join('\r\n')), d.put('Documents/g.docx', docx(['Guest list 2026', rows]))];
  for (const f of files) {
    const s = await d.from.read(refOf(f));
    assert.equal(s.tables.length, 1, path.basename(f));
    assert.deepEqual(s.tables[0].heads, rows[0]);
    assert.deepEqual(s.tables[0].rows.map((r) => r.cells), rows.slice(1), path.basename(f));
    assert.doesNotMatch(JSON.stringify(s.passages), /Dana/, 'no line twice, or it would seem to prove itself');
    assert.equal(valuesIn(s, { want: 'people' }).rows.length, 3);
  }
});

test('a number can be read in one way only', () => {
  assert.deepEqual([1.234, 1234.5, 198.6, 0.1 + 0.2, 7, -3.25, 1e-7, { date: '2026-03-14 10:00' }, null, true].map(cellText), ['1.2340', '1234.50', '198.60', '0.30', '7', '-3.25', '0.0000001', '2026-03-14', '', 'true']);
});

test('a PDF is read by where things stand, and a Word table of details is no list', async (t) => {
  const d = await reach(t), file = d.put('Documents/details.docx', docx(['Order', [['Supplier', 'Harbour Print Ltd'], ['Order number', 'PO-7001'], ['Date', '14 March 2026'], ['Total', '198.60']]]));
  const s = await d.from.read(refOf(file));
  assert.deepEqual([s.tables, roles(s).total, roles(s).order], [[], '198.60', 'PO-7001']);
  const { printed } = require('../src/main/library/lines'), at = (str, x, y, w = str.length * 5) => ({ str, transform: [10, 0, 0, 10, x, y], width: w, height: 10 });
  // All labels first and then what belongs to them, as many programs write it.
  assert.deepEqual(printed([at('Invoice no.', 60, 700), at('Date', 60, 684), at('Total', 60, 668), at('HP-7', 300, 700.4), at('14 March 2026', 300, 684), at('19', 300, 668), at('8.60', 310, 668), at('Copy', 20, 400, 5)].concat({ str: 'DRAFT', transform: [0, 10, -10, 0, 10, 300], width: 40, height: 10 })),
    ['Invoice no. | HP-7', 'Date | 14 March 2026', 'Total | 198.60', 'Copy']);
});

test('photos and scanned pages are read on this PC, and one that is blurry is said to be', async (t) => {
  const d = await reach(t), photo = d.put('Pictures/slip.jpg', 'x'), scan = d.put('Documents/scan.pdf', pdf([INVOICE, '', ''])), blurry = d.put('Pictures/blurry.png', 'x'), bare = d.put('Documents/bare.pdf', pdf(['', '']));
  d.set.scans = { 'slip.jpg#1': 'Bakery Sunny\n12.05.2026 08:31\nTotal\t3,15\nCash\t5,00\nChange\t1,85', 'scan.pdf#2': 'Delivery note 88 for the order of March\nHarbour Print Ltd\nplease keep this page with the invoice that came with it and call us when a box is missing', 'blurry.png#1': picture('Tl. rn\n1l,\u00b7 ~', { unsure: ['Tl.'], missed: 0.6 }) };
  const s = await d.from.read(refOf(photo));
  assert.equal(s.scanned, true);
  assert.match(s.passages[0].text, /Total\t3,15/, 'columns are kept apart');
  assert.equal(roles(s).total, '3.15');
  const m = await d.from.read(refOf(scan));
  assert.deepEqual([m.scanned, m.passages.map((p) => p.where).filter((w, i, a) => a.indexOf(w) === i)], [true, ['page 1', 'page 2']]);
  assert.equal(m.cut, '', 'an empty back page is nothing that is missing');
  await assert.rejects(d.from.read(refOf(blurry)), { code: 'scan-bad' });
  await assert.rejects(d.from.read(refOf(bare)), { code: 'scan-bad' });
  d.set.scans['slip.jpg#1'] = new Error('the recogniser has gone');
  const said = console.error; console.error = () => {};
  try { await assert.rejects(d.from.read(refOf(photo)), { code: 'scan-bad' }); } finally { console.error = said; }
});

test('labels and amounts far apart stay on their line, also when the photo leans', async (t) => {
  const { printedLines } = require('../src/main/carry-over/from/scan'), text = 'Harbour Print Ltd and its friends\nNet\t2.50\nVAT 20%\t0.50\nTotal\t3.00\nThank you for your visit today', flat = picture(text);
  assert.equal(printedLines(flat), text);
  // Columns come as lines of their own, and everything goes down to the right.
  const apart = { ...flat, lines: flat.lines.flatMap((l) => [l.filter((w) => w.x < 600), l.filter((w) => w.x >= 600)]).filter((l) => l.length).map((l) => l.map((w) => ({ ...w, y: w.y + w.x * 0.04 }))) };
  assert.equal(printedLines(apart), text);
  assert.equal(printedLines({ lines: [] }), '');
});

test('a long scan ends after twelve pages and says so; reading can be stopped', async (t) => {
  const d = await reach(t), file = d.put('Documents/long.pdf', pdf(Array(15).fill(''))), steps = [];
  d.set.scans['long.pdf'] = 'Minutes of the meeting of the garden club in Northwick\nwhere everybody agreed that the hedge has to be cut on 3 June 2026 by the two of them';
  const s = await d.from.read(refOf(file), { step: (x) => steps.push(x) });
  assert.equal(d.set.read.length, 12);
  assert.match(s.cut, /first 12 scanned pages of 15/);
  assert.equal(steps.at(-1), 'Reading page 12');
  const stop = new AbortController(), going = d.from.read(refOf(file), { signal: stop.signal, step: () => stop.abort() });
  await assert.rejects(going, { name: 'AbortError' });
});

test('what cannot be read says why, in words that help', async (t) => {
  const d = await reach(t), no = async (file, re, code) => assert.rejects(d.from.read(refOf(file)), (e) => (assert.match(e.message, re), assert.equal(e.name, 'Trouble'), code && assert.equal(e.code, code), true));
  await no(d.at('Documents/gone.pdf'), /not there any more/, 'no-source');
  await no(d.put('Documents/empty.txt', ''), /is empty/);
  await no(d.put('Documents/spaces.txt', '   \n  '), /no words/);
  await no(d.put('Documents/old.doc', 'x'), /Save it as/);
  await no(d.put('Documents/song.mp3', 'x'), /no document or picture/);
  await no(d.put('Documents/broken.xlsx', 'this is no zip'), /password or is damaged/);
  await no(d.put('Documents/broken.docx', 'this is no zip'), /damaged/);
  await no(d.put('Documents/broken.pdf', 'nothing like a pdf'), /damaged|no words|scan/i);
});

// --- which one is meant ------------------------------------------------------------------------------
test('"this" is the paper in front, and never the target itself', async (t) => {
  const d = await reach(t, { apps: { excel: true } }), file = d.put('Downloads/Harbour Print.pdf', pdf([INVOICE]));
  d.programs.excel.open([['Date', 'Total'], ['a', 1]], 'Expenses.xlsx');
  const [ex, reader, page] = d.windows({ exe: 'sumatrapdf', title: 'Harbour Print.pdf - SumatraPDF' }, { exe: 'chrome', title: 'Orchard tickets - Google Chrome' });
  d.set.shows[reader.id] = file;
  d.set.words[page.id] = INVOICE;
  const front = (w) => d.input.windows.forEach((x) => (x.front = x === w));
  front(reader);
  assert.deepEqual((await d.from.find(from()))[0], refOf(file));
  front(ex);
  assert.deepEqual(names(await d.from.find(from())), ['Harbour Print.pdf'], 'he looks at the sheet, and means what lies behind it');
  front(page);
  assert.deepEqual(names(await d.from.find(from())), ['Orchard tickets']);
  assert.equal(roles(await d.from.read((await d.from.find(from()))[0])).total, '198.60');
  // Another workbook in front is a source, when the target has another name.
  front(ex);
  assert.deepEqual(names(await d.from.find(from('', '', { to: { kind: 'excel', name: 'Budget', sheet: '' } }))), ['Expenses']);
  assert.deepEqual(names(await d.from.find(from('page'))), ['Orchard tickets']);
  assert.deepEqual(names(await d.from.find(from('scan'))), ['Harbour Print.pdf']);
});

test('what is selected comes first, a word that is marked by chance does not', async (t) => {
  const d = await reach(t), [page] = d.windows({ exe: 'chrome', title: 'A shop - Google Chrome', front: true });
  d.set.words[page.id] = INVOICE;
  d.set.selected = { text: 'Dana Fox\ndana.fox@example.com\n020 5550 1234', win: { id: page.id } };
  const [ref] = await d.from.find(from());
  assert.equal(ref.kind, 'selection');
  assert.deepEqual(names([ref]), ['what you selected']);
  assert.equal(valuesIn(await d.from.read(ref), { want: 'people' }).rows.length, 1);
  d.set.selected = { text: 'Invoice', win: { id: page.id } };
  assert.equal((await d.from.find(from()))[0].kind, 'page');
  assert.equal((await d.from.find(from('selection')))[0].kind, 'selection', 'when it is said, it is meant');
  d.set.selected = { no: 'password' };
  assert.equal((await d.from.find(from()))[0].kind, 'page');
  await assert.rejects(d.from.find(from('selection')), { code: 'no-source' });
  d.set.selected = null;
  assert.deepEqual(await d.from.find(from('selection')), []);
});

test('the clipboard is only read when it is said, and rows out of a sheet are a table', async (t) => {
  const d = await reach(t);
  d.set.copied = { text: 'Name\tEmail\nDana Fox\tdana.fox@example.com\nLee Heron\tlee.heron@example.com\n' };
  let asked = 0;
  const { copiedLines } = d.parts.text.inside.selected;
  d.parts.text.inside.selected.copiedLines = (...a) => (asked++, copiedLines(...a));
  assert.deepEqual(await d.from.find(from()), []);
  assert.equal(asked, 0);
  const s = await d.from.read((await d.from.find(from('clipboard')))[0]);
  assert.deepEqual(s.tables[0].rows.map((r) => r.cells), [['Dana Fox', 'dana.fox@example.com'], ['Lee Heron', 'lee.heron@example.com']]);
  d.set.copied = { no: 'private' };
  await assert.rejects(d.from.find(from('clipboard')), /private/);
  d.set.copied = null;
  assert.deepEqual(await d.from.find(from('clipboard')), []);
});

test('private windows, password managers and private tabs are left alone', async (t) => {
  const d = await reach(t);
  const [w] = d.windows({ exe: 'chrome', title: 'Offer - Google Chrome (Incognito)', front: true });
  d.set.words[w.id] = INVOICE;
  await assert.rejects(d.from.find(from()), /private/);
  const [v] = d.windows({ exe: 'bitwarden', title: 'Vault', front: true });
  d.set.words[v.id] = INVOICE;
  await assert.rejects(d.from.find(from()), /private/);
  const [p] = d.windows({ exe: 'chrome', title: 'Offer - Google Chrome', front: true });
  d.set.words[p.id] = INVOICE;
  const [ref] = await d.from.find(from());
  d.set.hidden.add(p.id);
  await assert.rejects(d.from.read(ref), /private/, 'the browser itself knows better than its title');
  const [c] = d.windows({ exe: 'windowsterminal', title: 'Terminal', front: true });
  d.set.words[c.id] = INVOICE;
  assert.deepEqual(await d.from.find(from()), []);
});

test('a tab that changes meanwhile is not taken for the other one, and a page without words says so', async (t) => {
  const d = await reach(t), [w] = d.windows({ exe: 'chrome', title: 'Offer - Google Chrome', front: true });
  const [ref] = await d.from.find(from());
  await assert.rejects(d.from.read(ref), /doesn’t tell me/);
  d.uia.text = async () => { d.input.windows = [{ ...w, title: 'News - Google Chrome' }]; return INVOICE; };
  await assert.rejects(d.from.read(ref), { code: 'changed' });
  d.input.windows = [];
  await assert.rejects(d.from.read(ref), { code: 'closed' });
});

test('the boxes of a page are fields, but not those for passwords, for searching or without anything in them', async (t) => {
  const { page } = require('./carry-over/page');
  const d = await reach(t), p = page(d, [{ name: 'First name *', value: 'Dana' }, { name: 'E-mail:', value: 'dana.fox@example.com' }, { name: 'Password', value: 'made-up', password: true }, { name: 'Search', value: 'shoes' }, { name: 'Fax' }], { title: 'Member - Google Chrome' });
  d.windows(p.win);
  const s = await d.from.read((await d.from.find(from('window')))[0]);
  assert.deepEqual(s.fields.map((f) => [f.label, f.value]), [['First name', 'Dana'], ['E-mail', 'dana.fox@example.com']]);
  assert.doesNotMatch(JSON.stringify(s), /made-up/);
  assert.equal(await d.from.fresh(s), true);
  p.boxes[0].value = 'Donna';
  assert.equal(await d.from.fresh(s), false);
});

test('a form that is to be filled in is not its own source', async (t) => {
  const { page } = require('./carry-over/page');
  const d = await reach(t), p = page(d, [{ name: 'First name' }, { name: 'Last name' }, { name: 'E-mail' }], { title: 'Register - Google Chrome' }), file = d.put('Downloads/Dana.txt', 'Dana Fox, dana.fox@example.com');
  d.windows(p.win, { exe: 'notepad', title: 'Dana.txt - Notepad' });
  d.set.words[d.input.windows[1].id] = 'Dana Fox, dana.fox@example.com';
  d.set.shows[d.input.windows[1].id] = file;
  const [ref] = await d.from.find(from('', '', { to: { kind: 'form', name: '', sheet: '' } }));
  assert.equal(ref.kind, 'window', 'Notepad is read as it stands there, also when it is not saved');
  assert.match((await d.from.read(ref)).passages[0].text, /Dana Fox/);
});

test('an open workbook is read as it stands there, with what is not saved, and what is around its table', async (t) => {
  const d = await reach(t, { apps: { excel: true } });
  d.programs.excel.open([['Orders of March', null], [null, null], ['Item', 'Price'], ['Tea', 4.5], ['Cups', 1.234], [null, null], ['Total', 5.73]], 'Orders.xlsx');
  d.windows();
  const [ref] = await d.from.find(from()), s = await d.from.read(ref);
  assert.deepEqual([s.kind, s.name, s.tables[0].heads, s.tables[0].rows.map((r) => r.cells)], ['book', 'Orders', ['Item', 'Price'], [['Tea', '4.50'], ['Cups', '1.2340']]]);
  assert.match(s.passages.map((p) => p.text).join('\n'), /^Orders of March\nTotal\t5\.73$/);
  assert.equal(await d.from.fresh(s), true);
});

test('what he has just made or shown is "this", but not once it is old or when a paper is in front', async (t) => {
  const d = await reach(t), file = d.put('Downloads/new.pdf', pdf([INVOICE])), note = { kind: 'file', name: 'new.pdf', id: file, at: Date.now() };
  d.parts.hand = { latest: () => note };
  assert.deepEqual(names(await d.from.find(from())), ['new.pdf']);
  note.at -= 3 * 60e3;
  assert.deepEqual(await d.from.find(from()), []);
  note.at = Date.now();
  const [w] = d.windows({ exe: 'chrome', title: 'Offer - Google Chrome', front: true });
  d.set.words[w.id] = INVOICE;
  assert.deepEqual(names(await d.from.find(from())), ['Offer']);
  note.id = 'job-7'; // something that is no paper
  d.windows();
  assert.deepEqual(await d.from.find(from()), []);
});

test('by its name: open first, then files, and two that fit are a question', async (t) => {
  const d = await reach(t), a = d.put('Downloads/harbour-print-invoice.pdf', 'x'), b = d.put('Documents/harbour print offer.pdf', 'x'), c = d.put('Documents/Old/harbour-print-invoice.pdf', 'x'), mp3 = d.put('Documents/harbour print.mp3', 'x');
  d.ctx.files.found = [{ file: b, score: 2 }, { file: a, score: 2 }, { file: mp3, score: 3 }];
  assert.deepEqual(names(await d.from.find(from('', 'Harbour Print', { from: { kind: '', name: 'Harbour Print', what: 'invoice' } }))), ['harbour-print-invoice.pdf']);
  assert.equal((await d.from.find(from('file', 'Harbour Print'))).length, 2);
  d.ctx.files.found.push({ file: c, score: 2 });
  assert.deepEqual(names(await d.from.find(from('', '', { from: { kind: '', name: 'Harbour Print', what: 'invoice' } }))), ['harbour-print-invoice.pdf in Downloads', 'harbour-print-invoice.pdf in Old']);
  const [w] = d.windows({ exe: 'chrome', title: 'Harbour Print offer 7 - Google Chrome' });
  d.set.words[w.id] = INVOICE;
  assert.deepEqual(names(await d.from.find(from('', 'Harbour Print'))), ['Harbour Print offer 7']);
  // The sheet that is the target may have the name as well.
  const x = d.put('Documents/Expenses.xlsx', 'x');
  d.windows();
  d.ctx.files.found = [{ file: x, score: 3 }];
  assert.deepEqual(await d.from.find(from('', 'expenses')), []);
  assert.deepEqual(await d.from.find(from('', 'expenses', { to: { kind: 'sheet-file', name: x, sheet: '' } })), [], 'chosen on the page, by its path');
  assert.equal((await d.from.find(from('', 'expenses', { to: { kind: 'sheet-file', name: d.at('Downloads/Expenses.xlsx'), sheet: '' } }))).length, 1, 'one of the same name elsewhere is another file');
});

test('in a folder: the invoice there, or all of them, without the target and what cannot be read', async (t) => {
  const d = await reach(t);
  for (const [n, age] of [['invoice 10.pdf', 100], ['invoice 2.pdf', 200], ['Rechnung Mai.pdf', 300], ['holiday.jpg', 50], ['song.mp3', 10], ['notes.txt', 20], ['~$draft.docx', 5], ['Expenses.xlsx', 1]]) d.put(`Downloads/${n}`, 'x', age);
  const many = (more) => d.from.files({ ...from(), act: 'many', folder: 'downloads', ...more });
  let got = await many({ from: { kind: '', name: '', what: 'invoice' } });
  assert.deepEqual([names(got.refs), got.left, got.name], [['invoice 2.pdf', 'invoice 10.pdf', 'Rechnung Mai.pdf'], 1, 'Downloads']);
  got = await many({ from: { kind: '', name: '', what: 'invoice' }, count: 2 });
  assert.deepEqual(names(got.refs), ['invoice 2.pdf', 'invoice 10.pdf'], 'the newest two');
  assert.deepEqual(names((await many()).refs), ['holiday.jpg', 'invoice 2.pdf', 'invoice 10.pdf', 'notes.txt', 'Rechnung Mai.pdf']);
  assert.deepEqual(names((await many({ from: { kind: 'scan', name: '', what: '' } })).refs).length, 4);
  assert.deepEqual(names(await d.from.find(from('', '', { folder: 'downloads', from: { kind: '', name: '', what: 'invoice' } }))), ['invoice 10.pdf', 'invoice 2.pdf', 'Rechnung Mai.pdf'], 'newest first, as a question');
  await assert.rejects(d.from.files({ ...from(), folder: 'nowhere at all' }), /can’t find a folder/);
});

test('"these": what is selected in Explorer, else the folder in front, else that of the last one', async (t) => {
  const d = await reach(t), a = d.put('Bills/a.pdf', 'x'), b = d.put('Bills/b.pdf', 'x'), c = d.put('Bills/c.pdf', 'x'), dir = path.dirname(a);
  const [w] = d.windows({ exe: 'explorer', title: 'Bills', front: true });
  d.set.explorer = [{ id: String(w.id), name: 'Bills', folder: dir, files: [a, b] }];
  const these = { ...from(), act: 'many', folder: 'this' };
  assert.deepEqual([(await d.from.files(these)).name, names((await d.from.files(these)).refs)], ['2 selected files', ['a.pdf', 'b.pdf']]);
  assert.deepEqual(names(await d.from.find(from())), ['a.pdf', 'b.pdf'], '"this" with two selected is a question');
  d.set.explorer[0].files = [a];
  assert.deepEqual(names(await d.from.find(from())), ['a.pdf']);
  assert.equal((await d.from.files(these)).refs.length, 3, 'one alone stands for its folder');
  d.windows();
  d.set.explorer = [];
  assert.equal((await d.from.files({ ...these, folder: '', last: refOf(c) })).refs.length, 3);
  await assert.rejects(d.from.files(these), { code: 'no-source' });
  assert.equal((await d.from.files({ ...these, folder: dir })).refs.length, 3, 'the page hands over a path');
});

// --- mails -------------------------------------------------------------------------------------------
test('the mail that is open in Outlook, with who wrote it, and without the answers under it', async (t) => {
  const d = await reach(t, { apps: { outlook: true } }), { outlook } = d.programs;
  outlook.receive('Dana Fox', 'Summer concert', 'Hello,\nthe concert is on 24 June 2026 at 18:00.\nDana Fox\nphone 020 5550 1234', { files: 1 });
  d.windows({ exe: 'outlook', title: 'Inbox - Outlook', front: true });
  const refs = await d.from.find(from('mail'));
  assert.equal(refs.length, 1);
  const s = await d.from.read(refs[0]);
  assert.equal(s.what, 'mail');
  assert.match(s.name, /Dana Fox/);
  assert.match(s.passages[0].text, /24 June 2026/);
  assert.match(s.cut, /not the file/);
  assert.deepEqual(s.fields.map((f) => f.label), ['Mail from', 'Subject', 'Mail sent']);
  assert.deepEqual(names(await d.from.find(from())), names(refs), '"this" in front of Outlook is the mail');
});

test('a connected mail by the name of its sender, a forwarded one with what was forwarded', async (t) => {
  const d = await reach(t), mails = [{ n: 1, from: { name: 'Dana Fox', address: 'dana.fox@example.com' }, to: [], subject: 'Hi', date: Date.UTC(2026, 4, 3, 12) }, { n: 2, from: { name: 'Lee Heron', address: 'lee@example.com' }, to: [], subject: 'Fwd: Invoice', date: Date.UTC(2026, 4, 4, 12) }];
  d.parts.connections = { has: () => true, mail: { list: async (q, { count }) => ({ mails: mails.filter((m) => !q.from || m.from.name.includes(q.from)).slice(0, count) }), read: async (n) => { const m = mails.find((x) => x.n === n); return { ...m, text: 'see below', whole: n === 2 ? `see below\n\n${INVOICE}` : 'see below\n> quoted total 9.99', files: [] }; } } };
  const [ref] = await d.from.find(from('mail', 'Lee'));
  assert.equal(ref.name, 'the mail from Lee Heron');
  assert.equal(roles(await d.from.read(ref)).total, '198.60');
  const one = await d.from.read((await d.from.find(from('mail', 'Dana')))[0]);
  assert.doesNotMatch(one.passages[0].text, /9\.99/);
  assert.equal((await d.from.find(from('mail'))).length, 2, 'none is open: it asks which');
  const got = await d.from.files({ ...from('mail', 'Dana'), act: 'many' });
  assert.deepEqual([got.refs.length, got.name], [1, 'the mails from Dana']);
  // A mail that was saved as a file is a mail too, and the day it was sent is not the day of the invoice in it.
  const saved = await d.from.read(refOf(d.put('Documents/x.eml', 'From: "Fox, Dana" <dana.fox@example.com>\r\nTo: a@example.com\r\nSubject: Bill\r\nDate: Tue, 3 Mar 2026 10:00:00 +0100\r\n\r\nInvoice number: HP-3\r\nInvoice date: 27 February 2026\r\nTotal: 9.00\r\n')));
  assert.deepEqual([saved.what, saved.fields.map((f) => [f.label, f.value]), roles(saved).date], ['mail', [['Mail from', 'Fox, Dana <dana.fox@example.com>'], ['Mail to', 'a@example.com'], ['Subject', 'Bill'], ['Mail sent', '2026-03-03']], '2026-02-27']);
  d.parts.connections.mail.read = async () => { throw Object.assign(new Error('There is no mail number 9.'), { name: 'Trouble', code: 'gone' }); };
  await assert.rejects(d.from.read(ref), { code: 'no-source' });
});
