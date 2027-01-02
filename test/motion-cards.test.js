// Bob's small windows in motion: the task list, and what stands on this list below. They are filmed at sixty pictures a
// second, and nothing in them pops up, vanishes, jumps, or is other words from one picture to the next.
// To see the pictures: node test/motion-film-cards.js <folder> [which]
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser'), { CASES, film, stand, wait } = require('./motion-film-cards');

let browser = null, why = '';
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

const CALM = /^(?:tasks|widget|teach|video|guide|draw|board|tip|offer|answer|question|all|study|welcome)(?:-|$)/;
const GOES_ON = /-(?:delete|clear|job-.*|rings)$|^guide-(?:first|next)$|^answer-(?:comes|second)$|^all-step$/; // a clock or the time to undo runs on in it, the pointer or Bob walks there, or he smiles before his glass opens
const SPRINGS = /^(?:answer|question|all)-/; // what hangs from the bar swings a little before it is still
const PASSES = /-(?:job-ends|look|look-ends)$|^tasks-(?:tick-last|edit-ends|edit-next|clear)$|^answer-shut$/; // a card goes over the others to its new place, the edge of a closing one runs over its keys, a sheet is uncovered row by row, and what leaves is cut off by what closes up, so that no words are read through others
const KNOWN = { 'board-ready': /^img/, 'board-shelf': /icon-btn/, 'board-tells': /^svg.untitled/, 'offer-other': /“3”/, 'answer-hangs': /^svg.dk-lines/, 'all-step': /rv-node/, 'study-right': /Why|^svg/, 'study-missed': /Why|^svg/, 'study-next': /^h2/, 'welcome-last': /^button.btn.main/, 'study-hint': /button|^(?:span|kbd)/, 'study-exam': /^button/ }; // the picture lies under the waiting, which fades over it; the light in a button that is on comes up in it; the paper of the next scene is another one, and what was drawn on it stays where it was; another card means that the window itself goes elsewhere
const names = Object.keys(CASES).filter((n) => CALM.test(n) && new RegExp(process.env.ONLY || '').test(n));
for (const name of names) test(`calm: ${name}`, async (t) => {
  if (!browser) return t.skip(why);
  const last = Math.max(0, ...[CASES[name][3]?.again || []].flat(2).filter(Number.isFinite)) * 16.7; // when something else happens on the way
  const ms = (/tick/.test(name) ? 860 : SPRINGS.test(name) ? 640 : 440) + last, r = await film(browser, t, name, { frames: Math.round(ms / 16.7) + 6 }), told = (l) => l.slice(0, 4).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`);
  assert.deepEqual(r.errors, []);
  if (PASSES.test(name)) for (const k of ['popIn', 'popOut']) r[k] = r[k].filter((x) => x.way !== 'covered');
  if (KNOWN[name]) for (const k of ['popIn', 'popOut', 'jumps']) r[k] = r[k].filter((x) => !KNOWN[name].test(x.name));
  for (const k of ['popIn', 'popOut', 'jumps', 'cuts', 'spill']) assert.deepEqual(told(r[k]), [], `${name} ${k}`);
  assert.ok(r.kick <= 0.25, `${name}: ${r.kick} of the way in one picture (${r.quickest})`);
  if (!GOES_ON.test(name)) assert.ok(r.ms <= ms, `${name}: ${r.ms} ms`);
});

test('the key on a task Bob is working at says its word, and that on one that waits only has its sign', async (t) => {
  if (!browser) return t.skip(why);
  const p = await stand(browser, t, 'tasks'), key = () => p.evaluate(() => { const b = document.querySelector('[data-id="j"] .act'); return [b.textContent, b.title, b.getAttribute('aria-label')]; });
  await p.evaluate(`() => { ${CASES['tasks-job-step'][1]} }`);
  assert.deepEqual(await key(), ['Stop', 'Stop', 'Stop: Collect the prices']);
  await p.evaluate(`() => { ${CASES['tasks-job-step'][1].replace('"state":"running"', '"state":"waiting"')} }`);
  assert.deepEqual(await key(), ['', 'Not now', 'Not now: Collect the prices']);
});

test('an answer that is opened in full stands on its card like before, without a box around the words', async (t) => {
  if (!browser) return t.skip(why);
  const p = await stand(browser, t, 'island'), ground = () => p.evaluate(() => { const c = getComputedStyle(document.querySelector('.dk-text')); return [c.backgroundImage, c.backgroundColor, c.boxShadow, c.borderRadius]; });
  await p.evaluate(`() => { ${CASES['answer-more'][1]} }`), await wait(900);
  const before = await ground();
  await p.evaluate(`() => { ${CASES['answer-more'][2]} }`), await wait(600);
  assert.ok(await p.evaluate(() => !!document.querySelector('.dk-text.whole')));
  assert.deepEqual(await ground(), before);
});

for (const name of names) test(`less motion only fades, and shortly: ${name}`, async (t) => {
  if (!browser) return t.skip(why);
  const [page, before, change] = CASES[name], p = await stand(browser, t, page, { motion: 'less' });
  if (before) await p.evaluate(`() => { ${before} }`), await wait(600);
  const seen = await p.evaluate(`() => {
    window.film.freeze();
    ${change}
    return document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime > 1 && a.effect.getComputedTiming().endTime < 4000).map((a) => ({
      on: a.effect.target.outerHTML.slice(0, 60) + (a.effect.pseudoElement || ''), what: a.transitionProperty || a.animationName || '', ends: a.effect.getComputedTiming().endTime,
      moves: ['transform', 'translate', 'scale', 'rotate', 'clipPath', 'width', 'height', 'top', 'left'].filter((k) => new Set(a.effect.getKeyframes().filter((f) => k in f).map((f) => f[k])).size > 1),
    })).filter((a) => a.moves.length || a.ends > 200);
  }`);
  assert.deepEqual(seen, []);
  assert.deepEqual(p.errors, []);
});

for (const page of ['island', 'deck-view']) test(`a press meant for what stood there says neither yes nor no to a question that has just come: ${page}`, async (t) => {
  if (!browser) return t.skip(why);
  const p = await stand(browser, t, page), name = page === 'island' ? 'question-comes' : 'all-question', [, before, change] = CASES[name];
  await p.evaluate(`() => { ${before} }`), await wait(900);
  const press = "const b = [...document.querySelectorAll('[data-what=yes]')].find((x) => !x.closest('.parting')); b?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));";
  const said = () => p.evaluate("() => window.sent.filter(([c]) => c === 'deck:answer').length");
  assert.equal(await p.evaluate(`() => { ${change} ${press} return !!b; }`), true, 'there is a yes');
  assert.equal(await said(), 0, 'nobody has read it yet');
  await wait(320);
  await p.evaluate(`() => { ${press} }`);
  assert.equal(await said(), 1, 'and a moment later it counts');
});
