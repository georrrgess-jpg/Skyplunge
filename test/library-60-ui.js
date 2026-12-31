'use strict';
// Files in the real Home renderer, served solely from the repository over the offline browser pipe.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { look, nameless, settle, faint } = require('./access-checks');
const { fixture } = require('./library-60-fixture');

function preload({ ease, settings }) {
  const listeners = {}, fire = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));
  const folders = [{ dir: 'C:\\Users\\test\\Documents', name: 'Documents', count: 14, on: true }];
  const view = { on: true, folders, status: { state: 'idle', done: 0, total: 0, files: 14, scans: 0 } };
  window.field = () => document.querySelector('[aria-label="Search your files"]:not(.parting *)');
  window.input = (text) => {
    field().focus();
    field().value = text;
    field().dispatchEvent(new Event('input', { bubbles: true }));
  };
  window.report = (updated) => {
    const next = { ...view, ...updated, status: { ...view.status, ...updated.status } };
    Object.assign(view, next);
    fire('home:event', { page: 'files', data: next });
  };
  window.away = () => fire('home:go', 'coach');
  window.calls = [];
  window.pending = [];
  window.result = (id, name = 'Orchard.txt', folder = 'North', place = 'page 1') => ({
    id, name, folder, place, mtime: 1735689600000,
    parts: [{ text: 'A sample <b>quoted</b> passage about ' }, { text: 'harvest', hit: true }],
  });
  window.answer = (index, value) => pending[index].resolve(value === null ? { ok: false, message: 'Interrupted' } : { ok: true, value });
  window.bobApi = {
    ease, on: (key, fn) => (listeners[key] ||= []).push(fn), send() {},
    async invoke(channel, req = {}) {
      if (channel === 'settings:get') return settings;
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return { page: 'files', pages: ['files', 'coach'], state: { state: 'ready' } };
      if (key === 'home.there') window.ready = true;
      if (key === 'coach.view') return { ok: true, value: { options: [], days: [], categories: { week: [] } } };
      if (key === 'files.view') return { ok: true, value: structuredClone(view) };
      if (window.bridge && ['files.search', 'files.open', 'files.reveal'].includes(key)) {
        return new Promise((resolve) => pending.push({ name: req.name, data: req.data, resolve }));
      }
      if (key === 'files.search') return new Promise((resolve) => pending.push({ text: req.data, resolve }));
      if (req.page === 'files' && req.name !== 'kind') {
        calls.push([req.name, req.data]);
        if (req.name === 'open' && window.hold) return new Promise((resolve) => { window.resume = () => resolve({ ok: false, message: 'That file has moved.' }); });
        if (req.name === 'hurry') return { ok: false, message: 'Reading paused.' };
        if (req.name === 'switch') report({ on: req.data });
      }
      return { ok: true };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t, width = 1150, mode = {}) {
  const page = await browser.page(t);
  const settings = { motion: 'less', look: 'dark', textSize: width < 600 ? 200 : 100, ...mode };
  await page.open('home', width, 790, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await page.waitFor(() => field());
  t.after(() => assert.deepEqual(page.errors, []));
  return page;
}

async function reveal(p) {
  const keyboard = await p.context().newCDPSession(p);
  try {
    for (const type of ['keyDown', 'keyUp']) {
      await keyboard.send('Input.dispatchKeyEvent', { type, code: 'Enter', key: 'Enter', modifiers: 2, windowsVirtualKeyCode: 13 });
    }
  } finally {
    await keyboard.detach();
  }
}

test('keyboard searches and actions reach the correct temporary file through the worker and actual page handlers', async (t) => {
  const backend = fixture(t);
  await backend.update();
  const p = await open(t);
  await p.waitFor(() => document.activeElement === field());
  await p.evaluate((view) => { window.bridge = true; report(view); }, backend.page.view());
  async function dispatch(index, expected) {
    await p.waitFor(() => pending.some((r) => !r.sent));
    const { name, data } = await p.evaluate((i) => {
      const req = pending[i];
      req.sent = true;
      return { name: req.name, data: req.data };
    }, index);
    assert.equal(name, expected);
    const value = await backend.page[name](data);
    await p.evaluate(([i, result]) => answer(i, result), [index, value ?? true]);
  }
  await p.type('harvest');
  await p.keyboard.press('Enter');
  await dispatch(0, 'search');
  await p.waitFor(() => document.activeElement.dataset.file);
  assert.match(await p.evaluate(() => document.activeElement.innerText), /Orchard\.txt.*Plum harvest/s);
  await p.keyboard.press('Enter');
  await dispatch(1, 'open');
  await reveal(p);
  await dispatch(2, 'reveal');
  assert.deepEqual(backend.actions, [['open', backend.a], ['reveal', backend.a]]);
  assert.equal(backend.library.waiting.size, 0);
});

test('typing, shrinking the query and switching off immediately invalidate old results and late replies', async (t) => {
  const p = await open(t);
  await p.evaluate(() => input('orchard'));
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => { input('orchards'); answer(0, [result(1)]); });
  assert.equal(await p.evaluate(() => document.body.innerText.includes('Orchard.txt')), false);
  await p.waitFor(() => pending.length === 2);
  await p.evaluate(() => answer(1, [result(2)]));
  await p.waitFor(() => document.body.innerText.includes('Orchard.txt'));
  await p.evaluate(() => input('o'));
  assert.equal(await p.evaluate(() => document.body.innerText.includes('Orchard.txt')), false);
  await p.evaluate(() => input('lighthouse'));
  await p.waitFor(() => pending.length === 3);
  await p.evaluate(() => { report({ on: false }); answer(2, [result(3, 'Private.txt')]); });
  assert.deepEqual(await p.evaluate(() => [field().disabled, field().value, document.body.innerText.includes('Private.txt')]), [true, '', false]);
  await p.evaluate(() => report({ query: 'private phrase' }));
  assert.equal(await p.evaluate(() => field().value), '');
  await p.evaluate(() => input('private phrase restored from history'));
  assert.equal(await p.evaluate(() => field().value), '');
  await p.evaluate(() => report({ status: { issue: 'I couldn’t remove all the saved file information.' } }));
  await p.evaluate(() => document.querySelector('.file-issue button').click());
  assert.deepEqual(await p.evaluate(() => calls.map(([name]) => name)), ['clear']);
});

test('composition, an excluded folder and leaving Files cannot leak an unfinished or stale search', async (t) => {
  const p = await open(t);
  await p.evaluate(async () => {
    field().focus();
    field().value = 'draft';
    field().dispatchEvent(new InputEvent('input', { isComposing: true }));
    report({ status: { files: 17 } });
    await new Promise((resolve) => setTimeout(resolve, 160));
  });
  assert.equal(await p.evaluate(() => pending.length), 0);
  await p.evaluate(() => field().dispatchEvent(new CompositionEvent('compositionend')));
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => {
    report({ folders: [] });
    answer(0, [result(3, 'Excluded.txt')]);
  });
  await p.waitFor(() => pending.length === 2);
  assert.equal(await p.evaluate(() => document.body.innerText.includes('Excluded.txt')), false);
  await p.evaluate(() => away());
  await p.waitFor(() => document.body.dataset.page === 'coach');
  await p.evaluate(() => answer(1, [result(4, 'Late.txt')]));
  assert.deepEqual(await p.evaluate(() => [!!field(), document.body.innerText.includes('Late.txt'), calls]), [false, false, []]);
});

test('Enter chooses, arrow keys navigate, Enter opens and Ctrl+Enter reveals the focused file', async (t) => {
  const p = await open(t);
  await p.evaluate(() => input('harvest'));
  await p.keyboard.press('Enter');
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => answer(0, [result(2), result(2, 'Orchard.txt', 'North', 'page 8'), result(7, 'Orchard.txt', 'South')]));
  await p.waitFor(() => document.body.innerText.includes('Orchard.txt'));
  assert.equal(await p.evaluate(() => document.querySelectorAll('#file-matches .row').length), 2);
  assert.match(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), /North/);
  assert.deepEqual(await p.evaluate(() => [calls, !!document.querySelector('#file-matches .sub b'), document.querySelector('#file-matches mark').textContent]), [[], false, 'harvest']);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await reveal(p);
  assert.deepEqual(await p.evaluate(() => calls), [['open', 7], ['reveal', 7]]);
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => field() === document.activeElement), true);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => [document.activeElement === field(), field().value]), [true, 'harvest']);
  await p.keyboard.press('Escape');
  assert.deepEqual(await p.evaluate(() => [field().value, pending.length, document.querySelectorAll('#file-matches .row').length]), ['', 1, 0]);
});

test('a retry keeps the search local and finishing a scan updates an empty result exactly once', async (t) => {
  const p = await open(t);
  await p.evaluate(() => input('daily'));
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => answer(0, null));
  await p.waitFor(() => document.querySelector('.trouble .main'));
  await p.evaluate(() => document.querySelector('.trouble .main').click());
  await p.waitFor(() => pending.length === 2);
  await p.evaluate(() => { report({ status: { state: 'reading', done: 2, total: 20 } }); answer(1, []); });
  await p.waitFor(() => document.querySelector('.empty'));
  await p.evaluate(() => {
    report({ status: { state: 'reading', done: 4 } });
    report({ status: { state: 'idle', files: 29 } });
    report({ status: { state: 'idle', files: 29 } });
  });
  await p.waitFor(() => pending.length === 3);
  await p.evaluate(() => answer(2, [result(8, 'Daily report.pdf')]));
  await p.waitFor(() => document.body.innerText.includes('Daily report.pdf'));
  assert.deepEqual(await p.evaluate(() => [pending.map((r) => r.text), calls]), [['daily', 'daily', 'daily'], []]);
});

test('index progress preserves focus and never reports a failed speed-up as a success', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    report({ status: { state: 'reading', done: 1, total: 200 } });
    document.querySelector('[aria-label="Look in Documents"]').focus();
    report({ status: { done: 15, files: 64 }, folders: [{ dir: 'C:\\Users\\test\\Documents', name: 'Documents', count: 64, on: true }] });
  });
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Look in Documents');
  await p.evaluate(() => [...document.querySelectorAll('.btn')].find((b) => b.textContent === 'Go faster').click());
  await p.waitFor(() => !document.getElementById('toast').hidden);
  assert.equal(await p.evaluate(() => document.getElementById('toast').textContent), 'Reading paused.');
});

test('slow file actions cannot be repeated and a failure offers a way to check again', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { window.hold = true; input('moved'); });
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => answer(0, [result(2)]));
  await p.waitFor(() => document.querySelector('[aria-keyshortcuts="Enter"]'));
  await p.evaluate(() => {
    const button = document.querySelector('[aria-keyshortcuts="Enter"]');
    button.click();
    button.click();
  });
  assert.deepEqual(await p.evaluate(() => calls), [['open', 2]]);
  await p.evaluate(() => resume());
  await p.waitFor(() => !document.querySelector('#toast').hidden);
  assert.match(await p.evaluate(() => document.querySelector('#toast').textContent), /moved.*[Cc]heck/);
  await p.evaluate(() => document.querySelector('#toast button').click());
  assert.equal(await p.evaluate(() => calls.at(-1)[0]), 'refresh');
});

test('narrow, enlarged Files rows retain named controls, highlights and readable text without horizontal overflow', async (t) => {
  const p = await open(t, 400, { contrast: 'high' });
  await p.evaluate(() => input('travel'));
  await p.waitFor(() => pending.length === 1);
  await p.evaluate(() => answer(0, [result(1, 'Travel' + '2026budget'.repeat(8) + '.xlsx', 'Customer A › Accounting'), result(2, 'Travel costs.txt')]));
  await p.waitFor(() => document.body.innerText.includes('Travel costs.txt'));
  await settle(p);
  assert.equal(await p.evaluate(() => document.querySelector('#file-matches .title mark')?.textContent), 'Travel');
  const { small, cut, wide, words } = await p.evaluate(look);
  assert.deepEqual((await nameless(p)).bad, []);
  assert.deepEqual(await faint(p, await browser.page(t), words, 7), []);
  assert.deepEqual(small, []);
  assert.deepEqual(cut, []);
  assert.ok(wide <= 1, 'overflow by ' + wide);
});
