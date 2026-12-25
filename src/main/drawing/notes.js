'use strict';
// Callouts of a scene: a few words beside the picture with a line to the part they belong
// to. They look for free paper; where there is none the picture makes a little room, and a
// callout that would still cover something is left out.
const { reach } = require('./worlds');
const { widthOf, wrap } = require('./text');
const { keyOf } = require('./parse');
const { rect, path, circle, words, lift } = require('./page');

const n1 = (v) => Number(v.toFixed(1));
const AIR = 9, MOST = 2;

/** Points along the strokes of a path, close enough to know what it runs through. */
function trace(d) {
  const out = [];
  let x = 0, y = 0;
  const to = (fn, long) => { const n = Math.max(1, Math.ceil(long / 14)); for (let i = 1; i <= n; i++) out.push(fn(i / n)); [x, y] = out.at(-1); };
  for (const [, c, rest] of String(d).matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number), own = c !== c.toUpperCase(), kind = c.toUpperCase(), size = { H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 }[kind] ?? 2;
    for (let i = 0; size && i + size <= v.length; i += size) {
      const [ax, ay] = [x, y], [dx, dy] = own ? [x, y] : [0, 0], at = (j) => [v[i + j] + dx, v[i + j + 1] + dy], end = kind === 'H' ? [v[i] + dx, y] : kind === 'V' ? [x, v[i] + dy] : at(size - 2), long = Math.hypot(end[0] - ax, end[1] - ay);
      if (kind === 'M') (out.push(end), ([x, y] = end));
      else if (kind === 'C') { const [p, q] = [at(0), at(2)]; to((s) => [0, 1].map((k) => (1 - s) ** 3 * [ax, ay][k] + 3 * (1 - s) ** 2 * s * p[k] + 3 * (1 - s) * s * s * q[k] + s ** 3 * end[k]), long * 1.2); }
      else if (kind === 'Q') { const p = at(0); to((s) => [0, 1].map((k) => (1 - s) ** 2 * [ax, ay][k] + 2 * (1 - s) * s * p[k] + s * s * end[k]), long * 1.1); }
      else to((s) => [ax + (end[0] - ax) * s, ay + (end[1] - ay) * s], long);
    }
  }
  return out;
}

/** The box around a shape at its place, its letters included. */
function around(e, k = 1, x = 0, y = 0) {
  if (e.t === 'g') return e.els.reduce((b, q) => join(b, around(q, k * (e.k || 1), x + e.x * k, y + e.y * k)), null);
  if (e.t === 'text') {
    const w = widthOf(e.v, e.s, e.b) * k, l = x + e.x * k - (e.a === 'middle' ? w / 2 : e.a === 'end' ? w : 0);
    return { x: l, y: y + (e.y - e.s * 0.82) * k, w, h: e.s * 1.08 * k, said: true };
  }
  const own = e.t === 'image' ? [e.x, e.y, e.x + e.w, e.y + e.h] : reach(e), b = e.k && Array.isArray(e.k) ? own.map((v, i) => v * e.k[2] + e.k[i % 2]) : own;
  return Number.isFinite(b[0]) ? { x: x + b[0] * k, y: y + b[1] * k, w: (b[2] - b[0]) * k, h: (b[3] - b[1]) * k } : null;
}
const join = (a, b) => (!a ? b : !b ? a : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) });

/** All that a callout may not lie on. */
function obstacles(items) {
  const out = [];
  for (const it of items) {
    const k = it.k || 1, line = /^(?:e|l|lead|axis|curve|ring)\b/.test(it.id);
    for (const e of it.els) {
      const bare = e.t === 'path' && (!e.fill || e.fill === 'none');
      if (bare || (line && e.t === 'path')) {
        for (const [x, y] of trace(e.d)) out.push({ x: it.x + x * k - 3, y: it.y + y * k - 3, w: 6, h: 6 });
        continue;
      }
      const b = around(e, k, it.x, it.y);
      if (b && !(b.w > 520 && b.h > 230)) out.push(b); // a sheet is paper as well
    }
  }
  return out;
}
/** The thing itself, without the words under it. */
const thing = (it) => { const k = it.k || 1; return it.els.map((e) => (e.t === 'text' || (e.o !== undefined && e.o < 0.4) ? null : around(e, k, it.x, it.y))).reduce(join, null) || it.els.map((e) => around(e, k, it.x, it.y)).reduce(join, null); };

const cover = (a, b, air) => Math.max(0, Math.min(a.x + a.w, b.x + b.w + air) - Math.max(a.x, b.x - air)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h + air) - Math.max(a.y, b.y - air));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** From a box to a thing: where the line leaves, and where it arrives. */
function lead(box, to) {
  const c = [to.x + to.w / 2, to.y + to.h / 2], a = [clamp(c[0], box.x + 16, box.x + box.w - 16), clamp(c[1], box.y + 10, box.y + box.h - 10)];
  // It leaves at the side that looks towards the thing.
  if (c[1] > box.y + box.h) a[1] = box.y + box.h;
  else if (c[1] < box.y) a[1] = box.y;
  if (a[1] > box.y && a[1] < box.y + box.h) a[0] = c[0] > box.x + box.w / 2 ? box.x + box.w : box.x;
  const dx = c[0] - a[0], dy = c[1] - a[1], round = Math.abs(to.w - to.h) < 10, d = Math.hypot(dx, dy) || 1;
  const inside = round ? to.w / 2 / d : Math.min(to.w / 2 / (Math.abs(dx) || 1e-6), to.h / 2 / (Math.abs(dy) || 1e-6)), s = Math.max(0, 1 - inside * 0.94);
  return [a, [a[0] + dx * s, a[1] + dy * s]];
}

/** The part a callout is for: by its whole name, else by one that holds it. */
function partOf(parts, of) {
  const key = keyOf(of), all = parts.map((p) => ({ p, k: keyOf(p.name) }));
  return (all.find((q) => q.k === key) || all.find((q) => q.k.length > 2 && (q.k.includes(key) || key.includes(q.k))) || all.find((q) => q.k.split(' ').some((w) => w.length > 3 && key.split(' ').includes(w))))?.p || null;
}

/**
 * @param notes [{ of, text }]  @param parts as of Story.parts  @param items of the scene, which may be moved to make room
 * @param room { x0, y0, x1, y1 } the paper  @returns the callouts that found a place, as [{ of, id }]
 */
function callouts(scene, notes, parts, items, room) {
  const t = scene.theme, wanted = [];
  for (const n of notes || []) {
    const part = partOf(parts, n.of);
    if (!part || wanted.length >= MOST) continue;
    const ids = ['n:', 's:', 'd:', 'l:', 'p:', 't:', ''].map((pre) => part.ids.find((id) => id.startsWith(pre))).find(Boolean), it = items.find((q) => q.id === ids);
    if (it) wanted.push({ n, it, m: null });
  }
  if (!wanted.length) return [];
  const shapes = [230, 300, 170], tries = [1, 0.92, 0.85];
  const squeeze = (k) => { for (const it of items) (it.x = n1(room.cx + (it.x - room.cx) * k)), (it.y = n1(room.y0 + (it.y - room.y0) * k)), (it.k = Number(((it.k || 1) * k).toFixed(4))); };
  let made = [], best = null, stands = 0;
  for (const [round, k] of tries.entries()) {
    if (round) squeeze(k / tries[round - 1]);
    const solid = obstacles(items);
    const got = wanted.map(({ n, it }) => {
      const to = thing(it);
      let best = null;
      for (const [s, max] of shapes.entries()) {
        const m = wrap(n.text, { max, size: 15.5, weight: 580, lines: 4, lead: 1.28 }), w = m.w + 30, h = m.h + 20;
        if (/…$/.test(m.lines.at(-1)) || w > room.x1 - room.x0) continue;
        for (let y = room.y0; y <= room.y1 - h; y += 14) for (let x = room.x0; x <= room.x1 - w; x += 18) {
          const box = { x, y, w, h }, far = Math.hypot(Math.max(to.x - x - w, x - to.x - to.w, 0), Math.max(to.y - y - h, y - to.y - to.h, 0));
          let cost = far + s * 26 + (far < 16 ? 60 : 0);
          if (best && cost >= best.cost) continue;
          if (solid.some((o) => cover(box, o, AIR))) continue;
          const [a, b] = lead(box, to), steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9);
          for (let i = 1; i < steps - 1; i++) {
            const p = { x: a[0] + ((b[0] - a[0]) * i) / steps - 1, y: a[1] + ((b[1] - a[1]) * i) / steps - 1, w: 2, h: 2 };
            for (const o of solid) if (cover(p, o, 0) && !cover(p, to, 0)) cost += o.said ? 90 : 40;
          }
          if (!best || cost < best.cost) best = { cost, box, m, a, b, n, it };
        }
      }
      if (best) solid.push({ ...best.box });
      return best && best.cost < 640 ? best : null;
    });
    // A picture that stays as large as it was is worth a longer way, but not a line across another.
    const cost = got.reduce((sum, b) => sum + (b ? b.cost : 900), 0) + round * 60;
    if (!best || cost < best.cost) (best = { cost, k }), (made = got);
    stands = k;
    if (got.every((b) => b && b.cost < 190)) break;
  }
  if (best.k !== stands) squeeze(best.k / stands);
  if (!made.some(Boolean) && best.k !== 1) squeeze(1 / best.k); // no room at all: the picture stands as it stood
  made = made.filter(Boolean);
  made.forEach(({ box, m, a, b, it }, i) => {
    const hue = t.word(i ? 2 : 0), at = (p) => `${n1(p[0] - box.x)} ${n1(p[1] - box.y)}`, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bow = Math.min(12, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.12), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, c = [mid[0] - ((b[1] - a[1]) / d) * bow, mid[1] + ((b[0] - a[0]) / d) * bow], line = `M${at(a)}Q${at(c)} ${at(b)}`;
    scene.item(`note:${i}`, { x: box.x, y: box.y, enter: 'fade' }, [
      path(line, { stroke: t.paper, sw: 5 }), path(line, { stroke: hue, sw: 1.8 }), circle(b[0] - box.x, b[1] - box.y, 4.6, { fill: hue, stroke: t.paper, sw: 2 }),
      ...lift(t, 0, 0, box.w, box.h, 12), rect(0, 0, box.w, box.h, 12, { fill: t.raised, stroke: t.mix(t.paper, hue, 0.55), sw: 1.4 }), ...words(m, 15, box.h / 2, { a: 'start', fill: t.ink }),
    ]).of = it.id;
  });
  return made.map(({ n, it }, i) => ({ of: n.of, id: `note:${i}`, on: it.id }));
}

module.exports = { callouts, around, join, obstacles, trace };
