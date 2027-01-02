'use strict';
// Where words stand in a text that are to be changed. Somebody who says 39 means that number: not the 39 in 39.90, in 1,390
// or in 2039. Those places are told apart, so that it can be said that they were left alone.

/** @returns whether what stands round a place makes its number another one  @param before, after the letters next to it */
function within(find, before, after) {
  const first = /^[+-]?\d/.test(find), last = /\d$/.test(find);
  return (first && /(?:\d|\d[.,'’])$/.test(before)) || (last && /^(?:\d|[.,'’]\d)/.test(after));
}

/** @returns { at: [where it begins], apart: ['39.90'] the other numbers that have it in them } */
function placesIn(words, find, { exact = true } = {}) {
  const low = (s) => (exact ? s : s.toLowerCase()), text = low(words), want = low(find), at = [], apart = [];
  if (!want || text.length !== words.length) return { at, apart };
  for (let i = text.indexOf(want); i >= 0; i = text.indexOf(want, i + want.length)) {
    if (!within(find, words.slice(Math.max(0, i - 2), i), words.slice(i + want.length, i + want.length + 2))) at.push(i);
    else apart.push((/[\d.,'’]*$/.exec(words.slice(0, i))[0] + words.slice(i, i + want.length) + /^[\d.,'’]*/.exec(words.slice(i + want.length))[0]).replace(/^[.,'’]+|[.,'’]+$/g, ''));
  }
  return { at, apart };
}

module.exports = { placesIn, within };
