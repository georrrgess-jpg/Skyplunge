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
function preload({ settings, ease, given }) {
  const state = window.writing = {
    on: false, active: false, refused: '', broken: false, windows: true, key: true, cheap: false, shortcut: true, revision: 0,
    prefs: { allowed: ['word', 'outlook', 'gmail', 'notepad'], files: false, cloud: true, learn: false, hold: true, blocked: [], snippets: [], style: '' },
    stats: { taken: 3, shown: 9, usd: 0.0031 }, page: { usd: 0.0026, pages: 0 }, frequent: [], ...given,
  };
  const events = {};
  window.asked = [];
  window.now = (patch) => { Object.assign(state, patch); for (const fn of events['home:event']) fn({ page: 'writing', data: { refresh: true } }); };
  window.bobApi = {
    ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'writing', pages: ['calendar','writing','movies','settings','news','start','dinner','history','paper','connections'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'writing') return { ok: true };
      if (req.name === 'enter') return { ok: true, value: 'here' };
      if (req.name !== 'view') window.asked.push([req.name, structuredClone(req.data?.data ?? null)]);
      if (req.name === 'leave') return { ok: true };
      if (req.data.id !== 'here') throw Error('invalid visit');
      const { data } = req.data;
      if (req.name === 'turn') state.on = data.on;
      if (req.name === 'save') {
        if (data.revision !== state.revision) return { ok: false, message: 'Reopen Writing to load the current settings.' };
        if (data.prefs.blocked.some((x) => x.includes('/'))) return { ok: false, message: 'Program names, please, such as slack or chrome, with commas between them.' };
        state.revision++;
        state.prefs = data.prefs;
      }
      if (req.name === 'clear') state.frequent = [];
      if (req.name === 'afresh') state.broken = false;
      if (req.name === 'again') state.refused = '';
      return { ok: true, value: structuredClone(state) };
    },
  };
}
const flip = (title) => [...document.querySelectorAll('.writing-page .switch')].find((b) => b.getAttribute('aria-label') === title).click();
async function opened(t, { width = 1190, look = 'dark', given = {} } = {}) {
  const p = await browser.page(t), settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await p.open('home', width, 890, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), given });
  await p.waitFor(() => document.querySelector('.wr-hero'));
  return p;
}
for (const [width, look] of [[1190, 'dark'], [520, 'light']]) test('Writing · one switch, the programs, the style: each change counts at once · ' + look, async (t) => {
  const p = await opened(t, { width, look });
  const text = (sel) => p.evaluate((s) => document.querySelector(s).textContent, sel);
  const check = async () => {
    assert.deepEqual(p.errors, []);
    assert.deepEqual(await p.evaluate(() => {
      const page = document.querySelector('.writing-page');
      return [page.scrollWidth > page.clientWidth + 1, [...page.querySelectorAll('textarea,input')].filter((n) => !n.closest('label')).length, page.querySelectorAll('form, [type=submit]').length];
    }), [false, 0, 0]);
  };
  await check();
  assert.match(await text('.wr-hero'), /When you pause, I send this paragraph to OpenAI and suggest a few words/);
  // The sentence at the top can be tried before anything is on.
  await p.evaluate(() => document.querySelector('.wr-tab').click());
  assert.match(await text('.wr-paper p'), /I’ll read it today and write back tomorrow\.$/);
  assert.deepEqual(await p.evaluate(() => window.asked), []);

  await p.evaluate(flip, 'Suggest words while you write');
  await p.waitFor(() => window.writing.on);
  await p.waitFor(() => /Today I suggested something 9 times, and you took 3\. That cost 0\.3 cents\./.test(document.querySelector('.wr-standing').textContent));
  // Two in a row, faster than an answer comes: both are kept.
  await p.evaluate(flip, 'Word');
  await p.evaluate(flip, 'Everywhere else');
  await p.waitFor(() => window.writing.revision === 2);
  assert.deepEqual(await p.evaluate(() => window.writing.prefs.allowed), ['outlook', 'gmail', 'notepad', 'other']);
  assert.match(await p.evaluate(() => document.querySelector('.writing-page').textContent), /A page that you write costs about 0\.3 cents\./);
  await p.evaluate(flip, 'Better suggestions with OpenAI');
  await p.waitFor(() => !window.writing.prefs.cloud);
  assert.match(await text('.wr-hero'), /nothing leaves this PC/);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.row')].find((r) => r.textContent.startsWith('Use my documents')).checkVisibility()), false);

  const write = (n, words, event) => p.evaluate(([i, w, e]) => {
    const box = document.querySelectorAll('.writing-page :is(textarea, input)')[i];
    box.value = w;
    box.dispatchEvent(new Event('input', { bubbles: true }));
    if (e) box.dispatchEvent(new Event('change', { bubbles: true }));
  }, [n, words, event]);
  await write(0, 'slack, a/b', true);
  await p.waitFor(() => /Program names, please/.test(document.querySelector('.k-wrong')?.textContent));
  await write(0, 'slack, teams, slack', true);
  await p.waitFor(() => window.writing.prefs.blocked.length === 2 && !document.querySelector('.k-wrong'));

  await p.evaluate(() => document.querySelectorAll('.writing-page .tabs button')[1].click());
  await p.evaluate(() => document.querySelector('.wr-tones button').click());
  await p.waitFor(() => window.writing.prefs.style === 'Casual, no final period');
  await write(2, 'Thank you kindly.\nThank you kindly.', false);
  await p.waitFor(() => window.writing.prefs.snippets.length === 1); // by itself, a moment after the last letter
  await check();
});

test('Writing · what stands in the way is said, with the way out of it', async (t) => {
  const p = await opened(t, { given: { on: true } });
  const standing = () => p.evaluate(() => document.querySelector('.wr-standing').textContent);
  const press = (label) => p.evaluate((l) => [...document.querySelectorAll('.writing-page button')].find((b) => b.textContent === l).click(), label);
  await p.evaluate(() => window.now({ refused: 'keys' }));
  await p.waitFor(() => /Another program holds Tab/.test(document.querySelector('.wr-standing').textContent));
  await press('Try again');
  await p.waitFor(() => !/Another program/.test(document.querySelector('.wr-standing').textContent));
  for (const [patch, words] of [[{ key: false }, /Without an OpenAI key/], [{ key: true, cheap: true }, /cheapest way now/], [{ cheap: false, stats: { shown: 0, taken: 0, usd: 0 } }, /It’s on\. Open a document/], [{ on: false }, /^$/]]) {
    await p.evaluate((v) => window.now(v), patch);
    for (let i = 0; i < 40 && !words.test(await standing()); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(await standing(), words);
  }
  // By voice, while the page is open.
  await p.evaluate(() => window.now({ on: true, page: { usd: 0.0019, pages: 4 } }));
  await p.waitFor(() => document.querySelector('.wr-hero .switch').getAttribute('aria-checked') === 'true');
  assert.match(await p.evaluate(() => document.querySelector('.writing-page').textContent), /So far a page that you write costs 0\.2 cents, counted over 4 pages\./);
  await p.evaluate(() => window.now({ broken: true, on: false }));
  await p.waitFor(() => /can’t open what I kept/.test(document.querySelector('.wr-standing').textContent));
  assert.equal(await p.evaluate(() => document.querySelector('.writing-page .tabs').checkVisibility()), false);
  await press('Start afresh');
  assert.ok(!(await p.evaluate(() => window.asked)).some(([n]) => n === 'afresh'), 'not before the second press');
  await p.evaluate(() => [...document.querySelectorAll('.sure .btn')].find((b) => b.textContent === 'Start afresh').click());
  await p.waitFor(() => window.asked.some(([n]) => n === 'afresh'));
  await p.waitFor(() => document.querySelector('.writing-page .tabs').checkVisibility());
  assert.equal(await standing(), '');
  assert.deepEqual(p.errors, []);
});

test('Writing · words that were still being written are kept when the page is left', async (t) => {
  const p = await opened(t);
  await p.evaluate(() => {
    const box = document.querySelectorAll('.writing-page textarea')[1];
    box.value = 'Kind regards from the workshop';
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await p.evaluate(() => { [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === 'Settings').click(); });
  await p.waitFor(() => window.asked.some(([n]) => n === 'leave'));
  assert.deepEqual(await p.evaluate(() => [window.writing.prefs.snippets, window.asked.map(([n]) => n)]), [['Kind regards from the workshop'], ['save', 'leave']]);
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
