'use strict';
// "Check a spreadsheet" in Bob's window, with the real reader, checks and writer behind it: findings on the map, before and
// after, a repaired copy on the disk, the story of the sheet, and the way back from a number.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');
const { example } = require('../src/main/doctor/example');
const { read } = require('../src/main/doctor/book');

const answer = (body) => {
  const { items } = JSON.parse(body.input[0].content[0].text);
  return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ lines: items.map((i) => ({ id: i.id, text: 'This number does not follow the others, so the totals below it are off.' })) }) }] }], usage: { input_tokens: 900, output_tokens: 200 } };
};
for (const [width, theme] of [[1180, 'dark'], [1180, 'light'], [480, 'light'], [480, 'dark']]) test(`a workbook dropped, two repairs, a copy, ${theme} at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const r = await open(t, { page: 'doctor', width, theme, once: answer }), { p } = r;
  await p.getByText('Drop a workbook here').waitFor();
  await clean(r, `sheet ${theme} ${width}`);
  const file = r.file('Orders.xlsx', example().data), before = fs.readFileSync(file);
  await r.drop(file);
  await p.locator('.dc-map').waitFor();
  assert.match(await p.locator('.dk-gist').innerText(), /5 things to look at/);
  assert.ok(await p.locator('.dc-cell.hit').count() >= 5);
  await clean(r, `sheet found ${theme} ${width}`);
  // The next finding is the one with lines to the cells that build on it.
  await r.press('Next finding');
  await p.locator('.dc-lines path').first().waitFor({ state: 'attached' });
  await p.mouse.move(5, 5); // the name of the arrow would lie over the map
  await clean(r, `sheet lines ${theme} ${width}`);
  await r.press('Repair step by step');
  await p.locator('.dc-totals').waitFor();
  assert.match(await p.locator('.dc-side').innerText(), /Before\s+After/);
  await clean(r, `sheet step ${theme} ${width}`);
  await r.press('Put it in the copy');
  await p.getByRole('button', { name: 'Save the copy with 1 change' }).waitFor();
  await p.getByRole('heading', { name: 'Finding 2 of 5' }).waitFor();
  await r.press('Skip');
  await p.getByRole('heading', { name: 'Finding 3 of 5' }).waitFor();
  await r.press('Put it in the copy');
  r.state.target = path.join(r.dir, 'Orders checked.xlsx');
  await p.getByRole('button', { name: 'Save the copy with 2 changes' }).click();
  await p.locator('#page').getByText('Orders checked.xlsx').first().waitFor();
  await p.evaluate(() => { document.getElementById('toast').hidden = true; });
  await clean(r, `sheet saved ${theme} ${width}`);
  assert.deepEqual(fs.readFileSync(file), before);
  assert.equal(read(fs.readFileSync(r.state.target), 'xlsx').sheets.at(-1).name, 'Changes by Bob');
  assert.equal(r.state.sent.length, 0);
});
test('explained, followed back by the keyboard, and in plain words after a look at what is sent', { skip, timeout: 90000 }, async (t) => {
  const r = await open(t, { page: 'doctor', theme: 'dark', once: answer }), { p } = r;
  await p.getByText('Which mistakes hide in these orders?').click();
  await p.locator('.dc-map').waitFor();
  await r.press('Explain this sheet');
  assert.match(await p.locator('.dc-side').innerText(), /What goes in[^]+What is calculated[^]+What comes out/);
  await clean(r, 'sheet story');
  const cell = p.locator('.dc-cell[data-at="17:6"]');
  await cell.focus();
  await p.keyboard.press('ArrowUp');
  await cell.focus();
  await p.keyboard.press('Enter');
  await clean(r, 'sheet cell');
  await r.press('Why this number?');
  await p.getByRole('heading', { name: 'Why F17 is what it is' }).waitFor();
  await clean(r, 'sheet why');
  await r.press('Back to the findings');
  await r.press('Say it in plain words');
  await p.locator('dialog[open]').waitFor();
  assert.equal(r.state.sent.length, 0);
  await clean(r, 'sheet plain asked');
  await p.locator('dialog[open] .btn.main, dialog[open] .btn.flow').first().click();
  await p.locator('.dk-told').first().waitFor();
  assert.equal(r.state.sent.length, 1);
  await clean(r, 'sheet plain');
  await p.getByText('What I checked, and what I did not').click();
  assert.doesNotMatch(await p.locator('#page').innerText(), /\b(?:is correct|no mistakes|error-free)\b/i);
  await clean(r, 'sheet checked');
});
test('a file that is no workbook, and one of the old kind', { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'doctor', theme: 'light', once: answer }), { p } = r;
  await p.getByText('Drop a workbook here').waitFor();
  await r.drop(r.file('Broken.xlsx', 'These are only words in a file that says it is a workbook.'));
  await p.getByText(/damaged|can’t read|not a workbook/i).first().waitFor();
  await clean(r, 'sheet broken');
});

// A name without a blank in it has no place to break, and must not push the page out of the window.
const LONG = 'Quarterly_report_of_the_northern_harbor_association_with_all_corrections_final_version_27_approved.xlsx';
for (const width of [1180, 460]) test(`a very long name, and a number that can be read in two ways, at ${width}`, { skip, timeout: 90000 }, async (t) => {
  const r = await open(t, { page: 'doctor', width, theme: 'light', once: answer }), { p } = r;
  await r.drop(r.file(LONG, example().data));
  await p.locator('.dc-map').waitFor();
  await clean(r, `sheet long name ${width}`);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.page-head *')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'the head ends in the window');
  await r.press('Repair step by step');
  await p.locator('.dc-totals').waitFor();
  while (!(await p.locator('.dc-own input').count())) await r.press('Skip');
  await p.getByText('My own value', { exact: true }).click();
  await p.locator('.dc-own input').fill('1.234');
  await r.press('Try it');
  const ways = p.getByRole('radiogroup', { name: 'What you mean' });
  await ways.waitFor(); // the answer comes from a worker
  assert.deepEqual(await ways.locator('b').allInnerTexts(), ['Read “1.234” as 1234', 'Read “1.234” as 1.234, which is between 1 and 2']);
  await ways.getByRole('radio').nth(1).check();
  await p.waitForFunction(() => /1\.23/.test(document.querySelector('.dc-cells ins')?.innerText));
  await clean(r, `sheet two readings ${width}`);
});

test('the look at what is sent names the private columns that stay here', { skip, timeout: 60000 }, async (t) => {
  const { writeXlsx } = require('../src/main/toolkit/sheets');
  const r = await open(t, { page: 'doctor', theme: 'dark', once: answer }), { p } = r;
  await p.locator('.k-drop').waitFor();
  await r.drop(r.file('Fees.xlsx', writeXlsx([{ name: 'S', rows: [['Diagnosis', 'Fee'], ['Flu', '10.50'], ['Flu', '11'], ['Cold', '12'], ['Flu', '€13'], ['Cold', '14'], ['Flu', '15']] }])));
  await r.press('Say it in plain words');
  const box = p.locator('dialog[open]');
  await box.waitFor();
  assert.match(await box.innerText(), /Not sent: what stands under “Diagnosis” \(health details\)\. Only that heading goes along\./);
  assert.doesNotMatch(await box.innerText(), /Flu|Cold/);
  assert.equal(r.state.sent.length, 0);
  await clean(r, 'sheet plain held');
});
