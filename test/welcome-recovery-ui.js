// Only the welcome page, in offline Chromium with pretend key checks and no microphone.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look, nameless } = require('./access-checks');

function preload({ settings, ease }) {
  const listeners = {};
  window.checks = [];
  window.exits = [];
  window.runs = [];
  window.changes = [];
  window.tried = (tried) => listeners['home:event']({ page: 'welcome', data: { tried, text: 'Worked.' } });
  window.mics = 0;
  window.saved = () => Object.assign(settings, { hasKey: true, keyHint: '…1234' });
  window.reloadWelcome = () => listeners['home:go']('welcome');
  Object.defineProperty(navigator, 'mediaDevices', { value: {
    getUserMedia() { window.mics++; throw new DOMException('Synthetic', 'NotFoundError'); },
  } });
  window.bobApi = {
    ease, send() {}, on(channel, fn) { listeners[channel] = fn; },
    async invoke(channel, data) {
      if (channel === 'settings:get') {
        if (window.delayGet) return new Promise((resolve, reject) => { window.refresh = { resolve, reject }; });
        return { ...settings };
      }
      if (channel === 'settings:key') return new Promise((resolve, reject) => window.checks.push({ data, resolve, reject }));
      if (channel === 'settings:set') return new Promise((resolve, reject) => window.changes.push({ data, resolve, reject }));
      if (channel !== 'home:call') throw Error(channel);
      if (data.name === 'start') return { page: 'welcome', pages: ['welcome'], state: { state: 'ready' } };
      if (data.name === 'there') { window.ready = true; return 'welcome'; }
      if (data.name === 'done') return new Promise((resolve, reject) => window.exits.push({ resolve, reject }));
      if (data.name === 'run') return new Promise((resolve, reject) => window.runs.push({ text: data.data, resolve, reject }));
      return { ok: true, value: data.name === 'canWake' };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t, saved = false, look = 'dark', zoom = 1) {
  const p = await browser.page(t);
  const settings = { look, accent: '#FFB020', hasKey: saved, keyHint: '…1234', shortcut: 'Control+Shift+Space', voice: 'natural' };
  const ease = { text: 1, factor: zoom, motion: 'less', contrast: zoom === 2 ? 'high' : 'auto' };
  await p.open('home', 1120 / zoom, 820 / zoom, preload, { settings, ease });
  await p.evaluate(async () => { await document.fonts.ready; });
  return p;
}

const field = '.stepIn input[type=password]', save = '.stepIn form button', next = '.next button:last-child', back = '.next button:first-child';
const focus = (p, selector) => p.evaluate((s) => document.querySelector(s).focus(), selector);
const focused = (p, selector) => p.evaluate((s) => document.activeElement.matches(s), selector);
const press = (p, key = 'Enter') => p.keyboard.press(key);
const click = (p, selector) => p.evaluate((s) => document.querySelector(s).click(), selector);
const message = (p) => p.evaluate(() => document.querySelector('.stepIn [role=status]').textContent);
const draft = (p) => p.evaluate(() => document.querySelector('.stepIn input[type=password]').value);
async function submit(p) {
  await focus(p, field);
  await p.type('PRIVATE');
  await press(p);
}

test('rejected check and settings refresh both allow retry without exposing the key', async (t) => {
  const p = await open(t);
  await submit(p);
  await p.evaluate(() => window.checks[0].reject(Error('PRIVATE')));
  assert.equal(await p.evaluate(() => document.querySelector('.stepIn form button').disabled), false);
  assert.match(await message(p), /try again/i);
  assert.equal(await draft(p), 'PRIVATE');
  await press(p);
  await p.evaluate(() => { window.delayGet = true; window.checks[1].resolve({ ok: true }); });
  await p.waitFor(() => window.refresh);
  await p.evaluate(() => document.querySelector('.stepIn form').requestSubmit());
  assert.equal(await p.evaluate(() => window.checks.length), 2);
  await p.evaluate(() => { window.delayGet = false; window.refresh.reject(Error('PRIVATE')); });
  assert.match(await message(p), /try again/i);
  assert.equal(await draft(p), 'PRIVATE');
  assert.equal(await focused(p, field), true);
  await press(p);
  await p.evaluate(() => { window.saved(); window.checks[2].resolve({ ok: true }); });
  assert.equal(await draft(p), '');
  assert.equal(await focused(p, next), true);
  assert.doesNotMatch(await p.evaluate(() => document.body.outerHTML), /PRIVATE/);
  assert.deepEqual(p.errors, []);
});

test('a new edit survives a late check and a late settings read, including a change back to the same text', async (t) => {
  const p = await open(t);
  await submit(p);
  await p.type('-edit');
  await p.evaluate(() => { window.saved(); window.checks[0].resolve({ ok: true }); });
  assert.equal(await draft(p), 'PRIVATE-edit');
  assert.equal(await focused(p, field), true);
  assert.equal(await p.evaluate(() => document.querySelector('.next .main') === null), true);
  await press(p);
  await p.evaluate(() => { window.delayGet = true; window.checks[1].resolve({ ok: true }); });
  await p.waitFor(() => window.refresh);
  await p.evaluate(() => document.activeElement.select());
  await p.type('PRIVATE-edit');
  await p.evaluate(() => window.refresh.resolve(window.saved()));
  assert.equal(await draft(p), 'PRIVATE-edit');
  assert.equal(await focused(p, field), true);
  assert.doesNotMatch(await message(p), /works|PRIVATE/);
  assert.deepEqual(p.errors, []);
});

test('a late saved-key recheck cannot take focus on another step or a new visit', async (t) => {
  const p = await open(t, true, 'light');
  await submit(p);
  await click(p, next);
  await press(p, 'Tab');
  await p.evaluate(() => { window.where = document.activeElement; window.checks[0].resolve({ ok: true }); });
  assert.equal(await p.evaluate(() => document.activeElement === window.where && !!document.querySelector('.meter')), true);
  await click(p, back);
  await submit(p);
  await p.evaluate(() => { window.delayGet = true; window.checks[1].resolve({ ok: true }); });
  await p.waitFor(() => window.refresh);
  await click(p, next);
  await click(p, back);
  await p.evaluate(() => { window.delayGet = false; window.refresh.resolve({ hasKey: false }); });
  assert.equal(await focused(p, 'h1'), true);
  assert.equal(await p.evaluate(() => !!document.querySelector('.next .main')), true);
  await submit(p);
  await p.evaluate(() => window.reloadWelcome());
  await p.evaluate(() => window.checks[2].reject(Error('PRIVATE')));
  assert.equal(await focused(p, 'h1'), true);
  assert.deepEqual(p.errors, []);
});

test('key feedback distinguishes rejection, no credit and typing only, without quoting service details', async (t) => {
  const p = await open(t);
  await click(p, next);
  assert.equal(await focused(p, field), true);
  assert.equal(await p.evaluate(() => window.checks.length), 0);
  await p.type('PRIVATE');
  await click(p, next);
  await p.evaluate(() => window.checks[0].resolve({ ok: false, code: 'auth', message: 'PRIVATE' }));
  assert.match(await message(p), /didn’t accept/i);
  assert.equal(await draft(p), 'PRIVATE');
  assert.equal(await focused(p, '[aria-invalid=true]'), true);
  await press(p);
  await p.evaluate(() => { window.saved(); window.checks[1].resolve({ ok: false, saved: true, code: 'quota', message: 'PRIVATE' }); });
  assert.match(await message(p), /saved.*credit/i);
  assert.equal(await draft(p), '');
  assert.equal(await focused(p, field), true);
  await press(p);
  await focus(p, '.ez-open');
  await p.evaluate(() => window.checks[2].resolve({ ok: true, but: 'PRIVATE' }));
  assert.match(await message(p), /can’t listen.*type/i);
  assert.equal(await focused(p, '.ez-open'), true);
  assert.doesNotMatch(await p.evaluate(() => document.body.outerHTML), /PRIVATE/);
  assert.deepEqual(p.errors, []);
});

test('arrows and switches recover the last saved choice after rejected and failed writes', async (t) => {
  const p = await open(t, true);
  await click(p, next);
  const radio = '[role=radio][tabindex="0"][aria-checked=true]', wake = '[role=switch]';
  await focus(p, radio);
  await press(p, 'ArrowDown');
  await press(p, 'ArrowDown');
  await p.evaluate(() => window.changes[0].resolve({}));
  await p.evaluate(() => window.changes[1].resolve({ error: 'PRIVATE' }));
  assert.equal(await focused(p, radio), true);
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Windows');
  assert.match(await p.evaluate(() => document.querySelector('.stepIn .bad').textContent), /voice.*try again/i);
  await press(p, 'ArrowDown');
  await focus(p, wake);
  await p.evaluate(() => window.changes[2].reject(Error('PRIVATE')));
  assert.equal(await focused(p, wake), true);
  await press(p);
  await p.evaluate(() => window.changes[3].reject(Error('PRIVATE')));
  assert.equal(await focused(p, '[role=switch][aria-checked=false]'), true);
  await press(p);
  await p.evaluate(() => window.changes[4].resolve({}));
  await click(p, next);
  await click(p, back);
  assert.equal(await p.evaluate((s) => document.querySelector(s).textContent, radio), 'Windows');
  assert.equal(await p.evaluate(() => !!document.querySelector('[role=switch][aria-checked=true]')), true);
  assert.doesNotMatch(await p.evaluate(() => document.body.outerHTML), /PRIVATE/);
  assert.deepEqual(p.errors, []);
});

for (const last of [false, true]) test((last ? 'the final step' : 'Look around first') + ' can retry after a failed save', async (t) => {
  const p = await open(t, last);
  if (last) {
    await click(p, next);
    await click(p, next);
    await press(p, 'Tab');
    await press(p);
    await press(p);
    assert.equal(await p.evaluate(() => window.runs.length), 1);
    await p.evaluate(() => window.runs[0].reject(Error('PRIVATE')));
    assert.match(await message(p), /try again/i);
    await press(p);
    await p.evaluate(() => window.runs[1].resolve({ ok: true, value: { taken: true } }));
    await p.evaluate(() => window.tried(window.runs[1].text));
    assert.match(await message(p), /Worked/);
  } else await submit(p);
  await focus(p, last ? next : back);
  await press(p);
  await press(p);
  assert.equal(await p.evaluate(() => window.exits.length), 1);
  await p.evaluate(() => window.exits[0].resolve({ ok: false, message: 'PRIVATE' }));
  assert.match(await p.evaluate(() => document.querySelector('.stepIn [role=status]:last-child').textContent), /try again/i);
  assert.equal(await focused(p, last ? next : back), true);
  if (!last) {
    await p.evaluate(() => { window.saved(); window.checks[0].resolve({ ok: true }); });
    assert.equal(await draft(p), 'PRIVATE');
    assert.equal(await focused(p, back), true);
  }
  await press(p);
  await p.evaluate(() => window.exits[1].resolve({ ok: true }));
  assert.doesNotMatch(await p.evaluate(() => document.body.outerHTML), /PRIVATE/);
  assert.deepEqual(p.errors, []);
});

test('at 200% in high contrast, Tab reaches visible controls on each step and headings receive focus', async (t) => {
  const p = await open(t, false, 'dark', 2);
  async function step(n, controls) {
    assert.equal(await focused(p, 'h1'), true);
    assert.equal(await p.evaluate(() => document.querySelector('.way').getAttribute('aria-label')), 'Step ' + n + ' of 3');
    assert.deepEqual((await nameless(p)).bad, []);
    const { cut, wide, small } = await p.evaluate(look);
    assert.deepEqual({ cut, wide, small }, { cut: [], wide: 0, small: [] });
    for (const selector of controls) {
      await press(p, 'Tab');
      assert.equal(await focused(p, selector), true, selector);
      const visible = await p.evaluate(() => {
        const el = document.activeElement, r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return el.contains(hit) ? true : [r.top, r.bottom, hit?.className, document.querySelector('.next').getBoundingClientRect().top];
      });
      assert.equal(visible, true, selector + ' obscured at ' + JSON.stringify(visible));
    }
  }
  await step(1, ['.steps-in li:first-child button', '.steps-in li:nth-child(2) button', field, save, back, next]);
  assert.equal(await p.evaluate(() => window.mics), 0);
  await press(p);
  await p.type('PRIVATE');
  await press(p);
  await p.evaluate(() => { window.saved(); window.checks[0].resolve({ ok: true }); });
  assert.equal(await focused(p, next), true);
  await press(p);
  await step(2, ['.meter + .note button', '[role=switch]', '[role=radio]', back, next]);
  await press(p);
  await step(3, ['.says button:first-child', '.says button:nth-child(2)', '.says button:last-child', back, next]);
  assert.equal(await p.evaluate(() => window.mics), 1);
  assert.deepEqual(p.errors, []);
});
