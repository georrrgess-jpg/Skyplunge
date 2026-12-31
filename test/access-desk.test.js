'use strict';
// The second walk: the things on the desktop with something in them (widgets, tasks, the guide, captions), the contrast
// themes of Windows, larger keys, words at 200 percent in the small windows, and that Tab goes the way the eye does.
// Needs Playwright, like access.test.js.
const test = require('node:test');
const assert = require('node:assert');
const { playwright, serve, nameless, look, faint, settle, walk } = require('./access-checks');
const { EASE, easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { COLOURS, FONTS, WINDOWS, SIZES, PAPERS, sound } = require('../src/main/widgets/look');
const { table } = require('../src/main/widgets/units');

const tool = playwright(), WITHOUT = tool ? false : 'Playwright is not installed: npm install -g playwright';
let browser, place, reader;
test.before(async () => {
  if (!tool) return;
  place = await serve();
  browser = await tool.chromium.launch();
  reader = await browser.newPage();
});
test.after(async () => {
  await browser?.close();
  place?.close();
});
const none = (list, what) => assert.deepStrictEqual([...new Set(list)], [], what);

async function open({ file, css, tells = [], w = 620, h = 560, look: how = 'dark', ease = {}, forced }) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, ...(forced && { forcedColors: 'active', colorScheme: forced }) });
  const set = { ...EASE, ...DEFAULTS, ...(how === 'high' && { contrast: 'high' }), ...ease, look: how === 'light' ? 'light' : 'dark', accent: '#FFB020', hasKey: true, shortcut: 'Control+Shift+Space' };
  await p.addInitScript(([e, s]) => {
    const heard = {};
    window.sent = [];
    window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d));
    window.bobApi = { ease: e, on: (c, fn) => (heard[c] ||= []).push(fn), send: (c, d) => window.sent.push([c, d]), invoke: async (c, d) => (c === 'settings:get' ? s : c === 'home:call' ? (d.page === 'home' && d.name === 'start' ? { page: 'settings', pages: [], now: null, state: { state: 'off', detail: '' } } : { ok: true, value: null }) : {}) };
  }, [easeOf(set, {}, { zoomed: file === 'home' }), set]);
  await p.goto(`${place.base}/${file}.html`);
  await p.evaluate(() => document.fonts.ready.then(() => 0));
  if (file !== 'home' && !forced) await p.addStyleTag({ content: `html { background: ${how === 'light' ? '#cfdbe8' : '#22304a'} !important }` });
  for (const [channel, data] of [['settings', { accent: set.accent, look: set.look, shortcut: set.shortcut, inkSize: 21 }], ...tells]) await p.evaluate(([c, d]) => window.tell(c, d), [channel, data]);
  if (css) await p.addStyleTag({ content: css });
  await p.waitForTimeout(700);
  await settle(p);
  return p;
}

let n = 0;
const T = new Date(2026, 9, 14, 15, 30).getTime(), W = (kind, title, data) => ({ id: `w${String(++n).padStart(5, '0')}`, kind, title, look: sound({}), folded: false, key: '', place: null, data });
const ITEMS = [
  W('list', 'Shopping list', { items: [{ id: 'i1', text: 'Milk', done: 1 }, { id: 'i2', text: 'Eggs', done: 0 }] }),
  W('note', 'Note', { text: 'Ring the plumber before noon.' }),
  W('convert', 'Converter', { group: 'length', from: 'mi', to: 'km', value: 26.2, table: table() }),
  W('month', 'Calendar', { at: '', busy: [] }),
  W('countdown', 'Trip to Lisbon', { at: T + 23 * 864e5, whole: true, from: T - 40 * 864e5 }),
];
const task = (id, title, more = {}) => ({ id, title, kind: 'todo', when: '', next: null, done: null, repeats: '', ...more });
const MODE = ['mode', { typing: false, voice: true, muted: false }], ASKS = [MODE, ['state', { state: 'asking', detail: '' }], ['approval', { id: 1, question: 'Permanently delete the 14 files in “Old versions”?' }]];
const PLAN = [MODE, ['asked', 'finish my worksheet'], ['state', { state: 'acting', detail: 'Clicking question 3' }], ['plan', { steps: ['Open the worksheet', 'Work out the answers', 'Save it'], at: 2 }], ['jobs', { items: [{ id: 1, title: 'Finish the worksheet', state: 'running', kind: 'hands', detail: '' }, { id: 2, title: 'Compare three laptops', state: 'background', kind: 'web', detail: 'Reading a page' }] }], ['hover', true]];
const STEP = ['draw', { op: 'spot', n: 2, total: 4, act: 'type', label: 'Type your name in the box at the top', text: 'Dana Lopez', x: 300, y: 300, w: 160, h: 30 }];
const HOUR = [['captions:look', { accent: '#FFB020', look: 'dark', size: 26, wears: 'dark', lines: 2 }], ['captions:line', { id: 'a', who: 'bob', text: 'Your meeting is at three.', whole: true }]];
const DESK = {
  'the widgets': { file: 'widgets', w: 1300, h: 900, tells: [['widgets:env', { h12: true, themes: { colours: COLOURS, fonts: FONTS, windows: WINDOWS, sizes: SIZES, papers: PAPERS } }], ['widgets:settings', { accent: '#FFB020', look: 'dark' }], ['widgets:list', { items: ITEMS }]] },
  'the tasks': { file: 'tasks', w: 420, h: 760, tells: [['tasks:place', { max: 700 }], ['tasks:list', { items: [task('a', 'Call Sam about the slides'), task('b', 'Buy printer paper'), task('c', 'Water the plants', { done: T })], pinned: false, h12: true, autostart: false }], ['tasks:show', { ids: [], pinned: true, keyboard: false }]] },
  'the guide': { file: 'overlay', w: 1100, h: 700, tells: [STEP], still: true, css: '.guide, .guide * { pointer-events: auto !important } #veil, #spot { display: none }' },
};
const as = (how, l) => ({ ...how, look: l, tells: how.tells.map(([c, d]) => (/settings$/.test(c) ? [c, { ...d, look: l === 'light' ? 'light' : 'dark' }] : [c, d])) });
test('opening tasks by keyboard with reduced motion puts typing straight in the add field', { skip: WITHOUT }, async () => {
  const tasks = DESK['the tasks'];
  const tells = tasks.tells.map(([c, d]) => [c, c === 'tasks:show' ? { ...d, keyboard: true } : d]);
  const p = await open({ ...tasks, tells, ease: { motion: 'less' } });
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'text');
  await p.close();
});

for (const [name, how] of Object.entries(DESK)) {
  test(`${name}: names, reach, focus and contrast`, { skip: WITHOUT }, async () => {
    const p = await open(how);
    none((await nameless(p)).bad, 'without a name');
    const seen = await p.evaluate(look);
    assert.ok(seen.words.length > 2, 'nothing is written on it');
    none(await faint(p, reader, seen.words), 'too faint in dark');
    if (!how.still) {
      const { blind } = await walk(p, 90);
      none(blind, 'the focus is not to be seen');
    }
    await p.close();
    for (const [l, least] of [['light', 4.5], ['high', 7]]) {
      const q = await open(as(how, l));
      none(await faint(q, reader, (await q.evaluate(look)).words, least), `too faint in ${l}`);
      await q.close();
    }
  });
}

test('the guide grows with the words, takes the letters that were chosen, and says the way on and out', { skip: WITHOUT }, async () => {
  const sizes = (p) => p.evaluate(() => Object.fromEntries(['small', 'span', 'q', '.ways'].map((s) => [s, parseFloat(getComputedStyle(document.querySelector(`#note ${s}`)).fontSize)])));
  const p = await open(DESK['the guide']), q = await open({ ...DESK['the guide'], ease: { textSize: 200, typeface: 'easy' } });
  const one = await sizes(p), two = await sizes(q);
  for (const k of Object.keys(one)) assert.ok(two[k] >= one[k] * 1.95, `${k}: ${one[k]} and ${two[k]}`);
  assert.match(await q.evaluate(() => getComputedStyle(document.querySelector('#note span')).fontFamily), /Hyperlegible/);
  const b = await q.evaluate(() => { const r = document.getElementById('note').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
  assert.ok(b[0] >= 0 && b[1] >= 0 && b[2] <= 1100 && b[3] <= 700, `it stands outside: ${b}`);
  assert.equal(await p.locator('#note .ways').textContent(), 'Say next, back or stop');
  await p.evaluate(() => window.tell('draw', { op: 'spot', late: 'Not there? Say “skip”' }));
  assert.match(await p.locator('#note.late > .ways').textContent(), /skip/);
  await p.close();
  await q.close();
});

test('a job that needs them is in sight on his bar, under a whole plan and with others before it, and one that is over is not there', { skip: WITHOUT }, async () => {
  const jobs = [['Finish the biology worksheet', 'running'], ['Compare three laptops', 'background', 'Reading a page, step 4'], ['Tidy the Downloads folder', 'background'], ['Email Ana the notes', 'waiting'], ['Order printer paper', 'attention', 'The shop wants a sign-in'], ['Rename the photos', 'failed', 'That did not work'], ['Write a summary', 'done']];
  const p = await open({ file: 'island', tells: [MODE, ['asked', 'Fill in my worksheet'], ['state', { state: 'acting', detail: '' }], ['plan', { steps: ['Open it', 'Work out the answers', 'Fill in the table', 'Save it'], at: 2 }], ['jobs', { items: jobs.map(([title, state, detail = ''], i) => ({ id: i + 1, title, state, kind: 'web', detail })) }], ['hover', true]] });
  const seen = await p.evaluate(() => { const list = document.querySelector('.jobs ul'), row = [...list.children].find((x) => /printer/.test(x.textContent)); return list.getBoundingClientRect().bottom - row.getBoundingClientRect().top; });
  assert.ok(seen >= 24, `${Math.round(seen)} px of it`);
  assert.doesNotMatch(await p.locator('.jobs ul').textContent(), /photos|summary/);
  await p.close();
});

test('while a guide waits his bar has a key for back, once more and skip', { skip: WITHOUT }, async () => {
  const p = await open({ file: 'island', tells: [...PLAN, ['guide', { back: true }]] });
  assert.deepStrictEqual(await p.locator('#guide button:visible').allTextContents(), ['Back', 'Show me again', 'Skip']);
  await p.locator('#guide button').last().click();
  assert.deepStrictEqual((await p.evaluate(() => window.sent)).at(-1), ['island:guide', 'next']);
  await p.evaluate(() => window.tell('guide', null));
  assert.match((await p.locator('#guide button:not(.parting *):visible').allTextContents()).join(), /^$/, 'and then they are gone');
  assert.ok(await p.evaluate(() => [...document.querySelectorAll('.parting')].every((e) => e.inert && e.getAttribute('aria-hidden') === 'true')), 'what is still seen fading can no longer be pressed or read out');
  await p.close();
});

for (const text of [100, 150, 200]) {
  test(`a question at ${text} percent: Tab goes the way the eye does, and the harmless answer comes first`, { skip: WITHOUT }, async () => {
    const p = await open({ file: 'island', w: text > 100 ? 1000 : 620, h: 700, tells: ASKS, ease: { textSize: text } });
    const at = await p.evaluate(() => [...document.querySelectorAll('#approval .row button')].filter((b) => b.checkVisibility()).map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, x: r.left, y: r.top, right: r.right, bottom: r.bottom }; }));
    assert.deepStrictEqual(at.map((b) => b.id), ['no', 'yes']);
    assert.ok(at[1].y > at[0].bottom - 2 || (Math.abs(at[1].y - at[0].y) < 4 && at[1].x >= at[0].right), JSON.stringify(at));
    none((await p.evaluate(look)).cut, 'cut off');
    await p.close();
  });
}

test('with larger keys everything that can be pressed takes 44 pixels', { skip: WITHOUT }, async () => {
  const short = () => [...document.querySelectorAll('button, input:not([type=range]), select, textarea, a[href]')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.disabled && !e.closest('[inert]')).map((e) => {
    const b = e.getBoundingClientRect(), more = parseFloat(getComputedStyle(e, '::before').height) || 0, row = e.closest('label, .w-item, .w-row')?.getBoundingClientRect().height || 0;
    return { name: (e.getAttribute('aria-label') || e.textContent.trim() || e.id || e.className).slice(0, 40), h: Math.round(Math.max(b.height, more, e.matches('input, textarea, select') ? row : 0)) };
  }).filter((x) => x.h && x.h < 43.5).map((x) => `${x.name} ${x.h}`);
  for (const [name, how] of Object.entries({ 'the bar, asking': { file: 'island', tells: ASKS }, 'the bar, at work': { file: 'island', tells: PLAN }, 'the widgets': DESK['the widgets'], captions: { file: 'captions', w: 900, h: 420, tells: HOUR } })) {
    const p = await open({ ...how, ease: { roomy: true } });
    none(await p.evaluate(short), `too small: ${name}`);
    await p.close();
  }
});

for (const scheme of ['dark', 'light']) {
  test(`in a ${scheme} contrast theme of Windows a slider has a line and a knob that can be seen`, { skip: WITHOUT }, async () => {
    const p = await open({ file: 'home', w: 1120, h: 1500, forced: scheme }), few = [];
    const all = p.locator('#settings input[type=range]');
    assert.ok(await all.count() >= 2);
    for (let i = 0; i < await all.count(); i++) {
      await all.nth(i).evaluate((e) => e.closest('#settings > section').scrollIntoView()); // one part stands on the page at a time
      if (!(await all.nth(i).isVisible())) continue;
      const png = (await all.nth(i).screenshot()).toString('base64');
      const most = await reader.evaluate(async (src) => {
        const im = new Image(); im.src = `data:image/png;base64,${src}`; await im.decode();
        const g = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }).getContext('2d'); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, im.width, im.height).data, l = [];
        for (let k = 0; k < d.length; k += 4) l.push([d[k], d[k + 1], d[k + 2]].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, j) => s + v * [0.2126, 0.7152, 0.0722][j], 0));
        const lit = l.reduce((a, b) => Math.max(a, b)), dark = l.reduce((a, b) => Math.min(a, b));
        return (lit + 0.05) / (dark + 0.05);
      }, png);
      if (most < 3) few.push(`${await all.nth(i).getAttribute('id')} ${most.toFixed(2)}`);
    }
    none(few, 'one colour only');
    await p.close();
  });
}

test('captions with the keyboard: Earlier, from sentence to sentence, and copied', { skip: WITHOUT }, async () => {
  const p = await open({ file: 'captions', w: 900, h: 420, tells: HOUR });
  await p.locator('#past').focus();
  await p.keyboard.press('Enter');
  await p.evaluate((at) => window.tell('captions:list', [{ who: 'you', text: 'What is next?', at }, { who: 'bob', text: 'Nothing.', at }]), T);
  await p.locator('#list').focus();
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  assert.match(await p.evaluate(() => document.activeElement.textContent), /What is next/);
  await p.keyboard.press('Control+c');
  await p.locator('#copyAll').click();
  assert.deepStrictEqual((await p.evaluate(() => window.sent)).filter(([c]) => c === 'captions:copy').map(([, d]) => d), [0, null]);
  await p.close();
});

test('a step never takes the place of a question, an answer is never lost, and of the steps only the newest is read', { skip: WITHOUT }, async () => {
  const p = await open({ file: 'island', tells: [MODE] });
  const told = await p.evaluate(async () => {
    const { say } = await import('/live.js'), out = [], quiet = (ms) => new Promise((r) => setTimeout(r, ms));
    new MutationObserver(() => { for (const el of document.querySelectorAll('[role=alert].only-read, [role=status].only-read')) { const t = el.textContent; if (t && el.was !== t) out.push(t); el.was = t; } }).observe(document.body, { subtree: true, childList: true, characterData: true });
    say('Delete 14 files?', true);
    await quiet(20);
    say('Step 3 of 4');
    say('It is done.', false, 'answer');
    say('Step 4 of 4');
    say('Send it as well?', true);
    await quiet(2200);
    return out;
  });
  assert.deepStrictEqual(told.sort(), ['Delete 14 files?', 'It is done.', 'Send it as well?', 'Step 4 of 4']);
  await p.close();
});
