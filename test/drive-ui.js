'use strict';
// Exercise the real Home page against two synthetic accounts. No Google requests.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');

function preload({ settings, ease }) {
  window.log = [];
  window.bobApi = { ease, send() {}, on() {}, async invoke(name, req) {
    if (name === 'settings:get') return settings;
    if (name !== 'home:call') return;
    if (req.page === 'home' && req.name === 'start') return { page: 'drive', pages: ['drive', 'settings', 'connections', 'start'], state: { state: 'ready' } };
    if (req.page === 'home' && req.name === 'there') window.ready = true;
    if (req.page !== 'drive') return { ok: true };
    const file = { key: 'chosen', name: 'Shipping and returns', kind: 'Doc', picked: true, shared: true };
    const data = req.data?.data;
    window.log.push({ name: req.name, data });
    if (window.sheet) Object.assign(file, { kind: 'Sheet', name: 'Budget', shared: false });
    const values = {
      enter: 'visit',
      view: { accounts: [{ id: 'a', label: 'First' }, { id: 'b', label: 'Second' }], picker: true },
      search: { files: [file] },
      read: window.sheet ? { ...file, version: 'cell', names: ['Costs', 'Dates'], tab: data.tab || 'Costs', cell: data.cell || 'A1',
        rows: [{ text: 'One', title: (data.tab || 'Costs') + '!' + (data.cell || 'A1'), writable: true }] } : { ...file, version: 'new', rows: [{ text: 'Two weeks to return.', title: 'Returns', writable: true }] },
      help: 'You have two weeks to return your order.',
      write: 'Suggestion sent for review.',
    };
    return { ok: true, value: values[req.name] };
  } };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
for (const [width, look] of [[1200, 'dark'], [480, 'light']]) test('Drive account selection and writing review · ' + look, async (t) => {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less', browsers: ['chrome'] };
  await p.open('home', width, 900, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  const click = (label) => p.evaluate((s) => [...document.querySelectorAll('.gd-area button')].find((b) => b.textContent === s).click(), label);
  await p.waitFor(() => document.querySelector('.gd-search input'));
  const overflow = () => p.evaluate(() => [...document.querySelectorAll('.gd-area, .gd-bar, .gd-panel')].some((c) => c.scrollWidth > c.clientWidth + 2));
  await p.evaluate(() => {
    const account = document.querySelector('.gd-search select');
    account.value = 'b';
    account.dispatchEvent(new Event('change'));
    const input = document.querySelector('.gd-search input');
    input.value = 'Shipping';
    input.dispatchEvent(new Event('input'));
  });
  assert.equal(await p.evaluate(() => window.log.some((l) => l.name === 'search')), false);
  assert.equal(await overflow(), false);
  await click('Search chosen files');
  await p.waitFor(() => document.querySelector('.gd-area').textContent.includes('Read & edit'));
  assert.equal(await p.evaluate(() => window.log.find((l) => l.name === 'search').data.id), 'b');
  await click('Read & edit');
  await p.waitFor(() => document.querySelector('.gd-draft'));
  await click('Writing help');
  await p.waitFor(() => document.querySelector('.gd-draft').value.startsWith('You have'));
  assert.equal(await overflow(), false);
  assert.equal(await p.evaluate(() => window.log.some((l) => l.name === 'write')), false);
  assert.equal(await p.evaluate(() => document.querySelector('.gd-original').textContent), 'Two weeks to return.');
  await click('Send suggestion');
  await p.waitFor(() => document.querySelector('.gd-editor').textContent.includes('Suggestion sent'));
  assert.equal(await p.evaluate(() => window.log.find((l) => l.name === 'write').data.draft), 'You have two weeks to return your order.');
  await p.evaluate(() => { window.sheet = true; });
  await click('Search chosen files');
  await p.waitFor(() => document.querySelector('.gd-area').textContent.includes('Budget'));
  await click('Read & edit');
  await p.waitFor(() => document.querySelector('.gd-cell'));
  const cell = (value) => p.evaluate((v) => {
    const input = document.querySelector('.gd-cell');
    input.value = v;
    input.dispatchEvent(new Event('input'));
    return !!document.querySelector('.gd-draft').getClientRects().length;
  }, value);
  assert.equal(await cell('B5'), false);
  assert.equal(await cell('A1'), true);
  await cell('B5');
  await click('Read cell');
  await p.waitFor(() => document.querySelector('.gd-editor').textContent.includes('Costs!B5'));
  assert.equal(await p.evaluate(() => {
    const tab = document.querySelector('.gd-panel select');
    tab.value = 'Dates';
    tab.dispatchEvent(new Event('change'));
    return !!document.querySelector('.gd-draft').getClientRects().length;
  }), false);
  assert.deepEqual(p.errors, []);
});
