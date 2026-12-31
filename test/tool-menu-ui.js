'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
function preload({ settings, ease }) {
  window.bobApi = {
    ease, send() {}, on() {},
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') return null;
      if (req.page === 'home' && req.name === 'start') return {
        page: 'everyday', pages: ['start', 'settings', 'calendar', 'trips', 'pc-doctor', 'photos', 'files'], state: { state: 'ready' },
      };
      if (req.page === 'home' && req.name === 'there') { window.ready = true; return 'everyday'; }
      return { ok: true, value: null };
    },
  };
}
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
test('Filter the Everyday tools and change layout without losing a search or keyboard focus', async (t) => {
  for (const width of [540, 1280]) {
    const page = await browser.page(t);
    const settings = { ...DEFAULTS, usual: DEFAULTS, browsers: [], version: '9.0.0', look: width < 600 ? 'light' : 'dark', motion: 'less', onboarded: true, hasKey: true };
    await page.open('home', width, 780, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
    await page.waitFor(() => document.querySelector('.overview .tools-bar input'));
    const visible = () => page.evaluate(() => [...document.querySelectorAll('.overview .k-tool')].filter(t => t.checkVisibility()).length);
    const total = await visible();
    assert.ok(total >= 5);
    await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true })));
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Filter Everyday tools');
    await page.type('doctor pc');
    assert.equal(await visible(), 1);
    await page.keyboard.press('Enter');
    assert.match(await page.evaluate(() => document.activeElement.textContent), /pc doctor/i);
    await page.evaluate(() => document.querySelector('.tool-layout [aria-label="List"]').click());
    assert.equal(await page.evaluate(() => document.querySelector('.tool-list [aria-pressed="true"]').title), 'List');
    assert.equal(await visible(), 1);
    await page.evaluate(() => document.querySelector('.tools-bar input').focus());
    await page.keyboard.press('Escape');
    assert.equal(await visible(), total);
    await page.type('nonexistent');
    assert.equal(await visible(), 0);
    assert.equal(await page.evaluate(() => document.querySelector('.tool-count').textContent), '0 tools');
    await page.evaluate(() => document.querySelector('.tool-empty button').click());
    assert.equal(await visible(), total);
    assert.ok(await page.evaluate(() => document.querySelector('.tools-bar input') === document.activeElement && document.body.scrollWidth <= innerWidth));
    assert.deepEqual(page.errors, []);
  }
});
