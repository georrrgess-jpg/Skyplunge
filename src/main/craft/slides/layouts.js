'use strict';
// How each kind of slide is composed. All share one grid (margins of 56 points, a title that always stands in the same place, a
// content area that begins at the same height, a little lower below a title of two lines), so that nothing jumps when the slides
// change.
const { number, runs, plain } = require('./source');
const { find } = require('./icons');
const { mix } = require('./themes');
const { width } = require('./type');
const { flow } = require('./flow');

const M = 56, TOP = 44, BODY = 142;
const has = (x) => !!(x && String(x).trim());
const clean = (list) => list.filter((x) => has(x.parts?.[0] ?? x));

/** The largest size at which all of these fit, so that things beside each other look the same. */
const common = (s, list, look) => Math.min(list.length ? Infinity : look.max, ...list.map(({ paras, w, h }) => s.fit(paras, { w, h, ...look }).size));

/** Title, small line above it, where it comes from; and what remains for the content. */
function frame(s, d, { w = s.W - 2 * M, x = M, wide = 0.9 } = {}) {
  let y = TOP, low = 0;
  if (has(d.kicker)) { s.text(d.kicker, { x, y: 30, w, h: 18, size: 13, font: 'label', color: 'a1', b: true, role: 'small' }); y = TOP + 6; }
  if (has(d.title)) low = s.text(d.title, { x, y, w: w * (w > 700 ? wide : 1), h: BODY - 16 - y, max: s.theme.title, min: 22, font: 'head', ph: 'title', role: 'title', balance: true }).lines > 1 ? 16 : 0;
  const bottom = s.H - (has(d.source) ? 78 : 56);
  if (has(d.source)) s.text(d.source, { x, y: s.H - 62, w, h: 16, max: 12, min: 10, color: 'soft', valign: 'b', role: 'source' });
  return { x, y: BODY + low, w, h: bottom - BODY - low };
}

/** The user's picture or a place for it, otherwise a drawing, to the edge of the slide. @returns whether there is one */
function side(s, d, x, y, w, h, { always = false } = {}) {
  if (has(d.picture)) s.photo(d.picture, x, y, w, h);
  else if (has(d.art) || always) s.art(d.art, x, y, w, h, { ground: 'deep', seed: d.title });
  else return false;
  return true;
}

/** Items as one text, with real bullets, or with a strong line and a quieter one under it. */
function listed(s, items, { bullets = true, detail = 'soft' } = {}) {
  const two = items.some((i) => has(i.parts[1])), out = [];
  items.forEach((it) => {
    const [lead, ...rest] = it.parts, more = rest.filter(has).join('. ');
    out.push(two ? s.para(lead, { b: true, before: 0.85 }) : s.para(lead, { bullet: bullets ? '•' : '', indent: bullets ? 0.95 : 0, before: items.length < 5 ? 0.8 : 0.55 }));
    if (more) out.push(s.para(more, { color: detail, k: 0.92, before: 0.12 }));
    for (const u of it.under) out.push(s.para(u.parts.filter(has).join(': '), { bullet: '–', indent: two ? 0.95 : 1.9, level: two ? 1 : 2, k: 0.9, color: detail, before: 0.25 }));
  });
  return out;
}

/**
 * A real table. @param rows of cells { text, b, color, k, align, font, fill }  @param cols shares of the width
 * @param o hair: lines between rows, head: whether the first row is one, mark: row that is lifted out
 */
function grid(s, rows, { x, y, w, h, cols, max = 20, min = 12, pad = 0.42, hair = true, head = false, mark = -1, inner = 14, flush = true, stretch = 1.6, even = false, role = '' }) {
  const all = cols.reduce((a, b) => a + b, 0), widths = cols.map((c) => (c / all) * w), n = cols.length;
  const cellsOf = rows.map((r) => r.map((c) => ({ ...c, paras: [s.para(c.text, { b: c.b, k: c.k, color: c.color && s.color(c.color), font: c.font })] })));
  const left = (i) => (flush && !i ? 0 : inner), right = (i) => (flush && i === n - 1 ? 0 : inner);
  if (s.grow > 1) { max = Math.round(Math.min(max * s.grow, Math.max(max, 32))); stretch *= s.grow; }
  const at = (size) => cellsOf.map((r) => Math.max(...r.map((c, i) => s.measure(c.paras, { w: widths[i] - left(i) - right(i), size, font: s.theme.body, b: false }).h)) + 2 * pad * size);
  let size = max, highs = at(size);
  while (highs.reduce((a, b) => a + b, 0) > h && size > min) highs = at((size -= 0.5));
  const used = highs.reduce((a, b) => a + b, 0), spare = Math.max(0, Math.min((h - used) / rows.length, size * stretch));
  highs = even && Math.max(...highs) * rows.length <= h ? highs.map(() => h / rows.length) : highs.map((v, i) => v + (head && !i ? spare * 0.25 : spare));
  const alt = `${rows.length} rows: ${rows.map((r) => r.slice(0, 2).map((c) => plain(c.text)).filter(has).join(' ')).join('; ')}`;
  return s.add({ t: 'table', alt, x, y, w, h: highs.reduce((a, b) => a + b, 0), widths, size, head, hair, mark, role, over: used > h + 1, line: solid(s.c.line, s.c.ground), strong: s.c.ink, markFill: s.c.panel, color: s.c.ink, face: s.theme.body,
    rows: cellsOf.map((r, i) => ({ h: highs[i], cells: r.map((c, k) => ({ ...c, l: left(k), r: right(k), valign: head && !i ? 'b' : c.valign || 'm' })) })) });
}

/** The lines of a table without transparency, which some programs leave out there. */
const solid = (c, back) => ({ scheme: '', hex: mix(back.hex, c.hex, c.alpha), alpha: 1 });

/** What is short stands a little lower than the grid begins, near the middle as the eye sees it, and not under the title. */
const SETTLE = new Set(['points', 'columns', 'compare', 'figures', 'steps', 'timeline', 'plan', 'team', 'table', 'formula', 'quiz', 'tree']);
function settle(s, d) {
  if (!SETTLE.has(s.layout)) return;
  const mine = s.all.filter((e) => e.y === undefined || (!['title', 'small', 'source', 'art', 'place'].includes(e.role) && e.t !== 'place' && e.t !== 'picture' && !(e.role === 'icon' && s.all.some((p) => p.t === 'place' && e.x > p.x && s.layout !== 'team'))));
  const low = Math.max(...mine.map((e) => (e.t === 'line' ? Math.max(e.y1, e.y2) : e.t === 'text' && e.valign === 't' ? e.y + Math.min(e.h, e.textH) : e.y + e.h))), room = s.H - (has(d.source) ? 78 : 56) - low, title = s.all.find((e) => e.role === 'title');
  const by = Math.round(Math.min((s.layout === 'points' ? 26 : 48) + (s.H - 540) * 0.3, Math.max(0, room - 24) * (title?.lines > 1 ? 0.4 : 0.34)));
  if (by < 6) return;
  for (const e of mine) { if (e.t === 'line') { e.y1 += by; e.y2 += by; } else e.y += by; if (e.t === 'text' && e.y + e.h > s.H - 40) e.h = s.H - 40 - e.y; }
}

const LAYOUTS = {
  cover(s, d) {
    const kind = has(d.picture) ? 'split' : s.theme.cover, meta = [d.by, d.date].filter(has), { W, H } = s;
    const words = ({ x = M, y, w, h, max, sub = 22 }) => { // the title stands on a line, what explains it hangs from it
      const subH = has(d.sub) ? s.fit([s.para(d.sub)], { w, h: 84, max: sub, min: 16, font: s.theme.body }).h + 18 : 0;
      s.text(d.title, { x, y, w, h: h - subH, max, min: 32, step: 2, font: 'head', ph: 'ctrTitle', role: 'title', valign: 'b', lead: 0.96, balance: true });
      if (subH) s.text(d.sub, { x, y: y + h - subH + 18, w, h: subH - 14, max: sub, min: 16, color: 'soft', ph: 'subTitle', role: 'sub', balance: true });
    };
    const small = (x, w, y = H - 74) => meta.length && s.text(meta.map((t, i) => s.para(t, i ? { color: 'soft' } : { b: true })), { x, y, w, h: 42, size: 15, valign: 'b', role: 'by' });
    if (kind === 'split') {
      const at = Math.round(W * 0.6);
      side(s, d, at, 0, W - at, H, { always: true });
      words({ y: 60, w: at - M - 44, h: 340, max: 54 });
      small(M, at - M - 44);
    } else if (kind === 'full') {
      s.on('deep');
      s.art(d.art, Math.round(W * 0.54), 0, W - Math.round(W * 0.54), H, { seed: d.title });
      words({ y: 60, w: W * 0.52 - M + 10, h: 340, max: 56 });
      small(M, W * 0.45);
    } else if (kind === 'band') {
      const h = Math.round(H * 0.41);
      s.art(d.art, 0, 0, W, h, { ground: 'deep', seed: d.title });
      words({ y: h + 26, w: W * 0.82, h: H - h - 26 - 92, max: 50, sub: 20 });
      small(M, W * 0.7, H - 66);
    } else {
      s.on('accent');
      s.text(d.title, { x: M, y: 50, w: W * 0.84, h: 296, max: 82, min: 40, step: 2, font: 'head', ph: 'ctrTitle', role: 'title', lead: 0.92, balance: true });
      s.line(M, H - 148, W - M, H - 148, { color: 'ink', wide: 1.5 });
      if (has(d.sub)) s.text(d.sub, { x: M, y: H - 132, w: W * 0.52, h: 76, max: 22, min: 16, ph: 'subTitle', role: 'sub' });
      if (meta.length) s.text(meta.map((t) => s.para(t)), { x: W * 0.66, y: H - 132, w: W * 0.34 - M, h: 76, size: 16, role: 'by' });
    }
  },

  section(s, d) {
    const { W, H } = s;
    s.on(d.look === 'light' ? 'bg' : s.theme.section);
    if (has(d.number)) s.text(d.number, { x: M, y: 40, w: 300, h: 130, size: 104, font: 'head', color: 'a1', role: 'mark', lead: 0.9 });
    s.text(d.title, { x: M, y: 200, w: W * 0.72, h: 190, max: 56, min: 34, step: 2, font: 'head', ph: 'title', role: 'title', valign: 'b', lead: 0.96, balance: true });
    if (has(d.sub || d.text)) s.text(d.sub || d.text, { x: M, y: 408, w: W * 0.62, h: H - 408 - 44, max: 22, min: 16, color: 'soft', role: 'sub' });
  },

  statement(s, d) {
    const { W, H } = s, art = has(d.picture) || has(d.art), w = art ? W * 0.54 : W * 0.8, by = d.by || d.sub;
    if (art) side(s, d, Math.round(W * 0.66), 0, W - Math.round(W * 0.66), H);
    s.text([s.para(d.title || d.text, {})].map((p) => ({ ...p, runs: p.runs.map((r) => (r.i || r.b ? { ...r, i: false, color: s.c.a1 } : r)) })), { x: M, y: 90, w, h: has(by) ? 230 : 350, max: 54, min: 28, step: 2, font: 'head', ph: 'title', role: 'title', valign: has(by) ? 'b' : 'm', lead: 1.02, balance: true });
    if (has(by)) s.text(by, { x: M, y: 340, w: w * 0.9, h: 90, max: 22, min: 16, color: 'soft', role: 'sub' });
  },

  points(s, d) {
    const { W, H } = s, items = clean(d.items), at = Math.round(W * 0.63), beside = has(d.picture) || has(d.art);
    if (beside) side(s, d, at, 0, W - at, H);
    const b = frame(s, d, beside ? { w: at - M - 40 } : {}), two = items.some((i) => has(i.parts[1])), plainRows = two && !beside && items.length <= 6 && items.every((i) => !i.under.length && plain(i.parts[0]).length < 60);
    if (has(d.text)) { const t = s.text(d.text, { x: b.x, y: b.y, w: Math.min(b.w, 700), h: 60, max: 20, min: 16, color: 'soft', snug: true, role: 'sub' }); b.y += t.h + 18; b.h -= t.h + 18; }
    const at0 = items.every((i) => plain(i.parts.slice(1).join('. ')).length < 52) ? 'm' : 't'; // in one line each: in the middle of its row
    if (plainRows) return void grid(s, items.map((i) => [{ text: i.parts[0], b: true, valign: at0 }, { text: i.parts.slice(1).filter(has).join('. '), color: 'soft', valign: at0 }]), { ...b, cols: [1, 2.1], max: 25, min: 15, pad: 0.62, role: 'body', stretch: items.length < 5 ? 2.4 : 1.3 });
    s.text(listed(s, items), { ...b, w: beside ? b.w : Math.min(b.w, 760), max: two ? 23 : items.length < 5 ? 30 : 27, min: 15, ph: 'body', role: 'body', step: 0.5 });
  },

  columns(s, d) {
    const b = frame(s, d), all = d.groups.length ? d.groups.map((g) => ({ head: g.head, icon: g.icon, text: [g.text, ...g.items.map((i) => i.parts.filter(has).join(': '))].filter(has).join('\n') })) : clean(d.items).map((i) => ({ head: i.parts[0], text: i.parts[1], icon: i.parts[2] }));
    const n = all.length, box = s.theme.cards === 'panel', gap = box ? 20 : 34, w = (b.w - gap * (n - 1)) / n, pad = box ? 22 : 0, icons = all.every((g) => find(g.icon)), top = pad + (icons ? 62 : box ? 0 : 18), marked = marks(d, all.map((g) => g.head));
    const inner = w - 2 * pad, heads = common(s, all.map((g) => ({ paras: [s.para(g.head)], w: inner, h: 70 })), { max: 26, min: 16, font: s.theme.head, b: true });
    const headH = Math.max(...all.map((g) => s.measure([s.para(g.head)], { w: inner, size: heads, font: s.theme.head, b: true }).h));
    const texts = all.map((g) => String(g.text || '').split('\n').filter(has).map((t, i) => s.para(t, i ? { before: 0.5 } : {}))), room = b.h - top - headH - 10 - pad;
    const size = common(s, texts.filter((t) => t.length).map((paras) => ({ paras, w: inner, h: room })), { max: n > 3 ? 18 : 22, min: 14, step: 0.5, font: s.theme.body });
    const high = Math.min(b.h, Math.max(b.h * (box ? 0.7 : 0.5), top + headH + 10 + pad + Math.max(...texts.map((t) => (t.length ? s.measure(t, { w: inner, size, font: s.theme.body }).h : 0)))));
    all.forEach((g, i) => {
      s.part = i;
      const x = b.x + i * (w + gap), lit = box && marked === i, was = s.ground;
      if (box) s.rect(x, b.y, w, high, lit ? 'a1' : 'panel', { role: 'card' });
      else s.line(x, b.y, x + w, b.y, { color: marked === i ? 'a1' : 'ink', wide: marked === i ? 3 : 1.25 });
      if (lit) s.on('accent');
      if (icons) s.icon(g.icon, x + pad, b.y + (box ? pad : 18), 40, lit ? 'ink' : 'a1');
      s.text(g.head, { x: x + pad, y: b.y + top, w: inner, h: headH + 2, size: heads, font: 'head', b: true, role: 'head' });
      if (texts[i].length) s.text(texts[i], { x: x + pad, y: b.y + top + headH + 10, w: inner, h: b.y + (box ? high : b.h) - (b.y + top + headH + 10) - pad, size, color: 'soft', role: 'text' });
      if (lit) s.on(was);
    });
  },

  compare(s, d) {
    const b = frame(s, d), two = d.groups.slice(0, 2), gap = 24, w = (b.w - gap) / 2, pad = 26, lit = marks(d, two.map((g) => g.head)); // equal unless they say which side matters
    const paras = two.map((g, i) => { const was = s.ground; if (i === lit) s.on('accent'); const p = [...String(g.text || '').split('\n').filter(has).map((t) => s.para(t, {})), ...listed(s, clean(g.items))]; s.on(was); return p; });
    const head = common(s, two.map((g) => ({ paras: [s.para(g.head)], w: w - 2 * pad, h: 60 })), { max: 26, min: 18, font: s.theme.head, b: true }), headH = Math.max(...two.map((g) => s.measure([s.para(g.head)], { w: w - 2 * pad, size: head, font: s.theme.head, b: true }).h));
    const size = common(s, paras.map((p) => ({ paras: p, w: w - 2 * pad, h: b.h - 2 * pad - headH - 16 })), { max: 23, min: 14, step: 0.5, font: s.theme.body });
    const high = Math.min(b.h, Math.max(b.h * 0.72, 2 * pad + headH + 16 + Math.max(...paras.map((p) => s.measure(p, { w: w - 2 * pad, size, font: s.theme.body }).h))));
    two.forEach((g, i) => {
      s.part = i;
      const x = b.x + i * (w + gap), was = s.ground;
      s.rect(x, b.y, w, high, i === lit ? 'a1' : 'panel', { role: 'card' });
      if (i === lit) s.on('accent');
      s.text(g.head, { x: x + pad, y: b.y + pad, w: w - 2 * pad, h: headH + 2, size: head, font: 'head', b: true, role: 'head' });
      s.text(paras[i], { x: x + pad, y: b.y + pad + headH + 16, w: w - 2 * pad, h: high - 2 * pad - headH - 16, size, role: 'text' });
      s.on(was);
    });
  },

  figures(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length;
    if (n === 1) {
      const [value, label, detail] = items[0].parts, w = has(d.say) || has(detail) ? b.w * 0.56 : b.w, more = d.say || detail;
      const got = s.text(value, { x: b.x, y: b.y + 6, w, h: 190, max: 176, min: 64, step: 4, font: 'head', color: 'a1', role: 'figure', lead: 0.9, snug: true });
      s.text(label || '', { x: b.x, y: got.y + got.h + 20, w: w * 0.92, h: b.y + b.h - got.y - got.h - 20, max: 26, min: 18, role: 'text' });
      if (has(more)) { const x = b.x + w + 40; s.line(x - 24, b.y + 14, x - 24, b.y + b.h - 20); s.text(more, { x, y: b.y + 14, w: s.W - M - x, h: b.h - 34, max: 22, min: 16, color: 'soft', role: 'text', lead: 1.08 }); }
      return;
    }
    const gap = 40, w = (b.w - gap * (n - 1)) / n, top = b.y + 4, big = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w: w * 0.95, h: 106 })), { max: n > 3 ? 62 : 84, min: 30, step: 2, font: s.theme.head, b: s.theme.bold, lead: 0.95 });
    const bigH = s.measure([s.para('0')], { w, size: big, font: s.theme.head, lead: 0.95 }).h, room = has(d.say) ? 128 : 180;
    const label = common(s, items.map((i) => ({ paras: [s.para(i.parts[1] || '')], w, h: room * 0.55 })), { max: 23, min: 15, font: s.theme.body, b: true });
    const words = items.map((it) => [s.para(it.parts[1] || '', { b: true }), ...(has(it.parts[2]) ? [s.para(it.parts[2], { color: 'soft', k: Math.max(14 / label, 0.82), before: 0.35 })] : [])]), high = Math.min(room - 12, Math.max(...words.map((p) => s.measure(p, { w, size: label, font: s.theme.body }).h)));
    items.forEach((it, i) => {
      s.part = i;
      const x = b.x + i * (w + gap);
      if (i) s.line(x - gap / 2, top + 6, x - gap / 2, top + bigH + 12 + high);
      s.text(it.parts[0], { x, y: top, w, h: bigH + 2, size: big, font: 'head', color: i === marks(d, items.map((t) => t.parts[0])) || !has(d.mark) ? 'a1' : 'ink', role: 'figure', lead: 0.95 });
      s.text(words[i], { x, y: top + bigH + 12, w, h: high + 2, size: label, role: 'text' });
    });
    s.part = n;
    if (has(d.say)) { const y = top + bigH + high + 40; s.line(b.x, y, b.x + b.w, y); s.text(d.say, { x: b.x, y: y + 16, w: b.w * 0.86, h: b.y + b.h - y - 16, max: 22, min: 16, role: 'text' }); }
  },

  chart(s, d) {
    const b = frame(s, d), wide = !has(d.say) && !has(d.figure), w = wide ? b.w : b.w * 0.68, [head, ...rows] = d.rows, kind = (d.kind || 'column').toLowerCase().replace(/^stacked$/, 'stacked column');
    const names = (head || []).slice(1), cats = rows.map((r) => r[0]), values = rows.map((r) => names.map((_, i) => number(r[i + 1])));
    const xy = /scatter/.test(kind), lit = has(d.mark) ? (names.length > 1 ? names : cats).findIndex((c) => plain(c).toLowerCase() === plain(d.mark).toLowerCase()) : -1;
    const top = has(d.y) ? 22 : 0;
    if (top) s.text(d.y, { x: b.x, y: b.y - 6, w: w, h: 18, size: 13, color: 'soft', role: 'axis' });
    s.add({ t: 'chart', x: b.x, y: b.y + top, w, h: b.h - top - (has(d.x) ? 20 : 0), kind, xy, cats: cats.map(plain), names: names.map(plain), series: names.map((_, i) => values.map((r) => r[i])), unit: d.unit || shared(rows), mark: lit, c: s.c, face: s.theme.body, size: 14, lang: s.lang, places: Math.max(0, ...rows.flatMap((r) => r.slice(1)).map((v) => (/[.,](\d{1,2})(?!\d)/.exec(v || '')?.[1].length || 0))), alt: `${kind} chart: ${plain(d.title)}` });
    if (has(d.x)) s.text(d.x, { x: b.x, y: b.y + b.h - 18, w, h: 18, size: 13, color: 'soft', align: 'r', role: 'axis' });
    if (wide) return;
    const x = b.x + w + 36, sw = s.W - M - x;
    let y = b.y + 8;
    if (has(d.figure)) { const t = s.text(d.figure, { x, y, w: sw, h: 84, max: 64, min: 34, step: 2, font: 'head', color: 'a1', role: 'figure', lead: 0.95, snug: true }); y += t.h + 10; }
    if (has(d.say)) s.text(d.say, { x, y, w: sw, h: b.y + b.h - y, max: has(d.figure) ? 20 : 22, min: 15, role: 'text', lead: 1.06 });
  },

  table(s, d) {
    const b = frame(s, d), [head, ...rows] = d.rows, n = head.length, at = marks(d, rows.map((r) => r[0])), nums = head.map((_, i) => i > 0 && rows.every((r) => !has(r[i]) || /^[-–—]$/.test(r[i]) || number(r[i]) !== null) && rows.some((r) => has(r[i])));
    const wide = (t, k) => width(t, { font: s.theme.body, size: k ? 20 : 17, bold: true }), longest = head.map((_, i) => 34 + Math.max(24, ...d.rows.map((r, k) => { const t = plain(r[i] || ''); return Math.max(...t.split(/\s+/).map((v) => wide(v, k)), Math.min(wide(t, k), nums[i] ? 999 : 300)); })));
    // Few narrow columns do not need the whole width: figures that are far apart are hard to follow.
    const w = has(d.say) ? b.w * 0.68 : Math.min(b.w, Math.max(b.w * 0.7, longest.reduce((x, y) => x + y, 0) * 1.25));
    grid(s, [head.map((t, i) => ({ text: t, b: true, k: 0.86, color: 'soft', align: nums[i] ? 'r' : 'l' })), ...rows.map((r, k) => head.map((_, i) => ({ text: r[i] ?? '', b: k === at || !i, color: k === at ? 'a1' : i && !nums[i] ? 'soft' : 'ink', align: nums[i] ? 'r' : 'l' })))], { ...b, w, cols: longest, head: true, max: 21, min: 13, mark: at < 0 ? -1 : at + 1, flush: at < 0, stretch: 1, role: 'table' });
    if (has(d.say)) s.text(d.say, { x: b.x + w + 36, y: b.y + 8, w: b.w - w - 36, h: b.h - 8, max: 22, min: 15, role: 'text', lead: 1.06 });
  },

  steps(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, gap = 26, w = (b.w - gap * (n - 1)) / n, r = 25, y = b.y + 36, lit = marks(d, items.map((i) => i.parts[0]));
    s.line(b.x + r, y, b.x + (n - 1) * (w + gap) + r, y, { color: 'line', wide: 2 });
    const top = y + r + 22, [head, size, headH] = pair(s, items, w, b.y + b.h - top, { head: 25, text: n > 4 ? 18 : 21 });
    items.forEach((it, i) => {
      s.part = i;
      const x = b.x + i * (w + gap), full = lit < 0 || lit === i;
      s.shape('oval', x, y - r, 2 * r, 2 * r, { fill: full ? 'a1' : 'ground', line: 'a1', wide: 2 });
      s.text(String(i + 1), { x, y: y - r, w: 2 * r, h: 2 * r, size: 21, font: 'head', b: true, color: full ? 'on' : 'a1', align: 'c', valign: 'm', role: 'mark' });
      s.text(it.parts[0], { x, y: top, w, h: headH + 2, size: head, font: 'head', b: true, role: 'head' });
      if (has(it.parts[1])) s.text(it.parts[1], { x, y: top + headH + 8, w, h: b.y + b.h - top - headH - 8, size, color: 'soft', role: 'text' });
    });
  },

  timeline(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, gap = 24, w = (b.w - gap * (n - 1)) / n, y = b.y + 74, lit = marks(d, items.map((i) => i.parts[0])), dates = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w, h: 40 })), { max: 30, min: 16, font: s.theme.head, b: true });
    s.line(b.x, y, s.W - M, y, { color: 'a1', wide: 3 });
    const top = y + 26, [head, size, headH] = pair(s, items.map((i) => ({ parts: i.parts.slice(1) })), w, b.y + b.h - top, { head: 22, text: 19 });
    items.forEach((it, i) => {
      s.part = i;
      const x = b.x + i * (w + gap);
      s.text(it.parts[0], { x, y: y - 62, w, h: 44, size: dates, font: 'head', b: true, color: lit < 0 || lit === i ? 'a1' : 'ink', valign: 'b', role: 'head' });
      s.shape('oval', x, y - 8, 16, 16, { fill: lit === i ? 'a2' : 'ground', line: lit === i ? 'a2' : 'a1', wide: 3 });
      if (has(it.parts[1])) s.text(it.parts[1], { x, y: top, w, h: headH + 2, size: head, font: 'head', b: true, role: 'head' });
      if (has(it.parts[2])) s.text(it.parts[2], { x, y: top + headH + 8, w, h: b.y + b.h - top - headH - 8, size, color: 'soft', role: 'text' });
    });
  },

  cycle(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, R = b.h / 2 - 26, cx = b.x + R + 30, cy = b.y + b.h / 2, r = 26;
    for (let i = 0; i < n; i++) { // an arrow from each to the next
      const lap = (r + 9) / R, a = (i / n) * 2 * Math.PI - Math.PI / 2 + lap, z = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2 - lap, big = z - a > Math.PI ? 1 : 0, p = (t, k = R) => [cx + k * Math.cos(t), cy + k * Math.sin(t)], [x1, y1] = p(a), [x2, y2] = p(z), t = z - 0.0;
      const box = { x: cx - R - 14, y: cy - R - 14, w: 2 * R + 28, h: 2 * R + 28 }, q = ([x, y]) => `${(x - box.x).toFixed(1)} ${(y - box.y).toFixed(1)}`, back = 11 / R;
      s.path(`M${q([x1, y1])}A${R} ${R} 0 ${big} 1 ${q([x2, y2])}M${q(p(t - back, R + 8))}L${q([x2, y2])}L${q(p(t - back, R - 8))}`, box.x, box.y, box.w, box.h, { line: 'a1', wide: 2.5, alt: '' });
    }
    items.forEach((_, i) => {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
      s.shape('oval', x - r, y - r, 2 * r, 2 * r, { fill: 'a1' });
      s.text(String(i + 1), { x: x - r, y: y - r, w: 2 * r, h: 2 * r, size: 22, font: 'head', b: true, color: 'on', align: 'c', valign: 'm', role: 'mark' });
    });
    if (has(d.center)) s.text(d.center, { x: cx - R * 0.62, y: cy - R * 0.45, w: R * 1.24, h: R * 0.9, max: 26, min: 16, font: 'head', align: 'c', valign: 'm', role: 'head' });
    const x = cx + R + 62;
    grid(s, items.map((it, i) => [{ text: String(i + 1), b: true, color: 'a1', valign: 't' }, { text: `**${it.parts[0]}**${has(it.parts[1]) ? `  ${it.parts[1]}` : ''}`, valign: 't' }]), { x, y: b.y, w: s.W - M - x, h: b.h, cols: [1, 11], max: 19, min: 14, inner: 6, pad: 0.5, role: 'body', stretch: 1.4 });
  },

  matrix(s, d) {
    const b = frame(s, d), four = d.groups.slice(0, 4), left = has(d.y) ? 30 : 0, down = has(d.x) ? 26 : 0, gap = 12, w = (b.w - left - gap) / 2, h = (b.h - down - gap) / 2, pad = 18, lit = marks(d, four.map((g) => g.head));
    const texts = four.map((g, i) => { const was = s.ground; if (lit === i) s.on('accent'); const p = [...String(g.text || '').split('\n').filter(has).map((t) => s.para(t, {})), ...listed(s, clean(g.items))]; s.on(was); return p; });
    const size = common(s, texts.filter((t) => t.length).map((paras) => ({ paras, w: w - 2 * pad, h: h - 2 * pad - 34 })), { max: 22, min: 13, step: 0.5, font: s.theme.body });
    four.forEach((g, i) => {
      const x = b.x + left + (i % 2) * (w + gap), y = b.y + Math.floor(i / 2) * (h + gap), was = s.ground;
      s.rect(x, y, w, h, lit === i ? 'a1' : 'panel', { role: 'card' });
      if (lit === i) s.on('accent');
      s.text(g.head, { x: x + pad, y: y + pad - 2, w: w - 2 * pad, h: 32, max: 23, min: 15, font: 'head', b: true, color: lit === i ? 'ink' : 'a1', role: 'head' });
      if (texts[i].length) s.text(texts[i], { x: x + pad, y: y + pad + 34, w: w - 2 * pad, h: h - 2 * pad - 34, size, role: 'text' });
      s.on(was);
    });
    const ends = (t) => String(t).split(/\s*(?:->|→|–>)\s*/);
    if (left) { const [lo, hi = ''] = ends(d.y); const y0 = b.y, yy = b.y + 2 * h + gap; s.line(b.x + 12, yy, b.x + 12, y0, { color: 'soft', wide: 1.5, head: true }); s.add({ ...s.text(hi ? `${lo} → ${hi}` : lo, { x: b.x - h, y: b.y + h + gap / 2 - 8, w: 2 * h, h: 18, size: 13, color: 'soft', align: 'c', role: 'axis' }), turn: -90 }); s.all.splice(-2, 1); }
    if (down) { const [lo, hi = ''] = ends(d.x), y = b.y + 2 * h + gap + 14; s.text(lo, { x: b.x + left, y: y - 4, w: w, h: 18, size: 13, color: 'soft', role: 'axis' }); if (hi) s.text(hi, { x: b.x + left + w + gap, y: y - 4, w, h: 18, size: 13, color: 'soft', align: 'r', role: 'axis' }); }
  },

  pyramid(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, funnel = /funnel/.test(d.kind || ''), gap = 6, h = (b.h - gap * (n - 1)) / n, W = Math.min(b.w * 0.46, b.h * 1.28), lit = marks(d, items.map((i) => i.parts[0])), edge = (y) => { const u = (y - b.y) / b.h; return funnel ? W * (1 - u * 0.72) : W * (0.06 + 0.94 * u); };
    const x0 = b.x + W + 40;
    items.forEach((it, i) => {
      const y = b.y + i * (h + gap), a = edge(y), z = edge(y + h), wide = Math.max(a, z), x = b.x + (W - wide) / 2, full = lit < 0 ? 1 - (i / Math.max(1, n - 1)) * 0.45 : lit === i ? 1 : 0.3;
      s.path(`M${(wide - a) / 2} 0H${(wide + a) / 2}L${(wide + z) / 2} ${h}H${(wide - z) / 2}Z`, x, y, wide, h, { fill: { ...s.c.a1, alpha: funnel || lit >= 0 ? full : 0.55 + 0.45 * (i / Math.max(1, n - 1)) }, box: [wide, h], alt: it.parts[0] });
      s.line(b.x + (W + (a + z) / 2) / 2 + 8, y + h / 2, x0 - 10, y + h / 2, { color: 'line' });
    });
    grid(s, items.map((it) => [{ text: it.parts[0], b: true }, ...(items.some((i) => has(i.parts[1])) ? [{ text: it.parts[1] || '', color: 'soft' }] : [])]), { x: x0, y: b.y - gap / 2, w: s.W - M - x0, h: b.h + gap, cols: items.some((i) => has(i.parts[1])) ? [1.1, 1.6] : [1], max: 19, min: 13, pad: 0.1, hair: false, role: 'body', stretch: 99, even: true });
  },

  tree(s, d) {
    const b = frame(s, d), root = clean(d.items), top = root.length === 1 ? root[0] : null, kids = top ? top.under : root, n = kids.length, gap = 22, w = (b.w - gap * (n - 1)) / n, rh = 58, y = top ? b.y + rh + 56 : b.y;
    const rw = Math.min(380, b.w), rx = b.x + (b.w - rw) / 2;
    if (top) {
      s.part = 0;
      s.rect(rx, b.y, rw, rh, 'a1', { alt: '' });
      for (let i = 0; i < n; i++) Object.assign(s.line(b.x + b.w / 2, b.y + rh, b.x + i * (w + gap) + w / 2, y, { color: 'soft', wide: 1.5, elbow: 'v' }), { part: i + 1 });
      s.text(top.parts[0], { x: rx + 14, y: b.y, w: rw - 28, h: rh, max: 22, min: 15, font: 'head', b: true, color: 'on', align: 'c', valign: 'm', role: 'head' });
    }
    const lists = kids.map((k) => [...(has(k.parts[1]) ? [s.para(k.parts[1], { color: 'soft' })] : []), ...k.under.map((u) => s.para(u.parts.filter(has).join(': '), { before: 0.45 }))]), headSize = common(s, kids.map((k) => ({ paras: [s.para(k.parts[0])], w: w - 28, h: 48 })), { max: 20, min: 14, font: s.theme.head, b: true });
    const size = common(s, lists.filter((l) => l.length).map((paras) => ({ paras, w: w - 28, h: b.y + b.h - y - 76 })), { max: 18, min: 13, step: 0.5, font: s.theme.body });
    const high = Math.min(b.y + b.h - y, 62 + Math.max(0, ...lists.map((l) => (l.length ? 14 + s.measure(l, { w: w - 28, size, font: s.theme.body }).h + 14 : 0))));
    kids.forEach((k, i) => {
      s.part = i + 1;
      const x = b.x + i * (w + gap);
      s.rect(x, y, w, high, 'panel', { role: 'card' });
      s.text(k.parts[0], { x: x + 14, y: y + 6, w: w - 28, h: 50, size: headSize, font: 'head', b: true, color: 'a1', align: 'c', valign: 'm', role: 'head' });
      if (lists[i].length) { s.line(x + 14, y + 60, x + w - 14, y + 60); s.text(lists[i], { x: x + 14, y: y + 74, w: w - 28, h: high - 86, size, align: 'c', role: 'text' }); }
    });
  },

  flow(s, d) { flow(s, d, frame(s, d), marks); },

  quote(s, d) {
    const { W, H } = s, pic = has(d.picture), x = pic ? W * 0.38 + 56 : M + 74;
    if (d.look !== 'light') s.on('deep');
    if (pic) s.photo(d.picture, 0, 0, W * 0.38, H);
    else s.text('“', { x: M - 6, y: 0, w: 90, h: 120, size: 130, font: 'Georgia', b: true, color: 'a1', role: 'mark', lead: 0.9 });
    const said = s.text(d.text || d.title, { x, y: 84, w: W - x - M - (pic ? 0 : 30), h: has(d.by) ? 270 : 330, max: 42, min: 22, step: 1, font: 'head', b: false, ph: 'title', role: 'title', valign: 'm', snug: true, lead: 1.1, balance: true });
    const sign = s.all.find((e) => e.role === 'mark'); // the sign hangs beside the first line
    if (sign) sign.y = said.y - 14;
    if (has(d.by)) s.text([s.para(d.by, { b: true }), ...(has(d.sub) ? [s.para(d.sub, { color: 'soft', k: 0.9, before: 0.15 })] : [])], { x, y: said.y + said.h + 26, w: W - x - M, h: 64, max: 20, min: 15, role: 'by' });
  },

  picture(s, d) {
    const { W, H } = s, h = has(d.title) ? H - 118 : H;
    s.photo(d.picture, 0, 0, W, h);
    if (h === H) return;
    s.text(d.title, { x: M, y: h, w: W * (has(d.caption || d.text) ? 0.5 : 0.86), h: H - h, max: 28, min: 18, font: 'head', ph: 'title', role: 'title', valign: 'm', balance: true });
    if (has(d.caption || d.text)) s.text(d.caption || d.text, { x: W * 0.58, y: h, w: W * 0.42 - M - 24, h: H - h, max: 18, min: 14, color: 'soft', valign: 'm', role: 'text' });
  },

  agenda(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, two = n > 6, brief = items.every((i) => plain(i.parts.slice(1).join(' ')).length < 14), half = two ? Math.ceil(n / 2) : n, more = items.some((i) => has(i.parts[1])), lit = marks(d, items.map((i) => i.parts[0])), gap = 44, w = two ? (b.w - gap) / 2 : b.w;
    for (let k = 0; k < (two ? 2 : 1); k++) {
      const part = items.slice(k * half, (k + 1) * half);
      grid(s, part.map((it, i) => { const on = lit < 0 || lit === k * half + i; return [{ text: String(k * half + i + 1), b: true, color: 'a1', font: s.theme.head }, { text: it.parts[0], b: true, color: on ? 'ink' : 'soft' }, ...(more ? [{ text: it.parts.slice(1).filter(has).join(' · '), color: 'soft', k: 0.88, align: two || brief ? 'r' : 'l' }] : [])]; }), { ...b, x: b.x + k * (w + gap), w, cols: two ? (more ? [1, 6, 3] : [1, 9]) : more ? (brief ? [1, 11.5, 3] : [1, 6.5, 8]) : [1, 14.5], max: 26, min: 14, inner: 8, pad: 0.4, h: two && part.length < half ? b.h * part.length / half : b.h, role: 'body', stretch: 1.3 });
    }
  },

  plan(s, d) {
    const b = frame(s, d), days = d.groups.filter((g) => g.items.length);
    if (!days.length) return void grid(s, clean(d.items).map((i) => [{ text: i.parts[0], b: true, color: 'a1' }, { text: i.parts[1] || '', b: true }, ...(d.items.some((t) => has(t.parts[2])) ? [{ text: i.parts[2] || '', color: 'soft' }] : [])]), { ...b, cols: d.items.some((t) => has(t.parts[2])) ? [1.5, 3, 7] : [1.6, 10], max: 21, min: 14, pad: 0.42, role: 'body', stretch: 1.2 });
    const n = days.length, gap = 30, w = (b.w - gap * (n - 1)) / n, bodies = days.map((g) => g.items.flatMap((i) => (has(i.parts[1]) ? [s.para(i.parts[0], { b: true, color: 'a1', k: 0.86, before: 0.75, font: s.theme.label })].concat(s.para(i.parts.slice(1).filter(has).join('. '), { before: 0.08 })) : [s.para(i.parts[0], { before: 0.75 })])));
    const head = common(s, days.map((g) => ({ paras: [s.para(g.head)], w, h: 56 })), { max: 24, min: 16, font: s.theme.head, b: true }), headH = Math.max(...days.map((g) => s.measure([s.para(g.head)], { w, size: head, font: s.theme.head, b: true }).h));
    const size = common(s, bodies.map((paras) => ({ paras, w, h: b.h - headH - 32 })), { max: 18, min: 13.5, step: 0.5, font: s.theme.body });
    days.forEach((g, i) => {
      s.part = i;
      const x = b.x + i * (w + gap);
      s.text(g.head, { x, y: b.y, w, h: headH + 2, size: head, font: 'head', b: true, role: 'head', valign: 'b' });
      s.line(x, b.y + headH + 10, x + w, b.y + headH + 10, { color: 'a1', wide: 2.5 });
      s.text(bodies[i], { x, y: b.y + headH + 26, w, h: b.h - headH - 26, size, role: 'text' });
    });
  },

  team(s, d) {
    const b = frame(s, d), items = clean(d.items), n = items.length, per = n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / per), gap = 32, w = (b.w - gap * (per - 1)) / per, h = (b.h - (rows - 1) * 20) / rows, flat = rows > 1, r = flat ? Math.min(76, h * 0.62) : Math.min(w * 0.72, 132);
    items.forEach((it, i) => {
      const x = b.x + (i % per) * (w + gap), y = b.y + Math.floor(i / per) * (h + 20), [name, role, more] = it.parts, first = plain(name).split(/\s+/).map((p) => p[0]).filter((c) => /\p{L}/u.test(c || '')), who = [first[0], first.length > 1 ? first.at(-1) : ''].join('').toUpperCase();
      s.shape('oval', x, y, r, r, { fill: i % 2 ? 'panel' : 'a1', role: 'card' });
      s.text(who, { x, y, w: r, h: r, size: Math.round(r * 0.3), font: 'head', color: i % 2 ? 'a1' : 'on', align: 'c', valign: 'm', role: 'mark' });
      const words = [s.para(name, { b: true, font: s.theme.head }), s.para(role || '', { color: 'a1', k: 0.86, before: 0.12 }), ...(has(more) ? [s.para(more, { color: 'soft', k: 0.86, before: 0.3 })] : [])];
      if (flat) s.text(words, { x: x + r + 16, y, w: w - r - 16, h, max: 19, min: 15, valign: 't', role: 'text' });
      else s.text(words, { x, y: y + r + 20, w, h: b.h - r - 20, max: 22, min: 16, role: 'text' });
    });
  },

  formula(s, d) {
    const b = frame(s, d), items = clean(d.items), h = items.length ? 128 : b.h * 0.6;
    s.rect(b.x, b.y, b.w, h, 'panel', { role: 'card' });
    s.text([{ ...s.para(d.text) }], { x: b.x + 24, y: b.y, w: b.w - 48, h, max: 60, min: 24, step: 2, font: 'Cambria', b: false, align: 'c', valign: 'm', role: 'figure' });
    if (items.length) { const y = b.y + h + 18; grid(s, items.map((i) => [{ text: /^\p{L}$/u.test(i.parts[0]) ? `*${i.parts[0]}*` : i.parts[0], color: 'a1', font: 'Cambria', k: 1.15 }, { text: i.parts[1] || '' }, ...(items.some((t) => has(t.parts[2])) ? [{ text: i.parts[2] || '', color: 'soft' }] : [])]), { x: b.x, y, w: b.w, h: b.y + b.h - y, cols: items.some((t) => has(t.parts[2])) ? [1.4, 5, 5] : [1.4, 10], max: 20, min: 14, pad: 0.3, role: 'body', stretch: 0.8 }); }
  },

  quiz(s, d) {
    const b = frame(s, d, {}), items = clean(d.items), gap = 18, w = (b.w - gap) / 2, rows = Math.ceil(items.length / 2), h = Math.min(140, (b.h - gap * (rows - 1)) / rows), show = /^[a-f]$/i.test(d.mark || '') ? d.mark.toUpperCase().charCodeAt(0) - 65 : -1;
    const size = common(s, items.map((i) => ({ paras: [s.para(i.parts[0])], w: w - 104, h: h - 24 })), { max: 24, min: 16, font: s.theme.body });
    items.forEach((it, i) => {
      const x = b.x + (i % 2) * (w + gap), y = b.y + 6 + Math.floor(i / 2) * (h + gap), lit = show === i, was = s.ground;
      s.rect(x, y, w, h, lit ? 'a1' : 'panel', { role: 'card' });
      if (lit) s.on('accent');
      s.text('ABCDEF'[i], { x: x + 20, y, w: 44, h, size: 34, font: 'head', b: true, color: lit ? 'ink' : 'a1', valign: 'm', role: 'mark' });
      s.text(it.parts[0], { x: x + 72, y: y + 8, w: w - 96, h: h - 16, size, valign: 'm', role: 'text' });
      s.on(was);
    });
  },

  code(s, d) {
    const b = frame(s, d), all = d.code || String(d.text || '').split('\n'), side = has(d.say), w = side ? b.w * 0.7 : b.w, was = s.ground, look = { size: 100, font: 'Consolas' }, long = Math.max(...all.map((t) => width(t, look))) / 100, most = Math.max(10, Math.min(20, Math.floor((w - 52) / long * 2) / 2)); // a line of a program is never broken
    const high = Math.min(b.h, Math.max(b.h * 0.35, all.length * s.measure([s.para('x')], { w: 99, size: most, font: 'Consolas', lead: 1.12 }).h + 44));
    s.rect(b.x, b.y, w, high, 'deep', { role: 'card' });
    s.on('deep');
    s.text(all.map((t) => ({ runs: [{ text: t || ' ' }] })), { x: b.x + 24, y: b.y + 20, w: (w - 48) * 1.05, h: high - 40, max: most, min: 10, step: 0.5, font: 'Consolas', b: false, role: 'code', lead: 1.12, pre: true });
    s.on(was);
    if (side) s.text(d.say, { x: b.x + w + 32, y: b.y + 8, w: b.w - w - 32, h: b.h - 8, max: 21, min: 15, role: 'text', lead: 1.06 });
  },

  close(s, d) {
    const { W, H } = s, items = clean(d.items);
    s.on(s.theme.cover === 'swiss' || s.theme.section === 'accent' ? 'accent' : 'deep');
    if (s.theme.cover === 'full' && !items.length) s.art(d.art, Math.round(W * 0.62), 0, W - Math.round(W * 0.62), H, { seed: `${d.title} end` });
    const w = items.length ? W * 0.46 : W * 0.56;
    s.text(d.title, { x: M, y: items.length ? 104 : 70, w, h: items.length ? 230 : 250, max: 58, min: 32, step: 2, font: 'head', ph: 'title', role: 'title', valign: items.length ? 't' : 'b', lead: 0.96, balance: true });
    if (has(d.sub || d.text)) s.text(d.sub || d.text, { x: M, y: items.length ? 350 : 342, w, h: 110, max: 22, min: 16, color: 'soft', role: 'sub' });
    if (has(d.by)) s.text(d.by, { x: M, y: H - 74, w, h: 26, size: 16, valign: 'b', role: 'by' });
    if (items.length) grid(s, items.map((i) => [{ text: `**${i.parts[0]}**${has(i.parts[1]) ? `  ${i.parts[1]}` : ''}`, color: 'ink' }]), { x: W * 0.56, y: 98, w: W * 0.44 - M, h: H - 190, cols: [1], max: 23, min: 15, pad: 0.7, role: 'body', stretch: 2 });
  },

  sources(s, d) {
    const b = frame(s, { title: 'Sources', ...d }), items = clean(d.items), two = items.length > 7, half = two ? Math.ceil(items.length / 2) : items.length, gap = 40, w = two ? (b.w - gap) / 2 : b.w * 0.92;
    const parts = two ? [items.slice(0, half), items.slice(half)] : [items], paras = parts.map((p, k) => p.map((i, n) => s.para(i.parts.filter(has).join('. '), { bullet: `${k * half + n + 1}.`, indent: 1.7, before: 0.5 })));
    const size = common(s, paras.map((p) => ({ paras: p, w, h: b.h })), { max: 18, min: 12, step: 0.5, font: s.theme.body });
    paras.forEach((p, k) => s.text(p, { x: b.x + k * (w + gap), y: b.y, w, h: b.h, size, role: 'refs' }));
  },

  poster(s, d) { require('./poster').poster(s, d); },
};
LAYOUTS.funnel = (s, d) => LAYOUTS.pyramid(s, { ...d, kind: 'funnel' });

/** The unit that every cell of a chart carries, when none was given: "41 %", "€20". */
function shared(rows) {
  const all = rows.flatMap((r) => r.slice(1)).filter(has).map((v) => v.replace(/[\d.,\s\u00a0−-]/g, ''));
  return all.length && all.every((u) => u === all[0]) ? all[0] : '';
}

/** Heads and texts of things beside each other: one size for all heads, one for all texts. */
function pair(s, items, w, h, { head, text }) {
  const big = common(s, items.map((i) => ({ paras: [s.para(i.parts[0] || '')], w, h: 78 })), { max: head, min: 15, font: s.theme.head, b: true }), headH = Math.max(...items.map((i) => s.measure([s.para(i.parts[0] || '')], { w, size: big, font: s.theme.head, b: true }).h));
  return [big, common(s, items.filter((i) => has(i.parts[1])).map((i) => ({ paras: [s.para(i.parts[1])], w, h: h - headH - 8 })), { max: text, min: 14, step: 0.5, font: s.theme.body }), headH];
}

/** Which of these is to be lifted out: its name or its number. */
function marks(d, names) {
  if (!has(d.mark)) return -1;
  const want = plain(d.mark).toLowerCase(), at = names.findIndex((n) => plain(n).toLowerCase() === want), near = names.findIndex((n) => plain(n).toLowerCase().includes(want));
  return at >= 0 ? at : near >= 0 && !/^\d$/.test(want) ? near : /^\d$/.test(want) && Number(want) >= 1 && Number(want) <= names.length ? Number(want) - 1 : -1;
}

// What a layout has to have, so that a slip is told before anything is drawn: [fields], items from-to, groups from-to, rows from
const NEEDS = {
  cover: { fields: ['title'] }, section: { fields: ['title'] }, statement: { fields: ['title'] }, points: { fields: ['title'], items: [2, 7] }, columns: { fields: ['title'], parts: [2, 4] }, compare: { fields: ['title'], groups: [2, 2] }, figures: { fields: ['title'], items: [1, 4] },
  chart: { fields: ['title'], rows: 3 }, table: { fields: ['title'], rows: 2 }, steps: { fields: ['title'], items: [3, 6] }, timeline: { fields: ['title'], items: [3, 6] }, cycle: { fields: ['title'], items: [3, 6] }, matrix: { fields: ['title'], groups: [4, 4] }, pyramid: { fields: ['title'], items: [3, 6] }, funnel: { fields: ['title'], items: [3, 6] },
  tree: { fields: ['title'], items: [1, 5] }, flow: { fields: ['title'], items: [2, 14] }, quote: { fields: ['text'] }, picture: { fields: ['picture'] }, agenda: { fields: ['title'], items: [2, 12] }, plan: { fields: ['title'], parts: [2, 9] }, team: { fields: ['title'], items: [2, 8] }, formula: { fields: ['title', 'text'] }, quiz: { fields: ['title'], items: [2, 6] }, code: { fields: ['title'] }, close: { fields: ['title'] }, sources: { items: [1, 16] }, poster: { fields: ['title'], groups: [3, 12] },
};

module.exports = { LAYOUTS, NEEDS, M, BODY, frame, grid, marks, listed, common, has, clean, settle };
