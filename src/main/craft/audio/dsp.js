'use strict';
// What a sound engineer does to a voice, in plain JavaScript: measuring it the way broadcasters do (ITU-R BS.1770, EBU R128),
// finding its noise, hum and pauses, and mending them. Everything works in place on { hz, ch: [Float32Array, …] }, as an hour of
// sound is large. Levels are dB of full scale, times are seconds.

const db = (x) => 20 * Math.log10(Math.max(x, 1e-10)), lin = (d) => 10 ** (d / 20), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const seconds = (s) => s.ch[0].length / s.hz;
const at = (sorted, q) => sorted[clamp(Math.floor(sorted.length * q), 0, sorted.length - 1)];
const round = (x, n = 1) => Number(x.toFixed(n));

// --- filters -----------------------------------------------------------------------------------------------------------------
/** The usual second-order filters (R. Bristow-Johnson's cookbook). */
function biquad(kind, hz, f, { q = Math.SQRT1_2, gain = 0 } = {}) {
  const w = (2 * Math.PI * Math.min(f, hz * 0.49)) / hz, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40), r = 2 * Math.sqrt(A) * al;
  const [b0, b1, b2, a0, a1, a2] = {
    high: [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al], low: [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al],
    notch: [1, -2 * c, 1, 1 + al, -2 * c, 1 - al], band: [al, 0, -al, 1 + al, -2 * c, 1 - al], peak: [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A],
    lowshelf: [A * (A + 1 - (A - 1) * c + r), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - r), A + 1 + (A - 1) * c + r, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - r],
    highshelf: [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r],
  }[kind];
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
function filter(x, [b0, b1, b2, a1, a2], y = x) {
  let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], o = b0 * v + z1; z1 = b1 * v - a1 * o + z2; z2 = b2 * v - a2 * o; y[i] = o; }
  return y;
}
const through = (s, ...cs) => { for (const x of s.ch) for (const c of cs) filter(x, c); return s; };

// --- measuring ---------------------------------------------------------------------------------------------------------------
/** The two filters that make a meter hear like people do, for any sample rate. */
function kWeights(hz) {
  const one = (f0, G, Q, Vb) => { const K = Math.tan((Math.PI * f0) / hz), Vh = 10 ** (G / 20), v = Vh ** Vb, a = 1 + K / Q + K * K; return [(Vh + (v * K) / Q + K * K) / a, (2 * (K * K - Vh)) / a, (Vh - (v * K) / Q + K * K) / a, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a]; };
  const K = Math.tan((Math.PI * 38.13547087602444) / hz), Q = 0.5003270373238773, a = 1 + K / Q + K * K;
  return [one(1681.974450955533, 3.999843853973347, 0.7071752369554196, 0.4996667741545416), [1, -2, 1, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a]];
}

/** Energy in steps of 100 ms, weighted. Everything about loudness is made of these. */
function energies(s) {
  const n = Math.round(s.hz / 10), out = new Float64Array(Math.floor(s.ch[0].length / n)), [p, r] = kWeights(s.hz);
  for (const x of s.ch) {
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let k = 0, i = 0; k < out.length; k++) {
      let sum = 0;
      for (const end = i + n; i < end; i++) {
        const v = x[i], o = p[0] * v + a1; a1 = p[1] * v - p[3] * o + a2; a2 = p[2] * v - p[4] * o;
        const w = r[0] * o + b1; b1 = r[1] * o - r[3] * w + b2; b2 = r[2] * o - r[4] * w;
        sum += w * w;
      }
      out[k] += (sum / n) * (s.twin ? 2 : 1); // two equal sides are held once, and heard twice
    }
  }
  return out;
}
const LU = (e) => -0.691 + 10 * Math.log10(Math.max(e, 1e-12));
const windows = (e, n) => { const out = []; let sum = 0; for (let i = 0; i < e.length; i++) { sum += e[i]; if (i >= n) sum -= e[i - n]; if (i >= n - 1) out.push(Math.max(0, sum) / n); } return out; };

function loudness(s) {
  const e = energies(s), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const blocks = windows(e, Math.min(4, e.length)).filter((x) => LU(x) > -70), first = blocks.length ? LU(mean(blocks)) - 10 : 0, kept = blocks.filter((x) => LU(x) > first);
  const short = windows(e, 30), loud = short.filter((x) => LU(x) > -70), gate = loud.length ? LU(mean(loud)) - 20 : 0, range = loud.map(LU).filter((x) => x > gate).sort((a, b) => a - b);
  return { lufs: kept.length ? LU(mean(kept)) : -70, range: range.length > 10 ? at(range, 0.95) - at(range, 0.1) : 0, short: short.map(LU) };
}

// Four points between two samples, near the peaks only: what a player makes of it can be louder than any sample.
const SINC = [1, 2, 3].map((p) => Array.from({ length: 24 }, (_, i) => { const t = i - 11 - p / 4, w = 0.5 + 0.5 * Math.cos((Math.PI * t) / 12.5); return t === 0 ? 1 : (Math.sin(Math.PI * t) / (Math.PI * t)) * w; }));
function peaks(s) {
  let top = 0, real = 0, full = 0;
  for (const x of s.ch) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > top) top = v; }
  real = top;
  const near = top * 0.7;
  for (const x of s.ch) {
    let flat = 0;
    for (let i = 0; i < x.length; i++) {
      const v = Math.abs(x[i]);
      if (v >= Math.max(0.5, top * 0.999)) { if (++flat === 3) full++; } else flat = 0; // three in a row at the very top: it was cut off there
      if (v < near) continue;
      for (const t of SINC) { let y = 0; for (let k = 0; k < 24; k++) y += t[k] * (x[i - 11 + k] || 0); y = Math.abs(y); if (y > real) real = y; }
    }
  }
  return { peak: db(top), truePeak: db(real), clipped: full };
}

const FRAME = 0.02;
/** The level of every 20 ms, of all channels together, without the rumble that no voice has. */
function levels(s) {
  const n = Math.max(1, Math.round(s.hz * FRAME)), out = new Float32Array(Math.floor(s.ch[0].length / n)), hp = biquad('high', s.hz, 90);
  for (const x of s.ch) {
    let z1 = 0, z2 = 0;
    for (let k = 0, i = 0; k < out.length; k++) { let sum = 0; for (const end = i + n; i < end; i++) { const v = x[i], o = hp[0] * v + z1; z1 = hp[1] * v - hp[3] * o + z2; z2 = hp[2] * v - hp[4] * o; sum += o * o; } out[k] += sum / n / s.ch.length; }
  }
  for (let k = 0; k < out.length; k++) out[k] = 10 * Math.log10(Math.max(out[k], 1e-12));
  return out;
}

/** Where nobody speaks. @returns { list: [[from, to]], floor, voice, line } the line between the two is found by itself unless it is given */
function pauses(s, { min = 0.5, line = null, lv = levels(s) } = {}) {
  const real = Array.from(lv).filter((x) => x > -90).sort((a, b) => a - b);
  if (!real.length) return { list: [[0, seconds(s)]], floor: -96, voice: -96, line: -60 };
  const floor = at(real, 0.06), voice = at(real, 0.9), cut = line ?? clamp(floor + Math.max(5, (voice - floor) * 0.35), -75, voice - 12), list = [];
  const HOLD = Math.round(0.06 / FRAME), LEAD = Math.round(0.08 / FRAME), TAIL = Math.round(0.14 / FRAME); // a soft first letter and the end of a word stay
  let from = -1, loud = 0;
  const close = (to, end) => { const a = from === 0 ? 0 : from + TAIL, b = end ? to : to - LEAD; if (from >= 0 && (b - a) * FRAME >= min) list.push([a * FRAME, end ? seconds(s) : b * FRAME]); from = -1; };
  for (let i = 0; i < lv.length; i++) {
    if (lv[i] < cut) { if (from < 0) from = i; loud = 0; } else if (from >= 0 && ++loud >= HOLD) { close(i - loud + 1, false); loud = 0; }
  }
  close(lv.length, true);
  return { list, floor, voice, line: cut };
}

/** The best stretch to learn the noise from: long, quiet and even. @returns [from, to] or null */
function noiseAt(s, lv = levels(s)) {
  const p = pauses(s, { min: 0.24, lv }), n = Math.round(0.24 / FRAME);
  let best = null;
  for (const [a, b] of p.list) for (let i = Math.ceil(a / FRAME); i + n <= Math.floor(b / FRAME) && i + n <= lv.length; i += 3) {
    let sum = 0, hi = -200, lo = 200;
    for (let k = i; k < i + n; k++) { sum += lv[k]; hi = Math.max(hi, lv[k]); lo = Math.min(lo, lv[k]); }
    const score = sum / n + (hi - lo) * 0.5;
    if (lo > -90 && (!best || score < best.score)) best = { score, i, a, b };
  }
  if (!best) return null;
  let a = best.i, b = best.i + n; // as far as it stays the same
  const mean = lv.slice(a, b).reduce((x, y) => x + y, 0) / n;
  while (a * FRAME > best.a && Math.abs(lv[a - 1] - mean) < 4 && (b - a) * FRAME < 2) a--;
  while (b < lv.length && (b + 1) * FRAME < best.b && Math.abs(lv[b] - mean) < 4 && (b - a) * FRAME < 2) b++;
  return [a * FRAME, b * FRAME];
}

/** How strongly one tone sticks out of its neighbours. */
function tone(x, hz, f, from, n) {
  const power = (g) => { const w = 2 * Math.cos((2 * Math.PI * g) / hz); let a = 0, b = 0; for (let i = 0; i < n; i++) { const c = (x[from + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) + w * a - b; b = a; a = c; } return Math.max(1e-20, a * a + b * b - w * a * b) / n / n; };
  return { over: 10 * Math.log10(power(f) / ((power(f - 6.5) + power(f + 6.5) + power(f - 9) + power(f + 9)) / 4)), level: 10 * Math.log10(power(f) * 8) };
}
/** The hum of the mains, where there is any. @returns { hz: 50 | 60, level, over } or null */
function hum(s, where = noiseAt(s)) {
  if (!where) return null;
  const n = Math.min(Math.round(s.hz * 1), Math.floor((where[1] - where[0]) * s.hz)), from = Math.floor(where[0] * s.hz);
  if (n < s.hz * 0.2) return null;
  const all = [50, 60].map((base) => {
    const t = [1, 2, 3, 4, 5].map((k) => tone(s.ch[0], s.hz, base * k, from, n)), out = t.filter((x) => x.over > 12 && x.level > -85);
    return { hz: base, count: out.length, over: out.reduce((a, b) => a + b.over, 0), level: out.length ? Math.max(...out.map((x) => x.level)) : -120 };
  }).sort((a, b) => b.over - a.over);
  return all[0].count >= 2 || (all[0].count && all[0].level > -60) ? { hz: all[0].hz, level: round(all[0].level) } : null;
}

const same = (s) => s.ch.length === 2 && (() => { let d = 0, p = 0; const [a, b] = s.ch, jump = Math.max(1, Math.floor(a.length / 2e6)); for (let i = 0; i < a.length; i += jump) { d += (a[i] - b[i]) ** 2; p += a[i] * a[i] + b[i] * b[i]; } return d < p * 1e-6; })();

/** Everything an engineer wants to know before he touches it. */
function measure(s, { min = 1 } = {}) {
  const lv = levels(s), l = loudness(s), p = peaks(s), q = pauses(s, { min, lv }), where = noiseAt(s, lv), h = hum(s, where);
  return {
    seconds: seconds(s), hz: s.hz, channels: s.twin ? 2 : s.ch.length, twin: s.twin || same(s), lufs: round(l.lufs), range: round(l.range), peak: round(p.peak), truePeak: round(p.truePeak), clipped: p.clipped,
    noise: round(q.floor), voice: round(q.voice), snr: round(q.voice - q.floor), noiseAt: where && where.map((x) => round(x, 2)), hum: h, pauses: q.list.map((x) => x.map((y) => round(y, 2))), jumps: jumps(lv, q),
    harsh: round(harsh(s)),
  };
}
/** Where one passage is much louder or quieter than the one before, as with a second person far from the microphone. */
function jumps(lv, { line }, by = 6) {
  const parts = [], out = [];
  let sum = 0, n = 0, from = 0, still = 0;
  const close = (i) => { if (n * FRAME >= 0.6) parts.push({ at: from * FRAME, level: 10 * Math.log10(sum / n) }); sum = n = 0; from = i; };
  for (let i = 0; i < lv.length; i++) if (lv[i] > line) { if (!n) from = i; sum += 10 ** (lv[i] / 10); n++; still = 0; } else if (++still * FRAME >= 0.4 && n) close(i);
  close(lv.length);
  parts.forEach((p, i) => { if (i && Math.abs(p.level - parts[i - 1].level) >= by) out.push({ at: round(p.at), by: round(p.level - parts[i - 1].level) }); });
  return out.slice(0, 20);
}
/** How much its loud s-sounds stand over the rest of the voice, in dB; over -6 or so it hisses. */
function harsh(s) {
  const n = Math.round(s.hz * 0.02), x = s.ch[0], c = biquad('high', s.hz, 5200, { q: 0.7 }), a = [], b = [];
  let z1 = 0, z2 = 0;
  for (let i = 0; i + n <= x.length; i += n * 2) {
    let p = 0, q = 0;
    for (let k = i; k < Math.min(x.length, i + n * 2); k++) { const v = x[k], o = c[0] * v + z1; z1 = c[1] * v - c[3] * o + z2; z2 = c[2] * v - c[4] * o; if (k < i + n) { const h = Math.fround(o); p += v * v; q += h * h; } }
    a.push(p); b.push(q);
  }
  a.sort((p, q) => p - q); b.sort((p, q) => p - q);
  return a.length ? 10 * Math.log10(Math.max(at(b, 0.98), 1e-12) / Math.max(at(a, 0.9), 1e-12)) : -60;
}

// --- mending -----------------------------------------------------------------------------------------------------------------
/** A fast Fourier transform of a fixed length, in place. */
function fft(n) {
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  return (re, im, back = false) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, jump = n / size;
      for (let i = 0; i < n; i += size) for (let k = 0, t = 0; k < half; k++, t += jump) {
        const c = cos[t], q = back ? sin[t] : -sin[t], a = i + k, b = a + half, x = re[b] * c - im[b] * q, y = re[b] * q + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
    if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  };
}

/**
 * Takes away an even noise (a fan, hiss, a room) that it learns from a quiet stretch. Each moment and pitch is weighed by how far it
 * stands above the noise, with a memory of the moment before (Ephraim and Malah), so that no watery chirping is left behind.
 * @param amount how many dB at most; more than 18 begins to take the voice along
 */
function denoise(s, { from, to, amount = 12 }) {
  const N = s.hz > 60000 ? 4096 : s.hz > 24000 ? 2048 : 1024, H = N / 4, half = N / 2, win = Float64Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))), go = fft(N), least = lin(-amount);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (const x of s.ch) {
    const noise = new Float64Array(half + 1), a = Math.floor(from * s.hz), b = Math.min(x.length, Math.floor(to * s.hz));
    let count = 0;
    for (let i = a; i + N <= b || !count; i += H) { for (let k = 0; k < N; k++) { re[k] = (x[i + k] || 0) * win[k]; im[k] = 0; } go(re, im); for (let k = 0; k <= half; k++) noise[k] += re[k] * re[k] + im[k] * im[k]; count++; }
    for (let k = 0; k <= half; k++) noise[k] = (noise[k] / count) * 1.6 + 1e-12;
    const smooth = Float64Array.from(noise, (_, k) => (noise[Math.max(0, k - 1)] + 2 * noise[k] + noise[Math.min(half, k + 1)]) / 4);
    const before = new Float64Array(half + 1).fill(least * least), gain = new Float64Array(half + 1), last = new Float64Array(half + 1).fill(least), tail = new Float64Array(N);
    // What is written lies behind what is read, so that no second copy of an hour is needed.
    for (let i = -N + H; i < x.length; i += H) {
      for (let k = 0; k < N; k++) { const j = i + k; re[k] = (j >= 0 && j < x.length ? x[j] : 0) * win[k]; im[k] = 0; }
      go(re, im);
      for (let k = 0; k <= half; k++) {
        const p = (re[k] * re[k] + im[k] * im[k]) / smooth[k], prior = 0.96 * before[k] + 0.04 * Math.max(0, p - 1), g = Math.max(least, prior / (1 + prior));
        gain[k] = g; before[k] = g * g * p;
      }
      for (let k = 0; k <= half; k++) {
        const g = (gain[Math.max(0, k - 1)] + 2 * gain[k] + gain[Math.min(half, k + 1)]) / 4, now = g > last[k] ? g : Math.max(g, last[k] * 0.72); // it closes slowly, so that the end of a word is not bitten off
        last[k] = now; re[k] *= now; im[k] *= now;
        if (k && k < half) { re[N - k] = re[k]; im[N - k] = -im[k]; }
      }
      go(re, im, true);
      for (let k = 0; k < N; k++) tail[k] += re[k] * win[k] * 0.5; // four frames lie over each other
      for (let k = 0; k < H; k++) if (i + k >= 0 && i + k < x.length) x[i + k] = tail[k];
      tail.copyWithin(0, H); tail.fill(0, N - H);
    }
  }
  return s;
}

/** Mains hum and its overtones, each by a narrow notch that a voice does not miss. */
function dehum(s, { hz = 50, over = 8 } = {}) {
  for (let k = 1; k <= over && hz * k < s.hz * 0.45; k++) { const c = biquad('notch', s.hz, hz * k, { q: k < 3 ? 12 * k : 38 }); through(s, c, ...(k < 4 ? [c] : [])); }
  return s;
}

/** Turns the hissing s down only while it hisses. */
function deess(s, { from = 5500, amount = 8, over = -13 } = {}) {
  const c = biquad('low', s.hz, from, { q: 0.5 }), up = Math.exp(-1 / (s.hz * 0.001)), down = Math.exp(-1 / (s.hz * 0.045)), slow = Math.exp(-1 / (s.hz * 0.15));
  for (const x of s.ch) {
    let z1 = 0, z2 = 0, hi = 0, all = 1e-9, g = 1;
    for (let i = 0; i < x.length; i++) {
      const v = x[i], lo = c[0] * v + z1; z1 = c[1] * v - c[3] * lo + z2; z2 = c[2] * v - c[4] * lo;
      const h = v - lo, p = h * h;
      hi = p > hi ? up * hi + (1 - up) * p : down * hi + (1 - down) * p;
      all = Math.max(slow * all + (1 - slow) * v * v, all * 0.99998); // the voice as a whole, remembered over the s itself
      const much = 10 * Math.log10((hi + 1e-12) / (all + 1e-9)) - over, want = hi > 1e-6 && much > 0 ? Math.max(lin(-amount), lin(-much * 0.75)) : 1;
      g += (want - g) * (want < g ? 1 - up : 1 - down);
      x[i] = lo + h * g;
    }
  }
  return s;
}

/** Bass and height for a voice, or any points. @param points [{ hz, gain, q?, kind? }] */
function eq(s, { high = 0, low = 0, points = [] } = {}) {
  const cs = [];
  if (high) cs.push(biquad('high', s.hz, high, { q: 0.541 }), biquad('high', s.hz, high, { q: 1.306 }));
  if (low && low < s.hz * 0.45) cs.push(biquad('low', s.hz, low, { q: 0.541 }), biquad('low', s.hz, low, { q: 1.306 }));
  for (const p of points) cs.push(biquad(p.kind || 'peak', s.hz, p.hz, { q: p.q || (/shelf/.test(p.kind || '') ? 0.7 : 1), gain: p.gain }));
  return cs.length ? through(s, ...cs) : s;
}

/** Evens out loud and quiet words. All channels move together, or the picture would wander. */
function compress(s, { threshold = -22, ratio = 3, attack = 0.008, release = 0.12, knee = 6 } = {}) {
  const up = Math.exp(-1 / (s.hz * attack)), down = Math.exp(-1 / (s.hz * release)), rms = Math.exp(-1 / (s.hz * 0.01)), n = s.ch[0].length;
  let e = 0, g = 0, most = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const x of s.ch) v = Math.max(v, x[i] * x[i]);
    e = v > e ? v * (1 - rms * 0.98) + e * rms * 0.98 : e * rms + v * (1 - rms);
    const over = 10 * Math.log10(e + 1e-12) - threshold, want = over <= -knee / 2 ? 0 : (1 / ratio - 1) * (over < knee / 2 ? (over + knee / 2) ** 2 / (2 * knee) : over);
    g = want < g ? up * g + (1 - up) * want : down * g + (1 - down) * want;
    if (g < most) most = g;
    const k = lin(g);
    for (const x of s.ch) x[i] *= k;
  }
  s.pressed = most;
  return s;
}

/** Rides the fader slowly, so that a far or shy speaker is as loud as the other one. Pauses are left where they are. */
function level(s, { most = 9 } = {}) {
  const e = energies(s), n = Math.round(s.hz / 10), near = windows(e, Math.min(e.length, 8)).map(LU), all = near.filter((x) => x > -60).sort((a, b) => a - b);
  if (!all.length) return s;
  const want = at(all, 0.65), gate = at(all, 0.95) - 26, raw = new Float64Array(e.length + 1);
  let had = 0;
  for (let i = 0; i < raw.length; i++) { const l = near[clamp(i - 3, 0, near.length - 1)]; if (l > gate) had = clamp((want - l) * 0.85, -most, most); raw[i] = had; }
  const soft = raw.map((_, i) => { let sum = 0, c = 0; for (let k = Math.max(0, i - 6); k <= Math.min(raw.length - 1, i + 6); k++) { sum += raw[k]; c++; } return sum / c; });
  for (const x of s.ch) for (let i = 0; i < x.length; i++) { const p = i / n, k = Math.min(soft.length - 2, Math.floor(p)); x[i] *= lin(k < 0 ? soft[0] : soft[k] + (soft[k + 1] - soft[k]) * Math.min(1, p - k)); }
  return s;
}

/** Turns the sound between the words down a little; never off, as holes sound worse than a room. */
function gate(s, { line = null, amount = 10 } = {}) {
  const lv = levels(s), q = pauses(s, { min: 0.12, line, lv }), n = s.ch[0].length, g = lin(-amount), ramp = Math.round(s.hz * 0.05);
  for (const [a, b] of q.list) { const i0 = Math.floor(a * s.hz), i1 = Math.min(n, Math.floor(b * s.hz)); for (const x of s.ch) for (let i = i0; i < i1; i++) x[i] *= 1 - (1 - g) * Math.min(1, i0 ? (i - i0) / ramp : 1, i1 < n ? (i1 - i) / ramp : 1); }
  return s;
}

/** Nothing gets over the ceiling, and it sees each peak coming. */
function limit(s, { ceiling = -1, release = 0.08 } = {}) {
  const top = lin(ceiling), n = s.ch[0].length, W = Math.max(2, Math.round(s.hz * 0.004)), back = Math.exp(-1 / (s.hz * release));
  const high = (x, i) => Math.max(Math.abs(x[i]), Math.abs(((x[i] + (x[i + 1] || 0)) * 9 - (x[i - 1] || 0) - (x[i + 2] || 0)) / 16));
  const over = (x) => { for (let i = 0; i < n; i++) if (high(x, i) > top) return true; return false; };
  if (!s.ch.some(over)) return s;
  // The lowest that is needed within the next moment, then smoothed over that moment, so that it is down in time.
  const Q = W + 1, need = new Float32Array(Q), queue = new Int32Array(Q), line = new Float32Array(W).fill(1); // all go round, as an hour of sound is large enough
  let a = 0, b = 0, g = 1, sum = W;
  for (let i = 0, j = 0; i < n; i++) {
    for (; j < i + W; j++) { // it is always ahead of what has been turned down already
      let want = 1;
      if (j < n) for (const x of s.ch) { const p = high(x, j); if (p > top && top / p < want) want = top / p; }
      need[j % Q] = want;
      while (b > a && need[queue[(b - 1) % Q] % Q] >= need[j % Q]) b--;
      queue[b++ % Q] = j;
    }
    while (queue[a % Q] < i) a++;
    const low = need[queue[a % Q] % Q];
    g = low < g ? low : Math.min(low, 1 - (1 - g) * back);
    const k = i % W; sum += g - line[k]; line[k] = g;
    const m = Math.min(1, sum / W);
    for (const x of s.ch) x[i] *= m;
  }
  return s;
}
const louder = (s, d) => { const k = lin(d); for (const x of s.ch) for (let i = 0; i < x.length; i++) x[i] *= k; return s; };

/** Brings it to a loudness without its peaks being cut off. */
function toLoudness(s, { lufs = -16, ceiling = -1 } = {}) {
  let now = loudness(s).lufs;
  if (now <= -69) return s;
  for (let turn = 0; turn < 9; turn++) {
    louder(s, clamp(lufs - now, -40, 40));
    limit(s, { ceiling: ceiling - 0.2 });
    now = loudness(s).lufs;
    if (Math.abs(now - lufs) < 0.15) break;
  }
  // What still swings over between the samples is held there, before all of it is turned down for a few peaks.
  let over = peaks(s).truePeak - ceiling;
  for (let turn = 0, c = ceiling - 0.2; over > 0.05 && turn < 3; turn++) { c -= over; limit(s, { ceiling: c, release: 0.03 }); louder(s, clamp(lufs - loudness(s).lufs, 0, 0.5)); over = peaks(s).truePeak - ceiling; }
  return over > 0 ? louder(s, -over - 0.02) : s;
}

function fade(s, { from = 0, to = 0 } = {}) {
  const n = s.ch[0].length, a = Math.min(n, Math.round(from * s.hz)), b = Math.min(n, Math.round(to * s.hz));
  for (const x of s.ch) { for (let i = 0; i < a; i++) x[i] *= Math.sin((Math.PI / 2) * (i / a)); for (let i = 0; i < b; i++) x[n - 1 - i] *= Math.sin((Math.PI / 2) * (i / b)); }
  return s;
}

/** Another sample rate, with a filter first so that nothing folds back. */
function resample(s, hz) {
  if (s.hz === hz) return s;
  const r = s.hz / hz, n = Math.floor(s.ch[0].length / r), cut = Math.min(1, 1 / r) * 0.96, W = Math.ceil(16 / cut), STEPS = 512, table = new Float32Array((2 * W + 1) * STEPS + 1);
  for (let i = 0; i < table.length; i++) { const t = i / STEPS - W, w = 0.42 + 0.5 * Math.cos((Math.PI * t) / W) + 0.08 * Math.cos((2 * Math.PI * t) / W); table[i] = t === 0 ? cut : (Math.sin(Math.PI * t * cut) / (Math.PI * t)) * w; }
  const ch = s.ch.map((x) => { const y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * r, c = Math.floor(p), f = p - c; let v = 0; for (let k = -W + 1; k <= W; k++) { const q = x[c + k]; if (q) v += q * table[Math.round((k - f + W) * STEPS)]; } y[i] = v; } return y; });
  return { hz, ch };
}
const channels = (s, n) => {
  if (s.ch.length === n) return s;
  if (n === 1) { const x = new Float32Array(s.ch[0].length); for (const c of s.ch) for (let i = 0; i < x.length; i++) x[i] += c[i] / s.ch.length; return { hz: s.hz, ch: [x] }; }
  return { hz: s.hz, ch: Array.from({ length: n }, (_, i) => (s.ch[i] || s.ch[0]).slice()) };
};

/** Puts pieces one after the other. @param pieces [{ s, from, to }] seconds @param cross seconds of overlap at each joint
 * @param o { inPlace } the sound they come from is not needed any more: parts of one that stay in their order are then moved together within it */
function join(pieces, cross = 0.012, { inPlace = false } = {}) {
  const hz = pieces[0].s.hz, n = pieces[0].s.ch.length, spans = pieces.map((p) => ({ s: p.s, a: Math.max(0, Math.round(p.from * hz)), b: Math.min(p.s.ch[0].length, Math.round(p.to * hz)) })).filter((p) => p.b > p.a);
  const over = spans.map((p, i) => (i ? Math.min(Math.round((pieces[i].cross ?? cross) * hz), Math.floor((p.b - p.a) / 2), Math.floor((spans[i - 1].b - spans[i - 1].a) / 2)) : 0));
  const total = spans.reduce((t, p, i) => t + p.b - p.a - over[i], 0), here = inPlace && spans.every((p, i) => p.s === spans[0].s && (!i || p.a >= spans[i - 1].b));
  const ch = here ? spans[0].s.ch.map((x) => x.subarray(0, total)) : Array.from({ length: n }, () => new Float32Array(total));
  let to = 0;
  spans.forEach((p, i) => {
    to -= over[i];
    for (let c = 0; c < n; c++) {
      const x = p.s.ch[c] || p.s.ch[0], y = ch[c], len = p.b - p.a, o = over[i], tail = i + 1 < spans.length ? over[i + 1] : 0;
      for (let k = 0; k < len; k++) { let g = 1; if (k < o) g = Math.sin((Math.PI / 2) * (k / o)); if (len - k <= tail) g *= Math.cos((Math.PI / 2) * (1 - (len - k) / tail)); const v = x[p.a + k] * g; y[to + k] = k < o ? y[to + k] + v : v; }
    }
    to += p.b - p.a;
  });
  return { hz, ch };
}

/** What stays when pieces are taken out. @param cuts [[from, to]] @returns [[from, to]] */
function keep(total, cuts) {
  const out = [];
  let at0 = 0;
  for (const [a, b] of [...cuts].map(([a, b]) => [clamp(a, 0, total), clamp(b, 0, total)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) { if (a - at0 > 0.03) out.push([at0, a]); at0 = Math.max(at0, b); }
  if (total - at0 > 0.03) out.push([at0, total]);
  return out;
}
/** Where a moment of the original is after the cuts. */
const moved = (kept, t) => { let sum = 0; for (const [a, b] of kept) { if (t < a) return sum; if (t <= b) return sum + t - a; sum += b - a; } return sum; };

/** Where somebody speaks: [[from, to]] */
const talk = (voice) => keep(seconds(voice), pauses(voice, { min: 0.9 }).list);

/** @param talk from above. Music under a voice: down before the first word, up again only in a real pause. The music is changed, the voice is not. */
function duck(music, talk, { by = 12, at: when = 0, lead = 0.25, back = 0.9 } = {}) {
  const n = music.ch[0].length, hz = music.hz, up = lead * 1.2, g = new Float32Array(Math.ceil(n / 480) + 1);
  for (let k = 0; k < g.length; k++) { const t = (k * 480) / hz + when; let m = 0; for (const [a, b] of talk) { if (t < a - up) break; m = Math.max(m, t < a ? (t - a + up) / up : t <= b ? 1 : 1 - (t - b) / back); } g[k] = -by * clamp(m, 0, 1); }
  for (const x of music.ch) for (let i = 0; i < n; i++) { const p = i / 480, k = Math.floor(p); x[i] *= lin(g[k] + (g[k + 1] - g[k]) * (p - k) || g[k]); }
  return music;
}
function mix(s, other, from = 0) {
  const o = Math.round(from * s.hz);
  s.ch.forEach((x, c) => { const y = other.ch[c] || other.ch[0]; for (let i = 0; i < y.length; i++) if (i + o >= 0 && i + o < x.length) x[i + o] += y[i]; });
  return s;
}

module.exports = { biquad, filter, energies, loudness, peaks, levels, pauses, noiseAt, hum, measure, harsh, jumps, fft, denoise, dehum, deess, eq, compress, level, gate, limit, louder, toLoudness, fade, resample, channels, join, keep, moved, talk, duck, mix, seconds, same, tone, db, lin, clamp, round, FRAME };
