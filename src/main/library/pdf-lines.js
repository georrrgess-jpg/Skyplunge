'use strict';
// The letters of one page of a PDF as lines, and where each letter stands. For marks and for comments, which both have to find
// their way back from a word to its place on the paper. Columns are kept apart.

/** How wide a letter is beside others, roughly. Lines are exact at both ends; this only counts where a sentence ends inside one. */
const width = (c) => (/[il.,:;'|!jI ’]/.test(c) ? 0.5 : /[ftr()\-]/.test(c) ? 0.65 : /[mwMW—]/.test(c) ? 1.5 : /[A-Z]/.test(c) ? 1.25 : 1);

/** One page as lines of letters, and each letter with its place: { text, at: [[item, index]], y, x, end, size }. */
function linesOf(items) {
  const lines = [];
  let now = null;
  for (const it of items) {
    if (typeof it.str !== 'string' || (it.str.trim() && Math.abs(it.transform[1]) > Math.abs(it.transform[0]) * 0.1)) continue; // written upwards, as in a margin
    const [, , , , x, y] = it.transform, size = it.height || Math.abs(it.transform[3]);
    if (now && it.str && Math.abs(now.y - y) > Math.max(2, now.size * 0.5) && !(size < now.size * 0.8 && Math.abs(now.y - y) < now.size)) now = null; // small and a little higher: a footnote's number
    if (!now && !it.str.trim()) continue;
    if (now && it.str.trim() && (x < now.end - now.size * 2 || x - now.end > size * 1.8)) now = null; // the next column
    if (!now) lines.push((now = { text: '', at: [], y, x, end: x, size: 0 }));
    if (it.str && now.text && x - now.end > size * 0.15 && !/\s$/.test(now.text) && !/^\s/.test(it.str)) now.text += ' ', now.at.push(null);
    for (let i = 0; i < it.str.length; i++) now.text += /\s/.test(it.str[i]) ? ' ' : it.str[i], now.at.push([it, i]);
    now.end = Math.max(now.end, x + it.width);
    if (it.str.trim()) now.size = Math.max(now.size, size);
    if (it.hasEOL) now = null;
  }
  return lines.filter((l) => l.text.trim());
}

module.exports = { linesOf, width };
