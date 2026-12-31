'use strict';
// What stands on the desktop, in a real browser: widgets never lie on one another, the guide grows with the words and moves
// without having the screen laid out again, and what can be pressed is as large as was asked for. Needs Playwright, as access.test.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { playwright, serve } = require('./access-checks');
const { EASE, easeOf } = require('../src/main/ease');
const { sound } = require('../src/main/widgets/look');
const { DEFAULTS } = require('../src/main/settings');

const tool = playwright(), skip = tool ? false : 'Playwright is not installed: npm install -g playwright';
let browser, place;
test.before(async () => {
  if (!tool) return;
  place = await serve();
  browser = await tool.chromium.launch();
});
test.after(async () => {
  await browser?.close();
  place?.close();
});

async function open(t, file, { w = 1280, h = 720, ease = {}, tells = [], wait = 500 } = {}) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  t.after(() => p.close());
  const e = easeOf({ ...DEFAULTS, ...EASE, ...ease }, {}, {});
  await p.addInitScript((e_) => {
    const heard = {};
    window.sent = [];
    window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d));
    window.bobApi = { ease: e_, on: (c, fn) => (heard[c] ||= []).push(fn), send: (c, d) => window.sent.push([c, d]), invoke: async () => null };
  }, e);
  await p.goto(`${place.base}/${file}.html`);
  await p.evaluate(() => document.fonts.ready.then(() => 0));
  await p.evaluate((x) => window.tell('ease', x), e);
  for (const [c, d] of tells) await p.evaluate(([a, b]) => window.tell(a, b), [c, d]);
  await p.waitForTimeout(wait);
  return p;
}

let n = 0;
const W = (kind, title, data) => ({ id: `w${++n}`, kind, title, look: sound({}), folded: false, key: '', place: null, data });
const lists = (many, rows = 5) => Array.from({ length: many }, (_, i) => W(i % 3 ? 'list' : 'note', `Card ${i + 1}`, i % 3 ? { items: Array.from({ length: rows }, (_x, k) => ({ id: `i${k}`, text: `Thing ${k + 1}`, done: 0 })) } : { text: 'Ring the plumber before noon.' }));
const WALL = (items) => [['widgets:env', { h12: true }], ['widgets:list', { items }]];
const rects = (p) => p.evaluate(() => [...document.querySelectorAll('.w')].filter((e) => !e.closest('[hidden]')).map((e) => { const b = e.getBoundingClientRect(); return { name: e.querySelector('.w-title')?.textContent, x: b.x, y: b.y, r: b.right, b: b.bottom, w: b.width }; }));

test('widgets never lie on one another: with a full desktop the oldest are folded to their title', { skip }, async (t) => {
  for (const [w, h, many] of [[1800, 1250, 25], [1366, 768, 14]]) {
    const p = await open(t, 'widgets', { w, h, tells: WALL(lists(many)), wait: 900 }), all = await rects(p);
    assert.equal(all.length, many);
    for (const a of all) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.r <= w && a.b <= h, `${a.name} is off the screen: ${JSON.stringify(a)}`);
      for (const b of all) assert.ok(a === b || a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y, `${a.name} lies on ${b.name} (${w} x ${h})`);
    }
  }
});

test('a table is as wide as a whole number of columns', { skip }, async (t) => {
  const { whole } = await import('../src/renderer/widgets/places.js');
  assert.deepEqual([100, 276, 290, 534, 564, 600, 2000].map((x) => whole(x)), [276, 276, 564, 564, 564, 852, 852], 'and never narrower than its words');
});

test('the focus is seen in every field of a widget', { skip }, async (t) => {
  const p = await open(t, 'widgets', { tells: WALL(lists(3)) }), dull = [];
  for (const el of await p.locator('.w :is(input, textarea, select)').all()) {
    if (!(await el.isVisible())) continue;
    await p.keyboard.press('Shift'); // the keyboard is what they use
    await el.focus();
    const line = await el.evaluate((e) => (e.matches(':focus-visible') ? getComputedStyle(e).outlineStyle + parseFloat(getComputedStyle(e).outlineWidth) : ''));
    if (line !== 'solid2') dull.push(line);
  }
  assert.deepEqual(dull, []);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '../src/renderer/widgets.css'), 'utf8'), /outline: 0/);
});

const STEP = { op: 'spot', n: 2, total: 4, act: 'type', label: 'Type the name', text: 'Budget', x: 200, y: 200, w: 120, h: 30 };
test('the guide grows with the words, is plain in high contrast, and says the way on and out', { skip }, async (t) => {
  const sizes = (p) => p.evaluate(() => ['small', 'span', '.what q', '.ways'].map((s) => parseFloat(getComputedStyle(document.querySelector(`#note ${s}`)).fontSize)));
  const usual = await open(t, 'overlay', { tells: [['draw', STEP]] }), large = await open(t, 'overlay', { ease: { textSize: 200 }, tells: [['draw', STEP]] });
  const a = await sizes(usual), b = await sizes(large);
  a.forEach((v, i) => assert.ok(Math.abs(b[i] / v - 2) < 0.05, `${v} became ${b[i]}`));
  const at = await large.evaluate(() => { const b_ = document.querySelector('#note').getBoundingClientRect(); return [b_.left >= 0, b_.right <= innerWidth, b_.bottom <= innerHeight]; });
  assert.deepEqual(at, [true, true, true]);
  assert.equal(await usual.locator('#note .ways').textContent(), 'Say next, back or stop');
  const mute = await open(t, 'overlay', { tells: [['draw', { ...STEP, ways: 'Back and Skip are on my bar' }], ['draw', { op: 'spot', late: 'Not there? Press Skip on my bar' }]] });
  assert.equal(await mute.locator('#note.late > .ways').textContent(), 'Not there? Press Skip on my bar');
  const high = await open(t, 'overlay', { ease: { contrast: 'high' }, tells: [['settings', { accent: '#FFB020', look: 'dark' }], ['draw', STEP]] });
  assert.equal(await high.evaluate(() => getComputedStyle(document.querySelector('#note .sheet-glass')).backgroundColor), 'rgb(0, 0, 0)');
});

test('the guide and the board go to their new places as pictures: nothing is laid out for every frame', { skip }, async (t) => {
  const p = await open(t, 'overlay', { tells: [['draw', STEP]], wait: 900 });
  const moved = await p.evaluate((s) => {
    window.tell('draw', { ...s, n: 3, x: 800, y: 420 });
    // The empty grounds of the card and its road keep round corners while they are stretched: that is painted, and nothing is laid out.
    const glass = (a, k) => a.effect.target.tagName === 'I' && !a.effect.target.hasChildNodes() && k === 'borderRadius';
    return document.getAnimations().flatMap((a) => [a.transitionProperty || '', ...a.effect.getKeyframes().flatMap((k) => Object.keys(k))].filter((k) => !glass(a, k))).filter((k) => /^(left|top|width|height|margin|border-?radius)/i.test(k));
  }, STEP);
  assert.deepEqual(moved, []);
  await p.waitForTimeout(700);
  assert.equal(await p.locator('.veil').count(), 0, 'the old dark is gone');
  const read = (f) => fs.readFileSync(path.join(__dirname, '../src/renderer', f), 'utf8');
  for (const f of ['overlay-spot.js', 'canvas.css', 'canvas-more.css', 'widgets.css', 'tasks.css', 'text.css', 'teach.css', 'panel.css', 'holo.css', 'monitors.css']) {
    for (const [, what] of read(f).matchAll(/transition: ([^;}]*)/g)) {
      assert.doesNotMatch(what, /\b(?:width|left|top)\b/, `${f}: ${what}`);
      // The times of theme.css, but for what fills up slowly.
      for (const one of what.split(/,(?![^(]*\))/)) if (!/stroke-dashoffset|transform 0\.[56]|opacity 0\.[456]/.test(one)) assert.doesNotMatch(one.trim(), /^\S+ 0?\.\d+s/, `${f}: ${one}`);
    }
  }
});

test('with larger keys everything on the bar that can be pressed is 44 high', { skip }, async (t) => {
  const mode = ['mode', { typing: false, voice: true, muted: false }], small = {};
  for (const [name, tells] of Object.entries({
    ready: [mode, ['state', { state: 'ready', detail: '' }], ['hover', true]],
    work: [mode, ['state', { state: 'acting', detail: 'Clicking' }], ['jobs', { items: [{ id: 2, title: 'Compare laptops', state: 'background', kind: 'web', detail: 'Reading' }] }], ['hover', true]],
    asks: [mode, ['state', { state: 'asking', detail: '' }], ['approval', { id: 1, question: 'Permanently delete the 14 files in “Old versions”?' }]],
    guide: [mode, ['state', { state: 'acting', detail: '' }], ['guide', { back: true }]],
  })) {
    const p = await open(t, 'island', { w: 640, h: 620, ease: { roomy: true }, tells });
    small[name] = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.id !== 'face' && b.checkVisibility({ opacityProperty: true, visibilityProperty: true })).filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => `${b.id || b.textContent} ${Math.round(b.getBoundingClientRect().height)}`));
  }
  assert.deepEqual(small, { ready: [], work: [], asks: [], guide: [] });
});

test('at 200 percent the question reads from top to bottom in the order of the keys', { skip }, async (t) => {
  for (const w of [440, 990]) {
    const p = await open(t, 'island', { w, h: 900, ease: { textSize: 200 }, tells: [['mode', { typing: false, voice: true, muted: false }], ['state', { state: 'asking', detail: '' }], ['approval', { id: 1, question: 'Permanently delete the 14 files in “Old versions”?' }]] });
    const [hint, no, yes] = await p.evaluate(() => ['hint', 'no', 'yes'].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.x, y: b.y, r: b.right, b: b.bottom }; }));
    assert.ok(hint.y < no.y && (yes.y >= no.b + 8 || (Math.abs(yes.y - no.y) < 2 && yes.x > no.r)), JSON.stringify({ w, hint, no, yes }));
  }
});
