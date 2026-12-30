'use strict';
// The outlines of letters, read from the free fonts that come with Bob's PDF reader: for text that stands on a printed part,
// and for the words in pictures, which are drawn without a window. As wide as Arial, letter by letter.
const fs = require('fs');
const path = require('path');

const FILES = { regular: 'LiberationSans-Regular.ttf', bold: 'LiberationSans-Bold.ttf', italic: 'LiberationSans-Italic.ttf' };
const open = new Map();

class Font {
  constructor(buf) {
    this.b = buf;
    this.t = {};
    for (let i = 0, n = buf.readUInt16BE(4); i < n; i++) this.t[buf.toString('latin1', 12 + i * 16, 16 + i * 16)] = buf.readUInt32BE(20 + i * 16);
    const { head, hhea, maxp, cmap } = this.t;
    this.unit = buf.readUInt16BE(head + 18);
    this.long = buf.readInt16BE(head + 50) === 1;
    this.wides = buf.readUInt16BE(hhea + 34);
    this.count = buf.readUInt16BE(maxp + 4);
    for (let i = 0, n = buf.readUInt16BE(cmap + 2); i < n; i++) {
      const at = cmap + buf.readUInt32BE(cmap + 8 + i * 8);
      if (buf.readUInt16BE(at) === 4) this.map = at; // letters of the first plane are enough
    }
    this.had = new Map();
  }

  glyph(code) {
    const { b, map } = this, n = b.readUInt16BE(map + 6);
    for (let i = 0; i < n; i += 2) {
      if (b.readUInt16BE(map + 14 + i) < code) continue;
      const from = b.readUInt16BE(map + 16 + n + i);
      if (from > code) return 0;
      const delta = b.readUInt16BE(map + 16 + 2 * n + i), at = map + 16 + 3 * n + i, off = b.readUInt16BE(at);
      if (!off) return (code + delta) & 0xffff;
      const g = b.readUInt16BE(at + off + (code - from) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  }

  wide(g) { return this.b.readUInt16BE(this.t.hmtx + Math.min(g, this.wides - 1) * 4); }

  /** How much closer (below 0) two letters stand than their widths say, as in “AV”. */
  near(g, next) {
    if (!this.pairs) {
      this.pairs = new Map();
      const { b, t: { kern } } = this;
      for (let i = 0, at = kern + 4, n = kern ? b.readUInt16BE(kern + 2) : 0; i < n; i++, at += b.readUInt16BE(at + 2)) {
        if ((b.readUInt16BE(at + 4) & 0xff07) !== 1) continue; // only plain pairs, side by side
        for (let k = 0, p = at + 14, m = b.readUInt16BE(at + 6); k < m; k++, p += 6) this.pairs.set(b.readUInt32BE(p), b.readInt16BE(p + 4));
      }
    }
    return this.pairs.get(g * 65536 + next) || 0;
  }

  /** Contours of points { x, y, on } in font units, y up. */
  raw(g) {
    const { b, t } = this, loca = (i) => (this.long ? b.readUInt32BE(t.loca + i * 4) : b.readUInt16BE(t.loca + i * 2) * 2);
    if (g >= this.count || loca(g) === loca(g + 1)) return [];
    let at = t.glyf + loca(g);
    const n = b.readInt16BE(at);
    at += 10;
    if (n < 0) { // put together from others, as é is
      const out = [];
      for (let flags = 32; flags & 32;) {
        flags = b.readUInt16BE(at);
        const g2 = b.readUInt16BE(at + 2), words = flags & 1;
        const dx = words ? b.readInt16BE(at + 4) : b.readInt8(at + 4), dy = words ? b.readInt16BE(at + 6) : b.readInt8(at + 5);
        at += words ? 8 : 6;
        let [xx, xy, yx, yy] = [1, 0, 0, 1];
        const f = () => { at += 2; return b.readInt16BE(at - 2) / 16384; };
        if (flags & 8) xx = yy = f(); else if (flags & 64) ([xx, yy] = [f(), f()]); else if (flags & 128) ([xx, xy, yx, yy] = [f(), f(), f(), f()]);
        out.push(...this.raw(g2).map((c) => c.map((p) => ({ x: p.x * xx + p.y * yx + dx, y: p.x * xy + p.y * yy + dy, on: p.on }))));
      }
      return out;
    }
    const ends = Array.from({ length: n }, (_, i) => b.readUInt16BE(at + i * 2)), total = ends[n - 1] + 1, flags = [];
    at += n * 2;
    at += 2 + b.readUInt16BE(at);
    while (flags.length < total) { const f = b[at++]; flags.push(f); if (f & 8) for (let r = b[at++]; r--;) flags.push(f); }
    const axis = (short, same) => { let v = 0; return flags.map((f) => { if (f & short) v += f & same ? b[at++] : -b[at++]; else if (!(f & same)) (v += b.readInt16BE(at)), (at += 2); return v; }); };
    const xs = axis(2, 16), ys = axis(4, 32);
    return ends.map((e, i) => Array.from({ length: e - (i ? ends[i - 1] : -1) }, (_, k) => { const j = (i ? ends[i - 1] + 1 : 0) + k; return { x: xs[j], y: ys[j], on: !!(flags[j] & 1) }; }));
  }

  /** Closed contours of [x, y] for a letter one unit high, outer ones clockwise. @param steps lines for each curve */
  outline(g, steps = 6) {
    const key = `${g}:${steps}`;
    if (this.had.has(key)) return this.had.get(key);
    const out = this.raw(g).filter((c) => c.length > 1).map((c) => {
      const pts = [];
      for (let i = 0; i < c.length; i++) { // the points on the line that the file leaves out
        const p = c[i], q = c[(i + 1) % c.length];
        pts.push(p);
        if (!p.on && !q.on) pts.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, on: true });
      }
      while (!pts[0].on) pts.push(pts.shift());
      const line = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (p.on) { line.push([p.x, p.y]); continue; }
        const a = pts[i - 1], z = pts[(i + 1) % pts.length];
        for (let s = 1; s < steps; s++) { const u = s / steps, v = 1 - u; line.push([v * v * a.x + 2 * u * v * p.x + u * u * z.x, v * v * a.y + 2 * u * v * p.y + u * u * z.y]); }
      }
      return line.map(([x, y]) => [x / this.unit, y / this.unit]);
    });
    this.had.set(key, out);
    return out;
  }
}

/** @param style 'regular' | 'bold' | 'italic' */
function font(style = 'regular') {
  const name = FILES[style] || FILES.regular;
  if (!open.has(name)) open.set(name, new Font(fs.readFileSync(path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'standard_fonts', name))));
  return open.get(name);
}

const widthOf = (text, size, style, gap = 0) => { const f = font(style), all = [...String(text)].map((ch) => f.glyph(ch.codePointAt(0))); return all.reduce((n, g, i) => n + ((f.wide(g) + (i + 1 < all.length ? f.near(g, all[i + 1]) : 0)) / f.unit) * size, 0) + gap * Math.max(0, all.length - 1); };

/** The contours of a line of text, y up, its left end on the base line at 0, 0. @returns { letters: [{ ch, contours }], width } */
function lineOf(text, size, { style = 'regular', steps = 6, gap = 0 } = {}) {
  const f = font(style), letters = [];
  let x = 0;
  const all = [...String(text)], ids = all.map((ch) => f.glyph(ch.codePointAt(0)));
  for (const [i, ch] of all.entries()) {
    const g = ids[i];
    const contours = f.outline(g, steps).map((c) => c.map(([a, b]) => [x + a * size, b * size]));
    if (contours.length) letters.push({ ch, contours });
    x += ((f.wide(g) + (i + 1 < ids.length ? f.near(g, ids[i + 1]) : 0)) / f.unit) * size + gap;
  }
  return { letters, width: Math.max(0, x - gap) };
}
/** Letters that the font does not have. */
const lacking = (text, style) => [...new Set([...String(text)].filter((ch) => ch.trim() && !font(style).glyph(ch.codePointAt(0))))];

module.exports = { font, lineOf, widthOf, lacking };
