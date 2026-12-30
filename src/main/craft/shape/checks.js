'use strict';
// What somebody who prints every day would look at before pressing Print: does it lie flat, does anything hang in the air, is a
// wall too thin for the nozzle, do parts that belong together fit, does it fit on the bed. Measured, not guessed.
const { compute, volume, boxOf: cornersBox } = require('./solid');

const LINE = 0.42; // what a 0.4 nozzle lays down
const PLA = 0.00124; // g for a mm³
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mm = (v) => String(Math.round(v * 100) / 100);
const boxOf = (points) => { const b = cornersBox(points.map(([x, y, z]) => ({ x, y, z }))); return { min: b.slice(0, 3), max: b.slice(3), size: [b[3] - b[0], b[4] - b[1], b[5] - b[2]] }; };

/** Normals, areas and neighbours of the faces. */
function survey(mesh) {
  const { points, faces } = mesh, n = [], area = [], by = new Map();
  faces.forEach((f, i) => {
    const [p, q, r] = f.map((c) => points[c]), v = cross(sub(q, p), sub(r, p)), l = Math.hypot(...v) || 1e-12;
    n.push(v.map((x) => x / l)); area.push(l / 2);
    for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a, e = by.get(key); e ? e.push(i) : by.set(key, [i]); }
  });
  const beside = (i) => faces[i].map((a, k) => { const b = faces[i][(k + 1) % 3]; return { a, b, to: by.get(a < b ? a * 1e6 + b : b * 1e6 + a).find((j) => j !== i) ?? -1 }; });
  return { n, area, beside };
}

/** Which faces hang together, of those that `take` allows. */
function regions(count, take, beside, along = () => true) {
  const seen = new Uint8Array(count), out = [];
  for (let i = 0; i < count; i++) {
    if (seen[i] || !take(i)) continue;
    const got = [i];
    seen[i] = 1;
    for (let k = 0; k < got.length; k++) for (const { to } of beside(got[k])) if (to >= 0 && !seen[to] && take(to) && along(got[k], to)) (seen[to] = 1), got.push(to);
    out.push(got);
  }
  return out;
}

/** Rays against many faces, sorted into boxes. */
class Rays {
  constructor({ points, faces }) {
    this.t = faces.map((f) => { const [p, q, r] = f.map((c) => points[c]); return { p, u: sub(q, p), v: sub(r, p), n: cross(sub(q, p), sub(r, p)) }; });
    this.box = boxOf(points);
    const s = this.box.size, cell = Math.max(1e-3, Math.cbrt((s[0] * s[1] * s[2]) / Math.max(1, faces.length)) * 1.6, Math.max(...s) / 60);
    this.cell = cell;
    this.dim = s.map((v) => Math.max(1, Math.ceil(v / cell)));
    this.rooms = new Map();
    faces.forEach((f, i) => {
      const b = boxOf(f.map((c) => points[c])), lo = b.min.map((v, k) => this.num(v, k)), hi = b.max.map((v, k) => this.num(v, k));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = x + this.dim[0] * (y + this.dim[1] * z), r = this.rooms.get(k); r ? r.push(i) : this.rooms.set(k, [i]); }
    });
  }
  num(v, k) { return Math.max(0, Math.min(this.dim[k] - 1, Math.floor((v - this.box.min[k]) / this.cell))); }
  /** The first face that is hit within `far`. @returns { t, i } or null */
  hit(o, d, far, from = 1e-4) {
    let best = null;
    const steps = Math.ceil(far / this.cell) + 1, seen = new Set();
    for (let s = 0; s <= steps && !(best && best.t < (s - 1.8) * this.cell); s++) {
      const q = o.map((v, k) => v + d[k] * Math.min(far, s * this.cell));
      if (q.some((v, k) => v < this.box.min[k] - this.cell || v > this.box.max[k] + this.cell)) continue;
      const c = q.map((v, k) => this.num(v, k));
      for (let x = c[0] - 1; x <= c[0] + 1; x++) for (let y = c[1] - 1; y <= c[1] + 1; y++) for (let z = c[2] - 1; z <= c[2] + 1; z++) {
        if (x < 0 || y < 0 || z < 0 || x >= this.dim[0] || y >= this.dim[1] || z >= this.dim[2]) continue;
        const k = x + this.dim[0] * (y + this.dim[1] * z);
        if (seen.has(k)) continue;
        seen.add(k);
        for (const i of this.rooms.get(k) || []) {
          const { p, u, v, n } = this.t[i], den = dot(n, d);
          if (Math.abs(den) < 1e-14) continue;
          const w = sub(p, o), t = dot(w, n) / den;
          if (t < from || t > far || (best && t >= best.t)) continue;
          const h = [d[0] * t - w[0], d[1] * t - w[1], d[2] * t - w[2]], nn = dot(n, n), a = dot(cross(h, v), n) / nn, b = dot(cross(u, h), n) / nn;
          if (a >= -1e-7 && b >= -1e-7 && a + b <= 1 + 1e-7) best = { t, i, back: den > 0 };
        }
      }
    }
    return best;
  }
}
/** Points spread over the faces, more on larger ones: always the same for the same solid. */
function samples({ points, faces }, area, n, most) {
  const total = area.reduce((a, b) => a + b, 0), out = [];
  let left = 0;
  faces.forEach((f, i) => {
    left += (area[i] / total) * most;
    const [p, q, r] = f.map((c) => points[c]);
    for (let k = 1; left >= 1 && out.length < most * 1.3; k++, left--) { let u = (k * 0.7548777) % 1, v = (k * 0.5698403) % 1; if (u + v > 1) (u = 1 - u), (v = 1 - v); u = 0.02 + u * 0.94; v = 0.02 + v * 0.94; out.push({ i, at: p.map((x, j) => x + (q[j] - x) * u + (r[j] - x) * v), n: n[i] }); }
  });
  return out;
}

/** One part as it lies on the printer, its lowest point at z = 0. @param o { bed: [w, d, h], layer } */
function part(mesh, { bed = [220, 220, 250], name = '', laser = false } = {}) {
  const { points, faces } = mesh, { n, area, beside } = survey(mesh), box = boxOf(points), [w, d, h] = box.size, vol = volume(mesh), whole = area.reduce((a, b) => a + b, 0), found = [], hang = new Set(), who = name ? `${name}: ` : '';
  const add = (what, fix, grave = false, kept = false) => found.push({ what: who + what, fix, grave, ...(kept && laser && { kept }) }); // a plate from a laser has only these faults
  if (mesh.open) add(`${mesh.open} edges are open, so it is not a closed solid`, 'Say which piece is meant to be there; no faces may cross themselves', true, true);
  if (mesh.pinched) add(`pieces touch only along a line in ${mesh.pinched} places, which no printer can make`, 'Let them overlap by 0.2 mm or more, or leave a gap of 0.3 mm');
  // Pieces that hang together, and whether each stands on the bed.
  const bodies = regions(faces.length, () => true, beside).map((r) => { let lo = Infinity, v = 0; for (const i of r) { const [p, q, s] = faces[i].map((c) => points[c]); lo = Math.min(lo, p[2], q[2], s[2]); v += dot(p, cross(q, s)) / 6; } return { lo, v }; }).filter((b) => b.v > 1e-6);
  const loose = bodies.filter((b) => b.lo > 0.05);
  if (loose.length) add(`${loose.length === 1 ? 'a piece hangs' : `${loose.length} pieces hang`} in the air, ${mm(loose[0].lo)} mm above the bed, joined to nothing`, 'Let it overlap with what should hold it by at least 0.5 mm, or move it down to the bed', true);
  const small = bodies.filter((b) => b.v < 2);
  if (small.length && bodies.length > 1) add(`${small.length} loose crumbs smaller than 2 mm³ are left over`, 'Make cutting pieces go right through, 0.01 mm further than the edge');
  // The first layer.
  let foot = 0, ink = [0, 0], edge = [];
  faces.forEach((f, i) => { if (n[i][2] < -0.99 && f.every((c) => points[c][2] < 0.02)) { foot += area[i]; const c = f.map((k) => points[k]); ink = ink.map((v, k) => v + area[i] * (c[0][k] + c[1][k] + c[2][k]) / 3); edge.push(...c); } });
  const shade = w * d;
  if (foot < 4) add(`it touches the bed with only ${mm(foot)} mm²`, 'Give it a flat side to lie on, or turn it with part("…", turn = [x, y, z])', true);
  else if (foot < 30 || (foot < shade * 0.04 && h > 15)) add(`it stands on only ${Math.round(foot)} mm² and may come loose`, 'Lay it on a larger side, or print it with a brim');
  if (edge.length) { // does it tip over?
    let v6 = 0;
    const c = [0, 0, 0];
    for (const f of faces) { const [p, q, r] = f.map((k) => points[k]), v = dot(p, cross(q, r)) / 6; v6 += v; for (let k = 0; k < 3; k++) c[k] += (v * (p[k] + q[k] + r[k])) / 4; }
    const m = c.map((v) => v / v6), fb = boxOf(edge);
    if (m[0] < fb.min[0] - 0.01 || m[0] > fb.max[0] + 0.01 || m[1] < fb.min[1] - 0.01 || m[1] > fb.max[1] + 0.01) add('its weight lies beside what it stands on, so it tips over', 'Make the foot longer on the heavy side', true);
  }
  // What hangs over. Flat undersides are looked at as bridges; slanted ones by their angle.
  const where = (r) => { const b = boxOf(r.flatMap((i) => faces[i].map((c) => points[c]))), o = mesh.from || [0, 0, 0]; return mesh.from === null ? '' : `, near x ${Math.round((b.min[0] + b.max[0]) / 2 + o[0])}, y ${Math.round((b.min[1] + b.max[1]) / 2 + o[1])}`; };
  const flat = regions(faces.length, (i) => n[i][2] < -0.985 && faces[i].some((c) => points[c][2] > 0.05), beside);
  let bridge = 0, support = 0;
  for (const r of flat) {
    const set = new Set(r), a = r.reduce((s, i) => s + area[i], 0);
    let held = 0, pull = [0, 0];
    for (const i of r) for (const { a: p, b: q, to } of beside(i)) {
      if (to < 0 || set.has(to)) continue;
      const u = points[p], v = points[q], other = faces[to].find((c) => c !== p && c !== q);
      if (points[other][2] > u[2] - 0.01 && n[to][2] > -0.6) continue; // it goes up from here, so nothing holds this edge
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]);
      held += l; pull = [pull[0] + (v[1] - u[1]), pull[1] - (v[0] - u[0])];
    }
    const one = Math.hypot(...pull) > held * 0.55, span = boxOf(r.flatMap((i) => faces[i].map((c) => points[c]))).size, reach = held ? Math.min(a / (one ? held : held / 2), one ? Math.min(span[0], span[1]) : Infinity) : Infinity; // the feet of letters on a wall stick out no further than the letters are thick
    if (a < 0.8) continue;
    if (one || !held ? reach > 1.6 : reach > 28) { support += a; for (const i of r) hang.add(i); if (one || !held) add(`${mm(Math.min(reach, 999))} mm stick out over nothing at ${mm(points[faces[r[0]][0]][2])} mm height${where(r)}`, 'Put a slant of 45 degrees below it (rib, wedge), or turn the part so that this side lies on the bed'); else add(`a bridge of ${mm(reach)} mm at ${mm(points[faces[r[0]][0]][2])} mm height${where(r)} is too long to print without support`, 'Up to 25 mm hold. Put a wall or slants of 45 degrees below it, or end the opening in a gable'); } else bridge = Math.max(bridge, one ? 0 : reach);
  }
  const steep = regions(faces.length, (i) => n[i][2] <= -0.76 && n[i][2] >= -0.985 && faces[i].some((c) => points[c][2] > 0.3), beside);
  let slant = 0, worst = null;
  for (const r of steep) { // narrow strips, such as the flanks of a thread, hold on to the line before
    const set = new Set(r), a = r.reduce((s, i) => s + area[i], 0);
    let rim = 0;
    for (const i of r) for (const { a: p, b: q, to } of beside(i)) if (!set.has(to)) rim += Math.hypot(...sub(points[p], points[q]));
    if (a < 12 || (2 * a) / rim < 2.5) continue;
    slant += a;
    if (!worst || a > worst.a) worst = { a, r };
    for (const i of r) hang.add(i);
  }
  if (slant > 40) { support += slant; add(`${Math.round(slant)} mm² lean out by more than 50 degrees and need support, most at ${mm(boxOf(worst.r.flatMap((i) => faces[i].map((c) => points[c]))).min[2])} mm height${where(worst.r)}`, 'Keep undersides at 45 degrees or steeper, or turn the part'); }
  if (support > whole * 0.12) add('a large part of it needs support', 'Another side on the bed may save it: part("…", turn = [180, 0, 0])', true);
  // Walls. From points on the faces straight inwards until it comes out again.
  const rays = new Rays(mesh), pts = samples(mesh, area, n, faces.length > 20000 ? 700 : 1600);
  let thin = Infinity, thinAt = null, thinN = 0;
  for (const s of pts) {
    const hit = rays.hit(s.at, s.n.map((v) => -v), 3, 1e-3);
    if (!hit || dot(n[hit.i], s.n) > -0.9) continue;
    const flatWall = Math.abs(s.n[2]) > 0.9;
    if (hit.t < (flatWall ? 0.6 : 2 * LINE - 0.05)) { thinN++; if (hit.t < thin) (thin = hit.t), (thinAt = s.at); }
  }
  if (thinN >= 3) add(`${thin < 0.4 ? 'a wall is' : 'the thinnest wall is'} only ${mm(thin)} mm, near x ${mm(thinAt[0])}, y ${mm(thinAt[1])}, z ${mm(thinAt[2])}`, thin < 0.4 ? 'A 0.4 mm nozzle leaves it out. Make it 0.9 mm or more; 1.6 to 2.4 mm where it carries something' : 'Make it at least 0.9 mm, 1.6 to 2.4 mm where it carries something', thin < 0.4 && thinN > 8);
  if (w > bed[0] || d > bed[1] || h > bed[2]) { const turned = w <= bed[1] && d <= bed[0] && h <= bed[2]; if (!turned) add(`with ${mm(w)} × ${mm(d)} × ${mm(h)} mm it does not fit on a bed of ${bed.join(' × ')} mm`, 'Make it smaller, lay it otherwise, or cut it into two parts with pins', true); }
  const skin = Math.min(vol, whole * 0.85), used = skin + (vol - skin) * 0.15;
  return { found: laser ? found.filter((f) => f.kept) : found, box, volume: vol, area: whole, foot, bridge, support, hang, bodies: bodies.length, thin: thinN >= 3 ? thin : null, gram: used * PLA, minutes: used / 9 / 60 + (h / 0.2) * 0.07 + 4 };
}

/** Whether parts that stand together run into each other, and how much play they have. @param parts [{ name, tree, mesh }] in their places */
function fits(parts, { tick, laser = false } = {}) {
  const found = [], play = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j], p = boxOf(a.mesh.points), q = boxOf(b.mesh.points);
    if ([0, 1, 2].some((k) => p.min[k] > q.max[k] + 2 || q.min[k] > p.max[k] + 2)) continue;
    const both = compute({ op: 'intersection', of: [a.tree, b.tree] }, { tick }), v = volume(both);
    if (v > 0.3) { const c = boxOf(both.points); found.push({ what: `${a.name} and ${b.name} run into each other: ${mm(v)} mm³, x ${mm(c.min[0])} to ${mm(c.max[0])}, y ${mm(c.min[1])} to ${mm(c.max[1])}, z ${mm(c.min[2])} to ${mm(c.max[2])}`, fix: 'Leave 0.2 mm on each side for parts that are pushed together, 0.3 to 0.4 mm for parts that move', grave: true }); continue; }
    if (laser) continue; // the beam itself makes the play
    // From one part across the gap to the other, where their walls face each other.
    const sa = survey(a.mesh), sb = survey(b.mesh), rays = new Rays(b.mesh), gaps = [];
    for (const s of samples(a.mesh, sa.area, sa.n, 1800)) { const o = s.at.map((v2, k) => v2 - s.n[k] * 0.02), hit = rays.hit(o, s.n, 1.22, 0); if (hit && dot(sb.n[hit.i], s.n) < -0.93) gaps.push({ t: Math.max(0, hit.t - 0.02), up: Math.abs(s.n[2]) > 0.9 }); }
    const side = gaps.filter((g) => !g.up).map((g) => g.t).sort((x, y) => x - y);
    if (side.length < 6) continue;
    const least = side[Math.floor(side.length * 0.25)]; // one side may rest against the other on purpose
    play.push({ a: a.name, b: b.name, least });
    if (least < 0.08) found.push({ what: `${a.name} and ${b.name} have ${least < 0.01 ? 'no play' : `only ${mm(least)} mm play`} where they go into each other`, fix: 'Leave 0.15 to 0.2 mm on each side for a push fit, 0.3 mm for one that slides', grave: least < 0.02 });
  }
  return { found, play };
}

module.exports = { part, fits, boxOf, survey };
