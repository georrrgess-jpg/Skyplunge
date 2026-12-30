'use strict';
// The arithmetic behind listening to sound: a fast Fourier transform, windows, small filters and a change of the sample rate.
// Plain JavaScript with tables that are made once, as a song of three minutes has to be looked at in a second or two.

const TAU = 2 * Math.PI, SMALL = 1e-20;
const db = (power) => 10 * Math.log10(Math.max(power, SMALL));
const gain = (decibel) => 10 ** (decibel / 20);

const plans = new Map();
/** A transform of n values (n a power of two), in place, over two arrays: the real and the imaginary halves. */
function fft(n) {
  if (plans.has(n)) return plans.get(n);
  if (n < 2 || n & (n - 1)) throw new Error(`An FFT needs a power of two, not ${n}.`);
  const cos = new Float64Array(n), sin = new Float64Array(n), swap = new Uint32Array(n);
  // The turns of each stage stand one after the other, so that the inner loop reads them in order.
  for (let half = 1; half < n; half *= 2) for (let k = 0; k < half; k++) { cos[half + k] = Math.cos(Math.PI * k / half); sin[half + k] = -Math.sin(Math.PI * k / half); }
  for (let i = 1; i < n; i++) swap[i] = (swap[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  const run = (re, im) => {
    for (let i = 1; i < n; i++) {
      const j = swap[i];
      if (j > i) { const a = re[i], b = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b; }
    }
    for (let i = 0; i < n; i += 2) { const a = re[i + 1], b = im[i + 1]; re[i + 1] = re[i] - a; im[i + 1] = im[i] - b; re[i] += a; im[i] += b; }
    for (let half = 2; half < n; half *= 2) for (let from = 0; from < n; from += 2 * half) for (let k = 0, i = from, j = from + half; k < half; k++, i++, j++) {
      const c = cos[half + k], s = sin[half + k], a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c;
      re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
    }
  };
  plans.set(n, run);
  return run;
}

const reals = new Map();
/** The transform of n real values: `run(input, re, im)` fills n/2+1 bins; the input is left as it is. */
function rfft(n) {
  if (reals.has(n)) return reals.get(n);
  const m = n / 2, inner = fft(m), cos = new Float64Array(m + 1), sin = new Float64Array(m + 1), a = new Float64Array(m), b = new Float64Array(m);
  for (let k = 0; k <= m; k++) { cos[k] = Math.cos(TAU * k / n); sin[k] = Math.sin(TAU * k / n); }
  const run = (x, re, im) => {
    for (let i = 0; i < m; i++) { a[i] = x[2 * i]; b[i] = x[2 * i + 1]; }
    inner(a, b);
    for (let k = 0; k <= m; k++) {
      const p = k === m ? 0 : k, q = k === 0 || k === m ? 0 : m - k;
      const er = (a[p] + a[q]) / 2, ei = (b[p] - b[q]) / 2, or = (b[p] + b[q]) / 2, oi = (a[q] - a[p]) / 2;
      re[k] = er + or * cos[k] + oi * sin[k]; im[k] = ei + oi * cos[k] - or * sin[k];
    }
  };
  reals.set(n, run);
  return run;
}

const windows = new Map();
function hann(n) {
  if (!windows.has(n)) windows.set(n, Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(TAU * i / n)));
  return windows.get(n);
}

/** Calls each(power, frame, seconds) for the power spectrum around every `hop`; the array is the same one each time. Frames are centred. */
function stft(x, { size, hop, rate = 1 }, each) {
  const run = rfft(size), w = hann(size), bins = size / 2 + 1, part = new Float64Array(size), re = new Float64Array(bins), im = new Float64Array(bins), power = new Float64Array(bins);
  const count = Math.floor(x.length / hop) + 1, half = size / 2;
  for (let f = 0; f < count; f++) {
    const from = f * hop - half;
    for (let i = 0; i < size; i++) { const j = from + i; part[i] = j >= 0 && j < x.length ? x[j] * w[i] : 0; }
    run(part, re, im);
    for (let k = 0; k < bins; k++) power[k] = re[k] * re[k] + im[k] * im[k];
    each(power, f, f * hop / rate);
  }
  return count;
}

/** The numbers of a second-order filter, as [b0, b1, b2, a1, a2]. */
function biquad(kind, hz, rate, q = Math.SQRT1_2) {
  const w = TAU * Math.min(hz, rate * 0.49) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b = { low: [(1 - c) / 2, 1 - c, (1 - c) / 2], high: [(1 + c) / 2, -1 - c, (1 + c) / 2], band: [al, 0, -al] }[kind];
  return [b[0] / a0, b[1] / a0, b[2] / a0, -2 * c / a0, (1 - al) / a0];
}
/** Sends x through one or more of these filters; a new array, or `out`. */
function filter(x, list, out = new Float32Array(x.length)) {
  let from = x;
  for (const [b0, b1, b2, a1, a2] of Array.isArray(list[0]) ? list : [list]) {
    let z1 = 0, z2 = 0;
    for (let i = 0; i < from.length; i++) { const v = from[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; out[i] = y; }
    from = out;
  }
  return out;
}
/** Follows a value slowly, for curves: `ms` is how long it takes to get most of the way. */
function smooth(x, ms, rate) {
  const k = 1 - Math.exp(-1000 / (ms * rate)), out = new Float32Array(x.length);
  for (let i = 0, y = x[0] || 0; i < x.length; i++) out[i] = y += k * (x[i] - y);
  return out;
}

const bessel = (x) => { let sum = 1, part = 1; for (let k = 1; k < 30; k++) { part *= (x / (2 * k)) ** 2; sum += part; } return sum; };
/** One set of a low pass per place between two samples: `taps` numbers for each of `phases`. `cut` is relative to half the rate. */
function sinc(phases, taps, cut, beta = 8) {
  const table = new Float32Array(phases * taps), half = taps / 2, base = bessel(beta);
  for (let p = 0; p < phases; p++) {
    let sum = 0;
    for (let t = 0; t < taps; t++) {
      const x = t - half + 1 - p / phases, u = x / half, v = Math.abs(u) >= 1 ? 0 : bessel(beta * Math.sqrt(1 - u * u)) / base * cut * (x === 0 ? 1 : Math.sin(Math.PI * cut * x) / (Math.PI * cut * x));
      table[p * taps + t] = v; sum += v;
    }
    for (let t = 0; t < taps; t++) table[p * taps + t] /= sum;
  }
  return table;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** The same sound at another sample rate. What would be too high for the new rate is taken out first. */
function resample(x, from, to) {
  if (from === to) return x;
  const g = gcd(Math.round(from), Math.round(to)), up = Math.round(to) / g, down = Math.round(from) / g, cut = Math.min(1, to / from);
  const taps = 2 * Math.ceil(16 / cut), half = taps / 2, phases = up <= 1024 ? up : 1024, table = sinc(phases, taps, cut * 0.94), n = Math.floor(x.length * up / down), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const whole = Math.floor(i * down / up), rest = i * down - whole * up, p = phases === up ? rest : Math.round(rest / up * phases) % phases;
    const first = whole - half + 1 + (phases !== up && rest / up * phases >= phases - 0.5 ? 1 : 0), at = p * taps;
    let sum = 0;
    if (first >= 0 && first + taps <= x.length) for (let t = 0; t < taps; t++) sum += x[first + t] * table[at + t];
    else for (let t = Math.max(0, -first); t < taps && first + t < x.length; t++) sum += x[first + t] * table[at + t];
    out[i] = sum;
  }
  return out;
}

/** All channels as one. */
function mono(channels) {
  if (channels.length === 1) return channels[0];
  const n = Math.min(...channels.map((c) => c.length)), out = new Float32Array(n), k = 1 / channels.length;
  for (const c of channels) for (let i = 0; i < n; i++) out[i] += c[i] * k;
  return out;
}
const median = (list) => { const s = Array.from(list).sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

module.exports = { db, gain, fft, rfft, hann, stft, biquad, filter, smooth, sinc, resample, mono, median };
