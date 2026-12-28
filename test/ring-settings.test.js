'use strict';
// "At your mouse" in the settings, in Chromium with the real part behind it: the places are put elsewhere by dragging, by
// clicks and with the keyboard, everything can be read in both looks and at every width. RING_SHOTS=folder leaves pictures.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { faint, look, nameless, playwright, settle } = require('./access-checks');
const skip = !playwright() && 'needs Playwright';
const { easeOf } = require('../src/main/ease');
const { DEFAULTS } = require('../src/main/settings');
const { ring: behind } = require('./ring-rig');

const ROOT = path.join(__dirname, '..', 'src', 'renderer'), shots = process.env.RING_SHOTS;

async function open(t, { theme = 'dark', width = 1240, height = 1100, size = 0, more = {} } = {}) {
  const b = behind(t, more), browser = await playwright().chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width, height } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
  await p.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url()), f = path.join(ROOT, pathname.startsWith('/assets/') ? '../..' : '', pathname);
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  const base = { ...DEFAULTS, usual: DEFAULTS, version: '7.0.0', browsers: [], look: theme, motion: 'less', onboarded: true, hasKey: true, ...(size && { textSize: size }) };
  const all = () => ({ ...b.values, ...base, ...Object.fromEntries(Object.entries(b.values).filter(([k]) => /^ring|^askMenu/.test(k))) });
  b.changed = () => p.evaluate((s) => window.tell('settings', s), all()).catch(() => {});
  await p.exposeFunction('bobInvoke', async (channel, req) => {
    if (channel === 'settings:get') return all();
    if (channel === 'settings:set') return b.set(req), b.changed(), { ok: true };
    if (channel !== 'home:call') return null;
    if (`${req.page}.${req.name}` === 'home.start') return { page: 'settings', pages: ['start', 'settings', 'privacy'], state: { state: 'ready' } };
    if (`${req.page}.${req.name}` === 'home.there') return 'settings';
    if (req.page !== 'ring') return { ok: true, value: req.page === 'news' ? { version: '7.0.0', looked: 1 } : req.name === 'changes' ? [] : req.page === 'trouble' ? {} : null };
    try { return { ok: true, value: await b.pages.ring[req.name](req.data) }; } catch (e) { return { ok: false, message: e.message }; }
  });
  await p.addInitScript((e) => {
    const heard = {};
    window.tell = (name, data) => (heard[name] || []).forEach((fn) => fn(data));
    window.bobApi = { ease: e, send() {}, on: (n, fn) => (heard[n] ||= []).push(fn), invoke: (c, d) => window.bobInvoke(c, d) };
  }, easeOf(all(), {}, { zoomed: true }));
  await p.goto('https://bob.invalid/home.html');
  await p.waitForFunction(() => [...document.querySelectorAll('#jump a')].some((a) => a.textContent === 'At your mouse'));
  await p.evaluate(() => [...document.querySelectorAll('#jump a')].find((a) => a.textContent === 'At your mouse').click());
  await p.waitForFunction(() => document.querySelectorAll('.sr-ring .place').length === 6 && document.querySelector('.sr-ring .place').textContent);
  t.after(() => assert.deepEqual(errors, []));
  const words = () => p.evaluate(() => [...document.querySelectorAll('.sr-ring .place b')].map((x) => x.textContent));
  const middle = (sel) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const drag = async (from, to) => {
    const a = await middle(from), z = Array.isArray(to) ? to : await middle(to);
    await p.mouse.move(...a);
    await p.mouse.down();
    await p.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, { steps: 4 });
    await p.mouse.move(...z, { steps: 4 });
    await p.waitForTimeout(60);
    const on = await p.evaluate(() => document.querySelectorAll('.sr-ring .place.on').length);
    await p.mouse.up();
    await p.waitForTimeout(80);
    return on;
  };
  return { p, b, words, middle, drag };
}

test('a place goes where it is dragged, and what was there takes its old place', { skip }, async (t) => {
  const { p, b, words, drag, middle } = await open(t), was = await words();
  await p.evaluate(() => document.querySelector('.sr-edit').scrollIntoView());
  assert.equal(await drag('.sr-ring .place:nth-of-type(1)', '.sr-ring .place:nth-of-type(3)'), 1, 'the place it would go to lights up');
  const now = await words();
  assert.deepEqual([now[0], now[2]], [was[2], was[0]]);
  assert.deepEqual(now.filter((_, i) => ![0, 2].includes(i)), was.filter((_, i) => ![0, 2].includes(i)), 'nothing else has moved');
  assert.ok(b.values.ringSets.text);
  // One that was not there comes in from beside it, and what it replaces goes out.
  const spare = await p.evaluate(() => document.querySelector('.sr-chip').textContent);
  await drag('.sr-chip', '.sr-ring .place:nth-of-type(6)');
  assert.equal((await words())[5], spare);
  assert.ok((await p.evaluate(() => [...document.querySelectorAll('.sr-chip')].map((x) => x.textContent))).includes(now[5]));
  // Let go outside of the ring, nothing happens, and the click after it means nothing.
  const same = await words(), [x, y] = await middle('.sr-ring');
  assert.equal(await drag('.sr-ring .place:nth-of-type(2)', [x, y + 260]), 0);
  assert.deepEqual(await words(), same);
  assert.equal(await p.evaluate(() => document.querySelectorAll('.sr-edit [aria-pressed=true]').length), 0);
  await p.click('text=As it was at first');
  await p.waitForFunction((first) => document.querySelector('.sr-ring .place b').textContent === first, was[0]);
  assert.deepEqual(await words(), was);
  assert.equal(b.values.ringSets.text, undefined);
});

test('the same with the keyboard: pick up, go round, put down', { skip }, async (t) => {
  const { p, words } = await open(t), was = await words();
  await p.focus('.sr-ring .place');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.getAttribute('aria-pressed')), 'true');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  await p.waitForFunction((w) => document.querySelector('.sr-ring .place b').textContent === w, was[1]);
  assert.deepEqual((await words()).slice(0, 2), [was[1], was[0]]);
  assert.match(await p.evaluate(() => document.querySelector('#s-ring .only-read[role=status]').textContent), / is .* now\.$/);
  await p.focus('#sr-text');
  await p.keyboard.press('ArrowDown');
  await p.waitForFunction(() => document.activeElement.id === 'sr-picture' && document.activeElement.getAttribute('aria-selected') === 'true');
  assert.notDeepEqual(await words(), was);
});

test('the keys are changed by pressing them, and not into what a letter needs', { skip }, async (t) => {
  const { p, b } = await open(t), help = () => p.textContent('#ringKeyHelp');
  await p.click('#ringKey');
  await p.keyboard.press('Shift+K');
  assert.match(await help(), /doesn’t get in the way when you type/);
  await p.keyboard.press('Control+Alt+K');
  await p.waitForFunction(() => document.querySelector('#ringKey').textContent === 'Ctrl + Alt + K');
  assert.equal(b.values.ringKey, 'Control+Alt+K');
  b.taken.add('Control+Alt+J');
  await p.click('#ringKey');
  await p.keyboard.press('Control+Alt+J');
  await p.waitForFunction(() => /Another program uses these keys/.test(document.querySelector('#ringKeyHelp').textContent));
  assert.equal(b.values.ringKey, 'Control+Alt+K', 'the old ones stay');
  await p.click('#ringKey');
  await p.keyboard.press('Delete');
  await p.waitForFunction(() => document.querySelector('#ringKey').textContent === 'Set keys');
  assert.equal(b.values.ringKey, '');
});

for (const [theme, width, size, height] of [['dark', 1240, 0, 1100], ['light', 1240, 0, 1100], ['dark', 460, 0, 1800], ['light', 460, 0, 1800], ['dark', 760, 200, 2400]]) {
  test(`everything can be read (${theme}, ${width} px, ${size || 100} %)`, { skip }, async (t) => {
    const { p, b } = await open(t, { theme, width, size, height });
    for (let i = 0; i < 7; i++) await b.api.counts.used('text', i % 2 ? 'copy' : 'translate');
    await b.pages.ring.put({ kind: 'text', id: b.api.state().kinds[0].spare[0].id, to: 4 });
    await b.changed();
    await p.waitForFunction(() => document.querySelector('.sr-used').textContent.includes('7 times'));
    await settle(p);
    assert.deepEqual((await nameless(p)).bad, []);
    const seen = await p.evaluate(look);
    if (shots) {
      const box = await p.evaluate(() => { const r = document.querySelector('#s-ring').getBoundingClientRect(); return { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: Math.min(innerWidth, r.width + 24), height: Math.min(innerHeight - Math.max(0, r.y - 12), r.height + 24) }; });
      fs.writeFileSync(path.join(shots, `settings-${theme}-${width}-${size || 100}.png`), await p.screenshot({ clip: box }));
    }
    assert.deepEqual([seen.small, seen.cut], [[], []]);
    assert.ok(seen.wide <= 1);
    assert.deepEqual(await faint(p, await p.context().browser().newPage(), seen.words, 4.5), []);
  });
}
