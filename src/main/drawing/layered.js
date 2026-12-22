'use strict';
// Places boxes and lines the way a careful person would: everything flows one
// way, lines go around boxes, cross as little as possible and run straight
// where they can. Works downwards; for "to the right" the plane is turned.
const { solve } = require('./simplex');

const GAP = 34; // between neighbours in a layer
const LANE = 13; // between parallel lines
const JOG = 46; // a sideways step shorter than this looks like a mistake
const CLEAR = 20; // from a box to the first line that turns
const PAD = 18; // inside a group

/**
 * @param nodes [{ id, w, h, group?, pointed? }]  pointed: a diamond, whose lines may leave at its sides
 * @param edges [{ id, a, b, label?: { w, h } }]  @param groups [{ id, w, h }] w and h of the title
 * @returns { nodes: Map(id => {x, y}), edges: Map(id => { points: [[x, y]...], label?: {x, y} }), groups: Map(id => {x, y, w, h}), w, h } with centres for boxes
 */
function layered({ nodes, edges, groups = [], right = false, gap = GAP, clear = CLEAR }) {
  const flip = (o) => (right ? { ...o, w: o.h, h: o.w } : o);
  const V = nodes.map((n, i) => ({ ...flip(n), i, real: true, out: [], in: [] }));
  const at = new Map(V.map((v) => [v.id, v]));
  const G = new Map(groups.filter((g) => V.some((v) => v.group === g.id)).map((g) => [g.id, { ...g, title: right ? 0 : g.h, side: right ? g.h : 0, wide: right ? 0 : g.w, tall: right ? g.w : 0 }]));
  V.forEach((v) => G.has(v.group) || (v.group = null));
  const E = edges.filter((e) => at.has(e.a) && at.has(e.b) && e.a !== e.b).map((e) => ({ ...e, a: at.get(e.a), b: at.get(e.b), label: e.label && flip(e.label) }));

  // ------------------------------------------------------------- the layers ---
  // Lines that would close a circle run backwards. Go by the order in which things were written.
  const state = new Map();
  const visit = (v) => {
    const stack = [[v, 0]];
    state.set(v, 1);
    while (stack.length) {
      const top = stack.at(-1), mine = E.filter((e) => e.a === top[0]);
      if (top[1] >= mine.length) {
        state.set(top[0], 2);
        stack.pop();
        continue;
      }
      const e = mine[top[1]++];
      if (state.get(e.b) === 1) e.back = true;
      else if (!state.get(e.b)) {
        state.set(e.b, 1);
        stack.push([e.b, 0]);
      }
    }
  };
  const starts = V.filter((v) => !E.some((e) => e.b === v));
  for (const v of [...starts, ...V]) if (!state.get(v)) visit(v);

  const double = E.some((e) => e.label) ? 2 : 1; // words on a line get a layer of their own
  const down = E.map((e) => (e.back ? { ...e, top: e.b, foot: e.a } : { ...e, top: e.a, foot: e.b }));
  const links = down.map((e) => ({ a: e.top.i, b: e.foot.i, min: double, w: e.back ? 1 : 2 }));
  // Members of a group stay near each other.
  for (const g of G.keys()) {
    const m = V.filter((v) => v.group === g);
    for (const v of m) if (!E.some((e) => e.a.group === g && e.b.group === g && (e.a === v || e.b === v))) (m.loose ||= []).push(v);
  }
  const rank = solve(V.length, links);
  // A box without lines inwards sits right above what it leads to; the simplex saw to it. Only even layers hold boxes.
  V.forEach((v) => (v.layer = Math.round(rank[v.i])));
  if (double === 2) {
    const odd = [...new Set(V.map((v) => v.layer))].some((l) => l % 2);
    if (odd) {
      // Different pieces may have settled on odd layers: move them down by one.
      const comp = pieces(V, E);
      for (const c of comp) if (c.some((v) => v.layer % 2)) c.forEach((v) => (v.layer = v.layer % 2 ? v.layer + 1 : v.layer));
    }
  }
  let depth = Math.max(0, ...V.map((v) => v.layer)) + 1;

  // Long lines pass through the layers in between, as points that take part in everything.
  const all = [...V];
  const point = (e, layer, set = {}) => {
    const p = { i: all.length, w: 0, h: 0, layer, edge: e, out: [], in: [], group: null, ...set };
    all.push(p);
    return p;
  };
  const chains = [];
  for (const e of down) {
    const chain = [];
    const from = e.top.layer, to = e.foot.layer, same = e.top.group && e.top.group === e.foot.group ? e.top.group : null;
    let label = null;
    if (e.label) {
      const odd = [];
      for (let l = from + 1; l < to; l++) if ((l - from) % 2) odd.push(l);
      // Near the box it starts from, where the reader makes the choice.
      label = e.back ? odd.at(-1) : odd[0];
    }
    if (e.back) chain.push(point(e, from, { beside: e.top }));
    else chain.push(e.top);
    for (let l = from + 1; l < to; l++) chain.push(point(e, l, { group: same, ...(l === label ? { w: e.label.w + 10, h: e.label.h, words: true } : {}) }));
    if (e.back) chain.push(point(e, to, { beside: e.foot }));
    else chain.push(e.foot);
    for (let i = 1; i < chain.length; i++) (chain[i - 1].out.push(chain[i]), chain[i].in.push(chain[i - 1]));
    chains.push({ e, chain });
  }

  // ------------------------------------------------- the order in each layer ---
  const layers = Array.from({ length: depth }, () => []);
  const placed = new Set();
  const drop = (v) => {
    const stack = [v];
    while (stack.length) {
      const u = stack.pop();
      if (placed.has(u) || u.beside) continue;
      placed.add(u);
      layers[u.layer].push(u);
      stack.push(...[...u.out].reverse());
    }
  };
  for (const v of [...starts, ...V]) drop(v);
  all.forEach((v) => !v.beside && !placed.has(v) && (placed.add(v), layers[v.layer].push(v)));

  const index = () => layers.forEach((l) => l.forEach((v, i) => (v.at = i)));
  const where = (v) => (v.beside ? v.beside.at + (v.side || 1) * 0.3 : v.at);
  const rows = Array.from({ length: depth }, (_, l) => all.filter((v) => v.layer === l));
  const crossings = () => {
    let n = 0;
    for (const row of rows) {
      const from = [], to = [];
      for (const v of row) for (const u of v.out) (from.push(where(v)), to.push(where(u)));
      for (let i = 0; i < from.length; i++) for (let j = i + 1; j < from.length; j++) if ((from[i] - from[j]) * (to[i] - to[j]) < 0) n++;
    }
    return n;
  };
  const groupAt = new Map([...G.keys()].map((g, i) => [g, i]));
  /** Sorts a layer by a wish for each member. Groups stay together, and in the same order in every layer. */
  const arrange = (layer, wish) => {
    const units = [];
    for (const v of layer) {
      const u = v.group ? units.find((x) => x.group === v.group) : null;
      if (u) u.members.push(v);
      else units.push({ group: v.group, members: [v] });
    }
    for (const u of units) {
      u.members.sort((a, b) => wish(a) - wish(b) || a.at - b.at);
      u.wish = u.members.reduce((s, v) => s + wish(v), 0) / u.members.length;
      u.at = Math.min(...u.members.map((v) => v.at));
    }
    units.sort((a, b) => a.wish - b.wish || a.at - b.at);
    const slots = units.map((u, i) => (u.group ? i : -1)).filter((i) => i >= 0);
    const inOrder = slots.map((i) => units[i]).sort((a, b) => groupAt.get(a.group) - groupAt.get(b.group));
    slots.forEach((s, i) => (units[s] = inOrder[i]));
    return units.flatMap((u) => u.members);
  };
  const orderGroups = () => {
    const mean = new Map();
    for (const g of G.keys()) {
      const m = all.filter((v) => v.group === g && !v.beside);
      mean.set(g, m.reduce((s, v) => s + (v.at + 0.5) / layers[v.layer].length, 0) / (m.length || 1));
    }
    [...G.keys()].sort((a, b) => mean.get(a) - mean.get(b)).forEach((g, i) => groupAt.set(g, i));
  };
  const chooseSides = () => {
    for (const { e, chain } of chains) {
      if (!e.back) continue;
      const [first, last] = [chain[0], chain.at(-1)], inner = chain.slice(1, -1);
      const x = inner.length ? inner.reduce((s, v) => s + v.at, 0) / inner.length : Infinity;
      const mid = (where(e.top) + where(e.foot)) / 2;
      first.side = last.side = inner.length && x < mid ? -1 : 1;
    }
  };
  index();
  layers.forEach((l, i) => (layers[i] = arrange(l, (v) => v.at)));
  index();
  chooseSides();
  const copy = () => ({ layers: layers.map((l) => [...l]), sides: chains.map((c) => c.chain[0].side) });
  let best = copy(), fewest = crossings();
  const mean = (list) => (list.length ? list.reduce((s, v) => s + where(v), 0) / list.length : null);
  const median = (list) => {
    if (!list.length) return null;
    const p = list.map(where).sort((a, b) => a - b), m = p.length >> 1;
    return p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2;
  };
  for (let round = 0, idle = 0; round < 20 && fewest && idle < 9; round++) {
    const downwards = round % 2 === 0, by = round % 4 < 2 ? median : mean;
    if (round % 3 === 2) orderGroups();
    for (let k = 0; k < depth; k++) {
      const l = downwards ? k : depth - 1 - k;
      const wishes = new Map(layers[l].map((v) => [v, by(downwards ? v.in : v.out) ?? v.at]));
      // What hangs beside a box pulls at the box.
      layers[l] = arrange(layers[l], (v) => wishes.get(v));
      layers[l].forEach((v, i) => (v.at = i));
    }
    chooseSides();
    // Swap neighbours while that removes a crossing.
    for (let pass = 0, better = true; better && pass < 4; pass++) {
      better = false;
      for (const l of layers) {
        for (let i = 0; i + 1 < l.length; i++) {
          if (l[i].group !== l[i + 1].group) continue;
          const before = local(l[i], l[i + 1], where);
          if (before.now > before.swapped) {
            [l[i], l[i + 1]] = [l[i + 1], l[i]];
            l[i].at = i;
            l[i + 1].at = i + 1;
            better = true;
          }
        }
      }
    }
    chooseSides();
    const n = crossings();
    if (n < fewest) (fewest = n), (best = copy()), (idle = 0);
    else idle++;
  }
  best.layers.forEach((l, i) => (layers[i] = l));
  chains.forEach((c, i) => c.e.back && (c.chain[0].side = c.chain.at(-1).side = best.sides[i]));
  index();
  // What runs beside a box comes right next to it.
  for (const v of all) {
    if (!v.beside) continue;
    const l = layers[v.layer], i = l.indexOf(v.beside);
    l.splice(v.side > 0 ? i + 1 : i, 0, v);
    v.group = v.beside.group && chains.some((c) => c.chain.includes(v) && c.chain.every((u) => (u.beside || u).group === v.beside.group || !u.group)) ? v.beside.group : null;
  }
  // Someone outside the group must not stand between its members.
  layers.forEach((l, i) => {
    l.forEach((v, k) => (v.at = k));
    layers[i] = G.size ? regroup(l, groupAt) : l;
    layers[i].forEach((v, k) => (v.at = k));
  });

  // --------------------------------------------------- the place in the layer ---
  const n = all.length, vars = { count: n }, S = [];
  const extra = () => vars.count++;
  // Lines that end in the same box may run together before they get there.
  const merges = (a, b) => !a.words && !b.words && !a.beside && !b.beside && !a.edge.back && !b.edge.back && a.edge.foot === b.edge.foot;
  const gapOf = (a, b) => (a.w / 2 + b.w / 2) + (a.real && b.real ? gap : a.beside === b || b.beside === a ? 24 : a.words || b.words ? 16 : !a.real && !b.real ? (merges(a, b) ? 0 : LANE + 3) : 22);
  for (const l of layers) for (let i = 1; i < l.length; i++) S.push({ a: l[i - 1].i, b: l[i].i, min: gapOf(l[i - 1], l[i]), w: 0 });
  for (const g of G.values()) {
    g.l = extra();
    g.r = extra();
    const m = all.filter((v) => v.group === g.id);
    g.from = Math.min(...m.map((v) => v.layer));
    g.to = Math.max(...m.map((v) => v.layer));
    m.forEach((v) => {
      S.push({ a: g.l, b: v.i, min: v.w / 2 + PAD + g.side, w: 0 }, { a: v.i, b: g.r, min: v.w / 2 + PAD, w: 0 });
    });
    S.push({ a: g.l, b: g.r, min: g.wide + PAD * 2, w: 3 });
  }
  for (const g of G.values()) {
    for (let l = g.from; l <= g.to; l++) {
      const row = layers[l], mine = row.findIndex((v) => v.group === g.id);
      row.forEach((v, i) => {
        if (v.group === g.id || (v.group && G.has(v.group))) return;
        // In a layer without members the group still takes its place: left or right of it goes by the wish of the line.
        const left = mine >= 0 ? i < mine : (v.at + 0.5) / row.length < (groupAt.get(g.id) + 0.5) / G.size;
        S.push(left ? { a: v.i, b: g.l, min: v.w / 2 + 12, w: 0 } : { a: g.r, b: v.i, min: v.w / 2 + 12, w: 0 });
      });
    }
    for (const o of G.values()) if (groupAt.get(o.id) > groupAt.get(g.id) && o.from <= g.to + 0.5 && g.from <= o.to + 0.5) S.push({ a: g.r, b: o.l, min: 26, w: 0 });
  }
  // Every line wants to be straight, long ones most of all.
  const pulls = [];
  for (const { e, chain } of chains) {
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1], b = chain[i];
      // It bends where it leaves its box, so that its words stand above where it leads.
      const leaving = e.back ? false : i === 1 && chain.length > 2;
      pulls.push({ a: a.i, b: b.i, w: !a.real && !b.real ? 8 : a.real && b.real ? 1 : leaving ? 1 : 5 });
    }
    // A line that runs back keeps close to its boxes.
    if (chain[0].beside) for (const v of [chain[0], chain.at(-1)]) pulls.push({ a: v.i, b: v.beside.i, w: 0.6, near: true });
  }
  const cost = [];
  for (const p of pulls) {
    const t = extra();
    cost.push({ a: t, b: p.a, min: 0, w: p.w }, { a: t, b: p.b, min: 0, w: p.w });
  }
  let x;
  const attempt = (limits) => {
    try {
      return solve(vars.count, [...limits, ...cost]);
    } catch {
      return null;
    }
  };
  // Limits of groups can contradict each other in a tangle; then the boxes alone decide.
  x = attempt(S) || attempt(S.filter((s) => s.a < n && s.b < n));
  settle(x, S.filter((s) => x[s.b] - x[s.a] >= s.min - 1e-6), pulls, all);
  all.forEach((v) => (v.x = x[v.i]));

  // --------------------------------------------- lines between two layers ---
  const tall = layers.map((l) => Math.max(0, ...l.map((v) => v.h)));
  const before = layers.map(() => 0), after = layers.map(() => 0);
  for (const g of G.values()) {
    before[g.from] = Math.max(before[g.from], PAD + g.title + 4);
    after[g.to] = Math.max(after[g.to], PAD);
    if (g.tall) (g.short = true);
  }
  const channels = [];
  for (let l = 0; l + 1 < depth; l++) {
    const nets = new Map();
    const hops = [];
    for (const v of layers[l]) for (const u of v.out) hops.push({ v, u });
    for (const h of hops) (h.side = v2side(h, layers, l)), h.side || slide(h);
    const free = hops.filter((h) => !h.side && Math.abs((h.from ?? h.v.x) - (h.to ?? h.u.x)) > 0.5);
    const fan = new Map();
    hops.forEach((h) => fan.set(h.v, (fan.get(h.v) || 0) + 1));
    const meet = new Map();
    const goal = (u) => (u.real || u.words || u.beside ? u.i : `${u.edge.foot.i}@${Math.round(u.x)}`);
    hops.forEach((h) => meet.set(goal(h.u), [...(meet.get(goal(h.u)) || []), h]));
    for (const h of free) {
      const group = meet.get(goal(h.u)), together = group.length > 1 && group.every((o) => fan.get(o.v) === 1);
      const key = together ? goal(h.u) : h.v;
      if (!nets.has(key)) nets.set(key, { tops: new Set(), feet: new Set(), hops: [] });
      const net = nets.get(key);
      net.tops.add(h.v.x);
      net.feet.add(h.u.x);
      net.hops.push(h);
    }
    const list = [...nets.values()];
    for (const t of list) (t.lo = Math.min(...t.tops, ...t.feet)), (t.hi = Math.max(...t.tops, ...t.feet));
    const price = (up, low) => {
      let c = 0;
      for (const f of up.feet) if (f > low.lo && f < low.hi) c++;
      for (const s of low.tops) if (s > up.lo && s < up.hi) c++;
      for (const f of up.feet) for (const s of low.tops) if (Math.abs(f - s) < 5) c += 50;
      return c;
    };
    list.sort((p, q) => p.lo - q.lo);
    for (let pass = 0, moved = true; moved && pass < 40; pass++) {
      moved = false;
      for (let i = 0; i + 1 < list.length; i++) if (price(list[i], list[i + 1]) > price(list[i + 1], list[i])) ([list[i], list[i + 1]] = [list[i + 1], list[i]]), (moved = true);
    }
    list.forEach((t, i) => {
      t.lane = 0;
      for (let j = 0; j < i; j++) if (list[j].lo < t.hi + 12 && t.lo < list[j].hi + 12) t.lane = Math.max(t.lane, list[j].lane + 1);
    });
    const lanes = list.length ? Math.max(...list.map((t) => t.lane)) + 1 : 0;
    channels.push({ list, lanes, all: hops });
  }
  // How far apart the layers are.
  const y = [];
  let top = before[0] + (G.size ? 0 : 0);
  for (let l = 0; l < depth; l++) {
    y[l] = top + tall[l] / 2;
    const c = channels[l];
    if (!c) break;
    const hollow = double === 2; // a layer of words lies in between, so half the room will do
    const base = hollow ? (l % 2 ? clear + 6 : clear * 0.7) : clear * 2 + 8;
    const need = c.lanes ? (hollow ? clear * (l % 2 ? 1.5 : 1.35) : clear * 2.2) + (c.lanes - 1) * LANE : 0;
    c.top = top + tall[l] + after[l];
    c.h = Math.max(base, need);
    top = c.top + c.h + before[l + 1];
  }
  const height = y[depth - 1] + tall[depth - 1] / 2 + after[depth - 1];
  for (const [l, c] of channels.entries()) {
    const spread = (c.lanes - 1) * LANE, first = c.top + (c.h - spread) * (double === 2 ? (l % 2 ? 0.36 : 0.52) : 0.46);
    for (const t of c.list) t.hops.forEach((h) => (h.y = first + t.lane * LANE));
    c.hops = new Map(c.list.flatMap((t) => t.hops.map((h) => [`${h.v.i}/${h.u.i}`, h.y])));
    c.slid = new Map(c.all.filter((h) => h.slid !== undefined).map((h) => [`${h.v.i}/${h.u.i}`, h.slid]));
  }
  all.forEach((v) => (v.y = y[v.layer]));

  // ------------------------------------------------------------- the lines ---
  const lines = new Map();
  for (const { e, chain } of chains) {
    const pts = [];
    const first = chain[0], last = chain.at(-1);
    let label = null, end = null;
    // Where a line comes back into a box from which another one runs back as well, they keep apart.
    const both = (v, own) => (chains.some((c) => c.e.back && c.chain !== chain && [c.chain[0], c.chain.at(-1)].some((d) => d.beside === v && d.side === own.side && d !== own && (d === c.chain[0]) !== (own === first))) ? 9 : 0);
    if (first.beside) {
      const v = first.beside, py = first.y + both(v, first);
      pts.push([v.x + (first.side * v.w) / 2, py], [first.x, py]);
    } else pts.push([first.x, first.y + first.h / 2]);
    for (let i = 1; i < chain.length; i++) {
      const p = chain[i - 1], q = chain[i];
      const side = p.real && q.exit === p ? q.exitSide : 0;
      if (side) {
        pts.length = 0;
        pts.push([p.x + (side * p.w) / 2, p.y], [q.x, p.y]);
      } else {
        const turn = channels[p.layer].hops.get(`${p.i}/${q.i}`), slid = channels[p.layer].slid.get(`${p.i}/${q.i}`);
        if (turn !== undefined) pts.push([p.x, turn], [q.x, turn]);
        else if (slid !== undefined) {
          if (pts.length === 1) pts[0][0] = slid;
          end = slid;
        }
      }
      if (q.words) label = { x: q.x, y: q.y };
    }
    if (last.beside) {
      const v = last.beside, py = last.y - both(v, last);
      pts.push([last.x, py], [v.x + (last.side * v.w) / 2, py]);
    } else pts.push([end !== null && chain.at(-2) && channels[chain.at(-2).layer].slid.has(`${chain.at(-2).i}/${last.i}`) ? end : last.x, last.y - last.h / 2]);
    const line = tidyLine(e.back ? pts.reverse() : pts);
    lines.set(e.id, { points: line, label });
  }
  const boxes = new Map();
  for (const g of G.values()) {
    const m = all.filter((v) => v.group === g.id);
    const l = Math.min(...m.map((v) => v.x - v.w / 2)) - PAD - g.side, r = Math.max(...m.map((v) => v.x + v.w / 2), l + g.wide + PAD) + PAD;
    const t = Math.min(...m.filter((v) => v.real || v.words).map((v) => v.y - v.h / 2)) - PAD - g.title, b = Math.max(...m.filter((v) => v.real || v.words).map((v) => v.y + v.h / 2), g.tall + t) + PAD;
    boxes.set(g.id, { x: l, y: t, w: r - l, h: b - t });
  }

  // ---------------------------------------------------- back to the paper ---
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const see = (px, py) => {
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py);
  };
  V.forEach((v) => (see(v.x - v.w / 2, v.y - v.h / 2), see(v.x + v.w / 2, v.y + v.h / 2)));
  all.forEach((v) => v.words && (see(v.x - v.w / 2, v.y), see(v.x + v.w / 2, v.y)));
  lines.forEach((l) => l.points.forEach((p) => see(...p)));
  boxes.forEach((b) => (see(b.x, b.y), see(b.x + b.w, b.y + b.h)));
  const turn = (px, py) => (right ? [py - minY, px - minX] : [px - minX, py - minY]);
  const spot = (o) => {
    const [px, py] = turn(o.x, o.y);
    return { x: px, y: py };
  };
  return {
    nodes: new Map(V.map((v) => [v.id, spot(v)])),
    edges: new Map([...lines].map(([id, l]) => [id, { points: l.points.map((p) => turn(...p)), label: l.label && spot(l.label) }])),
    groups: new Map([...boxes].map(([id, b]) => [id, { ...spot(b), w: right ? b.h : b.w, h: right ? b.w : b.h }])),
    w: right ? maxY - minY : maxX - minX,
    h: right ? maxX - minX : maxY - minY,
    crossings: fewest,
    height,
  };
}

/** Sets of boxes that hang together through lines or groups. */
function pieces(V, E) {
  const part = new Map(V.map((v) => [v, v]));
  const find = (v) => {
    while (part.get(v) !== v) v = part.get(v);
    return v;
  };
  E.forEach((e) => part.set(find(e.a), find(e.b)));
  const out = new Map();
  V.forEach((v) => out.set(find(v), [...(out.get(find(v)) || []), v]));
  return [...out.values()];
}

/** Crossings between the lines of two neighbours, as they are and swapped. */
function local(a, b, where) {
  let now = 0, swapped = 0;
  for (const side of ['in', 'out']) {
    for (const p of a[side]) for (const q of b[side]) {
      const d = where(p) - where(q);
      if (d > 0) now++;
      else if (d < 0) swapped++;
    }
  }
  return { now, swapped };
}

/** Moves outsiders out from between the members of a group. */
function regroup(layer, groupAt) {
  const out = [], done = new Set();
  const present = [...new Set(layer.filter((v) => v.group).map((v) => v.group))].sort((a, b) => groupAt.get(a) - groupAt.get(b));
  let next = 0;
  for (const v of layer) {
    if (!v.group) out.push(v);
    else if (!done.has(v.group)) {
      done.add(v.group);
      const g = present[next++];
      out.push(...layer.filter((u) => u.group === g));
    }
  }
  return out;
}

/** A small step in a line looks like a mistake. Where a box is wide enough, the line touches it a little off its middle instead. */
function slide(h) {
  const { v, u } = h, d = Math.abs(v.x - u.x);
  if (d < 0.5) return;
  const roomy = (n, links) => n.real && !n.pointed && links.length === 1 && d <= n.w / 2 - 18 && d < 60;
  if (roomy(v, v.out)) h.slid = u.x;
  else if (roomy(u, u.in)) h.slid = v.x;
  if (h.slid !== undefined) h.from = h.to = h.slid;
}

/** Whether a line may leave a diamond at its side, and which. */
function v2side(h, layers, l) {
  const { v, u } = h;
  if (!v.real || !v.pointed || v.out.length < 2) return 0;
  const side = Math.sign(u.x - v.x);
  if (Math.abs(u.x - v.x) < v.w / 2 + 14) return 0;
  // One line for each side, and nothing in between.
  const rivals = v.out.filter((o) => Math.sign(o.x - v.x) === side && Math.abs(o.x - v.x) >= v.w / 2 + 14);
  if (rivals.length > 1 && rivals.some((o) => Math.abs(o.x - v.x) < Math.abs(u.x - v.x))) return 0;
  const row = layers[l], next = row[row.indexOf(v) + side];
  if (next && (side > 0 ? next.x - next.w / 2 < u.x + 12 : next.x + next.w / 2 > u.x - 12)) return 0;
  u.exit = v;
  u.exitSide = side;
  return side;
}

/** Among equally short solutions, the one in the middle: a parent above its children, not above the first. */
function settle(x, limits, pulls, all) {
  const n = x.length;
  const succ = Array.from({ length: n }, () => []), pred = Array.from({ length: n }, () => []);
  limits.forEach((s) => (succ[s.a].push(s), pred[s.b].push(s)));
  const near = Array.from({ length: n }, () => []);
  pulls.forEach((p) => (near[p.a].push([p.b, p.w, 'out', p.near]), near[p.b].push([p.a, p.w, 'in', p.near])));
  const layerOf = (i) => all[i]?.layer ?? 0;
  const move = (block) => {
    const set = new Set(block);
    let lo = -Infinity, hi = Infinity;
    for (const i of set) {
      for (const s of pred[i]) if (!set.has(s.a)) lo = Math.max(lo, x[s.a] + s.min - x[i]);
      for (const s of succ[i]) if (!set.has(s.b)) hi = Math.min(hi, x[s.b] - s.min - x[i]);
    }
    if (lo > 1e-6 || hi < -1e-6) return;
    // The slope of the cost to the left and right of here tells how far it stays flat.
    const stops = [];
    for (const i of set) for (const [j, w] of near[i]) if (!set.has(j)) stops.push([x[j] - x[i], w]);
    if (!stops.length) return;
    stops.sort((a, b) => a[0] - b[0]);
    const total = stops.reduce((s, p) => s + p[1], 0);
    let run = 0, from = null, to = null;
    for (const [d, w] of stops) {
      const next = run + w;
      if (from === null && next >= total / 2 - 1e-9) {
        from = d;
        to = Math.abs(next - total / 2) < 1e-9 ? null : d;
        if (to !== null) break;
      } else if (from !== null) {
        to = d;
        break;
      }
      run = next;
    }
    if (to === null) to = from;
    const d = Math.max(lo, Math.min(hi, (from + to) / 2));
    if (Math.abs(d) > 0.01) for (const i of set) x[i] += d;
  };
  const block = (i, way) => {
    const list = [i], set = new Set(list), edge = layerOf(i);
    for (let k = 0; k < list.length; k++) {
      for (const [j, , , loose] of near[list[k]]) {
        if (set.has(j) || loose || Math.abs(x[j] - x[list[k]]) > 0.01) continue;
        if (way === 'up' ? layerOf(j) > edge : layerOf(j) < edge) continue;
        set.add(j);
        list.push(j);
      }
    }
    return list;
  };
  const real = all.filter((v) => v.real).sort((a, b) => a.layer - b.layer);
  for (let round = 0; round < 6; round++) {
    for (const v of [...real].reverse()) if (v.out.length > 1) move(block(v.i, 'up'));
    for (const v of real) if (v.in.length > 1) move(block(v.i, 'down'));
    for (const v of all) if (v.real || !v.beside) move([v.i]);
  }
  // Small steps that are left: one side gives in, and what is in its way moves along.
  const aligned = (i) => {
    const list = [i], set = new Set(list);
    for (const k of list) for (const [j, , , loose] of near[k]) if (!set.has(j) && !loose && Math.abs(x[j] - x[k]) < 0.01) set.add(j), list.push(j);
    return list;
  };
  const steps = () => pulls.reduce((c, p) => c + (!p.near && Math.abs(x[p.b] - x[p.a]) > 0.01 && Math.abs(x[p.b] - x[p.a]) < JOG ? 1 : 0), 0);
  const shift = (list, d) => {
    const set = new Set(list), before = steps();
    for (const i of set) {
      for (const s of d < 0 ? pred[i] : succ[i]) {
        const o = d < 0 ? s.a : s.b;
        if (!set.has(o) && Math.abs(x[o] - x[i]) - Math.abs(d) < s.min - 1e-6) aligned(o).forEach((k) => set.add(k));
      }
    }
    set.forEach((i) => (x[i] += d));
    if (steps() < before) return true;
    set.forEach((i) => (x[i] -= d));
    return false;
  };
  for (let round = 0; round < 3; round++) {
    for (const p of pulls) {
      const d = x[p.b] - x[p.a];
      if (p.near || Math.abs(d) < 0.01 || Math.abs(d) > JOG) continue;
      const above = block(p.a, 'up'), below = block(p.b, 'down');
      const [one, two] = above.length <= below.length ? [[above, d], [below, -d]] : [[below, -d], [above, d]];
      if (!shift(...one)) shift(...two);
    }
  }
}

/** Leaves out points on a straight stretch, and stubs that lead nowhere. */
function tidyLine(pts) {
  const out = [];
  for (const p of pts) {
    const last = out.at(-1), prior = out.at(-2);
    if (last && Math.abs(last[0] - p[0]) < 0.6 && Math.abs(last[1] - p[1]) < 0.6) continue;
    if (prior && ((Math.abs(prior[0] - last[0]) < 0.6 && Math.abs(last[0] - p[0]) < 0.6) || (Math.abs(prior[1] - last[1]) < 0.6 && Math.abs(last[1] - p[1]) < 0.6))) out[out.length - 1] = [Math.abs(prior[0] - last[0]) < 0.6 ? prior[0] : p[0], Math.abs(prior[1] - last[1]) < 0.6 ? prior[1] : p[1]];
    else out.push([...p]);
  }
  return out;
}

module.exports = { layered, pieces };
