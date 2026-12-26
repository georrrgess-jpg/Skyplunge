'use strict';
// The shape language of each world: what a picture stands on, what joins two things, and
// the mark in front of a heading. The same picture on a parchment is another thing than on a chip.
const { rect, path, circle, text, words, wrap, sheen, lift, arrow } = require('./page');
const { drawPic, picFor, pictureOf } = require('./pics');
const { LOOK } = require('./worlds');
const { stateOf, gauge, drawGauge } = require('./states');

const n1 = (v) => Number(v.toFixed(1));
const look = (t) => LOOK[t.world] || LOOK.neutral;
const field = (scene, hue) => {
  const t = scene.theme, c = t.colour(hue), a = t.mix(t.raised, c, t.dark ? 0.16 : 0.08), b = t.mix(t.raised, c, t.dark ? 0.38 : 0.27);
  return scene.gradient(`field${a.slice(1)}${b.slice(1)}`, [a, b], { x1: 0.1, x2: 0.7, y2: 1 });
};
const oval = (x, y, rx, ry) => `M${n1(x - rx)} ${n1(y)}a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(rx * 2)} 0a${n1(rx)} ${n1(ry)} 0 1 0 ${n1(-rx * 2)} 0Z`;
/** What something throws on the ground it stands on: deepest right under it, gone a little further out. */
const ground = (scene, x, y, rx, ry = rx * 0.2, o = scene.theme.dark ? 0.62 : 0.26) => path(oval(x, y, rx, ry), { fill: scene.light(`ground${Math.round(o * 100)}${scene.theme.shade.slice(1)}`, [[scene.theme.shade, o], [scene.theme.shade, o * 0.42], [scene.theme.shade, 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) });
/** Light of a colour around a middle, without an edge. */
const halo = (scene, x, y, r, c, o) => circle(x, y, r, { fill: scene.light(`halo${c.slice(1)}${Math.round(o * 100)}`, [[c, o], [c, o * 0.86], [c, o * 0.4], [c, 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) });

/** Where a picture stands free, r wide each way around 0 0: light behind it and its shadow on the ground, no frame. */
function well(scene, hue, r, { shadow = true } = {}) {
  const t = scene.theme, c = t.colour(hue), pale = t.dark ? t.mix(c, '#ffffff', 0.2) : t.mix(c, '#ffffff', 0.6);
  return [halo(scene, 0, 0, r * 1.36, pale, t.dark ? 0.34 : 0.5), ...(shadow ? [ground(scene, r * 0.05, r * 0.86, r * 0.82, r * 0.15)] : [])];
}

/** The plate of a card, its upper part a field for the picture. @param split how far down the field goes, 0 for none; across: how far to the right it goes instead */
function plate(scene, x, y, w, h, hue, { split = 0, across = 0 } = {}) {
  const t = scene.theme, R = Math.min(18, w / 4, h / 4), W = n1, fill = field(scene, hue);
  // The field of the picture follows the round corners of its card.
  const top = across ? `M${W(x + R)} ${W(y)}H${W(x + across)}V${W(y + h)}H${W(x + R)}Q${W(x)} ${W(y + h)} ${W(x)} ${W(y + h - R)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}Z`
    : `M${W(x)} ${W(y + split)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}H${W(x + w - R)}Q${W(x + w)} ${W(y)} ${W(x + w)} ${W(y + R)}V${W(y + split)}Z`;
  const pool = across ? [x + across / 2, y + h / 2, Math.min(across, h) * 0.5] : [x + w / 2, y + split * 0.46, Math.min(split, w) * 0.56];
  return [...lift(t, x, y, w, h, R, 1.1), rect(x, y, w, h, R, { fill: t.raised, ...(t.dark ? { stroke: t.mix(t.raised, '#ffffff', 0.08), sw: 1 } : {}) }), ...(split || across ? [path(top, { fill }), halo(scene, ...pool, '#ffffff', t.dark ? 0.1 : 0.7)] : [])];
}

const PAD = 15;
/** The words of a thing as they are set. A layout tries many sizes of pictures, but the words are the same in all. */
const settled = new Map();
function written(n, max, hero, big) {
  const key = `${n.label}\n${n.sub}\n${max}\n${hero}\n${big}`;
  if (settled.has(key)) return settled.get(key);
  const state = stateOf(n.sub), label = wrap(n.label, { max: hero ? 220 : max, grow: hero ? 260 : max + 45, size: big, weight: 700, lines: 3 }), sub = state ? gauge(state) : n.sub ? wrap(n.sub, { max: hero ? 230 : max + 12, size: 16.4, weight: 520, lines: 3 }) : null;
  if (settled.size > 600) settled.clear();
  settled.set(key, { state, label, sub });
  return settled.get(key);
}

/**
 * How large a thing is with its picture and its words, and where lines meet it: `up` above its middle.
 * @param n { label, sub, hue, pic }  @param size of the picture  @param lying the words stand beside the picture
 */
function measure(t, n, { size = 84, lying = false, max = 150, hero = false } = {}) {
  const disc = look(t).node === 'disc', big = hero ? 20 : 17.5;
  const { state, label, sub } = written(n, max, hero, big);
  const bare = disc && /^solid/.test(n.pic || ''), stone = bare ? slab(n.label, size, hero) : null;
  const inner = (stone ? 0 : label.h) + (sub ? sub.h + (state ? 6 : 3) : 0), wide = Math.max(stone ? 0 : label.w, sub?.w || 0), r = stone ? stone.w / 2 : size * 0.66;
  const m = { label: stone ? stone.words : label, sub, state, inner, wide, size, lying, disc, r, hero, up: 0, ...(stone ? { stone } : {}) }, tall = stone ? stone.h / 2 : r;
  if (lying) Object.assign(m, disc ? { w: r * 2 + (wide ? 12 + wide : 0), h: Math.max(tall * 2, inner) } : { w: size + 26 + wide + PAD * 2 - 4, h: Math.max(size + 18, inner + 22) });
  else if (disc) (m.w = Math.max(r * 2, wide + 8)), (m.h = tall * 2 + (inner ? 9 + inner : 0)), (m.up = m.h / 2 - tall);
  else (m.w = Math.max(size + 46, wide + PAD * 2)), (m.h = size + 22 + inner + 20), (m.field = size + 22);
  return m;
}

/** A thing without a picture says its name itself, on a stone as large as a picture; a row of numbers lies in its cells. */
function slab(label, size, hero) {
  const cells = /^\s*\[?\s*-?\d{1,3}(?:[ ,]+-?\d{1,3}){1,7}\s*\]?\s*$/.test(label) ? label.match(/-?\d+/g) : null;
  if (cells) { const c = Math.max(24, Math.min(40, (size * 1.9) / cells.length)); return { cells, c, w: c * cells.length + 12, h: c + 14, words: { lines: [], size: 17, weight: 700, lead: 1.2, w: 0, h: 0 } }; }
  const words = wrap(label, { max: Math.max(104, size * 1.25), grow: Math.max(150, size * 1.6), size: hero ? 22 : 18, weight: 720, lines: 4 });
  return { words, w: Math.max(size * 1.18, words.w + 34), h: Math.max(size * 0.78, words.h + 30) };
}
function drawSlab(scene, { cells, c, words: block, w, h }, hue, x, y) {
  const t = scene.theme, base = [ground(scene, x + 3, y + h / 2 + 3, w * 0.56, 11), rect(x - w / 2, y - h / 2 + 5, w, h, 14, { fill: t.mix(t.raised, t.colour(hue), 0.55) }), rect(x - w / 2, y - h / 2, w, h, 14, { fill: field(scene, hue), stroke: t.dark ? t.mix(t.raised, t.colour(hue), 0.6) : '#ffffff', sw: 1.6 })];
  if (!cells) return [...base, ...words(block, x, y, { fill: t.ink })];
  return [...base, ...cells.flatMap((v, i) => { const cx = x - w / 2 + 6 + c * (i + 0.5); return [rect(cx - c / 2 + 2, y - c / 2 + 2, c - 4, c - 4, 7, { fill: t.raised }), text(v, cx, y, Math.min(20, c * 0.5), { b: 720, fill: t.ink })]; })];
}

/** The shapes of a thing around its middle. */
function face(scene, n) {
  const t = scene.theme, { m, hue } = n, free = m.disc ? 1.2 : 1, pic = (x, y) => drawPic(scene, n.pic, x, y, m.size * free * (m.state?.grow || 1), { hue: t.colour(hue), name: n.label }), els = [];
  const say = (x, y, a = 'middle') => [...words(m.label, x, y + m.label.h / 2, { a, fill: t.ink }), ...(m.state ? drawGauge(t, m.state, hue, x, y + m.label.h + 6 + m.sub.h / 2, a) : m.sub ? words(m.sub, x, y + m.label.h + 3 + m.sub.h / 2, { a, fill: t.soft }) : [])];
  if (m.stone) {
    const cx = m.lying ? -m.w / 2 + m.r : 0, cy = m.lying ? 0 : -m.h / 2 + m.stone.h / 2, x = m.lying ? cx + m.r + 12 : 0, y = m.lying ? -m.inner / 2 : cy + m.stone.h / 2 + 9, a = m.lying ? 'start' : 'middle';
    return [...drawSlab(scene, m.stone, hue, cx, cy), ...(m.state ? drawGauge(t, m.state, hue, x, y + m.sub.h / 2, a) : m.sub ? words(m.sub, x, y + m.sub.h / 2, { a, fill: t.soft }) : [])];
  }
  if (m.lying && m.disc) return [...at(well(scene, hue, m.r), -m.w / 2 + m.r, 0), pic(-m.w / 2 + m.r, 0), ...say(-m.w / 2 + m.r * 2 + 12, -m.inner / 2, 'start')];
  if (m.lying) return [...plate(scene, -m.w / 2, -m.h / 2, m.w, m.h, hue, { across: m.size + 20 }), pic(-m.w / 2 + m.size / 2 + 10, 0), ...say(-m.w / 2 + m.size + 20 + PAD - 2, -m.inner / 2, 'start')];
  if (m.disc) return [...at(well(scene, hue, m.r), 0, -m.h / 2 + m.r), pic(0, -m.h / 2 + m.r), ...say(0, -m.h / 2 + m.r * 2 + 9)];
  els.push(...plate(scene, -m.w / 2, -m.h / 2, m.w, m.h, hue, { split: m.field }), pic(0, -m.h / 2 + m.field / 2 + 1), ...say(0, -m.h / 2 + m.field + 9));
  return els;
}
/** Shapes at another place. */
const at = (els, x, y) => (x || y ? [{ t: 'g', x: n1(x), y: n1(y), k: 1, els }] : els);

/** A small picture, by its own name or by one that a writer would use. */
const small = (scene, name, x, y, size, hue = 0) => drawPic(scene, picFor(name) || 'solid0', x, y, size, { hue: scene.theme.colour(hue) });

/** The same on a ground of its own. @param size of the ground */
function badge(scene, name, x, y, size, hue) {
  const t = scene.theme, r = size / 2;
  return [rect(x - r, y - r, size, size, size * 0.3, { fill: field(scene, hue) }), small(scene, name, x, y, size * 0.84, hue)];
}

/**
 * A line between two things: a soft bed, and in it what is on its way, a row of drops that run to its end.
 * @param on it is what the scene is about  @param dash it is only a hint: thin, and nothing runs  @param from it goes both ways
 */
function connector(scene, points, hue, { on = true, dash = false, from = false, r = 22, wide: broad = 1, gap = null, head: ends = true } = {}) {
  const t = scene.theme, parts = gap ? around(points, gap) : null;
  if (parts) return parts.flatMap((p, i) => connector(scene, p, hue, { on, dash, from: from && !i, r, wide: broad, head: i === parts.length - 1 }));
  const colour = on ? t.colour(hue) : t.mix(t.paper, t.colour(hue), 0.55), k = Math.max(0.75, Math.min(1.5, broad));
  if (dash) return arrow(points, colour, { sw: 2.6 * k, from, to: ends, r, dash: '2 8', size: 13 });
  const line = arrow(points, colour, { sw: 3 * k, from, to: ends, r, off: 4, size: 12 + 3 * k }), bed = { ...line[0], stroke: t.mix(t.paper, t.colour(hue), t.dark ? 0.34 : 0.24), sw: (on ? 9 : 7) * k };
  if (!on || from) return [line[0], ...line.slice(1)];
  return [bed, ...stream(line[0].d, colour, 5.2 * k), ...line.slice(1)];
}
/** A line in two pieces, with nothing where its words stand. @param box { x, y, w, h }  @returns the pieces, or null where it does not meet them */
function around(points, { x, y, w, h }) {
  const inside = (p) => p[0] > x && p[0] < x + w && p[1] > y && p[1] < y + h, cuts = [];
  points.slice(1).forEach((b, i) => {
    const a = points[i], dx = b[0] - a[0], dy = b[1] - a[1], u = [];
    for (const [p, d, lo, hi] of [[a[0], dx, x, x + w], [a[1], dy, y, y + h]]) if (Math.abs(d) > 1e-6) for (const v of [lo, hi]) { const k = (v - p) / d; if (k >= 0 && k <= 1) { const q = [a[0] + dx * k, a[1] + dy * k]; if (q[0] > x - 0.01 && q[0] < x + w + 0.01 && q[1] > y - 0.01 && q[1] < y + h + 0.01) u.push(i + k); } }
    cuts.push(...u);
  });
  if (cuts.length < 2 || inside(points[0]) || inside(points.at(-1))) return null;
  const at = (v) => { const i = Math.min(points.length - 2, Math.floor(v)), k = v - i; return [points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k]; };
  const lo = Math.min(...cuts), hi = Math.max(...cuts), first = [...points.slice(0, Math.floor(lo) + 1), at(lo)], last = [at(hi), ...points.slice(Math.floor(hi) + 1)];
  const long = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  if (long(last) < 12) return null; // no room for its head
  return long(first) < 9 ? [last] : [first, last];
}
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
/** Does a line go on below words that it could not leave room for? */
const lies = (points, box) => !around(points, box) && points.slice(1).flatMap((b, i) => many(8, (k) => [0, 1].map((j) => points[i][j] + ((b[j] - points[i][j]) * k) / 7))).some(([x, y]) => x > box.x - 4 && x < box.x + box.w + 4 && y > box.y - 2 && y < box.y + box.h + 2);
/** What runs along a way. @param gap from one drop to the next, a part of 72 */
const stream = (d, colour, sw = 5, { gap = 18, ms = 2900, o } = {}) => [{ t: 'g', x: 0, y: 0, k: 1, els: [path(d, { stroke: colour, sw, dash: `0.1 ${gap - 0.1}`, ...(o === undefined ? {} : { o }) })], move: { how: 'flow', ms } }];

/** The number of a scene. */
function numeral(scene, i, hue) {
  return [circle(0, 0, 19, { fill: sheen(scene, hue, { deep: true }) }), text(i, 0, 0, 19, { b: 720, fill: '#ffffff' })];
}

module.exports = { small, well, plate, measure, face, badge, connector, lies, stream, numeral, field, ground, halo, at, look, pictureOf };
