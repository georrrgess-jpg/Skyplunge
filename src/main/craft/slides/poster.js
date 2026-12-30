'use strict';
// One large sheet for a conference: who, what was found in one sentence that can be read from across the hall, and the rest in
// columns. The blocks are dealt out in their order so that the columns end at about the same height, and the text is as large
// as the sheet allows.
const { number, plain } = require('./source');

const has = (x) => !!(x && String(x).trim());

function poster(s, d) {
  const { W, H } = s, u = W / 100, M = 3.2 * u, upright = H > W, cols = upright ? 2 : Math.min(3, d.groups.length), gap = 2.4 * u, w = (W - 2 * M - gap * (cols - 1)) / cols;
  // The head, on a dark ground.
  s.shape('rect', 0, 0, W, 1, { fill: 'deep', role: 'card' });
  const band = s.all.at(-1);
  s.on('deep');
  const t = s.text(d.title, { x: M, y: M, w: W - 2 * M - (upright ? 0 : 20 * u), h: 11 * u, max: 4.1 * u, min: 2.4 * u, step: 2, font: 'head', ph: 'title', role: 'title', lead: 0.98, balance: true, snug: true });
  const by = [d.by, d.sub].filter(has), low = by.length ? s.text(by.map((x, i) => s.para(x, i ? { color: 'soft', before: 0.2 } : { b: true })), { x: M, y: t.y + t.h + 1 * u, w: W - 2 * M - (upright ? 0 : 20 * u), h: 5 * u, max: 1.45 * u, min: 1.1 * u, snug: true, role: 'by' }) : t;
  if (!upright) s.art(d.art, W - M - 16 * u, M, 16 * u, Math.max(7 * u, low.y + low.h - M), { seed: d.title });
  band.h = low.y + low.h + M * 0.8;
  let top = band.h;
  // What was found.
  if (has(d.say)) {
    s.on('accent');
    s.shape('rect', 0, top, W, 1, { fill: 'ground', role: 'card' });
    const strip = s.all.at(-1), say = s.text(d.say, { x: M, y: top + 1.2 * u, w: W - 2 * M, h: 8 * u, max: upright ? 3.1 * u : 2.5 * u, min: 1.8 * u, font: 'head', role: 'statement', lead: 1.02, balance: true, snug: true });
    strip.h = say.h + 2.4 * u;
    top += strip.h;
  }
  s.on('bg');
  const foot = has(d.source) ? 2.6 * u : 0, y0 = top + 2.4 * u, room = H - M - foot - y0;
  const paras = (g) => [...String(g.text || '').split('\n').filter(has).map((x, i) => s.para(x, i ? { before: 0.5 } : {})), ...g.items.map((i) => (has(i.parts[1]) ? s.para(`**${i.parts[0]}** ${i.parts.slice(1).filter(has).join('. ')}`, { bullet: '•', indent: 0.95, before: 0.4 }) : s.para(i.parts[0], { bullet: '•', indent: 0.95, before: 0.4 })))];
  const shown = (g) => (g.rows?.length > 2 ? 'chart' : has(g.picture) ? 'picture' : '');
  const measure = (g, size, stretch) => { const head = s.measure([s.para(g.head)], { w, size: size * 1.45, font: s.theme.head, b: true }).h + size * 1.05, big = has(g.figure) ? size * 4.4 : 0, p = paras(g), text = p.length ? s.measure(p, { w, size, font: s.theme.body, lead: 1.08 }).h : 0; return { head, big, text, vis: shown(g) ? w * (g.kind === 'pie' || g.kind === 'doughnut' ? 0.5 : 0.52) * stretch + size : 0, p }; };
  const total = (m) => m.head + m.big + m.text + m.vis;
  /** Deals the blocks out in their order: the smallest height at which they fit into so many columns. */
  const deal = (size, stretch) => {
    const m = d.groups.map((g) => measure(g, size, stretch)), space = size * 1.9;
    let lo = Math.max(...m.map(total)), hi = m.reduce((a, x) => a + total(x) + space, 0), best = null;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2, out = [[]];
      let h = 0;
      m.forEach((x, i) => { const more = total(x) + (out.at(-1).length ? space : 0); if (h + more > mid + 0.5 && out.at(-1).length) { out.push([i]); h = total(x); } else { out.at(-1).push(i); h += more; } });
      if (out.length <= cols) { best = { out, h: mid }; hi = mid; } else lo = mid;
    }
    return { ...best, m, space };
  };
  // Words first: a chart may shrink a little before the text gets smaller than can be read from an arm's length.
  let size = 1.75 * u, stretch = 1, got = deal(size, 1);
  while (got.h > room && size > 1.2 * u) got = deal((size -= 0.03 * u), 1);
  while (got.h > room && stretch > 0.7) got = deal(size, (stretch -= 0.04));
  while (got.h > room && size > 0.9 * u) got = deal((size -= 0.03 * u), stretch);
  got.out.forEach((list, c) => {
    // What a column has left over goes into its charts and pictures.
    const seen = list.filter((i) => got.m[i].vis), left = room - list.reduce((a, i) => a + total(got.m[i]), 0) - got.space * 1.4 * (list.length - 1);
    if (left > 0) for (const i of seen) got.m[i].vis += Math.min(left / seen.length, w * 0.42);
    const x = M + c * (w + gap), used = list.reduce((a, i) => a + total(got.m[i]), 0), space = list.length > 1 ? Math.min(got.space * 2.4, (room - used) / (list.length - 1)) : 0;
    let y = y0;
    list.forEach((i) => {
      const g = d.groups[i], m = got.m[i];
      s.line(x, y, x + w, y, { color: 'a1', wide: u * 0.16 });
      s.text(g.head, { x, y: y + size * 0.5, w, h: m.head - size * 0.5, size: size * 1.45, font: 'head', b: true, color: 'a1', role: 'head' });
      let at = y + m.head;
      if (has(g.figure)) { const [value, what = ''] = g.figure.split('|').map((v) => v.trim()), v = s.text(value, { x, y: at, w: w * 0.5, h: size * 4, max: size * 3.6, min: size * 1.6, step: 2, font: 'head', color: 'a1', role: 'figure', lead: 0.95 }), wide = s.measure(v.paras, { w: w * 0.5, size: v.size, font: v.face, b: v.b }).wide; v.w = Math.min(v.w, wide + size * 0.8); s.text(what, { x: x + wide + size, y: at, w: w - wide - size, h: size * 3.8, max: size * 1.1, min: size * 0.8, valign: 'm', role: 'text' }); at += m.big; }
      if (m.p.length) { s.text(m.p, { x, y: at, w, h: m.text + 2, size, role: 'text', lead: 1.08 }); at += m.text; }
      const vis = m.vis - size;
      if (shown(g) === 'chart') {
        const [head, ...rows] = g.rows, names = head.slice(1), kind = (g.kind || 'column').toLowerCase(), values = names.map((_, k) => rows.map((r) => number(r[k + 1])));
        if (has(g.y)) s.text(g.y, { x, y: at + size * 0.8, w, h: size, size: size * 0.76, color: 'soft', role: 'axis' });
        s.add({ t: 'chart', x, y: at + size * (has(g.y) ? 1.8 : 1), w, h: vis - size * (has(g.y) ? 1.1 : 0.3), kind, xy: /scatter/.test(kind), cats: rows.map((r) => plain(r[0])), names: names.map(plain), series: values, unit: g.unit || '', mark: has(g.mark) ? (names.length > 1 ? names : rows.map((r) => r[0])).findIndex((n) => plain(n).toLowerCase() === plain(g.mark).toLowerCase()) : -1, c: s.c, face: s.theme.body, size: size * 0.8, lang: s.lang, places: Math.max(0, ...rows.flatMap((r) => r.slice(1)).map((v) => (/[.,](\d{1,2})(?!\d)/.exec(v || '')?.[1].length || 0))), alt: `${kind} chart: ${plain(g.head)}` });
      } else if (shown(g) === 'picture') s.photo(g.picture, x, at + size, w, vis);
      y += total(m) + space;
    });
  });
  if (foot) s.text(d.source, { x: M, y: H - M - foot + 0.8 * u, w: W - 2 * M, h: foot, max: 1.05 * u, min: 0.8 * u, color: 'soft', role: 'source', valign: 'b' });
  if (got.h > room + 2) s.all.at(-1).over = true;
}

module.exports = { poster };
