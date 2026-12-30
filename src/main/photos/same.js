'use strict';
// Which photos are nearly the same: a series of one moment, or one picture that was saved again smaller, cut or brighter.
// Two signs have to agree, what is on them and how light and dark lie in them, so that two different sunsets stay two photos.
const WIDE = 17, HIGH = 16, LOOK = WIDE * HIGH; // bytes

/**
 * How light and dark lie in a picture: a little blurred, so that cutting or turning it a little changes nothing much, and
 * without how bright and how strong it is.
 * @param gray 17 x 16 dots, row by row
 */
function lookOf(gray) {
  const soft = new Float32Array(LOOK);
  let sum = 0, long = 0;
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) {
    let s = 0, n = 0;
    for (let v = Math.max(0, y - 1); v < Math.min(HIGH, y + 2); v++) for (let u = Math.max(0, x - 1); u < Math.min(WIDE, x + 2); u++) (s += gray[v * WIDE + u]), n++;
    sum += soft[y * WIDE + x] = s / n;
  }
  for (let i = 0; i < LOOK; i++) long += (soft[i] -= sum / LOOK) ** 2;
  const k = long > 1 ? 400 / Math.sqrt(long) : 0; // a picture of one color has no look
  return new Uint8Array(Int8Array.from(soft, (x) => Math.max(-127, Math.min(127, Math.round(x * k)))).buffer);
}
/** From -1 to 1. */
function lies(a, b) {
  let s = 0, x = 0, y = 0;
  for (let i = 0; i < LOOK; i++) {
    const p = (a[i] << 24) >> 24, q = (b[i] << 24) >> 24;
    s += p * q, x += p * p, y += q * q;
  }
  return s / Math.sqrt(x * y || 1);
}
/** The same in twenty numbers of length one: enough to see that two are nothing alike. */
const ROUGH = 20;
function rough(look) {
  const out = new Float32Array(ROUGH);
  for (let i = 0; i < LOOK; i++) out[((i / WIDE / 4) | 0) * 5 + Math.min(4, ((i % WIDE) / 3.4) | 0)] += (look[i] << 24) >> 24;
  const long = Math.hypot(...out) || 1;
  return out.map((x) => x / long);
}

const MINUTE = 60e3;
/** @param alike how much they are alike in what is on them, from -1 to 1 */
function same(a, b, alike) {
  if (alike < 0.88 || (a.w && b.w && Math.abs(Math.log((a.w / a.h) * (b.h / b.w))) > 0.3)) return false; // one upright and one wide are two photos
  // Of 2,000 different photos no two come near these; the same photo in another version nearly always does.
  const light = lies(a.look, b.look), close = a.sure && b.sure && Math.abs(a.taken - b.taken) < 2 * MINUTE;
  return light >= 0.975 || (alike >= 0.93 && light >= 0.92) || (alike >= 0.95 && light >= 0.88) || (alike >= 0.985 && light >= 0.8) || (close && ((alike >= 0.9 && light >= 0.75) || (alike >= 0.95 && light >= 0.55)));
}

/** Light and dark of a picture, a little blurred so that how it was squeezed does not count. @param rgb three bytes for each dot */
function light({ w, h, rgb }) {
  const g = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    out[i] = (g[i - w - 1] + g[i - w] + g[i - w + 1] + g[i - 1] + g[i] + g[i + 1] + g[i + w - 1] + g[i + w] + g[i + w + 1]) / 9;
  }
  return out;
}
const PLACE = 8, APART = 7; // dots of one little square, and how much of 255 it may be off
/**
 * Whether something small is different in two pictures that are the same as a whole, such as an eye that is closed. That is
 * all that tells two shots of one moment apart, and the signs above are blind to it. Another size, another light or a
 * file that was saved again change every part alike.
 * @param a, b { w, h, rgb }, both made equally small
 */
function differs(a, b) {
  if (Math.abs(a.w - b.w) > 2 || Math.abs(a.h - b.h) > 2) return true;
  const w = Math.min(a.w, b.w), h = Math.min(a.h, b.h), one = light(a), two = light(b);
  let n = 0, sa = 0, sb = 0, aa = 0, ab = 0;
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const p = one[y * a.w + x], q = two[y * b.w + x];
    n++, (sa += p), (sb += q), (aa += p * p), (ab += p * q);
  }
  // Brighter or paler as a whole is no other picture.
  const spread = aa - (sa * sa) / n, k = spread > 1 ? (ab - (sa * sb) / n) / spread : 1, m = (sb - k * sa) / n;
  if (k < 0.4 || k > 2.5) return true;
  const strong = Math.min(1, k);
  for (let y = 2; y + PLACE < h - 2; y += PLACE / 2) for (let x = 2; x + PLACE < w - 2; x += PLACE / 2) {
    let off = 0;
    for (let v = y; v < y + PLACE; v++) for (let u = x; u < x + PLACE; u++) off += Math.abs(one[v * a.w + u] * k + m - two[v * b.w + u]);
    if (off / (PLACE * PLACE) > APART * strong) return true;
  }
  return false;
}

/** The better one of a series first: more dots, then sharper, then less squeezed. A copy that was saved again looks a little sharper by its flaws, so its smaller file counts too. */
const worth = (r) => 2 * Math.log(r.w * r.h || 1) + 0.8 * Math.log((r.sharp || 0) + 1) + 0.5 * Math.log(r.size || 1);
const better = (a, b) => worth(b) - worth(a) || a.taken - b.taken || a.id - b.id;

/**
 * @param rows of the shelf, with their number `i` on it  @param cos (i, j) => how much two are alike
 * @returns [[best, others…]], the largest groups first
 */
function groups(rows, cos, { most = Infinity } = {}) {
  const up = new Map(rows.map((r) => [r.i, r.i])), top = (x) => { while (up.get(x) !== x) x = up.get(x); return x; };
  const pair = (a, b) => {
    if (a.i === b.i || top(a.i) === top(b.i)) return;
    if (same(a, b, cos(a.i, b.i))) up.set(top(a.i), top(b.i));
  };
  if (rows.length <= 600) for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) pair(rows[i], rows[j]);
  else {
    // Thousands against thousands would take minutes. Whether some dots are lighter or darker than the middle is nearly
    // the same for two that are the same: one of twenty-four such draws brings them together.
    const draws = 24, bits = Math.max(10, Math.min(15, Math.round(Math.log2(rows.length))));
    let luck = 11;
    const few = rows.map((r) => rough(r.look));
    rows = rows.map((r, n) => ({ r, n }));
    for (let d = 0; d < draws; d++) {
      const dots = Array.from({ length: bits }, () => (luck = (luck * 16807) % 2147483647) % LOOK), buckets = new Map();
      for (const r of rows) {
        const key = dots.reduce((n, i) => n * 2 + (r.r.look[i] >> 7), 0);
        buckets.has(key) ? buckets.get(key).push(r) : buckets.set(key, [r]);
      }
      for (const b of buckets.values()) if (b.length > 1 && b.length < 1500) for (let i = 0; i < b.length; i++) {
        const x = few[b[i].n];
        for (let j = i + 1; j < b.length; j++) {
          const y = few[b[j].n];
          let s = 0;
          for (let k = 0; k < ROUGH; k++) s += x[k] * y[k];
          if (s > 0.84 && lies(b[i].r.look, b[j].r.look) >= 0.8) pair(b[i].r, b[j].r);
        }
      }
    }
    rows = rows.map((x) => x.r);
    const line = rows.filter((r) => r.sure).sort((a, b) => a.taken - b.taken);
    for (let i = 0; i < line.length; i++) for (let j = i + 1; j < line.length && j < i + 40 && line[j].taken - line[i].taken < 2 * MINUTE; j++) pair(line[i], line[j]);
  }
  const by = new Map();
  for (const r of rows) {
    const t = top(r.i);
    by.has(t) ? by.get(t).push(r) : by.set(t, [r]);
  }
  // Over a long series the last may be far from the first. Only what is the same as the one that stays may go.
  const out = [];
  for (let g of by.values()) while (g.length > 1) {
    g.sort(better);
    const [best] = g, near = g.filter((r) => r === best || same(best, r, cos(best.i, r.i)));
    if (near.length > 1) out.push(near);
    g = g.filter((r) => !near.includes(r));
  }
  return out.sort((a, b) => b.length - a.length || b[0].taken - a[0].taken).slice(0, most);
}

module.exports = { differs, lookOf, lies, same, groups, better };
