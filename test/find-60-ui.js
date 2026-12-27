'use strict';
// Real Home, renderer and keyboard. Documents, approvals, Rewind and the
// clipboard are isolated fixtures. Chromium runs without network access.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./ui-browser');
const { settle, nameless, look, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

function fixture({ ease, settings }) {
  const pages = ['start', 'coach', 'files', 'tasks', 'history', 'memory', 'rewind', 'dinner', 'settings'];
  const view = {
    state: 'ready', pages, hints: [], tasks: [], events: [], needs: [], jobs: [], ideas: [],
    week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, usd: 0, jobs: 0 })),
    spent: { session: 0, month: 0 }, where: [],
  };
  window.sent = [];
  window.copies = [];
  window.selected = () => document.querySelector('#hits [aria-selected=true] span')?.textContent;
  window.query = () => document.querySelector('#finder input');
  window.modal = () => document.querySelector('#finder').open;
  window.calls = (key) => sent.filter(([name]) => name === key).map(([, data]) => data);
  window.chip = (scope) => document.querySelector('#finder [data-scope="' + scope + '"]').click();
  Object.defineProperty(navigator, 'clipboard', { value: { async writeText(value) {
    if (window.deny) throw Error('denied');
    copies.push(value);
  } } });
  const events = new Map();
  window.keyChanged = () => { for (const fn of events.get('account-changed') || []) fn(); };
  window.bobApi = {
    ease, on(key, fn) {
      if (!events.has(key)) events.set(key, []);
      events.get(key).push(fn);
    }, send() {},
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw Error(channel);
      const key = req.page + '.' + req.name, data = req.data;
      sent.push([key, data, !!document.querySelector('#finder')?.open]);
      if (key === 'home.start') return { page: 'coach', pages, state: { state: 'ready' } };
      if (key === 'home.there') window.ready = true;
      if (key === 'coach.view') return { ok: true, value: { options: [], days: [], categories: { week: [] } } };
      if (key === 'start.view') return { ok: true, value: view };
      if (key === 'start.find') {
        if (data.scope === 'math') return { ok: true, value: data.words === '7 * 8' ? [
          { name: 'Quick answer', items: [{ text: '56', copy: '56', note: 'Copy result', icon: 'copy' }] },
        ] : [] };
        if (data.scope === 'files') {
          if (window.fail) return { ok: false, message: 'Index unavailable' };
          if (window.hold) await new Promise((done) => { window.release = done; });
          return { ok: true, value: [{ name: 'Your files', items: ['draft', 'final'].map((id) => ({
            text: 'Budget.csv', icon: 'page', note: id + ' · sheet January', call: ['files', 'open', id],
          })) }] };
        }
        return { ok: true, value: [] };
      }
      return { ok: true, value: key === 'start.due' ? 0 : undefined };
    },
  };
}

async function open(t, { width = 1100, height = 760, ...extra } = {}) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, hasKey: true, onboarded: true, look: 'dark', motion: 'less', ...extra };
  await p.open('home', width, height, fixture, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await p.evaluate(() => document.querySelector('#seek').click());
  await p.waitFor(() => document.activeElement === query());
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const ctrlEnter = (p) => p.evaluate(() => query().dispatchEvent(new KeyboardEvent('keydown', {
  key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true,
})));
async function image(p, name) {
  if (!process.env.BOB_FIND_CAPTURE) return;
  const folder = path.join(__dirname, '..', 'test-output');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, '60-finder-' + name + '.png'), await p.screenshot());
}

test('Files is scoped before the first character and identical names open the chosen ID after close', async (t) => {
  const p = await open(t);
  await p.evaluate(() => chip('files'));
  await p.type('Budget');
  await p.waitFor(() => selected() === 'Budget.csv');
  assert.deepEqual(await p.evaluate(() => calls('start.find')), [{ scope: 'files', words: 'Budget' }]);
  await ctrlEnter(p);
  assert.deepEqual(await p.evaluate(() => calls('start.run')), []);
  await p.keyboard.press('ArrowDown');
  await image(p, 'files');
  assert.equal(await p.evaluate(() => document.querySelector('#hits [aria-selected=true] small').textContent), 'final · sheet January');
  assert.equal(await p.evaluate(() => document.querySelector('#hits [aria-selected=true]').title), 'Budget.csv · final · sheet January');
  await p.keyboard.press('Enter');
  await p.waitFor(() => calls('files.open').length === 1);
  assert.deepEqual(await p.evaluate(() => sent.find(([key]) => key === 'files.open')), ['files.open', 'final', false]);
  assert.equal(await p.evaluate(() => query().value + document.querySelector('#hits').textContent), '');
  assert.doesNotMatch(await p.evaluate(() => localStorage.getItem('bob.found') || ''), /budget/i);
});

test('a scope change drops a pending search without sending a filter or stale file as a command', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { window.hold = true; });
  await p.type('files: salary');
  await p.waitFor(() => !!window.release);
  await p.evaluate(() => { chip('settings'); release(); });
  await settle(p);
  assert.equal(await p.evaluate(() => query().value), 'settings: salary');
  assert.equal(await p.evaluate(() => query().hasAttribute('aria-activedescendant')), false);
  assert.equal(await p.evaluate(() => document.querySelector('#hits').textContent.includes('Budget.csv')), false);
  await p.keyboard.press('Enter');
  await ctrlEnter(p);
  assert.deepEqual(await p.evaluate(() => [calls('start.run'), calls('files.open'), calls('start.find').length]), [[], [], 1]);
});

test('changing accounts clears the finder and rejects a previously requested file listing', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { window.hold = true; });
  await p.type('files: salary');
  await p.waitFor(() => !!window.release);
  await p.evaluate(() => { keyChanged(); release(); window.hold = false; });
  await settle(p);
  assert.equal(await p.evaluate(() => modal()), false);
  assert.equal(await p.evaluate(() => query().value), '');
  assert.equal(await p.evaluate(() => document.querySelector('#hits').textContent.includes('Budget.csv')), false);
  await p.evaluate(() => document.querySelector('#seek').click());
  await p.waitFor(() => document.activeElement === query());
  assert.equal(await p.evaluate(() => query().value), '');
  assert.deepEqual(await p.evaluate(() => calls('files.open')), []);
  await p.type('files: budget');
  await p.waitFor(() => selected() === 'Budget.csv');
});

test('native Undo cannot recover a cleared finder query from an earlier account', async (t) => {
  const p = await open(t);
  await p.type('files: salary');
  await p.evaluate(() => { query().select(); document.execCommand('delete'); });
  assert.equal(await p.evaluate(() => query().value), '');
  await p.evaluate(() => { keyChanged(); document.querySelector('#seek').click(); });
  await p.waitFor(() => document.activeElement === query());
  await p.evaluate(() => { document.execCommand('undo'); });
  assert.equal(await p.evaluate(() => query().value), '');
});

test('a transient failure retries the same filter without opening or sending anything', async (t) => {
  const p = await open(t);
  await p.evaluate(() => { window.fail = true; });
  await p.type('files: Vendor');
  await p.waitFor(() => selected() === 'Try again');
  await p.evaluate(() => { window.fail = false; });
  await p.keyboard.press('Enter');
  await p.waitFor(() => selected() === 'Budget.csv');
  const expected = { scope: 'files', words: 'Vendor' };
  assert.deepEqual(await p.evaluate(() => calls('start.find')), [expected, expected]);
  assert.deepEqual(await p.evaluate(() => [calls('start.run'), calls('files.open')]), [[], []]);
});

test('reviewed Windows commands go to an editable draft and never submit on Enter', async (t) => {
  const p = await open(t);
  await p.type('Open the Run dialog');
  assert.equal(await p.evaluate(() => selected()), 'Open the Run dialog');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.ask input')?.value === 'Open the Run dialog');
  assert.equal(await p.evaluate(() => document.activeElement === document.querySelector('.ask input')), true);
  assert.deepEqual(await p.evaluate(() => calls('start.run')), []);
});

test('the Tools filter understands a typo locally and drafts even immediate commands', async (t) => {
  const p = await open(t);
  await p.type('tools: screenshto');
  await p.waitFor(() => selected() === 'Take a screenshot');
  assert.equal(await p.evaluate(() => document.querySelector('#hits [aria-selected=true] small').textContent), 'Draft');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.ask input')?.value === 'Take a screenshot');
  assert.deepEqual(await p.evaluate(() => [calls('start.find'), calls('start.run')]), [[], []]);
});

for (const cmd of ['Undo the last job', 'Take a screenshot', 'Tidy my Downloads']) {
  test('a reviewed draft stays a draft when selected again from Used lately — ' + cmd, async (t) => {
    const p = await open(t);
    await p.type('tools: ' + cmd);
    await p.waitFor(() => !!selected());
    assert.equal(await p.evaluate(() => selected()), cmd);
    await p.keyboard.press('Enter');
    await p.waitFor(() => !!document.querySelector('.ask input')?.value);
    const prepared = await p.evaluate(() => document.querySelector('.ask input').value);
    await p.evaluate(() => {
      const box = document.querySelector('.ask input');
      box.value = '';
      box.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#seek').click();
    });
    await p.waitFor(() => document.activeElement === query());
    assert.equal(await p.evaluate(() => selected()), cmd);
    assert.equal(await p.evaluate(() => document.querySelector('#hits [aria-selected=true] small')?.textContent), 'Draft');
    await p.keyboard.press('Enter');
    await p.waitFor(() => !!document.querySelector('.ask input').value);
    assert.equal(await p.evaluate(() => document.querySelector('.ask input').value), prepared);
    assert.deepEqual(await p.evaluate(() => calls('start.run')), []);
  });
}

test('Ctrl+K asks before forgetting Rewind activity, with the safe button first', async (t) => {
  const p = await open(t);
  await p.type('Forget the last hour');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('dialog.dialog')?.open);
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Keep it');
  await p.keyboard.press('Enter');
  await p.waitFor(() => !document.querySelector('dialog.dialog'));
  assert.deepEqual(await p.evaluate(() => calls('rewind.forget')), []);
});

test('the calculator reports a failed copy, retries, and never dispatches an invalid expression', async (t) => {
  const p = await open(t);
  await p.type('=7 * 8');
  await p.waitFor(() => selected() === '56');
  await p.evaluate(() => { window.deny = true; });
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('#finder .search-hint').textContent.includes('couldn’t copy'));
  await p.evaluate(() => { window.deny = false; });
  await p.keyboard.press('Enter');
  await p.waitFor(() => copies.length === 1);
  assert.deepEqual(await p.evaluate(() => copies), ['56']);
  assert.equal(await p.evaluate(() => document.querySelector('#finder .search-hint').hidden), true);
  await p.type('/0');
  await p.waitFor(() => document.querySelector('#finder .search-hint').textContent.includes('Check the expression'));
  await p.keyboard.press('Enter');
  await ctrlEnter(p);
  assert.deepEqual(await p.evaluate(() => [copies, calls('start.run')]), [['56'], []]);
  assert.doesNotMatch(await p.evaluate(() => localStorage.getItem('bob.found') || ''), /56/);
});

const zoom = { contrast: 'high', textSize: 200, typeface: 'easy' };
for (const [width, height, extra] of [[1100, 760, {}], [460, 420, { look: 'light' }], [460, 480, zoom], [230, 320, zoom], [230, 180, zoom]]) {
  test('filter and result are visible and named at ' + width + ' × ' + height, async (t) => {
    const p = await open(t, { width, height, ...extra });
    await p.type('=7 * 8');
    await p.waitFor(() => selected() === '56');
    await settle(p);
    await image(p, width + '-' + height);
    const problems = await p.evaluate(() => ['#finder', innerWidth <= 660 ? '#finder select' : '#finder [aria-pressed=true]', '#finder [aria-selected=true]', '#finder .does'].filter((selector) => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return !r.width || !r.height || r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth;
    }));
    assert.deepEqual(problems, []);
    assert.equal(await p.evaluate(() => document.querySelector('#finder select').value), 'math');
    assert.deepEqual((await nameless(p)).bad, []);
    const seen = await p.evaluate(look);
    assert.deepEqual(await faint(p, reader, seen.words, extra.contrast ? 7 : 4.5), []);
  });
}
