'use strict';
// Headless Workshop with synthetic job updates. No real windows, profile or browser service.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');

function preload(ease) {
  const heard = {};
  window.job = (id, state, extras = {}) => ({ id, title: id, state, kind: 'think', steps: [], after: [], usd: 0, can: { pause: true, tell: true }, ...extras });
  window.snapshot = (revision, jobs, ask = null, past = []) => ({ revision, jobs, ask, past, lanes: 2, going: 1, active: true });
  const initial = snapshot(1, [job('Summary', 'after', { after: ['Source A', 'Source B'] }), job('Source A', 'paused'), job('Source B', 'paused')]);
  window.update = (...args) => heard['home:event'].forEach((fn) => fn({ page: 'crew', data: snapshot(...args) }));
  window.calls = [];
  window.pick = (id) => document.querySelector('[data-id="' + id + '"] .cw-pick').click();
  window.bobApi = {
    ease, on: (name, fn) => (heard[name] ||= []).push(fn), send() {},
    async invoke(channel, { page, name, data } = {}) {
      if (channel === 'settings:get') return { look: 'dark', motion: 'less', accent: 'blue' };
      if (page === 'home' && name === 'start') return { page: 'crew', pages: ['crew'], state: { state: 'ready' } };
      if (page === 'home' && name === 'there') window.ready = true;
      if (page === 'crew' && name === 'state') return { ok: true, value: structuredClone(initial) };
      if (page === 'crew' && name !== 'look') {
        calls.push([name, data]);
        if (name === 'pause') return new Promise((resolve) => { window.delayed = () => resolve({ ok: true, value: initial }); });
      }
      return { ok: true };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t, width = 1160) {
  const p = await browser.page(t);
  await p.open('home', width, 780, preload, easeOf({ motion: 'less', contrast: 'high', textSize: width === 400 ? 200 : 100 }, {}, { zoomed: true }));
  await p.waitFor(() => document.querySelector('.cw-about h2'));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

test('Workshop shows both blockers, accounts for paused jobs and can jump to the one to resume', async (t) => {
  const p = await open(t, 400);
  const summary = await p.evaluate(() => document.querySelector('.cw-line').innerText);
  assert.match(summary, /2 paused/);
  assert.match(summary, /1 waiting/);
  assert.doesNotMatch(summary, /Nothing is going on/);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cw-links button')].map((b) => b.textContent)), ['Source A', 'Source B']);
  await p.evaluate(() => document.querySelector('.cw-links button').click());
  assert.equal(await p.evaluate(() => document.querySelector('.cw-about h2').textContent), 'Source A');
  assert.match(await p.evaluate(() => document.querySelector('.cw-side').innerText), /1 dependent job/i);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cw-line, .cw-links, .cw-card, .cw-keys')].filter((el) =>
    el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth).map((el) => el.className)), []);
});

test('a question is shown only with its owner while another job has an active draft', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    pick('Source A');
    const field = document.querySelector('.cw-tell input');
    field.focus();
    field.value = 'Keep this draft';
    update(2, [job('Source A', 'working'), job('Send', 'asking')], { id: 18, job: 'Send', question: 'Send the letter?' });
  });
  assert.deepEqual(await p.evaluate(() => [document.activeElement.value, document.querySelector('.cw-question').hidden]), ['Keep this draft', true]);
  await p.evaluate(() => document.querySelector('.cw-attention').click());
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.cw-about h2').textContent, document.querySelector('.cw-question b').textContent]), ['Send', 'Send the letter?']);
  await p.evaluate(() => document.querySelector('.cw-question .main').click());
  assert.deepEqual(await p.evaluate(() => calls), [['answer', { id: 18, yes: true }]]);
  await p.evaluate(() => pick('Source A'));
  assert.equal(await p.evaluate(() => document.querySelector('.cw-tell input').value), 'Keep this draft');
});

test('a late control response cannot revive a stopped job or replace a newer approval', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    document.querySelector('.cw-keys .btn:not(.danger)').click();
    update(3, [job('Current', 'asking')], { id: 4, job: 'Current', question: 'Continue?' });
    delayed();
  });
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.cw-about h2').textContent, document.querySelector('.cw-question b')?.textContent]), ['Current', 'Continue?']);
});

test('the last live job keeps its earlier steps visible and unsafe retries are absent', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    window.past = ['Narrowed', 'Interrupted', 'Retryable'].map((name, i) => job(name, 'failed', { group: 7, over: Date.now(), ms: 88, line: 'Stopped.', noReplay: i === 0, retryBlocked: i === 1 }));
    update(2, [job('Independent', 'working', { group: 7 })], null, past);
  });
  assert.equal(await p.evaluate(() => document.querySelector('.cw-all').hidden), false);
  await p.evaluate(() => update(3, [], null, past));
  assert.equal(await p.evaluate(() => document.querySelectorAll('.rs-card').length), 0, 'what is over lies folded away');
  assert.match(await p.evaluate(() => document.querySelector('.cw-over summary').innerText), /3 finished jobs/);
  await p.evaluate(() => document.querySelector('.cw-over > summary').click());
  await p.waitFor(() => document.querySelectorAll('.rs-card').length === 3);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.rs-card')].filter((c) => c.innerText.includes('Try again')).map((c) => c.dataset.id)), ['Retryable']);
});

test('a draft needing a final press and a partial report are labelled and open the right browser result', async (t) => {
  const p = await open(t);
  await p.evaluate(() => {
    const result = { group: 7, over: Date.now(), ms: 88, wish: 'Review my options' };
    update(2, [], null, [job('Browser', 'done', { ...result, ready: true, web: 'page-12' }), job('Report', 'done', { ...result, partial: true })]);
  });
  const words = () => p.evaluate(() => [...document.querySelectorAll('.rs-group')].map((e) => e.innerText).join('\n'));
  assert.match(await words(), /needs you/i, 'that one is in the open');
  assert.doesNotMatch(await words(), /partial/i);
  await p.evaluate(() => document.querySelector('.cw-over > summary').click());
  await p.waitFor(() => document.querySelectorAll('.rs-card').length === 2);
  assert.doesNotMatch(await words(), /Both done/);
  assert.match(await words(), /partial/i);
  await p.evaluate(() => [...document.querySelectorAll('.rs-card button')].find((x) => x.textContent === 'View').click());
  assert.deepEqual(await p.evaluate(() => calls), [['show', 'page-12']]);
});
