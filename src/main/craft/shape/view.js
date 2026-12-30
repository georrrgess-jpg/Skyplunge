'use strict';
// Pictures of solids: shaded, with their edges, from any side, and a sheet with the measures on it. No window and no graphics
// card is needed for it.
const { Paint, rgb } = require('./paint');

const LIGHT = [[-0.45, 0.8, 0.5, 0.46], [0.75, 0.15, 0.55, 0.3], [0, -0.2, 1, 0.14]]; // from the right, from above, from the eye, and how strong
const CALM = ['#e8a33d', '#4f8fc7', '#74b06f', '#c9698a', '#8b78c4', '#4fb0ac', '#b98d5a', '#8d97a1'];
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** From where one looks: to the right and up on the picture, and towards the eye. */
function eye(from) {
  const z = unit(from), x = Math.abs(z[2]) > 0.999 ? [1, 0, 0] : unit(cross([0, 0, 1], z));
  return { x, y: cross(z, x), z };
}
const SIDES = { front: [0, -1, 0], right: [1, 0, 0], left: [-1, 0, 0], back: [0, 1, 0], top: [0, 0, 1], corner: [0.75, -1.15, 0.72], behind: [-0.85, 1.1, 0.7], below: [0.8, -1, -0.75] };

/** What a set of meshes covers in a view. @returns [u0, v0, u1, v1] */
function spread(meshes, e) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (const p of m.points) { const u = dot(p, e.x), v = dot(p, e.y); b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], v); }
  return b;
}

/**
 * Draws meshes into a field of a sheet. @param meshes [{ points, faces, color, mark: (face number) => colour or null }]
 * @param o { x, y, w, h: the field, side: a name above or a direction, scale: px for a mm, else as large as fits, bed: [w, d] }
 * @returns { at: (point) => [x, y] on the sheet, scale }
 */
function show(paint, meshes, { x, y, w, h, side = 'corner', scale = 0, pad = 14, bed = null }) {
  const e = eye(Array.isArray(side) ? side : SIDES[side]), b = spread(bed ? [...meshes, { points: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [(u * bed[0]) / 2, (v * bed[1]) / 2, 0]) }] : meshes, e), s = scale || Math.min((w - 2 * pad) / Math.max(1e-6, b[2] - b[0]), (h - 2 * pad) / Math.max(1e-6, b[3] - b[1]));
  const ox = x + w / 2 - ((b[0] + b[2]) / 2) * s, oy = y + h / 2 + ((b[1] + b[3]) / 2) * s, at = (p) => [ox + dot(p, e.x) * s, oy - dot(p, e.y) * s];
  if (bed && e.z[2] > 0.05) {
    const [bw, bd] = bed;
    for (let i = 0; i <= bw / 10; i++) paint.line(...at([i * 10 - bw / 2, -bd / 2, 0]), ...at([i * 10 - bw / 2, bd / 2, 0]), { stroke: i % 5 ? '#e6eaee' : '#ccd4db', width: 1 });
    for (let i = 0; i <= bd / 10; i++) paint.line(...at([-bw / 2, i * 10 - bd / 2, 0]), ...at([bw / 2, i * 10 - bd / 2, 0]), { stroke: i % 5 ? '#e6eaee' : '#ccd4db', width: 1 });
  }
  const F = 2, W = Math.ceil(w * F), H = Math.ceil(h * F), depth = new Float32Array(W * H).fill(-Infinity), of = new Int32Array(W * H).fill(-1), looks = [];
  for (const m of meshes) {
    const base = rgb(m.color || CALM[0]);
    m.faces.forEach((f, i) => {
      const p = f.map((c) => m.points[c]), n = unit(cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]])), front = dot(n, e.z);
      if (front <= 1e-6) return;
      let l = 0.36;
      for (const [r, u, t, k] of LIGHT) l += Math.max(0, dot(n, unit([0, 1, 2].map((q) => e.x[q] * r + e.y[q] * u + e.z[q] * t)))) * k;
      const marked = m.mark?.(i), c = marked ? rgb(marked) : base, id = looks.push({ n, c: c.map((v) => Math.min(255, v * Math.min(1.1, l * 1.05))) }) - 1;
      const q = p.map((v) => { const [a, r] = at(v); return [(a - x) * F, (r - y) * F, dot(v, e.z)]; }), area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]);
      if (Math.abs(area) < 1e-9) return;
      const x0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0]))), y0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1])));
      for (let b2 = y0; b2 <= y1; b2++) for (let a = x0; a <= x1; a++) {
        const px = a + 0.5, py = b2 + 0.5, u = ((q[1][0] - px) * (q[2][1] - py) - (q[1][1] - py) * (q[2][0] - px)) / area, v = ((q[2][0] - px) * (q[0][1] - py) - (q[2][1] - py) * (q[0][0] - px)) / area, t = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || t < -1e-6) continue;
        const z = u * q[0][2] + v * q[1][2] + t * q[2][2], k = b2 * W + a;
        if (z > depth[k]) (depth[k] = z), (of[k] = id);
      }
    });
  }
  const step = 3.2 / s / F, rows = new Uint8Array(W * H); // a line where the surface bends sharply or something nearer begins
  for (let b2 = 1; b2 < H - 1; b2++) for (let a = 1; a < W - 1; a++) {
    const k = b2 * W + a, i = of[k];
    let edge = false;
    for (const j of [k + 1, k + W, k - 1, k - W]) {
      const o = of[j];
      if (i === o) continue;
      if (i < 0 || o < 0) { edge = i >= 0; if (edge) break; continue; }
      const n = looks[i].n, m = looks[o].n;
      if (dot(n, m) < 0.86) { edge = true; break; }
      if (depth[k] - depth[j] > step + 1.5 * step * (Math.sqrt(1 - Math.min(1, dot(n, e.z)) ** 2) / Math.max(0.12, dot(n, e.z)))) { edge = true; break; }
    }
    if (edge) rows[k] = 1;
  }
  paint.photo(x, y, w, h, (px, py) => {
    const a = Math.max(0, Math.min(W - 2, Math.round(px * F))), b2 = Math.max(0, Math.min(H - 2, Math.round(py * F)));
    let r = 0, g = 0, bl = 0, cover = 0, ink = 0;
    for (const k of [b2 * W + a, b2 * W + a + 1, (b2 + 1) * W + a, (b2 + 1) * W + a + 1]) { const i = of[k]; if (i < 0) continue; cover++; if (rows[k]) ink++; const { c } = looks[i]; r += c[0]; g += c[1]; bl += c[2]; }
    if (!cover) return null;
    const d = (ink / cover) * 0.78;
    return [r / cover * (1 - d) + 28 * d, g / cover * (1 - d) + 32 * d, bl / cover * (1 - d) + 38 * d, cover / 4];
  });
  return { at, scale: s, box: b };
}

const INK = '#2a4a6b', short = (v) => String(Math.round(v * 100) / 100);
/** A measure between two points of the sheet, moved aside by `off`. */
function measure(paint, a, b, text, off) {
  const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l, d[0] / l], u = [d[0] / l, d[1] / l], p = [a[0] + n[0] * off, a[1] + n[1] * off], q = [b[0] + n[0] * off, b[1] + n[1] * off], s = Math.sign(off) || 1;
  for (const [f, t] of [[a, p], [b, q]]) paint.line(f[0] + n[0] * 4 * s, f[1] + n[1] * 4 * s, t[0] + n[0] * 5 * s, t[1] + n[1] * 5 * s, { stroke: INK, width: 0.8, opacity: 0.7 });
  paint.line(...p, ...q, { stroke: INK, width: 1.1 });
  const small = l < 34; // then the arrows point inwards from outside
  for (const [t, k] of [[p, 1], [q, -1]]) { const w = small ? -k : k; paint.path([t, [t[0] + u[0] * 8 * w + n[0] * 2.8, t[1] + u[1] * 8 * w + n[1] * 2.8], [t[0] + u[0] * 8 * w - n[0] * 2.8, t[1] + u[1] * 8 * w - n[1] * 2.8]], { fill: INK }); }
  const up = Math.abs(d[1]) > Math.abs(d[0]), size = 15, wide = paint.widthOf(text, { size, bold: true }) + 8, c = [(p[0] + q[0]) / 2 + (up ? (small ? s * n[0] * 14 : 0) : 0), (p[1] + q[1]) / 2 + (!up && l < wide ? s * n[1] * 14 : 0)];
  if (up) { paint.rect(c[0] - size / 2 - 1, c[1] - wide / 2, size + 2, wide, { fill: '#ffffff' }); paint.text(c[0] + size * 0.36, c[1], text, { size, bold: true, fill: INK, anchor: 'middle', turn: -90 }); } else { paint.rect(c[0] - wide / 2, c[1] - size / 2 - 1, wide, size + 2, { fill: '#ffffff' }); paint.text(c[0], c[1] + size * 0.36, text, { size, bold: true, fill: INK, anchor: 'middle' }); }
}

const boxOf = (meshes) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const m of meshes) for (const p of m.points) for (let k = 0; k < 3; k++) (b[k] = Math.min(b[k], p[k])), (b[k + 3] = Math.max(b[k + 3], p[k])); return b; };

/**
 * A sheet: the thing at an angle and, in one scale, from the front, the right and the top, with its measures.
 * @param o { title, meshes: [{ name, … }], inside: the same cut through the middle, lines: ['wall 2', …], notes }
 */
function sheet({ title, meshes, inside = null, lines = [] }) {
  const W = 1500, H = 1060, p = new Paint(W, H), b = boxOf(meshes), [dx, dy, dz] = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
  p.text(34, 50, title, { size: 28, bold: true });
  p.text(34, 76, `${short(dx)} × ${short(dy)} × ${short(dz)} mm`, { size: 17, fill: '#51606e' });
  show(p, meshes, { x: 20, y: 92, w: 740, h: 540, side: 'corner' });
  show(p, meshes, { x: 20, y: 640, w: 440, h: 330, side: 'behind' });
  // Front, right and top belong together: the same scale and in line with each other.
  const area = { x: 800, y: 60, w: 670, h: 900 }, gap = 92, s = Math.min((area.w - gap - 60) / (dx + dy), (area.h - gap - 60) / (dz + dy), 14), left = area.x + (area.w - (dx + dy) * s - gap - 20) / 2 + 26, top = area.y + (area.h - (dz + dy) * s - gap - 30) / 2;
  const field = (x, y, w, h, side) => show(p, meshes, { x: x - 6, y: y - 6, w: w + 12, h: h + 12, side, scale: s });
  field(left, top, dx * s, dz * s, 'front');
  field(left + dx * s + gap, top, dy * s, dz * s, 'right');
  field(left, top + dz * s + gap, dx * s, dy * s, 'top');
  const name = (x, y, t) => p.text(x, y - 14, t, { size: 14, fill: '#6b7885' });
  name(left, top, 'Front'); name(left + dx * s + gap, top, 'Right'); name(left, top + dz * s + gap, 'Top');
  measure(p, [left, top + dz * s], [left + dx * s, top + dz * s], short(dx), 26);
  measure(p, [left, top], [left, top + dz * s], short(dz), 26);
  measure(p, [left + dx * s + gap, top + dz * s], [left + dx * s + gap + dy * s, top + dz * s], short(dy), 26);
  measure(p, [left, top + dz * s + gap], [left, top + dz * s + gap + dy * s], short(dy), 26);
  if (inside?.length) { // below the view from the right, and as large as the room allows
    const x0 = left + dx * s + gap, y0 = top + dz * s + gap, k = Math.min(s * 1.6, (1480 - x0) / dy, (990 - y0) / dz);
    if (k > 0 && dy * k > 24 && dz * k > 4) { show(p, inside, { x: x0 - 6, y: y0 - 6, w: dy * k + 12, h: dz * k + 12, side: 'right', scale: k }); name(x0, y0, 'Cut through the middle'); }
  }
  let y = 668, x = 490;
  if (meshes.length > 1) for (const m of meshes.slice(0, 8)) { p.rect(x, y - 12, 14, 14, { fill: m.color, stroke: '#33363b', width: 0.8, r: 3 }).text(x + 22, y, m.name || 'part', { size: 15 }); y += 23; }
  if (meshes.length > 1) y += 8;
  for (const l of lines.slice(0, 14 - Math.min(8, meshes.length))) { p.text(x, y, l, { size: 14, fill: '#3b4753' }); y += 21; }
  p.text(34, H - 24, 'All measures in millimetres.', { size: 13, fill: '#6b7885' });
  return p;
}

/** How it lies on the printer; what would need support is red. */
function plate({ meshes, bed, title = 'On the printer', lines = [] }) {
  const p = new Paint(1400, 900), b = boxOf(meshes), size = Math.max(b[3] - b[0], b[4] - b[1]), field = bed.map((v) => Math.min(v, Math.max(60, Math.ceil((size + 24) / 20) * 20)));
  p.text(30, 44, title, { size: 24, bold: true });
  show(p, meshes, { x: 10, y: 60, w: 860, h: 800, side: 'corner', bed: field, pad: 20 });
  p.text(900, 80, 'From below', { size: 16, fill: '#6b7885' });
  show(p, meshes, { x: 890, y: 90, w: 490, h: 440, side: 'below' });
  let y = 570;
  for (const l of lines.slice(0, 12)) { p.text(900, y, l, { size: 15, fill: /^!/.test(l) ? '#b3261e' : '#3b4753' }); y += 24; }
  return p;
}

module.exports = { show, sheet, plate, eye, SIDES, CALM, boxOf, measure };
