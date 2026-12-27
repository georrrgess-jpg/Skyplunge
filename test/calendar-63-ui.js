'use strict';
// Home with synthetic local events. Tests use the same offline Chrome bridge
// as the other Home pages, including when no Playwright package is installed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { defaults } = require('../src/main/calendar/events');

function preload({ settings, ease, prefs }) {
  const events = {}, date = '2034-05-17';
  const at = (day, time) => +new Date(day + 'T' + time);
  const items = ['Opening meeting', 'Studio time'].map((title, i) => ({
    title, id: String(i), color: i ? 'teal' : 'purple', day: date, time: i ? '10:30' : '10:00', minutes: 60, repeat: 'once',
  }));
  let revision = 0;
  window.expire = () => (events['home:event'] || []).forEach((fn) => fn({ page: 'calendar', data: { expired: true } }));
  window.bobApi = { ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'calendar', pages: ['calendar', 'settings', 'start', 'news'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'calendar') return { ok: true };
      if (req.name === 'enter') return { ok: true, value: 'sample' };
      if (req.name === 'leave') return { ok: true };
      const data = req.data.data;
      if (req.name === 'preferences') {
        if (data.revision !== revision) throw Error('stale');
        prefs = data.prefs;
        revision++;
        return { ok: true };
      }
      if (req.name !== 'view') throw Error(req.name);
      const { day = date, mode = 'week' } = data;
      const first = prefs.first < 0 ? 0 : prefs.first;
      const d = new Date(day + 'T00:00');
      if (mode === 'week') d.setDate(d.getDate() - (d.getDay() + 7 - first) % 7);
      const dates = items.map((item) => {
        const start = at(item.day, item.time);
        return { id: item.id, start, end: start + 3600000, conflict: true };
      });
      const plan = { start: at(day, '09:00'), end: at(day, '17:00'),
        gaps: [{ start: at(day, '09:00'), end: at(day, '10:00') }, { start: at(day, '11:30'), end: at(day, '17:00') }] };
      return { ok: true, value: structuredClone({ revision, color: 'teal', day, mode, prefs, items, dates, plan, first, from: +d, count: mode === 'day' ? 1 : 7 }) };
    },
  };
}
const browserOptions = (look) => {
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less', browsers: ['chrome'] };
  return { prefs: defaults, settings, ease: easeOf(settings, {}, { zoomed: true }) };
};

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
for (const [width, look] of [[1220, 'dark'], [480, 'light']]) test('Day view, openings, shortcuts and preferences · ' + look, async (t) => {
  const p = await browser.page(t);
  await p.open('home', width, 870, preload, browserOptions(look));
  const click = (selector) => p.evaluate((s) => document.querySelector(s).click(), selector);
  const press = (k) => p.keyboard.press(k);
  const check = async () => {
    assert.deepEqual(p.errors, []);
    assert.equal(await p.evaluate(() => {
      const root = document.querySelector('dialog[open]') || document.querySelector('.calendar-page');
      return root.scrollWidth <= root.clientWidth + 2;
    }), true);
  };
  await p.waitFor(() => document.querySelector('.cal-week .cal-number'));
  await p.evaluate(() => document.querySelector('.cal-selected .cal-number').focus());
  await press('Home');
  await p.waitFor(() => document.activeElement.dataset.date === '2034-05-14');
  await press('End');
  await p.waitFor(() => document.activeElement.dataset.date === '2034-05-20');
  await click('[data-date="2034-05-17"]');
  await p.waitFor(() => document.activeElement.dataset.date === '2034-05-17');
  await press('Enter');
  await p.waitFor(() => document.querySelectorAll('.cal-single .cal-gap').length === 2);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cal-warning').length), 2);
  await check();
  await click('.cal-settings summary');
  await p.evaluate(() => {
    const form = document.querySelector('.cal-prefs');
    for (const [name, v] of Object.entries({ first: 1, minutes: 30, density: 'compact', clock: '24' })) form.elements[name].value = String(v);
    form.requestSubmit();
  });
  await p.waitFor(() => document.querySelector('.calendar-page').dataset.density === 'compact');
  assert.match(await p.evaluate(() => document.querySelector('.cal-gap').textContent), /09:00/);
  await check();
  await click('.cal-settings summary');
  await click('.cal-gap');
  await p.waitFor(() => document.activeElement.name === 'title');
  assert.deepEqual(await p.evaluate(() => ['day', 'time', 'minutes'].map((name) => document.querySelector('.cal-form').elements[name].value)), ['2034-05-17', '09:00', '30']);
  await p.type('a new day');
  await check();
  await press('Escape');
  await p.evaluate(() => document.querySelector('.cal-controls h2').focus());
  await press('/');
  await p.waitFor(() => document.activeElement.type === 'search');
  await p.type('studio');
  await p.waitFor(() => document.querySelectorAll('.cal-result').length === 1);
  await press('Escape');
  await p.waitFor(() => document.querySelector('.cal-single'));
  await p.evaluate(() => document.querySelector('.cal-controls h2').focus());
  await press('w');
  await p.waitFor(() => document.querySelector('.cal-week .cal-number')?.dataset.date === '2034-05-15');
  await press('d');
  await p.waitFor(() => document.querySelector('.cal-single'));
  await press('?');
  await p.waitFor(() => document.querySelector('.cal-shortcuts'));
  await check();
  await p.evaluate(() => expire());
  assert.equal(await p.evaluate(() => !!document.querySelector('.cal-card, .cal-gap, dialog[open]')), false);
  await check();
});
