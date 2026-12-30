'use strict';
// The outline of a wish with several parts, as it goes to the model with their words, once: what is to be done one by one,
// what waits for what, what everything has to keep to, and what they have taken back. A short wish has none and costs nothing,
// and neither has one of two plain things: “save this and close it” says it all by itself.
// Their own words go along in full and count over it, as an outline made without a model can be mistaken.
const { wish, telling } = require('./wish');
const { pressing } = require('../long/matters');

const PART = 140, LIMIT = 60, PLAIN = 25; // characters: enough to know which part is meant, as the whole of it stands in their words
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const NONE = Object.freeze({ text: '', parts: [], keep: [], off: [] });

/** @returns { text, parts: [{ text }], keep, off }: `text` is the line for the model, or '' */
function outlineOf(request) {
  const w = wish(String(request || ''));
  if (w.hint || w.parts.length < 2 || w.text.length > 1500) return NONE;
  // What is worth a line of its own: an answer to a question is no step.
  if (!w.parts.some((p) => !p.question)) return NONE;
  // Two things that stand there as they are meant, with nothing taken back, left out or bound to anything: the line would only say it again.
  const same = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), whole = ` ${same(w.text)} `;
  const plain = w.parts.length === 2 && !w.keep.length && !w.off.length && !w.parts.some((p) => p.when.length || p.not?.length) && whole.trim().split(' ').length <= PLAIN && w.parts.every((p) => whole.includes(` ${same(p.text)} `));
  const parts = w.parts.map((p) => ({ text: `${p.when.length ? `${p.when.join(', ')}, ` : ''}${p.text}`, then: p.then }));
  const soon = pressing(parts.map((p) => p.text));
  // What still stands in a part was not taken back: a wrong "not to be done" is worse than none.
  const stands = new Set(parts.flatMap((p) => telling(p.text))), off = w.off.filter((o) => { const t = telling(o); return t.length && !t.some((x) => stands.has(x)); });
  const line = parts.map((p, i) => `${i + 1}. ${short(p.text, PART)}`).join('  ');
  return {
    text: plain ? '' : `[Parts of this request: ${line}.${w.keep.length ? ` For all of it: ${w.keep.map((k) => short(k, LIMIT)).join('; ')}.` : ''}${off.length ? ` Taken back, so not to be done: ${off.map((o) => short(o, LIMIT)).join('; ')}.` : ''} Do them all, and nothing they did not ask for; their own words count.${soon.length ? ` First what is bound to a time: ${soon.join(', ')}.` : ''} What needs no screen goes into \`aside\` first.]`,
    parts, keep: w.keep, off,
  };
}

module.exports = { outlineOf };
