'use strict';
// How the things of an explanation are set out on its stage, so that they fill it: around
// something in the middle, along a way, as a round, or in rows.
const { place, chainOf } = require('./graph');
const { columns, winding, bend, label, question } = require('./compose');
const { cover } = require('./spots');
const { measure } = require('./plates');

const W = 960, H = 540, TOP = 92, EDGE = 44, LOW = 34;
const room = { w: W - EDGE * 2, h: H - TOP - LOW };

/** Things that lead round to where they began stand in a ring. */
function ring(nodes, edges) {
  const n = nodes.length;
  if (n < 3 || n > 8 || edges.length !== n || (n > 5 && nodes.some((q) => q.m.h > 150))) return null; // five tall cards stand better in two rows
  const next = new Map(edges.map((e) => [e.a, e]));
  if (next.size !== n) return null;
  const order = [nodes[0]];
  while (order.length < n) {
    const to = nodes.find((q) => q.id === next.get(order.at(-1).id)?.b);
    if (!to || order.includes(to)) return null;
    order.push(to);
  }
  if (next.get(order.at(-1).id).b !== nodes[0].id) return null;
  const w = Math.max(...nodes.map((q) => q.m.w)), h = Math.max(...nodes.map((q) => q.m.h)), lw = Math.max(0, ...edges.map((e) => e.block?.w || 0));
  // An even number stands with two at the top, so that the middle stays free for what it is about.
  const turn = n % 2 ? 0 : -Math.PI / n, up = Math.cos(Math.PI / n), RX = Math.max(n === 4 ? 330 : 270, (n * (w + 50 + lw * 0.5)) / (n % 2 ? 6.2 : 5.4)), RY = Math.max(n % 2 ? 148 : 100 / up + 24, (n * (h + 34)) / 7), at = new Map(), lines = new Map();
  order.forEach((q, i) => at.set(q.id, { x: RX * Math.sin(turn + (i / n) * 2 * Math.PI), y: -RY * Math.cos(turn + (i / n) * 2 * Math.PI) }));
  for (const [i, q] of order.entries()) {
    const e = next.get(q.id), pts = Array.from({ length: 41 }, (_, k) => turn + ((i + k / 40) / n) * 2 * Math.PI).map((a) => [RX * Math.sin(a), -RY * Math.cos(a)]);
    const out = (p, node) => Math.abs(p[0] - at.get(node.id).x) > node.m.w / 2 + 9 || Math.abs(p[1] - at.get(node.id).y) > node.m.h / 2 + 9;
    const free = pts.filter((p) => out(p, q) && out(p, order[(i + 1) % n]));
    if (free.length < 5) return null; // no room for a line between them
    lines.set(e.id, { points: free, label: null });
  }
  // Words stand beside their line, outside or inside, where they cover neither a part nor each other.
  const solid = nodes.map((q) => ({ x: at.get(q.id).x - q.m.w / 2 - 5, y: at.get(q.id).y - q.m.h / 2 - 5, w: q.m.w + 10, h: q.m.h + 10 }));
  for (const e of edges.filter((q) => q.block)) {
    const l = lines.get(e.id), p = l.points, bw = e.block.w + 16, bh = e.block.h + 6;
    const tries = [0.5, 0.42, 0.58, 0.34, 0.66].flatMap((f, i) => {
      const [x, y] = p[Math.round((p.length - 1) * f)], d = Math.hypot(x / RX, y / RY) || 1, nx = x / RX / d, ny = y / RY / d, off = Math.abs(nx) * (bw / 2) + Math.abs(ny) * (bh / 2) + 7;
      return [1, -1].map((s) => ({ x: x + nx * off * s, y: y + ny * off * s, cost: i * 30 + (s < 0 ? 12 : 0) }));
    });
    const box = (o) => ({ x: o.x - bw / 2, y: o.y - bh / 2, w: bw, h: bh });
    const price = (o) => o.cost + solid.reduce((c, q) => c + cover(box(o), q) * 4, 0) + p.reduce((c, [x, y]) => c + cover(box(o), { x: x - 3, y: y - 3, w: 6, h: 6 }) * 2, 0);
    l.label = tries.map((o) => [price(o), o]).sort((a, b) => a[0] - b[0])[0][1];
    solid.push(box(l.label));
  }
  // What is free in the middle.
  const free = Math.min(...[...lines.values()].flatMap((l) => l.points.map(([x, y]) => Math.hypot(x, y) - 12)), ...solid.map((b) => Math.hypot(Math.max(b.x, Math.min(0, b.x + b.w)), Math.max(b.y, Math.min(0, b.y + b.h)))));
  return { nodes: at, edges: lines, middle: free > 46 ? Math.min(170, free * 1.15) : 0, name: 'ring' };
}

/**
 * A round with things beside it, such as what a heat pump takes in and gives off: the round
 * stands as a square in the middle, what belongs to a corner to the left or right of it.
 */
function loop(nodes, edges) {
  const out = new Map(nodes.map((n) => [n.id, edges.filter((e) => e.a === n.id && !e.both)])), byId = new Map(nodes.map((n) => [n.id, n]));
  let round = null;
  const walk = (path) => {
    for (const e of out.get(path.at(-1))) {
      if (e.b === path[0] && path.length > 2 && path.length > (round?.length || 0)) round = path.slice();
      else if (!path.includes(e.b) && path.length < 8) walk([...path, e.b]);
    }
  };
  if (nodes.length > 9 || edges.length > 10) return null;
  nodes.forEach((n) => walk([n.id]));
  if (!round) return null;
  const n = round.length, isRound = (e) => round.includes(e.a) && round[(round.indexOf(e.a) + 1) % n] === e.b, aside = new Map();
  for (const e of edges) {
    if (isRound(e)) continue;
    const from = round.includes(e.a), to = round.includes(e.b);
    if (from === to) return null;
    const corner = from ? e.a : e.b, other = from ? e.b : e.a;
    if (aside.has(corner) || [...aside.values()].some((v) => v.id === other)) return null; // one thing for each corner
    aside.set(corner, { id: other, e, away: from });
  }
  if (nodes.length !== n + aside.size) return null;
  // What was named first stands at the upper left. With three, the last one stands below, in the middle.
  const start = nodes.findIndex((q) => round.includes(q.id)), order = round.map((_, i) => round[(round.indexOf(nodes[start].id) + i) % n]);
  const size = (id) => byId.get(id).m, label = (e) => (e?.block ? e.block.w + 16 : 0), w = Math.max(...order.map((id) => size(id).w)), side = Math.max(0, ...[...aside.values()].map((v) => size(v.id).w));
  const h = Math.max(...nodes.map((q) => q.m.h)), next = (i) => edges.find((e) => isRound(e) && e.a === order[i]);
  const DX = w + Math.max(90, ...edges.filter(isRound).map((e) => label(e) + 64)), DY = h + 78, SX = w / 2 + side / 2 + Math.max(76, ...[...aside.values()].map((v) => label(v.e) + 56));
  // On in the upper row, back in the lower one.
  const top = Math.ceil(n / 2), low = n - top, wide = DX * (top - 1), spot = order.map((_, i) => (i < top ? [i * DX, 0] : [low === 1 ? wide / 2 : wide - ((i - top) * wide) / (low - 1), DY])), at = new Map(order.map((id, i) => [id, { x: spot[i][0], y: spot[i][1] }])), lines = new Map();
  const put = (e, points, x, y) => lines.set(e.id, { points, label: e.block ? { x, y } : null });
  order.forEach((id, i) => {
    const a = at.get(id), to = order[(i + 1) % n], b = at.get(to), A = size(id), B = size(to), s = Math.sign(b.x - a.x);
    if (a.y === b.y) put(next(i), [[a.x + (s * A.w) / 2, a.y], [b.x - (s * B.w) / 2, b.y]], (a.x + (s * A.w) / 2 + b.x - (s * B.w) / 2) / 2, a.y);
    else if (a.x === b.x) put(next(i), [[a.x, a.y + (Math.sign(b.y - a.y) * A.h) / 2], [b.x, b.y - (Math.sign(b.y - a.y) * B.h) / 2]], a.x, (a.y + (Math.sign(b.y - a.y) * (A.h - B.h)) / 2 + b.y) / 2);
    else if (b.y > a.y) put(next(i), [[a.x, a.y + A.h / 2], [a.x, b.y], [b.x + B.w / 2, b.y]], a.x, (a.y + A.h / 2 + b.y) / 2);
    else put(next(i), [[a.x - A.w / 2, a.y], [b.x, a.y], [b.x, b.y + B.h / 2]], b.x, (a.y + b.y + B.h / 2) / 2);
  });
  for (const [corner, v] of aside) {
    const c = at.get(corner), s = c.x < wide / 2 ? -1 : 1, o = { x: c.x + s * SX, y: c.y }, C = size(corner), V = size(v.id), inner = [c.x + (s * C.w) / 2, c.y], outer = [o.x - (s * V.w) / 2, c.y];
    if (c.x > 0 && c.x < wide) return null; // no room beside it
    at.set(v.id, o);
    put(v.e, v.away ? [inner, outer] : [outer, inner], (inner[0] + outer[0]) / 2, c.y);
  }
  return { nodes: at, edges: lines };
}

/** A long chain runs to and fro in rows. */
function fold(nodes, edges) {
  const chain = chainOf(nodes, edges.map((e) => ({ ...e, label: '' })));
  if (!chain) return null;
  const cols = nodes.length > 8 ? 4 : 3, step = Math.max(...nodes.map((n) => n.m.w)) + 56 + Math.max(0, ...edges.map((e) => e.block?.w || 0)), tall = Math.max(...nodes.map((n) => n.m.h)), down = tall + (edges.some((e) => e.block) ? 76 : 54);
  const at = new Map(chain.map((n, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    return [n.id, { x: (r % 2 ? cols - 1 - c : c) * step, y: r * down }];
  }));
  const lines = new Map(edges.map((e) => {
    const a = at.get(e.a), b = at.get(e.b), A = nodes.find((n) => n.id === e.a).m, B = nodes.find((n) => n.id === e.b).m, s = Math.sign(b.x - a.x);
    return [e.id, { points: s ? [[a.x + (s * A.w) / 2, a.y], [b.x - (s * B.w) / 2, b.y]] : [[a.x, a.y + A.h / 2], [b.x, b.y - B.h / 2]], label: e.block ? { x: s ? (a.x + (s * A.w) / 2 + b.x - (s * B.w) / 2) / 2 : a.x, y: (a.y + b.y) / 2 } : null }];
  }));
  return { nodes: at, edges: lines, w: (cols - 1) * step + 190, h: (Math.ceil(nodes.length / cols) - 1) * down + tall };
}

/** Across or down, whichever fills the board better. Where it would be small, its lines are shorter. */
function best(nodes, edges, theme, words) {
  const wide = arranged(nodes, edges, theme);
  if (wide.k >= 0.85 || words) return wide.at;
  label(edges, 84, 26);
  const tight = arranged(nodes, edges, theme);
  if (tight.k > wide.k * 1.08) return tight.at;
  label(edges, 130, 56);
  return wide.at;
}

function arranged(nodes, edges, theme) {
  const row = fold(nodes, edges);
  const all = [true, false].map((right) => place(nodes.map((n) => ({ ...n, group: undefined })), edges, [], theme, right));
  const k = (o) => Math.min((W - EDGE * 2) / o.w, (H - TOP - 40) / o.h);
  const first = k(all[0]) >= k(all[1]) * 0.9 ? all[0] : all[1];
  const at = row && k(row) > Math.min(1.35, k(first)) * 1.12 ? row : first;
  return { at, k: k(at) };
}

const AIR = 9, touch = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

/** Where a line meets a thing: at its picture, not at the middle of picture and words together. */
function meet(points, A, B) {
  const p = points.map((q) => [...q]), z = p.length - 1;
  const level = (i, j) => z < 8 && Math.abs(p[i][1] - p[j][1]) < 1 && Math.abs(p[i][0] - p[j][0]) > 1;
  const first = z > 0 && level(0, 1), last = z > 0 && level(z, z - 1);
  if (z === 1 && first) return [[p[0][0] + reach(A, p[1][0] - p[0][0]), p[0][1] - A.up], [p[1][0] + reach(B, p[0][0] - p[1][0]), p[1][1] - B.up]];
  if (first && A.up) (p[1][1] -= A.up), (p[0][1] -= A.up), (p[0][0] += reach(A, p[1][0] - p[0][0]));
  if (last && B.up) (p[z - 1][1] -= B.up), (p[z][1] -= B.up), (p[z][0] += reach(B, p[z - 1][0] - p[z][0]));
  // Below a picture stands its name: a line that begins or ends there keeps clear of the letters.
  if (A.up && z > 0 && p[1][1] - p[0][1] > AIR * 4) p[0][1] += AIR;
  if (B.up && z > 0 && p[z - 1][1] - p[z][1] > AIR * 4) p[z][1] += AIR;
  return p;
}
/** From the side of its box to the side of its picture. */
const reach = (m, way) => (m.up ? -Math.sign(way) * Math.max(0, m.w / 2 - m.r - 6) : 0);

/**
 * One thing that all the others lead to, or that leads to all: it stands large in the
 * middle, what goes in on its left, what comes out on its right.
 */
function hub(t, nodes, edges, k = 1) {
  if (nodes.length < 3 || nodes.length > 9 || edges.length !== nodes.length - 1 || edges.some((e) => e.both)) return null;
  const mid = nodes.find((n) => edges.every((e) => e.a === n.id || e.b === n.id));
  if (!mid || mid.shape === 'choice') return null;
  const others = nodes.filter((n) => n !== mid), into = others.filter((n) => edges.some((e) => e.a === n.id)), out = others.filter((n) => !into.includes(n));
  if (new Set(edges.flatMap((e) => [e.a, e.b])).size !== nodes.length) return null;
  const half = Math.ceil(others.length / 2), one = !into.length || !out.length, cols = !one ? [into, out] : others.length > 3 ? [others.slice(0, half), others.slice(half)] : into.length ? [others, []] : [[], others];
  const most = Math.max(cols[0].length, cols[1].length);
  if (most > 4) return null;
  mid.m = measure(t, mid, { size: (most > 1 ? 150 : 124) * k, hero: true });
  others.forEach((n) => n.shape !== 'choice' && (n.m = measure(t, n, { size: (most > 3 ? 62 : most > 2 ? 76 : 88) * Math.max(0.7, k), lying: true, max: 140 })));
  const wide = (c) => Math.max(0, ...c.map((n) => n.m.w)), words = (c) => Math.max(0, ...edges.filter((e) => e.block && c.some((n) => n.id === e.a || n.id === e.b)).map((e) => e.block.w + 16)), at = new Map([[mid.id, { x: 0, y: 0 }]]), lines = new Map(), said = [];
  cols.forEach((c, k) => {
    const s = k ? 1 : -1, x = s * (mid.m.w / 2 + Math.max(110, words(c) + 74) + wide(c) / 2), high = c.reduce((sum, n) => sum + n.m.h, 0), gap = c.length > 1 ? Math.min(40, Math.max(18, (330 - high) / (c.length - 1))) : 0;
    let y = -(high + gap * (c.length - 1)) / 2;
    for (const [i, n] of c.entries()) {
      // The outer ones lean in towards the middle, so that they stand around it.
      const lean = c.length > 2 ? Math.abs(i / (c.length - 1) - 0.5) * 2 * 26 : 0, own = { x: x - s * lean, y: y + n.m.h / 2 };
      at.set(n.id, own);
      y += n.m.h + gap;
      const e = edges.find((q) => q.a === n.id || q.b === n.id), aim = mid.m.up ? mid.m.r + 4 : mid.m.w / 2, spread = c.length > 1 ? (i / (c.length - 1) - 0.5) * Math.min(110, mid.m.h * 0.5) : 0;
      const near = Math.sqrt(Math.max(0, 1 - (mid.m.up ? (spread / aim) ** 2 : 0))) * aim, from = [own.x - s * (n.m.w / 2 + (k ? 6 : 12)), own.y], to = [s * near, spread - mid.m.up], line = bend(e.a === n.id ? from : to, e.a === n.id ? to : from);
      // Where two long ones would touch, the words slide along their line.
      const box = (q) => ({ x: q[0] - e.block.w / 2 - 6, y: q[1] - e.block.h / 2 - 3, w: e.block.w + 12, h: e.block.h + 6 }), places = (e.a === n.id ? [11, 8, 14, 6, 16, 5, 17] : [13, 16, 10, 18, 8, 19, 7]).map((j) => line[j]);
      const f = (e.block && places.find((q) => !said.some((o) => touch(box(q), o)))) || places[0];
      if (e.block) said.push(box(f));
      lines.set(e.id, { points: line, label: e.block ? { x: f[0], y: f[1] } : null, free: true });
    }
  });
  return { nodes: at, edges: lines, name: 'hub' };
}

/** Something in the middle that gives to its sides and gets back from them, as a heart does: a loop to each side. */
function loops(t, nodes, edges) {
  if (nodes.length < 2 || nodes.length > 3 || edges.length !== (nodes.length - 1) * 2 || edges.some((e) => e.both)) return null;
  const mid = nodes.length === 2 ? nodes[0] : nodes.find((n) => edges.every((e) => e.a === n.id || e.b === n.id)), sides = nodes.filter((n) => n !== mid);
  if (!mid || nodes.some((n) => n.shape === 'choice') || !sides.every((n) => edges.some((e) => e.a === mid.id && e.b === n.id) && edges.some((e) => e.b === mid.id && e.a === n.id))) return null;
  for (const n of nodes) n.m = measure(t, n, { size: n === mid ? 150 : 124, hero: n === mid });
  const at = new Map(), lines = new Map(), gap = Math.max(150, ...edges.map((e) => (e.block ? e.block.w + 60 : 0))), half = (n) => (n.m.up ? n.m.r : n.m.w / 2);
  const c = nodes.length === 2 ? -(half(mid) + gap / 2) : 0;
  at.set(mid.id, { x: c, y: 0 });
  sides.forEach((n, i) => {
    const s = nodes.length === 2 || i ? 1 : -1, x = c + s * (half(mid) + gap + half(n));
    at.set(n.id, { x, y: n.m.up - mid.m.up });
    for (const e of edges.filter((q) => q.a === n.id || q.b === n.id)) {
      // Out above, back below.
      const v = e.a === mid.id ? -1 : 1, y0 = -mid.m.up + v * 34, a = [c + s * (half(mid) * (mid.m.up ? 0.9 : 1) + 6), y0], b = [x - s * (half(n) * (n.m.up ? 0.88 : 1) + 6), y0], line = Array.from({ length: 21 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / 20, y0 + v * 46 * Math.sin((k / 20) * Math.PI)]);
      lines.set(e.id, { points: v < 0 ? line : line.reverse(), label: e.block ? { x: (a[0] + b[0]) / 2, y: y0 + v * 46 } : null, free: true });
    }
  });
  return { nodes: at, edges: lines, name: 'loops' };
}

/** A short chain goes along a way that rises, falls or winds. @param seed which of them */
function journey(t, nodes, edges, seed) {
  const n = nodes.length;
  if (n < 2 || n > 5 || edges.length !== n - 1 || nodes.some((q) => q.shape === 'choice')) return null;
  const next = new Map(edges.map((e) => [e.a, e])), order = [nodes.find((q) => !edges.some((e) => e.b === q.id))];
  while (order.length < n) {
    const to = order.at(-1) && nodes.find((q) => q.id === next.get(order.at(-1).id)?.b);
    if (!to || order.includes(to)) return null;
    order.push(to);
  }
  const size = { 2: 176, 3: 150, 4: 116, 5: 94 }[n];
  order.forEach((q) => (q.m = measure(t, q, { size, max: n > 3 ? 130 : 160 })));
  let wide = order.reduce((s, q) => s + q.m.w, 0), air = 66;
  const carried = (air) => Math.max(0, ...edges.map((e) => (e.block ? e.block.w + air : 0)));
  // Where it would be small it says its words on two lines, on shorter ways; where that does not do, it is no way that can be read from afar.
  const small = (least = 0.9) => room.w / (wide + 16 + carried(air) * (n - 1)) < least;
  if (small()) label(edges, 84, 26), (air = 46);
  // Then its pictures give way.
  for (const k of [0.93, 0.86]) if (small(0.985)) order.forEach((q) => (q.m = measure(t, q, { size: size * k, max: 116 }))), (wide = order.reduce((s, q) => s + q.m.w, 0));
  if (small()) return void label(edges, 130, 56), null;
  const gap = Math.max(carried(air), Math.min(150, (room.w - wide) / Math.max(1, n - 1)));
  const tall = Math.max(...order.map((q) => q.m.h)), amp = n < 3 ? 0 : Math.min(74, Math.max(0, (room.h - tall) / 2 - 6));
  const shape = [(i) => (i % 2 ? 1 : -1) * amp * 0.8, (i) => amp * (1 - (2 * i) / (n - 1)), (i) => amp * (Math.cos((i / (n - 1)) * Math.PI * 2) * 0.9), (i) => (i % 2 ? -1 : 1) * amp * 0.8][seed % 4];
  const at = new Map(), lines = new Map();
  let x = 0;
  order.forEach((q, i) => {
    at.set(q.id, { x: x + q.m.w / 2, y: n < 3 ? 0 : shape(i) });
    x += q.m.w + gap;
  });
  order.slice(1).forEach((q, i) => {
    const p = order[i], e = next.get(p.id), a = at.get(p.id), b = at.get(q.id), side = (o) => (o.m.up ? o.m.r + 4 : o.m.w / 2);
    const line = bend([a.x + side(p), a.y - p.m.up], [b.x - side(q), b.y - q.m.up]);
    lines.set(e.id, { points: line, label: e.block ? { x: line[12][0], y: line[12][1] } : null, free: true });
  });
  return { nodes: at, edges: lines, name: 'journey' };
}

/** How much a layout has to be shrunk (or can grow) to fit, and whether words had to be cut for it. */
function fits(at, nodes, edges, low) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cut = 0;
  const take = (x, y, w, h) => ((x0 = Math.min(x0, x - w / 2)), (x1 = Math.max(x1, x + w / 2)), (y0 = Math.min(y0, y - h / 2)), (y1 = Math.max(y1, y + h / 2)));
  const short = (b) => b?.lines && /…$/.test(b.lines.at(-1)) && cut++;
  for (const n of nodes) take(at.nodes.get(n.id).x, at.nodes.get(n.id).y, n.m.w + 16, n.m.h + 16), short(n.m.label), short(n.m.sub);
  for (const e of edges) {
    const l = at.edges.get(e.id);
    l?.points.forEach(([x, y]) => take(x, y, 12, 12));
    if (l?.label && e.block) take(l.label.x, l.label.y, e.block.w + 16, 28), short(e.block);
  }
  return Math.min(room.w / (x1 - x0), (room.h - low) / (y1 - y0)) - cut * 0.15;
}

/** Everything of an explanation in its place. @param low how much is kept free below for notes  @returns { nodes, edges, name } */
function arrange(t, nodes, edges, seed, low = 0) {
  const size = nodes.length <= 4 ? 108 : nodes.length <= 6 ? 96 : 84, own = { w: room.w, h: room.h - low, low }, whole = { ...room, low: 0 }, more = [1.12, 1.25].flatMap((k) => [...(low ? [{ w: room.w * k, h: room.h * k - low, low }] : []), { w: room.w * k, h: room.h * k, low: 0 }]);
  const full = (at) => at && Object.assign(at, { full: low > 0 }); // a callout would have no room of its own
  const set = (k, max, words, air) => (nodes.forEach((n) => (n.m = n.shape === 'choice' ? question(n) : measure(t, n, { size: size * k, max }))), label(edges, words, air));
  // Pictures and ways get smaller before any word does.
  const ways = [
    () => (set(1, 150, 130, 56), hub(t, nodes, edges) || loops(t, nodes, edges) || (nodes.length < 5 && journey(t, nodes, edges, seed)) || winding(t, nodes, edges, own) || columns(t, nodes, edges, own) || ring(nodes, edges) || loop(nodes, edges)),
    () => (top?.at.name === 'ring' ? (set(0.84, 140, 116, 44), ring(nodes, edges)) : top?.at.name === 'hub' && (set(0.84, 140, 112, 44), hub(t, nodes, edges, 0.84))),
    () => low > 0 && full(winding(t, nodes, edges, whole)),
    () => low > 0 && full(columns(t, nodes, edges, whole)),
    () => (set(1, 150, 130, 56), best(nodes, edges, t)),
    // A little smaller as a whole is still better than a long row or a tall tree.
    ...more.flatMap((o) => [winding, columns].map((fn) => () => (o.low ? fn(t, nodes, edges, o) : full(fn(t, nodes, edges, o))))),
    ...[[0.8, 130, 104, 34], [0.62, 116, 88, 26], [0.5, 100, 76, 22]].flatMap(([k, ...rest]) => [() => (set(k, ...rest), hub(t, nodes, edges, k) || (nodes.length < 7 && ring(nodes, edges)) || loop(nodes, edges)), () => (set(k, ...rest), best(nodes, edges, t, rest))]),
  ];
  let top = null;
  for (const [i, way] of ways.entries()) {
    if (top?.k >= (i > 1 ? 0.88 : 0.98) && !(top.at.full && i < 8)) break;
    const at = way();
    if (!at) continue;
    const k = fits(at, nodes, edges, 0), good = k * (at.middle ? 1.25 : at.full ? 0.84 : 1); // what goes round is drawn round
    if (!top || good > top.good * 1.04) top = { at, k, good, m: nodes.map((n) => n.m), b: edges.map((e) => e.block) };
  }
  nodes.forEach((n, i) => (n.m = top.m[i]));
  edges.forEach((e, i) => (e.block = top.b[i]));
  return top.at;
}

module.exports = { arrange, meet, bend, room, W, H, TOP, EDGE, LOW };
