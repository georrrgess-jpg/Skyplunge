'use strict';
// Results as files: a Word document, an Excel workbook and a page to print, made without any program for it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { save, page, whole, fitting } = require('../src/main/crew/save');
const { apart } = require('../src/main/crew/outcome');

/** The parts of a zip, by name. */
function parts(file) {
  const all = {}, end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let i = file.readUInt16LE(end + 10), at = file.readUInt32LE(end + 16); i--; ) {
    const [how, size, name, extra, note, from] = [file.readUInt16LE(at + 10), file.readUInt32LE(at + 20), file.readUInt16LE(at + 28), file.readUInt16LE(at + 30), file.readUInt16LE(at + 32), file.readUInt32LE(at + 42)];
    const start = from + 30 + file.readUInt16LE(from + 26) + file.readUInt16LE(from + 28), data = file.subarray(start, start + size);
    all[file.toString('utf8', at + 46, at + 46 + name)] = (how ? zlib.inflateRawSync(data) : data).toString();
    at += 46 + name + extra + note;
  }
  return all;
}
const REPORT = { type: 'report', title: 'Heat pumps: worth it?', line: 'Yes, after 7 to 11 years.', text: '## At a glance\n- **$11,900** to put in ([costs](https://energy.example/a))\n\n## Side by side\n| | Pump | Gas |\n|---|---|---|\n| To put in | $11,900 | $4,600 |', table: null, sources: [{ url: 'https://energy.example/a?x=1&y=2', title: 'Costs & more', date: '12 March 2026' }] };
const TABLE = { type: 'table', title: 'Hotels', line: 'Nova is cheapest.', text: '', table: { head: ['Hotel', 'Price', 'Rating'], rows: [{ cells: ['Nova', '$118', '8.9'], href: 'https://nova.example' }, { cells: ['=Bairro', '$1,134.50', '9.1'], href: '' }] }, sources: [] };
const dir = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-paper-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return path.join(d, 'Bob');
};

test('a report as a Word document: title, summary, headings, tables and its pages with date and link', async (t) => {
  const where = await save(REPORT, { dir: dir(t), as: 'docx' }), all = parts(fs.readFileSync(where)), body = all['word/document.xml'], words = body.replace(/<[^>]+>/g, '|');
  assert.equal(path.basename(where), 'Heat pumps worth it.docx');
  for (const part of ['Heat pumps: worth it?', 'Yes, after 7 to 11 years.', 'At a glance', '$11,900', 'Costs &amp; more', '12 March 2026']) assert.ok(words.includes(part), part);
  assert.match(body, /w:pStyle w:val="Heading\d"/);
  assert.equal(body.match(/<w:tbl>/g).length, 1);
  assert.ok(all['word/_rels/document.xml.rels'].includes('https://energy.example/a?x=1&amp;y=2'));
  assert.ok(!/\*\*|\]\(/.test(words), 'no signs of Markdown are left');
});

test('rows as an Excel workbook: figures are numbers with their format, and no text becomes a formula', async (t) => {
  const all = parts(fs.readFileSync(await save(TABLE, { dir: dir(t), as: 'xlsx' }))), sheet = all['xl/worksheets/sheet1.xml'];
  assert.match(sheet, /<v>118<\/v>/);
  assert.match(sheet, /<v>1134\.5<\/v>/);
  assert.ok(!/<f>/.test(sheet));
  assert.match(sheet, /<pane [^>]*state="frozen"/);
  assert.match(JSON.stringify(all), /nova\.example/);
});

test('a letter is only the letter, a PDF is printed from a page that can run nothing, and no file is written over', async (t) => {
  const to = dir(t), letter = { type: 'letter', title: 'To Sam', line: 'Here is the letter.', text: 'Dear Sam,\n\nthank you.', sources: [] };
  const words = parts(fs.readFileSync(await save(letter, { dir: to, as: 'docx' })))['word/document.xml'].replace(/<[^>]+>/g, '|');
  const { docx } = require('../src/main/office/paper');
  assert.deepEqual([docx({ title: 'T', a4: true }), docx({ title: 'T' })].map((d) => /<w:pgSz w:w="(\d+)"/.exec(parts(d)['word/document.xml'])[1]), ['11906', '12240']);
  assert.ok(/Dear Sam,/.test(words) && !/Here is the letter/.test(words));
  let html = '';
  const [a, b] = [await save({ ...REPORT, text: `${REPORT.text}\n\n<img src=x onerror=alert(1)>`, print: async (h) => ((html = h), Buffer.from('%PDF')) }, { dir: to, as: 'pdf' }), await save({ ...REPORT, print: async () => Buffer.from('%PDF-2') }, { dir: to, as: 'pdf' })];
  assert.notEqual(a, b);
  assert.equal(fs.readFileSync(a, 'utf8'), '%PDF');
  assert.match(html, /default-src 'none'/);
  assert.ok(!/<img/.test(html), 'what a page said is text here');
  assert.match(page(REPORT), /<table/);
  const figures = page({ title: 'T', text: '| | Pump | Note |\n|---|---|---|\n| To put in | $11,900 | once |\n| Running | $890 | a year |', sources: [{ url: 'https://www.energy.example/a', title: 'Costs', date: '12 March 2026' }] });
  assert.match(figures, /<th[^>]*right">Pump<.*<td[^>]*right">\$11,900<\/td><td style="padding:4px 8px">once</, 'figures stand on the right, words do not');
  assert.match(figures, /Costs<\/a>, energy\.example, 12 March 2026/);
  await assert.rejects(save(TABLE, { dir: to, as: 'exe' }), /can’t make/);
  await assert.rejects(save(letter, { dir: to, as: 'xlsx' }), /no table/);
  // "con .txt" and "con.v2.txt" are still the console for Windows 10, and not a file.
  assert.deepEqual([path.basename(await save({ ...letter, title: 'con' }, { dir: to, as: 'txt' })), path.basename(await save({ ...letter, title: 'Aux.v2' }, { dir: to, as: 'txt' })), path.basename(await save({ ...letter, title: 'Construction' }, { dir: to, as: 'txt' }))], ['con from Bob.txt', 'Aux from Bob.v2.txt', 'Construction.txt']);
  assert.deepEqual([fitting(TABLE), fitting(REPORT)], ['xlsx', 'docx']);
  assert.match(whole(TABLE), /\| \[Nova\]\(https:\/\/nova\.example\) \| \$118 \|/);
});

test('an address that a page made up runs nothing: only those of the web get into a file', async (t) => {
  const to = dir(t), bad = { ...TABLE, table: { head: ['Hotel'], rows: [{ cells: ['Nova'], href: 'javascript:alert(1)' }, { cells: ['Lux'], href: 'https://lux.example/?a=1&b=2' }] }, sources: [{ url: 'javascript:alert(2)', title: 'Costs' }, { url: 'file:///C:/x', title: 'Mine' }, { url: 'https://ok.example', title: 'Fine' }] };
  let html = '';
  await save({ ...bad, type: 'report', text: 'See [this](javascript:alert(3)).', print: async (h) => ((html = h), Buffer.from('%PDF')) }, { dir: to, as: 'pdf' });
  assert.ok(!/href="(?!https:)/.test(html) && /href="https:\/\/ok\.example"/.test(html));
  for (const as of ['xlsx', 'docx']) {
    const all = Object.entries(parts(fs.readFileSync(await save(bad, { dir: to, as })))).filter(([n]) => /(?:sheet\d|document)\.xml\.rels$/.test(n)).map(([, x]) => x).join('');
    assert.ok(!/javascript|file:/.test(all) && /https:\/\/lux\.example/.test(all) && /https:\/\/ok\.example/.test(all), as);
  }
  assert.ok(!/javascript/.test(fs.readFileSync(await save(bad, { dir: to, as: 'csv' }), 'utf8')));
  await assert.rejects(save({ title: 'None', table: { head: [], rows: [] } }, { dir: to, as: 'xlsx' }), /no table/, 'Excel would call an empty one broken');
});

test('the list of sources is lifted out of a report, with names and dates, and joined with those that are known', () => {
  const { text, sources } = apart('## At a glance\nYes.\n\n## Sources\n1. [Costs](https://a.example/x), 12 March 2026\n2. [Survey](https://b.example)', [{ url: 'https://a.example/x', title: 'a.example' }, { url: 'https://c.example', title: 'C' }]);
  assert.equal(text, '## At a glance\nYes.');
  assert.deepEqual(sources, [{ url: 'https://a.example/x', title: 'Costs', date: '12 March 2026' }, { url: 'https://c.example', title: 'C' }, { title: 'Survey', url: 'https://b.example' }]);
  assert.equal(apart('## Sources\nThree people told me.').text, '## Sources\nThree people told me.', 'what is no list of pages stays');
});
