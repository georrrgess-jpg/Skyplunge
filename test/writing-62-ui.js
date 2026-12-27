'use strict';
require('./own-home');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
let browser;
before(() => { browser = launch(); });
after(() => browser.close());
function preload({ settings, ease }) {
  const state = window.writing = {
    active: false, windows: true, pending: false, shortcut: true, revision: 0,
    prefs: { allowed: [], files: false, cloud: false, learn: false, hold: true, blocked: [], snippets: [], style: '' },
    stats: { taken: 3, shown: 9, usd: 0.0031, local: 7, latency: [70, 30, 150, 485] }, frequent: [],
  };
  const events = {};
  window.requestSession = () => {
    state.pending = true;
    for (const fn of events['home:event']) fn({ page: 'writing', data: { refresh: true } });
  };
  window.bobApi = {
    ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'writing', pages: ['calendar','writing','movies','settings','news','start','dinner','history','paper','connections'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'writing') return { ok: true };
      if (req.name === 'enter') return { ok: true, value: 'here' };
      if (req.name === 'leave') return { ok: true };
      if (req.data.id !== 'here') throw Error('invalid visit');
      if (req.name === 'save') {
        state.revision++;
        state.prefs = req.data.data.prefs;
        state.active = state.pending && req.data.data.start;
        state.pending = false;
      }
      if (req.name === 'stop') state.active = false;
      return { ok: true, value: structuredClone(state) };
    },
  };
}
for (const [width, look] of [[1190, 'dark'],[480, 'light']]) test('Writing · app consent, personal style and activity · ' + look, async (t) => {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await p.open('home', width, 890, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  const click = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
  const tab = (i) => click('.wr-tab:nth-child(' + i + ')');
  const check = async (name) => {
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    if (process.env.BOB_WRITING_CAPTURE) require('fs').writeFileSync(require('path').join(process.env.BOB_WRITING_CAPTURE, 'writing-' + look + '-' + name + '.png'), await p.screenshot());
    assert.deepEqual(p.errors, []);
    assert.deepEqual(await p.evaluate(() => {
      const page = document.querySelector('.writing-page');
      return [page.scrollWidth > page.clientWidth + 1, [...page.querySelectorAll('textarea,input')].filter((n) => !n.closest('label')).length];
    }), [false,0]);
  };
  await p.waitFor(() => document.querySelector('.wr-app'));
  await check('settings');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.wr-app input:checked').length), 0);
  assert.equal(await p.evaluate(() => document.querySelector('[name=files]').disabled), true);
  await click('[name=word]');
  await click('[name=cloud]');
  await click('[name=files]');
  await click('[name=cloud]');
  assert.equal(await p.evaluate(() => document.querySelector('[name=files]').checked), false);
  await tab(2);
  await click('.wr-choice');
  await check('dictation');
  await tab(3);
  await p.evaluate(() => {
    const box = document.querySelector('[name=snippets]');
    box.value = 'Thank you kindly.\nThank you kindly.';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click('.wr-actions [type=submit]');
  await p.waitFor(() => window.writing.revision === 1);
  assert.deepEqual(await p.evaluate(() => [writing.active, writing.prefs.allowed, writing.prefs.snippets, writing.prefs.style, writing.prefs.cloud]), [false,['word'],['Thank you kindly.'],'Casual, no final period',false]);
  await tab(4);
  assert.match(await p.evaluate(() => document.querySelector('.wr-metrics').textContent), /110 ms.*\$0.0031/);
  await check('activity');
  await tab(1);
  await p.evaluate(() => window.requestSession());
  await p.waitFor(() => document.querySelector('.wr-actions [type=submit]').textContent === 'Save and start');
  await click('.wr-actions [type=submit]');
  await p.waitFor(() => document.querySelector('.wr-session button'));
  await click('.wr-session button');
  await p.waitFor(() => !window.writing.active);
  assert.deepEqual(p.errors, []);
});

test('Completion renders as literal text and clears without a page interaction', async (t) => {
  const p = await browser.page(t);
  await p.open('completion', 360, 39, () => {
    window.bobApi = { on(_, fn) { window.offer = fn; }, send(name, value) { if (name === 'signs:prepared') window.ready = true; if (name === 'signs:painted') window.ack = value; } };
  });
  await p.waitFor(() => window.offer != null);
  assert.deepEqual(await p.evaluate(() => {
    window.offer({ id: 14, words: ' the <b>next</b> words', font: 15 });
    return [window.ack, document.querySelector('#words').textContent, document.querySelectorAll('#words b').length, getComputedStyle(document.body).pointerEvents];
  }), [14,' the <b>next</b> words',0,'none']);
  await p.evaluate(() => window.offer(null));
  assert.equal(await p.evaluate(() => document.querySelector('#words').textContent), '');
  assert.deepEqual(p.errors, []);
});
