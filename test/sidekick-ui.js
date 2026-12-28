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
  const state = { games: [], key: true, windows: true, paused: false, memory: true, status: '', busy: false };
  const heard = [];
  window.calls = [];
  window.push = (patch) => { Object.assign(state, patch); heard.forEach((fn) => fn({ page: 'play', data: { games: true } })); };
  window.bobApi = {
    ease, on: (channel, fn) => { if (channel === 'home:event') heard.push(fn); }, send() {},
    async invoke(channel, request) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error('Unexpected IPC');
      const { page, name, data } = request;
      // The old name of the page still leads to its games.
      if (page === 'home' && name === 'start') return { page: 'sidekick', pages: ['start', 'sidekick', 'play'], state: { state: 'ready' } };
      if (page === 'home' && name === 'there') return void (window.ready = true);
      if (page === 'play' && name === 'view') return { ok: true, value: { active: false, visible: false, accent: '#FFB020' } };
      if (page !== 'sidekick') return { ok: true, value: null };
      window.calls.push(name);
      if (name === 'enter') return { ok: true, value: { ...state, limits, session: 'visit' } };
      if (name === 'list') return { ok: true, value: { ...state, games: state.games.map(({ id, name, mode, at, tips }) => ({ id, name, mode, at, clues: tips.length })) } };
      if (name === 'windows') return { ok: true, value: [
        { title: 'The Long Trail', name: '', token: 'trail', locked: false },
        { title: 'Ranked match', name: 'Ranked match', token: 'ranked', locked: true },
      ] };
      if (name === 'register') { window.registered = data; state.games = [{
        id: 'trail', name: data.name, mode: data.mode, build: '', progress: '', at: 123,
        tips: [{ level: 'nudge', text: 'Look at the carving.', topic: 'Old gate' }],
      }]; return { ok: true, value: { ...structuredClone(state), selected: 'trail' } }; }
      else if (name === 'pause') state.paused = data.paused;
      else if (name === 'stop') state.busy = false;
      else if (name === 'save') Object.assign(state.games[0], { build: data.build, progress: data.progress });
      else if (name === 'forget') state.games = [];
      else if (!['view', 'leave'].includes(name)) throw new Error('Unexpected operation ' + name);
      return { ok: true, value: structuredClone(state) };
    },
  };
  window.clickByText = (s) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === s && b.checkVisibility()).click();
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
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.play-home, dialog[open]')].every((el) => el.scrollWidth <= el.clientWidth + 1)));
}

for (const [theme, width] of [['dark', 1100], ['light', 520]]) {
  test('add a game, write notes, stop, go on and forget it at ' + width + 'px', async (t) => {
    const p = await browser.page(t);
    const settings = { look: theme, accent: '#FFB020', motion: 'less', shortcut: 'Control+Shift+Space', hasKey: true };
    await p.open('home', width, 784, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }), limits: LIMITS });
    const click = (name) => p.evaluate((s) => window.clickByText(s), name), box = (words) => p.evaluate((s) => document.querySelector('#games').innerText.includes(s), words);
    await p.waitFor(() => !!document.querySelector('#games .btn'));
    assert.equal(await p.evaluate(() => navigator.onLine), false);
    assert.equal(await p.evaluate(() => document.body.dataset.page), 'play', 'the old page leads there');
    assert.deepEqual(await p.evaluate(() => window.calls), ['list'], 'no private visit just for looking');
    assert.equal(await box('paused'), false, 'nothing to stop or to resume while nothing runs');
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('#games button')].some((b) => /pause|resume|stop/i.test(b.textContent))), false);
    await inspect(p);
    await click('Add a game');
    await p.waitFor(() => document.querySelectorAll('dialog[open] .pl-game').length === 2);
    await p.evaluate(() => document.querySelectorAll('dialog[open] .pl-game')[1].click());
    assert.match(await p.evaluate(() => document.querySelector('dialog[open]').innerText), /stay quiet in this game/);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('dialog[open] [role=radio]')].some((b) => b.checkVisibility())), false, 'an online game is not a choice');
    await p.evaluate(() => {
      document.querySelectorAll('dialog[open] .pl-game')[0].click();
      const title = document.querySelector('dialog[open] input.input');
      title.value = 'The Long Trail';
      title.dispatchEvent(new Event('input'));
    });
    assert.equal(await p.evaluate(() => document.querySelector('dialog[open] .main').disabled), true, 'they say themselves that they play alone');
    await click('I play alone');
    assert.equal(await p.evaluate(() => document.querySelector('dialog[open] .main').disabled), false);
    await inspect(p);
    await click('Add');
    await p.waitFor(() => !document.querySelector('dialog[open]') && !!document.querySelector('#games .row'));
    assert.deepEqual(await p.evaluate(() => window.registered), { session: 'visit', token: 'trail', name: 'The Long Trail', mode: 'solo', confirmed: true });
    // At its end, and without the word at the lower edge, so that nothing is half covered.
    await p.evaluate(() => { document.getElementById('toast').hidden = true; });
    await p.evaluate(() => document.querySelector('#page').scrollTo(0, 1e5));
    await inspect(p);
    await click('Notes');
    await p.waitFor(() => !!document.querySelector('dialog[open] textarea'));
    await p.evaluate(() => {
      const [progress, build] = document.querySelectorAll('dialog[open] textarea');
      build.value = 'A frost archer';
      progress.value = 'Enter the cavern';
      document.querySelector('dialog[open] summary').click();
    });
    await p.waitFor(() => document.querySelector('.pl-clues p')?.checkVisibility({ contentVisibilityAuto: true }));
    assert.equal(await p.evaluate(() => document.querySelector('.pl-clues p').textContent), 'Look at the carving.');
    await inspect(p);
    await click('Save');
    await p.waitFor(() => !document.querySelector('dialog[open]'));
    assert.equal(await box('Enter the cavern'), false, 'what one wrote down stays in the notes');
    // Only while something runs, there is something to stop.
    await p.evaluate(() => window.push({ busy: true }));
    await p.waitFor(() => document.querySelector('#games').innerText.includes('helping you right now'));
    await click('Stop');
    await p.waitFor(() => !document.querySelector('#games').innerText.includes('helping you right now'));
    await p.evaluate(() => window.push({ paused: true }));
    await p.waitFor(() => document.querySelector('#games').innerText.includes('paused'));
    await click('Go on');
    await p.waitFor(() => !document.querySelector('#games').innerText.includes('paused'));
    await click('Forget');
    await click('Forget it');
    await p.waitFor(() => !document.querySelector('#games .row'));
    const calls = await p.evaluate(() => window.calls);
    assert.deepEqual(calls.filter((c) => !['list', 'view'].includes(c)), ['enter', 'windows', 'register', 'leave', 'enter', 'save', 'leave', 'stop', 'enter', 'pause', 'leave', 'enter', 'forget', 'leave']);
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
