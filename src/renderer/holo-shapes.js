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
function joined(list) {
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
    for (const g of list) a.set(g.attributes[name].array, at), (at += g.attributes[name].array.length);
    out.setAttribute(name, new T.BufferAttribute(a, size));
  }
  out.setIndex(index);
  return out;
}

const extrude = (shape, depth, soft = 0.03) => {
  const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: soft > 0, bevelThickness: soft, bevelSize: soft, bevelSegments: 2, curveSegments: 28 });
  g.translate(0, 0, -depth / 2);
  return g;
};
/** What was drawn in the x-y plane lies down. */
const flat = (g) => g.rotateX(-Math.PI / 2);

function box(w, h, d) {
  const r = Math.min(w, h, d) * 0.12;
  if (r < 0.004) return new T.BoxGeometry(w, h, d);
  const x = w / 2 - r, y = h / 2 - r, s = new T.Shape();
  s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath();
  return extrude(s, d - 2 * r, r);
}

function pipe(r, h, hole) {
  const inner = Math.min(hole, r * 0.96), pts = [[inner, -h / 2], [r, -h / 2], [r, h / 2], [inner, h / 2], [inner, -h / 2]];
  return new T.LatheGeometry(pts.flatMap((p, i) => (i ? [pts[i - 1], p] : [])).map(([a, b]) => new T.Vector2(a, b)), 64);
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
  return flat(extrude(s, h, Math.min(0.03, h * 0.1)));
}

function wedge(w, h, d) {
  const s = new T.Shape().moveTo(-d / 2, -h / 2).lineTo(d / 2, -h / 2).lineTo(0, h / 2).closePath();
  return extrude(s, w, 0.02).rotateY(Math.PI / 2);
}

function curveOf(points) {
  return points.length === 2 ? new T.LineCurve3(V(points[0]), V(points[1])) : new T.CatmullRomCurve3(points.map(V), false, 'centripetal');
}

function path(points, r) {
  const c = curveOf(points), long = points.length === 2 ? 1 : Math.min(420, points.length * 9), tube = new T.TubeGeometry(c, long, r, r > 0.09 ? 18 : 10, false);
  const ends = [c.getPoint(0), c.getPoint(1)].map((p) => new T.SphereGeometry(r, 14, 10).translate(p.x, p.y, p.z));
  // The ends count as the first and the last of it, so that what runs along it does not flash there.
  ends.forEach((e, k) => e.attributes.uv.array.forEach((_, i, a) => i % 2 === 0 && (a[i] = k)));
  return joined([tube, ...ends]);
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

/** @param lean how much narrower it is at the top than at the foot, as the cabin of a car: 0 to 1 */
function slab(points, thick, bevel = Math.min(0.03, thick * 0.2), lean = 0) {
  const s = new T.Shape();
  points.forEach(([x, y = 0], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
  s.closePath();
  const g = extrude(s, Math.max(0.01, thick - bevel * 2), bevel);
  if (lean) {
    const ys = points.map((p) => p[1] || 0), foot = Math.min(...ys), high = Math.max(...ys) - foot, at = g.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) * (1 - lean * Math.max(0, (at.getY(i) - foot) / high)));
    g.computeVertexNormals();
  }
  return g;
}

function star(r, h) {
  return slab(Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; return [Math.cos(a) * q, Math.sin(a) * q]; }), h);
}

function arrow(long, r) {
  const head = Math.min(long * 0.35, r * 7);
  return joined([new T.CylinderGeometry(r, r, long - head, 16).translate(0, -head / 2, 0), new T.ConeGeometry(r * 3, head, 24).translate(0, long / 2 - head / 2, 0)]).rotateZ(-Math.PI / 2);
}

/** @returns the geometry of a part around its own middle */
export function shapeOf(p) {
  const [a, b, c, d] = p.size;
  switch (p.shape) {
    case 'ball': return new T.SphereGeometry(1, a > 0.6 ? 72 : 32, a > 0.6 ? 48 : 22).scale(a, b ?? a, c ?? b ?? a);
    case 'shell': return shell(Math.max(a, b), Math.min(a, b));
    case 'box': return box(a, b, c);
    case 'tube': return new T.CylinderGeometry(a, a, b, 56);
    case 'pipe': return pipe(a, b, c);
    case 'cone': return new T.ConeGeometry(a, b, 56);
    case 'ring': return new T.TorusGeometry(a, b, b < 0.05 ? 8 : 26, 128).rotateX(Math.PI / 2);
    case 'disc': return new T.CylinderGeometry(a, a, b, 72);
    case 'dome': return joined([new T.SphereGeometry(a, 56, 28, 0, 2 * Math.PI, 0, Math.PI / 2), new T.CircleGeometry(a, 56).rotateX(Math.PI / 2)]);
    case 'capsule': return new T.CapsuleGeometry(a, b, 12, 32);
    case 'helix': return path(Array.from({ length: Math.round(c * 14) + 1 }, (_, i) => { const t = i / Math.round(c * 14), q = t * c * 2 * Math.PI; return [Math.cos(q) * a, (t - 0.5) * b, Math.sin(q) * a]; }), d ?? 0.1);
    case 'gear': return gear(a, b, c);
    case 'wedge': return wedge(a, b, c);
    case 'pyramid': return new T.ConeGeometry(a * Math.SQRT1_2, b, 4).rotateY(Math.PI / 4);
    case 'star': return star(a, b);
    case 'arrow': return arrow(a, b);
    case 'path': return path(p.points, a ?? 0.1);
    case 'turned': return new T.LatheGeometry(p.points.map(([x, y = 0]) => new T.Vector2(Math.abs(x), y)), 64);
    case 'blob': return blob(p.points);
    case 'slab': return slab(p.points, p.thick ?? 0.18, p.bevel, p.lean);
    default: return new T.SphereGeometry(0.5, 24, 16);
  }
}

export { curveOf };
