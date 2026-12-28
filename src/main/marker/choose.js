'use strict';
// Which sentences are marked, out of those that somebody has put in order: the model, or ./local.js without it.
// The limit is kept here, on the PC: never more than ten percent of the words, whatever came back.

const KINDS = ['main', 'number', 'answer', 'against'];
const MOST = 0.1; // of the words of the text
const LEVELS = { less: 0.045, normal: 0.08, more: MOST };
const FIGURE = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|fifty|hundred|thousand|million|billion|half|third|quarter|percent|january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

/**
 * What came back, checked against the text. Nothing in it is trusted: numbers that are not there, headings, doubles and
 * unknown kinds fall out.
 * @param raw { marks: [[n, kind]] } or [{ n, kind }], the most important first
 */
function checked(raw, list, { purpose = '' } = {}) {
  const given = Array.isArray(raw) ? raw : raw?.marks, seen = new Set(), out = [];
  if (!Array.isArray(given)) throw Error('The answer has no list of marks.');
  for (const one of given.slice(0, 400)) {
    const [n, kind] = Array.isArray(one) ? one : [one?.n, one?.kind], at = Number.isInteger(n) ? list[n - 1] : null;
    if (!at || at.head || seen.has(n) || !KINDS.includes(kind)) continue;
    seen.add(n);
    // An answer needs a question, and a number has to be in the sentence.
    out.push({ n, kind: kind === 'answer' && !purpose || kind === 'number' && !FIGURE.test(at.text) ? 'main' : kind });
  }
  return out;
}

/**
 * @param ranked [{ n, kind }] the most important first  @param words of the whole text
 * @param level 'less' | 'normal' | 'more'  @param only a kind, for "only the risks"
 * @returns the marks in the order of the text: [{ n, kind }]
 */
function pick(ranked, list, words, { level = 'normal', only = '' } = {}) {
  const most = Math.floor(words * MOST), part = Math.floor(words * (only ? MOST : LEVELS[level] ?? LEVELS.normal)), out = [];
  let used = 0;
  // First all that a tenth has room for. Less of them is the beginning of that same row, so "more" only adds.
  for (const m of ranked) {
    const cost = list[m.n - 1].words;
    if ((only && m.kind !== only) || used + cost > most) continue;
    out.push(m);
    used += cost;
  }
  while (out.length > 1 && used > part) used -= list[out.pop().n - 1].words;
  return out.sort((a, b) => a.n - b.n);
}

/** How much of the text is marked, in words. */
const share = (marks, list, words) => (words ? marks.reduce((sum, m) => sum + list[m.n - 1].words, 0) / words : 0);

module.exports = { KINDS, MOST, LEVELS, FIGURE, checked, pick, share };
