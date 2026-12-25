'use strict';
// Working out a sum on the board: one equation under the other, set like in a maths
// book, their equals signs in one column. The line that was reached is bright, the ones
// before it are pale, so that what changed can be seen.
const { read } = require('./formula');
const { strip } = require('./parse');
const { words, wrap, widthOf } = require('./scene');

const TIES = /<=|>=|[=≈<>≤≥]/;

/** The lines as equations, or null when one of them is something else. @param lines of a scene */
function sums(lines) {
  const all = lines.map((l) => strip(l).replace(/^[-*•]\s+/, '').replace(/^\$+|\$+$/g, '').trim()).filter(Boolean);
  return all.length && all.length <= 8 && all.every((l) => TIES.test(l) && !/-{1,2}>|→|"|\?/.test(l) && !/\p{L}{3,} \p{L}{3,}/u.test(l) && can(l)) ? all : null;
}
const can = (l) => {
  if (/\b(?:or|and)\b/.test(l)) return l.split(/\s+(?:or|and)\s+/).every(can);
  try {
    const t = read(l, [], { free: true });
    return !!t.op;
  } catch {
    return false;
  }
};

/** Sets them in the middle of a scene. Each line is an item of its own, which moves up when the next one comes. */
function sheet(scene, { own, before }, { w, h, top }) {
  const { setFormula } = require('./closeup');
  const t = scene.theme, all = [...before.map((s) => ({ s, on: false })), ...own.map((s) => ({ s, on: true }))];
  const set = (size) => all.map(({ s, on }, i) => {
    const last = i === all.length - 1, tree = /\b(?:or|and)\b/.test(s) ? null : read(s, [], { free: true }), z = size, els = [], ink = last ? t.word(0) : t.ink;
    const paint = (e) => els.push(e.t === 'text' ? { ...e, fill: ink } : { ...e, stroke: ink }), word = (_, made) => made.forEach(paint);
    // "x = 2 or x = 3" stays a line of words.
    const plain = tree ? null : wrap(s, { max: w - 180, size: z * 0.8, weight: 680, lines: 1 });
    const b = tree ? setFormula(tree, z, word, paint) : { w: plain.w, up: plain.h / 2, down: plain.h / 2, put: () => words(plain, 0, 0, { a: 'start' }).forEach(paint) }, left = tree?.a && tree.op !== 'neg' ? setFormula(tree.a, z, () => {}, () => {}).w : widthOf(s.split(/[=≈<>≤≥]/)[0], z * 0.8, 680);
    return { s, on, b, left, els };
  });
  const gap = 24, air = all.length > 1 ? 16 : 0, tall = (m) => m.reduce((a, r) => a + r.b.up + r.b.down + gap, air - gap), wide = (m) => Math.max(...m.map((r) => r.left)) + Math.max(...m.map((r) => r.b.w - r.left));
  let size = 54, m = set(size);
  const k = Math.min(1, (w - 130) / wide(m), (h - top - 70) / tall(m));
  if (k < 1) m = set((size *= k * 0.98));
  const x0 = w / 2 - wide(m) / 2 + Math.max(...m.map((r) => r.left));
  let y = top + (h - top - 24 - tall(m)) / 2;
  const seen = new Map();
  for (const r of m) {
    if (r === m.at(-1)) y += air; // the result has a frame
    const twin = seen.get(r.s) || 0, cy = y + r.b.up;
    seen.set(r.s, twin + 1);
    r.b.put(0, 0);
    if (r === m.at(-1)) scene.item('sheet', { x: x0 - r.left - 26, y: cy - r.b.up - 13, enter: 'fade' }, [{ t: 'rect', x: 0, y: 0, w: r.b.w + 52, h: r.b.up + r.b.down + 26, r: 18, fill: t.tint(0, 0.9) }]);
    Object.assign(scene.item(`q:${r.s}${twin || ''}`, { x: x0 - r.left, y: cy, enter: 'up' }, r.els), r.on ? {} : { dim: 0.42 });
    y += r.b.up + r.b.down + gap;
  }
}

module.exports = { sums, sheet };
