// What a movement costs the computer, counted and not timed, so that it says the same on a slow PC and on a busy one: how often
// the page is laid out in the call that begins it. Whoever reads a place, writes, and reads the next one lays it all out again for
// each of them. The rule in motion.js is to read everything first. The limits are what it took when this was written, and a little.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser'), { home, wait } = require('./motion-film-home'), { bar, CASES } = require('./motion-film-bar');

let browser = null, why = '';
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

async function counter(p) {
  const cdp = p.context().newCDPSession();
  await cdp.send('Performance.enable');
  const count = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'LayoutCount').value;
  return async (code) => { const a = await count(); await p.evaluate(code); return await count() - a; };
}
/** Goes to a page and waits for it, without a picture in between. */
const to = (name) => `async () => {
  document.querySelector('#side [data-page=${name}]').click();
  while (document.body.dataset.page !== '${name}') await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  document.body.offsetHeight;
}`;

test('another page is laid out a few times, not once for everything that moves', async (t) => {
  if (!browser) return t.skip(why);
  const p = await home(browser, t), cost = await counter(p), took = {};
  for (const [name, page, most] of [['', 'settings'], ['', 'start'], ['to Settings', 'settings', 15], ['and back', 'start', 13], ['to the Workshop', 'crew', 20]]) {
    const n = await cost(to(page));
    if (name) took[name] = [n, most];
    await wait(700);
  }
  t.diagnostic(JSON.stringify(took));
  for (const [name, [n, most]] of Object.entries(took)) assert.ok(n <= most, `${name}: ${n} layouts, at most ${most}`);
  assert.deepEqual(p.errors, []);
});

test('the bar: a step further and one more job are laid out a few times', async (t) => {
  if (!browser) return t.skip(why);
  const took = {};
  for (const [name, most] of [['plan-step', 15], ['job-added', 10]]) {
    for (let i = 0; i < 3; i++) { // the clock of the task may strike in the same moment and have the bar drawn once more: what counts is a time without it
      const p = await bar(browser, t), cost = await counter(p), [before, change] = CASES[name];
      await p.evaluate(`() => { ${before} }`);
      await wait(600);
      took[name] = [Math.min(took[name]?.[0] ?? 99, await cost(`() => { ${change} document.body.offsetHeight; }`)), most];
      assert.deepEqual(p.errors, []);
    }
  }
  t.diagnostic(JSON.stringify(took));
  for (const [name, [n, most]] of Object.entries(took)) assert.ok(n <= most, `${name}: ${n} layouts, at most ${most}`);
});
