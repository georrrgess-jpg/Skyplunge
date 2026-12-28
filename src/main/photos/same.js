'use strict';
// Which photos are nearly the same: a series of one moment, or one picture that was saved again smaller. Two signs have
// to agree, what is on them and how light and dark lie in them, so that two different sunsets stay two photos.
const LOOK = 32; // bytes: 256 dots, each lighter or darker than the one beside it

const BITS = Uint8Array.from({ length: 256 }, (_, i) => { let n = 0; for (let k = i; k; k >>= 1) n += k & 1; return n; });
const apart = (a, b) => {
  let n = 0;
  for (let i = 0; i < LOOK; i++) n += BITS[a[i] ^ b[i]];
  return n;
};

/** How light and dark lie in a picture. @param gray 17 x 16 dots, row by row */
function lookOf(gray) {
  const out = new Uint8Array(LOOK);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (gray[y * 17 + x] > gray[y * 17 + x + 1]) out[(y * 16 + x) >> 3] |= 1 << (x & 7);
  return out;
}

const MINUTE = 60e3;
/** @param alike how much they are alike in what is on them, from -1 to 1 */
function same(a, b, alike) {
  if (alike < 0.88 || (a.w && b.w && Math.abs(Math.log((a.w / a.h) * (b.h / b.w))) > 0.3)) return false; // one upright and one wide are two photos
  const off = apart(a.look, b.look), close = a.sure && b.sure && Math.abs(a.taken - b.taken) < 2 * MINUTE;
  return off <= 22 || (alike >= 0.955 && off <= 48) || (close && ((alike >= 0.9 && off <= 70) || (alike >= 0.95 && off <= 90)));
}

/** The better one of a series first: more of it, then sharper, then the older file. */
const better = (a, b) => {
  const dots = (b.w * b.h) / (a.w * a.h || 1);
  if (dots > 1.15 || dots < 0.87) return b.w * b.h - a.w * a.h;
  return (b.sharp || 0) - (a.sharp || 0) || b.size - a.size || a.taken - b.taken || a.id - b.id;
};

/**
 * @param rows of the shelf, with their number `i` on it  @param cos (i, j) => how much two are alike
 * @returns [[best, others…]], the largest groups first
 */
function groups(rows, cos, { most = Infinity } = {}) {
  const up = new Map(rows.map((r) => [r.i, r.i])), top = (x) => { while (up.get(x) !== x) x = up.get(x); return x; };
  const seen = new Set();
  const pair = (a, b) => {
    if (a.i === b.i || top(a.i) === top(b.i)) return;
    if (same(a, b, cos(a.i, b.i))) up.set(top(a.i), top(b.i));
  };
  if (rows.length <= 600) for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) pair(rows[i], rows[j]);
  else {
    // Thousands against thousands would take minutes. Those that are the same share at least one quarter of a row in how
    // light and dark lie, or were taken one after the other.
    const buckets = new Map();
    for (const r of rows) for (let k = 0; k < LOOK; k += 2) {
      const key = k * 65536 + r.look[k] * 256 + r.look[k + 1];
      buckets.has(key) ? buckets.get(key).push(r) : buckets.set(key, [r]);
    }
    for (const b of buckets.values()) if (b.length > 1 && b.length < 400) for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const key = b[i].i < b[j].i ? b[i].i * 2 ** 21 + b[j].i : b[j].i * 2 ** 21 + b[i].i;
      if (!seen.has(key)) seen.add(key), pair(b[i], b[j]);
    }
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

module.exports = { lookOf, apart, same, groups, better };
