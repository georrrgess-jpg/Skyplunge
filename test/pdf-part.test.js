'use strict';
// The part behind "Work on a PDF", without its page: a yes for every document that is signed, a signature that nobody can read on
// the disk and that goes when they say so, passwords, copies that never go over the original, and what is said to him.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { home } = require('./own-home');
const { PDFDocument } = require('pdf-lib/dist/pdf-lib.min.js');
const { save } = require('../src/main/pdf/open');
const { JOBS } = require('../src/main/pdf/jobs');
const made = require('./pdf-made');
const { tools } = require('./pdf-home');

const STROKES = [[[10, 60], [30, 10], [50, 40], [30, 45], [60, 70]], [[70, 50], [90, 40], [110, 60], [150, 30], [220, 45]]];
async function part(t, { yes = () => true, about = {}, letters } = {}) {
  const dir = fs.mkdtempSync(path.join(home, 'pdf-part-')), own = await tools(), pages = {}, asked = [], skills = [], opened = [], state = { target: '', found: [] };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const win = Object.assign(new EventEmitter(), { webContents: new EventEmitter(), isVisible: () => true, isFocused: () => true, isDestroyed: () => false, setContentProtection() {} });
  own.toolkit.inside.found.find = async () => { if (state.found instanceof Error) throw state.found; return { files: state.found }; };
  const ctx = { parts: { ...own, paperwork: { known: () => about } }, app: { getPath: () => dir }, onQuit() {}, toolkit: { letters },
    talk: Object.assign(new EventEmitter(), { use: (s) => skills.push(s), say() {} }),
    agent: { askApproval: async (question, how) => (asked.push({ question, how }), { yes: yes() }) },
    home: { window: () => win, open: (name) => opened.push(name), page: (name, api) => { pages[name] = api; }, tell() {} },
    electron: { dialog: { showSaveDialog: async () => ({ canceled: !state.target, filePath: state.target }), showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
      safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from('#' + Buffer.from(s).toString('base64')), decryptString: (b) => Buffer.from(b.toString().slice(1), 'base64').toString() } } };
  const api = (ctx.parts.pdf = require('../src/main/parts/pdf')(ctx)), id = pages.pdf.enter();
  t.after(() => pages.pdf.leave(id));
  const call = (name, data) => pages.pdf[name]({ id, data }), at = (name) => path.join(dir, name);
  const put = async (name, bytes) => (fs.writeFileSync(at(name), bytes), at(name));
  const bring = (file, wish) => (api.give([file], wish), call('given'));
  const say = async (text) => { const m = skills[0].match(text); return m && { ...(await m.run()), go: await call('given') }; };
  return { api, call, put, at, bring, say, asked, opened, state, dir, about };
}

test('nothing is signed without a yes for this one document, and the next one is asked about again', async (t) => {
  let yes = false;
  const b = await part(t, { yes: () => yes, about: { fullName: 'Rowan Ellery', city: 'Portsend' } }), file = await b.put('lease.pdf', await made.contract()), before = fs.readFileSync(file);
  await b.bring(file);
  await assert.rejects(b.call('sign', { items: [{ kind: 'signature', page: 1, x: 100, y: 100, w: 90, h: 30 }] }), /Draw your signature first/);
  await b.call('keep', { strokes: STROKES });
  const { spots } = await b.call('where'), s = spots[0].seat, items = [{ kind: 'signature', page: spots[0].page, x: s.x, y: s.y, w: s.w, h: s.h }];
  assert.equal((await b.call('sign', { items })).refused, true);
  assert.equal((await b.call('view')).done.length, 0, 'a no leaves it alone');
  yes = true;
  assert.deepEqual((await b.call('sign', { items })).done, ['signed']);
  assert.deepEqual((await b.call('undo')).done, []);
  await b.call('sign', { items });
  assert.equal(b.asked.length, 3);
  assert.ok(b.asked.every((a) => /signature on “lease\.pdf”, page \d/.test(a.question) && a.how.local), 'and the question names the document');
  await assert.rejects(b.call('sign', { items: [{ kind: 'text', page: 1, x: 1, y: 1, w: 9, h: 9, text: 'x', size: 9 }] }), /Put your signature somewhere/);
  assert.deepEqual(fs.readFileSync(file), before);
});

test('the signature lies encrypted on this PC, never leaves in the clear, and goes for good', async (t) => {
  const b = await part(t), kept = b.at('signature-private.json');
  const got = await b.call('keep', { strokes: STROKES }), png = got.src.split(',')[1];
  const disk = fs.readdirSync(b.dir).map((f) => fs.readFileSync(path.join(b.dir, f), 'latin1')).join('\n');
  assert.ok(fs.existsSync(kept) && !disk.includes(png.slice(60, 160)) && !disk.includes('iVBOR'), 'no picture can be read from the file');
  assert.equal(b.api.list().length, 1);
  assert.equal(b.api.list()[0].name, 'Your signature');
  b.api.drop();
  assert.deepEqual(fs.readdirSync(b.dir).filter((f) => /signature/.test(f)), []);
  assert.equal((await b.call('view')).signature.has, false);
  await b.call('keep', { strokes: STROKES });
  await b.call('forget');
  assert.ok(!fs.existsSync(kept));
});

test('a copy never goes over the original, nor over anything else that is there', async (t) => {
  const b = await part(t), file = await b.put('lease.pdf', await made.contract()), before = fs.readFileSync(file);
  await b.bring(file);
  await assert.rejects(b.call('save'), /Nothing was changed yet/);
  await b.call('numbers', { form: 'page n of m', at: 'bottom center' });
  b.state.target = file;
  const { name } = await b.call('save');
  assert.notEqual(name, 'lease.pdf');
  assert.deepEqual(fs.readFileSync(file), before);
  assert.ok(fs.readFileSync(b.at(name)).length > 1000);
  b.state.target = '';
  assert.equal(await b.call('save'), null, 'and no name means no file');
});

test('a file with a password stays shut without it, and the password is nowhere on the page', async (t) => {
  const b = await part(t), doc = await PDFDocument.load(await made.contract());
  doc.lock = { password: 'pear tree', p: -4 };
  const got = await b.bring(await b.put('locked.pdf', await save(doc)), { tool: 'sign' });
  assert.deepEqual([got.locked, got.wrong, got.pages], [true, false, undefined]);
  await assert.rejects(b.call('numbers', { form: 'n' }), /Open a PDF first/);
  assert.equal((await b.call('unlock', { password: 'apple' })).wrong, true);
  const now = await b.call('unlock', { password: 'pear tree' });
  assert.deepEqual([now.open, now.wish.tool], [true, 'sign'], 'what they wanted is not forgotten on the way');
  assert.ok(!JSON.stringify(now).includes('pear'));
  await b.call('numbers', { form: 'n' });
  b.state.target = b.at('locked copy.pdf');
  await b.call('save');
  await assert.rejects(JOBS.about({ bytes: new Uint8Array(fs.readFileSync(b.state.target)), name: 'x' }), (e) => e.code === 'locked');
});

test('papers that prove something are not changed, not even in roundabout ways', async (t) => {
  const b = await part(t);
  await b.bring(await b.put('receipt.pdf', await made.paper([{ rows: [['Hollow Oak Hardware', 72, 80, 16, true], ['Receipt no. 1184', 72, 120], ['Garden hose 24.90', 72, 150], ['Total 24.90', 72, 180], ['Paid by card', 72, 210]] }])));
  assert.ok((await b.call('view')).proof);
  await assert.rejects(b.call('change', { from: '24.90', to: '94.90' }));
  await assert.rejects(b.call('fill', { free: [{ page: 1, x: 200, y: 400, w: 90, h: 14, size: 11, text: 'Total 94.90' }] }));
  await assert.rejects(b.call('stamp', { text: 'PAID 94.90', at: 'top right' }), /proves something/);
  await b.call('keep', { strokes: STROKES });
  await assert.rejects(b.call('sign', { items: [{ kind: 'signature', page: 1, x: 100, y: 300, w: 90, h: 30 }, { kind: 'text', page: 1, x: 100, y: 400, w: 90, h: 12, size: 11, text: 'Total $94.90' }] }), /a place and a date/);
  assert.equal(b.asked.length, 0);
  assert.deepEqual((await b.call('stamp', { text: 'Copy', at: 'top right' })).done, ['stamped']);
});

test('what a paper was when it came counts for every later copy of it', async (t) => {
  const b = await part(t);
  await b.bring(await b.put('paper.pdf', await made.paper([{ rows: [['INVOICE', 72, 80, 20, true], ['Bill to: Rowan Ellery', 72, 126], ['Total due 120.00', 72, 176], ['Thank you', 72, 230]] }])));
  await b.call('erase', { drawn: [{ page: 1, x: 60, y: 60, w: 300, h: 72 }] });
  await assert.rejects(b.call('change', { from: '120.00', to: '920.00' }), /invoice/);
  await assert.rejects(b.call('fill', { free: [{ page: 1, x: 200, y: 400, w: 90, h: 14, size: 11, text: 'Total 920.00' }] }), /invoice/);
  await assert.rejects(b.call('stamp', { text: 'PAID', at: 'top right' }), /proves something/);
});

test('what is said finds the file, opens the page with it and says what comes', async (t) => {
  const b = await part(t, { about: { street: '48 Juniper Lane', city: 'Portsend' } }), file = await b.put('lease.pdf', await made.contract());
  b.state.found = [file];
  let r = await b.say('sign lease.pdf');
  assert.match(r.answer, /Nothing is signed until you say yes/);
  assert.deepEqual([r.go.name, r.go.wish.tool, b.opened[0]], ['lease.pdf', 'sign', undefined], 'the page is open already, and shows it');
  r = await b.say('black out my address and all account numbers in lease.pdf');
  assert.deepEqual(r.go.wish, { tool: 'black', said: 'my address and all account numbers' });
  const { places } = await b.call('find', { said: r.go.wish.said });
  assert.ok(places.some((p) => /Juniper/.test(p.text)));
  const gone = await b.call('erase', { ids: places.map((p) => p.id) });
  assert.equal(gone.erased.places, places.length);
  b.state.found = Object.assign(Error('I find no such file'), { said: true });
  assert.match((await b.say('sign the other lease.pdf')).answer, /I find no such file\. Choose the PDF in my window\./);
  assert.match((await b.say('sign lease.pdf with Ana’s name')).answer, /only put the signature on it that you’ve drawn yourself/);
  assert.equal(await b.say('sign me up for the newsletter'), null);
  assert.match(b.api.workshop(file, 'change Monday to Friday'), /“lease\.pdf” is open in my window/);
  assert.deepEqual((await b.call('given')).wish, { tool: 'change', from: 'Monday', to: 'Friday' });
  assert.match(b.api.sign(file), /Nothing is signed until you say yes/, 'the way in for the right-click menu');
  assert.deepEqual([(await b.call('given')).wish, b.asked.length], [{ tool: 'sign' }, 0]);
});

test('a Word document comes in as a PDF, also with LibreOffice, and goes out as one', async (t) => {
  const { asPdf } = require('../src/main/toolkit/letters'), runs = [];
  const b = await part(t, { letters: (files) => asPdf(files, { run: (exe, args, o, back) => { runs.push(path.basename(exe)); if (/powershell/i.test(exe)) back(null, 'ERR 0 80040154 class not registered'); else { fs.copyFileSync(b.at('lease.pdf'), path.join(args.at(-2), 'lease.pdf')); back(null); } }, app: async () => '/opt/soffice' }) });
  const file = await b.put('lease.pdf', await made.contract());
  await b.bring(file);
  b.state.target = b.at('lease.docx');
  assert.equal((await b.call('word')).name, 'lease.docx');
  assert.equal(fs.readFileSync(b.state.target).subarray(0, 2).toString(), 'PK');
  const got = await b.bring(b.state.target);
  assert.deepEqual([got.name, got.pages.length, runs], ['lease.pdf', 1, ['powershell.exe', 'soffice']]);
});

test('with a real LibreOffice, a PDF that became a Word document becomes a PDF with the same words', { skip: !fs.existsSync('/usr/bin/soffice') && 'no LibreOffice here' }, async (t) => {
  const dir = fs.mkdtempSync(path.join(home, 'pdf-word-')), at = path.join(dir, 'lease one.docx');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { ask } = await require('./pdf-dark').dark(), { bytes } = await JOBS.word({ bytes: new Uint8Array(await made.contract()), name: 'lease' }, { ask, report() {} });
  fs.writeFileSync(at, bytes);
  const [pdf] = await require('../src/main/toolkit/letters').asPdf([at]);
  assert.ok(pdf instanceof Uint8Array, pdf.message);
  const { spots } = await JOBS.spots({ bytes: pdf, name: 'x', from: 'Juniper' });
  assert.ok(spots.length >= 1);
});
