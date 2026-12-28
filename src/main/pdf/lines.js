'use strict';
// From letters with their places to text that can be searched, with the way back from each sign to the letters it stands on.
// The same words are put together in two orders: as they lie on the page, and as they stand in the file, since a
// program may have written them in any order.
const FOLD = new Map(Object.entries({ 'ß': 'ß', 'ı': 'i', 'ł': 'l', 'Ł': 'L', 'ø': 'o', 'Ø': 'O', 'đ': 'd', 'Đ': 'D', '‐': '-', '‑': '-', '–': '-', '—': '-', '−': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '„': '"', ' ': ' ', ' ': ' ', ' ': ' ', '­': '' }));
/** One sign without its accent, as one or more plain ones. */
const fold = (c) => {
  if (c >= ' ' && c <= '~') return c;
  if (FOLD.has(c)) return FOLD.get(c);
  return c.normalize('NFKD').replace(/\p{M}/gu, '') || (/\s/.test(c) ? ' ' : '');
};

/** What is needed of a letter: which way it runs, where it begins and ends, how tall it is. */
function lay(g) {
  if (g.lay) return g.lay;
  const [a, b, c] = g.quad, long = Math.hypot(b[0] - a[0], b[1] - a[1]), m = g.m, dir = m ? Math.atan2(m[1], m[0]) : Math.atan2(b[1] - a[1], b[0] - a[0]);
  const cos = Math.cos(dir), sin = Math.sin(dir), tall = Math.hypot(c[0] - b[0], c[1] - b[1]) || long;
  // Along the line, and across it at the foot of the letters.
  const o = m ? [m[4], m[5]] : a, from = Math.min(a[0] * cos + a[1] * sin, b[0] * cos + b[1] * sin);
  return (g.lay = { dir: Math.round((dir * 180) / Math.PI), from, to: from + long, foot: o[1] * cos - o[0] * sin, tall, size: m ? Math.hypot(m[2], m[3]) || tall : tall });
}

/** Letters side by side, cut where a wide gap is. @returns [{ dir, foot, from, to, size, glyphs }] */
function runs(glyphs) {
  const groups = new Map();
  for (const g of glyphs) {
    const l = lay(g);
    if (!Number.isFinite(l.from) || !Number.isFinite(l.foot)) continue;
    if (!groups.has(l.dir)) groups.set(l.dir, []);
    groups.get(l.dir).push(g);
  }
  const out = [];
  for (const [dir, list] of groups) {
    list.sort((p, q) => q.lay.foot - p.lay.foot);
    const rows = [];
    for (const g of list) {
      const row = rows.at(-1);
      if (row && row.foot - g.lay.foot < Math.max(0.6, Math.min(row.size, g.lay.size) * 0.34)) row.list.push(g), (row.size = Math.max(row.size, g.lay.size));
      else rows.push({ foot: g.lay.foot, size: g.lay.size, list: [g] });
    }
    for (const row of rows) {
      row.list.sort((p, q) => p.lay.from - q.lay.from || p.order - q.order);
      let now = null;
      for (const g of row.list) {
        if (now && g.lay.from - now.to > Math.max(1, Math.min(now.size, g.lay.size)) * 1.5 && g.text.trim()) now = null;
        if (!now) out.push((now = { dir, foot: row.foot, from: g.lay.from, to: g.lay.to, size: 0, glyphs: [] }));
        now.glyphs.push(g);
        now.to = Math.max(now.to, g.lay.to);
        now.size = Math.max(now.size, g.lay.size);
      }
    }
  }
  return out;
}

class Flow {
  constructor() { this.parts = []; this.map = []; this.last = null; }
  put(s, g) { for (const c of s) for (const f of fold(c)) this.parts.push(f), this.map.push(g); }
  gap(s) { if (this.parts.length && !/\s/.test(this.parts.at(-1))) this.parts.push(s), this.map.push(null); }
  /** @param loose how far apart the letters of a word stand, for words that are set wide */
  add(g, loose = 0) {
    const l = lay(g), p = this.last;
    if (p) {
      // The same letter printed twice, a little beside itself, is one letter that was meant to be bold.
      if (g.text && g.text === p.text && Math.abs(l.from - p.lay.from) < l.size * 0.12 && Math.abs(l.foot - p.lay.foot) < l.size * 0.12) return void (this.twins ||= []).push([p, g]);
      if (p.lay.dir !== l.dir || Math.abs(l.foot - p.lay.foot) > l.size * 0.5) this.gap('\n');
      else if (l.from - p.lay.to > l.size * 1.5 || l.from < p.lay.from - l.size) this.gap('\t');
      else if (l.from - p.lay.to > l.size * 0.16 + loose) this.gap(' ');
    }
    this.put(g.text, g);
    if (g.text) this.last = g;
  }
  done() { this.text = this.parts.join(''); return this; }
}

/** How far apart the letters of a line stand that is set wide, such as “T R A C K”, or 0. */
function wide(run) {
  const gaps = [];
  for (const [i, g] of run.glyphs.entries()) {
    const p = run.glyphs[i - 1];
    if (p && p.text.trim() && g.text.trim()) gaps.push(g.lay.from - p.lay.to);
  }
  const usual = gaps.sort((a, b) => a - b)[gaps.length >> 1] || 0;
  return gaps.length > 2 && usual > run.size * 0.12 && usual < run.size * 1.2 ? usual : 0;
}

/** @returns [Flow], each { text, map } where map[i] is the letter that sign i stands on */
function flows(glyphs) {
  const seen = glyphs.filter((g) => g.text && Number.isFinite(g.quad[0][0]) && Number.isFinite(g.quad[2][1]));
  const list = runs(seen).sort((a, b) => a.dir - b.dir || b.foot - a.foot || a.from - b.from), out = [];
  // Lines one below the other that share their breadth run on into each other: a paragraph, an address, a cell.
  const taken = new Set();
  for (const [i, first] of list.entries()) {
    if (taken.has(first)) continue;
    const flow = new Flow();
    let run = first, k = i;
    while (run) {
      taken.add(run);
      for (const g of run.glyphs) flow.add(g);
      let next = null;
      for (let j = k + 1; j < list.length; j++) {
        const r = list[j];
        if (r.dir !== run.dir || run.foot - r.foot > run.size * 2.3) break;
        if (taken.has(r) || run.foot - r.foot < run.size * 0.3) continue;
        if (Math.min(r.to, run.to) - Math.max(r.from, run.from) > Math.min(r.size, run.size) * 0.8 && Math.abs(r.from - run.from) < run.size * 9) { next = r; k = j; break; }
      }
      run = next;
      flow.last = null;
      if (run) flow.gap('\n');
    }
    out.push(flow.done());
  }
  // Letters that are set wide look like words of one letter each. They are read as whole words as well.
  for (const run of list) {
    const loose = wide(run);
    if (!loose) continue;
    const flow = new Flow();
    for (const g of run.glyphs) flow.add(g, loose);
    out.push(flow.done());
  }
  // Whole lines from left to right, for a word and what stands behind it in the next cell.
  const across = new Flow();
  let foot = null;
  for (const r of list) {
    if (foot !== null) across.last = null, across.gap(foot.dir === r.dir && Math.abs(foot.foot - r.foot) < r.size * 0.4 ? '\t' : '\n');
    for (const g of r.glyphs) across.add(g);
    foot = r;
  }
  out.push(across.done());
  const order = new Flow();
  for (const g of [...seen].sort((a, b) => a.order - b.order)) order.add(g);
  out.push(order.done());
  return out;
}
/** The text of a page as one would read it. */
const textOf = (glyphs) => (glyphs.length ? flows(glyphs).at(-2).text : '');

/** Letters that belong together, as few boxes in the points of the page. Letters that run askew get one box each. */
function boxes(glyphs) {
  const out = [], rest = [];
  for (const r of runs(glyphs)) {
    if (((r.dir % 90) + 90) % 90 === 0) out.push(r.glyphs);
    else for (const g of r.glyphs) rest.push([g]);
  }
  return [...out, ...rest].map((list) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const g of list) for (const [x, y] of g.quad) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    return { x0, y0, x1, y1 };
  });
}

module.exports = { flows, textOf, boxes, runs, lay, fold };
