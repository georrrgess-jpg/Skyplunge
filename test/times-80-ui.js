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
  assert.deepEqual([on.hidden, on.text.split('\n')[0].replace(/ *The last.*/, ''), on.clock], [false, '6 min', true]);
  assert.equal(on.says, 'Compare five laptops: 6 min left, 2 of 5 done, The last step took longer');
  assert.match(on.far, /^40/);
  await settle(p);
  const why = await p.evaluate(() => { const w = document.getElementById('leftWhy'), r = w.getBoundingClientRect(); return { shown: r.width > 0, on: r.right <= document.getElementById('glass').getBoundingClientRect().right }; });
  assert.deepEqual([why.shown || width < 430, why.on], [true, true], 'more time comes with its reason');
  assert.deepEqual((await p.evaluate(look)).cut, []);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, `ring-why-${width}-${theme}-${size}.png`), await p.screenshot());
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

const KINDS = [{ key: 'web|', name: 'Jobs in my browser', n: 12, ms: 200000, cents: 4.2 }, { key: 'office|excel', name: 'Excel', n: 5, ms: 62000, cents: null }, { key: 'files|', name: 'Jobs with files', n: 8, ms: 20000, cents: 0.4 }];
const RING = { title: 'Compare five laptops', far: 0.4, text: '6 min', n: 2, of: 5, why: 'The last step took longer' };
for (const [width, theme] of [[1180, 'dark'], [900, 'light'], [460, 'dark']]) test(`the Workshop at ${width}, ${theme}: the line only when asked, the list only when opened`, async (t) => {
  const p = await browser.page(t);
  await p.open('home', width, 900, ([ease, theme, kinds]) => {
    const heard = {}, job = { id: 'a', title: 'Compare five laptops', kind: 'think', state: 'working', steps: [], after: [], usd: 0, can: { tell: true, pause: true } };
    window.state = { jobs: [job], past: [], lanes: 2, going: 1, active: true };
    window.emit = (channel, value) => (heard[channel] || []).forEach((fn) => fn(value));
    window.calls = [];
    window.bobApi = {
      ease, on: (channel, fn) => (heard[channel] ||= []).push(fn), send() {},
      async invoke(channel, { page, name } = {}) {
        if (channel === 'settings:get') return { look: theme, motion: 'less', accent: '#FFB020' };
        if (page === 'home' && name === 'start') return { page: 'crew', pages: ['crew'], state: { state: 'ready' } };
        if (page === 'home' && name === 'there') window.ready = true;
        if (page === 'crew') calls.push(name);
        return { ok: true, value: page !== 'crew' ? undefined : name === 'state' ? structuredClone(state) : name === 'times' ? kinds : name === 'timesForget' ? [] : undefined };
      },
    };
  }, [easeOf({ motion: 'less' }), theme, KINDS]);
  t.after(() => assert.deepEqual(p.errors, []));
  await settle(p);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.cw-left').hidden, document.querySelector('.cw-pace').innerText, calls.includes('times')]), [true, '', false]);
  await p.evaluate((ring) => emit('home:event', { page: 'crew', data: { ...state, ring } }), RING);
  assert.equal(await p.evaluate(() => document.querySelector('.cw-left').innerText.replace(/\s+/g, ' ').trim()), '6 min left Compare five laptops · 2 of 5 done · The last step took longer');
  await p.evaluate(() => [...document.querySelectorAll('.k-fold > summary')].find((s) => /How long my jobs take/.test(s.innerText)).click());
  await settle(p);
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.cw-pace li')].map((l) => l.innerText.replace(/\s+/g, ' ').trim())), ['Jobs in my browser 3 min 12 jobs, about 4 cents each', 'Excel 1 min 5 jobs', 'Jobs with files 20 s 8 jobs, under a cent each']);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual((await nameless(p)).bad, []);
  const seen = await p.evaluate(look);
  assert.deepEqual([seen.small, seen.cut], [[], []]);
  assert.deepEqual(await faint(p, reader, seen.words, 4.5), []);
  if (SHOTS) {
    fs.writeFileSync(path.join(SHOTS, `workshop-${width}-${theme}.png`), await p.screenshot());
    await p.evaluate(() => document.querySelector('.cw-pace').scrollIntoView({ block: 'center' }));
    await settle(p);
    fs.writeFileSync(path.join(SHOTS, `workshop-${width}-${theme}-list.png`), await p.screenshot());
  }
  await p.evaluate(() => emit('home:event', { page: 'crew', data: { ...state, ring: null } }));
  assert.equal(await p.evaluate(() => document.querySelector('.cw-left').hidden), true);
});
