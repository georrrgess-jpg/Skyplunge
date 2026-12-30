'use strict';
// What all checkers in this folder share: how a finding is written, where in a text something stands, which word was
// probably meant, and whether a file that is spoken of is among those that were written.

const at = (line, text) => `line ${line}: ${text}`;
/** Moves findings of a piece to where the piece stands in its file. */
const shift = (list, by) => (by ? list.map((s) => s.replace(/^line (\d+)/, (_, n) => `line ${Number(n) + by}`)) : list);

/** A function that tells the line (from 1) of a place in the text. */
function liner(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (pos) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

/** How many letters have to be changed, added, left out or swapped; Infinity as soon as it is more than `most`. */
function apart(a, b, most = 2) {
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      now[j] = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], before[j - 2] + 1);
    }
    if (Math.min(...now) > most) return Infinity;
    [before, last] = [last, now];
  }
  return last[b.length] <= most ? last[b.length] : Infinity;
}
/** The word of a list that was probably meant, or ''. Short words have to be very close: too many are alike. */
function near(word, list) {
  const most = word.length < 4 ? 0 : word.length < 9 ? 1 : 2;
  let best = '', far = most + 1;
  for (const w of list) { const d = apart(word, w, most); if (d < far) { best = w; far = d; } }
  return best;
}

const tidy = (p) => {
  const out = [];
  for (const part of String(p).replace(/\\/g, '/').split('/')) { if (part === '..') out.length && out.at(-1) !== '..' ? out.pop() : out.push('..'); else if (part && part !== '.') out.push(part); }
  return out.join('/');
};
/** The files in whatever form they come (names, { name: text }, a Map, [{ name | path, text }]) as a Map, or null when nothing is known. */
function filesOf(files) {
  if (!files) return null;
  const list = files instanceof Map ? [...files] : Array.isArray(files) ? files.map((f) => (typeof f === 'string' ? [f, null] : [f.name || f.path, f.text ?? f.content ?? null])) : files instanceof Set ? [...files].map((f) => [f, null]) : Object.entries(files);
  return new Map(list.filter(([n]) => n).map(([n, t]) => [tidy(n), typeof t === 'string' ? t : typeof t?.text === 'string' ? t.text : null]));
}
/** Where a reference in file `from` leads to, or null when it is not a file beside it. */
function target(from, ref) {
  const r = String(ref).trim();
  if (!r || /^([a-z][a-z0-9+.-]*:|\/|\\|#|\?)/i.test(r) || /\$\{|\{\{|\{%|<%|[*<>|]/.test(r)) return null;
  let clean = r.replace(/[?#].*$/s, '');
  try { clean = decodeURIComponent(clean); } catch {}
  return clean ? tidy(`${tidy(from).replace(/[^/]*$/, '')}${clean}`) : null;
}
/** Whether a file, or a folder of files, is there. Windows does not mind big and small letters, so neither do we. */
function there(map, name) {
  if (!map || map.has(name)) return true;
  const want = name.toLowerCase();
  if (!want) return true;
  for (const n of map.keys()) { const low = n.toLowerCase(); if (low === want || low.startsWith(`${want}/`)) return true; }
  return false;
}

module.exports = { at, shift, liner, apart, near, tidy, filesOf, target, there };
