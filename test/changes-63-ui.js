'use strict';
// Exercise the real Home shell with synthetic private-page responses. The
// shared Chrome harness runs standalone. Use BOB_CHANGES_PLAYWRIGHT=1 with
// Playwright on NODE_PATH for a second browser driver over the same checks.
require('./own-home');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULTS } = require('../src/main/settings');
const { easeOf } = require('../src/main/ease');
const { compare } = require('../src/main/changes/compare');
const { draft } = require('../src/main/changes/output');
let browser;

async function playwright() {
  const { chromium } = require('playwright');
  const chrome = await chromium.launch({ executablePath: process.env.BOB_TEST_CHROME, headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  return {
    close: () => chrome.close(),
    async page(t) {
      const page = await chrome.newPage({ offline: true, serviceWorkers: 'block' });
      t.after(() => page.close());
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route('**/*', async (route) => {
        const { origin, pathname } = new URL(route.request().url());
        if (origin !== 'https://bob.invalid' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(pathname)) {
          errors.push('Blocked external request');
          return route.abort();
        }
        const file = path.join(__dirname, '..', pathname.startsWith('/assets/') ? '' : 'src/renderer', pathname);
        if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ path: file });
      });
      return {
        errors, evaluate: (...args) => page.evaluate(...args), waitFor: (fn) => page.waitForFunction(fn, null, { timeout: 6000 }),
        keyboard: page.keyboard, screenshot: () => page.screenshot(),
        async open(name, width, height, setup, data) {
          await page.setViewportSize({ width,height });
          await page.addInitScript(setup, data);
          await page.goto('https://bob.invalid/' + name + '.html');
          await page.waitForFunction(() => window.ready, null, { timeout: 6000 });
        },
      };
    },
  };
}
before(async () => { browser = process.env.BOB_CHANGES_PLAYWRIGHT ? await playwright() : require('./ui-browser').launch(); });
after(() => browser?.close());

function preload({ settings, ease, report, text }) {
  const events = {}, state = { files: [null,null], cloud: true, library: true, mail: false };
  window.calls = [];
  window.emitIntent = (intent) => (events['home:event'] || []).forEach((fn) => fn({ page: 'changes', data: { intent, id: report.id } }));
  window.bobApi = {
    ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'changes', pages: ['start','changes','settings','news','files','connections','writing','history'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'changes') return { ok: true };
      if (req.name === 'enter') return { ok: true, value: 'visit' };
      if (req.name === 'leave') return { ok: true };
      if (req.data.id !== 'visit') throw Error('Unknown private visit');
      const q = req.data.data;
      window.calls.push({ name: req.name, q });
      let value = state;
      if (req.name === 'choose') state.files = ['Project terms.pdf','Updated project terms.docx'].map((name, i) => ({ name, time: 1700000000000 + i * 86400000 }));
      if (req.name === 'compare') value = report;
      if (req.name === 'draft') value = text;
      if (req.name === 'save') value = { name: 'Reviewed.docx' };
      if (req.name === 'preview') value = { token: 'once', shown: report.changes.slice(0, 10), budget: 0.02 };
      if (req.name === 'explain') value = [{ n: 1, text: 'I need to check the new requirement.' }];
      if (req.name === 'reset') state.files = [null,null];
      return { ok: true, value: structuredClone(value) };
    },
  };
}
function fixture() {
  const rows = ['Service agreement', 'Support is available on working days.', 'We may pay $950 by June 15, 2027.',
    'Written notice is required within 14 days.', 'Office hours stay the same.', 'Delivery is included.',
    'We also cover replacement parts.', 'The current rate is guaranteed.', 'This is inert <img src=x onerror=alert(1)> text.'];
  for (let i = 0; i < 60; i++) rows.push('Section ' + (i + 1) + ' remains the same in both versions.');
  const alt = [...rows];
  alt[2] = 'We must pay $1,100 by July 8, 2027.';
  alt[3] = 'Written notice is required within 7 days.';
  alt.splice(6,1);
  alt.push('Additional support is billed separately.');
  const make = (text) => ({ blocks: text.map((s, index) => ({
    text: s, index, where: 'Page ' + (1 + Math.floor(index / 8)), head: !index, scan: index === 3, doubt: index === 3,
  })) });
  const report = { ...compare(make(rows), make(alt)), tracked: false, id: 'review' };
  return { report, text: draft(report,[3]) };
}

for (const [width,look] of [[1390,'dark'],[960,'light'],[460,'dark']]) test('Compare files · linked pages, decisions, draft and excerpt preview · ' + width, async (t) => {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less' };
  await p.open('home',width,900,preload,{ ...fixture(), settings, ease: easeOf(settings,{},{ zoomed: true }) });
  const click = (selector) => p.evaluate((s) => document.querySelector(s).click(),selector);
  const check = async (phase) => {
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    if (process.env.BOB_CHANGES_CAPTURE) fs.writeFileSync(path.join(process.env.BOB_CHANGES_CAPTURE, 'changes-' + phase + '-' + width + '.png'), await p.screenshot());
    assert.deepEqual(p.errors, []);
    assert.deepEqual(await p.evaluate(() => {
      const area = document.querySelector('.changes-page');
      return [area.scrollWidth > area.clientWidth + 2, [...area.querySelectorAll('button,input,textarea,select')].filter((n) =>
        !n.innerText && !n.closest('label') && !n.getAttribute('aria-label')).length, !!area.querySelector('img')];
    }), [false,0,false]);
  };
  await p.waitFor(() => !!document.querySelector('.ch-both'));
  await check('picker');
  await click('.ch-both');
  await p.waitFor(() => document.querySelector('.ch-compare:not(:disabled)'));
  await click('.ch-compare');
  await p.waitFor(() => !!document.querySelector('.ch-row.current'));
  await check('review');
  assert.deepEqual(await p.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const sides = [...q('.ch-row.current').children];
    const left = sides[0].getBoundingClientRect(), right = sides[1].getBoundingClientRect();
    return [q('.ch-cell.old mark.current').textContent,q('.ch-cell.new mark.current').textContent,left.top === right.top,right.x > left.x,
      q('.ch-pages').scrollHeight > q('.ch-pages').clientHeight, !!q('.ch-doubt'), !!q('.ch-card[aria-current]')];
  }), ['may','must',true,true,true,true,true]);
  await click('.ch-card[data-number="3"] button');
  await click('.ch-card[data-number="3"] input');
  assert.match(await p.evaluate(() => document.querySelector('.ch-meter').innerText), /1 kept earlier/);
  await p.evaluate(() => window.emitIntent({action:'save',n:3}));
  await p.waitFor(() => document.querySelector('.ch-status').innerText.includes('Reviewed.docx'));
  assert.deepEqual(await p.evaluate(() => window.calls.find((c) => c.name === 'save').q.omit),[3]);
  await p.evaluate(() => window.emitIntent({action:'draft'}));
  await p.waitFor(() => document.querySelector('.ch-dialog[open] textarea'));
  assert.match(await p.evaluate(() => document.querySelector('.ch-dialog textarea').value),/June 15/);
  await check('draft');
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('.ch-dialog'));
  await click('.ch-decisions > .ch-actions:last-child button');
  await p.waitFor(() => document.querySelector('.ch-excerpt'));
  assert.equal(await p.evaluate(() => calls.filter((c) => c.name === 'explain').length),0);
  await click('.ch-dialog .btn.main');
  await p.waitFor(() => !!document.querySelector('.ch-meaning'));
  await click('.ch-tools .btn:last-child');
  await p.waitFor(() => document.querySelector('.ch-compare:disabled'));
  assert.deepEqual(p.errors,[]);
});
