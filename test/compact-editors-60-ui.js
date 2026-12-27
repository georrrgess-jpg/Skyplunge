'use strict';
// Synthetic Start and Workshop, at the actual logical size of a 460×640
// window at 200% zoom. The browser pipe has no network or desktop access.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { launch } = require('./ui-browser');
const { settle, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser, folder;
test.before(() => {
  browser = launch();
  if (process.env.BOB_EDITOR_CAPTURE) {
    const base = path.join(__dirname, '..', 'test-output');
    fs.mkdirSync(base, { recursive: true });
    folder = fs.mkdtempSync(path.join(base, 'editors-'));
    console.log(folder);
  }
});
test.after(() => browser.close());
async function capture(p, file) {
  if (folder) fs.writeFileSync(path.join(folder, file + '.png'), await p.screenshot());
}

function preload({ page, settings, ease }) {
  const pages = ['start', 'crew', 'play', 'coach'], heard = {};
  const view = {
    state: 'ready', pages, tasks: [], events: [], hints: [], ideas: [], jobs: [], needs: [],
    spent: { session: 0.1, month: 0.1 }, week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, jobs: 0, usd: 0 })),
  };
  const workshop = { revision: 1, jobs: [{ id: 'brief', title: 'Plan a trip', state: 'working', kind: 'think',
    steps: [], after: [], usd: 0, can: { pause: true, tell: true } }], ask: null, past: [], lanes: 2, going: 1, active: true };
  const base = workshop.jobs[0];
  window.jobs = (list, ask = null) => {
    workshop.jobs = list.map((job) => ({ ...base, title: job.id, ...job }));
    workshop.revision++;
    workshop.ask = ask;
    for (const fn of heard['home:event']) fn({ page: 'crew', data: structuredClone(workshop) });
  };
  window.actions = [];
  window.bobApi = {
    ease, on: (name, fn) => (heard[name] ||= []).push(fn), send() {},
    async invoke(channel, req) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error(channel);
      const key = req.page + '.' + req.name;
      if (key === 'home.start') return { page, pages, state: { state: 'ready' } };
      if (key === 'home.there') window.ready = true;
      if (key === 'start.view') return { ok: true, value: structuredClone(view) };
      if (key === 'crew.state') return { ok: true, value: structuredClone(workshop) };
      if (['crew.start', 'crew.tell', 'start.run', 'crew.pause', 'crew.resume', 'crew.answer'].includes(key)) {
        actions.push([key, req.data]);
        return { ok: true, value: structuredClone(workshop) };
      }
      if (!['home.there', 'crew.look', 'start.due'].includes(key)) throw new Error(key);
      return { ok: true };
    },
  };
}

async function open(t, page, width, height, extra) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look: 'dark', motion: 'less', accent: '#FFB020', hasKey: true, onboarded: true, ...extra };
  await p.open('home', width, height, preload, { page, settings, ease: easeOf(settings, {}, { zoomed: true }) });
  await p.waitFor(() => !!document.querySelector('.ask input, .cw-tell input'));
  await p.evaluate(() => document.fonts.ready.then(() => true));
  await settle(p);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

async function edit(p, selector, text) {
  await p.evaluate((sel) => {
    const box = document.querySelector(sel);
    box.focus();
    box.select();
    box.scrollIntoView({ block: 'center' });
  }, selector);
  await p.type(text);
  await settle(p);
}

function editor(sel) {
  const box = document.querySelector(sel), style = getComputedStyle(box);
  const action = box.closest('.ask, .cw-ask, .cw-tell').querySelector('.btn');
  const field = box.getBoundingClientRect(), button = action.getBoundingClientRect();
  // Chromium exposes the inner editing node's width on a focused input.
  // Measure from the whole border box so we don't subtract padding twice.
  const usable = Math.min(box.clientWidth, field.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth));
  return {
    usable, scroll: box.scrollLeft, stacked: button.top >= field.bottom,
    focused: document.activeElement === box, height: field.height,
    visible: field.left >= 0 && field.right <= innerWidth && field.top >= 0 && field.bottom <= innerHeight &&
      button.right <= innerWidth && button.left >= 0 && button.bottom <= innerHeight &&
      action.contains(document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2)),
  };
}
const large = { contrast: 'high', typeface: 'easy', textSize: 200 };
for (const [w, h, extra] of [[230, 320, large], [290, 420, { ...large, look: 'light' }], [460, 680, {}], [1160, 824, {}]]) {
  test('Start keeps typed words and selected tools legible at ' + w, async (t) => {
    const p = await open(t, 'start', w, h, extra);
    await edit(p, '.ask input', 'Check this task');
    const field = await p.evaluate(editor, '.ask input');
    assert.ok(field.usable >= 130 && field.visible && field.focused && !field.scroll, JSON.stringify(field));
    assert.equal(field.stacked, w < 460);
    await capture(p, 'start-' + w);
    if (field.stacked) {
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(() => document.activeElement.matches('.start-tools')), true);
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(() => document.activeElement.matches('.ask .btn')), true);
    }
    await edit(p, '.ask input', '/timer');
    const choice = await p.evaluate(() => {
      const menu = document.querySelector('.start-suggest'), item = menu.querySelector('[aria-selected=true]');
      const text = item.querySelector('span'), r = text.getBoundingClientRect(), box = menu.getBoundingClientRect();
      const field = document.querySelector('.ask input');
      return {
        words: text.textContent, lines: Math.round(r.height / parseFloat(getComputedStyle(text).lineHeight)), scroll: field.scrollLeft,
        visible: r.top >= box.top && r.bottom <= box.bottom && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
          item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
        action: document.querySelector('.ask .btn').ariaLabel,
      };
    });
    assert.deepEqual(choice, { words: 'Set a timer', lines: 1, scroll: 0, visible: true, action: 'Insert draft' });
    await capture(p, 'timer-' + w);
    await p.keyboard.press('Enter');
    await settle(p);
    assert.deepEqual(await p.evaluate(() => [document.querySelector('.ask input').value, actions]), ['Set a timer for ', []]);
    assert.ok(await p.evaluate(() => {
      const field = document.querySelector('.ask input').getBoundingClientRect(), page = document.getElementById('page').getBoundingClientRect();
      return field.top >= page.top && document.querySelector('.start-times').getBoundingClientRect().bottom <= page.bottom;
    }));
    await capture(p, 'duration-' + w);
    assert.deepEqual((await nameless(p)).bad, []);
  });

  test('Workshop gives both editors a full writing line at ' + w, async (t) => {
    const p = await open(t, 'crew', w, h, extra);
    await edit(p, '.cw-ask textarea', 'Please check this task');
    const ask = await p.evaluate(editor, '.cw-ask textarea');
    assert.ok(ask.usable >= 140 && ask.visible && ask.focused && !ask.scroll && ask.height <= 90, JSON.stringify(ask));
    assert.equal(ask.stacked, w < 460);
    await capture(p, 'workshop-' + w);
    await edit(p, '.cw-tell input', 'Check this task');
    const tell = await p.evaluate(editor, '.cw-tell input');
    assert.ok(tell.usable >= 128 && tell.visible && tell.focused && !tell.scroll, JSON.stringify(tell));
    assert.equal(tell.stacked, w < 460);
    await capture(p, 'tell-' + w);
    await p.keyboard.press('Enter');
    await p.waitFor(() => actions.length > 0);
    assert.deepEqual(await p.evaluate(() => [actions, document.querySelector('.cw-ask textarea').value]),
      [[['crew.tell', { id: 'brief', text: 'Check this task' }]], 'Please check this task']);
    assert.deepEqual(await p.evaluate(() => [document.activeElement.placeholder, document.getElementById('toast').hidden]), ['Update sent', true]);
    await p.evaluate(() => {
      jobs([{ id: 'brief', can: { tell: true, pause: true, show: true, move: true } }]);
      document.querySelector('.cw-keys').scrollIntoView({ block: 'center' });
    });
    assert.deepEqual(await p.evaluate(() => {
      const group = document.querySelector('.cw-keys'), bounds = group.getBoundingClientRect();
      return [...group.children].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < bounds.left - 1 || r.right > bounds.right + 1 || b.scrollWidth > b.clientWidth + 1 ||
          !b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }).map((b) => b.textContent);
    }), []);
    await capture(p, 'actions-' + w);
    await edit(p, '.cw-tell input', 'Another edit');
    assert.equal(await p.evaluate(() => document.activeElement.placeholder), 'Change this job');
    assert.deepEqual((await nameless(p)).bad, []);
  });
}

for (const [w, h] of [[460, 580], [1160, 824]]) {
  test('Workshop Watch reaches the job and progress cannot dislodge its Pause control at ' + w, async (t) => {
    const p = await open(t, 'crew', w, h, {});
    await p.evaluate(() => {
      jobs([{ id: 'Summary' }, { id: 'Reports', step: 'First document' }, { id: 'Search' }]);
      window.reports = () => document.querySelector('[data-id="Reports"]');
      reports().querySelector('.cw-pick').focus();
    });
    await p.keyboard.press('Enter');
    await settle(p);
    assert.deepEqual(await p.evaluate(() => {
      const el = document.activeElement, heading = el.getBoundingClientRect(), page = document.getElementById('page').getBoundingClientRect();
      return [el.id, el.textContent, heading.top >= page.top && heading.bottom <= page.bottom];
    }), ['cw-job', 'Reports', true]);
    await capture(p, 'watch-' + w);
    await p.keyboard.press('Tab');
    assert.equal(await p.evaluate(() => document.activeElement.matches('.cw-tell input')), true);
    const retained = await p.evaluate(() => {
      window.pause = reports().querySelector('[aria-label=Pause]');
      pause.focus();
      jobs([{ id: 'Summary' }, { id: 'Reports', step: 'Second document', usd: .01 }, { id: 'Search' }]);
      return [document.activeElement === pause, reports().querySelector('.cw-cost').hidden,
        document.querySelector('.cw-steps .now').textContent];
    });
    assert.deepEqual(retained, [true, false, 'Second document']);
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => actions), [['crew.pause', 'Reports']]);
    await p.evaluate(() => {
      jobs([{ id: 'Search' }, { id: 'Reports', step: 'Third document' }, { id: 'Summary' }]);
    });
    assert.equal(await p.evaluate(() => document.activeElement === reports().querySelector('[aria-label=Pause]')), true);
    await p.evaluate(() => jobs([{ id: 'Reports', state: 'paused' }, { id: 'Search' }]));
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => document.activeElement.matches('[aria-label=Resume]')), false);
    assert.deepEqual(await p.evaluate(() => actions), [['crew.pause', 'Reports']]);
  });
}

test('Workshop never moves focus from a retired control to a different job or replacement approval', async (t) => {
  const p = await open(t, 'crew', 460, 580, {});
  await p.evaluate(() => {
    jobs([{ id: 'Summary' }, { id: 'Reports' }]);
    document.querySelector('[data-id=Reports] [aria-label=Pause]').focus();
    jobs([{ id: 'Summary' }, { id: 'Search' }]);
  });
  await p.keyboard.press('Enter');
  await p.evaluate(() => {
    const list = [{ id: 'Summary', state: 'asking' }, { id: 'Search' }];
    jobs(list, { id: 2, job: 'Summary', question: 'Move the summary?' });
    document.querySelector('.cw-question .main').focus();
    jobs(list, { id: 3, job: 'Summary', question: 'Delete the summary?' });
  });
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => [actions, document.getElementById('cw-prompt').textContent,
    document.activeElement.closest('.cw-question') === null]), [[], 'Delete the summary?', true]);
});

test('the floating bar resumes a tucked-away message without overwriting it with a slash', async (t) => {
  const p = await browser.page(t);
  await p.open('island', 368, 560, (ease) => {
    const heard = {};
    window.by = (id) => document.getElementById(id);
    window.mode = (typing) => tell('mode', { typing, voice: true, muted: false });
    window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
    window.actions = [];
    window.bobApi = {
      ease, on: (name, fn) => (heard[name] ||= []).push(fn),
      send(name, data) {
        if (name === 'island:ready') window.ready = true;
        if (name === 'island:keys' || name === 'island:submit') actions.push([name, data]);
      },
    };
  }, easeOf({ motion: 'less', ...large }));
  await p.evaluate(() => {
    tell('settings', { look: 'dark', accent: '#FFB020' });
    tell('pages', ['coach', 'crew']);
    tell('state', { state: 'ready' });
    tell('hover', true);
    mode(true);
  });
  await p.waitFor(() => document.activeElement.id === 'text');
  const words = 'Compare the two reports before I send them';
  await p.type(words);
  await p.evaluate(() => by('text').setSelectionRange(8, 11));
  for (const type of ['keyDown', 'keyUp']) await p.context().newCDPSession().send('Input.dispatchKeyEvent', {
    type, key: 'd', code: 'KeyD', modifiers: 2, windowsVirtualKeyCode: 68,
  });
  await p.evaluate(() => mode(false));
  await p.waitFor(() => by('all').checkVisibility());
  await settle(p);
  await capture(p, 'resume-draft');
  assert.deepEqual(await p.evaluate(() => {
    const b = by('all'), r = b.getBoundingClientRect();
    return [b.textContent, by('chips').hidden, b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
      b.scrollWidth <= b.clientWidth + 1, actions];
  }), ['Resume draft', true, true, true, [['island:keys', null]]]);
  await p.evaluate(() => { by('all').click(); mode(true); });
  assert.deepEqual(await p.evaluate(() => [document.activeElement.id, by('text').value,
    by('text').selectionStart, by('text').selectionEnd, actions.map(([key]) => key)]),
  ['text', words, 8, 11, ['island:keys', 'island:keys']]);
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => actions.at(-1)), ['island:submit', { text: words, direct: 'typed' }]);
  await p.evaluate(() => mode(false));
  await p.waitFor(() => by('all').checkVisibility());
  assert.equal(await p.evaluate(() => by('all').textContent), 'All I can do');
  await p.evaluate(() => { by('all').click(); mode(true); });
  assert.equal(await p.evaluate(() => by('text').value), '/');
  assert.deepEqual(p.errors, []);
});
