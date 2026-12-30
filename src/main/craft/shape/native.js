'use strict';
// The same design as Tinkercad's own shapes: which one, how large, how it is turned and where it stands. So it can be built there
// and stay editable, which an imported STL never is. What Tinkercad has no shape for is named as a piece to import.
//
//   list(parts) => { items: [{ n, shape, size: [x, y, z] before turning, turn: [x, y, z] degrees, at: [x, y, z], corner: [x, y], hole, group, params, name }], groups, html }
//   at: the middle of what it covers on the workplane, and the height of its underside. corner: its left front corner.
const { ONE, on, times, move, spin, scale, box, cone, ball, hull, extrude, turn: spun, placed, det } = require('./form');

const MOST = 80;
const r2 = (v) => Math.round(v * 100) / 100 || 0;
const bounds = (pts) => [0, 1, 2].map((k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))]);

/** A matrix as a size, turns about x, y and z in this order, and a place; null when it is slanted. @param k the axis that is turned over when it is mirrored */
function apart(m, k = 0) {
  const col = [0, 1, 2].map((k) => m.map((r) => r[k])), s = col.map((c) => Math.hypot(...c)), u = col.map((c, k) => c.map((v) => v / s[k])), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (Math.abs(dot(u[0], u[1])) > 1e-6 || Math.abs(dot(u[0], u[2])) > 1e-6 || Math.abs(dot(u[1], u[2])) > 1e-6) return null;
  const flip = det(m) < 0;
  if (flip) u[k] = u[k].map((v) => -v); // only for what looks the same mirrored
  const D = 180 / Math.PI, y = Math.asin(Math.max(-1, Math.min(1, -u[0][2]))) * D, up = Math.abs(u[0][2]) > 0.999999;
  const x = up ? Math.atan2(-u[2][1], u[1][1]) * D : Math.atan2(u[1][2], u[2][2]) * D, z = up ? 0 : Math.atan2(u[0][1], u[0][0]) * D;
  return { s, turn: [x, y, z].map(r2), flip, m: spin(x, y, z) };
}

/** What a leaf is among Tinkercad's shapes. @returns { shape, size, params, points: its corners round its own middle, even: looks the same mirrored } or null */
function shapeOf(is, s) {
  const by = (size) => size.map((v, k) => r2(v * s[k])), even = Math.abs(s[0] - s[1]) < 1e-6;
  if (is.kind === 'cube') return { shape: 'Box', size: by(is.size), params: {}, mid: is.center ? [0, 0, 0] : is.size.map((v) => v / 2), even: true };
  if (is.kind === 'sphere') return { shape: 'Sphere', size: by([2 * is.r, 2 * is.r, 2 * is.r]), params: { steps: 24 }, mid: [0, 0, 0], even: true };
  if (is.kind === 'cylinder' || (is.kind === 'extrude' && is.flat?.kind === 'circle')) {
    const ex = is.kind === 'extrude', m = ex ? times(ONE, is.flat.m) : ONE;
    if (ex && (Math.abs(m[0][1]) > 1e-9 || Math.abs(m[0][0] - m[1][1]) > 1e-9)) return null;
    const k = ex ? m[0][0] : 1, r1 = (ex ? is.flat.r : is.r1) * k, r2x = ex ? r1 : is.r2, r = Math.max(r1, r2x), sides = ex ? is.flat.sides : is.sides, mid = [ex ? m[0][3] : 0, ex ? m[1][3] : 0, is.center ? 0 : is.h / 2];
    if (r1 !== r2x) return !even ? null : { shape: 'Cone', size: by([2 * r, 2 * r, is.h]), params: { 'top radius': r2(r2x * s[0]), 'base radius': r2(r1 * s[0]), height: r2(is.h * s[2]), sides: Math.min(64, sides) }, mid, even: true };
    if (sides <= 12) return { shape: 'Polygon', size: by([2 * r, 2 * r, is.h]), params: { sides }, mid, even: true, corners: sides };
    return { shape: 'Cylinder', size: by([2 * r, 2 * r, is.h]), params: { sides: Math.min(64, sides) }, mid, even: true };
  }
  if (is.kind === 'extrude' && is.flat) {
    const { flat: f } = is, m = f.m, straight = Math.abs(m[0][1]) < 1e-9 && Math.abs(m[1][0]) < 1e-9, z = is.center ? 0 : is.h / 2;
    if (f.kind === 'square' && straight) { const w = f.size.map((v, k) => v * Math.abs(m[k][k])), c = [0, 1].map((k) => m[k][3] + (f.center ? 0 : (f.size[k] / 2) * m[k][k])); return { shape: 'Box', size: by([...w, is.h]), params: {}, mid: [...c, z], even: true }; }
    const pts = is.rings.flat(), b = bounds(pts.map((p) => [...p, 0])), w = b[0][1] - b[0][0], d = b[1][1] - b[1][0], c = [(b[0][0] + b[0][1]) / 2, (b[1][0] + b[1][1]) / 2, z];
    if (f.kind === 'text' && straight && m[0][0] > 0) return { shape: 'Text', size: by([w, d, is.h]), params: { text: f.text, font: f.bold ? 'Sans (bold)' : 'Sans', bevel: 0 }, mid: c, even: false };
    if (is.rings.length === 1) {
      const round = corner(is.rings[0], b);
      if (round && even) return round * 2 > Math.min(w, d) - 0.05 && Math.abs(w - d) < 0.05 ? { shape: 'Cylinder', size: by([w, d, is.h]), params: { sides: 64 }, mid: c, even: true } : { shape: 'Box', size: by([w, d, is.h]), params: { radius: r2(round * s[0]), steps: 10, note: 'upright edges round only: see below' }, mid: c, even: true, upright: round * s[0] };
      if (is.rings[0].length === 3) { // a wedge or a roof lies on its side here
        const t = is.rings[0], right = t.findIndex((p, i) => { const a = t[(i + 1) % 3], e = t[(i + 2) % 3]; return Math.abs((a[0] - p[0]) * (e[0] - p[0]) + (a[1] - p[1]) * (e[1] - p[1])) < 1e-6; });
        return right >= 0 ? { shape: 'Wedge', size: null } : { shape: 'Roof', size: null };
      }
    }
  }
  return null;
}
/** The radius when an outline is a rectangle with four equal round corners, else 0. */
function corner(ring, [[x0, x1], [y0, y1]]) {
  if (ring.length < 12) return 0;
  const low = ring.filter((p) => Math.abs(p[1] - y0) < 1e-3).map((p) => p[0]), r = Math.max(0, Math.min(...low) - x0);
  if (r < 0.05) return 0;
  const cx = [x0 + r, x1 - r], cy = [y0 + r, y1 - r];
  return ring.every(([x, y]) => { const a = x < cx[0] ? x - cx[0] : x > cx[1] ? x - cx[1] : 0, b = y < cy[0] ? y - cy[0] : y > cy[1] ? y - cy[1] : 0; return Math.abs(Math.hypot(a, b) - r) < r * 0.02 + 0.01 || (a === 0 && (Math.abs(y - y0) < 1e-3 || Math.abs(y - y1) < 1e-3)) || (b === 0 && (Math.abs(x - x0) < 1e-3 || Math.abs(x - x1) < 1e-3)); }) ? r : 0;
}

/** @param parts [{ name, tree, mesh }] */
function list(parts) {
  const items = [], groups = [];
  let other = 0;
  const piece = (is, solid, hole, group) => {
    const pts = solid.p.map((p) => p.map((v) => v / 1e5)), b = bounds(pts), base = { at: [(b[0][0] + b[0][1]) / 2, (b[1][0] + b[1][1]) / 2, b[2][0]].map(r2), corner: [r2(b[0][0]), r2(b[1][0])], hole, group };
    const straight = is?.kind === 'extrude' || (is?.kind === 'cylinder' && is.r1 === is.r2), a = is && apart(is.m, straight ? 2 : 0), // what goes straight up is the same upside down
      t = a && shapeOf(is, a.s);
    if (!t?.size || (a.flip && !t.even && !straight)) { other++; items.push({ n: items.length + 1, shape: 'Import', size: b.map(([x, y]) => r2(y - x)), turn: [0, 0, 0], params: {}, ...base, solid }); return; }
    const round = ['Cylinder', 'Cone', 'Sphere'].includes(t.shape) && Math.abs(t.size[0] - t.size[1]) < 0.01;
    const turn = t.shape === 'Sphere' && round ? [0, 0, 0] : round && !a.turn[0] && !a.turn[1] ? [0, 0, 0] : a.turn;
    items.push({ n: items.length + 1, shape: t.shape, size: t.size, turn: turn.map((v) => (Math.abs(v) === 180 ? 180 : v)), params: t.params, ...base, upright: t.upright });
  };
  const walk = (t, hole, group) => {
    if (t.solid) return piece(t.is, t.solid, hole, group);
    if (t.op === 'union') return t.of.forEach((c) => walk(c, hole, group));
    const id = groups.push({ id: groups.length + 1, in: group, hole, op: t.op }), [first, ...rest] = t.of;
    if (t.op === 'intersection') { const m = require('./solid').compute(t); other++; if (m.faces.length) piece(null, { p: m.points.map((p) => p.map((v) => v * 1e5)) }, hole, group); groups.pop(); return; }
    walk(first, false, id);
    for (const c of rest) walk(c, true, id);
  };
  for (const p of parts) { const from = items.length; walk(p.tree, false, 0); for (let i = from; i < items.length; i++) items[i].name = p.name; if (items.length > MOST) break; }
  const good = items.length <= MOST && items.length && other < Math.max(1, items.length * 0.5);
  return { items: items.map(({ solid, ...i }) => i), groups, html: good, other };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function page(title, { items, groups, other }) {
  const lift = Math.max(0, ...items.map((i) => -i.at[2])), left = Math.min(0, ...items.map((i) => i.corner[0])), front = Math.min(0, ...items.map((i) => i.corner[1])), // nobody should have to type a number below 0
    named = new Set(items.map((i) => i.name)).size > 1;
  const row = (i) => `<tr class="${i.hole ? 'hole' : ''}"><td>${i.n}</td><td><b>${esc(i.shape)}</b>${i.hole ? ' <i>Hole</i>' : ''}</td>${i.size.map((v) => `<td>${v}</td>`).join('')}<td>${i.turn.some(Boolean) ? i.turn.map((v, k) => (v ? `${'XYZ'[k]} ${v}°` : '')).filter(Boolean).join(', ') : '–'}</td><td>${r2(i.corner[0] - left)}</td><td>${r2(i.corner[1] - front)}</td><td>${r2(i.at[2] + lift)}</td><td>${i.group || '–'}</td><td>${esc(Object.entries(i.params).filter(([k]) => k !== 'note').map(([k, v]) => `${k} ${v}`).join(', '))}</td></tr>`;
  const parts = [...new Set(items.map((i) => i.name))];
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)} in Tinkercad</title><style>body{font:16px/1.5 Segoe UI,Arial,sans-serif;max-width:980px;margin:32px auto;padding:0 20px;color:#1d2630}h1{font-size:26px}h2{font-size:19px;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:14.5px}td,th{border-bottom:1px solid #dde3e8;padding:6px 9px;text-align:right}td:nth-child(2),th:nth-child(2),td:last-child,th:last-child{text-align:left}th{background:#f1f5f8}.hole td{background:#f7f3ee}i{color:#a35b12;font-style:normal;font-size:13px}@media print{body{margin:0}}</style>
<h1>${esc(title)}, built in Tinkercad</h1>
<ol><li>Drag the <b>Ruler</b> (key R) onto the workplane near its left front corner. From now on every shape shows its distances from it, and you can click a number and type.</li><li>For each line below: drag the shape in, click its numbers and type the three sizes, turn it if it says so, then type the distance from the left, from the front, and the height above the workplane.</li><li>Lines marked <i>Hole</i>: press H while the shape is chosen.</li><li>When all shapes of one group are there, choose exactly those and press Ctrl+G. Groups with a higher number first, as they stand inside the others.</li></ol>
${parts.map((p) => `${named ? `<h2>${esc(p || title)}</h2>` : ''}<table><tr><th>#</th><th>Shape</th><th>Length X</th><th>Width Y</th><th>Height Z</th><th>Turn</th><th>From left</th><th>From front</th><th>Above</th><th>Group</th><th>In the shape's panel</th></tr>${items.filter((i) => i.name === p).map(row).join('')}</table>`).join('\n')}
${groups.length ? `<p>Groups: ${[...groups].reverse().map((g) => `${g.id}${g.in ? ` (then part of ${g.in}${g.hole ? ', as a hole' : ''})` : ''}`).join(', ')}.</p>` : ''}
${items.some((i) => i.upright) ? '<p>A Box with a radius gets all its edges round in Tinkercad. Where only the upright edges should be round, make it higher by twice the radius and cut the top and bottom off with two box holes, or leave the radius at 0.</p>' : ''}
${other ? '<p><b>Import</b>: Tinkercad has no such shape. Bring in the STL file from this folder for it (Import, top right), or the whole design.</p>' : ''}
<p>All numbers are millimetres.</p></html>`;
}

module.exports = { list, page, apart };
