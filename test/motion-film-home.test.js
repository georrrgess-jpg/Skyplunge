// Bob's window in motion, filmed at sixty pictures a second: another page, a chapter, a fold, a list, a job or a result is never
// there from one picture to the next. And what the movements must not cost: a press counts at once, and only on what is really there.
// To see the pictures: node test/motion-film-home.js <folder> [which]
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { launch } = require('./ui-browser'), { film, home, wait, sync } = require('./motion-film-home');

let browser = null, why = '';
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

// "covered" is what an edge runs over on its way, as it should. `but`: what is meant to be so.
const BADGE = { but: /^button$/, kick: 1 };
const CALM = {
  page: {}, 'page-up': {}, 'page-inside': {}, 'page-again': {}, chapter: {}, look: {},
  'settings-find': {}, 'job-picked': {}, 'job-asks': {}, 'job-answered': {}, 'job-step': {}, 'results-open': {}, 'studio-tabs': {}, 'studio-gone': {},
  'finder-open': {}, 'finder-close': {}, 'fold-opens': {}, 'fold-closes': {}, 'fold-both': {}, 'row-gone': {}, 'row-new': {}, 'rows-few': {}, 'row-undone': {},
  sure: {}, 'menu-opens': {}, 'menu-closes': {}, 'toast-next': {}, 'dialog-opens': {}, 'dialog-closes': {},
  // The list at the side and the sheet beside it. While the names come and go the badge of Tasks changes its place, and it is measured with its button.
  settings: { but: /^button$/ }, 'settings-left': BADGE, 'chapter-up': {}, switch: {}, names: BADGE, 'names-close': BADGE, 'names-outside': BADGE, 'names-crew': BADGE, 'settings-and-back': BADGE, 'settings-and-back-late': BADGE,
  'page-back': { but: /./ }, // its words have to be gone at once: see the test of pages that no picture may show
  'job-added': {}, 'job-done': {}, 'job-last': {}, 'job-first': {}, 'job-two': {}, 'result-ready': {}, 'result-removed': {}, 'studio-open': {}, 'studio-back': {},
  'finder-types': {}, 'finder-types-on': {}, toast: {}, 'row-other': {}, 'history-search': {}, 'start-answer-away': {},
  personalize: {}, 'personalize-close': {}, keys: {}, around: {}, 'around-next': {}, 'around-end': {},
  'goals-open': {}, 'goals-back': {}, 'goals-tick': {}, 'goals-steps': {}, 'goals-pause': {}, 'goals-begin': {},
  'carry-in': {}, 'carry-reads': {}, 'carry-ready': {}, 'carry-doubt': {}, 'carry-writes': {}, 'carry-done': {}, 'carry-undone': {}, 'carry-batch': {}, 'carry-stopped': {}, 'carry-trouble': {}, 'carry-away': {},
  'settings-to-history': { but: /^button$/ }, 'names-turned': BADGE, 'names-closing-turned': BADGE, 'two-pages': {}, 'finder-clears': {}, 'finder-math': {}, 'personalize-tab': {}, 'personalize-working': { but: /frame-comet/ }, 'keys-close': {}, 'carry-other': {}, 'carry-again': {}, 'carry-trouble-narrow': {},
  'start-answer': {}, 'start-answer-shut': {}, 'start-ticked': {}, 'start-job': {}, 'start-needs': {}, 'start-task': {}, 'start-lately': {},
};
test('a row that just fits stays one line while it fades out, whatever its width is after the point', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'start');
  const lines = await p.evaluate(async () => {
    const { swap } = await import('./motion.js'), box = document.body.appendChild(document.createElement('div')), out = [];
    box.style.cssText = 'position:fixed;left:20px;top:20px;width:600px;z-index:99';
    for (let i = 0; i < 64; i += 7) { // all that a part of a pixel can be
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-wrap:wrap;width:max-content';
      row.innerHTML = `<b style="width:${100 + i / 64}px">One</b><b style="width:80.3px">Two</b>`;
      box.replaceChildren(row);
      swap(row, () => (row.lastChild.textContent = 'Three'));
      const [one, two] = [...document.querySelectorAll('.parting b')].slice(-2).map((b) => b.getBoundingClientRect().y);
      out.push(one === two);
    }
    box.remove();
    return out;
  });
  assert.deepEqual(lines, lines.map(() => true));
});
for (const [name, { but = /$^/, kick = 0.25 } = {}] of Object.entries(CALM)) test(`the window is calm: ${name}`, async (t) => {
  if (!browser) return t.skip(why);
  const r = await film(browser, t, name), told = (l) => l.filter((x) => x.way !== 'covered' && !but.test(x.name)).slice(0, 8).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`);
  assert.deepEqual(r.errors, []);
  for (const k of ['popIn', 'popOut', 'jumps', 'cuts']) assert.deepEqual(told(r[k]), [], `${name} ${k}`);
  assert.ok(r.kick <= kick, `${name}: in the middle ${r.kick} of the way in one picture`);
});

test('less motion: pages, folds and jobs only fade', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'start', { motion: 'less' });
  const moved = await p.evaluate(async () => {
    const found = [];
    const look = () => found.push(...document.getAnimations().filter((a) => a.effect.target?.closest('#page, #side, .parting') && a.effect.getComputedTiming().endTime < 1e6 && a.effect.getComputedTiming().endTime > 1)
      .filter((a) => a.effect.getKeyframes().some((f) => /px|scale\((?!1\b)/.test(f.transform || '') || f.clipPath || f.height)).map((a) => a.effect.target.outerHTML.slice(0, 80)));
    for (const name of ['crew', 'settings', 'start']) {
      document.querySelector(`#side [data-page=${name}]`).click();
      for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 25)), look();
      if (document.body.classList.contains('sliding')) found.push('sliding');
    }
    return found;
  });
  assert.deepEqual(moved, []);
  assert.deepEqual(p.errors, []);
});

test('a press counts at once, and what leaves cannot be pressed, read out or reached', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'everyday');
  const seen = await p.evaluate(async () => {
    const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); };
    document.querySelector('.k-tool[data-area] > button').click();
    await until(() => document.querySelector('.parting'));
    const layer = document.querySelector('.parting'), under = document.elementsFromPoint(500, 300);
    const out = { page: document.body.dataset.page, inert: layer.inert, silent: layer.getAttribute('aria-hidden'), under: under.some((e) => e.closest('.parting')), focus: !!document.activeElement.closest('.parting') };
    document.querySelector('#side [data-page=start]').click(); // on the way another one
    await until(() => document.body.dataset.page === 'start');
    return { ...out, then: document.body.dataset.page };
  });
  assert.deepEqual(seen, { page: 'paper', inert: true, silent: 'true', under: false, focus: false, then: 'start' });
  await wait(900);
  assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.parting').length, document.querySelector('#view h1')?.closest('#page') !== null, document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 1e6 && a.playState === 'running').length]), [0, true, 0], 'nothing is left behind');
});

test('the words of a page that no picture of the screen may show are gone before that ends', async (t) => {
  const main = path.join(__dirname, '../src/main'), asks = new Set();
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((f) => {
    if (f.isDirectory()) return walk(path.join(dir, f.name));
    if (!f.name.endsWith('.js')) return;
    const js = fs.readFileSync(path.join(dir, f.name), 'utf8');
    for (const [, name] of js.matchAll(/\bpage\(ctx, ?'([\w-]+)'/g)) asks.add(name);
    if (/protect\(win\)/.test(js)) for (const [, name] of js.matchAll(/home\.page\('([\w-]+)'/g)) asks.add(name);
  });
  walk(main);
  assert.ok(asks.size > 15);
  const js = fs.readFileSync(path.join(__dirname, '../src/renderer/home.js'), 'utf8'), own = (name) => new RegExp(`const ${name} = new Set\\(\\[([^\\]]+)\\]`).exec(js)[1];
  const kept = new Set((own('PRIVATE') + own('SHIELDED')).match(/'[\w-]+'/g).map((x) => x.slice(1, -1)));
  assert.deepEqual([...asks].filter((x) => !kept.has(x)), [], 'their words must not fade either');
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'paper');
  const words = await p.evaluate(async () => {
    document.querySelector('#side [data-page=start]').click();
    for (let i = 0; i < 200 && !document.querySelector('.parting .veiled'); i++) await new Promise((r) => setTimeout(r, 5));
    const old = document.querySelector('.parting .veiled');
    return [!!old, old && [...old.querySelectorAll('h1, p, b, input, button')].filter((e) => getComputedStyle(e).visibility !== 'hidden').length];
  });
  assert.deepEqual(words, [true, 0]);
});

const heard = () => { const own = bobApi.invoke; window.asked = []; bobApi.invoke = (ch, r) => (['stop', 'pause', 'yes', 'answer', 'ask'].includes(r?.name) && asked.push([r.name, r.data]), own(ch, r)); };
test('a question that takes the place of other buttons is not answered by a press that was meant for those', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'crew');
  await p.evaluate(heard);
  const press = "const b = [...document.querySelectorAll('.cw-question .btn')].find((x) => x.textContent === 'Yes' && !x.closest('.parting')), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));";
  await p.evaluate(sync(`update(2, [{ ...first[0], state: 'asking' }, first[1], first[2]], { id: 4, job: 'a', question: 'May I sign in to the shop?' }); ${press}`));
  assert.deepEqual(await p.evaluate(() => asked), [], 'nobody can have read it');
  await wait(400);
  await p.evaluate(sync(press));
  await wait(50);
  assert.equal((await p.evaluate(() => asked)).length, 1);
});

test('what needs a yes on the first page is not answered by a press that was meant for what stood there', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t);
  const count = await p.evaluate(async () => {
    const own = bobApi.invoke, asked = [], till = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); return f(); };
    bobApi.invoke = (ch, r) => (r?.page === 'rules' && asked.push(r.name), own(ch, r));
    res['start.view'].needs = [{ id: 'n1', icon: 'rules', title: 'A rule waits for you', sub: '', acts: [{ label: 'Allow', call: ['rules', 'allow'], main: true }] }];
    tell('home:event', { page: 'start', data: {} });
    const allow = () => [...document.querySelectorAll('.needs .btn')].find((b) => b.textContent === 'Allow' && !b.closest('.parting')), press = () => allow().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await till(allow);
    press();
    const early = asked.length;
    await new Promise((r) => setTimeout(r, 300));
    press();
    await till(() => asked.length);
    return [early, asked];
  });
  assert.deepEqual(count, [0, ['allow']]);
});

test('a button that looks as it did before belongs to the job that is shown now', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t, 'crew');
  await p.evaluate(heard);
  await p.evaluate(sync("document.querySelector('[data-id=\"b\"] .cw-pick').click(); [...document.querySelectorAll('.cw-keys button')].find((x) => x.textContent === 'Pause' && !x.closest('.parting')).click()"));
  await wait(60);
  assert.deepEqual((await p.evaluate(() => asked)).map(([name, d]) => [name, d?.id ?? d]), [['pause', 'b']]);
});

test('Escape right after a menu has closed is not taken for that menu', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t);
  const left = await p.evaluate(async () => {
    const ui = await import('/home/kit.js');
    ui.menu(document.querySelector('#seek'), [{ text: 'Rename', run() {} }]);
    await new Promise((r) => setTimeout(r, 250));
    document.querySelector('.menu').hidePopover();
    await new Promise((r) => setTimeout(r, 20));
    return [document.querySelectorAll('.parting .menu').length, [...document.querySelectorAll('[role=menu]')].filter((m) => m.closest('.parting')).length];
  });
  assert.deepEqual(left, [1, 0]);
});
