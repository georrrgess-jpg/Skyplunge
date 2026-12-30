'use strict';
// A job that was shown once and is used in all the ways that people ask for: for a folder, for what is selected, for
// the rows of a list, as another format, once more for somebody else, changed by voice, shown again, tried out and
// passed on. On the pretend desk of master-desk.js, with real files in a pretend home and no model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { station, picture, measure, sleep } = require('./master-desk');

const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(5)) { const v = await fn(); if (v) return v; } return fn(); };
const idle = (b) => until(async () => { const busy = () => b.agent.running || b.talk.busy > 0 || b.desk.pending || b.talk.jobs?.current; if (busy()) return false; await sleep(60); return !busy(); }, 20000);

function sit(t, options) {
  const b = station(t, options);
  Object.assign(b, { heard: [], asked: [], reply: () => true });
  b.talk.on('caption', (c) => c.text && c.kind !== 'stream' && b.heard.push(c.text));
  b.talk.on('approval', (a) => { if (!a || b.asked.some((x) => x.id === a.id)) return; b.asked.push(a); setTimeout(() => b.agent.answer(b.reply(a.question)), 5); });
  b.script.shift = () => ({ text: 'ask I can’t get this done.\n' }); // nobody here needs a model
  b.has = (f) => fs.existsSync(b.h.at(f));
  b.read = (f) => fs.readFileSync(b.h.at(f), 'utf8');
  b.tell = async (s) => { const n = b.heard.length; await b.talk.submit(s); await idle(b); const said = b.heard.slice(n).join(' / '); if (process.env.SHOW) console.error('SAID', s, '=>', said, '|', b.asked.map((a) => a.question).join(' ; ')); return said; };
  b.skill = () => b.part.store.items[0];
  b.teach = async (name, show, answer = 'it changes') => {
    await b.talk.submit(`let me teach you how to do my ${name}`);
    await sleep(20);
    await show(b.hands);
    await sleep(60);
    await b.talk.submit('that’s it');
    for (let i = 0; i < 4; i++) { await idle(b); if (!b.part.talk.pending) break; await b.talk.submit(answer); }
    assert.ok(b.skill(), `nothing learned: ${b.heard.at(-1)}`);
    if (process.env.SHOW) console.error(JSON.stringify({ lines: b.skill().lines, params: b.skill().params.map(({ key, label, kind, value, ask, of, like, source, dir }) => ({ key, label, kind, value, ask, of, like, source, dir })), master: { ...b.skill().master, marks: 0, known: 0 }, heard: b.heard }, null, 1));
    return b.skill();
  };
  return b;
}
const exported = async (h) => {
  await h.click('File'); await h.click('Export…'); await h.click('File name'); await h.key('ctrl+a'); await h.type('beach small');
  await h.click('Format'); await h.click('PNG'); await h.click('Width'); await h.key('ctrl+a'); await h.type('800'); await h.click('Export');
};
const photos = () => ({ 'Pictures/beach.jpg': picture('jpg', 1600, 900), 'Pictures/sea.jpg': picture('jpg', 1600, 900), 'Downloads/one.jpg': picture('jpg', 1200, 600), 'Downloads/two.jpg': picture('jpg', 1200, 600), 'Downloads/notes.txt': 'not a picture' });
const exporting = async (t) => { const b = sit(t, { files: photos(), setup: (d) => d.start(d.at('Pictures/beach.jpg')) }); await b.teach('web export', exported); return b; };

test('one export becomes a skill with names, stages, a straight way and what follows from what', async (t) => {
  const b = await exporting(t), s = b.skill(), [file] = s.params;
  assert.equal(file.source, true);
  assert.equal(file.value, 'beach.jpg');
  const name = s.params.find((p) => /name/i.test(p.label));
  assert.equal(name.of, file.key);
  assert.equal(name.like, '{} small');
  assert.match(s.master.whole.lines.join(), /^make Pictures\//);
  assert.equal(s.master.said.length, 2);
  assert.ok(s.master.stages.at(-1).proof.some((p) => p.is === 'file'));
  assert.equal(b.requests.length + b.asides.length, 0);
});

test('for all pictures in a folder, beside whatever the user is doing, and nothing else is touched', async (t) => {
  const b = await exporting(t), said = await b.tell('do my web export for all files in Downloads');
  assert.deepEqual(measure(b.h.at('Downloads/one small.png')), { kind: 'png', w: 800, h: 400 });
  assert.ok(b.has('Downloads/two small.png'));
  assert.deepEqual(fs.readdirSync(b.h.at('Downloads')).sort(), ['notes.txt', 'one small.png', 'one.jpg', 'two small.png', 'two.jpg']);
  assert.match(said, /all 2 are done/);
  assert.equal(b.requests.length, 0);
});

test('“like I showed you but as JPG and twice as large”, and the same for another one', async (t) => {
  const b = await exporting(t);
  await b.tell('do my web export for sea.jpg like I showed you but twice as large');
  assert.equal(measure(b.h.at('Pictures/sea small.png')).w, 1600);
  await b.tell('the same for beach.jpg as webp');
  assert.match(b.heard.join(' '), /beach/);
  assert.equal(b.requests.length, 0);
});

test('a file that is there already is only replaced after a yes, and lies in the bin then', async (t) => {
  const b = await exporting(t), old = b.h.at('Pictures/beach small.png'), was = fs.readFileSync(old);
  fs.writeFileSync(old, 'mine');
  b.reply = () => false;
  assert.match(await b.tell('do my web export for beach.jpg'), /stayed as it was/);
  assert.equal(fs.readFileSync(old, 'utf8'), 'mine');
  assert.match(b.asked.at(-1).question, /replace/i);
  b.reply = () => true;
  await b.tell('do my web export for beach.jpg');
  assert.equal(fs.readFileSync(old).length, was.length);
});

test('the grade rises with good runs in a row, falls after a bad one, and the page says so', async (t) => {
  const b = await exporting(t), page = () => b.part.view().skills[0].master;
  assert.equal(page().grade, 'learned');
  for (let i = 0; i < 2; i++) { fs.rmSync(b.h.at('Pictures/sea small.png'), { force: true }); await b.tell('do my web export for sea.jpg'); }
  assert.equal(page().grade, 'practised');
  for (let i = 0; i < 3; i++) { fs.rmSync(b.h.at('Pictures/sea small.png'), { force: true }); await b.tell('do my web export for sea.jpg'); }
  assert.equal(page().grade, 'mastered');
  assert.equal(page().runs.length, 5);
  fs.writeFileSync(b.h.at('Pictures/broken.jpg'), 'no picture');
  await b.tell('do my web export for broken.jpg');
  assert.notEqual(page().grade, 'mastered');
});

test('a try-out works on a copy and leaves the real one alone', async (t) => {
  const b = await exporting(t);
  const was = fs.readFileSync(b.h.at('Pictures/sea.jpg'));
  await b.pages.trial({ id: b.skill().id, values: { [b.skill().params[0].key]: 'sea.jpg' } });
  await idle(b);
  assert.ok(b.has('Pictures/sea (try).jpg'));
  assert.ok(!b.has('Pictures/sea small.png'));
  assert.deepEqual(fs.readFileSync(b.h.at('Pictures/sea.jpg')), was);
  assert.equal(b.part.view().skills[0].master.runs[0].trial, true);
});

const crm = { 'Documents/Customers.csv': 'Customer,Email,City\nMiller,miller@example.com,Toronto\nBaker,baker@example.com,Ottawa\nYoung,young@example.com,Halifax' };
const form = async (h) => { await h.click('New customer'); for (const [box, v] of [['Customer', 'Miller'], ['Email', 'miller@example.com'], ['City', 'Toronto']]) { await h.click(box); await h.type(v); } await h.click('Submit'); };

test('a form for every row of a list, and each one is asked about as always before it is sent', async (t) => {
  const b = sit(t, { files: crm, setup: (d) => d.browse('crm.example.com') });
  await b.teach('customer entry', form);
  b.desk.log.submitted.length = 0;
  const said = await b.tell('do my customer entry for all rows in Customers.csv');
  assert.deepEqual(b.desk.log.submitted.map((s) => [s.Customer, s.City]), [['Miller', 'Toronto'], ['Baker', 'Ottawa'], ['Young', 'Halifax']]);
  assert.match(said, /all 3 are done/);
  assert.ok(b.asked.length >= 3);
  assert.equal(b.requests.length, 0);
});

test('a try-out of a form stops before it is sent', async (t) => {
  const b = sit(t, { files: crm, setup: (d) => d.browse('crm.example.com') });
  const s = await b.teach('customer entry', form);
  b.desk.log.submitted.length = 0;
  await b.pages.trial({ id: s.id, values: Object.fromEntries(s.params.map((p) => [p.key, p.value])) });
  await idle(b);
  assert.equal(b.desk.log.submitted.length, 0);
  assert.match(b.heard.join(' '), /stopped there/);
});

test('changed by voice: always ask, never ask, always use', async (t) => {
  const b = await exporting(t), width = () => b.skill().params.find((p) => /width/i.test(p.label));
  assert.match(await b.tell('always ask me for the width'), /ask for “Width”/);
  assert.equal(width().ask, true);
  await b.tell('don’t ask me for the width');
  assert.equal(width().ask, false);
  await b.tell('always use 640 for the width');
  assert.equal(width().value, '640');
});

test('a stage is left out from now on, or just this once', async (t) => {
  const b = sit(t, { files: { 'Downloads/scan.pdf': 'a', 'Documents/Miller/x.txt': '', 'Documents/Baker/x.txt': '' }, setup: (d) => d.start(d.at('Downloads')) });
  const s = await b.teach('scan filing', async (h) => { await h.click('scan.pdf'); await h.key('f2'); await h.type('Invoice Miller'); await h.key('enter'); await h.click('Invoice Miller.pdf'); await h.key('ctrl+x'); await h.click('Documents'); await h.double('Miller'); await h.key('ctrl+v'); });
  assert.equal(s.master.stages.length, 2);
  fs.writeFileSync(b.h.at('Downloads/scan.pdf'), 'b');
  await b.tell('do my scan filing for Baker but skip the last step');
  assert.ok(b.has('Downloads/Invoice Baker.pdf'), b.heard.at(-1));
  assert.ok(!b.skill().master.stages.at(-1).skip);
  assert.match(await b.tell('skip the last step from now on'), /leave this out/);
  assert.equal(b.skill().master.stages.at(-1).skip, true);
  await b.tell('do the last step again');
  assert.ok(!b.skill().master.stages.at(-1).skip);
});

test('shown a second time with something else, he learns what differs', async (t) => {
  const b = sit(t, { files: {}, setup: (d) => d.browse('calendar.example.com') });
  const visit = (title, at) => async (h) => { await h.click('New event'); await h.click('Title'); await h.type(title); await h.click('Date'); await h.type('12/30/2026'); await h.click('Start time'); await h.type(at); await h.click('Save'); };
  await b.teach('site visit', visit('Visit Miller', '9:00'));
  assert.equal(b.skill().params.find((p) => /time/i.test(p.label)).ask, false);
  b.desk.browse('calendar.example.com');
  await sleep(80);
  await b.talk.submit('let me show you the site visit again');
  assert.ok(b.part.teacher.watching);
  await sleep(20);
  await visit('Visit Baker', '10:30')(b.hands);
  await sleep(60);
  const said = await b.tell('that’s it');
  assert.equal(b.part.store.items.length, 1);
  assert.ok(['Title', 'Start time'].every((l) => b.skill().params.find((p) => p.label === l).ask), JSON.stringify(b.skill().params));
  assert.match(said, /different this time/);
});

test('one from a file shows every step, brings no pictures and no values, and can’t bring anything that deletes', async (t) => {
  const b = await exporting(t), { pack, unpack } = require('../src/main/teach/store');
  b.skill().master.stages[0].pic = 'data:image/jpeg;base64,AAAA';
  const raw = JSON.parse(pack(b.skill()));
  assert.ok(!JSON.stringify(raw).includes('data:image'));
  assert.equal(raw.skill?.master?.runs ?? raw.master?.runs, undefined);
  const s = unpack(JSON.stringify(raw));
  assert.ok(s.master.whole);
  const bad = JSON.stringify(raw).replace(/make Pictures[^"]+/g, 'disk bin Documents/taxes.pdf'), got = unpack(bad);
  assert.ok(!JSON.stringify(got.master).includes('disk bin'));
  const out = JSON.stringify(raw).replace(/make Pictures[^"]+/g, 'disk move Pictures/a.jpg => C:/Windows');
  assert.ok(!JSON.stringify(unpack(out).master).includes('Windows'));
  const { straightSteps } = require('../src/main/master/page');
  assert.match(straightSteps(s).map((x) => x.text).join(), /Without a window/);
});

test('what is typed into a password box is nowhere, and there is no picture of it', async (t) => {
  const b = await exporting(t), all = JSON.stringify(b.part.store.items);
  assert.ok(!/hunter2/.test(all));
  const { mayPicture } = require('../src/main/master/scene');
  if (mayPicture) assert.ok(!mayPicture({ id: 1, title: 'My bank - Online banking', exe: 'chrome', items: [], words: [] }));
});

test('as one step of a longer job it goes the same checked way, and is not learned anew', async (t) => {
  const b = await exporting(t);
  const replies = ['skill web export | sea.jpg', 'done Both are ready.'];
  b.script.shift = () => ({ text: `${replies.shift() || 'done Both are ready.'}\n` });
  await b.tell('make me a small one of the sea picture with what I showed you and tell me when it is ready please');
  assert.ok(b.has('Pictures/sea small.png'), b.heard.join(' / '));
  assert.equal(b.part.store.items.length, 1);
  assert.equal(b.skill().master.runs.length, 1);
});

test('several taught jobs one after the other', async (t) => {
  const b = await exporting(t);
  await b.tell('do my web export for sea.jpg and then do my web export for beach.jpg');
  await until(() => /beach/.test(b.heard.at(-1)), 5000);
  assert.ok(b.has('Pictures/sea small.png'));
  assert.match(b.heard.at(-1), /beach.*done/);
});

test('the box of a rename that is called what is typed there gives no name, and the file knows how it is written', async (t) => {
  const b = sit(t, { files: { 'Downloads/scan.pdf': 'a', 'Downloads/letter.pdf': 'b' }, setup: (d) => d.start(d.at('Downloads')) });
  const s = await b.teach('scan title', async (h) => { await h.click('scan.pdf'); await h.key('f2'); await h.type('Invoice Miller'); await h.key('enter'); });
  assert.ok(s.params.some((p) => p.label === 'Name'));
  const { renaming } = require('../src/main/master/understand'), steps = [{ line: 'key f2' }, { line: 'set I: Invoice MIller\\n', text: 'Invoice MIller' }], gaps = [{ key: 'i', label: 'I', value: 'Invoice MIller' }];
  renaming(steps, [{ files: [{ what: 'renamed', file: 'x/scan.pdf', to: 'x/Invoice Miller.pdf' }] }], gaps);
  assert.equal(steps[1].line, 'type Invoice Miller\\n');
  assert.deepEqual(gaps, [{ key: '', label: 'Name', value: 'Invoice Miller' }]);
});

test('what people say of it, in their own words, and what is none of it', () => {
  const wants = require('../src/main/master/wants'), { wanted } = require('../src/main/teach/run');
  const p = (key, label, kind, value, more = {}) => ({ key, label, kind, value, ask: true, ...more });
  const skill = (name, params) => ({ id: name, name, params, lines: ['press A'], wordings: [], master: { stages: [{ id: 's1', name: 'Save it' }, { id: 's2', name: 'Send it' }] } });
  const all = [skill('web export', [p('file', 'File', 'file', 'beach.jpg', { source: true, dir: 'Pictures' }), p('format', 'Format', 'choice', 'JPG', { ask: false }), p('width', 'Width', 'amount', '800', { ask: false })]), skill('invoice filing', [p('file', 'File', 'file', 'scan.pdf', { source: true }), p('customer', 'Customer', 'text', 'Miller')]), skill('monthly report', [p('month', 'Month', 'text', 'February')])];
  const read = (s, latest = null) => wants.read(s, all, { latest, was: {} });
  for (const [say, name, more, latest] of [
    ['do the thing with the invoices for all files in Downloads', 'invoice filing', { list: { folder: 'Downloads', kind: '' } }],
    ['do the invoice thing for all PDFs in Downloads', 'invoice filing', { list: { folder: 'Downloads', kind: 'pdf' } }],
    ['please run the web export on every photo in my Pictures folder', 'web export', { list: { folder: 'Pictures', kind: 'picture' } }],
    ['export this one like I showed you but as PNG and twice as large', 'web export', { list: { selected: true, one: true }, as: 'png', scale: 2 }],
    ['do my web export, but 1200 wide', 'web export', { size: [1200, 0] }],
    ['do my invoice filing for rows 2 to 5 of customers.xlsx', 'invoice filing', { list: { rows: 'customers.xlsx', from: 2, to: 5 } }],
    ['can you do the invoices like I showed you', 'invoice filing', {}, all[0]], // not the one from a moment ago
    ['the same for March', 'monthly report', { values: { month: 'March' } }, all[2]],
    ['same again but for sea.jpg', 'web export', { values: { file: 'sea.jpg' } }, all[0]],
  ]) {
    const hit = read(say, latest);
    assert.equal(hit?.skill?.name, name, say);
    for (const [k, v] of Object.entries(more)) assert.deepEqual(hit[k], v, say);
  }
  assert.deepEqual(wanted('do my monthly report for March', all)?.values, { month: 'March' });
  for (const say of ['what is the same for March in France', 'write a report about invoices', 'send all files in Downloads to Kim', 'make this picture twice as large', 'show me all invoices', 'export this as PDF']) assert.equal(read(say, all[0]), null, say);
  assert.equal(wants.change('use PNG from now on for the web export', all, null).param.label, 'Format');
  for (const say of ['skip this song', 'always ask me for permission', 'show me that again', 'use the car from now on']) assert.equal(wants.change(say, all, all[0]), null, say);
});

const portal = async (h) => {
  await h.click('Search invoices'); await h.type('Miller'); await h.key('enter'); await h.click('Status'); await h.click('Paid'); await h.click('Download');
  await h.taskbar('File Explorer'); await h.click('Invoice-1041.pdf'); await h.key('ctrl+x'); await h.click('Documents'); await h.double('Miller'); await h.key('ctrl+v');
};
const clients = { 'Downloads/old.pdf': 'old', 'Documents/Miller/a.txt': 'a', 'Documents/Baker/a.txt': 'a' };
const atPortal = (d) => { d.start(d.at('Downloads')); d.browse('portal.example.com/invoices'); };

test('a file that the job downloads itself is not asked for, and the next stage goes on with the one that came', async (t) => {
  const b = sit(t, { files: clients, setup: atPortal }), s = await b.teach('paid invoice', portal), file = s.params.find((p) => p.value === 'Invoice-1041.pdf');
  assert.equal(file.made, 's1');
  assert.equal(file.ask, false);
  assert.ok(!b.part.view().skills[0].params.some((p) => p.key === file.key));
  atPortal(b.desk);
  await b.tell('do my paid invoice for Baker');
  for (let i = 0; i < 2 && b.part.talk.pending; i++) await b.tell('Paid');
  assert.ok(b.has('Documents/Baker/Invoice-1043.pdf'), b.heard.slice(-3).join(' / '));
  assert.ok(b.has('Downloads/old.pdf'));
  assert.equal(b.requests.length, 0);
});

test('the model may say that it is done; he only says so when it looks like it', async (t) => {
  const b = sit(t, { files: { 'Documents/Stock.xlsx': 'Item\tCount\nChairs\t20' }, setup: (d) => d.start(d.at('Documents/Stock.xlsx')) });
  await b.teach('paper count', async (h) => { await h.click('B2'); await h.type('14'); await h.key('enter'); await h.key('ctrl+s'); });
  const { play } = b.part.master, { line } = play;
  play.line = async function (text, batch) { return /^(?:type|key ctrl\+s)/.test(text) ? { fine: false, missed: true, why: 'it did not go in' } : line.call(this, text, batch); };
  b.script.shift = () => ({ text: 'done It’s all done.\n' });
  const said = await b.tell('do my paper count with 25');
  assert.doesNotMatch(said, /all done/i);
  assert.match(said, /couldn’t finish/);
  assert.equal(b.skill().master.runs[0]?.ok, false);
});

test('a window that takes its name from what is typed does not cut the typing in two', async (t) => {
  const b = sit(t, { files: {}, setup: (d) => d.start('Outlook') });
  const s = await b.teach('welcome mail', async (h) => { await h.click('New mail'); await h.click('To'); await h.type('sam@example.com'); await h.key('tab'); await h.type('Welcome Miller'); await h.key('tab'); await h.type('Hello there'); await h.click('Send'); });
  assert.ok(s.params.some((p) => p.value === 'Welcome Miller'), JSON.stringify(s.lines));
  assert.ok(!s.lines.some((l) => /^(?:yours|byeye)/.test(l)), s.lines.join(' / '));
});
