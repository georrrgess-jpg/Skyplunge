'use strict';
// What wood is sold as, and how the pieces of a plan come out of it with the least left over. The saw takes 3 mm at each
// cut, and the grain runs along the length of every piece.
const KERF = 3.2, IN = 25.4;
const WOODS = {
  pine: { name: 'pine', panel: 'Edge-glued pine board', colour: '#e2bd86', stick: 'Planed pine', outside: true },
  plywood: { name: 'birch plywood', panel: 'Birch plywood', colour: '#dfc79e', stick: 'Planed pine', sheet: true },
  oak: { name: 'oak', panel: 'Edge-glued oak board', colour: '#b88a56', stick: 'Planed oak', outside: true, hard: true },
  mdf: { name: 'MDF', panel: 'MDF', colour: '#c2a580', stick: 'Planed pine', sheet: true, dry: true, plain: true },
  larch: { name: 'larch', panel: 'Larch board', colour: '#c98f5a', stick: 'Planed larch', outside: true },
};
const SAID = { pine: 'pine|spruce|(?<!douglas )fir|soft ?wood', plywood: '(?:birch )?ply(?:wood)?|birch', oak: 'oak|beech|walnut|ash|hard ?wood', mdf: 'mdf|chip ?board|fibre ?board|fiberboard', larch: 'larch|cedar|douglas(?: fir)?' };
/** Just "wood" is pine, but only where no other kind is named: "oak wood" is oak. */
const woodIn = (text) => Object.keys(SAID).find((k) => new RegExp(`\\b(?:${SAID[k]})\\b`, 'i').test(text)) || (/\bwood\b/i.test(text) ? 'pine' : null);

/** What is on the shelf in a shop: [length, width] in mm. Sheets are the same wherever one is, boards are not. */
const SHEETS = { cm: [[2440, 1220], [1220, 1220], [1220, 610], [610, 610]], in: [[96, 48], [48, 48], [48, 24], [24, 24]].map((s) => s.map((v) => v * IN)) };
const PANELS = {
  cm: [800, 1200, 2000, 2500].flatMap((l) => [200, 250, 300, 400, 500, 600, 800].map((w) => [l, w])),
  in: [[96, 5.5], [96, 7.25], [96, 9.25], [96, 11.25], [48, 16], [72, 16], [48, 20], [72, 20], [48, 24], [72, 24], [96, 24], [72, 36]].map((s) => s.map((v) => v * IN)),
};
const LONG = { cm: [2400, 3000], in: [96 * IN, 120 * IN] }; // sticks and planks
/** Thicknesses and cross-sections, by where one shops */
const SIZES = {
  cm: { board: 18, thin: 6, batten: [18, 45], post: [70, 70], small: [45, 45], beam: [45, 95], planks: [[18, 70], [18, 95], [18, 120], [18, 145]] },
  in: { board: 0.75 * IN, thin: 0.25 * IN, batten: [0.75 * IN, 1.5 * IN], post: [3.5 * IN, 3.5 * IN], small: [1.5 * IN, 1.5 * IN], beam: [1.5 * IN, 3.5 * IN], planks: [[0.75, 2.5], [0.75, 3.5], [0.75, 5.5], [0.75, 7.25]].map((s) => s.map((v) => v * IN)) },
};
const NOMINAL = { '0.75x1.5': '1×2', '0.75x2.5': '1×3', '0.75x3.5': '1×4', '0.75x5.5': '1×6', '0.75x7.25': '1×8', '0.75x9.25': '1×10', '0.75x11.25': '1×12', '1.5x1.5': '2×2', '1.5x3.5': '2×4', '3.5x3.5': '4×4' };
const nominal = (a, b) => NOMINAL[`${Number((a / IN).toFixed(2))}x${Number((b / IN).toFixed(2))}`] || null;

/** Lays pieces on one sheet, each cut going right across, as with a saw. @returns { placed: [{ i, x, y, l, w }], rest: [i] } */
function fill([L, W], list, turn) {
  const free = [{ x: 0, y: 0, l: L + KERF, w: W + KERF }], placed = [], rest = [];
  for (const p of list) {
    let best = null;
    for (const [k, f] of free.entries()) for (const [l, w] of turn ? [[p.l, p.w], [p.w, p.l]] : [[p.l, p.w]]) {
      if (l + KERF > f.l + 0.01 || w + KERF > f.w + 0.01) continue;
      const left = Math.min(f.l - l, f.w - w);
      if (!best || left < best.left) best = { k, l, w, left };
    }
    if (!best) { rest.push(p); continue; }
    const f = free.splice(best.k, 1)[0], [l, w] = [best.l + KERF, best.w + KERF];
    placed.push({ i: p.i, x: f.x, y: f.y, l: best.l, w: best.w });
    // The larger of the two leftovers stays in one piece.
    if ((f.l - l) * f.w > f.l * (f.w - w)) free.push({ x: f.x + l, y: f.y, l: f.l - l, w: f.w }, { x: f.x, y: f.y + w, l, w: f.w - w });
    else free.push({ x: f.x + l, y: f.y, l: f.l - l, w }, { x: f.x, y: f.y + w, l: f.l, w: f.w - w });
  }
  return { placed, rest };
}
const ORDERS = [(a, b) => b.w - a.w || b.l - a.l, (a, b) => b.l - a.l || b.w - a.w, (a, b) => b.l * b.w - a.l * a.w];
const area = (l) => l.reduce((s, p) => s + p.l * p.w, 0);

/** Which boards to buy for flat pieces, and where each piece lies on them. @param pieces [{ i, l, w }]  @returns [{ size: [l, w], placed }], or null when one is larger than all that is sold */
function sheets(pieces, sizes, turn = false) {
  let best = null;
  const EACH = 45000; // one more board to carry and to line up is worth some waste
  for (const order of ORDERS) for (const only of [null, ...sizes]) {
    let left = [...pieces].sort(order);
    const out = [];
    while (left.length) {
      let pick = null;
      for (const size of only ? [only] : sizes) {
        const got = fill(size, left, turn);
        if (!got.placed.length) continue;
        const worth = area(got.placed) / (size[0] * size[1] + EACH);
        if (!pick || worth > pick.worth) pick = { size, ...got, worth };
      }
      // What does not fit on this one size goes on one that is large enough.
      if (!pick && only) { for (const size of sizes) { const got = fill(size, left, turn); if (got.placed.length && (!pick || size[0] * size[1] < pick.size[0] * pick.size[1])) pick = { size, ...got }; } }
      if (!pick) return null;
      out.push({ size: pick.size, placed: pick.placed });
      left = pick.rest;
    }
    const cost = out.reduce((s, b) => s + b.size[0] * b.size[1] + EACH, 0);
    if (!best || cost < best.cost) best = { cost, out };
  }
  // A last look at each board: the same pieces may go on a smaller one.
  return best.out.map((b) => { const mine = b.placed.map((p) => pieces.find((q) => q.i === p.i)); for (const size of [...sizes].sort((x, y) => x[0] * x[1] - y[0] * y[1])) { if (size[0] * size[1] >= b.size[0] * b.size[1]) break; for (const order of ORDERS) { const got = fill(size, [...mine].sort(order), turn); if (!got.rest.length) return { size, placed: got.placed }; } } return b; });
}

/** Sticks out of lengths. @returns [{ long, placed: [{ i, x, l }] }] or null */
function sticks(pieces, longs) {
  const run = (long) => {
    const all = [];
    for (const p of [...pieces].sort((a, b) => b.l - a.l)) {
      if (p.l > long) return null;
      let b = all.find((q) => q.used + p.l <= long);
      if (!b) all.push((b = { long, placed: [], used: 0 }));
      b.placed.push({ i: p.i, x: b.used, l: p.l });
      b.used += p.l + KERF;
    }
    return all;
  };
  return longs.map(run).filter(Boolean).sort((a, b) => a.length * a[0].long - b.length * b[0].long)[0]?.map(({ long, placed }) => ({ long, placed })) || null;
}

/**
 * All that has to be bought for the pieces of a plan.
 * @param pieces [{ letter, name, l, w, t, stock: 'board' | 'thin' | 'stick', n }]  @param how { wood, kind: 'cm' | 'in' }
 * @returns { list: [{ name, stock, size: [l, w, t], placed: [{ letter, x, y, l, w }] }], waste: 0 to 1, big: [letters of what no shop has] }
 */
function buy(pieces, { wood = 'pine', kind = 'cm' } = {}) {
  const w = WOODS[wood], groups = new Map(), list = [], big = [];
  for (const p of pieces) { const key = p.stock === 'stick' ? `stick ${p.t.toFixed(2)} ${(p.from || p.w).toFixed(2)}` : `${p.stock} ${p.t.toFixed(2)}`; groups.has(key) ? groups.get(key).push(p) : groups.set(key, [p]); }
  for (const [key, all] of groups) {
    const single = all.flatMap((p) => Array.from({ length: p.n }, () => ({ letter: p.letter, l: p.l, w: p.w }))).map((p, i) => ({ ...p, i })), { stock, t } = all[0];
    if (key.startsWith('stick')) {
      const wide = all[0].from || all[0].w, got = sticks(single, LONG[kind]);
      if (!got) { big.push(...all.map((p) => p.letter)); continue; }
      for (const b of got) list.push({ name: all[0].wood || w.stick, stock, size: [b.long, wide, t], nominal: kind === 'in' ? nominal(Math.min(t, wide), Math.max(t, wide)) : null, placed: b.placed.map((p) => ({ letter: single[p.i].letter, x: p.x, y: 0, l: p.l, w: single[p.i].w })) });
      continue;
    }
    const flat = stock === 'thin' || w.sheet, sizes = flat ? SHEETS[kind] : PANELS[kind], turn = !!w.plain || stock === 'thin'; // without a grain a piece may lie either way
    const fits = single.filter((p) => sizes.some((s) => (p.l <= s[0] && p.w <= s[1]) || (turn && p.w <= s[0] && p.l <= s[1]))), got = fits.length ? sheets(fits, sizes, turn) : [];
    big.push(...new Set(single.filter((p) => !fits.includes(p)).map((p) => p.letter)));
    for (const b of got) {
      const known = kind === 'in' && !flat ? nominal(t, b.size[1]) : null;
      list.push({ name: stock === 'thin' ? 'Thin plywood' : known ? w.panel.replace(/^Edge-glued (.)/, (_, c) => c.toUpperCase()) : w.panel, stock, size: [...b.size, t], nominal: known, placed: b.placed.map((p) => ({ letter: single.find((q) => q.i === p.i).letter, x: p.x, y: p.y, l: p.l, w: p.w })) });
    }
  }
  const used = list.reduce((s, b) => s + area(b.placed), 0), all = list.reduce((s, b) => s + b.size[0] * b.size[1], 0);
  return { list, waste: all ? 1 - used / all : 0, big };
}

module.exports = { WOODS, SIZES, SHEETS, PANELS, LONG, KERF, woodIn, buy, sheets, sticks, nominal };
