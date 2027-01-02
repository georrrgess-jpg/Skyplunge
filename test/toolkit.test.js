'use strict';
// The file tools: what is understood, which files are meant, and what comes of them. PDFs, sheets and zips are real
// ones here; only the hidden page that draws pictures is a pretend one (test/windows-toolkit.js has the real one).
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pages = require('../src/main/toolkit/pages');
const pdf = require('../src/main/toolkit/pdf');
const sheets = require('../src/main/toolkit/sheets');
const { tables } = require('../src/main/toolkit/tables');
const { unzip } = require('../src/main/toolkit/unzip');
const { twins, room } = require('../src/main/toolkit/folders');
const { orientation, carry } = require('../src/main/toolkit/exif');
const { understand } = require('../src/main/toolkit/wishes');
const { meant } = require('../src/main/toolkit/found');
const explorer = require('../src/main/toolkit/explorer');
const { zip } = require('../src/main/undo/zip');
const { home, bob } = require('./undo-rig');

const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAGAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABv/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/ALgAOQv/2Q==', 'base64');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A PDF whose pages say which one they are. */
async function paper(n, name = 'Paper') {
  const { PDFDocument, StandardFonts } = pdf.pdfLib(), doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= n; i++) doc.addPage([200 + i, 300]).drawText(`${name} ${i}`, { x: 20, y: 200, size: 14, font });
  return Buffer.from(await doc.save());
}
/** Which pages of paper() these are, as each is a little wider than the one before. */
const which = async (bytes) => (await pdf.open(new Uint8Array(bytes))).getPages().map((p) => Math.round(p.getWidth()) - 200);

/** Stands in for the hidden page: every picture is the same small one, and every PDF has three pages with a table. */
const words = (rows, top = 100) => rows.flatMap((row, r) => row.map((s, c) => ({ s, x: 40 + c * 120, y: top + r * 20, w: s.length * 6, h: 11 })));
const TABLE = [['Item', 'Amount'], ['Paper', '12.50'], ['Ink', '31.00'], ['Stamps', '8.75']];
const pretend = (asked = [], pic = (a) => ({ bytes: new Uint8Array(JPG), w: a.width || a.most || 8, h: 6, from: { w: 8, h: 6 }, to: a.to === 'small' ? 'jpg' : a.to })) => ({
  end() {},
  picture: async (a) => (asked.push(a), pic(a)), shrink: async () => ({ bytes: new Uint8Array(JPG), w: 8, h: 6 }),
  pdfopen: async () => ({ pages: 3 }), pdfpage: async ({ page, to }) => ({ bytes: new Uint8Array([page]), w: 100, h: 200, to }), pdfwords: async ({ page }) => (page === 2 ? words(TABLE) : words([['Hello']])), pdfclose: async () => {},
});

/** Bob with the file tools and the undo of files, in a home folder of his own; `select` is what File Explorer has selected. */
async function tools(t, tree, { asked = [], darkroom, letters, ...options } = {}) {
  const b = await bob(t, tree, { listening: false, ...options }), quit = [], opened = [];
  let selected = [];
  b.files.roots = () => ['Desktop', 'Documents', 'Downloads', 'Pictures'].map((n) => b.at(n));
  b.input.windows = [{ id: 7, title: 'Downloads', exe: 'explorer', front: true }];
  const { Files } = require('../src/main/files');
  const api = require('../src/main/parts/toolkit')({
    talk: b.talk, agent: b.agent, files: Object.assign(new Files(b.files.roots), { open: async (f) => void opened.push(path.basename(f)) }), shell: { showItemInFolder: (f) => opened.push(`in the folder: ${path.basename(f)}`) }, home: { tell() {} }, listen() {}, makeWindow() {}, send() {}, onQuit: (fn) => quit.push(fn),
    parts: { undo: { inside: b.undo }, spaces: { look: { windows: () => b.input.windows, shown: async () => b.shown || '' } }, ocr: { skill: { document: async (file) => ({ text: `The words of ${path.basename(file)}`, name: '', more: 0 }) } } },
    toolkit: { letters, darkroom: darkroom || pretend(asked), explorer: async () => [{ id: '7', name: 'Downloads', folder: b.at('Downloads'), files: selected }] },
  });
  t.after(() => quit.forEach((fn) => fn()));
  const full = [], { tell } = b;
  b.talk.on('caption', (c) => full.push(c));
  /** @returns all of what he answered last, with its card and its buttons */
  const say = async (text) => {
    const n = full.length;
    await tell(text);
    return full.slice(n).filter((c) => c.kind === 'done').at(-1) || { text: 'nothing' };
  };
  return Object.assign(b, { opened, full, tell: say, api: api.inside, select: (...names) => (selected = names.map((n) => b.at(n))) });
}

test('right after another sentence, the file that is selected by then is meant', async (t) => {
  const b = await tools(t, { 'Downloads/Lease.pdf': 'a', 'Downloads/Invoice.pdf': 'b' }), { found } = b.api;
  require('../src/main/parts/able')({ talk: b.talk, agent: b.agent, parts: { toolkit: { inside: b.api } } });
  b.select('Downloads/Invoice.pdf');
  await b.tell('Undo that'); // "that" lets him look at what is selected
  b.select('Downloads/Lease.pdf');
  assert.match((await b.tell('Convert this PDF to pictures')).text, /Lease/, 'and not what was selected before');
  b.select();
  found.ahead();
  await found.early.rows;
  b.select('Downloads/Lease.pdf');
  assert.deepEqual((await found.find(meant('this pdf'))).files.map((f) => path.basename(f)), ['Lease.pdf'], 'he asks once more before he gives up');
  b.select();
  found.ahead();
  await assert.rejects(found.find(meant('this pdf')), /I can’t tell which PDF/);
});

// Real threshold and review scope, a fake home window and Recycle Bin.
function checklist(b, decide) {
  let page;
  const cards = [];
  const review = require('../src/main/parts/review')({
    agent: b.agent, talk: b.talk,
    home: {
      page: (_, handlers) => (page = handlers), open() {},
      tell(_, { current }) {
        if (!current) return;
        cards.push(current);
        queueMicrotask(() => page.decide({ id: current.id, selected: decide(current.items, cards.length) }));
      },
    },
  });
  Object.defineProperty(b.api.toolkit, 'review', { value: review });
  return { cards, forced: (text) => review.run({ review: true }, () => b.tell(text)) };
}

test('one PDF previews eleven actual outputs before creating a folder, and split ranges keep their page numbers', async (t) => {
  const b = await tools(t, { 'Downloads/Book.pdf': await paper(11) });
  b.select('Downloads/Book.pdf');
  const { cards, forced } = checklist(b, (_, n) => n === 1 ? [1, 10] : n === 2 ? [1] : null);
  const got = await b.tell('Split this PDF into single pages');
  assert.equal(cards.length, 1, got.text);
  assert.equal(cards[0].items.length, 11);
  assert.match(cards[0].items[1].title, /Book pages[\\/]Book 02\.pdf$/);
  assert.match(cards[0].items[10].detail, /page 11/);
  assert.match(got.text, /into 2 PDFs/);
  assert.deepEqual(b.ls('Downloads/Book pages'), ['Book 02.pdf', 'Book 11.pdf']);
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Book pages/Book 11.pdf'))), [11]);
  await b.tell('Undo that');
  assert.deepEqual(b.ls('Downloads'), ['Book.pdf']);
  await forced('Split this PDF every 4 pages');
  assert.equal(cards[1].items.length, 3);
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Book pages 5-8.pdf'))), [5, 6, 7, 8]);
  await b.tell('Split this PDF into single pages');
  assert.equal(cards.length, 3);
  assert.ok(!fs.existsSync(b.at('Downloads/Book pages')));
});

test('page pictures and workbook exports keep checked output identities only', async (t) => {
  const drawn = [], darkroom = pretend();
  darkroom.pdfopen = async () => ({ pages: 11 });
  darkroom.pdfpage = async ({ page }) => (drawn.push(page), { bytes: Buffer.from([page]), w: 2, h: 3 });
  const book = sheets.writeXlsx(Array.from({ length: 11 }, (_, i) => ({ name: `Week ${i + 1}`, rows: [['Total'], [String(i + 1)]] })));
  const b = await tools(t, { 'Downloads/Plans.pdf': 'test', 'Downloads/Budget.xlsx': book }, { darkroom });
  const { cards } = checklist(b, () => [2, 9]);
  b.select('Downloads/Plans.pdf');
  await b.tell('Convert this PDF to pictures');
  assert.deepEqual(drawn, [3, 10]);
  assert.deepEqual(b.ls('Downloads/Plans pictures'), ['Plans 03.png', 'Plans 10.png']);
  b.select('Downloads/Budget.xlsx');
  const got = await b.tell('Convert this spreadsheet to CSV');
  assert.equal(cards.length, 2, got.text);
  assert.equal(cards[1].items.length, 11);
  assert.deepEqual(b.ls('Downloads').filter((f) => f.endsWith('.csv')), ['Budget Week 10.csv', 'Budget Week 3.csv']);
  assert.match(b.read('Downloads/Budget Week 10.csv'), /10/);
});

test('duplicate cleanup previews each extra, then asks about only the checked copies', async (t) => {
  const data = 'a'.repeat(4096);
  const copies = Array.from({ length: 11 }, (_, i) => [`Downloads/Copy ${i + 1}.pdf`, [data, 10000 + i]]);
  const b = await tools(t, { 'Documents/Lease.pdf': [data, 1000], ...Object.fromEntries(copies) });
  const { cards, forced } = checklist(b, (_, i) => i === 1 ? [1, 4] : i === 2 ? [3] : null);
  const asks = [];
  b.agent.askApproval = async (q) => (asks.push(q), { yes: asks.length > 1 });
  await b.tell('Find duplicate files');
  await b.tell('Delete the extra copies');
  assert.match(asks[0], /2 extra copies/);
  assert.equal(cards[0].items.length, 11);
  assert.equal(b.ls('Downloads').length, 11);
  await b.tell('Delete the extra copies');
  assert.match(asks[1], /1 extra copy/);
  assert.equal(b.ls('Downloads').length, 10);
  assert.match(cards[1].items[3].detail, /Keep Documents[\\/]Lease\.pdf/);
  const removed = path.basename(cards[1].items[3].title);
  assert.ok(!b.ls('Downloads').includes(removed));
  await forced('Find duplicate files');
  await b.tell('Delete the extra copies');
  assert.equal(cards[2].items.length, 10);
  assert.equal(asks.length, 2);
  assert.equal(b.ls('Downloads').length, 10);
});

test('a PDF table CSV checklist keeps source page numbers when only one is checked', async (t) => {
  const darkroom = pretend();
  darkroom.pdfopen = async () => ({ pages: 11 });
  darkroom.pdfwords = async ({ page }) => words([[`Goods ${page}`, 'Quantity'], [`No. ${page}`, '100'], ['Glue', '120']]);
  const b = await tools(t, { 'Downloads/Items.pdf': 'test' }, { darkroom });
  const { cards } = checklist(b, () => [7]);
  const got = await b.api.skill.run('Export tables', { do: 'tables', to: 'csv', files: [b.at('Downloads/Items.pdf')] });
  assert.equal(cards.length, 1, got.answer);
  assert.equal(cards[0].items.length, 11);
  assert.deepEqual(b.ls('Downloads'), ['Items tables page 8.csv', 'Items.pdf']);
  assert.match(b.read('Downloads/Items tables page 8.csv'), /No. 8/);
});

test('two copies stay two files when their numbers on the disk are too long to tell apart, and two names of one file are one', async (t) => {
  const { stat } = fs.promises, numbers = { 'a.txt': 2n ** 60n + 1n, 'b.txt': 2n ** 60n + 2n, 'c.txt': 2n ** 60n + 2n };
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bob-numbers-'));
  t.after(() => ((fs.promises.stat = stat), fs.rmSync(dir, { recursive: true, force: true })));
  for (const n of Object.keys(numbers)) fs.writeFileSync(path.join(dir, n), 'x'.repeat(4000));
  let links = 1;
  fs.promises.stat = async (file, how) => {
    const s = await stat(file, how), ino = numbers[path.basename(file)];
    return Object.assign(s, how?.bigint ? { ino } : { ino: Number(ino), nlink: links });
  };
  assert.equal((await twins([dir])).groups[0].more.length, 2);
  links = 2; // b and c are now one file with two names
  assert.equal((await twins([dir])).groups[0].more.length, 1);
});

test('archives get one checklist before extraction and unchecked directories never appear', async (t) => {
  const names = Array.from({ length: 11 }, (_, i) => `nested/${i}.txt`);
  const b = await tools(t, Object.fromEntries(names.map((f) => ['Documents/' + f, f])));
  const entries = names.map((name) => {
    const file = b.at('Documents/' + name);
    return { ...fs.statSync(file), file, name, time: Date.now(), dir: false };
  });
  await zip(entries, b.at('Downloads/Example.zip'));
  require('node:child_process').execFileSync('tar', ['-czf', b.at('Downloads/Other.tar.gz'), ...names], { cwd: b.at('Documents') });
  const { cards } = checklist(b, (_, n) => n === 1 ? [0, 10] : [2, 4]);
  b.select('Downloads/Example.zip');
  const got = await b.tell('Unzip this file');
  assert.equal(cards.length, 1, got.text);
  assert.equal(cards[0].items.length, 11);
  assert.deepEqual(b.ls('Downloads/Example/nested'), ['0.txt', '10.txt']);
  b.select('Downloads/Other.tar.gz');
  const other = await b.tell('Unpack this archive');
  assert.equal(cards.length, 2, other.text);
  assert.match(other.text, /2 files/);
  assert.deepEqual(b.ls('Downloads/Other/nested'), ['2.txt', '4.txt']);
});

test('pages are understood the way people say them', () => {
  for (const [said, spec] of [['pages 2 to 4', '2-4'], ['the first three pages', 'first:3'], ['page seven', '7'], ['the last page', 'last'], ['pages 1, 3 and 5', '1,3,5'], ['the last two pages', 'last:2']]) assert.equal(pages.read(said), spec, said);
  assert.deepEqual(pages.numbers('2-4,last', 9), [2, 3, 4, 9]);
  assert.deepEqual(pages.numbers('reverse', 3), [3, 2, 1]);
  assert.throws(() => pages.numbers('12', 9), (e) => e.said && /no page 12, as it has only 9/.test(e.message));
  assert.equal(pages.told([2, 3, 4, 7]), 'pages 2 to 4 and 7');
});

test('pages are taken out, put together and turned, and what is taken out is really gone', async () => {
  const five = new Uint8Array(await paper(5)), doc = await pdf.open(five);
  const two = await pdf.pick(doc, [4, 2]);
  assert.deepEqual(await which(two), [4, 2]);
  assert.ok(two.length < five.length, `${two.length} of ${five.length}`);
  const { bytes, pages: n } = await pdf.merge([{ bytes: five, name: 'a', kind: 'pdf' }, { bytes: two, name: 'b', kind: 'pdf' }, { bytes: new Uint8Array(JPG), name: 'c', kind: 'jpg' }]);
  assert.equal(n, 8);
  assert.equal((await pdf.open(bytes)).getPageCount(), 8);
  const turned = await pdf.open(await pdf.turn(await pdf.open(five), [2], 270));
  assert.deepEqual(turned.getPages().map((p) => p.getRotation().angle), [0, 270, 0, 0, 0]);
  await assert.rejects(pdf.open(new Uint8Array(Buffer.from('no pdf')), 'x.pdf'), (e) => e.said && /not a real PDF/.test(e.message));
});

test('a table on a page is found with its columns, and one that goes on on the next page stays one', () => {
  const [one] = tables([words([['Dear Dana, here is what we have bought']], 40).concat(words(TABLE))]);
  assert.deepEqual(one.rows, TABLE);
  const all = tables([words(TABLE), words([['Item', 'Amount'], ['Glue', '2.10'], ['Tape', '3.40']], 40)]);
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].rows.at(-1), ['Tape', '3.40']);
  assert.equal(all[0].rows.length, 6);
  assert.deepEqual(tables([words([['Just', 'a'], ['letter']])]), []);
});

test('a CSV becomes a sheet with real numbers and dates, and a sheet a CSV', () => {
  const { rows } = sheets.readCsv(Buffer.from('\ufeffName;Amount;Zip\r\n"Fox; Dana";1.234,50;01234\r\nAnna;7;00501\r\n'));
  assert.deepEqual(rows, [['Name', 'Amount', 'Zip'], ['Fox; Dana', '1.234,50', '01234'], ['Anna', '7', '00501']]);
  const [sheet] = sheets.readXlsx(sheets.writeXlsx([{ name: 'A/B', rows, comma: true }]));
  assert.equal(sheet.rows[1][1], '1234.5', 'a number');
  assert.equal(sheet.rows[1][2], '01234', 'a zip code keeps its zero');
  assert.equal(sheets.writeCsv([['a,b', 'say "x"']]).toString().replace(/^\ufeff/, '').trim(), '"a,b","say ""x"""');
});

test('a zip is unpacked, and nothing in it can land outside its folder', async (t) => {
  const h = home(t, { 'Downloads/in/a.txt': 'one', 'Downloads/in/sub/b.txt': 'two' }), file = h.at('Downloads/x.zip'), out = h.at('Downloads/out');
  const look = (n) => ({ ...fs.statSync(h.at(`Downloads/in/${n}`)), file: h.at(`Downloads/in/${n}`), time: Date.now(), dir: false });
  await zip([{ ...look('a.txt'), name: 'a.txt' }, { ...look('sub/b.txt'), name: 'sub/b.txt' }, { ...look('a.txt'), name: '..zz..zzevil.txt' }], file);
  const raw = fs.readFileSync(file);
  for (let at; (at = raw.indexOf('..zz..zz')) >= 0;) raw.write('../../..', at, 'latin1'); // as somebody with bad intentions would write it
  fs.writeFileSync(file, raw);
  fs.mkdirSync(out);
  const got = await unzip(file, out);
  assert.equal(got.files, 2);
  assert.equal(got.left.length, 1);
  assert.equal(fs.readFileSync(path.join(out, 'sub', 'b.txt'), 'utf8'), 'two');
  assert.ok(!fs.existsSync(h.at('evil.txt')) && !fs.existsSync(h.at('Downloads/evil.txt')));
  raw[raw.indexOf('one') + 0] ^= 0; // whole
  const bad = Buffer.from(raw), at = bad.indexOf('a.txt') + 5;
  bad[at] ^= 0xff;
  fs.writeFileSync(file, bad);
  fs.mkdirSync(`${out}2`);
  await assert.rejects(unzip(file, `${out}2`), (e) => e.said && /damaged/.test(e.message));
});

test('files that are the same are found whatever they are called, and the first one is kept', async (t) => {
  const big = 'x'.repeat(5000);
  const h = home(t, { 'Downloads/Lease (1).pdf': [big, 2000], 'Documents/Lease.pdf': [big, 9000], 'Documents/Other.pdf': 'y'.repeat(5000), 'Pictures/tiny.jpg': 'z', 'Desktop/tiny.jpg': 'z' });
  const got = await twins([h.at('Downloads'), h.at('Documents'), h.at('Pictures'), h.at('Desktop')]);
  assert.equal(got.groups.length, 1);
  assert.deepEqual(got.groups[0], { size: 5000, keep: h.at('Documents/Lease.pdf'), more: [h.at('Downloads/Lease (1).pdf')] });
  const r = await room([h.at('Documents')]);
  assert.equal(r.total, 10000);
  assert.equal(r.files, 2);
});

test('a photo keeps the day it was taken, and is turned only once', () => {
  const tiff = Buffer.concat([Buffer.from('II*\0\x08\0\0\0', 'latin1'), Buffer.from([1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0])]), size = Buffer.alloc(2);
  size.writeUInt16BE(tiff.length + 8);
  const old = Buffer.concat([JPG.subarray(0, 2), Buffer.from([0xff, 0xe1]), size, Buffer.from('Exif\0\0', 'latin1'), tiff, JPG.subarray(2)]);
  assert.equal(orientation(old), 6);
  const now = carry(old, JPG);
  assert.ok(now.includes('Exif'));
  assert.equal(orientation(now), 1);
  assert.equal(orientation(JPG), 1);
});

const WISHES = {
  'combine these pdfs': ['merge', 'these'], 'Can you merge invoice.pdf and receipt.pdf?': ['merge', 'invoice.pdf+receipt.pdf'], 'put these photos into one PDF called Trip': ['merge', 'these', { name: 'Trip' }],
  'merge the last three pdfs': ['merge', 'newest 3'], 'combine all the pdfs in my downloads folder': ['merge', 'all in downloads'], 'split this pdf into single pages': ['split', 'this', { every: 1 }],
  'split report.pdf every 3 pages': ['split', 'report.pdf', { every: 3 }], 'split this pdf at page 5': ['split', 'this', { at: '5' }], 'split this pdf in half': ['split', 'this', { into: 2 }],
  'extract pages 2 to 4 from this pdf': ['keep', 'this', { spec: '2-4' }], 'save page 3 of report.pdf as a new pdf': ['keep', 'report.pdf', { spec: '3' }], 'delete page 3 from this pdf': ['drop', 'this', { spec: '3' }],
  'remove the last page of report.pdf': ['drop', 'report.pdf', { spec: 'last' }], 'rotate this pdf to the left': ['turn', 'this', { by: 270 }], 'rotate page 2 of report.pdf upside down': ['turn', 'report.pdf', { by: 180, spec: '2' }],
  'move the last page to the beginning of this pdf': ['order', 'this', { move: ['last', 'start'] }], 'convert this pdf to pictures': ['topics', 'this', { to: 'png' }], 'compress this pdf to under 2 MB': ['smaller', 'this', { under: 2 << 20 }],
  'make this pdf small enough to email': ['smaller', 'this', { under: 20 << 20 }], 'shrink these pictures': ['smaller', 'these'], 'resize these photos to 1200 pixels': ['resize', 'these', { most: 1200 }], 'make these photos half the size': ['resize', 'these', { scale: 0.5 }],
  'resize this image to 1920x1080': ['resize', 'this', { width: 1920, height: 1080 }], 'convert these heic files to jpg': ['convert', 'these', { to: 'jpg' }], 'convert photo.png to pdf': ['topdf', 'photo.png'], 'save the text of report.pdf as a text file': ['text', 'report.pdf'],
  'extract the tables from statement.pdf into excel': ['tables', 'statement.pdf', { to: 'xlsx' }], 'convert data.csv to excel': ['sheet', 'data.csv', { to: 'xlsx' }], 'convert budget.xlsx to csv': ['sheet', 'budget.xlsx', { to: 'csv' }], 'zip these files': ['zip', 'these'], 'add page numbers to this pdf': ['stamp', 'this', {}], 'add a draft watermark to report.pdf': ['stamp', 'report.pdf', { across: 'DRAFT' }], 'put "Do not copy" across every page of report.pdf': ['stamp', 'report.pdf', { across: 'Do not copy' }],
  'combine these csvs into one excel file': ['gather', 'these'], 'merge jan.csv and feb.csv into one spreadsheet called Year': ['gather', 'jan.csv+feb.csv', { name: 'Year' }], 'convert letter.docx to pdf': ['topdf', 'letter.docx'], 'convert these documents to pdf': ['topdf', 'these', { together: true }], 'combine these word documents into one pdf': ['merge', 'these'],
  'put these files into a zip called Backup': ['zip', 'these', { name: 'Backup' }], 'unzip my latest download': ['unzip', 'newest 1'], 'unzip photos.zip': ['unzip', 'photos.zip'], 'find duplicate photos in my pictures': ['twins', undefined, { in: 'pictures', only: 'photo' }],
  "what's filling up my disk": ['room', undefined, { in: '' }], 'show me the biggest files in my downloads': ['room', undefined, { in: 'downloads' }], 'rename these photos to Holiday 1, 2, 3': ['rename', 'these', { to: 'Holiday {n}' }], 'rename these photos by date': ['rename', 'these', { to: '{date} {nn}' }],
  'Tidy my Downloads folder by kind': ['tidy', undefined, { in: 'downloads', by: 'kind' }], 'organize the files on my desktop into folders': ['tidy', undefined, { in: 'desktop' }], 'organize my photos by month': ['tidy', undefined, { in: 'pictures', by: 'month' }],
  'merge the pdfs': ['merge', 'these'], 'put these two pdfs together': ['merge', 'these'], 'combine the two pdfs I just downloaded': ['merge', 'newest 2'], 'split the pdf in two': ['split', 'this', { into: 2 }], 'export page 3 of this pdf as an image': ['topics', 'this', { spec: '3' }],
  'rename this photo to beach': ['rename', 'this', { to: 'beach' }], 'how many pages does this pdf have': ['about', 'this'], 'how big is this file': ['about', 'this'], 'unzip everything in my downloads': ['unzip', 'all in downloads'], 'how big is this folder': ['room', undefined, { in: 'here' }], 'find and delete duplicate photos': ['twins', undefined, { only: 'photo' }],
  'which files are taking up the most space': ['room', undefined, { in: '' }], 'free up some disk space': ['room', undefined, { in: '' }], 'convert my latest download to pdf': ['topdf', 'newest 1'],
  'make this PDF smaller so I can email it': ['smaller', 'this', { under: 20 << 20 }], 'shrink these photos so they fit in an email': ['smaller', 'these', { under: 20 << 20 }], 'make these photos 1920 by 1080': ['resize', 'these', { width: 1920, height: 1080 }],
  'rename these files to Trip 1 2 3': ['rename', 'these', { to: 'Trip {n}' }], 'rename these files to Trip 12': ['rename', 'these', { to: 'Trip 12 {n}' }], 'add Holiday to the front of these file names': ['rename', 'these', { to: 'Holiday {name}' }],
  'replace IMG with Holiday in the names of these files': ['rename', 'these', { to: '{name/IMG/Holiday}' }],
};
const about = (w) => w && (w.pointed ? (w.many ? 'these' : 'this') : w.latest ? `newest ${w.n}` : w.all ? `all in ${w.folder}` : w.names.join('+'));
test('what people say about files is understood without the model', () => {
  for (const [said, [act, what, more = {}]] of Object.entries(WISHES)) {
    const { do: did, what: w, ...rest } = understand(said) || {};
    assert.equal(did, act, said);
    assert.equal(about(w), what, said);
    for (const [k, v] of Object.entries(more)) assert.deepEqual(rest[k], v, `${said}: ${k}`);
  }
});

test('what is about something else is left alone', () => {
  for (const said of ['combine these two paragraphs', 'merge these cells', 'split this cell', 'compress this text', 'make it smaller', 'make the text smaller', 'delete the last page', 'turn this into a list', 'convert 5 miles to km', "what's on my disk", 'summarize this pdf', 'what does this pdf say',
    'copy the text from this pdf', 'find duplicate rows in this sheet', 'turn off the lights', 'turn left', 'make this window half the size', 'find my largest expense', 'combine these pdfs and email them to Dana', 'split the bill', 'split screen with chrome',
    'delete page 3 of my essay', 'make a pdf', 'save this as a pdf', 'flip a coin', 'zip it', 'sort my downloads by date', 'organize my desktop icons', 'tidy up my windows', 'organize my day', 'sort my email folder', 'rotate the picture', 'make the picture smaller', 'how big is the moon', 'add page numbers to this document', 'add milk to this pdf', 'put this pdf on my desktop', 'add a watermark to this pdf', 'convert the quarterly report to pdf', 'merge these word documents', 'make a presentation about whales', 'extract the main points from this pdf', 'rotate it', 'merge these branches']) assert.equal(understand(said), null, said);
  assert.equal(understand('rotate it', { made: 'pdf' }).do, 'turn', 'unless it was made just now');
  assert.equal(understand('zip these', { folder: true }).do, 'zip', 'or File Explorer is in front');
});

test('which files are meant', async (t) => {
  assert.equal(meant('these two paragraphs')?.pointed, undefined);
  assert.deepEqual(meant('Terms and conditions.pdf').whole, 'Terms and conditions.pdf');
  const b = await tools(t, { 'Downloads/old.pdf': ['a', 1000], 'Downloads/new.pdf': ['b', 9e8], 'Downloads/coming.pdf.crdownload': 'c', 'Documents/Terms and conditions.pdf': 'd', 'Documents/IMG_10.png': 'e', 'Documents/IMG_9.png': 'f' }), { found } = b.api, names = async (said, kind) => (await found.find(meant(said, kind))).files.map((f) => path.basename(f));
  b.select('Documents/IMG_10.png', 'Documents/IMG_9.png', 'Downloads/old.pdf');
  assert.deepEqual(await names('these pictures'), ['IMG_9.png', 'IMG_10.png'], 'in the order that a person would count');
  assert.deepEqual(await names('this pdf'), ['old.pdf']);
  assert.deepEqual(await names('my latest download'), ['new.pdf'], 'what is still coming in does not count');
  assert.deepEqual(await names('terms and conditions.pdf', 'pdf'), ['Terms and conditions.pdf'], 'a name with an "and" in it is one file');
  b.select('Downloads/old.pdf');
  let times = 0;
  const { explorer: ask } = found;
  found.explorer = () => (times++, ask());
  b.api.skill.match('Compress this PDF');
  b.api.skill.match('Compress this PDF');
  assert.deepEqual([await names('this pdf'), times], [['old.pdf'], 1], 'Explorer has been asked while they were still speaking');
  b.select('Downloads/new.pdf');
  assert.deepEqual([await names('this pdf'), times], [['new.pdf'], 2], 'which is good for one wish');
  found.explorer = ask;
  b.select();
  assert.deepEqual(await names('these pdfs'), ['new.pdf', 'old.pdf'], 'nothing selected: those in the folder that is open');
  await assert.rejects(names('these files'), (e) => e.said && /Select them in File Explorer/.test(e.message));
  b.input.windows = [{ id: 3, title: 'Terms', exe: 'acrobat', front: true }];
  b.shown = b.at('Documents/Terms and conditions.pdf');
  b.select('Documents/IMG_9.png');
  assert.deepEqual(await names('this pdf'), ['Terms and conditions.pdf'], 'the one that is open in front');
  b.input.windows = [{ id: 4, title: 'Letter', exe: 'winword', front: true }];
  await assert.rejects(found.find(meant('this picture'), { part: true }), (e) => e.pass, 'a picture in a letter is no file, whatever is selected behind it');
  assert.deepEqual(explorer.read('{"id":"5","name":"A","folder":"C:\\\\A","files":"C:\\\\A\\\\b.txt"}'), [{ id: '5', name: 'A', folder: 'C:\\A', files: ['C:\\A\\b.txt'] }]);
});

test('"combine these PDFs" makes one beside them, shows it on a card, and "undo that" takes it back', async (t) => {
  const b = await tools(t, { 'Downloads/Lease.pdf': await paper(3), 'Downloads/Annex.pdf': await paper(2) });
  b.select('Downloads/Lease.pdf', 'Downloads/Annex.pdf');
  const said = await b.tell('Combine these PDFs');
  assert.match(said.text, /“Annex combined.pdf”, 5 pages, in this order: Annex and Lease/);
  assert.equal(said.card.type, 'files');
  assert.deepEqual(said.acts.map((a) => a.label), ['Open', 'Show in folder', 'Undo']);
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Annex combined.pdf'))), [1, 2, 1, 2, 3]);
  assert.equal(b.requests.length, 0, 'without the model');
  const same = await b.tell('Combine these PDFs');
  assert.match(same.text, /already there/);
  assert.ok(!same.acts.some((a) => a.label === 'Undo'));
  assert.ok(!b.ls('Downloads').includes('Annex combined (2).pdf'));
  assert.match((await b.tell('Undo that')).text, /already there/);
  assert.ok(b.ls('Downloads').includes('Annex combined.pdf'));
  b.put('Downloads/Lease.pdf', await paper(4));
  await b.tell('Combine these PDFs');
  assert.ok(b.ls('Downloads').includes('Annex combined (2).pdf'), 'and never over what is there');
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Annex combined.pdf'))), [1, 2, 1, 2, 3]);
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Annex combined (2).pdf'))), [1, 2, 1, 2, 3, 4]);
  const back = await b.tell('Undo that');
  assert.match(back.text, /Recycle Bin|Taken back/);
  assert.deepEqual(b.ls('Downloads'), ['Annex combined.pdf', 'Annex.pdf', 'Lease.pdf']);
});

test('pages are deleted, kept, moved and split off into new files, and the original stays', async (t) => {
  const b = await tools(t, { 'Downloads/Lease.pdf': await paper(12) }), was = b.read('Downloads/Lease.pdf'), got = async (n) => which(fs.readFileSync(b.at(`Downloads/${n}`)));
  b.select('Downloads/Lease.pdf');
  await b.tell('Delete pages 2 and 3 from this PDF');
  assert.equal((await got('Lease without pages 2 and 3.pdf')).join(), '1,4,5,6,7,8,9,10,11,12');
  await b.tell('Extract pages 4 to 6 from this PDF');
  assert.equal((await got('Lease pages 4-6.pdf')).join(), '4,5,6');
  await b.tell('Move the last page of this PDF to the front');
  assert.equal((await got('Lease reordered.pdf')).slice(0, 3).join(), '12,1,2');
  await b.tell('Split this PDF every 6 pages');
  assert.equal((await got('Lease pages 7-12.pdf')).join(), '7,8,9,10,11,12');
  const said = await b.tell('Split this PDF into single pages');
  assert.equal(b.ls('Downloads/Lease pages').length, 12);
  assert.equal(b.ls('Downloads/Lease pages')[0], 'Lease 01.pdf');
  assert.equal(said.card.more, 7);
  assert.equal(said.acts[0].label, 'Open folder');
  assert.match((await b.tell('Extract page 40 from this PDF')).text, /There is no page 40, as it has only 12\./);
  assert.equal(b.read('Downloads/Lease.pdf'), was);
  await b.tell('Undo that');
});

test('page numbers and a word across the pages, also on pages that are shown turned', async (t) => {
  const { PDFDocument } = pdf.pdfLib(), lying = await pdf.open(new Uint8Array(await paper(3)));
  const b = await tools(t, { 'Downloads/Lease.pdf': await pdf.turn(lying, [2], 90) });
  b.select('Downloads/Lease.pdf');
  assert.match((await b.tell('Add page numbers to this PDF')).text, /have numbers now\. It is “Lease numbered\.pdf”, and the original is as it was/);
  assert.match((await b.tell('Put a draft watermark on this PDF')).text, /“DRAFT” is across every page of “Lease\.pdf”/);
  const doc = await PDFDocument.load(fs.readFileSync(b.at('Downloads/Lease draft.pdf')));
  assert.equal(doc.getPageCount(), 3);
  assert.ok(b.ls('Downloads').includes('Lease.pdf'));
  assert.match((await b.tell('Stamp “草稿” across this PDF')).text, /I can only write Latin letters/);
});

test('several tables become one file: one under the other when they have the same columns, otherwise a sheet for each', async (t) => {
  const b = await tools(t, { 'Documents/Jan.csv': 'Item,Sum\r\nPaper,1.50\r\n', 'Documents/Feb.csv': 'Item,Sum\r\nInk,2\r\nGlue,3\r\n', 'Documents/People.csv': 'Name,Town\r\nDana,Toronto\r\n' });
  b.select('Documents/Jan.csv', 'Documents/Feb.csv');
  assert.match((await b.tell('Combine these CSVs into one Excel file called Year')).text, /2 files are in “Year\.xlsx” now, one under the other, 3 rows in all/);
  assert.deepEqual(sheets.readXlsx(fs.readFileSync(b.at('Documents/Year.xlsx')))[0].rows.map((r) => r[0]), ['Item', 'Ink', 'Glue', 'Paper']);
  b.select('Documents/Jan.csv', 'Documents/People.csv');
  assert.match((await b.tell('Merge these spreadsheets into one')).text, /each on a sheet of its own/);
  assert.deepEqual(sheets.readXlsx(fs.readFileSync(b.at('Documents/Jan combined.xlsx'))).map((s) => s.name), ['Jan', 'People']);
});

test('a PDF’s pages, words and tables become files', async (t) => {
  const b = await tools(t, { 'Downloads/Bill.pdf': await paper(3) });
  b.select('Downloads/Bill.pdf');
  assert.match((await b.tell('Convert this PDF to pictures')).text, /each of the 3 pages, in the folder “Bill pictures”/);
  assert.deepEqual(b.ls('Downloads/Bill pictures'), ['Bill 1.png', 'Bill 2.png', 'Bill 3.png']);
  await b.tell('Export page 2 of this PDF as an image');
  assert.ok(b.ls('Downloads').includes('Bill 2.png'), 'one page needs no folder');
  assert.match((await b.tell('Save the text of this PDF as a text file')).text, /“Bill.txt”, 4 words/);
  assert.equal(b.read('Downloads/Bill.txt').trim(), 'The words of Bill.pdf');
  assert.match((await b.tell('Extract the tables from this PDF into Excel')).text, /1 table with 3 rows/);
  assert.deepEqual(sheets.readXlsx(fs.readFileSync(b.at('Downloads/Bill table.xlsx')))[0].rows[1], ['Paper', '12.5']);
});

test('pictures: other formats, sizes, a limit, and an honest word when there is nothing to gain', async (t) => {
  const asked = [], b = await tools(t, { 'Pictures/a.png': 'x'.repeat(9000), 'Pictures/b.jpg': 'y'.repeat(9000), 'Pictures/note.txt': 'n' }, { asked });
  b.select('Pictures/a.png', 'Pictures/b.jpg');
  let said = await b.tell('Convert these photos to JPG');
  assert.match(said.text, /“a.jpg” is there as JPG, beside the original\. One was fine already/);
  assert.equal(asked.length, 1);
  said = await b.tell('Resize these photos to 800 pixels');
  assert.ok(b.ls('Pictures').includes('a 800px.png') && b.ls('Pictures').includes('b 800px.jpg'));
  assert.equal(asked.at(-1).most, 800);
  b.select('Pictures/b.jpg');
  said = await b.tell('Get this photo under 5 KB');
  assert.equal(asked.at(-1).under, 5120);
  assert.match(said.text, /“b smaller.jpg” is .*, down from 8\.8 KB/);
  assert.match(said.card.rows[0].value, /^−\d+%$/);
  assert.match((await b.tell('Get this photo under 5 MB')).text, /is under 5 MB already, so I left it/);
  b.select('Pictures/note.txt');
  assert.match((await b.tell('Compress this file')).text, /say “zip these files”/);
});

test('letters, sheets and slides become PDFs through Office, and are left to others when it is open or not there', async (t) => {
  let office = true;
  const asked = [], one = new Uint8Array(await paper(2)), letters = async (files) => (asked.push(files.map((f) => path.basename(f))), files.map((f) => (!office ? Object.assign(new Error('that takes Microsoft Office'), { said: true, office: true }) : /Secret/.test(f) ? Object.assign(new Error('it is protected with a password'), { said: true }) : one)));
  const b = await tools(t, { 'Documents/Letter.docx': 'a', 'Documents/Secret.docx': 'b', 'Documents/Slides.pptx': 'c', 'Documents/Annex.pdf': await paper(1), 'Documents/~$Slides.pptx': 'x' }, { letters });
  b.select('Documents/Letter.docx');
  assert.match((await b.tell('Convert this document to PDF')).text, /^“Letter\.docx” is there as “Letter\.pdf”, beside the original\.$/);
  b.select('Documents/Letter.docx', 'Documents/Secret.docx', 'Documents/Slides.pptx');
  assert.match((await b.tell('Convert these documents to PDF')).text, /I made 2 PDFs, one for each file\. It is as it was saved last.*“Secret\.docx”: it is protected with a password/);
  assert.ok(!b.ls('Documents').includes('Letter (2).pdf'));
  assert.ok(b.ls('Documents').includes('Slides.pdf'), 'a different requested name is kept even for the same bytes');
  b.select('Documents/Letter.docx', 'Documents/Annex.pdf');
  await b.tell('Combine these files into one PDF');
  assert.deepEqual(await which(fs.readFileSync(b.at('Documents/Annex combined.pdf'))), [1, 1, 2]);
  assert.equal(b.requests.length, 0);
  office = false;
  b.select('Documents/Letter.docx');
  await b.tell('Convert this document to PDF');
  assert.equal(b.requests.length, 1, 'no Office here: the model may know another way');
  office = true;
  b.input.windows = [{ id: 3, title: 'Letter', exe: 'winword', front: true }];
  b.shown = b.at('Documents/Letter.docx');
  const n = asked.length;
  await b.tell('Convert this document to PDF');
  assert.equal(asked.length, n, 'open in Word, it may be further than the file');
});

test('the script for Office gets each file, and what it says of each is understood', async () => {
  const { asPdf } = require('../src/main/toolkit/letters');
  let seen;
  const run = (exe, args, options, back) => {
    seen = { exe, script: args.at(-1), jobs: JSON.parse(options.env.BOB_JOBS) };
    fs.writeFileSync(seen.jobs[0].to, 'pdf');
    back(null, 'OK 0\r\nERR 1 800A1520 The password is incorrect.\r\nERR 2 80040154 Retrieving the COM class factory failed\r\n');
  };
  const [a, b, c, d] = await asPdf(['/x/a.docx', '/x/b.docx', '/x/c.pptx', '/x/d.xlsx'], { run, app: async () => '' });
  assert.equal(Buffer.from(a).toString(), 'pdf');
  assert.match(b.message, /protected with a password/);
  assert.equal(c.office, true);
  assert.match(d.message, /did not answer/);
  assert.ok(!seen.script.includes('"'), 'it goes through as one argument');
  assert.ok(!fs.existsSync(path.dirname(seen.jobs[0].to)), 'and nothing stays behind');
});

test('sheets, zips and names, with a preview before many files are renamed', async (t) => {
  const b = await tools(t, { 'Downloads/data.csv': 'A,B\r\n1,2\r\n', 'Pictures/IMG_1.jpg': 'a', 'Pictures/IMG_2.jpg': 'b', 'Pictures/IMG_10.jpg': 'c' });
  b.select('Downloads/data.csv');
  assert.match((await b.tell('Convert this CSV to Excel')).text, /“data.xlsx” has 2 rows/);
  assert.match((await b.tell('Zip these files')).text, /“data.csv” is in “data.zip”/);
  b.select('Downloads/data.zip');
  assert.match((await b.tell('Unzip this file')).text, /1 file is in the folder “data”/);
  assert.equal(b.read('Downloads/data/data.csv'), 'A,B\r\n1,2\r\n');
  require('node:child_process').execFileSync('tar', ['-czf', 'more.tar.gz', 'data.csv'], { cwd: b.at('Downloads') });
  b.select('Downloads/more.tar.gz');
  assert.match((await b.tell('Unpack this archive')).text, /1 file is in the folder “more”/);
  b.put('Downloads/broken.7z', 'nothing real');
  b.select('Downloads/broken.7z');
  assert.match((await b.tell('Unzip this file')).text, /couldn’t unpack “broken.7z”/);
  assert.ok(!b.ls('Downloads').includes('broken'), 'no empty folder stays behind');
  b.select('Pictures/IMG_10.jpg', 'Pictures/IMG_1.jpg', 'Pictures/IMG_2.jpg');
  const questions = [], ask = b.agent.askApproval;
  b.agent.askApproval = async (q) => (questions.push(q), { yes: questions.length > 1 });
  assert.match((await b.tell('Rename these photos to Holiday')).text, /I left it/);
  assert.match(questions[0], /^Rename 3 files like this: IMG_1.jpg → Holiday 1.jpg; IMG_2.jpg → Holiday 2.jpg; IMG_10.jpg → Holiday 3.jpg\?$/);
  assert.deepEqual(b.ls('Pictures'), ['IMG_1.jpg', 'IMG_10.jpg', 'IMG_2.jpg']);
  await b.tell('Rename these photos to Holiday');
  assert.equal(b.read('Pictures/Holiday 3.jpg'), 'c');
  await b.tell('Undo that');
  assert.deepEqual(b.ls('Pictures'), ['IMG_1.jpg', 'IMG_10.jpg', 'IMG_2.jpg']);
  b.agent.askApproval = ask;
});

test('folders are zipped, one file goes behind another, one gets another name, and what there is to know is told', async (t) => {
  const b = await tools(t, { 'Documents/Taxes/a.txt': 'a', 'Documents/Taxes/2025/b.txt': 'b', 'Documents/Lease.pdf': await paper(2), 'Documents/Annex.pdf': await paper(1), 'Documents/Beach.jpg': JPG });
  b.agent.askApproval = async () => ({ yes: true });
  assert.match((await b.tell('Zip my Taxes folder')).text, /in “Taxes\.zip”/);
  b.input.windows = [{ id: 7, title: 'Downloads', exe: 'explorer', front: true }];
  b.select('Documents/Taxes');
  assert.match((await b.tell('Zip this folder')).text, /“Taxes\.zip” is already there/);
  assert.ok(!fs.existsSync(b.at('Documents/Taxes (2).zip')));
  b.put('Documents/Taxes/a.txt', 'a new version');
  assert.match((await b.tell('Zip this folder')).text, /in “Taxes \(2\)\.zip”/);
  assert.match((await b.tell('How big is this folder?')).text, /^Taxes has 2 files/);
  b.select('Documents/Annex.pdf', 'Documents/Beach.jpg');
  await b.tell('Add this photo to the end of this PDF');
  assert.equal((await which(fs.readFileSync(b.at('Documents/Annex combined.pdf')))).length, 2);
  await b.tell('Insert Annex.pdf before Lease.pdf');
  assert.deepEqual(await which(fs.readFileSync(b.at('Documents/Annex combined (2).pdf'))), [1, 1, 2]);
  b.select('Documents/Lease.pdf');
  assert.match((await b.tell('How many pages does this PDF have?')).text, /^“Lease\.pdf” has 2 pages and is \d/);
  assert.match((await b.tell('Rename this file to Rent 2026')).text, /It is called “Rent 2026\.pdf” now/);
  await b.tell('Undo that');
  assert.ok(b.ls('Documents').includes('Lease.pdf'));
  assert.equal(b.requests.length, 0);
});

test('what was just made is opened or shown when they ask for it, and only then', async (t) => {
  const b = await tools(t, { 'Downloads/a.pdf': await paper(1), 'Downloads/b.pdf': await paper(2), 'Downloads/setup.exe': 'x' }), { skill } = b.api;
  assert.equal(skill.match('Open it'), null, 'nothing has been made yet');
  b.select('Downloads/a.pdf', 'Downloads/b.pdf');
  await b.tell('Combine these PDFs');
  assert.match((await b.tell('Open it')).text, /^“a combined\.pdf” is open\.$/);
  assert.equal((await b.tell('Where did you save it?')).text, 'It’s in Downloads.');
  b.select('Downloads/b.pdf');
  await b.tell('Split this PDF into single pages');
  await b.tell('Show me the files');
  b.select('Downloads/setup.exe');
  await b.tell('Rename this file to new setup');
  await b.tell('Open it');
  assert.deepEqual(b.opened, ['a combined.pdf', 'in the folder: a combined.pdf', 'in the folder: b page 1.pdf', 'in the folder: new setup.exe'], 'a program is shown and not started');
  b.talk.request += 2;
  assert.equal(skill.match('Open it'), null, 'they have talked about something else since');
  assert.equal(b.requests.length, 0);
});

test('a messy folder is tidied into folders after a yes, without the model, and one undo brings all of it back', async (t) => {
  const b = await tools(t, { 'Downloads/a.pdf': 'a', 'Downloads/b.docx': 'b', 'Downloads/c.jpg': 'c', 'Downloads/setup.exe': 'd', 'Downloads/odd.xyz': 'e', 'Downloads/film.mp4.crdownload': 'f', 'Downloads/Pictures/c.jpg': 'other', 'Downloads/My stuff/x.pdf': 'g', 'Pictures/1.jpg': ['1', '2026-01-04T12:00'], 'Pictures/2.jpg': ['2', '2026-02-04T12:00'] }), questions = [], was = b.ls('Downloads');
  b.agent.askApproval = async (q) => (questions.push(q), { yes: questions.length > 1 });
  assert.match((await b.tell('Tidy my Downloads folder by kind')).text, /I left it/);
  assert.deepEqual([questions[0], b.ls('Downloads')], ['Move 4 files in Downloads into 3 folders: Documents (2), Pictures (1) and Installers (1)?', was]);
  const said = await b.tell('Tidy my Downloads folder by kind');
  assert.match(said.text, /^4 files in Downloads are in 3 folders now\. I left 1 other file where it was\./);
  assert.deepEqual(said.card.rows.map((r) => `${r.name}, ${r.about}`), ['Documents, 2 files', 'Pictures, 1 file', 'Installers, 1 file']);
  assert.deepEqual(b.ls('Downloads'), ['Documents', 'Installers', 'My stuff', 'Pictures', 'film.mp4.crdownload', 'odd.xyz']);
  assert.deepEqual([b.read('Downloads/Pictures/c.jpg'), b.read('Downloads/Pictures/c (2).jpg')], ['other', 'c'], 'nothing is written over');
  assert.equal(b.requests.length, 0);
  await b.tell('Undo that');
  assert.deepEqual(b.ls('Downloads'), was);
  await b.tell('Organize my photos by month');
  assert.deepEqual(b.ls('Pictures'), ['2026-01', '2026-02']);
});

test('duplicates are deleted only after a yes, one of each stays, and what has changed since stays too', async (t) => {
  const big = 'x'.repeat(4000), b = await tools(t, { 'Documents/Lease.pdf': [big, 1000], 'Downloads/Lease (1).pdf': [big, 5000], 'Downloads/Lease (2).pdf': [big, 6000], 'Pictures/a.jpg': 'q' });
  const said = await b.tell('Find duplicate files');
  assert.match(said.text, /1 file is there more than once in your own folders\. The 2 extra copies take up 7\.8 KB/);
  const button = said.acts.find((a) => a.label === 'Delete the extras');
  assert.equal(button.send, 'island:submit');
  const questions = [];
  b.agent.askApproval = async (q) => (questions.push(q), { yes: questions.length > 1 });
  assert.match((await b.tell(button.data)).text, /they all stay/);
  assert.equal(b.ls('Downloads').length, 2);
  b.put('Downloads/Lease (2).pdf', 'something else now');
  assert.match((await b.tell(button.data)).text, /^1 copy is in the Recycle Bin.*1 stayed/);
  assert.deepEqual([questions[1], b.ls('Downloads'), b.ls('Documents')], ['Put the 2 extra copies in the Recycle Bin? One of each stays.', ['Lease (2).pdf'], ['Lease.pdf']]);
});

test('a stop ends the work and leaves nothing half done, and an answer comes even when they have gone on talking', async (t) => {
  let go;
  const slow = pretend([], (a) => ({ bytes: new Uint8Array(JPG), w: 8, h: 6, from: {}, to: a.to }));
  const { picture } = slow;
  slow.picture = async (a) => (await new Promise((r) => (go = r)), picture(a));
  const b = await tools(t, { 'Pictures/a.png': 'x'.repeat(9000) }, { darkroom: slow });
  b.select('Pictures/a.png');
  const stopped = b.talk.submit('Convert this picture to JPG');
  while (!go) await sleep(5);
  b.talk.stopEverything();
  await sleep(150);
  go();
  await stopped;
  assert.deepEqual(b.ls('Pictures'), ['a.png']);
  assert.ok(!b.full.some((c) => /there as JPG/.test(c.text || '')));
  go = null;
  const finished = b.talk.submit('Convert this picture to JPG');
  while (!go) await sleep(5);
  await b.talk.submit('What is 5 times 5?');
  go();
  await finished;
  assert.ok(b.full.some((c) => /there as JPG/.test(c.text || '')), b.full.map((c) => c.text).join(' | '));
});

test('files that are dropped on the bar are "these", and he asks what to do with them', async (t) => {
  const b = await tools(t, { 'Desktop/one.pdf': await paper(1), 'Desktop/two.pdf': await paper(2), 'Downloads/x.pdf': 'x' }), { skill } = b.api;
  b.select('Downloads/x.pdf');
  await skill.given([b.at('Desktop/one.pdf'), b.at('Desktop/two.pdf'), b.at('Desktop/gone.pdf'), 'two.pdf']);
  const said = b.full.at(-1);
  assert.equal(said.text, 'Got them. What shall I do with these 2 PDFs?');
  assert.deepEqual(said.acts.map((a) => a.label), ['Make one PDF', 'Make smaller', 'Zip']);
  for (const [names, labels] of [[['a.docx'], 'To PDF,Zip'], [['a.docx', 'b.pptx'], 'To PDFs,Zip'], [['a.csv', 'b.xlsx'], 'Make one Excel file,Zip'], [['a.csv'], 'To Excel,Zip'], [['a.zip'], 'Unzip'], [['a.jpg', 'b.pdf'], 'Make one PDF,Zip'], [['a.pdf'], 'Sign or change it,Make smaller,Split'], [['a.jpg', 'b.png'], 'Make one PDF,Make smaller,Zip'], [['a.mp4'], 'Zip']]) {
    names.forEach((f) => b.put(`Desktop/${f}`, 'x'));
    await skill.given(names.map((f) => b.at(`Desktop/${f}`)));
    const { acts } = b.full.at(-1);
    assert.equal(acts.map((a) => a.label).join(), labels, names.join());
    assert.ok(acts.every((a) => understand(a.data)), `each button says something that he understands: ${acts.map((a) => a.data).join(' | ')}`);
  }
  await skill.given([b.at('Desktop/one.pdf'), b.at('Desktop/two.pdf')]);
  await b.tell(said.acts[0].data);
  assert.deepEqual(await which(fs.readFileSync(b.at('Desktop/one combined.pdf'))), [1, 1, 2]);
  assert.match((await b.tell('Extract page 2 from it')).text, /“one combined page 2.pdf”/, 'and what came of it is "it"');
});

test('with every part of Bob listening, what is about files comes here and the rest goes where it went', async (t) => {
  const { everyone } = require('./all-parts');
  const { route } = await everyone(t);
  for (const said of ['Combine these PDFs', 'Compress this PDF', 'Find duplicate files', 'Zip these files', 'Convert these photos to JPG', 'Save the text of this PDF as a text file', 'Rotate this PDF', 'Rename these photos to Holiday 1, 2, 3', 'Unzip my latest download', 'Make this photo smaller than 2 MB', 'Tidy my Downloads', 'How big is this file?', 'Free up some disk space']) assert.equal((await route(said)).who, 'toolkit', said);
  for (const said of ['Copy the text from this PDF', 'What does this PDF say?', 'Turn off the lights', 'Undo that', 'Add milk to my list', 'Combine these two paragraphs', 'Make the text bigger', 'Put these windows side by side', 'Draw a flowchart of my day', 'Summarize this PDF', 'Rotate this photo', 'Rename this chat to Budget']) assert.notEqual((await route(said)).who, 'toolkit', said);
});

test('who wants to be asked every time is asked before anything is made', async (t) => {
  const b = await tools(t, { 'Downloads/Lease.pdf': await paper(3) }, { approval: 'always' }), questions = [];
  b.select('Downloads/Lease.pdf');
  b.agent.askApproval = async (q) => (questions.push(q), { yes: questions.length > 1 });
  assert.match((await b.tell('Extract page 2 from this PDF')).text, /I left it/);
  assert.deepEqual([questions, b.ls('Downloads')], [['Taking the pages out: Lease.pdf? The original stays.'], ['Lease.pdf']]);
  await b.tell('Extract page 2 from this PDF');
  assert.ok(b.ls('Downloads').includes('Lease page 2.pdf'));
});

test('the model has one line for it, which asks the same questions and can be undone with the job', async (t) => {
  const pack = require('../src/main/packs/toolkit'), { parse } = pack.ops.kit;
  assert.ok(pack.section.length < 760, `${pack.section.length}`);
  assert.deepEqual(parse('merge a.pdf | b.pdf => Both.pdf'), { act: 'merge', files: 'a.pdf | b.pdf', wish: { do: 'merge', name: 'Both' } });
  assert.deepEqual(parse('turn x.pdf => 2-4 left').wish, { do: 'turn', by: 270, spec: '2-4' });
  assert.deepEqual(parse('smaller x.pdf => 2mb').wish, { do: 'smaller', under: 2 << 20 });
  assert.deepEqual(parse('resize *.jpg => 50%').wish, { do: 'resize', scale: 0.5 });
  assert.deepEqual(pack.settle(parse('convert a.pdf => xlsx')), { do: 'tables', to: 'xlsx' });
  assert.deepEqual(pack.settle(parse('convert *.heic => jpg')), { do: 'convert', to: 'jpg' });
  assert.deepEqual(parse('stamp a.pdf => DRAFT').wish, { do: 'stamp', across: 'DRAFT' });
  assert.deepEqual(parse('stamp a.pdf => page numbers').wish, { do: 'stamp' });
  assert.deepEqual(parse('tidy Downloads => month').wish, { do: 'tidy', by: 'month' });
  assert.equal(pack.settle(parse('merge a.csv | b.xlsx => Year')).do, 'gather');
  for (const bad of ['fold a.pdf', 'merge', 'keep a.pdf', 'convert a.pdf => mp3']) assert.throws(() => parse(bad), bad);
  for (const s of ['merge my pdfs and mail them', 'compress the photos for the website', 'which files are taking up space', 'unzip it and open the letter']) assert.match(s, pack.when);
  for (const s of ['open chrome', 'write a letter to Dana', 'put the window on the left', 'combine chicken and rice', 'what is the weather']) assert.doesNotMatch(s, pack.when);
  const b = await tools(t, { 'Downloads/a.pdf': await paper(2), 'Downloads/b.pdf': await paper(1) });
  b.script.push({ text: 'kit merge Downloads\\a.pdf | Downloads\\b.pdf => Both\ndone Both are one now.\n' });
  await b.tell('Take the two pdfs a and b that I got from the landlord, put them together and tell me about it');
  assert.deepEqual(await which(fs.readFileSync(b.at('Downloads/Both.pdf'))), [1, 2, 1]);
  assert.deepEqual(b.full.at(-1).card?.rows.map((r) => r.name), ['Both.pdf'], 'its last sentence comes with the card');
  assert.ok(b.job().steps.some((s) => s.op === 'made' && s.to === b.at('Downloads/Both.pdf')));
});

test('the hidden page is started while they are still speaking, once, and works then', async (t) => {
  const { Darkroom } = require('../src/main/toolkit/darkroom'), on = {}, made = [];
  const room = new Darkroom({
    listen: (_, name, fn) => (on[name] = fn), makeWindow: (name) => (made.push(name), { webContents: { on() {} }, isDestroyed: () => false, destroy() {} }),
    send: (_, name, { job, args }) => on['canvas:darkdone']({ job, value: args.n * 2 }),
  });
  t.after(() => room.end());
  room.warm();
  room.warm();
  setTimeout(() => on['canvas:darkready'](), 20);
  assert.deepEqual(await Promise.all([room.picture({ n: 2 }), room.shrink({ n: 4 })]), [4, 8]);
  room.warm();
  assert.deepEqual(made, ['darkroom']);
  const warm = [], b = await tools(t, { 'Downloads/a.pdf': await paper(1) }, { darkroom: { ...pretend(), warm: () => warm.push(1) } });
  b.api.skill.match('Convert this PDF to pictures');
  b.api.skill.match('Combine these PDFs');
  b.api.skill.match('Convert this PDF to pictures', { practice: true });
  assert.equal(warm.length, 1, 'only for what needs it');
});

test('the card shows each file with its kind, its size and what was saved, and names only as text', async () => {
  class El {
    constructor(tag) { Object.assign(this, { tag, kids: [], className: '', vars: {}, style: { setProperty: (k, v) => (this.vars[k] = v) } }); }
    append(...list) { this.kids.push(...list); }
    appendChild(el) { return this.kids.push(el), el; }
    setAttribute(k, v) { this[k] = v; }
    get all() { return this.kids.flatMap((k) => (k instanceof El ? [k, ...k.all] : [])); }
    get text() { return this.kids.map((k) => (k instanceof El ? k.text : String(k))).join(''); }
    querySelector(q) { return this.all.find((el) => el.className.split(' ').includes(q.slice(1))); }
  }
  const was = global.document;
  global.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t) };
  try {
    const { drawLive } = await import(`file://${path.join(__dirname, '../src/renderer/live-cards.js')}`), host = new El('div');
    host.replaceChildren = (...list) => (host.kids = list);
    drawLive(host, { type: 'files', way: 'less', more: 1200, rows: [{ kind: 'pdf', ext: 'pdf', name: 'A very long name <b>.pdf', about: '2.1 MB instead of 18 MB', value: '−88%', share: 0.12 }, { kind: 'evil"', ext: 'jpg', name: 'Holiday 1.jpg', from: 'IMG_1.jpg' }] });
    const rows = host.all.filter((el) => el.tag === 'li');
    assert.deepEqual(rows.map((r) => r.className), ['pdf', 'file new']);
    assert.match(rows[0].text, /A very long name <b>\.pdf2\.1 MB instead of 18 MB−88%/);
    assert.equal(rows[0].vars['--share'], 0.12);
    assert.match(rows[1].text, /was IMG_1\.jpg/);
    assert.match(host.text, /and 1,200 more$/);
  } finally {
    global.document = was;
  }
});

test('into so many parts is as many, and several files are spoken of as what they are', async (t) => {
  const word = await paper(1, 'Letter'), b = await tools(t, { 'Downloads/nine.pdf': await paper(9), 'Downloads/a.pdf': await paper(2), 'Downloads/b.pdf': await paper(2), 'Downloads/one.docx': 'x', 'Downloads/two.docx': 'x' }, { letters: async (files) => files.map(() => new Uint8Array(word)) });
  b.select('Downloads/nine.pdf');
  assert.match((await b.tell('split this pdf into 6 parts')).text, /into 6 PDFs/);
  assert.match((await b.tell('split this pdf into 4 parts')).text, /into 4 PDFs/);
  b.select('Downloads/one.docx', 'Downloads/two.docx');
  assert.match((await b.tell('combine these documents into one pdf')).text, /^I put the 2 (?:files|documents) into/);
  b.select('Downloads/a.pdf', 'Downloads/b.pdf');
  assert.match((await b.tell('put DRAFT across these pdfs as a watermark')).text, /^“DRAFT” is across every page of 2 PDFs\. The originals/);
});

test('turning a scan and a photo together turns both, and nothing is left out without a word', async (t) => {
  const one = await paper(1), many = Object.fromEntries(Array.from({ length: 53 }, (_, i) => [`Documents/p${String(i + 1).padStart(2, '0')}.pdf`, one]));
  const b = await tools(t, { 'Downloads/scan.pdf': await paper(2), 'Downloads/photo.jpg': JPG, ...many });
  b.select('Downloads/scan.pdf', 'Downloads/photo.jpg');
  const both = await b.tell('rotate these files to the right');
  assert.ok(['Downloads/scan turned.pdf', 'Downloads/photo turned.jpg'].every((f) => fs.existsSync(b.at(f))), both.text);
  assert.match(both.text, /scan/), assert.match(both.text, /photo/);
  b.select(...Object.keys(many));
  assert.match((await b.tell('add page numbers to these pdfs')).text, /the first 50, and 3 are left/);
});

test('one zip that is damaged does not hide what came out of the others', async (t) => {
  const b = await tools(t, { 'Downloads/x.txt': 'hello', 'Downloads/bad.zip': 'no zip at all' });
  b.select('Downloads/x.txt');
  await b.tell('zip this file');
  b.select('Downloads/bad.zip', 'Downloads/x.zip');
  const got = await b.tell('unzip these files');
  assert.match(got.text, /1 file is in the folder “x”/);
  assert.match(got.text, /“bad\.zip”.*not a zip/);
  assert.ok(!fs.existsSync(b.at('Downloads/bad')));
});

test('how the names shall be is no name, and "in three" is three parts', () => {
  for (const text of ['rename all files in my downloads to lower case', 'rename these files to something shorter', 'rename these files to their dates', 'rename this to upper case']) assert.equal(understand(text, { folder: true }), null, text);
  assert.equal(understand('rename these files to Baby names').to, 'Baby names {n}');
  for (const [text, n] of [['split this pdf in three', 3], ['split this pdf into 4', 4], ['split this pdf in half', 2]]) assert.equal(understand(text)?.into, n, text);
  assert.equal(understand('split this pdf into single pages').every, 1);
});

test('a workbook whose formulas came without results is not turned into a list with silent holes', async (t) => {
  const { book } = require('../src/main/rules/pages'), b0 = book(Buffer.from(sheets.writeXlsx([{ name: 'S', rows: [['Item', 'Sum'], ['Ink', '2'], ['Glue', '3']] }])));
  const part = 'xl/worksheets/sheet1.xml', file = b0.with({ [part]: b0.get(part).replace('<v>3</v>', '<f>1+2</f><v></v>').replace('<v>2</v>', '<f>1+1</f><v>2</v>') });
  assert.deepEqual(sheets.readXlsx(file)[0].unsaved, [[2, 1]]);
  // Written by other programs, a number can carry its kind, and a day among them is still a day.
  const day = b0.with({ [part]: b0.get(part).replace(/<c r="B2"[^>]*>/, '<c r="B2" s="2" t="n">').replace('<v>2</v>', '<v>46000</v>') });
  assert.equal(sheets.readXlsx(day)[0].rows[1][1], '2025-12-09');
  const b = await tools(t, { 'Downloads/data.xlsx': file });
  b.select('Downloads/data.xlsx');
  assert.match((await b.tell('Convert this Excel file to CSV')).text, /“data.csv” has 3 rows\. 1 cell is blank there, since the workbook has formulas without their results\. Save it once in Excel/);
});
