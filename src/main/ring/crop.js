'use strict';
// Which piece of the screen the ring may read: what surrounds the pointer, but only of the window that it points at. A
// password manager or a private window next to it, or lying over a part of it, has not been asked whether it may be read.

const inside = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

/**
 * @param p the pointer  @param size { w, h } of what would be read around it  @param bounds { x, y, w, h } of the window it points at
 * @param over the places of windows that lie above that one
 * @returns { x, y, w, h } with the pointer in it, or null when the window has no place there
 */
function cropFor(p, size, bounds, over = []) {
  if (!bounds || !(bounds.w > 0 && bounds.h > 0) || !inside(p, bounds)) return null;
  let left = Math.max(Math.round(p.x - size.w / 2), bounds.x), top = Math.max(Math.round(p.y - size.h / 2), bounds.y);
  let right = Math.min(Math.round(p.x + size.w / 2), bounds.x + bounds.w), bottom = Math.min(Math.round(p.y + size.h / 2), bounds.y + bounds.h);
  for (const o of over) {
    // Windows has said which window is at the pointer, so one that seems to lie over it there lets the pointer and the picture through.
    if (!o || !(o.w > 0 && o.h > 0) || inside(p, o)) continue;
    if (o.x >= right || o.x + o.w <= left || o.y >= bottom || o.y + o.h <= top) continue;
    // Cut off on the side where the most is left.
    const w = right - left, h = bottom - top, ways = [];
    if (o.x > p.x) ways.push([(o.x - left) * h, () => (right = o.x)]);
    if (o.x + o.w <= p.x) ways.push([(right - o.x - o.w) * h, () => (left = o.x + o.w)]);
    if (o.y > p.y) ways.push([(o.y - top) * w, () => (bottom = o.y)]);
    if (o.y + o.h <= p.y) ways.push([(bottom - o.y - o.h) * w, () => (top = o.y + o.h)]);
    ways.sort((a, b) => b[0] - a[0])[0][1]();
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

module.exports = { cropFor };
