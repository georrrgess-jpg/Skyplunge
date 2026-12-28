'use strict';
// The page "Cost" as one uses it: the sentence, the dearest three, the choice for good and for today, the limits, and
// nothing cut off or without a name.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./cost-rig');

for (const [width, height, look] of [[1240, 1040, 'dark'], [520, 760, 'light']]) {
  test(`the sum, the dearest and the choice at ${width} px`, async (t) => {
    const { page, text, press, good, asked } = await open(t, width, height, look);
    assert.equal(await text('.co-line'), '2.1 cents today, about 60 cents this month at this rate.');
    assert.match(await text('.co-small'), /Your limit is 5 dollars a day/);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cost-page .row')].map((r) => r.querySelector('.title').textContent + ' ' + r.querySelector('.co-price').textContent)), ['Compare three laptops 1.4 cents', 'Write the invitation 0.9 cents']);
    assert.match(await text('[data-level=cheapest] em'), /^This week it would have been about 15 cents$/);
    assert.equal(await text('[data-level=balanced] em'), 'This week: 24 cents');
    await good();
    // For today: a tick and a press, and the way back stands beside it.
    await press('.co-only input');
    assert.deepEqual(await asked(), [], 'the tick alone changes nothing');
    await press('[data-level=cheapest]');
    await page.waitFor(() => /until midnight/.test(document.querySelector('.co-under').textContent));
    assert.deepEqual(await asked(), [['level', { level: 'cheapest', only: true }]]);
    assert.match(await text('.co-under'), /Cheapest until midnight, then Balanced again/);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.level), 'cheapest', 'the place is not lost');
    await good();
    await press('.co-under .inline-link');
    await page.waitFor(() => document.querySelector('[data-level=balanced]').getAttribute('aria-checked') === 'true');
    assert.deepEqual((await asked()).at(-1), ['level', { level: '', only: true }]);
    // For good, with the keys.
    await page.evaluate(() => document.querySelector('[data-level=balanced]').focus());
    await page.keyboard.press('ArrowLeft');
    await page.waitFor(() => document.querySelector('[data-level=best]').getAttribute('aria-checked') === 'true');
    assert.deepEqual((await asked()).at(-1), ['level', { level: 'best', only: false }]);
    // A limit says what is wrong with it at its place.
    const type = (value) => page.evaluate((v) => { const b = document.querySelector('.co-sum input'); b.value = v; b.dispatchEvent(new Event('change')); }, value);
    await type('a lot');
    assert.match(await text('.k-wrong small'), /A number, please/);
    await type('7,50');
    await page.waitFor(() => /7.5 dollars a day/.test(document.querySelector('.co-small').textContent));
    assert.deepEqual((await asked()).at(-1), ['sum', { key: 'easyAfter', usd: 7.5 }]);
    await good();
  });
}
