'use strict';
// The way of each wire over the board. In Tinkercad a click on empty canvas makes a bend, but a click on a hole ends the
// wire there: so bends may only lie in the lanes without holes, which are the gap in the middle, the strips beside the
// rails and all around the board. All is measured in hole distances, as in ./boards.js.
const { BOARDS } = require('./boards');

const CLEAR = 0.9; // so far a bend stays away from any hole
const BEND = 2.5, OVER = 8, SAME = 5, HIDE = 6; // what a bend, a piece across a part, a piece on top of another wire and a hidden end cost

const boxOf = (points, more) => ({ x1: Math.min(...points.map((p) => p[0])) - more, x2: Math.max(...points.map((p) => p[0])) + more, y1: Math.min(...points.map((p) => p[1])) - more, y2: Math.max(...points.map((p) => p[1])) + more });
const within = ([x, y], b) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2;
/** How much of the line from a to b lies in a box */
function inside(a, b, box) {
  let from = 0, to = 1;
  for (const [i, lo, hi] of [[0, box.x1, box.x2], [1, box.y1, box.y2]]) {
    const d = b[i] - a[i];
    if (Math.abs(d) < 1e-9) { if (a[i] <= lo || a[i] >= hi) return 0; continue; }
    const s = (lo - a[i]) / d, t = (hi - a[i]) / d;
    from = Math.max(from, Math.min(s, t));
    to = Math.min(to, Math.max(s, t));
  }
  return to > from ? (to - from) * Math.hypot(b[0] - a[0], b[1] - a[1]) : 0;
}

/** How near the line from a to b comes to p */
function near(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
}

const lanesOf = (kind) => (kind.rail ? [[-7, -5.2], [-2, -1], [5, 6], [12, 13], [16.2, 18]] : [[-3, -1.2], [5, 6], [12.2, 14]]);
/** Whether a place on or around the board has no hole near it */
function empty([x, y], kind) {
  if (x < -CLEAR || x > kind.cols - 1 + CLEAR) return true;
  const rows = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11, ...(kind.rail ? [-3, -4, 14, 15] : [])];
  return rows.every((r) => Math.abs(y - r) >= CLEAR);
}

/**
 * @param wires [{ a: [x, y], b: [x, y] }]  @param bodies boxes of parts that a wire should not cross  @param board its kind  @param others boxes beside the board, such as the Uno
 * @returns for each wire its bends, [[x, y], …]
 */
function route(wires, { board = 'small', bodies = [], others = [] } = {}) {
  const kind = BOARDS[board], used = [], ends = wires.flatMap((w) => [w.a, w.b]);
  return wires.map(({ a, b }) => {
    const ys = lanesOf(kind).flatMap(([lo, hi]) => [0.5, 0, 1, 0.25, 0.75].map((k) => lo + k * (hi - lo))), xs = [a[0], b[0], -2, -2.8, kind.cols + 1, kind.cols + 1.8];
    for (const o of others) {
      xs.push(o.x1 - 1, o.x2 + 1, o.x1 - 1.8, o.x2 + 1.8);
      ys.push(o.y1 - 1, o.y2 + 1, o.y1 - 1.6, o.y2 + 1.6, o.y1 - 2.2, o.y2 + 2.2);
    }
    const nodes = [a, b, ...xs.flatMap((x) => ys.map((y) => [x, y])).filter((p) => empty(p, kind) && ![...bodies, ...others].some((o) => within(p, o)))];
    const cost = (p, q) => {
      let c = Math.hypot(p[0] - q[0], p[1] - q[1]);
      for (const o of bodies) c += OVER * inside(p, q, o);
      for (const o of others) c += 3 * inside(p, q, o);
      // Under a wire a hole can no longer be clicked, so none that is still needed is covered, nor a whole row.
      for (const e of ends) if (e !== a && e !== b && near(e, p, q) < 0.45) c += HIDE;
      if (Math.abs(p[1] - q[1]) < 0.01 && !empty([(p[0] + q[0]) / 2, p[1]], kind)) c += Math.abs(p[0] - q[0]);
      const flat = Math.abs(p[1] - q[1]) < 0.01 ? 1 : 0, lo = Math.min(p[1 - flat], q[1 - flat]), hi = Math.max(p[1 - flat], q[1 - flat]);
      for (const [r, s, f] of used) if (f === flat && Math.abs(r[flat] - p[flat]) < 0.24) {
        const shared = Math.min(hi, Math.max(r[1 - flat], s[1 - flat])) - Math.max(lo, Math.min(r[1 - flat], s[1 - flat]));
        if (shared > 0.3) c += SAME + shared;
      }
      return c;
    };
    // The shortest way through the lanes, along and across only. Straight to the end is one click less, so it may be slanted when it is short.
    const best = nodes.map(() => Infinity), from = nodes.map(() => -1), done = new Set();
    best[0] = 0;
    for (;;) {
      let i = -1;
      best.forEach((v, k) => { if (!done.has(k) && v < Infinity && (i < 0 || v < best[i])) i = k; });
      if (i < 0 || i === 1) break;
      done.add(i);
      nodes.forEach((q, k) => {
        if (done.has(k)) return;
        const p = nodes[i], straight = Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01;
        if (!straight && !(i === 0 && k === 1 && Math.hypot(p[0] - q[0], p[1] - q[1]) < 6)) return;
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01) return;
        const c = best[i] + cost(p, q) + (k === 1 ? 0 : BEND);
        if (c < best[k] - 1e-9) (best[k] = c), (from[k] = i);
      });
    }
    const way = [];
    for (let k = from[1]; k > 0; k = from[k]) way.unshift(nodes[k]);
    const all = [a, ...way, b];
    // Two pieces in the same direction are one.
    const bends = way.filter((p, i) => { const [q, r] = [all[i], all[i + 2]]; return !(Math.abs(q[0] - r[0]) < 0.01 && Math.abs(p[0] - q[0]) < 0.01) && !(Math.abs(q[1] - r[1]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01); });
    const last = [a, ...bends, b];
    last.slice(1).forEach((q, i) => used.push([last[i], q, Math.abs(last[i][1] - q[1]) < 0.01 ? 1 : 0]));
    return bends;
  });
}

module.exports = { route, boxOf, inside, within, empty, CLEAR };
