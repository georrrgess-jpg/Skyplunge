'use strict';
// The house that all pages of Bob's window live in: what always stands in the list, what comes below it, where a page that
// went away leads now, and Start. In a real window with all of his parts behind it, and none of them reaches the network.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { playwright, serve, settle } = require('./access-checks');
const { EASE, easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { everyone } = require('./all-parts');

const skip = !playwright() && 'No local Chromium';
const FIXED = ['start', 'tasks', 'crew', 'documents', 'learn', 'everyday', 'automate'], FOOT = ['history', 'memory', 'coach', 'settings', 'privacy', 'news'];
let browser, place, all, pages;
const ends = [];
test.before(async () => {
  if (skip) return;
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, isDestroyed: () => false, isMinimized: () => false });
  pages = new Map();
  all = await everyone({ after: (fn) => ends.push(fn) }, { pages, moved: true, homeWindow: () => win });
  place = await serve();
  browser = await playwright().chromium.launch();
});
test.after(async () => {
  await browser?.close();
  place?.close();
  for (const end of ends) await Promise.resolve(end()).catch(() => {});
});

/** @param less pages that did not load  @param used { page: when }  @param asked gets [page, name, data] of every call */
async function open(t, page, { width = 1160, height = 700, pins = [], used = {}, less = [], asked = [], look = 'light' } = {}) {
  const p = await browser.newPage({ viewport: { width, height } }), errors = [];
  t.after(() => p.close());
  p.on('pageerror', (e) => errors.push(e.message));
  const set = { ...EASE, ...DEFAULTS, look, accent: '#FFB020', hasKey: true, onboarded: true, version: '7.0.0', browsers: [], motion: 'less', styleKit: { pins } };
  await p.exposeFunction('ask', async (channel, d) => {
    if (channel === 'settings:get') return set;
    if (channel === 'settings:set') return Object.assign(set, d), { ok: true };
    if (channel !== 'home:call') return null;
    asked.push([d.page, d.name, d.data]);
    if (d.page === 'home') return d.name === 'start' ? { page, pages: [...pages.keys(), 'documents'].filter((n) => !['wake', 'easier', ...less].includes(n)), now: null, state: { state: 'ready', detail: '' }, used } : {};
    if (d.page === 'start' && d.name === 'run') return { ok: true, value: { taken: true } };
    try {
      return { ok: true, value: JSON.parse(JSON.stringify((await pages.get(d.page)?.[d.name]?.(d.data)) ?? null)) };
    } catch (e) {
      return { ok: false, message: e.message };
    }
  });
  await p.addInitScript((ease) => {
    const heard = {};
    window.tell = (c, d) => (heard[c] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (c, fn) => (heard[c] ||= []).push(fn), send() {}, invoke: (c, d) => window.ask(c, d ?? null) };
  }, easeOf(set, {}, { zoomed: true }));
  await p.goto(`${place.base}/home.html`);
  await p.waitForFunction((want) => document.body.dataset.page === want && document.querySelector('#view h1'), page.split('#')[0]);
  await settle(p);
  return Object.assign(p, { errors, set });
}
/** The names in the list from top to bottom that can be seen whole, and whether one lies on another. */
const list = (p) => p.evaluate(() => {
  const at = [...document.querySelectorAll('#nav [data-page], #pins [data-page]')].filter((b) => b.checkVisibility() && !b.closest('.parting')).map((b) => ({ name: b.dataset.page, b: b.getBoundingClientRect() }));
  const seen = at.filter(({ b }) => b.top >= 0 && b.bottom <= innerHeight && document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-page]')?.dataset.page);
  const over = at.filter(({ b }, i) => at.some(({ b: o }, j) => j > i && o.top < b.bottom - 1 && b.top < o.bottom - 1 && o.left < b.right - 1 && b.left < o.right - 1));
  return { seen: seen.map((x) => x.name), over: over.map((x) => x.name) };
});

test('seven entries and the foot are always in sight, also in a window 700 pixels high with everything pinned', { skip }, async (t) => {
  const pins = ['calendar', 'sheets', 'lab', 'paper', 'guard', 'rules', 'study'];
  for (const [o, foot] of [[{}, FOOT], [{ pins }, FOOT], [{ pins, height: 620 }, FOOT], [{ pins, width: 800 }, ['settings']], [{ pins, width: 520 }, ['settings']]]) {
    const p = await open(t, 'start', o), { seen, over } = await list(p), own = seen.filter((n) => pins.includes(n));
    assert.deepEqual(seen.slice(0, 7), FIXED, JSON.stringify(o));
    assert.deepEqual(seen.filter((n) => FOOT.includes(n)).sort(), [...foot].sort());
    assert.deepEqual(own, (o.pins || []).slice(0, own.length), 'what is pinned stands in their order');
    await settle(p);
    assert.deepEqual(await p.evaluate(() => [document.querySelector('#nav [aria-current]')?.dataset.page, document.querySelector('#nav .marker').offsetHeight > 20 && Number(getComputedStyle(document.querySelector('#nav .marker')).opacity)]), ['start', 1], 'and the one that is open is marked');
    assert.ok(own.length <= 5, 'and never more than five');
    if (o.pins && !o.height) assert.ok(own.length >= 3, `${own.length} of them fit, ${JSON.stringify(o)} ${seen}`);
    assert.deepEqual(over, []);
    assert.ok((await p.evaluate(() => { const n = document.getElementById('nav'); return n.scrollHeight - n.clientHeight; })) <= 1, 'nothing has to be scrolled to');
    assert.deepEqual(p.errors, []);
  }
});

test('nothing stands above the title of a page, and the strip has the same buttons on every one', { skip }, async (t) => {
  const p = await open(t, 'start');
  let strip;
  for (const name of ['start', 'learn', 'everyday', 'automate', 'crew', 'history', 'memory', 'coach', 'privacy']) {
    await p.evaluate((n) => window.tell('home:go', n), name);
    await p.waitForFunction((n) => document.body.dataset.page === n && document.querySelector('#view h1'), name);
    await settle(p);
    const seen = await p.evaluate(() => {
      const title = document.querySelector('#view h1').getBoundingClientRect(), walk = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT), above = [];
      for (let n; (n = walk.nextNode());) {
        const r = document.createRange();
        r.selectNodeContents(n);
        const b = r.getBoundingClientRect();
        if (n.data.trim() && b.height && n.parentElement.checkVisibility() && b.bottom <= title.top) above.push(n.data.trim());
      }
      return { above, strip: [...document.querySelectorAll('#strip button')].filter((b) => b.checkVisibility() && !b.closest('.where')).map((b) => b.getAttribute('aria-label') || b.textContent).slice(2) };
    });
    assert.deepEqual(seen.above, [], name);
    strip ||= seen.strip;
    assert.deepEqual(seen.strip, strip, name);
  }
  assert.deepEqual(strip.map((s) => s.replace(/[:(].*/, '').trim()), ['Personalize', 'Keyboard shortcuts', 'Show me around', 'Side panel', 'Full screen']);
  assert.deepEqual(p.errors, []);
});

test('from one page of the house to the next takes less than a fifth of a second', { skip }, async (t) => {
  const p = await open(t, 'start');
  await p.evaluate(() => new Promise((r) => setTimeout(r, 600))); // what is fetched ahead has come
  const best = {};
  const names = ['learn', 'everyday', 'automate', 'start'], slow = () => names.some((n) => !(best[n] < 200));
  for (let round = 0; round < 12 && slow(); round++) for (const name of names) {
    const took = await p.evaluate((n) => new Promise((done) => {
      const from = performance.now(), look = () => (document.body.dataset.page === n && document.querySelector('#view h1') ? done(performance.now() - from) : requestAnimationFrame(look));
      document.querySelector(`#nav [data-page="${n}"]`).click();
      look();
    }), name);
    best[name] = Math.min(best[name] ?? Infinity, took); // the PC may be busy with something else: the best counts, and only a busy one needs more than a round
  }
  for (const [name, ms] of Object.entries(best)) assert.ok(ms < 200, `${name}: ${Math.round(ms)} ms`);
  t.diagnostic(names.map((n) => `${n} ${Math.round(best[n])} ms`).join(', '));
});

test('what was opened last comes into the list, a pin keeps it there, and both can be forgotten', { skip }, async (t) => {
  const asked = [], p = await open(t, 'everyday', { asked, used: { guard: 5, calendar: 9 } });
  const own = async () => (await list(p)).seen.filter((n) => !FIXED.includes(n) && !FOOT.includes(n));
  assert.deepEqual(await own(), ['calendar', 'guard'], 'the last one first');
  await p.click('#view .k-tool:has-text("Dinner planner")');
  await p.waitForFunction(() => document.body.dataset.page === 'dinner');
  assert.deepEqual(await own(), ['dinner', 'calendar', 'guard']);
  assert.deepEqual(asked.filter(([page, name]) => page === 'start' && name === 'opened').map(([, , d]) => d), ['dinner'], 'a page that always stands there is not noted');
  await p.evaluate(() => window.tell('home:go', 'everyday'));
  await p.waitForFunction(() => document.body.dataset.page === 'everyday');
  await p.click('#view button[aria-label*="Movie night"][aria-pressed]', { force: true });
  await p.waitForFunction(() => document.querySelector('#nav [data-page="movies"]'));
  assert.deepEqual(p.set.styleKit.pins, ['movies']);
  assert.equal((await own())[0], 'movies');
  await p.evaluate(() => window.tell('home:event', { page: 'start', data: { forgot: true } }));
  assert.deepEqual(await own(), ['movies'], 'only the pinned one stays');
  assert.deepEqual(p.errors, []);
});

test('a page that went away leads to where its things are now, and one that is not there yet says what there is', { skip }, async (t) => {
  const p = await open(t, 'start', { less: ['documents'] });
  await p.evaluate(() => window.tell('home:go', 'quick'));
  await p.waitForFunction(() => document.body.dataset.page === 'settings' && document.getElementById('s-panel'));
  assert.match(await p.textContent('#s-panel'), /Side panel.*Stays on top/s);
  await p.evaluate(() => window.tell('home:go', 'documents'));
  await p.waitForFunction(() => document.body.dataset.page === 'documents' && document.querySelector('#view .k-tool'));
  assert.equal(await p.textContent('#view h1'), 'Documents');
  assert.ok((await p.locator('#view .k-tool').count()) >= 4);
  assert.deepEqual(p.errors, []);
});

test('Start: the tick asks for the steps first, one figure says what the week cost, and the tools are the ones used last', { skip }, async (t) => {
  const asked = [], p = await open(t, 'start', { asked, used: { guard: 5, calendar: 9 } });
  const cards = () => p.evaluate(() => [...document.querySelectorAll('.cap-choice')].map((b) => b.dataset.area || b.textContent));
  assert.deepEqual(await cards(), ['calendar', 'guard', 'lab', 'widgets'], 'then the ones that show best what he can do');
  assert.equal(await p.locator('.hero .weekly').count(), 1);
  assert.equal(await p.locator('.figures').count(), 0, 'and no charts');
  await p.fill('.ask .input', 'sort my downloads');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.querySelector('.ask .input').value);
  await p.getByLabel('Show me first').check();
  await p.fill('.ask .input', 'sort my downloads');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => !document.querySelector('.ask .input').value);
  const sent = asked.filter(([page, name]) => page === 'start' && name === 'run').map(([, , d]) => d);
  assert.deepEqual(sent.map((d) => [d.text || d, !!d.first]), [['sort my downloads', false], ['sort my downloads', true]]);
  assert.deepEqual(p.errors, []);
});

test('a word at the lower edge is gone when a dialog opens, and a title that takes the keyboard gets no box', { skip }, async (t) => {
  const p = await open(t, 'learn');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(() => { const h = document.querySelector('#view h1'); h.focus(); return getComputedStyle(h).outlineStyle; }), 'none');
  await p.hover('#view .k-tool');
  const pin = p.locator('#view .k-tool button[aria-label^="Keep in the list:"]').first();
  const before = await pin.getAttribute('aria-pressed');
  assert.match(before, /^(true|false)$/);
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'), String(before !== 'true'));
  await p.waitForFunction(() => !document.getElementById('toast').hidden);
  await p.click('#strip .customize');
  await p.waitForFunction(() => document.querySelector('.personalize[open]'));
  assert.equal(await p.evaluate(() => document.getElementById('toast').hidden), true);
  assert.deepEqual(p.errors, []);
});

test('the guide goes through the parts of the page that is open, and Esc ends it', { skip }, async (t) => {
  const p = await open(t, 'everyday');
  await p.keyboard.press('F1');
  const card = p.locator('body > .way-card'); // a copy of it fades out for a moment, and nobody reads that
  await card.waitFor();
  assert.match(await card.textContent(), /1 of 2.*Everyday/s);
  await card.getByRole('button', { name: 'Next' }).click();
  assert.match(await card.textContent(), /2 of 2.*Find anything/s);
  await card.getByRole('button', { name: 'Done' }).click();
  await card.waitFor({ state: 'detached' });
  await p.keyboard.press('F1');
  await card.waitFor();
  await p.keyboard.press('Escape');
  await card.waitFor({ state: 'detached' });
  assert.deepEqual(p.errors, []);
});

test('each step of the guide still finds its place on the page as it is now', () => {
  const { sections } = require('../src/main/daily/guide'), dir = path.join(__dirname, '../src/renderer/home');
  const places = eval(`(${/const PLACES = (\{[\s\S]*?\n\});/.exec(fs.readFileSync(path.join(dir, 'wayfinder.js'), 'utf8'))[1]})`);
  for (const [name, steps] of Object.entries(sections)) {
    if (name === 'sidekick') continue; // a part of the page Play now
    const src = fs.readFileSync(path.join(dir, `${name}.js`), 'utf8') + (name === 'dinner' ? fs.readFileSync(path.join(dir, 'dinner-own.js'), 'utf8') : '');
    for (const key of Object.keys(steps)) {
      const marks = places[name]?.[key]?.match(/[a-z]+-[a-z-]+/g) || [];
      for (const c of marks) assert.match(src, new RegExp(`(?<![\\w-])${c}(?![\\w-])`), `${name}, ${key}: nothing is called ${c}`);
      if (!marks.length) assert.match(src, new RegExp(`['"]${key}['"]`), `${name}: no place for “${key}”`);
    }
  }
});

test('every page is called what the list calls it, and says nothing went wrong', { skip }, async (t) => {
  const src = fs.readFileSync(path.join(__dirname, '../src/renderer/home.js'), 'utf8');
  const listed = [...src.matchAll(/^  \{ name: '([\w-]+)', title: '([^']+)'([^\n]*)\}/gm)].filter((m) => !/panel: true|to: '|alone: true/.test(m[3])).map((m) => [m[1], m[2]]).filter(([name]) => name !== 'settings'); // which has a frame of its own
  assert.ok(listed.length > 30);
  const p = await open(t, 'start'), wrong = [];
  for (const [name, title] of listed) {
    if (name === 'start') continue; // it greets them
    await p.evaluate((n) => window.tell('home:go', n), name);
    await p.waitForFunction((n) => document.body.dataset.page === n && document.querySelector('#view h1'), name).catch(() => wrong.push(`${name} did not open`));
    await settle(p);
    const said = await p.evaluate(() => document.querySelector('#view h1, #page h1')?.textContent.trim());
    if (said !== title) wrong.push(`${name}: “${said}” in place of “${title}”`);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(p.errors, []);
});
