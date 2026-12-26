'use strict';
// The plan for painting with the mouse: near to the picture, within its time and the canvas, and no fill that runs out.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { planPicture, touchUp, score, LADDER } = require('../src/main/art/mouse-plan');
const { Canvas } = require('../src/main/art/mouse-path');
const hand = require('../src/main/art/hand');
const { trace } = require('../src/main/art/trace');

const BOX = { x: 40, y: 90, w: 700, h: 460 }, TOOLS = { sizes: [1, 2, 3, 5, 8, 13, 20, 32, 50], brushes: ['brush', 'pencil'], fill: true, custom: true, colours: hand.SWATCHES.map((s) => s.rgb) };
const picture = (w, h, at) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...at(i % w, (i / w) | 0), 255].slice(0, 4), i * 4);
  return { width: w, height: h, data };
};
/** Sky that grows lighter, hills, a sun, a house with a red roof and small windows. */
const scene = () => picture(420, 276, (x, y) => {
  if (y > 150 && y < 230 && x > 250 && x < 340) return (y > 175 && y < 195 && (x - 250) % 30 > 10 && (x - 250) % 30 < 24) ? [40, 50, 70] : [236, 220, 190];
  if (y > 110 && y <= 150 && Math.abs(x - 295) < (y - 108) * 1.4) return [176, 52, 40];
  if (Math.hypot(x - 90, y - 60) < 30) return [250, 214, 90];
  if (y > 190 + 16 * Math.sin(x / 40)) return [84 + (y - 190) / 3, 138, 62];
  return [110 + y * 0.5, 160 + y * 0.3, 224];
});
/** A badge of a few flat colours that no square in Paint has. */
const FLAT = [[24, 92, 130], [244, 170, 40], [255, 255, 255]];
const badge = () => picture(300, 300, (x, y) => { const r = Math.hypot(x - 150, y - 150); return r > 120 ? FLAT[2] : r > 80 || Math.abs(x - y) < 12 ? FLAT[0] : FLAT[1]; });

/** What the strokes come to on a sheet of their own, apart from the planner's own idea of it. */
function painted(steps, box = BOX, on = null) {
  const c = new Canvas(box.w, box.h), inks = [], data = new Uint8ClampedArray(box.w * box.h * 4).fill(255);
  let floods = 0;
  for (const s of steps) {
    const ink = inks.push(s.rgb) - 1;
    for (const p of s.strokes) {
      if (s.tool === 'fill') c.flood(p[0].x - box.x, p[0].y - box.y), floods++;
      else c.under(p.flatMap((q) => [q.x - box.x, q.y - box.y]), s.size);
      c.lay(ink);
    }
  }
  if (on) data.set(on.data);
  for (let i = 0; i < c.px.length; i++) if (c.px[i] >= 0) data.set(inks[c.px[i]], i * 4);
  return { width: box.w, height: box.h, data, floods };
}
const cut = (seen, f, box = BOX) => picture(f.w, f.h, (x, y) => { const i = ((y + f.y - box.y) * seen.width + x + f.x - box.x) * 4; return seen.data.subarray(i, i + 3); });
const plan = (image, more = {}, box = BOX) => planPicture(image, box, { seconds: 'normal', style: 'copy', ...more, tools: { ...TOOLS, ...more.tools } });
const sound = (steps, box = BOX) => {
  for (const s of steps) {
    assert.ok(['ground', 'mass', 'form', 'detail', 'line'].includes(s.layer), s.layer);
    assert.equal(s.ms.length, s.strokes.length);
    assert.ok(s.tool === 'fill' || TOOLS.brushes.includes(s.tool), s.tool);
    for (const p of s.strokes.flat()) assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= box.x && p.y >= box.y && p.x < box.x + box.w && p.y < box.y + box.h, `${p.x}, ${p.y}`);
  }
};

test('a scene comes out much nearer than with one pen and twenty colours', () => {
  const image = scene(), r = plan(image), seen = painted(r.steps), mine = score(image, cut(seen, r.frame));
  sound(r.steps);
  const before = hand.plan(trace(hand.vivid(image), { most: 300, size: 340, brush: false, hatch: 4, inks: hand.INKS }), BOX, { seconds: 85, most: 500, share: 0.35 });
  const old = score(image, cut(painted(before.steps.map((s) => ({ tool: 'brush', size: 5, rgb: hand.SWATCHES.find((c) => c.name === s.swatch).rgb, strokes: s.lines }))), r.frame));
  assert.ok(mine > 85, `${mine}`);
  assert.ok(mine > old + 25, `${mine} after ${old}`);
  assert.ok(Math.abs(mine - r.score) < 1, `it says itself how it will look: ${r.score}, it is ${mine}`);
  assert.ok(new Set(r.steps.map((s) => s.size)).size > 2, 'broad and fine brushes');
});

test('a flat picture keeps its very colours', () => {
  const r = plan(badge()), seen = painted(r.steps), used = new Set(r.steps.map((s) => s.rgb.join()));
  assert.ok(used.size <= 4, [...used].join(' | '));
  for (const c of FLAT.slice(0, 2)) assert.ok(r.steps.some((s) => s.rgb.every((v, i) => Math.abs(v - c[i]) <= 3)), `${c} in ${[...used].join(' | ')}`);
  // Every dot has the colour that the picture has there or one dot of the screen beside it.
  const image = badge(), out = cut(seen, r.frame), k = image.width / out.width;
  let wrong = 0;
  for (let y = 2; y < out.height - 2; y++) for (let x = 2; x < out.width - 2; x++) {
    const v = out.data[(y * out.width + x) * 4], like = (u, w) => Math.abs(image.data[(Math.floor((y + w + 0.5) * k) * image.width + Math.floor((x + u + 0.5) * k)) * 4] - v) <= 3;
    if (!like(0, 0) && ![-1, 0, 1].some((u) => [-1, 0, 1].some((w) => like(u, w)))) wrong++;
  }
  assert.ok(wrong < 40, `${wrong} of ${out.width * out.height}`);
  assert.ok(r.steps.flatMap((s) => s.strokes).length < 12, 'a few sure lines, no dabbing');
});

test('it keeps to the time it is given, and more time makes a better picture', () => {
  const image = scene(), all = ['quick', 'normal'].map((k) => plan(image, { seconds: k }));
  all.forEach((r, i) => assert.ok(r.ms < Object.values(LADDER)[i] * 1000 * 1.05, `${r.ms}`));
  assert.ok(plan(image, { seconds: 20 }).ms < 24000);
  assert.ok(all[1].score >= all[0].score, `${all.map((r) => r.score)}`);
  assert.equal(all[0].ms > 0 && Number.isFinite(all[0].ms), true);
});

test('without the bucket, without colours of his own, with four sizes only, on a small canvas', () => {
  const image = scene();
  const dry = plan(image, { tools: { fill: false } });
  assert.ok(!dry.steps.some((s) => s.tool === 'fill') && dry.score > 80, `${dry.score}`);
  const twenty = plan(image, { tools: { custom: false } });
  assert.ok(twenty.steps.every((s) => hand.SWATCHES.some((c) => c.rgb.join() === s.rgb.join())));
  const four = plan(image, { tools: { sizes: [1, 3, 5, 8] } });
  assert.ok(four.steps.every((s) => s.tool === 'fill' || [1, 3, 5, 8].includes(s.size)) && four.score > 80, `${four.score}`);
  const box = { x: 5, y: 5, w: 160, h: 120 }, small = plan(image, {}, box);
  sound(small.steps, box);
  assert.ok(small.score > 70, `${small.score}`);
});

test('colours may come with names or without', () => {
  const black = picture(200, 140, (x, y) => (Math.hypot(x - 100, y - 70) < 40 ? [0, 0, 0] : [255, 255, 255]));
  assert.equal(plan(black, { tools: { colours: hand.SWATCHES } }).steps[0].swatch, 'Black');
  assert.deepEqual(plan(black).steps[0].rgb, [0, 0, 0]);
});

test('nothing to paint, next to nothing, and see-through', () => {
  assert.equal(plan(picture(200, 100, () => [255, 255, 255])).steps.length, 0);
  assert.equal(plan({ width: 60, height: 40, data: new Uint8ClampedArray(60 * 40 * 4) }).steps.length, 0, 'see-through is paper');
  for (const [w, h] of [[1, 1], [9, 7], [600, 4]]) sound(plan(picture(w, h, (x) => (x * 2 > w ? [0, 0, 200] : [200, 60, 0]))).steps);
});

test('the same picture is planned the same way twice', () => {
  const [a, b] = [plan(scene(), { seconds: 40 }), plan(scene(), { seconds: 40 })];
  assert.deepEqual(a.steps, b.steps);
});

test('a second look mends what went wrong, and leaves alone what is right', () => {
  const image = scene(), r = plan(image), seen = painted(r.steps), good = score(image, cut(seen, r.frame));
  // Somebody wiped over the roof and the sun, and the screenshot comes at another size.
  for (let y = 150; y < 300; y++) for (let x = 60; x < 620; x++) if (x < 220 || x > 420) seen.data.set([255, 255, 255], (y * BOX.w + x) * 4);
  const spoilt = score(image, cut(seen, r.frame)), more = touchUp(image, seen, BOX, { seconds: 40, tools: TOOLS });
  sound(more.steps);
  assert.ok(more.ms < 60000, `${more.ms}`);
  const after = score(image, cut(painted(more.steps, BOX, seen), r.frame));
  assert.ok(after > spoilt + (good - spoilt) * 0.7, `${spoilt} -> ${after}, it was ${good}`);
  const flat = badge(), f = plan(flat);
  assert.ok(touchUp(flat, painted(f.steps), BOX, { seconds: 30, tools: TOOLS }).steps.flatMap((s) => s.strokes).length < 12, 'there is nothing to do');
});

test('a second look at a picture whose plan he no longer has', () => {
  const image = badge(), blank = { width: BOX.w, height: BOX.h, data: new Uint8ClampedArray(BOX.w * BOX.h * 4).fill(255) };
  plan(scene(), { seconds: 20 });
  const more = touchUp(image, blank, BOX, { seconds: 60, tools: TOOLS });
  assert.ok(more.steps.length > 1);
  sound(more.steps);
});

test('a stray line across a finished picture is painted over, and a sliver at the edge is not left white', () => {
  const image = badge(), box = { ...BOX, w: 402, h: 400 }, r = plan(image, {}, box), seen = painted(r.steps, box);
  assert.deepEqual([r.frame.w, r.frame.h], [402, 400]);
  for (let x = 130; x < 270; x++) for (const y of [330, 331]) seen.data.set([244, 170, 40], (y * box.w + x) * 4);
  const more = touchUp(image, seen, box, { seconds: 30, tools: TOOLS }), after = painted(more.steps, box, seen);
  let left = 0;
  for (let x = 130; x < 270; x++) if (after.data[(330 * box.w + x) * 4] === 244) left++;
  assert.ok(left < 14, `${left} of 140 dots are left`);
});

test('his own drawings get their outlines last, in one dark colour', () => {
  const r = plan(badge(), { style: 'drawing' }), last = r.steps.at(-1);
  assert.equal(last.layer, 'line');
  assert.ok(last.rgb.every((v) => v < 60));
  assert.ok(!r.steps.slice(0, -1).some((s) => s.layer === 'line' && s.rgb.join() === last.rgb.join()));
});

test('a drawing in lines has one colour and leaves the paper white', () => {
  const r = plan(scene(), { style: 'line' }), seen = painted(r.steps);
  assert.equal(new Set(r.steps.map((s) => s.rgb.join())).size, 1);
  let white = 0;
  for (let i = 0; i < seen.data.length; i += 4) if (seen.data[i] === 255) white++;
  assert.ok(white > BOX.w * BOX.h * 0.6 && white < BOX.w * BOX.h * 0.995, `${white / BOX.w / BOX.h}`);
  assert.equal(touchUp(scene(), seen, BOX, { seconds: 20 }).steps.length, 0);
});
