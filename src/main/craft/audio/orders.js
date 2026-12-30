'use strict';
// What the thread in ./work.js can be told to do. Each order works from files to files and answers with plain numbers.
const W = require('./wav');
const D = require('./dsp');
const { draw } = require('./graph');

const HZ = 48000;
const FILLER = /^(?:u+h*m+|u+h+|e+r+m*|a+h*m+|h+m+|m+h*m+|ä+h*m*|e+u+h+|ehm|öh+m*)$/i;
const { round, clamp } = D;

/** @param o { file, picture } */
function measure({ file, picture, min }) {
  const s = W.read(file), m = D.measure(s, { min });
  if (picture) draw(picture, [{ s, name: '', cuts: [] }]);
  return m;
}
const beats = ({ file }) => require('./beats').beats(W.read(file));

/** What "auto" means for this recording. */
function decide(clean, m) {
  const noise = clean.noise === 'auto' ? (m.snr > 46 || m.noise < -72 ? 0 : m.snr > 36 ? 8 : m.snr > 26 ? 12 : 15) : clean.noise || 0;
  return { hum: clean.hum === 'auto' ? m.hum?.hz || 0 : clean.hum || 0, noise, gate: clean.gate === 'auto' ? (m.snr < 40 ? 6 : 0) : clean.gate || 0 };
}
const PRESS = { gentle: { threshold: -24, ratio: 2 }, medium: { threshold: -26, ratio: 3 }, firm: { threshold: -28, ratio: 4.5 } };

/** One recording is cleaned by itself, as each has a noise of its own. */
function voice(s, o, did, step) {
  if (D.same(s) || o.mono) s = D.channels(s, 1);
  const before = D.measure(s), plan = decide(o.clean, before);
  step('Taking the noise out');
  if (plan.hum) { D.dehum(s, { hz: plan.hum }); did.push(`the ${plan.hum} Hz hum`); }
  if (o.voice.high) D.eq(s, { high: o.voice.high });
  if (plan.noise) {
    const where = (o.noiseFrom && [o.noiseFrom.from, o.noiseFrom.to]) || D.noiseAt(s);
    if (where) { D.denoise(s, { from: where[0], to: where[1], amount: plan.noise }); did.push(`noise, ${plan.noise} dB, learned from ${round(where[0])} to ${round(where[1])} s`); }
    else did.push('no noise reduction: there is no quiet moment to learn the noise from');
  }
  step('Evening out the voice');
  if (o.voice.level) D.level(s, { most: o.voice.level === true ? 9 : o.voice.level });
  // Every recording is brought to the same loudness first, so that the numbers of the compressor mean the same for all.
  D.louder(s, clamp(-20 - D.loudness(s).lufs, -30, 40));
  if (plan.gate) D.gate(s, { amount: plan.gate });
  if (o.voice.eq.length) D.eq(s, { points: o.voice.eq });
  if (o.voice.compress) D.compress(s, PRESS[o.voice.compress]);
  if (o.voice.deess && (o.voice.deess !== 'auto' || D.harsh(s) > -13)) { D.deess(s, { amount: o.voice.deess === 'auto' ? 8 : o.voice.deess }); did.push('sharp s-sounds'); }
  return { s, before };
}

/** Music keeps its sides and its life: only what was asked for. */
function song(s, o) {
  const before = D.measure(s);
  if (o.mono) s = D.channels(s, 1);
  if (o.voice.eq.length || o.voice.high) D.eq(s, { high: o.voice.high, points: o.voice.eq });
  if (o.voice.compress) D.compress(s, { ...PRESS[o.voice.compress], ratio: 2, attack: 0.03, release: 0.25, threshold: D.loudness(s).lufs - 2 });
  return { s, before };
}

/**
 * A recording from its raw files to the finished one.
 * @param o { inputs: { a1: { file, words? } }, use: [{ file, from, to, cross }], cut: [{ file, from, to }], fillers, clean, voice, pauses, music, lead, fadeIn, fadeOut,
 *   chapters, split, lufs, ceiling, bits, out: path without its ending, picture }
 */
function master(o, step = () => {}) {
  const did = [], raw = {}, ready = {}, first = o.use[0].file;
  let from0 = null;
  for (const id of new Set(o.use.map((u) => u.file))) {
    step('Listening to it');
    let s = W.read(o.inputs[id].file);
    if (s.hz !== HZ) s = D.resample(s, HZ);
    if (id === first && o.picture) from0 = { hz: s.hz, ch: [D.channels(s, 1).ch[0].slice()] };
    const v = o.kind === 'music' ? song(s, o) : voice(s, { ...o, noiseFrom: o.noiseFrom?.file === id ? o.noiseFrom : null }, did, step);
    raw[id] = v.before;
    ready[id] = v.s;
  }
  const wide = Math.max(...Object.values(ready).map((s) => s.ch.length), 1);
  for (const id of Object.keys(ready)) ready[id] = D.channels(ready[id], wide);
  // What goes: what they named, the pauses, and the ums. Each cut is at a quiet place where one is near.
  step('Cutting');
  const cuts = {}, counts = { named: 0, pauses: 0, fillers: 0 };
  for (const id of Object.keys(ready)) {
    const s = ready[id], lv = D.levels(s), list = (cuts[id] = o.cut.filter((c) => c.file === id).map((c) => { counts.named++; return [quietest(lv, c.from), quietest(lv, c.to)]; }));
    if (o.fillers) for (const w of o.inputs[id].words || []) if (FILLER.test(w.word.replace(/[^\p{L}]/gu, ''))) { counts.fillers++; list.push([quietest(lv, w.start - 0.03, 0.06), quietest(lv, w.end + 0.03, 0.08)]); }
    if (o.pauses) {
      const total = D.seconds(s), uses = o.use.filter((u) => u.file === id), line = D.pauses(s, { lv }).line;
      for (const [a, b] of D.pauses(s, { min: o.pauses.longer, line, lv }).list) {
        const edge = a < 0.01 || b > total - 0.05, stay = edge ? Math.min(0.3, o.pauses.keep) : o.pauses.keep;
        if (b - a <= stay || !uses.some((u) => b > u.from && a < (u.to ?? total))) continue;
        counts.pauses++;
        list.push(a < 0.01 ? [0, b - stay] : b > total - 0.05 ? [a + stay, total] : [a + stay * 0.55, b - stay * 0.45]);
      }
    }
  }
  const pieces = o.use.flatMap((u) => {
    const s = ready[u.file], total = D.seconds(s), a = clamp(u.from, 0, total), b = Math.min(u.to ?? total, total);
    return D.keep(total, [...cuts[u.file], [0, a], [b, total]]).map(([from, to], i) => ({ s, file: u.file, from, to, cross: i ? undefined : u.cross || undefined }));
  });
  if (!pieces.length) throw Object.assign(new Error('Nothing would be left after these cuts. Cut less.'), { mend: true });
  let s = D.join(pieces);
  const spots = [];
  let sum = o.lead || 0;
  for (const p of pieces) { if (p.cross && sum) sum -= p.cross; spots.push({ ...p, s: undefined, at: sum }); sum += p.to - p.from - 0.012; }
  const place = (file, t) => { const hit = spots.find((p) => p.file === file && t < p.to) || spots.filter((p) => p.file === file).at(-1); return hit ? Math.max(0, hit.at + Math.max(0, t - hit.from)) : null; };
  if (o.music.length || o.lead) {
    step('Putting the music under it');
    const speech = o.kind !== 'music', end = (o.lead || 0) + D.seconds(s) + (o.tail || 0), n = Math.round(end * HZ), said = s;
    s = { hz: HZ, ch: [new Float32Array(n), new Float32Array(n)] };
    D.mix(s, said, o.lead || 0);
    const under = D.loudness(said).lufs;
    for (const m of o.music) {
      let t = D.channels(W.read(o.inputs[m.file].file), 2);
      if (t.hz !== HZ) t = D.resample(t, HZ);
      const long = Math.min(m.to ?? end, end) - m.at, have = D.seconds(t) - m.from;
      if (long <= 0 || have <= 0) continue;
      const loops = m.loop ? Math.ceil(long / have) : 1;
      let part = D.join(Array.from({ length: loops }, () => ({ s: t, from: m.from, to: m.from + have, cross: 0.4 })), 0.4);
      part = { hz: HZ, ch: part.ch.map((x) => x.slice(0, Math.round(long * HZ))) };
      // Its own loudness does not matter: it is set against the voice.
      D.louder(part, clamp(under + m.gain + (m.duck || 0) - D.loudness(part).lufs, -50, 30));
      if (m.duck && speech) D.duck(part, said, { by: m.duck, at: m.at - (o.lead || 0) });
      else D.louder(part, -(m.duck || 0));
      D.fade(part, { from: m.fadeIn, to: m.fadeOut });
      D.mix(s, part, m.at);
    }
    did.push('music under it');
  }
  D.fade(s, { from: o.fadeIn, to: o.fadeOut });
  step('Setting the loudness');
  if (!o.stereo && s.ch.length === 1 && o.force === 2) s = D.channels(s, 2);
  if (o.lufs === 'keep') { if (o.music.length || o.kind === 'voice') { if (o.kind === 'voice') D.louder(s, raw[first].lufs - D.loudness(s).lufs); D.limit(s, { ceiling: o.ceiling }); } } else D.toLoudness(s, { lufs: o.lufs ?? (s.ch.length === 1 ? -19 : -16), ceiling: o.ceiling });
  const chapters = o.chapters.map((c) => ({ title: c.title, at: round(place(c.file, c.at) ?? 0, 2) })).sort((a, b) => a.at - b.at);
  if (chapters.length && (chapters[0].at < 3 || o.split)) chapters[0].at = 0;
  const files = [], name = (n, extra = '') => `${o.out}${extra ? ` ${extra}` : ''}${n}`;
  if (o.split && chapters.length > 1) chapters.forEach((c, i) => {
    const a = Math.round(c.at * HZ), b = i + 1 < chapters.length ? Math.round(chapters[i + 1].at * HZ) : s.ch[0].length, part = D.fade({ hz: HZ, ch: s.ch.map((x) => x.slice(a, b)) }, { from: 0.01, to: 0.02 });
    files.push({ path: W.write(name('.wav', `${String(i + 1).padStart(2, '0')} ${c.title.replace(/[<>:"/\\|?*\x00-\x1f\s]+/g, ' ').slice(0, 50).trim()}`), part, { bits: o.bits }), title: c.title });
  });
  else files.push({ path: W.write(name('.wav'), s, { bits: o.bits }), title: '' });
  const after = D.measure(s, { min: 1.5 });
  if (o.picture) draw(o.picture, [{ s: from0, name: 'before', cuts: cuts[first] }, { s, name: 'after', marks: chapters.map((c) => c.at) }]);
  const words = o.words ? o.use.flatMap((u) => (o.inputs[u.file].words || []).filter((w) => spots.some((p) => p.file === u.file && (w.start + w.end) / 2 > p.from && (w.start + w.end) / 2 < p.to)).map((w) => ({ word: w.word, start: round(place(u.file, w.start), 2), end: round(place(u.file, w.end), 2) }))) : [];
  return { files, before: raw[first], after, did: [...new Set(did)], counts, chapters, words, kept: spots.map((p) => ({ file: p.file, from: round(p.from, 3), to: round(p.to, 3), at: round(p.at, 3) })) };
}

/** The quietest moment near a cut, as a cut in the middle of a sound clicks and swallows letters. */
function quietest(lv, t, near = 0.12) {
  const c = Math.round(t / D.FRAME), r = Math.round(near / D.FRAME);
  let best = c, low = Infinity;
  for (let i = Math.max(0, c - r); i <= Math.min(lv.length - 1, c + r); i++) { const v = lv[i] + Math.abs(i - c) * 0.4; if (v < low) { low = v; best = i; } }
  return Math.max(0, (low === Infinity ? t : (best + 0.5) * D.FRAME));
}

/**
 * The sound of a film: what the clips say, each at its place, and music under it.
 * @param o { clips: [{ file, from, seconds, at, gain, cross }], seconds, clean, music: [{ file, from, at, seconds, gain, fadeIn, fadeOut, duck }], lufs, fadeIn, fadeOut, out }
 */
function film(o, step = () => {}) {
  const n = Math.round(o.seconds * HZ), s = { hz: HZ, ch: [new Float32Array(n), new Float32Array(n)] }, EDGE = 0.006;
  step('Setting the sound');
  // A whole file is cleaned once, as its quiet moments may lie outside of what is used.
  const ready = new Map();
  const part = (c) => {
    if (!o.clean) { const p = W.read(c.file, { from: c.from, to: c.from + c.seconds }); return D.channels(p.hz === HZ ? p : D.resample(p, HZ), 2); }
    if (!ready.has(c.file)) ready.set(c.file, voice(W.read(c.file), { clean: { hum: 'auto', noise: 'auto', gate: 'auto' }, voice: { high: 80, level: true, eq: [], deess: 'auto', compress: 'medium' } }, [], () => {}).s);
    const w = ready.get(c.file), a = Math.round(c.from * w.hz), b = a + Math.round(c.seconds * w.hz);
    return D.channels({ hz: w.hz, ch: w.ch.map((x) => x.slice(a, b)) }, 2);
  };
  o.clips.forEach((c, i) => {
    const p = part(c), next = o.clips[i + 1], over = next && next.cross && Math.abs(next.at - (c.at + c.seconds - next.cross)) < 0.1 ? next.cross : 0;
    if (!p.ch[0].length) return;
    D.louder(p, c.gain);
    D.fade(p, { from: c.cross || EDGE, to: over || EDGE });
    D.mix(s, p, c.at);
  });
  const said = { hz: HZ, ch: o.clips.length ? s.ch.map((x) => x.slice()) : s.ch }, l = D.loudness(said).lufs, talks = o.clips.length > 0 && l > -55;
  for (const m of o.music) {
    let t = D.channels(W.read(m.file, { from: m.from, to: m.from + m.seconds }), 2);
    if (t.hz !== HZ) t = D.resample(t, HZ);
    if (!t.ch[0].length) continue;
    const down = m.duck && talks ? 10 : 0;
    D.louder(t, clamp((talks ? l : -20) + (talks ? m.gain + down : 0) - D.loudness(t).lufs, -50, 30));
    if (down) D.duck(t, said, { by: down, at: m.at });
    D.fade(t, { from: m.fadeIn || EDGE, to: Math.min(m.fadeOut || EDGE, D.seconds(t) / 2) });
    D.mix(s, t, m.at);
  }
  D.toLoudness(s, { lufs: o.lufs });
  D.fade(s, { from: o.fadeIn || 0, to: o.fadeOut || 0 });
  W.write(o.out, s);
  return D.measure(s, { min: 1.5 });
}

/**
 * How much later one recording began than another of the same scene, by what both have heard: the loudness of each hundredth of a second
 * first, then the wave itself around the best place.
 * @returns { later: seconds that must be added to a time in `a` for the time in `b`, sure: 0 to 1 }
 */
function sync({ a, b }) {
  const A = D.resample(D.channels(W.read(a, { to: 1200 }), 1), 8000), B = D.resample(D.channels(W.read(b, { to: 1200 }), 1), 8000), H = 80;
  const env = (s) => { const x = s.ch[0], e = new Float64Array(Math.floor(x.length / H)); for (let i = 0; i < e.length; i++) { let v = 0; for (let k = 0; k < H; k++) v += x[i * H + k] ** 2; e[i] = Math.log10(v / H + 1e-9); } const m = e.reduce((p, q) => p + q, 0) / e.length; return e.map((v) => v - m); };
  const p = env(A), q = env(B), N = 2 ** Math.ceil(Math.log2(p.length + q.length)), go = D.fft(N), pr = new Float64Array(N), pi = new Float64Array(N), qr = new Float64Array(N), qi = new Float64Array(N);
  pr.set(p); qr.set(q); go(pr, pi); go(qr, qi);
  for (let i = 0; i < N; i++) { const r = qr[i] * pr[i] + qi[i] * pi[i], j = qi[i] * pr[i] - qr[i] * pi[i]; pr[i] = r; pi[i] = j; }
  go(pr, pi, true);
  let best = 0;
  for (let i = 1; i < N; i++) if (pr[i] > pr[best]) best = i;
  const size = (e) => Math.sqrt(e.reduce((m, v) => m + v * v, 0)), lag = best > N / 2 ? best - N : best, sure = pr[best] / (size(p) * size(q) || 1);
  // A loud second that both have, compared wave by wave.
  let from = Math.max(0, -lag) + 10, top = -Infinity;
  for (let i = from; i + 100 < p.length && i + lag + 100 < q.length; i += 25) { let v = 0; for (let k = 0; k < 100; k++) v += p[i + k]; if (v > top) { top = v; from = i; } }
  const x = A.ch[0], y = B.ch[0], x0 = from * H, len = 8000;
  let fine = 0, high = -1;
  for (let d = -240; d <= 240; d++) { let v = 0, e = 1e-9; for (let k = 0; k < len; k += 2) { const w = y[x0 + lag * H + d + k] || 0; v += (x[x0 + k] || 0) * w; e += w * w; } v = Math.abs(v) / Math.sqrt(e); if (v > high) { high = v; fine = d; } }
  return { later: round(lag * 0.01 + fine / 8000, 4), sure: round(clamp(sure, 0, 1), 2) };
}

module.exports = { measure, beats, master, film, sync, FILLER };
