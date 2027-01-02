// Active job edges and Personalize share the same drawing. Drive both with
// synthetic progress and an offline settings bridge, never the real desktop.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser;
test.before(() => { browser = launch(); });
test.after(() => browser.close());

function preload({ settings, ease }) {
  const pages = ['start', 'paperwork', 'translation', 'calendar', 'movies', 'writing', 'history', 'settings', 'news'];
  const heard = {};
  window.tell = (name, data) => (heard[name] || []).forEach((fn) => fn(data));
  window.saves = [];
  window.bobApi = {
    ease,
    on(name, fn) { (heard[name] ||= []).push(fn); },
    send(name) { if (name === 'overlay:ready') window.ready = true; },
    async invoke(channel, args) {
      if (channel === 'settings:get') return structuredClone(settings);
      if (channel === 'settings:set') {
        saves.push(args);
        Object.assign(settings, args);
        tell('settings', settings);
        return { ok: true };
      }
      if (channel !== 'home:call') throw Error(channel);
      const key = args.page + '.' + args.name;
      if (key === 'home.start') return { page: 'start', pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') window.ready = true;
      const values = {
        'home.there': null, 'start.due': 0, 'news.view': {},
        'start.view': { pages, state: 'ready', hints: [], needs: [], events: [], tasks: [], ideas: [], jobs: [],
          spent: { session: 0, month: 0 }, week: Array.from({ length: 7 }, () => ({ jobs: 0, usd: 0 })) },
      };
      if (!Object.hasOwn(values, key)) throw Error(key);
      return { ok: true, value: values[key] };
    },
  };
}

async function open(t, file, extra = {}, width = 1100, height = 730) {
  const p = await browser.page(t);
  const settings = { ...DEFAULTS, look: 'dark', motion: 'less', onboarded: true, hasKey: true, browsers: [], ...extra };
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await p.open(file, width, height, preload, { settings, ease: easeOf(settings, {}, { zoomed: file === 'home' }) });
  assert.equal(await p.evaluate(() => navigator.onLine), false);
  t.after(() => assert.deepEqual(p.errors, []));
  if (file === 'overlay') {
    await p.evaluate((s) => {
      tell('settings', s);
      tell('state', { state: 'acting' });
      tell('working', true);
    }, settings);
  } else {
    await p.evaluate(() => document.querySelector('.customize').click());
    await p.waitFor(() => document.querySelector('dialog.personalize[open]'));
  }
  return p;
}

test('Progress distinguishes the current step from finished steps and clears invalid or stale plans', async (t) => {
  const p = await open(t, 'overlay', { styleKit: { frame: 'progress' } });
  const view = (task) => p.evaluate((data) => {
    tell('doing', data);
    const glow = document.querySelector('#glow'), rail = glow.querySelector('.frame-rail');
    const scale = (part) => new DOMMatrix(getComputedStyle(rail, part).transform).a;
    return [glow.querySelector('.frame-action').textContent, glow.dataset.phase,
      rail.hidden ? null : [scale('::after'), scale('::before')], glow.getAnimations({ subtree: true }).length];
  }, task);
  assert.deepEqual(await view({ name: 'read', at: 2, of: 4 }), ['Reading2 / 4', 'read', [.25, .5], 0]);
  assert.deepEqual(await view({ name: 'write', at: 4, of: 4 }), ['Writing4 / 4', 'make', [.75, 1], 0]);
  await p.evaluate(() => tell('state', { state: 'yielding' }));
  assert.deepEqual(await view({ name: 'look', at: 1, of: 4 }), ['Waiting for you1 / 4', 'waiting', [0, .25], 0]);
  await p.evaluate(() => tell('state', { state: 'acting' }));
  for (const [at, of] of [[0, 4], [3, 2], [1, 1], [1.5, 4], ['2', 3], [1, 1e18]]) {
    assert.deepEqual(await view({ name: 'private text', at, of }), ['Working', 'work', null, 0]);
  }
  await p.evaluate(() => {
    tell('settings', { styleKit: { frame: 'progress', activity: false } });
    tell('doing', { name: 'calendar', at: 19, of: 20 });
  });
  assert.deepEqual(await p.evaluate(() => [
    document.querySelector('.frame-action').hidden, document.querySelector('.frame-rail').hidden,
    getComputedStyle(document.querySelector('.frame-rail')).maskImage,
    getComputedStyle(document.querySelector('#glow')).pointerEvents,
  ]), [true, false, 'none', 'none']);
  await p.evaluate(() => { tell('working', false); tell('working', true); });
  assert.ok(await p.evaluate(() => document.querySelector('.frame-rail').hidden && !document.querySelector('.frame-action b').textContent));
});

test('Aurora follows the nearest edge once, yields and stops for capture and reduced motion', async (t) => {
  const p = await open(t, 'overlay', { motion: 'auto' }, 800, 500);
  const motion = await p.evaluate(() => {
    const glow = document.querySelector('#glow');
    const current = () => glow.querySelector('.frame-comet').getAnimations()[0];
    const first = current();
    tell('working', true);
    const same = first === current();
    tell('glide', { x: 10, y: 12 });
    const far = glow.querySelector('.frame-action').classList.contains('far');
    tell('glide', { x: 400, y: 499 });
    const to = current().effect.getKeyframes().at(-1).offsetDistance;
    tell('state', { state: 'yielding' });
    const waiting = !current();
    tell('state', { state: 'acting' });
    const trace = current();
    tell('ease', { motion: 'less' });
    return [same, far, first.effect.getTiming().iterations, parseFloat(to), waiting, !!trace, !!current()];
  });
  assert.deepEqual(motion, [true, true, 1, 50, true, true, false]);
  for (const camera of [{ visible: true }, { seen: true }]) {
    const result = await p.evaluate((mode) => {
      const glow = document.querySelector('#glow');
      tell('ease', { motion: 'auto' });
      tell('settings', { visible: false, seen: false });
      tell('doing', { name: 'read', at: 1, of: 4 });
      const before = glow.querySelector('.frame-comet').getAnimations().length;
      tell('settings', mode);
      tell('doing', { name: 'draw', at: 3, of: 4 });
      tell('glide', { x: 15, y: 10 });
      return [before, glow.getAnimations({ subtree: true }).length, glow.querySelector('.frame-action').textContent];
    }, camera);
    assert.deepEqual(result, [1, 0, 'Drawing3 / 4']);
  }
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await p.waitFor(() => document.documentElement.dataset.motion === 'less');
  assert.equal(await p.evaluate(() => {
    tell('settings', { visible: false, seen: false });
    tell('doing', { name: 'open' });
    return document.querySelector('#glow').getAnimations({ subtree: true }).length;
  }), 0);
});

const press = (p, name) => p.evaluate((label) => {
  const button = [...document.querySelectorAll('.personalize button')].find((b) =>
    b.textContent === label || b.getAttribute('aria-label') === label);
  if (!button || button.disabled) throw Error('Missing ' + label);
  button.click();
}, name);

test('The sample plan, pen and reading light stay local and Escape restores the original palette', async (t) => {
  const p = await open(t, 'home', { look: 'light', typeface: 'easy', textSize: 200 }, 460, 560);
  for (const name of ['Split', 'Working', 'Progress', 'Rose', 'Pen', 'Large', 'Next preview step']) await press(p, name);
  assert.deepEqual((await nameless(p)).bad, []);
  const preview = await p.evaluate(() => {
    const scene = document.querySelector('.sample-sky');
    const mark = scene.querySelector('mark'), pointer = scene.querySelector('#pointer-demo');
    const pen = pointer.querySelector('path').getBoundingClientRect();
    const rail = scene.querySelector('.frame-rail').getBoundingClientRect();
    return [
      scene.querySelector('.frame-action').textContent, scene.querySelector('.frame-rail').hidden,
      scene.querySelectorAll('.sample-steps .done').length, mark.textContent, getComputedStyle(mark).getPropertyValue('--reading').trim(),
      pointer.dataset.shape, pointer.style.getPropertyValue('--magnify'), scene.getAnimations({ subtree: true }).filter((a) => a.effect.getComputedTiming().endTime > 1).length, // with less motion a change takes a hundredth of a millisecond
      pen.left > mark.getBoundingClientRect().right && pen.right < rail.right && pen.bottom < rail.top,
      [...document.querySelectorAll('.personalize, .custom-fields, .sample-demo')].every((el) => el.scrollWidth <= el.clientWidth + 1),
    ];
  });
  assert.deepEqual(preview, ['Writing3 / 4', false, 2, 'draft', '#ffa1be', 'pen', '1.45', 0, true, true]);
  await p.keyboard.press('Escape');
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => [saves.length, document.documentElement.dataset.window]), [0, 'glow']);
});

test('Only simulated steps move the preview, and capture or leaving Working cancels a sweep', async (t) => {
  const p = await open(t, 'home', { motion: 'auto' });
  const result = await p.evaluate(() => {
    const tab = (label) => [...document.querySelectorAll('.style-nav button')].find((el) => el.textContent === label).click();
    const trace = () => document.querySelector('.sample-frame .frame-comet').getAnimations()[0];
    tab('Working');
    const sweep = trace();
    tell('doing', { name: 'write', at: 7, of: 10 });
    const local = trace() === sweep && document.querySelector('.sample-frame b').textContent === '2 / 4';
    tab('Look');
    const stopped = !trace();
    tab('Working');
    const restarted = !!trace();
    tell('settings', { seen: true, look: 'dark', accent: '#FFB020' });
    document.querySelector('.sample-demo button').click();
    return [sweep.effect.getTiming().iterations, local, stopped, restarted, !!trace(), saves.length];
  });
  assert.deepEqual(result, [1, true, true, true, false, 0]);
});

test('Window and icon colors can differ from Bob and new pins survive Apply, reopen and Reset', async (t) => {
  const p = await open(t, 'home', { styleKit: { pins: ['paperwork'] } });
  await press(p, 'Split');
  await p.evaluate(() => {
    const select = document.querySelector('.window-palette select');
    select.value = '#77E1F3';
    select.dispatchEvent(new Event('change'));
    document.querySelector('.style-switch input').click();
  });
  const colors = await p.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    const color = (selector) => getComputedStyle(document.querySelector(selector)).color;
    return [css.getPropertyValue('--bob').trim(), css.getPropertyValue('--window-a').trim(),
      color('.sample-pins i'), color('.sample-side i'), color('.cap-sign'), color('#nav button[data-page] > svg')];
  });
  assert.deepEqual(colors.slice(0, 2), ['#FFB020', '#77E1F3']);
  assert.equal(new Set(colors.slice(2)).size, 1);
  await press(p, 'Start');
  for (const id of ['calendar', 'writing', 'movies']) {
    await p.evaluate((page) => { document.querySelector('.pin-add select').value = page; }, id);
    await press(p, 'Add');
  }
  for (const name of ['Working', 'Progress', 'Pen', 'Mint', 'Next preview step', 'Apply']) await press(p, name);
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => {
    const { windowColor, frame, pointer, marker } = saves[0].styleKit;
    return [saves.length, Object.keys(saves[0]), windowColor, frame, pointer, marker,
      [...document.querySelectorAll('.cap-choice')].map((el) => el.dataset.area)];
  }), [1, ['styleKit'], '#77E1F3', 'progress', 'pen', 'mint', ['paperwork', 'calendar', 'writing', 'movies']]);
  await p.evaluate(() => document.querySelector('.customize').click());
  await p.waitFor(() => document.querySelector('.window-palette select')?.value === '#77E1F3');
  await press(p, 'Working');
  assert.equal(await p.evaluate(() => document.querySelector('.sample-frame').dataset.frame), 'progress');
  await press(p, 'Reset');
  assert.equal(await p.evaluate(() => document.querySelector('.sample-frame').dataset.frame), 'aurora');
  await press(p, 'Cancel');
  await p.waitFor(() => !document.querySelector('.personalize'));
  assert.deepEqual(await p.evaluate(() => [saves.length, document.documentElement.dataset.window]), [1, 'split']);
});
