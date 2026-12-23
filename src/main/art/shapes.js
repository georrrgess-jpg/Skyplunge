'use strict';
// The areas of a picture as a painter blocks them in: whole things, each with the
// light running over it, instead of the many steps that a soft sky falls into.
const { rgb } = require('./colour');
const { planes, calm, noise, palette, label, settle, regions, outlines, smoothed, simplify, curve } = require('./trace');
const { r1 } = require('./surface');

const hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** Sums over an area from which a colour that changes evenly across it can be worked out; two areas together are just the sums together. */
const sums = () => new Float64Array(18);
function count(s, x, y, px, i) {
  s[0]++; s[1] += x; s[2] += y; s[3] += x * x; s[4] += x * y; s[5] += y * y;
  for (let c = 0; c < 3; c++) { const v = px[i * 4 + c]; s[6 + c] += v; s[9 + c] += x * v; s[12 + c] += y * v; s[15 + c] += v * v; }
}
/** The best even run of colour: its middle, its slope across and down, and what it leaves wrong per pixel. */
function fit(s) {
  const n = s[0], mx = s[1] / n, my = s[2] / n, xx = s[3] / n - mx * mx + 0.3, xy = s[4] / n - mx * my, yy = s[5] / n - my * my + 0.3, det = xx * yy - xy * xy, at = [], gx = [], gy = [];
  let left = 0;
  for (let c = 0; c < 3; c++) {
    const m = s[6 + c] / n, xv = s[9 + c] / n - mx * m, yv = s[12 + c] / n - my * m, a = n > 30 && det > 1e-3 ? (xv * yy - yv * xy) / det : 0, b = n > 30 && det > 1e-3 ? (yv * xx - xv * xy) / det : 0;
    at.push(m); gx.push(a); gy.push(b);
    left += Math.max(0, s[15 + c] / n - m * m - a * xv - b * yv);
  }
  return { n, mx, my, at, gx, gy, left: left / 3 };
}

/** Joins neighbours as long as one even run of colour explains both of them. */
function join(id, list, small, soft) {
  const { px, w, h } = small, all = list.map((r) => (r ? sums() : null)), up = list.map((_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < w * h; i++) if (id[i] >= 0 && all[id[i]]) count(all[id[i]], i % w, (i / w) | 0, px, i);
  const near = new Map(), key = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  const meet = (i, j) => {
    const a = id[i], b = id[j];
    if (a < 0 || b < 0 || a === b) return;
    const k = key(a, b), e = near.get(k) || near.set(k, [0, 0]).get(k);
    e[0]++;
    for (let c = 0; c < 3; c++) e[1] += (px[i * 4 + c] - px[j * 4 + c]) ** 2 / 3;
  };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = y * w + x; meet(i, i + 1); meet(i, i + w); }
  const pairs = [...near].map(([k, [n, d]]) => ({ a: Math.floor(k / 65536), b: k % 65536, step: d / n })).sort((p, q) => p.step - q.step);
  for (let round = 0; round < 3; round++) for (const p of pairs) {
    const a = root(p.a), b = root(p.b);
    if (a === b || p.step > soft * 9) continue;
    const both = all[a].map((v, i) => v + all[b][i]), f = fit(both), A = fit(all[a]), B = fit(all[b]), was = (A.left * A.n + B.left * B.n) / (A.n + B.n);
    if (f.left > Math.min(soft * 2.5, Math.max(soft, was * 1.08))) continue;
    up[b] = a;
    all[a] = both;
  }
  const kept = list.map(() => null);
  for (let i = 0; i < w * h; i++) if (id[i] >= 0) (kept[(id[i] = root(id[i]))] ||= []).push(i);
  return kept.map((own, i) => own && { px: own, fit: fit(all[i]) });
}

/** One colour, or one that runs along the direction in which it changes most: { x0, y0, x1, y1, from, to } */
function colouring({ mx, my, at, gx, gy }, px, w) {
  let xx = 0, xy = 0, yy = 0;
  for (let c = 0; c < 3; c++) (xx += gx[c] ** 2), (xy += gx[c] * gy[c]), (yy += gy[c] ** 2);
  const turn = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(turn), uy = Math.sin(turn);
  let lo = 0, hi = 0;
  for (let k = 0; k < px.length; k += 3) { const v = ((px[k] % w) - mx) * ux + (((px[k] / w) | 0) - my) * uy; if (v < lo) lo = v; if (v > hi) hi = v; }
  const end = (v) => at.map((m, c) => m + (gx[c] * ux + gy[c] * uy) * v), from = end(lo), to = end(hi);
  if (Math.max(...from.map((v, c) => Math.abs(v - to[c]))) < 5) return { flat: at };
  return { flat: at, x0: mx + ux * lo, y0: my + uy * lo, x1: mx + ux * hi, y1: my + uy * hi, from, to };
}

/**
 * @param small from shrink()
 * @param o { colours, most, k: size of the original against this one, soft: how readily neighbours join, even: no run of colour, open: with their holes, round }
 * @returns { strokes } filled shapes, the large ones first
 */
function shapes(small, { colours = 28, most = 420, k = 1, smallest = 5e-5, soft = 26, even = false, open = false, round = 0 } = {}) {
  let p = planes(small);
  const { w, h } = small, grain = noise(p), rough = grain > 0.012 ? 1 : 0;
  if (rough) p = calm(p, grain > 0.05 ? 3 : 2);
  const { id, list } = regions(settle(label(p, palette(p, colours)), w, h, rough * 2), p, Math.max(5, w * h * smallest), most);
  const out = [];
  join(id, list, small, soft * (1 + rough)).forEach((r, me) => {
    if (!r) return;
    const loops = outlines(r.px, me, id, w, h), whole = Math.abs(loops[0]?.area || 0), run = even ? { flat: r.fit.at } : colouring(r.fit, r.px, w), color = hex(run.flat);
    const parts = loops.map((l) => simplify(smoothed(l.points, Math.max(Math.min(round, Math.floor(l.points.length / 90)), l.points.length > 120 ? 1 : rough)), round ? 0.7 : 0.5, true)).filter((l) => l.length >= 6);
    if (!parts.length) return;
    const shade = run.from && { x0: r1(run.x0 * k), y0: r1(run.y0 * k), x1: r1(run.x1 * k), y1: r1(run.y1 * k), from: hex(run.from), to: hex(run.to) };
    // Holes are painted over later by what lies in them, as with real paint, unless this comes late itself.
    const thin = whole > r.px.length * 1.6, drawn = thin || open ? parts : parts.slice(0, 1);
    out.push({ whole: thin ? r.px.length : whole, thin, size: r.px.length, parts: drawn, stroke: { d: drawn.map((l) => curve(l, true, k)).join(''), color, width: r1(Math.max(0.6, 1.1 * k)), fill: shade || color, pts: drawn[0].map((v) => v * k), size: r.px.length / (w * h), shape: me } });
  });
  out.sort((a, b) => a.thin - b.thin || b.whole - a.whole);
  return { strokes: out.map((s) => s.stroke), areas: out, id, w, h };
}

/** The colour of a fill at a place. */
function colourAt(fill, x, y) {
  if (typeof fill === 'string') return rgb(fill);
  const dx = fill.x1 - fill.x0, dy = fill.y1 - fill.y0, t = Math.max(0, Math.min(1, ((x - fill.x0) * dx + (y - fill.y0) * dy) / (dx * dx + dy * dy || 1))), a = rgb(fill.from), b = rgb(fill.to);
  return a.map((v, c) => v + (b[c] - v) * t);
}

module.exports = { shapes, colourAt };
