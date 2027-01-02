// What happens in Bob's window in a day, for motion-film.js: where one is, what stood there before, and what then happens.
// test/motion-film-home.test.js holds them to limits. To look at them, a sheet of pictures for each:
//   node test/motion-film-home.js <folder> [which] [light]
'use strict';
const path = require('node:path'), fs = require('node:fs');
const { easeOf } = require('../src/main/ease'), { DEFAULTS } = require('../src/main/settings');
const { filmed, shoot } = require('./motion-film');
const example = require('./goals-example'), { stand } = require('./goals-home'), { cards } = require('./carry-over/cards');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function preload({ settings, ease, empty, more }) {
  const heard = {}, now = Date.now();
  window.tell = (n, d) => (heard[n] || []).forEach((f) => f(d));
  window.job = (id, title, state, extras = {}) => ({ id, title, state, kind: 'think', steps: [], after: [], usd: 0, can: { pause: true, tell: true }, ...extras });
  window.snapshot = (revision, jobs, ask = null, past = []) => ({ revision, jobs, ask, past, lanes: 3, going: jobs.length, active: true });
  window.first = [job('a', 'Compare two phones', 'working', { steps: ['Opened three tests', 'Read the prices'], step: 'Writing the table' }), job('b', 'Read the lease', 'working', { steps: ['Opened it'], step: 'Page 4 of 11' }), job('c', 'Letter to the landlord', 'after', { after: ['b'] })];
  window.over = (id, title, line = 'Eleven pages, two traps.', more = {}) => job(id, title, 'done', { over: now, ms: 9000, line, ...more });
  window.update = (...a) => tell('home:event', { page: 'crew', data: snapshot(...a) });
  const task = (id, title, more) => ({ id, title, kind: 'todo', on: true, when: '', next: null, done: null, repeats: '', ...more });
  const view = { pages: ['start', 'tasks', 'crew', 'studio', 'history', 'review', 'web', 'paper', 'finish', 'camera', 'settings', 'privacy', 'coach', 'memory', 'news', 'guard', 'dinner', 'play', 'rules', 'skills', 'spaces', 'connections', ...more], state: 'ready', now: null, hints: [], needs: [], events: [],
    tasks: [task('a', 'Print the blueprints', { next: now + 60000, when: 'In a minute' }), task('b', 'Water the plants'), task('d', 'Call the bank')], jobs: [{ id: 5, text: 'Prepare a reading list', said: 'Three books', at: now - 600000 }],
    ideas: [{ icon: 'clock', text: 'Set a timer for ten minutes' }], spent: { session: 0.03, month: 0.4 }, week: [] };
  const news = { interests: [], sources: [], prices: {}, step: 0, aloud: false, key: true };
  const project = (id, title, kind) => ({ id, title, kind, tool: kind, toolName: 'Program', version: 2, versions: 2, pictured: false, at: now - 3e6, made: now - 3e6, bytes: 1000, score: 8.2, files: [], state: 'done', line: 'Ready.', older: [], request: title, brief: title, findings: [], notes: [] });
  const tool = (key, name) => ({ key, name, kind: 'model', makes: 'things with a shape', says: ['Make a lamp for the desk'], starts: ['Make a lamp for the desk'], here: true, needs: true, asks: true, allowed: true, file: '', missing: '' });
  const res = { 'start.view': view, 'start.due': 3, 'review.view': { current: null, waiting: 0 }, 'history.list': { days: 30, bytes: 2e6, left: [], jobs: [1, 2, 3].map((id) => ({ id, text: ['Rename the photos', 'Prepare a reading list', 'Sort the invoices'][id - 1], said: 'Done.', did: ['Opened the folder'], at: now - id * 7e6 - (id > 2 ? 864e5 : 0) })) }, 'finish.view': {}, 'finish.clear': {}, 'camera.here': 1, 'paper.view': news, 'coach.view': { options: [], days: [], categories: { week: [] } },
    'start.find': [{ name: 'Your files', items: [{ icon: 'page', text: 'Settlement with the insurance', note: 'Documents', go: 'files', find: 'x' }] }], 'studio.view': { made: [project('p1', 'A lamp for the desk', 'model'), project('p2', 'Poster for the fair', 'picture'), project('p3', 'A beat', 'code')], making: [], tools: [tool('blender', 'Blender'), tool('music', 'Music')], failed: null, hasKey: true }, 'studio.one': { ...project('p1', 'A lamp for the desk', 'model'), rounds: [], points: [{ name: 'Shape', score: 8, why: 'Clear' }], findings: [], facts: [['size', 'Forty centimetres']], older: [], pages: 0, usd: 0.1, folder: 'Studio', brief: 'A lamp', request: 'A lamp' }, 'studio.old': { projects: [project('p1', 'A lamp for the desk', 'model'), project('p2', 'Poster for the fair', 'picture')], tools: [], jobs: [], ideas: [], kinds: [] }, 'studio.state': { projects: [project('p1', 'A lamp for the desk', 'model')], tools: [], jobs: [] } };
  res['carry-over.view'] = empty;
  window.res = res; // a case may say what the parts will answer next
  window.bobApi = { ease, send() {}, on: (n, f) => (heard[n] ||= []).push(f),
    async invoke(ch, r) {
      if (ch === 'settings:get') return settings;
      const key = `${r?.page}.${r?.name}`;
      if (key === 'home.start') return { page: 'start', pages: view.pages, state: { state: 'ready' }, now: null };
      if (key === 'home.there') return void (window.ready = true);
      if (key === 'crew.state') return { ok: true, value: structuredClone(snapshot(1, first)) };
      return { ok: true, value: structuredClone(res[key] ?? null) };
    } };
}

const kit = "const ui = await import('/home/kit.js');", async_ = (code) => `async () => { ${kit} ${code} }`, sync = (code) => `() => { ${code} }`;
const nav = (name) => sync(`document.querySelector('#side [data-page=${name}]').click()`), tell = (name) => sync(`tell('home:go', '${name}')`);
const DIALOG = "ui.dialog({ title: 'Delete this list?', text: 'The three things on it go with it.', acts: (c) => ui.acts({ quiet: ui.button('Keep it', c), main: ui.button('Delete', c, 'danger') }) });";
const MENU = "ui.menu(document.querySelector('#seek'), [{ text: 'Rename', run() {} }, { text: 'Copy', run() {} }, null, { text: 'Delete', danger: true, run() {} }]);";
const LIST = "window.draw = (x) => ui.row({ title: x.t, sub: x.s || '', acts: [ui.button('Open', () => {})] }); window.L = document.createElement('div'); L.className = 'card'; const v = document.querySelector('#view').firstChild; v.replaceChildren(ui.head('A list', 'What is on it.'), L, ui.h('p', { class: 'note' }, 'What stands below the list.')); window.X = ['Milk', 'Bread', 'Apples', 'Coffee', 'Rice'].map((t) => ({ t })); ui.list(L, X, (x) => x.t, draw);";
const FOLD = "const v = document.querySelector('#view').firstChild; const f = ui.fold('How it works', ui.card(...['One', 'Two', 'Three'].map((t) => ui.row({ title: t, sub: 'A line about it' })))); f.id = 'myfold'; v.replaceChildren(ui.head('A page', 'With a fold.'), f, ui.group('Below', ui.row({ title: 'What stands below' })));";
const type = (words) => sync(`const i = document.querySelector('#finder input'); i.value = '${words}'; i.dispatchEvent(new Event('input', { bubbles: true }));`);
const chapter = (n) => sync(`[...document.querySelectorAll('#jump a')].filter((e) => !e.hasAttribute('aria-current') && e.checkVisibility())[${n}].click();`);
const fresh = (code) => sync(`${code} tell('home:event', { page: 'start', data: {} })`);
// --- Goals and Carry over: what the real parts say of made-up goals and papers, before and after something has happened ---
const json = JSON.stringify, NOW = Date.now(), { going, draft } = example, click = (q) => sync(`document.querySelector(${json(q)}).click()`);
const goals = (list, how = (s) => s) => { const { api } = how(stand(list, () => {})); return `res['goals.view'] = ${json(api.view())}; res['goals.get'] = ${json(api.get(list[0].id))};`; };
const goal = (g) => [sync(`${goals([g])} tell('home:go', 'goals')`), (next) => sync(`${goals([next])} tell('home:event', { page: 'goals', data: { id: ${json(g.id)} } });`)];
const [seeGoal, goalIs] = goal(going), [seeDraft, draftIs] = goal(draft), ticked = structuredClone(going), step_ = ticked.steps.find((s) => s.title === 'Check your passport');
Object.assign(step_, { state: 'done', at: NOW });
const carry = (stage, more = {}) => ({ stage, trouble: '', names: null, card: null, batch: null, ways: [], waiting: [], kept: true, choose: null, sent: 0, fresh: false, asking: false, paused: false, ...more }), tellC = (v) => sync(`res['carry-over.view'] = ${json(v)}; tell('home:event', { page: 'carry-over', data: ${json(v)} })`);
const { sure: paper, doubt } = cards(), put_ = structuredClone(paper);
Object.assign(put_, { stage: 'done', place: 'row 13' }).rows[0].at = 13;
const papers = (n) => Array.from({ length: 5 }, (_, i) => ({ id: `f${n - 5 + i}`, name: `Invoice ${1043 + n - 5 + i}.pdf`, state: 'in', at: n + i + 3 }));
const batch = (n, more) => carry('batch', { batch: { id: 'b1', undo: true, out: 0, name: 'March', to: 'Expenses', total: 23, more: 0, done: n, running: true, in: n, there: 0, wait: 0, left: 23 - n, ready: 0, stopped: false, why: '', code: '', last: papers(n), waiting: [], failed: [], ...more } });
const READS = carry('reading', { names: { from: 'Harbour Print 1043.pdf', to: 'Expenses' }, step: 'Reading page 3 of 8' }), READY = carry('ready', { card: paper }), WRITES = carry('writing', { card: { ...paper, stage: 'writing' } }), DONE = carry('done', { fresh: true, card: put_ }), EMPTY = carry('empty');
const REPLY = "tell('home:event', { page: 'start', data: { answer: { asked: 'How far is the moon?', text: 'About 384,000 kilometres, a little more than one light second away.' } } });";
const PAST = "[over('p1', 'Read the lease')]";

/** name: [page, before, change, { again, frames }] */
const CASES = {
  page: ['start', '', nav('crew')],
  'page-up': ['history', '', nav('start')],
  'page-inside': ['everyday', '', sync("document.querySelector('.k-tool > button').click()")],
  'page-back': ['everyday', sync("document.querySelector('.k-tool > button').click()"), sync("document.querySelector('#strip button[aria-label^=Back]').click()")],
  'page-again': ['start', '', nav('crew'), { again: [5, nav('history')] }], // another one is chosen on the way
  settings: ['start', '', nav('settings')],
  'settings-left': ['settings', '', nav('start')],
  chapter: ['settings', '', chapter(2)],
  'chapter-up': ['settings', chapter(4), chapter(1)],
  'settings-find': ['settings', '', sync("const i = document.querySelector('#find'); i.value = 'voice'; i.dispatchEvent(new Event('input', { bubbles: true }));")],
  switch: ['settings', chapter(1), sync("[...document.querySelectorAll('#settings .switch')].find((e) => e.checkVisibility()).click()")],
  look: ['start', '', sync("tell('settings', { look: 'light', accent: '#FFB020', hasKey: true })")],
  names: ['settings', '', sync("document.querySelector('#names').click()")],
  'job-added': ['crew', '', sync("update(2, [...first, job('d', 'Find a dentist', 'working', { step: 'Searching' })])")],
  'job-done': ['crew', '', sync(`update(2, [first[0], { ...first[2], state: 'working', step: 'Starting' }], null, ${PAST})`)],
  'job-picked': ['crew', '', sync("document.querySelector('[data-id=\"b\"] .cw-pick').click()")],
  'job-asks': ['crew', '', sync("update(2, [{ ...first[0], state: 'asking' }, first[1], first[2]], { id: 4, job: 'a', question: 'May I sign in to the shop?' })")],
  'job-answered': ['crew', sync("update(2, [{ ...first[0], state: 'asking' }, first[1], first[2]], { id: 4, job: 'a', question: 'May I sign in to the shop?' })"), sync('update(3, first)')],
  'job-step': ['crew', '', sync("update(2, [{ ...first[0], steps: [...first[0].steps, 'Writing the table'], step: 'Checking the sums' }, first[1], first[2]])")],
  'job-last': ['crew', sync('update(2, [first[0]])'), sync("update(3, [], null, [over('a', 'Compare two phones', 'The second one is better.')])")],
  'job-first': ['crew', sync('update(2, [])'), sync('update(3, [first[0]])')],
  'result-ready': ['crew', sync('update(2, [first[0]])'), sync("update(3, [first[0]], null, [over('w', 'Fill in the form', 'It waits for your last click.', { ready: true })])")],
  'result-removed': ['crew', sync(`update(2, [first[0]], null, [over('p1', 'Read the lease'), over('p2', 'Sort the photos', 'Forty-two moved.')]); setTimeout(() => (document.querySelector('.cw-over').open = true), 200)`), sync("update(3, [first[0]], null, [over('p2', 'Sort the photos', 'Forty-two moved.')])")],
  'results-open': ['crew', sync(`update(2, [first[0]], null, [over('p1', 'Read the lease'), over('p2', 'Sort the photos', 'Forty-two moved.')])`), sync("document.querySelector('.cw-over > summary').click()")],
  'studio-open': ['studio', '', sync("document.querySelector('.st-card button').click()")],
  'studio-back': ['studio', sync("document.querySelector('.st-card button').click()"), sync("document.querySelector('#strip button[aria-label^=Back]').click()")],
  'studio-tabs': ['studio', '', sync("[...document.querySelectorAll('.st-sides button')].at(-1).click()")],
  'studio-gone': ['studio', '', sync("tell('home:event', { page: 'studio', data: { made: [] } })")],
  'finder-open': ['start', '', sync("document.querySelector('#seek').click()")],
  'finder-types': ['start', sync("document.querySelector('#seek').click()"), type('sett')],
  'finder-types-on': ['start', `() => { document.querySelector('#seek').click(); (${type('sett')})(); }`, type('settl')],
  'finder-close': ['start', sync("document.querySelector('#seek').click()"), sync("document.querySelector('#finder').dispatchEvent(new Event('cancel', { cancelable: true }))")],
  'fold-opens': ['start', async_(FOLD), sync("document.querySelector('#myfold > summary').click()")],
  'fold-closes': ['start', async_(`${FOLD} f.open = true;`), sync("document.querySelector('#myfold > summary').click()")],
  'fold-both': ['start', async_(FOLD), sync("document.querySelector('#myfold > summary').click()"), { again: [6, sync("document.querySelector('#myfold > summary').click()")] }],
  'dialog-opens': ['start', '', async_(DIALOG)],
  'dialog-closes': ['start', async_(DIALOG), sync("document.querySelector('dialog[open] .acts button').click()")],
  'menu-opens': ['start', '', async_(MENU)],
  'menu-closes': ['start', async_(MENU), sync("document.querySelector('.menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")],
  toast: ['start', '', async_("ui.toast('Copied to the clipboard.')")],
  'toast-next': ['start', async_("ui.toast('Copied to the clipboard.')"), async_("ui.toast('Saved with the others in Documents.')")],
  'row-gone': ['start', async_(LIST), async_("ui.list(L, X.filter((x) => x.t !== 'Bread'), (x) => x.t, draw)")],
  'row-new': ['start', async_(LIST), async_("ui.list(L, [{ t: 'Honey' }, ...X], (x) => x.t, draw)")],
  'row-other': ['start', async_(LIST), async_("ui.list(L, X.map((x) => (x.t === 'Bread' ? { t: 'Bread', s: 'Rye, sliced' } : x)), (x) => x.t, draw)")],
  'rows-few': ['start', async_(LIST), async_("ui.list(L, X.filter((x) => /Rice/.test(x.t)), (x) => x.t, draw)")],
  'row-undone': ['start', async_(LIST), async_("ui.undone(L.children[1], 'Bread is deleted.', () => true)")],
  sure: ['start', async_(`${LIST} L.lastElementChild.querySelector('.acts').append(ui.sure('Delete', 'It goes for good.', 'Delete it', () => {}));`), sync("document.querySelector('.sure .btn').click()")],
  'start-answer': ['start', '', sync("tell('home:event', { page: 'start', data: { answer: { asked: 'How far is the moon?', text: 'About 384,000 kilometres, a little more than one light second away.' } } })")],
  'start-answer-shut': ['start', sync("tell('home:event', { page: 'start', data: { answer: { asked: 'How far is the moon?', text: 'About 384,000 kilometres.' } } })"), sync("document.querySelector('.reply .icon-btn').click()")],
  'start-ticked': ['start', '', sync("res['start.view'].tasks.splice(0, 1); document.querySelector('.day-list .tick').click()")],
  'start-job': ['start', '', sync("tell('home:event', { page: 'home', data: { now: { title: 'Compare two phones', since: Date.now(), plan: { at: 2, steps: ['Look for tests', 'Read the prices', 'Write the table'] }, others: [] } } })")],
  'start-needs': ['start', '', fresh("res['start.view'].needs = [{ id: 'n1', icon: 'rules', title: 'A rule waits for you', sub: 'It has not run yet', acts: [{ label: 'Allow', call: ['rules', 'allow'], main: true }, { label: 'Not now', call: ['rules', 'later'] }] }];")],
  'start-task': ['start', '', fresh("res['start.view'].tasks.splice(1, 0, { id: 'n', title: 'Buy bread', kind: 'todo', on: true, when: 'Today at five', next: Date.now() + 36e5 });")],
  'names-close': ['settings', click('#names'), click('#names')],
  'names-outside': ['settings', click('#names'), sync("document.querySelector('#page').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")],
  'names-crew': ['settings', click('#names'), nav('crew')],
  'settings-and-back': ['start', '', nav('settings'), { again: [4, nav('start')] }],
  'settings-and-back-late': ['start', '', nav('settings'), { again: [8, nav('start')] }],
  personalize: ['start', '', click('.shortcuts.customize')],
  'personalize-close': ['start', click('.shortcuts.customize'), sync("[...document.querySelectorAll('.personalize footer button')].find((b) => b.textContent === 'Cancel').click()")],
  keys: ['start', '', click('.shortcuts.keys')],
  around: ['start', '', click('.shortcuts.around')],
  'around-next': ['start', click('.shortcuts.around'), click('.way-card [data-act=next]')],
  'around-end': ['start', click('.shortcuts.around'), sync("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")],
  'history-search': ['history', '', sync("const i = document.querySelector('#view input[type=search]'); i.value = 'lease'; i.dispatchEvent(new Event('input', { bubbles: true }))")],
  'job-two': ['crew', '', sync("update(2, [first[0], job('d', 'Find a dentist', 'working', { step: 'Searching' }), first[2]], null, [over('b', 'Read the lease')])")],
  'start-answer-away': ['start', '', sync(`${REPLY} tell('home:go', 'history')`)],
  'goals-open': ['start', sync(`${goals([going, draft])} tell('home:go', 'goals')`), sync("[...document.querySelectorAll('#view .gl-card')].find((b) => /Lisbon/.test(b.textContent)).click()")],
  'goals-back': ['start', sync(`${goals([going, draft])} tell('home:go', 'goals'); setTimeout(() => [...document.querySelectorAll('#view .gl-card')].find((b) => /Lisbon/.test(b.textContent)).click(), 500)`), click('[data-k="back"]')],
  'goals-tick': ['start', seeGoal, goalIs(ticked)],
  'goals-steps': ['start', seeGoal, click('[data-k="fold/steps"]')],
  'goals-pause': ['start', seeGoal, goalIs({ ...structuredClone(going), state: 'paused' })],
  'goals-begin': ['start', seeDraft, draftIs({ ...structuredClone(draft), state: 'on', begun: NOW })],
  'carry-in': ['start', '', sync(`res['carry-over.view'] = ${json(EMPTY)}; tell('home:go', 'carry-over')`)],
  'carry-reads': ['carry-over', '', tellC(READS)],
  'carry-ready': ['carry-over', tellC(READS), tellC(READY)],
  'carry-doubt': ['carry-over', tellC(READS), tellC(carry('ready', { card: doubt }))],
  'carry-writes': ['carry-over', tellC(READY), tellC(WRITES)],
  'carry-done': ['carry-over', tellC(WRITES), tellC(DONE)],
  'carry-undone': ['carry-over', tellC(DONE), tellC({ ...DONE, fresh: false })],
  'carry-batch': ['carry-over', tellC(batch(7)), tellC(batch(8))],
  'carry-stopped': ['carry-over', tellC(batch(8)), tellC(batch(8, { running: false, stopped: true }))],
  'carry-trouble': ['carry-over', tellC(READS), tellC(carry('trouble', { trouble: 'I can’t open that file.' }))],
  'carry-away': ['carry-over', tellC(READY), tellC(EMPTY)],
  // Turned round on the way, a second time, and from one thing to another that is not its neighbour
  'settings-to-history': ['settings', '', nav('history')],
  'names-turned': ['settings', '', click('#names'), { again: [5, click('#names')] }],
  'names-closing-turned': ['settings', click('#names'), click('#names'), { again: [5, click('#names')] }],
  'two-pages': ['start', '', nav('crew'), { again: [6, nav('history')] }],
  'finder-clears': ['start', `() => { document.querySelector('#seek').click(); (${type('sett')})(); }`, type('')],
  'finder-math': ['start', click('#seek'), type('= 4*12')],
  'personalize-tab': ['start', click('.shortcuts.customize'), sync("[...document.querySelectorAll('.personalize .style-nav button')][1].click()")],
  'personalize-working': ['start', click('.shortcuts.customize'), sync("[...document.querySelectorAll('.personalize .style-nav button')][2].click()"), { width: 900 }], // the preview has another height there
  'keys-close': ['start', click('.shortcuts.keys'), sync("document.querySelector('dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))")],
  'carry-other': ['carry-over', tellC(carry('ready', { card: doubt })), tellC(READY)], // a table takes the place of another: its rows keep their columns while they go
  'carry-trouble-narrow': ['carry-over', tellC(READY), tellC(carry('trouble', { trouble: 'I can’t open that file.' })), { width: 900 }], // the table lays out its rows in another way
  'carry-again': ['carry-over', tellC(DONE), tellC(READS)],
  'start-lately': ['start', '', fresh("res['start.view'].jobs.unshift({ id: 9, text: 'Rename the photos', said: 'Forty photos', at: Date.now() });")],
};

/** Until nothing moves and nothing is still being fetched, however busy the computer is. */
async function settled(p, least = 400) {
  await wait(least);
  for (let calm = 0, i = 0; calm < 3 && i < 80; i++, await wait(60)) {
    const busy = await p.evaluate(() => !!document.querySelector('.parting, .bones') || document.getAnimations().some((a) => { const t = a.effect.getComputedTiming(); return a.playState === 'running' && t.iterations < 99 && t.endTime < 1500; }));
    calm = busy ? 0 : calm + 1;
  }
}
/** Bob's window on one of its pages. */
async function home(browser, t, at = 'start', { motion = 'auto', look = 'dark', width = 1160, height = 780, more = [] } = {}) {
  const settings = { ...DEFAULTS, hasKey: true, onboarded: true, motion, accent: '#FFB020', look };
  const p = await filmed(browser, t, 'home', width, height, preload, { settings, ease: easeOf({ motion }, {}, { zoomed: true }), empty: EMPTY, more });
  await p.evaluate(() => { window.film.grounds = true; return document.fonts.ready.then(() => 1); });
  await settled(p);
  if (at !== 'start') {
    await p.evaluate(tell(at));
    for (let i = 0; i < 60 && !await p.evaluate((n) => document.body.dataset.page === n, at); i++) await wait(100);
    await settled(p, 500);
  }
  return p;
}
async function film(browser, t, what, o = {}) {
  const [at, before, change, more = {}] = Array.isArray(what) ? what : CASES[what], p = await home(browser, t, at, { ...more, ...o, more: ['goals', 'carry-over'].filter((x) => `${at} ${before} ${change}`.includes(x)) });
  if (before) await p.evaluate(before), await settled(p, 800);
  return { ...await shoot(p, change, { ignore: 'main#page, .wash, .rays, .orbit, .stars svg, canvas', clip: { x: 0, y: 0, width: o.width || more.width || 1160, height: o.height || 780, scale: 0.5 }, ...more, ...o }), errors: p.errors };
}
module.exports = { CASES, film, home, wait, sync, async_ };

if (require.main === module) (async () => {
  const [, , to, which, look = 'dark'] = process.argv, all = { popIn: 0, popOut: 0, jumps: 0, cuts: 0 };
  if (!to) return console.log('node test/motion-film-home.js <folder> [which] [light]');
  fs.mkdirSync(to, { recursive: true });
  const browser = require('./ui-browser').launch();
  let rough = 0, n = 0;
  const bare = { ...all }; // without what an edge runs over on its way
  try {
    for (const name of Object.keys(CASES).filter((k) => !which || new RegExp(which).test(k))) {
      try {
        const { errors, ...r } = await film(browser, null, name, { look, sheet: path.join(path.resolve(to), `${name}.png`) });
        for (const k of Object.keys(all)) (all[k] += r[k].length), (bare[k] += r[k].filter((x) => x.way !== 'covered').length);
        n++, (rough += Object.keys(all).some((k) => r[k].length));
        console.log(name.padEnd(18), `${r.ms} ms, kick ${r.kick} (most ${r.most}: ${r.quickest})`, ...Object.keys(all).filter((k) => r[k].length).map((k) => `\n   ${k} ${r[k].length}: ${r[k].slice(0, 6).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`).join(' | ')}`), errors.length ? `\n   ${errors[0]}` : '');
      } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 300)); }
    }
    console.log(`rough ${rough} of ${n}`, JSON.stringify(all), 'not counting what is only covered', JSON.stringify(bare));
  } finally { await browser.close(); }
})();
