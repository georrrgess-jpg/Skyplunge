'use strict';
// Bob's ears: what can be measured of a finished mix or of one track. Loudness is measured as broadcasters and streaming
// services do it (ITU-R BS.1770-4 and EBU R128), so the figures can be compared with those of any other program.
const { db, fft, hann, sinc, biquad } = require('./dsp');

const BANDS = { sub: [20, 60], bass: [60, 150], lowmid: [150, 400], mid: [400, 1500], highmid: [1500, 5000], high: [5000, 10000], air: [10000, 20000] };
const SILENT = -120; // stands for "nothing", so that figures can be printed and compared
const SIZE = 8192, LOOKS = 1600; // so many spectra at most, spread evenly over the song
const round = (x, digits = 1) => { const k = 10 ** digits; return Math.round(x * k) / k; };
const level = (power) => Math.max(SILENT, db(power));

/** The two filters that weigh sound as the ear does, for any sample rate. */
function weighting(rate) {
  const shelf = () => {
    const k = Math.tan(Math.PI * 1681.974450955533 / rate), q = 0.7071752369554196, vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416, a0 = 1 + k / q + k * k;
    return [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0];
  };
  const k = Math.tan(Math.PI * 38.13547087602444 / rate), q = 0.5003270373238773, a0 = 1 + k / q + k * k;
  return [shelf(), [1, -2, 1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]];
}

/** Energy after the weighting for each tenth of a second, all channels together. */
function tenths(channels, n, rate) {
  const step = rate / 10, count = Math.floor(n / step), out = new Float64Array(count), [[a0, a1, a2, a3, a4], [, , , c3, c4]] = weighting(rate);
  for (const x of channels) {
    let z1 = 0, z2 = 0, y1 = 0, y2 = 0, i = 0;
    for (let t = 0; t < count; t++) {
      const end = Math.round((t + 1) * step), from = i;
      let sum = 0;
      for (; i < end; i++) {
        const v = x[i] + 1e-18, s = a0 * v + z1; // the tiny amount keeps the filters out of numbers that are slow to reckon with
        z1 = a1 * v - a3 * s + z2; z2 = a2 * v - a4 * s;
        const y = s + y1;
        y1 = -2 * s - c3 * y + y2; y2 = s - c4 * y;
        sum += y * y;
      }
      out[t] += sum / (end - from);
    }
  }
  return out;
}

const lufs = (energy) => Math.max(SILENT, -0.691 + db(energy));
function over(energy, width) { // the mean over `width` tenths, for every tenth
  const out = [];
  let sum = 0;
  for (let i = 0; i < energy.length; i++) { sum += energy[i]; if (i >= width) sum -= energy[i - width]; if (i >= width - 1) out.push(Math.max(0, sum) / width); }
  return out;
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
function gated(blocks, below) {
  const loud = blocks.filter((e) => lufs(e) > -70);
  if (!loud.length) return [];
  const gate = lufs(mean(loud)) - below;
  return loud.filter((e) => lufs(e) > gate);
}

const PHASES = 4, TAPS = 24;
let between = null;
/** The highest level between the samples too, four times as fine. Only places near the highest one are looked at closely. */
function truePeak(channels, n, peak, rate) {
  between ||= sinc(PHASES, TAPS, 1, 6);
  let best = peak;
  const half = TAPS / 2;
  for (const x of channels) for (let i = 0; i < n - 1; i++) {
    // Between two samples it can rise well above both, yet in music never by more than about two thirds.
    const limit = best * 0.6;
    if (x[i] < limit && x[i] > -limit && x[i + 1] < limit && x[i + 1] > -limit) continue;
    const from = i - half + 1;
    for (let p = 1; p < PHASES; p++) {
      let sum = 0;
      const at = p * TAPS;
      if (from >= 0 && from + TAPS <= n) for (let t = 0; t < TAPS; t++) sum += x[from + t] * between[at + t];
      else for (let t = 0; t < TAPS; t++) sum += (x[from + t] || 0) * between[at + t];
      if (sum > best) best = sum; else if (-sum > best) best = -sum;
    }
    if (rate >= 176400) break;
  }
  return best;
}

/** How the energy lies over the frequencies, and how wide it is there. */
function spectrum(l, r, n, rate) {
  const run = fft(SIZE), w = hann(SIZE), re = new Float64Array(SIZE), im = new Float64Array(SIZE), half = SIZE / 2, all = new Float64Array(half + 1), side = new Float64Array(half + 1);
  const hop = Math.max(SIZE / 2, Math.ceil(n / LOOKS)), stereo = r !== l;
  for (let from = 0; from === 0 || from + SIZE <= n; from += hop) {
    for (let i = 0; i < SIZE; i++) { const j = from + i; re[i] = j < n ? l[j] * w[i] : 0; im[i] = stereo && j < n ? r[j] * w[i] : 0; }
    run(re, im);
    // Two real signals went in as one complex one; here they are taken apart again.
    for (let k = 1; k <= half; k++) {
      const q = SIZE - k, lr = (re[k] + re[q]) / 2, li = (im[k] - im[q]) / 2;
      if (!stereo) { all[k] += lr * lr + li * li; continue; }
      const rr = (im[k] + im[q]) / 2, ri = (re[q] - re[k]) / 2;
      all[k] += (lr * lr + li * li + rr * rr + ri * ri) / 2;
      side[k] += ((lr - rr) ** 2 + (li - ri) ** 2) / 4;
    }
  }
  const hz = rate / SIZE;
  const sum = (list, a, b) => { // with a share of the bins at both ends, or a narrow band would be off by a good deal
    let s = 0;
    for (let k = Math.max(1, Math.floor(a / hz)); k <= Math.min(half, Math.ceil(b / hz)); k++) s += list[k] * Math.max(0, Math.min(b, (k + 0.5) * hz) - Math.max(a, (k - 0.5) * hz)) / hz;
    return s;
  };
  const total = sum(all, 15, rate / 2) || 1e-20, there = total > 1e-15;
  const bands = Object.fromEntries(Object.entries(BANDS).map(([name, [a, b]]) => [name, there ? round(Math.max(SILENT, db(sum(all, a, b) / total))) : SILENT]));
  let weight = 0, amount = 0;
  for (let k = 1; k <= half; k++) { const m = Math.sqrt(all[k]); weight += m * k * hz; amount += m; }
  // Sixths of an octave, relative to the whole: for the picture, and for the slope of it all.
  const curve = [];
  for (let f = 20; f < Math.min(20000, rate / 2); f *= 2 ** (1 / 6)) curve.push({ hz: round(f), db: there ? round(Math.max(SILENT, db(sum(all, f * 2 ** (-1 / 12), f * 2 ** (1 / 12)) / total))) : SILENT });
  const used = curve.filter((p) => p.hz >= 60 && p.hz <= 10000), xs = used.map((p) => Math.log2(p.hz)), ys = used.map((p) => Math.max(-90, p.db)), mx = mean(xs), my = mean(ys);
  const slope = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / (xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1);
  const wide = (a, b) => { const s = sum(side, a, b), whole = sum(all, a, b); return !there || !stereo || s < whole * 1e-7 ? -60 : round(Math.max(-60, Math.min(60, db(s / Math.max(1e-20, whole - s))))); };
  return { bands, curve, tilt: there ? round(slope - 3, 2) : 0, centroid: there ? Math.round(weight / (amount || 1)) : 0, width: { all: wide(20, rate / 2), low: wide(20, 120) } };
}

/** Stretches where nothing sounds: [{ from, to, length, where: 'start' | 'middle' | 'end' }], in seconds, from 0.4 s on. */
function gaps(channels, n, rate, whole) {
  const step = Math.round(rate / 50), floor = Math.max(1e-6, 10 ** ((Math.min(-10, whole) - 45) / 10)), out = [];
  let from = -1;
  const count = Math.floor(n / step);
  for (let t = 0; t <= count; t++) {
    let quiet = false;
    if (t < count) {
      let top = 0;
      for (const x of channels) { let sum = 0; for (let i = t * step; i < (t + 1) * step; i++) sum += x[i] * x[i]; top = Math.max(top, sum / step); }
      quiet = top < floor;
    }
    if (quiet && from < 0) from = t;
    if (!quiet && from >= 0) {
      if ((t - from) * step >= 0.4 * rate) out.push({ from: round(from * step / rate, 2), to: round(t * step / rate, 2), length: round((t - from) * step / rate, 2), where: from === 0 ? 'start' : t === count ? 'end' : 'middle' });
      from = -1;
    }
  }
  return out;
}

/**
 * @param channels one or two Float32Arrays  @param rate samples a second
 * @returns levels in dB (LUFS, dBTP, dBFS), `bands` in dB relative to the whole, `tilt` in dB per octave (pink noise is -3),
 *   `width` as side against mid in dB (0 is very wide, -60 is mono), `curve` the loudness of each second, `spectrum` [{ hz, db }]
 */
function hear(channels, rate) {
  const n = Math.min(...channels.map((c) => c.length)), two = channels.slice(0, 2), [l, r = l] = two;
  const energy = tenths(two, n, rate);
  const blocks = over(energy, 4), threes = over(energy, 30), kept = gated(blocks, 10);
  let peak = 0, square = 0, clipped = 0, lr = 0, ll = 0, rr = 0;
  const sums = [];
  for (const x of two) {
    let sum = 0, all = 0, run = 0;
    for (let i = 0; i < n; i++) {
      const v = x[i], a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      sum += v; all += v * v;
      if (a >= 0.9999) run++; else if (run) { if (run >= 2 || peak > 1.0001) clipped += run; run = 0; } // one sample at the top is a peak, several in a row are clipping
    }
    if (run >= 2) clipped += run;
    sums.push(sum / (n || 1)); square += all;
  }
  if (r !== l) for (let i = 0; i < n; i++) { const a = l[i], b = r[i]; lr += a * b; ll += a * a; rr += b * b; }
  const power = square / ((n || 1) * two.length), rms = level(power), top = level(peak * peak), look = spectrum(l, r, n, rate);
  const loud = gated(threes, 20).map(lufs).sort((a, b) => a - b), part = (p) => loud[Math.round((loud.length - 1) * p)] ?? 0;
  const curve = [];
  for (let s = 0; s < n / rate; s++) { const some = energy.slice(s * 10, s * 10 + 10); if (some.length >= 5 || !s) curve.push(round(lufs(mean(Array.from(some))))); }
  const highest = (list) => (list.length ? round(lufs(list.reduce((a, b) => Math.max(a, b), 0)), 2) : SILENT);
  return {
    seconds: round(n / rate, 2), lufs: kept.length ? round(lufs(mean(kept)), 2) : SILENT, shortTerm: highest(threes.length ? threes : blocks), momentary: highest(blocks), lra: loud.length > 1 ? round(part(0.95) - part(0.1)) : 0,
    truePeak: round(level(truePeak(two, n, peak, rate) ** 2), 2), peak: round(top, 2), rms: round(rms, 2), crest: round(top - rms), clipped, dc: round(Math.max(...sums.map(Math.abs)), 5),
    correlation: r === l || !(ll && rr) ? 1 : round(lr / Math.sqrt(ll * rr), 3), width: look.width, bands: look.bands, tilt: look.tilt, centroid: look.centroid, silence: gaps(two, n, rate, rms), curve, spectrum: look.curve,
  };
}

/** Only how loud it is, in a tenth of the time: { lufs, momentary }. */
function loudness(channels, rate) {
  const blocks = over(tenths(channels, Math.min(...channels.map((c) => c.length)), rate), 4), kept = gated(blocks, 10);
  return { lufs: kept.length ? lufs(mean(kept)) : SILENT, momentary: blocks.length ? lufs(blocks.reduce((a, b) => Math.max(a, b), 0)) : SILENT };
}

module.exports = { hear, loudness, BANDS, SILENT };
