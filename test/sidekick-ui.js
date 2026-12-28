'use strict';
// Run with node --test test/sidekick-ui.js. The bundled headless harness has
// no desktop, network, live IPC or media access. All game data is synthetic.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { nameless, look, settle, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { LIMITS } = require('../src/main/sidekick/memory');

let browser, reader;
test.before(async () => {
  browser = launch();
  reader = await browser.page();
});
test.after(() => browser?.close());

function preload({ settings, ease, limits }) {
  const state = { games: [], key: true, windows: true, paused: false, memory: true, status: '' };
  window.calls = [];
  window.bobApi = {
    ease, on() {}, send() {},
    async invoke(channel, request) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error('Unexpected IPC');
      const { page, name, data } = request;
      if (page === 'home' && name === 'start') return { page: 'sidekick', pages: ['start', 'sidekick'], state: { state: 'ready' } };
      if (page === 'home' && name === 'there') return void (window.ready = true);
      if (page !== 'sidekick') throw new Error('Unknown page ' + page);
      window.calls.push(name);
      if (name === 'enter') return { ok: true, value: { ...state, limits, session: 'visit' } };
      if (name === 'windows') return { ok: true, value: [
        { title: 'The Long Trail', name: '', token: 'trail', locked: false },
        { title: 'Ranked match', name: 'Ranked match', token: 'ranked', locked: true },
      ] };
      if (name === 'register') state.games = [{
        id: 'trail', name: data.name, mode: data.mode, build: '', progress: '', at: 123,
        tips: [{ level: 'nudge', text: 'Look at the carving.', topic: 'Old gate' }],
      }];
      else if (name === 'pause') state.paused = data.paused;
      else if (name === 'save') Object.assign(state.games[0], { build: data.build, progress: data.progress });
      else if (name === 'forget') state.games = [];
      else if (name !== 'view') throw new Error('Unexpected operation ' + name);
      return { ok: true, value: structuredClone(state) };
    },
  };
  window.clickByText = (s) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === s && b.checkVisibility()).click();
  window.select = (n, choice) => {
    const el = document.querySelectorAll('dialog[open] select')[n];
    el.value = choice;
    el.dispatchEvent(new Event('change'));
  };
}

async function inspect(page) {
  await settle(page);
  const visible = await page.evaluate(look);
  assert.deepEqual(page.errors, []);
  assert.deepEqual((await nameless(page)).bad, []);
  assert.ok(visible.wide <= 1);
  assert.deepEqual(visible.cut, []);
  assert.deepEqual(visible.small, []);
  assert.deepEqual(await faint(page, reader, visible.words), []);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.sidekick-home, dialog[open]')].every((el) => el.scrollWidth <= el.clientWidth + 1)));
}

for (const [theme, width] of [['dark', 1100], ['light', 470]]) {
  test('choose a game, edit notes, forget and pause at ' + width + 'px', async (t) => {
    const p = await browser.page(t);
    const settings = { look: theme, accent: '#FFB020', motion: 'less', shortcut: 'Control+Shift+Space', hasKey: true };
    await p.open('home', width, 784, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), limits: LIMITS });
    const click = (name) => p.evaluate((s) => window.clickByText(s), name);
    assert.equal(await p.evaluate(() => navigator.onLine), false);
    assert.deepEqual(await p.evaluate(() => window.calls), ['enter']);
    await inspect(p);
    await click('Choose game');
    await p.waitFor(() => document.querySelector('dialog[open] select') !== null);
    assert.equal(await p.evaluate(() => {
      window.select(0, 'ranked');
      const mode = document.querySelectorAll('dialog[open] select')[1];
      return mode.value === 'competitive' && mode.disabled;
    }), true);
    assert.equal(await p.evaluate(() => {
      window.select(0, 'trail');
      window.select(1, 'solo');
      const title = document.querySelector('dialog[open] input.input');
      title.value = 'The Long Trail';
      title.dispatchEvent(new Event('input'));
      return document.querySelector('dialog[open] .main').disabled;
    }), true);
    await inspect(p);
    await p.evaluate(() => document.querySelector('dialog[open] [type=checkbox]').click());
    await click('Save game');
    await p.waitFor(() => !!document.querySelector('.sidekick-home .row'));
    await p.evaluate(() => document.querySelector('.sidekick-home .row').scrollIntoView({ block: 'center' })); // the new row itself, and not what the word at the lower edge half covers
    await inspect(p);
    await click('Notes');
    await p.evaluate(() => {
      const [build, progress] = document.querySelectorAll('dialog[open] textarea');
      build.value = 'A frost archer';
      progress.value = 'Enter the cavern';
      document.querySelector('dialog[open] summary').click();
    });
    await p.waitFor(() => document.querySelector('dialog[open] details').open && document.querySelector('.sk-tips p').checkVisibility({ contentVisibilityAuto: true }));
    assert.equal(await p.evaluate(() => document.querySelector('.sk-tips p').textContent), 'Look at the carving.');
    await inspect(p);
    await click('Save notes');
    await p.waitFor(() => document.querySelector('.sidekick-home').innerText.includes('Enter the cavern'));
    await click('Forget');
    await click('Cancel');
    await click('Forget');
    await click('Forget game');
    await p.waitFor(() => !document.querySelector('.sidekick-home .row'));
    await click('Pause sidekick');
    await p.waitFor(() => document.querySelector('.sidekick-home').innerText.includes('Resume sidekick'));
    await click('Resume sidekick');
    assert.deepEqual(await p.evaluate(() => window.calls), ['enter', 'windows', 'register', 'save', 'forget', 'pause', 'pause']);
    assert.deepEqual(p.errors, []);
  });
}

test('a complete line fits the detached card and only plain text is shown', async (t) => {
  const p = await browser.page(t);
  const text = 'Notice the <em>mark</em> on the wall. ' + 'Look carefully near the doorway for clues about what opens the gate. '.repeat(3);
  await p.open('sidekick', 436, 220, (line) => {
    window.sidekick = { receive: (show) => { show(line); window.ready = true; } };
  }, { game: 'The Long Trail', level: 'nudge', text: text.slice(0, 220) });
  await settle(p);
  assert.equal(await p.evaluate(() => document.querySelector('#words').textContent), text.slice(0, 220));
  assert.equal(await p.evaluate(() => document.querySelectorAll('em').length), 0);
  assert.ok(await p.evaluate(() => document.querySelector('#clue').getBoundingClientRect().top >= 0));
  assert.deepEqual(p.errors, []);
});
