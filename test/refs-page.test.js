'use strict';
// The page of the reference board in a real browser: how the pictures lie, one of them large, what the keyboard and the
// hand do, whether everything has a name and can be read in every look, and the picture that is saved. Needs Playwright,
// like access.test.js; the arithmetic of the wall is tried without it. The pictures are plain colours.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { playwright, serve, nameless, look, faint, settle } = require('./access-checks');

const layout = import(pathToFileURL(path.join(__dirname, '..', 'src', 'renderer', 'refs-layout.js')));
const tool = playwright(), WITHOUT = tool ? false : 'Playwright is not installed: npm install -g playwright';
const SHAPES = [[1500, 1000], [1200, 800], [800, 1200], [1000, 1000], [1600, 900], [900, 1200], [1500, 1000], [1200, 900], [1000, 1500], [1400, 1000], [1000, 1000], [1500, 1000], [800, 1000], [1600, 1000]];
const items = SHAPES.map(([w, h], i) => ({ id: `c${i}`, title: `House number ${i + 1} on Oak Street`, about: 'A craftsman house with a wide porch and heavy beams.', author: `Maker ${i + 1}`, licence: 'CC BY-SA 4.0', from: 'Wikimedia Commons', w, h, kind: i % 5 === 4 ? 'drawing' : 'photo', pinned: false, links: { author: true, licence: true } }));
const board = { board: 1, title: 'Craftsman house', about: '', line: 'From Wikimedia Commons', kind: '', busy: false, items, seat: null };

test('the wall: the first over two columns, all columns end on one line, nothing overlaps and hardly anything is cut', async () => {
  const { wall, next } = await layout;
  for (const [w, h] of [[1160, 700], [840, 520], [600, 700], [1700, 900], [420, 400], [2300, 1200]]) for (let turn = 0; turn < items.length; turn++) {
    const list = [...items.slice(turn), ...items.slice(0, turn)], { places, n, cols } = wall(list, { w, h });
    assert.ok(n >= Math.min(3, list.length), `${w}x${h}: ${n}`);
    assert.deepEqual(places.map((p) => p.i), places.map((_, i) => i));
    const foot = 22, ends = new Map();
    for (const a of places) {
      assert.ok(a.x >= -0.5 && a.y >= -0.5 && a.x + a.w <= w + 1 && a.y + a.h + foot <= h + 1.5, `inside ${w}x${h}`);
      for (const b of places) if (a !== b) assert.ok(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h + foot <= b.y + 1 || b.y + b.h + foot <= a.y + 1, 'none on another');
      ends.set(a.x, Math.max(ends.get(a.x) || 0, a.y + a.h));
      if (w > 800) assert.ok(Math.abs(Math.log((a.w / a.h) / Math.max(0.62, Math.min(2.1, list[a.i].w / list[a.i].h)))) < 0.75, 'a picture keeps its shape by and large');
    }
    if (cols > 2) assert.ok(places[0].w > places[1].w * 1.9, 'the first is the large one');
    assert.ok([...ends.values()].filter((e) => Math.abs(e + foot - h) < 2).length >= cols, 'they end on one line');
  }
  const { places } = wall(items, { w: 1160, h: 700 });
  assert.notEqual(next(places, 0, [1, 0]), 0);
  assert.equal(next(places, 0, [-1, 0]), 0);
  // Moving one about does not hang the wall anew.
  const was = wall(items, { w: 1160, h: 700 }), now = wall([items[4], ...items.filter((_, i) => i !== 4)], { w: 1160, h: 700, like: was });
  assert.equal(now.cols, was.cols);
});

let browser, place, reader;
test.before(async () => {
  if (!tool) return;
  place = await serve();
  browser = await tool.chromium.launch();
  reader = await browser.newPage();
});
test.after(async () => {
  await browser?.close();
  place?.close();
});
async function open({ dark = true, ease = {}, w = 1600, h = 900, list = items } = {}) {
  const p = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((ease) => {
    const on = {};
    window.sent = [];
    window.bobApi = { ease, on: (c, fn) => (on[c] ||= []).push(fn), send: (c, d) => sent.push([c.replace('refs:', ''), d === undefined ? null : JSON.parse(JSON.stringify(d, (k, v) => (v instanceof Uint8Array ? { png: [...v.slice(1, 4)].map((c_) => String.fromCharCode(c_)).join(''), size: v.length } : v)))]) };
    window.tell = (c, d) => (on[c] || []).forEach((fn) => fn(d));
    window.colour = (i, w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w / 4, height: h / 4 }), g = c.getContext('2d'); g.fillStyle = `hsl(${i * 47} 45% 45%)`; g.fillRect(0, 0, w, h); return c.toDataURL('image/jpeg'); };
  }, ease);
  await p.goto(`${place.base}/refs.html`);
  await p.evaluate(({ dark, board, list }) => {
    document.body.style.background = dark ? '#23252f' : '#cfd6df';
    tell('settings', { accent: '#FFB020', look: dark ? 'dark' : 'light' });
    tell('refs:show', { ...board, items: [], busy: true });
    tell('refs:set', { ...board, items: list });
    list.forEach((x, i) => tell('refs:pic', { id: x.id, image: colour(i, x.w, x.h) }));
  }, { dark, board, list });
  await p.waitForFunction((n) => document.querySelectorAll('.pic img.in').length >= n, Math.min(3, list.length));
  await settle(p);
  return { p, errors, sent: (name) => p.evaluate((n) => sent.filter(([c]) => c === n).map(([, d]) => d), name) };
}

test('it can be read and pressed in every look, and at twice the size', { skip: WITHOUT, timeout: 160000 }, async () => {
  for (const o of [{ dark: true }, { dark: false }, { dark: true, ease: { contrast: 'high' } }, { dark: false, ease: { text: 2 } }, { w: 1024, h: 640, ease: { text: 1.5 } }]) {
    const { p, errors } = await open(o), name = JSON.stringify(o);
    for (const large of [false, true]) {
      if (large) await p.locator('.pic .face').nth(1).click(), await settle(p);
      assert.deepEqual((await nameless(p)).bad, [], name);
      const seen = await p.evaluate(look);
      assert.deepEqual(seen.small, [], name);
      assert.deepEqual(seen.cut, [], name);
      assert.ok(seen.wide <= 0, name);
      assert.deepEqual(await faint(p, reader, seen.words), [], `${name}${large ? ', one of them large' : ''}`);
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
});
test('every picture on the wall says whose it is and what may be done with it', { skip: WITHOUT, timeout: 60000 }, async () => {
  const { p, sent } = await open(), n = (await sent('shown')).at(-1).n, all = await p.locator('.pic').evaluateAll((e) => e.map((t) => [t.querySelector('.face').getAttribute('aria-label'), t.querySelector('p').textContent]));
  assert.equal(all.length, n);
  for (const [said, words] of all) assert.match(said, /By Maker \d+, CC BY-SA 4\.0/), assert.match(words, /^\d+Maker \d+CC BY-SA 4\.0$/);
  await p.close();
});
test('with the keyboard alone: to it, along the wall, large, on, back, pinned, moved and taken away', { skip: WITHOUT, timeout: 60000 }, async () => {
  const { p, sent } = await open(), on = () => p.evaluate(() => document.activeElement.closest('.pic')?.x.id || document.activeElement.id || document.activeElement.dataset.do);
  for (let i = 0; i < 9 && (await on()) !== 'c0'; i++) await p.keyboard.press('Tab');
  assert.equal(await on(), 'c0', 'one stop for the whole wall');
  await p.keyboard.press('ArrowRight');
  const second = await on();
  assert.notEqual(second, 'c0');
  await p.keyboard.press('p');
  assert.deepEqual((await sent('act')).at(-1), { do: 'pin', id: second });
  await p.keyboard.press('Shift+ArrowLeft');
  assert.deepEqual((await sent('act')).at(-1), { do: 'order', id: second, to: 0 });
  await p.waitForTimeout(60);
  await p.keyboard.press('Enter');
  await settle(p);
  assert.equal(await p.locator('#one').isVisible(), true);
  assert.deepEqual((await sent('act')).at(-1), { do: 'opened', id: second });
  await p.keyboard.press('ArrowRight');
  assert.notEqual((await sent('act')).at(-1).id, second);
  await p.keyboard.press('Escape');
  await settle(p);
  assert.equal(await p.locator('#one').isVisible(), false);
  assert.match(await on(), /^c\d+$/, 'the keyboard is back where it was');
  await p.keyboard.press('Delete');
  assert.equal((await sent('act')).at(-1).do, 'drop');
  await p.keyboard.press('Escape');
  assert.deepEqual((await sent('act')).at(-1), { do: 'close' });
  await p.close();
});
test('by hand: pulled to another place it stays there, and a press without moving opens it', { skip: WITHOUT, timeout: 60000 }, async () => {
  const { p, sent } = await open(), at = (i) => p.locator('.pic .face').nth(i).boundingBox(), a = await at(4), z = await at(1);
  await p.mouse.move(a.x + 40, a.y + 40);
  await p.mouse.down();
  await p.mouse.move(a.x + 60, a.y + 50);
  await p.mouse.move(z.x + 60, z.y + 60, { steps: 6 });
  await p.waitForTimeout(260);
  await p.mouse.up();
  await settle(p);
  assert.deepEqual((await sent('act')).at(-1), { do: 'order', id: 'c4', to: 1 });
  assert.equal(await p.locator('#one').isVisible(), false, 'it was moved, not pressed');
  assert.deepEqual((await sent('hold')).slice(-2), ['drag', false]);
  await p.close();
});
test('with less motion it is all where it belongs at once, and only fades in, within a tenth of a second', { skip: WITHOUT, timeout: 60000 }, async () => {
  const { p } = await open({ ease: { motion: 'less' } });
  await p.locator('.pic .face').first().click();
  const [frame, big] = await p.evaluate(() => ['frame', 'big'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  assert.ok(big[2] <= frame[2] + 1 && big[3] <= frame[3] + 1 && (big[2] > frame[2] - 2 || big[3] > frame[3] - 2), 'as large as there is room');
  assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().duration > 1 && !(a.effect.getComputedTiming().endTime <= 100 && a.effect.getKeyframes().every((f) => !f.transform && !f.scale && !f.clipPath))).map((a) => [a.transitionProperty || a.animationName, a.effect.target.id || a.effect.target.className, a.effect.getComputedTiming().duration].join(' ')).join()), '');
  await p.close();
});
test('the board as a picture to keep, and what says so when it cannot be made', { skip: WITHOUT, timeout: 60000 }, async () => {
  const { p, sent } = await open(), credits = items.slice(0, 9).map((x, i) => ({ n: i + 1, title: x.title, by: x.author, licence: x.licence, url: `commons.wikimedia.org/w/index.php?curid=${i}` }));
  await p.evaluate((credits) => tell('refs:shoot', { job: 3, credits }), credits);
  await p.waitForFunction(() => sent.some(([c]) => c === 'made'));
  const [made] = await sent('made');
  assert.equal(made.job, 3);
  assert.equal(made.data.png, 'PNG');
  assert.ok(made.data.size > 20000);
  await p.close();
  const none = await open({ list: items.slice(0, 1).map((x) => ({ ...x })) });
  await none.p.evaluate(() => (tell('refs:show', { board: 9, title: 'x', line: '', kind: '', items: [], busy: true }), tell('refs:shoot', { job: 4, credits: [] })));
  await none.p.waitForFunction(() => sent.some(([c]) => c === 'made'));
  assert.match((await none.sent('made'))[0].error, /could not be drawn/);
  await none.p.close();
});
