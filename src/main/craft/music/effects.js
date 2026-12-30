'use strict';
// What a producer puts behind an instrument: chorus, a guitar amplifier, echoes, a room, sidechain, and at the end the master.
// All of it works on whole tracks in place, as [left, right] of the same length.
const { SVF } = require('./voices');
const { filter, biquad } = require('./dsp');
const { hear, loudness } = require('./ears');

const TAU = Math.PI * 2, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), gain = (d) => 10 ** (d / 20);

/** Two copies a little later whose distance sways, in opposite directions left and right. */
function chorus([l, r], amount, rate, speed = 0.55) {
  const size = 4096, bl = new Float32Array(size), br = new Float32Array(size), wet = amount * 0.7;
  for (let i = 0; i < l.length; i++) {
    const p = i & (size - 1); bl[p] = l[i]; br[p] = r[i];
    const s = Math.sin(TAU * speed * i / rate), take = (b, ms) => { const d = ms * rate / 1000, q = p - d, k = Math.floor(q), f = q - k; return b[k & (size - 1)] * (1 - f) + b[(k + 1) & (size - 1)] * f; };
    const a = take(bl, 13 + 3.2 * s), b = take(br, 15.5 - 3.2 * s);
    l[i] = l[i] * (1 - wet * 0.25) + (a * 0.85 + b * 0.25) * wet; r[i] = r[i] * (1 - wet * 0.25) + (b * 0.85 + a * 0.25) * wet;
  }
}
function tremolo([l, r], [speed, depth], rate) { for (let i = 0; i < l.length; i++) { const s = Math.sin(TAU * speed * i / rate); l[i] *= 1 + depth * s; r[i] *= 1 - depth * s; } }
/** A horn that turns: louder, higher and nearer in turns. */
function leslie(x, rate) { chorus(x, 0.55, rate, 5.9); tremolo(x, [5.9, 0.16], rate); }
function wah([l, r], amount, rate) { for (const x of [l, r]) { const f = new SVF(); let e = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); e += (a - e) * (a > e ? 0.01 : 0.0004); if (!(i & 15)) f.set(420 + 9000 * Math.min(0.35, e), 2.4, rate); f.run(x[i]); x[i] = x[i] * (1 - amount) + f.bp * amount * 2.2; } } }

/** A pentode with a loudspeaker before it: tight below, pushed twice, and nothing above 5 kHz. */
function amp([l, r], amount, rate) {
  for (const x of l === r ? [l] : [l, r]) {
    filter(x, [biquad('high', 110, rate), biquad('high', 90, rate)], x);
    const push = 6 + 46 * amount, mid = new SVF().set(760, 0.7, rate), cab = [new SVF().set(4700, 0.75, rate), new SVF().set(5600, 0.6, rate)], bump = new SVF().set(2500, 1.3, rate), thump = new SVF().set(125, 1.1, rate); let last = 0, dc = 0;
    for (let i = 0; i < x.length; i++) {
      mid.run(x[i]); const v = x[i] + mid.bp * 0.5; let y = 0;
      for (let s = 1; s <= 4; s++) { const u = (last + (v - last) * s / 4) * push, w = Math.tanh(u + 0.25); y += Math.tanh(w * 1.8 - 0.2) * 0.25; }
      last = v; dc += (y - dc) * 0.0007; y -= dc;
      bump.run(y); thump.run(y); x[i] = cab[1].run(cab[0].run(y + bump.bp * 0.7 + thump.bp * 0.45)) * 0.5;
    }
  }
}
/** Warmth to dirt. The peaks stay where they were, what lies beneath comes up. */
function saturate([l, r], amount) {
  const k = 1 + amount * 5; let top = 1e-6;
  for (const x of [l, r]) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > top) top = a; }
  const out = top / Math.tanh(k);
  for (const x of l === r ? [l] : [l, r]) { let last = 0; for (let i = 0; i < x.length; i++) { const v = x[i] / top; x[i] = (Math.tanh(k * (last + v) / 2) + Math.tanh(k * v)) * 0.5 * out; last = v; } }
}

/** A line that is followed over time: [[sample, value], …], straight between them. */
const ramps = (points, length) => { const out = new Float32Array(length); let k = 0; for (let i = 0; i < length; i++) { while (k + 1 < points.length && points[k + 1][0] <= i) k++; const [a, x] = points[k], b = points[k + 1]; out[i] = !b || b[0] <= a ? x : x + (b[1] - x) * (i - a) / (b[0] - a); } return out; };

/** The kick pushes everything else down for a moment, which is what makes a floor move, and keeps the low end clean. */
function duck([l, r], hits, depth, release, rate) {
  const down = Math.round(0.006 * rate), up = Math.round(release * rate), g = new Float32Array(l.length).fill(1);
  for (const h of hits) for (let i = Math.max(0, h - 40), k = 0; k < down + up && i < g.length; i++, k++) { const v = k < down ? 1 - depth * (k / down) : 1 - depth * (1 - ((k - down) / up)) ** 1.7; if (v < g[i]) g[i] = v; }
  for (let i = 0; i < l.length; i++) { l[i] *= g[i]; if (r !== l) r[i] *= g[i]; }
}

/** Echoes that go from side to side, each a little darker. */
function echo([l, r], amount, seconds, rate, back = 0.42) {
  const d = Math.round(seconds * rate), a = new Float32Array(d), b = new Float32Array(d), la = new SVF().set(3400, 0.6, rate), lb = new SVF().set(3400, 0.6, rate), ha = new SVF().set(260, 0.6, rate), hb = new SVF().set(260, 0.6, rate);
  for (let i = 0, p = 0; i < l.length; i++) {
    const x = a[p], y = b[p]; la.run(y * back + (l[i] + r[i]) * 0.5); ha.run(la.b); lb.run(x * back + 0); hb.run(lb.b);
    a[p] = ha.hp; b[p] = x * 0.92 + hb.hp * 0; l[i] += x * amount; r[i] += y * amount;
    if (++p === d) p = 0;
  }
}

const SPACES = { room: { seconds: 0.55, size: 0.55, wait: 0.006, dark: 5200, early: 0.8 }, plate: { seconds: 1.5, size: 0.9, wait: 0.018, dark: 6800, early: 0.35 }, hall: { seconds: 2.9, size: 1.45, wait: 0.03, dark: 4600, early: 0.45 } };
const LINES = [1117, 1301, 1453, 1579, 1733, 1877, 2003, 2141, 2287, 2411, 2557, 2689, 2833, 2971, 3109, 3251];
/** A room: first a few reflections, then sixteen delays that feed one another, each losing its brightness as air and walls take it. Returns only the room. */
function reverb([l, r], space, rate) {
  const s = SPACES[space] || SPACES.plate, n = l.length, ol = new Float32Array(n), or = new Float32Array(n), K = 16, sizes = LINES.map((x) => Math.round(x * s.size * rate / 44100)), bufs = sizes.map((x) => new Float32Array(x + 64)), pos = new Int32Array(K), lp = new Float64Array(K), out = new Float64Array(K);
  const g = sizes.map((x) => 10 ** (-3 * x / (s.seconds * rate))), damp = 1 - Math.exp(-TAU * s.dark / rate);
  const wait = Math.round(s.wait * rate), pre = new Float32Array(16384), mask = 16383, taps = [[0.0071, 0.8, 0.3], [0.0113, -0.35, 0.75], [0.0179, 0.6, -0.4], [0.0237, -0.3, -0.55], [0.0311, 0.4, 0.35], [0.0419, -0.3, 0.3]].map(([t, a, b]) => [Math.round((t * s.size + s.wait * 0.4) * rate), a * s.early, b * s.early]);
  const diff = [142, 107, 379, 277].map((x) => new Float32Array(Math.round(x * rate / 44100))), dp = [0, 0, 0, 0], hp = new SVF().set(220, 0.6, rate), sway = new Float64Array(K);
  const rest = Math.round((s.seconds * 1.4 + 0.1) * rate); let quiet = rest;
  for (let i = 0; i < n; i++) {
    if (!(i & 63)) {
      // Where nothing comes in and the room has died away, there is nothing to reckon.
      let loud = false; for (let k = i, e = Math.min(n, i + 64); k < e; k++) if (l[k] > 1e-5 || l[k] < -1e-5 || r[k] > 1e-5 || r[k] < -1e-5) { loud = true; break; }
      quiet = loud ? 0 : quiet + 64;
      if (quiet > rest) { i += 63; continue; }
      for (let k = 0; k < 6; k++) sway[k] = 8 + 7.5 * Math.sin(i * (0.00003 + k * 0.000011) + k);
    }
    const p = i & mask; hp.run((l[i] + r[i]) * 0.5); pre[p] = hp.hp;
    let x = pre[(p - wait) & mask];
    for (let k = 0; k < 4; k++) { const b = diff[k], q = dp[k], c = k < 2 ? 0.72 : 0.6, v = b[q], w = x - c * v; b[q] = w; x = v + c * w; if (++dp[k] === b.length) dp[k] = 0; }
    let sum = 0;
    for (let k = 0; k < K; k++) { const b = bufs[k]; let q = pos[k] - sway[k]; if (q < 0) q += b.length; const a = q | 0, f = q - a, v = b[a] * (1 - f) + b[a + 1 === b.length ? 0 : a + 1] * f; lp[k] += (v - lp[k]) * damp; out[k] = lp[k] * g[k]; sum += out[k]; }
    sum *= 2 / K;
    let a = 0, c = 0;
    for (let k = 0; k < K; k++) { const b = bufs[k]; b[pos[k]] = out[k] - sum + x * (k & 1 ? -0.35 : 0.35); if (++pos[k] === b.length) pos[k] = 0; if (k & 1) c += out[k] * (k & 2 ? -1 : 1); else a += out[k] * (k & 2 ? -1 : 1); }
    for (const [d, tl, tr] of taps) { const v = pre[(p - d) & mask]; a += v * tl * 0.6; c += v * tr * 0.6; }
    ol[i] = a * 0.55; or[i] = c * 0.55;
  }
  return [ol, or];
}

// The master -----------------------------------------------------------------------------------------------------------------
const POINTS = [40, 100, 250, 1000, 3500, 10000];
/** How loud each octave of a finished song mostly is, against the one around 1 kHz, before the genre has its say. Averages of many released songs lie close to this. */
const USUAL = [3.5, 5.5, 2.5, 0, -4, -10];
function bell(hz, db, rate, q = 0.8) { const a = 10 ** (db / 40), w = TAU * hz / rate, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al / a; return [(1 + al * a) / a0, -2 * c / a0, (1 - al * a) / a0, -2 * c / a0, (1 - al / a) / a0]; }
/** The level of the octave around each of the points, against 1 kHz. */
function shape(heard) {
  const oct = (hz) => { const s = heard.spectrum.filter((p) => p.hz >= hz / 1.45 && p.hz <= hz * 1.45); return 10 * Math.log10(s.reduce((a, p) => a + 10 ** (p.db / 10), 0) / (s.length || 1) * 6 + 1e-12); };
  const all = POINTS.map(oct), mid = (oct(700) + oct(1000) + oct(1400)) / 3;
  return all.map((x) => x - mid);
}
/** What has to be done to lie where such music lies, at most 5 dB and never all of it: the mix is still its own. Where next to nothing is, nothing was meant to be. */
const correction = (heard, tilt) => shape(heard).map((x, i) => (i === 3 ? 0 : (USUAL[i] + (tilt?.[i] || 0) - x > 13 ? 0 : clamp((USUAL[i] + (tilt?.[i] || 0) - x) * 0.72, -6, i === 0 ? 3 : 5))));

/** Glue: when the whole gets loud, it is held back a little, left and right alike. The lowest notes do not decide it alone. */
function glue([l, r], rate, { over = -16, ratio = 2, attack = 0.02, release = 0.16 } = {}) {
  const ka = 1 - Math.exp(-1 / (attack * rate)), kr = 1 - Math.exp(-1 / (release * rate)), hp = new SVF().set(120, 0.6, rate); let e = 0, most = 0;
  for (let i = 0; i < l.length; i++) { const m = (l[i] + r[i]) * 0.5; hp.run(m); const p = Math.max(hp.hp * hp.hp * 1.6, m * m * 0.5); e += (p - e) * (p > e ? ka : kr); const d = 10 * Math.log10(e + 1e-12) - over, cut = d > 0 ? d * (1 - 1 / ratio) : 0; if (cut > most) most = cut; const g = gain(-cut); l[i] *= g; r[i] *= g; }
  return most;
}
/** What lies a quarter, a half and three quarters of the way between two samples. */
const BETWEEN = [0.25, 0.5, 0.75].map((f) => Array.from({ length: 8 }, (_, k) => { const x = k - 3 - f, w = 0.42 + 0.5 * Math.cos(Math.PI * x / 4.5) + 0.08 * Math.cos(2 * Math.PI * x / 4.5); return Math.sin(Math.PI * x) / (Math.PI * x) * w; }));
/** Never above the ceiling, also between the samples: it looks 4 ms ahead and turns down before the peak comes. */
function limit([l, r], push, ceiling, rate) {
  const n = l.length, need = new Float32Array(n), ahead = Math.round(0.004 * rate), top = gain(ceiling);
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (const x of [l, r]) {
      const a = Math.abs(x[i]); if (a > m) m = a;
      if (a * push > top * 0.55 && i > 3 && i < n - 4) for (const k of BETWEEN) { const v = Math.abs(x[i - 3] * k[0] + x[i - 2] * k[1] + x[i - 1] * k[2] + x[i] * k[3] + x[i + 1] * k[4] + x[i + 2] * k[5] + x[i + 3] * k[6] + x[i + 4] * k[7]); if (v > m) m = v; }
    }
    m *= push; need[i] = m > top ? top / m : 1;
  }
  // The lowest need within the look-ahead, then smoothed over just as long: so the gain is there in time and never clicks.
  const least = new Float32Array(n), q = new Int32Array(n); let a = 0, b = 0;
  for (let i = 0; i < n + ahead; i++) { if (i < n) { while (b > a && need[q[b - 1]] >= need[i]) b--; q[b++] = i; } const at = i - ahead; if (at >= 0) { while (q[a] < at) a++; least[at] = need[q[a]]; } }
  const kr = 1 - Math.exp(-1 / (0.09 * rate)); let g = 1, sum = 0; const box = new Float32Array(ahead).fill(1); sum = ahead;
  for (let i = 0; i < n; i++) { g = least[i] < g ? least[i] : g + (least[i] - g) * kr; const p = i % ahead; sum += g - box[p]; box[p] = g; const v = (sum / ahead) * push; l[i] = clamp(l[i] * v, -top, top); r[i] = clamp(r[i] * v, -top, top); }
}
/** Bends only the highest peaks, so that the limiter has less to do. */
function clip([l, r], push, amount) { const knee = 1 - 0.45 * amount; for (const x of [l, r]) for (let i = 0; i < x.length; i++) { const v = x[i] * push, a = Math.abs(v); x[i] = a <= knee ? v : Math.sign(v) * (knee + (1.02 - knee) * Math.tanh((a - knee) / (1.02 - knee))); } }

/**
 * Makes the sum of all tracks a finished song, in place.
 * @param o { target: LUFS, tilt: see ./genres.js, drive: 0..1 }  @returns { heard, moved: [dB at each point], held: dB }
 */
function master(x, rate, { target = -10, tilt = null, drive = 0.3, ceiling = -1 } = {}) {
  const [l, r] = x;
  for (const c of x) filter(c, [biquad('high', 27, rate)], c);
  // Below 110 Hz both sides are one, or a club's subwoofer takes half of it away.
  const side = new Float32Array(l.length); for (let i = 0; i < l.length; i++) side[i] = (l[i] - r[i]) / 2;
  const high = filter(side, [biquad('high', 110, rate, 0.55), biquad('high', 110, rate, 1.3)]);
  for (let i = 0; i < l.length; i++) { const m = (l[i] + r[i]) / 2; l[i] = m + high[i]; r[i] = m - high[i]; }
  let heard = hear(x, rate); const moved = POINTS.map(() => 0);
  for (let turn = 0; turn < 2 && heard.lufs > -100; turn++) { const c = correction(heard, tilt).map((v, i) => clamp(v, -6 - moved[i], 5 - moved[i])); const eq = c.map((v, i) => (Math.abs(v) > 0.3 ? bell(POINTS[i], v, rate, i === 0 || i === 5 ? 0.6 : 0.85) : null)).filter(Boolean); c.forEach((v, i) => (moved[i] += v)); if (eq.length) for (const y of x) filter(y, eq, y); heard = hear(x, rate); }
  const first = gain(-15 - heard.lufs); for (const c of x) for (let i = 0; i < c.length; i++) c[i] *= first;
  const held = glue(x, rate, { over: -14, ratio: 1.6 + drive * 0.8 });
  let now = loudness(x, rate).lufs;
  if (drive > 0.15) { clip(x, gain(clamp(target - now, 0, 9)) * (0.92 + drive * 0.2), drive); now = loudness(x, rate).lufs; }
  const a = Float32Array.from(l), b = Float32Array.from(r); let push = target - now, under = ceiling - 0.1;
  for (let turn = 0; turn < 4; turn++) {
    l.set(a); r.set(b); limit(x, gain(push), under, rate);
    const off = target - loudness(x, rate).lufs; if (Math.abs(off) < 0.25) break;
    push = Math.min(16, push + off * 1.25);
  }
  heard = hear(x, rate);
  // What is still too high between the samples is taken off the whole; that is a fraction of a decibel.
  if (heard.truePeak > ceiling) { const g = gain(ceiling - heard.truePeak - 0.02); for (const c of x) for (let i = 0; i < c.length; i++) c[i] *= g; heard = hear(x, rate); }
  return { heard, moved: moved.map((v) => +v.toFixed(1)), held: +held.toFixed(1) };
}

module.exports = { chorus, tremolo, leslie, wah, amp, saturate, ramps, duck, echo, reverb, master, shape, USUAL, POINTS, gain, SPACES };
