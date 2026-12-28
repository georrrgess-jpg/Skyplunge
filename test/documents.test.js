'use strict';
// The door of Documents: what it makes of the files that were dropped, the last five, and how it hands files to the four
// tools. Real little files, real readers, a pretend window. Nothing here asks a model.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { pdf, docx, xlsx } = require('./pretend-docs');
const { understand, alike, stem, sort } = require('../src/main/documents/look');
const install = require('../src/main/parts/documents');

const lease = (rent, months) => ['Lease agreement', 'This agreement is made between the owner of the house and the tenant.', 'The tenant pays ' + rent + ' each month, on the first day of the month.',
  'The lease runs for ' + months + ' months and ends without notice.', 'The tenant keeps the garden in good order and waters it in summer.', 'Repairs to the roof and to the heating are paid by the owner.'].join('\n');
const invoice = (n, total) => 'Invoice\nVendor: Paper Mill ' + n + '\nInvoice number: ' + (100 + n) + '\nDue date: March ' + n + ', 2027\nTotal: $' + total + '.00';
const long = (n) => Array.from({ length: n }, (_, i) => 'On day ' + i + ' the team walked along the river and wrote down what it had seen there before the evening came.').join('\n');

function rig(t, { parts = {}, ...options } = {}) {
  const dir = options.dir || fs.mkdtempSync(path.join(home, 'documents-')), state = { visible: true, focused: false, told: [], given: [], dir };
  const win = Object.assign(new EventEmitter(), { isVisible: () => state.visible, isFocused: () => state.focused, isDestroyed: () => false });
  const give = (tool) => ({ give: (files, more) => state.given.push({ tool, files, ...(more && { more }) }), list: () => state.tables || [] });
  const talk = Object.assign(new EventEmitter(), { use() {} });
  const ctx = {
    app: { getPath: () => dir }, talk,
    home: { page: (name, api) => { assert.equal(name, 'documents'); state.api = api; }, window: () => win, tell: (page, data) => state.told.push(data) },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('#' + Buffer.from(s).toString('base64')), decryptString: (b) => Buffer.from(b.toString().slice(1), 'base64').toString() } },
    parts: { changes: give('changes'), manuscript: give('manuscript'), comments: give('comments'), doctor: give('doctor'), evidence: give('evidence'), paperwork: give('paperwork'), ...parts },
  };
  state.part = install(ctx);
  state.enter = () => { const got = state.api.enter(); state.id = got.id; return got; };
  state.first = state.enter();
  state.call = async (name, data) => state.api[name]({ id: state.id, data });
  state.file = (name, body) => { const f = path.join(dir, name); fs.writeFileSync(f, body); return f; };
  state.look = (...files) => state.call('look', { files });
  state.talk = talk;
  return state;
}

test('Files are sorted out by what is in them, not only by their names', async (t) => {
  const r = rig(t), { file, look } = r;
  const two = await look(file('Contract march.txt', lease('$1,200', 12)), file('from the owner.docx', docx(...lease('$1,350', 24).split('\n'))));
  assert.equal(two.best.tool, 'changes');
  assert.match(two.title, /^Two versions/);
  assert.match(two.text, /percent is the same/);
  assert.deepEqual(two.files.map((f) => f.name), ['Contract march.txt', 'from the owner.docx']);
  assert.ok(!JSON.stringify(two).includes(r.dir), 'only names reach the page');

  const bills = await look(...[1, 2, 3].map((n) => file('scan' + n + '.txt', invoice(n, n * 10))));
  assert.deepEqual([bills.best.tool, bills.best.preset, bills.title], ['evidence', 'invoices', 'Three invoices or receipts']);
  assert.match(bills.text, /vendor, invoice number, due date and total/);
  const both = await look(file('a.txt', invoice(1, 10)), file('b.txt', invoice(2, 90)));
  assert.equal(both.best.tool, 'evidence', 'two invoices of one vendor look alike, but they are two and not two versions');

  const text = await look(file('walks.txt', long(400)));
  assert.deepEqual([text.best.tool, text.title], ['manuscript', 'One long text']);
  assert.match(text.text, /About [\d,]+ words/);

  const form = await look(file('entry.pdf', pdf(['Club registration', 'Name ________________', 'City ________________', 'Email _______________', 'Date ________'])));
  assert.deepEqual([form.best.tool, form.title], ['paperwork', 'A form to fill in']);
  const photo = await look(file('photo.png', 'any picture'));
  assert.equal(photo.best.tool, 'paperwork');
  const sheets = await look(file('Prices v1.csv', 'Item,Price\nTea,3\nCoffee,4\n'), file('Prices v2.csv', 'Item,Price\nTea,3\nCoffee,5\n'));
  assert.deepEqual([sheets.best.tool, sheets.title], ['changes', 'Two versions of one table']);
  const mixed = await look(file('one.txt', 'Hello there'), file('two.txt', 'Something else entirely, about boats and harbors.'));
  assert.ok(['changes', 'evidence'].includes(mixed.best.tool));
  assert.ok(mixed.others.length, 'the other ways stay open');
});

test('What makes two files versions of one another, and names without their version', () => {
  assert.ok(alike(lease('$1,200', 12), lease('$1,350', 24)) > 0.7);
  assert.ok(alike(lease('$1,200', 12), long(12)) < 0.1);
  for (const n of ['Lease v2 (final) 2026-03-01.docx', 'Lease_v1.pdf', 'lease - signed.docx', 'Lease (2).docx', 'Lease draft 3.docx']) assert.equal(stem(n), 'lease', n);
  assert.notEqual(stem('Invoice march.pdf'), stem('Invoice april.pdf'));
  const doc = (name, text, more) => ({ name, text, kind: path.extname(name).slice(1), count: text.split(/\s+/).length, ...more });
  assert.equal(sort(doc('Offer.pdf', 'We are pleased to offer you the role.')), 'offers');
  assert.equal(sort(doc('Sheet.pdf', 'Name', { boxes: true })), 'form');
  assert.equal(understand([doc('a.pptx', 'x'), doc('b.png', '')]), null, 'nothing takes these two together');
  assert.equal(understand([doc('a.pptx', 'hello')]).best.tool, 'evidence');
});

test('A drop needs the page, never the keyboard; what is unreadable or not on this PC says so in plain words', async (t) => {
  const r = rig(t), ok = r.file('ok.txt', long(30));
  assert.ok((await r.look(ok)).title);
  await assert.rejects(r.look(), /Choose a file/);
  await assert.rejects(r.look(r.file('tune.mp3', 'x')), /can’t read “tune.mp3”/);
  await assert.rejects(r.look(r.file('empty.txt', '')), /is empty/);
  await assert.rejects(r.look(path.join(r.dir, 'gone.txt')), /can’t find that file/);
  await assert.rejects(r.look('relative.txt'));
  await assert.rejects(r.look('\\\\server\\share\\a.txt'));
  await assert.rejects(r.look(...Array.from({ length: 61 }, () => ok)), /Up to 60/);
  // The pages of the tools take a drop through the same door, each only what it can read.
  assert.deepEqual(r.api.take({ tool: 'manuscript', files: [ok] }), { page: 'manuscript' });
  assert.deepEqual(r.given, [{ tool: 'manuscript', files: [ok] }]);
  for (const [tool, files] of [['manuscript', [ok, ok]], ['paperwork', [ok]], ['other', [ok]], ['changes', []], ['evidence', ['relative.txt']], ['constructor', [ok]]]) assert.throws(() => r.api.take({ tool, files }), undefined, tool);
  r.visible = false;
  await assert.rejects(r.look(ok), /Open Documents again/);
  r.visible = true;
  await assert.rejects(async () => r.api.look({ id: 'another visit', data: { files: [ok] } }), /Open Documents again/);
});

test('One press hands the files on, once, and only to what was offered', async (t) => {
  const r = rig(t), files = [1, 2].map((n) => r.file('bill ' + n + '.txt', invoice(n, n)));
  const seen = await r.look(...files);
  await assert.rejects(r.call('use', { id: seen.id, tool: 'manuscript' }), /once more/);
  await assert.rejects(r.call('use', { id: 'old', tool: 'evidence' }), /once more/);
  assert.deepEqual(await r.call('use', { id: seen.id, tool: 'evidence' }), { page: 'evidence' });
  assert.deepEqual(r.given, [{ tool: 'evidence', files, more: { preset: { name: 'Invoices', fields: ['Vendor', 'Invoice number', 'Due date', 'Total'] } } }]);
  await assert.rejects(r.call('use', { id: seen.id, tool: 'evidence' }), /once more/);
  const again = await r.look(files[0]);
  await r.call('other');
  await assert.rejects(r.call('use', { id: again.id, tool: again.best.tool }), /once more/);
});

test('A drop on the page of one tool goes to that tool only, and what it can’t read is named', async (t) => {
  const r = rig(t), bill = r.file('bill.txt', invoice(1, 1)), song = r.file('song.mp3', 'x');
  assert.deepEqual(r.api.take({ tool: 'evidence', files: [bill] }), { page: 'evidence' });
  assert.deepEqual(r.given, [{ tool: 'evidence', files: [bill] }]);
  assert.throws(() => r.api.take({ tool: 'evidence', files: [song] }), /song\.mp3.*What works/);
  assert.throws(() => r.api.take({ tool: 'paperwork', files: [bill, bill] }), /One file at a time/);
  assert.throws(() => r.api.take({ tool: 'constructor', files: [bill] }), /once more/);
  r.visible = false;
  assert.throws(() => r.api.take({ tool: 'evidence', files: [bill] }), /once more/);
  assert.equal(r.given.length, 1);
});

test('The last five documents: newest first, each once, still there tomorrow, opened and forgotten with a way back', async (t) => {
  const r = rig(t), files = Array.from({ length: 7 }, (_, i) => r.file('text ' + i + '.txt', long(3)));
  files.forEach((f, i) => r.part.used({ tool: 'manuscript', name: 'text ' + i + '.txt', files: [f] }));
  assert.deepEqual(r.part.list().map((x) => x.name), [6, 5, 4, 3, 2].map((i) => 'text ' + i + '.txt'));
  r.part.used({ tool: 'manuscript', name: 'text 4.txt', files: [files[4]] });
  assert.deepEqual(r.part.list().map((x) => x.name)[0], 'text 4.txt');
  assert.equal(r.part.list().length, 5);
  assert.ok(r.told.at(-1).recent[0].of === 'Review a long text' && !JSON.stringify(r.told.at(-1)).includes(r.dir));
  assert.doesNotMatch(fs.readFileSync(path.join(r.dir, 'documents-private.json'), 'utf8'), /text 4|documents-/, 'encrypted on the disk');

  const next = rig(t, { dir: r.dir });
  assert.deepEqual(next.first.recent.map((x) => x.name), r.part.list().map((x) => x.name));
  const [first, second] = next.first.recent;
  assert.deepEqual(await next.call('again', { id: first.id }), { page: 'manuscript' });
  assert.deepEqual(next.given.at(-1), { tool: 'manuscript', files: [files[4]] });
  fs.rmSync(files[6]);
  await assert.rejects(next.call('again', { id: second.id }), /can’t find “text 6.txt”.*moved, renamed or deleted/);
  await next.call('forget', { id: second.id });
  assert.equal(next.part.list().length, 4);
  await next.call('back');
  assert.equal(next.part.list()[1].name, 'text 6.txt');
  await next.call('clear');
  assert.equal(fs.existsSync(path.join(r.dir, 'documents-private.json')), false, 'an empty list leaves no file behind');
  next.part.used({ tool: 'evidence', name: 'Invoices', ref: 't1' });
  next.tables = [{ id: 't1' }];
  assert.deepEqual(await next.call('again', { id: next.part.list()[0].id }), { page: 'evidence' });
  assert.deepEqual(next.given.at(-1).more, { ref: 't1' });
  next.tables = [];
  await assert.rejects(next.call('again', { id: next.part.list()[0].id }), /was deleted/);
  assert.equal(next.part.list().length, 0);
});

test('Leaving the page or “stop” ends the reading', async (t) => {
  let begun;
  const started = new Promise((done) => { begun = done; });
  const r = rig(t);
  const slow = async (file, fields, { signal }) => {
    begun();
    await new Promise((done) => signal.addEventListener('abort', done, { once: true }));
    signal.throwIfAborted();
  };
  const f = r.file('slow.txt', long(3)), { read } = require('../src/main/documents/look'), gate = new AbortController();
  const work = read([f], { signal: gate.signal, reader: slow });
  await started;
  gate.abort();
  await assert.rejects(work);
  const one = r.look(f);
  r.talk.emit('stopped');
  await assert.rejects(one, /Stopped/);
  const two = r.look(f);
  r.api.leave(r.id);
  await assert.rejects(two, /Stopped/);
});
