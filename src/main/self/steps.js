'use strict';
// How far “bigger”, “a bit slower”, “twice as fast” and “as loud as you can” go, for a setting that has more and less of itself.
const clamp = (e, v) => (e.max === undefined ? v : Math.min(e.max, Math.max(e.min, v)));
const tidy = (v) => Math.round(v * 100) / 100;

/** The next rung of a ladder of values in this direction. @param size how much a value stands for, where that is not the number itself */
function rung(steps, now, by, deg, size = (x) => x) {
  const up = [...steps].sort((a, b) => size(a) - size(b));
  if (deg === 'most') return by > 0 ? up.at(-1) : up[0];
  const beyond = by > 0 ? up.filter((x) => size(x) > size(now)) : up.filter((x) => size(x) < size(now)).reverse();
  return beyond.length ? beyond[Math.min(deg === 'much' ? 1 : 0, beyond.length - 1)] : now;
}

/**
 * @param e the setting, from ./catalogue.js
 * @param item what was understood: { to } or { by: 1 | -1, deg: '' | 'bit' | 'much' | 'most', exactly, times }
 * @param windows the text size of Windows, which is his as long as he has none of his own
 * @returns the value that is meant; the same as now where there is no further to go
 */
function target(e, now, item, { windows = 100 } = {}) {
  if ('to' in item) return item.to;
  const { by, deg = '', exactly, times } = item;
  if (e.order) {
    // A choice that has no rung of its own goes from the one that is nearest to it, and stays where there is no further to go.
    const at = Math.max(0, e.order.indexOf(e.near?.[now] ?? now)), to = rung([...e.order.keys()], at, by, deg);
    return to === at ? now : e.order[to];
  }
  const from = e.key === 'textSize' && !now ? windows : now;
  if (times) return tidy(clamp(e, from * times));
  if (exactly) return tidy(clamp(e, from + by * exactly));
  if (e.steps) {
    const to = rung(e.steps, from, by, deg, (x) => (e.key === 'doze' && !x ? Infinity : x)); // never is the longest wait of all
    return to === from ? now : to;
  }
  if (deg === 'most') return by > 0 ? e.max : e.min;
  const step = { bit: e.bit ?? e.step / 2, much: e.much ?? e.step * 2 }[deg] ?? e.step;
  return tidy(clamp(e, from + by * step));
}

module.exports = { target };
