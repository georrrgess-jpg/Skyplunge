// Where cards may stand: an invisible grid from every edge, lines to snap to, and room without overlaps.
// Only numbers go in and out, so all of it can be tried without a window. A box is { x, y, width, height }.
export const GAP = 12, EDGE = 16, CELL = 12, NEAR = 9;
export const COLUMN = 276; // the width of a card, so that a column and its gap are a whole number of cells

/** As wide as a whole number of columns with the gaps between them, so that a table ends where the cards above and below it end. */
export const whole = (width, most = 3) => {
  const n = Math.max(1, Math.min(most, Math.ceil((width + GAP - 2) / (COLUMN + GAP))));
  return n * COLUMN + (n - 1) * GAP;
};

export const meet = (a, b, gap = 0) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
const inside = (b, room) => b.x >= 4 && b.y >= 4 && b.x + b.width <= room.width - 4 && b.y + b.height <= room.height - 4;
const kept = (v, size, long) => Math.max(4, Math.min(long - Math.min(size, long) - 4, v));

/** One direction of a box that is being moved: to the closest line within reach. */
function line(at, size, lines, near) {
  let best = null;
  for (const l of lines) for (const off of [0, size]) {
    const d = Math.abs(at + off - l.at);
    if (d < near && (!best || d < best.d)) best = { d, at: l.at - off, l };
  }
  return best;
}
/** What the edges of the others and of the screen offer: their own lines, and those a gap away from them. */
const lines = (axis, others, room) => {
  const [p, s] = axis === 'x' ? ['x', 'width'] : ['y', 'height'];
  return [{ at: EDGE }, { at: room[s] - EDGE }, ...others.flatMap((o) => [{ at: o[p], o }, { at: o[p] + o[s], o }, { at: o[p] + o[s] + GAP, o, gap: true }, { at: o[p] - GAP, o, gap: true }])];
};

/**
 * A box on its way: it lines up with the screen and with the others.
 * @returns { x, y, guides: [{ axis, at, from, to }] } the guides are lines to be shown while it lines up
 */
export function snapped(box, others, room, near = NEAR) {
  const out = { x: box.x, y: box.y, guides: [] };
  for (const axis of ['x', 'y']) {
    const size = axis === 'x' ? box.width : box.height, hit = line(box[axis], size, lines(axis, others, room), near);
    if (hit) (out[axis] = hit.at), (out[`on${axis}`] = hit.l);
  }
  for (const axis of ['x', 'y']) {
    const l = out[`on${axis}`], [p, s] = axis === 'x' ? ['y', 'height'] : ['x', 'width'];
    if (!l?.o || l.gap) continue; // a gap shows by itself
    out.guides.push({ axis, at: l.at, from: Math.min(out[p], l.o[p]), to: Math.max(out[p] + box[s], l.o[p] + l.o[s]) });
  }
  return out;
}

/** Onto the grid, which is counted from the edge that is closer: a card on the right keeps its distance to the right. */
export function onGrid(box, room) {
  const one = (at, size, long) => {
    const far = at + size / 2 > long / 2, from = far ? long - EDGE - at - size : at - EDGE, to = EDGE + Math.round(from / CELL) * CELL;
    return far ? long - to - size : to;
  };
  return { ...box, x: kept(one(box.x, box.width, room.width), box.width, room.width), y: kept(one(box.y, box.height, room.height), box.height, room.height) };
}

/** The free place closest to where a box is wanted, or null when there is none. */
export function clear(box, others, room) {
  const free = (b) => inside(b, room) && !others.some((o) => meet(b, o, GAP - 1));
  if (inside(box, room) && !others.some((o) => meet(box, o))) return box;
  const xs = new Set([box.x, EDGE, room.width - EDGE - box.width]), ys = new Set([box.y, EDGE, room.height - EDGE - box.height]);
  for (const o of others) {
    for (const x of [o.x - GAP - box.width, o.x + o.width + GAP, o.x, o.x + o.width - box.width]) xs.add(x);
    for (const y of [o.y - GAP - box.height, o.y + o.height + GAP, o.y, o.y + o.height - box.height]) ys.add(y);
  }
  let best = null, least = Infinity;
  for (const x of xs) for (const y of ys) {
    const d = Math.hypot(x - box.x, y - box.y);
    if (d < least && free({ ...box, x, y })) (best = { ...box, x, y }), (least = d);
  }
  return best;
}

/**
 * All of them in tidy columns from the right edge, each as wide as its widest, in the order they come.
 * @param blocks what nothing may lie on, such as Bob's bar  @returns [{ x, y }] for every box, null where no room is left
 */
export function columns(sizes, blocks, room, side = 'right') {
  // Where the screen is too small for all of them in this order, the tallest first may still fit.
  const missing = (l) => l.filter((x) => !x).length, asked = inColumns(sizes, sizes.map((_, i) => i), blocks, room, side);
  if (!missing(asked)) return asked;
  const tall = inColumns(sizes, sizes.map((_, i) => i).sort((a, b) => sizes[b].height - sizes[a].height), blocks, room, side);
  const out = missing(tall) < missing(asked) ? tall : asked, stands = () => out.flatMap((at, i) => (at ? [{ ...at, ...sizes[i] }] : []));
  // What is still left takes any hole that is big enough.
  sizes.forEach((s, i) => {
    if (out[i]) return;
    const at = clear({ x: side === 'right' ? room.width - EDGE - s.width : EDGE, y: EDGE, ...s }, [...blocks, ...stands()], room);
    if (at) out[i] = { x: at.x, y: at.y };
  });
  return out;
}

function inColumns(sizes, order, blocks, room, side) {
  const out = sizes.map(() => null), done = [];
  let rest = order.map((i) => ({ ...sizes[i], i }));
  for (let edge = EDGE; rest.length && edge < room.width - 40;) {
    let y = EDGE, wide = 0;
    const later = [];
    for (const s of rest) {
      const x = side === 'right' ? room.width - edge - s.width : edge, at = () => ({ x, y, width: s.width, height: s.height });
      // A wide one waits until the column has none of the usual width left.
      const fits = () => inside(at(), room) && !(wide && s.width > wide + 40);
      for (const b of blocks) if (meet(at(), b, GAP - 1)) y = Math.max(y, b.y + b.height + GAP);
      if (!fits() || done.some((d) => meet(at(), d, GAP - 1))) {
        later.push(s);
        continue;
      }
      out[s.i] = { x, y };
      done.push(at());
      wide = Math.max(wide, s.width);
      y += s.height + GAP;
    }
    if (!wide && later.length === rest.length) edge += CELL * 4;
    else edge += wide + GAP;
    rest = later;
  }
  return out;
}

/** The size of a card that is pulled at its corner. @param now { width, height } on the screen before, by how much it was pulled */
export const SCALE = [0.7, 2.6];
export function pulled(from, dx, dy, { flows, wide = [220, 720], high = [110, 900], lines: at = [] }) {
  if (!flows) {
    const s = Math.max(SCALE[0], Math.min(SCALE[1], from.scale * Math.max((from.width + dx) / from.width, (from.height + dy) / from.height)));
    return { scale: Math.abs(s - 1) < 0.045 ? 1 : Math.round(s * 100) / 100 };
  }
  const near = at.map((l) => l / from.scale).find((l) => Math.abs((from.width + dx) / from.scale - l) < NEAR);
  return { width: Math.round(near ?? Math.max(wide[0], Math.min(wide[1], (from.width + dx) / from.scale))), height: Math.round(Math.max(high[0], Math.min(high[1], (from.height + dy) / from.scale))) };
}
