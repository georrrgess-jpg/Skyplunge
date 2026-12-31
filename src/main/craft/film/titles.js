'use strict';
// The letters of a film: titles in one of five looks, each with an entrance of its own, and captions in which the word that is being said
// lights up. It writes an .ass file, which every ffmpeg can draw. The typefaces come with Bob (assets/film, made by scripts/make-film-fonts.py),
// so a title looks the same on every PC; where a text has letters that they lack, a face of the PC takes over for the whole line.
const fs = require('fs');
const path = require('path');

const FONTS = path.join(__dirname, '..', '..', '..', '..', 'assets', 'film');
const FILES = { 'Bob Serif': 'bob-serif.ttf', 'Bob Loud': 'bob-loud.ttf', 'Bob Hand': 'bob-hand.ttf', 'Bob Clean': 'bob-clean.ttf', 'Bob Text': 'bob-text.ttf' };
const SYSTEM = () => (process.platform === 'win32' ? 'Segoe UI' : 'DejaVu Sans');

/** The looks. size: a share of the shorter side; low: how much smaller the name of a person or place is; track: space between letters, in sizes. */
const STYLES = {
  clean: { font: 'Bob Clean', size: 0.105, low: 0.6, lead: 1.14, track: -0.015, enter: 'rise', sub: { font: 'Bob Text', size: 0.44 } },
  editorial: { font: 'Bob Serif', size: 0.165, low: 0.5, lead: 1.0, track: -0.015, enter: 'mask', sub: { font: 'Bob Text', size: 0.19, track: 0.2, upper: true } },
  bold: { font: 'Bob Loud', size: 0.2, low: 0.36, lead: 1.16, track: 0.005, upper: true, enter: 'pop', sub: { font: 'Bob Clean', size: 0.24 } },
  handwritten: { font: 'Bob Hand', size: 0.2, low: 0.5, lead: 0.86, track: 0, turn: 3, enter: 'write', sub: { font: 'Bob Hand', size: 0.46 } },
  cinema: { font: 'Bob Serif', size: 0.092, low: 0.6, lead: 1.5, track: 0.34, upper: true, enter: 'track', sub: { font: 'Bob Text', size: 0.3, track: 0.34, upper: true } },
};

// --- how wide letters are ------------------------------------------------------------------------------------------------------
const known = new Map();
/** Which letters a face has and how wide each is, in sizes. Read from the file, as nothing here can measure text. */
function face(name) {
  if (known.has(name)) return known.get(name);
  const b = fs.readFileSync(path.join(FONTS, FILES[name])), at = {}, wide = new Map();
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) at[b.toString('latin1', 12 + i * 16, 16 + i * 16)] = b.readUInt32BE(20 + i * 16);
  const upm = b.readUInt16BE(at.head + 18), long = b.readUInt16BE(at.hhea + 34), adv = (g) => b.readUInt16BE(at.hmtx + Math.min(g, long - 1) * 4) / upm;
  let map = 0;
  for (let i = 0, n = b.readUInt16BE(at.cmap + 2); i < n; i++) { const p = at.cmap + b.readUInt32BE(at.cmap + 8 + i * 8); if (b.readUInt16BE(p) === 4) map = p; }
  const seg = b.readUInt16BE(map + 6), end = map + 14, start = end + seg + 2, delta = start + seg, range = delta + seg;
  for (let s = 0; s < seg; s += 2) for (let c = b.readUInt16BE(start + s), to = b.readUInt16BE(end + s); c <= to && c !== 0xffff; c++) {
    const r = b.readUInt16BE(range + s), g = r ? b.readUInt16BE(range + s + r + (c - b.readUInt16BE(start + s)) * 2) : c;
    if (g || !r) wide.set(c, adv((g + b.readUInt16BE(delta + s)) & 0xffff));
  }
  known.set(name, wide);
  return wide;
}
/** The face for a text: the wanted one, the plain one, or, for letters that none of ours has, one of the PC (then its width is a guess). */
function faceFor(text, wanted) {
  for (const name of new Set([wanted, 'Bob Clean'])) try { const f = face(name); if ([...text].every((ch) => /\s/.test(ch) || f.has(ch.codePointAt(0)))) return { name, of: (ch) => f.get(ch.codePointAt(0)) || 0.3 }; } catch {}
  return { name: SYSTEM(), system: true, of: (ch) => (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7ff\uf900-\ufaff\uff00-\uff60\u{1f000}-\u{1faff}]/u.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.62) };
}

// --- small things --------------------------------------------------------------------------------------------------------------
const tidy = (s) => String(s).replace(/\\/g, '⧵').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, '\\N').replace(/[\x00-\x1f]/g, ' ');
const clock = (c) => `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
const when = (s) => clock(Math.max(0, Math.round(s * 100)));
const bgr = (hex) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();
const seen = (share) => `&H${Math.round(255 * (1 - Math.max(0, Math.min(1, share)))).toString(16).padStart(2, '0').toUpperCase()}&`;
const light = (hex) => (0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16)) / 255;
const n1 = (x) => String(Math.round(x * 100) / 100), clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 4, both = (x) => { const c = clamp(x); return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2; };
const spring = (x) => { const c = clamp(x); return 1 + 2.4 * (c - 1) ** 3 + 1.4 * (c - 1) ** 2; }; // a little too far, and back

/** Words in lines that fit into `room`, about equally long, so that no single word is left over. */
function broken(words, wide, space, room) {
  const fill = (most) => { const out = [[]]; let had = 0; for (const [i, w] of words.entries()) { if (out.at(-1).length && had + space + wide[i] > most) { out.push([]); had = 0; } had += (out.at(-1).length ? space : 0) + wide[i]; out.at(-1).push(i); } return out; };
  const first = fill(room);
  let lo = Math.max(...wide), hi = room;
  if (first.length < 2) return first;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (fill(mid).length > first.length) lo = mid; else hi = mid; }
  return fill(hi);
}

/** One text set in lines: where each word stands, measured from the middle (or the left edge) of its block. */
function set(text, { font, size, track = 0, upper, lead = 1.15 }, room, left) {
  const said = upper ? String(text).toLocaleUpperCase() : String(text), f = faceFor(said, font), words = said.split(/\s+/).filter(Boolean).slice(0, 40);
  const em = (w) => [...w].reduce((sum, ch) => sum + f.of(ch) + track, 0), most = Math.max(0.1, ...words.map(em)), s = Math.min(size, (room / most) * 0.98);
  const wide = words.map((w) => em(w) * s), space = (f.of(' ') + track * 1.4) * s, lines = broken(words, wide, space, room);
  const widths = lines.map((l) => l.reduce((sum, i) => sum + wide[i], 0) + space * (l.length - 1)), across = Math.max(0, ...widths), out = [];
  lines.forEach((l, row) => { let x = left ? 0 : -widths[row] / 2; for (const i of l) { out.push({ word: words[i], row, x: x + wide[i] / 2, wide: wide[i] }); x += wide[i] + space; } });
  return { words: out, rows: lines.map((l, row) => ({ text: l.map((i) => words[i]).join(' '), wide: widths[row] })), size: s, lead: s * lead, high: s * lead * lines.length, wide: across, font: f.name, bold: f.system ? 1 : 0, track: track * s };
}

const oval = (x, y) => { const k = 0.5523, q = (a, b) => `${n1(a * x)} ${n1(b * y)}`; return `m ${q(-1, 0)} b ${q(-1, -k)} ${q(-k, -1)} ${q(0, -1)} b ${q(k, -1)} ${q(1, -k)} ${q(1, 0)} b ${q(1, k)} ${q(k, 1)} ${q(0, 1)} b ${q(-k, 1)} ${q(-1, k)} ${q(-1, 0)}`; };
/** A line of a pen under the last word: thick in the middle, thin at its ends. */
const stroke = (w, h) => { const q = (x, y) => `${n1(x * w)} ${n1(y * h)}`; return `m ${q(0, 0.75)} b ${q(0.25, 0.2)} ${q(0.6, 0.05)} ${q(1, 0.25)} b ${q(0.62, 0.3)} ${q(0.3, 0.5)} ${q(0, 0.75)}`; };

/**
 * The titles and captions of a cut as an .ass file.
 * @param burn also the captions, not only the titles
 */
function ass(cut, { burn = true } = {}) {
  const { width: W, height: H } = cut, up = H > W, unit = Math.min(W, H), fps = cut.rate[0] / cut.rate[1], side = Math.round(W * (up ? 0.09 : 0.07));
  // Upright: the lowest fifth and the right edge belong to the buttons of the app that shows it.
  const capV = Math.round(H * (up ? 0.25 : 0.065)), lowV = Math.round(H * (up ? 0.4 : 0.12)), topV = Math.round(H * (up ? 0.14 : 0.08)), cap = Math.round(unit * (up ? 0.074 : 0.052));
  const out = ['[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 2', 'ScaledBorderAndShadow: yes', 'YCbCr Matrix: TV.709', '', '[V4+ Styles]', 'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: Title,Bob Clean,60,&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1',
    `Style: Caption,Bob Clean,${cap},&H00FFFFFF,&H00FFFFFF,&H00101010,&H70000000,0,0,0,0,100,100,0,0,1,${n1(unit * 0.0042)},${n1(unit * 0.0016)},2,${side},${side},${capV},1`, '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'];
  const say = (layer, a, b, name, text) => out.push(`Dialogue: ${layer},${a},${b},${name},,0,0,0,,${text}`);
  // Hundredths of a second are coarser than frames: a little before the frame, so that each frame shows its own picture and none comes twice.
  const mark = (f) => clock(Math.max(0, Math.floor((f / fps) * 100 - 0.2)));
  /** One thing over some frames, drawn anew for each where it moves; frames that look the same become one. */
  const run = (layer, from, frames, tags, text) => {
    let had = null, since = 0;
    for (let i = 0; i <= frames; i++) { const now = i < frames ? tags(i / fps, i) : null; if (now === had) continue; if (had) say(layer, mark(from + since), mark(from + i), 'Title', `{${had}}${text}`); had = now; since = i; }
  };

  for (const x of cut.titles) {
    const look = STYLES[x.style] || STYLES.clean, low = x.place === 'lower', long = x.frames / fps, left = low, room = W - side * 2;
    const most = low ? up ? H * 0.4 : H * 0.6 : H * (x.place === 'top' ? 0.45 : 0.7), room0 = room * (look.enter === 'track' ? 0.9 : low ? 0.8 : 1);
    let size = unit * look.size * (low ? look.low : x.place === 'top' ? 0.72 : 1) * (up ? 0.86 : 1) / 0.9, gap, head, sub;
    do { // a long text gets smaller until all of it stands in the picture
      size *= 0.9; gap = size * (low ? 0.1 : { write: 0.02, pop: 0.02, mask: 0.12 }[look.enter] ?? 0.2);
      head = set(x.text, { ...look, size }, room0, left);
      sub = x.sub ? set(x.sub, { ...look.sub, size: Math.max(unit * (up ? 0.036 : 0.029), size * look.sub.size), lead: 1.35 }, room * 0.86, left) : null;
    } while (head.high + (sub ? gap + sub.high : 0) > most && size > unit * 0.03);
    const high = head.high + (sub ? gap + sub.high : 0), boxed = low && look.enter === 'pop', inset = low ? (boxed ? size * 0.3 : look.enter === 'rise' ? size * 0.42 : 0) : 0;
    const x0 = left ? side + inset : W / 2, y0 = low ? H - lowV - high : x.place === 'top' ? topV : H * (up ? 0.44 : 0.5) - high / 2, mid = [low ? x0 + head.wide / 2 : W / 2, y0 + high / 2];
    const quick = Math.min(1, long / 2.4), off = Math.min(0.45, long * 0.18), colour = x.colour, ink = boxed ? (light(colour) > 0.45 ? '#111111' : '#ffffff') : colour, shade = light(colour) > 0.4 ? '#000000' : '#ffffff';
    const leave = (t) => clamp((long - t) / off), type = (s, c, more = '') => `\\fn${s.font}\\fs${n1(s.size)}\\b${s.bold}\\c${bgr(c)}${s.track ? `\\fsp${n1(s.track)}` : ''}${more}`;
    // One that stands alone comes slowly nearer, as a still one looks pasted on. A very long one stands, or the file would never end.
    const near = low || x.frames > 900 || look.enter === 'track' ? () => 1 : (t) => 1 + 0.03 * (t / Math.max(long, 3)), zoom = (t) => (near(t) === 1 ? '' : `\\fscx${n1(100 * near(t))}\\fscy${n1(100 * near(t))}`);
    const spot = (px, py, t) => `\\pos(${n1(mid[0] + (px - mid[0]) * near(t))},${n1(mid[1] + (py - mid[1]) * near(t))})`;
    const turned = look.turn && !low ? `\\frz${look.turn}\\org(${n1(mid[0])},${n1(mid[1])})` : '';

    // A soft shade behind the words instead of an outline: they can be read on snow, and nobody sees why. Many thin ovals, one in the other,
    // as one blurred shape would still look like a box. Close around the letters there is a second one that goes wherever they go.
    if (!boxed) {
      const w = Math.max(head.wide, sub ? sub.wide : 0) / 2, cx = low ? x0 + w : W / 2, ms = Math.round(Math.min(700, long * 250));
      for (let i = 0; i < 7; i++) { const rx = w * (0.75 + i * 0.13) + size * (0.2 + i * 0.22), ry = high * (0.42 + i * 0.07) + size * (0.1 + i * 0.14); say(0, mark(x.at), mark(x.at + x.frames), 'Title', `{\\fad(${ms},${Math.round(off * 1000)})\\an7\\pos(${n1(cx)},${n1(mid[1])})\\blur${n1(Math.min(40, unit * 0.03))}\\1a${seen(0.06)}\\c${bgr(shade)}\\p1}${oval(rx, ry)}{\\p0}`); }
    }
    const put = (s, deep, frames, tags, text) => {
      if (!boxed) run(1, x.at, frames, (t) => { const v = tags(t); return v && v.replace(/\\alpha&H(..)&/, (_, h) => `\\1a&HFF&\\3c${bgr(shade)}\\3a${seen(deep * (1 - parseInt(h, 16) / 255))}`).replace(/\\blur[\d.]+/, '') + `\\bord${n1(Math.max(1.5, s.size * 0.035))}\\blur${n1(Math.max(3, Math.min(30, s.size * 0.12)))}`; }, text);
      run(3, x.at, frames, tags, text);
    };

    if (look.enter === 'track') head.rows.forEach((row, i) => { // the whole line, its letters slowly drifting apart
      const cy = y0 + (i + 0.5) * head.lead, cx = left ? x0 + row.wide / 2 : W / 2;
      put(head, 0.45, x.frames, (t) => { const p = ease((t - i * 0.15) / (1.1 * quick)), wider = low ? 0 : (0.75 + 0.2 * p + 0.05 * (t / long)); return `\\an5\\pos(${n1(cx + (head.track * (wider || 1)) / 2)},${n1(cy)})${type({ ...head, track: head.track * (wider || 1) }, ink)}\\alpha${seen(p * leave(t))}${p < 1 ? `\\blur${n1((1 - p) * size * 0.12)}` : ''}`; }, tidy(row.text));
    });
    else if (look.enter === 'write') { // as if somebody wrote it, line by line, and a line of the pen under it
      const wipe = (px, cy) => `\\clip(m 0 0 l ${n1(px + cy * 0.3)} 0 ${n1(px - (H - cy) * 0.3)} ${H} 0 ${H})`; // slanted, as a hand writes
      const per = Math.min(0.8, 1.15 / head.rows.length) * quick;
      head.rows.forEach((row, i) => {
        const cy = y0 + (i + 0.5) * head.lead, cx = left ? x0 + row.wide / 2 : W / 2, a = cx - row.wide / 2 - size * 0.4, b = cx + row.wide / 2 + size * 0.5;
        put(head, 0.45, x.frames, (t) => { const p = both((t - i * per * 0.85) / per); return `\\an5${spot(cx, cy, t)}${turned}${type(head, ink, zoom(t))}\\alpha${seen(leave(t))}${p < 1 ? wipe(a + (b - a) * p, cy) : ''}`; }, tidy(row.text));
      });
      if (!low && !sub) {
        const last = head.rows.at(-1), w = Math.max(size * 1.4, last.wide * 0.62), h = size * 0.13, top = y0 + head.high + size * 0.02, a = W / 2 - w / 2, start = head.rows.length * per * 0.85 + 0.1;
        run(3, x.at, x.frames, (t) => { const p = both((t - start) / 0.45); return `\\an7\\pos(${n1(a)},${n1(top)})${turned}\\c${bgr(ink)}\\alpha${seen(leave(t))}${wipe(a - size * 0.2 + (w + size * 0.5) * p, top)}\\p1`; }, `${stroke(w, h)}{\\p0}`);
      }
    } else head.words.forEach((w, i) => { // word by word
      const cx = x0 + w.x, cy = y0 + (w.row + 0.5) * head.lead, step = Math.min(look.enter === 'pop' ? 0.11 : 0.08, 0.7 / head.words.length) * quick, start = i * step + (boxed ? 0.18 : low ? 0.12 : 0), line = y0 + w.row * head.lead;
      put(head, 0.45, x.frames, (t) => {
        const here = (t - start) / ((look.enter === 'pop' ? 0.34 : look.enter === 'mask' ? 0.8 : 0.6) * quick), p = ease(here), gone = leave(t);
        if (here < 0) return null;
        if (look.enter === 'mask') return `\\an5${spot(cx, cy + (1 - p) * head.lead * 1.05, t)}${type(head, ink, zoom(t))}\\alpha${seen(gone)}${p < 1 ? `\\clip(0,${n1(line - size * 0.06)},${W},${n1(line + head.lead * 1.04)})` : ''}`;
        if (look.enter === 'pop') { const z = boxed ? 1 : 0.55 + 0.45 * spring(here); return `\\an5${spot(cx, cy + (boxed ? (1 - p) * size * 0.5 : 0), t)}${type(head, ink)}\\fscx${n1(100 * z * near(t))}\\fscy${n1(100 * z * near(t))}\\alpha${seen(clamp(here * 2.5) * gone)}`; }
        return `\\an5${spot(cx + (low ? (p - 1) * size * 0.5 : 0), cy + (low ? 0 : (1 - p) * size * 0.45), t)}${type(head, ink, zoom(t))}\\alpha${seen(clamp(here * 1.6) * gone)}`;
      }, tidy(w.word));
    });

    if (boxed) { const w = Math.max(head.wide, sub ? sub.wide : 0) + size * 0.6, h = high + size * 0.26; run(2, x.at, x.frames, (t) => `\\an7\\pos(${side},${n1(y0 - size * 0.18)})\\c${bgr(colour)}\\1a${seen(leave(t))}\\fscx${n1(100 * ease(t / (0.45 * quick)))}\\p1`, `m 0 0 l ${n1(w)} 0 ${n1(w)} ${n1(h)} 0 ${n1(h)}{\\p0}`); }
    if (low && look.enter === 'rise') run(2, x.at, x.frames, (t) => `\\an1\\pos(${side},${n1(y0 + high)})\\c${bgr(colour)}\\1a${seen(leave(t))}\\fscy${n1(100 * ease(t / (0.5 * quick)))}\\p1`, `m 0 0 l ${n1(Math.max(3, unit * 0.006))} 0 ${n1(Math.max(3, unit * 0.006))} ${n1(high)} 0 ${n1(high)}{\\p0}`);
    if (sub) sub.rows.forEach((row, i) => {
      const cx = left ? x0 + row.wide / 2 : W / 2, cy = y0 + head.high + gap + (i + 0.5) * sub.lead, start = (look.enter === 'write' ? 0.9 : look.enter === 'track' ? 0.6 : 0.35) * quick;
      put(sub, 0.6, x.frames, (t) => { const p = ease((t - start) / (0.7 * quick)); return p <= 0 ? null : `\\an5${spot(cx + sub.track / 2, cy + (1 - p) * sub.size * 0.5, t)}${turned}${type(sub, ink, zoom(t))}\\alpha${seen(p * leave(t) * (boxed ? 0.85 : 0.94))}`; }, tidy(row.text));
    });
  }

  // Each line of a caption by itself: together they would stand too close.
  if (burn) for (const c of cut.captions) {
    const own = faceFor(c.text, 'Bob Clean'), type = own.system ? `{\\fn${own.name}\\b1}` : '', rows = String(c.text).split('\n').map((r) => r.split(/\s+/).filter(Boolean)), said = rows.flat(), at = c.words && c.words.length === said.length ? c.words : null;
    const show = (a, b, lit) => { let n = 0; rows.forEach((row, i) => out.push(`Dialogue: 4,${when(a)},${when(b)},Caption,,0,0,${capV + Math.round((rows.length - 1 - i) * cap * 1.14)},,${type}${row.map((w) => (n++ === lit ? `{\\c${bgr('#ffd84a')}}${tidy(w)}{\\c&HFFFFFF&}` : tidy(w))).join(' ')}`)); };
    // The word that is being said is lit until the next one begins, so that nothing flickers between them.
    if (at) at.forEach((w, k) => { const a = k ? w.from : c.from, b = k < at.length - 1 ? at[k + 1].from : c.to; if (b - a > 0.005) show(a, b, k); });
    else show(c.from, c.to, -1);
  }
  return `\uFEFF${out.join('\r\n')}\r\n`;
}

/** Lays the typefaces beside the film that is being made. @returns the name of the folder, or '' where they cannot be had */
function faces(dir) { try { fs.mkdirSync(path.join(dir, 'faces'), { recursive: true }); for (const f of Object.values(FILES)) fs.writeFileSync(path.join(dir, 'faces', f), fs.readFileSync(path.join(FONTS, f))); return 'faces'; } catch { return ''; } }

module.exports = { ass, faces, STYLES };
