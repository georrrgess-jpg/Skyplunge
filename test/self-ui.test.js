// What one sees of it when Bob has changed himself: the card on his bar, and the line above the settings with the way back.
// In a Chromium without a network; only the renderer runs, and what the main process would say is made up here.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { launch } = require('./ui-browser');
const { look, settle, faint, nameless } = require('./access-checks');
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');

let browser = null, reader = null, why = '';
// Only a PC without any browser leaves these out. One that is there but does not come up is a fault, and is told as one.
test.before(() => {
  try { browser = launch(); } catch (e) { why = e.message; }
});
test.after(() => browser?.close());

const UNDO = [{ label: 'Undo', send: 'island:self', data: { undo: 'a' } }];
const THREE = { type: 'changed', more: 2, rows: [{ k: 'accent', name: 'My colours', was: 'Sunrise', now: 'Lagoon', from: '#FFB020', to: '#5FD9A0' }, { k: 'textSize', name: 'Size of my text', was: 'As Windows', now: '115%' }, { k: 'browser', name: 'Open links and searches in', was: 'The one Windows uses', now: 'Microsoft Edge' }] };
const SHOWN = { type: 'changed', look: 'Evening', colours: ['#FFB020', '#FF6A4D', '#B79CFF'], rows: [], more: 0, ms: 120000 };

async function bar(t, { size = 100, theme = 'dark', motion = 'less', still = false } = {}) {
  if (!browser) return t.skip(why);
  const p = await browser.page(t), ease = easeOf({ textSize: size, typeface: 'usual', motion, contrast: theme === 'high' ? 'high' : 'auto' });
  // Their own Windows may have its animations off, as every Windows Server has: what is seen here is not to hang on that.
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' }] });
  await p.open('island', 620, 620, (ease) => {
    const listeners = {}, wait = window.setTimeout;
    window.waits = [];
    window.setTimeout = (fn, ms, ...more) => (waits.push(ms), wait(fn, ms, ...more));
    window.actions = [];
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    window.bobApi = { ease, on: (channel, fn) => (listeners[channel] ||= []).push(fn), send: (channel, data) => (channel === 'island:ready' ? (window.ready = true) : actions.push([channel, data])) };
  }, ease);
  await p.evaluate(async (theme) => {
    tell('settings', { accent: '#FFB020', shortcut: 'Control+Shift+Space', look: theme === 'light' ? 'light' : 'dark' });
    tell('mode', { typing: false, voice: true, muted: false });
    tell('state', { state: 'ready' });
    await document.fonts.ready;
  }, theme);
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
async function readable(p) {
  await settle(p);
  assert.deepEqual((await nameless(p)).bad, []);
  const seen = await p.evaluate(look);
  assert.deepEqual([seen.small, seen.cut], [[], []]);
  assert.deepEqual(await faint(p, reader ||= await browser.page(), seen.words, 4.5), []);
}

for (const [size, theme] of [[100, 'dark'], [100, 'light'], [200, 'dark']]) {
  test(`the card: from what to what, all of it to be read (${size} %, ${theme})`, async (t) => {
    const p = await bar(t, { size, theme });
    if (!p) return;
    await p.evaluate(([card, acts]) => tell('caption', { kind: 'done', text: 'Done: green colours and text at 115 percent.', card, acts }), [THREE, UNDO]);
    const seen = await p.evaluate(() => [...document.querySelectorAll('.changed .row')].map((r) => [...r.querySelectorAll('.name, .was, .now')].map((x) => x.textContent)));
    assert.deepEqual(seen, THREE.rows.map((r) => [r.name, r.was, r.now]));
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.changed .dot')].map((d) => d.style.background)), ['rgb(255, 176, 32)', 'rgb(95, 217, 160)']);
    assert.equal(await p.evaluate(() => document.querySelector('.changed > small').textContent), 'and 2 more');
    await readable(p);
    await p.evaluate(() => [...document.querySelectorAll('#acts button')].find((b) => b.textContent === 'Undo').click());
    assert.deepEqual(await p.evaluate(() => actions.filter(([c]) => c === 'island:self')), [['island:self', { undo: 'a' }]]);
  });
}

test('a look that is only shown: its colours, its name, and the time it has, for as long as it is on', async (t) => {
  const p = await bar(t, { motion: 'auto' });
  if (!p) return;
  const acts = ['Keep', 'Back', 'Another'].map((label) => ({ label, send: 'island:self', data: {} }));
  await p.evaluate(([card, acts]) => ((waits.length = 0), tell('caption', { kind: 'done', text: 'Dark and warm. Shall I keep it?', card, acts })), [SHOWN, acts]);
  assert.deepEqual(await p.evaluate(() => [document.querySelector('.trying b').textContent, document.querySelectorAll('.trying .dot').length, getComputedStyle(document.querySelector('.trying .left')).animationDuration]), ['Evening', 3, '120s']);
  assert.ok(await p.evaluate(() => waits.includes(120000)), 'or the buttons would be gone while the look is still on');
  await readable(p);
  const still = await bar(t);
  await still.evaluate((card) => tell('caption', { kind: 'done', text: 'Dark and warm. Shall I keep it?', card, acts: [] }), SHOWN);
  assert.equal(await still.evaluate(() => getComputedStyle(document.querySelector('.trying .left')).display), 'none', 'no line runs for who wants no movement');
  const windows = await bar(t, { motion: 'auto', still: true });
  await windows.evaluate((card) => tell('caption', { kind: 'done', text: 'Dark and warm. Shall I keep it?', card, acts: [] }), SHOWN);
  assert.ok(await windows.evaluate(() => { const l = document.querySelector('.trying .left'), s = getComputedStyle(l); return s.display === 'none' || parseFloat(s.animationDuration) < 0.01; }), 'nor where Windows has its animations off');
});

test('who copies the answer or has it read out gets what is on the card', async () => {
  const { wordsOf } = await import('../src/renderer/bar.js');
  assert.equal(wordsOf('Done.', THREE), 'Done.\nMy colours: Lagoon, before Sunrise\nSize of my text: 115%, before As Windows\nOpen links and searches in: Microsoft Edge, before The one Windows uses\nAnd 2 more');
  assert.equal(wordsOf('I’m green now.', { ...THREE, more: 0, rows: THREE.rows.slice(0, 1) }), 'I’m green now.', 'one is said already');
});

// --- the settings page ------------------------------------------------------------------------------------------------------
const CHANGES = [
  { id: 'a', text: 'use a green colour', rows: THREE.rows.slice(0, 1), more: 0 }, { id: 'b', text: 'dark mode, bigger text and Edge for links', rows: THREE.rows, more: 0 },
  { id: 'gone', text: 'go dark', undone: true, rows: THREE.rows.slice(1, 2), more: 0 }, { id: 'since', text: 'bigger text', now: false, rows: THREE.rows.slice(1, 2), more: 0 },
].map((c) => ({ undone: false, now: true, ...c }));
const lately = (list) => list.map((c, i) => ({ at: Date.now() - i * 60e3, ...c })); // counted from now: on a busy PC the tests before this one take minutes

async function page(t, { size = 100, look: theme = 'dark', changes = CHANGES } = {}) {
  if (!browser) return t.skip(why);
  const p = await browser.page(t), settings = { ...DEFAULTS, onboarded: true, hasKey: true, look: theme, textSize: size, motion: 'less', usual: DEFAULTS };
  await p.open('home', 1000, 820, ({ settings, ease, changes }) => {
    const listeners = {};
    window.tell = (channel, data) => (listeners[channel] || []).forEach((fn) => fn(data));
    Object.assign(window, { asked: [], saves: [], changes });
    window.bobApi = { ease, send() {}, on: (name, fn) => (listeners[name] ||= []).push(fn),
      async invoke(name, req) {
        if (name === 'settings:get') return settings;
        if (name === 'settings:set') return saves.push(req), { ok: true };
        if (name !== 'home:call') return null;
        const key = `${req.page}.${req.name}`;
        if (key === 'home.start') return { page: 'settings', pages: ['start', 'settings'], state: { state: 'ready' } };
        if (key === 'home.there') window.ready = true;
        if (key === 'start.view') return { ok: true, value: { state: 'ready', pages: ['start', 'settings'], tasks: [], events: [], hints: [], ideas: [], jobs: [], needs: [], spent: { session: 0, month: 0 }, week: Array.from({ length: 7 }, (_, i) => ({ day: `2026-10-1${i}`, jobs: 0, usd: 0 })) } };
        if (key === 'self.changes') return { ok: true, value: window.changes };
        if (key === 'self.undo') {
          asked.push(req.data);
          window.changes = window.changes.map((c) => (c.id === req.data.id ? { ...c, undone: !req.data.redo } : c));
          return { ok: true, value: { answer: 'Back. I’m orange now.' } };
        }
        return { ok: true, value: key === 'start.due' ? 0 : undefined };
      } };
  }, { settings, changes: lately(changes), ease: easeOf(settings, {}, { zoomed: true }) });
  await p.waitFor(() => !!document.querySelector('#jump a'));
  t.after(() => assert.deepEqual(p.errors, []));
  return p;
}
const lines = () => [...document.querySelectorAll('#told .line')].map((l) => l.innerText.replace(/\s*\n\s*/g, ' | '));

test('the line above the settings has what still stands, newest first, and takes it back', async (t) => {
  const p = await page(t);
  if (!p) return;
  await p.waitFor(() => !document.getElementById('told').hidden);
  assert.match((await p.evaluate(lines)).join(), /^My colours.*Sunrise.*Lagoon.*You said “use a green colour”, just now.*Undo$/s);
  await p.evaluate(() => document.querySelector('.told-head .link').click());
  assert.equal((await p.evaluate(lines)).length, 2, 'what was taken back, or set otherwise since, is not in it');
  await p.evaluate(() => document.querySelector('#told .line .btn').click());
  await p.waitFor(() => document.querySelectorAll('#told .line').length === 1);
  assert.deepEqual(await p.evaluate(() => [asked, document.getElementById('toast').innerText.includes('I’m orange now'), !!document.activeElement.closest('#told')]), [[{ id: 'a' }], true, true]);
  await p.evaluate(() => [...document.querySelectorAll('#toast button')].find((b) => b.textContent === 'Redo').click());
  await p.waitFor(() => asked.length === 2);
  assert.deepEqual(await p.evaluate(() => asked[1]), { id: 'a', redo: true });
});
test('it comes as soon as he has changed something, and is not there without that', async (t) => {
  const p = await page(t, { changes: [] });
  if (!p) return;
  assert.equal(await p.evaluate(() => document.getElementById('told').hidden), true);
  await p.evaluate((c) => { window.changes = c; tell('home:event', { page: 'self', data: {} }); }, lately(CHANGES));
  await p.waitFor(() => !document.getElementById('told').hidden);
  await p.evaluate(() => { const f = document.getElementById('find'); f.value = 'captions'; f.dispatchEvent(new Event('input')); });
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('told')).display), 'none', 'whoever looks for a setting sees that');
});
for (const [size, theme] of [[100, 'light'], [200, 'dark']]) {
  test(`the page can be read and pressed (${size} %, ${theme})`, async (t) => {
    const p = await page(t, { size, look: theme });
    if (!p) return;
    await p.waitFor(() => !document.getElementById('told').hidden);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await readable(p);
  });
}
test('“Say what I’m doing” is a switch, and a place that is opened is lit up', async (t) => {
  const p = await page(t);
  if (!p) return;
  await p.evaluate(() => tell('home:go', 'settings#narrate'));
  await p.waitFor(() => document.getElementById('narrate').closest('.line').classList.contains('found'));
  assert.equal(await p.evaluate(() => document.activeElement.id), 'narrate');
  await p.evaluate(() => document.getElementById('narrate').click());
  assert.deepEqual(await p.evaluate(() => saves), [{ narrate: false }]);
});
test('a setting that shows only with a certain choice: that choice is lit up instead', async (t) => {
  const p = await page(t);
  if (!p) return;
  assert.equal(await p.evaluate(() => document.getElementById('talkLimit').checkVisibility()), false);
  await p.evaluate(() => tell('home:go', 'settings#talkLimit'));
  await p.waitFor(() => !!document.querySelector('#settings .found, .found'));
  assert.deepEqual(await p.evaluate(() => { const f = document.querySelector('.found'); return [f.checkVisibility(), /conversation/i.test(f.textContent)]; }), [true, true]);
});
test('Personalize opens at the place that was asked for, and lets go of the window when another page is', async (t) => {
  const p = await page(t);
  if (!p) return;
  await p.evaluate(() => tell('home:go', 'start#personalize-Working-pointer'));
  await p.waitFor(() => !!document.querySelector('dialog.personalize[open] .found'));
  assert.match(await p.evaluate(() => document.querySelector('dialog.personalize .found').innerText), /pointer/i);
  await p.evaluate(() => tell('home:go', 'settings#voice'));
  await p.waitFor(() => !document.querySelector('dialog[open]') && !!document.querySelector('#s-voice .found'));
  // “Go back” closes what lies over the page before it leaves the page.
  await p.evaluate(() => tell('home:go', 'start#personalize-Look'));
  await p.waitFor(() => !!document.querySelector('dialog.personalize[open]'));
  await p.evaluate(() => tell('home:event', { page: 'home', data: { step: -1 } }));
  await p.waitFor(() => !document.querySelector('dialog[open]'));
});
