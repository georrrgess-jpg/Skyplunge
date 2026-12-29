'use strict';
// The page of the ring in Chromium: six places that stay where they are, by mouse, keyboard and for a screen reader, in both
// looks. With RING_SHOTS=folder it leaves pictures to look at.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { faint, look, nameless, playwright, settle } = require('./access-checks');
const skip = !playwright() && 'needs Playwright';
const { easeOf } = require('../src/main/ease');
const { Ring } = require('../src/main/ring/flow');
const { SIZE, spot } = require('../src/main/ring/turn');

const ROOT = path.join(__dirname, '..', 'src', 'renderer'), shots = process.env.RING_SHOTS;
const deps = { cost: (i, o) => (i * 0.2 + o * 1.2) / 1e6, picture: () => 0.04, voice: 'natural' };
const told = (thing, sets = {}) => new Ring({ settings: () => ({ sets }), prices: () => deps, screens: () => 2 }).told({ thing });
const THINGS = {
  text: { kind: 'text', text: 'The kitchen will be closed on Friday while the new oven is put in.', selected: true }, picture: { kind: 'picture', name: 'Lighthouse' }, link: { kind: 'link', value: 'https://example.com/recipes/apple-cake' },
  file: { kind: 'file', name: 'Contract with a very long name for the summer season 2027 final version.docx' }, date: { kind: 'date', value: 'March 14, 2027', text: 'The review is on March 14, 2027' }, closed: { kind: 'window', closed: 'private' },
};

async function open(t, { theme = 'dark', ease = {}, k = 1, ground = '' } = {}) {
  const browser = await playwright().chromium.launch();
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: Math.round(SIZE * k), height: Math.round(SIZE * k) } }), errors = [], sent = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await p.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url()), f = path.join(ROOT, pathname.startsWith('/assets/') ? '../..' : '', pathname);
    return fs.existsSync(f) ? route.fulfill({ path: f }) : route.fulfill({ status: 404 });
  });
  await p.exposeFunction('sentToBob', (channel, data) => void sent.push([channel, data]));
  await p.addInitScript((e) => {
    const heard = {};
    window.tell = (name, data) => (heard[name] || []).forEach((fn) => fn(data));
    window.bobApi = { ease: e, on: (n, fn) => (heard[n] ||= []).push(fn), send: (n, d) => window.sentToBob(n, d) };
  }, easeOf(ease));
  await p.goto('https://bob.invalid/ring.html');
  await p.waitForFunction(() => window.tell && document.querySelectorAll('.place').length === 6);
  if (ground) await p.addStyleTag({ content: `html{background:${ground} !important}` });
  await p.addStyleTag({ content: '#shape{visibility:visible !important}' }); // the places are drawn, and the look at the contrast hides drawings
  const tell = (name, data) => p.evaluate(([n, d]) => window.tell(`ring:${n}`, d), [name, data]);
  const start = async (thing, { stay = true, signs = false, at = -1 } = {}) => {
    await tell('open', { accent: '#FFB020', look: theme, k, signs, no: 1 });
    if (thing) await tell('kind', told(thing));
    if (stay) await tell('stay', at);
    else if (at >= 0) await tell('at', at);
    // On a busy machine the first frame can arrive after a fixed delay.
    // Measure the resting positions, preserving the exact pixel assertions.
    await settle(p);
  };
  const shot = async (name) => shots && p.screenshot({ path: path.join(shots, `${name}.png`) });
  let reader;
  const pale = async () => { await settle(p); return faint(p, (reader ||= await browser.newPage()), (await p.evaluate(look)).words); };
  return { p, tell, start, pale, sent, shot, last: async () => (await p.waitForTimeout(40), sent.filter(([c]) => c !== 'ring:seen').at(-1)), fine: () => assert.deepEqual(errors, []) };
}
const boxes = (p) => p.evaluate(() => [...document.querySelectorAll('.place')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));

for (const theme of ['dark', 'light']) test(`six places around the pointer, ${theme}`, { skip, timeout: 60000 }, async (t) => {
  const r = await open(t, { theme, ground: theme === 'dark' ? '#5b6472' : '#c9ced6' }), { p } = r;
  await r.start(null, { stay: false, at: 1 });
  const empty = await boxes(p);
  await r.shot(`ring-neutral-${theme}`);
  assert.equal(await p.locator('.shape g.on').count(), 1, 'the hand can go to a place before it is filled');
  for (const [name, thing] of Object.entries(THINGS)) {
    await r.start(thing, { at: name === 'closed' ? 4 : name === 'link' ? -1 : 2 });
    assert.deepEqual(await boxes(p), empty, `${name}: nothing moves when it is filled`);
    await r.shot(`ring-${name}-${theme}`);
    assert.deepEqual((await nameless(p)).bad, [], name);
    assert.deepEqual(await r.pale(), [], name);
    // The words stay inside of their own place.
    const wide = await p.evaluate(() => [...document.querySelectorAll('.place b, .place small')].filter((e) => e.getBoundingClientRect().width > 90).map((e) => e.textContent));
    assert.deepEqual(wide, [], name);
  }
  await r.start(THINGS.picture, { signs: true, at: 0 });
  assert.equal(await p.locator('.place b').first().isVisible(), false);
  await r.shot(`ring-signs-${theme}`);
  await r.tell('busy', 'One moment');
  await p.waitForTimeout(60);
  await r.shot(`ring-busy-${theme}`);
  await r.tell('word', 'Copied');
  await r.shot(`ring-word-${theme}`);
  await r.tell('card', { title: 'Percent', text: '10% of $49.99 is $5.00\n15% of $49.99 is $7.50\n20% of $49.99 is $10.00', acts: ['Copy'], wrong: false });
  assert.deepEqual((await nameless(p)).bad, []);
  assert.deepEqual(await r.pale(), []);
  await r.shot(`ring-card-${theme}`);
  await p.getByRole('button', { name: 'Copy' }).click();
  assert.deepEqual(await r.last(), ['ring:act', 0]);
  await r.tell('card', { title: 'Translate', text: 'Die Küche bleibt am Freitag geschlossen, während der neue Ofen eingebaut wird. '.repeat(9), acts: ['Copy'], wrong: false });
  await r.shot(`ring-long-${theme}`);
  const card = await p.locator('#card').boundingBox();
  assert.ok(card.y >= 0 && card.y + card.height <= SIZE, 'a long answer scrolls inside of the card');
  await p.getByRole('button', { name: 'Close' }).click();
  assert.deepEqual(await r.last(), ['ring:leave', undefined]);
  r.fine();
});

test('after a tap: arrow keys, numbers, Enter and Escape, and all of it is said to a screen reader', { skip, timeout: 40000 }, async (t) => {
  const r = await open(t), { p } = r;
  await r.start(THINGS.date);
  const now = () => p.evaluate(() => ({ role: document.activeElement.getAttribute('role'), said: document.activeElement.getAttribute('aria-label') }));
  assert.deepEqual(await now(), { role: 'menuitem', said: 'Calendar. Put it in my calendar' });
  assert.equal(await p.getByRole('menu').getAttribute('aria-label'), 'Date: March 14, 2027');
  assert.match(await p.locator('#live').textContent(), /^Date, March 14, 2027\. Six places\./);
  for (const [key, said] of [['ArrowDown', /^Weekday/], ['ArrowUp', /^How long|^Copy/], ['End', /^Ask/], ['Home', /^Calendar/], ['Tab', /^Remind me/]]) { await p.keyboard.press(key); assert.match((await now()).said, said, key); }
  assert.equal(await p.locator('.shape g.on').count(), 1);
  await p.keyboard.press('Enter');
  assert.deepEqual(await r.last(), ['ring:choose', 1]);
  await r.start(THINGS.date);
  await p.keyboard.press('4');
  assert.deepEqual(await r.last(), ['ring:choose', 3]);
  await r.start(THINGS.date);
  await p.keyboard.press('Escape');
  assert.deepEqual(await r.last(), ['ring:leave', undefined]);
  r.fine();
});

test('after a tap a click anywhere in a place counts, and one in the middle or beside the ring closes it', { skip, timeout: 40000 }, async (t) => {
  for (const k of [1, 1.5]) {
    const r = await open(t, { k }), { p } = r, at = (i, far) => { const s = spot(i, far); return [(170 + s.x) * k, (170 + s.y) * k]; };
    for (const [i, far] of [[0, 80], [2, 150], [5, 113]]) {
      await r.start(THINGS.link);
      await p.mouse.move(...at(i, far));
      assert.equal(await p.locator('.place.on').count(), 1);
      await p.mouse.click(...at(i, far));
      assert.deepEqual(await r.last(), ['ring:choose', i]);
    }
    await r.start(THINGS.link);
    await p.mouse.click(170 * k, 170 * k);
    assert.deepEqual(await r.last(), ['ring:leave', undefined]);
    if (k > 1) await r.start(THINGS.link, { at: 3 }), await r.shot('ring-large');
    r.fine();
  }
});
