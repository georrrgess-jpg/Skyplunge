'use strict';
// PDF and Word files: every letter with its place, and a copy with real highlights beside an original that stays as it is.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { book, make } = require('../src/main/rules/pages');
const files = require('../src/main/marker/files');
const pdf = require('../src/main/marker/pdf');
const word = require('../src/main/marker/word');

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const doc = (body) => make({ '[Content_Types].xml': '<Types/>', 'word/document.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${W}><w:body>${body}</w:body></w:document>`, 'word/media/x.bin': 'untouched' });
const RUNS = '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Rent &amp; term</w:t></w:r></w:p>' +
  '<w:p><w:r w:rsidR="00A"><w:t xml:space="preserve">The rent is </w:t></w:r><w:r><w:rPr><w:b/><w:sz w:val="24"/><w:u w:val="single"/><w:vertAlign w:val="baseline"/></w:rPr><w:t>640 &lt;crowns&gt; a month</w:t></w:r>' +
  '<w:r><w:t xml:space="preserve">. It is due </w:t><w:tab/><w:t>on the third.</w:t></w:r><w:del w:id="1"><w:r><w:delText>gone</w:delText></w:r></w:del></w:p>';
const place = (blocks, text, kind = 0) => { const b = blocks.findIndex((x) => x.text.includes(text)), s = blocks[b].text.indexOf(text); return { b, s, e: s + text.length, kind }; };

test('A Word file: a mark over several runs, and everything else stays as it is', async () => {
  const bytes = doc(RUNS), { blocks } = await word.read(bytes);
  assert.deepEqual(blocks.map((b) => [b.kind, b.text]), [['h', 'Rent & term'], ['p', 'The rent is 640 <crowns> a month. It is due  on the third.']]);
  const got = await word.copy(bytes, [place(blocks, 'rent is 640 <crowns> a month.'), place(blocks, 'due  on', 3)]), zip = book(got.bytes), xml = zip.get('word/document.xml');
  assert.equal(got.count, 2);
  assert.equal(zip.get('word/media/x.bin'), 'untouched');
  assert.match(xml, /<w:r w:rsidR="00A"><w:t xml:space="preserve">The <\/w:t><\/w:r><w:r w:rsidR="00A"><w:rPr><w:highlight w:val="yellow"\/><\/w:rPr><w:t xml:space="preserve">rent is <\/w:t>/);
  assert.match(xml, /<w:rPr><w:b\/><w:sz w:val="24"\/><w:highlight w:val="yellow"\/><w:u w:val="single"\/><w:vertAlign w:val="baseline"\/><\/w:rPr><w:t xml:space="preserve">640 &lt;crowns&gt; a month/);
  assert.match(xml, /<w:highlight w:val="cyan"\/><w:u w:val="dotted"\/><\/w:rPr><w:t xml:space="preserve">due <\/w:t>/);
  assert.deepEqual((await word.read(got.bytes)).blocks.map((b) => b.text), blocks.map((b) => b.text));
  await assert.rejects(word.read(Buffer.from('nothing of the kind')), /damaged/);
});

async function paper() {
  const { PDFDocument, StandardFonts } = require('pdf-lib/dist/pdf-lib.min.js'), out = await PDFDocument.create(), font = await out.embedFont(StandardFonts.TimesRoman);
  const left = ['The brook was measured on forty', 'days between March and Septem-', 'ber. The water rose by 12 percent', 'after rain, which is less than the'], right = ['older books say. The gauge failed', 'twice, so nine days are missing.'];
  for (let n = 1; n <= 4; n++) {
    const p = out.addPage([400, 300]), put = (text, x, y, size = 10) => p.drawText(text, { x, y, size, font });
    put('Journal of small waters', 40, 280, 8);
    if (n === 1) put('Rain and a brook', 40, 250, 18);
    left.forEach((t, i) => put(t, 40, 220 - i * 12));
    right.forEach((t, i) => put(t, 220, 220 - i * 12));
    put(String(n), 200, 20, 8);
  }
  return Buffer.from(await out.save());
}

test('A PDF in two columns: paragraphs go on in the next one, and heads, feet and page numbers are no text', async () => {
  const { blocks, scan, pages } = await pdf.read(await paper());
  assert.deepEqual([scan, pages], [false, 4]);
  assert.deepEqual(blocks.slice(0, 2).map((b) => [b.kind, b.text]), [['h', 'Rain and a brook'],
    ['p', 'The brook was measured on forty days between March and September. The water rose by 12 percent after rain, which is less than the older books say. The gauge failed twice, so nine days are missing.']]);
  assert.ok(!blocks.some((b) => /Journal|^\d$/.test(b.text)));
  const m = place(blocks, 'The water rose by 12 percent after rain, which is less than the older books say.'), rows = pdf.boxes(blocks[m.b], m.s, m.e);
  assert.deepEqual(rows.map((r) => Math.round(r.y + r.h * 0.2)), [196, 184, 220]);
  assert.ok(rows[0].x > 50 && rows[1].x < 41 && rows[2].x > 218, 'it begins inside the first line, and goes on at the head of the second column');
});

test('The copy of a PDF has real highlights, with what each is in words', async () => {
  const bytes = await paper(), { blocks } = await pdf.read(bytes);
  const got = await pdf.copy(bytes, blocks, [place(blocks, 'The water rose by 12 percent', 1), place(blocks, 'The gauge failed twice', 3)]);
  assert.equal(got.count, 2);
  const { load } = require('../src/main/library/pdf'), task = (await load()).getDocument({ data: new Uint8Array(got.bytes), disableFontFace: true, verbosity: 0 }), page = await (await task.promise).getPage(1), notes = await page.getAnnotations();
  await task.destroy();
  assert.deepEqual(notes.map((n) => [n.subtype, n.contentsObj.str, n.titleObj.str]), [['Highlight', 'Number or date', 'Bob'], ['Highlight', 'Speaks against it', 'Bob']]);
  assert.deepEqual((await pdf.read(Buffer.from(got.bytes))).blocks.map((b) => b.text), blocks.map((b) => b.text));
});

test('The copy lies beside the original, which is not touched, and a second one is not made twice', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'lease.docx'), bytes = doc(RUNS);
  fs.writeFileSync(file, bytes);
  const { blocks } = await files.read(file), marks = [place(blocks, 'due  on', 3)], one = await files.copy(file, marks), two = await files.copy(file, marks);
  assert.equal(path.basename(one.file), 'lease - marked.docx');
  assert.equal(two.file, one.file);
  assert.deepEqual(fs.readFileSync(file), bytes);
  await assert.rejects(files.read(path.join(dir, 'gone.pdf')), /still there/);
  await assert.rejects(files.read(path.join(dir, 'x.txt')), /PDF and Word/);
});
