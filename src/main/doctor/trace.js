'use strict';
// "Why is this number so high?": from a result back to the cells it comes from, along the largest shares, until typed
// numbers are reached. It names findings that lie on the way.
const { read: cellAt, spot, name } = require('./refs');
const { isSum, SUMS } = require('./checks');
const { Calc, UNKNOWN, alike } = require('./calc');
const { shape } = require('./formula');
const { said } = require('./copy');

const DEEP = 6, WIDE = 5;

/** What a formula adds up, each with its share. @returns [{ cell or text, v }] or null for formulas that do not add */
function shares(session, cell, calc) {
  const { model } = session, out = [];
  const value = (t) => { try { return calc.single(calc.run(t, cell), cell); } catch { return UNKNOWN; } };
  let ok = true;
  const add = (t, sign) => {
    if (!ok) return;
    if (t.k === 'group') return add(t.a, sign);
    if (t.k === 'bin' && (t.op === '+' || t.op === '-')) { add(t.a, sign); return add(t.b, t.op === '-' ? -sign : sign); }
    if (t.k === 'un' && (t.op === '-' || t.op === '+')) return add(t.a, t.op === '-' ? -sign : sign);
    if (t.k === 'fn' && ['SUM', 'SUBTOTAL'].includes(t.name)) {
      for (const a of t.name === 'SUM' ? t.args : t.args.slice(1)) {
        const places = a.k === 'ref' || a.k === 'name' ? model.reads(cell, a).filter((p) => p.n !== undefined) : null;
        if (!places) { add(a, sign); continue; }
        for (const p of places) for (const c of model.filled(p)) if (typeof c.v === 'number') out.push({ cell: c, v: sign * c.v });
      }
      return;
    }
    const one = t.k === 'ref' || t.k === 'name' ? model.reads(cell, t).filter((p) => p.n !== undefined) : [];
    if (one.length === 1 && one[0].r1 === one[0].r2 && one[0].c1 === one[0].c2) { const c = model.cell(one[0].n, one[0].r1, one[0].c1); if (typeof c?.v === 'number') out.push({ cell: c, v: sign * c.v }); return; }
    const v = value(t);
    typeof v === 'number' ? out.push({ part: t, v: sign * v }) : (ok = false);
  };
  if (!cell.tree) return null;
  add(cell.tree, 1);
  return ok && out.length > 1 ? out : null;
}

/** How a number compares with those beside it, since "high" needs something to compare with. */
function beside(session, cell) {
  const { model, labels } = session, all = [];
  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const l = [];
    for (const s of [1, -1]) for (let i = 1; i <= 24; i++) {
      const c = model.cell(cell.n, cell.r + s * i * dr, cell.c + s * i * dc);
      if (!c || typeof c.v !== 'number' || c.look.kind !== cell.look.kind || (cell.tree && c.tree && shape(c.tree) !== shape(cell.tree)) || !!cell.tree !== !!c.tree) break;
      l.push(c);
    }
    if (l.length > all.length) all.splice(0, all.length, ...l);
  }
  if (all.length < 3) return '';
  const mid = all.map((c) => c.v).sort((a, b) => a - b)[all.length >> 1], ratio = mid ? cell.v / mid : 0;
  void labels;
  return `Its ${all.length} neighbors lie around ${session.shown({ ...cell, v: mid })}${ratio > 1.15 || (ratio > 0 && ratio < 0.85) ? `, so this one is ${ratio >= 1.95 ? `${Number(ratio.toPrecision(2))} times that` : `${Math.round(Math.abs(ratio - 1) * 100)}% ${ratio > 1 ? 'above' : 'below'} that`}` : ', so it is not unusual here'}.`;
}

function node(session, cell, v = cell.v) {
  const f = session.found?.find((x) => x.cells.includes(cell) || (x.kind === 'typed' && x.cells.includes(cell)));
  return { n: cell.n, at: name(cell.r, cell.c), r: cell.r, c: cell.c, sheet: session.model.sheets[cell.n].name, name: session.labels.of(cell) || name(cell.r, cell.c), value: session.shown({ ...cell, v }), typed: cell.f === undefined, f: cell.f === undefined ? '' : `=${cell.f}`.slice(0, 300), ...(f && { finding: { id: f.id, title: f.title } }), hidden: session.model.sheets[cell.n].hidden || session.model.sheets[cell.n].rows.has(cell.r) || session.model.sheets[cell.n].cols.has(cell.c) };
}

function why(session, n, where) {
  const { model } = session, p = typeof where === 'string' ? cellAt(where) : where, start = p && model.sheets[n]?.cells.get(spot(p.r, p.c));
  if (!start) throw said('That cell is empty.');
  if (typeof start.v !== 'number') throw said(start.v?.e ? `That cell shows ${start.v.e}, so there is no number to explain.` : 'There is no number in that cell.');
  const calc = new Calc(model, { open: new Set() }), seen = new Set(), sources = [];
  const go = (cell, v, deep) => {
    const out = { ...node(session, cell, v), v };
    if (seen.has(cell)) return { ...out, again: true };
    seen.add(cell);
    if (cell.f === undefined) { sources.push(cell); return out; }
    if (deep >= DEEP) return { ...out, cut: true };
    const parts = shares(session, cell, calc);
    if (parts) {
      const sorted = [...parts].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), total = parts.reduce((s, x) => s + Math.abs(x.v), 0) || 1, top = sorted.slice(0, WIDE), rest = sorted.slice(WIDE), even = parts.length > 3 && Math.abs(sorted[0].v) / total < 1.6 / parts.length;
      out.how = `adds up ${parts.length} values`;
      out.even = even;
      out.from = top.map((x, i) => ({ share: Math.round((Math.abs(x.v) / total) * 100), minus: x.v < 0, ...(x.cell ? (i < 2 || Math.abs(x.v) / total > 0.25 ? go(x.cell, x.cell.v, deep + 1) : { ...node(session, x.cell), v: x.v }) : { name: 'a part of the formula', value: session.shown({ ...cell, v: x.v }), v: x.v, f: '' }) }));
      if (rest.length) out.rest = { n: rest.length, value: session.shown({ ...cell, v: rest.reduce((s, x) => s + x.v, 0) }) };
      return out;
    }
    const reads = [];
    let look = false;
    for (const q of model.reads(cell)) {
      if (q.link !== undefined) { out.outside = true; continue; }
      if (q.n === undefined) continue;
      if (q.r1 === q.r2 && q.c1 === q.c2) { const c = model.cell(q.n, q.r1, q.c1); if (c && !reads.includes(c)) reads.push(c); } else look = true;
    }
    // A lookup points at one cell of its table; that is where the number comes from.
    if (look && cell.tree?.k === 'fn' && !SUMS.has(cell.tree.name)) { try { const v1 = calc.run(cell.tree, cell); if (v1?.ref && v1.ref.r1 === v1.ref.r2 && v1.ref.c1 === v1.ref.c2) { const c = model.cell(v1.ref.n, v1.ref.r1, v1.ref.c1); if (c && alike(c.v, cell.v)) reads.unshift(c), (out.how = 'takes this from a table'); } } catch {} }
    const nums = reads.filter((c) => typeof c.v === 'number' || c.v?.e);
    out.how ||= cell.tree?.k === 'bin' || cell.tree?.k === 'group' ? 'is worked out from' : look ? `reads a range with ${cell.tree?.name || 'a formula'}` : 'takes over';
    out.from = nums.slice(0, WIDE).map((c) => go(c, c.v, deep + 1));
    if (nums.length > WIDE) out.rest = { n: nums.length - WIDE, value: '' };
    if (look && !nums.length) out.cut = true;
    return out;
  };
  const tree = go(start, start.v, 0), found = [], walk = (t) => { if (t.finding && !found.some((x) => x.id === t.finding.id)) found.push({ ...t.finding, at: t.at, sheet: t.sheet }); (t.from || []).forEach(walk); };
  walk(tree);
  // A finding that this number depends on counts as well, also when its share is small.
  for (const f of session.found || []) if (!found.some((x) => x.id === f.id) && (f.depends.includes(start) || f.cells.includes(start)) && !f.eye && found.length < 4) found.push({ id: f.id, title: f.title, at: name(f.cells[0].r, f.cells[0].c), sheet: model.sheets[f.n].name });
  const near = beside(session, start), path = [];
  for (let t = tree; t?.from?.length && path.length < 4;) { t = [...t.from].sort((a, b) => Math.abs(b.v ?? 0) - Math.abs(a.v ?? 0)).find((x) => tree.how?.startsWith('adds') || x) ; path.push(t); if (t.typed) break; }
  const first = tree.from?.[0], words = [`${node(session, start).name} is ${session.shown(start)}.`, near,
    tree.typed ? 'It was typed in; nothing stands behind it.' : tree.how?.startsWith('adds') && tree.from.length < 4 && !tree.rest ? `It is ${tree.from.map((x, i) => `${x.minus ? (i ? 'less ' : 'minus ') : i ? 'and ' : ''}${x.name} (${x.value.replace(x.minus ? /^-/ : /^$/, '')})`).join(' ')}.` : tree.how?.startsWith('adds') ? (tree.even ? `It ${tree.how} of about the same size, the largest is ${first.name} with ${first.value}.` : `It ${tree.how}. ${first.name} alone makes ${first.share}% of it, ${first.value}.`) : tree.from?.length ? `It ${tree.how === 'is worked out from' ? 'is worked out from' : tree.how} ${tree.how === 'takes this from a table' ? `: ${first.name}, ${first.value}` : tree.from.slice(0, 3).map((x) => `${x.name} (${x.value})`).join(' and ')}.`.replace(' :', ':') : tree.outside ? 'It comes from another file.' : 'I can’t follow it any further.',
    path.length > 1 && path.at(-1) !== first && path.at(-1).typed ? `The way ends at ${path.at(-1).at}, ${path.at(-1).name}, where ${path.at(-1).value} was typed in.` : '',
    found.length ? `On the way there is a finding at ${found[0].at}${found[0].sheet === model.sheets[n].name ? '' : ` on “${found[0].sheet}”`}: ${found[0].title.charAt(0).toLowerCase() + found[0].title.slice(1)}.` : ''].filter(Boolean);
  void isSum;
  return { n, at: name(start.r, start.c), tree, found, words: words.join(' ') };
}

/** The cell that somebody means: "B12", "the total for March" or a number that stands there. */
function find(session, words) {
  const { model, labels } = session, text = String(words || '').trim(), plain = text.toLowerCase();
  const m = /(?:^|\s)(?:cell\s+)?\$?([a-z]{1,3}\$?\d{1,7})(?![\w.])/i.exec(text), n0 = model.sheets.findIndex((s) => !s.hidden && plain.includes(s.name.toLowerCase()) && s.name.length > 2);
  if (m) { const n = n0 < 0 ? Math.max(0, model.sheets.findIndex((s) => !s.hidden && s.cells.get(spot(cellAt(m[1])?.r || 0, cellAt(m[1])?.c || 0)))) : n0, p = cellAt(m[1]); if (p && model.sheets[n].cells.get(spot(p.r, p.c))) return { n, at: name(p.r, p.c) }; }
  const want = plain.replace(/[^\p{L}\d.,% ]/gu, ' ').split(/\s+/).filter((w) => w.length > 1 && !/^(?:the|this|that|is|so|high|low|big|large|small|why|number|value|cell|of|for|in|on|and|are|much|does|come|from|where)$/.test(w));
  if (!want.length) return null;
  const amount = /\d[\d.,]*/.exec(plain)?.[0].replace(/[.,]$/, ''), hits = [];
  for (const c of model.sheets.flatMap((s) => (s.hidden ? [] : [...s.cells.values()]))) {
    if (typeof c.v !== 'number') continue;
    const label = labels.of(c).toLowerCase(), same = want.filter((w) => label.includes(w)).length, exact = amount && session.shown(c).replace(/[^\d.,]/g, '') === amount;
    if (same || exact) hits.push({ c, s: (exact ? 6 : 0) + same * 3 + (c.f !== undefined ? 1 : 0) + (isSum(c) ? 1 : 0) + (labels.total(c) ? 1 : 0) });
  }
  hits.sort((a, b) => b.s - a.s || Math.abs(b.c.v) - Math.abs(a.c.v));
  return hits.length ? { n: hits[0].c.n, at: name(hits[0].c.r, hits[0].c.c), sure: hits.length === 1 || hits[0].s > hits[1].s } : null;
}
module.exports = { why, find };
