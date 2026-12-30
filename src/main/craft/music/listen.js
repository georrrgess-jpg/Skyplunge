'use strict';
// Listens to what the user has recorded or already has: how fast it is, in which key, which chords, and for something hummed
// or whistled the notes themselves. What is only a guess is said to be one, since a hum has no drums to tell the beat by.
const { stft, fft, resample, mono, median } = require('./dsp');
const { NAMES, FLATS, nameOf } = require('./piece');

const RATE = 22050, HOP = 256, FPS = RATE / HOP; // about 86 looks a second
const LONGEST = 600; // seconds that are listened to
const mean = (list) => { let s = 0; for (const v of list) s += v; return s / (list.length || 1); };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const round = (x, digits = 0) => { const k = 10 ** digits; return Math.round(x * k) / k; };
const mod = (a, n) => ((a % n) + n) % n;

/** How much begins at each moment: overall, in the depths (kick, bass) and at the top (hats). A wavering voice does not count as beginning anew. */
function begins(x) {
  const size = 1024, hz = RATE / size, edges = [];
  for (let f = 30; f < 10000; f *= 2 ** (1 / 5)) edges.push(Math.max((edges.at(-1) ?? 0) + 1, Math.round(f / hz)));
  const B = edges.length - 1, rows = [];
  let top = 0;
  stft(x, { size, hop: HOP }, (power) => {
    const row = new Float32Array(B);
    for (let b = 0; b < B; b++) { let s = 0; for (let k = edges[b]; k < edges[b + 1]; k++) s += power[k]; row[b] = Math.sqrt(s); if (row[b] > top) top = row[b]; }
    rows.push(row);
  });
  const all = new Float32Array(rows.length), low = new Float32Array(rows.length), scale = 300 / (top || 1);
  for (const row of rows) for (let b = 0; b < B; b++) row[b] = Math.log1p(row[b] * scale);
  for (let t = 2; t < rows.length; t++) for (let b = 0; b < B; b++) {
    const old = rows[t - 2], before = Math.max(old[b], b ? old[b - 1] : 0, b < B - 1 ? old[b + 1] : 0), more = rows[t][b] - before;
    if (more > 0) { all[t] += more / B; if (edges[b] * hz < 140) low[t] += more / 4; }
  }
  // What is usual around a moment is taken off, so that only what stands out is left.
  const out = [all, low].map((e) => {
    const flat = new Float32Array(e.length), wide = Math.round(FPS * 0.25);
    let sum = 0;
    for (let t = 0; t < e.length + wide; t++) { if (t < e.length) sum += e[t]; if (t - 2 * wide - 1 >= 0) sum -= e[t - 2 * wide - 1]; if (t >= wide) flat[t - wide] = Math.max(0, e[t - wide] - sum / (2 * wide + 1)); }
    return flat;
  });
  return { all: out[0], low: out[1] };
}

/** How strongly a curve swings at so many times a second, and where in its swing it stands. */
function swing(e, hertz, from = 0, to = e.length) {
  const step = 2 * Math.PI * hertz / FPS, c = Math.cos(step), s = Math.sin(step);
  let re = 0, im = 0, a = Math.cos(step * from), b = -Math.sin(step * from);
  for (let t = from; t < to; t++) { re += e[t] * a; im += e[t] * b; const n = a * c + b * s; b = b * c - a * s; a = n; }
  return { size: Math.hypot(re, im), turn: Math.atan2(-im, re) / (2 * Math.PI) };
}

const PRIOR = (bpm, middle = 118, wide = 0.75) => Math.exp(-((Math.log2(bpm / middle) / wide) ** 2) / 2);
/** The tempo of something with a steady pulse, from how alike the sound is to itself a beat, two, three and four later. */
function pulse({ all, low }) {
  const n = all.length, e = Float32Array.from(all, (v, i) => v + low[i] * 0.5), longest = Math.min(n - 1, Math.round(FPS * 5)), power = mean(e.map((v) => v * v)) || 1e-9, like = new Float32Array(longest + 2), part = Math.min(n, Math.round(FPS * 90)), begin = (n - part) >> 1;
  // The moments of a beat never fall on whole frames, so the curve is made a little broader first.
  const soft = new Float32Array(n);
  for (let i = 0; i < n; i++) soft[i] = ((e[i - 2] || 0) + 2 * (e[i - 1] || 0) + 3 * e[i] + 2 * (e[i + 1] || 0) + (e[i + 2] || 0)) / 9;
  const own = mean(soft);
  for (let lag = 1; lag <= longest; lag++) { let s = 0, c = 0; for (let i = begin; i + lag < begin + part; i++) { s += (soft[i] - own) * (soft[i + lag] - own); c++; } like[lag] = c > FPS ? s / c / power : 0; }
  const at = (lag) => { const i = Math.floor(lag), f = lag - i; return i < longest ? like[i] * (1 - f) + like[i + 1] * f : 0; };
  const list = [];
  for (let bpm = 55; bpm <= 200; bpm *= 1.004) {
    const beat = FPS * 60 / bpm;
    let sum = 0, weight = 0;
    for (const [k, w] of [[1, 1], [2, 1], [3, 0.5], [4, 1], [8, 0.6]]) if (beat * k < longest) { sum += w * at(beat * k); weight += w; }
    list.push({ bpm, raw: sum / weight, score: Math.max(0, sum / weight) * PRIOR(bpm) });
  }
  const peaks = list.filter((p, i) => p.score > 0 && p.score >= (list[i - 1]?.score ?? 0) && p.score >= (list[i + 1]?.score ?? 0)).sort((a, b) => b.score - a.score).slice(0, 6);
  if (!peaks.length) return null;
  // Finer and finer over a longer and longer stretch: a whole song tells the tempo to a hundredth.
  const fine = (bpm) => {
    let steady = true;
    const strength = (b, to) => swing(e, b / 60, 0, to).size + swing(e, b / 30, 0, to).size * 0.7 + swing(e, b / 15, 0, to).size * 0.4;
    for (let len = Math.min(n, FPS * 10), first = true; ; len = Math.min(n, len * 3)) {
      const width = first ? 0.02 : 1.2 * 60 * FPS / (len / 3) / bpm * 0.5;
      let best = bpm, most = 0;
      for (let i = -24; i <= 24; i++) { const b = bpm * (1 + width * i / 24), s = strength(b, Math.floor(len)); if (s > most) { most = s; best = b; } }
      const share = most / (len || 1);
      if (!first && share < fine.share * 0.45) { steady = false; break; } // they played freely: the tempo of the beginning stays
      fine.share = share; bpm = best; first = false;
      if (len >= n) break;
    }
    return { bpm, steady };
  };
  const { bpm, steady } = fine(peaks[0].bpm);
  const others = peaks.slice(1).map((p) => ({ bpm: p.bpm, weight: p.score / peaks[0].score })), rival = others.find((o) => o.weight > 0.6 && ![0.5, 1, 2].some((k) => Math.abs(o.bpm / bpm / k - 1) < 0.03));
  return { bpm, steady, sure: clamp((peaks[0].raw * 1.6) * (rival ? 1.25 - rival.weight * 0.7 : 1)), others };
}

/** Where the beats are, and which of them begins a bar. `opens` is when the first sound comes, in seconds. */
function downbeat({ all, low }, bpm, changes, opens) {
  const beat = FPS * 60 / bpm, n = all.length, near = (e, t) => { const i = Math.round(t); let m = 0; for (let k = -2; k <= 2; k++) m = Math.max(m, e[i + k] || 0); return m; };
  const sumAt = (phase, step, e) => { let s = 0, c = 0; for (let t = phase; t < n; t += step) { s += near(e, t); c++; } return s / (c || 1); };
  const topLow = Math.max(...Array.from({ length: 32 }, (_, i) => sumAt(beat * i / 32, beat, low))) || 1, topAll = Math.max(...Array.from({ length: 32 }, (_, i) => sumAt(beat * i / 32, beat, all))) || 1;
  let phase = 0, most = -1;
  for (let i = 0; i < 64; i++) { const p = beat * i / 64, s = sumAt(p, beat, all) / topAll + sumAt(p, beat, low) / topLow; if (s > most) { most = s; phase = p; } }
  // Finer: the middle of what begins close to it.
  let up = 0, down = 0;
  for (let t = phase; t < n; t += beat) for (let k = -4; k <= 4; k++) { const i = Math.round(t) + k, v = (all[i] || 0) ** 2; up += v * (i - t); down += v; }
  phase = mod(phase + (down ? up / down : 0), beat);
  if (beat - phase < 3) phase -= beat;
  const first = opens * FPS, bars = [0, 1, 2, 3].map((k) => {
    const from = phase + k * beat, nearFirst = Math.abs(mod(first - from + 2 * beat, 4 * beat) - 2 * beat) < beat * 0.3;
    return sumAt(from, 4 * beat, low) / topLow + (changes ? 1.6 * changes(from / FPS, 4 * beat / FPS) : 0) + (nearFirst ? 1 : 0); // recordings mostly begin with a bar
  });
  const k = bars.indexOf(Math.max(...bars));
  let start = phase + k * beat;
  while (start - 4 * beat > -4) start -= 4 * beat;
  return { beat: phase / FPS, bar: Math.max(0, start / FPS) };
}

/** Peaks of the spectrum, for keys and chords: for each look [{ midi, size }]. */
function tones(x) {
  const size = 8192, hop = 2048, hz = RATE / size, from = Math.floor(32 / hz), to = Math.ceil(2100 / hz), frames = [];
  stft(x, { size, hop }, (p) => {
    let top = 0;
    for (let k = from; k < to; k++) if (p[k] > top) top = p[k];
    const list = [], floor = Math.max(top * 1e-4, 1e-9);
    for (let k = from; k < to; k++) if (p[k] > floor && p[k] > p[k - 1] && p[k] >= p[k + 1]) {
      // Broad heaps are noise from drums, not tones.
      if (p[k] < 4 * Math.min(p[k - 3], p[k + 3])) continue;
      const a = Math.log(p[k - 1] + 1e-20), b = Math.log(p[k]), c = Math.log(p[k + 1] + 1e-20), f = (k + 0.5 * (a - c) / (a - 2 * b + c || 1)) * hz;
      list.push({ midi: 69 + 12 * Math.log2(f / 440), size: p[k] ** 0.3 });
    }
    frames.push({ list, loud: top });
  });
  const top = frames.reduce((m, f) => Math.max(m, f.loud), 0);
  for (const f of frames) if (f.loud < top * 1e-5) f.list = [];
  return { frames, fps: RATE / hop };
}

/** How far off the concert pitch it is, in parts of a semitone, -0.5 to 0.5. */
function tuning(midis, weights) {
  let a = 0, b = 0, sum = 0;
  midis.forEach((m, i) => { const w = weights[i]; a += w * Math.cos(2 * Math.PI * m); b += w * Math.sin(2 * Math.PI * m); sum += w; });
  return sum && Math.hypot(a, b) / sum > 0.08 ? Math.atan2(b, a) / (2 * Math.PI) : 0;
}

const EVEN = (c) => { const top = Math.max(...c); return top ? Array.from(c, (v) => v / top) : Array.from(c); };
/** The twelve notes of an octave and how strong each is; `low` is the same for the bass only. */
function chroma(list, off) {
  const c = new Float64Array(12), low = new Float64Array(12);
  for (const { midi, size } of list) {
    const m = midi - off, whole = Math.round(m), w = size * Math.max(0, 1 - 1.6 * Math.abs(m - whole));
    // A tone may also be the third, fifth … overtone of a lower one, so that one gets a share of it.
    c[mod(whole, 12)] += w; c[mod(whole - 19, 12)] += w * 0.25; c[mod(whole - 28, 12)] += w * 0.12;
    if (whole < 53) low[mod(whole, 12)] += w * (whole < 45 ? 1.3 : 1);
  }
  return { c, low };
}

const PROFILES = { // how well each step fits a key: from listening tests (Krumhansl) and from counted scores (Temperley)
  major: [[6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057, 0.4]],
  minor: [[6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17], [0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.3, 0.2]],
};
function alike(a, b) {
  const ma = mean(a), mb = mean(b);
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < a.length; i++) { x += (a[i] - ma) * (b[i] - mb); y += (a[i] - ma) ** 2; z += (b[i] - mb) ** 2; }
  return y && z ? x / Math.sqrt(y * z) : 0;
}
// In C major and A minor there are none, but what is borrowed there is mostly a B flat or an E flat.
const FLAT_KEYS = { major: [0, 5, 10, 3, 8, 1], minor: [9, 2, 7, 0, 5, 10, 3] };
const flatKey = (root, mode) => FLAT_KEYS[mode].includes(root);
const keyName = (root, mode) => `${(flatKey(root, mode) ? FLATS : NAMES)[root]} ${mode}`;
/** @param notes twelve weights  @param extra (root, mode) => a little more for what else speaks for a key */
function keyOf(notes, extra = () => 0) {
  if (!notes.some((v) => v > 0)) return null;
  const list = [], all = notes.reduce((a, b) => a + b, 0), SCALES = { major: [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1], minor: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0.6] };
  for (const mode of ['major', 'minor']) for (let root = 0; root < 12; root++) {
    const turned = Array.from({ length: 12 }, (_, i) => notes[(i + root) % 12]);
    list.push({ root, mode, name: keyName(root, mode), fit: mean(PROFILES[mode].map((p) => alike(turned, p))) - 0.9 * turned.reduce((s, v, i) => s + v * (1 - SCALES[mode][i]), 0) / all + extra(root, mode) });
  }
  list.sort((a, b) => b.fit - a.fit);
  const [one, two] = list;
  return { root: one.root, mode: one.mode, name: one.name, sure: round(clamp((one.fit - two.fit) * 3 + (one.fit - 0.6) * 0.5, 0, 0.95), 2), or: two.name, flats: flatKey(one.root, one.mode) };
}

const CHORDS = [['', [0, 4, 7], 0], ['m', [0, 3, 7], 0], ['dim', [0, 3, 6], 0.07], ['maj7', [0, 4, 7, 11], 0.035], ['m7', [0, 3, 7, 10], 0.035], ['7', [0, 4, 7, 10], 0.045], ['sus4', [0, 5, 7], 0.07]];
/** The chord that explains these notes best. */
function chordOf({ c, low }, key) {
  const notes = EVEN(c), bass = EVEN(low), size = Math.hypot(...notes);
  if (!size) return null;
  let best = null, second = 0;
  for (let root = 0; root < 12; root++) for (const [kind, steps, cost] of CHORDS) {
    let dot = 0, home = 0;
    for (const s of steps) { dot += notes[(root + s) % 12]; if (key && [0, 2, key.mode === 'major' ? 4 : 3, 5, 7, key.mode === 'major' ? 9 : 8, key.mode === 'major' ? 11 : 10].includes(mod(root + s - key.root, 12))) home++; }
    const fit = dot / (size * Math.sqrt(steps.length)) + 0.2 * bass[root] - cost + 0.05 * home / steps.length;
    if (!best || fit > best.fit) { if (best && best.root !== root) second = best.fit; best = { root, kind, fit }; } else if (root !== best.root && fit > second) second = fit;
  }
  return { ...best, sure: clamp((best.fit - second) * 5) };
}

/** How high one voice sings at each moment (YIN), as [{ midi or 0, loud }], with the likeliest path through all guesses. */
function voice(x, from = 0, to = x.length) {
  const W = 1024, LONG = 400, SHORT = 10, size = 2048, run = fft(size), re = new Float64Array(size), im = new Float64Array(size), d = new Float64Array(LONG + 1), looks = [];
  for (let at = from; at < to; at += HOP) {
    const s = at - ((W + LONG) >> 1), get = (i) => (i >= 0 && i < x.length ? x[i] : 0);
    let e0 = 0, loud = 0;
    for (let i = 0; i < size; i++) { const v = i < W + LONG ? get(s + i) : 0; im[i] = v; re[i] = i < W ? v : 0; if (i < W) e0 += v * v; }
    for (let i = at - 256; i < at + 256; i++) loud += get(i) ** 2;
    const look = { loud: Math.sqrt(loud / 512), some: [] };
    looks.push(look);
    if (e0 < 1e-7 * W) continue;
    run(re, im);
    // The two real signals are taken apart, one is multiplied with the mirrored other, and back: all shifts at once.
    for (let k = 0; k <= size / 2; k++) {
      const q = (size - k) % size, ar = (re[k] + re[q]) / 2, ai = (im[k] - im[q]) / 2, br = (im[k] + im[q]) / 2, bi = (re[q] - re[k]) / 2, pr = ar * br + ai * bi, pi = ar * bi - ai * br;
      re[k] = pr; im[k] = -pi; re[q] = pr; im[q] = pi;
    }
    run(re, im);
    let e = e0, sum = 0;
    d[0] = 1;
    for (let t = 1; t <= LONG; t++) { e += get(s + W + t - 1) ** 2 - get(s + t - 1) ** 2; const v = Math.max(0, e0 + e - 2 * re[t] / size); sum += v; d[t] = sum ? v * t / sum : 1; }
    let first = 0;
    for (let t = SHORT; t < LONG && look.some.length < 5; t++) if (d[t] < 0.5 && d[t] <= d[t - 1] && d[t] < d[t + 1]) {
      const a = d[t - 1], b = d[t], c = d[t + 1], near = t + 0.5 * (a - c) / (a - 2 * b + c || 1);
      first ||= near;
      look.some.push({ midi: 69 + 12 * Math.log2(RATE / near / 440), cost: b + 0.05 * Math.log2(near / first), clear: b });
    }
  }
  const loudest = looks.map((l) => l.loud).sort((a, b) => a - b), high = loudest[Math.floor(loudest.length * 0.95)] || 0;
  let old = [{ cost: 0, midi: 0, back: null }];
  const trail = [];
  for (const look of looks) {
    const quiet = look.loud < high * 0.04, now = [{ midi: 0, own: quiet ? 0 : 0.3 }, ...(quiet ? [] : look.some.map((s) => ({ midi: s.midi, own: s.cost, clear: s.clear })))];
    for (const n of now) {
      n.cost = Infinity;
      for (const o of old) { const c = o.cost + (n.midi && o.midi ? Math.min(0.5, Math.abs(n.midi - o.midi) * 0.04) : n.midi || o.midi ? 0.12 : 0); if (c < n.cost) { n.cost = c; n.back = o; } }
      n.cost += n.own;
    }
    old = now; trail.push(now);
  }
  let last = old.reduce((a, b) => (b.cost < a.cost ? b : a), old[0]);
  const out = new Array(looks.length);
  for (let i = looks.length - 1; i >= 0; i--) { out[i] = { midi: last.midi, loud: looks[i].loud, clear: last.clear ?? 1 }; last = last.back; }
  return { looks: out, high };
}

/** Notes from the wavering line of a voice: the likeliest steps, not each wobble. Times in seconds. */
function notesOf({ looks, high }) {
  const sung = looks.filter((l) => l.midi);
  if (sung.length < 5) return { notes: [], off: 0 };
  const off = tuning(sung.map((l) => l.midi), sung.map((l) => l.loud)), N = 128, SWITCH = 1.7;
  let cost = new Float64Array(N + 1);
  const from = [];
  for (const l of looks) {
    let best = 0;
    for (let s = 1; s <= N; s++) if (cost[s] < cost[best]) best = s;
    const next = new Float64Array(N + 1), back = new Uint8Array(N + 1);
    for (let s = 0; s <= N; s++) {
      const stay = cost[s], move = cost[best] + SWITCH, dev = l.midi ? l.midi - off - s : 0;
      back[s] = stay <= move ? s : best;
      next[s] = Math.min(stay, move) + (s === N ? (l.midi ? 0.6 : 0) : l.midi ? Math.min(4, dev * dev * 5) * 0.15 : 0.3); // state N is silence
    }
    from.push(back); cost = next;
  }
  let s = cost.indexOf(Math.min(...cost));
  const path = new Uint8Array(looks.length);
  for (let i = looks.length - 1; i >= 0; i--) { path[i] = s; s = from[i][s]; }
  const notes = [], add = (a, b, pitch) => { if (b - a >= 5) notes.push({ from: a / FPS, to: b / FPS, pitch, loud: Math.max(...looks.slice(a, b).map((l) => l.loud)) }); };
  for (let i = 0; i < path.length;) {
    let j = i + 1;
    while (j < path.length && path[j] === path[i]) j++;
    if (path[i] !== N) {
      // The same note struck again shows as a dip in loudness followed by a rise.
      let a = i;
      for (let t = i + 7; t < j - 5; t++) {
        const low = Math.min(...looks.slice(Math.max(i, t - 7), t).map((l) => l.loud)), now = looks[t + 1].loud;
        if (t - a >= 7 && now > low * 1.7 && now > high * 0.12 && looks[t + 2].loud >= now * 0.95 && now > looks[t - 1].loud * 1.12) { add(a, t, path[i]); a = t; }
      }
      add(a, j, path[i]);
    }
    i = j;
  }
  return { notes, off };
}

/** The tempo behind notes that nobody drummed to: the grid on which most of them fall, the longer ones on beats. */
function grid(notes) {
  if (notes.length < 4) return null;
  const list = [], width = 0.035;
  const fit = (bpm, phase) => {
    const beat = 60 / bpm;
    let s = 0, all = 0;
    for (const n of notes) {
      const w = 0.5 + Math.min(1, (n.to - n.from) / beat), at = (n.from - phase) / beat;
      let best = 0;
      for (const [part, value] of [[1, 1], [2, 0.72], [4, 0.45]]) { const off = (at * part - Math.round(at * part)) / part * beat; best = Math.max(best, value * Math.exp(-((off / width) ** 2) / 2)); }
      s += w * best; all += w;
    }
    return s / all;
  };
  const chance = (bpm) => { const beat = 60 / bpm, k = width * 2.5 / beat; return Math.min(0.9, k * (1 + 0.72 + 2 * 0.45)); }; // what notes at any moment would get
  for (let bpm = 60; bpm <= 185; bpm *= 1.0045) {
    const beat = 60 / bpm;
    let phase = 0, best = -1;
    for (let i = 0; i < 24; i++) { const s = fit(bpm, beat * i / 24); if (s > best) { best = s; phase = beat * i / 24; } }
    list.push({ bpm, phase, score: (best - chance(bpm)) * PRIOR(bpm, 108, 0.9), raw: best });
  }
  list.sort((a, b) => b.score - a.score);
  let top = list[0];
  for (const width1 of [0.004, 0.001]) for (let i = -5; i <= 5; i++) for (let k = -6; k <= 6; k++) { const bpm = top.bpm * (1 + width1 * i / 5), phase = top.phase + k * width1 * 3, raw = fit(bpm, phase); if (raw > top.raw + 1e-6) top = { ...top, bpm, phase, raw }; }
  const rival = list.find((p) => ![0.5, 1, 2].some((k) => Math.abs(p.bpm / top.bpm / k - 1) < 0.035));
  return { bpm: top.bpm, phase: top.phase, sure: clamp((top.raw - 0.35) * 1.1 * clamp((top.score - (rival?.score || 0)) * 8 + 0.35) * Math.min(1, notes.length / 10)), others: rival ? [{ bpm: rival.bpm, weight: rival.score / top.score }] : [] };
}

/** How much of the sound is struck (short and broad, as drums are) and not held: 0 to 1. From up to 24 seconds out of the middle. */
function struck(x) {
  const long = Math.min(x.length, RATE * 24), from = (x.length - long) >> 1, rows = [];
  stft(x.subarray(from, from + long), { size: 1024, hop: 512 }, (p) => rows.push(Float32Array.from(p.subarray(3, 460), (v) => Math.sqrt(v))));
  const T = 8, few = new Float32Array(2 * T + 1), mid = () => { few.sort(); return few[T]; }, bins = rows[0].length;
  let hit = 0, held = 0;
  for (let t = 0; t < rows.length; t++) for (let k = t % 4; k < bins; k += 4) {
    const v = rows[t][k];
    if (v < 1e-3) continue;
    for (let i = -T; i <= T; i++) few[i + T] = rows[t + i]?.[k] ?? 0;
    const h = mid();
    for (let i = -T; i <= T; i++) few[i + T] = rows[t][k + i] ?? 0;
    const p = mid(), share = p * p / (p * p + h * h || 1);
    const w = Math.sqrt(v); hit += w * share; held += w * (1 - share); // quiet hats count beside loud chords
  }
  return hit / (hit + held || 1);
}

const sureness = (s) => (s > 0.7 ? 'quite sure' : s > 0.4 ? 'fairly sure' : 'only a guess');
/**
 * @param sound { channels, rate }, as wav.js reads it
 * @returns { kind: 'hum' (one voice or one instrument) | 'beat' (drums, no notes) | 'song' (drums and notes) | 'chords' (notes, no drums) | 'silence',
 *   seconds, tempo: { bpm, sure 0..1, half, double, or: another one, steady } or null, key: { root, mode, name, sure, or, flats, cents } or null,
 *   firstBeat: seconds to the first bar, chords: [{ beat, length, symbol, root, sure }], melody: [{ beat, length, pitch, vel }], words: [lines] }
 */
function listen({ channels, rate }) {
  const full = mono(channels.map((c) => c.subarray(0, Math.round(LONGEST * rate)))), seconds = channels[0].length / rate, x = Float32Array.from(resample(full, rate, RATE));
  const middle = mean(x);
  let top = 0;
  for (let i = 0; i < x.length; i++) { x[i] -= middle; const a = Math.abs(x[i]); if (a > top) top = a; }
  const none = { kind: 'silence', seconds: round(seconds, 2), tempo: null, key: null, firstBeat: 0, chords: [], melody: [], words: ['There is nothing to be heard in this recording.'] };
  if (top < 0.001 || x.length < RATE * 0.3) return none;
  for (let i = 0; i < x.length; i++) x[i] /= top;

  const hits = struck(x), part = Math.min(x.length, RATE * 12), start = (x.length - part) >> 1;
  let line = voice(x, start, start + part);
  const loud = line.looks.filter((l) => l.loud > line.high * 0.15), clear = loud.filter((l) => l.midi && l.clear < 0.18).length / (loud.length || 1);
  const heights = loud.filter((l) => l.midi).map((l) => l.midi), one = clear > 0.8 && hits < 0.5 && median(heights) > 38;
  const tone = tones(x), sounding = tone.frames.filter((f) => f.list.length);
  // Of drums only a little is left that keeps its pitch from one look to the next.
  let kept = 0, all = 0;
  for (let i = 2; i < tone.frames.length; i++) { const old = tone.frames[i - 2].list; for (const p of tone.frames[i].list) if (p.midi > 47) { all += p.size; if (old.some((q) => Math.abs(q.midi - p.midi) < 0.12)) kept += p.size; } }
  const held = all ? kept / all : 0, kind = one ? 'hum' : hits > 0.5 && held < 0.45 ? 'beat' : hits > 0.37 ? 'song' : 'chords';
  const feel = { hits: round(hits, 3), clear: round(clear, 3), held: round(held, 3) }; // for whoever has to find out why it was taken for something else

  let tempo = null, key = null, firstBeat = 0, melody = [], chords = [], pulsed = null;
  if (kind === 'hum') {
    if (part < x.length) line = voice(x);
    const { notes, off } = notesOf(line), g = grid(notes), weights = new Float64Array(12);
    for (const n of notes) weights[n.pitch % 12] += Math.min(1.5, n.to - n.from);
    // Tunes mostly end on their key note, and often begin with a note of its chord.
    const last = notes.at(-1)?.pitch % 12, first = notes[0]?.pitch % 12;
    key = notes.length >= 3 ? keyOf(weights, (root, mode) => (last === root ? 0.2 : 0) + (first === root ? 0.1 : [7, mode === 'major' ? 4 : 3].includes(mod(first - root, 12)) ? 0.04 : 0)) : null;
    if (key) Object.assign(key, { sure: round(key.sure * Math.min(1, notes.length / 12), 2), cents: Math.round(off * 100) });
    if (g) tempo = { bpm: g.bpm, sure: g.sure * 0.85, steady: true, others: g.others };
    const bpm = tempo?.bpm || 100, beat = 60 / bpm, begin = notes[0]?.from || 0;
    firstBeat = g ? g.phase + Math.floor((begin - g.phase) / beat + 0.13) * beat : begin;
    const strongest = Math.max(...notes.map((n) => n.loud), 1e-9), grain = (v) => Math.round(v * 4) / 4;
    for (const n of notes) {
      const at = Math.max(0, grain((n.from - firstBeat) / beat)), length = Math.max(0.25, grain((n.to - n.from) / beat));
      const before = melody.at(-1);
      if (before && before.beat === at) { if (length > before.length) melody.pop(); else continue; }
      melody.push({ beat: at, length, pitch: n.pitch, vel: round(clamp(0.35 + 0.65 * n.loud / strongest, 0.1, 1), 2) });
    }
    melody.forEach((n, i) => { const next = melody[i + 1]; if (next) { const room = next.beat - n.beat; if (n.length > room || room - n.length <= 0.25) n.length = room; } }); // a short breath between two notes is no rest
  } else {
    pulsed = begins(x);
    tempo = pulse(pulsed);
    const peaks = sounding.flatMap((f) => f.list.filter((p) => p.midi > 52)), off = kind === 'beat' ? 0 : tuning(peaks.map((p) => p.midi), peaks.map((p) => p.size));
    const looks = kind === 'beat' ? [] : tone.frames.map((f) => chroma(f.list, off)), sum = (from, to) => {
      const c = new Float64Array(12), low = new Float64Array(12);
      for (let i = Math.max(0, Math.ceil(from * tone.fps)); i <= Math.min(looks.length - 1, to * tone.fps); i++) for (let k = 0; k < 12; k++) { c[k] += looks[i].c[k]; low[k] += looks[i].low[k]; }
      return { c, low };
    };
    // Chords change with the bar more often than within it.
    const beat = tempo ? 60 / tempo.bpm : 0.5, differs = (t) => 1 - Math.max(0, alike(sum(t - beat * 1.1, t - 0.12).c, sum(t + 0.12, t + beat * 1.1).c));
    const changes = looks.length ? (from, step) => { const list = []; for (let t = from + step; t < Math.min(seconds, 60) - beat; t += step) list.push(differs(t)); return mean(list); } : null;
    if (tempo) firstBeat = downbeat(pulsed, tempo.bpm, changes, Math.max(0, x.findIndex((v) => Math.abs(v) > 0.02)) / RATE).bar;
    if (looks.length) {
      const whole = sum(0, seconds);
      key = keyOf(EVEN(whole.c), (root) => 0.1 * EVEN(whole.low)[root]);
      const bar = beat * 4, end = seconds - 0.2, found = [], flats = key?.flats, names = (k) => (flats ? FLATS : NAMES)[k];
      for (let b = 0; firstBeat + b * beat < end && found.length < 800; b += 4) {
        const at = firstBeat + b * beat, edge = Math.min(0.12, beat / 4), halves = [0, 2].map((h) => chordOf(sum(at + h * beat + edge, Math.min(end, at + (h + 2) * beat - edge)), key)), one = chordOf(sum(at + edge, Math.min(end, at + bar - edge)), key);
        const two = halves[0] && halves[1] && (halves[0].root !== halves[1].root || (halves[0].kind[0] === 'm') !== (halves[1].kind[0] === 'm')) && halves[0].fit + halves[1].fit > 2 * (one?.fit || 0) + 0.06;
        for (const [ch, from, length] of two ? [[halves[0], b, 2], [halves[1], b + 2, 2]] : [[one, b, 4]]) if (ch) found.push({ beat: from, length, symbol: names(ch.root) + ch.kind, root: ch.root, sure: round(ch.sure, 2) });
      }
      // The first chord, the last one and the one that comes most say which of two related keys it is.
      if (key && found.length > 1) {
        const kindOf = (c) => c.symbol.slice(names(c.root).length), minor = (c) => /^(m(?!aj)|dim)/.test(kindOf(c)), all = found.reduce((n, c) => n + c.length, 0), clean = new Float64Array(12);
        for (const c of found) for (const s of CHORDS.find(([k]) => k === kindOf(c))[1]) clean[(c.root + s) % 12] += c.length * (s > 7 ? 0.5 : 1); // without the overtones that the sound itself is full of
        const heard = EVEN(whole.c), notes = EVEN(clean).map((v, i) => v + 0.3 * heard[i]), is = (c, root, mode) => +(c.root === root && minor(c) === (mode === 'minor'));
        key = keyOf(notes, (root, mode) => 0.08 * EVEN(whole.low)[root] + 0.26 * is(found[0], root, mode) + 0.07 * is(found.at(-1), root, mode) + 0.15 * found.reduce((n, c) => n + c.length * is(c, root, mode), 0) / all);
        const symbols = found.map((c) => (key.flats ? FLATS : NAMES)[c.root] + kindOf(c));
        found.forEach((c, i) => { c.symbol = symbols[i]; });
      }
      if (key) Object.assign(key, { cents: Math.round(off * 100), sure: Math.min(0.7, key.sure) }); // of a full mix it is wrong now and then, mostly by a related key
      chords = found;
    }
  }
  if (tempo) {
    const bpm = Math.abs(tempo.bpm - Math.round(tempo.bpm)) < (kind === 'hum' ? 0.5 : 0.12) ? Math.round(tempo.bpm) : round(tempo.bpm, 1), other = tempo.others.find((o) => o.weight > 0.5 && ![0.5, 1, 2].some((k) => Math.abs(o.bpm / bpm / k - 1) < 0.03));
    tempo = { bpm, sure: round(tempo.sure, 2), half: round(bpm / 2, 1), double: round(bpm * 2, 1), or: other ? round(other.bpm, 1) : null, steady: tempo.steady };
  }
  return { ...none, kind, tempo, key, firstBeat: round(firstBeat, 3), chords, melody, words: tell({ kind, seconds, tempo, key, firstBeat, chords, melody }), feel };
}

/** The same in plain lines, for the model that writes the music and for the user. */
function tell({ kind, seconds, tempo, key, firstBeat, chords, melody }) {
  const say = { hum: 'One voice or instrument alone, a melody without drums', beat: 'Drums without a melody or chords', song: 'Drums together with notes', chords: 'Chords or several voices without drums' }[kind];
  const out = [`${say}, ${round(seconds, 1)} seconds long.`];
  if (tempo) out.push(`Tempo about ${tempo.bpm} BPM, ${sureness(tempo.sure)}${kind === 'hum' && tempo.sure <= 0.7 ? ', since there are no drums to tell it by' : ''}. It could also be counted as ${tempo.bpm > 118 ? tempo.half : tempo.double}${tempo.or ? ` or perhaps ${tempo.or}` : ''}.${tempo.steady ? '' : ' It was not played evenly.'}`);
  else out.push('No steady tempo can be made out.');
  if (key) out.push(`Key ${key.name}, ${sureness(key.sure)}${key.sure <= 0.7 ? `; ${key.or} is possible too` : ''}.${Math.abs(key.cents) >= 12 ? ` It is ${Math.abs(key.cents)} cents ${key.cents > 0 ? 'higher' : 'lower'} than concert pitch.` : ''}`);
  if (kind !== 'hum' && tempo) out.push(`The first bar begins at ${round(firstBeat, 2)} seconds.`);
  if (chords.length) {
    const bars = [];
    for (const c of chords.slice(0, 32)) { const b = Math.floor(c.beat / 4); bars[b] = bars[b] ? `${bars[b]} ${c.symbol}` : c.symbol; }
    out.push(`Chords bar by bar: ${bars.join(' | ')}${chords.length > 32 ? ' …' : ''}. They are estimated; sevenths are easily missed.`);
  }
  if (melody.length) out.push(`${melody.length} notes from ${nameOf(Math.min(...melody.map((n) => n.pitch)), key?.flats)} to ${nameOf(Math.max(...melody.map((n) => n.pitch)), key?.flats)}, as note at beat for length: ${melody.slice(0, 48).map((n) => `${nameOf(n.pitch, key?.flats)}@${n.beat}/${n.length}`).join(' ')}${melody.length > 48 ? ' …' : ''}.`);
  return out;
}

module.exports = { listen, keyOf };
