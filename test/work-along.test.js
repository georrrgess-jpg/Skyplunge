'use strict';
// Small things that are wrong beside what was asked for: a price that still stands on another slide, a total that leaves an amount out.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { placesIn } = require('../src/main/office/places');
const { missed } = require('../src/main/office/missed');
const told = require('../src/main/office/slides-told');

test('a number is changed where it stands alone, and not inside of another one', () => {
  for (const [text, find, n, apart] of [['39 euros, before 39.90', '39', 1, ['39.90']], ['1,390 and 39', '39', 1, ['1,390']], ['2039', '39', 0, ['2039']], ['Row 39. Next', '39', 1, []], ['39,90 €', '39', 0, ['39,90']], ['39%, 39-41, (39)', '39', 3, []],
    ['139 euros', '39 euros', 0, ['139 euros']], ['v2 and v20', 'v2', 1, ['20']], ['cat, concat', 'cat', 2, []]]) {
    const got = placesIn(text, find);
    assert.equal(got.at.length, n, text);
    if (find !== 'v2' && find !== '39 euros') assert.deepEqual(got.apart, apart, text);
  }
});

test('a sum that ends above an amount is named with what it leaves out; a right one and one over years are not', () => {
  const letters = (n) => String.fromCharCode(64 + n), sheet = (rows) => missed(rows.map((r) => r.map((c) => (typeof c === 'string' && c.startsWith('=') ? 1 : c))), rows.map((r) => r.map(String)), { top: 1, left: 1, letters });
  const rows = [['Position', 'Amount'], ['Planning', 340], ['Material', 128.5], ['Travel', 96], ['Extra hours', 75], ['Net', '=SUM(B2:B4)'], ['Tax', '=B6*0.2']];
  assert.deepEqual(sheet(rows), [{ at: 'B6', adds: 'B2 to B4', left: [{ at: 'B5', name: 'Extra hours', value: 75 }] }]);
  assert.deepEqual(sheet(rows.map((r) => (r[0] === 'Net' ? ['Net', '=SUM(B2:B5)'] : r))), []);
  assert.deepEqual(sheet([['', 2026], ['A', 3], ['B', 4], ['Sum', '=SUM(B2:B3)']]), [], 'a year above is a heading');
  assert.equal(sheet([['x', 5], ['A', 3], ['B', 4], ['Sum', '=SUM(B2:B3)']])[0].left[0].at, 'B1');
  assert.deepEqual(sheet([['A', 3], ['B', 4], ['Sub', '=SUM(B1:B2)'], ['C', 5], ['D', 6], ['Sub', '=SUM(B4:B5)']]), [], 'two blocks with a sum each');
});

test('what is told of a change on one slide names the slides where the old words still stand, and the notes', () => {
  assert.match(told.told ? told.told('replace', { count: 2, slides: 1, n: 2, notes: 1, still: [3], apart: [] }, { find: '39' }, 'x') : told('replace', { count: 2, slides: 1, n: 2, notes: 1, still: [3], apart: [] }, { find: '39' }, 'x'), /slide 2, 1 of them in the notes\. “39” still stands on slide 3/);
});

const fs = require('fs');
const os = require('os');
const path = require('path');
const { check, Drafts } = require('../src/main/office/draft-check');
const { likely, letter } = require('../src/main/office/left-behind');

test('“Huber, Anton” in To is one person, and who is greeted has to be among those it goes to', () => {
  const now = new Date('2026-03-10'), wrong = (to, name) => check({ to, subject: 'Terms', text: `Dear ${name}, as agreed.`, files: 0, now }).some((s) => /greets/.test(s));
  for (const [to, name, bad] of [['Huber, Anton', 'Mr. Hofer', true], ['Huber, Anton', 'Anton', false], ['Huber, Anton;', 'Mr. Huber', false], ['Huber, Anton (Sales)', 'Mr. Hofer', true], ['Anton Huber; Karl Hofer', 'Mr. Hofer', false], ['Anna Berg, Ben Cole', 'Ben', false], ['Anna Berg; Ben Cole', 'Claire', true],
    ['info@example.com, anna@example.com', 'Ben', false], ['a@example.com; b@example.com; c@example.com; d@example.com', 'Team', false]])
    assert.equal(wrong(to, name), bad, `${name} to ${to}`);
});

test('a mail that they wrote themselves is read before it goes, and the file it lacks is named', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'left-')), put = (n, days = 0) => { fs.writeFileSync(path.join(dir, n), 'x'); const at = new Date(Date.now() - days * 864e5); fs.utimesSync(path.join(dir, n), at, at); };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  put('form_signed.pdf'); put('holiday.jpg'); put('form_signed_old.pdf', 9); put('notes.txt');
  const f = (text) => likely(text, { dirs: [dir] })?.name || '';
  assert.equal(f('Please find attached the signed form. Kind regards'), 'form_signed.pdf');
  assert.equal(f('Attached is the contract.'), '');
  assert.equal(f('The signed form is on its way.'), '', 'nothing is promised');
  const drafts = new Drafts(), title = 'Form - Message (HTML) - Outlook', read = (text, items = []) => async () => ({ title, text, items });
  await drafts.look('Send the email to Studio Lindgren?', read('To Studio Lindgren Hello, please find attached the signed form.'));
  assert.throws(() => drafts.before('Send the email to Studio Lindgren?'), /nothing is attached/);
  await drafts.look('Send the email to Studio Lindgren?', read('To Studio Lindgren Hello, please find attached the signed form.'));
  assert.match(drafts.warn('Send the email to Studio Lindgren?'), /^The text speaks of an attachment, but nothing is attached/, 'and if he insists, they hear it');
  await drafts.look('Send it?', read('Hello, please find attached the signed form. form_signed.pdf 120 KB'));
  assert.equal(drafts.warn('Send it?'), 'Send it?');
  assert.equal(letter({ title: 'Report - Word', text: 'attached' }), null, 'only in a mail');
  await new Drafts().look('Delete the file?', () => assert.fail('nothing is read for another question'));
});

test('a folder that is to go is asked about with what is in it, and what was worked on lately by name', async (t) => {
  const { inside, snapshotFolders } = require('../src/main/undo/plan-files');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'old-stuff-')), put = (n, days) => { fs.writeFileSync(path.join(dir, n), 'x'); const at = new Date(Date.now() - days * 864e5); fs.utimesSync(path.join(dir, n), at, at); };
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 0; i < 9; i++) put(`scan_${i}.jpg`, 900);
  const seen = async () => { const f = { file: dir, name: 'old stuff', dir: true }; await snapshotFolders([f]); return inside(f); };
  assert.deepEqual(await seen(), { count: 9, lately: [], fresh: 0 });
  put('tax_2025.xlsx', 1); put('receipts.pdf', 2);
  assert.deepEqual(await seen(), { count: 11, lately: ['tax_2025.xlsx', 'receipts.pdf'], fresh: 2 });
  const { Agreed } = require('../src/main/agreed');
  assert.equal(Agreed.prototype.files.call({}, {}, [{ name: 'old stuff', dir: true, fresh: 2 }]), false, 'no earlier yes stands for those');
});
