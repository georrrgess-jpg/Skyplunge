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
