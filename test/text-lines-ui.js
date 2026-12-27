'use strict';
// Headless, local fixtures only. No system clipboard and no desktop input.
require('./own-home');
const assert = require('node:assert/strict');
const test = require('node:test');
const { launch } = require('./ui-browser');
const { grown } = require('../src/main/ease');

function preload(text) {
  const events = {};
  window.sent = [];
  window.emit = (name, data) => (events[name] || []).forEach((fn) => fn(data));
  window.bobApi = {
    ease: { text, motion: 'less', readerSays: 'all' },
    on: (name, fn) => (events[name] ||= []).push(fn),
    send(name) {
      if (name === 'text:ready') window.ready = true;
      else if (name !== 'text:rect') window.sent.push(name);
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

for (const [scale, look] of [[1, 'dark'], [2, 'light']]) {
  test('list preview is literal, private and usable in ' + look + ' at ' + scale * 100 + '%', async (t) => {
    const size = grown({ width: 408, height: 440 }, scale, { width: 640, height: 720 });
    const page = await browser.page(t);
    await page.open('text', size.width + 48, size.height + 48, preload, scale);
    const sample = '  <b>private fixture</b>\n\n\n🧪  A   B\tz\n' + 'Z'.repeat(220);
    const state = await page.evaluate(async ({ text, look }) => {
      window.emit('settings', { look, accent: '#ffb020' });
      window.emit('text:show', { text, title: 'Trailing spaces removed', plain: true, previewLines: 5, replace: true });
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const $ = (id) => document.getElementById(id), body = $('body');
      const panel = $('panel').getBoundingClientRect();
      const fits = (el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.left >= panel.left - 1 && box.right <= panel.right + 1 && box.bottom <= panel.bottom + 1 && el.scrollWidth <= el.clientWidth + 1;
      };
      // A long list scrolls inside the panel. Its first and last lines must both be reachable.
      const scroll = $('scroll'), viewport = scroll.getBoundingClientRect();
      const first = body.getBoundingClientRect().top >= viewport.top - 1;
      scroll.scrollTop = scroll.scrollHeight;
      const last = body.getBoundingClientRect().bottom <= viewport.bottom + 1;
      return {
        text: body.textContent, white: getComputedStyle(body).whiteSpace, tags: body.children.length,
        first, last, title: $('title').textContent, count: $('count').textContent,
        clipped: ['panel', 'scroll', 'body', 'title', 'count', 'replace', 'copy'].filter((id) => !fits($(id))),
      };
    }, { text: sample, look });
    assert.equal(state.text, sample);
    assert.equal(state.white, 'pre-wrap');
    assert.equal(state.tags, 0);
    assert.match(state.title, /Preview/);
    assert.equal(state.count, '5 lines');
    assert.ok(state.first && state.last);
    assert.deepEqual(state.clipped, []);
    await page.waitFor(() => document.querySelector('[aria-live=polite]')?.textContent.includes('Choose Replace or Copy.'));
    const announced = await page.evaluate(() => [...document.querySelectorAll('[aria-live]')].map((el) => el.textContent).join(' '));
    assert.match(announced, /Preview\. Trailing spaces removed\. 5 lines\./);
    assert.doesNotMatch(announced, /private fixture/);
    await page.evaluate(() => document.getElementById('replace').focus());
    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.sent), ['text:replace']);
    await page.evaluate(() => window.emit('text:show', { text: 'Another list', plain: true, title: 'Clean list', previewLines: 1, replace: false }));
    assert.deepEqual(await page.evaluate(() => [document.getElementById('replace').hidden, document.getElementById('count').textContent]), [true, '1 line']);
    await page.evaluate(() => document.getElementById('copy').focus());
    await page.keyboard.press('Enter');
    assert.deepEqual(await page.evaluate(() => window.sent), ['text:replace', 'text:copy']);
    await page.evaluate(() => window.emit('text:hide'));
    assert.equal(await page.evaluate(() => document.getElementById('body').textContent), '');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('[aria-live]')].every((el) => !el.textContent)));
    await page.evaluate(() => window.emit('text:show', { title: 'Explanation', text: '**Ordinary** text' }));
    assert.equal(await page.evaluate(() => document.querySelector('#body:not(.lines) b')?.textContent), 'Ordinary');
    assert.deepEqual(page.errors, []);
  });
}
