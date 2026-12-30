'use strict';
// One picture of a whole piece of music, for whoever cannot hear it: the waveform with its sections, every track as a piano
// roll, and how the sound lies over the frequencies. Made for a model that looks at it, so words are large and colours plain.
// Drawn by hand into a PNG, as a canvas would mean a window or another package.
const fs = require('fs');
const zlib = require('zlib');
const { fft, hann, db } = require('./dsp');
const { hear } = require('./ears');
const { nameOf } = require('./piece');

const WIDE = 1200, HIGH = 900, LEFT = 142, RIGHT = 1188;
const INK = 0xf4f6fb, SOFT = 0xa9b4c8, LINE = 0x3a4660, FAINT = 0x232c40, BACK = 0x0d1220, PANEL = 0x141b2d;
const COLOURS = { drums: 0xffa94d, bass: 0x4dc4ff, chords: 0xc39bff, lead: 0x63e6a0, fx: 0xff8fab }, GROUPS = Object.keys(COLOURS);

// Letters of five by seven dots, one byte for each column with the lowest bit on top, from the space to the tilde.
const FONT = Buffer.from('000000000000005f00000007000700147f147f14242a7f2a12231308646236495522500005030000001c2241000041221c00082a1c2a0808083e080800503000000808080808006060000020100804023e5149453e00427f400042615149462141454b311814127f1027454545393c4a49493001710905033649494936064949291e003636000000563600000008142241141414141441221408000201510906324979413e7e1111117e7f494949363e414141227f4141221c7f494949417f090901013e414151327f0808087f00417f41002040413f017f081422417f404040407f0204027f7f0408107f3e4141413e7f090909063e4151215e7f09192946464949493101017f01013f4040403f1f2040201f7f2018207f63140814630304780403615149454300007f4141020408102041417f000004020102044040404040000102040020545454787f484444383844444420384444487f3854545418087e090102081454543c7f0804047800447d40002040443d00007f10284400417f40007c041804787c0804047838444444387c14141408081414187c7c080404084854545420043f4440203c4040207c1c2040201c3c4030403c44281028440c5050503c4464544c44000836410000007f000000413608000201020402', 'hex');

class Sheet {
  constructor(w, h) { this.w = w; this.h = h; this.dots = Buffer.alloc(w * h * 3); this.box(0, 0, w, h, BACK); }
  dot(x, y, c, a = 1) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3, d = this.dots;
    if (a >= 1) { d[i] = c >> 16; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; return; }
    d[i] += ((c >> 16) - d[i]) * a; d[i + 1] += (((c >> 8) & 255) - d[i + 1]) * a; d[i + 2] += ((c & 255) - d[i + 2]) * a;
  }
  box(x, y, w, h, c, a = 1) { for (let j = Math.max(0, Math.round(y)), to = Math.min(this.h, Math.round(y + h)); j < to; j++) for (let i = Math.max(0, Math.round(x)), end = Math.min(this.w, Math.round(x + w)); i < end; i++) this.dot(i, j, c, a); }
  line(x0, y0, x1, y1, c, thick = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); for (let a = 0; a < thick; a++) for (let b = 0; b < thick; b++) this.dot(x + a, y + b, c); }
  }
  text(x, y, words, c = INK, size = 2) {
    let at = Math.round(x);
    y = Math.round(y);
    for (const letter of plain(words)) {
      const k = (letter.charCodeAt(0) - 32) * 5;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) if (FONT[k + i] >> j & 1) for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) this.dot(at + i * size + a, y + j * size + b, c);
      at += 6 * size;
    }
    return at;
  }
  png() {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h), chunk = (name, body) => {
      const out = Buffer.alloc(body.length + 12);
      out.writeUInt32BE(body.length, 0); out.write(name, 4, 'latin1'); body.copy(out, 8); out.writeUInt32BE(zlib.crc32 ? zlib.crc32(out.subarray(4, body.length + 8)) >>> 0 : crc(out.subarray(4, body.length + 8)), body.length + 8);
      return out;
    };
    for (let y = 0; y < this.h; y++) this.dots.copy(raw, y * (this.w * 3 + 1) + 1, y * this.w * 3, (y + 1) * this.w * 3);
    const head = Buffer.alloc(13);
    head.writeUInt32BE(this.w, 0); head.writeUInt32BE(this.h, 4); head[8] = 8; head[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
  }
}
function crc(b) { // older versions of Node have none of their own
  let c = 0xffffffff;
  for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return (c ^ 0xffffffff) >>> 0;
}
/** Only what the small font has: accents are dropped, and signs for sharp and flat are written as letters. */
const plain = (words) => String(words).replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[–—−]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^ -~]/g, '?');
const wide = (words, size = 2) => plain(words).length * 6 * size;
const cut = (words, room, size = 2) => { const w = plain(words), n = Math.max(1, Math.floor(room / (6 * size))); return w.length > n ? (n > 3 ? `${w.slice(0, n - 1)}.` : w.slice(0, n)) : w; };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Where finished records of most kinds lie, for a sixth of an octave relative to the whole: even in the depths, then falling. */
function guide(hz) {
  const o = Math.log2(hz / 100);
  return -13.5 - (hz < 45 ? 9 * Math.log2(45 / hz) : 0) - (hz > 100 ? 2 * Math.min(o, Math.log2(40)) : 0) - (hz > 4000 ? 5 * Math.log2(hz / 4000) : 0);
}

function heat(v) { // from night blue through red to a light yellow
  const stops = [[13, 18, 32], [59, 28, 110], [160, 40, 110], [235, 95, 60], [252, 180, 60], [255, 250, 200]], x = Math.max(0, Math.min(0.9999, v)) * 5, i = Math.floor(x), f = x - i;
  const [r, g, b] = stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f));
  return (r << 16) | (g << 8) | b;
}

function waveform(s, { piece, channels, rate, heard, toX, long }, top, high) {
  const middle = top + high / 2, n = channels[0].length;
  s.box(LEFT, top, RIGHT - LEFT, high, PANEL);
  s.text(4, top + 4, 'MIX', INK); s.text(4, top + 22, 'waveform', SOFT); s.text(4, top + 44, 'loudness', 0xffe066); s.text(4, top + 60, '(LUFS)', 0xffe066);
  s.line(LEFT, middle, RIGHT, middle, LINE);
  for (let x = LEFT; x < RIGHT; x++) {
    const from = Math.floor((x - LEFT) / (RIGHT - LEFT) * long * rate), to = Math.min(n, Math.floor((x + 1 - LEFT) / (RIGHT - LEFT) * long * rate));
    let low = 0, up = 0, sum = 0;
    for (let i = from; i < to; i++) for (const c of channels) { const v = c[i]; if (v < low) low = v; if (v > up) up = v; sum += v * v; }
    if (to <= from) continue;
    const rms = Math.sqrt(sum / ((to - from) * channels.length)), half = high / 2 - 2;
    s.box(x, middle - Math.min(1, up) * half, 1, Math.max(1, (Math.min(1, up) - Math.max(-1, low)) * half), up >= 0.9999 || low <= -0.9999 ? 0xff4d4d : 0x4f74b8);
    s.box(x, middle - rms * half, 1, Math.max(1, 2 * rms * half), 0x9ec1ff);
  }
  const level = (v) => top + high * Math.max(0, Math.min(1, -v / 40));
  for (const v of [-10, -20, -30]) { for (let x = LEFT; x < RIGHT; x += 8) s.box(x, level(v), 2, 1, 0x8a7a30); s.text(LEFT - 40, level(v) - 6, `${v}`, 0xffe066); }
  let old = null;
  (heard.curve || []).forEach((v, i) => { const at = [LEFT + (i + 0.5) / long * (RIGHT - LEFT), level(v)]; if (at[0] < RIGHT && old) s.line(old[0], old[1], at[0], at[1], 0xffe066, 2); old = at; });
  (piece?.sections || []).forEach((sec, i, all) => {
    const x = toX(sec.beat), end = Math.min(RIGHT, toX(sec.beat + sec.beats)), c = [0x2f4a80, 0x5b3b86][i % 2];
    s.box(x, top - 20, end - x - 1, 18, c);
    const name = cut(sec.name || `Part ${i + 1}`, end - x - 6);
    if (end - x > 14) s.text(x + 4, top - 18, name, INK);
    if (i) for (let y = top; y < top + high; y += 6) s.box(x, y, 1, 3, INK, 0.8);
  });
}

function roll(s, { piece, toX }, top, high) {
  const order = (t) => { const i = GROUPS.indexOf(t.group); return i < 0 ? 5 : i; }, tracks = [...piece.tracks].sort((a, b) => order(a) - order(b)), end = Math.min(RIGHT, toX(piece.beats)), perBar = piece.perBar || 4;
  const barWide = (toX(perBar) - toX(0)), every = [1, 2, 4, 8, 16, 32].find((k) => k * barWide >= 34) || 64;
  // Bars and chords above.
  s.text(4, top, 'bar', SOFT); s.text(4, top + 18, 'chords', SOFT);
  // Where there is little room they stand in two rows, one lower and one higher in turn, and "maj7" is written as M7.
  const chords = (piece.chords || []).filter((c, i, all) => !i || c.symbol !== all[i - 1].symbol), roomy = chords.every((c, i) => !chords[i + 1] || wide(c.symbol) + 5 <= toX(chords[i + 1].beat) - toX(c.beat));
  const free = [0, 0], chordTop = top + 18, lanes = chordTop + (roomy ? 20 : 36), room = high - (lanes - top);
  const short = (c) => c.symbol.replace('maj', 'M'), fits = roomy || chords.every((c, i) => !chords[i + 2] || wide(short(c)) + 5 <= toX(chords[i + 2].beat) - toX(c.beat));
  // In a long song they fit nowhere; then what comes round again and again is written out once.
  const round = fits ? 0 : [2, 3, 4, 5, 6, 7, 8, 12, 16].find((k) => chords.length >= 2 * k && chords.filter((c, i) => i >= k && c.symbol === chords[i - k].symbol).length > 0.9 * (chords.length - k)) || 0;
  if (round) s.text(LEFT + 3, chordTop + 9, cut(`${chords.slice(0, round).map((c) => c.symbol).join(' - ')}   (round and round, ${Math.round((chords[round].beat - chords[0].beat) / perBar * 10) / 10} bars)`, RIGHT - LEFT - 6), INK);
  else   chords.forEach((c, i) => {
    const x = toX(c.beat), row = roomy ? 0 : i % 2;
    if (x < free[row] || x > end - 6) return;
    s.box(x, chordTop + row * 17, 1, 17, SOFT);
    free[row] = s.text(x + 3, chordTop + 1 + row * 17, roomy ? c.symbol : short(c), INK) + 2;
  });
  const spread = tracks.map((t) => (t.drum || !t.notes.length ? 0 : Math.max(6, Math.max(...t.notes.map((n) => n.pitch)) - Math.min(...t.notes.map((n) => n.pitch)) + 2)));
  const drums = spread.filter((v) => !v).length, flat = Math.max(8, Math.min(18, room / Math.max(1, tracks.length))), least = Math.max(10, Math.min(34, (room - drums * flat) / Math.max(1, tracks.length - drums))), rest = Math.max(0, room - drums * flat - (tracks.length - drums) * least), sum = spread.reduce((a, b) => a + b, 0) || 1;
  let y = lanes, group = null;
  tracks.forEach((t, i) => {
    const h = spread[i] ? Math.min(least + rest * spread[i] / sum, 150) : flat, c = COLOURS[t.group] || COLOURS.fx;
    s.box(LEFT, y, RIGHT - LEFT, h, i % 2 ? PANEL : 0x182136);
    s.box(0, y, RIGHT, 1, group !== t.group ? SOFT : FAINT);
    group = t.group;
    s.box(0, y + 2, 4, h - 3, c);
    const size = h >= 15 ? 2 : 1;
    s.text(8, y + Math.min(4, (h - 7 * size) / 2 + 1), cut(t.name || t.id, LEFT - 12, size), c, size);
    t.at = { y, h, c, low: spread[i] ? Math.min(...t.notes.map((n) => n.pitch)) : 0, high: spread[i] ? Math.max(...t.notes.map((n) => n.pitch)) : 0 };
    if (spread[i] && h >= 34) s.text(8, y + 21, `${nameOf(t.at.low, piece.key?.flats)}-${nameOf(t.at.high, piece.key?.flats)}`, SOFT, h >= 38 ? 2 : 1);
    y += h;
  });
  const bottom = y;
  for (let b = 0; b <= Math.ceil(piece.beats / perBar); b++) {
    const x = toX(b * perBar);
    if (x > RIGHT) break;
    if (barWide >= 5 || b % 4 === 0) s.box(x, lanes, 1, bottom - lanes, b % 4 ? LINE : 0x5a6a8c, b % 4 ? 0.6 : 1);
    if (b % every === 0 && b * perBar < piece.beats) s.text(x + 2, top, `${b + 1}`, INK);
  }
  for (const sec of piece.sections || []) if (sec.beat) s.box(toX(sec.beat), round ? lanes : chordTop, 2, bottom - (round ? lanes : chordTop), INK, 0.75);
  for (const t of tracks) {
    const { y: from, h, c, low, high: most } = t.at, step = (h - 6) / Math.max(5, most - low + 1);
    for (const n of t.notes) {
      const x = toX(n.beat), loud = 0.35 + 0.65 * Math.max(0, Math.min(1, n.vel ?? 0.8));
      if (t.drum || !most) { const tall = Math.max(3, (h - 4) * loud); s.box(x, from + h - 2 - tall, Math.max(2, Math.min(4, barWide / 8)), tall, c); } // the taller the harder it is struck
      else { const w = Math.max(2, toX(n.beat + n.length) - x - 1), thick = Math.max(2, Math.min(7, step)); s.box(x, from + h - 3 - (n.pitch - low + 0.5) * step - thick / 2, w, thick, c, loud); }
    }
    delete t.at;
  }
  return bottom;
}

const TICKS = [[20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k'], [20000, '20k']];
function spectrum(s, heard, x, y, w, h) {
  const toX = (hz) => x + Math.log10(hz / 20) / 3 * w, toY = (v) => y + h * Math.max(0, Math.min(1, -(v + 5) / 60));
  s.text(x, y - 20, 'AVERAGE SPECTRUM', INK); s.text(x + 210, y - 20, '(dB)  green: usual in finished records', 0x63e6a0);
  s.box(x, y, w, h, PANEL);
  for (let i = 0; i < w; i++) { const hz = 20 * 10 ** (3 * i / w), v = guide(hz); s.box(x + i, toY(v + 6), 1, Math.max(1, toY(v - 6) - toY(v + 6)), 0x2f8f63, 0.45); }
  for (const v of [-10, -20, -30, -40, -50, -60]) { s.box(x, toY(v), w, 1, LINE); s.text(x - 40, toY(v) - 6, `${v}`, SOFT); }
  for (const [hz, name] of TICKS) { s.box(toX(hz), y, 1, h, LINE); s.text(Math.min(toX(hz) - wide(name) / 2, x + w - wide(name)), y + h + 5, name, SOFT); }
  let old = null;
  for (const p of heard.spectrum || []) { const at = [toX(p.hz), toY(p.db)]; if (old) s.line(old[0], old[1], at[0], at[1], 0xffffff, 3); old = at; }
}

function spectrogram(s, { channels, rate, long }, x, y, w, h) {
  const size = 4096, run = fft(size), win = hann(size), re = new Float64Array(size), im = new Float64Array(size), n = channels[0].length, rows = [];
  const edge = (j) => Math.min(size / 2, 20 * 10 ** (3 * Math.max(0, j) / h) / rate * size), columns = Math.floor(w / 2);
  let top = -200;
  for (let i = 0; i < columns; i++) {
    const from = Math.floor((i + 0.5) / columns * long * rate - size / 2), row = new Float32Array(h);
    for (let k = 0; k < size; k++) { const j = from + k; re[k] = j >= 0 && j < n ? (channels[0][j] + (channels[1] || channels[0])[j]) * 0.5 * win[k] : 0; im[k] = 0; }
    run(re, im);
    for (let j = 0; j < h; j++) {
      const a = Math.max(1, Math.floor(edge(j))), b = Math.max(a, Math.ceil(edge(j + 1)) - 1);
      let sum = 0;
      for (let k = a; k <= b; k++) sum += re[k] * re[k] + im[k] * im[k];
      row[j] = db(sum) + 1.5 * Math.log2(Math.max(1, 20 * 10 ** (3 * j / h) / 100)); // the highs are lifted a little, or they would be black in every song
      if (row[j] > top) top = row[j];
    }
    rows.push(row);
  }
  s.text(x, y - 20, 'SPECTROGRAM', INK); s.text(x + 146, y - 20, '(Hz over time)', SOFT);
  rows.forEach((row, i) => { for (let j = 0; j < h; j++) { const c = heat((row[j] - top + 62) / 62); s.dot(x + 2 * i, y + h - 1 - j, c); s.dot(x + 2 * i + 1, y + h - 1 - j, c); } });
  for (const [hz, name] of [[100, '100'], [1000, '1k'], [10000, '10k']]) { const at = y + h - Math.log10(hz / 20) / 3 * h; s.box(x - 5, at, 5, 1, SOFT); s.text(x - 8 - wide(name), at - 6, name, SOFT); }
  const step = [5, 10, 15, 30, 60, 120].find((v) => long / v <= 6) || 300;
  for (let t = 0; t < long; t += step) s.text(Math.min(x + w - 48, x + t / long * w), y + h + 5, clock(t), SOFT);
}

/** @param o { piece (may be missing: then only the sound is drawn), channels, rate, heard: from ./ears.js, path }  @returns the path */
function draw({ piece = null, channels, rate, heard = null, path }) {
  heard ||= hear(channels, rate);
  const s = new Sheet(WIDE, HIGH), long = Math.max(channels[0].length / rate, 0.1), perBeat = 60 / (piece?.tempo || 120), toX = (beat) => LEFT + beat * perBeat / long * (RIGHT - LEFT);
  const facts = piece ? [piece.genre, `${piece.tempo} BPM`, piece.key?.name, `${piece.bars} bars`, clock(long)] : [clock(long)];
  const at = s.text(6, 8, cut(piece?.title || 'Recording', 420, 3), INK, 3);
  s.text(at + 14, 14, cut(facts.filter(Boolean).join(', '), 700 - at, 2), SOFT);
  const figures = `${heard.lufs} LUFS  peak ${heard.truePeak} dBTP  range ${heard.lra}`;
  s.text(RIGHT - wide(figures), 14, figures, 0xffe066);
  const tall = piece?.tracks?.length ? 130 : 420;
  waveform(s, { piece, channels, rate, heard, toX, long }, 64, tall);
  if (piece?.tracks?.length) roll(s, { piece, toX }, 204, 434);
  else for (let t = 0, step = [1, 5, 10, 15, 30, 60].find((v) => long / v <= 14) || 120; t < long; t += step) s.text(LEFT + t / long * (RIGHT - LEFT), 64 + tall + 6, clock(t), SOFT);
  spectrum(s, heard, 48, 674, 640, 196);
  spectrogram(s, { channels, rate, long }, 756, 674, 432, 196);
  fs.writeFileSync(path, s.png());
  return path;
}

module.exports = { draw, guide };
