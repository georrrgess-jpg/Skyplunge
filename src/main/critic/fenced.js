'use strict';
// The fenced blocks of an answer, found line by line and never back: as one pattern, a long row of backticks held Bob up for seconds.

const OPENS = /^[ \t]*(`{3,})/, CLOSES = /^[ \t]*(`{3,})[ \t]*$/;

/**
 * @param text with \n at the ends of its lines
 * @param put (block, body) => what stands there instead: the block with its fences, and only what is between them
 */
function fenced(text, put) {
  const lines = text.split('\n'), ends = new Map(), out = [];
  lines.forEach((l, i) => { const n = CLOSES.exec(l)?.[1].length; if (n) ends.has(n) ? ends.get(n).push(i) : ends.set(n, [i]); });
  if (!ends.size) return text;
  const counts = [...ends.keys()].sort((a, b) => b - a), at = new Map();
  // A fence may be closed by a shorter one, as models do; one of its own length comes first.
  const end = (n, after) => {
    for (const k of counts) {
      if (k > n) continue;
      const all = ends.get(k);
      let i = at.get(k) || 0;
      while (i < all.length && all[i] <= after) i++;
      at.set(k, i);
      if (i < all.length) return all[i];
    }
    return -1;
  };
  for (let i = 0; i < lines.length; i++) {
    const n = OPENS.exec(lines[i])?.[1].length, to = n ? end(n, i) : -1;
    if (to < 0) { out.push(lines[i]); continue; }
    out.push(put(lines.slice(i, to + 1).join('\n'), lines.slice(i + 1, to).map((l) => `${l}\n`).join('')));
    i = to;
  }
  return out.join('\n');
}

module.exports = { fenced };
