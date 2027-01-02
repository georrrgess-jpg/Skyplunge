'use strict';
// The outline of a wish with several parts, as it goes to the model with their words, once: what is to be done one by one,
// what waits for what, what everything has to keep to, and what they have taken back. A short wish has none and costs nothing,
// and neither has one of two plain things: “save this and close it” says it all by itself.
// Their own words go along in full and count over it, as an outline made without a model can be mistaken.
const { wish, telling, begins, QUESTION } = require('./wish');
const { VERB } = require('./verbs');
const { pressing } = require('../long/matters');

const PART = 140, LIMIT = 60, PLAIN = 25; // characters: enough to know which part is meant, as the whole of it stands in their words
const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const NONE = Object.freeze({ text: '', parts: [], keep: [], off: [] });

// A step is a clause with something to do in it. "Nothing for a year and a half" and "two fifty hundred is too much for him" are facts,
// and a list that has them as steps is read wrongly. Nobody is left to guess then: there is no list, and their own words stand.
const DEED = new RegExp(`(?:^|[\\s,])${VERB} (?:the|a|an|my|your|this|that|these|those|it|them|me|him|her|us|all|everything|some|\\d+|[\\w'-]+ (?:to|in|into|on|from|for|at|with|as)\\b)`, 'i');
const SHORT = /\b(?:timers?|alarm|reminder|volume|brightness|sound|music|lights?|wi-?fi|bluetooth|mode)\b|\b(?:left|right|top|bottom|on|off|up|down|louder|quieter|bigger|smaller)$|\b(?:should|must|needs?|has to|have to|ought to|can)\b/i;
const TELLS = /^(?:i|we|he|she|they|it|there|dear|hi|hello)(?:'\w+)? /i, STAYS = /\bthere (?:is|stands?)\b|\b(?:is|was|are|were) too (?:much|many|little|long|short|big|small)\b/i;
const step = (p) => p.question || (!TELLS.test(p.text) && !STAYS.test(p.text) && (begins(p.text, true) || QUESTION.test(p.text) || SHORT.test(p.text) || DEED.test(p.text)));
const POINTS = /\b(?:on|of|about|for|to|with|from) (?:this|that|it)\b/i, THIS = /\b(?:on|of|about) (?:this|that)[.!?]?$/i;

/** @returns { text, parts: [{ text }], keep, off }: `text` is the line for the model, or '' */
function outlineOf(request) {
  const w = wish(String(request || ''));
  if (w.hint || w.parts.length < 2 || w.text.length > 1500) return NONE;
  // What is worth a line of its own: an answer to a question is no step.
  if (!w.parts.some((p) => !p.question)) return NONE;
  if (w.parts.length === 2 && !w.keep.length && !w.off.length && !w.parts.some((p) => p.when.length || p.points) && w.text.split(/\s+/).length <= PLAIN) return NONE;
  if (!w.counted && !w.parts.every(step)) return NONE;
  // "My handy is empty, remind me also on this": what "this" is stands in no step.
  if (w.context.length && (POINTS.test(w.parts[0].text) || w.parts.some((p) => THIS.test(p.text)))) return NONE;
  const listed = [...w.parts, ...w.keep.map((text) => ({ text })), ...w.off.map((text) => ({ text }))].flatMap((p) => telling([p.text, p.why, ...(p.when || [])].filter(Boolean).join(' ')));
  const has = new Set(listed), all = telling(w.text).every((t) => has.has(t));
  const parts = w.parts.map((p) => ({ text: `${p.when.length ? `${p.when.join(', ')}, ` : ''}${p.text}`, then: p.then }));
  const soon = pressing(parts.map((p) => p.text));
  // What still stands in a part was not taken back: a wrong "not to be done" is worse than none.
  const stands = new Set(parts.flatMap((p) => telling(p.text))), off = w.off.filter((o) => { const t = telling(o); return t.length && !t.some((x) => stands.has(x)); });
  const line = parts.map((p, i) => `${i + 1}. ${short(p.text, PART)}`).join('  ');
  return {
    text: `[Parts of this request: ${line}.${w.keep.length ? ` For all of it: ${w.keep.map((k) => short(k, LIMIT)).join('; ')}.` : ''}${off.length ? ` Taken back, so not to be done: ${off.map((o) => short(o, LIMIT)).join('; ')}.` : ''} Do all of them${all ? ' and nothing more' : ''}; their own words count.${soon.length ? ` First what is bound to a time: ${soon.join(', ')}.` : ''} What needs no screen goes into \`aside\` first.]`,
    parts, keep: w.keep, off,
  };
}

module.exports = { outlineOf };
