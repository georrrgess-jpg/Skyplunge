'use strict';
// Blacks out: takes the letters, lines and points of pictures that lie in a place out of the file, and puts a black box there.
// Not a box over them. Everything that would still tell what stood there goes as well: notes, fields, names behind words, small
// preview pictures, the author, older versions. Where that cannot be done for sure, the page says so (`unsure`), and
// ./erase.js makes a picture of it.
const { pdfLib } = require('./open');
const { Walker, every, doubts, mul, invert, quad, bounds, N } = require('./walk');
const { order, number, Name, Text, write } = require('./content');
const { notes, takeOff, printed } = require('./notes');
const { wipe, about } = require('./dots');

const touch = (a, b, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
const within = (a, b, pad = 0) => a.x0 >= b.x0 - pad && a.x1 <= b.x1 + pad && a.y0 >= b.y0 - pad && a.y1 <= b.y1 + pad;
const inBox = ([x, y], r, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && y > r.y0 - pad && y < r.y1 + pad;

/** Whether enough of a letter lies in the place that it could still be read. Its neighbor, which only touches it, stays. */
function covered(q, r) {
  const b = bounds(q);
  if (!touch(b, r)) return false;
  if (within(b, r, 0.01)) return true;
  let n = 0;
  const rows = new Set();
  const on = (u, v) => [q[0][0] + (q[1][0] - q[0][0]) * u + (q[3][0] - q[0][0]) * v, q[0][1] + (q[1][1] - q[0][1]) * u + (q[3][1] - q[0][1]) * v];
  for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const v of [0.1, 0.3, 0.5, 0.7, 0.9]) if (inBox(on(u, v), r)) n++, rows.add(v);
  // Only its topmost or lowest edge is not enough: the box of a letter is taller than the letter.
  if (n >= 3 && (rows.size > 1 || rows.has(0.5))) return true;
  // A place that is smaller than the letter itself.
  const c = [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2], m = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[3][0] - q[0][0], q[3][1] - q[0][1], q[0][0], q[0][1]], back = invert(m);
  if (!back) return true;
  const u = back[0] * c[0] + back[2] * c[1] + back[4], v = back[1] * c[0] + back[3] * c[1] + back[5];
  return u > 0 && u < 1 && v > 0 && v < 1 && r.x1 - r.x0 < b.x1 - b.x0;
}

/** Two convex shapes that share some ground. */
function meet(p, q) {
  for (const [a, b] of [[p, q], [q, p]]) for (let i = 0; i < a.length; i++) {
    const [x0, y0] = a[i], [x1, y1] = a[(i + 1) % a.length], nx = y1 - y0, ny = x0 - x1;
    if (!nx && !ny) continue;
    const on = (list) => list.map(([x, y]) => x * nx + y * ny), s = on(a), t = on(b);
    if (Math.max(...s) <= Math.min(...t) + 1e-6 || Math.max(...t) <= Math.min(...s) + 1e-6) return false;
  }
  return true;
}
const corners = (r) => [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
/** Where a place on the page lies on a picture, in its points from the top left. */
function onPicture(ctm, r, w, h) {
  const back = invert(ctm);
  return back && corners(r).map(([x, y]) => [(back[0] * x + back[2] * y + back[4]) * w, (1 - (back[1] * x + back[3] * y + back[5])) * h]);
}

const MANY = 8; // corners; a box or a line has fewer, a letter or a scribble that was drawn has more
/** What about a drawn shape: 'gone' it lies in the place, 'unsure' a part of it does and it may be writing, or '' */
function shape(sub, places, pad) {
  const b = bounds(sub.points), many = sub.curves * 3 + sub.lines > MANY || sub.curves > 1;
  for (const r of places) {
    if (!touch(b, r, pad)) continue;
    if (within(b, r, 1)) return 'gone';
    if (!many) continue;
    for (let i = 0; i < sub.points.length; i++) {
      const p = sub.points[i], q = sub.points[i + 1];
      if (inBox(p, r, pad) || (q && meet([p, q, q], corners(r)))) return 'unsure';
    }
  }
  return '';
}

class Eraser {
  /** @param ask(name, args) the hidden page, for pictures that are packed as JPEG or fax */
  constructor(doc, ask) {
    Object.assign(this, { doc, ask, walker: new Walker(doc), made: new Set(), letters: 0, pictures: 0, shapes: 0 });
    this.count = 0;
    this.sign = `Bob${require('crypto').randomBytes(3).toString('hex')}`; // names that nothing in the file has yet, not even from the last time
  }
  next() { return `${this.sign}${++this.count}`; }
  name(resources, kind, ref) {
    const name = this.next();
    this.add(resources, kind, name, ref);
    return name;
  }
  add(resources, kind, name, ref) {
    const { PDFDict } = pdfLib();
    if (!(resources.lookup(N(kind)) instanceof PDFDict)) resources.set(N(kind), this.doc.context.obj({}));
    resources.lookup(N(kind)).set(N(name), ref);
  }

  /** Only what is really used, in a list of its own. What is not named here any more is not kept. */
  pruned(node) {
    const { PDFDict } = pdfLib(), { context } = this.doc, out = context.obj({}), from = node.resources;
    if (!(from instanceof PDFDict)) return out;
    const used = new Map(node.used);
    // A form without a list of its own takes from this one.
    const add = (n) => { for (const f of n.forms) if (f.inherits) { for (const [k, s] of f.node.used) used.set(k, new Set([...(used.get(k) || []), ...s])); add(f.node); } };
    add(node);
    for (const [kind, names] of used) {
      const d = from.lookup(N(kind));
      if (!(d instanceof PDFDict)) continue;
      const own = context.obj({});
      for (const n of names) if (d.has(N(n))) own.set(N(n), d.get(N(n)));
      if (own.keys().length) out.set(N(kind), own);
    }
    if (from.has(N('ColorSpace'))) for (const k of ['DefaultRGB', 'DefaultGray', 'DefaultCMYK']) { const v = from.lookup(N('ColorSpace')).get?.(N(k)); if (v) this.add(out, 'ColorSpace', k, v); }
    if (from.has(N('ProcSet'))) out.set(N('ProcSet'), from.get(N('ProcSet')));
    return out;
  }

  /**
   * One stream of orders, and all below it.
   * @returns { bytes, resources } or null when there is nothing in it that has to change
   */
  async node(node, places, why, { top = false } = {}) {
    const changed = new Map(), { PDFRawStream, PDFDict } = pdfLib(), { context } = this.doc;
    const fresh = []; // [kind, name, ref] of what is new in it
    // --- letters ---
    const gone = new Map();
    for (const g of node.glyphs) {
      if (!places.some((r) => covered(g.quad, r))) {
        if (!g.font.sure && places.some((r) => touch(bounds(g.quad), r, 40))) why.push('its letters are in a type that I can’t measure');
        continue;
      }
      if (!g.font.sure) why.push('its letters are in a type that I can’t measure');
      if (g.mode >= 4) why.push('letters are used to cut a picture');
      if (!gone.has(g.op)) gone.set(g.op, new Set());
      gone.get(g.op).add(g);
      this.letters++;
    }
    for (const [k, set] of gone) changed.set(k, this.show(node, k, set));
    // --- lines and shapes ---
    for (const p of node.paths) {
      const subs = p.subs.map((s) => shape(s, places, p.pad));
      if (subs.includes('unsure')) { why.push('something is drawn there that could be writing'); continue; }
      if (p.pattern && p.subs.some((s) => places.some((r) => touch(bounds(s.points), r))) && this.busy(p.pattern.stream)) { why.push('a pattern with writing or pictures lies there'); continue; }
      if (!subs.includes('gone')) continue;
      if (p.clip) { if (p.subs.some((s, i) => subs[i] === 'gone' && s.curves * 3 + s.lines > MANY)) why.push('a drawn shape cuts something out there'); continue; }
      const drop = p.subs.filter((_, i) => subs[i] === 'gone');
      this.shapes += drop.length;
      for (const s of drop) for (const k of s.ops) changed.set(k, '');
      if (drop.length === p.subs.length) changed.set(p.op, 'n');
    }
    for (const s of node.shades) if ((s.shading?.dict || s.shading)?.lookup?.(N('ShadingType'))?.asNumber?.() >= 4) why.push('a drawing of colors lies there that I can’t take apart');
    // --- pictures ---
    for (const im of node.images) {
      const hit = places.filter((r) => meet(im.quad, corners(r)));
      if (!hit.length) continue;
      try {
        const stream = im.inline ? this.lifted(node, im) : im.stream, a = about(stream.dict), polys = (s) => hit.map((r) => onPicture(im.ctm, r, about(s.dict).w, about(s.dict).h)).filter(Boolean);
        if (!invert(im.ctm)) continue;
        const now = await wipe(context, stream, polys(stream), this.ask);
        for (const [key, value] of [['SMask', 1], ['Mask', 0]]) {
          const m = stream.dict.lookup(N(key));
          if (m instanceof PDFRawStream) now.dict.set(N(key), context.register(await wipe(context, m, polys(m), this.ask, { value })));
        }
        const ref = context.register(now), name = this.next();
        this.made.add(ref.tag);
        fresh.push(['XObject', name, ref]);
        changed.set(im.op, `/${name} Do`);
        this.pictures++;
        if (a.mask && im.pattern) why.push('a picture is painted with a pattern');
      } catch (e) {
        why.push(/large/.test(e.message) ? 'a picture on it is too large' : 'a picture on it can’t be changed point by point');
      }
    }
    // --- what is put together from other parts ---
    for (const f of node.forms) {
      if (f.mask) {
        if ([...every(f.node, 'glyphs')].some((g) => places.some((r) => covered(g.quad, r))) || [...every(f.node, 'images')].some((x) => places.some((r) => meet(x.quad, corners(r)))) || [...every(f.node, 'paths')].some((p) => p.subs.some((s) => shape(s, places, p.pad)))) why.push('something is cut out with a mask there');
        continue;
      }
      const got = await this.node(f.node, places, why);
      if (!got) continue;
      const dict = f.stream.dict.clone(context);
      for (const k of ['Filter', 'DecodeParms', 'Metadata', 'PieceInfo', 'LastModified', 'StructParent', 'StructParents', 'OPI', 'Ref']) dict.delete(N(k));
      dict.set(N('Resources'), got.resources);
      const ref = context.register(PDFRawStream.of(dict, new Uint8Array(got.bytes))), name = this.next();
      fresh.push(['XObject', name, ref]);
      changed.set(f.op, `/${name} Do`);
    }
    // Words that stand behind what is shown, for those who can't see it.
    const marks = node.marks.filter((k) => !changed.has(k));
    if (changed.size || top) for (const k of node.loose) changed.set(k, ''); // one too many, which would take back what I put round it
    if (changed.size || top) for (const k of marks) changed.set(k, this.mark(node, k));
    if (!changed.size && !top) return null;
    const resources = this.pruned(node);
    // What was swapped is no longer in the list, unless it is still drawn somewhere else in here.
    const still = new Set(node.ops.flatMap(({ op, args }, k) => (op === 'Do' && !changed.has(k) && args[0] instanceof Name ? [args[0].name] : [])));
    for (const f of node.forms) if (f.inherits && !changed.has(f.op)) for (const n of f.node.used.get('XObject') || []) still.add(n);
    const xo = resources.lookup(N('XObject'));
    if (xo instanceof PDFDict) for (const key of xo.keys()) if (!still.has(key.decodeText())) xo.delete(key);
    for (const f of fresh) this.add(resources, ...f);
    // Order by order, so that remarks between them do not stay.
    const parts = [];
    node.ops.forEach((o, k) => { const s = changed.has(k) ? changed.get(k) : node.bytes.subarray(o.start, o.end); if (s.length) parts.push(Buffer.isBuffer(s) ? s : Buffer.from(s, 'latin1'), Buffer.from('\n')); });
    return { bytes: Buffer.concat(parts), resources };
  }

  /** A pattern that holds more than lines. */
  busy(stream) {
    try {
      const n = this.walker.stream(require('./filters').plain(stream), stream.dict.lookup(N('Resources')), [1, 0, 0, 1, 0, 0], null, 1);
      return n.ops.length > 80 || !every(n, 'glyphs').next().done || !every(n, 'images').next().done;
    } catch { return true; }
  }

  /** The same letters without some of them, and exactly as wide as before. */
  show(node, k, gone) {
    const { op, args } = node.ops[k], items = op === 'TJ' ? args.at(-1) : args.slice(-1), all = node.glyphs.filter((g) => g.op === k), out = [];
    let gap = 0;
    const num = (v) => { gap += v; }, close = () => { if (Math.abs(gap) > 1e-4) out.push(gap); gap = 0; };
    items.forEach((v, part) => {
      if (typeof v === 'number') return num(v);
      if (!(v instanceof Text)) return;
      let kept = [];
      const flush = () => { if (kept.length) close(), out.push(new Text(Buffer.concat(kept))); kept = []; };
      for (const g of all) {
        if (g.part !== part) continue;
        if (!gone.has(g)) { kept.push(v.bytes.subarray(g.at, g.at + g.len)); continue; }
        flush();
        if (g.size) num(-(((g.font.vertical ? g.up || -1 : g.width) * g.size + g.gap) * 1000) / g.size);
      }
      flush();
    });
    close();
    const before = op === "'" ? 'T* ' : op === '"' ? `${number(args[0] || 0)} Tw ${number(args[1] || 0)} Tc T* ` : '';
    return `${before}${order('TJ', out)}`;
  }

  mark(node, k) {
    const { op, args } = node.ops[k];
    if (op !== 'BDC') return node.bytes.subarray(node.ops[k].start, node.ops[k].end);
    const tag = write(args[0] ?? new Name('Span')), d = args[1];
    if (d instanceof Name || !d || typeof d !== 'object') return `${tag} BMC`;
    const { ActualText: _, Alt: __, E: ___, ...rest } = d;
    return `${tag} ${write(rest)} BDC`;
  }

  /** A picture that stood in the orders themselves, as one of its own. */
  lifted(node, { inline: { dict, data } }) {
    const { PDFRawStream, PDFDict, PDFName } = pdfLib(), { context } = this.doc, SHORT = { G: 'DeviceGray', RGB: 'DeviceRGB', CMYK: 'DeviceCMYK', I: 'Indexed' };
    const obj = (v, key) => {
      if (v instanceof Name) {
        if (key === 'ColorSpace') { const own = node.resources?.lookup?.(N('ColorSpace')), hit = own instanceof PDFDict && own.get(N(v.name)); if (hit) return hit; return PDFName.of(SHORT[v.name] || v.name); }
        return PDFName.of(v.name);
      }
      if (v instanceof Text) return pdfLib().PDFHexString.of(v.bytes.toString('hex'));
      if (Array.isArray(v)) { const a = context.obj([]); for (const x of v) a.push(obj(x, key)); return a; }
      if (v && typeof v === 'object') { const d = context.obj({}); for (const [k, x] of Object.entries(v)) d.set(N(k), obj(x)); return d; }
      return context.obj(v);
    };
    const d = context.obj({ Type: 'XObject', Subtype: 'Image' });
    for (const [k, v] of Object.entries(dict)) d.set(N(k), obj(v, k));
    return PDFRawStream.of(d, new Uint8Array(data));
  }

  /**
   * One page.
   * @param places [{ x0, y0, x1, y1 }] in the points of the page
   * @returns { unsure: [why] }; when there is a reason, the page has to become a picture
   */
  async page(page, places) {
    const { PDFRawStream } = pdfLib(), { context } = this.doc, why = [];
    const node = this.walker.page(page);
    why.push(...doubts(node));
    this.tidy(node);
    // Notes and fields that lie there are printed into the page first, and then treated like everything else.
    const hit = notes(page).filter((n) => !n.hidden && places.some((r) => touch(n.rect, r)) || n.hidden && places.some((r) => touch(n.rect, r)));
    const flat = hit.filter((n) => n.look && !n.hidden && !n.empty && n.kind !== 'Link');
    let got = await this.node(node, places, why, { top: true }), tail = '';
    if (flat.length) {
      // As if it were a part of the page already.
      for (const n of flat) {
        const below = this.walker.note(page, n);
        if (!below) { why.push('a note on it could not be read'); continue; }
        why.push(...doubts(below));
        const inner = await this.node(below, places, why);
        let ref = n.lookRef;
        if (inner) {
          const dict = n.look.dict.clone(context);
          for (const k of ['Filter', 'DecodeParms', 'Metadata', 'PieceInfo']) dict.delete(N(k));
          dict.set(N('Resources'), inner.resources);
          dict.set(N('Subtype'), N('Form'));
          ref = context.register(PDFRawStream.of(dict, new Uint8Array(inner.bytes)));
        } else if (!ref?.tag) ref = context.register(n.look);
        else n.look.dict.set(N('Subtype'), N('Form'));
        const name = this.name(got.resources, 'XObject', ref);
        tail += printed([n], () => name);
      }
    }
    if (hit.length) takeOff(this.doc, page, hit);
    if (why.length) return { unsure: [...new Set(why)] };
    const head = 'q\n', close = `${node.inText ? 'ET\n' : ''}${'Q\n'.repeat(Math.max(0, node.depth) + 1)}`;
    const black = places.map((r) => `${number(r.x0)} ${number(r.y0)} ${number(r.x1 - r.x0)} ${number(r.y1 - r.y0)} re\n`).join('');
    const bytes = Buffer.concat([Buffer.from(head), got.bytes, Buffer.from(`${close}${tail}q\n0 g\n${black}f\nQ\n`, 'latin1')]);
    page.node.set(N('Contents'), context.register(context.flateStream(new Uint8Array(bytes))));
    page.node.set(N('Resources'), got.resources);
    return { unsure: [] };
  }

  /** The same for the parts that pages are put together from. */
  tidy(node) {
    for (const f of node.forms) {
      if (!f.inherits && !f.node.doubts.length) f.stream.dict.set(N('Resources'), this.pruned(f.node));
      this.tidy(f.node);
    }
  }
  /** The pages where nothing was blacked out get a list of their own as well, or what was taken off elsewhere would still hang on them. */
  rest(page) {
    const node = this.walker.page(page);
    if (node.doubts.length) return false;
    page.node.set(N('Resources'), this.pruned(node));
    this.tidy(node);
    return true;
  }
}

module.exports = { Eraser, covered, touch, within, meet, corners, onPicture, shape };
