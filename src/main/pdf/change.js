'use strict';
// Puts another word, date or amount in the place of one that stands in a PDF, in the same type if its letters are in the file.
// Everything else stays where it was: the rest of the line moves only as far as it has to, a column of amounts stays
// even on the right, and what is too long is said instead of written over its neighbor.
const { pdfLib, said } = require('./open');
const { Walker, every, mul, invert, N } = require('./walk');
const { Name, Text, write, number, order } = require('./content');
const { places } = require('./seek');
const { flows, runs, boxes } = require('./lines');
const { typeface } = require('./typeface');
const { Eraser } = require('./blackout');
const { proof, sealed, REFUSED } = require('./fake');
const { frame } = require('./frame');

const LEAST = 0.88; // how narrow letters may become before it is seen
const bare = (f) => f.base.replace(/^[A-Z]{6}\+/, '').toLowerCase();

/** Which bytes write which letter in a type of this file, by what is really written with it. */
class Letters {
  constructor(tops) {
    this.by = new Map();
    for (const top of tops) for (const g of every(top, 'glyphs')) {
      if (!g.font.sure || g.font.guess || g.font.vertical || !g.text || g.width <= 0) continue;
      if (!this.by.has(g.font)) this.by.set(g.font, new Map());
      const m = this.by.get(g.font);
      if (!m.has(g.text)) m.set(g.text, { bytes: codeBytes(g), width: g.width, space: g.space });
    }
  }
  /** @returns [{ bytes, width }] for each letter, or null when one is not in there */
  write(font, text) {
    const m = this.by.get(font), out = [];
    for (const c of text) {
      let hit = m?.get(c);
      // A type that every reader has, or one that is in the file as a whole, has more than what was used.
      if (!hit && font.kind === 'simple' && font.letters && !/^[A-Z]{6}\+/.test(font.base)) { const code = font.letters.indexOf(c), width = code > 0 ? font.widthOf(code) : 0; if (width > 0 && !font.guess) hit = { bytes: Buffer.of(code), width }; }
      if (!hit && c === ' ') hit = { bytes: null, width: 0.27 };
      if (!hit) return null;
      out.push(hit);
    }
    return out;
  }
  /** The same type from another part of the file, as programs often put it in more than once. */
  twin(font, text) {
    for (const f of this.by.keys()) if (f !== font && f.encoded && bare(f) === bare(font)) { const w = this.write(f, text); if (w) return [f, w]; }
    return null;
  }
}
const codeBytes = (g) => { const b = Buffer.alloc(g.len); for (let i = 0, v = g.code; i < g.len; i++, v = Math.floor(v / 256)) b[g.len - 1 - i] = v & 255; return b; };

/** Every place of a text, as letters. @returns [{ page, text, glyphs, run }] */
function occurrences(tops, from) {
  const out = [];
  for (const [i, top] of tops.entries()) {
    const list = [...every(top, 'glyphs')].filter((g) => g.mode !== 3 && g.mode < 7), seen = new Set(), all = runs(list.filter((g) => g.text && Number.isFinite(g.quad[0][0])));
    for (const f of flows(list)) for (const p of places(f.text, { kinds: [], texts: [{ text: from }] })) {
      const glyphs = [...new Set(f.map.slice(p.from, p.to).filter(Boolean))];
      if (!glyphs.length || seen.has(glyphs[0])) continue;
      seen.add(glyphs[0]);
      out.push({ page: i + 1, text: p.text, glyphs, run: all.find((r) => r.glyphs.includes(glyphs[0])), runs: all });
    }
  }
  return out.sort((a, b) => a.page - b.page || b.glyphs[0].quad[0][1] - a.glyphs[0].quad[0][1] || a.glyphs[0].quad[0][0] - b.glyphs[0].quad[0][0]);
}

const along = (g) => { const l = Math.hypot(g.m[0], g.m[1]) || 1; return { u: [g.m[0] / l, g.m[1] / l], em: l }; };

/**
 * How a new word finds its room.
 * @param run.left, run.right how far the ends of a line have moved already, for another word that was changed in it
 * @returns { shift(glyph) => how far along the line, start, squeeze, tight: what it has taken from each gap }
 */
function room(hit, wide, page) {
  const ends = (r) => ({ from: r.from + (r.left || 0), to: r.to + (r.right || 0) }), now = ends(hit.run), right = hit.run.right || 0;
  const { glyphs, run } = hit, first = glyphs[0], last = glyphs.at(-1), from = Math.min(...glyphs.map((g) => g.lay.from)), to = Math.max(...glyphs.map((g) => g.lay.to)), old = to - from, size = first.lay.size, more = wide - old;
  const before = run.glyphs.filter((g) => g.lay.to <= from + size * 0.05 && !glyphs.includes(g)), after = run.glyphs.filter((g) => g.lay.from >= to - size * 0.05 && !glyphs.includes(g)), inked = after.filter((g) => g.text.trim());
  const others = hit.runs.filter((r) => r !== run && r.dir === run.dir), next = Math.min(...others.filter((r) => Math.abs(r.foot - run.foot) < size * 0.8 && r.from > to).map((r) => ends(r).from), page.right(run) + size * 0.2);
  const lineUp = (edge, tol = 0.8) => others.filter((r) => Math.abs(r[edge] - run[edge]) < tol).length, end = (inked.length ? Math.max(...inked.map((g) => g.lay.to)) : to) + right;
  const near = others.filter((r) => Math.abs(r.foot - run.foot) < size * 3);
  const back = (d) => ({ shift: (g) => (before.includes(g) ? -d : 0), start: -d });
  if (!inked.length) {
    const flush = lineUp('to') > lineUp('from') || (lineUp('to') > 0 && !lineUp('from') && /\d/.test(hit.text)), mid = (run.from + run.to) / 2, centered = !lineUp('from') && !flush && (near.some((r) => Math.abs((r.from + r.to) / 2 - mid) < 1) || (Math.abs(mid - page.middle(run)) < 2 && run.from > page.left(run) + size * 4));
    const left = Math.max(...others.filter((r) => Math.abs(r.foot - run.foot) < size * 0.8 && r.to < from).map((r) => ends(r).to), page.left(run));
    if (flush && now.from - more > left + size * 0.4) return { ...back(more), squeeze: 1 };
    if (centered && now.from - more / 2 > left && end + more / 2 < next) return { ...back(more / 2), squeeze: 1 };
    const free = next - size * 0.4 - to - right;
    if (more <= free) return { shift: () => 0, start: 0, squeeze: 1 };
    const k = (old + Math.max(0, free)) / wide;
    return k >= LEAST ? { shift: () => 0, start: 0, squeeze: k } : null;
  }
  // More of the line behind it. In a block that is even on both sides, the gaps between the words take it up.
  const block = near.filter((r) => Math.min(r.to, run.to) - Math.max(r.from, run.from) > size * 4), even = block.some((r) => Math.abs(r.to - end) < 1.2 && Math.abs(r.from - run.from) < size * 6), gaps = [];
  inked.forEach((g, i) => { const p = i ? inked[i - 1] : last; if (g.lay.from - p.lay.to > size * 0.12) gaps.push(g); });
  if (even && gaps.length && Math.abs(more / gaps.length + (run.tight || 0)) < size * (more > 0 ? 0.11 : 0.4)) {
    const each = more / gaps.length;
    return { shift: (g) => (after.includes(g) ? more - each * gaps.filter((x) => x.lay.from <= g.lay.from + 0.01).length : 0), start: 0, squeeze: 1, tight: each };
  }
  const free = Math.max(next - size * 0.4, ...block.map((r) => r.to)) - end;
  if (more <= Math.max(0, free)) return { shift: (g) => (after.includes(g) ? more : 0), start: 0, squeeze: 1 };
  const k = (old + Math.max(0, free)) / wide;
  return k >= LEAST ? { shift: (g) => (after.includes(g) ? wide * k - old : 0), start: 0, squeeze: k } : null;
}

class Changer extends Eraser {
  /** @param plan Map(glyph => { gone, moved: by how much, put: { bytes list } }) */
  again(node, plan) {
    const { PDFRawStream, PDFDict } = pdfLib(), { context } = this.doc, changed = new Map(), by = new Map(), fresh = [];
    for (const g of node.glyphs) if (plan.has(g)) by.set(g.op, [...(by.get(g.op) || []), g]);
    for (const [k, list] of by) {
      const all = node.glyphs.filter((g) => g.op === k), head = all[0];
      let s = this.show(node, k, new Set(list));
      const extra = [];
      // Letters that only move, in the same order and with the same bytes.
      let group = [];
      const flush = () => { if (group.length) extra.push(this.moved(node, group, plan)); group = []; };
      // In the order in which one reads them, for whoever copies the line or has it read aloud.
      for (const g of all) {
        const p = plan.get(g);
        if (p?.put) flush(), extra.push(this.put(g, p.put, fresh));
        if (p?.moved !== undefined && !p.gone) { if (group.length && Math.abs(plan.get(group.at(-1)).moved - p.moved) > 1e-3) flush(); group.push(g); } else flush();
      }
      flush();
      if (extra.length) {
        // Where the next letters would have gone on from, so that what follows does not notice.
        const end = this.endOf(all), tz = head.tz || 1, dx = invert(head.tlm) && mul(end, invert(head.tlm))[4];
        s = `${s}${extra.join('')}${this.type(node, head, fresh)}${order('Tm', ...head.tlm)}${Math.abs(dx) > 1e-6 && head.size ? order('TJ', [(-dx * 1000) / (head.size * tz)]) : ''}`;
      }
      changed.set(k, s.trim());
    }
    for (const f of node.forms) {
      const got = this.again(f.node, plan);
      if (!got) continue;
      const dict = f.stream.dict.clone(context);
      for (const k of ['Filter', 'DecodeParms']) dict.delete(N(k));
      dict.set(N('Resources'), got.resources);
      const ref = context.register(PDFRawStream.of(dict, new Uint8Array(got.bytes))), name = this.next();
      fresh.push(['XObject', name, ref]);
      changed.set(f.op, `/${name} Do`);
    }
    if (!changed.size) return null;
    for (const k of node.marks) if (!changed.has(k)) changed.set(k, this.mark(node, k));
    const resources = node.resources instanceof PDFDict ? node.resources.clone(context) : context.obj({});
    for (const kind of new Set(fresh.map((f) => f[0]))) { const d = resources.lookup(N(kind)); resources.set(N(kind), d instanceof PDFDict ? d.clone(context) : context.obj({})); }
    for (const f of fresh) this.add(resources, ...f);
    return { bytes: require('./content').compose(node.bytes, node.ops, changed), resources };
  }
  /** The old words don't stay behind the new ones, for those who can't see them. */
  mark(node, k) {
    const { op, args } = node.ops[k];
    if (op !== 'BDC') return node.bytes.subarray(node.ops[k].start, node.ops[k].end).toString('latin1');
    const tag = write(args[0] ?? new Name('Span')), d = args[1];
    if (d instanceof Name || !d || typeof d !== 'object') return `${tag} BMC`;
    const { ActualText: _, Alt: __, E: ___, ...rest } = d;
    return `${tag} ${write(rest)} BDC`;
  }
  endOf(all) { const g = all.at(-1), step = (g.width * g.size + g.gap) * g.tz; return mul([1, 0, 0, 1, step, 0], g.tm); }
  /** Back to the type and the gaps that were set. */
  type(node, g, fresh) {
    if (!g.fontName) { const name = this.next(); fresh.push(['Font', name, this.refOf(g.font.dict)]); return `/${name} ${number(g.size)} Tf ${number(g.tz * 100)} Tz\n`; }
    return `${write(new Name(g.fontName))} ${number(g.size)} Tf ${number(g.tz * 100)} Tz\n`;
  }
  refOf(dict) { return this.doc.context.getObjectRef(dict) || this.doc.context.register(dict); }
  by(g, far) { const { em } = along(g), dx = (far / em) * g.size * g.tz; return mul([1, 0, 0, 1, dx, 0], g.tm); }
  moved(node, group, plan) {
    const g = group[0], items = [], start = invert(g.tm);
    let x = 0;
    for (const v of group) {
      const at_ = mul(v.tm, start)[4], d = at_ - x;
      if (Math.abs(d) > 1e-3 && v.size) items.push((-d * 1000) / (v.size * v.tz));
      const from = node.ops[v.op].args.at(-1), bytes = (from instanceof Text ? from : from[v.part]).bytes.subarray(v.at, v.at + v.len);
      if (items.at(-1) instanceof Text) items.push(new Text(Buffer.concat([items.pop().bytes, bytes])));
      else items.push(new Text(bytes));
      x = at_ + (v.width * v.size + v.gap) * v.tz;
    }
    return `${order('Tm', ...this.by(g, plan.get(g).moved))}${order('TJ', items)}`;
  }
  put(g, { letters, ref, start, squeeze }, fresh) {
    const name = this.next(), items = [];
    fresh.push(['Font', name, ref]);
    let run = [];
    const flush = () => { if (run.length) items.push(new Text(Buffer.concat(run))); run = []; };
    for (const l of letters) { if (l.bytes) run.push(l.bytes); else flush(), items.push(-l.width * 1000); }
    flush();
    return `/${name} ${number(g.size)} Tf ${number(g.tz * squeeze * 100)} Tz\n${order('Tm', ...this.by(g, start))}${order('TJ', items)}`;
  }
}

/** What an edge of a page is, along the direction in which a line runs. */
function edges(page) {
  const f = frame(page), { x, y, w, h } = f.box, c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], on = (r) => { const a = (r.dir * Math.PI) / 180; return c.map(([p, q]) => p * Math.cos(a) + q * Math.sin(a)); };
  return { left: (r) => Math.min(...on(r)) + 14, right: (r) => Math.max(...on(r)) - 14, middle: (r) => (Math.min(...on(r)) + Math.max(...on(r))) / 2 };
}

/** Why nothing may be changed in it, or ''. */
function barred(doc, walker = new Walker(doc), file = '') {
  if (sealed(doc)) return 'It has a digital signature. Any change would break it, so I leave it as it is.';
  const pages = doc.getPages().slice(0, 12), texts = pages.map((p) => [...every(walker.page(p), 'glyphs')]);
  const first = texts[0] || [], lines = runs(first.filter((g) => g.text && Number.isFinite(g.quad[0][0]))), usual = lines.map((l) => l.size).sort((a, b) => a - b)[lines.length >> 1] || 10;
  const big = lines.filter((l) => l.size > usual * 1.25).map((l) => flows(l.glyphs)[0]?.text || ''), text = texts.map((g) => (g.length ? flows(g).at(-2).text : '')).join('\n');
  const p = proof(text, { big, file });
  return p ? REFUSED(p.name) : '';
}

/**
 * @param from, to what stands there and what shall  @param only which of the places, by their order, or null for all of them
 * @returns { places: [{ page, seen, same, type }], none } after the document was changed
 */
async function change(doc, { from, to, only = null, file = '' }) {
  to = to.normalize('NFC').trim();
  from = from.trim();
  if (!from) throw said('Tell me which words I should change', 'empty');
  if (!to) throw said('Tell me what should stand there instead. To take something out, use Black out', 'empty');
  const pages = doc.getPages(), changer = new Changer(doc), { walker } = changer, no = barred(doc, walker, file);
  if (no) throw said(no, 'proof');
  walker.budget = 6e6;
  const tops = pages.map((p) => walker.page(p)), hits = occurrences(tops, from), take = hits.filter((_, i) => !only || only.includes(i)), letters = new Letters(tops), out = [];
  if (!take.length) throw said(`I can’t find “${from}” in it. If it is a scan, its words are a picture`, 'none');
  // One page at a time: each is read once and written once.
  for (const nr of [...new Set(take.map((h) => h.page))]) {
    const page = pages[nr - 1], f = frame(page), plan = new Map(), moved = new Map(), edge = edges(page);
    for (const h of take.filter((x) => x.page === nr)) {
      const g = h.glyphs[0], style = { bold: /bold|black|heavy|demi/i.test(g.font.base) || !!(g.font.flags & 0x40000), italic: /italic|oblique/i.test(g.font.base) || !!(g.font.flags & 64) };
      if (h.glyphs.some((x) => x.lay.dir !== g.lay.dir || Math.abs(x.lay.foot - g.lay.foot) > g.lay.size * 0.4)) throw said(`“${h.text}” goes over two lines on page ${nr}. Change it line by line`, 'lines');
      let same = true, type = bare(g.font), got = letters.write(g.font, to), ref = got && changer.refOf(g.font.dict);
      if (!got) { const t = letters.twin(g.font, to); if (t) (got = t[1]), (ref = changer.refOf(t[0].dict)); }
      if (!got) {
        const near = require('./fonts').standard(g.font.base, g.font.flags), face = typeface(doc, { family: /Times/.test(near) ? 'serif' : /Courier/.test(near) ? 'mono' : 'sans', ...style }, to);
        same = /^(?:arial|helvetica|times|courier)/i.test(bare(g.font)) && bare(g.font).replace(/arial/, 'helvetica').slice(0, 5) === face.name.toLowerCase().slice(0, 5);
        (type = face.name.replace(/^[A-Z]{6}\+/, '')), (ref = face.ref), (got = [...to].map((c) => ({ bytes: face.encode(c), width: face.widthOf(c) })));
      }
      const { em } = along(g), wide = got.reduce((n, l) => n + l.width, 0) * em, fit = room(h, wide, edge);
      if (!fit) throw said(`“${to}” is too long for the room that “${h.text}” has on page ${nr}`, 'long');
      for (const x of h.glyphs) plan.set(x, { gone: true });
      // What lies between them, as the gap between two words. Another word that was changed on this line may have moved it already.
      plan.set(g, { gone: true, put: { letters: got, ref, start: fit.start + (moved.get(g) || 0), squeeze: fit.squeeze } });
      for (const x of h.run.glyphs) {
        const d = h.glyphs.includes(x) ? 0 : fit.shift(x);
        if (!d) continue;
        moved.set(x, (moved.get(x) || 0) + d);
        if (plan.get(x)?.put) plan.get(x).put.start += d;
        else if (!plan.get(x)?.gone) plan.set(x, { moved: moved.get(x) });
      }
      const last = h.run.glyphs.filter((x) => x.text.trim()).at(-1), old = Math.max(...h.glyphs.map((x) => x.lay.to)) - Math.min(...h.glyphs.map((x) => x.lay.from));
      h.run.left = Math.min(h.run.left || 0, (h.run.left || 0) + (h.glyphs.includes(h.run.glyphs[0]) ? fit.start : fit.shift(h.run.glyphs[0])));
      h.run.right = (h.run.right || 0) + (h.glyphs.includes(last) ? fit.start + wide * fit.squeeze - old : fit.shift(last));
      h.run.tight = (h.run.tight || 0) + (fit.tight || 0);
      const [b] = boxes(h.glyphs), r = f.rectToView(b);
      out.push({ page: nr, was: h.text, seen: { ...r, w: Math.max(r.w, wide) }, same, type });
    }
    const got = changer.again(tops[nr - 1], plan);
    if (!got) throw said(`I could not change it on page ${nr}`);
    page.node.set(N('Contents'), doc.context.register(doc.context.flateStream(new Uint8Array(got.bytes))));
    page.node.set(N('Resources'), got.resources);
  }
  return { places: out };
}

module.exports = { change, occurrences, barred, Letters, edges };
