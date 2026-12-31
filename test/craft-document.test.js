'use strict';
// Documents: what is taken from the model's short text, that sums and taxes are right to the cent and never guessed, that what
// only the user knows is marked, the pages and the Word file, how the length is met, and what the critic counts.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parse, reckon, amount } = require('../src/main/craft/document/source');
const { build } = require('../src/main/craft/document/build');
const { page } = require('../src/main/craft/document/page');
const { word } = require('../src/main/craft/document/word');
const { OWN, look, words, STACK } = require('../src/main/craft/document/look');
const printing = require('../src/main/craft/document/print');
const { set } = require('../src/main/craft/slides/print');
const { details, small, follows } = require('../src/main/craft/document/wishes');
const { measure } = require('../src/main/critic/measures/document');
const { open: unzip } = require('../src/main/library/zip');
const { textTokens } = require('../src/main/sight');
const tool = require('../src/main/craft/tools/document');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-doc-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const bill = (rows, more = '', head = '') => `type: invoice\nnumber: 7\ncurrency: EUR\nfrom: [[your name]]; [[your address]]\nto: Ada Berg; Hill 2\n${head}\n\n== items\n| Description | Quantity | Unit price\n${rows}\n${more}\n\nThank you.`;
const sums = (source) => build(source, { request: '' }).doc.blocks.find((b) => b.kind === 'items').sums.map((s) => `${s.label} ${s.value}`);

test('Bob reckons: amounts, discount, tax on top or within, what is paid, to the cent', () => {
  assert.deepEqual(sums(bill('| Gardening | 6 h | 35\n| Compost | 3 | 7.99', 'discount: 10%\ntax: 19% VAT')), ['Subtotal €233.97', 'Discount 10% -€23.40', 'VAT 19% €40.01', 'Total €250.58']);
  assert.deepEqual(sums(bill('| Lamp | 2 | 60', 'tax: 20% VAT included')).at(-2), 'Total €120.00');
  assert.match(sums(bill('| Lamp | 2 | 60', 'tax: 20% VAT included')).join(), /20\.00/, 'the tax that is within is told');
  assert.match(sums(bill('| Lamp | 2 | 60', 'paid: 50')).at(-1), /70\.00$/);
  assert.equal(amount('1.234,50 €'), 1234.5);
  assert.equal(amount('1,234.50'), 1234.5);
  // 0.1 + 0.2 and a third: rounded for each line, as on paper
  assert.match(sums(bill('| a | 3 | 0.10\n| b | 1 | 0.20')).at(-1), /0\.50$/);
});

test('a price that nobody gave leaves the sum open, and half a sum is never shown', () => {
  const { doc } = build(bill('| Gardening | 6 h | [[price]]\n| Compost | 3 | 7.99', 'tax: 19% VAT'), { request: '' }), items = doc.blocks.find((b) => b.kind === 'items');
  assert.equal(items.total, null);
  assert.deepEqual(items.sums.map((s) => s.value), ['[[total]]']);
  assert.match(page(doc), /<mark>total<\/mark>/);
  assert.ok(doc.gaps.includes('price'));
});

test('what is wrong in the text is said with its line, and what is right passes', () => {
  assert.deepEqual(build('type: letter\nsubject: Heating\nfrom: A\nto: B\n\nDear B,\n\nIt is cold.', { request: '' }).bad, []);
  for (const [source, says] of [['type: poster\ntitle: x\n\nHello', /poster/], ['type: report\ntitle: x\n\n== chart\nkind: column\n\nEnd', /line 4/], ['type: report\ntitle: x\n\n== gizmo\n- a\n\nEnd', /gizmo/], ['', /./]]) assert.match(build(source, { request: '' }).bad.join('\n'), says, source);
});

test('every theme has its typefaces and an own top, and the words are there in six languages', () => {
  for (const name of Object.keys(OWN)) { const l = look(name, {}); assert.ok(l.accent && l.top && STACK, name); }
  const en = Object.keys(words('en'));
  for (const lang of ['de', 'fr', 'es', 'it', 'nl']) assert.deepEqual(en.filter((k) => !words(lang)[k]), [], lang);
});

const REPORT = `type: report\ntheme: forest\ntitle: The river path carries most riders\nby: Group\ncontents: yes\n\n## Where they ride\nMost trips are short [here](https://example.org/a?b=1&c=2), and **safe**.\n\n== figures\n- 14 % | cycle\n- 2.4 km | is the middle\n\n== chart\ntitle: Riders a day\nkind: column\nmark: June\n| Month | Riders\n| May | 840\n| June | 910\nsource: Counter\n\n## What it costs\nLittle.\n\n## What to do\n== steps\n- Finish the path | In 2027\n- Mend it\n\n| Reason | Share\n|---|---\n| Rain | 9 %\n\n> I would ride.\n> — [[name]]\n\n== check | Bring\n- Lamp\n- Bell\n\n== sign\n- [[owner]] | Owner`;
test('the pages hold every block, and nothing of the source gets out as code', () => {
  const { doc, bad } = build(REPORT, { request: '' });
  assert.deepEqual(bad, []);
  const html = page(doc).replace(/\u00a0/g, ' ');
  for (const w of ['14 %', 'Riders a day', 'Counter', 'Finish the path', 'Rain', 'I would ride', 'Bell', 'Owner']) assert.ok(html.includes(w), w);
  const evil = page(build('type: report\ntitle: <img src=x onerror=alert(1)>\n\n## A <script>alert(1)</script>\nSee [x](javascript:alert(1)) & "y".', { request: '' }).doc);
  assert.ok(!/<script|<img src=x|href="javascript/i.test(evil));
});

test('the Word file is one that can be changed: headings, lists, a real table and a real chart with its figures', () => {
  const zip = unzip(word(build(REPORT, { request: '' }).doc)), { names } = zip, read = (n) => zip.text(n), xml = read('word/document.xml');
  assert.ok(names.some((n) => /charts\/chart\d*\.xml$/.test(n)) && names.some((n) => /\.xlsx$/.test(n)), names.join(' '));
  assert.match(xml, /<w:pStyle w:val="Heading1"\/>/);
  assert.match(xml, /TOC \\/);
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /w14:checkbox/);
  for (const n of names.filter((x) => /\.(?:xml|rels)$/.test(x))) { const t = read(n), open = (t.match(/<[\w:]+(?=[\s>])[^>]*[^/]>|<[\w:]+>/g) || []).length, close = (t.match(/<\/[\w:]+>/g) || []).length; assert.equal(open, close, n); assert.ok(!/undefined|NaN|\[object/.test(t), n); }
});

/** A pretend printer: a PDF with as many pages as `of` says for the size of the letters, the end at `last` of the last page. */
const fake = (of) => async (file, to) => {
  const { PDFDocument, PDFName } = require('pdf-lib'), html = fs.readFileSync(file, 'utf8'), tight = fake.tight(html), { pages, last } = of(tight), pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage([595, 842]);
  const p = pdf.getPages().at(-1);
  pdf.catalog.set(PDFName.of('Dests'), pdf.context.obj({ end: pdf.context.obj([p.ref, PDFName.of('XYZ'), 0, 842 - 60 - last * 700, 0]) }));
  fs.writeFileSync(to, await pdf.save({ useObjectStreams: false }));
};
fake.tight = (html) => { const m = /html\{font-size:([\d.]+)pt/.exec(html) || /body\{[^}]*?([\d.]+)pt/.exec(html); return Number(m?.[1]); };

test('one page is one page: the letters shrink a little until it fits, and lone lines on a last page are taken back', async (t) => {
  const dir = folder(t), before = set.printer, d = () => build('type: report\ntitle: A report\n\n## One\nWords.', { request: '' }).doc, tries = [];
  t.after(() => { set.printer = before; });
  const size = fake.tight(page({ ...d(), tight: 1 }));
  set.printer = { pdf: (file, to) => fake((s) => { tries.push(s / size); return s / size < 0.93 ? { pages: 1, last: 0.95 } : { pages: 2, last: 0.1 }; })(file, to) };
  const got = await printing.print(d(), path.join(dir, 'a.pdf'), { want: 1 });
  assert.equal(got.pages, 1);
  assert.ok(got.tight >= 0.82 && got.tight < 0.94, `${got.tight}`);
  assert.equal((await printing.print(d(), path.join(dir, 'b.pdf'), {})).pages, 1, 'also when nobody asked, a few lines on page two come back');
  set.printer = { pdf: (file, to) => fake(() => ({ pages: 3, last: 0.8 }))(file, to) };
  assert.equal((await printing.print(d(), path.join(dir, 'c.pdf'), { want: 1 })).pages, 3, 'what cannot fit is said, not squeezed until nobody can read it');
});

test('the tool makes both files, says what only the user can fill in, and a failing printer does not cost the Word file', async (t) => {
  const dir = folder(t), before = set.printer, source = bill('| Gardening | 6 h | 35');
  t.after(() => { set.printer = before; });
  set.printer = { pdf: fake(() => ({ pages: 1, last: 0.6 })), png: async (_, to) => fs.writeFileSync(to, 'png') };
  const made = await tool.make({ source, title: 'Invoice 7', dir, request: 'an invoice for 6 hours of gardening at 35 euros', ready: {} });
  assert.deepEqual(made.files.map((f) => f.name), ['Invoice 7.pdf', 'Invoice 7.docx']);
  assert.equal(tool.open(made), made.files[0].path);
  assert.match(made.tells.join(' '), /Only you can fill in: your name, your address/);
  assert.equal(made.facts.total, '€210.00');
  assert.deepEqual(measure({ request: 'an invoice for 6 hours of gardening at 35 euros', made, source }).filter((f) => f.grave), []);
  set.printer = { pdf: async () => { throw new Error('no printer'); }, png: async () => { throw new Error('no printer'); } };
  const less = await tool.make({ source, title: 'Invoice 7', dir, request: '', ready: {} });
  assert.deepEqual(less.files.map((f) => f.name), ['Invoice 7.docx']);
  assert.match(less.notes.join(' '), /no PDF/);
});

test('the critic finds what nobody gave: a price, a telephone number, an employer’s years, a page too many', () => {
  const see = (source, request, laid) => { const { doc } = build(source, { request }); return measure({ request, source, made: { doc, laid, want: details(request) } }).map((f) => `${f.grave ? '!' : ''}${f.what}`).join('\n'); };
  assert.match(see(bill('| Gardening | 6 h | 45'), 'an invoice for 6 hours of gardening'), /!Prices that nobody gave: 45/);
  assert.equal(see(bill('| Gardening | 6 h | 45'), 'an invoice for 6 hours of gardening at 45 euros'), '');
  assert.match(see('type: cv\ntitle: [[Your name]]\ncontact: +44 7700 900123\n\n## Experience\n== entries\n- Cook | Inn | 2014 – 2019\n  - Cooked', 'my CV, I was a cook'), /!Nobody gave this[^]*!Years that nobody gave: 2014, 2019/);
  assert.match(see('type: letter\nsubject: x\nfrom: A\nto: B\n\nDear B,\n\nHello.', 'a one page letter', { pages: 2, last: 0.4 }), /!It has 2 pages, 1 was asked for/);
  assert.match(see('type: report\ntitle: x\n\n## Introduction\n## Results\nText.', 'a two page report', { pages: 1, last: 0.4 }), /!Nothing stands below “Introduction”|!It has 1 page, 2 were asked for/);
  assert.match(see('type: agreement\ntitle: Loan\n\n## What\nA van.', 'an agreement to sign'), /!There is no place to sign/);
});

test('the wish says how long and how large, and small changes are known', () => {
  assert.deepEqual(details('write a two page report'), { least: 2, pages: 2, size: '' });
  assert.deepEqual(details('a handout of 2 to 3 pages in A5'), { least: 2, pages: 3, size: 'a5' });
  assert.equal(details('fit my CV on one page').pages, 1);
  assert.equal(details('see page 3').pages, 0);
  assert.equal(details('the sources on a page of their own').pages, 0);
  assert.ok(small('change the due date to 3 June') && !small('make it warmer and add a chart about costs'));
  for (const s of ['make the greeting warmer', 'add a discount of 5%', 'shorter please', 'make it one page', 'in German']) assert.ok(follows(s), s);
  for (const s of ['make the screen brighter', 'close the tab', 'turn the volume down']) assert.ok(!follows(s), s);
});

test('the model is told what it needs and no more', () => {
  assert.ok(textTokens(tool.brief) <= 1200, `${textTokens(tool.brief)} tokens`);
  const told = (w) => tool.more.filter((m) => m.when.test(w)).map((m) => m.text.split(':')[0]);
  for (const [w, first] of [['write my CV', 'CV'], ['make an invoice', 'INVOICE, QUOTE, RECEIPT'], ['a letter to my landlord', 'LETTER'], ['a lending agreement', 'AGREEMENT'], ['a club newsletter', 'NEWSLETTER, BROCHURE'], ['a recipe book', 'RECIPES'], ['a sign-up form', 'FORM, CHECKLIST, WORKSHEET'], ['a wedding programme', 'PROGRAMME, AGENDA'], ['a report on bees', 'REPORT, HANDOUT, GUIDE']]) assert.deepEqual(told(w), [first], w);
  assert.ok(tool.more.every((m) => textTokens(m.text) < 210 && !m.when.global));
  for (const type of ['cv', 'letter', 'invoice']) assert.ok(tool.brief.includes(type));
});

test('what background jobs hand over is set the same way, with the title once and sources that can be pressed', () => {
  const { set: setIn, untitled } = require('../src/main/craft/document/report');
  assert.equal(untitled('# E-bikes: under €2,000\n\nText', 'E-bikes under €2,000'), 'Text');
  assert.equal(untitled('# Another\n\nText', 'E-bikes'), '# Another\n\nText');
  const p = { title: 'E-bikes', lead: 'The first is best.', text: '# E-bikes\n\nAll of them.\n\n#### Price\n\n| Model | Price |\n|---|---|\n| A | €1,799 |', sources: [{ url: 'https://example.org/a(1)', title: 'Test [2026]' }] }, doc = setIn(p), xml = unzip(word(doc)).text('word/document.xml');
  assert.equal(xml.split('>E-bikes<').length, 2);
  assert.match(xml, /Heading1[^]*Price/);
  assert.match(unzip(word(doc)).text('word/_rels/document.xml.rels'), /example\.org/);
  assert.equal(setIn({ ...p, text: '```\ncode\n```' }), null, 'code is left to the plain way');
});

test('short lists to tick stand side by side, and what is paid is no balance of nothing', () => {
  const list = (n, k) => `== check | List ${n}\n${Array.from({ length: k }, (_, i) => `- Thing ${i + 1}`).join('\n')}`;
  const { doc, bad } = build(`type: form\ntitle: Packing\n\n${[list(1, 6), list(2, 7), list(3, 5), list(4, 4)].join('\n\n')}\n\n## After\nWords.`, { request: '' });
  assert.deepEqual(bad, []);
  const both = doc.blocks.find((b) => b.kind === 'check');
  assert.deepEqual(both.beside.map((l) => l.length), [2, 2]);
  assert.equal((unzip(word(doc)).text('word/document.xml').match(/<w14:checkbox>/g) || []).length, 22, 'each box once');
  const one = build(`type: form\ntitle: Packing\n\n${list(1, 6)}`, { request: '' }).doc.blocks[0];
  assert.equal(one.beside, undefined);
  const items = (paid) => build(`type: receipt\ntitle: Receipt\ncurrency: €\n\n== items\n| Item | Price\n| Bike | 180\npaid: ${paid}`, { request: '' }).doc.blocks.find((b) => b.kind === 'items').sums.map((x) => `${x.label} ${x.value}`);
  assert.deepEqual(items(180), ['Total €180.00', 'Paid €180.00']);
  assert.deepEqual(items(80), ['Total €180.00', 'Already paid -€80.00', 'Balance due €100.00']);
});
