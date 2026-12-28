'use strict';
// Everything that is looked at on the PC, in one go: a paragraph goes in, places with what would be right come out.
const { spelling } = require('./words');
const { doubled, brackets, dates, greeting, sounds } = require('./rules');

const MOST = 6000; // letters of one paragraph
const ORDER = { name: 0, date: 1, pair: 2, double: 3, bracket: 4, spelling: 5 };

const english = (speller) => speller?.books.some((b) => b.id.startsWith('en'));
/** Whether most small words of it are English: "their" is a word for the pairs only there. */
function looksEnglish(text) {
  const all = text.toLowerCase().match(/\p{L}+/gu) || [];
  if (all.length < 3) return true;
  const small = all.filter((w) => /^(?:the|a|an|and|of|to|too|two|in|is|are|was|were|be|it|its|i|you|we|they|he|she|my|your|our|their|there|his|her|for|on|at|with|that|this|have|has|had|not|if|but|can|will|would|please|thanks|me|do|don|so|as|from|by|or|all|what|when|where|how|who|let|im|ur|u|no|know|than|then|here|going|get|got|go|should|could|out|up|any|some|one|just|more|very|good|t|s|re|ve|ll|m|d)$/.test(w)).length;
  return small / all.length > 0.22;
}

/**
 * @param speller see words.js; without one only the rules look
 * @param how { caret, now, people, mine(word), never(mark) }
 * @returns [{ from, to, kind, fix, sure, serious }] in the order of the text; none lies in another
 */
function check(text, speller, how = {}) {
  if (typeof text !== 'string' || !text.trim() || text.length > MOST) return [];
  const all = [...greeting(text, how), ...dates(text, how), ...doubled(text), ...brackets(text, how)];
  if ((!speller || english(speller)) && looksEnglish(text)) all.push(...sounds(text));
  if (speller) all.push(...spelling(text, speller, how));
  const out = [];
  for (const m of all.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.from - b.from)) {
    const [from, to] = m.mark || [m.from, m.to];
    // What is right at the cursor is still being written.
    if (m.kind !== 'spelling' && how.caret === to && how.caret >= text.trimEnd().length && m.kind !== 'double') continue;
    if (out.some((o) => { const [a, b] = o.mark || [o.from, o.to]; return from < b && to > a; }) || how.never?.({ kind: m.kind, words: text.slice(m.from, m.to) })) continue;
    out.push(m);
  }
  return out.sort((a, b) => a.from - b.from);
}

module.exports = { check, looksEnglish, MOST };
