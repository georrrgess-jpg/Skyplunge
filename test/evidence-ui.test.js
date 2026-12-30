'use strict';
// "Table from files" in Bob's window, with the real reader and tables behind it: files dropped, columns chosen, each value
// with its sentence, what is missing only asked for after a look at the passages, saved for Excel, and deleted again.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');

const paper = 'Vendor: Paper Mill\nInvoice number: 520\nDue date: March 18, 2027\nTotal: $175.00', ink = 'Vendor: Studio Ink\nInvoice number: 99\nTotal: $248.50\nPlease settle by April 5.';

for (const [width, theme] of [[1180, 'dark'], [520, 'light']]) test(`three files dropped, one left out, a quote, a gap and a file for Excel, ${theme} at ${width}`, { skip, timeout: 75000 }, async (t) => {
  const asked = [], r = await open(t, { page: 'evidence', width, theme, ctx: { evidence: { answers: { ...require('../src/main/evidence/answers'),
    answer: async (_, packet) => { asked.push(packet.fields); return [{ where: 'Line 4', quote: 'Please settle by April 5.', value: 'April 5', unsure: true }]; } } } } }), { p } = r;
  await p.locator('.k-drop[data-guide=open]').getByText('Drop the files here').waitFor();
  await clean(r, 'table ' + width);
  await r.drop(r.file('Paper.txt', paper), r.file('Ink.txt', ink), r.file('Other.txt', 'Vendor: Somebody else'));
  await p.getByText('3 files.').waitFor();
  await r.press('Leave out Other.txt');
  await p.getByText('2 files.').waitFor();
  await clean(r, 'table columns ' + width);
  // Own columns: what one leaves out is gone, and an empty one is not counted.
  await r.press('Leave out column 2');
  await r.press('Another column');
  assert.equal(await p.getByLabel('Column 4', { exact: true }).evaluate((el) => el === document.activeElement), true);
  await r.press('Make the table');
  await p.locator('.ev-cell', { hasText: '$248.50' }).waitFor();
  await p.getByRole('button', { name: 'Read changed files again' }).waitFor();
  assert.equal(await p.locator('.ev-grid thead th').count(), 4);
  assert.equal(await p.locator('.ev-grid tbody tr').count(), 2);
  await p.locator('.ev-cell').first().focus();
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.locator('.ev-quote mark').innerText(), 'March 18, 2027');
  await p.locator('.ev-cell', { hasText: '$175.00' }).click();
  assert.equal(await p.locator('.ev-stage[data-guide=review]').count(), 1);
  await r.press('This is right');
  await p.getByRole('button', { name: 'Not checked yet' }).waitFor();
  await clean(r, 'table made ' + width);
  await r.press('Only what needs a look (1)');
  assert.equal(await p.locator('.ev-grid tbody tr').count(), 1);
  await p.locator('.ev-cell', { hasText: 'Not found' }).click();
  // The passages are shown before anything goes out, and a no sends nothing.
  await r.press('Look closer for what is missing');
  await p.getByText('Send these passages?').waitFor();
  assert.match(await p.locator('.ev-excerpts').innerText(), /April 5/);
  await clean(r, 'table passages ' + width);
  await p.locator('dialog[open]').getByRole('button', { name: 'Cancel' }).click();
  assert.deepEqual(asked, []);
  await r.press('Look closer for what is missing');
  await r.press('Send them');
  await p.getByText('1 value more, each with its sentence.').waitFor();
  assert.deepEqual(asked, [['Due date']]);
  // The sentence is there, but does not say that this is the due date.
  await p.locator('.ev-cell', { hasText: 'April 5' }).click();
  assert.match(await p.locator('.ev-cell', { hasText: 'April 5' }).innerText(), /have a look/);
  await p.getByText('This sentence does not clearly say that it is about “Due date”.').waitFor();
  await clean(r, 'table unsure ' + width);
  r.state.target = path.join(r.dir, 'Quotes.csv');
  await r.press('Save for Excel');
  await clean(r, 'table save ' + width);
  await r.press('Choose where to save');
  await p.getByText('Saved as Quotes.csv.').waitFor();
  assert.match(fs.readFileSync(r.state.target, 'utf8'), /April 5[^\r]*Not named in the quote/);
  await r.press('All tables');
  await p.getByText('Your tables').waitFor();
  await clean(r, 'table list ' + width);
  await p.locator('#view').getByRole('button', { name: /^Open/ }).click();
  await r.press('Delete the table');
  await p.locator('dialog[open]').getByRole('button', { name: 'Delete the table' }).click();
  await p.getByText('Drop the files here').waitFor();
  assert.deepEqual(r.ctx.parts.evidence.list(), []);
  r.fine();
});

test('the example answers a press, and leads to a table of one’s own', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t, { page: 'evidence', key: false }), { p } = r;
  await r.press(/Three invoices in one table/);
  await p.locator('.ev-cell').nth(1).click();
  assert.equal(await p.locator('.ev-quote mark').innerText(), 'Mar 18');
  await r.press('Total', { exact: true });
  assert.match(await p.locator('.ev-grid tbody tr').first().innerText(), /\$96/);
  await r.press('Make my own');
  await p.getByText('Drop the files here').waitFor();
  r.fine();
});
