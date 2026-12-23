'use strict';
// The paper as Bob imagines it while he plans a drawing: what is on it after each
// stroke, so that the next one goes where the picture is still least like the original.
const r1 = (v) => Math.round(v * 10) / 10;

/** The points of a path that curve() in trace.js has made: one list for every part of it. */
function flat(d) {
  const out = [];
  let x = 0, y = 0, sub = null;
  for (const [, c, rest] of String(d).matchAll(/([MLCZl])([^MLCZl]*)/g)) {
    const n = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'M') out.push((sub = [(x = n[0]), (y = n[1])]));
    else if (c === 'L') sub.push((x = n[0]), (y = n[1]));
    else if (c === 'l') sub.push((x += n[0]), (y += n[1]));
    else if (c === 'C') {
      const steps = Math.max(2, Math.min(10, Math.ceil(Math.hypot(n[4] - x, n[5] - y) / 5)));
      for (let k = 1; k <= steps; k++) {
        const t = k / steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, e = 3 * u * t * t, f = t * t * t;
        sub.push(a * x + b * n[0] + e * n[2] + f * n[4], a * y + b * n[1] + e * n[3] + f * n[5]);
      }
      [x, y] = [n[4], n[5]];
    }
  }
  return out;
}

class Surface {
  /** @param goal { px: r, g, b, a floats, w, h } the picture to come close to @param weight how much each pixel matters */
  constructor({ px, w, h }, weight, ground = [255, 255, 255]) {
    Object.assign(this, { w, h, weight, n: 0 });
    this.goal = new Float32Array(w * h * 3);
    this.px = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) (this.goal[i * 3 + c] = px[i * 4 + c]), (this.px[i * 3 + c] = ground[c]);
    this.cover = new Float32Array(w * h);
    this.touched = new Int32Array(w * h);
  }

  /** How far a pixel still is from the picture. */
  off(i) {
    const j = i * 3, a = this.px[j] - this.goal[j], b = this.px[j + 1] - this.goal[j + 1], c = this.px[j + 2] - this.goal[j + 2];
    return (a * a * 0.9 + b * b * 1.4 + c * c * 0.7) * this.weight[i];
  }

  /** Which pixels a stroke touches, and how much of each; clean() has to follow. */
  mask(p, width) {
    const { w, h, cover, touched } = this, r = width / 2, thin = Math.min(1, width);
    let n = 0;
    for (let k = 0; k + 3 < p.length || k === 0; k += 2) {
      const ax = p[k] - 0.5, ay = p[k + 1] - 0.5, bx = (p[k + 2] ?? p[k]) - 0.5, by = (p[k + 3] ?? p[k + 1]) - 0.5, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy || 1e-6, R = r + 0.5;
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by) - R)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by) + R)), x0 = Math.max(0, Math.ceil(Math.min(ax, bx) - R)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx) + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)), ex = x - ax - dx * t, ey = y - ay - dy * t, q = ex * ex + ey * ey;
        if (q >= R * R) continue;
        const c = Math.min(thin, R - Math.sqrt(q)), i = y * w + x;
        if (c <= 0.02) continue;
        if (!cover[i]) touched[n++] = i;
        if (c > cover[i]) cover[i] = c;
      }
    }
    return (this.n = n);
  }

  clean() {
    for (let k = 0; k < this.n; k++) this.cover[this.touched[k]] = 0;
    this.n = 0;
  }

  /** The colour that brings what is under the mask closest to the picture. */
  best(alpha) {
    const { cover, touched, goal, px, weight } = this;
    let r = 0, g = 0, b = 0, sum = 0;
    for (let k = 0; k < this.n; k++) {
      const i = touched[k], j = i * 3, c = cover[i] * alpha, u = c * weight[i];
      r += u * (goal[j] - (1 - c) * px[j]);
      g += u * (goal[j + 1] - (1 - c) * px[j + 1]);
      b += u * (goal[j + 2] - (1 - c) * px[j + 2]);
      sum += u * c;
    }
    return sum ? [r / sum, g / sum, b / sum].map((v) => Math.round(Math.max(0, Math.min(255, v)))) : null;
  }

  /** How much closer the stroke under the mask would come, and what it would spoil that is right already. */
  gain([r, g, b], alpha) {
    const { cover, touched, goal, px, weight } = this;
    let good = 0, harm = 0;
    for (let k = 0; k < this.n; k++) {
      const i = touched[k], j = i * 3, c = cover[i] * alpha;
      const x = px[j] - goal[j], y = px[j + 1] - goal[j + 1], z = px[j + 2] - goal[j + 2], u = x + c * (r - px[j]), v = y + c * (g - px[j + 1]), t = z + c * (b - px[j + 2]);
      const d = (0.9 * (x * x - u * u) + 1.4 * (y * y - v * v) + 0.7 * (z * z - t * t)) * weight[i];
      if (d > 0) good += d;
      else harm -= d;
    }
    return { good, harm };
  }

  lay([r, g, b], alpha) {
    const { cover, touched, px } = this;
    for (let k = 0; k < this.n; k++) {
      const i = touched[k], j = i * 3, c = cover[i] * alpha;
      px[j] += c * (r - px[j]); px[j + 1] += c * (g - px[j + 1]); px[j + 2] += c * (b - px[j + 2]);
    }
  }

  /** Fills closed outlines, even and odd. @param run a colour, or what gives one for a place */
  fill(parts, run, alpha = 1) {
    const { w, h, px } = this, xs = [], even = Array.isArray(run) && run;
    let top = Infinity, low = -Infinity;
    for (const p of parts) for (let i = 1; i < p.length; i += 2) (top = Math.min(top, p[i])), (low = Math.max(low, p[i]));
    for (let y = Math.max(0, Math.floor(top)); y <= Math.min(h - 1, Math.ceil(low)); y++) {
      const at = y + 0.5;
      xs.length = 0;
      for (const p of parts) for (let i = 0, n = p.length; i < n; i += 2) {
        const y1 = p[i + 1], j = (i + 2) % n, y2 = p[j + 1];
        if (y1 > at !== y2 > at) xs.push(p[i] + ((at - y1) / (y2 - y1)) * (p[j] - p[i]));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)), e = Math.min(w - 1, xs[k + 1] - 0.5); x <= e; x++) {
        const j = (y * w + x) * 3, [r, g, b] = even || run(x, y);
        px[j] += alpha * (r - px[j]); px[j + 1] += alpha * (g - px[j + 1]); px[j + 2] += alpha * (b - px[j + 2]);
      }
    }
  }
}

/** A soft copy: three passes of a running mean are as good as a bell curve. */
function blur(v, w, h, r, times = 3) {
  let from = Float32Array.from(v), to = new Float32Array(v.length);
  const pass = (n, m, step, next) => {
    for (let q = 0; q < m; q++) {
      const s = q * next;
      let sum = from[s] * (r + 1);
      for (let k = 1; k <= r; k++) sum += from[s + Math.min(n - 1, k) * step];
      for (let k = 0; k < n; k++) {
        to[s + k * step] = sum / (2 * r + 1);
        sum += from[s + Math.min(n - 1, k + r + 1) * step] - from[s + Math.max(0, k - r) * step];
      }
    }
    [from, to] = [to, from];
  };
  if (r < 1) return from;
  for (; times; times--) pass(w, h, 1, w), pass(h, w, w, 1);
  return from;
}

module.exports = { Surface, flat, blur, r1 };
