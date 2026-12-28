// The shapes of a hologram's parts. Rings, discs and gears lie flat; tubes, cones and springs stand up.
import * as T from '/three/three.module.min.js';

const V = (p) => new T.Vector3(p[0] || 0, p[1] || 0, p[2] || 0);

/** Which way a part turns: degrees around x, y and z */
export const turnOf = ([x, y, z]) => new T.Euler((x * Math.PI) / 180, (y * Math.PI) / 180, (z * Math.PI) / 180);

// A hair of room, as two skins in the same place would flicker
function shell(outer, inner) {
  inner = Math.min(outer * 0.985, inner + outer * 0.007);
  return joined([new T.SphereGeometry(outer, 72, 48), flipped(new T.SphereGeometry(inner, 64, 40))]);
}
function flipped(g) {
  const i = g.index.array, n = g.attributes.normal.array;
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  for (let k = 0; k < n.length; k++) n[k] = -n[k];
  return g;
}
/** Several shapes as one */
export function joined(list) {
  const out = new T.BufferGeometry(), index = [];
  let from = 0;
  for (const g of list) {
    const k = g.index ? g.index.array : Array.from({ length: g.attributes.position.count }, (_, i) => i);
    for (const i of k) index.push(i + from);
    from += g.attributes.position.count;
  }
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const a = new Float32Array(from * size);
    let at = 0;
    for (const g of list) g.attributes[name] && a.set(g.attributes[name].array, at), (at += g.attributes.position.count * size);
    out.setAttribute(name, new T.BufferAttribute(a, size));
  }
  out.setIndex(index);
  return out;
}

/** Faces that meet at a small angle are one round skin, and those at a sharp one keep their edge. */
export function softened(g, degrees = 38) {
  if (g.index) g = g.toNonIndexed();
  const at = g.attributes.position, n = at.count, to = new Float32Array(n * 3), least = Math.cos((degrees * Math.PI) / 180), round = new Map(), key = (i) => `${Math.round(at.getX(i) * 2e4)},${Math.round(at.getY(i) * 2e4)},${Math.round(at.getZ(i) * 2e4)}`;
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), flat_ = [];
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(at, i);
    const f = b.fromBufferAttribute(at, i + 1).sub(a).cross(c.fromBufferAttribute(at, i + 2).sub(a)).clone(), unit = f.clone().normalize();
    for (let k = 0; k < 3; k++) { const q = key(i + k), l = round.get(q) || round.set(q, []).get(q); l.push([f, unit]); }
    flat_.push(unit);
  }
  for (let i = 0; i < n; i++) {
    const mine = flat_[(i / 3) | 0];
    a.set(0, 0, 0);
    for (const [f, unit] of round.get(key(i))) if (unit.dot(mine) > least) a.add(f);
    a.normalize().toArray(to, i * 3);
  }
  g.setAttribute('normal', new T.BufferAttribute(to, 3));
  return g;
}

/** An outline drawn out into the depth. @param soft how much its edges are taken off, inwards: it stays as large as it was drawn @param holes [[x, y, r] or a list of points] */
const extrude = (shape, depth, soft = 0.03, steps = 28) => {
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: soft > 0, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: steps });
  g.translate(0, 0, -depth / 2);
  return softened(g);
};
/** What was drawn in the x-y plane lies down. */
const flat = (g) => g.rotateX(-Math.PI / 2);
/** The lines of a blueprint are those of the plain shape, and not of its rounded edges. */
const drawn = (g, plain) => ((g.userData.lines = plain), g);

/** A block whose edges are taken off all the way round, so that each of them catches the light. */
function box(w, h, d, soft) {
  const r = Math.min(soft ?? Math.min(Math.min(w, h, d) * 0.12, Math.max(w, h, d) * 0.022), Math.min(w, h, d) * 0.49);
  if (r < 0.0015) return new T.BoxGeometry(w, h, d);
  const n = r > Math.max(w, h, d) * 0.04 ? 4 : 2, g = new T.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1), at = g.attributes.position, to = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r], v = new T.Vector3();
  // Each corner of the fine grid goes out to the round part, those in the middle of a face to its flat part
  const put = (k) => { const i = Math.round((k + 0.5) * (n * 2 + 1)), low = i <= n, a = (low ? n - i : i - n - 1) / n; return [low ? -1 : 1, Math.tan((a * Math.PI) / 4)]; };
  for (let i = 0; i < at.count; i++) {
    const p = [at.getX(i), at.getY(i), at.getZ(i)].map(put);
    v.set(...p.map(([s, k]) => s * k)).normalize();
    to.setXYZ(i, v.x, v.y, v.z);
    at.setXYZ(i, ...p.map(([s], k) => s * half[k] + v.getComponent(k) * r));
  }
  return drawn(g, () => new T.BoxGeometry(w, h, d));
}

/**
 * A line turned round y. Where it bends sharply its edge stays an edge.
 * @param o { seg: steps round, arc: how far round, in degrees, end: closed at the cut faces of an arc }
 */
export function lathe(points, { seg = 72, arc = 360 } = {}) {
  const p = points.map(([x, y = 0]) => [Math.max(0, x < 0 ? -x : x), y]).filter((q, i, all) => !i || Math.hypot(q[0] - all[i - 1][0], q[1] - all[i - 1][1]) > 1e-6);
  // An outline that comes back to near where it began is that of a ring, and is closed
  if (p.length > 3 && p[0][0] > 1e-6 && p.at(-1)[0] > 1e-6) {
    const far = Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]), round_ = p.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    if (far > 1e-6 && far < round_ * 0.36) p.push([...p[0]]);
  }
  // Written from the top down it would be inside out
  if (p.reduce((n, q, i) => n + (i ? (q[0] + p[i - 1][0]) * (q[1] - p[i - 1][1]) : (q[0] + p.at(-1)[0]) * (q[1] - p.at(-1)[1])), 0) < -1e-9) p.reverse();
  const pos = [], nor = [], uv = [], index = [], part = (arc * Math.PI) / 180, steps = Math.max(3, Math.round((seg * Math.min(360, arc)) / 360));
  const ways = p.slice(1).map((q, i) => { const dx = q[0] - p[i][0], dy = q[1] - p[i][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  const closed = p.length > 2 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 1e-6;
  const at = (i, k) => { // the way out at corner i, as seen from piece k
    const other = ways[k === i ? (i ? i - 1 : closed ? ways.length - 1 : -1) : i < ways.length ? i : closed ? 0 : -1], w = ways[k];
    if (!other || other[0] * w[0] + other[1] * w[1] < 0.8) return w;
    const n = [w[0] + other[0], w[1] + other[1]], l = Math.hypot(...n) || 1;
    return [n[0] / l, n[1] / l];
  };
  let long = 0;
  const all = p.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0) || 1;
  ways.forEach((_, k) => {
    const from = pos.length / 3, step = Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]);
    for (const i of [k, k + 1]) {
      const n = at(i, k), v = (long + (i === k ? 0 : step)) / all;
      for (let j = 0; j <= steps; j++) {
        const a = (j / steps) * part, s = Math.sin(a), c = Math.cos(a);
        pos.push(p[i][0] * s, p[i][1], p[i][0] * c);
        nor.push(n[0] * s, n[1], n[0] * c);
        uv.push(j / steps, v);
      }
    }
    for (let j = 0; j < steps; j++) {
      const a = from + j, b = a + 1, c = a + steps + 1, d = c + 1;
      if (p[k][0] > 1e-7) index.push(a, b, c);
      if (p[k + 1][0] > 1e-7) index.push(b, d, c);
    }
    long += step;
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  if (arc >= 360) return g;
  // The two faces where it was sawn off
  const face = (a, turned) => {
    const f = new T.ShapeGeometry(new T.Shape(p.map(([x, y]) => new T.Vector2(x, y)))).rotateY(a - Math.PI / 2);
    return turned ? flipped(f) : f;
  };
  return joined([g, face(0, false), face(part, true)]);
}

/** A round bar, its edges taken off a little. */
function tube(r, h, soft = Math.min(r, h) * 0.07) {
  const b = Math.min(soft, r * 0.5, h * 0.45), a = b * 0.293, x = h / 2;
  if (b < 0.001) return lathe([[0, -x], [r, -x], [r, x], [0, x]]);
  return drawn(lathe([[0, -x], [r - b, -x], [r - a, -x + a], [r, -x + b], [r, x - b], [r - a, x - a], [r - b, x], [0, x]]), () => new T.CylinderGeometry(r, r, h, 48));
}

function pipe(r, h, hole) {
  const i = Math.min(hole, r * 0.96), x = h / 2, b = Math.min((r - i) * 0.25, h * 0.1);
  return drawn(lathe([[i, x - b], [i, -x + b], [i + b, -x], [r - b, -x], [r, -x + b], [r, x - b], [r - b, x], [i + b, x], [i, x - b]]), () => lathe([[i, x], [i, -x], [r, -x], [r, x], [i, x]], { seg: 48 }));
}

function gear(r, h, n) {
  const s = new T.Shape(), teeth = Math.max(5, Math.round(n)), deep = Math.min(r * 0.24, (r * 2.4) / teeth), rim = r + deep / 2, foot = r - deep / 2;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * 2 * Math.PI, w = (2 * Math.PI) / teeth;
    [[-0.27, foot], [-0.15, rim], [0.15, rim], [0.27, foot]].forEach(([k, q], j) => s[i || j ? 'lineTo' : 'moveTo'](Math.cos(a + k * w) * q, Math.sin(a + k * w) * q));
  }
  s.closePath();
  const hole = (x, y, q) => s.holes.push(new T.Path().absarc(x, y, q, 0, 2 * Math.PI, true));
  hole(0, 0, r * 0.16);
  if (r > 0.6) for (let i = 0; i < 5; i++) hole(Math.cos((i / 5) * 2 * Math.PI) * r * 0.52, Math.sin((i / 5) * 2 * Math.PI) * r * 0.52, r * 0.17);
  const soft = Math.min(0.03, h * 0.1);
  return flat(extrude(s, h - 2 * soft, soft));
}

function wedge(w, h, d) {
  const s = new T.Shape().moveTo(-d / 2, -h / 2).lineTo(d / 2, -h / 2).lineTo(0, h / 2).closePath();
  const soft = Math.min(0.02, w * 0.04, h * 0.04, d * 0.04);
  return extrude(s, w - 2 * soft, soft).rotateY(Math.PI / 2);
}

function curveOf(points) {
  return points.length === 2 ? new T.LineCurve3(V(points[0]), V(points[1])) : new T.CatmullRomCurve3(points.map(V), false, 'centripetal');
}

/**
 * A line with thickness, which may be another one at each point: pipes, bones, tails, branches. Its ends are round.
 * @param points [x, y, z, r]  @param r for points that have none of their own  @param o { round: steps round it, sharp: straight from point to point, wide: this much broader than thick, up: which way is thick }
 */
export function limb(points, r = 0.1, { round, sharp = false, wide = 1, up } = {}) {
  const p = points.map((q) => [q[0] || 0, q[1] || 0, q[2] || 0, q[3] ?? r]), c = sharp && p.length > 2 ? null : curveOf(p), many = p.length === 2 && !wide ? 1 : Math.min(420, (p.length - 1) * (p.length === 2 ? 2 : 9));
  const seg = round || (Math.max(...p.map((q) => q[3])) > 0.09 ? 20 : 12), rings = [];
  if (sharp && p.length > 2) p.forEach((q) => rings.push([V(q), q[3]]));
  else for (let i = 0; i <= many; i++) {
    const t = i / many, k = t * (p.length - 1), j = Math.min(p.length - 2, Math.floor(k)), f = k - j, e = f * f * (3 - 2 * f);
    rings.push([c.getPoint(t), p[j][3] + (p[j + 1][3] - p[j][3]) * e]);
  }
  const way = rings.map(([q], i) => rings[Math.min(rings.length - 1, i + 1)][0].clone().sub(rings[Math.max(0, i - 1)][0]).normalize()), side = new T.Vector3(), turn = new T.Quaternion(), pos = [], uv = [], index = [], nor = [];
  // Its cross-section is carried along without being twisted
  side.copy(up ? V(up) : Math.abs(way[0].y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0)).addScaledVector(way[0], -side.dot(way[0]));
  if (side.lengthSq() < 1e-6) side.set(way[0].z, 0, -way[0].x);
  side.normalize();
  const other = new T.Vector3(), n = new T.Vector3(), CAP = 5;
  const ring = (at, q, along, lift, u) => {
    other.crossVectors(along, side).normalize();
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a);
      n.copy(side).multiplyScalar(x).addScaledVector(other, y * wide);
      pos.push(at.x + n.x * q, at.y + n.y * q, at.z + n.z * q);
      n.copy(side).multiplyScalar(x * wide).addScaledVector(other, y).normalize().multiplyScalar(Math.sqrt(Math.max(0, 1 - lift * lift))).addScaledVector(along, lift).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u, j / seg);
    }
  };
  rings.forEach(([at, q], i) => {
    if (i) side.applyQuaternion(turn.setFromUnitVectors(way[i - 1], way[i]));
    const last = i === rings.length - 1, u = i / (rings.length - 1), cap = (k, sign) => { const a = (k / CAP) * (Math.PI / 2), up_ = Math.sin(a), out = Math.max(1e-5, Math.cos(a)); ring(at.clone().addScaledVector(way[i], sign * up_ * q), q * out, way[i], sign * up_, u); };
    if (!i) for (let k = CAP; k > 0; k--) cap(k, -1);
    ring(at, q, way[i], 0, u);
    if (last) for (let k = 1; k <= CAP; k++) cap(k, 1);
  });
  const rows = pos.length / 3 / (seg + 1);
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + 1, d = a + seg + 1, e = d + 1;
    index.push(a, b, d, b, e, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const path = (points, r) => limb(points, r);

/** A flat band along a line: roads, belts, planks that bend. @param w how broad @param h how thick */
function strip(points, w, h) {
  const c = curveOf(points), many = points.length === 2 ? 1 : Math.min(300, points.length * 10), list = [], up = new T.Vector3(0, 1, 0), side = new T.Vector3(), high = new T.Vector3();
  for (let i = 0; i <= many; i++) {
    const t = i / many, at = c.getPoint(t), way = c.getTangent(t);
    side.crossVectors(way, up);
    if (side.lengthSq() < 1e-5) side.set(0, 0, 1);
    side.normalize();
    high.crossVectors(side, way).normalize();
    list.push([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => at.clone().addScaledVector(side, (a * w) / 2).addScaledVector(high, (b * h) / 2)));
  }
  const pos = [], quad = (a, b, d, e) => { for (const q of [a, b, d, a, d, e]) pos.push(q.x, q.y, q.z); };
  for (let i = 0; i < many; i++) for (let k = 0; k < 4; k++) quad(list[i][(k + 1) % 4], list[i][k], list[i + 1][k], list[i + 1][(k + 1) % 4]);
  quad(list[0][0], list[0][1], list[0][2], list[0][3]);
  quad(list[many][3], list[many][2], list[many][1], list[many][0]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}

/** Several balls that melt into one body, by "surface nets": one corner in each small cube that the skin passes through. */
function blob(balls) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const all = balls.map((b) => [b[0] || 0, b[1] || 0, b[2] || 0, Math.max(0.02, b[3] ?? 0.5)]), soft = Math.max(...all.map((b) => b[3])) * 0.34;
  for (const b of all) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], b[k] - b[3] * 1.12)), (max[k] = Math.max(max[k], b[k] + b[3] * 1.12));
  const step = Math.max(...max.map((v, k) => v - min[k])) / 46, n = max.map((v, k) => Math.ceil((v - min[k]) / step) + 2);
  const at = (x, y, z) => {
    let d = Infinity;
    for (const b of all) {
      const e = Math.hypot(x - b[0], y - b[1], z - b[2]) - b[3], h = Math.max(soft - Math.abs(d - e), 0) / soft;
      d = d === Infinity ? e : Math.min(d, e) - h * h * soft * 0.25;
    }
    return d;
  };
  const [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), pos = [], index = [];
  const I = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) field[I(x, y, z)] = at(min[0] + x * step, min[1] + y * step, min[2] + z * step);
  const EDGES = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b]);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, hits = 0;
    const v = (c) => field[I(x + (c & 1), y + ((c >> 1) & 1), z + ((c >> 2) & 1))];
    for (const [a, b] of EDGES) {
      const p = v(a), q = v(b);
      if (p < 0 === q < 0) continue;
      const t = p / (p - q);
      sx += (a & 1) + t * ((b & 1) - (a & 1));
      sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
      hits++;
    }
    if (!hits) continue;
    id[I(x, y, z)] = pos.length / 3;
    pos.push(min[0] + (x + sx / hits) * step, min[1] + (y + sy / hits) * step, min[2] + (z + sz / hits) * step);
  }
  const quad = (a, b, c, d, turn) => a >= 0 && b >= 0 && c >= 0 && d >= 0 && (turn ? index.push(a, b, c, a, c, d) : index.push(a, c, b, a, d, c));
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const here = field[I(x, y, z)] < 0, c = (dx, dy, dz) => id[I(x - dx, y - dy, z - dz)];
    if (here !== field[I(x + 1, y, z)] < 0) quad(c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), here);
    if (here !== field[I(x, y + 1, z)] < 0) quad(c(0, 0, 0), c(0, 0, 1), c(1, 0, 1), c(1, 0, 0), here);
    if (here !== field[I(x, y, z + 1)] < 0) quad(c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), here);
  }
  const g = new T.BufferGeometry(), normal = new Float32Array(pos.length), uv = new Float32Array((pos.length / 3) * 2), e = step * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], d = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)], l = Math.hypot(...d) || 1;
    d.forEach((v, k) => (normal[i + k] = v / l));
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/**
 * An outline with thickness.
 * @param o { bevel, lean: how much narrower it is at the top than at the foot, as the cabin of a car: 0 to 1, holes: [[x, y, r] or a list of points], smooth: its corners become curves }
 */
function slab(points, thick, bevel = Math.min(0.03, thick * 0.2), { lean = 0, holes = [], smooth = false } = {}) {
  const line = (all, on, round) => {
    // Two corners in one place, as where an outline comes back to its beginning, would leave holes in its face
    const list = all.filter(([x, y = 0], i) => { const [a, b = 0] = all[(i || all.length) - 1]; return all.length < 4 || Math.hypot(x - a, y - b) > 1e-4; });
    if (round) return void on.setFromPoints(new T.CatmullRomCurve3(list.map(([x, y = 0]) => new T.Vector3(x, y, 0)), true, 'centripetal').getPoints(list.length * 8).slice(0, -1).map((q) => new T.Vector2(q.x, q.y)));
    list.forEach(([x, y = 0], i) => on[i ? 'lineTo' : 'moveTo'](x, y));
    on.closePath();
  };
  const s = new T.Shape();
  line(points, s, smooth);
  for (const h of holes) {
    const p = new T.Path();
    if (Array.isArray(h[0])) line(h, p, false);
    else p.absarc(h[0], h[1], h[2] ?? 0.1, 0, 2 * Math.PI, true);
    s.holes.push(p);
  }
  const g = extrude(s, Math.max(0.001, thick - bevel * 2), bevel);
  if (lean) {
    const ys = points.map((p) => p[1] || 0), foot = Math.min(...ys), high = Math.max(...ys) - foot, at = g.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) * (1 - lean * Math.max(0, (at.getY(i) - foot) / high)));
    return softened(g);
  }
  return g;
}

function star(r, h) {
  return slab(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; return [Math.cos(a) * q, Math.sin(a) * q]; }), h);
}

function arrow(long, r) {
  const head = Math.min(long * 0.35, r * 7);
  return joined([new T.CylinderGeometry(r, r, long - head, 20).translate(0, -head / 2, 0), new T.ConeGeometry(r * 3, head, 32).translate(0, long / 2 - head / 2, 0)]).rotateZ(-Math.PI / 2);
}

/** A part turned inside out along one of its axes, for the other of a pair */
export function mirrored(g, axis) {
  const k = 'xyz'.indexOf(axis);
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  for (const name of ['position', 'normal']) { const a = g.attributes[name]; for (let i = 0; i < a.count; i++) a.setComponent(i, k, -a.getComponent(i, k)); }
  const i = g.index.array;
  for (let n = 0; n < i.length; n += 3) [i[n], i[n + 1]] = [i[n + 1], i[n]];
  return g;
}

/** A skin over rows of points: the hull of a ship, a sail. @param rows of the same length  @param o { thick: 0 for one that is closed in itself, ends: closed at the first and the last row, around: each row is a ring } */
function skinned(rows, { thick = 0, ends = false, around = false } = {}) {
  const n = rows[0].length, pos = [], put = (...l) => l.forEach((q) => pos.push(q[0], q[1], q[2])), wide = around ? n : n - 1;
  const sheet = (list, turned) => {
    for (let i = 0; i < list.length - 1; i++) for (let j = 0; j < wide; j++) {
      const a = list[i][j], b = list[i][(j + 1) % n], c = list[i + 1][j], d = list[i + 1][(j + 1) % n];
      turned ? put(a, c, b, b, c, d) : put(a, b, c, b, d, c);
    }
  };
  sheet(rows, false);
  if (thick) {
    // The other side of it, and the rim between the two
    const g = new T.BufferGeometry(), at = [];
    rows.forEach((r) => r.forEach((q) => at.push(...q)));
    const i = [];
    for (let a = 0; a < rows.length - 1; a++) for (let b = 0; b < wide; b++) { const p = a * n + b, q = a * n + ((b + 1) % n); i.push(p, q, p + n, q, q + n, p + n); }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    g.setIndex(i);
    g.computeVertexNormals();
    const to = g.attributes.normal, back = rows.map((r, a) => r.map((q, b) => [0, 1, 2].map((k) => q[k] - to.getComponent(a * n + b, k) * thick)));
    sheet(back, true);
    const rim = (x, y) => { for (let k = 0; k < x.length - 1; k++) put(x[k], y[k], x[k + 1], x[k + 1], y[k], y[k + 1]); };
    rim(rows[0], back[0]);
    rim(back.at(-1), rows.at(-1));
    if (!around) rim(back.map((r) => r[0]), rows.map((r) => r[0])), rim(rows.map((r) => r.at(-1)), back.map((r) => r.at(-1)));
  } else if (ends) for (const [r, turned] of [[rows[0], true], [rows.at(-1), false]]) {
    const m = [0, 1, 2].map((k) => r.reduce((sum, q) => sum + q[k], 0) / n);
    for (let j = 0; j < wide + (around ? 0 : 1); j++) turned ? put(m, r[(j + 1) % n], r[j]) : put(m, r[j], r[(j + 1) % n]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return softened(g, 50);
}

// Noise that is the same each time, for what grows in folds
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const ease = (t) => t * t * (3 - 2 * t);
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z), mix = (a, b, t) => a + (b - a) * t, c = (i, j, k) => hash(X + i, Y + j, Z + k);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
/** To which lobe of the brain a place on it belongs, as a number that is largest in its own. x to the side, y up, z to the front */
const LOBES = {
  frontal: (x, y, z) => Math.min(z + y * 0.42 - 0.16, y * 0.9 + z * 0.55 + 0.02), parietal: (x, y, z) => Math.min(0.16 - z - y * 0.42, y * 1.1 + z * 0.8 + 0.3, y * 0.95 - 0.03 - z * 0.1), occipital: (x, y, z) => Math.min(-z * 0.8 - y * 1.1 - 0.3, -(z + y * 0.25 + 0.45)), temporal: (x, y, z) => Math.min(-(y * 0.9 + z * 0.55 + 0.02), 0.03 - y * 0.95 + z * 0.1, z + y * 0.25 + 0.45),
};
/**
 * A ball whose skin lies in folds, as that of the brain does.
 * @param p { size, folds: { deep, fine, rows: folds that run around it instead of winding, lobe: only that part of it, side: 1 or -1 for one half } }
 */
const folds = new Map(); // the lobes of one brain come from the same skin, which takes a while to work out
function folded(p) {
  const { deep = 0.06, fine = 3, rows = 0, lobe, side = 0 } = p.folds, [a, b = a, c = b] = p.size, U = rows ? 160 : 260, W = rows ? 130 : 180, pos = [], dark = [], index = [], ids = [], v = new T.Vector3();
  const depth = (x, y, z) => { // 0 in a furrow, 1 on a ridge
    if (rows) return Math.abs(Math.sin((y + 0.09 * noise(x * 3, y * 3, z * 3)) * rows)) ** 0.7;
    const wx = noise(x * 2.1 + 5, y * 2.1, z * 2.1) * 1.5, wy = noise(x * 2.1, y * 2.1 + 9, z * 2.1) * 1.5, wz = noise(x * 2.1, y * 2.1, z * 2.1 + 3) * 1.5, n = noise(x * fine + wx, y * fine + wy, z * fine + wz);
    return Math.min(1, Math.abs(n - 0.5) * 5.6) ** 0.62;
  };
  const key = JSON.stringify([p.size, deep, fine, rows, side]), kept = folds.get(key);
  if (kept) kept.pos.forEach((q) => pos.push(q)), kept.dark.forEach((q) => dark.push(q));
  for (let i = 0; i <= W; i++) for (let j = 0; j < U; j++) {
    const e = (i / W) * Math.PI, f = (j / U) * 2 * Math.PI;
    v.set(Math.sin(e) * Math.sin(f), Math.cos(e), Math.sin(e) * Math.cos(f));
    if (lobe) { let own = 0, other = -Infinity; for (const n in LOBES) { const q = LOBES[n](Math.abs(v.x), v.y, v.z); if (n === lobe) own = q; else if (q > other) other = q; } ids.push(own - other); } // how far inside of its own lobe it is
    else ids.push(1);
    if (kept) continue;
    let { x, y, z } = v;
    const k = depth(x, y, z), flat_ = side && x * side < 0 ? 0.06 : 1; // the two halves lie against each other
    const out = 1 - deep * (1 - k);
    x *= a * out * flat_; y *= b * out; z *= c * out;
    if (side && y < 0) y *= 0.8 + 0.2 * Math.min(1, Math.abs(z) / c); // hollowed underneath
    pos.push(x, y, z);
    dark.push(0.42 + 0.58 * k);
  }
  if (!kept) {
    if (folds.size > 3) folds.clear();
    folds.set(key, { pos: pos.slice(), dark: dark.slice() });
  }
  // Where a lobe ends its triangles are cut along the line between the two, and not left out as a whole
  const between = new Map(), on = (x, y) => {
    const id = x < y ? `${x},${y}` : `${y},${x}`;
    if (between.has(id)) return between.get(id);
    const t = ids[x] / (ids[x] - ids[y]), n = pos.length / 3;
    for (let k = 0; k < 3; k++) pos.push(pos[x * 3 + k] + (pos[y * 3 + k] - pos[x * 3 + k]) * t);
    dark.push(dark[x] + (dark[y] - dark[x]) * t);
    between.set(id, n);
    return n;
  };
  function clip(...c) {
    const out = [];
    c.forEach((x, k) => { const y = c[(k + 1) % 3]; if (ids[x] > 0) out.push(x); if (ids[x] > 0 !== ids[y] > 0) out.push(on(x, y)); });
    for (let k = 2; k < out.length; k++) index.push(out[0], out[k - 1], out[k]);
  }
  for (let i = 0; i < W; i++) for (let j = 0; j < U; j++) {
    const q = i * U + j, r = i * U + ((j + 1) % U), s = q + U, t = r + U;
    if (i) clip(q, s, r);
    if (i < W - 1) clip(r, s, t);
  }
  if (lobe) {
    // Its rim is drawn in to a point inside, so that it is a piece and not a shell when it comes off.
    const seen = new Map();
    for (let k = 0; k < index.length; k += 3) for (const [m, n] of [[0, 1], [1, 2], [2, 0]]) { const x = index[k + m], y = index[k + n]; seen.has(`${y},${x}`) ? seen.delete(`${y},${x}`) : seen.set(`${x},${y}`, [x, y]); }
    const used = new Set(index), sum = [0, 0, 0];
    for (const i of used) for (let k = 0; k < 3; k++) sum[k] += pos[i * 3 + k] / used.size;
    for (const [x, y] of seen.values()) {
      const n = pos.length / 3;
      for (const i of [x, y]) pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), dark.push(1.25);
      pos.push(sum[0] * 0.25, sum[1] * 0.25, sum[2] * 0.25);
      dark.push(1.25);
      index.push(n + 1, n, n + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setAttribute('color', new T.Float32BufferAttribute(dark.flatMap((d) => [d, d * (0.92 + 0.08 * d), d * (0.9 + 0.1 * d)]), 3));
  return g;
}

/** Several shapes in one piece: a vertebra has a body and its spines. */
export function shapeOf(p) {
  if (p.stretch) return shapeOf({ ...p, stretch: null }).clone().scale(...p.stretch); // "make it taller", of something that has no height among its numbers
  const g = one(p);
  if (!p.join) return g;
  const at = new T.Matrix4(), q = new T.Quaternion(), size = new T.Vector3(1, 1, 1);
  return joined([g, ...p.join.map((x) => one(x).applyMatrix4(at.compose(V(x.at || []), q.setFromEuler(turnOf(x.turn || [0, 0, 0])), size)))]);
}

/** Turned about its own length, more at the root than at the tip, as a blade is */
function twisted(g, by) {
  if (!by) return g;
  const at = g.attributes.position;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i), a = ((by * Math.PI) / 180) * (1.25 - 0.5 * ((at.getY(i) - min.y) / (max.y - min.y || 1))); at.setXYZ(i, x * Math.cos(a) + z * Math.sin(a), at.getY(i), z * Math.cos(a) - x * Math.sin(a)); }
  return softened(g);
}

/** @returns the geometry of a part around its own middle */
function one(p) {
  const [a, b, c, d] = p.size || [];
  if (p.folds) return folded(p);
  if (p.grid) return skinned(p.grid, p.skinned);
  switch (p.shape) {
    case 'ball': return new T.SphereGeometry(1, a > 0.6 ? 72 : 32, a > 0.6 ? 48 : 22).scale(a, b ?? a, c ?? b ?? a);
    case 'shell': return shell(Math.max(a, b), Math.min(a, b));
    case 'box': return box(a, b, c, p.bevel);
    case 'tube': return p.top !== undefined ? lathe([[0, -b / 2], [a, -b / 2], [p.top, b / 2], [0, b / 2]]) : tube(a, b, p.bevel);
    case 'pipe': return pipe(a, b, c);
    case 'cone': return lathe([[0, -b / 2], [a, -b / 2], [p.top ?? 0, b / 2], ...(p.top ? [[0, b / 2]] : [])]);
    case 'ring': return new T.TorusGeometry(a, b, b < 0.05 ? 10 : 26, 128, ((p.arc ?? 360) * Math.PI) / 180).rotateX(Math.PI / 2);
    case 'disc': return tube(a, b, p.bevel);
    case 'dome': return joined([new T.SphereGeometry(a, 56, 28, 0, 2 * Math.PI, 0, Math.PI / 2), new T.CircleGeometry(a, 56).rotateX(Math.PI / 2)]);
    case 'capsule': return new T.CapsuleGeometry(a, b, 12, 32);
    case 'helix': return path(Array.from({ length: Math.round(c * 14) + 1 }, (_, i) => { const t = i / Math.round(c * 14), q = t * c * 2 * Math.PI; return [Math.cos(q) * a, (t - 0.5) * b, Math.sin(q) * a]; }), d ?? 0.1);
    case 'gear': return gear(a, b, c);
    case 'wedge': return wedge(a, b, c);
    case 'pyramid': return new T.ConeGeometry(a * Math.SQRT1_2, b, 4).rotateY(Math.PI / 4);
    case 'star': return star(a, b);
    case 'arrow': return arrow(a, b);
    case 'path': return limb(p.points, a ?? 0.1, { sharp: p.sharp });
    case 'limb': return limb(p.points, a ?? 0.1, { wide: p.wide, up: p.up });
    case 'strip': return strip(p.points, a ?? 0.5, b ?? 0.05);
    case 'turned': return lathe(p.points, { arc: p.arc });
    case 'blob': return blob(p.points);
    case 'slab': return twisted(slab(p.points, p.thick ?? 0.18, p.bevel, { lean: p.lean, holes: p.holes, smooth: p.smooth }), p.twist);
    default: return new T.SphereGeometry(0.5, 24, 16);
  }
}

export { curveOf };
