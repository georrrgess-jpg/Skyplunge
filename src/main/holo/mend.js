'use strict';
// Looks over what the model has built before it is seen: parts that hang in the air, that sit a hair inside of a wall,
// that stand there twice, that miss their other half, or have a size that cannot be meant. What can be put right is put
// right here, without asking again; what cannot is named, for the one cheap question there may be (see ../parts/holo.js).
const { other, keyOf } = require('./parse');
const { Body, joinBox, spanOf, bulk, slope, between, into, add } = require('./measure');

const LOOSE = /\b(?:sun|moon|clouds?|stars?|planets?|birds?|bubbles?|atoms?|electrons?|protons?|ions?|light|beams?|rays?|air|wind|flow|smoke|steam|arrows?|drones?|balloons?|satellites?|sparks?|rain|snow|drops?|flames?|fire|heat|wave|fish|label|field|force|current)\b/i;
const FREE = /\b(?:exploded|molecules?|system|constellation|solar|galaxy|atoms?|swarm|flock|school|layers|orbits?|particles?|gas|crystal|lattice)\b/i;
const GROUND = /\b(?:ground|floor|sea|water|sky|garden|grass|land|base|earth|field|island|lawn|table|room|street|road|snow)\b/i;
const light = (p) => p.orbit || p.shape === 'dots' || p.shape === 'arrow' || p.finish === 'glow' || p.cuts !== undefined || LOOSE.test(p.name);
const written = (p) => !p.grid && !p.join && !p.places && !p.stretch; // what is drawn by other means than its measures is not looked at

/**
 * @param m { title, parts }  @param only the ids that may be touched, when the rest is known to be right  @returns { parts, did: what was put right, wrong: [{ id, name, why }] what is left }
 */
function mend(m, { only = null } = {}) {
  const parts = structuredClone(m.parts), did = [], wrong = [];
  if (parts.length < 2 || parts.length > 160) return { parts, did, wrong };
  if (!only) twice(parts, did), halves(parts, did);
  const mine = (p) => !only || only.has(p.id);
  const bodies = new Map(parts.map((p) => [p.id, new Body(p, parts)])), solid = parts.filter((p) => !light(p) && written(p));
  if (solid.length < 2) return { parts, did, wrong };
  const rooms = solid.map((p) => spanOf(bodies.get(p.id).box)).map((s) => Math.max(...s)).sort((a, b) => a - b), usual = rooms[Math.floor(rooms.length * 0.75)];
  // One that is many times as large as all the others is a slip, unless it is what they stand on.
  const huge = solid.filter((p) => Math.max(...spanOf(bodies.get(p.id).box)) > usual * 9 && !GROUND.test(p.name) && solid.length > 5);
  for (const p of huge) wrong.push({ id: p.id, name: p.name, why: 'is many times as large as everything else' });
  const good = solid.filter((p) => !huge.includes(p)), size = reach(good.map((p) => bodies.get(p.id).box));
  thin(parts, size, did);
  if (!FREE.test(m.title || '')) float(good, bodies, size, did, wrong, mine);
  sunk(good, parts, bodies, size, did, mine);
  cuts(parts, bodies, size, did, wrong, mine);
  return { parts, did, wrong };
}

/** How large all of it is, but for one that lies miles away */
function reach(rooms) {
  const mids = rooms.map((b) => b.min.map((v, k) => (v + b.max[k]) / 2)), mid = [0, 1, 2].map((k) => mids.map((q) => q[k]).sort((a, b) => a - b)[mids.length >> 1]);
  const off = mids.map((q, i) => Math.hypot(...q.map((v, k) => v - mid[k])) + Math.max(...spanOf(rooms[i])) / 2), usual = [...off].sort((a, b) => a - b)[Math.floor(off.length * 0.7)];
  return Math.max(...spanOf(joinBox(rooms.filter((_, i) => off[i] <= usual * 4 + 1e-6)))) || 1;
}
/** The same thing in the same place */
function twice(parts, did) {
  const seen = new Map();
  for (const p of [...parts]) {
    const { id, name, note, quiet, colour, ...rest } = p, key = JSON.stringify(rest), was = seen.get(key);
    if (!was || p.cuts !== undefined) seen.set(key, p);
    else {
      const less = p.quiet || !was.quiet ? p : was;
      parts.splice(parts.indexOf(less), 1);
      for (const q of parts) { if (q.in === less.id) q.in = (less === p ? was : p).id; if (q.cuts === less.id) q.cuts = (less === p ? was : p).id; }
      did.push(`${less.name} stood there twice`);
    }
  }
}
/** "Left wing" without a right one */
function halves(parts, did) {
  for (const p of [...parts]) {
    const m = /^(.*)\b(left|right)\b(.*)$/i.exec(p.name);
    if (!m || p.of || p.pair || p.in || Math.abs(p.points ? p.at[0] + p.points.reduce((n, q) => n + q[0], 0) / p.points.length : p.at[0]) < 1e-3) continue;
    const twin = `${m[1]}${/left/i.test(m[2]) ? 'right' : 'left'}${m[3]}`;
    if (parts.some((q) => keyOf(q.name) === keyOf(twin)) || parts.some((q) => q !== p && q.shape === p.shape && Math.abs(q.at[0] + p.at[0]) < 1e-3 && Math.abs(q.at[1] - p.at[1]) < 1e-3 && !q.points)) continue;
    p.pair = 'x';
    parts.splice(parts.indexOf(p) + 1, 0, { ...other(p, `${p.id}b`), name: twin[0].toUpperCase() + twin.slice(1) });
    did.push(`${p.name} had no other half`);
  }
}
/** A wire so fine that nobody would see it */
function thin(parts, size, did) {
  for (const p of parts) {
    const least = size * 0.0018;
    if (p.shape === 'path' && (p.size[0] ?? 0.1) < least) (p.size = [least]), did.push(`${p.name} was too fine to be seen`);
    else if (p.shape === 'limb' && Math.max(...p.points.map((q) => q[3])) < least) p.points.forEach((q) => (q[3] = Math.max(q[3], least)));
  }
}

/** Moves a part, in the terms of what it is on */
function shift(p, by, bodies) {
  const up = bodies.get(p.id).up;
  p.at = add(p.at, up ? into(up.turn, by) : by).map((v) => Number(v.toFixed(5)));
  for (const b of bodies.values()) b.moved();
}
/** What touches nothing is brought to what it hangs nearest to, and all that is on it comes along. */
function float(solid, bodies, size, did, wrong, mine) {
  const near = size * 0.012, group = new Map(solid.map((p) => [p.id, p.id])), root = (id) => { while (group.get(id) !== id) id = group.get(id); return id; };
  const apart = (a, b) => Math.max(...[0, 1, 2].map((k) => Math.max(a.min[k] - b.max[k], b.min[k] - a.max[k])));
  const until = Date.now() + 700; // a slow PC would rather have it as it is than stand still
  for (let i = 0; i < solid.length; i++) for (let j = 0; j < i; j++) {
    if (Date.now() > until) return;
    const [a, b] = [solid[i], solid[j]];
    if (root(a.id) === root(b.id)) continue;
    if (a.in === b.id || b.in === a.id) { group.set(root(a.id), root(b.id)); continue; }
    const [x, y] = [bodies.get(a.id), bodies.get(b.id)];
    if (apart(x.box, y.box) < near && between(x, y).d < near) group.set(root(a.id), root(b.id));
  }
  const some = new Map();
  for (const p of solid) { const r = root(p.id); some.has(r) ? some.get(r).push(p) : some.set(r, [p]); }
  if (some.size < 2 || some.size > Math.max(5, solid.length * 0.55)) return; // many loose things are meant to be loose
  const heavy = (l) => l.reduce((n, p) => n + bulk(bodies.get(p.id).box), 0), list = [...some.values()].sort((a, b) => heavy(b) - heavy(a)), main = list.shift();
  list.sort((a, b) => heavy(b) - heavy(a));
  // Each finds the nearest of what already holds together, and becomes part of it.
  for (const l of list) {
    let best = { d: Infinity };
    if (!l.every(mine) || Date.now() > until + 300) { main.push(...l); continue; }
    for (const p of l) for (const q of main) { const g = between(bodies.get(p.id), bodies.get(q.id)); if (g.d < best.d) best = { ...g, p, q }; }
    if (best.d > size * 0.34) wrong.push({ id: l[0].id, name: l[0].name, why: 'hangs in the air, far from everything' });
    else if (best.d > near && best.way) {
      const ids = new Set(l.map((p) => p.id)), by = drop(best, bodies, size) || best.way.map((v) => v * (1 + (size * 0.004) / best.d));
      for (const p of l) if (!ids.has(p.in)) shift(p, by, bodies);
      did.push(`${l[0].name} hung in the air beside ${best.q.name}`);
    }
    main.push(...l);
  }
}
/** The way straight down, up or to a side, if that is not much longer: a chimney over a roof falls on it, and does not slide to its middle. */
function drop({ d, p, q }, bodies, size) {
  const a = bodies.get(p.id), b = bodies.get(q.id), mine = a.skin(), its = b.skin();
  for (const [way, most] of [[[0, -1, 0], 2.6], [[0, 1, 0], 1.7], [[1, 0, 0], 1.5], [[-1, 0, 0], 1.5], [[0, 0, 1], 1.5], [[0, 0, -1], 1.5]]) {
    for (let t = 0, i = 0; i < 24 && t <= d * most + size * 0.004; i++) {
      const o = way.map((v) => v * t), gap = Math.min(...mine.map((w) => b.far(add(w, o))), ...its.map((w) => a.far(add(w, o, -1))));
      if (gap < size * 0.001) return way.map((v) => v * (t + size * 0.004));
      t += gap;
    }
  }
  return null;
}
/** A window that lies in the wall instead of on it cannot be seen, and one in the same plane flickers. */
function sunk(solid, parts, bodies, size, did, mine) {
  for (const p of solid) {
    if (p.in || p.copies?.axis || !mine(p)) continue;
    const b = bodies.get(p.id), least = Math.min(...spanOf(b.box)), large = bulk(b.box);
    for (const q of solid) {
      const a = bodies.get(q.id);
      if (q === p || q.finish === 'glass' || q.hollow || bulk(a.box) < large * 2.5 || q.of === p.id) continue;
      let deep = -Infinity, at = null;
      for (const w of b.skin(true)) { const d = a.far(w); if (d > deep) (deep = d), (at = w); if (deep > size * 0.0016) break; }
      if (deep > size * 0.0016 || deep < -Math.min(size * 0.045, least * 1.3)) continue;
      const hole = parts.some((c) => c.cuts === q.id && bodies.get(c.id).far(at) < 0);
      if (hole) continue;
      // Out through the wall that it lies in: the way in which it is thinnest itself, and not where its edge happens to be nearer
      const span = spanOf(b.box), k = span.indexOf(least), mid = b.box.min.map((v, i) => (v + b.box.max[i]) / 2), face = [1, -1].map((s) => mid.map((v, i) => (i === k ? v + (s * least) / 2 : v))), [one, two] = face.map((w) => a.far(w)), most = Math.max(one, two);
      const flat = least < Math.max(...span) * 0.45 && -most < size * 0.06, way = flat ? [0, 1, 2].map((i) => (i === k ? (one >= two ? 1 : -1) : 0)) : slope(a, at, size * 1e-3);
      shift(p, way.map((v) => v * (-(flat ? most : deep) + Math.max(size * 0.002, Math.min(size * 0.008, least * 0.3)))), bodies);
      did.push(`${p.name} was hidden in ${q.name}`);
      break;
    }
  }
}
/** What cuts a hole has to reach what it cuts, and a little beyond its skin. */
function cuts(parts, bodies, size, did, wrong, mine) {
  for (const p of parts) {
    if (p.cuts === undefined || !mine(p)) continue;
    const target = bodies.get(p.cuts), b = bodies.get(p.id);
    if (!target) continue;
    const gap = between(b, target);
    if (gap.d > 0 && gap.way && gap.d < size * 0.2) shift(p, gap.way.map((v) => v * (1 + (Math.min(...spanOf(b.box)) * 0.5) / gap.d)), bodies), did.push(`${p.name} did not reach what it cuts`);
    else if (gap.d > 0) wrong.push({ id: p.id, name: p.name, why: 'does not touch what it is cut from' });
    if (p.size.length && !p.points) p.size = p.size.map((v) => v * 1.006); // or a skin as thin as paper stays where the two are flush
  }
}

module.exports = { mend, light };
