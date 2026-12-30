// One solid taken out of another: a door out of a wall, the inside out of a box. Both are cut up along each other's faces
// (a tree of planes), so that the hole has walls of its own and the thing can be written to a file as a solid.
import * as T from '/three/three.module.min.js';

const EPS = 1e-5, MOST = 5200; // more faces than that take too long for something that is to appear at once
const WORK = 8e6; // and so do many holes one after the other: how often a face may be held against a plane for all of them, a second or two
let work = 0;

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
  const { n, w } = plane, { v } = f, kind = (p) => { const t = n.x * p.x + n.y * p.y + n.z * p.z - w; return t < -EPS ? 2 : t > EPS ? 1 : 0; };
  let all = 0;
  work++;
  for (let i = 0; i < v.length && all !== 3; i++) all |= kind(v[i].p); // asked millions of times, so without a list of its own
  if (all === 0) return void (plane.n.dot(f.plane.n) > 0 ? same : against).push(f);
  if (all === 1) return void front.push(f);
  if (all === 2) return void back.push(f);
  const kinds = v.map((q) => kind(q.p)), a = [], b = [];
  v.forEach((q, i) => {
    const j = (i + 1) % v.length, r = v[j];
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
/**
 * Cuts out of the faces what lies about a cutter. Its planes have no end: without this each of them would go through the
 * whole thing, and six round holes made a hundred thousand triangles out of a plain block.
 * @returns [what lies further away, what is to be cut]
 */
function about(list, cutter) {
  const box = new T.Box3(), far = [];
  for (const f of cutter) for (const q of f.v) box.expandByPoint(q.p);
  if (box.isEmpty()) return [list, []];
  box.expandByVector(box.getSize(new T.Vector3()).multiplyScalar(0.02).addScalar(EPS * 10));
  let near = list;
  for (const k of ['x', 'y', 'z']) for (const side of [1, -1]) {
    const plane = { n: new T.Vector3().setComponent('xyz'.indexOf(k), side), w: side > 0 ? box.max[k] : -box.min[k] }, rest = [];
    for (const f of near) split(plane, f, rest, rest, far, rest);
    near = rest;
  }
  return [far, near];
}
const count = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** @param g a solid  @param cutters [[geometry, matrix from its own place to that of g]]  @returns g without them, or g itself where that would take too long; of a great many holes only the first ones */
export function without(g, cutters) {
  let left = null;
  work = 0;
  for (const [c, m] of cutters) {
    if (count(g) + count(c) > MOST || !count(c) || work > WORK) continue;
    left ||= faces(g);
    const out = faces(c, m), [far, near] = about(left, out), a = new Tree(near.length ? near : left), b = new Tree(out); // where no face is near, the rest says whether that is inside
    left = [...far, ...b.keep(near, false), ...a.keep(out, true).map((f) => f.turned())];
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
