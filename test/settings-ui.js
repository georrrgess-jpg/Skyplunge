'use strict';
// The settings as one uses them: one part at a time, the few that people change most on top, a search over all of them and
// over what is set on other pages, and Bob leading to a single one by its name.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look: inspect, nameless, settle, faint } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

function preload({ settings, ease }) {
  const events = {}, saves = (window.saves = []);
  window.tell = (key, data) => { for (const fn of events[key] || []) fn(data); };
  window.bobApi = {
    ease, send() {}, on: (key, fn) => (events[key] ||= []).push(fn),
    async invoke(channel, req) {
      if (channel === 'settings:get') return structuredClone(settings);
      if (channel === 'settings:set') { saves.push(req); Object.assign(settings, req); queueMicrotask(() => window.tell('settings', { ...settings })); return { ok: true }; }
      if (channel !== 'home:call') return null;
      const key = `${req.page}.${req.name}`;
      if (key === 'home.start') return { page: 'settings', pages: ['start', 'settings', 'coach', 'guard', 'privacy'], state: { state: 'ready' } };
      if (key === 'home.there') { window.ready = true; return 'settings'; }
      if (req.page === 'guard') return new Promise(() => {}); // only that one gets there counts here
      if (key === 'trouble.report') return { ok: true, value: window.trouble || {} };
      return { ok: true, value: key === 'news.view' ? { version: '7.0.0', looked: 1 } : key === 'self.changes' ? [] : null };
    },
  };
}
let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());
async function open(t, width = 1240, height = 860, more = {}) {
  const page = await browser.page(t), settings = { ...DEFAULTS, usual: DEFAULTS, version: '7.0.0', browsers: [], look: 'dark', motion: 'less', onboarded: true, hasKey: true, ...more };
  await page.open('home', width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await page.waitFor(() => document.querySelectorAll('#jump a').length === 11 && document.querySelector('#s-often h2'));
  return page;
}
/** The headings that can be seen, which say what is open. */
const heads = (page) => page.evaluate(() => [...document.querySelectorAll('#settings > * > h2')].filter((x) => x.checkVisibility() && !x.closest('[inert]')).map((x) => x.textContent));
const press = (page, name) => page.evaluate((n) => [...document.querySelectorAll('#jump a')].find((a) => a.textContent === n).click(), name);
const find = (page, words) => page.evaluate((w) => { const f = document.getElementById('find'); f.value = w; f.dispatchEvent(new Event('input')); }, words);

for (const [width, look, size] of [[1240, 'dark', 100], [520, 'light', 100], [700, 'dark', 200]]) {
  test(`one part at a time, each of them whole at ${width} px (${look}, ${size} %)`, async (t) => {
    const page = await open(t, width, 860, { look, ...(size > 100 && { textSize: size }) });
    assert.deepEqual(await heads(page), ['Often changed']);
    const names = await page.evaluate(() => [...document.querySelectorAll('#jump a')].map((a) => a.textContent));
    assert.deepEqual(names, ['Often changed', 'Look', 'Voice', 'Hey Bob', 'How I work', 'Writing', 'Pace and cost', 'About you', 'Accessibility', 'At your mouse', 'Keys and updates']);
    for (const name of names) {
      await press(page, name);
      assert.deepEqual(await heads(page), name === 'Keys and updates' ? ['OpenAI key', 'Shortcuts', 'Start and updates'] : [name === 'Hey Bob' ? '“Hey Bob”' : name]);
      assert.equal(await page.evaluate(() => document.querySelector('#jump [aria-current]').textContent), name);
      await settle(page);
      const seen = await page.evaluate(inspect);
      assert.deepEqual(seen.cut, [], name);
      assert.deepEqual(seen.small, [], name);
      assert.ok(seen.wide <= 1, name);
      if (['Look', 'Pace and cost'].includes(name)) assert.deepEqual(await faint(page, reader, seen.words), [], name);
    }
    assert.deepEqual((await nameless(page)).bad, []);
    assert.deepEqual(page.errors, []);
  });
}

test('what is often changed is the same setting as below, whichever of the two is pressed', async (t) => {
  const page = await open(t);
  const here = (id) => page.evaluate((x) => [...document.querySelectorAll(`#s-often [aria-label="${document.getElementById(x).getAttribute('aria-label')}"] [role=radio]`)].find((b) => b.getAttribute('aria-checked') === 'true').textContent, id);
  assert.equal(await here('pace'), 'Balanced');
  await page.evaluate(() => [...document.querySelectorAll('#s-often [role=radio]')].find((b) => b.textContent === 'Cheapest').click());
  await page.waitFor(() => window.saves.length === 1);
  assert.deepEqual(await page.evaluate(() => window.saves), [{ pace: 'saver' }]);
  assert.equal(await here('pace'), 'Cheapest');
  await page.evaluate(() => document.querySelector('#look [data-v=light]').click());
  await page.waitFor(() => window.saves.length === 2);
  assert.equal(await here('look'), 'Light');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#micId').length), 1, 'no name is there twice');
  // The arrow keys go along here as well.
  await page.evaluate(() => document.querySelector('#s-often [aria-label="How I answer"] [aria-checked=true]').focus());
  await page.keyboard.press('ArrowRight');
  await page.waitFor(() => window.saves.length === 3);
  assert.deepEqual(await page.evaluate(() => [window.saves[2], document.activeElement.textContent, !!document.activeElement.closest('#s-often')]), [{ voice: 'windows' }, 'Windows', true]);
});

test('somebody with the careful pace of before sees Best, and keeps the pace until another is pressed', async (t) => {
  const page = await open(t, 1240, 860, { pace: 'careful' });
  await press(page, 'Pace and cost');
  assert.equal(await page.evaluate(() => document.querySelector('#pace [aria-checked=true]').textContent), 'Best');
  assert.match(await page.evaluate(() => document.querySelector('#paceHelp').textContent), /a third more/);
  assert.deepEqual(await page.evaluate(() => window.saves), []);
});

test('the search goes over all parts and names other pages, and going elsewhere ends it', async (t) => {
  const page = await open(t);
  await press(page, 'Look');
  await find(page, 'cost');
  assert.deepEqual(await heads(page), ['Voice', 'Pace and cost']);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#jump a:not([hidden], .parting *)')].map((a) => a.textContent)), ['Voice', 'Pace and cost']);
  await find(page, 'phishing');
  assert.deepEqual(await heads(page), ['On other pages']);
  await find(page, '');
  assert.deepEqual(await heads(page), ['Look'], 'one is back where one was');
  await find(page, 'microphone');
  await press(page, 'Voice');
  assert.deepEqual([await heads(page), await page.evaluate(() => document.getElementById('find').value)], [['Voice'], '']);
  await find(page, 'phishing');
  await page.evaluate(() => [...document.querySelectorAll('#s-else .hit button')][0].click());
  await page.waitFor(() => document.body.dataset.page === 'guard' || document.querySelector('#settings').hidden);
});

test('a setting that Bob or Ctrl K leads to opens its part, is lit up and has the keyboard', async (t) => {
  const page = await open(t);
  await page.evaluate(() => window.tell('home:go', 'settings#easyAfter'));
  await page.waitFor(() => document.getElementById('easyAfter').closest('.line').classList.contains('found'));
  assert.deepEqual(await heads(page), ['Pace and cost']);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'easyAfter');
  await page.evaluate(() => window.tell('home:go', 'settings#s-easier'));
  await page.waitFor(() => document.querySelector('#jump [aria-current]').textContent === 'Accessibility');
  assert.deepEqual(await heads(page), ['Accessibility']);
  await page.evaluate(() => window.tell('home:go', 'settings#shortcut'));
  await page.waitFor(() => document.getElementById('shortcut').closest('.line').classList.contains('found'));
  assert.deepEqual(await heads(page), ['OpenAI key', 'Shortcuts', 'Start and updates']);
});

test('without a key the first thing is the way to one, and the list of all keys waits behind a button', async (t) => {
  const page = await open(t, 1240, 860, { hasKey: false });
  assert.match(await page.evaluate(() => document.querySelector('#s-often').textContent), /I have no OpenAI key yet/);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#jump a')].find((a) => a.textContent === 'Hey Bob').hidden), true, 'nothing to offer there yet');
  await page.evaluate(() => [...document.querySelectorAll('#s-often button')].find((b) => b.textContent === 'Add your key').click());
  assert.equal(await page.evaluate(() => document.activeElement.id), 'key');
  assert.equal(await page.evaluate(() => document.getElementById('allKeys').checkVisibility()), false);
  await page.evaluate(() => document.getElementById('showKeys').click());
  assert.ok(await page.evaluate(() => document.getElementById('allKeys').checkVisibility() && document.querySelectorAll('#allKeys kbd').length > 6));
  assert.equal(await page.evaluate(() => document.getElementById('showKeys').getAttribute('aria-expanded')), 'true');
});

test('what is wrong with the microphone stands under it, on top and in its own part', async (t) => {
  const page = await browser.page(t), settings = { ...DEFAULTS, usual: DEFAULTS, version: '7.0.0', look: 'light', motion: 'less', onboarded: true, hasKey: true };
  await page.open('home', 1240, 860, preload, { settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await page.evaluate(() => { window.trouble = { hear: { id: 'mute', text: 'Windows has muted this microphone.' } }; dispatchEvent(new Event('focus')); });
  await page.waitFor(() => document.querySelectorAll('.trouble').length === 2);
  assert.equal(await page.evaluate(() => document.querySelector('#s-often .trouble').checkVisibility()), true);
  await page.evaluate(() => { window.trouble = {}; dispatchEvent(new Event('focus')); });
  await page.waitFor(() => !document.querySelector('.trouble'));
});

test('compact settings switch sections without scrolling a clipped tab and keep the current shortcut', async t => {
  const page = await open(t, 480, 800, { look: 'light' });
  const state = await page.evaluate(() => {
    const choice = document.querySelector('.setting-chapter');
    const visible = choice.checkVisibility();
    choice.value = 's-voice';
    choice.dispatchEvent(new Event('change'));
    return [visible, choice.options.length, document.querySelector('#s-voice').inert];
  });
  assert.deepEqual(state, [true, 11, false]);
  await press(page, 'Often changed');
  await page.evaluate(() => document.querySelector('.setting-jump').click());
  assert.equal(await page.evaluate(() => document.querySelector('.setting-chapter').value), 's-key');
  assert.deepEqual(page.errors, []);
});
