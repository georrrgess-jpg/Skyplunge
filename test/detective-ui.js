'use strict';
// Use Bob's real Home page, local worker and SQLite against throwaway files.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { open, clean, skip } = require('./documents-home');
const { sample } = require('../src/main/detective/read');
const { writeXlsx } = require('../src/main/toolkit/sheets');

for (const [width, theme] of [[1180, 'dark'], [460, 'light']]) {
  test('Number Detective joins real files, filters and reuses a question at ' + width, { skip, timeout: 75000 }, async (t) => {
    const r = await open(t, { page: 'detective', also: ['detective'], width, theme, key: false });
    const { p } = r;
    await p.getByText('Drop spreadsheets here').waitFor();
    await clean(r, 'detective-start-' + width);
    const files = sample().map((x) => r.file(x.name, x.data));
    await r.drop(...files);
    await p.getByLabel('Your question').waitFor();
    await p.getByText('Files, columns and matches').click();
    await clean(r, 'detective-fields-' + width);
    await r.press('Total amount by region', { exact: true });
    await p.getByText(/2,060.00 across/).waitFor();
    assert.equal(await p.locator('.nd-bar').count(), 4);
    await p.getByText('View as a table').click();
    await p.getByText('How I got this').click();
    await p.getByText(/9 → 9 rows/).waitFor();
    assert.equal(await p.locator('.nd-answer tbody tr').count(), 4);
    await clean(r, 'detective-answer-' + width);
    const input = p.getByLabel('Your question');
    await input.fill('Only 2026');
    await input.press('Enter');
    await p.getByText(/1,620.00 across/).waitFor();
    await r.ctx.home.tell('detective', { wish: 'Without returns' });
    await p.getByText(/1,685.00 across/).waitFor();
    await r.press('Save question', { exact: true });
    await p.getByText(/Question saved/).waitFor();
    await r.press('New files');
    await p.getByText('Drop spreadsheets here').waitFor();
    await r.drop(...files);
    // Kit includes the saved question in the accessible button name.
    await r.press(/^Ask again/);
    await p.getByText(/1,685.00 across/).waitFor();
    await clean(r, 'detective-saved-' + width);
    assert.equal(r.state.sent.length, 0);
    await r.press('New files');
    await p.getByText('Drop spreadsheets here').waitFor();
    r.fine();
  });
}

test('Private sheet, cancel or approve exact preview and plot negative numbers', { skip, timeout: 60000 }, async (t) => {
  const once = () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ from: 't0', value: 't0c0', group: 't0c1', op: 'sum' }) }] }] });
  const r = await open(t, { page: 'detective', also: ['detective'], width: 480, theme: 'dark', once }), { p, state } = r;
  await p.getByText('Drop spreadsheets here').waitFor();
  state.picked = [r.dir];
  r.file('Private.xlsx', writeXlsx([{ name: 'Personal', rows: [['Amount', 'Category'], ['25', 'First'], ['-13', 'Second']] }]));
  await r.press('Choose folder');
  const input = p.getByLabel('Your question');
  await input.fill('Total amount by category');
  await r.press('Preview AI request');
  await p.getByText('Check what would leave this PC').waitFor();
  assert.equal(state.sent.length, 0);
  await clean(r, 'detective-preview');
  await r.press('Keep it local');
  await input.waitFor();
  assert.equal(state.sent.length, 0);
  await r.press('Preview AI request');
  await r.press('Send once and calculate');
  await p.getByText(/12 across 2 rows/).waitFor();
  assert.equal(state.sent.length, 1);
  assert.doesNotMatch(JSON.stringify(state.sent), /Private\.xlsx|Personal|First|Second|-13/);
  assert.equal(await p.locator('.nd-negative').count(), 1);
  await clean(r, 'detective-negative');
  r.talk.emit('account-changed');
  await p.getByText(/account changed/).waitFor();
  assert.equal(await p.locator('.nd-answer').count(), 0);
  r.fine();
});

test('The page says which private column was held back from the AI request, and why', { skip, timeout: 75000 }, async (t) => {
  const r = await open(t, { page: 'detective', also: ['detective'], width: 1180, theme: 'light', key: true });
  const { p } = r;
  await p.getByText('Drop spreadsheets here').waitFor();
  await r.drop(r.file('staff.csv', Buffer.from('Region,DOB,Amount\nWest,1990-01-02,10\nEast,1980-01-03,20')));
  await p.getByLabel('Your question').fill('Which month was the best for West?');
  await p.getByRole('button', { name: 'Preview AI request' }).click();
  await p.getByText(/Not sent, not even by name: “DOB” \(personal details\)/).waitFor();
  assert.doesNotMatch(await p.locator('.nd-packet').textContent(), /DOB|1990/);
  await clean(r, 'detective-held');
});

test('A column that can be read in two ways is said so before and with the answer', { skip, timeout: 75000 }, async (t) => {
  const r = await open(t, { page: 'detective', also: ['detective'], width: 1180, theme: 'dark', key: false });
  await r.p.getByText('Drop spreadsheets here').waitFor();
  await r.drop(r.file('Figures.csv', 'Date,Amount\n3/4/2026,"1,234"\n5/6/2026,"2,500"'));
  await r.p.getByLabel('Your question').waitFor();
  await r.p.getByText(/Day and month in “Date” can be read either way round/).waitFor();
  await r.press('Total amount', { exact: true });
  assert.match(await r.p.locator('.nd-answer').innerText(), /I read 1,234 in “Amount” as 1234\./);
  await clean(r, 'detective-doubts');
});
