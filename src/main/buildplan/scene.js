'use strict';
// A build plan as something to look at: its pieces as parts of a hologram, with the step in which each comes in and where from,
// the screws, and all that stands in the panel beside it. ../../renderer/holo-plan.js shows it.
const { turnBy } = require('../holo/measure');
const { lieOf, board } = require('./draw');
const { lines } = require('./words');
const { roomOf } = require('./bench');
const { amount } = require('./page');
const { WOODS } = require('./stock');

const DEG = 180 / Math.PI, by = (m, n) => m.map((r) => [0, 1, 2].map((k) => r[0] * n[0][k] + r[1] * n[1][k] + r[2] * n[2][k]));
/** The turns round x, y and z that make a rotation, as three.js takes them */
function anglesOf(m) {
  const y = Math.asin(Math.max(-1, Math.min(1, m[0][2])));
  return (Math.abs(m[0][2]) < 0.99999 ? [Math.atan2(-m[1][2], m[2][2]), y, Math.atan2(-m[0][1], m[0][0])] : [Math.atan2(m[2][1], m[1][1]), y, 0]).map((a) => Number((a * DEG).toFixed(3)));
}
const tone = (hex, k) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')}`;
/** The turn that puts the head of a screw, which is drawn upright, where it comes from */
function tipped(dir) {
  const y = dir.map((v) => -v), long = Math.hypot(...y), u = y.map((v) => v / long), side = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z0 = cross(side, u), zl = Math.hypot(...z0), z = z0.map((v) => v / zl), x = cross(u, z);
  return anglesOf([0, 1, 2].map((i) => [x[i], u[i], z[i]]));
}
/** Two boards never have quite the same colour, and so one sees where one ends. */
const shade = (i) => [1, 0.94, 1.045, 0.97, 1.02, 0.915][i % 6];

/** The box that the measures are about: all of it, or its body when something reaches beyond, as the roof of a birdhouse does */
function measured(plan) {
  const rooms = plan.parts.map(roomOf), lo = [0, 1, 2].map((i) => Math.min(...rooms.map((r) => r.min[i]))), hi = [0, 1, 2].map((i) => Math.max(...rooms.map((r) => r.max[i]))), [w, h, d] = plan.size;
  return hi.every((v, i) => Math.abs(v - lo[i] - plan.size[i]) < 2) ? [lo, hi] : [[-w / 2, 0, -d / 2], [w / 2, h, d / 2]];
}
/** @returns a model for ../parts/holo.js, with `plan`: what the panel shows, and `by`: how many millimetres one step of it is */
function scene(plan) {
  const big = Math.max(...plan.size, 1), s = 3 / big, n = (v) => Number((v * s).toFixed(5)), parts = [], seen = new Set(), { u } = plan;
  plan.parts.forEach((p, i) => {
    const glass = p.look === 'glass', quiet = seen.has(p.letter || p.name), base = { id: p.id, name: p.letter ? `${p.letter}  ${p.name}` : p.name, at: p.at.map(n), step: p.step, from: p.from, note: p.stock === 'bought' ? '' : `${[p.l, p.w, p.t].map((v) => u.len(u.round(v))).join(' × ')}${p.note ? `, ${p.note}` : ''}`, colour: glass ? '#cfe8f5' : tone(p.stock === 'thin' ? '#d9c199' : plan.wood.colour, shade(i)), finish: glass ? 'glass' : plan.wood.plain && p.stock !== 'stick' ? 'matt' : 'wood' };
    seen.add(p.letter || p.name);
    if (quiet) base.quiet = true;
    if (p.points || p.holes) {
      const flat = p.points || [[-p.l / 2, -p.w / 2], [p.l / 2, -p.w / 2], [p.l / 2, p.w / 2], [-p.l / 2, p.w / 2]], m = lieOf(p.lie), turn = anglesOf(p.turn ? by(turnBy(p.turn), m) : m);
      parts.push({ ...base, shape: 'slab', size: [], turn, points: flat.map((q) => q.map(n)), thick: n(p.t), bevel: n(1), along: 'x', ...(p.holes && { holes: p.holes.map((h) => (Array.isArray(h[0]) ? h.map((q) => q.map(n)) : h.map(n))) }) });
    } else parts.push({ ...base, shape: 'box', size: p.size.map(n), turn: p.turn || [0, 0, 0], bevel: n(Math.min(1.4, p.t * 0.1)), along: p.lie[0] });
  });
  // Screws and nails: one part for each way they go in each step, as they come in together
  plan.steps.forEach((step, i) => {
    const ways = new Map();
    step.joints.forEach((j, k) => { if (j.places.length) { const key = `${j.kind} ${j.dir.map((v) => v.toFixed(3))} ${j.long}`; ways.has(key) ? ways.get(key).push([j, k]) : ways.set(key, [[j, k]]); } });
    for (const all of ways.values()) {
      const [[j]] = all, nail = j.kind === 'nail', r = nail ? 1.1 : 2.1, long = j.long, turn = tipped(j.dir); // drawn with its head up
      parts.push({ id: `s${i}-${parts.length}`, name: nail ? 'Nails' : 'Screws', quiet: true, shape: 'turned', size: [], at: [0, 0, 0], turn: [0, 0, 0], note: '', colour: nail ? '#8d939c' : '#f0cd74', finish: 'shiny', step: i, from: j.dir.map((v) => -v), fix: true, stays: true, joints: all.flatMap(([q, k]) => q.places.map(() => k)), long: n(long),
        points: (nail ? [[0, -long], [r, -long + 3], [r, -0.4], [r * 2.4, -0.4], [r * 2.4, 0.5], [0, 0.5]] : [[0, -long], [r * 0.8, -long + 5], [r, -4], [r * 2.1, -0.2], [r * 2.1, 0.4], [0, 0.4]]).map((q) => q.map(n)),
        places: all.flatMap(([q]) => q.places.map((at) => [...at.map(n), ...turn])) });
    }
  });
  const joints = plan.steps.map((st) => st.joints.map((j, k) => ({ k, kind: j.kind, a: j.a, b: j.b, at: j.at.map(n), n: j.n, look: j.look, says: lines.close(plan, j) })));
  // The same joint many times is one to look at.
  const unlike = joints.map((all, i) => { const had = new Set(); return all.filter((j) => { const key = [j.kind, ...['a', 'b'].map((x) => plan.parts.find((p) => p.id === plan.steps[i].joints[j.k][x])?.letter)].join(); return !had.has(key) && had.add(key); }); });
  const long = Math.max(1, ...plan.buy.map((b) => b.size[0])), same = [];
  for (const b of plan.buy) { const key = JSON.stringify([b.name, b.size, b.placed]), was = same.find((x) => x.key === key); was ? was.n++ : same.push({ key, b, n: 1 }); }
  const known = plan.known ? require('./pieces').KNOWN[plan.what] : null;
  return {
    id: `plan ${plan.what}`, title: plan.title, about: '', parts, tilt: 0.3, turn: -0.62, still: true, stands: true, by: 1 / s,
    plan: {
      i: -1, what: plan.what, kind: u.kind, about: plan.about, wood: plan.o.wood, woodName: plan.wood.name, steps: plan.steps.map((st, i) => ({ title: st.title, text: st.text, how: lines.joint(plan, i), pieces: [...new Set(st.parts.map((id) => plan.parts.find((p) => p.id === id).letter).filter(Boolean))].map((l) => ({ letter: l, n: st.parts.filter((id) => plan.parts.find((p) => p.id === id).letter === l).length })), joints: unlike[i] })),
      pieces: plan.pieces.map((p) => ({ letter: p.letter, name: p.name, n: p.n, size: [p.l, p.w, p.t].map((v) => u.len(v)).join(' × '), note: p.note })), count: plan.pieces.reduce((c, p) => c + p.n, 0),
      asks: plan.asks ? 'How large is the picture?' : '', sizes: (plan.asks || plan.size).map((v, i) => ({ axis: 'whd'[i], name: ['Wide', 'High', 'Deep'][i], text: u.len(u.round(v)), set: !!known })), dims: plan.size.map((v) => u.len(u.round(v))), box: measured(plan).map((q) => q.map(n)),
      woods: known ? known.woods.map((w) => ({ id: w, name: WOODS[w].name })) : [], shelves: plan.what === 'bookshelf' ? plan.steps.flatMap((st) => st.parts).filter((id) => plan.parts.find((p) => p.id === id).name === 'Shelf').length : 0,
      hardware: plan.hardware.map(amount), tools: plan.tools, safety: plan.safety, notes: plan.notes, waste: lines.waste(plan), shop: lines.shopping(plan), boards: same.map(({ b, n: k }) => ({ text: `${k > 1 ? `${k} × ` : ''}${lines.board(b, u)}`, svg: board(b, plan, { long, width: 360, dark: true }), long: b.size[0] / long })),
    },
  };
}

module.exports = { scene, anglesOf };
