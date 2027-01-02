// "Privacy" and "What's new" in Chromium with pretend data: one list at a time, the state of the writing help, and older
// versions that open on a press. No key, no network.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');

let browser;
test.before(async () => { browser = await launch(); });
test.after(() => browser?.close());

function preload({ settings, ease, page, view }) {
  const heard = {};
  window.asked = [];
  window.tell = (data) => heard['home:event'].forEach((fn) => fn({ page, data }));
  window.bobApi = {
    ease, send() {}, on: (name, fn) => (heard[name] ||= []).push(fn),
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') return {};
      if (req.page === 'home' && req.name === 'start') return { page, pages: ['start', 'settings', 'privacy', 'news', 'writing', 'memory', 'calendar', 'movies', 'crew', 'studio', 'skills'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page === page && req.name !== 'view') window.asked.push(req.name);
      return { ok: true, value: req.page === page && req.name === 'view' ? structuredClone(view) : null };
    },
  };
}
async function opened(t, page, view, width, look) {
  const p = await browser.page(t), settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await p.open('home', width, 860, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), page, view });
  return p;
}
const wide = (p) => p.evaluate(() => { const m = document.querySelector('#page'); return m.scrollWidth <= m.clientWidth + 1; });

for (const [width, look] of [[1240, 'light'], [520, 'dark']]) {
  test(`Privacy: what is so right now, then one list at a time · ${look}`, async (t) => {
    const view = { ear: 'name', working: false, approval: 'risky', memory: { on: true, count: 2 }, files: false, writing: { on: true, cloud: true }, rewind: false, history: false, connections: false, photos: { on: true, faces: false }, proof: false, templates: false };
    const p = await opened(t, 'privacy', view, width, look);
    await p.waitFor(() => document.querySelector('.pv-part .notes'));
    const text = () => p.evaluate(() => document.querySelector('.pv-part').textContent);
    assert.match(await p.evaluate(() => document.querySelector('#page').textContent), /Words while you write.*When you pause, I send the paragraph to OpenAI/);
    assert.match(await p.evaluate(() => document.querySelector('#page').textContent), /Photo search.*on this PC. No faces/);
    assert.match(await text(), /Your OpenAI key/);
    await p.evaluate(() => document.querySelectorAll('.tabs button')[1].click());
    assert.match(await text(), /The paragraph you are writing/);
    assert.doesNotMatch(await text(), /Your OpenAI key/);
    await p.evaluate(() => document.querySelectorAll('.tabs button')[2].click());
    assert.match(await text(), /Open-Meteo/);
    assert.ok(await wide(p));
    assert.deepEqual(p.errors, []);
  });

  test(`What’s new: older versions are one line each until they are opened · ${look}`, async (t) => {
    const p = await opened(t, 'news', { version: '8.0.0', on: true, looked: 0, looking: false, doing: '', newer: null, part: 0 }, width, look);
    await p.waitFor(() => document.querySelector('.nw-old'));
    const seen = () => p.evaluate(() => [...document.querySelectorAll('.nw-old')].map((d) => [d.querySelector('b').textContent, d.querySelector('.notes').checkVisibility()]));
    const all = await seen();
    assert.ok(all.length >= 9 && all.every(([name, open]) => /^Bob \d\.\d$/.test(name) && !open), JSON.stringify(all));
    await p.evaluate(() => document.querySelector('.nw-old summary').click());
    assert.deepEqual((await seen()).map(([, open]) => open).slice(0, 2), [true, false]);
    assert.equal(await p.evaluate(() => document.querySelectorAll('.nw-lead').length), 1);
    // Studio stands on another page, not in the list at the side. What is new about it is shown all the same;
    // what needs a page that this Bob doesn't have is not.
    const areas = await p.evaluate(() => [...document.querySelectorAll('#page [data-area]')].map((x) => x.dataset.area));
    assert.ok(areas.includes('studio') && areas.includes('crew') && !areas.includes('aides'), areas.join(' '));
    assert.equal(await p.evaluate(() => document.querySelector('.nw-lead').dataset.area), 'crew'); // goals and carry-over, which come before it, are not in this Bob
    await p.evaluate(() => window.tell({ version: '8.0.0', on: true, looked: 1, newer: { version: '8.0.1' }, doing: '', part: 0 }));
    await p.waitFor(() => /Bob 8\.0\.1 is ready to install/.test(document.querySelector('#page').textContent));
    await p.evaluate(() => [...document.querySelectorAll('#page .btn')].find((b) => b.textContent === 'Update now').click());
    await p.waitFor(() => window.asked.includes('install'));
    assert.ok(await wide(p));
    assert.deepEqual(p.errors, []);
  });
}
