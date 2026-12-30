'use strict';
// Templates as they are used: a mark that is typed, the card that asks for the rest, the page, a Word file, the offer after the third
// time. The field, the keys and the windows are those of write-rig.js; the rest is the real thing.
const { pc, wait, until } = require('./write-rig');
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { Clip } = require('../src/main/clip');

function rig(t, o = {}) {
  const r = pc(t, { text: '', ...o }), { ctx } = r;
  const dir = path.join(r.dir, 'Bob', 'Templates');
  r.dir2 = dir;
  // The clipboard as Clip has it: words that are put there, pasted, and given back.
  let secret = !!o.secret;
  r.board = o.copied || '';
  ctx.clip = { clipboard: { readText: async () => r.board }, isSecret: async () => secret, async put({ text }) { r.clip = { text }; }, pasted() {}, giveBack() { r.gaveBack = true; }, async leave(text) { r.board = text; } };
  ctx.agent.front = () => ctx.input.raw.frontWindow();
  r.hits = new EventEmitter();
  ctx.templates = { soon: 1, settle: 1, make: () => Object.assign(r.worker = new EventEmitter(), { postMessage: (m) => { r.told = m; } }) };
  ctx.proof = { soon: 1, make: o.make };
  Object.assign(ctx.parts, o.parts);
  r.values.marks = true;
  ctx.electron.shell.openExternal = async (u) => r.opened.push(u);
  ctx.electron.dialog = { showOpenDialog: async () => ({ canceled: !r.files, filePaths: r.files || [] }) };
  ctx.parts.templates = require('../src/main/parts/templates')(ctx);
  r.parts = ctx.parts.templates;
  r.save = (x) => { const s = r.parts.inside.store; s.save({ kind: 'text', mark: '', ...x }); };
  /** They type the mark: the keys go into the program, and the worker says so. */
  r.mark = (m) => { r.type(m); r.worker.emit('message', { hit: m, after: '', hwnd: 77 }); };
  return r;
}
const OFFER = 'Hi ‹receiver: person›,\n\nwe offer it for ‹price: amount, as $1,250.00› until ‹until: date, in two weeks, as October 13, 2026›.\n\nTom';

test('a mark without gaps is replaced at once, and never in a password box or a program where marks are off', async (t) => {
  const r = rig(t, { exe: 'slack.exe', title: 'general - Slack', name: 'Message to general', type: 50004 });
  r.save({ name: 'Address', mark: ';adr', text: '12 Oak Street, 04711 Springfield' });
  r.parts.inside.view();
  r.visit('templates')('view');
  await until(() => r.told, 'the marks');
  r.mark(';adr');
  await until(() => r.text === '12 Oak Street, 04711 Springfield', 'the text');
  assert.equal(r.parts.inside.view().items[0].used, 1);
  r.text = '';
  r.caret = 0;
  r.password = true;
  r.mark(';adr');
  await wait(60);
  assert.equal(r.text, ';adr');
  r.password = false;
  await r.visit('templates')('prefs', { blocked: ['Slack.exe'] });
  r.text = ''; r.caret = 0;
  r.mark(';adr');
  await wait(60);
  assert.equal(r.text, ';adr');
});

test('the card asks for what isn’t known, says what is wrong, and gives the keyboard back', async (t) => {
  const r = rig(t, { outline: [{ name: 'To', value: 'Paula Winter <paula@example.com>', type: 50004, x: 100, y: 40, w: 300, h: 20 }] });
  r.save({ name: 'Offer', mark: ';offer', kind: 'mail', text: OFFER });
  r.visit('templates')('view');
  await until(() => r.told);
  r.mark(';offer');
  const card = await until(() => r.card()?.kind === 'gaps' && r.card(), 'the card');
  assert.deepEqual(card.gaps.map((g) => g.name), ['receiver', 'price', 'until']);
  assert.equal(card.gaps[0].value, 'Paula Winter');
  assert.equal(card.gaps[0].from, 'who gets it');
  assert.match(card.gaps[2].value, /\d{4}$/);
  assert.equal(r.text, ';offer', 'nothing is touched before they say so');
  r.press('done', { receiver: 'Paula', price: 'a lot', until: 'October 20, 2026' });
  await until(() => r.card()?.wrong, 'the wrong amount');
  assert.match(r.card().wrong.price, /no number/);
  r.press('done', { receiver: 'Paula', price: '980', until: 'October 20, 2026' });
  await until(() => /Tom$/.test(r.text), 'the text');
  assert.equal(r.text, 'Hi Paula,\n\nwe offer it for $980.00 until October 20, 2026.\n\nTom');
  assert.equal(r.card(), null);
  assert.equal(r.parts.watching(), false);
});

test('leaving the card changes nothing', async (t) => {
  const r = rig(t);
  r.save({ name: 'Offer', mark: ';offer', kind: 'mail', text: OFFER });
  r.visit('templates')('view');
  await until(() => r.told);
  r.mark(';offer');
  await until(() => r.card()?.kind === 'gaps');
  r.press('cancel');
  await wait(50);
  assert.equal(r.text, ';offer');
});

test('an open gap glows, and sending with it is held back with a question', async (t) => {
  const r = rig(t);
  r.ctx.parts.proof = require('../src/main/parts/proof')(r.ctx);
  r.save({ name: 'Offer', mark: ';offer', kind: 'mail', text: OFFER });
  r.visit('templates')('view');
  await until(() => r.told);
  r.mark(';offer');
  await until(() => r.card()?.kind === 'gaps');
  r.press('done', { receiver: 'Paula', price: '', until: 'October 20, 2026' });
  await until(() => /‹price›/.test(r.text), 'the text with its gap');
  assert.equal(r.parts.watching(), true);
  await until(() => r.lines().some((m) => m.kind === 'gap'), 'the glow');
  const hold = await until(() => r.bound.get('Control+Enter'), 'the held keys');
  hold();
  const card = await until(() => r.card()?.kind === 'hold' && r.card(), 'the question');
  assert.equal(card.title, 'One gap is still open');
  assert.equal(card.question, true);
  r.press('back');
  await wait(1200);
  assert.ok(!r.combos.includes('ctrl+enter'), 'nothing goes by itself');
  // Filled by hand: the keys are free again.
  r.selected = [r.text.indexOf('‹price›'), r.text.indexOf('‹price›') + 7];
  r.type('$980.00');
  await until(() => !r.bound.has('Control+Enter'), 'free keys');
});

test('“the offer mail for Miller” knows who that is, and opens a mail when no text field is in front', async (t) => {
  const r = rig(t, { type: 50020, parts: { names: { names: () => ['Paula Miller', 'Tom Hill'] } } });
  r.save({ name: 'Offer', mark: ';offer', kind: 'mail', subject: 'Offer for ‹receiver›', text: 'Hi ‹receiver: person›,\nhere it is.' });
  assert.ok(r.ask('the offer mail for Miller'));
  const url = await until(() => r.opened.find((x) => /^mailto:/.test(x)), 'the mail');
  assert.match(decodeURIComponent(url), /subject=Offer for Paula Miller&body=Hi Paula Miller,\r\nhere it is\./);
  assert.match(r.said.at(-1), /Nothing is sent/);
  assert.equal(r.ask('the weather for Miller'), undefined);
});

test('“make this a template” lines the text up with earlier ones and shows the gaps', async (t) => {
  const { FAMILIES, family } = require('./templates-bench'), all = family(FAMILIES[0][0]);
  const files = all.slice(1).map((x, i) => ({ path: `C:\\d\\offer${i}.docx`, name: `offer${i}.docx`, mtime: +new Date(2026, 5, i + 1), text: '', whole: x.text }));
  const library = { search: async () => files, words: async (p) => ({ passages: [{ text: files.find((f) => f.path === p).whole }] }) };
  const r = rig(t, { parts: { library: { library } } });
  r.ctx.parts.text = { inside: { selected: { take: async () => ({ text: all[0].text }) } } };
  const page = r.visit('templates');
  r.ask('Make this a template called Garden offer');
  const d = await until(async () => { const v = await page('view'); return v.draft && !v.draft.waits && v.draft; }, 'the draft');
  assert.equal(d.name, 'Garden offer');
  assert.equal(d.mark, ';gardenoffer');
  assert.equal(d.kind, 'mail');
  assert.equal(d.found.length, 4);
  assert.deepEqual(d.gaps.map((g) => g.kind), ['person', 'text', 'text', 'amount', 'date']);
  const v = await page('save', { ...d, gaps: d.gaps.map((g, i) => (i === 1 ? { from: g.from, to: g.to, words: 'the garden house' } : i === 2 ? { ...g, name: 'company' } : g)) });
  assert.equal(v.items.length, 1);
  const file = fs.readFileSync(path.join(r.dir2, 'Garden offer.template.txt'), 'utf8');
  assert.match(file, /^Name: Garden offer\nMark: ;gardenoffer\nKind: mail\nSubject: Offer\n---\nHi ‹receiver: person›,/);
  assert.match(file, /interest in the garden house\. We are glad to offer it to ‹company› for ‹\w+: amount, as \$1,250\.00›/);
  assert.throws(() => page('save', { name: 'Other', mark: ';gardenoffer', kind: 'text', text: 'x', gaps: [] }), /is the mark of another/);
  await page('drop', { id: v.saved });
  assert.equal(fs.existsSync(path.join(r.dir2, 'Garden offer.template.txt')), false);
  assert.equal((await page('restore')).items.length, 1);
});

test('the same text for the third time brings an offer, and nothing of the text is on the disk', async (t) => {
  const { FAMILIES, family } = require('./templates-bench'), all = family(FAMILIES[1][0]);
  const r = rig(t);
  r.values.proof = true;
  const id = r.pages.templates.enter(), page = (what, data) => r.pages.templates[what]({ id, data });
  // It is asked with the first template, and nothing is read for it before they have said yes.
  assert.equal(r.parts.often(), false);
  assert.equal(page('save', { name: 'First', mark: '', kind: 'text', text: 'x', gaps: [] }).offer, true);
  assert.equal(page('prefs', { notice: false }).offer, false);
  assert.equal(page('save', { name: 'Second', mark: '', kind: 'text', text: 'x', gaps: [] }).offer, false, 'asked once');
  await page('prefs', { notice: true, blocked: ['Slack.exe'] });
  assert.deepEqual([r.parts.often('outlook'), r.parts.often('slack'), r.parts.watching('slack')], [true, false, false]);
  r.pages.templates.leave(id);
  for (const [i, x] of all.slice(0, 3).entries()) { r.parts.wrote(x.text, { id: `m${i}` }); r.parts.wrote(x.text, { id: `m${i}` }); assert.equal(!!r.parts.inside.offer?.kind, i === 2, `after ${i + 1}`); }
  await until(() => r.card()?.kind === 'offer');
  const kept = fs.readFileSync(path.join(r.dir, 'templates.json'), 'utf8');
  assert.ok(!/invoice|forgotten|pay/i.test(kept));
  r.press('go');
  await until(() => r.opened.includes('templates'), 'the page');
  r.parts.wrote(all[3].text, { id: 'm9' });
  assert.equal(r.card(), null, 'once is enough');
});

test('imports what can be read, says what it left out, and runs nothing', async (t) => {
  const r = rig(t), f = path.join(r.dir, 'base.yml');
  fs.writeFileSync(f, 'matches:\n  - trigger: ":hi"\n    replace: "Hello [[name]]"\n  - trigger: ":ip"\n    replace: "{{o}}"\n    vars:\n      - name: o\n        type: shell\n        params:\n          cmd: "echo 1"\n');
  r.files = [f];
  const got = await r.visit('templates')('import');
  assert.equal(got.made, 1);
  assert.match(got.skipped[0].why, /never run/);
  assert.match(fs.readFileSync(path.join(r.dir2, fs.readdirSync(r.dir2)[0]), 'utf8'), /Mark: :hi\n[\s\S]*Hello ‹name›/);
});

test('a Word file is filled with its layout kept, opened, and held back from printing while a gap is open', async (t) => {
  const { make } = require('../src/main/rules/pages');
  const doc = (body) => make({ '[Content_Types].xml': '<Types/>', 'word/document.xml': `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`, 'word/styles.xml': '<w:styles/>' });
  const r = rig(t, { exe: 'explorer.exe', title: 'Files', type: 50020 }), src = path.join(r.dir, 'Offer.docx');
  fs.writeFileSync(src, doc('<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Offer for </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Mill</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>er Ltd</w:t></w:r></w:p><w:p><w:r><w:t>Price: $1,250.00</w:t></w:r></w:p>'));
  r.files = [src];
  const page = r.visit('templates');
  await page('pick');
  const d = await until(async () => { const v = await page('view'); return v.draft && !v.draft.waits && v.draft; });
  assert.equal(d.kind, 'word');
  assert.deepEqual(d.gaps.map((g) => [g.name, g.kind]), [['price', 'amount']]);
  const at = d.text.indexOf('Miller Ltd');
  await page('save', { ...d, mark: '', gaps: [{ from: at, to: at + 10, name: 'company', kind: 'text' }, ...d.gaps] });
  assert.ok(r.ask('insert the offer template for Brook & Sons'));
  await until(() => r.card()?.kind === 'gaps', 'the card');
  assert.equal(r.card().gaps[0].value, 'Brook & Sons');
  r.press('done', { company: 'Brook & Sons', price: '' });
  const made = await until(() => r.opened.find((x) => /Brook/.test(x)), 'the file');
  assert.equal(path.basename(made), 'Offer Brook & Sons.docx');
  const xml = require('../src/main/rules/pages').book(fs.readFileSync(made)).get('word/document.xml');
  assert.match(xml, /<w:jc w:val="center"\/>/);
  assert.match(xml, /<w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">Brook &amp; Sons<\/w:t>/);
  assert.match(xml, /Price: ‹price›/);
  assert.equal(r.parts.openBook(), null);
  r.title = 'Offer Brook & Sons.docx - Word';
  assert.equal(r.parts.openBook().gaps, 1);
});

test('several copies, a changed name and a file that somebody drops into the folder', async (t) => {
  const r = rig(t), page = r.visit('templates');
  await page('save', { name: 'Thanks', mark: ';ty', kind: 'text', text: 'Thank you', gaps: [] });
  await page('save', { name: 'Thanks', mark: ';ty2', kind: 'text', text: 'Thank you too', gaps: [] });
  let v = await page('view');
  assert.equal(v.items.length, 2);
  v = await page('save', { id: v.items.find((x) => x.mark === ';ty').id, name: 'Thank you: all/most', mark: ';ty', kind: 'text', text: 'Thanks', gaps: [] });
  assert.equal(v.items.length, 2);
  assert.ok(fs.existsSync(path.join(r.dir2, 'Thank you all most.template.txt')));
  fs.writeFileSync(path.join(r.dir2, 'Shared.template.txt'), 'Name: Shared one\nMark: ;sh\nKind: excel\nFile: ..\\..\\secret.xlsx\n---\n');
  v = await page('view');
  assert.equal(v.items.find((x) => x.name === 'Shared one').missing, true, 'a shared file can’t point elsewhere');
});

test('what the model picks goes nowhere before they have seen all of it, gaps or not', async (t) => {
  const r = rig(t, { exe: 'slack.exe', title: 'general - Slack', name: 'Message to general', type: 50004 }), { ops } = require('../src/main/packs/templates');
  r.save({ name: 'Bank details', mark: '', text: 'My account is with Harbor Bank, 0042.' });
  const notes = [], ask = () => ops.template.run(null, ops.template.parse('Bank details'), { batch: { notes } });
  let did = ask();
  let card = await until(() => r.card()?.kind === 'offer' && r.card(), 'the card');
  assert.deepEqual([card.title, card.words, card.yes], ['Put “Bank details” into Slack?', 'My account is with Harbor Bank, 0042.', 'Insert']);
  assert.equal(r.text, '');
  r.press('close');
  await did;
  assert.equal(r.text, '');
  assert.match(notes.pop(), /not in/);
  did = ask();
  await until(() => r.card()?.kind === 'offer', 'the card');
  r.press('go');
  await did;
  assert.equal(r.text, 'My account is with Harbor Bank, 0042.');
  // Their own words need no second question.
  r.text = ''; r.caret = 0;
  assert.ok(r.ask('insert the bank details template'));
  await until(() => r.text, 'the text');
  assert.equal(r.card(), null);
});

test('a program on the list is not read for templates either', async (t) => {
  const r = rig(t, { exe: 'slack.exe', title: 'general - Slack', name: 'Message to general', type: 50004 });
  r.save({ name: 'A', mark: ';adr', text: 'x y z' });
  await r.visit('templates')('prefs', { blocked: ['slack.exe', 'cmd'], notice: true });
  r.ctx.proof.deps = { manual: true, now: () => r.clock, landed: 1 };
  r.ctx.parts.proof = require('../src/main/parts/proof')(r.ctx);
  await until(() => r.ctx.parts.proof.inside.reader, 'the reader');
  const look = async () => { const { reader } = r.ctx.parts.proof.inside; await reader.tick(); r.type('This is a private note about the results of last week and what to do now. '); await reader.tick(); r.clock += 1300; await reader.tick(); await wait(10); return r.reads; };
  assert.equal(await look(), 0);
  await r.visit('templates')('prefs', { blocked: ['cmd'] });
  assert.ok((await look()) > 0, 'elsewhere it is');
});

test('the search box finds one and puts it into the program that was in front; the model only names it and its gaps', async (t) => {
  const { seek } = require('../src/main/seek');
  const r = rig(t, { exe: 'slack.exe', title: 'general - Slack', name: 'Message to general', type: 50004 });
  r.save({ name: 'Address', mark: ';adr', text: '12 Oak Street' });
  r.save({ name: 'Offer', mark: ';offer', kind: 'mail', text: 'Hi ‹receiver: person›, ‹price: amount›.' });
  const [found] = await seek('addr', { ask: async () => null, pages: ['templates'], templates: () => r.parts.list() });
  assert.deepEqual([found.name, found.items[0].text, found.items[0].note, found.items[0].call.slice(0, 2)], ['Templates', 'Address', ';adr', ['start', 'template']]);
  await r.parts.pick(found.items[0].call[2]);
  assert.equal(r.text, '12 Oak Street');
  const pack = require('../src/main/packs/templates');
  assert.ok(pack.when.test('send Miller our usual offer, 980 dollars this time'));
  assert.ok(!pack.when.test('is this offer any good?'));
  const notes = [];
  await pack.ops.template.run(null, pack.ops.template.parse(''), { batch: { notes } });
  assert.equal(notes.pop(), '- Address\n- Offer: receiver, price', 'no text of theirs');
  r.text = '';
  r.caret = 0;
  const did = pack.ops.template.run(null, pack.ops.template.parse('offer | price = 980 dollars | Receiver = Paula Miller | colour = red'), { batch: { notes } });
  const card = await until(() => r.card()?.kind === 'gaps' && r.card(), 'the card');
  assert.deepEqual(card.gaps.map((g) => [g.value, g.from]), [['Paula Miller', 'what you said'], ['980 dollars', 'what you said']]);
  assert.equal(r.text, '');
  r.press('done', { receiver: 'Paula Miller', price: '980' });
  await did;
  assert.match(r.text, /^Hi Paula Miller, /);
  assert.match(notes[0], /It is in/);
});

/** The field as uia.behind() reads it. @param hides so many spaces at the end are not told of */
function field(r, { hides = 0 } = {}) {
  r.ctx.uia.behind = async (n) => { let t = r.text.slice(Math.max(0, r.caret - n), r.caret); if (hides > 0 && / $/.test(t)) t = t.slice(0, -1); return { text: t }; };
  r.ctx.uia.before = async (s) => r.text.slice(0, r.caret).replace(/\s+/g, '').endsWith(s.replace(/\s+/g, ''));
}
test('the mark goes and nothing of theirs, whatever became of the space behind it', async (t) => {
  const { insert } = require('../src/main/templates/insert');
  for (const [what, before, o] of [['as typed', 'Dear all, adr '], ['the space never arrived', 'Dear all, adr'], ['the program does not tell of it', 'Dear all, adr ', { hides: 1 }]]) {
    const r = rig(t, { text: before });
    field(r, o);
    assert.equal(await insert(r.ctx, '12 Oak Street', { hwnd: 77, mark: 'adr ' }), '', what);
    assert.equal(r.text, 'Dear all, 12 Oak Street', what);
  }
  const r = rig(t, { text: 'Dear all, ;adr ' }); // the mark was seen at its last letter, and they have typed on since
  field(r);
  assert.equal(await insert(r.ctx, '12 Oak Street', { hwnd: 77, mark: ';adr' }), '');
  assert.equal(r.text, 'Dear all, 12 Oak Street ');
});
test('a password on the clipboard is never written over, not even by a short text that has to be pasted', async (t) => {
  const { insert } = require('../src/main/templates/insert');
  const family = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
  for (const [text, typed] of [[`Greetings ${family}`, false], ['Greetings', false], ['', false]]) {
    const r = rig(t, { text: 'x ;hi', secret: true }), type = r.ctx.input.complete;
    r.ctx.input.complete = (h, words) => (words === ';hi' ? type(h, words) : typed);
    field(r);
    assert.equal(await insert(r.ctx, text, { hwnd: 77, mark: ';hi' }), text ? 'clipboard' : '');
    assert.equal(r.clip.text, 'something of theirs');
    assert.equal(r.text, text ? 'x ;hi' : 'x ', 'the mark stands there again');
  }
});
