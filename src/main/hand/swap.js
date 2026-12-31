'use strict';
// Puts one word of a short text in the place of another: "level 4" into "my car is parked on level 3", "the van, not
// the car" into the same. What does not clearly belong in one place is left alone.
const { near } = require('./words');

const bare = (w) => w.toLowerCase().replace(/[^\p{L}\d]/gu, '');

/** @param change { from, to } or { from: a word, to: that word with something after it, after: true } @returns the new text or null */
function swap(text, { from, to, after = false }) {
  const words = String(text).split(' '), want = String(from || '').split(/\s+/).map(bare).filter(Boolean);
  if (!to) return null;
  if (!want.length) {
    // "Make it level 4": the last place where a word of it stands already, and what comes after that.
    const [first, ...rest] = String(to).split(/\s+/), i = words.findLastIndex((w) => bare(w) === bare(first));
    return i >= 0 && rest.length === 1 && words[i + 1] ? put(words, i + 1, 1, rest[0]) : null;
  }
  const at = words.map((_, i) => i).filter((i) => want.every((w, k) => words[i + k] && near(w, bare(words[i + k]))));
  if (at.length !== 1) return null;
  if (after) return words[at[0] + 1] ? put(words, at[0], 2, to) : null;
  return put(words, at[0], want.length, to);
}
/** With the mark that stood behind it. */
function put(words, i, n, to) {
  const end = /[.,;!?]+$/.exec(words[i + n - 1] || '')?.[0] || '';
  return [...words.slice(0, i), i === 0 ? to.replace(/^./, (c) => c.toUpperCase()) : to, ...words.slice(i + n)].join(' ').replace(/$/, end && i + n === words.length ? end : '');
}

module.exports = { swap };
