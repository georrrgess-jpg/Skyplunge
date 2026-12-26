'use strict';
// Where the board and the hologram stand and how large they are: it lasts from scene to scene and to the next time,
// and never leaves the screen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Keeper } = require('../src/main/placing/keeper');

const code = fs.readFileSync(path.join(__dirname, '../src/renderer/seat.js'), 'utf8');
const load = () => import(`data:text/javascript,${encodeURIComponent(code)}`);
/** A panel with a picture of 16 to 9, 60 px of which are its head and buttons */
async function panel({ W = 1920, H = 1040, aspect = 16 / 9, free = null } = {}) {
  const { Seat } = await load(), own = { W, H, aspect };
  const s = new Seat({
    space: () => ({ w: own.W, h: own.H, top: 92 }), least: 300, aspect: () => own.aspect, free: () => free,
    high: (w) => w / own.aspect + 60, wide: (h) => (h - 60) * own.aspect, auto: () => ({ x: 400, y: 150, w: 1000, h: Math.round(1000 / own.aspect + 60) }),
  });
  return { s, own };
}
const inside = (r, W = 1920, H = 1040) => assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H, JSON.stringify(r));

test('it keeps its place and size until it is told otherwise', async () => {
  const { s } = await panel();
  assert.equal(s.rect().w, 1000, 'by itself');
  const left = s.tell(s.rect(), { place: 'top left' });
  assert.deepEqual([left.x, left.y, left.w], [28, 92, 1000]);
  const small = s.tell(left, { k: 0.5 });
  assert.deepEqual([small.x, small.y, small.w], [28, 92, 500], 'smaller it stays in its corner');
  const right = s.tell(small, { place: 'bottom right' });
  assert.deepEqual([right.x + right.w, right.w], [1920 - 28, 500], 'and moved it stays as large');
  assert.deepEqual(s.rect(), right);
  assert.equal(s.tell(right, { reset: true }).w, 1000);
});

test('another shape gets as much paper, another screen the same part of it', async () => {
  const { s, own } = await panel();
  s.tell(s.rect(), { share: 0.4, place: 'right' });
  const was = s.rect();
  own.aspect = 1;
  const now = s.rect();
  assert.ok(Math.abs((now.w * (now.h - 60)) / (was.w * (was.h - 60)) - 1) < 0.02, 'the area is the same');
  assert.equal(now.x + now.w, was.x + was.w, 'and so is the edge');
  Object.assign(own, { W: 1280, H: 680, aspect: 16 / 9 });
  inside(s.rect(), 1280, 680);
  assert.ok(Math.abs(s.rect().w / 1280 - 0.4) < 0.01);
});

test('it never leaves the screen, whatever is asked', async () => {
  const { s } = await panel();
  for (const wish of [{ k: 9 }, { full: true, place: 'bottom right' }, { k: 0.01 }, { by: [90, 90] }, { by: [-90, -90] }, { corner: { x: 5000, y: -400 } }, { box: { x: 1800, y: 900, w: 400, h: 400 } }]) inside(s.tell(s.rect(), wish));
  const from = s.tell(s.rect(), { share: 0.3, place: 'center' });
  for (const side of [[1, 1], [-1, -1], [1, 0], [0, 1], [-1, 1]]) for (const d of [-3000, -200, 200, 3000]) {
    s.take(from);
    const r = s.pull(from, side, d, d);
    inside(r);
    assert.ok(r.w >= 300, 'and never too small to be seen');
  }
});

test('pulled by a corner the opposite one stays where it is, and what is on it keeps its shape', async () => {
  const { s } = await panel(), from = s.take({ x: 300, y: 200, w: 700, h: Math.round((700 * 9) / 16 + 60) });
  const r = s.pull(from, [1, 1], 200, 0);
  assert.deepEqual([r.x, r.y, r.w], [300, 200, 900]);
  assert.ok(Math.abs(r.h - ((900 * 9) / 16 + 60)) < 2);
  const l = s.pull(from, [-1, -1], 200, 200);
  assert.ok(Math.abs(l.x + l.w - (from.x + from.w)) < 2 && Math.abs(l.y + l.h - (from.y + from.h)) < 2);
  const { s: words } = await panel({ free: [-90, 260] }), f = words.take({ x: 300, y: 100, w: 700, h: 454 }), high = words.pull(f, [0, 1], 0, 150);
  assert.deepEqual([high.w, high.h], [700, 604], 'an explanation can be made higher alone, for its words');
});

test('the window follows it to another monitor, and it is there again the next time', async () => {
  const all = [{ id: 1, x: 0 }, { id: 2, x: 1920 }].map(({ id, x }) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 }, workArea: { x, y: 0, width: 1920, height: 1040 } }));
  const kept = {}, sent = [], cursor = { x: 1900, y: 300 }, win = { b: { ...all[0].workArea }, isDestroyed: () => false, getBounds: () => win.b, setBounds: (b) => (win.b = { ...b }) };
  const ctx = {
    screen: { getAllDisplays: () => all, getDisplayNearestPoint: (p) => all.find((d) => p.x >= d.bounds.x && p.x < d.bounds.x + 1920), getCursorScreenPoint: () => cursor }, eyes: { current: () => all[0] },
    settings: { get: (k) => kept[k], set: (v) => Object.assign(kept, v) }, send: (w, channel, data) => sent.push([channel, data]),
  };
  const k = new Keeper(ctx, { name: 'canvas', window: () => win, rect: () => ({ x: 100, y: 50, w: 800, h: 500 }) });
  k.follow();
  assert.equal(sent.length, 0, 'on the same monitor nothing happens');
  cursor.x = 2000;
  k.follow();
  assert.deepEqual(sent, [['canvas:hop', { x: 80, y: 300 }]]);
  assert.equal(win.b.x, 1920);
  assert.deepEqual(k.box(), { x: 2020, y: 50, width: 800, height: 500 });
  const at = { w: 0.4, tall: 0, aspect: 1.8, x: 0.3, y: 0.4, h: 'left', v: '', gx: 28, gy: 90 };
  k.keep('explanation', at);
  k.leave();
  assert.deepEqual(k.seat('explanation'), at);
  assert.equal(k.area('explanation').x, 1920, 'on the monitor where they had it');
  assert.equal(k.area('picture').x, 0, 'which says nothing about other things');
  all.pop();
  assert.equal(k.area('explanation').x, 0, 'a monitor that is gone is not used');
  kept.placed = { explanation: { at: { w: 'x' } } };
  assert.equal(k.seat('explanation'), null, 'nonsense in the file does no harm');
  k.keep('explanation', null);
  assert.deepEqual(kept.placed, {});
});
