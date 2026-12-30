'use strict';
// "In Audacity": the plan of a recording, worked through in the real program. Bob's own engine has already found where the noise lies and
// where to cut; Audacity then does the work on a copy, and its project comes along, so that somebody can go on by hand.
const fs = require('fs');
const path = require('path');
const audacity = require('./audacity');
const { work } = require('./work');

// Its compressor is meant for a voice that lies at -20 LUFS.
const PRESS = { gentle: { threshold: -24, ratio: 2, makeup: 2 }, medium: { threshold: -26, ratio: 3, makeup: 3 }, firm: { threshold: -28, ratio: 4.5, makeup: 5 } };

/** Audacity draws one curve where Bob has single bands. Both mean the same up to a few tenths of a dB. */
function curve(points) {
  const hz = [...new Set([40, 80, 125, 180, 240, 320, 450, 650, 950, 1400, 2000, 2800, 3600, 4500, 6000, 8000, 11000, 15000, ...points.map((p) => Math.round(p.hz))])].sort((a, b) => a - b);
  const one = (p, f) => { const x = Math.log2(f / p.hz) * p.q; return p.kind === 'lowshelf' ? p.gain / (1 + 2 ** (4 * x)) : p.kind === 'highshelf' ? p.gain / (1 + 2 ** (-4 * x)) : p.gain / (1 + (1.9 * x) ** 2); };
  const pick = hz.length > 20 ? hz.filter((f, i) => i === 0 || i === hz.length - 1 || points.some((p) => Math.round(p.hz) === f) || i % 2 === 0).slice(0, 20) : hz;
  return pick.map((f) => ({ hz: f, db: Math.round(Math.max(-24, Math.min(18, points.reduce((t, p) => t + one(p, f), 0))) * 10) / 10 }));
}

/** The steps for Audacity from what Bob's own engine has decided. @param set { hum, noise, quiet: [from, to], deess } @param cuts [[from, to]] in the prepared file */
function steps({ order, set, cuts, shift = 0, seconds, music, chapters }) {
  const list = [], add = (name, o = {}) => list.push({ do: name, ...o }), voice = order.kind !== 'music';
  if (voice && set.hum) add('hum', { base: set.hum, harmonics: 6 });
  if (order.voice.high) add('highpass', { hz: order.voice.high, slope: 12 });
  if (order.voice.low) add('lowpass', { hz: order.voice.low, slope: 24 });
  if (voice && set.noise && set.quiet) add('noise', { from: set.quiet[0] + shift, to: set.quiet[1] + shift, amount: set.noise });
  if (cuts.length) add('cut', { parts: cuts.map(([from, to]) => ({ from, to })) });
  if (voice && order.lufs !== 'keep') add('loudness', { lufs: -20, peak: -1 });
  if (order.voice.eq.length) add('eq', { points: curve(order.voice.eq) });
  if (order.voice.compress && order.lufs !== 'keep') add('compress', PRESS[order.voice.compress]);
  if (voice && set.deess) add('deess', { amount: set.deess, threshold: -42 });
  if (music) { add('loudness', { lufs: -20, peak: -1 }); add('duck', { file: music.file, amount: Math.max(1, music.duck), gain: 0, fade: 0 }); }
  if (order.fadeIn) add('fadein', { seconds: Math.max(0.01, order.fadeIn) });
  if (order.fadeOut) add('fadeout', { seconds: Math.max(0.01, Math.min(order.fadeOut, seconds / 2)) });
  if (order.lufs !== 'keep') add('loudness', { ...(order.lufs != null ? { lufs: Math.max(-36, Math.min(-8, order.lufs)) } : {}), peak: order.ceiling });
  else if (music) add('limit', { ceiling: order.ceiling });
  if (chapters.length) add('chapters', { list: chapters.map((c) => ({ at: c.at, text: c.title })) });
  return list;
}

/**
 * @param o { order: what went to our own engine, made: what it answered, dir, name, tags, mp3: whether Audacity should write that too, signal, step, ask }
 * @returns { files: [{ path, title, what }], extra: [{ path, what }], after, notes }; throws with a reason in plain words
 */
async function inAudacity({ order, made, dir, name, tags = {}, mp3, signal, step, ask, connect = audacity.open }) {
  const place = path.join(dir, 'audacity');
  fs.mkdirSync(place, { recursive: true });
  const pipe = await connect({ signal, ask: (q) => ask(q, { key: 'audacity' }) });
  try {
    const ready = await work({ do: 'prepare', inputs: order.inputs, kept: made.kept, kind: order.kind, mono: order.mono, lead: order.lead, tail: order.tail, music: order.music, seconds: made.after.seconds, out: place }, { signal, step });
    const out = { wav: path.join(place, `${name}.wav`), aup3: path.join(dir, `${name}.aup3`), ...(mp3 ? { mp3: path.join(dir, `${name}.mp3`) } : {}), ...(made.chapters.length > 1 ? { labels: path.join(dir, `${name} labels.txt`) } : {}) };
    // Its cuts can leave the piece some hundredths shorter, and a chapter must not lie behind the end.
    const end = made.after.seconds - 0.3, chapters = made.chapters.filter((c) => c.at < end);
    const list = steps({ order, set: made.set, cuts: ready.cuts, shift: ready.shift, seconds: made.after.seconds, music: ready.music, chapters });
    const known = Object.fromEntries(Object.entries(tags).filter(([k, v]) => v && ['title', 'artist', 'album', 'year', 'genre', 'track'].includes(k)));
    const did = await audacity.play({ file: ready.file, steps: list, out, tags: known, signal, step, pipe });
    const end2 = await work({ do: 'finish', before: order.inputs[order.use[0].file].file, after: out.wav, cuts: ready.shown, chapters, split: order.split, out: path.join(dir, name), bits: order.bits, ceiling: order.lufs === 'keep' ? null : order.ceiling, picture: order.picture }, { signal, step });
    const extra = did.files.filter((f) => f.path !== out.wav).map((f) => ({ path: f.path, what: /aup3$/i.test(f.path) ? 'the Audacity project, to go on by hand' : /mp3$/i.test(f.path) ? 'MP3, ready to publish' : 'labels for Audacity' }));
    return { files: end2.files, after: end2.after, extra, notes: did.notes, steps: list };
  } finally {
    await pipe.quit().catch(() => {});
    fs.rmSync(place, { recursive: true, force: true });
  }
}

module.exports = { inAudacity, steps, curve };
