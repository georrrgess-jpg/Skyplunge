'use strict';
// The ring with the minutes on the bar, in the real browser: it is there only for a job that was asked about, is readable and
// named in every look, and gives way to nothing else that has to be pressed.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./ui-browser');
const { look, settle, faint, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const SHOTS = process.env.BOB_DOCUMENTS_SHOTS;

let browser, reader;
test.before(async () => { browser = launch(); reader = await browser.page(); });
test.after(() => browser.close());

async function bar(t, width, theme, size = 100) {
  const p = await browser.page(t);
  await p.open('island', width, 420, (ease) => {
    const listeners = {};
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on: (c, fn) => (listeners[c] ||= []).push(fn), send: (c) => { if (c === 'island:ready') window.ready = true; } };
  }, easeOf({ textSize: size, typeface: 'usual', motion: 'less', contrast: theme === 'high' ? 'high' : 'auto' }));
  await p.evaluate(async (look) => {
    tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: look === 'light' ? 'light' : 'dark', sessionSaver: true });
    tell('mode', { typing: false, voice: true, muted: false });
    tell('state', { state: 'acting' });
    await document.fonts.ready;
  }, theme);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const items = [{ id: 'a', title: 'Compare five laptops', state: 'background', kind: 'web', progress: 'Reading page 3' }];
const at = (p, ring) => p.evaluate(([items, ring]) => {
  tell('jobs', { items, ring });
  const box = document.getElementById('left'), r = box.getBoundingClientRect(), bar = document.getElementById('glass').getBoundingClientRect();
  return { hidden: box.hidden, text: box.innerText.trim(), says: box.ariaLabel, far: getComputedStyle(box.querySelector('.far')).strokeDasharray, wide: r.width, inside: r.left >= bar.left - 1 && r.right <= bar.right + 1, clock: document.getElementById('meta').hidden };
}, [items, ring]);

for (const [width, theme, size] of [[620, 'dark', 100], [620, 'light', 100], [400, 'dark', 100], [620, 'high', 200]]) test(`the ring at ${width}, ${theme}, ${size}%`, async (t) => {
  const p = await bar(t, width, theme, size);
  assert.equal((await at(p, null)).hidden, true, 'nobody asked');
  const on = await at(p, { title: 'Compare five laptops', far: 0.4, text: '6 min', n: 2, of: 5, why: 'The last step took longer' });
  assert.deepEqual([on.hidden, on.text, on.clock], [false, '6 min', true]);
  assert.equal(on.says, 'Compare five laptops: 6 min left, 2 of 5 done, The last step took longer');
  assert.match(on.far, /^40/);
  await settle(p);
  assert.ok((await at(p, { title: 'Compare five laptops', far: 0.4, text: '6 min', n: 2, of: 5, why: '' })).inside, 'it is on the bar');
  assert.deepEqual((await nameless(p)).bad, []);
  const seen = await p.evaluate(look);
  assert.deepEqual([seen.small, seen.cut], [[], []]);
  assert.deepEqual(await faint(p, reader, seen.words, 4.5), []);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, `ring-${width}-${theme}-${size}.png`), await p.screenshot());
  const new_ = await at(p, { title: 'Compare five laptops', far: null, text: '', n: 0, of: 0, why: '' });
  assert.deepEqual([new_.text, new_.says], ['?', 'Compare five laptops: I can’t tell yet how long']);
  assert.equal((await at(p, null)).hidden, true, 'over, or another job');
});
