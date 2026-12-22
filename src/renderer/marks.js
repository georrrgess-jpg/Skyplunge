// The shapes of Bob's marks on the screen, and where their labels go. Only
// numbers go in and come out, so that all of it can be tested without a window.

const f = (v) => Math.round(v * 10) / 10;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------------------------------------------------------------- pen lines ---
const DEG = Math.PI / 180;

const turnAt = (a, b, c) => {
  const d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
};

const upright = (a, b) => Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) < dist(a, b) * 0.1;

/**
 * Which points are meant as corners: very sharp turns, square ones, and sharp
 * turns next to each other as in a triangle. The top of a wave has soft
 * neighbours and stays round.
 */
function corners(at, count, closed) {
  const turns = Array.from({ length: count }, (_, i) => (!closed && (i === 0 || i === count - 1) ? 0 : turnAt(at(i - 1), at(i), at(i + 1)) / DEG));
  const near = (i) => (closed ? turns[(i + count - 1) % (count - 1)] : turns[i]) || 0;
  return turns.map((t, i) => {
    if (!closed && (i === 0 || i === count - 1)) return true;
    if (t > 112 || (t > 62 && count === 3)) return true;
    return (t > 72 && Math.max(near(i - 1), near(i + 1)) > 72) || (t > 80 && t < 100 && upright(at(i - 1), at(i)) && upright(at(i), at(i + 1)));
  });
}

/** A curve through all points that never swings past them, but keeps meant corners. Returns points close together. */
export function curve(points, step = 4) {
  const pts = points.filter((p, i) => !i || dist(p, points[i - 1]) > 0.5);
  if (pts.length < 2) return { line: pts, closed: false };
  let long = 0;
  for (let i = 1; i < pts.length; i++) long += dist(pts[i - 1], pts[i]);
  // A loop that nearly meets its start was meant to be closed.
  const closed = pts.length > 3 && dist(pts[0], pts.at(-1)) < Math.max(8, long * 0.05);
  if (closed) dist(pts[0], pts.at(-1)) < 14 ? (pts[pts.length - 1] = pts[0]) : pts.push(pts[0]);
  const n = pts.length - 1, at = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n)]);
  const corner = corners(at, pts.length, closed);
  const line = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 0; i < n; i++) {
    const [b, c] = [pts[i], pts[i + 1]], len = dist(b, c);
    // Beside a corner the curve runs straight at it.
    const a = corner[i] ? { x: 2 * b.x - c.x, y: 2 * b.y - c.y } : at(i - 1), e = corner[i + 1] ? { x: 2 * c.x - b.x, y: 2 * c.y - b.y } : at(i + 2);
    const [d1, d2, d3] = [dist(a, b), len, dist(c, e)].map((d) => Math.sqrt(Math.max(d, 0.01)));
    // Centripetal: long and short pieces next to each other make no loops.
    const tan = (p, q, r, u, v) => ['x', 'y'].map((k) => v * ((q[k] - p[k]) / u - (r[k] - p[k]) / (u + v) + (r[k] - q[k]) / v));
    const m1 = tan(a, b, c, d1, d2), m2 = ['x', 'y'].map((k) => d2 * ((c[k] - b[k]) / d2 - (e[k] - b[k]) / (d2 + d3) + (e[k] - c[k]) / d3));
    const many = Math.max(1, Math.round(len / step));
    for (let s = 1; s <= many; s++) {
      const t = s / many, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
      line.push({ x: h[0] * b.x + h[1] * m1[0] + h[2] * c.x + h[3] * m2[0], y: h[0] * b.y + h[1] * m1[1] + h[2] * c.y + h[3] * m2[1] });
    }
  }
  return { line, closed };
}

export const path = (line, closed = false) => `M${line.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}${closed ? 'Z' : ''}`;
export const lengthOf = (line) => line.reduce((sum, p, i) => (i ? sum + dist(line[i - 1], p) : 0), 0);

/** How wide the ink is along a line: it swells after the start and thins out at the end, as from a brush pen. */
export const PEN = (t, long) => {
  const ease = (v) => 1 - (1 - clamp(v, 0, 1)) ** 2, end = Math.min(0.5, 46 / Math.max(long, 1));
  return 0.5 + 0.5 * ease(t / end) * (0.35 + 0.65 * ease((1 - t) / end)) + 0.12 * Math.sin(t * Math.PI * 2.4 + 0.6);
};
/** An arrow grows towards its head. */
export const ARROW = (t) => 0.42 + 0.62 * t ** 0.8;

/** The outline of a line of changing width, to be filled. @param long how long the whole line is, if this is only its beginning */
export function ribbon(line, width, shape = PEN, long = lengthOf(line)) {
  if (line.length < 2) {
    const p = line[0] || { x: 0, y: 0 }, r = width / 2;
    return `M${f(p.x - r)} ${f(p.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  }
  const left = [], right = [], angle = (i) => Math.atan2(line[i + 1].y - line[i].y, line[i + 1].x - line[i].x);
  let gone = 0, last = angle(0);
  const put = (p, a, r) => {
    left.push([p.x + Math.sin(a) * r, p.y - Math.cos(a) * r]);
    right.push([p.x - Math.sin(a) * r, p.y + Math.cos(a) * r]);
  };
  line.forEach((p, i) => {
    if (i) gone += dist(line[i - 1], p);
    const r = (width / 2) * shape(gone / long, long), next = i < line.length - 1 ? angle(i) : last;
    const turn = Math.atan2(Math.sin(next - last), Math.cos(next - last)), fan = Math.max(1, Math.ceil(Math.abs(turn) / 0.35));
    if (fan < 2) put(p, last + turn / 2, r);
    else for (let k = 0; k <= fan; k++) put(p, last + (turn * k) / fan, r); // round the outside of a corner
    last = next;
  });
  const cap = (p, a, r) => Array.from({ length: 5 }, (_, k) => [p.x + Math.sin(a + (Math.PI * (k + 1)) / 6) * r, p.y - Math.cos(a + (Math.PI * (k + 1)) / 6) * r]);
  const end = cap(line.at(-1), last, (width / 2) * shape(gone / long, long)), start = cap(line[0], angle(0) + Math.PI, (width / 2) * shape(0, long));
  return `M${[...left, ...end, ...right.reverse(), ...start].map((q) => `${f(q[0])} ${f(q[1])}`).join('L')}Z`;
}

/** A slightly loose loop reads as drawn by hand rather than stamped. */
export function loop(cx, cy, rx, ry) {
  const long = Math.PI * (rx + ry), many = clamp(Math.round(long / 5), 30, 160);
  return Array.from({ length: many + 1 }, (_, i) => {
    const t = i / many, a = -2.25 + t * Math.PI * 2.14, wob = 1 + 0.022 * Math.sin(a * 2.3) + t * 0.05;
    return { x: cx + Math.cos(a) * rx * wob, y: cy + Math.sin(a) * ry * wob };
  });
}

/** Round corners of the kind that look the same on a small button and a large window. */
export function boxPath({ x, y, w, h }) {
  const c = Math.min(14, w / 2.6, h / 2.6), k = c * 0.35; // the corners swell softly rather than being quarter circles
  const [r, b] = [x + w, y + h];
  return `M${f(x + c)} ${f(y)}H${f(r - c)}C${f(r - k)} ${f(y)} ${f(r)} ${f(y + k)} ${f(r)} ${f(y + c)}V${f(b - c)}C${f(r)} ${f(b - k)} ${f(r - k)} ${f(b)} ${f(r - c)} ${f(b)}H${f(x + c)}C${f(x + k)} ${f(b)} ${f(x)} ${f(b - k)} ${f(x)} ${f(b - c)}V${f(y + c)}C${f(x)} ${f(y + k)} ${f(x + k)} ${f(y)} ${f(x + c)} ${f(y)}Z`;
}

/** The body and head of an arrow. It bends like a throw and stops just short of the thing it points at. */
export function arrow(from, to, width) {
  const long = dist(from, to) || 1, dx = (to.x - from.x) / long, dy = (to.y - from.y) / long;
  const short = Math.min(5, long / 8), tip = { x: to.x - dx * short, y: to.y - dy * short };
  // Bulge upwards; an upright arrow bulges away from the reading direction.
  const side = Math.abs(dx) < 0.15 ? -1 : dx > 0 ? -1 : 1, bend = Math.min(64, long * 0.17) * side;
  const mid = { x: (from.x + tip.x) / 2 - dy * bend, y: (from.y + tip.y) / 2 + dx * bend };
  const head = clamp(width * 3.9, 12, Math.max(12, long * 0.42)), a = Math.atan2(tip.y - mid.y, tip.x - mid.x);
  const neck = { x: tip.x - Math.cos(a) * head * 0.7, y: tip.y - Math.sin(a) * head * 0.7 };
  const many = Math.max(6, Math.round(long / 6));
  const line = Array.from({ length: many + 1 }, (_, i) => {
    const t = i / many, u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * mid.x + t * t * neck.x, y: u * u * from.y + 2 * u * t * mid.y + t * t * neck.y };
  });
  const at = (along, across) => `${f(tip.x - Math.cos(a) * head * along - Math.sin(a) * head * across)} ${f(tip.y - Math.sin(a) * head * along + Math.cos(a) * head * across)}`;
  // Swept wings with a hollow back, all corners rounded by its own outline.
  return { line, tip, head: `M${at(0, 0)}L${at(1, 0.52)}Q${at(0.72, 0)} ${at(1, -0.52)}Z` };
}

/** A sweep of a highlighter, with slightly uneven ends. */
export function sweep({ x, y, w, h }) {
  const e = Math.min(5, h * 0.14), l = x - 6, r = x + w + 6, b = y + h;
  return `M${f(l + 3)} ${f(y + e)}Q${f(x + w * 0.45)} ${f(y - e * 0.8)} ${f(r)} ${f(y)}Q${f(r + 4)} ${f(y + h * 0.5)} ${f(r - 3)} ${f(b - e)}Q${f(x + w * 0.5)} ${f(b + e * 0.9)} ${f(l)} ${f(b)}Q${f(l - 3)} ${f(y + h * 0.5)} ${f(l + 3)} ${f(y + e)}Z`;
}

// ------------------------------------------------------------------- labels ---
const EDGE = 14, TOP = 14;
const SIDES = { below: [0, 1], above: [0, -1], right: [1, 0], left: [-1, 0] };
const over = (a, b, by = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + by) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + by);
const holds = (r, p, by) => p.x > r.x - by && p.x < r.x + r.w + by && p.y > r.y - by && p.y < r.y + r.h + by;
/** How far a rectangle is from another. */
const between = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

/** What must stay readable: small things whole, large ones only along their edge. */
const solid = (t, W, H) => (t.w > W * 0.4 && t.h > H * 0.3 ? [{ x: t.x, y: t.y, w: t.w, h: 6 }, { x: t.x, y: t.y + t.h - 6, w: t.w, h: 6 }, { x: t.x, y: t.y, w: 6, h: t.h }, { x: t.x + t.w - 6, y: t.y, w: 6, h: t.h }] : [t]);

/** Tells what it costs to cover a part of the screen, by the words and pictures there. @param map { w, h, cells } the screen in small squares, 0 calm to 255 full */
function reader(map, W, H) {
  if (!map?.cells?.length) return () => 0;
  const { w, h, cells } = map, row = w + 1, sum = new Float64Array(row * (h + 1)), size = (W / w) * (H / h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum[(y + 1) * row + x + 1] = cells[y * w + x] / 255 + sum[y * row + x + 1] + sum[(y + 1) * row + x] - sum[y * row + x];
  // The squares from a to b; a label may touch one that it covers by a third.
  const span = (a, b, whole, n) => {
    const from = clamp(Math.floor((a / whole) * n + 0.33), 0, n - 1);
    return [from, clamp(Math.ceil((b / whole) * n - 0.33), from + 1, n)];
  };
  return (r) => {
    const [x0, x1] = span(r.x, r.x + r.w, W, w), [y0, y1] = span(r.y, r.y + r.h, H, h);
    const ink = (sum[y1 * row + x1] - sum[y0 * row + x1] - sum[y1 * row + x0] + sum[y0 * row + x0]) * size;
    return Math.min(700, 13 * Math.sqrt(Math.max(0, ink))); // one short word about 400: rather another side (90) or a little further off (143)
  };
}

/**
 * Finds a place for every label: beside what it is about, on the screen, and on
 * top of neither another label nor anything that was marked.
 * @param labels [{ id, w, h, target: { x, y, w, h }, gap, sides: best first, was?: { x, y } }]
 * @param room { w, h, keep: rectangles to stay off, lines: points of drawn lines, busy: { w, h, cells } where the screen is full }
 * @returns Map of id to { x, y, side, far }
 */
export function placeLabels(labels, { w: W, h: H, keep = [], lines = [], busy = null }) {
  const read = reader(busy, W, H), out = new Map(), marked = labels.map((l) => solid(l.target, W, H));
  const spots = labels.map((l) => {
    const t = l.target, list = [], sides = l.sides || ['below', 'above', 'right', 'left'];
    const add = (side, x, y, cost) => {
      const s = { side, x: clamp(x, EDGE, W - l.w - EDGE), y: clamp(y, TOP, H - l.h - EDGE), w: l.w, h: l.h };
      s.cost = cost + Math.hypot(s.x - x, s.y - y) * 1.2 + read(s);
      list.push(s);
    };
    sides.forEach((side, rank) => {
      const [dx, dy] = SIDES[side];
      for (const away of [0, 0.55, 1.15, 1.8, 2.6, 3.5]) {
        for (const slide of [0, -0.5, 0.5, -1, 1]) {
          const gap = l.gap + away * (l.h + 8), cost = rank * 90 + away * 260 + Math.abs(slide) * 70;
          const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
          // Slid all the way, the label lines up with the side of the thing, or hangs off a point.
          if (dy) add(side, cx - l.w / 2 + slide * (t.w > 40 ? (t.w - l.w) / 2 : l.w * 0.3), dy > 0 ? t.y + t.h + gap : t.y - gap - l.h, cost);
          else add(side, dx > 0 ? t.x + t.w + gap : t.x - gap - l.w, cy - l.h / 2 + slide * (l.h * 0.9), cost);
        }
      }
    });
    // A thing that fills the screen has its label inside.
    if (t.w > W * 0.4 && t.h > H * 0.3) for (const x of [t.x + 18, t.x + t.w - l.w - 18]) add('inside', x, t.y + 18, 200);
    return list;
  });
  let loose = null; // those that may move freely
  const rate = (i, s) => {
    const l = labels[i];
    let bad = s.cost;
    if (l.was && !loose?.has(i)) bad += Math.min(500, Math.hypot(s.x - l.was.x, s.y - l.was.y) * 3); // what stands should rather stay
    for (const r of keep) bad += over(s, r, 6) && 2500 + over(s, r, 6) * 0.8;
    labels.forEach((o, j) => {
      for (const r of marked[j]) {
        const hit = over(s, r, j === i ? 0 : 3);
        if (hit) bad += (j === i ? 6000 : 1500) + hit * 0.6;
      }
      const p = j !== i && out.get(o.id);
      if (p) {
        const hit = over(s, { ...p, w: o.w, h: o.h }, 8);
        if (hit) bad += 3000 + hit;
      }
    });
    for (const p of lines) if (holds(s, p, 5)) bad += 160;
    return bad;
  };
  // Everyone looks for a place, then looks again now that the others have theirs.
  const settle = (first) => {
    out.clear();
    loose = first;
    first?.forEach((s, i) => ((s.cost += read(s) * 0.2), spots[i].push(s), out.set(labels[i].id, s))); // a column in order is worth covering a little
    for (let round = 0; round < 4; round++) {
      let moved = false;
      labels.forEach((l, i) => {
        let best = null;
        for (const s of spots[i]) {
          if (best && s.cost >= best.bad) continue;
          const bad = rate(i, s);
          if (!best || bad < best.bad - 0.01) best = { ...s, bad };
        }
        const was = out.get(l.id);
        if (!was || was.x !== best.x || was.y !== best.y) moved = true;
        out.set(l.id, best);
      });
      if (!moved) break;
    }
    return { all: labels.map((l) => out.get(l.id)), bad: labels.reduce((sum, l, i) => sum + rate(i, out.get(l.id)), 0) };
  };
  let best = settle();
  for (const first of columns(labels, W, H)) {
    const other = settle(first);
    if (other.bad < best.bad + first.size * 250) best = other; // order is worth a little movement
  }
  return new Map(labels.map((l, i) => {
    const { x, y, side } = best.all[i], t = l.target;
    // Too far off to see at once what it belongs to?
    const apart = between({ x, y, w: l.w, h: l.h }, t) > l.gap + 20 || (side === 'left' || side === 'right' ? Math.abs(y + l.h / 2 - t.y - t.h / 2) > l.h * 0.55 + t.h / 4 : t.x + t.w / 2 < x || t.x + t.w / 2 > x + l.w);
    return [l.id, { x, y, side, apart: side !== 'inside' && apart }];
  }));
}

/** Things below each other, as in a menu, get their labels in one column beside them. */
function columns(labels, W, H) {
  const list = labels.map((l, i) => ({ l, i, t: l.target })).sort((a, b) => a.t.y - b.t.y), out = [];
  const groups = [];
  for (const v of list) {
    const g = groups.find((g) => Math.abs(g[0].t.x - v.t.x) < 24 && v.t.y > g.at(-1).t.y + 4 && v.t.y - g.at(-1).t.y - g.at(-1).t.h < 60);
    if (g) g.push(v);
    else groups.push([v]);
  }
  for (const g of groups.filter((x) => x.length > 2)) {
    for (const side of ['right', 'left']) {
      const edge = side === 'right' ? Math.max(...g.map((v) => v.t.x + v.t.w)) : Math.min(...g.map((v) => v.t.x));
      const xOf = (l) => (side === 'right' ? edge + l.gap + 6 : edge - l.gap - 6 - l.w);
      if (g.some(({ l }) => xOf(l) < EDGE || xOf(l) + l.w > W - EDGE)) continue;
      // Each wants to be level with its thing; those that would touch are spread around their common middle.
      const blocks = [];
      for (const v of g) {
        let b = { all: [v], h: v.l.h + 9, mid: v.t.y + v.t.h / 2 };
        while (blocks.length && blocks.at(-1).mid + blocks.at(-1).h / 2 > b.mid - b.h / 2) {
          const a = blocks.pop(), n = a.all.length + b.all.length;
          b = { all: [...a.all, ...b.all], h: a.h + b.h, mid: (a.mid * a.all.length + b.mid * b.all.length) / n };
        }
        b.mid = clamp(b.mid, TOP + b.h / 2, H - EDGE - b.h / 2);
        blocks.push(b);
      }
      const first = new Map();
      for (const b of blocks) {
        let y = b.mid - b.h / 2 + 4.5;
        for (const { l, i } of b.all) {
          first.set(i, { side, x: xOf(l), y, w: l.w, h: l.h, cost: -150 });
          y += l.h + 9;
        }
      }
      out.push(first);
    }
  }
  return out;
}

/** The tail of a bubble, from the edge that faces the point, or '' if the point lies underneath. In the bubble's own coordinates. */
export function tail({ w, h }, p, size) {
  const outX = Math.max(-p.x, p.x - w), outY = Math.max(-p.y, p.y - h);
  if (Math.max(outX, outY) < 6) return '';
  const up = outY >= outX * 0.8 || (p.x > size && p.x < w - size), half = Math.min(size * 0.5, (up ? w : h) * 0.24), round = Math.min(size * 1.15, 34, h / 2);
  if (up) {
    const down = p.y > h, base = down ? h - 5 : 5, root = clamp(p.x, half + round * 0.8, w - half - round * 0.8), span = p.y - base;
    return `M${f(root - half)} ${f(base)}Q${f(root - half * 0.2)} ${f(base + span * 0.55)} ${f(p.x)} ${f(p.y)}Q${f(root + half * 0.75)} ${f(base + span * 0.45)} ${f(root + half)} ${f(base)}Z`;
  }
  const base = p.x > w ? w - 5 : 5, root = clamp(p.y, half + round * 0.5, h - half - round * 0.5), span = p.x - base;
  return `M${f(base)} ${f(root - half)}Q${f(base + span * 0.55)} ${f(root - half * 0.2)} ${f(p.x)} ${f(p.y)}Q${f(base + span * 0.45)} ${f(root + half * 0.75)} ${f(base)} ${f(root + half)}Z`;
}
