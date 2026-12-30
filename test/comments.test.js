'use strict';
// Working through the comments in a document: what is read off a comment, what the model may propose, one decision for one
// sentence, and a copy in which nothing but the passage in question is different.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { home } = require('./own-home');
const { document, pdf, COUNTS } = require('./comments-make');
const { measure } = require('./comments-bench');
const { read } = require('../src/main/comments/docx');
const { apply, script } = require('../src/main/comments/write');
const { Session } = require('../src/main/comments/session');
const { local, clash } = require('../src/main/comments/rules');
const { checked, packet } = require('../src/main/comments/sort');
const { command } = require('../src/main/comments/voice');
const { address, arrived } = require('../src/main/comments/google');
const { example } = require('../src/main/comments/example');
const notes = require('../src/main/comments/pdf');
const { book, make } = require('../src/main/rules/pages');

const sample = () => { const e = example(); return new Session(read(e.data), { bytes: e.data }); };
const say = (text, sentence, words = '', replies = []) => { const i = sentence.indexOf(words); return local({ text, words, replies }, { text: sentence, near: words ? { from: i, to: i + words.length } : null }); };

test('ten documents: every comment at its place, and a copy that comes out', () => {
  let copies = 0;
  for (let n = 1; n <= COUNTS.length; n++) {
    const m = measure(n);
    assert.deepEqual(m.miss, [], m.name);
    copies += !!m.saved;
  }
  assert.equal(copies, 10);
});
test('only the small ones answered: the other conversations stay together', () => {
  for (let n = 1; n <= COUNTS.length; n++) {
    const { bytes } = document(n), was = read(bytes), s = new Session(was, { bytes });
    const small = new Set(s.all().flatMap((id) => s.get(id).threads.map((t) => t.id)));
    const now = read(s.save({ author: 'Bob' }).bytes);
    assert.deepEqual(now.threads.map((t) => t.id), was.threads.map((t) => t.id), String(n));
    for (const t of was.threads) if (!small.has(t.id)) assert.deepEqual(now.threads.find((x) => x.id === t.id).replies, t.replies, `${n}: ${t.id}`);
  }
});
test('what a comment says by itself needs no model', () => {
  const s = 'The quick fox jumps over the lazy lazy dog.';
  assert.deepEqual(say('Please change "quick" to "slow".', s), { kind: 'small', after: s.replace('quick', 'slow') });
  assert.deepEqual(say('should be “hops”', s, 'jumps'), { kind: 'small', after: s.replace('jumps', 'hops') });
  assert.deepEqual(say('fox -> cat', s), { kind: 'small', after: s.replace('fox', 'cat') });
  assert.deepEqual(say('double word', s, 'lazy lazy'), { kind: 'small', after: s.replace('lazy lazy', 'lazy') });
  assert.deepEqual(say('Delete this word please.', s, 'quick'), { kind: 'small', after: s.replace('quick ', '') });
  assert.equal(say('delete', s, 'The quick').after, 'Fox jumps over the lazy lazy dog.');
  assert.equal(say('Nice!', s).kind, 'praise');
  assert.equal(say('Which dog?', s, 'dog', [{ who: 'A', text: 'Fixed.' }]).kind, 'done');
  // What is not quite as clear goes on to somebody who understands it.
  for (const t of ['Nice, but too long.', 'Good point, should we say more?', 'Change "lazy" to "sleepy".', 'Change "horse" to "cow".', 'Delete the part about the dog and move the rest up.', 'Not done yet.', 'Really?']) assert.deepEqual(say(t, s), {}, t);
  assert.equal(say('Which dog?', s, 'dog', [{ who: 'A', text: 'I will change that once we know.' }]).kind, undefined);
});
test('people who want opposite things', () => {
  const t = (who, text, replies = []) => ({ who, text, replies });
  assert.match(clash([t('Ann', 'Too long, shorten this.'), t('Ben', 'Please expand this.')]), /Ann and Ben want opposite/);
  assert.match(clash([t('Ann', 'Remove this.', [t('Ben', 'No, please keep it.')])]), /Ben wants to keep this, and Ann does not/);
  for (const list of [[t('Ann', 'Remove this.'), t('Ann', 'Or keep it.')], [t('Ann', 'Nice.'), t('Ben', 'Shorten this.')], [t('Ann', 'Remove this.', [t('Ben', 'Done.')])]]) assert.equal(clash(list), '');
});
test('comments on one sentence are one decision, and such as contradict each other as well', () => {
  const s = sample();
  assert.equal(s.list.length, 8);
  assert.equal(s.sort({ groups: [{ id: 'c2', kind: 'small', after: ['Breakfast is served until late.'], reply: 'Changed.' }, { id: 'c4', kind: 'large', after: ['Small children wear a life vest.'], reply: 'Added.' }], opposed: [['c2', 'c4'], ['c2', 'c2'], ['c2', 'x']] }), 2);
  const d = s.list.find((x) => x.threads.length === 2);
  assert.deepEqual([d.kind, d.before.length, d.after, s.list.length], ['opinion', 2, ['Breakfast is served until late.', 'Small children wear a life vest.'], 7]);
  assert.equal(d.resolve, false);
});
test('the model may sort and propose, within the passage and without news of its own', () => {
  const s = sample(), id = 'c6', d = s.get(id), one = (g) => checked({ groups: [{ id, kind: 'small', reply: '', ...g }] }, s.list)?.groups.get(id);
  assert.deepEqual(one({ after: ['The path around the lake takes about three hours.'] }).kind, 'small');
  assert.deepEqual([one({ after: ['The path around the lake takes about 4 hours.'] }).after, one({ after: ['The path around the lake takes about 4 hours.'] }).kind], [null, 'large'], 'a number from nowhere');
  assert.equal(one({ after: ['One.', 'Two.'] }).after, null);
  assert.equal(one({ after: [d.before[0]] }).after, null);
  assert.equal(one({ after: ['Nobody has ever walked the whole path around the lake, since it is long and quite steep in places.'] }).kind, 'large', 'too much for a small one');
  assert.equal(one({ after: ['The path around the lake does not take about two hours.'] }).kind, 'large', 'a "not" that nobody asked for');
  assert.equal(one({ kind: 'praise', reply: 'As Reviewer A says, see https://example.com' }).reply, '');
  assert.equal(checked({ groups: [{ id: 'nobody', kind: 'small' }, { id, kind: 'send money' }] }, s.list), null);
  assert.equal(checked('words', s.list), null);
});
test('names and what looks private stay here', () => {
  const s = sample(), { payload, left } = packet(s.list), text = JSON.stringify(payload);
  assert.doesNotMatch(text, /Mira|Holt|Jonas|Weber/);
  assert.match(text, /Reviewer A.*Reviewer B/);
  assert.deepEqual([left, payload.groups.length], [[], 8]);
  s.list[0].threads[0].text = 'The password is: Hunter2-Blue-77';
  assert.deepEqual(packet(s.list).left, [s.list[0].id]);
  // Whole words only, and a person is also called by half of the name.
  const said = (text, ...who) => { const it = sample(); it.list[0].threads[0].text = text; it.list[0].threads[0].who = who[0]; it.list[0].threads[0].replies = who.slice(1).map((n) => ({ who: n, text: 'Fine.' })); return packet([it.list[0]]).payload.groups[0].comments[0].says; };
  assert.equal(said('The Annual report needs an Annex. Ann has it.', 'Ann'), 'The Annual report needs an Annex. Reviewer A has it.');
  assert.equal(said('Dana here: ask Tom, or Hill and Söhne.', 'Dana Wolf', 'Tom Hill'), 'Reviewer A here: ask Reviewer B, or Reviewer B and Söhne.');
  assert.equal(said('Will this work on Page 3? Ask Will.', 'Will Page'), 'Will this work on Page 3? Ask Reviewer A.');
  assert.equal(said('Jörg Öz and Jörgensen', 'Jörg Öz'), 'Reviewer A and Jörgensen');
});
test('nothing without a yes; then changes, answers and what is resolved, and the rest is listed as open', () => {
  const e = example(), s = new Session(read(e.data), { bytes: e.data });
  assert.throws(() => s.save({ author: 'Bob' }), /Nothing is decided/);
  s.sort(e.answer);
  assert.deepEqual(s.all(), ['c0', 'c6']);
  s.decide('c4', { after: ['Children up to twelve wear a life vest.'], replies: { 4: 'Up to twelve.\nI asked the harbor.' }, resolve: false, state: 'yes' });
  s.decide('c5', { state: 'skip' });
  const got = s.save({ author: 'Ann & Co' }), doc = read(got.bytes), by = (id) => doc.threads.find((t) => t.id === id);
  assert.deepEqual([got.changes, got.replies, got.resolved, got.open.map((o) => o.id)], [3, 3, 2, ['c2', 'c3', 'c5']]);
  assert.deepEqual([by('0').done, by('4').done, by('4').replies[0], by('5').replies.length], [true, false, { who: 'Ann & Co', date: by('4').replies[0].date, text: 'Up to twelve.\nI asked the harbor.' }, 1]);
  assert.match(doc.rows.map((r) => r.text).join('\n'), /happy that you’re here[^]*Children up to twelve[^]*about three hours/);
  const old = book(e.data), now = book(got.bytes), paras = (z) => z.get('word/document.xml').match(/<w:p>[^]*?<\/w:p>/g);
  assert.equal(now.get('word/styles.xml'), old.get('word/styles.xml'));
  paras(old).forEach((p, i) => { if (![1, 5, 6].includes(i)) assert.equal(paras(now)[i], p); });
  assert.equal((now.get('word/document.xml').match(/w:author="Ann &amp; Co"/g) || []).length, 5);
  s.decide('c0', { state: 'open' });
  assert.equal(s.changes().edits.length, 2);
});
test('hands off fields, protected and signed documents, and changes of others are kept', () => {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"', e = book(example().data), put = (xml, more = {}) => make({ ...Object.fromEntries(e.names.map((n) => [n, e.get(n)])), 'word/document.xml': `<w:document ${W}><w:body>${xml}</w:body></w:document>`, ...more });
  const field = put('<w:p><w:r><w:t>Page </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>12</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r><w:r><w:t> of it.</w:t></w:r></w:p>');
  assert.throws(() => apply(field, { edits: [{ p: 0, from: 0, to: 14, text: 'Page 13 of it.' }] }), /field/);
  assert.equal(read(apply(field, { edits: [{ p: 0, from: 0, to: 14, text: 'Page 12 of them.' }] }).bytes).rows[0].text, 'Page 12 of them.');
  const theirs = put('<w:p><w:r><w:t xml:space="preserve">We </w:t></w:r><w:ins w:id="7" w:author="Ann" w:date="2026-01-01T00:00:00Z"><w:r><w:t>really like</w:t></w:r></w:ins><w:del w:id="8" w:author="Ann"><w:r><w:delText>love</w:delText></w:r></w:del><w:r><w:t xml:space="preserve"> it.</w:t></w:r></w:p>');
  const got = apply(theirs, { edits: [{ p: 0, from: 0, to: 18, text: 'We always really enjoy it.' }] }).bytes, xml = book(got).get('word/document.xml');
  assert.equal(read(got).rows[0].text, 'We always really enjoy it.');
  assert.match(xml, /<w:delText>love<\/w:delText>/);
  const guard = (file, body) => make({ ...Object.fromEntries(e.names.map((n) => [n, e.get(n)])), ...file, 'word/_rels/document.xml.rels': e.get('word/_rels/document.xml.rels').replace('</Relationships>', body) });
  const locked = guard({ 'word/settings.xml': `<w:settings ${W}><w:documentProtection w:edit="readOnly" w:enforcement="1"/></w:settings>` }, '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>');
  assert.equal(read(locked).threads.length, 8);
  assert.throws(() => apply(locked, { resolve: ['0'] }), /protected/);
  assert.throws(() => read(Buffer.from('no zip')), /damaged/);
});
test('a sentence that goes takes its space along, and a whole paragraph its line', () => {
  const doc = read(example().data), p = doc.rows.findIndex((r) => r.text.startsWith('The boat is')), row = doc.rows[p];
  const got = read(apply(example().data, { edits: [{ p, from: 0, to: 32, text: '' }] }).bytes);
  assert.equal(got.rows[p].text, 'Children wear a life vest. Please bring it back before dark.');
  assert.match(book(apply(example().data, { edits: [{ p, from: 0, to: row.text.length, text: '' }] }).bytes).get('word/document.xml'), /<w:pPr><w:rPr><w:del /);
  assert.deepEqual(script('a b c d', 'a x y d'), [{ from: 2, to: 5, text: 'x y' }]);
});
test('a PDF: comments with their words, replies, and what is settled', async () => {
  const bytes = pdf([['Opening hours', '', 'The library opens at nine every day. On Sundays it', 'stays closed. Nobody could say why the rules were', 'changed last year.', '', 'A second paragraph follows here.'], ['Page two has one line.']], [
    { line: 2, on: 'opens at nine', who: 'Mira', text: 'should be "opens at ten"' }, { line: 3, on: 'stays closed', who: 'Tom', text: 'Really?' }, { line: 3, who: 'Mira', text: 'Yes, since May.', to: 1 }, { line: 6, on: 'second', kind: 'StrikeOut', who: 'Tom' },
    { page: 1, line: 0, kind: 'Text', who: 'Tom', text: 'Is this still true?' }, { line: 4, on: 'last year', who: 'Tom', text: 'Which year?' }, { line: 4, kind: 'Text', who: 'Mira', state: 'Completed', to: 5 }, { line: 0, on: 'hours', who: 'Mira' }]);
  const doc = await notes.read(bytes), s = new Session(doc, { kind: 'pdf' });
  assert.deepEqual(doc.threads.map((t) => [t.page, t.words, t.text, t.replies.length, t.done]), [[1, 'opens at nine', 'should be "opens at ten"', 0, false], [1, 'stays closed', 'Really?', 1, false], [1, 'last year', 'Which year?', 0, true], [1, 'second', 'Struck out', 0, false], [2, '', 'Is this still true?', 0, false]]);
  assert.equal(s.list[0].after[0], 'The library opens at ten every day.');
  assert.equal(s.list[1].before[0], 'On Sundays it stays closed.');
  assert.deepEqual([doc.bare, s.settled.length], [1, 1]);
  assert.throws(() => s.save({ author: 'Bob' }), /can’t write/);
  await assert.rejects(notes.read(Buffer.from('words')), /not a PDF/);
});
test('a PDF in two columns: a comment keeps to its own column', async () => {
  const { PDFDocument, StandardFonts } = require('pdf-lib/dist/pdf-lib.min.js'), made = await PDFDocument.create(), font = await made.embedFont(StandardFonts.Helvetica), page = made.addPage([612, 792]);
  const left = ['The library opens at nine every day', 'and closes at six.'], right = ['The museum is free on Sundays', 'for everybody.'];
  for (const [x, lines] of [[50, left], [330, right]]) lines.forEach((l, i) => page.drawText(l, { x, y: 700 - i * 14, size: 10, font }));
  const w = font.widthOfTextAtSize('closes', 10), x = 50 + font.widthOfTextAtSize('and ', 10), { context } = made;
  page.node.addAnnot(context.register(context.obj({ Type: 'Annot', Subtype: 'Highlight', Rect: [x, 684, x + w, 696], QuadPoints: [x, 696, x + w, 696, x, 684, x + w, 684], Contents: require('pdf-lib/dist/pdf-lib.min.js').PDFString.of('Really?') })));
  const doc = await notes.read(Buffer.from(await made.save()));
  assert.equal(doc.threads[0].words, 'closes');
  assert.equal(doc.rows[doc.threads[0].spans[0].p].text, 'The library opens at nine every day and closes at six.');
});
test('Google Docs: only the address of a document, and the file that comes in', async () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abc';
  assert.equal(address(`https://docs.google.com/document/d/${id}/edit?tab=t.0#heading=h.1`), `https://docs.google.com/document/d/${id}/export?format=docx`);
  assert.equal(address(`docs.google.com/document/u/1/d/${id}`), `https://docs.google.com/document/d/${id}/export?format=docx`);
  for (const bad of ['', 'https://docs.google.com/spreadsheets/d/' + id, `https://docs.google.com.evil.example/document/d/${id}/edit`, `https://evil.example/?u=docs.google.com/document/d/${id}`, 'https://docs.google.com/document/d/x/edit']) assert.equal(address(bad), '', bad);
  const dir = fs.mkdtempSync(path.join(home, 'down-')), since = Date.now(), { signal } = new AbortController();
  setTimeout(() => fs.writeFileSync(path.join(dir, 'Plan.docx'), 'x'), 40);
  assert.equal(await arrived(dir, since, signal, { pause: 25, seconds: 3 }), path.join(dir, 'Plan.docx'));
  await assert.rejects(arrived(dir, Date.now() + 5000, signal, { pause: 10, seconds: 0.05 }), /Downloads/);
});
test('what one says', () => {
  for (const s of ['Work through the comments in this document', 'Bob, can you go through the comments in my Word file?', 'what do the comments in this document say', 'help me work through the feedback in this document', 'deal with the comments in the PDF', 'let’s go through the comments in my Google Doc', 'resolve the comments in this draft', 'are there any open comments in this file', 'what comments are there in this document']) assert.equal(command(s)?.action, 'work', s);
  for (const s of ['go through the comments', 'work through all the comments']) { assert.equal(command(s), null, s); assert.equal(command(s, { front: true })?.action, 'work', s); }
  const page = { page: true };
  for (const [s, action] of [['Do all the small ones', 'small'], ['skip this one', 'skip'], ['another version', 'other'], ['what is still open?', 'still'], ['next comment', 'next'], ['accept this one', 'yes'], ['save the copy', 'save']]) { assert.equal(command(s, page)?.action, action, s); assert.equal(command(s), null, s); }
  for (const s of ['read the comments under this video', 'reply to this comment', 'post a comment on this photo', 'answer the phone', 'work through my to-do list', 'comment on this document', 'go through this document', 'add a comment to this document', 'what do people say in the comments']) assert.equal(command(s, page), null, s);
});
test('behind the page: a dropped file is read in its thread, sorted once, and only a copy is written', async () => {
  const dir = fs.mkdtempSync(path.join(home, 'part-')), pages = {}, sent = [], win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection() {} }), talk = Object.assign(new EventEmitter(), { use() {}, addCost() {} });
  const reply = (body) => { sent.push(body); const { groups } = JSON.parse(body.input[0].content[0].text); return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ groups: groups.map((g) => ({ id: g.id, kind: 'large', after: g.passage.map((s) => s + ' So it is.'), reply: 'Added.', ask: '', clash: '' })), opposed: [] }) }] }], usage: { input_tokens: 10, output_tokens: 10 } }; };
  let target = '';
  const ctx = { parts: {}, app: { getPath: () => dir }, talk, onQuit() {}, settings: { get() {}, key: () => 'synthetic', keyGeneration: 1 }, agent: { limit: 5, spent: 0, socket: { once: async (b) => reply(b) }, thrift: { pick: () => ({ model: 'gpt-6.1-terra', tier: 'standard', effort: 'low' }), cost: () => 0.002 } }, home: { window: () => win, open() {}, page: (n, api) => { pages[n] = api; }, tell() {} }, electron: { dialog: { showSaveDialog: async () => ({ canceled: !target, filePath: target }) }, shell: {} } };
  let skill;
  talk.use = (s) => { skill = s; };
  const said = [];
  talk.on('local-caption', (c) => c.read && said.push(c.text));
  const part = require('../src/main/parts/comments')(ctx), api = pages.comments, id = api.enter(), ask = (n, data) => api[n]({ id, data }), { bytes } = document(3), file = path.join(dir, 'Notes.docx');
  fs.writeFileSync(file, bytes);
  part.give([file]);
  const v = await ask('given');
  assert.equal(v.session.sorted, false);
  assert.equal(sent.length, 0);
  assert.ok((await ask('preview')).price > 0);
  assert.equal(sent.length, 0, 'the preview sends nothing');
  const sorted = await ask('sort');
  assert.deepEqual([sent.length, sorted.session.sorted, sorted.cost], [1, true, 0.002]);
  const d = sorted.session.list.find((x) => x.kind === 'large' && x.after);
  await ask('decide', { id: d.id, state: 'yes' });
  skill.match('What is still open?', { direct: 'spoken' }).run();
  assert.match(said.at(-1), /^\d+ are still open\. The first is from /);
  assert.equal(skill.match('read me the comments under this video', { direct: 'spoken' }), undefined);
  target = file;
  await assert.rejects(ask('save', { name: 'Bob' }), /another name/);
  target = path.join(dir, 'Notes - answered.docx');
  assert.equal((await ask('save', { name: '' })).changes, 1);
  assert.deepEqual(fs.readFileSync(file), bytes);
  assert.equal(read(fs.readFileSync(target)).threads.length, read(bytes).threads.length);
  await assert.rejects(ask('google', { link: 'https://example.com' }), /Paste the address/);
  api.leave(id);
  assert.throws(() => ask('view'), /Return to this page/);
});
test('an answer goes into a document that names the namespace of its paragraphs itself', () => {
  const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml', { data } = example(), b = book(data), id = read(data).threads.find((t) => !t.replies.length).id;
  const bare = (own) => b.with({ 'word/comments.xml': b.get('word/comments.xml').replace(` xmlns:w14="${W14}"`, '').replace(/<w:p w14:paraId="[^"]*"/g, `<w:p${own}`), 'word/_rels/document.xml.rels': b.get('word/_rels/document.xml.rels').replace(/<Relationship [^>]*commentsExtended"[^>]*\/>/, '') });
  for (const [own, wanted] of [[` xmlns:w14="${W14}"`, 'w14'], [` xmlns:w14="urn:another"`, 'bw14'], ['', 'w14'], [` xmlns:w14="${W14}" w:rsidR="00AA"`, 'w14']]) {
    const xml = book(apply(bare(own), { replies: [{ id, text: 'It is done.' }] }).bytes).get('word/comments.xml');
    for (const [tag] of xml.matchAll(/<w:p\b[^>]*>/g)) { const names = [...tag.matchAll(/([\w:]+)=/g)].map((m) => m[1]); assert.equal(new Set(names).size, names.length, tag); }
    assert.ok(xml.includes(` ${wanted}:paraId="`), own);
    assert.equal(read(apply(bare(own), { replies: [{ id, text: 'It is done.' }] }).bytes).threads.find((t) => t.id === id).replies.at(-1).text, 'It is done.');
  }
});
