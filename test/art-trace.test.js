'use strict';
// Do the strokes look like the picture? Measured by painting them and comparing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { trace, timeFor } = require('../src/main/art/trace');
const { look, calmPlace } = require('../src/main/art/check');
const hand = require('../src/main/art/hand');

const W = 300, H = 200;
const picture = (at, w = W, h = H) => {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) data.set([...at(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), 255], (y * w + x) * 4);
  return { data, width: w, height: h };
};
const disc = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 < r * r;
/** A sun over hills, a house with a door: soft sky, hard edges, small things. */
const scene = picture((x, y) => {
  if (disc(x, y, 230, 45, 24)) return [255, 214, 90];
  if (x > 60 && x < 120 && y > 95 && y < 150) return x > 82 && x < 98 && y > 118 ? [70, 40, 30] : [205, 70, 55];
  if (y > 95 - Math.abs(x - 90) * -0.9 && y > 60 + Math.abs(x - 90) * 0.9 && y < 96) return [90, 50, 45];
  if (y > 140 + 12 * Math.sin(x / 40)) return [70, 150, 80];
  return [110 + y * 0.7, 170 + y * 0.4, 235];
});
const drawing = picture((x, y) => {
  const ring = Math.abs(Math.hypot(x - 150, y - 100) - 60) < 1.6, bar = Math.abs(y - 100) < 1.5 && x > 100 && x < 200, eye = disc(x, y, 130, 80, 7);
  return ring || bar || eye ? [20, 20, 24] : [255, 255, 255];
});

/** Just enough of a painter for M, L, C and Z. */
function lines(d) {
  const out = [];
  let at = null, sub = null;
  for (const [, c, rest] of d.matchAll(/([MLCZl])([^MLCZl]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'M') out.push((sub = [(at = [n[0], n[1]])]));
    else if (c === 'L') sub.push((at = [n[0], n[1]]));
    else if (c === 'l') sub.push((at = [at[0] + n[0], at[1] + n[1]]));
    else if (c === 'C') {
      const [a, b, e, f, g, h] = n, [x, y] = at;
      for (let k = 1; k <= 6; k++) { const t = k / 6, u = 1 - t; sub.push([u ** 3 * x + 3 * u * u * t * a + 3 * u * t * t * e + t ** 3 * g, u ** 3 * y + 3 * u * u * t * b + 3 * u * t * t * f + t ** 3 * h]); }
      at = [g, h];
    } else sub.push(sub[0]);
  }
  return out;
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function paint(strokes, w = W, h = H) {
  const px = new Uint8Array(w * h * 3).fill(255);
  const put = (x, y, c) => x >= 0 && y >= 0 && x < w && y < h && px.set(c, (Math.floor(y) * w + Math.floor(x)) * 3);
  for (const s of strokes) {
    const subs = lines(s.d), c = rgb(s.color);
    if (s.fill) for (let y = 0; y < h; y++) {
      const xs = [];
      for (const p of subs) for (let i = 0; i < p.length; i++) {
        const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
        if (y1 > y + 0.5 !== y2 > y + 0.5) xs.push(x1 + ((y + 0.5 - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x <= xs[i + 1] - 0.5; x++) put(x, y, rgb(s.fill));
    }
    for (const p of subs) for (let i = 1; i < p.length; i++) {
      const [x1, y1] = p[i - 1], [x2, y2] = p[i], n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1))), r = s.width / 2;
      for (let k = 0; k <= n; k++) { const x = x1 + ((x2 - x1) * k) / n, y = y1 + ((y2 - y1) * k) / n; for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r + 0.1) put(x + u, y + v, c); }
    }
  }
  return px;
}
/** Mean difference per colour, 0 to 255. */
const apart = (px, image) => {
  let sum = 0;
  for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) sum += Math.abs(px[i * 3 + k] - image.data[i * 4 + k]);
  return sum / (W * H * 3);
};

test('a traced picture looks like the picture', () => {
  const t = trace(scene), all = paint(t.strokes);
  assert.equal(t.kind, 'shapes');
  const blank = apart(paint([]), scene);
  assert.ok(apart(all, scene) < 6, `too far from it: ${apart(all, scene).toFixed(1)} (blank paper ${blank.toFixed(1)})`);
  // The door, the sun: small things survive.
  for (const [x, y] of [[90, 135], [230, 45], [70, 110], [90, 80]]) for (let k = 0; k < 3; k++) assert.ok(Math.abs(all[(y * W + x) * 3 + k] - scene.data[(y * W + x) * 4 + k]) < 45, `wrong colour at ${x},${y}`);
  // It is worth watching: light pencil first, and most of the colour down by the middle.
  assert.ok(t.strokes[0].pencil && !t.strokes[0].fill, 'begins with a sketch');
  assert.ok(apart(paint(t.strokes.slice(0, Math.ceil(t.strokes.length * 0.6))), scene) < blank * 0.6);
});

test('a line drawing is followed line by line', () => {
  const t = trace(drawing);
  assert.equal(t.kind, 'lines');
  assert.ok(t.strokes.length < 14, `${t.strokes.length} strokes for a ring, a bar and a dot`);
  assert.ok(t.strokes.every((s) => !s.fill));
  assert.ok(apart(paint(t.strokes), drawing) < apart(paint([]), drawing) * 0.75);
});

test('watching has an end, and a few strokes do not crawl', () => {
  assert.ok(timeFor({ strokes: Array(5000).fill({}) }) <= 9000);
  assert.ok(timeFor({ strokes: [{}] }) <= 3000);
  const busy = picture((x, y) => { const v = ((x * 7919 + y * 104729) % 251); return [v, (v * 3) % 255, (v * 7) % 255]; });
  const t0 = Date.now(), t = trace(busy);
  assert.ok(Date.now() - t0 < 5000 && t.strokes.length < 3000, 'pure noise is no trap');
});

test('blank, pale and cut-off drawings are noticed', () => {
  assert.deepEqual(look(picture(() => [255, 255, 255])).faults, ['blank']);
  assert.ok(look(picture((x, y) => (disc(x, y, 150, 100, 60) ? [226, 230, 238] : [255, 255, 255]))).faults.includes('pale'));
  assert.ok(look(picture((x, y) => (disc(x, y, 10, 100, 60) ? [200, 40, 40] : null))).faults.includes('cut'));
  assert.deepEqual(look(drawing).faults, []);
  assert.deepEqual(look(scene).faults, []);
});

test('a calm place on a busy screen is found', () => {
  const grey = new Uint8Array(384 * 216);
  for (let y = 0; y < 216; y++) for (let x = 0; x < 384; x++) grey[y * 384 + x] = x > 230 ? 240 : (x * y) % 3 ? 30 : 230;
  const p = calmPlace(grey, 384, 216, { width: 100, height: 100 });
  assert.ok(p.x >= 228, `laid over the text at ${p.x}`);
});

// ------------------------------------------------------------- with the mouse ---
const BOX = { x: 100, y: 200, w: 900, h: 600 };
const ready = () => hand.plan(trace(scene, { colours: 9, size: 300, brush: false, hatch: 3, lines: false }), BOX, { lines: trace(scene, { lines: true, hatch: 2 }) });

test('the mouse stays on the canvas, and within time and number of strokes', () => {
  const plan = ready(), points = plan.steps.flatMap((s) => s.lines.flat());
  assert.ok(points.length > 50);
  for (const p of points) assert.ok(p.x > BOX.x && p.y > BOX.y && p.x < BOX.x + BOX.w && p.y < BOX.y + BOX.h && Number.isInteger(p.x));
  assert.ok(plan.ms <= 50e3);
  assert.ok(plan.steps.reduce((n, s) => n + s.lines.length, 0) <= 320);
  assert.equal(plan.steps.at(-1).outline, true, 'outlines come last');
  assert.ok(plan.steps.some((s) => s.swatch === 'Red' || s.swatch === 'Dark red') && plan.steps.some((s) => s.swatch === 'Green'));
});

const drive = async (extra = {}) => {
  let t = 0;
  const did = { strokes: 0, picks: [] };
  const r = await hand.draw(ready(), { now: () => t, front: () => 'paint', pick: async (n) => (did.picks.push(n), true), stroke: async () => (did.strokes++, (t += 120)), ...extra, did });
  return { ...r, did };
};

test('on a slow computer the colouring is cut short, never the lines', async () => {
  let t = 0, outlines = 0;
  const plan = ready(), last = plan.steps.filter((s) => s.outline).reduce((n, s) => n + s.lines.length, 0), all = new Map(plan.steps.flatMap((s) => s.lines.map((l) => [l, s.outline])));
  const r = await hand.draw(plan, { now: () => t, front: () => 1, pick: async () => (t += 900), stroke: async (p) => { t += 420; if (all.get(p)) outlines++; }, seconds: Math.ceil((last * 430 + 4000) / 1000) + 4 });
  assert.equal(r.cut, 'time');
  assert.ok(outlines >= last * 0.9, `${outlines} of ${last} outlines`);
});

test('drawing ends at once when stopped, when a window comes up, or when the user takes the mouse', async () => {
  const ctl = new AbortController();
  let n = 0;
  const a = await drive({ signal: ctl.signal, stroke: async () => ++n === 5 && ctl.abort() });
  assert.equal(n, 5);
  assert.equal(a.lines, 5);
  let m = 0;
  const b = await drive({ front: () => (m >= 4 ? 'message' : 'paint'), stroke: async () => m++ });
  assert.deepEqual([b.cut, m], ['window', 4]);
  // Between two lines the pointer rests, and that is when they take it.
  let k = 0;
  const seen = [], taken = () => { if (k >= 3) throw Object.assign(new Error('user'), { name: 'Aborted' }); };
  await assert.rejects(drive({ mine: taken, stroke: async () => k++, pick: async (c) => (seen.push([c, k]), true) }), /user/);
  assert.equal(k, 3, 'not one line more');
  assert.ok(seen.every(([, n]) => n < 3), 'and no colour is pressed');
  await assert.rejects(drive({ stroke: async () => { throw Object.assign(new Error('user'), { name: 'Aborted' }); } }), /user/);
});

test('he looks at his first line of each colour', async () => {
  const none = await drive({ seen: async () => 'nothing' });
  assert.deepEqual([none.cut, none.lines, none.did.strokes], ['nothing', 0, 1], 'no scribbling on with a tool that is no brush');
  let looks = 0;
  const again = await drive({ seen: async () => (++looks === 2 ? [255, 0, 0] : null) });
  assert.notEqual(again.did.picks[0], again.did.picks[1]);
  assert.equal(again.did.picks[2], again.did.picks[1], 'a colour that was not taken is pressed again');
  assert.equal(hand.rightColour([255, 160, 100], 'Orange'), true);
  assert.equal(hand.rightColour([90, 90, 90], 'Orange'), false);
  assert.equal(hand.rightColour([120, 120, 120], 'Black'), true);
});

test('colours go to the button that comes closest', () => {
  for (const [c, want] of [['#e8743b', 'Orange'], ['#2f8f4e', 'Green'], ['#241c2e', 'Black'], ['#8a5a3a', 'Brown'], ['#f4a6bd', 'Rose'], ['#3b46b8', 'Indigo']]) assert.equal(hand.swatchFor(c), want, c);
});

test('with a mouse that is slow the colour is cut short, never the lines', async () => {
  // Long straight strokes of colour, and lines round bends, whose close points take the mouse far longer than their length says.
  const fills = Array.from({ length: 40 }, (_, i) => ({ brush: true, color: '#ff7f27', size: 0.01, pts: [100, 100 + i * 12, 800, 110 + i * 12] }));
  const ring = (cx, cy, r) => ({ pts: Array.from({ length: 160 }, (_, i) => [cx + r * Math.cos(i / 25), cy + r * Math.sin(i / 25)]).flat() });
  const outlines = Array.from({ length: 14 }, (_, i) => ring(150 + (i % 7) * 100, i < 7 ? 200 : 420, 45));
  const p = hand.plan({ kind: 'photo', width: 900, height: 600, strokes: fills }, { x: 0, y: 0, w: 900, h: 600 }, { lines: { kind: 'lines', strokes: outlines } });
  const steps = (pts) => pts.slice(1).reduce((n, b, i) => n + Math.max(1, Math.ceil(Math.hypot(b.x - pts[i].x, b.y - pts[i].y) / 14)), 0);
  let clock = 0, colour = 0, black = 0, now = '';
  const done = await hand.draw(p, {
    now: () => clock, front: () => 1, pick: async (name) => ((now = name), (clock += 700), true),
    stroke: async (pts) => { clock += 130 + steps(pts) * 13; if (now === 'Black') black++; else colour++; },
  });
  assert.equal(black, p.steps.filter((x) => x.outline).flatMap((x) => x.lines).length, 'every line is there');
  assert.equal(black, 14);
  assert.ok(colour < 40 && done.cut === 'time', `${colour} strokes of colour`);
  assert.ok(clock <= 72000, `${clock}`);
});

test('a picture with more lines than there is time for still gets its colours', () => {
  const outlines = Array.from({ length: 400 }, (_, i) => ({ pts: Array.from({ length: 60 }, (_, j) => (j % 2 ? 20 + i : j * 14)), color: '#000000', size: 0.01 }));
  const fills = ['#ed1c24', '#00a2e8', '#22b14c'].map((color, i) => ({ brush: true, color, size: 0.3 - i / 10, pts: [20, 50 + i * 90, 800, 50 + i * 90, 20, 70 + i * 90] }));
  const some = { kind: 'photo', width: 900, height: 600, strokes: fills }, box = { x: 0, y: 0, w: 900, h: 600 }, lines = { kind: 'lines', strokes: outlines };
  const without = hand.plan(some, box, { lines }), shared = hand.plan(some, box, { lines, share: 0.35 });
  assert.equal(without.steps.length, 1, 'the lines alone took it all');
  assert.deepEqual(shared.steps.map((s) => s.outline), [false, false, false, true]);
  assert.ok(shared.ms > 40000 && shared.ms <= 50000, `what is left goes to more lines: ${shared.ms}`);
  const grey = hand.vivid({ width: 2, height: 1, data: Uint8ClampedArray.from([90, 90, 90, 255, 120, 80, 60, 255]) }).data;
  assert.ok(grey[0] === grey[1] && grey[1] === grey[2] && grey[4] - grey[6] > 80 && grey[7] === 255);
});

test('the frame of a selection is not taken for a line of his', async () => {
  const none = await drive({ seen: async () => [75, 77, 80] });
  assert.equal(none.cut, 'tool');
  assert.ok(none.did.strokes <= 2, 'found out with the first colour');
  assert.ok(!['Black', 'Gray-50%', 'Gray-25%'].includes(none.did.picks[0]), 'which is one that tells');
  const anyway = await drive({ seen: async () => [75, 77, 80], trust: true });
  assert.equal(anyway.cut, '');
});

test('the hand goes on to the nearest line, and does not lift where two lines meet', () => {
  const lines = [[100, 100, 200, 100], [700, 500, 800, 500], [200, 100, 200, 200], [810, 400, 803, 500], [200, 300, 200, 204]].map((pts) => ({ pts }));
  const p = hand.plan({ kind: 'photo', width: 900, height: 600, strokes: [] }, { x: 0, y: 0, w: 912, h: 612 }, { lines: { kind: 'lines', strokes: lines } }), [{ lines: drawn, ms }] = p.steps;
  assert.equal(drawn.length, 2, 'five lines in two strokes');
  assert.ok(drawn.flat().length >= 8 && ms.every((v) => v > 130));
  assert.equal(p.left, 0);
  assert.ok(Math.abs(p.ms - 700 - ms.reduce((a, b) => a + b, 0)) <= 1);
});
