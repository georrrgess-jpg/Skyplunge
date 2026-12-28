// How the photos hang: the best one large, the others round it, and no photo cut as long as its shape allows it.
// Only numbers go in and out, so that it can be tested without a window.
const GAP = 6, MOST_WIDE = 2.3, MOST_TALL = 0.56;
const shape = (p) => Math.min(MOST_WIDE, Math.max(MOST_TALL, p.w > 0 && p.h > 0 ? p.w / p.h : 1.33));
const sum = (l) => l.reduce((a, b) => a + b, 0);

/** Splits shapes into rows that are all as wide as the wall and as near as can be to one height. @returns [[from, to, height]] */
export function rowsOf(shapes, width, aim, most = aim * 1.7) {
  const best = [{ cost: 0, from: 0 }], high = (a, b) => (width - GAP * (b - a - 1)) / sum(shapes.slice(a, b));
  for (let end = 1; end <= shapes.length; end++) {
    best[end] = { cost: Infinity, from: 0 };
    for (let from = Math.max(0, end - 9); from < end; from++) {
      const h = high(from, end), cost = best[from].cost + (Math.log(h / aim) ** 2) * (h > most ? 12 : 1);
      if (cost < best[end].cost) best[end] = { cost, from };
    }
  }
  const out = [];
  for (let end = shapes.length; end > 0; end = best[end].from) out.unshift([best[end].from, end, Math.min(most, high(best[end].from, end))]);
  return out;
}
/** Every way to put n things into one to three rows, in their order. */
function parts(n) {
  const out = [[n]];
  for (let a = 1; a < n; a++) {
    out.push([a, n - a]);
    for (let b = 1; b < n - a; b++) out.push([a, b, n - a - b]);
  }
  return out;
}

/** The first photo large and some beside it in rows that end exactly where it ends.
 *  With h = w * k + g for the rows beside it, and h = its width / shape, there is one width for which both fit. */
function front(shapes, width, high) {
  let best = null;
  const a = shapes[0];
  for (let n = 2; n <= Math.min(6, shapes.length - 1); n++) for (const split of parts(n)) {
    let at = 1;
    const rows = split.map((c) => shapes.slice(at, (at += c))), k = sum(rows.map((r) => 1 / sum(r)));
    // Gaps inside a row take from its width, so its height is (w - gaps) / shapes.
    const lost = sum(rows.map((r) => (GAP * (r.length - 1)) / sum(r))), gaps = GAP * (rows.length - 1);
    const own = (a * ((width - GAP) * k - lost + gaps)) / (1 + a * k), side = width - GAP - own, h = own / a;
    if (own < width * 0.36 || side < width * 0.2) continue;
    const heights = rows.map((r) => (side - GAP * (r.length - 1)) / sum(r)), small = Math.min(...heights.map((x, i) => Math.min(x, ...rows[i].map((s) => s * x))));
    const cost = Math.abs(Math.log(h / high)) * 2 + Math.abs(own / width - 0.6) * 1.6 + (small < 96 ? 2 : 0) + (own * h < Math.max(...heights.map((x, i) => x * x * Math.max(...rows[i]))) ? 3 : 0) + Math.abs(Math.log(Math.max(...heights) / Math.min(...heights))) * 0.4 + (left(shapes.length - 1 - n) ? 0.35 : 0);
    if (!best || cost < best.cost) best = { cost, own, side, h, rows, heights, n };
  }
  return best;
}
const left = (n) => n === 1; // one alone at the end would be as large as the first

/**
 * @param photos [{ w, h }], the best first  @param width of the wall  @param more { high: how high the large one should be }
 * @returns { boxes: [{ x, y, w, h }], height }
 */
export function hang(photos, width, { high = 420, first = 12 } = {}) {
  const shapes = photos.map(shape), boxes = [], narrow = width < 620;
  let y = 0;
  const lay = (list, aim, most) => {
    for (const [a, b, h] of rowsOf(list, width, aim, most)) {
      let x = 0;
      for (const s of list.slice(a, b)) boxes.push({ x, y, w: s * h, h }), (x += s * h + GAP);
      y += h + GAP;
    }
  };
  const aim = narrow ? Math.max(104, width / 3.1) : Math.min(230, Math.max(150, width / 5)), head = shapes.slice(0, first);
  if (!head.length) return { boxes, height: 0 };
  if (head.length < 4) lay(head, Math.min(high, narrow ? width * 0.9 : high), narrow ? width * 1.15 : high);
  else if (narrow) {
    const h = Math.min(width / head[0], width * 1.1);
    boxes.push({ x: 0, y, w: width, h });
    y += h + GAP;
    lay(head.slice(1), aim);
  } else {
    const f = front(head, width, high);
    boxes.push({ x: 0, y, w: f.own, h: f.h });
    let top = y;
    f.rows.forEach((r, i) => {
      let x = f.own + GAP;
      for (const s of r) boxes.push({ x, y: top, w: s * f.heights[i], h: f.heights[i] }), (x += s * f.heights[i] + GAP);
      top += f.heights[i] + GAP;
    });
    y += f.h + GAP;
    // Below it nothing is larger than the best one, however wide it is.
    const least = Math.sqrt((f.own * f.h) / Math.max(1, ...head.slice(f.n + 1)));
    if (head.length > f.n + 1) lay(head.slice(f.n + 1), Math.min(aim, least * 0.8), Math.min(aim * 1.7, least));
  }
  // What was asked for later hangs below, so that nothing jumps that hangs already.
  for (let at = first; at < shapes.length; at += first) lay(shapes.slice(at, at + first), aim);
  return { boxes, height: Math.max(0, y - GAP) };
}
/** The photo that lies in a direction of another one: for the arrow keys. */
export function beside(boxes, at, key) {
  if (key === 'ArrowRight') return Math.min(boxes.length - 1, at + 1);
  if (key === 'ArrowLeft') return Math.max(0, at - 1);
  if (key === 'Home') return 0;
  if (key === 'End') return boxes.length - 1;
  const down = key === 'ArrowDown', b = boxes[at], mid = b.x + b.w / 2;
  let best = at, near = Infinity;
  boxes.forEach((o, i) => {
    const gap = down ? o.y - (b.y + b.h) : b.y - (o.y + o.h);
    if (i === at || gap < -1) return;
    const off = mid < o.x ? o.x - mid : mid > o.x + o.w ? mid - o.x - o.w : 0, far = gap * 4 + off;
    if (far < near) (near = far), (best = i);
  });
  return best;
}
