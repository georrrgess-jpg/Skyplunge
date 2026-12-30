'use strict';
// Looks at clips as an editor does before he cuts: what is on them, where a new shot begins, what is dark, blurred, shaky or still, where
// somebody speaks, and where in the picture things happen. The model gets that in numbers and as one sheet of small pictures.
const fs = require('fs');
const path = require('path');
const ff = require('./ffmpeg');
const { kindOf } = require('./media');
const { stamp } = require('./list');
const { Sheet } = require('../audio/png');
const { work } = require('../audio/work');

const WIDE = 192;
/** How high the small picture is. Of one that is a mere stripe, no more than four times its width: it would not fit into the memory. */
const high = (w, m) => Math.max(2, Math.min(w * 4, Math.round((w * m.height) / m.width / 2) * 2));
const round = (x, n = 1) => Number(x.toFixed(n));

/** Every small frame in numbers: { at, light 0-100, sharp, move, x, y } */
function frames(file, w, h, fps) {
  const size = w * h * 3, fd = fs.openSync(file, 'r'), n = Math.floor(fs.fstatSync(fd).size / size), buf = Buffer.alloc(size), out = [];
  let last = null;
  try {
    for (let f = 0; f < n; f++) {
      fs.readSync(fd, buf, 0, size, f * size);
      const g = new Float32Array(w * h);
      let light = 0, sharp = 0, move = 0, mx = 0, my = 0, mw = 0, red = 0, blue = 0;
      for (let i = 0, p = 0; i < g.length; i++, p += 3) { g[i] = buf[p] * 0.299 + buf[p + 1] * 0.587 + buf[p + 2] * 0.114; light += g[i]; red += buf[p]; blue += buf[p + 2]; }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, e = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
        sharp += e * e;
        if (last) { const d = Math.abs(g[i] - last[i]); move += d; if (d > 10) { mx += x * d; my += y * d; mw += d; } }
      }
      const c = g.length;
      out.push({ at: f / fps, light: round(light / c / 2.55), sharp: round(Math.sqrt(sharp / c)), move: last ? round(move / c, 2) : 0, x: mw > c * 0.1 ? mx / mw / w : 0.5, y: mw > c * 0.1 ? my / mw / h : 0.5, warm: round((red - blue) / c), f });
      last = g;
    }
  } finally { fs.closeSync(fd); }
  if (out[1]) out[0].move = out[1].move;
  return out;
}

const spans = (list, test, fps, min) => { const out = []; let from = -1; [...list, null].forEach((f, i) => { const on = f && test(f); if (on && from < 0) from = i; if (!on && from >= 0) { if ((i - from) / fps >= min) out.push([round(from / fps), round(i / fps)]); from = -1; } }); return out; };

/** @returns { …probe, kind, wav, fps, small: { file, w, h, fps, n }, frames, cuts, dark, blurred, still, focus, sound } */
async function clip(file, id, into, { program, run, signal, page }) {
  const base = path.join(into, id), kind = kindOf(file);
  let m;
  if (program) m = { ...(await ff.probe(program, file, run, { signal })), kind };
  else m = { path: file, name: path.basename(file), kind, seconds: 0, width: 0, height: 0, rate: null, channels: 0, hz: 0, tc: 0 };
  if (kind === 'image') m.seconds = 3600;
  if (kind === 'image' && !program) { const { nativeImage } = require('electron'), z = nativeImage.createFromPath(file).getSize(); [m.width, m.height] = [z.width, z.height]; }
  if (program && (!m.seconds || (kind !== 'audio' && !(m.width && m.height)))) throw Object.assign(new Error(`I can’t open “${path.basename(file)}”.`), { said: true });
  const cap = ['-t', String(ff.LONGEST)];
  if (kind !== 'image' && m.seconds > ff.LONGEST) throw Object.assign(new Error(`“${path.basename(file)}” is longer than ${ff.LONGEST / 3600} hours. Cut it into parts, and I can work with them.`), { said: true });
  const out = { ...m, id, wav: '', frames: [], cuts: [], dark: [], blurred: [], still: [], focus: [0.5, 0.5], sound: null };
  if (kind !== 'audio') {
    let w = WIDE, h = 0, fps = kind === 'image' ? 1 : m.seconds > 1800 ? 1 : m.seconds > 420 ? 2 : 4;
    if (program) {
      if (m.height > m.width) w = 108;
      h = high(w, m);
      const cuts = `${id}-cuts.txt`, chain = kind === 'image' ? `[0:v]scale=${w}:${h},format=rgb24[r]` : `[0:v]split=2[a][b];[a]scale=320:${high(320, m)}:flags=fast_bilinear,scdet=t=10,metadata=print:file=${cuts}[x];[b]fps=${fps},scale=${w}:${h},format=rgb24[r]`;
      await ff.go(program, [...(kind === 'image' ? [] : cap), ...ff.open(file), '-filter_complex', chain, '-map', '[r]', ...(kind === 'image' ? ['-frames:v', '1'] : []), '-f', 'rawvideo', `${id}.rgb`, ...(kind === 'image' ? [] : ['-map', '[x]', '-f', 'null', '-']), ...(m.channels ? ['-map', '0:a:0', '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', `${id}.wav`] : [])], run, { signal, cwd: into });
      try { out.cuts = [...fs.readFileSync(path.join(into, cuts), 'utf8').matchAll(/lavfi\.scd\.time[:=]\s*([\d.]+)/g)].map((x) => round(Number(x[1]), 2)).filter((t) => t > 0.2 && t < m.seconds - 0.1); } catch {}
    } else {
      const v = kind === 'image' ? null : await page.film(file, into, { signal, wide: WIDE, at: (sec) => { fps = Math.min(4, 90 / sec); return Array.from({ length: Math.max(1, Math.floor(sec * fps)) }, (_, i) => i / fps); } });
      if (v) { [w, h] = [v.w, v.h]; Object.assign(out, { seconds: v.seconds, width: v.width, height: v.height, rate: ff.rateOf(v.fps || 30), channels: 2 }); fs.writeFileSync(`${base}.rgb`, Buffer.concat(v.frames.map((f) => f.rgb))); } else { h = high(w, m); const { nativeImage } = require('electron'), b = nativeImage.createFromPath(file).resize({ width: w, height: h }).toBitmap(), rgb = Buffer.alloc(w * h * 3); for (let i = 0, k = 0; k < rgb.length; i += 4) { rgb[k++] = b[i + 2]; rgb[k++] = b[i + 1]; rgb[k++] = b[i]; } fs.writeFileSync(`${base}.rgb`, rgb); }
      if (kind === 'video') await page.sound(file, `${base}.wav`, { signal }).catch(() => { out.channels = 0; });
    }
    out.small = { file: `${base}.rgb`, w, h, fps };
    out.frames = frames(`${base}.rgb`, w, h, fps);
    const sharp = out.frames.map((f) => f.sharp).sort((a, b) => a - b), usual = sharp[Math.floor(sharp.length * 0.7)] || 1, act = out.frames.filter((f) => f.move > 0.5);
    out.dark = spans(out.frames, (f) => f.light < 8, fps, 0.5);
    out.blurred = spans(out.frames, (f) => f.sharp < usual * 0.45 && f.light >= 8, fps, 0.5);
    out.still = kind === 'video' ? spans(out.frames.slice(1), (f) => f.move < 0.12, fps, 2) : [];
    out.sharp = usual;
    if (act.length) out.focus = ['x', 'y'].map((k) => round(act.reduce((n, f) => n + f[k] * f.move, 0) / act.reduce((n, f) => n + f.move, 0), 2));
  } else if (program) await ff.go(program, [...cap, ...ff.open(file), '-map', '0:a:0', '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', `${id}.wav`], run, { signal, cwd: into });
  else if (/\.wav$/i.test(file)) fs.copyFileSync(file, `${base}.wav`);
  else await page.sound(file, `${base}.wav`, { signal });
  if (fs.existsSync(`${base}.wav`)) {
    out.wav = `${base}.wav`;
    out.sound = await work({ do: 'measure', file: out.wav, min: 0.5 }, { signal });
    out.seconds ||= out.sound.seconds;
    if (kind === 'audio') { out.hz ||= out.sound.hz; out.channels ||= out.sound.channels; out.music = await work({ do: 'beats', file: out.wav }, { signal }); }
  }
  return out;
}

/** Whether somebody speaks on it, as far as numbers can tell. */
const speaks = (m) => !!m.sound && m.sound.lufs > -50 && m.sound.snr > 14 && (m.sound.pauses.length > 0 || m.sound.snr > 20);

/** Shots of one clip with what there is to say about each. */
function shots(m) {
  const ends = [0, ...m.cuts, m.seconds], out = [];
  for (let i = 0; i + 1 < ends.length; i++) {
    const long = ends[i + 1] - ends[i], n = Math.max(1, Math.min(12, Math.round(long / (m.seconds > 300 ? 30 : m.seconds > 60 ? 10 : 4))));
    for (let k = 0; k < n; k++) {
      const a = ends[i] + (long * k) / n, b = ends[i] + (long * (k + 1)) / n, f = m.frames.filter((x) => x.at >= a && x.at < b);
      if (!f.length) continue;
      const mean = (key) => f.reduce((s, x) => s + x[key], 0) / f.length;
      out.push({ a, b, light: Math.round(mean('light')), sharp: Math.min(9, Math.round((mean('sharp') / (m.sharp || 1)) * 7)), move: round(mean('move')) });
    }
  }
  return out;
}

function about(m) {
  const list = (a) => a.slice(0, 12).map(([x, y]) => `${x}-${y}`).join(', ');
  if (m.kind === 'audio') return `${m.id}: “${m.name}”, sound only, ${m.seconds.toFixed(1)} s, ${m.sound.lufs} LUFS.${m.music?.sure > 0.25 && m.music.beats.length > 8 ? ` Music with ${m.music.bpm} beats a minute; first beats of the bars at ${m.music.bars.slice(0, 40).map((x) => x.toFixed(2)).join(', ')}${m.music.bars.length > 40 ? ' …' : ''}.` : ''}${speaks(m) && !(m.music?.sure > 0.35) ? ` Perhaps a voice; pauses ${list(m.sound.pauses)}.` : ''}`;
  if (m.kind === 'image') return `${m.id}: “${m.name}”, a still picture, ${m.width}x${m.height}. As long as you like.`;
  const s = m.sound, sh = shots(m).slice(0, 60);
  return `${m.id}: “${m.name}”, ${m.seconds.toFixed(1)} s, ${m.width}x${m.height}${m.height > m.width ? ' (upright)' : ''}, ${round(m.rate[0] / m.rate[1], 2)} fps${m.hdr ? ', HDR' : ''}. ${s ? `Sound ${s.lufs} LUFS${speaks(m) ? `, somebody seems to speak; pauses ${list(s.pauses) || 'none'}` : ', no clear voice'}${s.hum || s.snr < 24 ? ', noisy' : ''}.` : 'No sound.'}${m.cuts.length ? ` New shots at ${m.cuts.slice(0, 40).join(', ')}.` : ''}${m.dark.length ? ` Dark: ${list(m.dark)}.` : ''}${m.blurred.length ? ` Blurred: ${list(m.blurred)}.` : ''}${m.still.length ? ` Nothing moves: ${list(m.still)}.` : ''} Most happens around [${m.focus.join(', ')}] of the picture.\n   from-to light/sharp/movement: ${sh.map((x) => `${round(x.a)}-${round(x.b)} ${x.light}/${x.sharp}/${x.move}`).join('; ')}`;
}

/** One sheet of small pictures, each row as high as its highest. @param cells [{ m, at, name }] @param head { high, draw } of ./strip: what stands above them */
function sheet(file, cells, head = null) {
  const w = Math.max(...cells.map((c) => c.m.small.w)), across = Math.max(1, Math.min(cells.length, Math.floor(1230 / (w + 6)))), rows = [], open = new Map();
  for (let i = 0; i < cells.length; i += across) rows.push(cells.slice(i, i + across));
  const highs = rows.map((r) => Math.max(...r.map((c) => c.m.small.h)) + 28), top = head ? head.high : 0, p = new Sheet(Math.max(across * (w + 6) + 6, head ? 1230 : 0), highs.reduce((a, b) => a + b, 6 + top));
  if (head) head.draw(p, 6);
  let y = 6 + top;
  try {
    rows.forEach((r, k) => {
      r.forEach((c, i) => {
        const { small } = c.m, size = small.w * small.h * 3, x = 6 + i * (w + 6);
        if (!open.has(small.file)) open.set(small.file, fs.openSync(small.file, 'r'));
        const b = Buffer.alloc(size), n = Math.max(0, Math.min(c.m.frames.length - 1, Math.round(c.at * small.fps)));
        fs.readSync(open.get(small.file), b, 0, size, n * size);
        p.picture(x, y, small.w, small.h, b).text(x, y + small.h + 4, c.name, [235, 210, 120]);
      });
      y += highs[k];
    });
  } finally { for (const fd of open.values()) fs.closeSync(fd); }
  return p.save(file);
}

/** Which moments of which clip belong on the sheet: the middle of each shot, more of the longer ones. */
function moments(all, most = 36) {
  const seenOnes = all.filter((m) => m.frames.length), out = [], total = seenOnes.reduce((n, m) => n + (m.kind === 'image' ? 4 : m.seconds), 0);
  for (const m of seenOnes) {
    const n = m.kind === 'image' ? 1 : Math.max(1, Math.min(most, Math.round((most * m.seconds) / total)), Math.min(4, m.cuts.length + 1)), t = Array.from({ length: n }, (_, i) => ((i + 0.5) * m.seconds) / n);
    for (const at of m.kind === 'image' ? [0] : t) out.push({ m, at, name: `${m.id} ${m.kind === 'image' ? '' : at < 100 ? at.toFixed(1) : stamp(at)}` });
  }
  return out;
}

module.exports = { clip, about, shots, sheet, moments, speaks, frames };
