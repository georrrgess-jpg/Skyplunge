'use strict';
// Turns a piece (./piece.js) into sound, beside everything else: each track is played in a worker of its own and written as a
// stem; what the stems add up to is mastered. The same piece always gives the same sound.
//
//   render({ piece, dir, signal, step }) => { mix: { path, … }, stems: [{ id, name, path, … }], heard, moved }
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { SOUNDS, DRUMS } = require('./sounds');
const { GENRES } = require('./genres');
const { VOICES, SVF } = require('./voices');
const { hit } = require('./drums');
const { random, clamp } = require('./theory');
const { filter, biquad, resample } = require('./dsp');
const fx = require('./effects');
const { hear, loudness } = require('./ears');
const wav = require('./wav');

const RATE = 44100, KICK = -15; // where the kick stands in LUFS before the master; all others are measured against it
const freqOf = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

/** Notes that glide into each other are one long note whose pitch moves. */
function phrases(track) {
  const out = [];
  for (const x of track.notes) {
    const last = out[out.length - 1];
    if (x.slide && last && track.mono && Math.abs(last.beat + last.length - x.beat) < 0.06) { last.glides.push([x.beat, x.pitch]); last.length = x.beat + x.length - last.beat; } else out.push({ ...x, glides: [] });
  }
  return out;
}

/** One track as [left, right], before level and effects. */
function play(piece, track, n) {
  const l = new Float32Array(n), r = new Float32Array(n), per = 60 / piece.tempo, kept = new Map(), turns = new Map(), sound = SOUNDS[track.sound];
  const add = ([a, b], from, gainL, gainR = gainL) => { const end = Math.min(a.length, n - from); for (let i = 0; i < end; i++) { l[from + i] += a[i] * gainL; r[from + i] += b[i] * gainR; } };
  if (track.drum) {
    const choke = track.voice === 'openhat' ? (piece.tracks.find((t) => t.voice === 'hat')?.notes || []).map((x) => x.beat) : [], tune = 1; void tune; let c = 0;
    for (const x of track.notes) {
      const level = Math.round(x.vel * 12), turn = (turns.get(level) || 0) % 5, key = `${level}/${turn}`; turns.set(level, turn + 1);
      if (!kept.has(key)) kept.set(key, hit(track.kit, track.voice, { vel: level / 12, rate: RATE, rnd: random(`${track.sound}${key}`), decay: track.decay }));
      let note = kept.get(key); const from = Math.round(x.beat * per * RATE);
      while (c < choke.length && choke[c] <= x.beat + 0.05) c++;
      if (choke[c] !== undefined && (choke[c] - x.beat) * per < note[0].length / RATE) note = cut(note, (choke[c] - x.beat) * per);
      if (track.tune) note = retune(note, track.tune);
      add(note, from, 1);
    }
    return [l, r];
  }
  const [voice, numbers] = sound.voice, o = { ...numbers };
  if (track.attack && o.env) o.env = [track.attack, ...o.env.slice(1)];
  if (track.release && o.env) o.env = [...o.env.slice(0, 3), track.release];
  if (track.decay !== 1 && o.decay) o.decay *= track.decay;
  const sides = sound.fx?.double ? [[1, 0.18, 'left'], [0.18, 1, 'right']] : [[1, 1, '']];
  for (const [gl, gr, side] of sides) {
    const rnd = random(`${track.id}${side}`);
    phrases(track).forEach((x, i) => {
      // Lengths go in small steps, so that a note that comes back is not made again. Those that breathe differ each time.
      const gate = Math.max(0.02, Math.round(x.length * per * 100) / 100), level = Math.round(x.vel * 14), glide = x.glides.length, key = `${x.pitch}/${level}/${gate}`, late = side === 'right' ? 0.009 + 0.006 * rnd() : 0, bank = /synth|string|bowed|brass|choir|flute|piano/.test(voice) ? (i % 3) : 0;
      let note = glide ? null : kept.get(`${key}/${bank}${side}`);
      if (!note) {
        const base = freqOf(x.pitch), time = 0.055, points = x.glides.map(([b, p]) => [(b - x.beat) * per, freqOf(p) / base]);
        const bend = glide ? (t) => { let f = 1; for (const [at, to] of points) { if (t < at) break; const u = Math.min(1, (t - at) / time); f *= (to / f) ** (u * u * (3 - 2 * u)); } return f; } : null;
        note = VOICES[voice](o, { freq: base, vel: level / 14, gate, rate: RATE, rnd: random(`${track.sound}${key}${bank}${side}`), bend });
        if (!glide && kept.size < 700) kept.set(`${key}/${bank}${side}`, note);
      }
      add(note, Math.round((x.beat * per + late) * RATE), gl, gr);
    });
  }
  return [l, r];
}
const cut = ([a, b], seconds) => { const n = Math.min(a.length, Math.round(seconds * RATE) + 500), f = (x) => { const y = x.slice(0, n); for (let i = 0; i < 500 && i < n; i++) y[n - 1 - i] *= i / 500; return y; }, x = f(a); return [x, a === b ? x : f(b)]; };
const retune = ([a, b], semis) => { const k = 2 ** (semis / 12), n = Math.floor(a.length / k) - 1, f = (x) => { const y = new Float32Array(Math.max(1, n)); for (let i = 0; i < n; i++) { const p = i * k, j = p | 0; y[i] = x[j] + (x[j + 1] - x[j]) * (p - j); } return y; }, x = f(a); return [x, a === b ? x : f(b)]; };

const PHASE = { kick: 28, snare: 90, clap: 240, hat: 1500, openhat: 1200, shaker: 1500, tamb: 1200, ride: 320, crash: 260 };
/** A track as it stands in the mix: its own effects, level, place, sidechain, echoes and room. */
function produce(piece, track, n) {
  const x = play(piece, track, n), [l, r] = x, g = GENRES[piece.genre] || GENRES.pop, sound = SOUNDS[track.sound] || {}, own = sound.fx || {}, per = 60 / piece.tempo, drum = track.drum ? DRUMS[track.voice] : null;
  if (own.amp) fx.amp(x, own.amp, RATE);
  if (own.cab) for (const c of x) filter(c, [biquad('low', 4400, RATE, 0.75), biquad('low', 6500, RATE, 0.6)], c); // a guitar's loudspeaker has no treble
  if (own.wah) fx.wah(x, own.wah, RATE);
  if (own.trem) fx.tremolo(x, own.trem, RATE);
  if (own.leslie) fx.leslie(x, RATE);
  const chor = track.chorus || own.chorus; if (chor) fx.chorus(x, chor, RATE);
  const dirt = Math.max(track.drive || 0, own.drive || 0) || (track.drum || track.group === 'bass' ? 0.05 : 0); if (dirt) fx.saturate(x, dirt);
  // What nobody hears of an instrument only takes room from the bass.
  const floor = track.lowcut || (track.drum ? PHASE[track.voice] || 60 : { bass: 26, chords: /distorted/.test(track.sound) ? 95 : piece.tracks.some((t) => t.group === 'bass') ? 165 : 110, lead: track.sound === 'cello' ? 60 : 170, fx: track.sound === 'impact' ? 26 : 160 }[track.group]);
  for (const c of x) { filter(c, [biquad('high', floor, RATE)], c); if (track.cutoff) filter(c, [biquad('low', track.cutoff, RATE)], c); if (g.tape && track.group !== 'bass') filter(c, [biquad('low', 15000 - 7500 * g.tape, RATE, 0.6)], c); }
  // To its place by ear, not by chance: measured as it is, then set against the kick.
  const was = loudness(x, RATE), want = KICK + (drum ? drum.level : sound.level) + (g.mix[track.voice] ?? g.mix[drum ? 'drums' : track.group] ?? 0) + track.vol, loud = drum || track.group === 'fx' ? was.momentary : was.lufs;
  if (loud < -100) return null;
  const level = fx.gain(clamp(want - loud, -60, 60)), pan = track.pan, gl = level * Math.min(1, 1 - pan) , gr = level * Math.min(1, 1 + pan), width = track.width ?? 1;
  for (let i = 0; i < n; i++) { const m = (l[i] + r[i]) / 2, s = (l[i] - r[i]) / 2 * width; l[i] = (m + s) * gl; r[i] = (m - s) * gr; }
  const lines = (what) => piece.moves.filter((m) => m.what === what && (m.track === 'all' || m.track === track.group || m.track === track.id || (m.track === 'drums' && track.drum)));
  for (const m of lines('cutoff')) sweep(x, m, per, piece);
  const depth = track.group === 'drums' ? 0 : clamp((track.duck ?? 0) + (track.duck > 0 && track.group !== 'bass' ? g.duck || 0 : 0), 0, 1);
  const kicks = piece.kicks.map((b) => Math.round(b * per * RATE)); if (depth && kicks.length) fx.duck(x, kicks, depth, track.group === 'bass' ? Math.min(0.16, per * 0.35) : Math.min(0.32, per * 0.7), RATE);
  if (track.delay) fx.echo(x, track.delay * 0.8, clamp(per * 0.75, 0.12, 0.9), RATE);
  if (track.reverb > 0.01) { const send = track.reverb ** 1.25 * 1.15, [a, b] = fx.reverb(x, g.space === 'hall' || track.reverb < 0.6 ? g.space : 'hall', RATE); for (let i = 0; i < n; i++) { l[i] += a[i] * send; r[i] += b[i] * send; } }
  for (const m of lines('vol')) { const from = Math.round(m.beat * per * RATE), to = Math.round((m.beat + m.beats) * per * RATE); for (let i = from; i < Math.min(n, to); i++) { const v = fx.gain(m.from + (m.to - m.from) * (i - from) / (to - from)); l[i] *= v; r[i] *= v; } if (m.to <= -30) for (let i = to; i < n; i++) { l[i] *= fx.gain(m.to); r[i] *= fx.gain(m.to); } }
  for (let i = 0, k = Math.round(0.6 * RATE); i < k; i++) { l[n - 1 - i] *= i / k; r[n - 1 - i] *= i / k; }
  return x;
}
/** A recording of the user's as it stands in the mix: as it is, only evened out a little as any voice on a record is, and never stretched. */
function recording(piece, n) {
  const o = piece.own, read = wav.read(o.path), side = (c) => resample(c, read.rate, RATE), a = side(read.channels[0]), b = read.channels[1] ? side(read.channels[1]) : a, l = new Float32Array(n), r = new Float32Array(n);
  const shift = Math.round((o.beat * 60 / piece.tempo - o.from) * RATE), x = [l, r];
  for (let i = Math.max(0, -shift); i < a.length && i + shift < n; i++) { l[i + shift] = a[i]; r[i + shift] = b[i]; }
  for (const c of x) filter(c, [biquad('high', o.lowcut, RATE)], c);
  const was = loudness(x, RATE); if (was.lufs < -100) return null;
  // Three to one above its own average, or half the words are under the beat and the others over it.
  const over = was.lufs + 1, up = 1 - Math.exp(-1 / (0.006 * RATE)), down = 1 - Math.exp(-1 / (0.14 * RATE)); let e = 0;
  for (let i = 0; i < n; i++) { const p = Math.max(l[i] * l[i], r[i] * r[i]); e += (p - e) * (p > e ? up : down); const d = 10 * Math.log10(e + 1e-12) - over, g = d > 0 ? fx.gain(-d * 0.62) : 1; l[i] *= g; r[i] *= g; }
  const level = fx.gain(clamp(KICK + 0.5 + o.vol - loudness(x, RATE).lufs, -40, 40)); for (const c of x) for (let i = 0; i < n; i++) c[i] *= level;
  if (o.reverb > 0.01) { const [p, q] = fx.reverb(x, 'plate', RATE), send = o.reverb ** 1.25 * 1.15; for (let i = 0; i < n; i++) { l[i] += p[i] * send; r[i] += q[i] * send; } }
  for (let i = 0, k = Math.round(0.6 * RATE); i < k; i++) { l[n - 1 - i] *= i / k; r[n - 1 - i] *= i / k; }
  return x;
}
/** A filter that opens or closes over a section. */
function sweep(x, m, per, piece) {
  const from = Math.round(m.beat * per * RATE), to = Math.round((m.beat + m.beats) * per * RATE), a = clamp(m.from, 60, 18000), b = clamp(m.to, 60, 18000), last = m.beat + m.beats >= piece.beats - 0.01;
  for (const c of x) { const f = new SVF(), g = new SVF(); for (let i = Math.max(0, from - 2000); i < (last ? c.length : Math.min(c.length, to)); i++) { if (!(i & 31)) { const u = clamp((i - from) / (to - from), 0, 1), hz = a * (b / a) ** u; f.set(hz, 0.62, RATE); g.set(hz, 0.9, RATE); } const y = g.run(f.run(c[i])); if (i >= from) c[i] = y; } }
}

// The worker: plays tracks as long as there are some, keeps their sum, and one of them makes the master of all sums.
/** A WAV as FLAC, the same to the bit, see ./flac.js. */
function pack(file) { const to = file.replace(/\.wav$/, '.flac'); require('./flac').fromWav(file, to); fs.rmSync(file); return to; }
function work() {
  const { piece, dir } = workerData, n = Math.ceil(piece.seconds * RATE), sum = [new Float32Array(n), new Float32Array(n)];
  parentPort.on('message', (m) => {
    try {
      if (m.track !== undefined) {
        const track = piece.tracks[m.track] || { id: 'own', name: m.name, group: 'lead', sound: 'their recording' }, x = piece.tracks[m.track] ? produce(piece, track, n) : recording(piece, n);
        if (!x) return parentPort.postMessage({ track: m.track, stem: null });
        for (let i = 0; i < n; i++) { sum[0][i] += x[0][i]; sum[1][i] += x[1][i]; }
        const heard = hear(x, RATE); let same = true; for (let i = 0; i < n; i += 7) if (Math.abs(x[0][i] - x[1][i]) > 2e-5) { same = false; break; }
        let file = '';
        if (dir) { file = path.join(dir, `${m.name}.wav`); const top = heard.peak > -0.3 ? fx.gain(-0.3 - heard.peak) : 1; if (top < 1) for (const c of x) for (let i = 0; i < n; i++) c[i] *= top; const hush = (c) => { for (let i = 0; i < n; i += 1024) { let p = 0; for (let j = i; j < Math.min(n, i + 1024); j++) p = Math.max(p, Math.abs(c[j])); if (p < 4e-6) c.fill(0, i, Math.min(n, i + 1024)); } }; x.forEach(hush); // far below what 16 bits can say: silence
          wav.write(file, same ? [x[0]] : x, { rate: RATE, bits: 16 }); if (workerData.pack) file = pack(file); }
        parentPort.postMessage({ track: m.track, stem: { id: track.id, name: track.name, group: track.group, sound: track.sound, path: file, seconds: n / RATE, channels: same ? 1 : 2, rate: RATE, bits: 16, lufs: heard.lufs, momentary: heard.momentary, peak: heard.peak, crest: heard.crest, bands: heard.bands, centroid: heard.centroid } });
      } else if (m.sum) parentPort.postMessage({ sum }, sum.map((s) => s.buffer));
      else if (m.master) {
        const x = m.master[0]; for (const other of m.master.slice(1)) for (const c of [0, 1]) for (let i = 0; i < n; i++) x[c][i] += other[c][i];
        const g = GENRES[piece.genre] || GENRES.pop, done = fx.master(x, RATE, { target: piece.target, tilt: g.tilt, drive: g.drive });
        wav.write(m.path, x, { rate: RATE, bits: 24 });
        if (workerData.pack) { const small = m.path.replace(/\.wav$/, ' small.wav'); done.small = m.path.replace(/\.wav$/, '.flac'); fs.renameSync(pack(wav.write(small, x, { rate: RATE, bits: 16 })), done.small); }
        if (m.picture) try { require('./picture').draw({ piece, channels: x, rate: RATE, heard: done.heard, path: m.picture }); } catch (e) { done.picture = e.message; }
        parentPort.postMessage({ done });
      }
    } catch (e) { parentPort.postMessage({ error: e.stack || String(e) }); }
  });
}

const fileName = (s) => String(s).replace(/[^\p{L}\p{N} ()&+-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Track';
/** @param o { piece, dir: for the files, stems: where the stems go, name: of the mix, folder: for the stems, pack: the stems as FLAC and one of the mix too, picture: a PNG to draw, hands: how many workers } */
async function render({ piece, dir, name = 'Mix', picture = '', pack = true, folder = 'Stems', signal, step = () => {}, hands = clamp(Math.floor(os.cpus().length / 2), 1, 4) }) {
  if (signal?.aborted) throw new Error('stopped');
  const into = path.join(dir, folder), used = new Set(), list = piece.own ? [...piece.tracks, { name: path.parse(piece.own.path).name, notes: [], sound: '' }] : piece.tracks, names = list.map((t) => { let s = fileName(t.name), k = 2; while (used.has(s.toLowerCase())) s = `${fileName(t.name)} ${k++}`; used.add(s.toLowerCase()); return s; });
  fs.mkdirSync(into, { recursive: true });
  const count = Math.min(hands, list.length), workers = [], stems = [], sums = [];
  let stop = () => {};
  try {
    return await new Promise((resolve, reject) => {
      const file = path.join(dir, `${fileName(name)}.wav`), order = list.map((t, i) => [i, t.notes.length * (t.drum ? 0.2 : 1) * (/strings|choir|pad|supersaw|piano/.test(t.sound) ? 3 : 1)]).sort((a, b) => b[1] - a[1]).map(([i]) => i); let next = 0, played = 0;
      stop = () => reject(new Error('stopped')); signal?.addEventListener('abort', stop, { once: true });
      const go = (w) => { if (next < order.length) { const i = order[next++]; w.postMessage({ track: i, name: names[i] }); } else w.postMessage({ sum: true }); };
      for (let k = 0; k < count; k++) {
        const w = new Worker(__filename, { workerData: { bobMusic: true, piece, dir: into, pack }, resourceLimits: { maxOldGenerationSizeMb: 2048 } }); workers.push(w);
        w.on('error', reject); w.on('exit', (code) => reject(new Error(`the sound engine stopped (${code})`)));
        w.on('message', (m) => {
          if (m.error) return reject(new Error(`The sound engine: ${m.error.split('\n').slice(0, 2).join(' ')}`));
          if (m.track !== undefined) { if (m.stem) stems.push({ ...m.stem, order: m.track }); step(`Playing ${++played} of ${list.length} tracks`); return go(w); }
          if (m.sum) { sums.push(m.sum); if (sums.length < count) return; step('Mixing and mastering'); return w.postMessage({ master: sums, path: file, picture }, sums.flat().map((s) => s.buffer)); }
          if (m.done) resolve({ mix: { path: file, seconds: piece.seconds, channels: 2, rate: RATE, bits: 24 }, stems: stems.sort((a, b) => a.order - b.order), ...m.done });
        });
        go(w);
      }
    });
  } finally {
    signal?.removeEventListener('abort', stop);
    for (const w of workers) { w.removeAllListeners(); w.on('error', () => {}); w.terminate(); }
  }
}

if (!isMainThread && workerData?.bobMusic) work();
module.exports = { render, produce, RATE };
