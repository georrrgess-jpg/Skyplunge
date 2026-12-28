'use strict';
// The hours of the day and the week: every event as long as it takes, moved and stretched by hand and by keyboard, and taken
// back at a word. The real events store (src/main/parts/calendar.js) is behind the real page.
require('./own-home');
const { launch } = require('./ui-browser');
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const setup = require('../src/main/parts/calendar');

const DAY = '2034-05-17'; // a Wednesday, so that no clock of this machine has a say
let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

function preload({ settings, ease }) {
  const events = {}, waiting = new Map();
  let n = 0;
  window.asked = [];
  window.answer = (id, value, error) => { waiting.get(id)(error ? { ok: false, message: error } : { ok: true, value }); waiting.delete(id); };
  window.bobApi = { ease, on(name, fn) { (events[name] ||= []).push(fn); }, send() {},
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      if (req.page === 'home' && req.name === 'start') return { page: 'calendar', pages: ['calendar', 'settings', 'start', 'news'], state: { state: 'ready' } };
      if (req.page === 'home' && req.name === 'there') window.ready = true;
      if (req.page !== 'calendar') return { ok: true };
      return new Promise((yes) => { waiting.set(++n, yes); window.asked.push({ id: n, name: req.name, data: req.data === undefined ? null : req.data }); });
    } };
}

/** The page, with the calendar part answering what it asks. */
async function open(t, { width = 1220, look = 'light', items = [], linked = [], prefs = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-hours-')), quits = [];
  t.after(() => { for (const f of quits) f(); fs.rmSync(dir, { recursive: true, force: true }); });
  let cal;
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true });
  setup({
    app: { getPath: () => dir }, settings: { key: () => 'sample' }, talk: Object.assign(new EventEmitter(), { use() {} }), onQuit: (f) => quits.push(f),
    parts: linked.length ? { connections: { has: () => true, calendars: { accounts: () => [{ id: 'g' }], list: async () => ({ failed: [], events: linked }) } } } : {},
    home: { page: (_, handlers) => { cal = handlers; }, tell() {}, window: () => win, open() {} },
    electron: { safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } },
  });
  const id = cal.enter(), main = (name, data = {}) => cal[name]({ id, data });
  if (Object.keys(prefs).length) { const v = main('view'); main('preferences', { revision: v.revision, prefs: { ...v.prefs, ...prefs } }); }
  for (const item of items) main('save', { revision: main('view').revision, item: { minutes: 60, color: 'blue', repeat: 'once', alert: null, day: DAY, ...item } });
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look, onboarded: true, hasKey: true, motion: 'less', browsers: ['chrome'] };
  let over = false, visit;
  t.after(() => { over = true; });
  (async () => {
    while (!over) {
      const asked = await p.evaluate(() => window.asked?.splice(0) || []).catch(() => []);
      for (const a of asked) {
        let value, error = null;
        try { value = await cal[a.name](a.data ?? undefined); if (a.name === 'enter') visit = value; } catch (e) { error = e.message; }
        await p.evaluate(([i, v, e]) => window.answer(i, v, e), [a.id, value === undefined ? null : value, error]).catch(() => {});
      }
      await new Promise((go) => setTimeout(go, 15));
    }
  })();
  await p.open('home', width, 900, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  const kept = () => cal.view({ id: visit, data: { day: DAY, mode: 'month' } }).items; // as it is on the disk
  const go = async (mode, day = DAY) => {
    await p.waitFor(() => document.querySelector('.cal-board > *'));
    await p.evaluate(([m, d]) => {
      const box = document.querySelector('.cal-toolbar input[type=date]');
      box.value = d;
      box.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('[data-mode=' + m + ']').click();
    }, [mode, day]);
    await p.waitFor(() => document.querySelector('.cal-hours'));
    await pause(120);
  };
  const cdp = p.context().newCDPSession();
  const mouse = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const drag = async (from, to, { drop = true } = {}) => {
    await mouse('mousePressed', ...from);
    for (let i = 1; i <= 4; i++) await mouse('mouseMoved', from[0] + (to[0] - from[0]) * i / 4, from[1] + (to[1] - from[1]) * i / 4);
    if (drop) await mouse('mouseReleased', ...to);
  };
  const key = async (key, code, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, modifiers }); };
  const see = (selector) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, selector);
  const until = async (fn, what) => { for (let i = 0; i < 120; i++) { if (await fn()) return; await pause(30); } throw new Error('Waited in vain: ' + what + ' ' + JSON.stringify(kept())); };
  const hour = async () => (await see('[data-slot="' + DAY + ' 10"]')).h;
  const press = (words, where = '') => p.evaluate(([w, s]) => [...document.querySelectorAll(s + ' button')].find((b) => b.textContent.trim() === w).click(), [words, where]);
  return { p, kept, one: (title) => kept().find((i) => i.title === title), go, drag, mouse, key, see, until, hour, press };
}
const pause = (ms) => new Promise((go) => setTimeout(go, ms));
const at = (time, day = DAY) => +new Date(day + 'T' + time);

for (const mode of ['week', 'day']) test('in the ' + mode + ' every block is as long as its event, at its hour, and beside what it overlaps', async (t) => {
  const { p, go, see, hour } = await open(t, { items: [
    { title: 'Short', time: '09:00', minutes: 30 }, { title: 'Long', time: '10:00', minutes: 150 }, { title: 'Beside', time: '11:00', minutes: 60 }, { title: 'Alone', time: '14:00', minutes: 60 },
    { title: 'Birthday', time: '', minutes: 1440 }] });
  await go(mode);
  const of = async (name) => { const id = await p.evaluate((n) => [...document.querySelectorAll('.cal-block')].find((b) => b.querySelector('strong').textContent === n).dataset.id, name); return see('.cal-block[data-id="' + id + '"]'); };
  const h = await hour(), [short, long, beside, alone] = [await of('Short'), await of('Long'), await of('Beside'), await of('Alone')];
  const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 3, what + ': ' + a + ' is not ' + b);
  near(short.h, h / 2, 'half an hour');
  near(long.h, h * 2.5, 'two and a half hours');
  near(alone.y - short.y, h * 5, 'five hours later');
  assert.ok(long.x + long.w <= beside.x + 1, 'the two that overlap stand side by side');
  assert.ok(alone.w > long.w * 1.6, 'one without a neighbor has the whole width');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cal-whole .cal-chip').length), 1, 'what takes the whole day is above the hours');
  assert.equal(await p.evaluate(() => { const box = document.querySelector('.cal-hours').getBoundingClientRect(), first = document.querySelector('.cal-block').getBoundingClientRect(); return first.top >= box.top && first.bottom <= box.bottom; }), true, 'one begins to read at the first event');
  assert.deepEqual(p.errors, []);
});

test('an event is dragged to another day and hour, stretched by its lower edge, and brought back', async (t) => {
  const { p, one, go, drag, see, until, hour, press } = await open(t, { items: [{ title: 'Dentist', time: '10:00', minutes: 60 }] });
  await go('week');
  const h = await hour(), col = (await see('[data-slot="' + DAY + ' 10"]')).w;
  let b = await see('.cal-block');
  await drag([b.cx, b.y + 8], [b.cx + col, b.y + 8 + h * 2.25]);
  await until(() => one('Dentist').time === '12:15', 'the new hour');
  assert.deepEqual([one('Dentist').day, one('Dentist').minutes], ['2034-05-18', 60]);
  await p.waitFor(() => document.querySelector('.toast')?.textContent.includes('Moved to'));
  await press('Undo', '.toast');
  await until(() => one('Dentist').time === '10:00' && one('Dentist').day === '2034-05-17', 'back where it was');
  await p.waitFor(() => document.querySelector('.cal-block time').textContent.startsWith('10:00'));
  b = await see('.cal-block');
  await drag([b.cx, b.y + b.h - 3], [b.cx, b.y + b.h - 3 + h * 0.5]);
  await until(() => one('Dentist').minutes === 90, 'half an hour more');
  assert.equal(one('Dentist').time, '10:00');
  assert.equal(await p.evaluate(() => !!document.querySelector('dialog[open]')), false, 'letting go of it does not open it');
  assert.deepEqual(p.errors, []);
});

test('Escape lets go of what is being dragged, and a series asks to be opened', async (t) => {
  const { p, one, go, drag, mouse, see, hour } = await open(t, { items: [{ title: 'Dentist', time: '10:00' }, { title: 'Standup', time: '13:00', repeat: 'daily' }] });
  await go('day');
  const h = await hour(), find = (name) => p.evaluate((n) => [...document.querySelectorAll('.cal-block')].find((b) => b.querySelector('strong').textContent === n).dataset.id, name);
  const b = await see('[data-id="' + await find('Dentist') + '"]');
  await drag([b.cx, b.y + 8], [b.cx, b.y + 8 + h], { drop: false });
  await p.waitFor(() => document.querySelector('.cal-held time')?.textContent.startsWith('11:00'));
  await p.keyboard.press('Escape');
  await mouse('mouseReleased', b.cx, b.y + 8 + h);
  await p.waitFor(() => !document.querySelector('.cal-held'));
  assert.equal(one('Dentist').time, '10:00');
  const s = await see('[data-id="' + await find('Standup') + '"]');
  await drag([s.cx, s.cy], [s.cx, s.cy + h]);
  await p.waitFor(() => /repeats/.test(document.querySelector('.cal-note').textContent));
  assert.equal(one('Standup').time, '13:00');
});

test('an empty hour is pressed, or several are drawn over, and the form knows when', async (t) => {
  const { p, one, go, drag, mouse, see, until, hour, press } = await open(t);
  await go('week');
  const h = await hour();
  let s = await see('[data-slot="' + DAY + ' 11"]');
  await mouse('mousePressed', s.cx, s.y + h * 0.75);
  await mouse('mouseReleased', s.cx, s.y + h * 0.75);
  await p.waitFor(() => document.querySelector('.cal-form'));
  const form = () => p.evaluate(() => ['day', 'time', 'minutes'].map((n) => document.querySelector('.cal-form').elements[n].value));
  assert.deepEqual(await form(), [DAY, '11:30', '60'], 'the second half of the hour');
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  s = await see('[data-slot="' + DAY + ' 11"]');
  await drag([s.cx, s.y + 4], [s.cx, s.y + h * 2.5]);
  await p.waitFor(() => document.querySelector('.cal-form'));
  assert.deepEqual(await form(), [DAY, '11:00', '150'], 'as long as it was drawn');
  await p.waitFor(() => document.activeElement.name === 'title');
  await p.type('Gallery');
  await press('Save event', 'dialog');
  await until(() => one('Gallery'), 'the new event');
  assert.equal(one('Gallery').minutes, 150);
  await p.waitFor(() => document.querySelector('.toast')?.textContent.includes('Undo'));
  await press('Undo', '.toast');
  await until(() => !one('Gallery'), 'taken out again');
});

test('with the keyboard alone: from hour to hour, a new event, moved with Shift and stretched with Ctrl', async (t) => {
  const { p, one, go, key, until } = await open(t, { items: [{ title: 'Dentist', time: '10:00', minutes: 60 }] });
  await go('week');
  await p.evaluate(() => document.querySelector('.cal-selected .cal-number').focus());
  await key('ArrowDown', 40);
  await p.waitFor(() => document.activeElement.dataset.slot === '2034-05-17 9');
  await key('ArrowDown', 40);
  await key('ArrowRight', 39);
  await p.waitFor(() => document.activeElement.dataset.slot === '2034-05-18 10');
  assert.equal(await p.evaluate(() => document.querySelectorAll('.cal-slot[tabindex="0"]').length), 1, 'one stop for all the hours');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.cal-form')?.elements.time.value === '10:00' && document.querySelector('.cal-form').elements.day.value === '2034-05-18');
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  await p.evaluate(() => document.querySelector('.cal-block').focus());
  await key('ArrowRight', 39, 8);
  await key('ArrowDown', 40, 8);
  await key('ArrowDown', 40, 2);
  assert.equal(one('Dentist').time, '10:00', 'it is saved when the keys rest, not at each of them');
  await until(() => one('Dentist').time === '10:15', 'the keys');
  assert.deepEqual([one('Dentist').day, one('Dentist').minutes], ['2034-05-18', 75]);
  await p.waitFor(() => document.activeElement.classList.contains('cal-block'));
});

test('a connected calendar is shown with its name and color, is only looked at, and counts when time is looked for', async (t) => {
  const own = { id: 'g', provider: 'google' };
  const { p, go, press } = await open(t, { items: [{ title: 'Dentist', time: '10:00' }], linked: [
    { title: 'Planning', start: at('13:00'), end: at('15:00'), account: own, calendar: 'Work', color: '#0b8043' },
    { title: 'Soccer', start: at('16:00'), end: at('17:00'), account: own, calendar: 'Family' }] });
  await go('day');
  await p.waitFor(() => document.querySelectorAll('.cal-from').length === 2);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cal-name')].map((n) => n.textContent)), ['Family', 'Work']);
  const look = await p.evaluate(() => [...document.querySelectorAll('.cal-from')].map((b) => [b.querySelector('strong').textContent, getComputedStyle(b, '::before').backgroundColor]));
  assert.equal(new Map(look).get('Planning'), 'rgb(11, 128, 67)', 'the color it has there');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cal-gap')].map((b) => b.getAttribute('aria-label'))),
    ['New event between 9:00 AM and 10:00 AM', 'New event between 11:00 AM and 1:00 PM', 'New event between 3:00 PM and 4:00 PM']);
  await p.evaluate(() => [...document.querySelectorAll('.cal-from')].find((b) => b.textContent.includes('Planning')).click());
  await p.waitFor(() => /comes from “Work”/.test(document.querySelector('dialog[open]')?.textContent));
  assert.equal(await p.evaluate(() => !!document.querySelector('.cal-form')), false);
  await press('Done', 'dialog');
  await press('Connected calendars', '.cal-beside');
  await p.waitFor(() => !document.querySelector('.cal-from') && document.querySelectorAll('.cal-gap').length === 2);
  assert.deepEqual(p.errors, []);
});

test('the line for now stands on today only', async (t) => {
  const { p, go } = await open(t);
  await go('week');
  assert.equal(await p.evaluate(() => !!document.querySelector('.cal-line')), false, 'not in a week that is not this one');
  await press2(p, 'Today');
  await p.waitFor(() => document.querySelector('.cal-line'));
  const [line, hour, today] = await p.evaluate(() => [Number(getComputedStyle(document.querySelector('.cal-line')).getPropertyValue('--from')), new Date().getHours() + new Date().getMinutes() / 60, document.querySelector('.cal-line').parentElement.classList.contains('cal-today')]);
  assert.ok(Math.abs(line - hour) < 0.05 && today);
});
const press2 = (p, words) => p.evaluate((w) => [...document.querySelectorAll('.cal-arrows button')].find((b) => b.textContent.trim() === w).click(), words);

test('one line says where the events are kept, and only where one sets the calendar up', async (t) => {
  const { p, go, press } = await open(t, { items: [{ title: 'Dentist', time: '10:00' }] });
  await go('week');
  const text = () => p.evaluate(() => document.querySelector('.calendar-page').innerText);
  assert.doesNotMatch(await text(), /local|on this PC/i);
  assert.equal(await p.evaluate(() => document.querySelector('.cal-toolbar input[type=search]').placeholder), 'Find an event');
  await press('Customize', '.cal-toolbar');
  await p.waitFor(() => /kept on this PC/.test(document.querySelector('dialog[open]')?.textContent));
  await press('Delete all events', 'dialog');
  await p.waitFor(() => document.querySelectorAll('dialog[open]').length === 2);
});
