'use strict';
// Every place in a PDF where something stands: in its text, in headers, fields and notes, behind pictures, and in scans, whose
// words come from the reader of pictures. Two readers of the text are asked, mine and pdf.js, since each knows types that the other does not.
const { Walker, every, doubts, quad, bounds, at: point } = require('./walk');
const { frame } = require('./frame');
const { flows, boxes, textOf } = require('./lines');
const { notes, saysOf } = require('./notes');
const { places, repeats, KINDS } = require('./seek');

/** What letters there are on a page, those in notes and fields as well. */
function lettersOf(walker, page, { onlyPage = false } = {}) {
  const node = walker.page(page), list = [...every(node, 'glyphs')].map((g) => Object.assign(g, { where: g.mode === 3 ? 'behind' : 'text' })), pictures = [...every(node, 'images')], tops = notes(page);
  if (!onlyPage) for (const n of tops) {
    if (!n.look || n.empty) continue;
    const holder = { ops: [], resources: page.node.Resources(), forms: [], doubts: [] }, below = walker.form(holder, 0, n.look, { ctm: n.m, font: null, size: 0, tc: 0, tw: 0, tz: 1, tl: 0, rise: 0, mode: 0, wide: 1, pattern: null }, 1, {});
    if (!below) continue;
    for (const g of every(below, 'glyphs')) g.where = n.kind === 'Widget' ? 'field' : 'note', g.note = n, list.push(g);
    pictures.push(...every(below, 'images'));
  }
  return { node, list, pictures, tops, doubts: doubts(node) };
}

/** The words of a reader of pictures as letters, with the breadth of a word shared out among them. @param toPage from the picture to the page */
function scanned(words, toPage) {
  const out = [];
  words.forEach((w, line) => {
    const chars = [...w.text], heavy = chars.map((c) => (/[iljI.,:;'|!1]/.test(c) ? 0.55 : /[mwMW@]/.test(c) ? 1.4 : 1)), all = heavy.reduce((n, v) => n + v, 0);
    let x = w.x;
    chars.forEach((text, i) => {
      const wide = (w.w * heavy[i]) / all, c = [[x, w.y + w.h], [x + wide, w.y + w.h], [x + wide, w.y], [x, w.y]].map(toPage);
      const m = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[3][0] - c[0][0], c[3][1] - c[0][1], c[0][0], c[0][1]];
      out.push({ text, quad: c, m, order: line * 1000 + i, where: 'scan' });
      x += wide;
    });
  });
  return out;
}

/** pdf.js's view of the same page, one box for each run of letters. */
function foreign(items) {
  return items.flatMap((it, order) => {
    const [a, b, c, d, e, f] = it.transform, size = Math.hypot(a, b) || 1, tall = Math.hypot(c, d) || size, chars = [...(it.str || '')];
    if (!chars.length || !it.width) return [];
    const u = [a / size, b / size], v = [c / tall, d / tall], one = it.width / chars.length;
    return chars.map((text, i) => {
      const p = (s, t) => [e + u[0] * s + v[0] * t, f + u[1] * s + v[1] * t], quad = [p(one * i, -tall * 0.22), p(one * (i + 1), -tall * 0.22), p(one * (i + 1), tall * 0.85), p(one * i, tall * 0.85)];
      const o = p(one * i, 0);
      return { text, quad, m: [u[0] * tall, u[1] * tall, v[0] * tall, v[1] * tall, o[0], o[1]], order: order * 1000 + i, where: 'text', theirs: true };
    });
  });
}

const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const area = (r) => Math.max(0.01, (r.x1 - r.x0) * (r.y1 - r.y0));

/** One search in the letters of one page. */
function look(list, want) {
  const out = [];
  if (!list.length) return out;
  for (const f of flows(list)) for (const p of places(f.text, want)) {
    const own = [...new Set(f.map.slice(p.from, p.to).filter(Boolean))];
    if (own.length) out.push({ kind: p.kind, text: p.text, glyphs: own });
  }
  return out;
}

/**
 * @param want { kinds, texts } see ./seek.js
 * @param theirs (page number) => items of pdf.js, or null  @param seen (page number, frame) => words of a scan in points seen from the top left, or null
 * @returns { places: [{ id, page, kind, text, where, rects, seen }], pages: [{ w, h, scan, unread }] } `rects` in the file, `seen` as it is shown
 */
async function find(doc, want, { theirs = async () => null, seen = async () => null, report = () => {} } = {}) {
  const pages = doc.getPages(), walker = new Walker(doc), sheets = [];
  for (const [i, page] of pages.entries()) {
    report(i, pages.length);
    walker.budget = 3e6;
    const f = frame(page), { list, pictures, tops, doubts: d } = lettersOf(walker, page), items = await theirs(i + 1);
    const large = pictures.filter((x) => { const b = bounds(x.quad); return b.x1 - b.x0 > 60 && b.y1 - b.y0 > 14; }), share = large.reduce((n, x) => n + area(bounds(x.quad)), 0) / area({ x0: 0, y0: 0, x1: f.box.w, y1: f.box.h });
    const scan = large.length > 0, words = scan ? await seen(i + 1, f, share) : null;
    sheets.push({ i, f, list, other: items ? foreign(items) : [], words: words ? scanned(words, (p) => f.toPage(p)) : [], tops, scan, unread: scan && !words, mostly: share > 0.5, doubts: d });
  }
  const first = sheets.map((s) => [...look(s.list, want), ...look(s.other, want), ...look(s.words, want)]);
  const again = repeats(first.flat()), more = again.length ? { kinds: [], texts: again } : null;
  const out = [];
  for (const [k, s] of sheets.entries()) {
    const hits = more ? [...first[k], ...look(s.list, more), ...look(s.other, more), ...look(s.words, more)] : first[k], mine = [];
    // What a field or a note says without showing it.
    for (const n of s.tops) for (const text of saysOf(n.dict)) for (const w of [want, more].filter(Boolean)) for (const p of places(text, w)) hits.push({ kind: p.kind, text: p.text, note: n, glyphs: [] });
    for (const h of hits) {
      const rects = h.note ? [{ ...h.note.rect }] : boxes(h.glyphs), where = h.note ? (h.note.kind === 'Widget' ? 'field' : h.note.kind === 'Link' ? 'link' : 'note') : h.glyphs[0].where;
      const key = rects.map((r) => ({ r, a: area(r) }));
      if (!rects.every((r) => Object.values(r).every(Number.isFinite))) continue;
      // The same place found twice, by the other reader or in the other order, is one place.
      const twin = mine.find((m) => key.every(({ r, a }) => m.rects.some((q) => overlap(q, r) > a * 0.6)));
      if (twin) { if (!twin.texts.includes(h.text)) twin.texts.push(h.text); continue; }
      for (let i = mine.length - 1; i >= 0; i--) {
        const m = mine[i];
        if (m.where === where && m.rects.every((q) => key.some(({ r }) => overlap(q, r) > area(q) * 0.6))) { h.extra = [...(h.extra || []), ...m.texts]; mine.splice(i, 1); }
      }
      mine.push({ kind: h.kind, text: h.text, texts: [...new Set([h.text, ...(h.extra || [])])], where, rects });
    }
    for (const m of mine) out.push({ ...m, page: s.i + 1, seen: m.rects.map((r) => s.f.rectToView(r)) });
  }
  out.sort((a, b) => a.page - b.page || a.seen[0].y - b.seen[0].y || a.seen[0].x - b.seen[0].x);
  out.forEach((p, i) => (p.id = i + 1));
  return { places: out, pages: sheets.map((s) => ({ w: s.f.w, h: s.f.h, scan: s.scan, unread: s.unread, mostly: s.mostly })) };
}

module.exports = { find, lettersOf, scanned, foreign, look, textOf, KINDS, quad, point };
