'use strict';
// Writes and draws on top of a page: a signature, an answer in a form, a number at the bottom, a stamp, or words that are only
// for finding. Places are given as they are seen, in points from the top left, however the page is turned in the file.
const { pdfLib, said } = require('./open');
const { frame } = require('./frame');
const { read, number, order, write, Text } = require('./content');
const { contentsOf, resourcesOf, N } = require('./walk');
const { typeface, common } = require('./typeface');

const COLORS = { black: [0, 0, 0], gray: [0.45, 0.45, 0.47], red: [0.78, 0.1, 0.1], blue: [0.08, 0.2, 0.62], green: [0.05, 0.45, 0.2] };

class Pen {
  constructor(doc) { Object.assign(this, { doc, sheets: new Map(), images: new Map(), faces: new Map() }); }

  sheet(page) {
    if (!this.sheets.has(page)) this.sheets.set(page, { f: frame(page), out: [], fonts: new Map(), pictures: new Map(), shades: new Map() });
    return this.sheets.get(page);
  }
  name(map, ref, start) {
    for (const [k, v] of map) if (v === ref) return k;
    const k = `${start}${(this.sign ??= require('crypto').randomBytes(3).toString('hex'))}${map.size}`;
    map.set(k, ref);
    return k;
  }
  /** All that will be written goes in first, so that a type which comes along needs to do so only once. */
  face(style, text) {
    const key = `${style.family || 'sans'}${style.bold ? 'b' : ''}${style.italic ? 'i' : ''}${common(text) ? '' : text}`;
    if (!this.faces.has(key)) this.faces.set(key, typeface(this.doc, style, text));
    return this.faces.get(key);
  }
  opacity(s, v) {
    if (v >= 1) return '';
    if (!s.shades.has(v)) s.shades.set(v, this.doc.context.register(this.doc.context.obj({ Type: 'ExtGState', ca: v, CA: v })));
    const map = new Map([...s.shades].map(([k, r]) => [`BobS${String(k).replace('.', '')}`, r]));
    s.states = map;
    return `/BobS${String(v).replace('.', '')} gs\n`;
  }

  /**
   * One line.
   * @param y of the foot of the letters  @param angle in degrees, against the clock  @param wide squeezes or stretches it to this breadth
   * @param hidden only for finding and copying
   */
  text(page, { text, x, y, size = 11, color = 'black', opacity = 1, angle = 0, family = 'sans', bold = false, italic = false, wide = 0, hidden = false, all = '' }) {
    const s = this.sheet(page), face = this.face({ family, bold, italic }, all || text), name = this.name(s.fonts, face.ref, 'BobF'), a = (angle * Math.PI) / 180, k = size / s.f.unit;
    const w = face.widthOf(text) * size, c = COLORS[color] || COLORS.black, u = 1 / s.f.unit;
    s.out.push(`q\n${this.opacity(s, opacity)}BT\n${hidden ? '3 Tr\n' : `${c.map(number).join(' ')} rg\n`}/${name} ${number(k)} Tf\n${wide && w > 0 ? `${number((wide / w) * 100)} Tz\n` : ''}${order('Tm', Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x * u, (s.f.h - y) * u)}${order('Tj', new Text(face.encode(text)))}ET\nQ\n`);
    return { width: wide || w };
  }
  widthOf(text, { size = 11, ...style } = {}) { return this.face(style, text).widthOf(text) * size; }

  /** @param png a picture with see-through paper  @param x, y, w, h where it is seen */
  async picture(page, png, { x, y, w, h, opacity = 1 }) {
    const s = this.sheet(page), key = Buffer.from(png).toString('base64');
    if (!this.images.has(key)) {
      const img = await (Buffer.from(png)[0] === 0xff ? this.doc.embedJpg(png) : this.doc.embedPng(png)).catch(() => { throw said('That picture is damaged, so I can’t put it in', 'picture'); });
      await img.embed();
      this.images.set(key, img.ref);
    }
    const name = this.name(s.pictures, this.images.get(key), 'BobP'), u = 1 / s.f.unit;
    s.out.push(`q\n${this.opacity(s, opacity)}${[w * u, 0, 0, h * u, x * u, (s.f.h - y - h) * u].map(number).join(' ')} cm\n/${name} Do\nQ\n`);
  }
  /** A frame, a line or a ground. */
  shape(page, { x, y, w, h, color = 'black', fill = false, line = 1, opacity = 1 }) {
    const s = this.sheet(page), u = 1 / s.f.unit, c = (Array.isArray(color) ? color : COLORS[color]).map(number).join(' ');
    s.out.push(`q\n${this.opacity(s, opacity)}${c} ${fill ? 'rg' : 'RG'}\n${number(line * u)} w\n${[x * u, (s.f.h - y - h) * u, w * u, h * u].map(number).join(' ')} re ${fill ? 'f' : 'S'}\nQ\n`);
  }
  /** Orders as they are, in points from the bottom left of what is seen. */
  raw(page, orders) { this.sheet(page).out.push(orders); }

  /** Puts all of it on the pages. What was there stays as it is, byte for byte. */
  finish() {
    const { PDFDict, PDFArray, PDFRef } = pdfLib(), { context } = this.doc;
    for (const [page, s] of this.sheets) {
      if (!s.out.length) continue;
      const { ops } = read(contentsOf(page).bytes);
      let depth = 0, inText = false;
      for (const { op } of ops) if (op === 'q') depth++; else if (op === 'Q') depth = Math.max(0, depth - 1); else if (op === 'BT') inText = true; else if (op === 'ET') inText = false;
      const old = page.node.get(N('Contents')), there = old instanceof PDFRef ? context.lookup(old) : old, list = there instanceof PDFArray ? there.asArray().slice() : old ? [old] : [];
      const box = s.f.upright(), k = s.f.unit, m = [box[0] * k, box[1] * k, box[2] * k, box[3] * k, box[4], box[5]];
      const top = `${inText ? 'ET\n' : ''}${'Q\n'.repeat(depth + 1)}q\n${m.map(number).join(' ')} cm\n${s.out.join('')}Q\n`;
      page.node.set(N('Contents'), context.obj([context.register(context.stream('q\n')), ...list, context.register(context.flateStream(top))]));
      const res = resourcesOf(page).clone(context);
      for (const [kind, map] of [['Font', s.fonts], ['XObject', s.pictures], ['ExtGState', s.states || new Map()]]) {
        if (!map.size) continue;
        const d = res.lookup(N(kind)), own = d instanceof PDFDict ? d.clone(context) : context.obj({});
        for (const [n, ref] of map) own.set(N(n), ref);
        res.set(N(kind), own);
      }
      page.node.set(N('Resources'), res);
    }
    this.sheets.clear();
  }
}

const DAY = (d, how = 'long') => d.toLocaleDateString('en-US', how === 'long' ? { year: 'numeric', month: 'long', day: 'numeric' } : { year: 'numeric', month: 'numeric', day: 'numeric' });

/**
 * Numbers at the edge of the pages.
 * @param at 'bottom center', 'top right' and so on  @param form 'n', 'page n' or 'n of m'  @param from the first number
 */
function numbers(doc, list, { at = 'bottom center', form = 'n', from = 1, size = 10 } = {}) {
  const pen = new Pen(doc), all = doc.getPages(), last = from + list.length - 1;
  list.forEach((n, i) => {
    const page = all[n - 1], { f } = pen.sheet(page), v = from + i, text = { n: `${v}`, 'page n': `Page ${v}`, 'n of m': `${v} of ${last}`, 'page n of m': `Page ${v} of ${last}` }[form] || `${v}`, w = pen.widthOf(text, { size });
    const edge = Math.max(24, f.w * 0.06), x = /left/.test(at) ? edge : /right/.test(at) ? f.w - edge - w : (f.w - w) / 2, y = /top/.test(at) ? Math.max(20, f.h * 0.035) + size * 0.7 : f.h - Math.max(14, f.h * 0.028);
    pen.text(page, { text, x, y, size, color: 'gray', all: 'Page of 0123456789' });
  });
  pen.finish();
}

/**
 * A word on the pages.
 * @param at 'across' from corner to corner, or a place like 'top right'; then it has a frame  @param date a second line
 */
function stamp(doc, list, { text, at = 'across', color = at === 'across' ? 'gray' : 'red', date = '' }) {
  const pen = new Pen(doc), all = doc.getPages();
  for (const n of list) {
    const page = all[n - 1], { f } = pen.sheet(page);
    if (at === 'across') {
      const lean = Math.atan2(f.h, f.w), size = Math.min(140, (Math.hypot(f.w, f.h) * 0.68) / pen.widthOf(text, { size: 1, bold: true })), half = pen.widthOf(text, { size, bold: true }) / 2, up = size * 0.36;
      pen.text(page, { text, x: f.w / 2 - half * Math.cos(lean) + up * Math.sin(lean), y: f.h / 2 + half * Math.sin(lean) + up * Math.cos(lean), size, bold: true, color, opacity: 0.2, angle: (lean * 180) / Math.PI });
      continue;
    }
    const size = Math.min(22, f.w / 22), small = size * 0.5, w = Math.max(pen.widthOf(text, { size, bold: true }), date ? pen.widthOf(date, { size: small }) : 0) + size * 1.2, h = size * 1.7 + (date ? small * 1.3 : 0), edge = Math.max(18, f.w * 0.05);
    const x = /left/.test(at) ? edge : /right/.test(at) ? f.w - edge - w : (f.w - w) / 2, y = /top/.test(at) ? edge : /bottom/.test(at) ? f.h - edge - h : (f.h - h) / 2;
    pen.shape(page, { x, y, w, h, color, line: size * 0.09, opacity: 0.85 });
    pen.text(page, { text, x: x + (w - pen.widthOf(text, { size, bold: true })) / 2, y: y + size * 1.2, size, bold: true, color, opacity: 0.85 });
    if (date) pen.text(page, { text: date, x: x + (w - pen.widthOf(date, { size: small })) / 2, y: y + h - small * 0.55, size: small, color, opacity: 0.85 });
  }
  pen.finish();
}

module.exports = { Pen, numbers, stamp, DAY, COLORS, write };
