'use strict';
// "Cost" when things come late or go wrong, for those who had a saver before, and before anything has cost something.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, VIEW, settle } = require('./cost-rig');

test('a late answer does not undo a press, and a failure is said and leaves the choice', async (t) => {
  const { page, press, text } = await open(t, 900, 800, 'light');
  await page.evaluate(() => { window.hold = true; window.say({ spent: 0.05 }); });
  await page.waitFor(() => window.release);
  await press('[data-level=cheapest]');
  await page.waitFor(() => document.querySelector('[data-level=cheapest]').getAttribute('aria-checked') === 'true');
  await page.evaluate(() => { window.hold = false; window.release(); });
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('[data-level=cheapest]').getAttribute('aria-checked')), 'true');
  await page.evaluate(() => { window.fail = 'Bring my window to the front first.'; });
  await press('[data-level=best]');
  await page.waitFor(() => /to the front/.test(document.body.textContent));
  assert.equal(await page.evaluate(() => document.querySelector('[data-level=cheapest]').getAttribute('aria-checked')), 'true');
  await page.evaluate(() => { window.fail = ''; window.say({ spent: 0.06 }); });
  await page.waitFor(() => /^6 cents today/.test(document.querySelector('.co-line').textContent));
  assert.match(await text('.co-line'), /^6 cents today/);
});

test('an answer from the bar, a saver of before, and an empty month at twice the size', async (t) => {
  const kept = await open(t, 760, 800, 'dark', { ...VIEW(), report: 'About 4 cents yesterday.', level: 'cheapest', usual: 'cheapest', kept: ['voice'], price: { ...VIEW().price, plain: 'cheapest', mute: true } });
  assert.equal(await kept.text('.co-said'), 'About 4 cents yesterday.');
  assert.match(await kept.text('.cost-page'), /You kept my natural voice\. Press Cheapest again/);
  assert.match(await kept.text('[data-level=balanced] em'), /and my voice on top$/);
  await kept.press('[data-level=cheapest]');
  await kept.page.waitFor(() => window.asked.length === 1);
  assert.deepEqual(await kept.asked(), [['level', { level: 'cheapest', only: false }]]);
  const empty = await open(t, 560, 760, 'light', { ...VIEW(), spent: 0, soFar: 0, rate: 0, days: VIEW().days.map((d) => ({ ...d, usd: 0 })), week: [], dearest: [], price: null }, { textSize: 200 });
  assert.equal(await empty.text('.co-line'), 'Nothing yet this month.');
  assert.match(await empty.text('.cost-page'), /What I can do on this PC, like opening programs, is free/);
  await empty.good();
});
