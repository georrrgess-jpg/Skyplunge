'use strict';
// The edit list of the model, checked and turned into a cut: whole frames, real files, nothing longer than what there is. What a cut
// looks like is in ./README.md; everything that writes a film or a timeline reads only that.
const { parse, clean, byName, stamp } = require('./list');
const { captions: fromWords, wrap } = require('../audio/hear');
const { FILLER } = require('../audio/orders');
const { LONGEST } = require('./ffmpeg');

const SHAPES = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:5': [4, 5], '4:3': [4, 3], '21:9': [64, 27] };
const RATES = { 23.976: [24000, 1001], 24: [24, 1], 25: [25, 1], 29.97: [30000, 1001], 30: [30, 1], 50: [50, 1], 59.94: [60000, 1001], 60: [60, 1] };
const LOOK = { brightness: ['num', -0.3, 0.3, 0], contrast: ['num', 0.6, 1.6, 1], saturation: ['num', 0, 2, 1], warmth: ['num', -1, 1, 0], lut: ['text', 400, ''] };
const BIT = { file: ['text', 260], from: ['time', 0], to: ['time', null], speed: ['num', 0.1, 16, 1], fit: ['one', ['fill', 'fit', 'blur'], null], focus: ['pair', 0, 1, null], zoom: ['pair', 1, 3, [1, 1]], steady: ['yes', false], turn: ['one', [0, 90, 180, 270], 0], look: ['some', LOOK] };
const LOOKS = Object.keys(require('./titles').STYLES); // of the titles
const PLAN = {
  shape: ['one', Object.keys(SHAPES), null], height: ['one', [720, 1080, 1440, 2160], 1080], fps: ['one', Object.keys(RATES).map(Number), null],
  clips: ['many', { ...BIT, gain: ['num', -60, 12, 0, ['off']], sound: ['text', 260, ''], cross: ['some', { kind: ['one', ['dissolve', 'dip', 'flash', 'slide', 'zoom', 'wipe'], 'dissolve'], seconds: ['num', 0.1, 4, 0.5] }], note: ['text', 200, ''] }, 400],
  over: ['many', { ...BIT, at: ['time', 0], clip: ['num', 1, 400, null], gain: ['num', -60, 12, 'off', ['off']], note: ['text', 200, ''] }, 100],
  titles: ['many', { text: ['text', 120], sub: ['text', 160, ''], at: ['time', 0], clip: ['num', 1, 400, null], for: ['num', 0.3, 60, 3], place: ['one', ['centre', 'lower', 'top'], 'lower'], colour: ['colour', '#ffffff'], style: ['one', LOOKS, null] }, 60], style: ['one', LOOKS, 'clean'],
  music: ['many', { file: ['text', 260], from: ['time', 0], at: ['time', 0], to: ['time', null], gain: ['num', -40, 6, -12], duck: ['yes', true], fadeIn: ['num', 0, 20, 0.5], fadeOut: ['num', 0, 30, 2.5] }, 8],
  beat: ['some', { music: ['text', 8, ''], every: ['num', 1, 16, 1] }],
  tighten: ['some', { longer: ['num', 0.2, 10, 0.6], keep: ['num', 0.05, 3, 0.25], fillers: ['yes', false], zoom: ['yes', true] }],
  angles: ['some', { every: ['num', 1.5, 60, 5], near: ['num', 1.12, 2, 1.25] }],
  captions: ['some', { from: ['one', ['speech', 'list'], 'speech'], list: ['many', { from: ['time'], to: ['time'], text: ['text', 200] }, 2000], burn: ['yes', true], lit: ['yes', null] }],
  markers: ['many', { at: ['time', 0], clip: ['num', 1, 400, null], name: ['text', 80], note: ['text', 300, ''], colour: ['one', ['blue', 'red', 'green', 'yellow', 'purple', 'cyan', 'pink'], 'blue'] }, 200],
  look: ['some', LOOK], fadeIn: ['num', 0, 5, 0], fadeOut: ['num', 0, 8, 0], voice: ['one', ['clean', 'as it is'], 'as it is'], lufs: ['num', -31, -8, -14],
  for: ['words'],
};
const FOR = ['film', 'resolve', 'premiere', 'capcut', 'otio', 'edl', 'captions'];
const round = (x) => Math.round(x * 1000) / 1000;

/**
 * One camera as if there were two: a long shot is cut between the whole picture and a nearer one, while its time and its sound go on. The cuts
 * are in pauses or after a word where there are any. The whole picture comes slowly nearer, and at the end the camera goes back.
 */
function angles(bits, { every, near }, fps, seen) {
  const out = [];
  let close = false;
  bits.forEach((b, i) => {
    const speed = b.c.speed, frame = speed / fps, step = every * speed, stop = b.b, parts = [b];
    if (!b.still) {
      const own = b.c.sound || b.c.file, quiet = (seen.media[own].sound?.pauses || []).map(([x, y]) => (x + y) / 2 - b.later), words = seen.words?.[own] || [], ends = words.filter((w, k) => /[.!?]$/.test(w.word) || (words[k + 1] && words[k + 1].start - w.end > 0.18)).map((w) => w.end - b.later + 0.06);
      for (let n = 0; stop - parts.at(-1).a > step * 1.5; n++) {
        const last = parts.at(-1), want = last.a + step * (n % 2 ? 1.15 : 0.85), far = Math.min(last.a + step * 1.5, stop - step * 0.4), best = (list) => list.filter((t) => t > last.a + step * 0.5 && t < far).sort((x, y) => Math.abs(x - want) - Math.abs(y - want))[0];
        const at = last.a + Math.round(((best(quiet) ?? best(ends) ?? want) - last.a) / frame) * frame;
        last.b = at;
        parts.push({ ...b, a: at, b: stop, cross: null, joined: true });
        if (parts.length > 1500) break;
      }
    }
    const before = bits[i - 1], same = before && !b.cross && before.c.file === b.c.file;
    parts.forEach((x, k) => {
      close = k || same ? !close : false;
      if (parts.length > 1 || same) x.zoom = close ? [near, near + 0.04] : [1, 1.05];
      out.push(x);
    });
  });
  const end = out.at(-1), had = out.at(-2);
  if (had && had.c.file === end.c.file && !end.still) end.zoom = had.zoom[0] > 1.1 ? [1.08, 1] : [near, 1];
  bits.splice(0, bits.length, ...out.map((b) => ({ ...b })));
}

/** Where things move is mostly the middle of somebody; a nearer picture has to leave room for the head above it. */
const focusOf = (m, c, nearer) => { const [x, y] = (c.turn ? null : m.focus) || [0.5, 0.5]; return nearer ? [x, round(Math.max(0, y - 0.07))] : [x, y]; };

/** @param seen { media, words, sync }  @returns { cut, bad, opts } */
function read(source, seen, title = 'Film') {
  const bad = [], raw = parse(source), wants = Array.isArray(raw.for) ? raw.for.map((f) => String(f).toLowerCase()) : [], { for: _, ...plan } = PLAN;
  delete raw.for;
  for (const f of wants) if (!FOR.includes(f)) bad.push(`for: “${f}” is none of ${FOR.join(', ')}`);
  // Short forms that everybody writes.
  for (const c of Array.isArray(raw.clips) ? raw.clips : []) if (c && typeof c === 'object') { if (typeof c.cross === 'string') c.cross = { kind: c.cross }; if (typeof c.cross === 'number') c.cross = c.cross ? { seconds: c.cross } : null; if (typeof c.zoom === 'number') c.zoom = [c.zoom, c.zoom]; if (c.gain === null || c.gain === false || /^(?:mute|muted|none|silent)$/i.test(c.gain)) c.gain = 'off'; if (c.sound === false) { delete c.sound; c.gain = 'off'; } }
  for (const c of [raw.clips].flat()) if (c?.sound && c.sound === c.file) delete c.sound; // its own sound comes with it
  for (const c of [raw.clips].flat()) if (typeof c?.cross?.kind === 'string') {
    const kind = c.cross.kind.toLowerCase(), as = { fade: 'dissolve', crossfade: 'dissolve', 'cross fade': 'dissolve', 'cross dissolve': 'dissolve', 'fade to black': 'dip', 'dip to black': 'dip', push: 'slide', 'fade to white': 'flash', 'dip to white': 'flash', white: 'flash', 'zoom in': 'zoom' }[kind];
    if (/^(?:hard |straight |plain |jump )?cut$|^none$|^$/.test(kind)) c.cross = null; else if (as) c.cross = { ...c.cross, kind: as };
  }
  if (Array.isArray(raw.captions)) raw.captions = { from: 'list', list: raw.captions };
  if (raw.voice === true) raw.voice = 'clean'; else if (raw.voice === false) raw.voice = 'as it is';
  const UP = { vertical: '9:16', upright: '9:16', portrait: '9:16', landscape: '16:9', wide: '16:9', square: '1:1' }[String(raw.shape).toLowerCase()];
  if (UP) raw.shape = UP;
  const p = clean(raw, plan, bad), media = seen?.media || {}, ids = Object.keys(media), no = (s) => bad.push(s);
  byName([p.clips, p.over, p.music], media);
  const has = (id, where, kinds) => { const m = Object.hasOwn(media, id) && media[id]; if (!m) no(`${where}: there is no file “${id}”, only ${ids.join(', ')}`); else if (!kinds.includes(m.kind)) { no(`${where}: ${id} is ${m.kind === 'audio' ? 'only sound' : m.kind === 'image' ? 'a still picture' : 'a film'}, which does not fit there`); return false; } return !!m; };
  if (!p.clips.length) no('clips: there has to be at least one');
  p.clips.forEach((c, i) => { has(c.file, `clips[${i}]`, ['video', 'image']) || (c.bad = true); if (c.sound && has(c.sound, `clips[${i}].sound`, ['audio', 'video']) && seen.sync?.[`${c.file} ${c.sound}`] === undefined) no(`clips[${i}].sound: it is not known how ${c.sound} and ${c.file} belong together`); });
  p.over.forEach((c, i) => { has(c.file, `over[${i}]`, ['video', 'image']) || (c.bad = true); });
  p.music.forEach((m, i) => { has(m.file, `music[${i}]`, ['audio', 'video']) || (m.bad = true); });
  if (bad.length) return { cut: null, bad };

  // --- the frame -----------------------------------------------------------------------------------------------------------
  const films = p.clips.map((c) => media[c.file]).filter((m) => m.kind === 'video'), first = films[0] || media[p.clips[0].file], turned = p.clips.every((c) => c.turn % 180);
  const shape = p.shape ? SHAPES[p.shape] : (first.height > first.width) !== turned ? [9, 16] : Math.abs(first.width / first.height - 1) < 0.02 ? [1, 1] : [16, 9], short = p.height, even = (x) => Math.round(x / 2) * 2;
  const [width, height] = shape[0] >= shape[1] ? [even((short * shape[0]) / shape[1]), short] : [short, even((short * shape[1]) / shape[0])];
  const votes = new Map();
  for (const m of films) { const r = m.rate[0] / m.rate[1] > 60.5 ? [60, 1] : m.rate, k = r.join('/'); votes.set(k, (votes.get(k) || 0) + m.seconds); }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0].split('/').map(Number), rate = p.fps ? RATES[p.fps] : Object.values(RATES).find((r) => best && Math.abs(r[0] / r[1] - best[0] / best[1]) < 0.02) || [30, 1], fps = rate[0] / rate[1];
  const F = (t) => Math.round(t * fps), look = (l) => (l && (l.brightness || l.contrast !== 1 || l.saturation !== 1 || l.warmth || l.lut) ? l : null);
  for (const l of [p.look, ...p.clips.map((c) => c.look)]) if (l?.lut && !(seen.luts || []).includes(l.lut)) { no(`look.lut: there is no such file here${seen.luts?.length ? `, only ${seen.luts.join(', ')}` : '. Leave it out'}`); }

  // --- the clips, tightened where they asked for it ----------------------------------------------------------------------
  const bits = [], starts = [];
  p.clips.forEach((c, i) => {
    const m = media[c.file], still = m.kind === 'image', from = still ? 0 : c.from, end = still ? c.to ?? 4 : Math.min(c.to ?? m.seconds, m.seconds);
    if (!still && c.from >= m.seconds) return no(`clips[${i}] begins at ${c.from} s, but ${c.file} is only ${m.seconds.toFixed(1)} s long`);
    if (!still && c.to !== null && c.to > m.seconds + 0.5) no(`clips[${i}] goes to ${c.to} s, but ${c.file} is only ${m.seconds.toFixed(1)} s long`);
    if (end <= from) return no(`clips[${i}] ends before it begins`);
    if (c.sound) { const t = seen.sync[`${c.file} ${c.sound}`]; if (from + t < 0 || end + t > media[c.sound].seconds + 0.05) return no(`clips[${i}]: ${c.sound} has nothing of that moment, it covers ${c.file} only from ${Math.max(0, -t).toFixed(1)} to ${(media[c.sound].seconds - t).toFixed(1)} s`); }
    let parts = [[from, end]];
    const from2 = c.sound ? media[c.sound] : m, later = c.sound ? seen.sync[`${c.file} ${c.sound}`] : 0;
    if (p.tighten && from2.sound && !still) {
      const gone = from2.sound.pauses.map(([a, b]) => [a - later, b - later]).filter(([a, b]) => b - a >= p.tighten.longer && b > from && a < end).map(([a, b]) => { const k = p.tighten.keep; return [a <= from + 0.01 ? a : a + k * 0.55, b >= end - 0.01 ? b : b - k * 0.45]; });
      const id = c.sound || c.file;
      if (p.tighten.fillers) for (const w of seen.words?.[id] || []) if (FILLER.test(w.word.replace(/[^\p{L}]/gu, ''))) gone.push([w.start - later - 0.03, w.end - later + 0.03]);
      gone.sort((x, y) => x[0] - y[0]);
      const out = [];
      let at = from;
      for (const [a, b] of gone) { if (a - at >= 0.3) out.push([at, a]); at = Math.max(at, b); }
      if (end - at >= 0.3) out.push([at, end]);
      if (out.length) parts = out;
    }
    starts.push(bits.length);
    // Two pieces of the same picture in a row jump; a slightly nearer picture in every other one hides that.
    parts.forEach(([a, b], k) => bits.push({ c, m, still, later, a, b, cross: k ? null : c.cross, zoom: p.tighten?.zoom && parts.length > 1 && k % 2 && c.zoom[0] === 1 && c.zoom[1] === 1 ? [1.12, 1.12] : c.zoom }));
  });
  if (bad.length) return { cut: null, bad };
  if (p.angles) { angles(bits, p.angles, fps, seen); p.clips.forEach((c, i) => { const k = bits.findIndex((b) => b.c === c); if (k >= 0) starts[i] = k; }); }
  if (bits.length > 1500) no('That would be more than 1500 pieces');

  // --- cut to the beat ---------------------------------------------------------------------------------------------------
  let beats = null;
  if (p.beat) {
    const m = p.music.find((x) => !p.beat.music || x.file === p.beat.music), b = m && media[m.file].music;
    if (!m) no('beat: there is no music to cut to');
    else if (!b?.beats.length) no(`beat: no beat can be found in ${m.file}`);
    else beats = b.beats.filter((_, i) => i % Math.max(1, Math.round(p.beat.every)) === (p.beat.every >= 4 ? Math.max(0, b.beats.indexOf(b.bars[0])) % Math.round(p.beat.every) : 0)).map((t) => t - m.from + m.at).filter((t) => t > 0.2);
  }
  const video = [];
  let at = 0;
  bits.forEach((b, i) => {
    const { c, m } = b, room = b.still ? Infinity : Math.floor(((m.seconds - b.a) / c.speed) * fps + 0.02); // so many frames there are at all
    let n = Math.max(1, Math.min(room, Math.round(((b.b - b.a) / c.speed) * fps)));
    const over = b.cross && video.length ? Math.min(F(b.cross.seconds), Math.floor(n / 2), Math.floor(video.at(-1).frames / 2)) : 0;
    at -= over;
    if (beats && i < bits.length - 1) {
      const next = bits[i + 1].cross ? F(bits[i + 1].cross.seconds) / 2 : 0, near = beats.map(F).filter((t) => t - at + next >= F(0.35) && t - at + next <= room).sort((x, y) => Math.abs(x - at - n) - Math.abs(y - at - n))[0];
      if (near !== undefined) n = Math.round(near - at + next);
    }
    if (n < 2) return no(`clips[${p.clips.indexOf(c)}] is shorter than two frames`);
    const own = c.sound ? media[c.sound] : m, base = own.sound ? (own.sound.snr > 14 && own.sound.lufs > -50 ? Math.max(-12, Math.min(12, -20 - own.sound.lufs)) : Math.min(0, -26 - own.sound.lufs)) : 0;
    if (bits[i + 1]?.joined) bits[i + 1].a = b.a + (n / fps) * c.speed; // the beat may have moved the cut, but the shot goes on
    video.push({ id: `v${video.length + 1}`, media: c.file, from: round(b.a), at, frames: n, speed: c.speed, gain: c.gain === 'off' || !own.sound ? null : Math.round((base + c.gain) * 10) / 10, fit: c.fit || fitOf(m, width, height, c.turn), focus: c.focus || focusOf(m, c, p.angles), zoom: b.zoom, ...(c.steady ? { steady: true } : {}), ...(c.turn ? { turn: c.turn } : {}), cross: over ? { kind: c.cross.kind, frames: over } : null,
      sound: c.sound ? { media: c.sound, from: round(b.a + b.later) } : null, look: look(c.look), note: c.note, clip: p.clips.indexOf(c) });
    at += n;
  });
  if (at / fps > LONGEST) no(`The film would be ${stamp(at / fps)} long, but at most ${LONGEST / 3600} hours are possible`);
  const frames = at, total = frames / fps, startOf = (n) => { const i = starts[Math.round(n) - 1]; return i === undefined ? null : video[i]?.at ?? null; };
  const place = (x, where) => { if (x.clip === null) return F(x.at); const s = startOf(x.clip); if (s === null) { no(`${where}: there is no clip ${x.clip}`); return 0; } return s + F(x.at); };
  const over = p.over.map((c, i) => {
    const m = media[c.file], still = m.kind === 'image', from = place(c, `over[${i}]`), end = still ? c.to ?? 4 : Math.min(c.to ?? m.seconds, m.seconds);
    if (end <= (still ? 0 : c.from)) no(`over[${i}] ends before it begins, or behind the end of ${c.file}`);
    if (from >= frames) no(`over[${i}] is at ${stamp(from / fps, 1)}, but the film is only ${stamp(total, 1)} long`);
    return { id: `o${i + 1}`, media: c.file, from: still ? 0 : c.from, at: from, frames: Math.max(1, Math.min(frames - from, F((end - (still ? 0 : c.from)) / c.speed))), speed: c.speed, gain: c.gain === 'off' || !m.sound ? null : c.gain, fit: c.fit || fitOf(m, width, height, c.turn), focus: c.focus || (c.turn ? null : m.focus) || [0.5, 0.5], zoom: c.zoom, ...(c.steady ? { steady: true } : {}), ...(c.turn ? { turn: c.turn } : {}), cross: null, sound: null, look: look(c.look), note: c.note };
  }).sort((a, b) => a.at - b.at);
  over.forEach((o, i) => { if (i && o.at < over[i - 1].at + over[i - 1].frames) no(`over[${i}] begins before the one before it ends (${stamp((over[i - 1].at + over[i - 1].frames) / fps, 1)})`); });
  const titles = p.titles.map((t, i) => { const from = place(t, `titles[${i}]`); if (from >= frames) no(`titles[${i}] is at ${stamp(from / fps, 1)}, but the film is only ${stamp(total, 1)} long`); return { text: t.text, sub: t.sub, at: from, frames: Math.max(1, Math.min(frames - from, F(t.for))), place: t.place, colour: t.colour, style: t.style || p.style }; }).sort((a, b) => a.at - b.at);
  titles.forEach((t, i) => { const b = titles.slice(0, i).find((x) => x.place === t.place && x.at + x.frames > t.at); if (b) no(`The titles “${b.text}” and “${t.text}” are at the same place at the same time`); });
  const music = p.music.map((m, i) => { const have = media[m.file].seconds - m.from, from = F(m.at), end = Math.min(m.to === null ? frames : F(m.to), frames); if (have <= 0) no(`music[${i}] begins behind the end of ${m.file}`); return { media: m.file, from: m.from, at: from, frames: Math.max(1, Math.min(end - from, Math.floor(have * fps))), gain: m.gain, fadeIn: F(m.fadeIn), fadeOut: F(m.fadeOut), duck: m.duck }; });

  // --- what is said -------------------------------------------------------------------------------------------------------
  let captions = [];
  const upright = height > width, wide = upright ? 20 : 38;
  if (p.captions?.from === 'list') captions = p.captions.list.map((c) => ({ from: c.from, to: Math.min(c.to, total), text: c.text.includes('\n') ? c.text : wrap(c.text, wide) })).filter((c) => c.to > c.from);
  else if (p.captions) {
    const words = video.flatMap((v) => { const id = v.sound?.media || v.media, from = v.sound?.from ?? v.from, to = from + (v.frames / fps) * v.speed; return v.gain === null ? [] : (seen.words?.[id] || []).filter((w) => (w.start + w.end) / 2 >= from && (w.start + w.end) / 2 < to).map((w) => ({ word: w.word, start: Math.max(0, (w.start - from) / v.speed) + v.at / fps, end: (Math.min(w.end, to) - from) / v.speed + v.at / fps })); });
    if (!words.length) no('captions: nothing that is said is known here. Leave them out, or give a list');
    captions = fromWords(words, upright ? { wide, lines: 2, most: 2.6 } : { wide }).filter((c) => c.from < total).map((c) => ({ ...c, to: Math.min(c.to, round(total)) }));
    if (!(p.captions.lit ?? upright)) for (const c of captions) delete c.words; // the lit word belongs to the phone
  }
  const markers = p.markers.map((m, i) => ({ at: Math.min(frames - 1, place(m, `markers[${i}]`)), name: m.name, note: m.note, colour: m.colour })).sort((a, b) => a.at - b.at);
  const cut = { title, width, height, fps: round(fps), rate, frames, media: Object.fromEntries(Object.values(media).map((m) => [m.id, { id: m.id, path: m.path, name: m.name, kind: m.kind, seconds: m.seconds, width: m.width || 0, height: m.height || 0, rate: m.rate || [30, 1], channels: m.channels || 0, hz: m.hz || 48000, tc: m.tc || 0, df: !!m.df }])), video, over, titles, music, captions, markers, look: look(p.look), fadeIn: F(p.fadeIn), fadeOut: F(p.fadeOut), loudness: p.lufs };
  return { cut: bad.length ? null : cut, bad, opts: { burn: p.captions ? p.captions.burn : false, clean: p.voice === 'clean', for: wants, beats: beats?.length || 0 } };
}

/** An upright film in a wide frame, or the other way round, needs a background; small differences are cut off. */
function fitOf(m, w, h, turn = 0) { const own = m.width / m.height, a = (turn % 180 ? 1 / own : own) / (w / h); return a < 0.72 ? 'blur' : 'fill'; }

module.exports = { read, SHAPES, RATES };
