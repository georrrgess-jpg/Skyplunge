'use strict';
// The diamond of a question: large enough for all of its words, and no larger.
const { wrap, breakWord, widthOf } = require('./text');

const SMALL = { w: 116, h: 66 }, LARGE = { w: 340, h: 210 }, LEAD = 1.24, AIR = 8;

const CUT = '-\u200b'; // where a long word was cut in two, the line ends

/** The words in lines that are as wide as the diamond is there, or null. */
function fill(words, room, size, weight) {
  const lines = [''];
  for (const w of words) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${w}` : w;
    if (!lines.at(-1).endsWith(CUT) && widthOf(joined, size, weight) <= room[lines.length - 1]) lines[lines.length - 1] = joined;
    else if (!lines.at(-1) || lines.length === room.length || widthOf(w, size, weight) > room[lines.length]) return null;
    else lines.push(w);
  }
  return lines.length === room.length ? lines : null;
}

/** The smallest pleasant diamond for these words with this many lines. */
function fit(words, count, size, weight) {
  const step = size * LEAD, tall = count * step, rows = Array.from({ length: count }, (_, i) => Math.abs((i - (count - 1) / 2) * step) + size * 0.36);
  let best = null;
  for (let h = Math.max(SMALL.h, tall + size); h <= Math.min(LARGE.h, tall * 2.6 + 40); h += 8) {
    const rooms = (w) => rows.map((y) => w * (1 - y / (h / 2)) - AIR * 2);
    let lo = SMALL.w, hi = LARGE.w, lines = fill(words, rooms(hi), size, weight);
    if (!lines) continue;
    while (hi - lo > 3) {
      const mid = (lo + hi) / 2, got = fill(words, rooms(mid), size, weight);
      if (got) (hi = mid), (lines = got);
      else lo = mid;
    }
    // Neither flat nor steep, and no line with a lone word in a wide place.
    const empty = rooms(hi).reduce((sum, r, i) => sum + 1 - widthOf(lines[i], size, weight) / r, 0) / count;
    const cost = hi * h * (1 + Math.abs(Math.log(hi / h / 1.75)) + empty * 1.2);
    if (!best || cost < best.cost) best = { cost, w: hi, h, lines };
  }
  return best;
}

const known = new Map();
/** @returns { w, h, label } of a question; label is a block as `wrap` makes it */
function choice(text, weight = 640) {
  const key = String(text);
  if (known.has(key)) return known.get(key);
  let best = null;
  for (const size of [15, 14, 13]) {
    const words = key.replace(/\s+/g, ' ').trim().split(' ').flatMap((w) => breakWord(w, 230, size, weight).map((part, i, all) => (i < all.length - 1 && part.endsWith('-') ? part.slice(0, -1) + CUT : part)));
    for (let count = 1; count <= Math.min(7, words.length); count++) {
      const got = fit(words, count, size, weight);
      if (got && (!best || got.cost < best.cost)) best = { ...got, size };
    }
    if (best) break; // smaller letters only where the words need them
  }
  const block = best ? { lines: best.lines, size: best.size } : wrap(text, { max: LARGE.w * 0.45, size: 13, weight, lines: 6 });
  const label = { ...block, weight, lead: LEAD, w: Math.max(0, ...block.lines.map((l) => widthOf(l, block.size, weight))), h: block.lines.length * block.size * LEAD };
  const made = { w: best?.w || LARGE.w, h: best?.h || LARGE.h, label };
  if (known.size > 500) known.clear();
  known.set(key, made);
  return made;
}

module.exports = { choice };
