'use strict';
// The basic forms, as closed solids and flat outlines, and what makes a new form out of others: pulling an outline up, turning it
// round an axis, stretching a skin over everything (hull), and making an outline larger or smaller.
const { solid, pieces, outlines, GRID } = require('./solid');
const { nest, triangles, area } = require('./flat');
const { lineOf, widthOf, lacking } = require('./font');

const EPS = 1e-9;
const rad = (d) => (d * Math.PI) / 180;
/** Exact at every quarter turn, so that what was flush stays flush. */
const sin = (d) => { const q = (((d % 360) + 360) % 360) / 90; return Number.isInteger(q) ? [0, 1, 0, -1][q] : q === 1 / 3 || q === 5 / 3 ? 0.5 : q === 7 / 3 || q === 11 / 3 ? -0.5 : Math.sin(rad(d)); };
const cos = (d) => sin(d + 90);
const ring = (r, n, from = 0) => Array.from({ length: n }, (_, i) => [r * cos(from + (360 * i) / n), r * sin(from + (360 * i) / n)]);
const bad = (text) => Object.assign(new Error(text), { mend: true });

// Matrices with three rows of four.
const ONE = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
const times = (a, b) => a.map((r) => [0, 1, 2, 3].map((k) => r[0] * b[0][k] + r[1] * b[1][k] + r[2] * b[2][k] + (k === 3 ? r[3] : 0)));
const on = (m, [x, y, z = 0]) => m.map((r) => r[0] * x + r[1] * y + r[2] * z + r[3]);
const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const move = ([x = 0, y = 0, z = 0]) => [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z]];
const scale = ([x, y, z]) => [[x, 0, 0, 0], [0, y, 0, 0], [0, 0, z, 0]];
const spin = (x, y, z) => times([[cos(z), -sin(z), 0, 0], [sin(z), cos(z), 0, 0], [0, 0, 1, 0]], times([[cos(y), 0, sin(y), 0], [0, 1, 0, 0], [-sin(y), 0, cos(y), 0]], [[1, 0, 0, 0], [0, cos(x), -sin(x), 0], [0, sin(x), cos(x), 0]]));
const about = (a, [x, y, z]) => { const l = Math.hypot(x, y, z) || 1, c = cos(a), s = sin(a), t = 1 - c; [x, y, z] = [x / l, y / l, z / l]; return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0], [t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0], [t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0]]; };
const flip = ([x, y, z]) => { const l = x * x + y * y + z * z || 1; return [[1 - (2 * x * x) / l, (-2 * x * y) / l, (-2 * x * z) / l, 0], [(-2 * x * y) / l, 1 - (2 * y * y) / l, (-2 * y * z) / l, 0], [(-2 * x * z) / l, (-2 * y * z) / l, 1 - (2 * z * z) / l, 0]]; };

/** Points and faces of a form { points, faces }, put in its place. */
function placed({ points, faces, dents }, m = ONE) {
  const back = det(m) < 0;
  if (Math.abs(det(m)) < 1e-12) throw bad('Something is scaled to nothing: every factor of scale has to be more than 0.');
  return solid(points.map((p) => on(m, p)), back ? faces.map((f) => [...f].reverse()) : faces, dents);
}

const box = ([w, d, h], center) => {
  const [x, y, z] = center ? [-w / 2, -d / 2, -h / 2] : [0, 0, 0];
  return { points: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [x + (i % 4 === 1 || i % 4 === 2 ? w : 0), y + (i % 4 > 1 ? d : 0), z + (i > 3 ? h : 0)]), faces: [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]] };
};
function cone(h, r1, r2, center, n) {
  const z = center ? -h / 2 : 0, a = r1 > 0 ? ring(r1, n).map((p) => [...p, z]) : [[0, 0, z]], b = r2 > 0 ? ring(r2, n).map((p) => [...p, z + h]) : [[0, 0, z + h]], faces = [], k = a.length;
  if (k > 1) faces.push(a.map((_, i) => k - 1 - i));
  if (b.length > 1) faces.push(b.map((_, i) => k + i));
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(b.length < 2 ? [i, j, k] : k < 2 ? [0, 1 + j, 1 + i] : [i, j, k + j, k + i]); }
  return { points: [...a, ...b], faces };
}
function ball(r, n) {
  const m = Math.max(2, (n + 1) >> 1), points = [], faces = [];
  for (let k = 0; k < m; k++) { const a = (180 * (k + 0.5)) / m; points.push(...ring(r * sin(a), n).map((p) => [...p, r * cos(a)])); }
  faces.push([...Array(n).keys()], [...Array(n).keys()].map((i) => m * n - 1 - i));
  for (let k = 0; k < m - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j]); }
  return { points, faces };
}

/** Outlines without points that say nothing, the outer ones counter-clockwise and the holes clockwise. */
function tidy(list) {
  const out = [];
  for (const r of list) {
    const a = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });
    if (a.length > 2 && Math.abs(area(a)) > EPS) out.push(a);
  }
  return out;
}
const facesOf = (list) => { const at = list.flat(), ids = []; let n = 0; for (const r of list) ids.push(r.map(() => n++)); return { at, faces: nest(ids, (i) => at[i]) }; };

/** Pulls outlines up from z 0 to h. @param o { twist, slices, scale: [x, y], center } */
function extrude(list, h, { twist = 0, slices = 1, scale: s = [1, 1], center = false } = {}) {
  list = tidy(list);
  const { at, faces: parts } = facesOf(list), n = at.length, points = [], faces = [], z0 = center ? -h / 2 : 0, point = s[0] === 0 && s[1] === 0;
  for (let k = 0; k <= slices; k++) {
    const u = k / slices, sx = 1 + (s[0] - 1) * u, sy = 1 + (s[1] - 1) * u, a = -twist * u, [c, d] = [cos(a), sin(a)];
    for (const [x, y] of at) points.push([x * sx * c - y * sy * d, x * sx * d + y * sy * c, z0 + h * u]);
  }
  for (const p of parts) for (const t of triangles(p, (i) => at[i])) { faces.push([t[2], t[1], t[0]]); if (!point) faces.push(t.map((i) => i + slices * n)); }
  let from = 0;
  const plain = !twist && s[0] === s[1];
  for (const r of list) {
    r.forEach((_, i) => { const a = from + i, b = from + ((i + 1) % r.length); for (let k = 0; k < slices; k++) { const [p, q] = [k * n, (k + 1) * n]; plain ? faces.push([a + p, b + p, b + q, a + q]) : faces.push(...(twist < 0 ? [[a + p, b + p, a + q], [b + p, b + q, a + q]] : [[a + p, b + p, b + q], [a + p, b + q, a + q]])); } });
    from += r.length;
  }
  return { points, faces };
}

/** Turns outlines, whose x is the distance from the axis, round z. */
function turn(list, angle, n) {
  list = tidy(list);
  if (list.some((r) => r.some(([x]) => x < -1e-6))) {
    if (list.some((r) => r.some(([x]) => x > 1e-6))) throw bad('rotate_extrude: the outline crosses the axis. All its x have to be 0 or more.');
    list = list.map((r) => r.map(([x, y]) => [-x, y]).reverse());
  }
  const whole = Math.abs(angle) >= 360, { at, faces: parts } = facesOf(list), m = whole ? n : n + 1, points = [], faces = [], k = at.length;
  for (let i = 0; i < m; i++) { const a = whole ? (360 * i) / n : (angle * i) / n; for (const [x, y] of at) points.push([Math.abs(x) < 1e-6 ? 0 : x * cos(a), Math.abs(x) < 1e-6 ? 0 : x * sin(a), y]); }
  let from = 0;
  for (const r of list) { r.forEach((_, i) => { const a = from + i, b = from + ((i + 1) % r.length); for (let s = 0; s < n; s++) { const p = s * k, q = ((s + 1) % m) * k; faces.push([a + p, a + q, b + q, b + p]); } }); from += r.length; }
  if (!whole) for (const p of parts) for (const t of triangles(p, (i) => at[i])) faces.push(t, t.map((i) => i + n * k).reverse());
  return { points, faces: whole || angle > 0 ? faces : faces.map((f) => [...f].reverse()) };
}

/** On which side of the plane through a, b and c a point lies, for whole numbers and without ever being wrong. */
function above(a, b, c, p) {
  const x1 = b[0] - a[0], y1 = b[1] - a[1], z1 = b[2] - a[2], x2 = c[0] - a[0], y2 = c[1] - a[1], z2 = c[2] - a[2], x3 = p[0] - a[0], y3 = p[1] - a[1], z3 = p[2] - a[2];
  const u = y1 * z2 - z1 * y2, v = z1 * x2 - x1 * z2, w = x1 * y2 - y1 * x2, d = u * x3 + v * y3 + w * z3;
  const most = (Math.abs(y1 * z2) + Math.abs(z1 * y2)) * Math.abs(x3) + (Math.abs(z1 * x2) + Math.abs(x1 * z2)) * Math.abs(y3) + (Math.abs(x1 * y2) + Math.abs(y1 * x2)) * Math.abs(z3);
  if (Math.abs(d) > most * 1e-14) return Math.sign(d);
  const [X1, Y1, Z1, X2, Y2, Z2, X3, Y3, Z3] = [x1, y1, z1, x2, y2, z2, x3, y3, z3].map(BigInt), e = (Y1 * Z2 - Z1 * Y2) * X3 + (Z1 * X2 - X1 * Z2) * Y3 + (X1 * Y2 - Y1 * X2) * Z3;
  return e > 0n ? 1 : e < 0n ? -1 : 0;
}

/** The skin round a cloud of points in mm. @returns { points, faces } */
function hull(cloud) {
  const seen = new Set(), p = [];
  for (const q of cloud) { const g = q.map((v) => Math.round(v * GRID) || 0), k = g.join(); if (!seen.has(k)) seen.add(k), p.push(g); }
  const n = p.length, far = (from) => { let k = -1, m = 0; for (let i = 0; i < n; i++) { const d = from(p[i]); if (d > m) (m = d), (k = i); } return k; };
  const flat = () => bad('hull() needs things with some height; what it was given lies flat.');
  if (n < 4) throw flat();
  const a = 0, b = far((q) => Math.hypot(q[0] - p[a][0], q[1] - p[a][1], q[2] - p[a][2]));
  const d = p[b].map((v, k) => v - p[a][k]), c = far((q) => { const w = q.map((v, k) => v - p[a][k]); return Math.hypot(d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]) / Math.hypot(...d); });
  if (c < 0) throw flat();
  const nn = (() => { const w = p[c].map((v, k) => v - p[a][k]); return [d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]]; })(), ln = Math.hypot(...nn);
  const e = far((q) => Math.abs(nn[0] * (q[0] - p[a][0]) + nn[1] * (q[1] - p[a][1]) + nn[2] * (q[2] - p[a][2])) / ln);
  if (e < 0 || above(p[a], p[b], p[c], p[e]) === 0) throw flat();
  const first = above(p[a], p[b], p[c], p[e]) < 0 ? [a, b, c, e] : [a, c, b, e], [A, B, C, E] = first;
  let faces = [[A, B, C], [A, E, B], [B, E, C], [C, E, A]];
  const near = (f) => { const [q, r, s] = f.map((i) => p[i]), u = [r[0] - q[0], r[1] - q[1], r[2] - q[2]], v = [s[0] - q[0], s[1] - q[1], s[2] - q[2]], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...w); f.n = w.map((x) => x / l); f.d = -(f.n[0] * q[0] + f.n[1] * q[1] + f.n[2] * q[2]); return f; };
  faces.forEach(near);
  // The far ones first: then most others lie inside at once.
  const mid = [0, 1, 2].map((k) => (p[A][k] + p[B][k] + p[C][k] + p[E][k]) / 4), order = [...p.keys()].filter((i) => !first.includes(i)).map((i) => [i, Math.hypot(p[i][0] - mid[0], p[i][1] - mid[1], p[i][2] - mid[2])]).sort((x, y) => y[1] - x[1]);
  for (const [i] of order) {
    const q = p[i], stay = [], edges = new Map();
    let any = false;
    for (const f of faces) {
      const h = f.n[0] * q[0] + f.n[1] * q[1] + f.n[2] * q[2] + f.d;
      if (h < -2 || (h <= 2 && above(p[f[0]], p[f[1]], p[f[2]], q) <= 0)) { stay.push(f); continue; }
      any = true;
      for (let k = 0; k < 3; k++) { const x = f[k], y = f[(k + 1) % 3]; if (!edges.delete(`${y},${x}`)) edges.set(`${x},${y}`, [x, y]); }
    }
    if (!any) continue;
    for (const [x, y] of edges.values()) stay.push(near([x, y, i]));
    faces = stay;
  }
  return { points: p.map((q) => q.map((v) => v / GRID)), faces: faces.map((f) => [f[0], f[1], f[2]]) };
}
function hull2(cloud) {
  const p = [...new Map(cloud.map((q) => [q.map((v) => Math.round(v * GRID)).join(), q])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => { const out = []; for (const q of list) { while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (q[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (q[0] - out.at(-2)[0]) <= 1e-12) out.pop(); out.push(q); } out.pop(); return out; };
  if (p.length < 3) throw bad('hull() of flat things needs at least three points.');
  return [...half(p), ...half([...p].reverse())];
}

/** Joins and cuts flat outlines. @param tree { rings } or { op, of } @returns rings */
function flatten(tree) {
  if (tree.rings) return tree.rings;
  const lift = (t) => (t.rings ? (t.rings.length ? { solid: placed(extrude(t.rings, 1)) } : { op: 'union', of: [] }) : { op: t.op, of: t.of.map(lift) });
  const { at, faces } = outlines(pieces(lift(tree))), out = [];
  for (const { n, parts } of faces) if (n[2] > 0.999) for (const { outer, holes } of parts) for (const r of [outer, ...holes]) out.push(r.map((i) => [at[i][0] / GRID, at[i][1] / GRID]));
  return tidy(out);
}

/** An outline that stands r further out, or in when r is less than nothing. @param how 'round' | 'sharp' | 'cut' */
function offset(list, r, how, steps) {
  list = tidy(list);
  if (!r || !list.length) return list;
  const out = r > 0, s = Math.abs(r), add = [];
  for (const ringOf of list) {
    const n = ringOf.length, normal = ringOf.map((p, i) => { const q = ringOf[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = out ? s : -s; return [((q[1] - p[1]) / l) * k, (-(q[0] - p[0]) / l) * k]; });
    const push = (ps) => { const c = tidy([ps])[0]; if (c) add.push({ rings: [area(c) < 0 ? c.reverse() : c] }); };
    ringOf.forEach((p, i) => {
      const q = ringOf[(i + 1) % n], a = normal[i], b = normal[(i + 1) % n], bend = (a[0] * b[1] - a[1] * b[0]) * (out ? 1 : -1);
      push([p, q, [q[0] + a[0], q[1] + a[1]], [p[0] + a[0], p[1] + a[1]]]);
      if (bend <= 1e-12) return; // the strips overlap here
      const between = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (s * s)))), mid = [];
      if (how === 'sharp' && between < 2.9) { const k = 1 / (1 + Math.cos(between)); mid.push([q[0] + (a[0] + b[0]) * k, q[1] + (a[1] + b[1]) * k]); }
      if (how === 'round') { const from = Math.atan2(a[1], a[0]), m = Math.max(1, Math.round((between / (2 * Math.PI)) * steps)); for (let j = 1; j < m; j++) { const w = from + (between * j / m) * (out ? 1 : -1); mid.push([q[0] + s * Math.cos(w), q[1] + s * Math.sin(w)]); } }
      push([q, [q[0] + a[0], q[1] + a[1]], ...mid, [q[0] + b[0], q[1] + b[1]]]);
    });
  }
  return flatten(out ? { op: 'union', of: [{ rings: list }, ...add] } : { op: 'difference', of: [{ rings: list }, ...add] });
}

/** Letters as outlines, as OpenSCAD's text() has them: `size` is about the height of a capital letter. */
function letters(text, { size = 10, bold = true, italic = false, halign = 'left', valign = 'baseline', spacing = 1, steps = 4 } = {}) {
  const em = size * 1.389, style = bold ? 'bold' : italic ? 'italic' : 'regular', none = lacking(text, style);
  if (none.length) throw bad(`These letters cannot be made: ${none.join(' ')}. Take others.`);
  const wide = widthOf(text, em, style), { letters: all } = lineOf(text, em, { style, steps, gap: spacing === 1 ? 0 : (wide / Math.max(1, [...text].length)) * (spacing - 1) });
  const pts = all.flatMap((l) => l.contours.flat());
  if (!pts.length) return [];
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))], [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const dx = halign === 'center' ? -(x0 + x1) / 2 : halign === 'right' ? -x1 : 0, dy = valign === 'center' ? -(y0 + y1) / 2 : valign === 'top' ? -y1 : valign === 'bottom' ? -y0 : 0;
  return all.flatMap((l) => l.contours.map((c) => c.map(([x, y]) => [x + dx, y + dy]).reverse())); // outer ones turn the other way in the font
}

module.exports = { sin, cos, ring, bad, ONE, times, on, det, move, scale, spin, about, flip, placed, box, cone, ball, tidy, extrude, turn, hull, hull2, flatten, offset, letters };
