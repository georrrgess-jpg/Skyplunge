'use strict';
// "Undo that" after "Carry over": one undo for everything of one job, what has been changed since stays and is named, and what
// could not be taken back can be tried again.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { reach } = require('./carry-over/reach');
const { row, wish, workbook } = require('./carry-over/desk');
const { page } = require('./carry-over/page');
const { table } = require('../src/main/rules/sheet');

const HEADS = ['Date', 'Supplier', 'Total'], OLD = [{ date: '2026-02-03' }, 'Willow Garden', 108];
const three = (target) => ['Harbour Print', 'Blue Lamp', 'Fern Stationery'].map((Supplier, i) => row(target, { Date: `2026-03-1${i}`, Supplier, Total: `${i + 1}0.00` }));
const undo = (d, n = 0) => d.undo.undoJob(d.undo.journal.jobs[n].id);

test('three rows in an open workbook: the one that was changed since stays and is named, the others go', async (t) => {
  const d = await reach(t, { apps: { excel: true } }), book = d.programs.excel.open([HEADS, OLD], 'Expenses.xlsx');
  d.windows();
  const target = await d.to.open((await d.to.find(wish('excel', 'expenses')))[0]);
  await d.beside(() => d.to.write(target, three(target), {}));
  assert.equal(d.undo.journal.jobs.filter((j) => j.steps.length).length, 1, 'one entry in the history');
  book.front.Range('C4').Formula = 99;
  const said = await undo(d);
  assert.match(said, /2 rows are out of “Expenses\.xlsx” again/, said);
  assert.match(said, /row 4 has been changed since|A row|been changed since, so I left it/i);
  assert.deepEqual([2, 3, 4].map((n) => book.front.look(`B${n}`).f || ''), ['Willow Garden', 'Blue Lamp', '']);
  book.front.Range('C3').Formula = 20;
  await undo(d);
  assert.equal(book.front.look('B3').f || '', '', 'once it is as it was, it can go as well');
});

test('blocks into a closed file are one undo; a file that was changed meanwhile is left alone', async (t) => {
  const d = await reach(t), file = d.put('Documents/Expenses.xlsx', workbook({ March: [HEADS, OLD] })), was = fs.readFileSync(file);
  d.ctx.files.found = [{ file, score: 3 }];
  const [ref] = await d.to.find(wish('excel', 'expenses')), fill = () => d.beside(async () => { for (let i = 0; i < 3; i++) { const target = await d.to.open(ref, { like: null }); const got = await d.to.write(target, three(target).map((r) => ({ ...r, id: `${i}-${r.id}` })), {}); assert.ok(got.rows.every((r) => r.ok)); } });
  await fill();
  assert.equal((await table(file)).rows.length, 10);
  assert.match(await undo(d), /Taken back/);
  assert.ok(fs.readFileSync(file).equals(was), 'byte for byte');
  await fill();
  fs.writeFileSync(file, workbook({ March: [HEADS, OLD, [{ date: '2026-05-01' }, 'Orchard', 7]] }));
  const now = fs.readFileSync(file), said = await undo(d);
  assert.match(said, /changed|other/i, said);
  assert.ok(fs.readFileSync(file).equals(now), 'what somebody else has written is never written over');
});

test('a box that was typed in since keeps its words; the others are empty again', async (t) => {
  const d = await reach(t), p = page(d, [{ name: 'First name' }, { name: 'Last name' }, { name: 'E-mail' }], { title: 'Register - Google Chrome' });
  d.windows(p.win);
  const target = await d.to.open((await d.to.find(wish('form')))[0]);
  await d.beside(() => d.to.write(target, [row(target, { 'First name': 'Dana', 'Last name': 'Fox', 'E-mail': 'dana.fox@example.com' })], {}));
  p.boxes[1].value = 'Fox-Heron';
  const said = await undo(d);
  assert.deepEqual(p.boxes.map((b) => b.value), ['', 'Fox-Heron', '']);
  assert.match(said, /Last name|changed/i, said);
  assert.deepEqual(p.pressed, []);
});

test('a folder that went into one file in two goes is taken back in one sentence, and the sentence is not said twice', async (t) => {
  const d = await reach(t), file = d.put('Documents/Expenses.csv', 'Date,Supplier,Total\n2026-02-03,Willow Garden,108.00\n'), was = fs.readFileSync(file);
  d.ctx.files.found = [{ file, score: 3 }];
  const [ref] = await d.to.find(wish('excel', 'expenses'));
  for (let i = 0; i < 2; i++) { const target = await d.to.open(ref, { like: null }); await d.beside(() => d.to.write(target, three(target), {})); }
  const jobs = d.undo.journal.jobs.filter((j) => j.steps.length), said = await d.undo.undoJob(...jobs.map((j) => j.id));
  assert.equal(jobs.length, 2);
  assert.ok(fs.readFileSync(file).equals(was), 'byte for byte');
  assert.equal(said.match(/Taken back/g).length, 1, said);
  assert.equal(said.match(/Expenses/g).length, 1, said);
  await assert.rejects(d.undo.undoJob(...jobs.map((j) => j.id)), /nothing left/);
});

test('two targets are two entries, and each goes by itself', async (t) => {
  const d = await reach(t), a = d.put('Documents/Alpha.csv', 'Date,Supplier,Total\n2026-02-03,Willow Garden,108.00\n'), b = d.put('Documents/Beta.csv', 'Date,Supplier,Total\n2026-02-03,Willow Garden,108.00\n'), was = fs.readFileSync(a, 'utf8');
  for (const file of [a, b]) {
    d.ctx.files.found = [{ file, score: 3 }];
    const target = await d.to.open((await d.to.find(wish('excel', file === a ? 'alpha' : 'beta')))[0]);
    await d.beside(() => d.to.write(target, three(target), {}));
  }
  await undo(d, 1);
  assert.equal(fs.readFileSync(a, 'utf8'), was);
  assert.equal((await table(b)).rows.length, 4);
  await d.tell('undo that');
  assert.equal(fs.readFileSync(b, 'utf8'), was);
});

// --- when no copy can be kept, and when something was said in between ----------------------------------
/** Bob can keep no copy: the disk is full, or a program holds the file. */
async function nothingKept(d, work) {
  const keep = d.undo.journal.keep;
  d.undo.journal.keep = async () => null;
  try { return await work(); } finally { d.undo.journal.keep = keep; }
}
const SEMI = 'Date;Supplier;Total\r\n03.02.2026;Willow Garden;108,00\r\n';
async function filled(t, kind) {
  const d = await reach(t), file = kind === 'csv' ? d.put('Documents/Expenses.csv', SEMI) : d.put('Documents/Expenses.xlsx', workbook({ March: [HEADS, OLD] }));
  d.ctx.files.found = [{ file, score: 3 }];
  const [ref] = await d.to.find(wish('excel', 'expenses')), before = (await table(file)).rows;
  const put = () => nothingKept(d, () => d.beside(async () => { const target = await d.to.open(ref, {}); await d.to.write(target, three(target), {}); }));
  return { d, file, before, put, rows: async () => (await table(file)).rows };
}
for (const kind of ['csv', 'xlsx']) test(`no copy could be kept (${kind}): his own rows go by themselves, and only as long as nobody has touched them`, async (t) => {
  const { d, file, before, put, rows } = await filled(t, kind), was = fs.readFileSync(file);
  await put();
  assert.equal((await rows()).length, 4);
  assert.ok(!JSON.stringify(d.undo.journal.jobs[0].steps).includes('Blue Lamp'), 'the history holds no value of a paper');
  await d.tell('undo that');
  assert.deepEqual(await rows(), before);
  if (kind === 'csv') assert.ok(fs.readFileSync(file).equals(was), 'byte for byte');
  await put();
  if (kind === 'csv') fs.appendFileSync(file, '01.05.2026;Orchard;7,00\r\n');
  else await require('../src/main/rules/sheet').addAll(file, [[{ date: '2026-05-01' }, 'Orchard', 7]]);
  const said = await undo(d);
  assert.match(said, /couldn’t take back.*“Expenses” has been changed since/, said);
  assert.equal((await rows()).length, 5);
});

test('"undo that" still means the carry after a question that changed nothing, and is a question itself once a window was opened', async (t) => {
  const d = await reach(t), file = d.put('Documents/Expenses.csv', SEMI);
  d.ctx.files.found = [{ file, score: 3 }];
  const fill = async () => { const target = await d.to.open((await d.to.find(wish('excel', 'expenses')))[0]); await d.beside(() => d.to.write(target, three(target), {})); };
  const { journal } = d.undo, later = (step) => { const j = journal.begin({ text: 'something else', how: 'instant' }); if (step) journal.step(j, step); journal.patch(j, { end: Date.now() }); };
  await fill();
  later();
  await d.tell('undo that');
  assert.equal(fs.readFileSync(file, 'utf8'), SEMI);
  await fill();
  later({ op: 'window', win: '1', title: 'Expenses', exe: 'excel' });
  const asked = [], ask = d.agent.askApproval;
  d.agent.askApproval = async (q) => { asked.push(q); return { yes: true }; };
  await d.tell('undo that');
  d.agent.askApproval = ask;
  assert.equal(fs.readFileSync(file, 'utf8'), SEMI);
  // Once he has changed something else, that is what is meant.
  await fill();
  later({ op: 'acts', title: 'Notes' });
  await d.tell('undo that');
  assert.notEqual(fs.readFileSync(file, 'utf8'), SEMI);
});

test('an amount below zero stays a number in a text file, also with thousands; what a program would run stays a text', async (t) => {
  const d = await reach(t), file = d.put('Documents/Expenses.csv', 'Date;Supplier;Total\r\n03.02.2026;Willow Garden;1.108,00\r\n04.02.2026;Willow Garden;2.108,00\r\n');
  d.ctx.files.found = [{ file, score: 3 }];
  const target = await d.to.open((await d.to.find(wish('excel', 'expenses')))[0]), got = await d.to.write(target, [row(target, { Date: '2026-03-14', Supplier: '-2+3', Total: '-1190.00' })], {});
  assert.ok(got.rows[0].ok);
  assert.equal(fs.readFileSync(file, 'utf8').trim().split('\r\n').at(-1), "14.03.2026;'-2+3;-1.190,00");
});
