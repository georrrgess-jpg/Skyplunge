'use strict';
// "Review a long text" in Bob's window, with the real reader and the real rounds behind it and a pretend model: what he
// notices for free, a price before anything is sent, a click on the change itself, and a next round that goes on from it.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { clean, open, skip } = require('./documents-home');

const chapters = ['Requests', 'Holidays', 'Travel'].map((title, i) => `CHAPTER ${i + 1}\n${title}\n` + [
  `Whoever asks for ${title.toLowerCase()} gets an answer within ${i ? 'ten' : 'three'} days of the request.`,
  'We recieve the form by mail and and keep it for one year in the office.',
  `The office opens at nine and closes at five, and nobody answers ${title.toLowerCase()} questions at night.`].join('\n')).join('\n');

for (const [width, theme] of [[1180, 'light'], [520, 'dark']]) test(`a handbook read for free, mistakes put right, one kept, ${theme} at ${width}`, { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { page: 'manuscript', width, theme }), { p } = r;
  await p.getByText('Drop your text here').waitFor();
  await clean(r, 'review ' + width);
  await r.drop(r.file('Handbook.txt', chapters));
  await p.locator('.dk-stage').waitFor();
  await p.locator('.dk-mark.seen').first().waitFor();
  await p.locator('.k-row, .row').filter({ hasText: 'Make it shorter' }).getByText(/cent|\$/).waitFor();
  await clean(r, 'review text ' + width);
  assert.equal(r.state.sent.length, 0);
  // One kind of what he noticed: a list with the word and the place, and the first one is shown in the text.
  await r.press(/Typing mistakes/);
  await p.locator('.dk-item[data-hit]').first().waitFor();
  assert.match(await p.locator('.dk-item[data-hit]').first().innerText(), /recieve → receive/);
  assert.equal(await p.locator('.dk-mark.dk-at').innerText(), 'recieve');
  await p.locator('.dk-mark.dk-at').click();
  await p.locator('.dk-bubble').getByText(/receive/).first().waitFor();
  await clean(r, 'review noticed ' + width);
  await p.keyboard.press('Escape');
  await r.press('Back to the chapters');
  // All plain mistakes for nothing, then no to one of them by clicking it.
  await r.press('Put the plain mistakes right');
  await p.getByText('What I suggest').waitFor();
  await p.locator('.dk-mark.dk-at').first().waitFor();
  const before = await p.locator('.dk-mark.new, .dk-mark.old').count();
  await clean(r, 'review suggestions ' + width);
  await p.locator('.dk-mark.old').first().click();
  await r.press('Keep mine');
  await p.locator('.dk-mark.stays').first().waitFor();
  assert.ok(await p.locator('.dk-mark.new, .dk-mark.old').count() < before);
  await clean(r, 'review one kept ' + width);
  r.state.target = path.join(r.dir, 'Handbook reviewed.docx');
  await r.press('Save my copy');
  await p.getByText('With the changes worked in').first().click();
  await r.press('Choose where to save');
  await p.getByText(/Saved as Handbook reviewed\.docx/).waitFor();
  assert.ok(fs.statSync(r.state.target).size > 1000);
  assert.equal(fs.readFileSync(path.join(r.dir, 'Handbook.txt'), 'utf8'), chapters);
  assert.equal(r.state.sent.length, 0);
  r.fine();
});

test('a paid job shows its price and waits for the yes; nothing goes out before', { skip, timeout: 50000 }, async (t) => {
  const r = await open(t, { page: 'manuscript', once: async () => { throw Error('Offline'); } }), { p } = r;
  await r.drop(r.file('Handbook.txt', chapters));
  await p.locator('.dk-stage').waitFor();
  const row = p.locator('.k-row, .row').filter({ hasText: 'Make it shorter' });
  await row.getByText(/cent|\$/).waitFor();
  await row.getByRole('button').click();
  const box = p.locator('dialog[open]');
  assert.match(await box.innerText(), /cent|\$/);
  await clean(r, 'review price');
  assert.equal(r.state.sent.length, 0);
  await box.getByRole('button', { name: 'Cancel' }).click();
  assert.equal(r.calls.some((c) => c.name === 'start'), false);
  // The page belongs to one account. When that changes, nothing of the text stays on the screen.
  await p.evaluate(() => window.tell({ page: 'manuscript', data: { expired: true } }));
  await p.getByText('Your account was changed').waitFor();
  assert.equal(await p.evaluate(() => document.body.textContent.includes('recieve')), false);
  r.fine();
});

test('the example shows what he notices, without a key', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t, { page: 'manuscript', key: false }), { p } = r;
  await r.press(/What I notice in a handbook/);
  await p.locator('.dk-mark.seen').first().waitFor();
  assert.match(await p.locator('.dk-side').innerText(), /What I noticed/);
  await p.getByRole('searchbox', { name: 'Find in the text' }).or(p.locator('.dk-search input')).first().fill('zebra');
  await p.keyboard.press('Enter');
  await p.getByText('Nothing in the text fits that.').waitFor();
  r.fine();
});
