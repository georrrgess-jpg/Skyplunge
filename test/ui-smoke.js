// Run with node --test test/ui-smoke.js. Only the renderers run, with an in-memory
// preload in place of Electron, and screenshots in the ignored test-output/ui folder.
'use strict';
require('./own-home');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { launch } = require('./ui-browser');
const { nameless, look, faint, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');

const output = path.join(__dirname, '..', 'test-output', 'ui');
let browser, reader;
test.before(async () => {
  fs.mkdirSync(output, { recursive: true });
  browser = launch();
  reader = await browser.page(); // Only decodes screenshots, remains blank between tests.
});
test.after(() => browser?.close());

// This whole function runs in the test tab before the first module is imported.
function preload({ settings, ease }) {
  const pages = 'start crew history review evidence rules skills spaces tutorials memory files rewind connections study sheets guides lab camera widgets web learned privacy'.split(' ');
  const task = (id, title, more) => ({ id, title, kind: 'todo', on: true, when: '', next: null, done: null, repeats: '', ...more });
  const tasks = [task('a', 'Print the blueprints', { next: Date.now() + 60000, when: 'In a minute' }),
    task('b', 'Check the final diagram and label all the components before the workshop')];
  const view = {
    pages, state: 'ready', now: null, hints: [], needs: [], events: [], tasks,
    jobs: [{ id: 5, text: 'Prepare a reading list', said: 'Three books', at: Date.now() - 600000 }],
    ideas: [{ icon: 'clock', text: 'Set a timer for ten minutes' }],
    spent: { session: 0.03, month: 0.4 }, week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, jobs: i, usd: i / 100 })),
  };
  const heard = {};
  window.messages = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.bobApi = {
    ease,
    on: (channel, fn) => (heard[channel] ||= []).push(fn),
    send(channel, data) {
      if (['tasks:ready', 'island:ready'].includes(channel)) window.ready = true;
      messages.push([channel, data]);
    },
    async invoke(channel, request) {
      if (channel === 'settings:get') return settings;
      if (channel !== 'home:call') throw new Error('Unexpected call ' + channel);
      const { page, name, data } = request, key = page + '.' + name;
      messages.push([key, data]);
      if (key === 'home.start') return { page: 'start', pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') window.ready = true;
      const results = {
        'home.there': null, 'start.view': view, 'start.due': tasks.length, 'start.tasks': null,
        'start.run': { taken: true, stays: true }, 'review.view': { current: null, waiting: 0 }, 'review.decide': null,
        'camera.here': 1, 'camera.preview': null, 'camera.cancel': null, 'camera.leave': null,
        'camera.send': { answer: 'The blue square is on the left.', points: [{ x: 250, y: 500, label: 'Blue square', why: 'One of two shapes' }] },
      };
      if (!Object.hasOwn(results, key)) throw new Error('Unexpected call ' + key);
      return { ok: true, value: structuredClone(results[key]) };
    },
  };
  const blocked = async () => { console.error('Media device access attempted'); throw new Error('Media device access attempted'); };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: blocked, getDisplayMedia: blocked, enumerateDevices: blocked } });
  window.showTasks = () => {
    tell('tasks:place', { max: innerHeight - 48 });
    tell('tasks:list', { items: [...tasks, task('c', 'Pick colors', { done: Date.now() })], pinned: false, h12: true });
    tell('tasks:show', { ids: [], pinned: false, keyboard: true });
  };
  window.showIsland = () => {
    tell('pages', pages);
    tell('mode', { typing: false, voice: true, muted: false });
    tell('asked', 'Organize the sample diagrams');
    tell('state', { state: 'acting', detail: 'Reading labels' });
    tell('plan', { steps: ['Open the diagrams', 'Check the shapes', 'Sort the files'], at: 2 });
    tell('jobs', { items: [
      { id: 1, title: 'Organize the diagrams', state: 'running', kind: 'hands' },
      { id: 2, title: 'Compare two designs', state: 'background', kind: 'web', detail: 'Reading notes' },
      { id: 3, title: 'Check the parts list', state: 'failed', kind: 'web', detail: 'List unavailable' },
    ] });
    tell('hover', true);
  };
}

async function open(t, file, theme, width, height) {
  const page = await browser.page(t);
  const settings = { look: theme, accent: '#FFB020', shortcut: 'Control+Shift+Space', motion: file === 'tasks' && theme === 'light' ? 'auto' : 'less', hasKey: true };
  await page.open(file, width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: file === 'home' }) });
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  await page.evaluate(({ file, settings }) => {
    if (file === 'home') return;
    document.documentElement.style.background = settings.look === 'light' ? '#cfdbe8' : '#22304a';
    tell(file === 'tasks' ? 'tasks:settings' : 'settings', settings);
  }, { file, settings });
  const issues = [];
  // Keep checking after a visual problem so we get every screenshot in one run.
  page.capture = async (name) => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await settle(page);
    const tag = [name, theme, width].join('-');
    fs.writeFileSync(path.join(output, tag + '.png'), await page.screenshot());
    const ax = await nameless(page), seen = await page.evaluate(look);
    // As for checkboxes in look(), a wrapping label is part of the hit area.
    // The Add field in particular has padding on the label, outside the input.
    const small = await page.evaluate((targets) => {
      for (const el of document.querySelectorAll('label input[aria-label]')) {
        const label = el.closest('label'), box = label.getBoundingClientRect(), b = el.getBoundingClientRect();
        if (label.control !== el || box.height < 24 || box.width < 24 || getComputedStyle(label).pointerEvents === 'none') continue;
        const i = targets.indexOf(el.ariaLabel.slice(0, 50) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
        if (i >= 0) targets.splice(i, 1);
      }
      return targets;
    }, seen.small);
    const problems = {
      'missing names': ax.bad, 'small targets': small, clipped: seen.cut,
      'low contrast': await faint(page, reader, seen.words),
    };
    if (seen.wide > 1) issues.push(tag + ' horizontal overflow ' + seen.wide + 'px');
    if (!ax.all || !seen.words.length) issues.push(tag + ' empty view');
    for (const [kind, list] of Object.entries(problems)) if (list.length) issues.push(tag + ' ' + kind + ' ' + [...new Set(list)].join(', '));
    assert.equal(await page.evaluate(() => document.documentElement.dataset.look), theme);
  };
  t.after(() => assert.deepEqual([...new Set([...page.errors, ...issues])], []));
  return page;
}

for (const theme of ['dark', 'light']) {
  for (const [width, height] of [[1160, 824], [460, 560]]) {
    test('Start and capabilities in ' + theme + ' at ' + width, async (t) => {
      const p = await open(t, 'home', theme, width, height);
      await p.capture('home');
      await p.evaluate(() => {
        document.querySelector('.ask input').value = 'Keep this draft';
        document.querySelector('.capabilities [aria-controls="cap-results"]').click();
        document.querySelector('.capabilities').scrollIntoView();
      });
      assert.ok(await p.evaluate(() => document.activeElement.matches('.capabilities input[type=search]')));
      assert.ok(await p.evaluate(() => document.querySelectorAll('#cap-results button').length > 10));
      await p.capture('capabilities');
      await p.type('tidy');
      await p.keyboard.press('Enter');
      assert.ok(await p.evaluate(() => document.activeElement.matches('#cap-results button')));
      await p.keyboard.press('Enter');
      assert.match(await p.evaluate(() => document.activeElement.value), /tidy/i);
      await p.keyboard.press('ArrowUp');
      assert.equal(await p.evaluate(() => document.activeElement.value), 'Keep this draft');
      assert.ok(await p.evaluate(() => !messages.some(([k]) => k === 'start.run')));
      await p.keyboard.press('Enter');
      await p.waitFor(() => messages.some(([k, data]) => k === 'start.run' && data === 'Keep this draft'));
      await p.evaluate(() => tell('home:event', { page: 'start', data: { answer: { asked: 'Keep this draft', text: 'Draft ready' } } }));
      await p.waitFor(() => document.querySelector('.reply').innerText.includes('Draft ready'));
    });

    for (const area of ['camera', 'review']) test(area + ' in ' + theme + ' at ' + width, async (t) => {
      const p = await open(t, 'home', theme, width, height);
      await p.evaluate((name) => tell('home:go', name), area);
      await p.waitFor(() => document.body.dataset.page !== 'start' && !document.querySelector('.bones'));
      assert.equal(await p.evaluate(() => document.body.dataset.page), area);
      assert.equal(await p.evaluate(() => document.querySelector('.trouble')?.innerText), undefined);
      if (area === 'camera') await camera(p);
      else await review(p);
    });
  }

  test('island in ' + theme, async (t) => {
    const p = await open(t, 'island', theme, 620, 560);
    await p.evaluate(() => showIsland());
    await p.waitFor(() => document.querySelector('#jobs .failed')?.checkVisibility({ visibilityProperty: true }));
    await p.capture('island');
    await p.evaluate(() => document.getElementById('follow').focus());
    await p.keyboard.press('Enter');
    await p.evaluate(() => tell('hover', false));
    await p.waitFor(() => document.getElementById('follow').ariaPressed === 'true' && document.getElementById('foot').hidden);
    await p.capture('island-pinned');
    await p.evaluate(() => {
      tell('state', { state: 'asking', detail: '' });
      tell('approval', { id: 9, question: 'Delete the sample diagrams?' });
      tell('mode', { typing: true, voice: false, muted: true });
    });
    await p.waitFor(() => document.activeElement.id === 'no');
    await p.capture('approval');
    assert.ok(await p.evaluate(() => !messages.some(([k]) => k === 'island:answer')));
  });

  for (const width of [620, 368]) test(`resting and ready island in ${theme} at ${width}`, async (t) => {
    const p = await open(t, 'island', theme, width, 560);
    await p.evaluate(() => tell('state', { state: 'off' }));
    await settle(p);
    const rest = await p.evaluate(() => messages.filter(([k]) => k === 'island:rect').at(-1)[1]);
    assert.equal(rest.height, 22);
    assert.equal(rest.x + rest.width / 2, width / 2);
    // At the edge Bob sleeps with no visible words. Capture that separately.
    fs.writeFileSync(path.join(output, `island-asleep-${theme}-${width}.png`), await p.screenshot());
    await p.evaluate(() => tell('hover', true));
    await p.waitFor(() => document.getElementById('island').classList.contains('near'));
    await p.capture('island-wake');
    await p.evaluate(() => {
      tell('pages', ['evidence', 'crew', 'review', 'camera']);
      tell('mode', { typing: false, voice: true, muted: false });
      tell('tasks:count', { count: 3 });
      tell('state', { state: 'ready' });
      tell('ideas', ['Plan my day', 'Set a timer']);
    });
    await p.capture('island-ready');
    await p.evaluate(() => document.querySelector('#launch [data-page="evidence"]').focus());
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => messages.filter(([key]) => ['island:submit', 'island:home'].includes(key))), [['island:home', 'evidence']]);
    await p.evaluate(() => {
      showIsland();
      tell('jobs', { items: [
        { id: 1, title: 'Organize the diagrams', state: 'running', kind: 'hands' },
        { id: 2, title: 'Check the order', state: 'background', kind: 'web', detail: 'Waiting for you', phase: 'attention' },
        { id: 3, title: 'Compare the plans', state: 'background', kind: 'think', detail: 'Paused', phase: 'paused' },
      ] });
    });
    await p.capture('island-waiting');
    assert.match(await p.evaluate(() => document.getElementById('jobsSum').textContent), /1 needs you, 1 paused/);
    await p.evaluate(() => {
      document.getElementById('follow').click();
      tell('hover', false);
    });
    await p.waitFor(() => document.getElementById('foot').hidden);
    await p.evaluate(() => document.getElementById('follow').click());
    await p.waitFor(() => !document.getElementById('island').classList.contains('open'));
    await p.capture('island-compact');
    await p.evaluate(() => document.getElementById('more').focus());
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => messages.filter(([key]) => key === 'island:home').at(-1)), ['island:home', 'crew#2']);
  });

  test('large type and high contrast island in ' + theme, async (t) => {
    const p = await open(t, 'island', theme, 720, 760);
    await p.evaluate((settings) => {
      tell('ease', settings);
      tell('pages', ['evidence', 'crew', 'review', 'camera']);
      tell('mode', { typing: false, voice: false, muted: true });
      tell('state', { state: 'ready' });
      tell('hover', true);
    }, easeOf({ textSize: 200, typeface: 'easy', contrast: 'high', motion: 'less' }));
    await p.waitFor(() => !document.getElementById('launch').hidden);
    await p.capture('island-large');
    assert.equal(await p.evaluate(() => new Set([...document.querySelectorAll('#launch button')].map((b) => b.offsetTop)).size), 2);
    await p.evaluate(() => showIsland());
    await p.capture('island-large-work');
    const overflow = await p.evaluate(() => ['drawerIn', 'plan', 'jobList'].filter((id) => {
      const el = document.getElementById(id);
      return el.scrollWidth > el.clientWidth + 1;
    }));
    assert.deepEqual(overflow, []);
  });

  test('task panel in ' + theme, async (t) => {
    const p = await open(t, 'tasks', theme, 420, 480);
    await p.evaluate(() => showTasks());
    await p.waitFor(() => document.documentElement.classList.contains('shown'));
    await p.capture('tasks');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'text', 'Opening Tasks by keyboard should focus Add a task');
    assert.match(await p.evaluate(() => document.querySelector('#list').innerText), /Print the blueprints/);
    await p.type('Prepare examples');
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => messages.filter(([k]) => k === 'tasks:add')), [['tasks:add', { text: 'Prepare examples' }]]);
    await p.evaluate(() => tell('tasks:list', { items: [], h12: true }));
    await p.waitFor(() => !document.querySelector('#empty').hidden);
    await p.capture('tasks-empty');
  });
}

async function camera(p) {
  await p.waitFor(() => document.querySelector('.camera-start')?.checkVisibility());
  await p.capture('camera');
  // An in-memory PNG exercises the real import and JPEG preview without a file dialog or a device.
  await p.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 320 });
    const g = canvas.getContext('2d');
    g.fillStyle = '#1369d4';
    g.fillRect(80, 80, 160, 160);
    g.fillStyle = '#f89500';
    g.beginPath();
    g.arc(480, 160, 80, 0, 2 * Math.PI);
    g.fill();
    const png = await new Promise((done) => canvas.toBlob(done)), files = new DataTransfer();
    files.items.add(new File([png], 'shapes.png', { type: 'image/png' }));
    const input = document.querySelector('.camera-card input[type=file]');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
  });
  await p.waitFor(() => document.activeElement.id === 'photo-question');
  await p.type('Where is the blue square?');
  assert.deepEqual(await p.evaluate(() => messages.map(([k]) => k).filter((k) => k.startsWith('camera.'))), ['camera.here', 'camera.cancel', 'camera.preview']);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Send');
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelector('.camera-answer').innerText.includes('blue square'));
  assert.deepEqual(await p.evaluate(() => messages.filter(([k]) => k === 'camera.send').map(([, d]) =>
    [d.question, d.photo.startsWith('data:image/jpeg;'), d.photo === document.querySelector('.camera-picture img').src])), [['Where is the blue square?', true, true]]);
  await p.capture('camera-answer');
  await p.evaluate(() => tell('home:event', { page: 'camera', data: { cancel: true } }));
  assert.ok(await p.evaluate(() => !document.querySelector('.camera-picture img').hasAttribute('src') && !document.querySelector('#photo-question').value));
}

async function review(p) {
  const plan = { current: { id: 7, kind: 'task', items: [
    { title: 'Organize the sample diagrams', detail: 'Move two diagrams into the examples folder.' },
    { title: 'Make a checklist', detail: 'List the remaining diagrams.' },
  ] }, waiting: 1 };
  // With nothing to look at there is an example that decides nothing
  await p.waitFor(() => document.querySelector('.review-panel')?.innerText.includes('Nothing to look at'));
  await p.capture('review-empty');
  await p.evaluate(() => [...document.querySelectorAll('.review-panel button')].find((b) => /Three steps/.test(b.innerText)).click());
  assert.equal(await p.evaluate(() => document.querySelectorAll('.review-row').length), 3);
  await p.evaluate((data) => tell('home:event', { page: 'review', data }), plan);
  await p.waitFor(() => document.querySelector('#view').innerText.includes('Organize the sample diagrams'));
  await p.capture('review');
  await p.evaluate(() => document.querySelector('.review-tools button:last-child').click());
  assert.ok(await p.evaluate(() => document.querySelector('.review-panel .main').disabled));
  await p.evaluate(() => document.querySelectorAll('.review-row input')[1].click());
  assert.match(await p.evaluate(() => document.querySelector('.review-tools').innerText), /1 left out/);
  await p.capture('review-partial');
  assert.ok(await p.evaluate(() => !messages.some(([k]) => k === 'review.decide')));
  await p.evaluate(() => document.querySelector('.review-panel .main').focus());
  await p.keyboard.press('Enter');
  assert.deepEqual(await p.evaluate(() => messages.filter(([k]) => k === 'review.decide')), [['review.decide', { id: 7, selected: [1] }]]);
  await p.evaluate(() => tell('home:event', { page: 'review', data: {
    current: { id: 8, kind: 'files', items: [{ title: 'diagram.png', detail: 'Move to Examples' }] }, waiting: 0,
  } }));
  assert.match(await p.evaluate(() => document.querySelector('.review-panel').innerText), /diagram\.png/);
  await p.evaluate(() => [...document.querySelectorAll('.review-panel button')].find((b) => b.innerText === 'Leave it all').click());
  assert.deepEqual(await p.evaluate(() => messages.at(-1)), ['review.decide', { id: 8, selected: null }]);
}
