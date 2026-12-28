// One solid taken out of another: a door out of a wall, the inside out of a box. Both are cut up along each other's faces
// (a tree of planes), so that the hole has walls of its own and the thing can be written to a file as a solid.
import * as T from '/three/three.module.min.js';

const EPS = 1e-5, MOST = 5200; // more faces than that take too long for something that is to appear at once

class Vertex {
  constructor(p, n) {
    this.p = p;
    this.n = n;
  }
  to(o, t) {
    return new Vertex(this.p.clone().lerp(o.p, t), this.n.clone().lerp(o.n, t));
  }
}
class Face {
  constructor(v, plane) {
    this.v = v;
    if (plane) this.plane = plane;
    else {
      const n = v[1].p.clone().sub(v[0].p).cross(v[2].p.clone().sub(v[0].p)), l = n.length();
      this.flat = l < 1e-14;
      this.plane = { n: n.divideScalar(l || 1), w: 0 };
      this.plane.w = this.plane.n.dot(v[0].p);
    }
  }
  turned() {
    return new Face([...this.v].reverse().map((q) => new Vertex(q.p, q.n.clone().negate())), { n: this.plane.n.clone().negate(), w: -this.plane.w });
  }
}

/** Shares a face out to the two sides of a plane, cut in two if need be. */
function split(plane, f, same, against, front, back) {
  let all = 0;
  const kinds = f.v.map((q) => { const t = plane.n.dot(q.p) - plane.w, k = t < -EPS ? 2 : t > EPS ? 1 : 0; all |= k; return k; });
  if (all === 0) return void (plane.n.dot(f.plane.n) > 0 ? same : against).push(f);
  if (all === 1) return void front.push(f);
  if (all === 2) return void back.push(f);
  const a = [], b = [];
  f.v.forEach((q, i) => {
    const j = (i + 1) % f.v.length, r = f.v[j];
    if (kinds[i] !== 2) a.push(q);
    if (kinds[i] !== 1) b.push(q);
    if ((kinds[i] | kinds[j]) === 3) {
      const m = q.to(r, (plane.w - plane.n.dot(q.p)) / plane.n.dot(r.p.clone().sub(q.p)));
      a.push(m);
      b.push(m);
    }
  });
  if (a.length > 2) front.push(new Face(a, f.plane));
  if (b.length > 2) back.push(new Face(b, f.plane));
}

/** A tree of planes. Built and walked without calling itself, as that of something round is as deep as it has faces. */
class Tree {
  constructor(faces) {
    this.faces = [];
    this.front = this.back = this.plane = null;
    const todo = [[this, faces]];
    while (todo.length) {
      const [node, list] = todo.pop();
      if (!list.length) continue;
      if (!node.plane) node.plane = list[list.length >> 1].plane;
      const front = [], back = [];
      for (const f of list) split(node.plane, f, node.faces, node.faces, front, back);
      for (const [side, some] of [['front', front], ['back', back]]) if (some.length) todo.push([(node[side] ||= new Tree([])), some]);
    }
  }
  /** What of these faces lies outside of this solid, or inside of it */
  keep(faces, inside) {
    const out = [], todo = [[this, faces]];
    while (todo.length) {
      const [node, list] = todo.pop(), front = [], back = [];
      for (const f of list) split(node.plane, f, inside ? back : front, inside ? front : back, front, back);
      if (front.length) node.front ? todo.push([node.front, front]) : inside || out.push(...front);
      if (back.length) node.back ? todo.push([node.back, back]) : inside && out.push(...back);
    }
    return out;
  }
}

function faces(g, m) {
  const at = g.attributes.position, to = g.attributes.normal, i = g.index?.array, n = i ? i.length : at.count, out = [], turn = m && new T.Matrix3().getNormalMatrix(m);
  for (let k = 0; k < n; k += 3) {
    const f = new Face([0, 1, 2].map((q) => { const j = i ? i[k + q] : k + q, p = new T.Vector3().fromBufferAttribute(at, j), v = new T.Vector3().fromBufferAttribute(to, j); return new Vertex(m ? p.applyMatrix4(m) : p, turn ? v.applyMatrix3(turn).normalize() : v); }));
    if (!f.flat) out.push(f);
  }
  return out;
}
const count = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** @param g a solid  @param cutters [[geometry, matrix from its own place to that of g]]  @returns g without them, or g itself where that would take too long */
export function without(g, cutters) {
  let left = null;
  for (const [c, m] of cutters) {
    if (count(g) + count(c) > MOST || !count(c)) continue;
    left ||= faces(g);
    const out = faces(c, m), a = new Tree(left), b = new Tree(out);
    left = [...b.keep(left, false), ...a.keep(out, true).map((f) => f.turned())];
  }
  if (!left) return g;
  const pos = [], nor = [];
  for (const f of left) for (let k = 2; k < f.v.length; k++) for (const q of [f.v[0], f.v[k - 1], f.v[k]]) {
    pos.push(q.p.x, q.p.y, q.p.z);
    // Where two shapes meet their skins do not melt into each other
    const n = q.n.dot(f.plane.n) > 0.5 ? q.n : f.plane.n;
    nor.push(n.x, n.y, n.z);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return out;
}
