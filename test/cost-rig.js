'use strict';
// The page "Cost" in Bob's real window with a pretend week behind it, for coach-ui.js and session-saver-ui.js.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look: inspect, nameless, settle, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease, view }) {
  const events = {}, asked = (window.asked = []);
  window.say = (patch) => { Object.assign(view, patch); for (const fn of events['home:event'] || []) fn({ page: 'coach', data: {} }); };
  window.bobApi = {
    ease, send() {}, on: (key, fn) => (events[key] ||= []).push(fn),
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const key = `${req.page}.${req.name}`;
      if (key === 'home.start') return { page: 'coach', pages: ['start', 'coach', 'settings', 'history'], state: { state: 'ready' } };
      if (key === 'home.there') { window.ready = true; return 'coach'; }
      if (req.page !== 'coach') return { ok: true, value: undefined };
      if (req.name !== 'view') {
        asked.push([req.name, structuredClone(req.data)]);
        if (window.fail) return { ok: false, message: window.fail };
        const { level, only, key: sum, usd } = req.data;
        if (req.name === 'sum') view.sums[sum] = usd;
        else if (only) Object.assign(view, { today: level, level: level || view.usual });
        else Object.assign(view, { today: '', level, usual: level, kept: [] });
        return { ok: true, value: structuredClone(view) };
      }
      const got = structuredClone(view);
      delete view.report;
      if (window.hold) await new Promise((done) => { window.release = done; });
      return { ok: true, value: got };
    },
  };
}
const day = (n) => new Date(Date.UTC(2026, 11, 22 + n, 12)).toISOString().slice(0, 10);
const VIEW = () => ({
  level: 'balanced', usual: 'balanced', today: '', easy: false, awake: true, limit: 5, spent: 0.021, soFar: 0.24, rate: 0.6, natural: false, careful: false, kept: [],
  days: [0.044, 0.081, 0, 0.012, 0.052, 0.034, 0.021].map((usd, i) => ({ day: day(i), usd })), week: [{ kind: 'think', usd: 0.13 }, { kind: 'speak', usd: 0.07 }, { kind: 'search', usd: 0.044 }],
  dearest: [{ text: 'Compare three laptops', usd: 0.014, at: Date.UTC(2026, 11, 27, 12) }, { text: 'Write the invitation', usd: 0.009, at: Date.UTC(2026, 11, 28, 12) }],
  price: { best: 0.35, balanced: 0.244, cheapest: 0.13, plain: 'balanced', mute: false }, sums: { easyAfter: 5, budget: 5, talkLimit: 5 },
});
let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

async function open(t, width, height, look, view = VIEW(), more = {}) {
  const page = await browser.page(t), settings = { ...DEFAULTS, look, motion: 'less', onboarded: true, hasKey: true, ...more };
  await page.open('home', width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), view });
  await page.waitFor(() => document.querySelectorAll('.co-level').length === 3 && document.querySelector('.cost-page'));
  const text = (s) => page.evaluate((q) => document.querySelector(q)?.textContent, s);
  const press = (s) => page.evaluate((q) => { const el = document.querySelector(q); el.focus({ preventScroll: true }); el.click(); }, s);
  const good = async () => {
    await settle(page);
    const seen = await page.evaluate(inspect);
    assert.deepEqual((await nameless(page)).bad, []);
    assert.deepEqual(seen.small, []);
    assert.deepEqual(seen.cut, []);
    assert.ok(seen.wide <= 1);
    assert.deepEqual(await faint(page, reader, seen.words), []);
    assert.deepEqual(page.errors, []);
  };
  return { page, text, press, good, asked: () => page.evaluate(() => window.asked) };
}
module.exports = { open, VIEW, settle };
