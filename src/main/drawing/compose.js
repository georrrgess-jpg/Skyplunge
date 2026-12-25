'use strict';
// Compositions that fill the stage of an explanation: what leads to what in columns, and a
// long chain to and fro. The pictures are made as large as the room lets them be, and the
// words keep their size, so that nothing has to be shrunk to fit.
const { measure, look } = require('./plates');
const { wrap } = require('./page');

const bend = (a, b, k = 0.5) => Array.from({ length: 25 }, (_, i) => {
  const s = i / 24, u = 1 - s, x1 = a[0] + (b[0] - a[0]) * k, x2 = b[0] - (b[0] - a[0]) * k;
  return [u * u * u * a[0] + 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s * b[0], u * u * u * a[1] + 3 * u * u * s * a[1] + 3 * u * s * s * b[1] + s * s * s * b[1]];
});
/** The same from above to below. */
const drop = (a, b) => bend([a[1], a[0]], [b[1], b[0]]).map(([y, x]) => [x, y]);

/** Words for the lines, and how long a line must be to carry them. */
function label(edges, max, air) {
  for (const e of edges) if (e.label) (e.block = wrap(e.label, { max, grow: /^\S+$/.test(e.label) ? 150 : max, size: 16.6, weight: 640, lines: 4 })), (e.room = e.block.w + air);
}

function question(n) {
  const block = wrap(n.label, { max: 130, size: 17, weight: 700, lines: 4 });
  return { label: block, w: Math.max(160, block.w * 1.7), h: Math.max(100, block.h * 2.1), up: 0, r: 0 };
}
const sized = (t, n, size, max, lying) => (n.m = n.shape === 'choice' ? question(n) : measure(t, n, { size, max, lying }));
const side = (n) => (n.m.up ? n.m.r + 4 : n.m.w / 2 + (n.m.lying && n.m.disc ? 7 : 0));
const cutOff = (m) => [m.label, m.sub].some((b) => b?.lines && /…$/.test(b.lines.at(-1)));
const boxOf = (l, b) => ({ x: l.x - b.w / 2 - 6, y: l.y - b.h / 2 - 3, w: b.w + 12, h: b.h + 6 });
const meets = (p, q, air = 0) => p.x < q.x + q.w + air && q.x < p.x + p.w + air && p.y < q.y + q.h + air && q.y < p.y + p.h + air;

/** In which column each thing stands: behind all that lead to it, and right before what it leads to. */
function levels(nodes, edges) {
  const at = new Map(nodes.map((n) => [n.id, 0]));
  for (let i = 0; i <= nodes.length; i++) {
    let more = false;
    for (const e of edges) if (at.get(e.b) < at.get(e.a) + 1) at.set(e.b, at.get(e.a) + 1), (more = true);
    if (!more) break;
    if (i === nodes.length) return null; // it leads round
  }
  for (let i = 0; i < nodes.length; i++) for (const n of nodes) {
    const out = edges.filter((e) => e.a === n.id).map((e) => at.get(e.b));
    if (out.length) at.set(n.id, Math.min(...out) - 1);
  }
  return edges.every((e) => at.get(e.b) - at.get(e.a) === 1) ? at : null;
}

/** Causes on the left, what comes of them to the right. @returns places and lines, or null when the things do not stand like that */
function columns(t, nodes, edges, room) {
  if (nodes.length < 4 || nodes.length > 11 || edges.length < nodes.length - 1 || edges.length > 14 || edges.some((e) => e.both)) return null;
  if (new Set(edges.flatMap((e) => [e.a, e.b])).size !== nodes.length) return null;
  const at = levels(nodes, edges);
  if (!at) return null;
  const count = Math.max(...at.values()) + 1, cols = Array.from({ length: count }, (_, c) => nodes.filter((n) => at.get(n.id) === c)), rows = Math.max(...cols.map((c) => c.length));
  if (count < 2 || count > 5 || rows > 5 || rows < 2) return null;
  // Each stands at the height of what it belongs to.
  const rank = new Map();
  cols.forEach((c) => c.forEach((n, i) => rank.set(n.id, i - (c.length - 1) / 2)));
  const near = (n) => { const of = edges.filter((e) => e.a === n.id || e.b === n.id).map((e) => rank.get(e.a === n.id ? e.b : e.a)); return of.reduce((a, b) => a + b, 0) / of.length; };
  for (let r = 0; r < 4; r++) for (const c of r % 2 ? [...cols].reverse() : cols) {
    const want = new Map(c.map((n) => [n.id, near(n)]));
    c.sort((a, b) => want.get(a.id) - want.get(b.id)).forEach((n, i) => rank.set(n.id, i - (c.length - 1) / 2));
  }
  const byId = new Map(nodes.map((n) => [n.id, n])), many = (id, end) => edges.filter((e) => e[end] === id).length;
  // Where they do not fit above each other, the things of a full column lie on their side.
  for (const [max, lying] of rows > 4 ? [[120, true], [88, true]] : rows > 2 ? [[120, false], [88, false], [88, true]] : count > 4 ? [[88, false], [77, false], [64, false]] : [[120, false], [88, false]]) {
    label(edges, max, max < 80 ? 18 : 34);
    const need = Array.from({ length: count - 1 }, (_, c) => Math.max(count > 4 ? 44 : 58, ...edges.filter((e) => e.block && at.get(e.a) === c).map((e) => e.room + 8)));
    for (let size = rows > 2 ? 128 : 160; size >= 55; size -= 7) {
      // Where many stand over each other in cards, the picture lies beside its name.
      const flat = (n) => look(t).node !== 'disc' && cols[at.get(n.id)].length > 2;
      const most = Math.max(count > 4 ? 98 : 112, Math.min(170, (room.w - need.reduce((a, b) => a + b, 0)) / count - 26));
      nodes.forEach((n) => (lying && cols[at.get(n.id)].length > 2 ? sized(t, n, size * 0.8, most - 20, true) : sized(t, n, flat(n) ? Math.min(size, 84) : size, most)));
      const wide = cols.map((c) => Math.max(...c.map((n) => n.m.w))), sum = wide.reduce((a, b) => a + b, 0) + need.reduce((a, b) => a + b, 0);
      if (sum > room.w || cols.some((c) => c.reduce((s, n) => s + n.m.h, 0) + (c.length - 1) * 16 > room.h)) continue;
      const extra = Math.min(70, (room.w - sum) / (count - 1)), places = new Map(), lines = new Map();
      let x = 0;
      cols.forEach((c, i) => {
        const high = c.reduce((s, n) => s + n.m.h, 0), gap = c.length > 1 ? Math.min(c.length > 2 ? 34 : 64, (room.h - high) / (c.length - 1)) : 0;
        let y = -(high + gap * (c.length - 1)) / 2;
        // Pictures that lie beside their names stand in one line.
        for (const n of c) places.set(n.id, { x: x + (n.m.lying ? n.m.w : wide[i]) / 2, y: y + n.m.h / 2 }), (y += n.m.h + gap);
        x += wide[i] + (need[i] || 0) + extra;
      });
      const said = [];
      for (const e of edges) {
        const A = byId.get(e.a), B = byId.get(e.b), a = places.get(e.a), b = places.get(e.b), p = bend([a.x + side(A), a.y - A.m.up], [b.x - side(B) - 2, b.y - B.m.up]), short = e.block && Math.abs(p[0][1] - p.at(-1)[1]) < 14 && e.block.w + 60 > p.at(-1)[0] - p[0][0];
        const f = Math.round(24 * (many(e.a, 'a') > 1 ? 0.6 : many(e.b, 'b') > 1 ? 0.4 : 0.5)), l = e.block ? { x: p[f][0], y: p[f][1] - (short ? e.block.h / 2 + 10 : 0) } : null; // on a short line words would hide it
        if (l) said.push(boxOf(l, e.block));
        lines.set(e.id, { points: p, label: l, free: true });
      }
      const solid = nodes.map((n) => ({ x: places.get(n.id).x - n.m.w / 2, y: places.get(n.id).y - n.m.h / 2, w: n.m.w, h: n.m.h }));
      if (said.some((q, i) => said.some((o, j) => j > i && meets(q, o)) || solid.some((o) => meets(q, o)))) continue;
      if (nodes.some((n) => n.m.label && cutOff(n.m)) && size > 80) continue;
      return { nodes: places, edges: lines, name: 'columns' };
    }
  }
  return null;
}

/** The things of a chain one after another, or null when it is none. */
function chainOf(nodes, edges) {
  if (edges.length !== nodes.length - 1 || edges.some((e) => e.both)) return null;
  const next = new Map(edges.map((e) => [e.a, e])), first = nodes.find((n) => !edges.some((e) => e.b === n.id)), out = [first];
  while (first && out.length < nodes.length) {
    const to = nodes.find((n) => n.id === next.get(out.at(-1).id)?.b);
    if (!to || out.includes(to)) return null;
    out.push(to);
  }
  return first ? out : null;
}

/** A chain of four and more runs to and fro in rows, with its words over its lines. */
function winding(t, nodes, edges, room, lying = false) {
  const n = nodes.length, chain = n >= 4 && n <= 10 && chainOf(nodes, edges);
  if (!chain) return null;
  const next = new Map(edges.map((e) => [e.a, e]));
  const set = (q, size, max) => sized(t, q, size, lying ? Math.max(96, max - size - 24) : max, lying);
  let best = null;
  for (let cols = 2; cols <= Math.min(5, n); cols++) {
    const rows = Math.ceil(n / cols);
    if (rows > 3 || n - cols * (rows - 1) < 1 || (rows === 1 && n > 4)) continue;
    label(edges, cols > 3 ? 88 : 116, 26);
    const across = chain.flatMap((q, i) => (i + 1 < n && Math.floor(i / cols) === Math.floor((i + 1) / cols) ? [next.get(q.id)] : [])), turns = edges.filter((e) => !across.includes(e)), gap = Math.max(58, ...across.map((e) => e.room || 0)), down = Math.max(46, ...turns.map((e) => (e.block ? e.block.h + 40 : 0)));
    for (let size = 168; size >= 48 && size > (best?.size || 0); size -= 6) {
      nodes.forEach((q) => set(q, size, Math.max(116, Math.min(190, (room.w - gap * (cols - 1)) / cols - 20))));
      const w = Math.max(...nodes.map((q) => q.m.w)), h = Math.max(...nodes.map((q) => q.m.h));
      if (cols * w + (cols - 1) * gap > room.w || rows * h + (rows - 1) * down > room.h || nodes.some((q) => cutOff(q.m))) continue;
      best = { size, cols, rows, gap, down, w, h, edges: new Map(edges.map((e) => [e.id, e.block])) };
      break;
    }
  }
  if (!best) return lying || n < 5 ? null : winding(t, nodes, edges, room, true); // names beside their pictures need less height
  const { cols, rows, w, h, size } = best;
  edges.forEach((e) => (e.block = best.edges.get(e.id)));
  nodes.forEach((q) => set(q, size, Math.max(116, Math.min(190, (room.w - best.gap * (cols - 1)) / cols - 20))));
  const step = w + Math.min(best.gap + 70, (room.w - cols * w) / Math.max(1, cols - 1)), fall = h + (rows > 1 ? Math.min(best.down + 26, (room.h - rows * h) / (rows - 1)) + (room.low || 0) / (rows - 1) : 0), at = new Map(), lines = new Map();
  chain.forEach((q, i) => {
    const r = Math.floor(i / cols), c = i % cols, here = Math.min(cols, n - r * cols), x = (c - (here - 1) / 2) * step * (here < cols && here > 1 ? Math.min(1.3, (cols - 0.6) / here) : 1);
    at.set(q.id, { x: r % 2 ? -x : x, y: (r - (rows - 1) / 2) * fall, r });
  });
  chain.slice(1).forEach((B, i) => {
    const A = chain[i], e = next.get(A.id), a = at.get(A.id), b = at.get(B.id);
    if (a.r === b.r) {
      const s = Math.sign(b.x - a.x), y = a.y - (A.m.up + B.m.up) / 2, p = [[a.x + s * side(A), a.y - A.m.up], [b.x - s * side(B), b.y - B.m.up]], long = Math.abs(p[1][0] - p[0][0]);
      // Words of more than one line, or short ones on a short line, stand over it.
      lines.set(e.id, { points: p, label: e.block ? { x: (p[0][0] + p[1][0]) / 2, y: e.block.w + 60 > long ? y - e.block.h / 2 - 9 : y } : null, free: true });
    } else {
      const from = [a.x, a.y + A.m.h / 2 + 5], to = [b.x, b.y - B.m.h / 2 - 2], p = Math.abs(from[0] - to[0]) < 2 ? [from, to] : drop(from, to), m = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      lines.set(e.id, { points: p, label: e.block ? { x: m[0], y: m[1] } : null, free: true });
    }
  });
  return { nodes: at, edges: lines, name: 'winding', rows };
}

module.exports = { columns, winding, chainOf, bend, label, question };
