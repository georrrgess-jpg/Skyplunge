'use strict';
// What the board shows beyond one finished picture, in a real browser: the wait, several versions side by side, one of
// them large, the bar for mixing, two over each other, and the strip of versions. Needs Playwright, like access.test.js.
// The pictures are plain colours.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert');
const { playwright, serve, nameless } = require('./access-checks');

const tool = playwright(), WITHOUT = tool ? false : 'Playwright is not installed: npm install -g playwright';
let browser, place;
test.before(async () => {
  if (!tool) return;
  place = await serve();
  browser = await tool.chromium.launch();
});
test.after(async () => {
  await browser?.close();
  place?.close();
});

async function open({ ease = {}, w = 1366, h = 728 } = {}) {
  const p = await browser.newPage({ viewport: { width: w, height: h } }), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(require('./daytime').page);
  await p.addInitScript((ease) => {
    const on = {};
    window.sent = [];
    window.bobApi = { ease, on: (c, fn) => (on[c] ||= []).push(fn), send: (c, d) => c === 'canvas:act' && sent.push(d.id) };
    window.tell = (c, d) => (on[c] || []).forEach((fn) => fn(d));
    window.plain = (color, w = 300, h = 200) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); return c.toDataURL('image/png'); };
  }, ease);
  await p.goto(`${place.base}/canvas.html`);
  await p.evaluate(() => { tell('settings', { accent: '#FFB020', look: 'dark' }); tell('canvas:look', { dark: true }); });
  const show = (spec, extra = {}) => p.evaluate(([spec, extra]) => {
    const colour = (v) => (typeof v === 'string' && v.startsWith('#') ? plain(v) : v);
    if (extra.takes) extra.takes.list = extra.takes.list.map(colour);
    if (extra.versus) for (const k of ['left', 'right']) extra.versus[k] = colour(extra.versus[k]);
    if (extra.past) extra.past.list.forEach((v) => (v.thumb = colour(v.thumb)));
    tell('canvas:with', { id: 'p1', ...extra });
    tell('canvas:show', { id: 'p1', kind: 'picture', title: 'A teapot', room: {}, actions: [], seat: null, waiting: null, ...spec, image: spec.image && plain(spec.image, 1536, 1024) });
  }, [spec, extra]);
  return { p, errors, show, sent: () => p.evaluate(() => sent.splice(0)), rest: () => p.waitForTimeout(700) };
}
const WAIT = { waiting: { title: 'OpenAI is painting it', size: [1536, 1024] } };
const SKETCH = { width: 300, height: 200, strokes: [{ d: 'M20 20L280 180', width: 1 }, { d: 'M20 180L280 20', width: 1 }] };

test('the wait: their words first, then his sketch, true seconds, and the picture through it', { skip: WITHOUT }, async () => {
  const { p, errors, show, rest } = await open();
  const since = Date.now() - 9000;
  await show(WAIT, { making: { words: 'a teapot on the moon', since, took: 0 } });
  await rest();
  assert.equal((await p.innerText('#making .words')).replace(/\s+/g, ' ').trim(), 'a teapot on the moon');
  const lines = await p.evaluate(() => { const r = document.querySelector('#making .words > span').getBoundingClientRect(), s = document.querySelector('#stage').getBoundingClientRect(); return { inside: r.x >= s.x && r.right <= s.right, rows: r.height / parseFloat(getComputedStyle(document.querySelector('#making .words')).lineHeight) }; });
  assert.ok(lines.inside && lines.rows < 1.6, 'in one line, not one word to a line');
  const time = await p.innerText('#making time');
  assert.match(time, /^(?:9|1\d) s$/, 'counted, and no guess when he does not know');
  await p.evaluate(([m]) => tell('canvas:with', { id: 'p1', late: true, making: m }), [{ words: 'x', since, took: 30000, sketch: SKETCH }]);
  await rest();
  assert.equal(await p.locator('#making canvas').count(), 2);
  assert.equal(await p.locator('#making .words').count(), 0);
  assert.match(await p.innerText('#making time'), /^1\d s of about 30 s$/);
  assert.equal(await p.locator('#making progress, #making [role=progressbar]').count(), 0, 'no bar that pretends to know');
  await show({ image: '#c04020' });
  await p.waitForTimeout(1500);
  assert.equal(await p.locator('#making').count(), 0);
  assert.deepEqual(errors, []);
  await p.close();
});

test('while a picture is changed it stays in sight under the light', { skip: WITHOUT }, async () => {
  const { p, show, rest } = await open();
  await show({ image: '#2060c0' });
  await show({ image: '#2060c0', waiting: { title: 'Make the sky darker', size: [1536, 1024] } }, { making: { words: 'x', since: Date.now(), took: 0, change: true } });
  await rest();
  assert.match(await p.innerText('#making .state'), /Make the sky darker/);
  assert.equal(await p.locator('#making .words, #making canvas').count(), 0);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#making .leaf')).backgroundImage), 'none', 'nothing covers it');
  await p.close();
});

test('versions come one by one; one is seen large, the numbers change it, it is taken or mixed', { skip: WITHOUT }, async () => {
  const { p, errors, show, sent, rest } = await open();
  const making = { words: 'x', since: Date.now(), took: 0, sketch: SKETCH }, takes = (...list) => ({ takes: { key: 'k', n: 3, cols: 2, list }, making });
  await show(WAIT, takes(null, null, null));
  await rest();
  assert.equal(await p.locator('#takes .take.empty canvas').count(), 6, 'his sketch on each empty paper');
  await show(WAIT, takes(null, '#30a060', null));
  await rest();
  assert.equal(await p.locator('#takes .take:not(.empty)').count(), 1);
  assert.match(await p.innerText('#takes .note'), /1 of 3 is there/);
  await show({ image: '#30a060' }, takes('#c04020', '#30a060', '#2060c0'));
  await rest();
  assert.match(await p.innerText('#takes .note'), /Which one do you like/);
  const boxes = await p.$$eval('#takes .take', (all) => all.map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }));
  for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], 'none on another');
  assert.deepEqual((await nameless(p)).bad, []);

  await p.locator('#takes .face').nth(1).focus();
  await p.keyboard.press('Enter');
  await rest();
  assert.equal(await p.getAttribute('.studio-bar [aria-current]', 'aria-label'), 'Number 2');
  await p.keyboard.press('ArrowRight');
  await rest();
  assert.equal(await p.getAttribute('.studio-bar [aria-current]', 'aria-label'), 'Number 3');
  await p.keyboard.press('1');
  await rest();
  assert.equal(await p.getAttribute('.studio-bar [aria-current]', 'aria-label'), 'Number 1');
  assert.equal(await p.locator('#large img').count(), 1, 'the one before is gone');
  assert.equal(await p.locator('#takes .take[inert]').count(), 3, 'the keyboard does not wander behind it');
  await p.getByRole('button', { name: 'Take this one' }).click();
  await p.locator('.studio-bar button', { hasText: 'Mix' }).click();
  await p.locator('.studio-bar button', { hasText: 'Light' }).click();
  await p.getByRole('button', { name: 'of number 3: mix them' }).click();
  assert.deepEqual(await sent(), ['take:0', 'mix:0:2:light']);
  const bar = await p.evaluate(() => { const b = document.querySelector('.studio-bar').getBoundingClientRect(), s = document.querySelector('#stage').getBoundingClientRect(); return { inside: b.x >= s.x && b.right <= s.right && b.bottom <= s.bottom, high: b.height, wide: b.width, stage: s.width }; });
  assert.ok(bar.inside && bar.high < 60, `in one row and inside: ${JSON.stringify(bar)}`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  assert.equal(await p.locator('#large').count(), 0);
  // By voice, which comes from the studio.
  await p.evaluate(() => tell('canvas:take', { open: 2 }));
  await rest();
  assert.equal(await p.getAttribute('.studio-bar [aria-current]', 'aria-label'), 'Number 3');
  await p.evaluate(() => tell('canvas:take', { all: true }));
  await p.waitForTimeout(500);
  assert.equal(await p.locator('#large').count(), 0);
  assert.deepEqual(errors, []);
  await p.close();
});

test('two over each other with a line that the hand and the keys move', { skip: WITHOUT }, async () => {
  const { p, show, rest } = await open({ ease: { motion: 'less' } });
  await show({ image: '#2060c0', actions: [{ id: 'backto', label: 'Back to the picture' }] }, { versus: { key: 'v', left: '#c04020', right: '#2060c0', words: ['Before', 'Now'] } });
  await rest();
  const line = p.getByRole('slider', { name: 'Between Before and Now' }), now = () => line.getAttribute('aria-valuenow');
  assert.equal(await now(), '50', 'with less motion it stands still');
  await line.focus();
  await p.keyboard.press('ArrowLeft');
  assert.equal(await now(), '46');
  await p.keyboard.press('End');
  assert.equal(await now(), '100');
  const r = await p.locator('#versus').boundingBox();
  await p.mouse.move(r.x + r.width * 0.7, r.y + 40);
  await p.mouse.down();
  await p.mouse.move(r.x + r.width * 0.25, r.y + 60);
  await p.mouse.up();
  assert.ok(Math.abs(Number(await now()) - 25) < 2);
  await show({ image: '#2060c0' });
  assert.equal(await p.locator('#versus').count(), 0);
  await p.close();
});

test('the strip of versions: each with its name, the present one marked, one press goes back, and it folds up', { skip: WITHOUT }, async () => {
  const { p, show, sent, rest } = await open();
  const list = [['#c04020', 'The first one'], ['#30a060', 'Make the sky darker'], ['#2060c0', 'In watercolour']].map(([thumb, label]) => ({ thumb, label }));
  await show({ image: '#2060c0' }, { past: { at: 2, list } });
  await rest();
  assert.deepEqual(await p.$$eval('#past button', (all) => all.map((b) => b.getAttribute('aria-label'))), ['Version 1: The first one', 'Version 2: Make the sky darker', 'Version 3: In watercolour']);
  const wide = (await p.locator('#past').boundingBox()).width;
  await p.locator('#past button').nth(2).click();
  await p.locator('#past button').first().click();
  assert.deepEqual(await sent(), ['past:0'], 'the one that is there needs no going to');
  await p.evaluate(() => document.activeElement?.blur());
  await p.mouse.move(5, 5);
  await p.waitForTimeout(4600);
  assert.ok((await p.locator('#past').boundingBox()).width < wide * 0.7, 'folded');
  // Several beside each other leave a lane for it.
  await show({ image: '#30a060' }, { past: { at: 0, list: list.slice(0, 2) }, takes: { key: 'k', n: 2, cols: 2, list: ['#c04020', '#30a060'] } });
  await rest();
  const under = await p.evaluate(() => document.querySelector('#past').getBoundingClientRect().top >= document.querySelector('#takes .take').getBoundingClientRect().bottom - 1);
  assert.ok(under);
  await show({ image: '#30a060' });
  assert.equal(await p.locator('#past').count(), 0);
  await p.close();
});
