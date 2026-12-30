'use strict';
// What hangs on what in a workbook: which cells a formula reads, which formulas read a cell, and where a chain bites its
// own tail. All other checks and pictures build on this.
const { spot, at, meet, LAST_ROW, LAST_COLUMN } = require('./refs');
const { walk, box } = require('./formula');

const WIDE = 60; // a range over more columns than that is kept by itself, not by its columns
/** Functions whose cells are only known while they run. Whatever hangs on them is said to be out of reach. */
const LOOSE = new Set(['INDIRECT', 'OFFSET']);

class Model {
  constructor(book) {
    Object.assign(this, book);
    this.book = book;
    this.read = new Map(); // cell -> what it reads
    this.formulaCells = [];
    for (const s of this.sheets) for (const c of s.cells.values()) if (c.f !== undefined) this.formulaCells.push(c);
    this.formulaCells.sort((a, b) => a.n - b.n || a.r - b.r || a.c - b.c);
    this.names = new Map();
    for (const n of book.names) this.names.set(`${n.sheet ?? ''}!${n.name.toLowerCase()}`, n);
    this.index = null;
  }
  cell(n, r, c) { return this.sheets[n]?.cells.get(spot(r, c)); }
  sheetAt(name) { return this.bySheet.get(name.toLowerCase()); }

  /** A place in a formula as boxes on sheets. @returns [{ n, r1, r2, c1, c2, whole }], [{ link }] for another file, or [{ bad }] */
  places(node, home) {
    const { sheet } = node;
    let from = home.n, to = home.n;
    if (sheet !== undefined) {
      const other = /^(?:.*)\[(\d+|[^\]]+)\]/.exec(sheet);
      if (other) return [{ link: /^\d+$/.test(other[1]) ? Number(other[1]) : other[1] }];
      const [a, b] = this.bySheet.has(sheet.toLowerCase()) ? [sheet, sheet] : sheet.split(':');
      from = this.sheetAt(a);
      to = b === undefined ? from : this.sheetAt(b);
      if (from === undefined || to === undefined) return [{ bad: true }];
    }
    const b = box(node), out = [];
    for (let n = Math.min(from, to); n <= Math.max(from, to); n++) {
      const s = this.sheets[n];
      // A whole column is a million cells; only what is filled in can matter.
      out.push({ n, ...b, ...(b.r2 === LAST_ROW && { r2: Math.max(b.r1, s.h), whole: true }), ...(b.c2 === LAST_COLUMN && { c2: Math.max(b.c1, s.w), whole: true }) });
    }
    return out;
  }
  named(node, home) {
    const own = node.sheet === undefined ? home.n : this.sheetAt(node.sheet), low = node.v.toLowerCase();
    return this.names.get(`${own}!${low}`) || this.names.get(`!${low}`);
  }
  /** Table1[Price], [@Price], Table1[[#Totals],[Price]] */
  table(node, home) {
    const t = node.v ? this.tables.find((x) => x.name.toLowerCase() === node.v.toLowerCase()) : this.tables.find((x) => x.sheet === home.n && home.r >= x.r1 && home.r <= x.r2 && home.c >= x.c1 && home.c <= x.c2);
    if (!t) return null;
    const s = node.table || '[]', words = s.slice(1, -1), parts = [...s.matchAll(/#(All|Data|Headers|Totals|This Row)/gi)].map((m) => m[1].toLowerCase());
    let first = t.r1 + t.head, last = t.r2 - t.total;
    if (parts.includes('all')) (first = t.r1), (last = t.r2);
    else if (parts.includes('this row') || /^\[?@/.test(words) || words.startsWith('@')) first = last = home.r;
    else if (parts.includes('headers')) (first = t.r1), (last = parts.includes('data') ? last : t.r1);
    else if (parts.includes('totals')) (last = t.r2), (first = parts.includes('data') ? first : t.r2);
    const rest = words.replace(/\[#[^\]]*\]/g, '').replace(/^#.*$/, '').replace(/^\s*,\s*/, '').replace(/^@/, ''), cols = rest ? (/^\[/.test(rest) ? [...rest.matchAll(/\[((?:'.|[^\]'])*)\]/g)].map((m) => m[1]) : [rest]).map((x) => x.replace(/^@/, '').replace(/'(.)/g, '$1').trim()).filter(Boolean) : [];
    const n = cols.map((x) => t.columns.findIndex((y) => y.toLowerCase() === x.toLowerCase()));
    if (n.includes(-1)) return null;
    return { n: t.sheet, r1: first, r2: last, c1: t.c1 + (n.length ? Math.min(...n) : 0), c2: n.length ? t.c1 + Math.max(...n) : t.c2, table: t.name };
  }

  /** The one box that two ranges with a blank between them have in common, null when they share none, undefined when it can't be told. */
  cross(node, home) {
    const one = (x) => {
      if (x.k === 'group') return one(x.a);
      if (x.k === 'cross') return this.cross(x, home);
      if (x.k === 'name') { if (x.table !== undefined) return this.table(x, home) || undefined; const n = this.named(x, home); return n?.tree && n.tree.k !== 'name' ? one(n.tree) : undefined; }
      const all = x.k === 'ref' ? this.places(x, home) : [];
      return all.length === 1 && all[0].n !== undefined ? all[0] : undefined;
    };
    const a = one(node.a), b = one(node.b);
    return a === undefined || b === undefined ? undefined : a && b && meet(a, b);
  }
  /** All that a formula reads. @returns [{ n, r1, r2, c1, c2, node, fn }], also { link }, { bad } and { loose } */
  reads(cell, tree = cell.tree) {
    const own = tree === cell.tree;
    if (own && this.read.has(cell)) return this.read.get(cell);
    const out = [];
    const go = (t, deep) => walk(t, (node, up) => {
      if (node.k === 'cross') {
        const both = this.cross(node, cell);
        if (both) out.push({ ...both, node, up });
        if (both !== undefined) return false;
      } else if (node.k === 'ref') for (const p of this.places(node, cell)) out.push({ ...p, node, up, ...(deep && { by: deep }) });
      else if (node.k === 'err' && node.v === '#REF!') out.push({ bad: true, node });
      else if (node.k === 'fn' && LOOSE.has(node.name)) out.push({ loose: true, node });
      else if (node.k === 'name') {
        if (node.table !== undefined) {
          const p = this.table(node, cell);
          out.push(p ? { ...p, node, up } : { unknown: true, node });
        } else {
          const n = this.named(node, cell);
          if (!n?.tree) out.push({ unknown: true, node });
          else if ((deep?.length || 0) < 8) go(n.tree, [...(deep || []), n.name]);
        }
      }
    }, null);
    if (tree) go(tree, null);
    if (own) this.read.set(cell, out);
    return out;
  }

  /** Who reads a cell. Single cells are looked up; ranges are kept by their columns. */
  build() {
    if (this.index) return this.index;
    const one = new Map(), cols = new Map(), wide = [];
    const add = (map, key, x) => { const l = map.get(key); l ? l.push(x) : map.set(key, [x]); };
    for (const cell of this.formulaCells) for (const p of this.reads(cell)) {
      if (p.n === undefined) continue;
      if (p.r1 === p.r2 && p.c1 === p.c2) add(one, p.n * 2e10 + spot(p.r1, p.c1), cell);
      else if (p.c2 - p.c1 < WIDE) for (let c = p.c1; c <= p.c2; c++) add(cols, p.n * 20000 + c, { r1: p.r1, r2: p.r2, cell });
      else wide.push({ ...p, cell });
    }
    // Most ranges end where the others do, so a sorted list ends the search early.
    for (const l of cols.values()) l.sort((a, b) => a.r1 - b.r1);
    return (this.index = { one, cols, wide });
  }
  users({ n, r, c }) {
    const { one, cols, wide } = this.build(), out = new Set(one.get(n * 2e10 + spot(r, c)));
    for (const x of cols.get(n * 20000 + c) || []) {
      if (x.r1 > r) break;
      if (x.r2 >= r) out.add(x.cell);
    }
    for (const x of wide) if (x.n === n && r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2) out.add(x.cell);
    return out;
  }
  /** Every formula that hangs on these cells, near ones first. @returns a Map of cell -> how many steps away; .more when there are more */
  after(cells, most = 20000) {
    const out = new Map(), line = cells.map((c) => [c, 0]), seen = new Set(cells);
    for (let i = 0; i < line.length; i++) {
      const [cell, d] = line[i];
      for (const u of this.users(cell)) {
        if (seen.has(u)) continue;
        seen.add(u);
        out.set(u, d + 1);
        if (out.size >= most) { out.more = true; return out; }
        line.push([u, d + 1]);
      }
    }
    return out;
  }
  /** The filled cells of a place. */
  *filled({ n, r1, r2, c1, c2 }) {
    const { cells } = this.sheets[n];
    if ((r2 - r1 + 1) * (c2 - c1 + 1) > cells.size * 4) {
      for (const [k, cell] of cells) { const { r, c } = at(k); if (r >= r1 && r <= r2 && c >= c1 && c <= c2) yield cell; }
      return;
    }
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const cell = cells.get(spot(r, c)); if (cell) yield cell; }
  }

  /** Rings of formulas that wait for each other, by Tarjan's way without recursion. @returns { rings: [[cell]], whole: false when there was too much to follow } */
  rings() {
    const num = new Map(), low = new Map(), stack = [], on = new Set(), rings = [];
    let n = 0, steps = 0;
    const rows = new Map(); // the formulas of a column in order, so that a range finds its own at once
    for (const c of this.formulaCells) { const k = c.n * 20000 + c.c, l = rows.get(k); l ? l.push(c) : rows.set(k, [c]); }
    const first = (l, r) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; l[m].r < r ? (a = m + 1) : (b = m); } return a; };
    const next = (cell) => {
      const out = new Set();
      for (const p of this.reads(cell)) {
        if (p.n === undefined) continue;
        for (let c = p.c1; c <= Math.min(p.c2, this.sheets[p.n].w); c++) {
          const l = rows.get(p.n * 20000 + c);
          if (l) for (let i = first(l, p.r1); i < l.length && l[i].r <= p.r2; i++) out.add(l[i]), steps++;
        }
      }
      return [...out];
    };
    for (const root of this.formulaCells) {
      if (num.has(root)) continue;
      const work = [];
      const enter = (cell) => { num.set(cell, ++n); low.set(cell, n); stack.push(cell); on.add(cell); work.push({ cell, to: next(cell), i: 0 }); };
      enter(root);
      while (work.length) {
        if (steps > 2e7) return { rings, whole: false };
        const w = work.at(-1);
        if (w.i < w.to.length) {
          const t = w.to[w.i++];
          if (!num.has(t)) enter(t);
          else if (on.has(t)) low.set(w.cell, Math.min(low.get(w.cell), num.get(t)));
          continue;
        }
        work.pop();
        if (work.length) low.set(work.at(-1).cell, Math.min(low.get(work.at(-1).cell), low.get(w.cell)));
        if (low.get(w.cell) !== num.get(w.cell)) continue;
        const ring = [];
        for (let t; t !== w.cell;) { t = stack.pop(); on.delete(t); ring.push(t); }
        if (ring.length > 1 || w.to.includes(w.cell)) rings.push(ring.reverse());
      }
    }
    return { rings, whole: true };
  }
}
module.exports = { Model, LOOSE };
