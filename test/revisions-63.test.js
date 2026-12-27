'use strict';
// Synthetic documents only. Inspect native Word markup separately from the
// editor so a reader and writer making the same mistake cannot pass together.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const sax = require('sax');
const { make, book } = require('../src/main/rules/pages');
const paper = require('../src/main/office/paper');
const { read, write } = require('../src/main/library/revisions');

const MAIN = 'word/document.xml', LINKS = 'word/_rels/document.xml.rels', TYPES = '[Content_Types].xml', COMMENTS = 'word/comments.xml';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function fixture() {
  const dir = fs.mkdtempSync(path.join(home, 'revisions-'));
  const file = (name) => path.join(dir, name);
  const save = (name, bytes) => {
    fs.writeFileSync(file(name), bytes);
    return file(name);
  };
  return { dir, file, save, dest: file('Reviewed.docx') };
}

function parts() {
  const doc = book(paper.docx({ text: 'An ordinary paragraph.', bare: true, at: 0 }));
  return Object.fromEntries(doc.names.map((name) => [name, doc.get(name)]));
}

function extra(files, name, content) {
  files[LINKS] = files[LINKS].replace('</Relationships>', `<Relationship Id="${name}" Type="${R}/${name}" Target="${name}.xml"/></Relationships>`);
  files[TYPES] = files[TYPES].replace('</Types>', `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name}+xml"/></Types>`);
  files[`word/${name}.xml`] = `<w:${name} xmlns:w="${W}">${content}</w:${name}>`;
}

const para = (s) => `<w:p><w:r><w:t>${s}</w:t></w:r></w:p>`;
const number = '<w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>';
const table = `<w:tbl><w:tr><w:tc>${para('A table cell')}</w:tc></w:tr></w:tbl>`;
const style = '<w:pPr><w:pStyle w:val="MyHeading"/><w:keepNext/><w:spacing w:after="127"/></w:pPr>';
const note = '<w:p><w:r><w:t>Reference</w:t></w:r><w:r><w:footnoteReference w:id="9"/></w:r><w:r><w:endnoteReference w:id="5"/></w:r></w:p>';
const link = '<w:p><w:hyperlink r:id="source"><w:r><w:t>Web citation</w:t></w:r></w:hyperlink></w:p>';
const old = '<w:p><w:commentRangeStart w:id="40"/><w:r><w:t>Previous review</w:t></w:r><w:commentRangeEnd w:id="40"/><w:r><w:commentReference w:id="40"/></w:r></w:p>';
const bold = '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Keep this </w:t></w:r>';
const italic = '<w:rPr><w:i/><w:color w:val="EE0000"/></w:rPr>';
function rich() {
  const files = parts();
  const first = `<w:p w:rsidR="12345678">${style}${bold}<w:r>${italic}<w:t>short.</w:t></w:r></w:p>`;
  const list = `<w:p>${number}<w:r><w:t>First entry</w:t></w:r></w:p>`;
  files[MAIN] = files[MAIN].replace(/<w:body>.*?<w:sectPr>/s, `<w:body>${first}${list}${note}${table}${link}${old}<w:p><w:r><w:br w:type="page"/></w:r></w:p>${para('Next page')}<w:sectPr>`);
  files['word/styles.xml'] = files['word/styles.xml'].replace('</w:styles>', '<w:style w:type="paragraph" w:styleId="MyHeading"><w:basedOn w:val="Heading2"/></w:style></w:styles>');
  extra(files, 'footnotes', `<w:footnote w:id="9">${para('Original note')}</w:footnote>`);
  extra(files, 'endnotes', `<w:endnote w:id="5">${para('End note')}</w:endnote>`);
  extra(files, 'comments', `<w:comment w:id="40" w:author="Reviewer">${para('An earlier comment')}</w:comment>`);
  files[LINKS] = files[LINKS].replace('</Relationships>', `<Relationship Id="source" Type="${R}/hyperlink" Target="https://example.invalid/source" TargetMode="External"/><Relationship Id="picture" Type="${R}/image" Target="media/picture.png"/></Relationships>`);
  files[TYPES] = files[TYPES].replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
  files['word/media/picture.png'] = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  return files;
}

function view(xml, accept) {
  const parser = sax.parser(true), lines = [], stack = [];
  const hidden = accept ? 'w:del' : 'w:ins';
  let line, skip;
  parser.onopentag = ({ name }) => {
    if (name === 'w:p') line = '', skip = false;
    if (name === hidden && stack.includes('w:pPr')) skip = true;
    stack.push(name);
    if (!stack.includes(hidden) && !stack.includes('w:pPr')) {
      if (name === 'w:tab') line += '\t';
      if (name === 'w:br') line += '\n';
    }
  };
  parser.ontext = (s) => {
    if (['w:t', 'w:delText'].includes(stack.at(-1)) && !stack.includes(hidden)) line += s;
  };
  parser.onclosetag = (name) => {
    if (name === 'w:p' && !skip) lines.push(line);
    stack.pop();
  };
  parser.write(xml).close();
  return lines;
}

test('plain text to real Word revisions, with independent accept and reject views', async () => {
  const { save, dest } = fixture();
  const source = '\ufeff# Heading\r\n\r\nOld text & spaces.  \r\nRemove me.\r\nThe end.';
  const file = save('Story.txt', source);
  const { paragraphs, sourceHash, hash, format } = await read(file);
  assert.equal(format, 'txt');
  assert.equal(sourceHash, crypto.createHash('sha256').update(source).digest('hex'));
  assert.equal(hash, sourceHash);
  assert.deepEqual(paragraphs.map((p) => p.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
  assert.equal(paragraphs[0].heading, 1);
  const inserted = '  New\twords <here> & there.\nNext line. 🪶  ';
  const report = await write(file, dest, [
    { id: 'p3', text: 'Fresh text & spaces.  ', reason: 'Improve <tone> & clarity.', kind: 'Style' },
    { id: 'p4', text: '', reason: 'Duplicate.', kind: 'Trim' },
    { afterId: 'p4', text: inserted, reason: 'Explain the example.', kind: 'Example' },
    { afterId: null, text: 'Introduction', kind: 'Example' },
  ], { sourceHash });
  assert.deepEqual(report, { file: dest, destination: dest, sourceHash, changes: 4, accepted: 0, tracked: 4, verified: true });
  const doc = book(fs.readFileSync(dest)), xml = doc.get(MAIN);
  assert.match(xml, /<w:delText xml:space="preserve">Old<\/w:delText>/);
  assert.match(xml, /<w:ins w:id="\d+" w:author="Bob \[Style\]"/);
  assert.match(xml, /<w:pPr><w:rPr><w:del /);
  assert.match(xml, /<w:pPr><w:rPr><w:ins /);
  assert.match(doc.get(LINKS), /relationships\/comments" Target="comments.xml"/);
  assert.match(doc.get(TYPES), /PartName="\/word\/comments.xml"/);
  assert.match(doc.get(COMMENTS), /\[Style\] Improve &lt;tone&gt; &amp; clarity\./);
  assert.equal(xml.match(/<w:commentReference /g).length, 4);
  assert.deepEqual(view(xml, false), paragraphs.map((p) => p.text));
  const wanted = ['Introduction', '# Heading', '', 'Fresh text & spaces.  ', inserted, 'The end.'];
  assert.deepEqual(view(xml, true), wanted);
  assert.deepEqual((await read(dest)).paragraphs.map((p) => p.text), wanted);
  assert.equal(fs.readFileSync(file, 'utf8'), source);
});

test('editing formatted text preserves lists, section, footer, web links, notes, comments and binary parts', async () => {
  const { save, dest } = fixture(), files = rich(), source = make(files), file = save('Report.docx', source);
  const { paragraphs } = await read(file);
  assert.equal(paragraphs[0].heading, 2);
  assert.equal(paragraphs[1].numbered, true);
  assert.deepEqual(paragraphs.map((p) => p.hard), [false, false, true, true, true, true, true, false]);
  assert.equal(paragraphs[3].protection, 'table');
  assert.equal(paragraphs.at(-1).page, 2);
  await write(file, dest, [
    { id: 'p1', text: 'Keep this concise.', kind: 'Tone', reason: 'Use a more specific adjective.' },
    { id: 'p2', text: 'First item', kind: 'Terms', reason: 'Match the list heading.' },
  ]);
  const bytes = fs.readFileSync(dest), result = book(bytes), xml = result.get(MAIN);
  assert.equal(result.names.length, Object.keys(files).length);
  for (const [name, text] of Object.entries(files)) {
    if (![MAIN, COMMENTS, 'word/media/picture.png'].includes(name)) assert.equal(result.get(name), text, name);
  }
  const all = require('../src/main/library/revision-package').unpack(bytes);
  assert.deepEqual(all['word/media/picture.png'], files['word/media/picture.png']);
  for (const base of [bold, style, number, note, table, link, old, files[MAIN].slice(files[MAIN].indexOf('<w:sectPr>'))]) assert.ok(xml.includes(base), base);
  assert.ok(xml.includes(italic + '<w:delText xml:space="preserve">short</w:delText>'));
  assert.ok(xml.includes(italic + '<w:t xml:space="preserve">concise</w:t>'));
  assert.ok(result.get(COMMENTS).includes('An earlier comment'));
  const ids = [...xml.matchAll(/<w:(?:ins|del|commentReference) w:id="(\d+)"/g)].map((m) => Number(m[1]));
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(ids.every((id) => id >= 40));
  assert.deepEqual(fs.readFileSync(file), source);
});

test('accepting a group applies only that group, including whole paragraphs', async () => {
  const { save, file, dest } = fixture(), source = save('Draft.txt', 'A line.\nCut this.\nAnother line.');
  const edits = [
    { id: 'p1', text: 'One line.', kind: 'style' },
    { id: 'p2', text: '', kind: 'style' },
    { afterId: 'p2', text: 'New passage.', kind: 'style' },
    { id: 'p3', text: 'Another sentence.', kind: 'clarity' },
  ];
  const report = await write(source, dest, edits, { acceptKinds: ['style'] });
  assert.equal(report.accepted, 3);
  assert.equal(report.tracked, 1);
  const doc = book(fs.readFileSync(dest)), xml = doc.get(MAIN);
  assert.doesNotMatch(xml + doc.get(COMMENTS), /\[style\]|Cut this/);
  assert.deepEqual(view(xml, false), ['One line.', 'New passage.', 'Another line.']);
  assert.deepEqual(view(xml, true), ['One line.', 'New passage.', 'Another sentence.']);
  const clean = file('Accepted.docx');
  await write(source, clean, edits, { acceptKinds: ['style', 'clarity'] });
  const accepted = book(fs.readFileSync(clean));
  assert.doesNotMatch(accepted.get(MAIN), /<w:(?:ins|del|comment)/);
  assert.equal(accepted.get(COMMENTS), '');
  assert.deepEqual(view(accepted.get(MAIN), false), view(xml, true));
});

test('reordering preserves identity, can be rejected, and works with edits to moved text', async () => {
  const { save, file } = fixture(), source = save('Draft.txt', 'Same\nMiddle\nSame\nEnd');
  const order = ['p4', 'p3', 'p1', 'p2'], edits = [
    { id: 'p3', text: 'Second copy', kind: 'edit' },
    { afterId: 'p4', text: 'Footing', kind: 'extra' },
  ];
  for (const [i, acceptKinds] of [[], ['edit'], ['order'], ['extra'], ['edit', 'order', 'extra']].entries()) {
    const dest = file('Change' + i + '.docx');
    await write(source, dest, edits, { order, acceptKinds, orderReason: 'Put the outcome first.' });
    const doc = book(fs.readFileSync(dest)), original = ['Same', 'Middle', acceptKinds.includes('edit') ? 'Second copy' : 'Same', 'End'];
    const rejected = (acceptKinds.includes('order') ? [3, 2, 0, 1] : [0, 1, 2, 3]).flatMap((p) => p === 3 && acceptKinds.includes('extra') ? ['End', 'Footing'] : [original[p]]);
    assert.deepEqual(view(doc.get(MAIN), false), rejected);
    assert.deepEqual(view(doc.get(MAIN), true), ['End', 'Footing', 'Second copy', 'Same', 'Middle']);
    if (!acceptKinds.includes('order')) assert.match(doc.get(COMMENTS), /\[order\] Put the outcome first\./);
  }
});

test('protection covers quotations across lines, legal sections, equations and tables, with a separate structural guard', async () => {
  const { save, file, dest } = fixture();
  const source = save('Protected.txt', 'A normal line.\n“Start\nWithin the quote\nEnd.”\nA = B + C\nThe tenant shall pay rent.\n# Terms and Conditions\nPay on time.\n# Chapter Five\nOrdinary prose.');
  const { paragraphs } = await read(source);
  assert.deepEqual(paragraphs.map((p) => p.protected), [false, true, true, true, true, true, true, true, false, false]);
  for (const p of paragraphs.filter((p) => p.protected)) await assert.rejects(write(source, dest, [{ id: p.id, text: 'changed' }]), /protected/i);
  assert.ok(!fs.existsSync(dest));
  const more = save('More.txt', '‘First line\nContinued\nLast line’\nA | B\nx²\nOrdinary words.');
  assert.deepEqual((await read(more)).paragraphs.map((p) => p.protection), ['quotation', 'quotation', 'quotation', 'table', 'formula', '']);
  await write(source, file('Allowed.docx'), [{ id: 'p2', text: '“Updated quote' }], { allowProtected: true });
  const word = save('Hard.docx', make(rich()));
  for (const id of ['p3', 'p4', 'p5', 'p6', 'p7']) await assert.rejects(write(word, dest, [{ id, text: 'Changed' }], { allowProtected: true }), /protected/i);
  await assert.rejects(write(word, dest, [{ id: 'p2', text: '' }]), /numbered/);
  await assert.rejects(write(word, dest, [], { order: ['p8', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p1'] }), /protected/i);
  assert.ok(!fs.existsSync(dest));
});

test('math, bookmarks, cross-paragraph fields and existing revisions remain untouched', async () => {
  const { save, dest } = fixture(), files = parts();
  const group = [
    '<w:p><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x²</m:t></m:r></m:oMath></w:p>',
    '<w:p><w:bookmarkStart w:id="1" w:name="here"/></w:p>', para('Bookmark text'), '<w:p><w:bookmarkEnd w:id="1"/></w:p>',
    '<w:p><w:r><w:fldChar w:fldCharType="begin"/><w:instrText> REF here </w:instrText><w:fldChar w:fldCharType="separate"/></w:r></w:p>',
    para('Field value'), '<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>',
    '<w:p><w:del w:id="81" w:author="Previous"><w:r><w:delText>Lost</w:delText></w:r></w:del><w:ins w:id="82" w:author="Previous"><w:r><w:t>Kept</w:t></w:r></w:ins></w:p>',
  ].join('');
  files[MAIN] = files[MAIN].replace('<w:body>', '<w:body>' + group);
  const source = save('Annotated.docx', make(files)), { paragraphs } = await read(source);
  assert.equal(paragraphs[0].text, 'x²');
  assert.equal(paragraphs[7].text, 'Kept');
  assert.ok(paragraphs.slice(0, 8).every((p) => p.hard));
  await write(source, dest, [{ id: 'p9', text: 'Changed only this.' }]);
  const xml = book(fs.readFileSync(dest)).get(MAIN);
  assert.ok(xml.includes(group));
  assert.match(xml, /w:id="83" w:author="Bob/);
});

test('no overwrite, stale approval, cancellation, malformed requests or partial batches', async () => {
  const { save, file, dest, dir } = fixture(), source = save('Source.docx', make(parts()));
  const edit = { id: 'p1', text: 'A new line.' }, { sourceHash } = await read(source);
  const old = fs.readFileSync(source);
  await assert.rejects(write(source, source, [edit]), /new .docx/);
  await assert.rejects(write(source, file('bad.txt'), [edit]), /new .docx/);
  await assert.rejects(write(source, dest, [edit], { sourceHash: 'not this version' }), /changed/i);
  await assert.rejects(write(source, dest, [edit], { signal: AbortSignal.abort() }), { name: 'AbortError' });
  for (const bad of [{ ...edit }, { id: 'p4000', text: 'Typo' }, { afterId: 'p9000', text: 'Bad' }, { id: 'p2', text: 'bad\u0000' }]) {
    await assert.rejects(write(source, dest, [edit, bad]));
    assert.equal(fs.existsSync(dest), false);
  }
  await assert.rejects(write(source, dest, [], { order: ['p1', 'p1'] }), /order/);
  const results = await Promise.allSettled([write(source, dest, [edit], { sourceHash }), write(source, dest, [edit], { sourceHash })]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const saved = fs.readFileSync(dest);
  await assert.rejects(write(source, dest, [], { sourceHash }), { code: 'EEXIST' });
  assert.deepEqual(fs.readFileSync(dest), saved);
  assert.deepEqual(fs.readFileSync(source), old);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['Reviewed.docx', 'Source.docx']);
});

test('a worker handles a long manuscript and honors cancellation without creating a copy', async () => {
  const { save, dest } = fixture();
  const lines = Array.from({ length: 2000 }, (_, i) => 'We crossed a river on the way to the hills. Passage ' + i + '.');
  const source = save('Long.txt', lines.join('\r\n'));
  const signal = new AbortController().signal;
  const { paragraphs, sourceHash } = await read(source, { signal });
  assert.equal(paragraphs.length, lines.length);
  const edit = { id: 'p1000', text: 'The river was shallow here.' };
  const controller = new AbortController();
  const cancelled = write(source, dest, [edit], { signal: controller.signal, sourceHash });
  controller.abort();
  await assert.rejects(cancelled, { name: 'AbortError' });
  await assert.rejects(read(source, { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(fs.existsSync(dest), false);
  const report = await write(source, dest, [edit], { signal, sourceHash });
  assert.ok(report.verified);
  lines[999] = edit.text;
  assert.deepEqual((await read(dest, { signal })).paragraphs.map((p) => p.text), lines);
});

test('a source changed during staging cannot publish and staging is cleaned up', async (t) => {
  const { save, dest, dir } = fixture(), source = save('Stale.txt', 'Initial words.');
  const { sourceHash } = await read(source), safe = require('../src/main/safe-file'), writeStaged = safe.write;
  t.mock.method(safe, 'write', async (...args) => {
    await writeStaged(...args);
    fs.writeFileSync(source, 'Another program saved this.');
  });
  await assert.rejects(write(source, dest, [{ id: 'p1', text: 'Changed' }], { sourceHash }), /source changed/i);
  assert.equal(fs.readFileSync(source, 'utf8'), 'Another program saved this.');
  assert.deepEqual(fs.readdirSync(dir), ['Stale.txt']);
});

test('damaged packages, unsafe fields, external media, missing references and malformed XML fail closed', async () => {
  const { save, dest } = fixture();
  const cases = [
    (files) => { files['word/vbaProject.bin'] = 'binary'; },
    (files) => { files['../outside.xml'] = '<root/>'; },
    (files) => { files['word/Document.xml'] = files[MAIN]; },
    (files) => { files[MAIN] = files[MAIN].replace('<w:body>', '<w:body><w:altChunk r:id="rId1"/>'); },
    (files) => { files[MAIN] = files[MAIN].replace('<w:body>', '<w:body><w:p><w:fldSimple w:instr="DDEAUTO test"/></w:p>'); },
    (files) => { files[MAIN] = files[MAIN].replace('<w:body>', '<w:body><w:p><w:r><w:fldChar w:fldCharType="begin"/><w:instrText>INCLUDE</w:instrText><w:instrText>TEXT other</w:instrText><w:fldChar w:fldCharType="end"/></w:r></w:p>'); },
    (files) => { files[MAIN] = files[MAIN].replace('<w:document ', '<!DOCTYPE foo><w:document '); },
    (files) => { files[MAIN] = files[MAIN].replace('</w:body>', '</w:p>'); },
    (files) => { files[MAIN] = files[MAIN].replace('w:footnoteReference w:id="9"', 'w:footnoteReference w:id="77"'); },
    (files) => { files[MAIN] = files[MAIN].replace('w:numId w:val="2"', 'w:numId w:val="99"'); },
    (files) => { files[MAIN] = files[MAIN].replace('r:id="source"', 'r:id="unknown"'); },
    (files) => { files[LINKS] = files[LINKS].replace('/hyperlink"', '/image"'); },
    (files) => { files[MAIN] = files[MAIN].replace('<w:body>', '<w:body><w:p><w:r><w:drawing r:link="source"/></w:r></w:p>'); },
    (files) => { files[MAIN] = files[MAIN].replace('r:id="source"', 'w:anchor="missing"'); },
    (files) => { files[LINKS] = files[LINKS].replace('https://example.invalid/source', 'file:///not-a-web-citation'); },
    (files) => { files[LINKS] = files[LINKS].replace('Target="footer1.xml"', 'Target="footer1.xml" Target="other.xml"'); },
    (files) => extra(files, 'settings', '<w:documentProtection w:enforcement="1"/>'),
  ];
  for (const [i, damage] of cases.entries()) {
    const files = rich();
    damage(files);
    const file = save('Invalid' + i + '.docx', make(files));
    await assert.rejects(read(file), 'Unsafe case ' + i);
    await assert.rejects(write(file, dest, [{ id: 'p1', text: 'Changed' }], { allowProtected: true }));
    assert.equal(fs.existsSync(dest), false);
  }
  const bytes = make(parts());
  bytes[14] ^= 1;
  await assert.rejects(read(save('Corrupt.docx', bytes)));
  await assert.rejects(read(save('Old.docx', Buffer.from('not a package'))));
  await assert.rejects(read(save('Binary.txt', Buffer.from([255, 254, 0, 1]))));
});
