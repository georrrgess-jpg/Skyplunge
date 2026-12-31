'use strict';
// Walks through every window of Bob in a real browser and fails when something that can be pressed has no name, can't be
// reached with the keyboard, doesn't show that it has the focus or is too small, when writing is too faint, in dark, light
// and high contrast, or when text at 200 percent is lost. It needs Playwright, which is not part of Bob: install it for
// the whole PC (npm install -g playwright) and it is found; without it these tests say so and are left out.
const test = require('node:test');
const assert = require('node:assert');
const { playwright, serve, nameless, look, faint, settle, walk } = require('./access-checks');
const { EASE, easeOf } = require('../src/main/ease');

const tool = playwright(), WITHOUT = tool ? false : 'Playwright is not installed: npm install -g playwright';
let browser, place, reader, pages, bench;
const DEFAULTS = { ...EASE };

test.before(async () => {
  if (!tool) return;
  place = await serve();
  browser = await tool.chromium.launch();
  reader = await browser.newPage();
  pages = new Map();
  const { everyone } = require('./all-parts');
  const ends = [];
  // Private visits need a stable, synthetic Home window with focus. Keep the
  // same IPC and visit checks the native Home window goes through.
  const mock = Object.assign(new (require('node:events').EventEmitter)(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false });
  bench = { ends, all: await everyone({ after: (fn) => ends.push(fn) }, { pages, moved: true, homeWindow: () => mock }) };
  Object.assign(DEFAULTS, require('../src/main/settings').DEFAULTS);
});
test.after(async () => {
  await browser?.close();
  place?.close();
  for (const end of bench?.ends || []) try { await end(); } catch {}
});

const LOOKS = { dark: {}, light: {}, high: { contrast: 'high' } };
/** @param how { page of his window, or file for a small one with what it is told, look, w, h, ease } */
async function open({ page = '', file = 'home', tells = [], look: how = 'dark', w = 1120, h = 820, ease = {}, has = {} }) {
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  const set = { ...DEFAULTS, ...LOOKS[how], ...ease, look: how === 'light' ? 'light' : 'dark', accent: '#FFB020', hasKey: true, onboarded: page !== 'welcome', keyHint: '…1234', version: '3.8.0', browsers: ['chrome'], shortcut: 'Control+Shift+Space', ...has };
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.exposeFunction('__ask', async (channel, d) => {
    if (channel === 'settings:get') return set;
    if (channel === 'settings:set') return Object.assign(set, d), {};
    if (channel !== 'home:call') return null;
    if (d.page === 'home') return d.name === 'start' ? { page, pages: [...pages.keys()].filter((n) => !['wake', 'easier'].includes(n)), now: null, state: { state: 'off', detail: '' } } : {};
    // BrowserWindow normally returns a protected window ID. This fixture has no Electron window or camera.
    if (d.page === 'camera' && d.name === 'here') return { ok: true, value: 1 };
    try { return { ok: true, value: JSON.parse(JSON.stringify((await pages.get(d.page)?.[d.name]?.(d.data)) ?? null)) }; } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript((e) => {
    const heard = {};
    window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d));
    window.bobApi = { ease: e, on: (c, fn) => (heard[c] ||= []).push(fn), send() {}, invoke: (c, d) => window.__ask(c, d ?? null) };
  }, easeOf(set, {}, { zoomed: file === 'home' }));
  await p.goto(`${place.base}/${file}.html`);
  await p.evaluate(() => document.fonts.ready.then(() => 0));
  if (file !== 'home') await p.addStyleTag({ content: `html { background: ${how === 'light' ? '#cfdbe8' : '#22304a'} !important }` });
  if (file !== 'home') await p.evaluate((s) => window.tell('settings', s), { accent: set.accent, look: set.look, shortcut: set.shortcut });
  await p.evaluate((e) => window.tell('ease', e), easeOf(set, {}, { zoomed: file === 'home' }));
  for (const [channel, data] of tells) await p.evaluate(([c, d]) => window.tell(c, d), [channel, data]);
  await p.waitForTimeout(file === 'home' ? 700 : 500);
  await settle(p);
  // A page that failed to mount can still have named, reachable navigation and a retry button.
  const content = { goals: '.gl-new', aides: '.ad-new', trips: '.trip-page', detective: '.nd', 'pc-doctor': '.pc-toolbar', changes: '.k-drop', manuscript: '.k-drop', comments: '.k-drop', doctor: '.k-drop', evidence: '.k-drop', marks: '.k-drop', webtable: '.wt', map: '.map-page', drive: '.gd-area', 'compare-tabs': '.ct-body', paperwork: '.k-drop', 'carry-over': '.cv', pdf: '.k-drop', documents: '.k-drop', browserlink: '.browserlink-page h1', programs: '#page > :not(#settings) .page-head h1', calendar: '.cal-board', writing: '.wr-hero', proof: '.pf-hero', templates: '.tp-new', movies: '.mn-hero', start: '.capabilities', coach: '.co-line', camera: '.camera-stage', review: '.review-panel'}[page];
  if (content) {
    await p.locator(content).waitFor({ state: 'attached', timeout: 4000 });
  }
  return Object.assign(p, { errors });
}
const none = (list, what) => assert.deepStrictEqual([...new Set(list)], [], what);

const HOME = ['start', 'goals', 'aides', 'trips', 'detective', 'pc-doctor', 'documents', 'learn', 'everyday', 'automate', 'play', 'translation', 'changes', 'manuscript', 'doctor', 'comments', 'pdf', 'paperwork', 'carry-over', 'browserlink', 'programs', 'calendar', 'movies', 'writing', 'proof', 'templates', 'coach', 'camera', 'review', 'evidence', 'marks', 'webtable', 'map', 'drive', 'compare-tabs', 'crew', 'studio', 'widgets', 'rules', 'study', 'sheets', 'guides', 'tutorials', 'spaces', 'web', 'history', 'rewind', 'memory', 'learned', 'files', 'photos', 'connections', 'skills', 'news', 'privacy', 'settings', 'welcome'];
for (const page of HOME) {
  test(`the window, ${page}: names, reach, focus, size and contrast`, { skip: WITHOUT }, async () => {
    const p = await open({ page, h: page === 'settings' ? 1600 : 820 });
    const { bad, all } = await nameless(p);
    none(bad, 'without a name');
    assert.ok(all > 3, 'there is nothing on it');
    const seen = await p.evaluate(look);
    none(seen.small, 'smaller than 24 by 24');
    none(await faint(p, reader, seen.words), 'too faint in dark');
    // Going to another day or view replaces the grid, so the arrow keys of both are tried separately.
    const { lost, blind } = await walk(p, 260, { separate: page === 'calendar' ? '.cal-grid, .cal-modes' : '' });
    none(lost, 'not to be reached with Tab');
    none(blind, 'the focus is not to be seen');
    if (page === 'calendar') {
      const date = p.locator('.cal-number[tabindex="0"]');
      const start = await date.getAttribute('data-date');
      await date.focus();
      for (const [key, delta] of [['ArrowRight', 1], ['ArrowDown', 8], ['ArrowLeft', 7], ['ArrowUp', 0]]) {
        const day = new Date(start + 'T00:00:00Z');
        day.setUTCDate(day.getUTCDate() + delta);
        await p.keyboard.press(key);
        const next = p.locator('.cal-number[data-date="' + day.toISOString().slice(0, 10) + '"]:focus');
        await next.waitFor({ state: 'attached', timeout: 3000 });
        assert.equal(await next.getAttribute('tabindex'), '0');
      }
      await p.locator('.cal-modes [tabindex="0"]').focus();
      for (const [key, view] of [['ArrowRight', 'Week'], ['ArrowRight', 'Day'], ['ArrowLeft', 'Week'], ['ArrowLeft', 'Month']]) {
        await p.keyboard.press(key);
        await p.locator('.cal-modes [aria-checked=true][tabindex="0"]:focus', { hasText: view }).waitFor({ state: 'attached', timeout: 3000 });
      }
    }
    assert.deepStrictEqual(p.errors, []);
    await p.close();
    for (const [how, least] of [['light', 4.5], ['high', 7]]) {
      const q = await open({ page, look: how });
      none(await faint(q, reader, (await q.evaluate(look)).words, least), `too faint in ${how}`);
      await q.close();
    }
  });
}

test('Enter in capability search focuses a result, then Enter on it offers a reversible draft', { skip: WITHOUT }, async () => {
  const p = await open({ page: 'start' });
  const draft = p.locator('.ask input'), search = p.getByRole('searchbox', { name: 'Search capabilities' });
  await draft.fill('Finish these notes');
  await p.getByRole('button', { name: 'Everything I can do' }).click();
  assert.ok(await search.evaluate((box) => box === document.activeElement), 'the box is ready to type into');
  await search.fill('Remind me');
  await search.press('Enter');
  assert.ok(await p.locator('#cap-results button').first().evaluate((button) => button === document.activeElement));
  assert.strictEqual(await draft.inputValue(), 'Finish these notes');
  await p.keyboard.press('Enter');
  assert.strictEqual(await draft.inputValue(), 'Remind me to ');
  await p.keyboard.press('ArrowUp');
  assert.strictEqual(await draft.inputValue(), 'Finish these notes');
  assert.deepStrictEqual(p.errors, []);
  await p.close();
});

test('the window at 200 percent, and as narrow as it gets: nothing is cut off or lies outside', { skip: WITHOUT }, async () => {
  for (const page of HOME) {
    // The window is enlarged as a whole, so 1120 pixels are 560 of its own.
    const p = await open({ page, w: 560, h: 700, ease: { textSize: 200 } }), { wide, cut } = await p.evaluate(look);
    assert.ok(wide <= 1, `${page} is ${wide} pixels wider than the window`);
    none(cut, `cut off on ${page}`);
    await p.close();
  }
});

test('worksheets at work: a choice, working in steps, a drawing to label, gaps, the shelf and the result can be read, reached and pressed, also at 200 percent', { skip: WITHOUT }, async () => {
  const { example } = require('../src/main/sheets/example'), { sheets, coach } = bench.all.parts.sheets, s = sheets.add(example());
  const check = async (what, { full = true } = {}) => {
    const p = await open({ page: 'sheets' }), seen = await p.evaluate(look);
    none((await nameless(p)).bad, `${what}: without a name`);
    none(seen.small, `${what}: smaller than 24 by 24`);
    none(await faint(p, reader, seen.words), `${what}: too faint in dark`);
    if (full) { // the rail beside it is walked through above
      const own = new Set(await p.evaluate(() => [...document.querySelectorAll('.sh :is(button, input, textarea, select)')].map((e) => (e.getAttribute('aria-label') || e.textContent.trim()).slice(0, 50))));
      const { lost, blind } = await walk(p, 260, { arrows: false });
      none(lost.filter((x) => own.has(x)), `${what}: not to be reached with Tab`);
      none(blind, `${what}: the focus is not to be seen`);
    }
    assert.deepStrictEqual(p.errors, []);
    await p.close();
    const q = await open({ page: 'sheets', look: 'light' });
    none(await faint(q, reader, (await q.evaluate(look)).words, 4.5), `${what}: too faint in light`);
    await q.close();
    const big = await open({ page: 'sheets', w: 560, h: 700, ease: { textSize: 200 } }), { wide, cut } = await big.evaluate(look);
    assert.ok(wide <= 1, `${what} is ${wide} pixels wider than the window`);
    none(cut, `${what}: cut off`);
    await big.close();
  };
  for (const i of ['choice', 'solve', 'label', 'gaps'].map((k) => s.questions.findIndex((q) => q.type === k))) {
    coach.open(s);
    s.at = i;
    if (i === 0) coach.hint();
    await check(s.questions[i].type, { full: i < 2 });
  }
  await coach.finish();
  await check('the result');
  coach.leave();
  await check('the shelf');
  sheets.scrap(s);
});

const state = (s, detail = '') => ['state', { state: s, detail }], MODE = ['mode', { typing: false, voice: true, muted: false }], OVER = ['hover', true];
const JOBS = { items: [{ id: 1, title: 'Finish the worksheet', state: 'running', kind: 'hands', detail: '' }, { id: 2, title: 'Compare three laptops', state: 'background', kind: 'web', detail: 'Reading a page' }, { id: 3, title: 'Email the notes', state: 'waiting', kind: 'hands' }, { id: 4, title: 'Order paper', state: 'failed', kind: 'web', detail: 'The shop wants a sign-in' }] };
const PEN = (typing) => ({ // the controls of the live typing
  typing, title: 'Letter - Word', style: { key: 'natural', speed: 62, steady: 48, slips: 6, thinks: 25, rephrase: 10, kinds: {}, format: 'along' }, own: null, note: { text: typing ? '' : 'It is typed.', tone: 'yes', at: 1 }, scale: 1, small: false,
  left: typing ? null : { words: 12, ends: 'up to here', rest: 'and the rest of it', title: 'Letter - Word' }, places: [{ id: '1', title: 'Letter - Word', no: '' }], limits: { speed: [15, 240], slips: [0, 20] }, kinds: ['near', 'swap'],
  styles: Object.entries(require('../src/main/pen/styles').STYLES).map(([key, s]) => ({ key, ...s })),
});
const SMALL = {
  'the bar, ready': { file: 'island', w: 620, h: 560, tells: [MODE, state('ready'), OVER] },
  'the bar, at work': { file: 'island', w: 620, h: 560, tells: [MODE, ['asked', 'finish my worksheet'], state('acting', 'Clicking question 3'), ['plan', { steps: ['Open the worksheet', 'Work out the answers', 'Save it'], at: 1 }], ['jobs', JOBS], OVER] },
  'the bar, asking': { file: 'island', w: 620, h: 560, tells: [MODE, state('asking'), ['approval', { id: 1, question: 'Permanently delete the 14 files in “Old versions”?' }]] },
  'the bar, an answer': { file: 'island', w: 620, h: 560, tells: [MODE, state('ready'), ['caption', { kind: 'done', text: 'I moved 48 files into Pictures and Documents.', acts: [{ label: 'Open the folder', send: 'x' }, { label: 'Undo', send: 'x' }] }], OVER] },
  'the bar, an error': { file: 'island', w: 620, h: 560, tells: [MODE, state('error'), ['caption', { kind: 'error', text: 'Can’t reach OpenAI. Check your internet connection.', acts: [{ label: 'Try again', send: 'x' }] }], OVER] },
  'the bar, typing': { file: 'island', w: 620, h: 560, tells: [state('ready'), ['mode', { typing: true, voice: true, muted: false }]] },
  'a text card': { file: 'text', w: 456, h: 488, tells: [['text:show', { title: 'More professional', text: 'Dear Ms. Lopez,\n\nThank you for your message.', replace: true }]] },
  ...Object.fromEntries([['rhythm', true], ['text', true], ['new', false]].map(([view, typing]) => [`the typing controls, ${view}`, { file: 'pen-panel', w: 432, h: 760, tells: [
    ['pen:size', { wide: 384, high: 700 }], ['pen:open', { view, typing }], ['pen:state', PEN(typing)], ['pen:source', { version: 1, text: 'Dear all, this is the first sentence. And this is another one.' }],
    ['pen:now', { state: 'types', left: 40, all: 62, version: 1, ms: 40e3, speed: 62, why: '', stray: '' }], ['pen:view', view],
  ] }])),
  'teaching': { file: 'teach', w: 364, h: 468, tells: [['teach:show', { steps: [{ kind: 'screen', text: 'Google Chrome' }, { kind: 'press', text: 'Clicked “New post”' }] }]] },
  'a step of a video that waits': { file: 'video', w: 420, h: 568, tells: [['video:show', { kind: 'missing', words: ['I don’t find “Color Temperature” here. It may have another name in your version.', 'Tell me its name, press it yourself and say “next”, or say “skip it”.'], still: '', title: 'Open the color temperature', at: 206, value: '', label: 'Color Temperature' }]] },
  'a value of a video to choose': { file: 'video', w: 420, h: 568, tells: [['video:show', { kind: 'taste', words: ['How warm do you want it?', 'Set it here, or say the value.'], still: '', title: 'Make it warmer', at: 214, value: '35', label: 'Warmth' }]] },
  'captions': { file: 'captions', w: 900, h: 420, tells: [['captions:look', { accent: '#FFB020', look: 'dark', size: 26, wears: 'dark', lines: 2 }], ['captions:line', { id: 'a', who: 'bob', text: 'Your meeting is at three.', whole: true }]] },
};
for (const [name, how] of Object.entries(SMALL)) {
  test(`${name}: names, reach, focus, size and contrast`, { skip: WITHOUT }, async () => {
    const p = await open(how);
    none((await nameless(p)).bad, 'without a name');
    const seen = await p.evaluate(look);
    assert.ok(seen.words.length, 'nothing is written on it');
    none(seen.small, 'smaller than 24 by 24');
    none(await faint(p, reader, seen.words), 'too faint in dark');
    const { lost, blind } = await walk(p, 60);
    none(lost, 'not to be reached with Tab');
    none(blind, 'the focus is not to be seen');
    await p.close();
    for (const [look_, least] of [['light', 4.5], ['high', 7]]) {
      const q = await open({ ...how, look: look_ });
      none(await faint(q, reader, (await q.evaluate(look)).words, least), `too faint in ${look_}`);
      await q.close();
    }
  });
}

test('in every row of choices in the settings the arrow keys lead from one to the next', { skip: WITHOUT }, async () => {
  const p = await open({ page: 'settings' });
  const n = await p.locator('#settings [role=radiogroup]').count(), stuck = [];
  assert.ok(n > 10);
  for (let i = 0; i < n; i++) {
    const box = p.locator('#settings [role=radiogroup]').nth(i);
    await box.evaluate((e) => e.closest('#settings > :is(section, #s-often)').scrollIntoView()); // one part stands on the page at a time
    if (!(await box.isVisible())) continue;
    await box.locator('[role=radio]').first().focus();
    await p.keyboard.press('ArrowRight');
    if (!(await box.evaluate((e) => e.children[1] === document.activeElement))) stuck.push(await box.evaluate((e) => e.id || e.getAttribute('aria-label') || e.textContent.slice(0, 40)));
  }
  none(stuck, 'the arrows do nothing');
  await p.close();
});

test('his question is told to a screen reader at once, and an answer when there is a pause', { skip: WITHOUT }, async () => {
  const p = await open({ file: 'island', w: 620, h: 560, tells: [MODE, state('ready')] });
  await p.evaluate(() => {
    window.__told = [];
    new MutationObserver(() => { for (const el of document.querySelectorAll('[role=alert], [role=status], [aria-live]')) { const t = el.textContent.trim(), how = el.getAttribute('aria-live') || (el.getAttribute('role') === 'alert' ? 'assertive' : 'polite'); if (t && window.__told.at(-1)?.t !== t) window.__told.push({ t, how }); } }).observe(document.body, { subtree: true, childList: true, characterData: true });
    window.tell('state', { state: 'asking', detail: '' });
    window.tell('approval', { id: 1, question: 'Send this email to Dana?' });
  });
  await p.waitForTimeout(400);
  const told = await p.evaluate(() => window.__told);
  assert.ok(told.some((x) => x.how === 'assertive' && /Send this email/.test(x.t)), JSON.stringify(told));
  await p.close();
});

test('the checks themselves see what is wrong', { skip: WITHOUT }, async () => {
  const p = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await p.setContent('<body style="background:#fff"><button style="width:40px;height:40px"><svg></svg></button><button style="width:12px;height:12px;padding:0">x</button><p style="color:#bbb">Faint words</p><button tabindex="-1" style="width:90px;height:40px">Out of reach</button><style>button:focus{outline:none}</style></body>');
  assert.strictEqual((await nameless(p)).bad.length, 1);
  const seen = await p.evaluate(look);
  assert.strictEqual(seen.small.length, 1);
  assert.match((await faint(p, reader, seen.words)).join(), /Faint words/);
  const { lost, blind } = await walk(p, 10);
  assert.deepStrictEqual(lost, ['Out of reach']);
  assert.strictEqual(blind.length, 2);
  await p.close();
});
