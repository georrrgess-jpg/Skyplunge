// How the pictures of a reference board lie: columns like bricks, the first picture large over two of them, and every
// column ends on the same line, so that nothing is cut off below and nothing has to be scrolled. Pictures keep their shape
// but for a little at the edges. Only arithmetic; refs.js draws it on the screen and on the saved board.
const LOOSE = [0.74, 1.36]; // how much lower or higher than its own shape a picture may be shown
const between = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Width by height, within what still looks like a picture among others. */
const shape = (x) => between(x.w > 0 && x.h > 0 ? x.w / x.h : 1.4, 0.62, 2.1);

/** All in columns of this number, or null when it cannot be. */
function lay(items, { w, h, gap, foot, cols, lead }) {
  const col = (w - gap * (cols - 1)) / cols, high = Array(cols).fill(0), rows = Array.from({ length: cols }, () => []), out = [];
  const wide = lead && cols > 2 ? 2 : 1;
  items.forEach((x, i) => {
    if (i === 0 && wide === 2) {
      const W = col * 2 + gap, own = between(W / shape(x), h * 0.36, h * (items.length < cols + 1 ? 1 : 0.62) - foot);
      out.push({ i, x: 0, y: 0, w: W, h: own });
      high[0] = high[1] = own + foot + gap;
      return;
    }
    const c = high.indexOf(Math.min(...high)), own = col / shape(x);
    rows[c].push({ i, own });
    high[c] += own + foot + gap;
  });
  let off = 0;
  const top = wide === 2 ? out[0].h + foot + gap : 0;
  for (let c = 0; c < cols; c++) {
    const start = c < wide && wide === 2 ? top : 0, n = rows[c].length, room = h - start - n * foot - (n - 1) * gap, need = rows[c].reduce((s, r) => s + r.own, 0);
    if (!n) return null;
    const k = room / need;
    if (!(k > 0)) return null;
    off += Math.log(k) ** 2 * n + (k < LOOSE[0] || k > LOOSE[1] ? 1.5 + Math.abs(Math.log(k)) * 3 : 0);
    let y = start;
    for (const r of rows[c]) {
      out.push({ i: r.i, x: c * (col + gap), y, w: col, h: r.own * k });
      y += r.own * k + foot + gap;
    }
  }
  if (wide === 2) off += Math.log(out[0].h / (out[0].w / shape(items[0]))) ** 2 * 2;
  return { places: out.sort((a, b) => a.i - b.i), off: off / items.length, col };
}

/**
 * @param items [{ w, h }] in their order  @param o { w, h: the room, gap, foot: the line of words under each, unit: how large things are to be, 1 as usual, all: every one of them must be there,
 *   like: { n, cols } as it hangs now, which stays as long as it does: a wall that is hung anew for every picture that is moved gives nobody a hold }
 * @returns { places: [{ i, x, y, w, h }] with h without the words, n: how many there was room for, cols, off: how far from their own shapes they are }
 */
export function wall(items, { w, h, gap = 10, foot = 22, unit = 1, all = false, most = 13, like = null } = {}) {
  let best = null;
  const top = Math.min(items.length, most);
  if (!top) return { places: [], n: 0, cols: 0, off: 0 };
  for (let cols = 1; cols <= 6; cols++) {
    const col = (w - gap * (cols - 1)) / cols;
    if (cols > 1 && col < 118 * unit) break;
    for (let n = all ? top : Math.min(top, 3); n <= top; n++) {
      if (n < cols) continue;
      const got = lay(items.slice(0, n), { w, h, gap, foot, cols, lead: n > 3 });
      if (!got) continue;
      const least = Math.min(...got.places.map((p) => p.h));
      // Many are better than few, but not when they come out as stamps.
      const cost = got.off * 6 + Math.max(0, 262 * unit - col) / 55 + Math.max(0, col - 340 * unit) / 70 + (all ? 0 : (top - n) * 0.12) + Math.max(0, 84 * unit - least) / 14 - (like && like.cols === cols ? 2 - Math.min(2, Math.abs(like.n - n) * 0.8) : 0);
      if (!best || cost < best.cost) best = { ...got, n, cols, cost };
    }
  }
  if (!best) return wall(items.slice(0, 1), { w, h, gap, foot, unit: 0.01, all, most });
  for (const p of best.places) for (const k of ['x', 'y', 'w', 'h']) p[k] = Math.round(p[k] * 2) / 2;
  return { places: best.places, n: best.n, cols: best.cols, off: best.off };
}

/** Empty places while it is being looked for, in shapes as pictures have them. */
export const BLANKS = [1.5, 0.8, 1.4, 0.75, 1.3, 1, 1.5, 0.8, 1.35, 0.9, 1.45].map((r) => ({ w: r * 100, h: 100 }));

/** The one that the arrow leads to from place i. */
export function next(places, i, [dx, dy]) {
  const a = places[i], mid = (p) => [p.x + p.w / 2, p.y + p.h / 2], [ax, ay] = mid(a);
  let best = null;
  for (const p of places) {
    if (p === a) continue;
    const [x, y] = mid(p), along = dx ? (dx > 0 ? p.x - (a.x + a.w) : a.x - (p.x + p.w)) : dy > 0 ? p.y - (a.y + a.h) : a.y - (p.y + p.h);
    if (along < -1) continue;
    const across = dx ? Math.max(0, p.y - ay, ay - (p.y + p.h)) : Math.max(0, p.x - ax, ax - (p.x + p.w)), n = along + across * 3 + Math.hypot(x - ax, y - ay) * 0.05;
    if (!best || n < best.n) best = { n, i: p.i };
  }
  return best ? best.i : i;
}
