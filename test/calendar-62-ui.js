'use strict';
// Exercise the actual Home page in the offline browser with private sample data.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
function preload({ settings, ease }) {
  const events = {};
  const d = new Date(), key = (day) => [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
  window.today = key(d);
  window.tell = (data) => (events['home:event'] || []).forEach((fn) => fn({ page: 'calendar', data }));
  window.items = ['Morning walk', 'Piano lesson', 'Dinner with friends', 'Library', 'Team check-in', 'Museum day', 'Plant sale', 'Swim practice'].map((title, i) => ({
    id: 'item' + i, title, day: i < 2 ? today : key(new Date(d.getFullYear(), d.getMonth(), i * 4 - 3)),
    time: ['08:00','10:30','19:00','09:30','14:30','11:00','','16:00'][i], minutes: 60,
    color: ['teal','purple','orange','rose','blue','green','gold','blue'][i], repeat: 'once', alert: i ? null : 10,
  }));
  let color = 'blue', revision = 0;
  window.bobApi = {
    ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'calendar', pages: ['calendar', 'settings', 'news', 'start', 'dinner', 'history', 'paper', 'connections'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'calendar') return { ok: true };
      if (req.name === 'enter') return { ok: true, value: 'visit' };
      if (req.name === 'leave') return { ok: true };
      const data = req.data.data;
      if (req.name === 'view') {
        const { day = today, mode = 'month', first } = data, firstDay = new Date(day + 'T00:00:00');
        if (mode === 'month') firstDay.setDate(1);
        if (mode !== 'agenda') firstDay.setDate(firstDay.getDate() - (firstDay.getDay() + 7 - first) % 7);
        const dates = items.map(({ id, day, time }) => ({ id, start: +new Date(day + 'T' + (time || '00:00')) }));
        const end = new Date(day + 'T00:00:00');
        end.setMonth(end.getMonth() + 1, 1);
        const monthSize = Math.ceil(Math.round((end - firstDay) / 86400e3) / 7) * 7;
        return { ok: true, value: structuredClone({ revision, day, mode, color, count: mode === 'month' ? monthSize : mode === 'week' ? 7 : 30,
          from: +firstDay, tasks: true, linked: true, items, dates }) };
      }
      if (req.name === 'sources') return { ok: true, value: { dates: [] } };
      if (data.revision !== revision) throw Error('stale');
      revision++;
      if (req.name === 'save') items = [...items.filter((x) => x.id !== data.item.id), { ...data.item, id: data.item.id || 'new' }];
      if (req.name === 'remove') items = items.filter((x) => x.id !== data.id);
      if (req.name === 'color') color = data.color;
      return { ok: true };
    },
  };
}

for (const [width, look] of [[1150, 'dark'], [480, 'light']]) test('Calendar in Home · ' + look, async (t) => {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less', browsers: ['chrome'] };
  await p.open('home', width, 840, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  const click = (selector) => p.evaluate((s) => document.querySelector(s).click(), selector);
  const button = (text) => p.evaluate((s) => [...document.querySelectorAll('dialog button')].find((b) => b.textContent === s).click(), text);
  const check = async (name) => {
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    if (process.env.BOB_CALENDAR_CAPTURE) fs.writeFileSync(path.join(process.env.BOB_CALENDAR_CAPTURE, 'calendar-62-' + look + '-' + name + '.png'), await p.screenshot());
    assert.deepEqual(p.errors, []);
    const problems = await p.evaluate(() => {
      const root = document.querySelector('dialog[open]') || document.querySelector('.calendar-page');
      const unnamed = [...root.querySelectorAll('button,input,select,textarea')].filter((n) => !n.textContent.trim() && !n.getAttribute('aria-label') && !n.closest('label'));
      return [root.scrollWidth > root.clientWidth + 2, unnamed.map((n) => n.outerHTML.slice(0, 95))];
    });
    assert.deepEqual(problems, [false, []]);
  };
  await p.waitFor(() => [28, 35, 42].includes(document.querySelectorAll('.cal-number').length));
  await check('month');
  const moved = await p.evaluate(() => {
    const from = [...document.querySelectorAll('.cal-day .cal-card')].find((node) => node.textContent.includes('Morning walk'));
    const to = document.querySelector('.cal-cell:not(.cal-out,.cal-selected)');
    const dataTransfer = new DataTransfer();
    from.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    to.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer }));
    to.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
    return { target: to.querySelector('.cal-number').dataset.date, plain: dataTransfer.getData('text/plain') };
  });
  assert.equal(moved.plain, '');
  assert.equal(await p.evaluate(() => items.find((item) => item.id === 'item0').day), moved.target);
  await click('.cal-arrows button:nth-child(2)');
  await p.evaluate(() => document.querySelector('.cal-selected button').focus());
  await p.keyboard.press('ArrowDown');
  await p.waitFor(() => document.activeElement.dataset.date && document.activeElement.dataset.date !== today);
  await click('.cal-new');
  await p.waitFor(() => document.activeElement.name === 'title');
  await p.type('Visit the gallery');
  await click('.cal-form [data-hue=orange]');
  await check('editor');
  await button('Save event');
  await p.waitFor(() => !document.querySelector('dialog[open]') && items.some((item) => item.title === 'Visit the gallery' && item.color === 'orange'));
  await click('[data-mode=week]');
  await p.waitFor(() => document.querySelectorAll('.cal-week .cal-col').length === 7);
  await check('week');
  await click('[data-mode=agenda]');
  await p.waitFor(() => document.querySelector('.cal-agenda .cal-card'));
  await p.evaluate(() => document.querySelector('.cal-toolbar input').focus());
  await p.type('gallery');
  await p.waitFor(() => document.querySelectorAll('.cal-result').length === 1);
  await click('.cal-result .cal-card');
  await button('Delete');
  assert.equal(await p.evaluate(() => document.querySelectorAll('dialog[open]').length), 2);
  await p.keyboard.press('Escape');
  await p.waitFor(() => document.querySelectorAll('dialog[open]').length === 1);
  await button('Delete');
  await button('Delete event');
  await p.waitFor(() => !document.querySelector('dialog[open]') && !items.some((item) => item.id === 'new'));
  await click('.cal-customize');
  await click('dialog[open] [data-hue=purple]');
  await check('customize');
  await button('Save');
  await p.waitFor(() => document.querySelector('.calendar-page').dataset.hue === 'purple');
  await check('colors');
  await click('.cal-new');
  await p.evaluate(() => tell({ expired: true }));
  assert.equal(await p.evaluate(() => !!document.querySelector('.cal-card, dialog[open], .cal-form')), false);
  assert.deepEqual(p.errors, []);
});
