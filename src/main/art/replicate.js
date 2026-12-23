'use strict';
// Draws a picture after another one. It works as at an easel: the rough shapes
// first, then the large areas, then smaller and smaller strokes, each where the
// drawing is still least like the original and running along what is seen there.
// Every stroke is tried out on paper that is only imagined (surface.js), and one
// that brings nothing is not drawn. Pure arithmetic, no model.
const { lab, hex } = require('./colour');
const { trace, shrink, planes, thin, walk, curve, simplify, isLineArt } = require('./trace');
const { shapes, colourAt } = require('./shapes');
const { Surface, flat, blur, r1 } = require('./surface');

const MEDIA = ['paint', 'oil', 'pencil', 'colourpencil', 'ink', 'watercolour', 'flat', 'lines'];
const MOST = 5600; // strokes; the board takes 6000
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hexOf = (c, alpha = 1) => hex(...c) + (alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, '0') : '');
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** The same chance every time, so that a picture can be drawn again just as it was. */
function chance(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lays a picture with clear parts on paper: on dark paper when it is nearly white itself. */
function onPaper(image) {
  const { data, width, height } = image;
  let clear = 0, light = 0, seen = 0;
  for (let i = 0; i < data.length; i += 4 * 7) {
    if (data[i + 3] < 250) clear++;
    if (data[i + 3] > 60) (seen++, (light += 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]));
  }
  if (!clear) return { image, paper: [255, 255, 255] };
  const paper = seen && light / seen > 225 ? [43, 45, 58] : [255, 255, 255], out = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    for (let c = 0; c < 3; c++) out[i + c] = data[i + c] * a + paper[c] * (1 - a);
    out[i + 3] = 255;
  }
  return { image: { data: out, width, height }, paper };
}

/**
 * Which way things run at each place (along an edge, never across it), and how
 * much there is to see: edges, and above all the small dark and light marks that
 * make a face or a word.
 */
function survey(small) {
  const { w, h } = small, p = planes(small), { L, A, B } = p, xx = new Float32Array(w * h), yy = xx.slice(), xy = xx.slice(), edge = xx.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    for (const [c, k] of [[L, 1], [A, 1.6], [B, 1.6]]) {
      const gx = k * (c[i + 1 - w] + 2 * c[i + 1] + c[i + 1 + w] - c[i - 1 - w] - 2 * c[i - 1] - c[i - 1 + w]), gy = k * (c[i + w - 1] + 2 * c[i + w] + c[i + w + 1] - c[i - w - 1] - 2 * c[i - w] - c[i - w + 1]);
      xx[i] += gx * gx; yy[i] += gy * gy; xy[i] += gx * gy;
    }
    edge[i] = Math.sqrt(xx[i] + yy[i]);
  }
  const near = [xx, yy, xy].map((v) => blur(v, w, h, 1, 2)), wide = [xx, yy, xy].map((v) => blur(v, w, h, Math.round(Math.max(w, h) / 70), 2)), turn = new Float32Array(w * h), sure = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const strong = near[0][i] + near[1][i] > 0.004, s = strong ? near : wide, a = s[0][i], b = s[1][i], c = s[2][i];
    turn[i] = 0.5 * Math.atan2(2 * c, a - b) + Math.PI / 2;
    sure[i] = Math.hypot(a - b, 2 * c) / (a + b + 1e-5);
  }
  const soft = blur(L, w, h, Math.max(2, Math.round(Math.max(w, h) / 90)), 2), weight = new Float32Array(w * h), mark = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const skin = A[i] > 0.02 && A[i] < 0.12 && B[i] > 0.015 && B[i] < 0.13 && L[i] > 0.4 && L[i] < 0.93 ? 1 : 0;
    mark[i] = skin;
    weight[i] = 1 + Math.min(1.6, edge[i] * 1.5) + Math.min(1.5, Math.abs(L[i] - soft[i]) * 8);
  }
  // Where skin lies all around, small things are eyes and a mouth.
  const face = blur(mark, w, h, Math.max(2, Math.round(Math.max(w, h) / 45)), 2);
  for (let i = 0; i < w * h; i++) weight[i] *= 1 + 0.7 * clamp((face[i] - 0.35) * 2.5, 0, 1);
  return { ...p, turn, sure, edge, weight };
}

/** Follows the lie of the picture from one place, both ways, as long as the colour stays. */
function follow(s, small, x, y, { reach, step, loose, lean = null }) {
  const { w, h } = small, i0 = Math.floor(y) * w + Math.floor(x), L0 = s.L[i0], A0 = s.A[i0], B0 = s.B[i0], both = [];
  for (const way of [0, Math.PI]) {
    const out = [];
    let px = x, py = y, at = (lean === null || s.sure[i0] > 0.55 ? s.turn[i0] : lean) + way;
    for (let len = 0; len < reach; len += step) {
      const i = Math.floor(py) * w + Math.floor(px), own = lean === null || s.sure[i] > 0.55 ? s.turn[i] : lean, diff = Math.atan2(Math.sin(own - at), Math.cos(own - at)), to = Math.cos(diff) < 0 ? own + Math.PI : own;
      at += clamp(Math.atan2(Math.sin(to - at), Math.cos(to - at)), -0.7, 0.7) * (0.35 + 0.65 * s.sure[i]);
      const nx = px + Math.cos(at) * step, ny = py + Math.sin(at) * step;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) break;
      const j = Math.floor(ny) * w + Math.floor(nx);
      if (Math.hypot(s.L[j] - L0, 1.5 * (s.A[j] - A0), 1.5 * (s.B[j] - B0)) > loose) break;
      out.push((px = nx), (py = ny));
    }
    both.push(out);
  }
  const back = [];
  for (let k = both[1].length - 2; k >= 0; k -= 2) back.push(both[1][k], both[1][k + 1]);
  return back.concat(x, y, both[0]);
}

/** Goes over places tile by tile, to and fro, as a hand does that stays where it is for a while. */
function wander(places, w, h, tiles) {
  const size = Math.max(w, h) / tiles, across = Math.ceil(w / size), at = (p) => { const u = Math.floor(p.x / size), v = Math.floor(p.y / size); return v * across + (v % 2 ? across - 1 - u : u); };
  return places.sort((a, b) => at(a) - at(b) || b.err - a.err);
}

/**
 * One brush: looks where the drawing is furthest from the original and puts its strokes there.
 * @param o { width, count, alpha, reach, loose, least, tiles, lean, colours(rgb) → rgb, jitter }
 */
function pass(surface, s, small, strokes, o, rnd) {
  const { w, h } = small, cell = Math.max(1.5, o.width * (o.gap || 0.8)), cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), places = [];
  for (let v = 0; v < rows; v++) for (let u = 0; u < cols; u++) {
    const x0 = Math.floor(u * cell), x1 = Math.min(w, Math.max(x0 + 1, Math.floor((u + 1) * cell))), y0 = Math.floor(v * cell), y1 = Math.min(h, Math.max(y0 + 1, Math.floor((v + 1) * cell))), skip = Math.max(1, Math.floor(cell / 6));
    let err = 0, top = -1, x = x0, y = y0, n = 0;
    for (let b = y0; b < y1; b += skip) for (let a = x0; a < x1; a += skip) {
      const e = surface.off(b * w + a);
      err += e; n++;
      if (e > top) (top = e), (x = a), (y = b);
    }
    if (n) places.push({ x: x + 0.5, y: y + 0.5, err: (err / n) * (o.width < 4 ? 1 : cell * cell / 16) });
  }
  places.sort((a, b) => b.err - a.err);
  const some = wander(places.slice(0, Math.round(o.count * 1.7)).filter((p) => p.err > o.least), w, h, o.tiles || 6);
  let left = o.count;
  for (const p of some) {
    if (!left) break;
    const i = Math.floor(p.y) * w + Math.floor(p.x);
    if (surface.off(i) < o.least) continue; // a neighbour has done it already
    const step = Math.max(1, o.width * 0.6), points = follow(s, small, p.x, p.y, { reach: o.reach, step, loose: o.loose, lean: typeof o.lean === 'function' ? o.lean(i) : o.lean ?? null });
    let done = false;
    for (const [pts, width] of [[points, o.width], [points, o.width * 0.6]]) {
      const n = surface.mask(pts, width);
      let color = surface.best(o.alpha);
      if (color && o.colours) color = o.colours(color, i);
      if (color && o.jitter) { const j = (rnd() - 0.5) * o.jitter; color = color.map((c) => clamp(Math.round(c + j), 0, 255)); }
      const { good, harm } = color ? surface.gain(color, o.alpha) : { good: 0, harm: 1 };
      if (good - harm > o.least * n * (o.worth ?? 0.25) && harm < good * (o.spoil ?? 0.3)) {
        surface.lay(color, o.alpha);
        strokes.push({ pts, width, color, alpha: o.alpha });
        done = true;
      }
      surface.clean();
      if (done || width < 1.2) break;
    }
    if (done) left--;
  }
}

const finished = (s, k) => {
  const p = s.pts.length > 4 ? simplify(s.pts, 0.35, false) : s.pts;
  return { d: p.length < 4 ? `M${r1(p[0] * k)} ${r1(p[1] * k)}l0.1 0` : curve(p, false, k), color: hexOf(s.color, s.alpha), width: r1(Math.max(0.5, s.width * k)), pts: p.map((v) => v * k), ...(s.brush ? { brush: true } : {}) };
};

/** Shapes from trace.js, put on the imagined paper as well. */
function layShapes(surface, shapes, k) {
  for (const s of shapes) {
    const parts = flat(s.d).map((p) => p.map((v) => v / k));
    if (s.fill) surface.fill(parts, typeof s.fill === 'string' ? rgbOf(s.fill) : (x, y) => colourAt(s.fill, x * k, y * k));
    for (const p of s.width ? parts : []) surface.mask(s.fill ? p.concat(p[0], p[1]) : p, s.width / k), surface.lay(rgbOf(s.color), 1), surface.clean();
  }
}

// ----------------------------------------------------------------- media ---
const each = (rows, o, big) => rows.map(([width, count, alpha, reach, loose, least, spoil, more]) => ({ width: width * big * o.bold, count: Math.round(count * o.detail), alpha, reach: reach * big * o.bold, loose, least: least / Math.max(0.6, o.detail), spoil, ...more }));
const scale = ({ w, h }) => Math.max(w, h) / 640;

/** As close as strokes come: shapes with crisp borders, then strokes from broad to fine over what is still wrong. */
function painted({ small, s, k, rnd }, o) {
  const first = shapes(small, { k }).strokes, surface = new Surface(small, s.weight), out = [];
  layShapes(surface, first, k);
  for (const step of each([[34, 60, 0.4, 90, 0.08, 40, 0.06, { worth: 0.6 }], [18, 180, 0.5, 60, 0.07, 30, 0.08, { worth: 0.6 }], [9, 480, 0.7, 40, 0.07, 26, 0.15], [4.6, 900, 0.85, 26, 0.08, 30, 0.2], [2.4, 1500, 0.95, 18, 0.1, 40, 0.28], [1.3, 1900, 1, 14, 0.12, 60, 0.35]], o, scale(small))) pass(surface, s, small, out, step, rnd);
  return { strokes: first.concat(out.map((x) => finished(x, k))) };
}

/** Oil: a toned ground, thick strokes along the form, and the hairs of the brush in the broad ones. */
function oiled({ small, s, k, rnd }, o) {
  const { w, h } = small, mean = [0, 1, 2].map((c) => { let n = 0; for (let i = c; i < small.px.length; i += 4) n += small.px[i]; return n / (w * h); }), ground = mean.map((v, c) => v * 0.72 + [26, 14, 4][c]);
  const surface = new Surface(small, s.weight, ground), out = [], first = shapes(small, { k, colours: 14, most: 60, soft: 90, round: 2 }).strokes; // blocked in, thin and flat
  layShapes(surface, first, k);
  for (let i = 0; i < surface.px.length; i++) surface.px[i] += surface.px[i] > 127 ? -9 : 9; // thin paint wants another coat everywhere
  for (const step of each([[40, 130, 0.92, 120, 0.09, 30, 0.35, { jitter: 14, worth: 0.1, gap: 0.6 }], [22, 420, 0.92, 90, 0.09, 30, 0.35, { jitter: 16, worth: 0.1, gap: 0.6 }], [12, 900, 0.95, 60, 0.09, 40, 0.5, { jitter: 14 }], [6.5, 1100, 0.95, 40, 0.09, 60, 0.45, { jitter: 10 }], [3.4, 900, 0.95, 26, 0.1, 110, 0.4, { jitter: 6 }], [1.9, 700, 1, 18, 0.12, 220, 0.4]], o, scale(small))) pass(surface, s, small, out, step, rnd);
  const strokes = first;
  for (const x of out) {
    strokes.push(finished(x, k));
    if (x.width < 9 * scale(small) || x.pts.length < 10) continue;
    for (const [side, light] of [[-0.27, 16], [0.24, -15], [0.02, 8]]) {
      const p = beside(x.pts, side * x.width + (rnd() - 0.5) * 2);
      strokes.push(finished({ pts: p.slice(2, -2), width: x.width * 0.11, color: x.color.map((v) => clamp(Math.round(v + light), 0, 255)), alpha: 0.4 }, k));
    }
  }
  return { strokes, paper: ground };
}

/** A line that keeps its distance from another one. */
function beside(p, away) {
  const out = [];
  for (let i = 0; i < p.length; i += 2) {
    const a = Math.max(0, i - 2), b = Math.min(p.length - 2, i + 2), dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], len = Math.hypot(dx, dy) || 1;
    out.push(p[i] - (dy / len) * away, p[i + 1] + (dx / len) * away);
  }
  return out;
}

/** What is left of a picture in one colour on paper: light parts stay bare. */
function greyed(small, paper, floor = 30) {
  const { px, w, h } = small, l = new Float32Array(w * h), hist = new Uint32Array(256), out = new Float32Array(px.length);
  for (let i = 0; i < w * h; i++) (l[i] = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2]), hist[l[i] | 0]++;
  const at = (part) => { let n = 0, v = 0; while (v < 255 && (n += hist[v]) < part * w * h) v++; return v; }, lo = at(0.01), hi = Math.max(lo + 40, at(0.95));
  for (let i = 0; i < w * h; i++) {
    const t = clamp((l[i] - lo) / (hi - lo), 0, 1) ** 0.85;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = floor + (paper[c] - floor) * t;
    out[i * 4 + 3] = 1;
  }
  return { ...small, px: out };
}

/** Pencil: a light sketch, soft tone in even layers, hatching that turns with the form, then the darks pressed in. */
function pencilled({ small, s, k, rnd }, o) {
  const { w, h } = small, f = scale(small), paper = [252, 250, 245], lead = [50, 48, 55], goal = o.colour ? small : greyed(small, paper, 34), surface = new Surface(goal, s.weight, paper), out = [];
  const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b, paler = (c, i) => (light(c) > light(surface.px.subarray(i * 3, i * 3 + 3)) + 4 ? null : c), color = o.colour ? paler : () => lead;
  for (const x of outlines(small, s, 0.026)) lay(surface, out, { pts: x.pts, width: 1.15 * f * o.bold, color: o.colour ? [96, 86, 98] : lead, alpha: 0.5 });
  const bare = new Float32Array(w * h); // how much of the paper shows: strong colour needs pencil as much as dark does
  for (let i = 0; i < w * h; i++) bare[i] = Math.min(goal.px[i * 4], goal.px[i * 4 + 1], goal.px[i * 4 + 2]) / 250;
  const tone = blur(bare, w, h, 1, 2), a = o.colour ? 0.55 : 0.2, layers = o.colour ? [[-0.95, 1, 0.92], [-0.7, 1, 0.66], [-1.2, 0.9, 0.36]] : [[-0.95, 1, 0.9], [-0.78, 0.95, 0.72], [-1.15, 0.9, 0.55], [-0.62, 0.85, 0.4], [-1, 0.8, 0.25]];
  let hatches, near = 0.07, gap = (o.colour ? 2.7 : 2.3) * f * o.bold / Math.sqrt(o.detail);
  do {
    hatches = layers.map(([turn, wide, below]) => hatching(tone, w, h, { turn, gap: gap * wide, below, vary: 0.07, trim: gap * 0.5, shortest: 4, same: o.colour ? s : null, near }, rnd));
    if (hatches.reduce((n, l) => n + l.length, 0) <= 4200) break;
    near = Math.min(0.13, near * 1.2);
    gap *= 1.09;
  } while (true);
  hatches.forEach((some, n) => {
    for (const { p } of wander(some.map((q) => ({ p: q, x: q[0], y: q[1], err: 0 })), w, h, 5)) {
      const x = { pts: p, width: gap * layers[n][1] * 1.08, alpha: a * (0.85 + rnd() * 0.3) }, i = Math.floor((p[1] + p[3]) / 2) * w + Math.floor((p[0] + p[2]) / 2);
      surface.mask(p, x.width);
      x.color = o.colour ? surface.best(x.alpha) : lead;
      surface.clean();
      if (color(x.color, i)) lay(surface, out, x);
    }
  });
  for (const step of each([[2.6, 700, Math.min(0.75, a * 1.4), 30, 0.12, 60, 0.35, { gap: 0.9 }], [1.6, 1000, Math.min(0.85, a * 1.9), 22, 0.12, 80, 0.35, { gap: 1.1 }], [1.2, 900, 0.85, 16, 0.14, 200, 0.35, { gap: 1.4 }]], o, f)) pass(surface, s, goal, out, { ...step, colours: color, lean: -0.95, tiles: 5 }, rnd);
  return { strokes: out.map((x) => finished(x, k)), paper };
}
function lay(surface, out, x) {
  surface.mask(x.pts, x.width);
  surface.lay(x.color, x.alpha);
  surface.clean();
  out.push(x);
}

/** The lines that a pen would draw: where it is darker than all around. @returns [{ pts, wide: half the width at each point }], long ones first */
function outlines({ w, h }, { L, A, B }, least = 0.02) {
  const f = scale({ w, h }), a = blur(L, w, h, 1, 2), b = blur(L, w, h, Math.round(3.4 * f), 2), ca = [A, B].map((c) => blur(c, w, h, 1, 2)), mark = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    let step = 0; // a border between two colours of the same lightness is seen as well
    for (const c of ca) step += Math.abs(c[i + 2] - c[i - 2]) + Math.abs(c[i + 2 * w] - c[i - 2 * w]);
    if (b[i] - a[i] + step * 0.12 > least + 0.012) mark[i] = 1;
  }
  // Where a light thing ends before a dark one there is a line as well, on the very border.
  const rise = new Float32Array(w * h), way = new Uint8Array(w * h);
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x;
    let gx = 0, gy = 0;
    for (const [c, m] of [[a, 1], [ca[0], 1.7], [ca[1], 1.7]]) { const u = m * (c[i + 1] - c[i - 1]), v = m * (c[i + w] - c[i - w]); if (Math.hypot(u, v) > Math.hypot(gx, gy)) (gx = u), (gy = v); }
    rise[i] = Math.hypot(gx, gy);
    way[i] = Math.round(((Math.atan2(gy, gx) + Math.PI) / Math.PI) * 4) % 4;
  }
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const i = y * w + x, d = [1, w + 1, w, w - 1][way[i]];
    if (rise[i] < least * 2.6 || rise[i] < rise[i - d] || rise[i] < rise[i + d]) continue;
    let near = false;
    for (let q = -3; q <= 3 && !near; q++) near = b[i + q * d] - a[i + q * d] > least + 0.012; // the pen has been there already
    if (!near) mark[i] = mark[i + 1] = mark[i + w] = mark[i + w + 1] = 1;
  }
  const deep = blur(mark, w, h, 2, 1), bones = thin(mark, w, h);
  return walk(bones, w).filter((l) => l.length > 9 * f).map((l) => {
    const pts = [], wide = [];
    for (let i = 0; i < l.length; i += i + 3 < l.length || i === l.length - 1 ? 3 : l.length - 1 - i) {
      let x = 0, y = 0, n = 0, d = 0;
      for (let j = Math.max(0, i - 3); j <= Math.min(l.length - 1, i + 3); j++) (x += l[j] % w), (y += (l[j] / w) | 0), (d += deep[l[j]] * (0.55 + 5 * Math.max(0, b[l[j]] - a[l[j]]))), n++;
      pts.push(x / n + 0.5, y / n + 0.5);
      wide.push(d / n);
      if (i === l.length - 1) break;
    }
    return { pts, wide };
  }).filter((x) => x.pts.length >= 4).sort((p, q) => q.pts.length - p.pts.length);
}

/** A line of the pen: thin where it starts and ends, broad where it presses. It is one shape, gone round and filled. */
function ribbon({ pts, wide }, k, color, most, ends = true) {
  const n = wide.length, left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1], len = Math.hypot(dx, dy) || 1, r = clamp(wide[i] * most, 0.35, most) * (ends ? Math.min(1, 0.3 + Math.min(i, n - 1 - i) * 0.35) : 1);
    left.push(pts[i * 2] - (dy / len) * r, pts[i * 2 + 1] + (dx / len) * r);
    right.unshift(pts[i * 2] + (dy / len) * r, pts[i * 2 + 1] - (dx / len) * r);
  }
  return { d: curve(left.concat(right), true, k), color, width: r1(0.5 * k), fill: color, pts: pts.map((v) => v * k) };
}

/** Lines side by side wherever it is darker than `below`. @param same a survey, for lines that end where the colour changes */
function hatching(tone, w, h, { turn, gap, below, shortest = 7, same = null, near = 0.07, vary = 0, trim = 0 }, rnd) {
  const ux = Math.cos(turn), uy = Math.sin(turn), reach = Math.hypot(w, h) / 2, out = [];
  for (let v = -reach; v < reach; v += gap) {
    let run = null, from = 0;
    const shift = (rnd() - 0.5) * gap * 0.35, dark = below + (rnd() - 0.5) * vary * 2;
    for (let u = -reach; u <= reach; u += 1.5) {
      const x = w / 2 + u * ux - (v + shift) * uy, y = h / 2 + u * uy + (v + shift) * ux, i = Math.floor(y) * w + Math.floor(x);
      const on = x >= 1 && y >= 1 && x < w - 1 && y < h - 1 && tone[i] < dark;
      if (run && (!on || (same && Math.hypot(same.L[i] - same.L[from], 1.5 * (same.A[i] - same.A[from]), 1.5 * (same.B[i] - same.B[from])) > near))) {
        const e = trim * (0.6 + rnd() * 0.8);
        if (Math.hypot(run[2] - run[0], run[3] - run[1]) > shortest) out.push([run[0] + ux * e, run[1] + uy * e, run[2] - ux * e, run[3] - uy * e]);
        run = null;
      }
      if (!on) continue;
      if (!run) (run = [x, y, x, y]), (from = i);
      (run[2] = x), (run[3] = y);
    }
  }
  return out;
}

/** Pen and ink: lines of varying weight, tone from hatching laid crosswise, solid blacks. */
function inked({ small, s, k, rnd }, o) {
  const { w, h } = small, f = scale(small), black = '#1d1b26', paper = [253, 251, 246], grey = greyed(small, [255, 255, 255], 0), tone = blur(Float32Array.from({ length: w * h }, (_, i) => grey.px[i * 4] / 255), w, h, 1, 2), strokes = [];
  const lines = outlines(small, s, 0.014 / o.detail).slice(0, Math.round(900 * o.detail));
  for (const x of lines) strokes.push(ribbon(x, k, black, 2.2 * f * o.bold));
  if (o.tone !== false) {
    const g = 5.4 * f * (0.6 + 0.4 * o.bold) / Math.sqrt(o.detail), rows = [[-0.8, g, 0.56], [0.75, g, 0.38], [-0.05, g * 0.9, 0.24], [-0.8, g * 0.42, 0.13]];
    for (const [turn, gap, below] of rows) for (const p of wander(hatching(tone, w, h, { turn, gap, below }, rnd).map((p) => ({ p, x: p[0], y: p[1], err: 0 })), w, h, 4)) strokes.push(finished({ pts: p.p, width: (below < 0.2 ? 1.5 : 0.95) * f * o.bold, color: [29, 27, 38], alpha: 1 }, k));
  }
  return { strokes: strokes.concat(blacks(small, s, lines, o, rnd).map((x) => finished(x, k))), paper };
}

/** The small solid blacks: pupils, nostrils, letters. */
function blacks(small, s, lines, o, rnd) {
  const { w, h, px } = small, f = scale(small), soft = blur(s.L, w, h, Math.round(9 * f), 2), goal = new Float32Array(px.length), out = [];
  for (let i = 0; i < w * h; i++) goal[i * 4] = goal[i * 4 + 1] = goal[i * 4 + 2] = s.L[i] < 0.45 && s.L[i] < soft[i] - 0.13 ? 28 : 253;
  const surface = new Surface({ px: goal, w, h }, new Float32Array(w * h).fill(1), [253, 253, 253]);
  for (const x of lines) surface.mask(x.pts, 1.6 * f), surface.lay([28, 28, 28], 1), surface.clean();
  for (const step of each([[3.2, 400, 1, 10, 0.2, 9000, 0.3], [1.5, 700, 1, 9, 0.2, 9000, 0.35]], { ...o, detail: 1 }, f)) pass(surface, s, small, out, { ...step, colours: (c, i) => (goal[i * 4] < 100 ? [29, 27, 38] : null) }, rnd);
  return out;
}

/** Watercolour: washes that let the paper through and are darker along their rim, more of them where it is deep, a few lines at the end. */
function watered({ small, s, k, rnd }, o) {
  const paper = [254, 252, 247], { w, h } = small, f = scale(small), surface = new Surface(small, s.weight, paper), strokes = [];
  const thinned = (c, a) => c.map((v, i) => clamp((v - (1 - a) * paper[i]) / a, 0, 255)); // what has to be on the brush for it to look like `c` on the paper
  const areas = shapes(small, { k, colours: 16, most: Math.round(130 * o.detail), smallest: 3e-4, soft: 30, open: true, round: 3 }).areas;
  for (const { stroke, parts } of areas) {
    const c = rgbOf(stroke.color), run = typeof stroke.fill === 'string' ? null : stroke.fill, over = (from, how, alpha) => (from.from ? { ...from, from: hexOf(how(rgbOf(from.from)), alpha), to: hexOf(how(rgbOf(from.to)), alpha) } : hexOf(how(c), alpha));
    const pale = (q) => thinned(q.map((v) => v + (255 - v) * 0.2), 0.72);
    const wet = (p, r) => { const a = rnd() * 6, b = rnd() * 6; return p.map((v, i) => v + r * (Math.sin(i * 0.11 + a) + Math.sin(i * 0.31 + b) * 0.5)); };
    for (const [alpha, how, r] of [[0.72, pale, 0.5], [0.18, (q) => q.map((v) => v * 0.86), 2.2]]) {
      const own = parts.map((p) => wet(p, r * f));
      surface.fill(own, run ? (x, y) => how(colourAt(run, x * k, y * k)) : how(c), alpha);
      strokes.push({ d: own.map((p) => curve(p, true, k)).join(''), color: hexOf(c.map((v) => v * 0.72), 0.26), width: alpha > 0.5 ? r1(1.7 * f * k) : 0, fill: over(run || {}, how, alpha), rim: true, pts: own[0].map((v) => v * k) });
    }
  }
  const out = [], deeper = (c, i) => { const now = surface.px.subarray(i * 3, i * 3 + 3); return 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2] > 0.3 * now[0] + 0.59 * now[1] + 0.11 * now[2] - 3 ? null : c; };
  for (const step of each([[11, 260, 0.3, 46, 0.06, 90, 0.12, { worth: 0.8 }], [5.5, 600, 0.5, 30, 0.09, 90, 0.2], [2.8, 700, 0.62, 20, 0.1, 130, 0.25], [1.5, 700, 0.8, 16, 0.12, 200, 0.3]], o, f)) pass(surface, s, small, out, { ...step, colours: deeper }, rnd);
  return { strokes: strokes.concat(out.map((x) => finished(x, k))), paper };
}

/** Flat and clean, as for a print: few colours, smooth borders, and the small things that matter. */
function flattened({ small, s, k, rnd }, o) {
  const first = shapes(small, { k, colours: Math.round(13 * Math.sqrt(o.detail)), most: Math.round(220 * o.detail / o.bold), smallest: 1.1e-4 * o.bold, soft: 8, even: true, round: 3 }).strokes, surface = new Surface(small, s.weight), out = [];
  layShapes(surface, first, k);
  for (const step of each([[4.6, 160, 1, 24, 0.08, 420, 0.15], [2.4, 320, 1, 18, 0.09, 500, 0.2], [1.4, 420, 1, 14, 0.1, 600, 0.25]], o, scale(small))) pass(surface, s, small, out, step, rnd);
  return { strokes: first.concat(out.map((x) => finished(x, k))) };
}

/** A drawing that consists of lines is followed line by line, then put right where it differs. */
function followed({ whole, small, s, k, rnd }, o) {
  const first = trace(whole, { lines: true, size: 900 }).strokes, surface = new Surface(small, s.weight, o.paper), out = [];
  layShapes(surface, first, k);
  for (const step of each([[3, 300, 1, 18, 0.12, 300, 0.2], [1.4, 900, 1, 14, 0.12, 300, 0.3]], o, scale(small))) pass(surface, s, small, out, step, rnd);
  return { kind: 'lines', strokes: first.concat(out.map((x) => finished(x, k))) };
}
const DRAW = { paint: painted, oil: oiled, pencil: pencilled, colourpencil: (x, o) => pencilled(x, { ...o, colour: true }), ink: inked, lines: (x, o) => inked(x, { ...o, tone: false }), watercolour: watered, flat: flattened };

/**
 * @param image { data: RGBA bytes, width, height }
 * @param options { medium: one of MEDIA, detail: 0.4 to 2.5, bold: how broad the brush is, 1 as usual, colour: false for grey, seed }
 * @returns as trace() does, with `medium` and the `paper` that it is drawn on
 */
function replicate(image, { medium = 'paint', detail = 1, bold = 1, colour = true, seed = 7, size = 640 } = {}) {
  const { image: whole, paper } = onPaper(image), rnd = chance(seed);
  let small = shrink(whole, size);
  if (!colour) small = { ...small, px: small.px.map((v, i) => (i % 4 === 3 ? v : 0.3 * small.px[i - (i % 4)] + 0.59 * small.px[i - (i % 4) + 1] + 0.11 * small.px[i - (i % 4) + 2])) };
  const o = { detail: clamp(detail, 0.3, 2.5), bold: clamp(bold, 0.5, 3), colour: false, paper }, as = MEDIA.includes(medium) ? medium : 'paint';
  const drawing = ['paint', 'ink', 'lines', 'pencil'].includes(as) && isLineArt(planes(small));
  const r = (drawing ? followed : DRAW[as])({ whole, small, s: survey(small), k: small.k, rnd }, o);
  return { width: image.width, height: image.height, kind: r.kind || 'shapes', medium: as, paper: hexOf((r.paper || paper).map(Math.round)), strokes: r.strokes.slice(0, MOST) };
}

const timeFor = ({ strokes }) => Math.round(clamp(3500 + strokes.length * 2.6, 4500, 16000));
module.exports = { replicate, timeFor, MEDIA };
