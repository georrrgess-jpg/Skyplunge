'use strict';
// Cuts a text into numbered pieces that can be marked: sentences, and the parts of very long ones, as contracts have them.
// Each piece knows its block and its place in it, so that a mark lies on exactly these words and on no others.

const LONG = 45; // words; what is longer is cut at its semicolons and its (a), (b), (c)
const PART = 8; // a part has at least so many words, or it says nothing by itself
const MOST = 6000; // pieces of one text

const wordsIn = (s) => (String(s).match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu) || []).length;
// A dot behind one of these ends no sentence.
const SHORT = /(?:^|[\s(“"'\[])(?:\p{L}|e\.g|i\.e|a\.m|p\.m|vs|cf|al|approx|no|nos|vol|pp?|fig|figs|eq|sec|art|ch|ed|eds|rev|mr|mrs|ms|dr|prof|st|jr|sr|inc|ltd|co|corp|dept|est|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|u\.s|u\.k|z\.b|d\.h|bzw|ca|nr|abs|usw|ggf|evtl|bspw|str)\.$/iu;

const cutters = new Map();
function cutter(lang) {
  if (!cutters.has(lang)) {
    let made;
    try { made = new Intl.Segmenter(lang, { granularity: 'sentence' }); } catch { made = new Intl.Segmenter('en', { granularity: 'sentence' }); }
    cutters.set(lang, made);
  }
  return cutters.get(lang);
}

/** @returns [[start, end]] of the sentences in one block, without the space around them */
function cut(text, lang = 'en') {
  const spans = [];
  for (const { segment, index } of cutter(lang).segment(text)) {
    const last = spans.at(-1), before = last ? text.slice(last[0], last[1]).trimEnd() : '';
    const next = segment.trimStart();
    // "e.g. this", "No. 5", and what goes on in small letters belong to the sentence before.
    if (last && (!/[.!?。！？…:]["”’')\]]*$/u.test(before) || SHORT.test(before) || /^[\p{Ll}\d,;)\]]/u.test(next) && !/[!?]$/u.test(before) && !/^\d+[.)]\s/.test(next) || /^\d{1,3}\.$/.test(before))) last[1] = index + segment.length;
    else spans.push([index, index + segment.length]);
  }
  return spans;
}

/** A clause of 150 words is no mark. It is cut where its writer has put a stop, never in the middle of a thought. */
function parts(text, [from, to]) {
  if (wordsIn(text.slice(from, to)) <= LONG) return [[from, to]];
  const at = [from], s = text.slice(from, to);
  for (const m of s.matchAll(/;\s+(?=\S)|[:,;]?(?<!\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty|ninety))\s+(?=\((?:[a-z]|[ivx]{1,4}|\d{1,2})\)\s)|:\s+(?=\p{Lu})/gu)) at.push(from + m.index + m[0].length);
  const out = [];
  for (let i = 0; i < at.length; i++) {
    const span = [at[i], at[i + 1] ?? to];
    if (out.length && (wordsIn(text.slice(...span)) < PART || wordsIn(text.slice(...out.at(-1))) < PART)) out.at(-1)[1] = span[1];
    else out.push(span);
  }
  return out;
}

const trim = (text, [a, b]) => {
  while (a < b && /[\s•▪◦·–—|]/.test(text[a])) a++;
  while (b > a && /\s/.test(text[b - 1])) b--;
  return [a, b];
};

/**
 * @param blocks [{ text, kind: 'h' for a heading, else words that can be marked }] or texts alone
 * @returns { list: [{ n, b, s, e, text, words, head }], words } with n from 1; words counts all of the text
 */
function sentences(blocks, lang = 'en') {
  const list = [];
  let words = 0;
  blocks.forEach((block, b) => {
    const { text, kind = 'p' } = typeof block === 'string' ? { text: block } : block;
    words += wordsIn(text);
    if (list.length >= MOST) return;
    const spans = kind === 'h' ? [[0, text.length]] : cut(text, lang).flatMap((span) => parts(text, span));
    for (const span of spans) {
      const [s, e] = trim(text, span), said = text.slice(s, e);
      if (e > s && /[\p{L}\p{N}]/u.test(said)) list.push({ n: list.length + 1, b, s, e, text: said, words: wordsIn(said), head: kind === 'h' });
    }
  });
  return { list, words };
}

module.exports = { sentences, wordsIn, cut };
