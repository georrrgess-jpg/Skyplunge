'use strict';
// What one sees of better wording: the strip beside a text that Bob has changed, old and new compared, versions to choose
// from, the same choices in the typing controls and on the Writing page. The real card stands behind its page here; who
// writes is a stand-in, so that nothing is said about how well a real model words it. Pictures with BOB_EDITOR_CAPTURE=folder.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { nameless, look } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { TextCard } = require('../src/main/text/card');
const manner = require('../src/main/manner');

const OLD = 'The committee met on 12 May. It was decided that the color of the new signs, which had been discussed at length in three earlier meetings, would be gray. Please do not forget to send your comments. The budget is $15,000.';
const NEW = 'The committee met on 12 May. After three long talks, it chose gray for the new signs. Please remember to send your comments. The budget is $1,500.';
const TWO = 'On 12 May the committee met. It settled on gray signs, which had already filled three meetings. Do send your comments. The budget is $15,000.';
const THREE = 'Gray it is, the committee decided on 12 May after three meetings about the new signs. Your comments are still welcome, and the budget is $15,000.';
const cut = (t) => [...t.matchAll(/\S[^.!?]*[.!?]+(?=\s|$)/g)].map((m) => [m.index, m.index + m[0].length]);
const PAIRS = cut(OLD).map((was, i) => ({ was, is: cut(NEW)[i], words: [], facts: i === 3 ? [{ kind: 'money', was: '$15,000', is: '$1,500' }] : [] }));
const DONE = { title: 'New version', text: NEW, old: OLD, pairs: PAIRS, tongue: 'en', choice: { level: 'simple' }, measured: { grade: 9.2, band: 'everyday' }, versions: [{ text: NEW, now: true }], replace: true };
const AREA = { x: 0, y: 0, width: 1600, height: 900 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
    const v = await fn();
    if (v) return v;
  }
  throw new Error(`It never came to this: ${fn}`);
}
let browser;
test.before(() => (browser = launch()));
test.after(() => browser.close());

/** The real card on a desktop of its own, without a page. @param o { act, settings, caret, large, lasting } */
function card(o = {}) {
  const heard = {}, sent = [], acts = [], values = { ...DEFAULTS, ...o.settings }, left = [], held = [];
  const win = { isDestroyed: () => false, isFocused: () => !!win.focused, setAlwaysOnTop() {}, setContentProtection() {}, setIgnoreMouseEvents: (on) => (win.through = on), setBounds: (b) => (win.bounds = b), showInactive: () => (win.visible = true), hide: () => (win.visible = false), destroy() {} };
  const at = { x: 300, y: 300 };
  const ctx = {
    listen: (_w, c, fn) => (heard[c] = fn), makeWindow: () => (o.bridge || setImmediate(() => heard['text:ready']()), win), FLOATING: {}, send: (_w, c, d) => (sent.push([c, d]), o.bridge?.(c, d)), settings: { get: (k) => values[k], set: (p) => Object.assign(values, p), view: () => values }, onSettings() {},
    eyes: { current: () => ({ workArea: AREA }) }, screen: { getCursorScreenPoint: () => at, getDisplayNearestPoint: () => ({ workArea: AREA }) }, large: () => o.large || 1, toDip: (p) => p,
    input: { foreground: () => 7 }, uia: { writing: async () => (o.caret ? { caret: o.caret } : null) }, reach: { at: null, add() {}, leave: (one) => left.push(one.name) },
    parts: { manner: { inForce: () => ({ choice: o.lasting || {} }), set: (c, how) => held.push([c, how]) } },
  };
  const c = new TextCard(ctx, { copy: () => acts.push(['copy', c.now.text]), replace() {}, read() {}, closed() {}, act: async (what, value) => (acts.push([what, value]), o.act?.(what, value, c)) });
  return { card: c, heard, sent, acts, values, win, at, left, held, ctx, did: (what, value) => heard['text:do']({ what, value }), last: (what) => sent.filter(([n]) => n === `text:${what}`).at(-1)?.[1], end: () => c.reset() };
}

// ------------------------------------------------------------------------------------ the card itself ---
test('the strip stands under the line where the new text ends, goes up when there is no room, and is never on it', async (t) => {
  const low = { x: 500, y: 200, w: 2, h: 20 }, a = card({ caret: low });
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  await until(() => a.win.visible);
  assert.equal(a.card.up, false);
  assert.ok(a.card.spot.y >= low.y + low.h + 4, 'under the line');
  const b = card({ caret: { x: 500, y: 760, w: 2, h: 20 } });
  t.after(b.end);
  b.card.show({ ...DONE, mode: 'strip' });
  await until(() => b.win.visible);
  assert.equal(b.card.up, true, 'what it opens goes up');
  assert.ok(b.card.spot.y + b.card.high - 54 >= 780, 'the strip itself still stands below the line');
  assert.ok(b.card.spot.y + b.card.high <= AREA.height);
});

test('the strip goes by itself, stays under the pointer, and is turned off with one setting', async (t) => {
  const a = card();
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  await until(() => a.win.visible);
  const clock = Date.now;
  t.after(() => (Date.now = clock));
  const later = (ms) => (Date.now = () => clock() + ms);
  later(7000);
  a.card.look();
  assert.equal(a.card.shown, true);
  a.card.over = true;
  later(20000);
  a.card.rect = { x: 0, y: 0, width: 900, height: 900 };
  Object.assign(a.at, { x: a.card.spot.x + 5, y: a.card.spot.y + 5 });
  a.card.look();
  assert.equal(a.card.shown, true, 'the pointer is on it');
  Object.assign(a.at, { x: 1500, y: 5 });
  a.card.rect = { x: 24, y: 24, width: 400, height: 50 };
  a.card.look();
  later(29000);
  a.card.look();
  assert.equal(a.card.shown, false);
  Date.now = clock;
  a.values.rewriteStrip = false;
  a.card.show({ ...DONE, mode: 'strip' });
  assert.equal(a.card.shown, false);
  a.card.show({ ...DONE, mode: 'compare' });
  assert.equal(a.card.shown, true, 'what they ask for comes all the same');
});

test('two quick choices are one, unknown ones are none, and nothing that comes of it puts the old one back', async (t) => {
  const a = card();
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  await until(() => a.win.visible);
  a.did('choose', { level: 'professional' });
  a.did('choose', { tone: 'friendly', level: 'simple', colour: 'red' });
  a.did('choose', { level: 'nonsense' });
  await until(() => a.acts.length);
  await sleep(700);
  assert.deepEqual(a.acts, [['choose', { level: 'simple', tone: 'friendly' }]]);
  assert.deepEqual(a.last('show').choice, { level: 'simple' }, 'it stands as it was, since nothing new came');
  assert.equal(a.last('wait'), false);
  a.did('format', 1);
  assert.equal(a.acts.length, 1);
});

test('what puts the text in place may hide the card and bring the strip again: it stays meanwhile', async (t) => {
  const a = card({ act: async (_w, _v, c) => (c.hide(), await sleep(30), c.show({ ...DONE, mode: 'strip', choice: { dialect: 'en-GB' } })) });
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  await until(() => a.win.visible);
  a.did('choose', { dialect: 'en-GB' });
  await until(() => a.last('show').choice.dialect);
  assert.equal(a.sent.filter(([n]) => n === 'text:hide').length, 0);
  assert.equal(a.card.shown, true);
});

test('who came with the keyboard gives it back to the document before anything is done', async (t) => {
  const a = card();
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  a.ctx.reach.at = a.card.reached;
  a.did('version', 0);
  await until(() => a.acts.length);
  assert.deepEqual([a.left, a.acts], [['the card'], [['version', 0]]]);
});

test('the same dialect twice in a day: whether it should stay so is asked once, and after a no never again', async (t) => {
  const a = card({ act: async (_w, v, c) => c.show({ ...DONE, mode: 'strip', choice: v }) });
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'strip' });
  await until(() => a.win.visible);
  const go = async (v) => { const n = a.acts.length; a.did('choose', { dialect: v }); await until(() => a.acts.length > n && !a.card.doing); };
  await go('en-GB');
  assert.equal(a.last('show').always, null);
  await go('en-US');
  await go('en-GB');
  assert.deepEqual(a.last('show').always, { said: 'Always British English?' });
  a.did('hold', false);
  assert.deepEqual([a.values.mannerNo, a.last('show').always, a.held], [['en-GB'], null, []]);
  await go('en-US');
  assert.equal(a.last('show').always.said, 'Always American English?');
  a.did('hold', true);
  assert.deepEqual(a.held, [[{ dialect: 'en-US' }, { hold: 'always' }]]);
});

test('a version is copied where nothing can be replaced, and nothing of it is kept once all is closed', async (t) => {
  const a = card();
  t.after(a.end);
  a.card.show({ ...DONE, mode: 'versions', versions: [{ text: NEW }, { text: TWO }], replace: false });
  a.did('copy', 2);
  assert.deepEqual(a.acts, [['copy', TWO]]);
  a.card.reset();
  assert.equal(a.card.now, null);
});

// ------------------------------------------------------------------------------------------- its page ---
function preload({ ease }) {
  const heard = {};
  window.sentOut = [];
  window.hear = (all) => all.forEach(([channel, data]) => (heard[channel] || []).forEach((fn) => fn(data ?? undefined)));
  window.bobApi = { ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send: (channel, data) => (channel === 'text:ready' && (window.ready = true), window.sentOut.push([channel, data])) };
}
async function open(t, about, { settings = {}, large = 1, ...o } = {}) {
  let waiting = [], pumping = true;
  const a = card({ ...o, large, settings: { motion: 'less', ...settings }, bridge: (c, d) => waiting.push([c, d === undefined ? null : JSON.parse(JSON.stringify(d))]) }), p = await browser.page(t);
  a.card.show(about);
  await p.open('text', 820, 960, preload, { ease: easeOf(a.values, {}) });
  const pump = (async () => {
    while (pumping) {
      const out = waiting;
      waiting = [];
      for (const [channel, data] of await p.evaluate((all) => (window.hear(all), window.sentOut.splice(0)), out)) a.heard[channel]?.(data);
      await sleep(15);
    }
  })().catch(() => {});
  t.after(async () => { pumping = false; await pump; a.end(); });
  await p.waitFor(() => document.body.classList.contains('shown') && getComputedStyle(document.getElementById('panel')).visibility === 'visible');
  await sleep(100);
  const click = (sel) => p.evaluate((s) => { const el = [...document.querySelectorAll(s)].find((e) => e.checkVisibility() && !e.closest('.parting')); if (!el) throw Error(`Nothing to press: ${s}`); el.click(); }, sel);
  const shot = async (name) => process.env.BOB_EDITOR_CAPTURE && fs.writeFileSync(path.join(process.env.BOB_EDITOR_CAPTURE, `wording-${name}.png`), await p.screenshot());
  return { a, p, click, shot, text: (sel) => p.evaluate((s) => document.querySelector(s)?.textContent, sel) };
}
const fine = async (p, what) => {
  const { bad } = await nameless(p), seen = await p.evaluate(look);
  assert.deepEqual([bad, seen.small, seen.cut], [[], [], []], what);
  assert.ok(seen.wide <= 1, `${what}: nothing beside the panel`);
  assert.ok(await p.evaluate(() => { const r = document.getElementById('panel').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight; }), `${what}: all of it is in the window`);
  assert.deepEqual(p.errors, []);
};

for (const [name, settings, large] of [['dark', { look: 'dark' }, 1], ['light', { look: 'light' }, 1], ['large', { look: 'dark', textSize: 200 }, 2], ['contrast', { look: 'light', contrast: 'high' }, 1]]) {
  test(`strip, comparison and versions: everything has a name, is whole and large enough · ${name}`, async (t) => {
    const { p, click, shot, a } = await open(t, { ...DONE, mode: 'strip' }, { settings, large });
    await fine(p, 'strip');
    for (const k of ['level', 'dialect', 'style']) {
      await click(`[data-k=${k}]`);
      await p.waitFor(() => !document.querySelector('.mp-sheet').hidden);
      await sleep(150);
      await fine(p, k);
      await shot(`${name}-${k}`);
    }
    a.card.show({ ...DONE, mode: 'compare', ways: { at: 1, list: [{ text: 'After three long talks, the new signs will be gray.' }] } });
    await p.waitFor(() => document.querySelectorAll('.pair').length === 4);
    await fine(p, 'compare');
    await shot(`${name}-compare`);
    a.card.show({ ...DONE, mode: 'versions', versions: [NEW, TWO, THREE].map((text) => ({ text })) });
    await p.waitFor(() => document.querySelectorAll('.choice').length === 3);
    await fine(p, 'versions');
    await shot(`${name}-versions`);
  });
}

test('a level, a dialect and a tone are one click away, and the strip says what holds', async (t) => {
  const { p, click, a, text } = await open(t, { ...DONE, mode: 'strip' }, { act: async (what, v, c) => what === 'choose' && c.show({ ...c.now, mode: 'strip', choice: { ...c.now.choice, ...v } }) });
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mp-pill')].map((b) => b.getAttribute('aria-label'))), ['Level: Simple', 'English: as it is', 'Style: as it is']);
  await click('[data-k=level]');
  assert.match(await text('.mp-now'), /about grade 9 now/);
  await click('[data-v=academic]');
  await until(() => a.acts.length);
  assert.deepEqual(a.acts.at(-1), ['choose', { level: 'academic' }]);
  await click('[data-v=grade-6]');
  await until(() => a.acts.length === 2);
  await p.waitFor(() => document.querySelector('[data-k=level]').getAttribute('aria-label') === 'Level: Grade 6');
  await click('[data-k=dialect]');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.mp-chip')].filter((b) => b.checkVisibility() && !b.closest('.parting')).map((b) => b.textContent)), ['As it is', 'American', 'British', 'Canadian', 'Australian']);
  await click('.mp-more');
  await click('[data-v=en-NZ]');
  await until(() => a.acts.length === 3);
  await click('[data-k=level]');
  await click('.mp-asis');
  await until(() => a.acts.length === 4);
  assert.deepEqual(a.acts.slice(2), [['choose', { dialect: 'en-NZ' }], ['choose', { level: null }]]);
  assert.deepEqual(p.errors, []);
});

test('with the keys alone: along the choices with the arrows, chosen with Enter, and Escape closes what was opened', async (t) => {
  const { p, a } = await open(t, { ...DONE, mode: 'strip' });
  await p.evaluate(() => document.querySelector('[data-k=level]').focus());
  await p.keyboard.press('Enter');
  await p.waitFor(() => !document.querySelector('.mp-sheet').hidden);
  await p.evaluate(() => document.querySelector('.mp-stop[aria-checked=true]').focus());
  await p.keyboard.press('ArrowDown');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.v), 'everyday');
  assert.equal(await p.evaluate(() => document.querySelector('.mp-says b').textContent), 'Everyday');
  assert.equal(a.acts.length, 0, 'going along chooses nothing: a choice may cost something');
  await p.keyboard.press('Enter');
  await until(() => a.acts.length);
  assert.deepEqual(a.acts, [['choose', { level: 'everyday' }]]);
  await p.keyboard.press('Escape');
  await p.waitFor(() => document.querySelector('.mp-sheet').hidden && document.activeElement.dataset.k === 'level');
});

test('compare: old above new, the changed words marked, a changed fact first and in words, one sentence at a time', async (t) => {
  const { p, click, a, text } = await open(t, { ...DONE, mode: 'strip' }, { act: async (what, v, c) => {
    if (what === 'compare') c.show({ ...c.now, mode: 'compare' });
    if (what === 'ways') c.show({ ...c.now, ways: { at: v, list: ['One <b>way</b>', 'Another way', 'A third way'].map((x) => ({ text: x })) } });
  } });
  await click('#compare');
  await p.waitFor(() => document.querySelectorAll('.pair').length === 4);
  assert.match(await text('.facts'), /^An amount is different: “\$15,000” is now “\$1,500”\.$/);
  assert.equal(await text('#body > :first-child'), await text('.facts'));
  const third = await p.evaluate(() => { const el = document.querySelectorAll('.pair')[2]; return [[...el.querySelectorAll('del')].map((x) => x.textContent), [...el.querySelectorAll('ins')].map((x) => x.textContent), el.querySelector('.was').textContent, el.querySelector('.is').textContent]; });
  assert.deepEqual(third, [['do not forget'], ['remember'], 'Please do not forget to send your comments.', 'Please remember to send your comments.']);
  assert.match(await text('#count'), /3 of 4 sentences changed/);
  await p.evaluate(() => document.querySelectorAll('.pair')[1].querySelectorAll('.link')[1].click());
  await p.waitFor(() => document.querySelectorAll('.ways button').length === 3);
  assert.equal(await text('.ways button'), 'One <b>way</b>', 'words, never a page');
  await p.evaluate(() => document.querySelectorAll('.ways button')[2].click());
  await p.evaluate(() => document.querySelectorAll('.pair')[2].querySelector('.link').click());
  await until(() => a.acts.length === 4);
  assert.deepEqual(a.acts, [['compare', null], ['ways', 1], ['way', { i: 1, n: 2 }], ['mine', 2]].map(([x, y]) => [x, y === null ? undefined : y]));
  await click('#back');
  await p.waitFor(() => document.body.classList.contains('as-strip'));
  assert.deepEqual(p.errors, []);
});

test('versions stand one below the other, and nothing is changed before one is chosen', async (t) => {
  const { p, a, text } = await open(t, { ...DONE, title: '', mode: 'versions', versions: [NEW, TWO, THREE].map((x) => ({ text: x })) });
  assert.match(await text('#count'), /Nothing is changed before you choose/);
  await p.evaluate(() => document.querySelectorAll('.choice .link')[1].click());
  await until(() => a.acts.length);
  assert.deepEqual(a.acts, [['version', 2]]);
});

test('which words differ: the sentence stays whole, and only what is new is marked', async () => {
  const { differs } = await import('../src/renderer/differs.js');
  for (const [a, b] of [[OLD, NEW], [OLD, THREE], ['', 'All new.'], ['Gone.', ''], ['Same one.', 'Same one.'], ['a '.repeat(900), 'b '.repeat(900)]]) {
    const d = differs(a, b);
    assert.deepEqual([d.was.map((x) => x[0]).join(''), d.is.map((x) => x[0]).join('')], [a, b]);
  }
  assert.deepEqual(differs('The colour is gray.', 'The color is gray.').is.filter((x) => x[1]), [['color', true]]);
  assert.ok(differs('Same one.', 'Same one.').is.every((x) => !x[1]));
});

test('the dot stands where the text is on the scale', async () => {
  const { placeOn, short } = await import('../src/renderer/manner-pick.js'), scale = manner.LEVELS.filter((l) => !l.grade);
  assert.deepEqual([2, 5.5, 8, 30].map((grade) => placeOn(scale, { grade })), [0, 1, 2, 5]);
  assert.equal(placeOn(scale, { grade: null, band: 'academic' }), 4);
  assert.equal(placeOn(scale, null), null);
  for (const [key, name] of [['en-GB', 'British'], ['pt-BR', 'Brazilian'], ['es-419', 'Latin American']]) assert.equal(short(manner.dialectOf(key).name, key.slice(0, 2)), name);
});
