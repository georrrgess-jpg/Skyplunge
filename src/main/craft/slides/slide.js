'use strict';
// One slide while it is laid out: a list of things with a place, in points, that ./pptx.js writes for PowerPoint and ./page.js
// draws for the PDF and the pictures. Text gets the largest size that its box has room for, between two bounds.
//
//   { t: 'text', x, y, w, h, paras: [{ runs, b, color, k, before, bullet, level, align }], size, font, color, valign, ph, role }
//   { t: 'shape', kind: 'rect' | 'round' | 'oval' | …, fill, line, wide, … }   { t: 'path', d, box: [w, h] }   { t: 'line', x1, y1, x2, y2, head }
//   { t: 'chart' }   { t: 'table' }   { t: 'picture' }
const { lines, leading, width, flat } = require('./type');
const { palette, contrast } = require('./themes');
const { runs } = require('./source');
const { ICONS, find } = require('./icons');
const { ART, dice } = require('./art');

const cut = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const sum = (a) => a.reduce((n, x) => n + x, 0);

class Slide {
  /** @param o { W, H, theme, lang, ground, n, layout } */
  constructor(o) {
    Object.assign(this, o);
    this.all = [];
    this.grow ||= 1; // how much larger than usual the words may be, when there are few of them; see ./deck.js
    this.part = null; // which of the things beside each other is being drawn: they may come in one after another
    this.on(o.ground || 'bg');
  }

  on(ground) { this.ground = ground; this.c = palette(this.theme, ground); return this; }
  add(e) { if (this.part !== null && e.part === undefined) e.part = this.part; this.all.push(e); return e; }
  /** Words in one of the theme's colours; the name of a colour or the colour itself. */
  color(c) { return typeof c === 'string' ? this.c[c] || this.c.ink : c; }

  /** How large the words may be so that they stay in w by h. @returns { size, h, lines } */
  fit(paras, { w, h, max, min, font, b = false, lead = 1, step = 1, still = false }) {
    let got = null;
    if (this.grow > 1 && !still) max = Math.round(max >= 48 ? Math.min(max * this.grow, 130) : Math.min(max * this.grow, Math.max(max, 32)));
    for (let size = max; ; size -= step) {
      size = Math.max(size, min);
      got = { size, ...this.measure(paras, { w, size, font, b, lead }) };
      if (got.h <= h + 0.5 || size <= min) return { ...got, over: got.h > h + 0.5 };
    }
  }

  measure(paras, { w, size, font, b = false, lead = 1 }) {
    let h = 0, n = 0, wide = 0;
    paras.forEach((p, i) => {
      const own = size * (p.k || 1), face = p.font || font, got = lines(p.runs, (w - (p.indent || 0) * size) * (p.runs.length === 1 && p.runs[0].text.length < 4 ? 1 : 0.985), { font: face, size: own, bold: p.b ?? b });
      h += got.length * leading(face, own, lead) + (i ? (p.before || 0) * size : 0);
      n += got.length;
      wide = Math.max(wide, ...got.map((l) => l.w + (p.indent || 0) * size));
    });
    return { h, lines: n, wide };
  }

  para(text, look = {}) { return { runs: runs(String(text ?? ''), this.lang), ...look }; }

  /**
   * Text in a box. @param text a string, or paragraphs from para()
   * @param o { x, y, w, h, max, min, font: 'head' | 'body' | 'label', color, b, valign: 't' | 'm' | 'b', align, lead, ph, role, balance, snug: only as high as it is }
   */
  text(text, { x, y, w, h, max = 20, min = 14, size = 0, font = 'body', color = 'ink', b, valign = 't', align = 'l', lead = 1, ph = '', role = '', balance = false, snug = false, step = 1, caps = false, spacing = 0, pre = false }) {
    const paras = (Array.isArray(text) ? text : [this.para(text)]).map((p) => ({ ...p, color: p.color && this.color(p.color) }));
    const face = font === 'head' ? this.theme.head : font === 'label' ? this.theme.label || this.theme.body : font === 'body' ? this.theme.body : font, bold = b ?? (font === 'head' && this.theme.bold);
    const got = this.fit(paras, { w, h, max: size || max, min: size || min, font: face, b: bold, lead, step, still: !!size || role === 'title' || role === 'by' });
    let wide = w;
    if (balance && got.lines > 1 && paras.length === 1) { // lines of about the same length, no word that stands alone
      let lo = w * 0.45, hi = w;
      for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2, m = this.measure(paras, { w: mid, size: got.size, font: face, b: bold, lead }); if (m.lines > got.lines || m.wide > mid) lo = mid; else hi = mid; }
      wide = Math.min(w, hi * 1.025 + 2);
    }
    const high = snug ? Math.min(h, Math.ceil(got.h + 1)) : h, left = align === 'c' ? x + (w - wide) / 2 : align === 'r' ? x + w - wide : x;
    return this.add({ t: 'text', x: left, y: valign === 'b' && snug ? y + h - high : valign === 'm' && snug ? y + (h - high) / 2 : y, w: wide, h: high, paras, size: got.size, font, face, color: this.color(color), b: bold, valign, align, lead, ph, role, over: got.over, textH: got.h, lines: got.lines, caps, spacing, pre });
  }

  shape(kind, x, y, w, h, { fill = null, line = null, wide = 1, alt = '', role = '', r = 0 } = {}) {
    return this.add({ t: 'shape', kind, x, y, w, h, fill: fill && this.color(fill), line: line && this.color(line), wide, alt, role, r });
  }

  rect(x, y, w, h, fill, more = {}) { return this.shape(this.theme.corner && !more.sharp ? 'round' : 'rect', x, y, w, h, { fill, r: this.theme.corner, ...more }); }
  line(x1, y1, x2, y2, { color = 'line', wide = 1, head = false, dash = false, from = null, to = null, elbow = false } = {}) { return this.add({ t: 'line', x1, y1, x2, y2, color: this.color(color), wide, head, dash, from, to, elbow }); }
  path(d, x, y, w, h, { fill = null, line = null, wide = 1, box = [w, h], alt = '', role = '' } = {}) { return this.add({ t: 'path', d, x, y, w, h, box, fill: fill && this.color(fill), line: line && this.color(line), wide, alt, role }); }

  /** @returns whether there is a drawing for that word */
  icon(word, x, y, s, color = 'a1') {
    const name = find(word);
    if (!name) return false;
    this.path(ICONS[name], x, y, s, s, { line: color, wide: Math.max(1.25, s * 0.062), box: [24, 24], alt: `Icon: ${name}`, role: 'icon' });
    return true;
  }

  /** A drawing of plain shapes in that area. @param ground what it stands on, or '' for the slide itself */
  art(name, x, y, w, h, { ground = '', seed = '' } = {}) {
    const draw = ART[name] || ART[this.theme.art], c = ground ? palette(this.theme, ground) : this.c, many = c;
    if (ground) this.shape('rect', x, y, w, h, { fill: c.ground, role: 'art' });
    // On a dark ground only what stands out from it is taken.
    const back = c.ground.hex, seen = [c.a1, ...[2, 3, 4, 5].map((i) => many[`a${i}`]).filter((a) => a.hex !== c.a1.hex && contrast(a.hex, back) >= 1.7)];
    const colors = { a1: seen[0], a2: seen[1] || seen[0], a3: seen[2] || seen[0], a4: seen[3] || seen[1] || seen[0], ink: c.ink, light: contrast(c.panel.hex, back) > 1.1 && c.panel.alpha === 1 ? c.panel : { ...c.ink, alpha: 0.14 } };
    draw({ w, h }, (d, { fill = null, line = null, wide = 1 }) => this.add({ t: 'path', d, x, y, w, h, box: [w, h], fill, line, wide, alt: '', role: 'art' }), dice(`${seed}|${name || this.theme.art}`), colors);
  }

  /** The place for a photograph, or the user's own picture in it. */
  photo(what, x, y, w, h, { round = false } = {}) {
    const file = this.files?.(what);
    if (file?.abstract) return void this.art('', x, y, w, h, { ground: 'deep', seed: String(what) }); // nothing fits: then one in the theme’s own shapes
    if (file) {
      const e = this.add({ t: 'picture', x, y, w, h, round, ...file });
      if (file.credit && !round) { // whoever took it is named where it stands
        const size = 8, strip = 15, paras = [this.para(file.credit)], wide = Math.min(w, this.measure(paras, { w: 9999, size, font: this.theme.body }).wide + 14);
        this.shape('rect', x + w - wide, y + h - strip, wide, strip, { fill: { scheme: '', hex: '000000', alpha: 0.5 }, role: 'credit' });
        this.add({ t: 'text', x: x + w - wide + 6, y: y + h - strip, w: wide - 8, h: strip, paras: [{ runs: [{ text: cut(file.credit, Math.floor(w / 4.2)) }] }], size, font: 'body', face: this.theme.body, color: { scheme: '', hex: 'FFFFFF', alpha: 1 }, b: false, valign: 'm', align: 'l', lead: 1, role: 'credit', pre: true });
      }
      return e;
    }
    this.shape(round ? 'oval' : 'rect', x, y, w, h, { fill: 'panel', role: 'place' });
    const s = Math.min(34, h * 0.2, w * 0.2), text = flat(runs(what || 'your picture', this.lang)), size = 14, room = Math.min(w - 32, 300), got = this.measure([this.para(text)], { w: room, size, font: this.theme.body });
    const top = y + (h - s - 10 - got.h) / 2;
    this.icon('camera', x + (w - s) / 2, top, s, 'soft');
    if (w > 110) this.text(text, { x: x + (w - room) / 2, y: top + s + 10, w: room, h: got.h + 4, size, color: 'soft', align: 'c', role: 'place' });
    return this.add({ t: 'place', x, y, w, h, round, alt: text, what });
  }
}

module.exports = { Slide, sum, width };
