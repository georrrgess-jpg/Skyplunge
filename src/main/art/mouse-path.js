'use strict';
// The ways of the brush: round an area just inside its border, to and fro within
// it, along the middle of what is thin; and the canvas as it will be after each
// of them, so that no step is planned that does not do what it is meant to do.
const { simplify, thin, walk } = require('./trace');

/** How far each pixel of a mask lies from its border. */
function depths(mask, w, h) {
  const d = new Float32Array(w * h), most = Math.max(w, h), f = new Float32Array(most), v = new Int32Array(most), z = new Float32Array(most + 1);
  // The square of the distance up and down first, then across.
  for (let x = 0; x < w; x++) {
    let run = 0;
    for (let y = 0, i = x; y < h; y++, i += w) d[i] = mask[i] ? (run += 1) : (run = 0);
    run = 0;
    for (let y = h - 1, i = (h - 1) * w + x; y >= 0; y--, i -= w) { run = mask[i] ? run + 1 : 0; if (run < d[i]) d[i] = run; }
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let k = 0, any = false;
    for (let x = 0; x < w; x++) { f[x] = d[o + x] * d[o + x]; if (f[x]) any = true; }
    if (!any) continue;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < w; q++) {
      let s;
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k >= 0);
      k++;
      (v[k] = q), (z[k] = s), (z[k + 1] = Infinity);
    }
    k = 0;
    for (let q = 0; q < w; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k];
      d[o + q] = f[q] || mask[o + q] ? Math.sqrt((q - p) * (q - p) + f[p]) : 0;
    }
  }
  return d;
}

let next = new Int32Array(0);
/** The lines along which a field has the value `at`, closed, with what is higher on their left. */
function loops(d, w, h, at) {
  if (next.length < 2 * w * h) next = new Int32Array(2 * w * h);
  const starts = [], out = [], put = (a, b) => ((next[a] = b + 1), starts.push(a));
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x, c = (d[i] >= at ? 1 : 0) | (d[i + 1] >= at ? 2 : 0) | (d[i + w + 1] >= at ? 4 : 0) | (d[i + w] >= at ? 8 : 0);
    if (!c || c === 15) continue;
    const T = 2 * i, R = 2 * (i + 1) + 1, B = 2 * (i + w), L = 2 * i + 1;
    if (c === 1) put(T, L); else if (c === 2) put(R, T); else if (c === 4) put(B, R); else if (c === 8) put(L, B);
    else if (c === 3) put(R, L); else if (c === 6) put(B, T); else if (c === 12) put(L, R); else if (c === 9) put(T, B);
    else if (c === 14) put(L, T); else if (c === 13) put(T, R); else if (c === 11) put(R, B); else if (c === 7) put(B, L);
    else if (c === 5) put(T, L), put(B, R); else put(R, T), put(L, B);
  }
  for (const s of starts) {
    if (!next[s]) continue;
    const pts = [];
    for (let e = s; next[e]; ) {
      const i = e >> 1, x = i % w, y = (i / w) | 0, j = e & 1 ? i + w : i + 1, t = (at - d[i]) / (d[j] - d[i] || 1);
      e & 1 ? pts.push(x, y + t) : pts.push(x + t, y);
      const to = next[e] - 1;
      next[e] = 0;
      e = to;
    }
    out.push(pts);
  }
  return out;
}

const length = (p) => { let n = 0; for (let i = 2; i < p.length; i += 2) n += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return n; };

/** A steady hand: small shakes go, real corners stay. */
function steady(p, closed, times = 2) {
  const n = p.length / 2;
  if (n < 8) return p;
  const sharp = new Uint8Array(n), at = (i) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))) * 2;
  for (let i = 0; i < n; i++) {
    const a = at(i - 5), b = at(i + 5), ux = p[i * 2] - p[a], uy = p[i * 2 + 1] - p[a + 1], vx = p[b] - p[i * 2], vy = p[b + 1] - p[i * 2 + 1];
    if ((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1) < 0.35) sharp[i] = 1;
  }
  for (; times; times--) {
    const q = Array.from(p);
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const r = sharp[i] ? 0 : 2;
      if (!r) continue;
      let x = 0, y = 0;
      for (let k = -r; k <= r; k++) (x += p[at(i + k)]), (y += p[at(i + k) + 1]);
      (q[i * 2] = x / 5), (q[i * 2 + 1] = y / 5);
    }
    p = q;
  }
  return p;
}

/** Round and closed, in as few points as it takes: each one is a stop of the mouse. */
function ring(p, eps) {
  const q = simplify(steady(p, true), eps, true);
  return q.length < 2 ? q : q.concat(q[0], q[1]);
}

/** Lines along the middle of a mask. @returns [{ pts, wide }] with how wide it is there */
function spines(mask, d, w, h, shortest = 3) {
  const out = [];
  for (const l of walk(thin(mask, w, h), w)) {
    const wide = l.map((i) => d[i]).sort((a, b) => a - b), pts = [];
    if (l.length < shortest && wide.at(-1) * 2 < shortest) continue;
    for (const i of l) pts.push(i % w, (i / w) | 0);
    // Thinning takes the ends off: the line runs on until it is as near to the border there as at its sides.
    if (l.length > 5) for (const end of [0, 1]) {
      const a = end ? pts.length - 2 : 0, b = end ? pts.length - 10 : 8, len = Math.hypot(pts[a] - pts[b], pts[a + 1] - pts[b + 1]) || 1, ux = (pts[a] - pts[b]) / len, uy = (pts[a + 1] - pts[b + 1]) / len, half = wide[wide.length >> 1];
      let k = 0;
      while (k < half * 1.5) { const x = Math.round(pts[a] + ux * (k + 1)), y = Math.round(pts[a + 1] + uy * (k + 1)); if (x < 0 || y < 0 || x >= w || y >= h || !mask[y * w + x] || d[y * w + x] < half * 0.75) break; k++; }
      if (k >= 1) end ? pts.push(pts[a] + ux * k, pts[a + 1] + uy * k) : pts.unshift(pts[0] + ux * k, pts[1] + uy * k);
    }
    out.push({ pts, wide: 2 * wide[Math.floor(wide.length * 0.6)] - 0.6 });
  }
  return out;
}

/**
 * To and fro over all that is still open, in lines side by side, without lifting where the next one can be reached.
 * @param d depths of the area in which the brush may move, @param open 1 where there is no paint yet, @param size of the brush
 */
function sweeps(d, open, w, h, size) {
  const r = size / 2, step = Math.max(1, Math.floor(size * 0.86)), out = [], down = (() => { // along the longer side there are fewer turns
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let i = 0; i < w * h; i++) if (open[i]) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return y1 - y0 > (x1 - x0) * 1.2;
  })(), W = down ? h : w, H = down ? w : h, at = (u, v) => (down ? u * w + v : v * w + u), ok = (u, v) => d[at(u, v)] >= r - 0.4;
  let ends = [];
  for (let v = Math.round(step / 2); v < H; v += step) {
    const runs = [];
    for (let u = 0, from = -1; u <= W; u++) {
      const on = u < W && ok(u, v);
      if (on && from < 0) from = u;
      if (on || from < 0) continue;
      let a = -1, b = -1; // only as far as there is something to cover
      for (let q = from; q < u; q++) { let any = false; for (let s = -(step >> 1); s <= step >> 1 && !any; s++) any = v + s >= 0 && v + s < H && !!open[at(q, v + s)]; if (any) { if (a < 0) a = q; b = q; } }
      if (a >= 0) runs.push([a, b]);
      from = -1;
    }
    const now = [];
    for (const [a, b] of runs) {
      const from = ends.find((e) => !e.used && Math.min(Math.abs(e.u - a), Math.abs(e.u - b)) < step * 3 && clear(e.u, e.v, Math.abs(e.u - a) < Math.abs(e.u - b) ? a : b, v));
      const line = from ? from.line : { p: [] }, back = from ? Math.abs(from.u - a) > Math.abs(from.u - b) : false;
      if (from) from.used = true;
      else out.push(line);
      const [s, e] = back ? [b, a] : [a, b];
      line.p.push([s, v]);
      if (e !== s) line.p.push([e, v]);
      now.push({ line, u: e, v });
    }
    ends = now;
  }
  function clear(u1, v1, u2, v2) {
    const n = Math.ceil(Math.hypot(u2 - u1, v2 - v1));
    for (let k = 0; k <= n; k++) if (!ok(Math.round(u1 + ((u2 - u1) * k) / n), Math.round(v1 + ((v2 - v1) * k) / n))) return false;
    return true;
  }
  return out.map((l) => l.p.flatMap(([u, v]) => (down ? [v, u] : [u, v])));
}

/** The canvas: the number of a colour for every pixel, and a round brush with a hard edge. */
class Canvas {
  constructor(w, h, paper = -1) {
    Object.assign(this, { w, h, n: 0 });
    this.px = new Int16Array(w * h).fill(paper);
    this.mark = new Int32Array(w * h);
    this.turn = 0;
    this.hit = new Int32Array(w * h);
    this.stack = new Int32Array(w * h);
  }
  /** The pixels that a line would cover: this.hit, the first this.n. */
  under(p, size, fresh = true) {
    const { w, h, mark, hit } = this, r = Math.max(0.5, size / 2), rr = r * r;
    if (fresh) (this.n = 0), this.turn++;
    for (let k = 0; k + 3 < p.length || k === 0; k += 2) {
      const ax = p[k], ay = p[k + 1], bx = p[k + 2] ?? ax, by = p[k + 3] ?? ay, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by) - r)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by) + r));
      for (let y = y0; y <= y1; y++) {
        // Where the line passes this row, so that a long slanting one does not have to look at its whole box.
        let lo = Math.min(ax, bx) - r, hi = Math.max(ax, bx) + r;
        if (Math.abs(dy) > 1e-3) {
          const wide = (r * Math.sqrt(len)) / Math.abs(dy), m = ax + ((y - ay) * dx) / dy;
          if (m - wide > lo) lo = Math.max(lo, Math.min(m - wide, hi));
          if (m + wide < hi) hi = Math.min(hi, Math.max(m + wide, lo));
        }
        for (let x = Math.max(0, Math.ceil(lo)), e = Math.min(w - 1, Math.floor(hi)); x <= e; x++) {
          const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0, ex = x - ax - dx * t, ey = y - ay - dy * t;
          if (ex * ex + ey * ey > rr + 0.01) continue;
          const i = y * w + x;
          if (mark[i] !== this.turn) (mark[i] = this.turn), (hit[this.n++] = i);
        }
      }
    }
    return this.n;
  }
  lay(c) { for (let k = 0; k < this.n; k++) this.px[this.hit[k]] = c; }
  /** What a click with the bucket would reach. */
  flood(x, y) {
    const { w, h, px, mark, hit, stack } = this, t = ++this.turn, s = y * w + x, c = px[s];
    let top = 1, n = 0;
    (stack[0] = s), (mark[s] = t);
    while (top) {
      const i = stack[--top], u = i % w;
      hit[n++] = i;
      if (u && mark[i - 1] !== t && px[i - 1] === c) (mark[i - 1] = t), (stack[top++] = i - 1);
      if (u < w - 1 && mark[i + 1] !== t && px[i + 1] === c) (mark[i + 1] = t), (stack[top++] = i + 1);
      if (i >= w && mark[i - w] !== t && px[i - w] === c) (mark[i - w] = t), (stack[top++] = i - w);
      if (i + w < px.length && mark[i + w] !== t && px[i + w] === c) (mark[i + w] = t), (stack[top++] = i + w);
    }
    return (this.n = n);
  }
}

module.exports = { depths, loops, ring, steady, spines, sweeps, Canvas, length, simplify };
