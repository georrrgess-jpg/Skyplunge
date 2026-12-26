'use strict';
// A picture seen as a painter sees it before the first stroke: a handful of
// colours, and the areas that each of them takes up. Which small things are worth
// an area of their own is a matter of time: whatever changes the look least for
// the time it would take is joined to its neighbour, until the rest can be done.
const { lab, unlab } = require('./colour');
const { blur } = require('./surface');

const HUE = 2.6; // differences of hue count more than differences of light
// Next to white paper no eye tells one near-black from another, though the numbers of that space do: its dark end is pressed together.
const K1 = 0.206, K2 = 0.03, K3 = (1 + K1) / (1 + K2);
const toe = (l) => { const t = K3 * l - K1; return 0.5 * (t + Math.sqrt(t * t + 4 * K2 * K3 * l)); }, untoe = (l) => (l * (l + K1)) / (K3 * (l + K2));
const spaceOf = (r, g, b) => { const [l, p, q] = lab(r, g, b), t = toe(l), k = (HUE * (t + 0.1)) / (l + 0.1); return [t, p * k, q * k]; };
const rgbOf = ([t, a, b]) => { const l = untoe(Math.max(0, t)), k = (HUE * (t + 0.1)) / (l + 0.1); return unlab(l, a / k, b / k).map((v) => Math.round(clamp(v, 0, 255))); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** The picture at the size at which it is planned, in a space where equal steps look equal. */
function goalOf({ width, height, data }, w, h) {
  const n = w * h, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n), kx = width / w, ky = height / h, known = new Map();
  const at = (x, y, c) => { const i = (y * width + x) * 4, a = data[i + 3] / 255; return data[i + c] * a + 255 * (1 - a); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    if (kx > 1.01) {
      const x0 = Math.floor(x * kx), x1 = Math.max(x0 + 1, Math.min(width, Math.floor((x + 1) * kx))), y0 = Math.floor(y * ky), y1 = Math.max(y0 + 1, Math.min(height, Math.floor((y + 1) * ky)));
      let m = 0;
      for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) (r += at(u, v, 0)), (g += at(u, v, 1)), (b += at(u, v, 2)), m++;
      (r /= m), (g /= m), (b /= m);
    } else {
      const fx = clamp((x + 0.5) * kx - 0.5, 0, width - 1), fy = clamp((y + 0.5) * ky - 0.5, 0, height - 1), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1), u = fx - x0, v = fy - y0;
      const mix = (c) => (at(x0, y0, c) * (1 - u) + at(x1, y0, c) * u) * (1 - v) + (at(x0, y1, c) * (1 - u) + at(x1, y1, c) * u) * v;
      (r = mix(0)), (g = mix(1)), (b = mix(2));
    }
    const key = ((r + 0.5) << 16) | ((g + 0.5) << 8) | (b + 0.5);
    let c = known.get(key);
    if (!c) {
      c = spaceOf((key >> 16) & 255, (key >> 8) & 255, key & 255);
      if (known.size < 60000) known.set(key, c);
    }
    const i = y * w + x;
    (L[i] = c[0]), (A[i] = c[1]), (B[i] = c[2]);
  }
  return { L, A, B, w, h };
}

/** Texture goes, borders stay: each pixel becomes the mean of those near it that look alike. */
function calmed({ L, A, B, w, h }, times, near) {
  let from = [L, A, B], to = [0, 1, 2].map(() => new Float32Array(w * h));
  const k = 1 / (2 * near * near);
  for (let t = 0; t < times; t++) {
    const s = t % 2 ? 1 : 2, ring = [];
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) ring.push([x * s, y * s]);
    const [l, a, b] = from, [l2, a2, b2] = to;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, l0 = l[i], a0 = a[i], b0 = b[i];
      let sl = l0, sa = a0, sb = b0, n = 1;
      for (let q = 0; q < 12; q++) {
        const u = x + ring[q][0], v = y + ring[q][1];
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const j = v * w + u, dl = l[j] - l0, da = a[j] - a0, db = b[j] - b0, d = (dl * dl + da * da + db * db) * k;
        if (d > 4) continue;
        const f = 1 / (1 + d * d * 2 + d);
        (sl += l[j] * f), (sa += a[j] * f), (sb += b[j] * f), (n += f);
      }
      (l2[i] = sl / n), (a2[i] = sa / n), (b2[i] = sb / n);
    }
    [from, to] = [to, from];
  }
  return { L: from[0], A: from[1], B: from[2], w, h };
}

/** Takes the half-tones off the borders: each pixel there goes with the calmer side, as if it had been cut out with scissors. */
function crisp({ L, A, B, w, h }, rounds) {
  const n = w * h, steep = new Float32Array(n);
  let from = [L, A, B];
  for (; rounds; rounds--) {
    const [l, a, b] = from, to = from.map((v) => Float32Array.from(v));
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      steep[i] = Math.hypot(l[i + 1] - l[i - 1], a[i + 1] - a[i - 1], b[i + 1] - b[i - 1]) + Math.hypot(l[i + w] - l[i - w], a[i + w] - a[i - w], b[i + w] - b[i - w]);
    }
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (steep[i] < 0.02) continue;
      let best = i, top = steep[i] * 0.85;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const j = i + v * w + u; if (steep[j] < top) (top = steep[j]), (best = j); }
      if (best !== i) (to[0][i] = l[best]), (to[1][i] = a[best]), (to[2][i] = b[best]);
    }
    from = to;
  }
  return { L: from[0], A: from[1], B: from[2], w, h };
}

/** Where the eye looks: borders, small dark and light marks, and above all what lies in the middle of skin. */
function weights({ L, A, B, w, h }) {
  const n = w * h, big = Math.max(w, h), soft = [L, A, B].map((v) => blur(v, w, h, Math.max(2, Math.round(big / 80)), 2)), wide = [L, A, B].map((v) => blur(v, w, h, Math.max(3, Math.round(big / 18)), 2)), apart = (s, i) => Math.hypot(L[i] - s[0][i], A[i] - s[1][i], B[i] - s[2][i]), out = new Float32Array(n), skin = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = A[i] / HUE, b = B[i] / HUE;
    skin[i] = a > 0.02 && a < 0.12 && b > 0.015 && b < 0.12 && L[i] > 0.34 && L[i] < 0.92 && b < a * 3.2 ? 1 : 0;
  }
  // A colour that is hardly anywhere else, as a green eye in brown fur, is what one remembers of a picture.
  const cell = (i) => clamp(Math.round((soft[1][i] + 0.8) * 25), 0, 40) * 41 + clamp(Math.round((soft[2][i] + 0.8) * 25), 0, 40), share = new Float32Array(41 * 41), rare = new Float32Array(41 * 41), common = [];
  for (let i = 0; i < n; i++) share[cell(i)] += 1 / n;
  share.forEach((v, k) => { if (v > 0.03) common.push([(k / 41) | 0, k % 41]); });
  rare.forEach((_, k) => { rare[k] = common.length ? clamp((Math.min(...common.map(([a, b]) => Math.hypot(a - ((k / 41) | 0), b - (k % 41)))) - 0.5) / 1.5, 0, 1) : 0; });
  const face = blur(skin, w, h, Math.max(2, Math.round(big / 40)), 2);
  for (let i = 0; i < n; i++) out[i] = (1 + Math.min(1.5, apart(soft, i) * 6) + Math.min(1.5, apart(wide, i) * 4) + 4 * rare[cell(i)]) * (1 + 3 * clamp((face[i] - 0.45) * 3, 0, 1));
  return out;
}

/**
 * The few colours that fit this picture. Small striking ones get a place as well as large quiet ones.
 * @param fixed colours that are there anyway, when no others can be mixed
 */
function paletteOf({ L, A, B }, weight, most, { fixed = null, near = 0.03 } = {}) {
  const bins = new Map();
  for (let i = 0; i < L.length; i += 2) {
    const key = (((L[i] * 40) | 0) << 14) | ((((A[i] + 0.8) * 40) | 0) << 7) | (((B[i] + 0.8) * 40) | 0);
    let b = bins.get(key);
    if (!b) bins.set(key, (b = [0, 0, 0, 0]));
    const f = weight[i];
    (b[0] += L[i] * f), (b[1] += A[i] * f), (b[2] += B[i] * f), (b[3] += f);
  }
  const all = [...bins.values()].map(([l, a, b, n]) => [l / n, a / n, b / n, n]).sort((p, q) => q[3] - p[3]).slice(0, 2500);
  const total = all.reduce((n, b) => n + b[3], 0), apart = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
  for (const b of all) b[4] = (b[3] / total) ** 0.6; // or a sky would take them all
  const mass = all.reduce((n, b) => n + b[4], 0), set = [], from = fixed?.map((c) => [...c]);
  const now = all.map(() => 1);
  while (set.length < most) {
    let best = null, top = 0;
    if (from) {
      for (const c of from) {
        if (set.includes(c)) continue;
        const g = all.reduce((n, b, i) => n + b[4] * Math.max(0, now[i] - apart(b, c)), 0);
        if (g > top) (top = g), (best = c);
      }
      if (best && set.length > 1 && top / mass < 2e-4) break;
    } else {
      all.forEach((b, i) => { const g = b[4] * now[i]; if (now[i] >= near * near && b[4] > mass * 5e-5 && g > top) (top = g), (best = b); });
    }
    if (!best) break;
    set.push(from ? best : best.slice(0, 3));
    all.forEach((b, i) => (now[i] = Math.min(now[i], apart(b, best))));
    if (from || set.length % 4) continue;
    settleOn(set, all, 2);
    all.forEach((b, i) => (now[i] = Math.min(...set.map((c) => apart(b, c)))));
  }
  if (!from) settleOn(set, all, 8);
  // Two that nobody can tell apart are one; and a colour that a flat picture really has is taken as it is, not as a mean.
  for (let i = 0; !from && i < set.length; i++) for (let j = set.length - 1; j > i; j--) if (apart(set[i], set[j]) < (near * 0.6) ** 2) set.splice(j, 1);
  if (!from) for (const c of set) {
    const own = all.filter((b) => apart(b, c) < 4e-4).sort((p, q) => q[3] - p[3]), sum = own.reduce((n, b) => n + b[3], 0);
    if (own.length && own[0][3] > sum * 0.6) for (let i = 0; i < 3; i++) c[i] = own[0][i];
  }
  return set;
}
function settleOn(set, all, times) {
  for (; times; times--) {
    const sum = set.map(() => [0, 0, 0, 0]);
    for (const b of all) {
      let best = 0, d = Infinity;
      for (let k = 0; k < set.length; k++) { const c = set[k], e = (b[0] - c[0]) ** 2 + (b[1] - c[1]) ** 2 + (b[2] - c[2]) ** 2; if (e < d) (d = e), (best = k); }
      const s = sum[best];
      (s[0] += b[0] * b[4]), (s[1] += b[1] * b[4]), (s[2] += b[2] * b[4]), (s[3] += b[4]);
    }
    sum.forEach((s, k) => { if (s[3]) for (let i = 0; i < 3; i++) set[k][i] = s[i] / s[3]; });
  }
}

/** Which colour each pixel gets; one that is undecided goes with those around it. */
function labelled({ L, A, B, w, h }, set, { together = 7e-4, rounds = 3 } = {}) {
  const n = w * h, k = set.length, out = new Uint8Array(n), l = set.map((c) => c[0]), a = set.map((c) => c[1]), b = set.map((c) => c[2]);
  for (let i = 0; i < n; i++) {
    let d = Infinity;
    for (let c = 0; c < k; c++) { const p = L[i] - l[c], q = A[i] - a[c], r = B[i] - b[c], e = p * p + q * q + r * r; if (e < d) (d = e), (out[i] = c); }
  }
  const around = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  for (; rounds; rounds--) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, me = out[i];
    if (out[i + 1] === me && out[i - 1] === me && out[i + w] === me && out[i - w] === me) continue;
    let best = me, top = Infinity;
    for (let q = -1; q < 8; q++) {
      const c = q < 0 ? me : out[i + around[q]];
      if (q >= 0 && c === best) continue;
      let other = 0;
      for (let r = 0; r < 8; r++) if (out[i + around[r]] !== c) other += r < 4 ? 1 : 0.7;
      const p = L[i] - l[c], s = A[i] - a[c], t = B[i] - b[c], e = p * p + s * s + t * t + together * other;
      if (e < top) (top = e), (best = c);
    }
    out[i] = best;
  }
  return out;
}

/** Areas of one colour that hang together. @returns { id: for every pixel, colour: for every area } */
function pieces(labels, w, h) {
  const id = new Int32Array(w * h).fill(-1), colour = [], stack = new Int32Array(w * h);
  for (let s = 0; s < id.length; s++) {
    if (id[s] >= 0) continue;
    const me = colour.length, c = labels[s];
    colour.push(c);
    let top = 1;
    (stack[0] = s), (id[s] = me);
    while (top) {
      const i = stack[--top], x = i % w;
      if (x && id[i - 1] < 0 && labels[i - 1] === c) (id[i - 1] = me), (stack[top++] = i - 1);
      if (x < w - 1 && id[i + 1] < 0 && labels[i + 1] === c) (id[i + 1] = me), (stack[top++] = i + 1);
      if (i >= w && id[i - w] < 0 && labels[i - w] === c) (id[i - w] = me), (stack[top++] = i - w);
      if (i + w < id.length && id[i + w] < 0 && labels[i + w] === c) (id[i + w] = me), (stack[top++] = i + w);
    }
  }
  return { id, colour };
}

/** What it is worth to know of an area: its size, its colours, and who its neighbours are. */
class Areas {
  /** @param pace { lift, px, click, thin }: ms for a line, for a pixel of it, and for filling; the width of the pen */
  constructor(goal, weight, set, labels, pace) {
    const { L, A, B, w, h } = goal, { id, colour } = pieces(labels, w, h), n = colour.length;
    Object.assign(this, { goal, set, w, h, id, n, pace });
    this.colour = Int16Array.from(colour);
    this.area = new Float64Array(n);
    this.sum = new Float64Array(n * 5); // weight, three sums, one of squares
    this.edge = new Float64Array(n);
    this.near = Array.from({ length: n }, () => new Map());
    this.up = Int32Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < w * h; i++) {
      const k = id[i], j = k * 5, f = weight[i], s = this.sum;
      this.area[k]++;
      (s[j] += f), (s[j + 1] += f * L[i]), (s[j + 2] += f * A[i]), (s[j + 3] += f * B[i]), (s[j + 4] += f * (L[i] * L[i] + A[i] * A[i] + B[i] * B[i]));
      const x = i % w;
      for (const o of [x < w - 1 ? i + 1 : -1, i + w < w * h ? i + w : -1]) if (o >= 0 && id[o] !== k) this.meet(k, id[o], 0.85); // a slanting border has more steps than length
    }
  }
  meet(a, b, len) {
    this.edge[a] += len;
    this.edge[b] += len;
    this.near[a].set(b, (this.near[a].get(b) || 0) + len);
    this.near[b].set(a, (this.near[b].get(a) || 0) + len);
  }
  off(k, c) {
    const s = this.sum, j = k * 5, [l, a, b] = this.set[c];
    return s[j + 4] - 2 * (l * s[j + 1] + a * s[j + 2] + b * s[j + 3]) + s[j] * (l * l + a * a + b * b);
  }
  best(k) {
    let best = 0, d = Infinity;
    for (let c = 0; c < this.set.length; c++) { const e = this.off(k, c); if (e < d) (d = e), (best = c); }
    return best;
  }
  /** Roughly how long it takes to put this area on the canvas. */
  time(k) {
    const { lift, px, click, thin } = this.pace, wide = (2 * this.area[k]) / Math.max(1, this.edge[k]);
    if (wide < thin * 1.3) return lift + (this.edge[k] / 2) * px;
    return lift + this.edge[k] * 0.8 * px + (wide > thin * 2.5 ? click : 0.4 * lift);
  }
  /** What it would cost the eye to do without it, and whom it would join. */
  dear(k) {
    let to = -1, least = Infinity;
    const own = this.off(k, this.colour[k]);
    for (const o of this.near[k].keys()) {
      const e = this.off(k, this.colour[o]) - own;
      if (e < least) (least = e), (to = o);
    }
    return { to, key: to < 0 ? Infinity : Math.max(0, least) / this.time(k) };
  }
  join(a, b) { // a goes into b
    if (this.near[a].size > this.near[b].size) { // only the lists change places, the smaller one is the one that is moved
      const map = this.near[a];
      this.near[a] = this.near[b];
      this.near[b] = map;
      const shared = map.get(b) || 0;
      map.delete(b);
      const theirs = this.near[a];
      theirs.delete(a);
      this.edge[b] += this.edge[a] - 2 * shared;
      for (const [o, len] of map) { const m = this.near[o]; m.delete(a); m.set(b, len + (theirs.get(o) || 0)); }
      for (const [o, len] of theirs) if (!map.has(o)) map.set(o, len), this.near[o].set(b, len);
      else map.set(o, map.get(o) + len);
    } else {
      const shared = this.near[a].get(b) || 0, map = this.near[b];
      map.delete(a);
      this.edge[b] += this.edge[a] - 2 * shared;
      for (const [o, len] of this.near[a]) {
        if (o === b) continue;
        map.set(o, (map.get(o) || 0) + len);
        this.near[o].delete(a);
        this.near[o].set(b, (this.near[o].get(b) || 0) + len);
      }
    }
    this.near[a] = new Map();
    this.up[a] = b;
    this.area[b] += this.area[a];
    for (let i = 0; i < 5; i++) this.sum[b * 5 + i] += this.sum[a * 5 + i];
  }
  root(k) {
    while (this.up[k] !== k) k = this.up[k] = this.up[this.up[k]];
    return k;
  }

  /**
   * Joins what is worth least for its time to what lies beside it, until everything can be painted in time.
   * @param floor what an area has to be worth for a thousandth of a second, however much time there is
   */
  simplify(ms, floor) {
    const heap = new Heap(), alive = new Uint8Array(this.n).fill(1);
    let time = 0, top = 0;
    for (let k = 0; k < this.n; k++) (time += this.time(k)), heap.push(this.dear(k).key, k);
    while (heap.size) {
      const [key, k] = heap.pop();
      if (!alive[k] || !this.near[k].size) continue;
      const now = this.dear(k);
      if (now.key > key * 1.02 + 1e-12 && heap.size && now.key > heap.top()) { heap.push(now.key, k); continue; }
      if (time <= ms && now.key > floor) break;
      top = Math.max(top, now.key);
      const to = now.to, before = this.time(to) + this.time(k);
      alive[k] = 0;
      this.join(k, to);
      if (this.area[to] < this.area[k] * 12) this.colour[to] = this.best(to);
      time += this.time(to) - before;
      // Beside it there may be one of the same colour now.
      for (const o of [...this.near[to].keys()]) if (alive[o] && this.colour[o] === this.colour[to]) {
        const both = this.time(o) + this.time(to), [s, l] = this.area[o] < this.area[to] ? [o, to] : [to, o];
        alive[s] = 0;
        this.join(s, l);
        time += this.time(l) - both;
        if (s === to) { heap.push(this.dear(l).key, l); break; }
      }
      const it = this.root(to);
      heap.push(this.dear(it).key, it);
    }
    this.key = top; // where the line was drawn
    return time;
  }

  /** Leaves out the colours that are not worth being mixed. @param worth of a thousandth of a second, @param ms that one colour costs */
  spare(worth, ms) {
    const own = new Map(), out = [];
    for (let k = 0; k < this.n; k++) if (this.up[k] === k && this.area[k]) own.has(this.colour[k]) ? own.get(this.colour[k]).push(k) : own.set(this.colour[k], [k]);
    for (;;) {
      let least = worth * ms, who = -1, to = null;
      for (const [c, some] of own) {
        if (own.size < 3) break;
        let loss = 0;
        const other = some.map((k) => { let b = -1, d = Infinity; for (const o of own.keys()) if (o !== c) { const e = this.off(k, o); if (e < d) (d = e), (b = o); } loss += d - this.off(k, c); return b; });
        if (loss < least) (least = loss), (who = c), (to = other);
      }
      if (who < 0) break;
      own.get(who).forEach((k, i) => { this.colour[k] = to[i]; own.get(to[i]).push(k); });
      own.delete(who);
      out.push(who);
    }
    // What has the same colour now and lies side by side is one.
    for (let k = 0; out.length && k < this.n; k++) {
      if (this.up[k] !== k) continue;
      for (const o of [...this.near[k].keys()]) if (this.colour[o] === this.colour[k] && this.up[o] === o && this.near[k].has(o)) this.join(o, k);
    }
    return own.size;
  }

  /** The few large masses that those areas make up. Afterwards nothing smaller is left here. @returns for each of `own` the number of its mass */
  masses(own, ms) {
    this.simplify(ms, 0);
    return own.map((k) => this.root(k));
  }

  /** @returns { id, colour, own } with the areas numbered anew, the largest first; `own` is each one's number here */
  result() {
    const { w, h } = this, order = [];
    for (let k = 0; k < this.n; k++) if (this.up[k] === k && this.area[k]) order.push(k);
    order.sort((a, b) => this.area[b] - this.area[a]);
    const to = new Int32Array(this.n);
    order.forEach((k, i) => (to[k] = i));
    const id = new Int32Array(w * h);
    for (let i = 0; i < w * h; i++) id[i] = to[this.root(this.id[i])];
    return { id, own: order, colour: order.map((k) => this.colour[k]) };
  }
}

class Heap {
  constructor() { (this.k = []), (this.v = []); }
  get size() { return this.k.length; }
  top() { return this.k[0]; }
  push(key, v) {
    const { k, v: w } = this;
    let i = k.length;
    k.push(key), w.push(v);
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; (k[i] = k[p]), (w[i] = w[p]), (i = p); }
    (k[i] = key), (w[i] = v);
  }
  pop() {
    const { k, v: w } = this, out = [k[0], w[0]], key = k.pop(), v = w.pop(), n = k.length;
    if (!n) return out;
    let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; (k[i] = k[c]), (w[i] = w[c]), (i = c); }
    (k[i] = key), (w[i] = v);
    return out;
  }
}

/** Takes the frayed threads off the borders: each pixel goes with most of those around it, unless it would look wrong. */
function rounded({ id, colour }, { L, A, B, w, h }, set, rounds) {
  const n = new Map();
  for (; rounds; rounds--) {
    const from = Int32Array.from(id);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x, me = from[i];
      if (from[i + 1] === me && from[i - 1] === me && from[i + w] === me && from[i - w] === me) continue;
      n.clear();
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (u * u + v * v < 7) { const o = from[i + v * w + u]; n.set(o, (n.get(o) || 0) + 1); }
      let best = me, top = n.get(me);
      for (const [o, c] of n) if (c > top) (top = c), (best = o);
      if (best === me || top < (n.get(me) || 0) * 1.25) continue;
      const d = (c) => (L[i] - set[c][0]) ** 2 + (A[i] - set[c][1]) ** 2 + (B[i] - set[c][2]) ** 2;
      if (d(colour[best]) < d(colour[me]) + 0.012) id[i] = best;
    }
  }
  return id;
}

module.exports = { goalOf, calmed, crisp, weights, paletteOf, labelled, pieces, Areas, rounded, rgbOf, spaceOf, clamp, HUE };
