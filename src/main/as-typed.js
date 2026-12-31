'use strict';
// Whether a box holds what was typed into it, asked before Enter sends it off. A box may write numbers, quotes and capitals its own
// way, and put a word right by itself. One that has cut the text short or lost a part of it would send something else.
const { bare } = require('./arrivals');

const numbers = (s) => (s.match(/\d+/g) || []).map(Number).sort((a, b) => a - b).join(' ');
const amount = (s) => Number(s.replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
const DATE = /^\D*\d{1,4}[^\p{L}\p{N}]+\d{1,2}[^\p{L}\p{N}]+\d{1,4}\D*$/u;

/** teh → the, tommorow → tomorrow, dont → don’t: what a program puts right, and never a letter that got lost. */
function corrected(typed, word) {
  const a = bare(typed), b = bare(word);
  if (a === b) return true;
  if (a.length < 3 || b.length < a.length || /\d/.test(a + b)) return false;
  if ([...a].sort().join('') === [...b].sort().join('')) return true;
  let from = 0, to = 0;
  while (from < a.length && a[from] === b[from]) from++;
  while (to < a.length - from && a[a.length - 1 - to] === b[b.length - 1 - to]) to++;
  return a.length - from - to <= 1 && b.length - from - to <= 1;
}

/**
 * @param stood it reads the same after it was put right, so that is the box's own doing
 * @returns whether Enter may be pressed
 */
function asTyped(value, want, { stood = false } = {}) {
  const has = bare(value), said = bare(want);
  if (!said || has.includes(said)) return true;
  if (!has) return !/[^\s\u200b\ufeff]/.test(value); // it has taken all of it, as what makes a label of each address does
  if (want.trim().endsWith(value.trim()) && /[,;]\s*$/.test(want.trim().slice(0, -value.trim().length))) return true; // and here all but the last one
  if (/^[\d\s.,+-]+$/.test(want) && amount(value) === amount(want)) return true;
  if (DATE.test(want) && DATE.test(value) && numbers(want) === numbers(value)) return true;
  const a = want.split(/\s+/).filter((w) => bare(w)), b = value.split(/\s+/).filter((w) => bare(w));
  if (a.length !== b.length) return false;
  const off = a.map((w, i) => [w, b[i]]).filter(([w, v]) => !corrected(w, v));
  // A word that it shortens every time, untill → until. More than one, or a number, is not a slip.
  return !off.length || (stood && off.length === 1 && off[0].every((w) => /^[\p{L}'’]{4,}\W?$/u.test(w)) && Math.abs(bare(off[0][0]).length - bare(off[0][1]).length) === 1);
}

module.exports = { asTyped };
