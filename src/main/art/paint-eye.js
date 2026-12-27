'use strict';
// What Bob makes of the pixels of a paint program: where the sheet of paper is, how far a fill would run, how broad a
// line came out, whether every line landed, and whether all of it lies a little off. Pure arithmetic on
// { width, height, data }, four bytes for each dot, red first.

const PAPER = 251; // a sheet is white; what lies around it is a shade darker, or much darker
const blank = (d, i) => d[i] >= PAPER && d[i + 1] >= PAPER && d[i + 2] >= PAPER;
const off = (d, i, [r, g, b]) => Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b);

/**
 * The sheet of paper in a part of a picture: the largest white area with straight edges.
 * @returns { x, y, w, h, ink, cut } in dots; `ink` is the share that is no longer white, `cut` names the edges that go on out of view. Null when there is none
 */
function sheet({ width, height, data }, part = { x: 0, y: 0, w: width, h: height }, { small = 60 } = {}) {
  const x0 = Math.max(0, Math.round(part.x)), y0 = Math.max(0, Math.round(part.y)), x1 = Math.min(width, Math.round(part.x + part.w)), y1 = Math.min(height, Math.round(part.y + part.h));
  const often = new Map(), rows = [];
  for (let y = y0; y < y1; y++) {
    let from = -1, best = null;
    for (let x = x0; x <= x1; x++) {
      const white = x < x1 && blank(data, (y * width + x) * 4);
      if (white && from < 0) from = x;
      else if (!white && from >= 0) {
        if (!best || x - from > best[1] - best[0]) best = [from, x];
        from = -1;
      }
    }
    rows.push(best);
    if (!best || best[1] - best[0] < small) continue;
    const key = best.join(), one = often.get(key) || often.set(key, { l: best[0], r: best[1], n: 0, top: y, low: y }).get(key);
    one.n++;
    one.low = y;
  }
  const best = [...often.values()].sort((a, b) => b.n * (b.r - b.l) - a.n * (a.r - a.l))[0];
  if (!best || best.n < small * 0.6) return null;
  const same = (y) => { const r = rows[y - y0]; return r && Math.abs(r[0] - best.l) <= 1 && r[1] - best.r >= -1 && r[1] - best.r <= 12; }; // the little squares by which a sheet is pulled larger are white, too
  // From the middle of the longest stretch outwards, as another white area may have the same edges further down.
  let top = best.top, low = best.low, run = 0, most = 0;
  for (let y = best.top, at = y; y <= best.low + 1; y++) {
    if (y <= best.low && (same(y) || edged(data, width, y, best))) { run++; continue; }
    if (run > most) (most = run), (top = at), (low = y - 1);
    (run = 0), (at = y + 1);
  }
  const w = best.r - best.l, h = low - top + 1;
  if (h < small * 0.6) return null;
  let ink = 0, all = 0;
  // A single pencil line on an odd row or column used to fall between
  // samples. Emptiness decides whether resizing and clearing are safe.
  for (let y = top; y <= low; y++) for (let x = best.l; x < best.r; x++) { all++; if (!blank(data, (y * width + x) * 4)) ink++; }
  const cut = [best.l <= x0 && 'left', best.r >= x1 && 'right', top <= y0 && 'top', low >= y1 - 1 && 'bottom'].filter(Boolean);
  return { x: best.l, y: top, w, h, ink: ink / all, cut };
}
/**
 * Is there the same ground on every side of a white area? Around a sheet there is; a white spot in a drawing has the drawing around it.
 * @param s from sheet() above, in a picture that shows what lies around it as well
 */
function alone({ width, height, data }, s) {
  // Fourteen dots away, past the shadow of the sheet, or nearer where the picture ends before that.
  const l = Math.max(0, s.x - 14), r = Math.min(width - 1, s.x + s.w + 13), t = Math.max(0, s.y - 14), b = Math.min(height - 1, s.y + s.h + 13), at = (x, y) => (y * width + x) * 4, sides = [];
  const row = (y) => { const list = []; for (let x = s.x; x < s.x + s.w; x += 3) list.push(at(x, y)); sides.push(list); }, column = (x) => { const list = []; for (let y = s.y; y < s.y + s.h; y += 3) list.push(at(x, y)); sides.push(list); };
  if (l < s.x) column(l);
  if (r >= s.x + s.w) column(r);
  if (b >= s.y + s.h) row(b);
  if (!sides.length) return false; // white as far as can be seen
  // What is above is only looked at when there is nothing else to go by: right over the sheet may be the ribbon.
  if (sides.length === 1 && t < s.y) row(t);
  const ground = [0, 1, 2].map((c) => sides.flat().map((i) => data[i + c]).sort((p, q) => p - q)[sides.flat().length >> 1]);
  if (Math.min(...ground) >= PAPER) return false;
  return sides.every((list) => list.filter((i) => off(data, i, ground) < 60).length > list.length * 0.94);
}

/**
 * Where a sheet of a known size lies, whatever is drawn on it: it begins where the ground to the left of it and above it ends.
 * @param size { w, h } on the screen @returns as sheet(), or null when no ground can be seen beside it
 */
function framed({ width, height, data }, { w, h }) {
  const at = (x, y) => (y * width + x) * 4, rgb = (i) => [data[i], data[i + 1], data[i + 2]], often = new Map(), x0 = Math.min(2, width - 1);
  for (let y = 0; y < height; y++) { const key = rgb(at(x0, y)).map((v) => v >> 4).join(); often.set(key, (often.get(key) || []).concat(y)); }
  const rows = [...often.values()].sort((a, b) => b.length - a.length)[0], ground = rgb(at(x0, rows[rows.length >> 1]));
  const bare = (x, y) => off(data, at(x, y), ground) < 40;
  let first = 0;
  while (first < height && !bare(x0, first)) first++; // the last of the ribbon
  const share = (list, test) => list.filter(test).length / (list.length || 1);
  const down = Array.from({ length: Math.ceil((height - first) / 3) }, (_, i) => first + i * 3), across = Array.from({ length: Math.ceil(width / 3) }, (_, i) => i * 3);
  let x = 0, y = first;
  while (x < width && share(down, (v) => !bare(x, v)) < Math.min(0.5, (h / (height - first)) * 0.6)) x++;
  while (y < height && share(across, (u) => !bare(u, y)) < Math.min(0.5, (w / width) * 0.6)) y++;
  if (x === 0 || x >= width - 60 || y >= height - 40) return null;
  const box = { x, y, w: Math.min(w, width - x), h: Math.min(h, height - y) };
  let ink = 0, all = 0;
  for (let v = y; v < y + box.h; v++) for (let u = x; u < x + box.w; u++) { all++; if (!blank(data, at(u, v))) ink++; }
  return { ...box, ink: ink / all, cut: [w > box.w && 'right', h > box.h && 'bottom'].filter(Boolean) };
}

/** A row with a drawing on it still begins and ends with the edge of the sheet. */
function edged(data, width, y, { l, r }) {
  const at = (x) => blank(data, (y * width + x) * 4);
  return (l === 0 || !at(l - 1)) && (r >= width || !at(r)) && (at(l) || at(r - 1));
}

/**
 * How far a fill would run from a dot: over all that is joined to it and has the very same colour, as paint programs do it.
 * @returns { n, open, mask } `open` when it gets to the edge of the picture
 */
function flood({ width: w, height: h, data }, x, y, { near = 0, mask = new Uint8Array(w * h) } = {}) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return { n: 0, open: true, mask };
  const at = (y * w + x) * 4, rgb = [data[at], data[at + 1], data[at + 2]], list = [y * w + x];
  let n = 0, open = false;
  const same = (i) => !mask[i] && off(data, i * 4, rgb) <= near;
  if (!same(list[0])) return { n: 0, open, mask };
  mask[list[0]] = 1;
  while (list.length) {
    const i = list.pop(), u = i % w;
    n++;
    if (u === 0 || u === w - 1 || i < w || i >= w * (h - 1)) open = true;
    if (u > 0 && same(i - 1)) (mask[i - 1] = 1), list.push(i - 1);
    if (u < w - 1 && same(i + 1)) (mask[i + 1] = 1), list.push(i + 1);
    if (i >= w && same(i - w)) (mask[i - w] = 1), list.push(i - w);
    if (i < w * (h - 1) && same(i + w)) (mask[i + w] = 1), list.push(i + w);
  }
  return { n, open, mask };
}

/** What a dot of ink is like at a place: the middle of the five around it, so that one stray dot does not count. */
function colourAt({ width, height, data }, x, y) {
  const list = [];
  for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const a = Math.round(x) + u, b = Math.round(y) + v;
    if (a >= 0 && b >= 0 && a < width && b < height) list.push([...data.slice((b * width + a) * 4, (b * width + a) * 4 + 3)]);
  }
  return list.length ? [0, 1, 2].map((c) => list.map((p) => p[c]).sort((a, b) => a - b)[list.length >> 1]) : null;
}
const apart = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : Infinity);

/** Is this colour there, or right beside it? A thin line may lie a dot further than it was meant to. */
function near({ width, height, data }, { x, y }, rgb) {
  for (let v = Math.round(y) - 1; v <= Math.round(y) + 1; v++) for (let u = Math.round(x) - 1; u <= Math.round(x) + 1; u++) {
    if (u >= 0 && v >= 0 && u < width && v < height && off(data, (v * width + u) * 4, rgb) < 90) return true;
  }
  return false;
}

/** How broad a straight line on white paper is, across its middle. @returns dots, to a tenth, or 0 when there is none */
function breadth(px, a, b) {
  const { width: w, height: h, data } = px, len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, found = [];
  for (const f of [0.3, 0.4, 0.5, 0.6, 0.7]) {
    let sum = 0, most = 1;
    const cx = a.x + (b.x - a.x) * f, cy = a.y + (b.y - a.y) * f, darks = [];
    for (let k = -70; k <= 70; k += 0.5) {
      const x = Math.round(cx + nx * k), y = Math.round(cy + ny * k), i = (y * w + x) * 4;
      const dark = x < 0 || y < 0 || x >= w || y >= h ? 0 : 765 - data[i] - data[i + 1] - data[i + 2];
      darks.push(dark);
      most = Math.max(most, dark);
    }
    if (most < 60) { found.push(0); continue; }
    const mid = darks.length >> 1;
    for (const step of [1, -1]) for (let k = step > 0 ? mid : mid - 1, gap = 0; k >= 0 && k < darks.length && gap < 6; k += step) (sum += darks[k] / most / 2), (gap = darks[k] < most * 0.1 ? gap + 1 : 0);
    found.push(sum);
  }
  return Math.round(found.sort((x, y) => x - y)[2] * 10) / 10;
}

/** The sheet as Bob imagines it, line after line; half as fine as the screen when it is very large. What is really there is held against it. */
class Paper {
  /** @param box { w, h } in dots of the screen @param start its pixels when something is on it already */
  constructor({ w, h }, start = null, k = w * h > 1.3e6 ? 0.5 : 1) {
    this.k = k;
    this.width = Math.max(1, Math.round(w * k));
    this.height = Math.max(1, Math.round(h * k));
    this.data = new Uint8ClampedArray(this.width * this.height * 4).fill(255);
    if (start) this.take(start);
  }

  /** From now on it looks like this. */
  take(px) {
    const kx = px.width / this.width, ky = px.height / this.height;
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      const i = (Math.min(px.height - 1, Math.floor((y + 0.5) * ky)) * px.width + Math.min(px.width - 1, Math.floor((x + 0.5) * kx))) * 4, j = (y * this.width + x) * 4;
      for (let c = 0; c < 3; c++) this.data[j + c] = px.data[i + c];
    }
  }

  /** Keeps in mind which stroke or fill each dot is from: `by` is the number of what is being drawn. */
  owned() {
    this.owner = new Int32Array(this.width * this.height);
    this.by = 0;
    return this;
  }

  /** Fills from a place. @returns { n, open } as a share of the sheet */
  fill({ x, y }, rgb) {
    const { width: w, height: h } = this, { n, open, mask } = flood(this, Math.max(0, Math.min(w - 1, x * this.k)), Math.max(0, Math.min(h - 1, y * this.k)));
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      this.data.set(rgb, i * 4);
      if (this.owner) this.owner[i] = this.by;
    }
    return { n: n / (w * h), open };
  }

  /** @param points from the corner of the sheet, in dots of the screen */
  stroke(points, size, [r, g, b]) {
    const { width: w, height: h, data, k } = this, R = Math.max(0.6, (size * k) / 2);
    for (let q = 0; q < points.length; q++) {
      const a = points[Math.max(0, q - 1)], z = points[q], ax = a.x * k, ay = a.y * k, dx = z.x * k - ax, dy = z.y * k - ay, len = dx * dx + dy * dy;
      if (q === 0 && points.length > 1) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, ay + dy) - R)), y1 = Math.min(h - 1, Math.floor(Math.max(ay, ay + dy) + R)); y <= y1; y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(ax, ax + dx) - R)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, ax + dx) + R)); x <= x1; x++) {
          const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0, u = x - ax - dx * t, v = y - ay - dy * t;
          if (u * u + v * v > R * R) continue;
          const i = (y * w + x) * 4;
          (data[i] = r), (data[i + 1] = g), (data[i + 2] = b);
          if (this.owner) this.owner[y * w + x] = this.by;
        }
      }
    }
  }

  at({ x, y }) {
    const u = Math.max(0, Math.min(this.width - 1, Math.floor(x * this.k))), v = Math.max(0, Math.min(this.height - 1, Math.floor(y * this.k))), i = (v * this.width + u) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }

  /**
   * By how many dots of the screen what is there lies beside what should be, within a part of the sheet.
   * @returns { dx, dy, sure } `sure` when that place fits clearly better than the one it should have
   */
  shift(px, { x: fx = 0, y: fy = 0, w: fw = 1, h: fh = 1 } = {}, reach = 14) {
    const { width: w, height: h, data } = this, kx = px.width / w, ky = px.height / h, edges = [];
    const x0 = Math.max(2, Math.floor(fx * w)), x1 = Math.min(w - 3, Math.floor((fx + fw) * w)), y0 = Math.max(2, Math.floor(fy * h)), y1 = Math.min(h - 3, Math.floor((fy + fh) * h));
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
      const i = (y * w + x) * 4;
      if (off(data, i, [data[i + 8], data[i + 9], data[i + 10]]) > 110 || off(data, i, [data[i + w * 8], data[i + w * 8 + 1], data[i + w * 8 + 2]]) > 110) edges.push([x, y, i]);
    }
    if (edges.length < 60) return { dx: 0, dy: 0, sure: false, edges: edges.length };
    const some = edges.filter((_, i) => i % Math.ceil(edges.length / 1200) === 0);
    const cost = (dx, dy) => {
      let sum = 0;
      for (const [x, y, i] of some) {
        const u = Math.round((x + 0.5) * kx + dx - 0.5), v = Math.round((y + 0.5) * ky + dy - 0.5);
        sum += u < 0 || v < 0 || u >= px.width || v >= px.height ? 200 : Math.min(300, off(px.data, (v * px.width + u) * 4, [data[i], data[i + 1], data[i + 2]]));
      }
      return sum / some.length;
    };
    const here = cost(0, 0);
    // Coarsely all around, then dot by dot around the likeliest few: between lines that run side by side there are false bottoms.
    const tried = new Map([['0,0', { dx: 0, dy: 0, c: here }]]);
    const look = (cx, cy, far, step) => {
      for (let dy = cy - far; dy <= cy + far; dy += step) for (let dx = cx - far; dx <= cx + far; dx += step) if (!tried.has(`${dx},${dy}`)) tried.set(`${dx},${dy}`, { dx, dy, c: cost(dx, dy) + Math.hypot(dx, dy) * 0.2 });
    };
    const ranked = () => [...tried.values()].sort((p, q) => p.c - q.c);
    look(0, 0, reach, 2);
    for (const one of ranked().slice(0, 5)) look(one.dx, one.dy, 1, 1);
    for (let i = 0; i < 3; i++) look(ranked()[0].dx, ranked()[0].dy, 1, 1);
    const [best] = ranked();
    return { dx: best.dx, dy: best.dy, sure: best.c < here * 0.72 && here - best.c > 8, edges: edges.length, cost: best.c, here };
  }

  /**
   * Which of these lines are not on the screen. Only where nothing has been drawn over them since can that be told.
   * @param lines [{ points, size, rgb }]
   */
  missing(px, lines) {
    return lines.filter(({ points, rgb }) => {
      let told = 0, right = 0;
      const n = Math.min(9, Math.max(3, points.length));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n * (points.length - 1), a = points[Math.floor(f)], b = points[Math.min(points.length - 1, Math.floor(f) + 1)], t = f - Math.floor(f), p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        if (apart(this.at(p), rgb) > 2) continue;
        told++;
        if (near(px, p, rgb)) right++;
      }
      return told >= 2 && right < told * 0.4;
    });
  }
}

/** How far two pictures are from each other, 0 to 255 a dot, whatever their sizes. */
function distance(a, b) {
  let sum = 0, n = 0;
  const cols = 220, rows = Math.max(1, Math.round((cols * a.height) / a.width));
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = (Math.floor(((y + 0.5) * a.height) / rows) * a.width + Math.floor(((x + 0.5) * a.width) / cols)) * 4, j = (Math.floor(((y + 0.5) * b.height) / rows) * b.width + Math.floor(((x + 0.5) * b.width) / cols)) * 4;
    sum += off(a.data, i, [b.data[j], b.data[j + 1], b.data[j + 2]]) / 3;
    n++;
  }
  return sum / n;
}

module.exports = { sheet, alone, framed, flood, colourAt, apart, breadth, Paper, distance };
