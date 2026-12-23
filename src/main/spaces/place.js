'use strict';
// Where windows belong. A setup keeps each window by its screen and its place in the
// part of that screen that windows may cover, in real pixels. With the same screens it
// comes back to the pixel. With others it is put in the same corner, smaller or larger.

const area = (r) => r.w * r.h;
const same = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 1);
const like = (a, b) => a.w === b.w && a.h === b.h;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const clamp = (n, low, high) => Math.min(Math.max(n, low), Math.max(low, high));

/** The screen that has most of a window; of none, the main one. */
function screenOf(r, screens) {
  let best = -1, most = 0;
  screens.forEach((s, i) => {
    const n = overlap(r, s);
    if (n > most) [best, most] = [i, n];
  });
  return best < 0 ? Math.max(0, screens.findIndex((s) => s.main)) : best;
}

/** A window's place on its screen, as it is kept. */
const relative = (r, screen) => ({ x: r.x - screen.work.x, y: r.y - screen.work.y, w: r.w, h: r.h });

/**
 * Which of the screens that are there now stands for each of those from back then.
 * @returns { to: [index], missing: how many of them have no screen of their own any more }
 */
function pair(then, now) {
  const to = then.map(() => -1), free = new Set(now.keys());
  const take = (fits) => then.forEach((s, i) => {
    if (to[i] >= 0) return;
    const hit = [...free].find((j) => fits(s, now[j], i, j));
    if (hit !== undefined) (to[i] = hit), free.delete(hit);
  });
  take((a, b) => same(a, b));
  take((a, b) => like(a, b) && !!a.main === !!b.main);
  take((a, b) => like(a, b));
  take((a, b) => a.main && b.main);
  // What is left goes by order, from left to right.
  const across = (list) => [...list.keys()].sort((a, b) => list[a].x - list[b].x || list[a].y - list[b].y);
  const order = across(now);
  for (const i of across(then)) {
    if (to[i] >= 0) continue;
    const j = order.find((n) => free.has(n));
    if (j !== undefined) (to[i] = j), free.delete(j);
  }
  const main = Math.max(0, now.findIndex((s) => s.main)), missing = to.filter((n) => n < 0).length;
  return { to: to.map((n) => (n < 0 ? main : n)), missing };
}

/** Where a window that was at `at` on the screen `from` belongs on the screen `to`. */
function fit(at, from, to) {
  const [a, b] = [from.work, to.work], kx = b.w / a.w, ky = b.h / a.h;
  if (Math.abs(kx - 1) < 0.002 && Math.abs(ky - 1) < 0.002) return { x: b.x + at.x, y: b.y + at.y, w: at.w, h: at.h };
  // Edges are moved and not sizes, so that two halves still meet.
  const left = Math.round(at.x * kx), top = Math.round(at.y * ky);
  const w = clamp(Math.round((at.x + at.w) * kx) - left, Math.min(320, b.w), b.w), h = clamp(Math.round((at.y + at.h) * ky) - top, Math.min(200, b.h), b.h);
  // The title bar has to stay where a mouse can get at it.
  return { x: b.x + clamp(left, 0, b.w - w), y: b.y + clamp(top, 0, b.h - h), w, h };
}

module.exports = { screenOf, relative, pair, fit, same, overlap, area };
