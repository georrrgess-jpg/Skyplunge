// Run with node --test test/menu-ui.js. The browser is offline, the desktop
// and user files are absent, and only explicit fixture calls can do anything.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { look, nameless, faint, settle, walk } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser, reader, folder;
test.before(async () => {
  if (process.env.BOB_MENU_CAPTURE) {
    const base = path.join(__dirname, '..', 'test-output');
    fs.mkdirSync(base, { recursive: true });
    folder = fs.mkdtempSync(path.join(base, 'menu-'));
    console.log(folder);
  }
  browser = launch();
  reader = await browser.page();
});
test.after(() => browser?.close());
async function picture(p, name, wait = 0) {
  if (!folder) return;
  if (wait) await p.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), wait);
  fs.writeFileSync(path.join(folder, name + '.png'), await p.screenshot());
}

function preload({ settings, ease }) {
  const pages = 'start crew history review evidence rules skills spaces tutorials memory files rewind connections study sheets guides lab camera widgets web learned privacy settings news paperwork guard translation sidekick play'.split(' ');
  const task = (id, title) => ({ id, title, kind: 'todo', on: true, when: '', next: null, done: null, repeats: '' });
  const tasks = [task('a', 'Check the diagrams'), task('b', 'Print the workshop notes')];
  const view = {
    pages, state: 'ready', hints: [], needs: [], events: [], tasks, ideas: [],
    jobs: [{ id: 5, text: 'Prepare a reading list', said: 'Three books', at: Date.now() - 600000 }],
    spent: { session: 0.04, month: 0.4 }, week: Array.from({ length: 7 }, (_, i) => ({ day: '2026-10-1' + i, jobs: i, usd: 0 })),
  };
  const heard = {};
  window.sent = [];
  window.tell = (channel, data) => (heard[channel] || []).forEach((fn) => fn(data));
  window.listTasks = (items = tasks) => tell('tasks:list', { items: structuredClone(items), h12: true });
  window.bobApi = {
    ease, on: (channel, fn) => (heard[channel] ||= []).push(fn),
    send(channel, data) {
      if (['tasks:ready', 'island:ready', 'overlay:ready'].includes(channel)) window.ready = true;
      sent.push([channel, data]);
    },
    async invoke(channel, request) {
      if (channel === 'settings:get') return settings;
      if (channel === 'settings:set') {
        sent.push([channel, request]);
        if (window.rejectStyle) return { error: 'No changes' };
        Object.assign(settings, request);
        tell('settings', settings);
        return { ok: true };
      }
      if (channel !== 'home:call') throw new Error(channel);
      const { page, name, data } = request, key = page + '.' + name;
      sent.push([key, data]);
      if (key === 'home.start') return { page: 'start', pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') window.ready = true;
      if (key === 'start.tick') {
        if (window.fail) return { ok: false, message: 'Could not save this task.' };
        view.tasks = view.tasks.filter((t) => t.id !== data);
        tell('home:event', { page: 'start', data: {} });
      }
      const values = {
        'home.there': null, 'start.view': view, 'start.due': view.tasks.length, 'start.find': [],
        'start.run': { taken: true }, 'start.tick': null, 'news.view': {}, 'play.view': { active: false, accent: settings.accent },
        'paperwork.enter': { session: 'test', labels: {}, hints: {}, available: true },
        'guard.enter': { session: 'test', enabled: false, items: [] },
        'translation.enter': { session: 'test', languages: ['English'], language: 'English', windows: true, key: true, cached: 0 },
        'sidekick.list': { session: 'test', limits: {}, games: [], memory: true, windows: true, key: true },
      };
      if (!Object.hasOwn(values, key) && name !== 'leave') throw new Error('Unexpected call ' + key);
      return { ok: true, value: structuredClone(values[key]) };
    },
  };
}

async function open(t, file, w, h, extra = {}, reduced = false) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look: 'dark', accent: '#FFB020', hasKey: true, onboarded: true, browsers: ['chrome'], shortcut: 'Control+Shift+Space', motion: 'less', styleKit: { pins: names }, ...extra };
  const session = p.context().newCDPSession();
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
  await p.open(file, w, h, preload, { settings, ease: easeOf(settings, {}, { zoomed: file === 'home' }) });
  assert.equal(await p.evaluate(() => navigator.onLine), false);
  await p.evaluate(async ({ file, settings }) => {
    if (file !== 'home') {
      document.documentElement.style.background = settings.look === 'light' ? '#cfdbe8' : '#22304a';
      tell(file === 'tasks' ? 'tasks:settings' : 'settings', settings);
    }
    await document.fonts.ready;
  }, { file, settings });
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}

const names = ['paperwork', 'translation', 'guard', 'camera', 'evidence', 'rules', 'sidekick', 'play'];
async function customize(p, tab) {
  await p.evaluate(() => document.querySelector('.customize').click());
  await p.waitFor(() => document.querySelector('.personalize[open]'));
  if (tab) await stylePress(p, tab);
}
async function stylePress(p, label) {
  await p.evaluate((name) => {
    const b = [...document.querySelectorAll('.personalize button')].find((x) => x.textContent === name || x.getAttribute('aria-label') === name);
    if (!b || b.disabled) throw new Error(name + ' unavailable');
    b.click();
  }, label);
}
for (const w of [460, 1160]) test('Personalize preview, cancellation and keyboard focus at ' + w, async (t) => {
  const p = await open(t, 'home', w, w === 460 ? 560 : 824, w === 460 ? { look: 'light', contrast: 'high' } : {});
  await p.evaluate(() => document.querySelector('.customize').focus());
  await customize(p);
  await settle(p);
  await picture(p, 'styles-' + w);
  assert.deepEqual((await nameless(p)).bad, []);
  for (const tab of ['Look', 'Start', 'Working']) {
    await stylePress(p, tab);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.personalize, .custom-fields')].every((e) => e.scrollWidth <= e.clientWidth + 1)), true);
  }
  await stylePress(p, 'Look');
  await stylePress(p, 'Focus');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.tiles), 'compact');
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => [document.documentElement.dataset.tiles, document.activeElement.classList.contains('customize'), sent.some(([k]) => k === 'settings:set')]), ['cards', true, false]);
});

test('Personalize saves only visual choices and keeps the new order on reopening', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  await customize(p);
  for (const label of ['Studio', 'Start', 'Move Fill in a form down', 'Remove Play']) await stylePress(p, label);
  await p.evaluate(() => { document.querySelector('.pin-add select').value = 'crew'; });
  await stylePress(p, 'Add');
  await p.evaluate(() => {
    const switches = document.querySelectorAll('.style-switch input');
    switches[0].click();
    switches[2].click();
  });
  assert.ok(await p.evaluate(() => document.body.classList.contains('rail') && document.querySelector('.capabilities').nextElementSibling.classList.contains('daily-recap')), 'the tools go over the day, which stands first by itself');
  await picture(p, 'arrange');
  await stylePress(p, 'Working');
  await stylePress(p, 'Target');
  await picture(p, 'working-settings');
  await p.evaluate(() => { window.rejectStyle = true; });
  await stylePress(p, 'Apply');
  await p.waitFor(() => document.querySelector('.style-status').textContent.includes('Try again'));
  await p.evaluate(() => { window.rejectStyle = false; });
  await stylePress(p, 'Apply');
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => Object.keys(sent.filter(([k]) => k === 'settings:set').at(-1)[1]).sort()), ['accent', 'styleKit']);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cap-choice')].map((b) => b.dataset.area)), ['translation', 'paperwork', ...names.slice(2, -1), 'crew']);
  await picture(p, 'studio-start');
  await customize(p, 'Working');
  assert.equal(await p.evaluate(() => document.querySelector('#pointer-demo').dataset.shape), 'scope');
  await stylePress(p, 'Reset');
  await stylePress(p, 'Apply');
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cap-choice')].map((b) => b.dataset.area)), ['lab', 'widgets', 'sheets'], 'without a choice of theirs: those that show best what he can do');
  assert.ok(await p.evaluate(() => !document.body.classList.contains('rail')));
  assert.equal(await p.evaluate(() => sent.some(([k]) => k === 'start.run' || k === 'play.enter')), false);
});

test('Live work on Start reflects the real step and clears immediately on finish', async (t) => {
  const p = await open(t, 'home', 1160, 824, { accent: '#77E1F3' });
  await p.evaluate(() => {
    tell('home:event', { page: 'home', data: { state: 'acting', detail: 'Reading the second proposal' } });
    tell('home:event', { page: 'home', data: { now: {
      title: 'Compare three proposals', since: Date.now() - 5600, usd: 0, others: [],
      plan: { at: 2, steps: ['Find the documents', 'Compare costs', 'Check the totals', 'Prepare a summary'] },
    } } });
  });
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.next-stage span')].map((n) => n.lastChild.textContent)), ['Find the documents', 'Check the totals']);
  await picture(p, 'active-home');
  await p.evaluate(() => tell('home:event', { page: 'home', data: { now: null } }));
  assert.ok(await p.evaluate(() => document.querySelector('.present').hidden));
});

test('Personalize follows a real plan, respects manual unpin and keeps Stop visible', async (t) => {
  const p = await open(t, 'island', 660, 520, { styleKit: { follow: true }, accent: '#D6A6FF', motion: 'auto' });
  await p.evaluate(() => {
    tell('mode', { typing: false, voice: true, muted: false });
    tell('asked', 'Compare three proposals');
    tell('state', { state: 'acting', detail: 'Reading the second proposal' });
    window.plan = { steps: ['Find the documents', 'Compare costs', 'Check the totals', 'Prepare a summary'], at: 2 };
    tell('plan', plan);
  });
  await picture(p, 'working-bar', 550);
  const pinned = () => document.getElementById('follow').getAttribute('aria-pressed');
  assert.equal(await p.evaluate(pinned), 'true');
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.plan [aria-current]').children[1].textContent, document.getElementById('stop').getBoundingClientRect().width > 0]), ['Compare costs', true]);
  await p.evaluate(() => {
    document.getElementById('follow').click();
    tell('plan', { ...plan, at: 3 });
  });
  assert.equal(await p.evaluate(pinned), 'false');
});

test('Pointer click supersedes the glide and reuses one marker, including with reduced motion', async (t) => {
  const p = await open(t, 'overlay', 580, 380, { motion: 'auto', styleKit: { pointer: 'scope', scale: 'large' } });
  await p.evaluate(() => {
    tell('working', true);
    tell('glide', { x: 500, y: 270, ms: 1100 });
    for (let x = 100; x <= 200; x++) tell('click', { x, y: 130 });
  });
  await picture(p, 'pointer', 45);
  const point = () => {
    const c = document.getElementById('cursor'), rect = c.getBoundingClientRect();
    return [c.dataset.shape, rect.left, rect.top, document.querySelectorAll('#touchpoint').length];
  };
  assert.deepEqual(await p.evaluate(point), ['scope', 200, 130, 1]);
  await p.waitFor(() => document.getElementById('touchpoint').hidden);
  await p.evaluate(() => {
    tell('ease', { motion: 'less' });
    tell('glide', { x: 27, y: 33, ms: 1500 });
  });
  assert.deepEqual(await p.evaluate(point), ['scope', 27, 33, 1]);
  await p.evaluate(() => {
    tell('settings', { styleKit: { rings: false, edges: false } });
    tell('click', { x: 42, y: 42 });
  });
  assert.ok(await p.evaluate(() => document.getElementById('touchpoint').hidden && document.getElementById('glow').hidden));
});
for (const [w, h, settings] of [[1160, 824, {}], [1024, 720, { look: 'light' }], [460, 560, {}], [560, 700, { contrast: 'high', textSize: 200, typeface: 'easy' }]]) {
  test('All new tools are visible, named and reachable at ' + w, async (t) => {
    const p = await open(t, 'home', w, h, settings);
    await settle(p);
    await picture(p, 'start-' + w);
    const seen = await p.evaluate(look);
    assert.deepEqual((await nameless(p)).bad, []);
    assert.deepEqual([seen.small, seen.cut], [[], []]);
    assert.ok(seen.wide <= 1);
    assert.deepEqual(await faint(p, reader, seen.words, settings.contrast ? 7 : 4.5), []);
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cap-choice')].map((b) => b.dataset.area)), names);
    if (w === 1160) {
      const { lost, blind } = await walk(p);
      assert.deepEqual([lost, blind], [[], []]);
    }
    if (w < 800) {
      await p.evaluate(() => document.getElementById('names').click());
      await picture(p, 'navigation-' + w);
      await p.keyboard.press('Escape');
      assert.equal(await p.evaluate(() => document.activeElement.id), 'names');
    }
    await p.evaluate(() => document.querySelector('.cap-choice').focus());
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.area), 'translation');
    await p.keyboard.press('Escape');
    assert.ok(await p.evaluate(() => document.activeElement.matches('.capabilities .browse')));
  });
}

test('Each featured page opens without running a command, enabling protection or inviting Bob out', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  for (const name of ['paperwork', 'translation', 'guard', 'sidekick', 'play']) {
    await p.evaluate((n) => document.querySelector('.cap-choice[data-area=' + n + ']').click(), name);
    await p.waitFor(() => document.body.dataset.page !== 'start' && !document.querySelector('.bones'));
    assert.equal(await p.evaluate(() => document.querySelector('#nav [aria-current]')?.dataset.page), name === 'sidekick' ? 'play' : name); // help in a game is a part of the page Play
    assert.equal(await p.evaluate(() => document.querySelector('.trouble')?.innerText), undefined);
    await p.evaluate(() => document.querySelector('#strip button').click());
    await p.waitFor(() => document.body.dataset.page === 'start' && document.querySelector('#view .capabilities') !== null && !document.querySelector('.parting')); // the page itself, and not what is still seen of it while it goes
  }
  const calls = await p.evaluate(() => sent.map(([k]) => k).filter((k) => /^(paperwork|translation|guard|sidekick|play)\.|^start\.run$/.test(k) && !k.endsWith('.leave')));
  assert.deepEqual(calls, ['paperwork.enter', 'translation.enter', 'translation.choices', 'guard.enter', 'sidekick.list', 'play.view', 'sidekick.list', 'play.view']);
});

test('The page that is open is always in the list, and arrow keys go through its entries', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  await p.evaluate(() => document.querySelector('.cap-choice[data-area=play]').click());
  await p.waitFor(() => !!document.querySelector('.play-home'));
  assert.equal(await p.evaluate(() => document.querySelector('#nav [aria-current]')?.dataset.page), 'play', 'also when it is the eighth of those that are pinned');
  await p.evaluate(() => document.querySelector('#nav [data-page=start]').focus());
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.page), 'tasks');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => document.activeElement.closest('#nav, #pins') !== null && document.activeElement.dataset.page !== 'start'), true, 'round to the other end');
});

test('Back restores the filter and draft. Only fresh typed input is a direct request', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  await p.evaluate(() => document.querySelector('.ask input').focus());
  await p.type('Come out and play');
  await p.evaluate(() => document.querySelector('#nav [data-page=start]').click());
  assert.equal(await p.evaluate(() => document.activeElement.value), 'Come out and play');
  await p.evaluate(() => document.querySelector('.browse').click());
  await picture(p, 'browse');
  await p.type('come out and play');
  await p.keyboard.press('Enter');
  await p.keyboard.press('Enter');
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => document.querySelector('#strip button').click());
  await p.waitFor(() => !!document.querySelector('.capabilities'));
  assert.equal(await p.evaluate(() => document.querySelector('.capabilities input').value), 'come out and play');
  assert.equal(await p.evaluate(() => document.querySelector('.ask input').value), 'Come out and play');
  await p.evaluate(() => document.querySelector('.ask input').focus());
  await p.keyboard.press('Enter');
  await p.type('Check the weather');
  await p.keyboard.press('Enter');
  const requests = await p.evaluate(() => sent.filter(([k]) => k === 'start.run').map(([, d]) => d));
  assert.deepEqual(requests, ['Come out and play', { text: 'Check the weather', direct: 'typed' }]);
});

test('Start excludes form requests from its history and unsent private drafts from navigation', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  await p.evaluate(() => document.querySelector('.ask input').focus());
  for (const text of ['Open music', 'Save this to my details']) {
    await p.type(text);
    await p.keyboard.press('Enter');
    await p.waitFor(() => document.querySelector('.ask input').value === '');
  }
  await p.keyboard.press('ArrowUp');
  assert.equal(await p.evaluate(() => document.querySelector('.ask input').value), 'Open music');
  await p.keyboard.press('ArrowDown');
  await p.type('Fill this form with my details');
  await p.evaluate(() => document.querySelector('.cap-choice[data-area=play]').click());
  await p.waitFor(() => !!document.querySelector('.play-home'));
  await p.evaluate(() => document.querySelector('#strip button').click());
  await p.waitFor(() => !!document.querySelector('.ask input:not(.parting *)'));
  assert.equal(await p.evaluate(() => document.querySelector('.ask input:not(.parting *)').value), '');
});

test('A failed check stays open. A confirmed check moves focus to the next task on Start', async (t) => {
  const p = await open(t, 'home', 1160, 824);
  await p.evaluate(() => { window.fail = true; document.querySelector('.day-list .tick').focus(); });
  await p.keyboard.press('Enter');
  await p.waitFor(() => !document.getElementById('toast').hidden);
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-checked')), 'false');
  await p.evaluate(() => { window.fail = false; });
  await p.keyboard.press('Enter');
  await p.waitFor(() => document.querySelectorAll('.day-list .tick').length === 1);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.task), 'b');
});

test('The answer to a sum stands on the bar once: in words, not on a sign under him as well', async (t) => {
  const p = await open(t, 'island', 620, 560, { motion: 'auto' });
  const signs = (data) => p.evaluate(async (data) => {
    const drawn = [];
    for (const c of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {
      const { fillText } = c.prototype;
      c.prototype.fillText = function (text, ...at) { drawn.push(String(text)); return fillText.call(this, text, ...at); };
    }
    tell('state', { state: 'acting', detail: 'Working it out' });
    tell('doing', data);
    await new Promise((done) => setTimeout(done, 1800));
    return drawn;
  }, data);
  assert.equal((await signs({ name: 'maths', answer: '168' })).includes('168'), false);
  assert.ok((await signs({ name: 'calendar' })).includes(String(new Date().getDate())), 'other signs are drawn as ever');
});

test('What is over leaves the toolbar list at once, whether it worked or not', async (t) => {
  const p = await open(t, 'island', 620, 560, { motion: 'auto' });
  const rows = (states) => p.evaluate((states) => {
    tell('state', { state: 'acting', detail: 'Reading' });
    tell('jobs', { items: ['Prepare a reading list', 'Check the diagrams', 'Print the notes'].map((title, i) => ({ id: i + 1, title, state: states[i] })) });
    if ([...document.querySelectorAll('.parting')].some((e) => !e.inert || e.getAttribute('aria-hidden') !== 'true')) throw Error('what fades can still be pressed or read out');
    return [...document.querySelectorAll('#jobList .title')].filter((el) => !el.closest('.parting')).map((el) => el.textContent);
  }, states);
  assert.deepEqual(await rows(['background', 'running', 'done']), ['Check the diagrams', 'Prepare a reading list']);
  assert.deepEqual(await rows(['background', 'failed', 'done']), ['Prepare a reading list']);
  assert.deepEqual(await rows(['done', 'failed', 'done']), []);
  assert.equal(await p.evaluate(() => document.getElementById('jobsSum').textContent), '');
});

for (const mode of ['auto', 'less', 'system']) {
  const motion = mode === 'less' ? 'less' : 'auto';
  test('Only a confirmed action gets a toolbar check, motion ' + mode, async (t) => {
    const p = await open(t, 'island', 620, 560, { motion }, mode === 'system');
    await p.evaluate(() => {
      tell('mode', { typing: false, voice: true, muted: false });
      tell('state', { state: 'ready' });
      tell('caption', { kind: 'done', text: 'Stopped.' });
    });
    assert.ok(await p.evaluate(() => document.getElementById('success').hidden));
    const result = await p.evaluate(() => {
      tell('asked', 'Print the workshop notes');
      tell('state', { state: 'acting', detail: 'Printing' });
      tell('caption', { kind: 'done', text: 'Printed the workshop notes.', success: true });
      const stamp = document.getElementById('success'), busy = stamp.hidden;
      tell('state', { state: 'ready' });
      const animations = stamp.getAnimations({ subtree: true });
      return [busy, stamp.hidden, animations.some((a) => a.animationName === 'draw-check')];
    });
    assert.deepEqual(result, [true, false, mode === 'auto']);
    await picture(p, 'bar-' + mode, mode === 'auto' ? 330 : 0);
    await p.evaluate(() => tell('caption', { kind: 'error', text: 'Could not read the file.' }));
    assert.ok(await p.evaluate(() => document.getElementById('success').hidden));
  });

  test('The task panel waits for acknowledgement and celebrates a completion once, motion ' + mode, async (t) => {
    const p = await open(t, 'tasks', 420, 500, { motion }, mode === 'system');
    await p.evaluate(() => {
      tell('tasks:place', { max: innerHeight - 48 });
      listTasks();
      tell('tasks:show', { ids: [], pinned: false, keyboard: true });
    });
    await p.waitFor(() => document.activeElement.id === 'text');
    await settle(p);
    await p.evaluate(() => document.querySelector('.mark.round').focus());
    await p.keyboard.press('Enter');
    assert.deepEqual(await p.evaluate(() => sent.filter(([k]) => k === 'tasks:tick')), [['tasks:tick', { id: 'a', done: true }]]);
    assert.equal(await p.evaluate(() => sent.some(([k, d]) => k === 'tasks:type' && !d.on)), false);
    assert.equal(await p.evaluate(() => document.querySelector('[data-completed]')), null);
    const result = await p.evaluate(() => {
      window.nextItems = ['a', 'b'].map((id, i) => ({ id, title: i ? 'Print the workshop notes' : 'Check the diagrams', kind: 'todo', on: true, when: '', done: i ? null : Date.now(), repeats: '' }));
      listTasks(nextItems);
      return [document.activeElement.closest('.card')?.dataset.id, !!document.querySelector('#finished .row[data-completed]'), document.querySelector('#finished .mark')?.getAttribute('aria-checked')];
    });
    assert.deepEqual(result, ['b', mode === 'auto', 'true']);
    await picture(p, 'tasks-' + mode, mode === 'auto' ? 340 : 0);
    await p.waitFor(() => !document.querySelector('[data-completed]'));
    await p.evaluate(() => listTasks(nextItems));
    assert.equal(await p.evaluate(() => !!document.querySelector('[data-completed]')), false);
  });
}

test('A stopped or skipped job never counts as a success', async (t) => {
  const p = await open(t, 'tasks', 420, 540, { motion: 'auto' });
  await p.evaluate(() => {
    tell('tasks:place', { max: innerHeight - 48 });
    window.work = ['stopped', 'skipped', 'done'].map((id, i) => ({
      id, title: ['Print the notes', 'Schedule a call', 'Prepare a reading list'][i],
      kind: 'job', on: true, next: Date.now(), done: null, when: 'Today', repeats: '',
    }));
    listTasks(work);
    tell('tasks:show', { ids: [], pinned: false, keyboard: true });
  });
  await settle(p);
  const result = await p.evaluate(() => {
    listTasks(work.map((t) => ({ ...t, done: Date.now(), last: { at: Date.now(), how: t.id, text: '' } })));
    return [
      [...document.querySelectorAll('.row[data-completed]')].map((r) => r.closest('.card').dataset.id),
      document.querySelector('#ring').getAttribute('aria-label'),
      [...document.querySelectorAll('.set-aside .result i')].map((e) => e.textContent.split(' ')[0]),
    ];
  });
  assert.deepEqual(result, [['done'], '1 of 1 done today', ['Stopped', 'Skipped']]);
  await picture(p, 'tasks-mixed', 350);
});
