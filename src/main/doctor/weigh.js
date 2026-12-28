'use strict';
// How much hangs on a finding: what the results would be without it, and which numbers and how many cells build on it.
// The biggest come first.
const { effect, UNKNOWN, isErr } = require('./calc');
const { isSum } = require('./checks');
const { relative } = require('./formula');

/** Edits as the calculation wants them. */
const plan = (option) => new Map((option?.edits || []).map((e) => [e.cell, e.tree ? { tree: e.tree } : { v: e.v ?? null }]));
const rowsShown = (option, model) => (option?.show?.lines && option.show.dir === 'r' ? new Set(option.show.lines.map((r) => `${option.show.n}:${r}`)) : null) || (void model, null);

/** The results that a reader would look at: totals, and formulas that nothing else builds on. */
function ends(model, labels, among) {
  const out = [], like = (c) => [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => { const x = model.cell(c.n, c.r + a, c.c + b); return x?.tree && c.tree && relative(x.tree, x.r, x.c) === relative(c.tree, c.r, c.c); });
  for (const c of among) {
    if (typeof c.v !== 'number' || model.sheets[c.n].hidden || c.look.kind === 'date') continue;
    const last = !model.users(c).size, total = labels.total(c), sum = isSum(c);
    if (last || total || sum) out.push({ c, total, sum, rank: (total ? 4 : 0) + (last ? 2 : 0) + (sum ? 1 : 0) + (c.look.kind === 'money' ? 2 : 0) });
  }
  // One line of many in a table is no result, as long as there are others.
  const real = out.filter((x) => x.total || x.sum || !like(x.c));
  return (real.length ? real : out).sort((a, b) => b.rank - a.rank || Math.abs(b.c.v) - Math.abs(a.c.v)).map((x) => x.c);
}

function weigh(model, labels, found) {
  for (const f of found) {
    const base = f.kind === 'hidden' ? f.parts || f.cells : f.cells, after = model.after(base.slice(0, 3000));
    f.depends = [...after.keys()].filter((c) => !f.cells.includes(c));
    f.count = f.depends.length;
    f.more = !!after.more;
    const last = ends(model, labels, [...f.cells.filter((c) => c.f !== undefined), ...f.depends]), best = [];
    f.hang = last.reduce((m, c) => Math.max(m, Math.abs(c.v)), 0);
    f.change = null;
    if (f.kind === 'hidden' && f.parts) { // how much of the result one does not see
      const seen = new Map(f.cells.map((u) => [u, model.reads(u).flatMap((p) => (p.n === undefined ? [] : f.parts.filter((c) => c.n === p.n && c.r >= p.r1 && c.r <= p.r2 && c.c >= p.c1 && c.c <= p.c2))).reduce((s, c) => s + c.v, 0)]));
      const [cell, v] = [...seen].sort((a, b) => (b[0].look.kind === 'money') - (a[0].look.kind === 'money') || Math.abs(b[1]) - Math.abs(a[1]))[0];
      f.change = Math.abs(v);
      f.share = cell;
      f.money = cell.look.kind === 'money';
    } else if (f.off !== undefined) {
      f.change = Math.abs(f.off);
      f.money = f.near[0]?.look.kind === 'money' || f.cells[0].look.kind === 'money';
    }
    const option = f.options.find((o) => o.edits.length);
    if (option && f.kind !== 'hidden') {
      const got = effect(model, plan(option), { shown: rowsShown(option, model) });
      for (const c of [...last, ...f.cells]) {
        const x = got.get(c);
        if (!x || x.now === UNKNOWN || typeof x.now !== 'number' || (typeof x.was !== 'number' && x.was !== null && !isErr(x.was))) continue;
        const d = x.now - (typeof x.was === 'number' ? x.was : 0);
        if (Math.abs(d) > 1e-9 * Math.max(1, Math.abs(x.now))) best.push({ c, d, was: x.was, now: x.now });
      }
      const seen = best.filter((b) => b.c.look.kind !== 'date' && b.c.look.kind !== 'percent' && last.includes(b.c)), top = (seen.length ? seen : best.filter((b) => b.c.look.kind !== 'date')).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      if (top) (f.change = Math.abs(top.d)), (f.top = top), (f.money = top.c.look.kind === 'money');
      else if (f.off === undefined) f.change = [...got.values()].some((x) => x.now === UNKNOWN) ? null : 0;
    }
    f.money ||= last.some((c) => c.look.kind === 'money');
  }
  // First what makes a result wrong now, by its size. Then what only could, by how much and how many hang on it.
  const live = (f) => f.change > 0 || f.kind === 'ring' || (f.kind === 'error' && f.count > 0), size = (f) => (f.change > 0 ? f.change : f.hang) || 0;
  const tier = (f) => (f.eye || (f.kind === 'hidden' && !f.parts) ? 2 : live(f) ? 0 : f.change === null ? 1 : 2);
  found.sort((a, b) => tier(a) - tier(b) || size(b) - size(a) || b.count - a.count || b.cells.length - a.cells.length);
  found.forEach((f, i) => { f.id = i + 1; f.level = tier(f) === 0 ? (i < 3 ? 'high' : 'mid') : 'low'; });
  return found;
}
module.exports = { weigh, plan, ends, rowsShown };
