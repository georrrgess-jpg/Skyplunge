'use strict';
// Bob's window in Chromium with a page "Goals" that has something real behind it: the store, the changes and the view of
// src/main/goals, in memory, and pretend answers for what only the whole Bob can do (planning, jobs, files). For the tests of the
// page, and to look at it by hand.
require('./own-home');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { faint, look, nameless, playwright, settle } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const example = require('./goals-example');
const { Goals } = require('../src/main/goals/store');
const { apply } = require('../src/main/goals/change');
const { summary, whole, line } = require('../src/main/goals/view');

const tool = playwright(), ROOT = path.join(__dirname, '..');

/** The handlers of the page, as parts/goals.js has them. @param goals what is there at first  @param tell (what) => to the page */
function stand(goals, tell, { now = example.NOW, doing = { lisbonab: ['s4'] }, jobs = {} } = {}) {
  let at = now;
  const lie = (g) => ({ rows: [], partial: false, hours: { start: 9, end: 17 }, load: {}, now: at, tools: null, id: g.id });
  const state = { planning: [], offline: false, awake: true, key: true, kept: true, left: null, moved: null, partial: false, cut: [], jobs, doing, sent: [], pictures: true, fail: '', hidden: false };
  let saved = structuredClone(goals);
  const db = { read: () => ({ goals: saved }), put: (v) => { saved = structuredClone(v.goals); }, list: () => [], drop() {}, wipe() {}, clear: () => { saved = []; } };
  const store = new Goals({ db, unsaid: () => !!state.unsaid, now: () => ++at, changed: (id) => tell({ id }) });
  const runs = (id) => state.doing[id] || [];
  const the = (id) => { const g = store.get(id); if (!g) throw Error('This goal is gone.'); return g; };
  const note = (name) => (data) => { state.sent.push([name, data]); if (state.fail) throw Error(state.fail); return data; };
  const change = (id, ops) => { const { goal, did } = apply(the(id), ops, lie(the(id))); store.put(goal, { note: ops[0].op, undo: true }); return did; };
  const say = (id, patch) => store.put({ ...the(id), ...patch }, { undo: false });
  const api = {
    view: () => ({ goals: store.list().map((g) => ({ ...summary(g, now, { doing: runs(g.id) }), ...line(g, now), ...(state.hidden && { private: true }) })), planning: state.planning, kept: state.kept, key: state.key, awake: state.awake, offline: state.offline }),
    get: (id) => { const g = store.get(id); return g ? { ...whole(g, { now, doing: runs(g.id).filter((s) => ['open', 'going'].includes(g.steps.find((x) => x.id === s)?.state)), left: state.left, moved: state.moved, back: store.can(g.id) }), partial: state.partial, cut: state.cut, now: state.jobs, ...(state.hidden && { private: true }) } : null; },
    start: ({ wish, id }) => { note('start')({ wish, id }); state.planning = [{ id: id || 'planned1', title: '', wish, due: null, question: '', trouble: '' }]; tell({ id: 'planned1' }); return { id: id || 'planned1' }; },
    begin: (id) => (note('begin')(id), say(id, { state: 'on', begun: at }), true),
    later: (id) => note('later')(id),
    pause: (id) => (note('pause')(id), say(id, { state: 'paused' }), true),
    go: (id) => (note('go')(id), say(id, { state: 'on' }), true),
    drop: (id) => { note('drop')(id); if (state.planning.some((p) => p.id === id)) { state.planning = []; tell({ id }); return true; } return store.drop(id); },
    undo: (id) => (note('undo')(id), !!store.back(id)),
    alter: ({ id, ops }) => (note('alter')({ id, ops }), change(id, ops)),
    try: ({ id, ops }) => apply(the(id), ops, lie(the(id))).did,
    answers: ({ id, list }) => (note('answers')({ id, list }), change(id, list.map((x) => ({ op: 'answer', ...x })))),
    say: ({ id, text }) => { note('say')({ id, text }); return { said: 'The rest stays.', did: { set: [] } }; },
    press: note('press'), withMe: note('withMe'), open: note('open'), redo: ({ id }) => { note('redo')({ id }); return change(id, the(id).steps.filter((s) => s.state === 'stale').map((s) => ({ op: 'again', step: s.id }))); },
    paper: (d) => (note('paper')(d), 'Compare flights.docx'), calendar: (d) => (note('calendar')(d), 3),
    picture: (d) => (state.pictures ? state.art || '' : ''),
  };
  return { api, store, state, tell };
}

async function open(t, { goals = [example.going], part = null, width = 1180, height = 860, theme = 'dark', settings = {}, state: more = {}, api: own = {}, reduced = false, colours = null } = {}) {
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference', ...(colours && { forcedColors: colours }) }), errors = [], calls = [];
  p.setDefaultTimeout(15000);
  await p.clock.setFixedTime(example.NOW);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  const s = stand(goals, (data) => p.evaluate((d) => window.tell?.(d), { page: 'goals', data }).catch(() => {}));
  Object.assign(s.state, more);
  Object.assign(s.api, own);
  if (goals.some((g) => g.steps.some((x) => x.out?.files?.length))) s.state.art = await art(browser);
  await p.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://bob.invalid' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(url.pathname)) { errors.push('Asked for ' + url.origin); return route.abort(); }
    const f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await p.exposeFunction('askBob', async (req) => {
    if (req.page === 'home') return req.name === 'start' ? { page: part ? `goals#${part}` : 'goals', pages: ['start', 'settings', 'goals', 'calendar', 'trips', 'aides'], state: { state: 'ready' } } : {};
    if (req.page !== 'goals') return { ok: true };
    calls.push(req);
    try {
      if (!Object.hasOwn(s.api, req.name)) throw Error('Unknown action ' + req.name);
      return { ok: true, value: structuredClone(await s.api[req.name](req.data)) };
    } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript(({ settings, ease }) => {
    const heard = {};
    window.tell = (d) => (heard['home:event'] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send() {}, paths: () => [],
      async invoke(name, req) {
        if (name === 'settings:get') return settings;
        if (name !== 'home:call') throw Error('Unexpected ' + name);
        if (req.page === 'home' && req.name === 'there') window.ready = true;
        return window.askBob(req);
      } };
  }, { settings: { ...require('../src/main/settings').DEFAULTS, look: theme, shortcutsWork: true, ...settings }, ease: easeOf(settings) });
  await p.goto('https://bob.invalid/home.html');
  await p.waitForFunction(() => window.ready).catch(() => { throw Error('The window did not open. ' + errors.join(' | ')); });
  await p.waitForSelector('.gl > *').catch(() => { throw Error('The page did not come. ' + errors.join(' | ')); });
  return { p, errors, calls, ...s, k: (key) => p.locator(`[data-k="${key}"]:not(.parting *)`), press: (name, o) => p.getByRole('button', { name, ...o }).first().click(),
    sent: (name) => s.state.sent.filter(([n]) => n === name).map(([, d]) => d),
    fine: () => assert.deepEqual(errors, []),
    shot: async (file, { full = false } = {}) => {
      await p.evaluate(() => document.fonts.ready);
      await settle(p);
      if (full) await p.setViewportSize({ width, height: Math.min(6000, Math.max(height, await p.evaluate(() => document.getElementById('page').scrollHeight + 80))) }), await p.waitForTimeout(120);
      await p.screenshot({ path: file });
      if (full) await p.setViewportSize({ width, height });
    } };
}
/** The little window with the tasks. @param items as `view()` of parts/tasks.js gives them */
async function taskList(t, items, { theme = 'dark' } = {}) {
  const browser = await tool.chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 400, height: 620 } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.stack || e.message));
  await p.clock.setFixedTime(example.NOW);
  await p.route('**/*', (route) => {
    const url = new URL(route.request().url()), f = path.join(ROOT, url.pathname.startsWith('/assets/') ? '' : 'src/renderer', url.pathname);
    return url.origin === 'https://bob.invalid' && fs.existsSync(f) ? route.fulfill({ path: f }) : route.abort();
  });
  await p.addInitScript((ease) => {
    const heard = {};
    window.sent = [];
    window.tell = (n, d) => (heard[n] || []).forEach((fn) => fn(d));
    window.bobApi = { ease, on: (n, fn) => (heard[n] ||= []).push(fn), send: (n, d) => window.sent.push([n, d]), invoke: async () => null };
  }, easeOf({ ...require('../src/main/settings').DEFAULTS }));
  await p.goto('https://bob.invalid/tasks.html');
  await p.evaluate(([look, items]) => {
    window.tell('settings', { look, accent: '#FFB020' });
    window.tell('tasks:list', { items, h12: true, pinned: true, autostart: false });
    window.tell('tasks:show', { ids: [], pinned: true, keyboard: false });
  }, [theme, items]);
  await p.waitForSelector('.card');
  return { p, errors };
}
/** A picture as a job may have made it: lemons on paper. */
async function art(browser) {
  const p = await browser.newPage({ viewport: { width: 360, height: 480 } });
  const lemon = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse rx="44" ry="31" fill="#f5c63c"/><ellipse cx="-10" cy="-9" rx="22" ry="11" fill="#fbe08a"/><path d="M42 -6l16 6-16 7z" fill="#e2ae22"/><path d="M-30-24c-20-24-40-20-52-14 10 20 30 26 52 14z" fill="#4f8a4c"/></g>`;
  await p.setContent(`<body style="margin:0"><svg width="360" height="480" viewBox="0 0 360 480" style="background:#fbf5e4">${[[60, 60, 20], [300, 70, -30], [180, 30, 5], [40, 250, 80], [325, 260, -80], [70, 430, -20], [290, 430, 30], [180, 455, 0]].map((l) => lemon(...l)).join('')}<text x="180" y="215" text-anchor="middle" font-family="serif" font-size="40" fill="#3b4a34">Come to</text><text x="180" y="262" text-anchor="middle" font-family="serif" font-size="40" fill="#3b4a34">dinner</text><text x="180" y="305" text-anchor="middle" font-family="serif" font-size="18" fill="#7a7a5c">Sunday, 14 February</text></svg>`);
  const png = await p.screenshot();
  await p.close();
  return `data:image/png;base64,${png.toString('base64')}`;
}
/** What holds for every state and every size: names, sizes, nothing cut off or wider than its place, readable writing. */
async function clean(r, name, { least = 4.5 } = {}) {
  const { p } = r;
  await p.evaluate(() => document.fonts.ready);
  await settle(p);
  r.fine();
  assert.deepEqual((await nameless(p)).bad, [], name + ': without a name');
  assert.doesNotMatch(await p.locator('#page').innerText(), /\b(?:undefined|null|NaN|\[object)\b/, name);
  const height = await p.evaluate(() => document.getElementById('page').scrollHeight), step = await p.evaluate(() => document.getElementById('page').clientHeight - 60);
  r.reader ||= await p.context().browser().newPage();
  for (let y = 0; y < height; y += step) { // from top to bottom, as only what is seen can be judged
    await p.evaluate((y) => (document.getElementById('page').scrollTop = y), y);
    const seen = await p.evaluate(look);
    assert.ok(seen.wide <= 1, `${name}: ${seen.wide} px wider than the window`);
    assert.deepEqual([seen.cut, seen.small], [[], []], name + ': cut off, or too small to press');
    // In the folded side bar his name is there for a screen reader only, one pixel wide: what is judged behind it is the page.
    const folded = await p.evaluate(() => [...document.querySelectorAll('b')].some((b) => b.textContent === 'Bob' && b.offsetWidth === 1)), words = seen.words.filter((w) => !(folded && w.text === 'Bob' && w.x < 48));
    assert.deepEqual(await faint(p, r.reader, words, least), [], name + ': hard to read');
  }
  await p.evaluate(() => (document.getElementById('page').scrollTop = 0));
}
module.exports = { open, taskList, clean, stand, example, tool, skip: tool ? false : 'Playwright is not installed' };
