'use strict';
// Where things go when it is said by other things: next to one, clear of one, in each other's place, all side by side.
// Only arithmetic on rectangles { x, y, width, height } of the desktop; what they are is known by ../parts/placing.js.
const GAP = 16, EDGE = 8, TOP = 60; // the bar of Bob's stands along the top

const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const middle = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const room = (area) => ({ x: area.x + EDGE, y: area.y + TOP, width: area.width - EDGE * 2, height: area.height - TOP - EDGE });

/** Side by side, in this order, as large as they are or as much smaller as they have to be. */
function row(all, area) {
  const r = room(area), free = r.width - GAP * (all.length - 1), k = Math.min(1, free / all.reduce((n, b) => n + b.width, 0));
  let x = r.x + (r.width - all.reduce((n, b) => n + b.width * k, 0) - GAP * (all.length - 1)) / 2;
  return all.map((b) => {
    const width = Math.floor(b.width * k), box = { x: Math.round(x), y: r.y, width, height: r.height };
    x += width + GAP;
    return box;
  });
}

/** Everything where it can be seen: the large ones side by side, the small ones in a column at the right. @param all [{ box, big }] @returns boxes in the same order */
function tidy(all, area) {
  const r = room(area), small = all.filter((x) => !x.big), out = new Map();
  let x = r.x + r.width, y = r.y, wide = 0;
  for (const s of small) {
    if (y + s.box.height > r.y + r.height && y > r.y) (x -= wide + GAP), (y = r.y), (wide = 0); // the column is full: another one beside it
    wide = Math.max(wide, s.box.width);
    out.set(s, { x: x - s.box.width, y, width: s.box.width, height: s.box.height });
    y += s.box.height + GAP;
  }
  const left = small.length ? x - wide - GAP : area.x + area.width, big = all.filter((b) => b.big);
  row(big.map((b) => b.box), { ...area, width: Math.max(area.width * 0.4, left - area.x) }).forEach((b, i) => out.set(big[i], b));
  return all.map((b) => out.get(b));
}

/**
 * A place for it that covers none of `others`, near where it is, and no smaller than it has to be.
 * @param least how narrow it may become  @returns { box, k: how much smaller } or null when there is none
 */
function clear(box, others, area, { least = 300 } = {}) {
  const r = room(area), all = others.filter((o) => overlap(o, r) > 0);
  if (!all.some((o) => overlap(o, box) > 0)) return { box, k: 1 };
  // The free strips beside, above and below what is to be seen
  const x0 = Math.min(...all.map((o) => o.x)) - GAP, x1 = Math.max(...all.map((o) => o.x + o.width)) + GAP, y0 = Math.min(...all.map((o) => o.y)) - GAP, y1 = Math.max(...all.map((o) => o.y + o.height)) + GAP, X = r.x + r.width, Y = r.y + r.height;
  const strips = [{ x: r.x, y: r.y, width: x0 - r.x, height: r.height }, { x: x1, y: r.y, width: X - x1, height: r.height }, { x: r.x, y: r.y, width: r.width, height: y0 - r.y }, { x: r.x, y: y1, width: r.width, height: Y - y1 }];
  const from = middle(box);
  const fits = strips.map((s) => {
    const k = Math.min(1, s.width / box.width, s.height / box.height), width = box.width * k, height = box.height * k;
    if (!(k > 0) || width < Math.min(least, box.width)) return null;
    const x = clamp(from.x - width / 2, s.x, s.x + s.width - width), y = clamp(from.y - height / 2, s.y, s.y + s.height - height);
    return { box: { x: Math.round(x), y: Math.round(y), width: Math.floor(width), height: Math.floor(height) }, k, far: Math.hypot(x + width / 2 - from.x, y + height / 2 - from.y) / r.width };
  }).filter(Boolean);
  return fits.sort((a, b) => b.k - b.far * 0.4 - (a.k - a.far * 0.4))[0] || null;
}

/** Beside, above or below another one. @param side 'left' | 'right' | 'above' | 'below' or '' for where there is more room @returns the box for it, or null when they do not both fit as they are */
function beside(box, other, side, area) {
  const r = room(area), at = side || (r.x + r.width - other.x - other.width >= other.x - r.x ? 'right' : 'left'), c = middle(other);
  const to = {
    left: { x: other.x - GAP - box.width, y: c.y - box.height / 2 }, right: { x: other.x + other.width + GAP, y: c.y - box.height / 2 },
    above: { x: c.x - box.width / 2, y: other.y - GAP - box.height }, below: { x: c.x - box.width / 2, y: other.y + other.height + GAP },
  }[at];
  const put = /left|right/.test(at) ? { x: to.x, y: clamp(to.y, area.y + EDGE, area.y + area.height - EDGE - box.height) } : { x: clamp(to.x, r.x, r.x + r.width - box.width), y: to.y };
  const inside = put.x >= area.x && put.y >= area.y && put.x + box.width <= area.x + area.width && put.y + box.height <= area.y + area.height;
  return inside ? { ...box, x: Math.round(put.x), y: Math.round(put.y) } : null;
}

/** "The left half", "the top" as a rectangle */
function part({ v, h }, area) {
  const X = { left: [0, 0.5], right: [0.5, 1], middle: [0.25, 0.75] }[h] || [0, 1], Y = { top: [0, 0.5], bottom: [0.5, 1], middle: [0.25, 0.75] }[v] || [0, 1];
  return { x: area.x + area.width * X[0], y: area.y + area.height * Y[0], width: area.width * (X[1] - X[0]), height: area.height * (Y[1] - Y[0]) };
}

module.exports = { row, tidy, clear, beside, part, overlap, middle };
