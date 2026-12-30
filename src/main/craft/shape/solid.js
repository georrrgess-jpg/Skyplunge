'use strict';
// Joins solids and cuts them out of each other, so that what comes out is closed: a file that every slicer takes.
//
// Why it holds: corners are whole numbers of 0.00001 mm. A face is never kept as rounded corners but as the planes that bound
// it, and a new corner is always where three planes of the shapes that went in meet. On which side of a plane a corner lies is
// worked out in ordinary numbers when that is certain, and in whole numbers of any length when it is close. So the pieces of
// neighbouring faces fit exactly. Only at the very end corners are rounded, by number and not by place, which cannot open a seam.
//
//   compute(tree) => { points: [[x, y, z] in mm], faces: [[a, b, c]], plane: [number for each face], open, pinched }
//   tree: { solid } from `solid(…)`, or { op: 'union' | 'difference' | 'intersection', of: [tree, …] }
const { rings, nest, triangles } = require('./flat');

const GRID = 1e5;
const SURE = 1e-4; // in steps of the grid; the ordinary numbers are good to a thousandth of it
const NEAR = 60; // corners as close as this, 0.0006 mm, become one
const MANY = 40;
let cutId = 0; // planes that only divide the room, each with a number of its own

const abs = (n) => (n < 0n ? -n : n);
const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
const grid = (p) => p.map((v) => Math.round(v * GRID) || 0);

/** Each plane once, whatever it was made from. a x + b y + c z + d = 0 */
class Planes {
  constructor() { this.all = new Map(); }
  of(a, b, c, d) {
    let g = 0n;
    for (const v of [a, b, c, d]) if (v) g = g === 1n ? 1n : gcd(g, v);
    if (g > 1n) ([a, b, c, d] = [a / g, b / g, c / g, d / g]);
    const dir = a > 0n || (!a && (b > 0n || (!b && c > 0n))) ? 1 : -1;
    if (dir < 0) ([a, b, c, d] = [-a, -b, -c, -d]);
    const key = `${a},${b},${c},${d}`;
    let plane = this.all.get(key);
    if (!plane) {
      const n = [Number(a), Number(b), Number(c)], l = Math.hypot(...n);
      this.all.set(key, (plane = { id: this.all.size, a, b, c, d, x: n[0] / l, y: n[1] / l, z: n[2] / l, w: Number(d) / l }));
    }
    return { plane, dir };
  }
  through(p, q, r) {
    const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]].map(BigInt), [vx, vy, vz] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]].map(BigInt);
    const a = uy * vz - uz * vy, b = uz * vx - ux * vz, c = ux * vy - uy * vx;
    return !a && !b && !c ? null : this.of(a, b, c, -(a * BigInt(p[0]) + b * BigInt(p[1]) + c * BigInt(p[2])));
  }
}

const exact = (v) => (v.h ||= [BigInt(v.x), BigInt(v.y), BigInt(v.z), 1n]);
/** 1, 0 or -1: on which side of the plane a corner is */
function side(v, s) {
  if (v.on && v.on.includes(s.id)) return 0;
  const f = s.x * v.x + s.y * v.y + s.z * v.z + s.w;
  if (f > SURE) return 1;
  if (f < -SURE) return -1;
  const [x, y, z, w] = exact(v), e = s.a * x + s.b * y + s.c * z + s.d * w;
  return e > 0n ? 1 : e < 0n ? -1 : 0;
}
const ratio = (n, d) => { // a quotient of long numbers as an ordinary one
  const whole = n / d, rest = n % d, l = d.toString(2).length, k = l > 60 ? BigInt(l - 60) : 0n;
  return Number(whole) + Number(rest >> k) / Number(d >> k);
};
function meet(p, q, r) {
  const qr = [q.b * r.c - q.c * r.b, q.c * r.a - q.a * r.c, q.a * r.b - q.b * r.a], rp = [r.b * p.c - r.c * p.b, r.c * p.a - r.a * p.c, r.a * p.b - r.b * p.a], pq = [p.b * q.c - p.c * q.b, p.c * q.a - p.a * q.c, p.a * q.b - p.b * q.a];
  let w = p.a * qr[0] + p.b * qr[1] + p.c * qr[2], h = [0, 1, 2].map((i) => -(p.d * qr[i] + q.d * rp[i] + r.d * pq[i]));
  if (w < 0n) (w = -w), (h = h.map((v) => -v));
  return { h: [...h, w], x: ratio(h[0], w), y: ratio(h[1], w), z: ratio(h[2], w), on: [p.id, q.id, r.id] };
}

/** A face is { plane, dir, v: corners, e: the plane that bounds it from corner i to the next }, never with a dent. */
function split(f, s) {
  const { v, e } = f, n = v.length, at = new Array(n);
  let up = 0, down = 0;
  for (let i = 0; i < n; i++) { const k = (at[i] = side(v[i], s)); if (k > 0) up++; else if (k < 0) down++; }
  if (!up && !down) return { flat: true };
  if (!down) return { pos: f };
  if (!up) return { neg: f };
  const pos = { plane: f.plane, dir: f.dir, v: [], e: [] }, neg = { plane: f.plane, dir: f.dir, v: [], e: [] };
  const put = (t, c, edge) => { t.v.push(c); t.e.push(edge); };
  for (let i = 0; i < n; i++) {
    const a = at[i], b = at[(i + 1) % n];
    if (a > 0) put(pos, v[i], e[i]);
    else if (a < 0) put(neg, v[i], e[i]);
    else (put(pos, v[i], b < 0 ? s : e[i]), put(neg, v[i], b > 0 ? s : e[i]));
    if (a * b < 0) { const m = meet(f.plane, e[i], s); put(pos, m, a > 0 ? s : e[i]); put(neg, m, a < 0 ? s : e[i]); }
  }
  return { pos, neg };
}
function boxOf(vs) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const { x, y, z } of vs) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
  return b;
}
const apart = (a, b) => a[0] > b[3] + 1 || b[0] > a[3] + 1 || a[1] > b[4] + 1 || b[1] > a[4] + 1 || a[2] > b[5] + 1 || b[2] > a[5] + 1;

/**
 * A solid from its corners in mm and its faces, each a list of corner numbers seen counter-clockwise from outside.
 * @param dents whether faces may have dents, then they are cut into triangles first
 */
function solid(points, faces, dents = false) {
  const p = points.map(grid), out = [];
  for (let f of faces) {
    f = f.filter((c, i) => { const q = p[f[(i + 1) % f.length]]; return p[c][0] !== q[0] || p[c][1] !== q[1] || p[c][2] !== q[2]; });
    if (f.length > 2) out.push(f);
  }
  return { p, faces: out, dents };
}

/** The faces of a solid as bounded by planes. */
function bounded({ p, faces, dents }, planes) {
  const out = [], corners = p.map(([x, y, z]) => ({ x, y, z, h: null, on: null }));
  const add = (f, known) => {
    const { plane, dir } = known, n = [plane.x, plane.y, plane.z].map(Math.abs), k = n[0] >= n[1] && n[0] >= n[2] ? 0 : n[1] >= n[2] ? 1 : 2;
    out.push({ plane, dir, v: f.map((c) => corners[c]), e: f.map((c, i) => { // upright on the face, along the edge
      const a = p[c], b = p[f[(i + 1) % f.length]], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map(BigInt), m = k === 0 ? [0n, d[2], -d[1]] : k === 1 ? [-d[2], 0n, d[0]] : [d[1], -d[0], 0n];
      return planes.of(...m, -(m[0] * BigInt(a[0]) + m[1] * BigInt(a[1]) + m[2] * BigInt(a[2]))).plane;
    }) });
  };
  const three = (a, b, c) => { const known = planes.through(p[a], p[b], p[c]); if (known) add([a, b, c], known); };
  for (const f of faces) {
    if (f.length === 3) { three(...f); continue; }
    let known = null;
    for (let i = 1; i < f.length - 1 && !known; i++) known = planes.through(p[f[0]], p[f[i]], p[f[i + 1]]);
    if (!known) continue;
    const even = f.every((c) => side(corners[c], known.plane) === 0);
    if (even && !dents) { add(f, known); continue; }
    // Newell's sum gives the way it faces, also when it has dents.
    const n = [0, 0, 0];
    f.forEach((c, i) => { const a = p[c], b = p[f[(i + 1) % f.length]]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); });
    const m = n.map(Math.abs), k = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2, [u, v] = k === 0 ? [1, 2] : k === 1 ? [2, 0] : [0, 1];
    const at = n[k] > 0 ? (c) => [p[c][u], p[c][v]] : (c) => [p[c][v], p[c][u]];
    for (const t of triangles({ outer: f, holes: [] }, at)) three(...t);
  }
  return out;
}

/** The space cut up by the planes of a solid: which side is which is known at the ends. */
class Space {
  constructor(faces) { this.faces = faces; this.root = this.build(faces); }

  build(faces) {
    if (faces.length > MANY) { // halves first, so that round things do not become one long chain
      const b = boxOf(faces.flatMap((f) => f.v)), k = [0, 1, 2].sort((i, j) => b[j + 3] - b[j] - (b[i + 3] - b[i]))[0], key = 'xyz'[k];
      const mid = faces.map((f) => f.v.reduce((s, c) => s + c[key], 0) / f.v.length).sort((x, y) => x - y)[faces.length >> 1];
      const m = [0, 0, 0], at = 2 * Math.round(mid) + 1; // between two steps of the grid, where no corner can be
      m[k] = 2;
      const l = 2, s = { id: --cutId, a: BigInt(m[0]), b: BigInt(m[1]), c: BigInt(m[2]), d: BigInt(-at), x: m[0] / l, y: m[1] / l, z: m[2] / l, w: -at / l };
      const { pos, neg } = this.part(faces, s);
      if (Math.max(pos.length, neg.length) < faces.length * 0.85) return { s, pos: pos.length ? this.build(pos) : { ask: null }, neg: neg.length ? this.build(neg) : { ask: null } };
    }
    let best = faces[0], least = Infinity;
    if (faces.length > 3) for (let i = 0, step = Math.max(1, Math.floor(faces.length / 6)); i < faces.length; i += step) {
      let cuts = 0, up = 0, down = 0;
      const s = faces[i].plane;
      for (const f of faces) {
        let u = 0, d = 0;
        for (const v of f.v) { const h = s.x * v.x + s.y * v.y + s.z * v.z + s.w; if (h > 1) u = 1; else if (h < -1) d = 1; }
        if (u && d) cuts++; else if (u) up++; else down++;
      }
      const cost = cuts * 8 + Math.abs(up - down);
      if (cost < least) (least = cost), (best = faces[i]);
    }
    const { pos, neg } = this.part(faces, best.plane);
    return { s: best.plane, pos: pos.length ? this.build(pos) : best.dir > 0 ? 0 : 1, neg: neg.length ? this.build(neg) : best.dir > 0 ? 1 : 0 };
  }

  part(faces, s) {
    const pos = [], neg = [];
    for (const f of faces) { if (f.plane === s) continue; const r = split(f, s); if (r.pos) pos.push(r.pos); if (r.neg) neg.push(r.neg); }
    return { pos, neg };
  }

  /** Cuts a face where it goes in or out. @param way 1: what lies just before it counts, -1: just behind it. @returns [[piece, is inside, lies on a face]] */
  sort(face, way) {
    const out = [], line = [[face, this.root, false]];
    while (line.length) {
      const [f, node, on] = line.pop();
      if (node === 0 || node === 1) { out.push([f, node, on]); continue; }
      if ('ask' in node) { node.ask ??= this.holds(f) ? 1 : 0; out.push([f, node.ask, on]); continue; }
      const r = f.plane === node.s ? { flat: true } : split(f, node.s);
      if (r.flat) { line.push([f, f.dir * way > 0 ? node.pos : node.neg, true]); continue; }
      if (r.pos) line.push([r.pos, node.pos, on]);
      if (r.neg) line.push([r.neg, node.neg, on]);
    }
    return out;
  }

  /** Whether the middle of a piece is in the solid, for the empty rooms that have no face of it. */
  holds(f) {
    const c = ['x', 'y', 'z'].map((k) => f.v.reduce((s, v) => s + v[k], 0) / f.v.length), d = [0.5773, 0.2113, 0.7887];
    let n = 0;
    for (const { v, plane: s, dir } of this.faces) {
      const down = s.x * d[0] + s.y * d[1] + s.z * d[2];
      if (Math.abs(down) < 1e-12) continue;
      const t = -(s.x * c[0] + s.y * c[1] + s.z * c[2] + s.w) / down;
      if (t <= 0) continue;
      const q = [c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t];
      let all = true;
      for (let i = 0; i < v.length && all; i++) {
        const a = v[i], b = v[(i + 1) % v.length], u = [b.x - a.x, b.y - a.y, b.z - a.z], w = [q[0] - a.x, q[1] - a.y, q[2] - a.z];
        all = ((u[1] * w[2] - u[2] * w[1]) * s.x + (u[2] * w[0] - u[0] * w[2]) * s.y + (u[0] * w[1] - u[1] * w[0]) * s.z) * dir >= 0;
      }
      if (all) n += down * dir > 0 ? 1 : -1;
    }
    return n > 0;
  }
}

/** Numbers for corners; those that are the same point get the same one. */
class Corners {
  constructor(size) { Object.assign(this, { size, cells: new Map(), all: [] }); }
  of(x, y, z) {
    const { size } = this, c = [x, y, z].map((v) => Math.floor(v / size)), near = [x, y, z].map((v, i) => (v / size - c[i] < 0.5 ? -1 : 1));
    for (let k = 0; k < 8; k++) {
      const list = this.cells.get(`${c[0] + (k & 1 && near[0])},${c[1] + (k & 2 && near[1])},${c[2] + (k & 4 && near[2])}`);
      if (list) for (const i of list) { const q = this.all[i]; if (Math.abs(q[0] - x) < size / 2 && Math.abs(q[1] - y) < size / 2 && Math.abs(q[2] - z) < size / 2) return i; }
    }
    const key = c.join(), list = this.cells.get(key);
    list ? list.push(this.all.length) : this.cells.set(key, [this.all.length]);
    return this.all.push([x, y, z]) - 1;
  }
}

/** Whether a point is in the whole, as far as is known: `has` says for each solid true, false, or undefined when nobody has looked yet. */
function value(t, has) {
  if (t.leaf !== undefined) return has(t.leaf);
  if (!t.of.length) return false;
  const all = t.op === 'intersection' || t.op === 'difference';
  let sure = all;
  for (let i = 0; i < t.of.length; i++) {
    let v = value(t.of[i], has);
    if (t.op === 'difference' && i) v = v === undefined ? v : !v;
    if (v === !all) return v;
    if (v === undefined) sure = undefined;
  }
  return sure;
}

/** The pieces of all faces that are on the outside of the whole. @param tick is called now and then and may throw, to stop */
function pieces(tree, tick = () => {}) {
  const planes = new Planes(), leaves = [];
  const number = (t) => (t.solid ? { leaf: leaves.push(t.solid) - 1 } : { op: t.op, of: t.of.map(number) });
  const wish = number(tree), solids = leaves.map((s) => { const faces = bounded(s, planes); return { faces, box: boxOf(faces.flatMap((f) => f.v)), space: null, planes: new Set(faces.map((f) => f.plane)) }; }), out = [];
  solids.forEach((own, i) => {
    const others = solids.map((s, j) => j).filter((j) => j !== i && solids[j].faces.length && !apart(solids[j].box, own.box));
    for (const face of own.faces) {
      tick();
      const bounds = boxOf(face.v), near = others.filter((j) => !apart(solids[j].box, bounds)), close = new Set([i, ...near]);
      let list = [{ f: face, before: new Map([[i, false]]), behind: new Map([[i, true]]) }];
      const far = (n) => !close.has(n); // too far away to matter
      const same = near.filter((j) => j < i && solids[j].planes.has(face.plane)), keep = [], put = (into, it) => { // what is settled is not cut any further, or even left out at once
        const a = value(wish, (n) => (far(n) ? false : it.before.get(n))), b = value(wish, (n) => (far(n) ? false : it.behind.get(n)));
        if (a === undefined || b === undefined || (a !== b && same.some((j) => !it.before.has(j)))) into.push(it); // an earlier solid may have the very same face
        else if (a !== b) keep.push([it, a]);
      };
      const first = [];
      put(first, list[0]);
      list = first;
      for (const j of near) {
        const o = solids[j], next = [];
        for (const it of list) {
          const add = (f, a, b) => put(next, { f, before: new Map(it.before).set(j, a), behind: new Map(it.behind).set(j, b) });
          if (apart(o.box, boxOf(it.f.v))) { add(it.f, false, false); continue; }
          o.space ||= new Space(o.faces);
          let got = o.space.sort(it.f, 1).flatMap(([f, a, on]) => (on ? o.space.sort(f, -1).map(([g, b]) => [g, a, b]) : [[f, a, a]]));
          if (got.every((g) => g[1] === got[0][1] && g[2] === got[0][2])) got = [[it.f, got[0][1], got[0][2]]]; // cut for nothing
          for (const [f, a, b] of got) if (a === b || j > i) add(f, !!a, !!b); // where two faces lie on each other, one is enough
        }
        list = next;
      }
      for (const [{ f }, turn] of keep) out.push({ f, turn });
    }
  });
  return out;
}

/** Pieces that lie in one plane become whole faces again: their outlines, without what was only a cut. */
function outlines(list) {
  const corners = new Corners(SURE * 4), groups = new Map(), at = corners.all, edges = [];
  for (const { f, turn } of list) {
    const ids = f.v.map((v) => corners.of(v.x, v.y, v.z)), dir = f.dir * (turn ? -1 : 1), key = `${f.plane.id}:${dir}`;
    if (turn) ids.reverse();
    const g = groups.get(key) || groups.set(key, { plane: f.plane, dir, out: new Map() }).get(key);
    ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; if (a !== b) edges.push([g, a, b]); });
  }
  // A corner that lies in the middle of somebody else's edge becomes a corner of that edge too.
  const all = boxOf(at.map(([x, y, z]) => ({ x, y, z }))), cell = Math.max(1, ...[0, 1, 2].map((k) => all[k + 3] - all[k])) / Math.min(96, Math.max(4, Math.cbrt(at.length) * 2)), rooms = new Map(), num = (p) => p.map((v, k) => Math.floor((v - all[k]) / cell));
  at.forEach((p, i) => { const [a, b, c] = num(p), k = a + b * 128 + c * 16384; const r = rooms.get(k); r ? r.push(i) : rooms.set(k, [i]); });
  const had = new Map();
  const between = (a, b) => {
    const key = a < b ? a * 1e7 + b : b * 1e7 + a;
    let mid = had.get(key);
    if (!mid) {
      const p = at[Math.min(a, b)], q = at[Math.max(a, b)], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), found = [];
      const steps = Math.max(1, Math.ceil(l / cell)), seen = new Set();
      for (let i = 0; i <= steps; i++) { // the rooms along the edge, and those that touch them
        const m = num(p.map((v, k) => v + (d[k] * i) / steps));
        for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) seen.add(m[0] + x + (m[1] + y) * 128 + (m[2] + z) * 16384);
      }
      for (const r of seen) for (const i of rooms.get(r) || []) {
        if (i === a || i === b) continue;
        const w = [at[i][0] - p[0], at[i][1] - p[1], at[i][2] - p[2]], t = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / l;
        if (t > 0 && t < l && Math.hypot(w[0] - (d[0] * t) / l, w[1] - (d[1] * t) / l, w[2] - (d[2] * t) / l) < SURE * 4) found.push([t, i]);
      }
      had.set(key, (mid = found.sort((x, y) => x[0] - y[0]).map((x) => x[1])));
    }
    return a < b ? mid : [...mid].reverse();
  };
  const link = (g, a, b) => { // there and back again is no edge
    const back = g.out.get(b), i = back ? back.indexOf(a) : -1;
    if (i >= 0) back.splice(i, 1);
    else (g.out.get(a) || g.out.set(a, []).get(a)).push(b);
  };
  for (const [g, a, b] of edges) { let from = a; for (const m of [...between(a, b), b]) (link(g, from, m), (from = m)); }
  // Corners in the middle of a straight edge that no face needs any more.
  const beside = new Map(), of = new Map();
  for (const g of groups.values()) for (const [a, tos] of g.out) for (const b of tos) for (const [x, y] of [[a, b], [b, a]]) { (beside.get(x) || beside.set(x, new Set()).get(x)).add(y); (of.get(x) || of.set(x, new Set()).get(x)).add(g); }
  for (const [v, set] of beside) {
    if (set.size !== 2) continue;
    const [a, b] = set, p = at[a], d = at[b].map((x, k) => x - p[k]), l = Math.hypot(...d), w = at[v].map((x, k) => x - p[k]), t = w.reduce((s, x, k) => s + x * d[k], 0) / l;
    if (!(t > 0 && t < l) || Math.hypot(...w.map((x, k) => x - (d[k] * t) / l)) > SURE * 4 || beside.get(a).has(b)) continue;
    const gs = [...of.get(v)];
    if (gs.some((g) => (g.out.get(v) || []).length !== 1)) continue;
    for (const g of gs) { const to = g.out.get(v)[0], from = to === a ? b : a, list2 = g.out.get(from); g.out.delete(v); list2[list2.indexOf(v)] = to; }
    beside.get(a).delete(v); beside.get(a).add(b); beside.get(b).delete(v); beside.get(b).add(a); set.clear();
  }
  const faces = [];
  for (const { plane: s, dir, out } of groups.values()) {
    const list2 = [...out].flatMap(([a, tos]) => tos.map((b) => [a, b]));
    if (!list2.length) continue;
    const n = [s.x, s.y, s.z].map((v) => v * dir), m = n.map(Math.abs), k = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2, [u, v] = k === 0 ? [1, 2] : k === 1 ? [2, 0] : [0, 1];
    const flat = n[k] > 0 ? (i) => [at[i][u], at[i][v]] : (i) => [at[i][v], at[i][u]], found = rings(list2, flat);
    if (!found) throw new Error('a face did not close');
    faces.push({ n, parts: nest(found, flat), flat });
  }
  return { at, faces };
}

/** @param options { tick } */
function compute(tree, options = {}) {
  const { at, faces } = outlines(pieces(tree, options.tick)), last = new Corners(NEAR), number = at.map((p) => last.of(...p)), tris = new Map(), planeOf = [];
  let plane = 0;
  for (const { parts, flat } of faces) {
    for (const part of parts) for (const t of triangles(part, flat)) {
      let [a, b, c] = t.map((i) => number[i]);
      if (a === b || b === c || a === c) continue; // smaller than can be made; its neighbours meet instead
      while (a > b || a > c) [a, b, c] = [b, c, a];
      if (!tris.delete(`${a},${c},${b}`)) tris.set(`${a},${b},${c}`, [a, b, c, plane]);
    }
    plane++;
  }
  const used = new Map(), points = [], out = [];
  for (const [a, b, c, p] of tris.values()) {
    out.push([a, b, c].map((i) => used.get(i) ?? (used.set(i, points.length), points.push(last.all[i].map((v) => Math.round(v) / GRID)) - 1)));
    planeOf.push(p);
  }
  return { points, faces: out, plane: planeOf, ...sound(out) };
}

/** What is wrong with a mesh: edges without a neighbour, and edges where more than two faces meet. */
function sound(faces) {
  const seen = new Map();
  for (const f of faces) for (let i = 0; i < 3; i++) { const a = f[i], b = f[(i + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`, e = seen.get(key) || seen.set(key, [0, 0]).get(key); e[0] += a < b ? 1 : -1; e[1]++; }
  let open = 0, pinched = 0;
  for (const [sum, n] of seen.values()) { if (sum) open++; else if (n > 2) pinched++; }
  return { open, pinched };
}

const size = ({ points, faces }) => faces.reduce((s, [a, b, c]) => { const [p, q, r] = [points[a], points[b], points[c]]; return s + (p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6; }, 0);

module.exports = { compute, solid, pieces, outlines, sound, volume: size, boxOf, GRID };
