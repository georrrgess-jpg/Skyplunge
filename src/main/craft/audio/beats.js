'use strict';
// Where the beats of a piece of music are, so that a film can be cut to them: how suddenly each moment gets louder in each pitch,
// how often that repeats, and the chain of beats that fits both best (D. Ellis, "Beat tracking by dynamic programming").
const { fft, resample, channels } = require('./dsp');

const HZ = 11025, N = 512, HOP = 110, RATE = HZ / HOP;

function onsets(s) {
  const { ch: [x] } = resample(channels(s, 1), HZ), go = fft(N), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const edges = Array.from({ length: 25 }, (_, i) => Math.max(1, Math.min(N / 2, Math.round((40 * (5000 / 40) ** (i / 24)) / (HZ / N))))), out = new Float64Array(Math.max(0, Math.floor(x.length / HOP)));
  const low = new Float64Array(out.length), re = new Float64Array(N), im = new Float64Array(N);
  let last = null;
  for (let f = 0; f < out.length; f++) {
    for (let k = 0; k < N; k++) { re[k] = (x[f * HOP + k - N / 2] || 0) * win[k]; im[k] = 0; }
    go(re, im);
    const now = edges.slice(1).map((b, i) => { let p = 0; for (let k = edges[i]; k <= Math.max(edges[i], b - 1); k++) p += re[k] * re[k] + im[k] * im[k]; return Math.log10(1 + p * 1000); });
    if (last) now.forEach((v, i) => { const d = Math.max(0, v - last[i]); out[f] += d; if (i < 6) low[f] += d; });
    last = now;
  }
  const mean = out.reduce((a, b) => a + b, 0) / (out.length || 1), dev = Math.sqrt(out.reduce((a, b) => a + (b - mean) ** 2, 0) / (out.length || 1)) || 1;
  return { on: out.map((v) => v / dev), low, flat: mean < 1e-6 };
}

/** @returns { bpm, beats: [seconds], bars: [seconds of each first beat, as far as it can be told], sure: 0 to 1 } */
function beats(s) {
  const { on, low, flat } = onsets(s), n = on.length;
  if (flat || n < RATE * 3) return { bpm: 0, beats: [], bars: [], sure: 0 };
  const mean = on.reduce((a, b) => a + b, 0) / n, z = on.map((v) => v - mean), to = Math.min(n, Math.round(RATE * 90));
  let best = { v: -1, lag: 0 }, all = 0;
  for (let i = 0; i < to; i++) all += z[i] * z[i];
  const auto = [];
  for (let lag = 1; lag <= Math.round(RATE * 4); lag++) { let v = 0; for (let i = lag; i < to; i++) v += z[i] * z[i - lag]; auto[lag] = v / all; }
  const near = (lag) => { const k = Math.floor(lag), f = lag - k; return (auto[k] || 0) * (1 - f) + (auto[k + 1] || 0) * f; };
  for (let bpm = 60; bpm <= 200; bpm += 0.25) { // beats that fit also at two and four times the distance, and about 120 is likelier than 190
    const lag = (60 / bpm) * RATE, v = (near(lag) + 0.6 * near(2 * lag) + 0.5 * near(4 * lag)) * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.75) ** 2);
    if (v > best.v) best = { v, lag, bpm };
  }
  const { lag } = best, score = new Float64Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let top = 0;
    for (let j = Math.max(0, i - Math.round(2 * lag)); j <= i - Math.round(lag / 2); j++) { const v = score[j] - 80 * Math.log((i - j) / lag) ** 2; if (v > top) { top = v; from[i] = j; } }
    score[i] = on[i] + top;
  }
  let i = n - 1;
  for (let k = Math.max(0, n - Math.round(lag)); k < n; k++) if (score[k] > score[i]) i = k;
  const at = [];
  for (; i >= 0; i = from[i]) at.unshift(i);
  // The first beat of a bar is the one with the most in the bass.
  const sums = [0, 1, 2, 3].map((o) => at.filter((_, k) => k % 4 === o).reduce((a, f) => a + Math.max(...low.slice(Math.max(0, f - 2), f + 3)), 0)), first = sums.indexOf(Math.max(...sums));
  const time = (f) => Math.round((f / RATE) * 1000) / 1000, gaps = at.slice(1).map((f, k) => f - at[k]).sort((a, b) => a - b), len = at.length > 8 ? (at.at(-1) - at[0]) / (at.length - 1) : gaps[gaps.length >> 1] || lag;
  return { bpm: Math.round((60 * RATE) / len * 10) / 10, beats: at.map(time), bars: at.filter((_, k) => k % 4 === first).map(time), sure: Math.max(0, Math.min(1, near(lag))) };
}

module.exports = { beats };
