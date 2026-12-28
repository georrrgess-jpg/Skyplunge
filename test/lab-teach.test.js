'use strict';
// "Teach me" in Discover: three steps, an example and a question on the picture itself, by voice, by press and by keyboard.
// The numbers in the examples are those that the picture reckons.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { playwright, serve } = require('./access-checks');
const lab = require('../src/main/lab');
const { lessonOf, command, LESSONS } = require('../src/main/lab/teach');
const { opening, within } = require('../src/main/lab/phrases');

const TOPICS = lab.topics(), topic = (id) => TOPICS.find((t) => t.id === id);
const starts = (t) => Object.fromEntries(t.vars.map((x) => [x.id, 'on' in x ? Number(x.on) : x.start]));
const near = (is, want, off, what) => assert.ok(Math.abs(is - want) <= off, `${what}: ${is}, not ${want}`);

test('each topic has a lesson that fits its picture: three steps, an example, a question with one right answer', () => {
  assert.deepEqual(Object.keys(LESSONS).sort(), TOPICS.map((t) => t.id).sort());
  for (const t of TOPICS) {
    const all = lessonOf(t), kinds = all.map((x) => x.kind).join(' ');
    assert.match(kinds, /^step step step example quiz( quiz)?$/, t.id);
    for (const [i, x] of all.entries()) {
      const at = `${t.id} ${i}`, place = x.in ? t.places.find((p) => p.id === x.in) : t.places[0], words = x.say || x.ask;
      assert.ok(place, `${at} is in a place that is there`);
      if (x.part) assert.ok(place.parts.some((p) => p.id === x.part), `${at}: ${x.part} is not in ${place.id}`);
      for (const [id, v] of Object.entries(x.set || {})) { const q = t.vars.find((y) => y.id === id); assert.ok(q, `${at} moves ${id}`); if (!q.options && !('on' in q)) assert.ok(v >= q.min && v <= q.max, `${at}: ${id} ${v}`); }
      for (const id of Object.keys(x.show || {})) assert.ok(t.layers.some((l) => l.id === id), `${at} shows ${id}`);
      assert.ok(words.length > 15 && words.split(' ').length < 38, `${at} is one thought: ${words}`);
      assert.doesNotMatch([words, x.sum, x.hint, x.why].join(' '), /[—–]|\p{Extended_Pictographic}/u, at);
      if (x.kind === 'example') assert.ok(x.sum && x.sum.length < 42 && /\d|→/.test(x.sum), at);
      if (x.kind !== 'quiz') continue;
      assert.ok(x.options.length === 3 && new Set(x.options).size === 3 && x.options[x.right] && x.hint && x.why, at);
      assert.ok(!x.hint.toLowerCase().includes(x.options[x.right].toLowerCase()), `${at}: the hint gives it away`);
    }
  }
});

test('the numbers told in the examples are the ones the picture reckons', async () => {
  const run = async (id) => { const { set = {}, t = 0 } = LESSONS[id].example, x = topic(id); return (await import(`../src/renderer/lab/topics/${id}.js`)).sim({ ...starts(x), ...set }).at(t).out; };
  const TOLD = [ // topic, result, what is said, how far off it may be
    ['engine', 'work', 382, 1], ['engine', 'power', 7.6, 0.06], ['power', 'lost', 24, 0.5], ['heart', 'stroke', 81, 0.6], ['heart', 'flow', 5.6, 0.06], ['leaf', 'sugar', 1.7, 0.05],
    ['orbits', 'period', 1.54, 0.01], ['solar', 'light', 499 / 60, 0.01], ['plates', 'ocean', 3000, 1], ['ramp', 'acc', 2.4, 0.05], ['lens', 'image', 36, 0.01], ['sound', 'speed', 343, 0.6], ['chords', 'f3', 330, 0.6],
    ['circuit', 'amp', 0.25, 0.001], ['interest', 'paid', 36000, 1], ['interest', 'total', 117000, 100], ['interest', 'grown', 81000, 100], ['chance', 'ways', 252, 0], ['neural', 'dials', 17, 0],
    ['water', 'holds', 11.5, 0.05], ['fractions', 'sum', 500 / 6, 0.01], ['slope', 'rise', 2, 0.001], ['slope', 'grade', 50, 0.01],
  ];
  const missing = [];
  for (const [id, key, value, off] of TOLD) { const out = await run(id); if (!(key in out)) missing.push(`${id}: ${key} is none of ${Object.keys(out)}`); else near(out[key], value, off, `${id} ${key}`); }
  assert.deepEqual(missing, []);
  assert.equal((await run('cell')).sickle, 1, 'letter 20 from A to T makes the sickles');
  const price = async (tax) => (await import('../src/renderer/lab/topics/market.js')).sim({ ...starts(topic('market')), tax }).at(20).out.price;
  near(await price(0), 2.52, 0.03, 'the price without a tax');
  near(await price(1), 3.12, 0.03, 'and with one');
});

test('what is said during a lesson is a move of the lesson, and nothing else is taken', () => {
  const step = { kind: 'step' }, quiz = { kind: 'quiz', options: ['Steam', 'Tiny drops', 'Smoke'], solved: false };
  for (const [s, what] of [['next', 'next'], ['Okay, next step please', 'next'], ['go on', 'next'], ['got it', 'next'], ['back', 'back'], ['go back a step', 'back'], ['say that again', 'again'], ['give me an example', 'example'], ['quiz me', 'quiz'], ['ask me a question', 'quiz'], ['start over', 'over'], ['stop the lesson', 'stop'], ['I’m done', 'stop'], ['that’s enough', 'stop']]) assert.equal(command(s, step)?.do, what, s);
  for (const [s, i] of [['B', 1], ['it’s B', 1], ['the second one', 1], ['option two', 1], ['tiny drops', 1], ['I think it’s smoke', 2], ['the answer is A', 0], ['steam', 0], ['the first', 0]]) assert.deepEqual(command(s, quiz), { do: 'pick', pick: i }, s);
  assert.equal(command('give me a hint', quiz).do, 'hint');
  assert.equal(command('I don’t know', quiz).do, 'hint');
  assert.equal(command('show the answer', quiz).do, 'reveal');
  for (const s of ['B', 'hint', 'show the answer', 'open Chrome', 'next appointment', 'make it steeper', 'what is steam?', 'stop the music']) assert.equal(command(s, step), null, s);
  for (const s of ['open Chrome', 'why is steam hot?', 'make it warmer', 'show me steam', 'write an email']) assert.equal(command(s, quiz), null, s);
  assert.equal(command('B', { ...quiz, solved: true }), null);
});

test('the old names and sentences of visual lessons lead to Discover', () => {
  for (const s of ['visual lessons', 'open visual lessons', 'lesson studio', 'show me the visual lessons']) assert.deepEqual(opening(s), { act: 'page' }, s);
  for (const [s, id] of [['Teach me photosynthesis visually', 'leaf'], ['teach me fractions with pictures', 'fractions'], ['give me a visual lesson on the water cycle', 'water'], ['Bob, could you teach me the slope of a line step by step?', 'slope'], ['visually explain states of matter', 'matter'], ['show me how photosynthesis works step by step', 'leaf']]) {
    const o = opening(s);
    assert.equal(o?.act, 'teach', s);
    assert.equal(lab.find(o.topic)?.id, id, s);
  }
  for (const s of ['explain how the heart works, with a picture', 'explain how photosynthesis works step by step', 'teach me how photosynthesis works']) assert.notEqual(opening(s)?.act, 'teach', `${s}: that is told on the board`);
  for (const s of ['teach me', 'teach me this', 'start the lesson', 'explain this step by step']) assert.deepEqual(within(s, topic('heart'), { place: 'heart', v: starts(topic('heart')) }), { act: 'teach' }, s);
  assert.equal(lab.named('fractions').id, 'fractions');
  for (const s of ['light', 'excel', 'the french revolution', 'word']) assert.equal(lab.named(s), null, s);
  const { wayfinding } = require('../src/main/daily/wayfinder');
  for (const s of ['Show me the visual lesson screen', 'Open the lesson studio', 'Open your visual lessons']) assert.equal(wayfinding(s)?.page, 'lab', s);
});

async function bob(t) {
  const pages = new Map(), b = await everyone(t, { pages, bare: true }), page = pages.get('lab'), did = [], opened = [];
  let open = null, focused = true;
  Object.assign(b.ctx.home, { window: () => ({ isVisible: () => true, isFocused: () => focused }), open: (n) => opened.push(n), tell: (n, d) => { if (n === 'lab' && d.act) { did.push(d.act); } } });
  const show = (id) => { const x = topic(id); open = { id, v: starts(x), place: x.places[0].id, part: '', t: 0, out: {}, playing: true }; page.here(open); };
  return { ...b, page, did, opened, show, focus: (x) => (focused = x), api: b.ctx.parts.lab, says: async (s) => { const r = await b.route(s); return { who: r.who, said: String(r.said ?? r.answer ?? '') }; } };
}

test('a whole lesson by voice: steps, the example, a wrong answer with a hint, the right one with why, and the end', async (t) => {
  const b = await bob(t);
  assert.match((await b.says('teach me the water cycle')).said, /^The sun shines on the sea/);
  const first = b.page.view().show;
  assert.deepEqual([first.id, first.reset, first.lesson.i, first.lesson.kinds.length], ['water', true, 0, 6]);
  assert.equal(b.opened.at(-1), 'lab');
  b.show('water');
  assert.equal((await b.says('next')).who, 'lab');
  assert.equal(b.did.at(-1).lesson.i, 1);
  assert.equal((await b.says('go back')).who, 'lab', 'not a page back');
  assert.equal(b.did.at(-1).lesson.i, 0);
  assert.match((await b.says('give me an example')).said, /575 grams/);
  assert.equal(b.did.at(-1).lesson.sum, '50 m³ × 11.5 g = 575 g');
  const asked = await b.says('quiz me');
  assert.match(asked.said, /A, steam, B, tiny drops or C, smoke\?$/);
  const q = b.did.at(-1).lesson;
  assert.ok(q.right === -1 && !q.why && !q.hint, 'the page is not told the answer before');
  assert.match((await b.says('next')).said, /^First the question/);
  assert.match((await b.says('C')).said, /^Not that one/);
  assert.deepEqual([b.did.at(-1).lesson.wrong, b.did.at(-1).lesson.solved], [[2], false]);
  assert.match((await b.says('tiny drops')).said, /^Right\. /);
  assert.deepEqual([b.did.at(-1).lesson.right, b.did.at(-1).lesson.solved], [1, true]);
  assert.deepEqual(b.api.kept.of('water').taught, [0], 'it is kept that this was learned');
  assert.ok(b.page.view().topics.find((x) => x.id === 'water').taught);
  await b.says('next');
  assert.match((await b.says('show me the answer')).said, /^It is A: Evaporated\./);
  assert.deepEqual(b.api.kept.of('water').taught, [0], 'an answer that was shown does not count');
  assert.match((await b.says('next')).said, /^That was the lesson\. Now you: /);
  assert.equal(b.did.at(-1).lesson, null);
});

test('said before the page is there, "next" waits for it with the lesson, and the page is not opened twice', async (t) => {
  const b = await bob(t);
  await b.says('teach me fractions');
  assert.equal((await b.says('next')).who, 'lab');
  const { show } = b.page.view();
  assert.deepEqual([b.opened.filter((n) => n === 'lab').length, show.id, show.reset, show.lesson.i], [1, 'fractions', true, 1]);
  b.show('fractions');
  await b.says('next');
  assert.deepEqual([b.opened.length, b.did.at(-1).lesson.i], [1, 2]);
});

test('each step puts the picture right by itself, and only the window in front takes a short word', async (t) => {
  const b = await bob(t);
  b.show('fractions');
  b.page.teach({ id: 'fractions' });
  b.page.lesson({ do: 'example' });
  assert.deepEqual(b.did.at(-1).set, { take: 1, cut: 2, take2: 1, cut2: 3 });
  assert.equal(b.did.at(-1).in, 'bars');
  b.page.lesson({ do: 'to', to: 0 });
  assert.deepEqual(b.did.at(-1).set, starts(topic('fractions')), 'back at the first step it is as it began');
  assert.equal(b.did.at(-1).home, true);
  b.focus(false);
  assert.notEqual((await b.says('next')).who, 'lab', 'they are at work elsewhere');
  b.focus(true);
  assert.equal((await b.says('next')).who, 'lab');
  // The tour and the lesson do not talk over each other, and leaving ends both
  b.page.guide({ id: 'fractions' });
  assert.notEqual((await b.says('B')).who, 'lab');
  b.page.teach({ id: 'fractions' });
  // "Where is guide me?" draws the page once more: the lesson goes on where it was
  await b.says('next');
  b.page.left({ id: 'fractions' });
  b.show('fractions');
  assert.deepEqual([(await b.says('next')).who, b.did.at(-1).part], ['lab', LESSONS.fractions.steps[2].part || undefined]);
  b.page.left({ id: 'fractions' });
  assert.notEqual((await b.says('next')).who, 'lab');
  b.page.lesson({ do: 'next' });
  // What was said for nobody in particular is no lesson
  for (const s of ['teach me spanish', 'teach me excel', 'show me how to change a tire step by step', 'teach me how photosynthesis works']) assert.notEqual((await b.says(s)).who, 'lab', s);
});

test('without a key a lesson still opens, and the old page name leads to Discover', async (t) => {
  const b = await bob(t), { offline } = b.api;
  assert.ok(offline('teach me fractions visually', { direct: 'typed' }));
  assert.ok(offline('open visual lessons', { direct: 'typed' }));
  assert.equal(offline('let me explore the french revolution', { direct: 'typed' }), null, 'one that would have to be made needs a key');
  assert.equal(offline('write an email to Tom', { direct: 'typed' }), null);
  const fs = require('fs'), path = require('path'), src = (p) => fs.readFileSync(path.join(__dirname, '..', 'src', p), 'utf8');
  assert.doesNotMatch(src('renderer/home.js'), /name: 'lessons'/);
  const { makeHome } = require('../src/main/home'), sent = [], win = Object.assign(new (require('events').EventEmitter)(), { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, show() {}, focus() {}, webContents: new (require('events').EventEmitter)() });
  let ask;
  const home = makeHome({ ipcMain: { handle: (n, f) => { if (n === 'home:call') ask = f; }, on() {} }, makeWindow: () => win, send: (w, ...a) => sent.push(a), screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1600, height: 900 } }) }, ROOT: '.', isWin: false });
  home.open('lessons');
  assert.equal((await ask({ sender: win.webContents }, { page: 'home', name: 'start' })).page, 'lab', 'a shortcut of before still works');
});

test('the lesson on the page: seen, pressed and by keyboard, large and small, in both looks and with less motion', { skip: playwright() ? false : 'Playwright is not installed: npm install -g playwright', timeout: 200000 }, async (t) => {
  const pages = new Map(), b = await everyone(t, { pages }), place = await serve(), browser = await playwright().chromium.launch();
  t.after(() => (browser.close(), place.close()));
  const { EASE, easeOf } = require('../src/main/ease');
  let p;
  b.ctx.home.window = () => ({ isVisible: () => true, isFocused: () => true });
  b.ctx.home.tell = (n, d) => { if (n === 'lab') void p.evaluate((x) => window.tell('home:event', { page: 'lab', data: x }), JSON.parse(JSON.stringify(d))).catch(() => {}); };
  const open = async ({ w, h, look, ...ease }) => {
    p = await browser.newPage({ viewport: { width: w, height: h } });
    const set = { ...EASE, ...require('../src/main/settings').DEFAULTS, ...ease, look, accent: '#FFB454' }, e = easeOf(set, {}, { zoomed: true }), errors = [];
    p.on('pageerror', (x) => errors.push(x.message));
    await p.exposeFunction('__ask', async (channel, d) => {
      if (channel === 'settings:get') return set;
      if (channel !== 'home:call') return null;
      if (d.page === 'home') return d.name === 'start' ? { page: 'lab', pages: [...pages.keys()].filter((n) => !['wake', 'easier'].includes(n)), now: null, state: { state: 'off', detail: '' } } : {};
      try { return { ok: true, value: JSON.parse(JSON.stringify((await pages.get(d.page)?.[d.name]?.(d.data)) ?? null)) }; } catch (x) { return { ok: false, message: x.message }; }
    });
    await p.addInitScript((x) => { const heard = {}; window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d)); window.bobApi = { ease: x, on: (c, fn) => (heard[c] ||= []).push(fn), send() {}, invoke: (c, d) => window.__ask(c, d ?? null) }; }, e);
    await p.goto(`${place.base}/home.html`);
    await p.evaluate((x) => window.tell('ease', x), e);
    await p.waitForSelector('.lab-card');
    return errors;
  };
  for (const how of [{ w: 1280, h: 720, look: 'dark', motion: 'less' }, { w: 1150, h: 800, look: 'light' }, { w: 480, h: 670, look: 'light', motion: 'less' }, { w: 560, h: 700, look: 'dark', textSize: 200, motion: 'less' }]) {
    const at = JSON.stringify(how), errors = await open(how);
    const fits = async (when) => assert.deepEqual(await p.evaluate(() => { const box = document.querySelector('.lab-lesson'), r = box.getBoundingClientRect(); return [...[...box.querySelectorAll('p, button, .lab-sum')].filter((x) => { const q = x.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1 || x.scrollWidth > x.clientWidth + 2; }).map((x) => x.textContent), ...(document.documentElement.scrollWidth > innerWidth + 1 ? ['the page is wider than the window'] : [])]; }), [], `${at} ${when}`);
    await p.evaluate(() => window.tell('home:event', { page: 'lab', data: { act: { id: 'fractions' } } }));
    await p.click('button:has-text("Teach me")');
    await p.waitForSelector('.lab-lesson:not([hidden]) .lab-way');
    assert.equal(await p.evaluate(() => document.querySelector('.lab-try').hidden), true, 'one thing at a time: the tasks wait');
    await fits('step');
    // The keyboard alone: Next until the example, and the focus stays in the lesson
    await p.focus('.lab-lesson .btn.main');
    for (let i = 1; i <= 3; i++) { await p.keyboard.press('Enter'); await p.waitForFunction((n) => document.querySelectorAll('.lab-way .was').length === n, i); }
    assert.match(await p.textContent('.lab-sum'), /5\/6/);
    await fits('example');
    // All handles arrive, not only the last that was named
    await p.waitForFunction(() => [...document.querySelectorAll('.lab-handles output')].slice(0, 4).map((x) => x.textContent.trim()).join() === '1,2,1,3', null, { timeout: 5000 });
    assert.equal(await p.evaluate(() => document.querySelector('.lab-lesson').contains(document.activeElement)), true);
    await p.keyboard.press('Enter');
    await p.waitForSelector('.lab-options');
    await p.click('.lab-options button:nth-child(1)');
    await p.waitForSelector('.lab-options .wrong');
    await fits('question');
    await p.click('.lab-options button:nth-child(3)');
    await p.waitForSelector('.lab-options .right');
    assert.match(await p.textContent('.lab-why'), /half/);
    await fits('answer');
    await p.click('button:has-text("Stop the lesson")');
    await p.waitForFunction(() => document.querySelector('.lab-lesson').hidden && !document.querySelector('.lab-try').hidden);
    assert.deepEqual(errors, [], at);
    await p.close();
  }
});
