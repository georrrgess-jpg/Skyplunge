'use strict';
// Goes over a page the way a printer does, and says where every letter, picture and line comes to lie: in the points of the page
// itself, before it is turned or cut. Forms inside forms are gone into as well. Nothing is changed here.
const { pdfLib } = require('./open');
const { read, Name, Text } = require('./content');
const { font } = require('./fonts');
const { plain } = require('./filters');

const N = (s) => pdfLib().PDFName.of(s);
const I = [1, 0, 0, 1, 0, 0];
/** First a, then b. */
const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const invert = (m) => {
  const d = m[0] * m[3] - m[1] * m[2];
  if (!d || !Number.isFinite(1 / d)) return null;
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
};
const quad = (m, x0, y0, x1, y1) => [at(m, x0, y0), at(m, x1, y0), at(m, x1, y1), at(m, x0, y1)];
function bounds(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  return { x0, y0, x1, y1 };
}

const bytesOf = plain;
/** The orders of a page, whose parts may be spread over several streams. */
function contentsOf(page) {
  const { PDFArray, PDFStream } = pdfLib(), c = page.node.lookup(N('Contents')), parts = [], from = [];
  let hurt = false;
  for (const s of c instanceof PDFArray ? Array.from({ length: c.size() }, (_, i) => c.lookup(i)) : [c]) {
    if (!(s instanceof PDFStream)) continue;
    from.push(s);
    try { parts.push(bytesOf(s), Buffer.from('\n')); } catch { hurt = true; }
  }
  return { bytes: Buffer.concat(parts), hurt, from };
}

/** The color as one number, red first. Only for showing it elsewhere, so what is rare may be a little off. */
function paintOf(a) {
  const v = a.filter((x) => typeof x === 'number').map((x) => Math.max(0, Math.min(1, x))), [r, g, b] = v.length === 1 ? [v[0], v[0], v[0]] : v.length === 3 ? v : v.length === 4 ? [0, 1, 2].map((i) => (1 - v[i]) * (1 - v[3])) : [0, 0, 0];
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

/** What a page may use, which it can also have from the group it is in. */
function resourcesOf(page) {
  const { PDFDict } = pdfLib();
  try {
    const r = page.doc.context.lookup(page.node.getInheritableAttribute(N('Resources')));
    if (r instanceof PDFDict) return r;
  } catch {}
  return page.doc.context.obj({});
}

class Walker {
  constructor(doc) {
    this.doc = doc;
    this.fonts = new Map();
    this.budget = 3e6;
    this.seen = new Set(); // the streams that were gone through
  }

  font(dict) {
    if (!this.fonts.has(dict)) {
      let f;
      try { f = font(dict); } catch { f = { base: '', kind: 'simple', sure: false, ascent: 0.8, descent: -0.2, decode: (b) => Array.from(b, (code, i) => ({ code, at: i, len: 1, width: 0.5, text: '', space: code === 32 })) }; }
      this.fonts.set(dict, Object.assign(f, { dict }));
    }
    return this.fonts.get(dict);
  }

  /** @returns a node: { bytes, ops, resources, glyphs, images, paths, forms, shades, doubts }, with everything below it in `forms[].node` */
  page(page) {
    const { bytes, hurt, from } = contentsOf(page), node = this.stream(bytes, resourcesOf(page), I, null, 0);
    if (hurt) node.doubts.push('a part of it could not be read');
    for (const f of from) this.seen.add(f);
    return node;
  }

  stream(bytes, resources, ctm, from, depth) {
    const { PDFDict, PDFStream, PDFRef, PDFArray, PDFNumber } = pdfLib();
    const { ops, hurt } = read(bytes), node = { bytes, ops, resources, ctm, glyphs: [], images: [], paths: [], forms: [], shades: [], marks: [], loose: [], used: new Map(), doubts: hurt ? ['some of its orders make no sense'] : [] };
    this.budget -= ops.length;
    if (this.budget < 0 || depth > 14) return node.doubts.push('there is too much on it'), node;
    const use = (kind, name) => {
      if (!node.used.has(kind)) node.used.set(kind, new Set());
      node.used.get(kind).add(name);
      const d = resources?.lookup?.(N(kind));
      return d instanceof PDFDict ? d.get(N(name)) : undefined;
    };
    const look = (v) => (v instanceof PDFRef ? this.doc.context.lookup(v) : v);
    let s = { ctm, font: null, fontName: '', size: 0, tc: 0, tw: 0, tz: 1, tl: 0, rise: 0, mode: 0, pattern: null, strokePattern: null, wide: 1, color: 0, ...(from && { color: from.color || 0, font: from.font, fontName: '', size: from.size, tc: from.tc, tw: from.tw, tz: from.tz, tl: from.tl, rise: from.rise, mode: from.mode, wide: from.wide, pattern: from.pattern }) };
    const stack = [], open = [];
    let tm = I, tlm = I, path = [], sub = null, clip = false, x = 0, y = 0, inText = false;
    const start = (k, px, py) => path.push((sub = { ops: [k], points: [at(s.ctm, px, py)], curves: 0, lines: 0, rect: false }));
    const go = (k, points, curve) => {
      if (!sub) start(k, ...points[0]);
      else sub.ops.push(k);
      for (const p of points) sub.points.push(at(s.ctm, ...p));
      curve ? sub.curves++ : sub.lines++;
      [x, y] = points.at(-1);
    };
    const paint = (k, fill, stroke) => {
      if (path.length) node.paths.push({ op: k, subs: path, fill, stroke, clip, color: s.color, pattern: (fill && s.pattern) || (stroke && s.strokePattern) || null, pad: stroke ? (s.wide * Math.sqrt(Math.abs(s.ctm[0] * s.ctm[3] - s.ctm[1] * s.ctm[2]))) / 2 : 0 });
      (path = []), (sub = null), (clip = false);
    };
    const show = (k, items) => {
      const f = s.font;
      if (!f) return items.some((v) => v instanceof Text && v.bytes.length) && node.doubts.push('some letters have no type');
      items.forEach((v, part) => {
        if (typeof v === 'number') {
          const d = (-v / 1000) * s.size;
          tm = f.vertical ? mul([1, 0, 0, 1, 0, d], tm) : mul([1, 0, 0, 1, d * s.tz, 0], tm);
        } else if (v instanceof Text) {
          for (const g of f.decode(v.bytes)) {
            const m = mul([s.size * s.tz, 0, 0, s.size, 0, s.rise], mul(tm, s.ctm)), gap = s.tc + (g.space ? s.tw : 0);
            const q = f.vertical ? quad(m, -0.5, Math.min(0, g.up), 0.5, 0) : quad(m, Math.min(0, g.width), f.descent, Math.max(0, g.width) || (g.space || /^[\s\p{M}]*$/u.test(g.text) ? 0.02 : 0.55), f.ascent); // one without a breadth of its own is still seen
            node.glyphs.push({ node, op: k, part, at: g.at, len: g.len, code: g.code, text: g.text, width: g.width, gap, quad: q, m, font: f, fontName: s.fontName, size: s.size, tz: s.tz, mode: s.mode, tm, tlm, order: this.count = (this.count || 0) + 1, pattern: s.pattern, color: s.color, actual: open.some((o) => o.actual) });
            tm = f.vertical ? mul([1, 0, 0, 1, 0, g.up * s.size + gap], tm) : mul([1, 0, 0, 1, (g.width * s.size + gap) * s.tz, 0], tm);
          }
        }
      });
    };
    for (const [k, { op, args: a, dict, data }] of ops.entries()) {
      const n = (i) => (typeof a[i] === 'number' ? a[i] : 0);
      switch (op) {
        case 'q': stack.push({ ...s }); break;
        case 'Q': if (stack.length) s = stack.pop(); else node.loose.push(k); break;
        case 'cm': s.ctm = mul([n(0), n(1), n(2), n(3), n(4), n(5)], s.ctm); break;
        case 'w': s.wide = n(0); break;
        case 'BT': tm = tlm = I; inText = true; break;
        case 'ET': inText = false; break;
        case 'Td': tm = tlm = mul([1, 0, 0, 1, n(0), n(1)], tlm); break;
        case 'TD': s.tl = -n(1); tm = tlm = mul([1, 0, 0, 1, n(0), n(1)], tlm); break;
        case 'Tm': tm = tlm = [n(0), n(1), n(2), n(3), n(4), n(5)]; break;
        case 'T*': tm = tlm = mul([1, 0, 0, 1, 0, -s.tl], tlm); break;
        case 'Tc': s.tc = n(0); break;
        case 'Tw': s.tw = n(0); break;
        case 'Tz': s.tz = n(0) / 100; break;
        case 'TL': s.tl = n(0); break;
        case 'Ts': s.rise = n(0); break;
        case 'Tr': s.mode = n(0); break;
        case 'Tf': {
          const d = a[0] instanceof Name ? look(use('Font', a[0].name)) : null;
          s.font = d instanceof PDFDict ? this.font(d) : null;
          s.fontName = a[0]?.name || '';
          s.size = n(1);
          break;
        }
        case 'Tj': show(k, a.slice(-1)); break;
        case 'TJ': show(k, Array.isArray(a.at(-1)) ? a.at(-1) : []); break;
        case "'": tm = tlm = mul([1, 0, 0, 1, 0, -s.tl], tlm); show(k, a.slice(-1)); break;
        case '"': (s.tw = n(0)), (s.tc = n(1)); tm = tlm = mul([1, 0, 0, 1, 0, -s.tl], tlm); show(k, a.slice(-1)); break;
        case 'm': [x, y] = [n(0), n(1)]; start(k, x, y); break;
        case 'l': go(k, [[n(0), n(1)]]); break;
        case 'c': go(k, [[n(0), n(1)], [n(2), n(3)], [n(4), n(5)]], true); break;
        case 'v': case 'y': go(k, [[n(0), n(1)], [n(2), n(3)]], true); break;
        case 'h': sub?.ops.push(k); break;
        case 're': {
          const [rx, ry, w, h] = [n(0), n(1), n(2), n(3)];
          path.push({ ops: [k], points: quad(s.ctm, rx, ry, rx + w, ry + h), curves: 0, lines: 4, rect: true });
          sub = null;
          [x, y] = [rx, ry];
          break;
        }
        case 'W': case 'W*': clip = true; break;
        case 'n': paint(k, false, false); break;
        case 'f': case 'F': case 'f*': paint(k, true, false); break;
        case 'S': case 's': paint(k, false, true); break;
        case 'B': case 'B*': case 'b': case 'b*': paint(k, true, true); break;
        case 'cs': case 'g': case 'rg': case 'k': s.pattern = null; s.color = op === 'cs' ? 0 : paintOf(a); if (op === 'cs' && a[0] instanceof Name) use('ColorSpace', a[0].name); break;
        case 'CS': case 'G': case 'RG': case 'K': s.strokePattern = null; if (op === 'CS' && a[0] instanceof Name) use('ColorSpace', a[0].name); break;
        case 'sc': case 'scn': case 'SC': case 'SCN': {
          const v = a.at(-1), p = v instanceof Name ? look(use('Pattern', v.name)) : null, own = p instanceof PDFStream ? { stream: p } : null; // only those that are drawn, not a run of colors
          op.startsWith('s') ? ((s.pattern = own), (s.color = paintOf(a))) : (s.strokePattern = own);
          break;
        }
        case 'sh': if (a[0] instanceof Name) node.shades.push({ op: k, shading: look(use('Shading', a[0].name)) }); break;
        case 'gs': {
          const g = a[0] instanceof Name ? look(use('ExtGState', a[0].name)) : null;
          if (!(g instanceof PDFDict)) break;
          const f = g.lookup(N('Font')), lw = g.lookup(N('LW')), mask = g.lookup(N('SMask'));
          if (f instanceof PDFArray && f.lookup(0) instanceof PDFDict) (s.font = this.font(f.lookup(0))), (s.size = f.lookup(1)?.asNumber?.() ?? s.size);
          if (lw instanceof PDFNumber) s.wide = lw.asNumber();
          const group = mask instanceof PDFDict && mask.lookup(N('G'));
          if (group instanceof PDFStream) this.form(node, k, group, s, depth, { mask: true });
          break;
        }
        case 'BMC': case 'BDC': {
          let d = a[1];
          if (d instanceof Name) {
            const v = look(use('Properties', d.name));
            d = v instanceof PDFDict ? { ActualText: v.get(N('ActualText')), Alt: v.get(N('Alt')), E: v.get(N('E')) } : null;
          }
          const actual = !!(d && (d.ActualText || d.Alt || d.E));
          open.push({ actual });
          if (actual) node.marks.push(k);
          break;
        }
        case 'EMC': open.pop(); break;
        case 'BI': node.images.push({ node, op: k, inline: { dict, data }, ctm: s.ctm, quad: quad(s.ctm, 0, 0, 1, 1) }); if (dict?.ColorSpace instanceof Name) use('ColorSpace', dict.ColorSpace.name); break;
        case 'Do': {
          if (!(a[0] instanceof Name)) break;
          const ref = use('XObject', a[0].name), o = look(ref);
          if (!(o instanceof PDFStream)) break;
          const kind = o.dict.lookup(N('Subtype'));
          if (kind === N('Image')) node.images.push({ node, op: k, name: a[0].name, ref, stream: o, ctm: s.ctm, quad: quad(s.ctm, 0, 0, 1, 1), pattern: s.pattern });
          else if (kind === N('Form') || o.dict.has(N('BBox'))) this.form(node, k, o, s, depth, { name: a[0].name, ref });
          break;
        }
        default:
      }
    }
    node.depth = stack.length;
    node.inText = inText;
    return node;
  }

  /** What a note or a field shows, as if it were a part of the page. @param n one of ./notes.js */
  note(page, n) {
    const holder = { ops: [], resources: resourcesOf(page), forms: [], doubts: [] };
    return this.form(holder, 0, n.look, { ctm: n.m, font: null, size: 0, tc: 0, tw: 0, tz: 1, tl: 0, rise: 0, mode: 0, wide: 1, pattern: null }, 1, { name: 'N' })?.ops ? holder.forms[0].node : null;
  }

  /**
   * The letters in a pattern that a shape is filled with, once for each time that it is laid down there.
   * @returns glyphs in the points of the page; at most as many as a few hundred tiles have
   */
  tiles(node) {
    const { PDFArray } = pdfLib(), out = [], num = (d, k) => Math.abs(d.lookup(N(k))?.asNumber?.() || 0);
    this.laid ||= new Map();
    let left = 400;
    for (const f of node.forms) if (f.node) out.push(...this.tiles(f.node));
    for (const p of node.paths) {
      const stream = p.pattern?.stream;
      if (!stream || left <= 0) continue;
      const own = stream.dict.lookup(N('Matrix')), m = mul(own instanceof PDFArray && own.size() === 6 ? Array.from({ length: 6 }, (_, i) => own.lookup(i)?.asNumber?.() ?? 0) : I, node.ctm), key = `${m}`;
      if (!this.laid.has(stream)) this.laid.set(stream, new Map());
      const had = this.laid.get(stream);
      if (!had.has(key)) { let got = []; try { got = [...every(this.stream(bytesOf(stream), stream.dict.lookup(N('Resources')) || node.resources, m, null, 8), 'glyphs', { mask: true })]; } catch {} had.set(key, got); }
      const glyphs = had.get(key), back = invert(m);
      if (!glyphs.length || !back) continue;
      const all = bounds(glyphs.flatMap((g) => g.quad)), here = bounds(p.subs.flatMap((s) => s.points)), sx = num(stream.dict, 'XStep') || 1e6, sy = num(stream.dict, 'YStep') || 1e6;
      const inside = (b) => bounds(quad(back, b.x0, b.y0, b.x1, b.y1)), a = inside(all), h = inside(here);
      for (let j = Math.floor((h.y0 - a.y1) / sy); j <= Math.ceil((h.y1 - a.y0) / sy) && left > 0; j++) for (let i = Math.floor((h.x0 - a.x1) / sx); i <= Math.ceil((h.x1 - a.x0) / sx) && left > 0; i++) {
        const [dx, dy] = [m[0] * i * sx + m[2] * j * sy, m[1] * i * sx + m[3] * j * sy], go = ([x, y]) => [x + dx, y + dy];
        const some = glyphs.map((g) => ({ ...g, quad: g.quad.map(go), m: [...g.m.slice(0, 4), g.m[4] + dx, g.m[5] + dy], order: (this.count = (this.count || 0) + 1), lay: undefined }));
        // One that is cut off at the edge can still be read well enough, so it counts as a whole.
        if (!some.some((g) => { const b = bounds(g.quad), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return x > here.x0 && x < here.x1 && y > here.y0 && y < here.y1; })) continue;
        left--;
        out.push(...some);
      }
    }
    return out;
  }

  form(node, op, stream, s, depth, more) {
    const { PDFArray } = pdfLib(), m = stream.dict.lookup(N('Matrix')), nums = m instanceof PDFArray && m.size() === 6 ? Array.from({ length: 6 }, (_, i) => m.lookup(i)?.asNumber?.() ?? 0) : I;
    let bytes;
    try { bytes = bytesOf(stream); } catch { return node.doubts.push('a part of it could not be read'); }
    this.seen.add(stream);
    const own = stream.dict.lookup(N('Resources')), below = this.stream(bytes, own || node.resources, mul(nums, s.ctm), s, depth + 1);
    node.forms.push({ op, stream, node: below, inherits: !own, ...more });
    return below;
  }
}

/** All of one kind on a page, wherever it stands. @param mask with what is only drawn to cut something out */
function* every(node, kind, { mask = false, path = [] } = {}) {
  for (const x of node[kind]) yield x;
  for (const f of node.forms) if (mask || !f.mask) yield* every(f.node, kind, { mask });
}
const doubts = (node) => [...node.doubts, ...node.forms.flatMap((f) => doubts(f.node))];

module.exports = { Walker, every, doubts, mul, at, invert, quad, bounds, contentsOf, resourcesOf, bytesOf, N, I };
