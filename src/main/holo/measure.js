'use strict';
// Where the parts of a hologram are, worked out without drawing them: how far a place is from a part, places on the skin
// of a part, and the room that it takes. mend.js finds with it what floats, and change.js where a door goes.
const RAD = Math.PI / 180;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); };

/** The rotation of three.js for degrees round x, y and z, as three rows */
function turnBy([x, y, z] = [0, 0, 0]) {
  const [a, b, c, d, e, f] = [Math.cos(x * RAD), Math.sin(x * RAD), Math.cos(y * RAD), Math.sin(y * RAD), Math.cos(z * RAD), Math.sin(z * RAD)];
  return [[c * e, -c * f, d], [a * f + b * e * d, a * e - b * f * d, -b * c], [b * f - a * e * d, b * e + a * f * d, a * c]];
}
const out = (m, p) => m.map((r) => dot(r, p)), into = (m, p) => [0, 1, 2].map((k) => m[0][k] * p[0] + m[1][k] * p[1] + m[2][k] * p[2]);
function about(axis, a, [x, y, z]) {
  const c = Math.cos(a), s = Math.sin(a);
  return axis === 'x' ? [x, y * c - z * s, y * s + z * c] : axis === 'z' ? [x * c - y * s, x * s + y * c, z] : [x * c + z * s, y, z * c - x * s];
}

const line = (p, a, b, r1, r2) => { const d = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1))); return len(sub(p, add(a, d, t))) - (r1 + (r2 - r1) * t); };
const block = (p, h) => { const q = p.map((v, i) => Math.abs(v) - h[i]); return len(q.map((v) => Math.max(v, 0))) + Math.min(0, Math.max(...q)); };
const post = (p, r, h) => { const a = Math.hypot(p[0], p[2]) - r, b = Math.abs(p[1]) - h / 2; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)); };
function polygon(points, x, y) {
  let d = Infinity, inside = false;
  points.forEach(([ax, ay = 0], i) => {
    const [bx, by = 0] = points[(i || points.length) - 1], ex = bx - ax, ey = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  });
  return inside ? -d : d;
}
const widest = (points, y) => { // of something spun round, at that height
  let r = 0;
  for (let i = 1; i < points.length; i++) { const [a, b = 0] = points[i - 1], [c, d = 0] = points[i]; if (y >= Math.min(b, d) && y <= Math.max(b, d)) r = Math.max(r, Math.abs(b === d ? Math.max(a, c) : a + ((c - a) * (y - b)) / (d - b))); }
  return r;
};

/** How far a place is from the skin of a part, both as the part itself sees it. Less than 0 is inside. */
function far(p, q) {
  const [a = 0.5, b = a, c = b, d] = p.size || [];
  switch (p.shape) {
    case 'ball': { const r = [a, b, c].map((v) => v || 0.01), k = Math.hypot(...q.map((v, i) => v / r[i])), l = Math.hypot(...q.map((v, i) => v / r[i] ** 2)); return l ? (k * (k - 1)) / l : -Math.min(...r); }
    case 'shell': { const l = len(q); return Math.max(l - Math.max(a, b), Math.min(a, b) - l); }
    case 'box': case 'wedge': return block(q, [a / 2, b / 2, c / 2]);
    case 'pyramid': return block(q, [a / 2, b / 2, a / 2].map((v, i) => (i === 1 ? v : v * Math.max(0.02, Math.min(1, 0.5 - q[1] / b)))));
    case 'tube': case 'disc': case 'gear': case 'star': return post(q, a, b);
    case 'cone': return post(q, Math.max(0.001, a + ((p.top ?? 0) - a) * Math.max(0, Math.min(1, q[1] / b + 0.5))), b);
    case 'pipe': return Math.max(post(q, a, b), Math.min(c, a) - Math.hypot(q[0], q[2]));
    case 'ring': return Math.hypot(Math.hypot(q[0], q[2]) - a, q[1]) - b;
    case 'dome': return Math.max(len(q) - a, -q[1]);
    case 'capsule': return line(q, [0, -b / 2, 0], [0, b / 2, 0], a, a);
    case 'helix': return Math.max(Math.abs(Math.hypot(q[0], q[2]) - a) - (d ?? 0.1), Math.abs(q[1]) - b / 2);
    case 'arrow': return line(q, [-a / 2, 0, 0], [a / 2, 0, 0], b * 2, b * 2);
    case 'path': case 'limb': case 'strip': { let m = Infinity; p.points.forEach((x, i) => i && (m = Math.min(m, line(q, p.points[i - 1], x, ...[p.points[i - 1], x].map((e) => (p.shape === 'strip' ? Math.max(a, b) / 2 : e[3] ?? a)))))); return m; }
    case 'blob': return Math.min(...p.points.map((x) => len(sub(q, x)) - (x[3] ?? 0.5)));
    case 'turned': { const ys = p.points.map((x) => x[1] || 0), lo = Math.min(...ys), hi = Math.max(...ys); return post([q[0], q[1] - (lo + hi) / 2, q[2]], widest(p.points, Math.max(lo, Math.min(hi, q[1]))), hi - lo); }
    case 'slab': { const e = polygon(p.points, q[0], q[1]), f = Math.abs(q[2]) - (p.thick ?? 0.18) / 2; return Math.hypot(Math.max(e, 0), Math.max(f, 0)) + Math.min(0, Math.max(e, f)); }
    default: return len(q) - 0.5;
  }
}
const ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
/** Places all over the skin of a part, as it sees them itself */
function skin(p) {
  const [a = 0.5, b = a, c = b, d] = p.size || [], all = [], hoop = (r, y, z = 0) => ROUND.forEach(([x, k]) => all.push([x * r, y, k * r + z]));
  const cube = (x, y, z) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const k of [-1, 0, 1]) if (i || j || k) all.push([i * x, j * y, k * z]); };
  const post_ = (r, h, top = r) => { hoop(r, -h / 2); hoop((r + top) / 2, 0); hoop(top, h / 2); all.push([0, -h / 2, 0], [0, h / 2, 0]); };
  switch (p.shape) {
    case 'ball': case 'shell': { const r = p.shape === 'shell' ? [Math.max(a, b), Math.max(a, b), Math.max(a, b)] : [a, b, c]; for (const y of [-1, -0.7, 0, 0.7, 1]) ROUND.forEach(([x, z]) => { const k = Math.sqrt(1 - y * y); all.push([x * k * r[0], y * r[1], z * k * r[2]]); }); break; }
    case 'box': case 'wedge': cube(a / 2, b / 2, c / 2); break;
    case 'pyramid': cube(a / 2, 0, a / 2); all.push([0, b / 2, 0]); for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) all.push([(i * a) / 2, -b / 2, (k * a) / 2]); break;
    case 'cone': post_(a, b, p.top ?? 0); break;
    case 'ring': hoop(a + b, 0); hoop(a, b); hoop(a, -b); hoop(Math.max(0, a - b), 0); break;
    case 'dome': hoop(a, 0); hoop(a * 0.7, a * 0.7); all.push([0, a, 0], [0, 0, 0]); break;
    case 'capsule': hoop(a, -b / 2); hoop(a, b / 2); all.push([0, b / 2 + a, 0], [0, -b / 2 - a, 0]); break;
    case 'helix': hoop(a + (d ?? 0.1), -b / 2); hoop(a + (d ?? 0.1), b / 2); break;
    case 'arrow': all.push([-a / 2, 0, 0], [a / 2, 0, 0], [0, b, 0], [0, -b, 0]); break;
    case 'path': case 'limb': case 'strip': p.points.forEach((x, i) => { const r = p.shape === 'strip' ? b / 2 : x[3] ?? a, w = p.shape === 'strip' ? a / 2 : r; for (const e of [[w, 0, 0], [-w, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, w], [0, 0, -w]]) all.push(add(x, e)); if (i) all.push(add(p.points[i - 1], x).slice(0, 3).map((v) => v / 2)); }); break;
    case 'blob': p.points.forEach((x) => { for (const e of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) all.push(add(x, e, x[3] ?? 0.5)); }); break;
    case 'turned': p.points.forEach(([r, y = 0]) => (r > 1e-6 ? hoop(Math.abs(r), y) : all.push([0, y, 0]))); break;
    case 'slab': { const h = (p.thick ?? 0.18) / 2, n = p.points.length; p.points.forEach(([x, y = 0], i) => { const [u, v = 0] = p.points[(i + 1) % n]; all.push([x, y, h], [x, y, -h], [(x + u) / 2, (y + v) / 2, h], [(x + u) / 2, (y + v) / 2, -h]); }); const m = [0, 1].map((k) => p.points.reduce((s, q) => s + (q[k] || 0), 0) / n); all.push([...m, h], [...m, -h]); break; }
    default: post_(a, b);
  }
  return all;
}

/** A part as it stands in the model, also when its place is given on another one */
class Body {
  constructor(p, parts = []) {
    this.p = p;
    this.turn = turnBy(p.turn);
    this.up = p.in ? parts.find((q) => q.id === p.in) : null;
    if (this.up) this.up = new Body(this.up, parts);
    this.copies = p.copies;
  }
  world(q) {
    const w = add(out(this.turn, q), this.p.at);
    return this.up ? this.up.world(w) : w;
  }
  local(w) {
    if (this.up) w = this.up.local(w);
    return into(this.turn, sub(w, this.p.at));
  }
  /** @returns how far a place is from the nearest of its copies */
  far(w) {
    const c = this.copies;
    if (!c) return far(this.p, this.local(w));
    let best = Infinity;
    const n = Math.min(72, c.n * (c.more?.n || 1));
    for (let i = 0; i < n; i++) best = Math.min(best, far(this.p, this.local(c.axis ? about(c.axis, (-(i % c.n) / c.n) * 2 * Math.PI, sub(w, (c.more?.step || [0, 0, 0]).map((v) => v * Math.floor(i / c.n)))) : sub(w, c.step.map((v, k) => v * (i % c.n) + (c.more?.step[k] || 0) * Math.floor(i / c.n))))));
    return best;
  }
  /** Places on its skin; of copies on the first, or on all of them */
  skin(all = false) {
    const one = (this.own ||= skin(this.p).map((q) => this.world(q))), c = this.copies;
    if (!all || !c) return one;
    const list = [], n = Math.min(72, c.n * (c.more?.n || 1));
    for (let i = 0; i < n; i++) for (const q of one) list.push(c.axis ? add(about(c.axis, ((i % c.n) / c.n) * 2 * Math.PI, q), c.more?.step || [0, 0, 0], Math.floor(i / c.n)) : add(q, c.step.map((v, k) => v * (i % c.n) + (c.more?.step[k] || 0) * Math.floor(i / c.n))));
    return list;
  }
  get box() {
    return (this.room ||= boxOf(this.skin(true)));
  }
  moved() {
    this.own = this.room = null;
  }
}
const boxOf = (points) => ({ min: [0, 1, 2].map((k) => Math.min(...points.map((q) => q[k]))), max: [0, 1, 2].map((k) => Math.max(...points.map((q) => q[k]))) });
const joinBox = (list) => ({ min: [0, 1, 2].map((k) => Math.min(...list.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...list.map((b) => b.max[k]))) });
const spanOf = (b) => b.max.map((v, k) => v - b.min[k]), bulk = (b) => spanOf(b).reduce((n, v) => n * Math.max(v, 1e-4), 1);
/** The way out of a body at a place */
const slope = (body, w, e) => unit([0, 1, 2].map((k) => { const d = [0, 0, 0]; d[k] = e; return body.far(add(w, d)) - body.far(sub(w, d)); }));

/** How far two bodies are from each other. @returns { d, way: how the first has to move to touch the second } */
function between(a, b, e = 1e-3) {
  let best = { d: Infinity };
  for (const [x, y, sign] of [[a, b, -1], [b, a, 1]]) for (const w of x.skin()) { const d = y.far(w); if (d < best.d) best = { d, w, y, sign }; }
  if (best.d > 0 && best.y) best.way = slope(best.y, best.w, e).map((v) => v * best.d * best.sign);
  return best;
}

module.exports = { Body, far, skin, boxOf, joinBox, spanOf, bulk, slope, between, turnBy, out, into, add, sub, len, unit };
