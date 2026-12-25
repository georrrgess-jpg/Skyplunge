// How the bar changes its size. It has the new one at once, and what one sees gets there by transforms alone: the glass is
// scaled from where it was, Bob and the words beside him travel with its left edge, the buttons with its right edge, and
// what lies in the drawer stays in its place and is uncovered. Nothing is laid out again on the way.
import { calm } from './ease.js';

const OUT = [0.22, 1, 0.36, 1], EASE = `cubic-bezier(${OUT})`;
const bez = (a, b, t) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
/** How far a movement on this curve has come after `x` of its time, both from 0 to 1. */
export function along(x, [x1, y1, x2, y2] = OUT) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) bez(x1, x2, (lo + hi) / 2) < x ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return bez(y1, y2, (lo + hi) / 2);
}
/** Corners that look round while their box is squeezed to `sx` by `sy`: the steps of `radius` on the way back to its true size. */
export const corners = (radius, sx, sy, steps = 12) => Array.from({ length: steps + 1 }, (_, i) => {
  const p = along(i / steps), x = sx + (1 - sx) * p, y = sy + (1 - sy) * p, r = (k) => (radius / Math.max(k, 0.02)).toFixed(1);
  return { borderRadius: `${r(x)}px / ${r(y)}px`, offset: i / steps };
});

const on = new Set();
/** Where the glass is just now, on its way or at rest. Ask before anything is changed. */
export const seen = (glass) => (calm() || !glass.animate ? null : glass.getBoundingClientRect());

/**
 * @param was from seen(), before the change
 * @param parts { glass, left, right, drawer, inner }  @param o.leaves the drawer closes, and its words go first
 */
export function grow(was, { glass, left, right, drawer, inner }, { time = 220, leaves = false } = {}) {
  if (!was?.width || calm()) return;
  for (const a of on) a.cancel();
  on.clear();
  const now = glass.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top, ex = was.right - now.right, dh = was.bottom - now.bottom;
  if (!now.width || Math.abs(dx) + Math.abs(ex) + Math.abs(dy) + Math.abs(dh) < 1) return;
  const run = (el, frames, o = {}) => el && on.add(el.animate(frames, { duration: time, easing: EASE, ...o }));
  const from = (x, y) => [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }];
  const sx = was.width / now.width, sy = was.height / now.height;
  run(glass, [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: 'none' }]);
  run(glass, corners(parseFloat(getComputedStyle(glass).borderTopLeftRadius) || 24, sx, sy), { easing: 'linear' });
  if (dx || dy) for (const el of left) run(el, from(dx, dy));
  if (ex || dy) for (const el of right) run(el, from(ex, dy));
  if (leaves) run(drawer, [{ transform: `translate(${dx}px, 0)`, opacity: 1, visibility: 'visible' }, { transform: `translate(${dx}px, 0)`, opacity: 0, visibility: 'visible' }], { duration: 90, easing: 'ease-in' });
  else if (dh < -1) {
    // The lower edge of the drawer goes along with the glass; the words in it stand still.
    run(drawer, from(0, dh));
    run(inner, from(0, -dh));
  }
}
