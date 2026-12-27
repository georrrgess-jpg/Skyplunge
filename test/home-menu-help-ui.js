// Real Home renderer, including its idle Settings preload, with no user files or network.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease }) {
  const pages = 'start crew history coach review rules skills spaces tutorials dinner paper finish widgets memory files settings news privacy'.split(' ');
  window.actions = [];
  window.bobApi = {
    ease, on() {}, send() {},
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return { page: 'coach', pages, state: { state: 'ready' } };
      if (key === 'home.there') { window.ready = true; return 'coach'; }
      if (key === 'start.run') window.actions.push(req.data);
      const values = { 'start.find': [], 'start.due': 0, 'news.view': {}, 'coach.view': { options: [], days: [], categories: { week: [] } } };
      return { ok: true, value: values[key] };
    },
  };
}

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());
async function open(t, width = 460, height = 370) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, hasKey: true, onboarded: true, motion: 'less', textSize: 200, contrast: 'high', typeface: 'easy' };
  await p.open('home', width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await p.waitFor(() => !!document.querySelector('#allKeys .key-sheet'));
  await p.evaluate(() => document.fonts.ready.then(() => true));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const ctrl = (p, key) => p.evaluate((key) => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }));
}, key);
async function click(p, { x, y }) {
  const cdp = p.context().newCDPSession();
  for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
}

test('Shortcuts opens at the top after Settings preload and returns focus when dismissed', async (t) => {
  const p = await open(t, 700, 370);
  await p.evaluate(() => document.querySelector('[aria-keyshortcuts="Control+/"]').focus());
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return [d?.querySelector('h2')?.textContent, d?.scrollTop, d && d.scrollWidth <= d.clientWidth + 1];
  }), ['Keyboard shortcuts', 0, true]);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-keyshortcuts')), 'Control+/');
  await ctrl(p, '/');
  assert.equal(await p.evaluate(() => document.querySelectorAll('dialog[open] .key-sheet').length), 1);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Change a shortcut');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.activeElement.id === 'shortcut');
  assert.equal(await p.evaluate(() => document.activeElement.classList.contains('takes')), false);
});

test('Shortcut tables follow the assigned numbers even in folded groups', async (t) => {
  const p = await open(t, 1160, 800);
  assert.equal(await p.evaluate(() => document.querySelector('[data-part=Automate]').getAttribute('aria-expanded')), 'false');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#allKeys section:last-child .key-row')].map((r) => r.firstChild.textContent)),
    ['Start', 'Tasks', 'Workshop', 'History', 'Cost coach', 'Show me first', 'When this, do that', 'Skills', 'Setups']);
});

test('Find anything ignores Enter during composition and hands keyboard help back to its opener', async (t) => {
  const p = await open(t);
  await p.evaluate(() => document.querySelector('#seek').focus());
  await ctrl(p, 'k');
  await p.type('show the keyboard shortcuts');
  await p.evaluate(() => {
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }));
  });
  assert.equal(await p.evaluate(() => document.querySelector('#finder').open), true);
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!document.querySelector('dialog[open] .key-sheet'));
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('dialog[open]').length, actions]), [1, []]);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'seek');
});

test('More pages includes the hidden toolbar actions and light dismissal keeps the clicked focus', async (t) => {
  const p = await open(t, 460, 660);
  await p.evaluate(() => document.querySelector('#pins .more').focus());
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].map((b) => b.children[1].textContent)),
    ['Settings', 'What’s new', 'Privacy', 'Shortcuts', 'Full screen']);
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => document.activeElement.children[1].textContent), 'Full screen');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!document.querySelector('dialog[open] .key-sheet'));
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.equal(await p.evaluate(() => document.activeElement.matches('#pins .more')), true);
  await p.keyboard.press('Enter');
  const point = await p.evaluate(() => {
    const r = document.querySelector('#names').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await click(p, point);
  await p.waitFor(() => !document.querySelector('[role=menu]'));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'names');
});

test('A long Study menu scrolls within the viewport and skips disabled items', async (t) => {
  const p = await open(t);
  await p.evaluate(async () => {
    const { menu } = await import('./home/kit.js');
    const at = document.querySelector('#pins .more');
    menu(at, Array.from({ length: 24 }, (_, i) => ({ text: i + '. ' + 'notes'.repeat(13), off: i === 23, run() {} })));
  });
  await p.keyboard.press('ArrowUp');
  assert.deepEqual(await p.evaluate(() => {
    const m = document.querySelector('.menu'), r = m.getBoundingClientRect(), b = document.activeElement.getBoundingClientRect();
    return [r.top >= 0, r.bottom <= innerHeight, m.scrollWidth <= m.clientWidth + 1, b.top >= r.top, b.bottom <= r.bottom, document.activeElement === m.children[22]];
  }), [true, true, true, true, true, true]);
});

test('Clicking dialog padding preserves the draft, clicking the backdrop still closes it', async (t) => {
  const p = await open(t);
  const point = await p.evaluate(async () => {
    const { dialog, h } = await import('./home/kit.js');
    const field = h('input', { value: 'My draft' });
    dialog({ title: 'Rename', body: field, first: field, immediate: true });
    const r = document.querySelector('dialog[open]').getBoundingClientRect();
    return { x: r.left + 6, y: r.top + r.height / 2 };
  });
  await click(p, point);
  assert.equal(await p.evaluate(() => document.querySelector('dialog[open] input')?.value), 'My draft');
  await ctrl(p, 'k');
  assert.equal(await p.evaluate(() => document.querySelector('#finder').open), false);
  await click(p, { x: 2, y: 2 });
  assert.equal(await p.evaluate(() => !!document.querySelector('dialog[open]')), false);
});
