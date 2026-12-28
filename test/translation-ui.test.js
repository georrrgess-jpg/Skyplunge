'use strict';
// Render the real pages with a synthetic local bridge. Never access Windows,
// any personal windows or a live model from this test.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { playwright, nameless, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { LANGUAGES } = require('../src/main/translation/request');
const tool = playwright(), skip = tool ? false : 'Playwright is not installed';
let browser;
test.before(async () => { if (tool) browser = await tool.chromium.launch(); });
test.after(async () => browser?.close());

async function open(t) {
  const p = await browser.newPage({ viewport: { width: 1120, height: 820 }, reducedMotion: 'reduce' });
  t.after(() => p.close());
  p.setDefaultTimeout(12000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== 'https://bob.invalid' || !/^\/[\w./-]+$/.test(u.pathname)) return route.abort();
    const file = path.join(__dirname, '..', u.pathname.startsWith('/assets/') ? '' : 'src/renderer', u.pathname);
    return fs.existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 });
  });
  const settings = { look: 'dark', motion: 'less', accent: '#FFB020', shortcut: 'Control+Shift+Space', hasKey: true };
  await p.addInitScript(({ ease, languages, settings }) => {
    const heard = {};
    window.events = [];
    window.push = (name, data) => (heard[name] || []).forEach((fn) => fn(data));
    window.bobApi = {
      ease, on: (c, fn) => (heard[c] ||= []).push(fn), send: (c, data) => window.events.push([c, data]),
      invoke: async (c, d) => {
        if (c === 'settings:get') return settings;
        if (c !== 'home:call') return null;
        if (d.page === 'home') return d.name === 'start' ? { page: 'translation', pages: ['start', 'translation'], state: { state: 'ready' } } : {};
        if (d.page !== 'translation') return { ok: true, value: null };
        window.events.push([d.name, d.data]);
        const values = {
          enter: { session: 'demo', languages, language: 'English', active: false, cached: 6, windows: true, key: true, status: '' },
          choices: [{ id: 'opaque', name: 'A very long example title '.repeat(10), app: 'Notes' }],
          picture: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
          packs: ['es-ES', 'ja-JP'], source: { source: d.data?.source },
          language: { language: d.data?.language }, start: { active: true, status: 'Reading' }, stop: { active: false, status: '' }, clear: { cached: 0 },
        };
        return { ok: true, value: values[d.name] };
      },
    };
  }, { ease: easeOf(settings, {}, { zoomed: true }), settings, languages: LANGUAGES });
  const inspect = async (name) => {
    await settle(p);
    assert.deepEqual(errors, []);
    assert.deepEqual((await nameless(p)).bad, []);
    if (process.env.BOB_TRANSLATION_SHOTS === '1') {
      const output = path.join(__dirname, '..', 'test-output', 'ui');
      fs.mkdirSync(output, { recursive: true });
      await p.screenshot({ path: path.join(output, 'translation-' + name + '.png') });
    }
  };
  return { p, inspect };
}

test('a press on the picture of a window translates it; the page fits narrow and large, and the example shows the original', { skip, timeout: 40000 }, async (t) => {
  const { p, inspect } = await open(t);
  const home = p.locator('.translation-home');
  const click = (name) => home.getByRole('button', { name, exact: true }).click();
  await p.goto('https://bob.invalid/home.html');
  await home.waitFor();
  await inspect('home');
  assert.deepEqual(await p.evaluate(() => window.events.map(([name]) => name)), ['enter', 'choices', 'picture']);
  // The example turns into English by itself, and shows the original where one points.
  const line = home.locator('.tr-pair').first();
  await home.locator('.tr-pair.done').nth(4).waitFor();
  assert.equal(await line.locator('[lang=es]').evaluate((el) => getComputedStyle(el).opacity), '0');
  await line.hover();
  await p.waitForFunction(() => getComputedStyle(document.querySelector('.tr-pair [lang=es]')).opacity === '1');
  await home.getByLabel('Translate into').selectOption('Japanese');
  await home.locator('summary').click();
  await home.getByLabel('Language of the original').selectOption('es-ES');
  await home.getByText('What goes out').waitFor();
  for (const width of [1120, 470]) {
    await p.setViewportSize({ width, height: 780 });
    await inspect('pick-' + width);
    assert.ok(await home.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  }
  // One press on the picture of a window is all it takes. Nobody has to look after a memory of lines.
  assert.equal(await home.locator('.tr-window img').count(), 1);
  await home.getByRole('button', { name: /^Translate A very long/ }).click();
  assert.deepEqual(await p.evaluate(() => window.events.find(([k]) => k === 'start')), ['start', { session: 'demo', language: 'Japanese', id: 'opaque' }]);
  await click('Stop');
  await home.locator('.tr-running').waitFor({ state: 'hidden' });
  assert.equal(await home.getByText(/cache|in memory/i).count(), 0);
});

test('overlay uses coordinates, colors and plain text, and reveals the original on pointing', { skip, timeout: 30000 }, async (t) => {
  const { p, inspect } = await open(t);
  await p.setViewportSize({ width: 600, height: 400 });
  await p.goto('https://bob.invalid/translation.html');
  await p.evaluate(() => window.push('translation:frame', {
    w: 1200, h: 800, rows: [{ x: 48, y: 128, w: 256, h: 34, bg: 'rgb(20, 40, 60)', fg: 'rgb(250, 241, 220)', weight: 700, size: 36, label: '<b>Next train</b>' }],
  }));
  const line = p.locator('#lines > div');
  assert.equal(await line.textContent(), '<b>Next train</b>');
  assert.equal(await line.locator('b').count(), 0);
  assert.deepEqual(await line.boundingBox(), { x: 23, y: 63, width: 130, height: 19 });
  assert.deepEqual(await line.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.pointerEvents, style.backgroundColor, style.color, style.fontWeight];
  }), ['none', 'rgb(20, 40, 60)', 'rgb(250, 241, 220)', '700']);
  await p.mouse.move(60, 70);
  assert.equal(await line.evaluate((el) => el.style.opacity), '0');
  await p.mouse.move(60, 175);
  assert.equal(await line.evaluate((el) => el.style.opacity), '');
  await inspect('sheet');
  await p.evaluate(() => window.push('translation:frame', null));
  assert.equal(await line.count(), 0);
});

test('the movable strip names its controls and shows rolling USD per minute only when following', { skip, timeout: 30000 }, async (t) => {
  const { p, inspect } = await open(t);
  await p.setViewportSize({ width: 442, height: 58 });
  await p.goto('https://bob.invalid/translation-bar.html');
  const status = (following) => p.evaluate((following) => window.push('translation:status', {
    status: '18 lines in English', usd: 0.00256, following, language: 'English',
  }), following);
  await status(false);
  assert.doesNotMatch(await p.locator('body').innerText(), /min|\$/);
  await p.getByRole('button', { name: 'Keep going' }).click();
  await status(true);
  assert.match(await p.locator('#info').innerText(), /\$0\.0026\/min/);
  await inspect('live');
  await p.getByRole('button', { name: 'Pause' }).click();
  await p.getByRole('button', { name: 'Stop translating' }).click();
  assert.deepEqual(await p.evaluate(() => window.events), [
    ['translation:ready', undefined], ['translation:follow', true], ['translation:follow', false], ['translation:stop', undefined],
  ]);
});
