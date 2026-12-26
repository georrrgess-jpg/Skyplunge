'use strict';
// Real Skill controls and page handlers, with a pretend desktop and only local renderer resources.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { lesson } = require('./teaching');
const { playwright, look, nameless, faint, settle } = require('./access-checks');
const tool = playwright();

test('build and rehearse a checkpoint skill with the keyboard, then edit the right step', { skip: !tool && 'No local Chromium' }, async (t) => {
  const b = lesson(t, { start: { title: 'Work', buttons: {} } }, { start: 'start' });
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1030, height: 820 }, reducedMotion: 'reduce' });
  const reader = await browser.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.exposeFunction('requestSkill', async (name, data) => b.pages[name](data));
  const root = path.resolve(__dirname, '../src/renderer'), assets = path.resolve(__dirname, '../assets');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://skills.test') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="utf-8">
      <link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="panel.css">
      <link rel="stylesheet" href="home/kit.css"><link rel="stylesheet" href="home.css">
      </head><body data-page="skills"><main id="page"><div id="view"><div data-area="skills"></div></div></main><div id="toast" class="toast" hidden></div></body></html>` });
    const base = url.pathname.startsWith('/assets/') ? assets : root;
    const file = path.resolve(base, `.${url.pathname.replace(/^\/assets\//, '/')}`);
    return file.startsWith(base + path.sep) ? route.fulfill({ path: file }) : route.abort();
  });
  await page.goto('https://skills.test/');
  await page.evaluate(async () => {
    const ui = await import('./home/kit.js');
    const { mount } = await import('./home/skills.js');
    let update;
    const call = async (name, data) => {
      const result = await window.requestSkill(name, data);
      if (!['list', 'rehearse'].includes(name)) setTimeout(async () => update(await window.requestSkill('list')), 30);
      return result;
    };
    await mount(document.querySelector('[data-area]'), { ui, call, on: (fn) => (update = fn) });
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const input = (name) => page.getByRole('textbox', { name, exact: true });
  await button('Build a skill').click();
  await input('Skill name').fill('Daily report');
  await input('First step details').fill('Notepad');
  await button('Create skill').click();
  const kind = page.locator('[data-add]');
  await kind.selectOption('type');
  await input('New step for Daily report').fill('Today’s topic is [Topic]');
  await button('Add step').click();
  await input('2. Type “Today’s topic is [Topic]”').waitFor();
  await kind.selectOption('checkpoint');
  await page.getByRole('combobox', { name: 'Insert step' }).selectOption('0');
  await input('New step for Daily report').fill('Untitled - Notepad | Draft');
  await button('Add step').click();
  await input('2. Check for “Untitled - Notepad” or “Draft”').waitFor();
  assert.deepEqual(b.part.store.items[0].lines, ['open Notepad', 'checkpoint Untitled - Notepad | Draft', 'type Today’s topic is {topic}']);
  assert.deepEqual((await nameless(page)).bad, []);
  await button('Done editing: Daily report').click();
  await button('Rehearse: Daily report').click();
  const topic = input('Topic');
  assert.ok(await topic.evaluate((x) => x === document.activeElement));
  await topic.fill('Safety & design');
  await topic.press('Enter');
  await page.getByRole('dialog').waitFor();
  assert.match(await page.locator('.sk-detail').innerText(), /Step 1 of 3/);
  await button('Next step').click();
  assert.match(await page.locator('.sk-detail').innerText(), /Step 2 of 3.*Checkpoint.*complete window title/is);
  await button('Next step').click();
  assert.match(await page.locator('.sk-detail').innerText(), /Safety & design/);
  assert.equal(await button('Next step').isDisabled(), true);
  assert.deepEqual((await nameless(page)).bad, []);
  for (const [width, theme] of [[1030, 'dark'], [580, 'light']]) {
    await page.setViewportSize({ width, height: 820 });
    await page.evaluate((theme) => (document.documentElement.dataset.look = theme), theme);
    await settle(page);
    const { words, wide, cut, small } = await page.evaluate(look);
    assert.ok(wide <= 1, `Overflow ${wide} at ${width}`);
    assert.deepEqual(cut, []);
    assert.deepEqual(small, []);
    assert.deepEqual(await faint(page, reader, words), []);
  }
  await button('Edit steps').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await input('3. Type “Today’s topic is [Topic]”').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), '3. Type “Today’s topic is [Topic]”');
  assert.equal(b.requests.length + b.log.length + b.part.store.items[0].runs, 0);
  assert.ok(!b.part.store.text().includes('Safety & design'));
  assert.deepEqual(errors, []);
});
