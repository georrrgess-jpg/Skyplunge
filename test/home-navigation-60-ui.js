'use strict';
// Exercise the actual renderer and all routes with synthetic, offline page visits.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { settle, look, nameless, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { view, plan } = require('../src/main/daily/dinner');
const { kitchen } = require('./dinner-fixture');
const { Filling } = require('../src/main/daily/filling');
const { SOURCES, INTERESTS } = require('../src/main/daily/sources');
const { preferences } = require('../src/main/daily/desktop');
const guides = require('../src/main/daily/guide');

function preload({ settings, ease, page, tools, states, guides, prefs, docked }) {
  const events = {};
  window.tell = (name, data) => (events[name] || []).forEach((fn) => fn(data));
  window.sent = [];
  window.bobApi = {
    ease, send() {}, on: (name, fn) => (events[name] ||= []).push(fn),
    async invoke(name, req) {
      if (name === 'settings:get') return settings;
      if (name !== 'home:call') throw Error(name);
      const key = req.page + '.' + req.name;
      sent.push(key === 'quick.cancel' ? key + '.' + req.data : key);
      if (key === 'home.start') return {
        page, pages: ['start', 'coach', 'dinner', 'paper', 'finish', 'settings', 'privacy', ...(tools ? ['quick'] : [])],
        state: { state: 'ready' }, used: Object.fromEntries(['dinner', 'paper', 'finish', 'coach'].map((name, i) => [name, 1000 - i])),
      };
      if (key === 'home.there') { window.ready = true; return page; }
      if (key === 'home.fullScreen') return { ok: true, value: req.data };
      if (req.name === 'enter') return { ok: true, value: 'fixture-visit' };
      if (key === 'quick.arrive') return { ok: true, value: { guide: guides[req.data], prefs, docked } };
      if (key === 'dinner.plan') states['dinner.view'] = states[key];
      if (key === 'dinner.check') {
        const { name, done } = req.data.data;
        states['dinner.view'].list.find((item) => item.name === name).done = done;
        return { ok: true, value: structuredClone(states['dinner.view']) };
      }
      return { ok: true, value: structuredClone(states[key]) };
    },
  };
}
let browser, capture, reader;
test.before(async () => {
  browser = launch();
  reader = await browser.page();
  if (process.env.BOB_NAV_CAPTURE) {
    const dir = path.join(__dirname, '../test-output');
    mkdirSync(dir, { recursive: true });
    capture = mkdtempSync(path.join(dir, 'nav-'));
    console.log(capture);
  }
});
test.after(() => browser.close());
async function open(t, { page = 'dinner', tools = false, docked = false, width = 1160, height = 824, style } = {}) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, hasKey: true, onboarded: true, motion: 'less', accent: '#FFB020', look: 'dark', ...style };
  const empty = kitchen(t).ask('view'), news = { interests: INTERESTS, sources: SOURCES, prices: {}, step: 0, aloud: false, key: true };
  const list = new Filling({ rows: [['Cedar'], ['Fern'], ['Iris']], heads: false });
  const states = {
    'coach.view': { options: [], days: [], categories: { week: [] } },
    'dinner.view': empty, 'dinner.plan': { ...empty, ...view(plan({}, { fridge: 'spinach, carrots' })) },
    'finish.view': {}, 'finish.clear': {},
    'finish.load': { rows: list.rows, names: list.names, heads: false, target: 1, open: [], name: '', first: 1, kind: 'paste', title: 'The list you pasted', revision: 'a', look: list.look(), key: true },
    'paper.view': news, 'paper.save': { ...news, p: { feeds: ['https://example.invalid/news'], interests: ['World'], schedule: 'manual', minutes: 5 } },
    'start.due': 0, 'start.find': [],
  };
  await p.open('home', width, height, preload, {
    settings, ease: easeOf(settings, {}, { zoomed: true }), page, tools, states, guides, prefs: preferences({ auto: false }), docked,
  });
  await p.evaluate(() => document.fonts.ready.then(() => true));
  if (tools && page !== 'coach') await p.waitFor(() => sent.includes('quick.arrive') && !!document.querySelector('#strip .side-mode'));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const click = (p, selector) => p.evaluate((s) => document.querySelector(s).click(), selector);
const action = (p, label) => p.evaluate((s) => [...document.querySelectorAll('.daily-page button')].find((b) => b.textContent.trim() === s).click(), label);
const trigger = (p, name) => p.evaluate((name) => tell('home:go', name), name);
const quick = (p, name) => p.evaluate((name) => tell('home:event', { page: 'quick-control', data: { navigate: name } }), name);
const key = (p, key, options) => p.evaluate((init) => document.activeElement.dispatchEvent(
  new KeyboardEvent('keydown', { ...init, cancelable: true, bubbles: true })), { key, ...options });
async function edit(p, selector, text) {
  await p.evaluate((s) => {
    window.input = document.querySelector(s);
    input.focus();
    input.select();
  }, selector);
  await p.type(text);
}
async function question(p, expected) {
  await p.waitFor(() => !!document.querySelector('dialog[open] .acts'));
  const result = await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => [
    d.querySelector('h2').textContent, d.querySelector('p').textContent, document.activeElement.textContent,
  ]));
  assert.equal(result.length, 1);
  assert.equal(result[0][0], 'Leave this page?');
  assert.match(result[0][1], expected);
  assert.equal(result[0][2], 'Stay here');
}
async function leave(p) {
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Leave page');
  await p.keyboard.press('Enter');
}

test('Every route protects edits even without Desktop tools, and cancel keeps the page, field and Back entry', async (t) => {
  const p = await open(t, { page: 'coach' });
  await click(p, '#nav [data-page=dinner]');
  await p.waitFor(() => document.querySelector('.dinner-page .dinner-question'));
  await edit(p, '.dinner-question input.input', 'Test household');
  for (const route of [
    () => click(p, '#nav [data-page=finish]'),
    () => click(p, '#strip .icon-btn'),
    () => trigger(p, 'paper'),
    () => key(p, '3', { ctrlKey: true }),
    () => p.evaluate(() => document.dispatchEvent(new CustomEvent('go', { detail: { name: 'paper' } }))),
    () => p.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 3 }))),
    async () => {
      await p.evaluate(() => document.querySelector('#strip button').focus());
      await key(p, 'ArrowLeft', { altKey: true });
    },
  ]) {
    await route();
    await question(p, /unsaved changes/);
    await p.keyboard.press('Enter'); // the default must never discard anything
    assert.deepEqual(await p.evaluate(() => [
      document.body.dataset.page, document.querySelector('#nav [aria-current]').dataset.page,
      document.querySelector('#strip button').getAttribute('aria-label'), input.isConnected, input.value,
      sent.filter((n) => /\.(enter|leave)$/.test(n)),
    ]), ['dinner', 'dinner', 'Back to Cost', true, 'Test household', ['dinner.enter']]);
  }
  await click(p, '#strip button');
  await question(p, /Opening Cost will/);
  await leave(p);
  await p.waitFor(() => document.body.dataset.page === 'coach');
  assert.equal(await p.evaluate(() => sent.filter((n) => n === 'dinner.leave').length), 1);
  await click(p, '#strip button[aria-label="Forward to Dinner planner"]');
  // The page that was left may still be fading: what counts is the new one.
  await p.waitFor(() => document.querySelector('.dinner-question input.input:not(.parting *)'));
  assert.equal(await p.evaluate(() => document.querySelector('.dinner-question input.input:not(.parting *)').value.includes('Test household')), false);
});

test('The current page, Tasks, full screen and keyboard help keep the original visit and selection', async (t) => {
  const p = await open(t);
  await edit(p, '.dinner-question input.input', 'Editing here');
  await p.evaluate(() => input.setSelectionRange(2, 5));
  await click(p, '#nav [data-page=dinner]');
  await trigger(p, 'dinner');
  await click(p, '#nav [data-page=tasks]');
  await key(p, '3', { ctrlKey: true, isComposing: true });
  await p.evaluate(() => input.addEventListener('keydown', (e) => e.preventDefault(), { once: true }));
  await key(p, '3', { ctrlKey: true });
  assert.equal(await p.evaluate(() => !!document.querySelector('dialog[open]')), false);
  await p.keyboard.press('F11');
  await p.waitFor(() => document.body.classList.contains('full-screen'));
  await key(p, '/', { ctrlKey: true });
  await p.waitFor(() => document.querySelector('dialog[open] .key-sheet'));
  await trigger(p, 'finish'); // don't replace an open review
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.equal(await p.evaluate(() => document.body.classList.contains('full-screen')), true);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.body.classList.contains('full-screen'));
  assert.deepEqual(await p.evaluate(() => [
    document.activeElement === input, input.value, input.selectionStart, input.selectionEnd,
    sent.filter((n) => /\.(enter|leave|tasks|fullScreen)$/.test(n)),
  ]), [true, 'Editing here', 2, 5, ['dinner.enter', 'start.tasks', 'home.fullScreen', 'home.fullScreen']]);
});

test('Forward asks about changes and preserves its destination when dismissed', async (t) => {
  const p = await open(t, { page: 'paper' });
  await trigger(p, 'coach');
  await p.waitFor(() => document.body.dataset.page === 'coach');
  await click(p, '#strip button[aria-keyshortcuts="Alt+ArrowLeft"]');
  await p.waitFor(() => !!document.querySelector('.paper-page select'));
  await p.evaluate(() => {
    const field = document.querySelector('.paper-page select');
    field.selectedIndex = 2;
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click(p, '#strip button[aria-keyshortcuts="Alt+ArrowRight"]');
  await question(p, /Opening Cost will.+unsaved changes/);
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(() => document.querySelector('.paper-page select').selectedIndex), 2);
  await p.evaluate(() => window.dispatchEvent(new MouseEvent('mouseup', { button: 4 })));
  await question(p, /Opening Cost will/);
  await leave(p);
  await p.waitFor(() => document.body.dataset.page === 'coach');
  assert.equal(await p.evaluate(() => document.querySelector('#strip button[aria-keyshortcuts="Alt+ArrowRight"]').disabled), true);
});

test('Fill in the rest asks about a list that was typed and not used. Once it is open it is kept, and nothing is asked', async (t) => {
  const p = await open(t, { page: 'finish', tools: true });
  await edit(p, '.finish-page textarea', 'Cedar\nFern\nIris');
  await quick(p, 'dinner');
  await question(p, /unsaved changes/);
  await p.keyboard.press('Escape');
  await p.waitFor(() => sent.includes('quick.cancel.dinner'));
  assert.equal(await p.evaluate(() => input.value), 'Cedar\nFern\nIris');
  // Desktop commands cannot change a choice that is still open.
  await quick(p, 'paper');
  await question(p, /Morning paper.+unsaved changes/);
  await trigger(p, 'coach');
  await quick(p, 'dinner');
  await p.waitFor(() => sent.filter((n) => n === 'quick.cancel.dinner').length === 2);
  await question(p, /Morning paper/);
  await p.keyboard.press('Escape');
  await action(p, 'Use this list');
  await p.waitFor(() => document.querySelector('.fill-work input'));
  await edit(p, '.fill-work tbody tr:nth-child(2) input', 'Fern Ave');
  assert.deepEqual(await p.evaluate(() => [input.isConnected, input.value, sent.filter((n) => /\.(enter|leave)$/.test(n))]), [true, 'Fern Ave', ['finish.enter']]);
  await trigger(p, 'paper');
  await p.waitFor(() => !!document.querySelector('.paper-form'));
  await p.waitFor(() => sent.includes('finish.leave'));
  assert.ok(await p.evaluate(() => sent.indexOf('finish.fill') > 0 && sent.indexOf('finish.fill') < sent.indexOf('finish.leave')), 'what was typed last goes along before the page is left');
});

test('Saved meal plans, grocery checks, pantry filters and saved paper preferences do not trigger stale warnings', async (t) => {
  const p = await open(t, { tools: true });
  await click(p, '.dinner-page .daily-tick input');
  await trigger(p, 'paper');
  await question(p, /unsaved changes/);
  await p.keyboard.press('Escape');
  await action(p, 'Plan dinners');
  await p.waitFor(() => !!document.querySelector('.dinner-shopping input'));
  await action(p, 'What can I cook?');
  await p.waitFor(() => !!document.querySelector('.dinner-pantry input'));
  await click(p, '.dinner-pantry input');
  await click(p, '.dinner-aisle input');
  await p.waitFor(() => sent.includes('dinner.check') && !document.querySelector('.daily-page [aria-busy]'));
  // Preview selectors change neither the saved meal nor the home card.
  await p.evaluate(() => document.querySelector('.dinner-replace select').focus());
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.selectedIndex), 1);
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => document.activeElement.selectedIndex), 0);
  await quick(p, 'paper');
  await p.waitFor(() => !!document.querySelector('.paper-form'));
  await click(p, '.paper-more summary');
  await edit(p, '.paper-more input.input', 'Space');
  await click(p, '#pins [data-page=coach]');
  await question(p, /Opening Cost will/);
  await p.keyboard.press('Escape');
  await action(p, 'Make my paper');
  await p.waitFor(() => !document.querySelector('.paper-form'));
  await trigger(p, 'coach');
  await p.waitFor(() => document.body.dataset.page === 'coach');
  assert.equal(await p.evaluate(() => sent.some((n) => n.startsWith('quick.cancel.'))), false);
});

const zoom = { textSize: 200, contrast: 'high', typeface: 'easy' };
for (const [width, height, style, docked] of [
  [1160, 824, { look: 'dark' }], [460, 660, { look: 'light' }],
  [560, 700, zoom], [460, 370, zoom], [465, 696, { look: 'light', ...zoom }, true],
  [230, 320, zoom],
]) {
  const size = width + 'x' + height;
  test('Home title, keyboard and full-screen controls are visible at ' + size, async (t) => {
    const p = await open(t, { width, height, style, docked, tools: !!docked });
    await settle(p);
    if (capture) writeFileSync(path.join(capture, 'home-' + size + '.png'), await p.screenshot());
    const result = await p.evaluate(() => {
      const strip = document.querySelector('#strip');
      const title = strip.querySelector('.where [aria-current]');
      const controls = [...strip.querySelectorAll('button')].filter((b) => innerWidth > 330 || b.checkVisibility());
      const safe = (node) => {
        const r = node.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.width >= 24 && r.height >= 24 && r.left >= 0 && r.right <= innerWidth &&
          (r.top >= 44 || r.right <= innerWidth - Math.min(152, innerWidth * .34) + 1) &&
          node.contains(hit) && r.bottom <= document.querySelector('#page').getBoundingClientRect().top;
      };
      return {
        title: title.textContent, clipped: title.scrollWidth > title.clientWidth + 1 || title.scrollHeight > title.clientHeight + 1,
        unsafe: controls.filter((b) => !safe(b)).map((b) => b.getAttribute('aria-label')),
        overflow: strip.scrollWidth > strip.clientWidth + 1, visible: controls.filter((b) => b.checkVisibility()).length,
        labels: controls.slice(0, 2).map((b) => b.getAttribute('aria-keyshortcuts')),
      };
    });
    assert.deepEqual(result, { title: 'Dinner planner', clipped: false, unsafe: [], overflow: false, visible: (width > 330 ? 7 : 5) + !!docked, labels: ['Alt+ArrowLeft', 'Alt+ArrowRight'] });
    const seen = await p.evaluate(look);
    assert.deepEqual(seen.cut, []);
    const header = await p.evaluate(() => document.querySelector('#strip').getBoundingClientRect().bottom);
    assert.deepEqual(await faint(p, reader, seen.words.filter((word) => word.y < header), style.contrast === 'high' ? 7 : 4.5), []);
    assert.deepEqual((await nameless(p)).bad, []);
    const now = () => p.evaluate(() => document.activeElement.getAttribute('aria-label'));
    if (width > 330) {
      await p.evaluate(() => document.querySelector('#strip .customize').focus());
      await p.keyboard.press('Tab');
      assert.equal(await now(), 'Keyboard shortcuts');
      await p.keyboard.press('Enter');
      await p.waitFor(() => !!document.querySelector('dialog[open] .key-sheet'));
      await p.keyboard.press('Escape');
      await p.waitFor(() => !document.querySelector('dialog[open]'));
      await p.keyboard.press('Tab');
    } else {
      // What the strip has no room for stands behind “More” in the list.
      await click(p, '#names');
      await p.waitFor(() => document.body.dataset.list === 'open');
      await p.evaluate(() => [...document.querySelectorAll('#side button')].find((b) => /^More/.test(b.getAttribute('aria-label') || b.textContent.trim())).click());
      await p.waitFor(() => ['Personalize', 'Keyboard shortcuts'].every((s) => [...document.querySelectorAll('[role=menuitem], .menu button, dialog[open] button')].some((b) => b.checkVisibility() && b.textContent.trim().startsWith(s))));
      await p.keyboard.press('Escape');
      await p.evaluate(() => { if (document.body.dataset.list === 'open') document.querySelector('#names').click(); });
      await p.evaluate(() => document.querySelector('#strip .around').focus());
    }
    assert.equal(await now(), 'Show me around');
    if (docked) {
      await p.keyboard.press('Tab');
      assert.equal(await now(), 'Full window');
    }
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Full screen');
    await p.keyboard.press('Enter');
    await p.waitFor(() => document.activeElement.getAttribute('aria-label') === 'Exit full screen');
    await p.keyboard.press('Escape');
    await p.waitFor(() => !document.body.classList.contains('full-screen'));
    await p.evaluate(() => document.querySelector('.dinner-question input.input').focus());
    await p.keyboard.press('F6');
    assert.equal(await p.evaluate(() => document.activeElement.checkVisibility() &&
      document.activeElement.matches('#names, #nav button[aria-current], #strip button:enabled')), true);
    await p.keyboard.press('F6');
    assert.equal(await p.evaluate(() => document.activeElement.tagName), 'H1');
  });
}

test('Resizing through the compact toolbar keeps keyboard targets on-screen in both window modes', async (t) => {
  const p = await open(t, { style: zoom });
  const cdp = p.context().newCDPSession();
  const problems = [];
  for (const width of [230, 320, 390, 391, 451, 452, 460, 523, 524, 560, 600, 601, 861, 1061]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 600, deviceScaleFactor: 1, mobile: false });
    await settle(p);
    const seen = await p.evaluate(async () => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const strip = document.querySelector('#strip');
      const issues = [];
      for (const fullScreen of [true, false]) {
        tell('home:event', { page: 'home', data: { fullScreen } });
        const outside = [...strip.querySelectorAll('button, .where b')].filter((b) => innerWidth > 330 || !b.matches('.customize, .keys')).filter((b) => {
          const r = b.getBoundingClientRect();
          return !r.width || r.left < 0 || r.right > innerWidth + 1 || r.bottom > strip.getBoundingClientRect().bottom + 1 ||
            (!fullScreen && r.top < 44 && r.right > innerWidth - Math.min(152, innerWidth * .34) + 1);
        });
        if (outside.length) issues.push([innerWidth, fullScreen, scrollX, document.body.className,
          outside.map((b) => [b.getAttribute('aria-label') || b.textContent, b.getBoundingClientRect().toJSON()])]);
      }
      return issues;
    });
    problems.push(...seen);
  }
  assert.deepEqual(problems, []);
});

test('Drawer navigation is reachable after canceling a departure and after returning to a wide layout', async (t) => {
  const p = await open(t, { width: 230, height: 320, style: zoom });
  await edit(p, '.dinner-question input.input', 'Kitchen draft');
  await p.keyboard.press('F6');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.body.dataset.list === 'open');
  await p.evaluate(() => document.querySelector('#nav [aria-current]').focus());
  await p.keyboard.press('ArrowDown');
  const to = await p.evaluate(() => document.activeElement.dataset.page);
  assert.ok(to && to !== 'dinner', to);
  await p.keyboard.press('Enter');
  await question(p, /unsaved changes/);
  if (capture) writeFileSync(path.join(capture, 'leave-drawer.png'), await p.screenshot());
  assert.equal(await p.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    return d.scrollWidth <= d.clientWidth + 1;
  }), true);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('dialog[open]'));
  assert.deepEqual(await p.evaluate(() => [
    document.activeElement.id, document.body.dataset.list || '', input.value, input.isConnected,
  ]), ['names', '', 'Kitchen draft', true]);
  await p.context().newCDPSession().send('Emulation.setDeviceMetricsOverride',
    { width: 1160, height: 780, deviceScaleFactor: 1, mobile: false });
  await p.waitFor(() => document.querySelector('#nav [aria-current][data-page=dinner]')?.tabIndex === 0);
  await p.evaluate(() => input.focus());
  await p.keyboard.press('F6');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.page), 'dinner');
});

test('Nested breadcrumbs prioritize the title and retain a named, keyboard-accessible parent', async (t) => {
  const p = await open(t, { width: 560, height: 700, style: zoom });
  await p.evaluate(async () => {
    const { strip, Trail } = await import('./home/trail.js');
    const el = document.querySelector('#strip'), controls = [...el.querySelectorAll('.shortcuts')];
    const trail = new Trail();
    trail.add({ name: 'Study (personal)' });
    trail.add({ name: 'Topic' });
    el.replaceChildren();
    const draw = strip(el, { trail, title: (entry) => entry.name, step() {}, up: (i) => { window.level = i; } });
    el.append(...controls);
    draw(['Study', 'Study guides', 'Physics review (practice)'], true);
  });
  const summary = () => p.evaluate(() => {
    const parent = [...document.querySelectorAll('.where button')].filter((b) => b.checkVisibility());
    const title = document.querySelector('.where b');
    parent[0].focus();
    return [parent.map((b) => b.getAttribute('aria-label')), title.clientWidth >= 60,
      document.querySelector('#strip button').getAttribute('aria-label')];
  });
  assert.deepEqual(await summary(), [['Up to Study guides'], true, 'Back to Study (personal)']);
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => window.level), 1);
  await p.context().newCDPSession().send('Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 820, deviceScaleFactor: 1, mobile: false });
  await p.waitFor(() => !document.body.classList.contains('rail'));
  assert.deepEqual(await summary(), [['Up to Study', 'Up to Study guides'], true, 'Back to Study (personal)']);
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => window.level), 0);
});
