'use strict';
// "How many of these are unpaid?", and the list says “Page 1 of 3”: an answer after the first page is an answer about a third of
// it, and sounds like the whole. Goes by what was read in this job, and costs no request. Said once.
const PAGE = /(?<![\p{L}\d])(?:page|seite|página|pagina|strona)\s+(\d{1,3})\s*(?:of|von|sur|de|di|van|z|\/)\s*(\d{1,3})(?!\d)/giu, MOST = 30;
// What can only be told by all of them. “Read me this page” is none.
const WHOLE = /\b(?:how (?:many|much)|all|every\w*|each|total|sum|altogether|any|count|list|which (?:of|ones?)|(?:the )?(?:cheap|expens|old|new|larg|small|high|low|long|short|bigg|lat|earli|best|worst)\w*est|the most|the least)\b/i;
const ASKS = /^(?:(?:hey |ok(?:ay)? )?bob\b[,!. ]*)?(?:(?:can|could|would|will) you |please )*(?:how|which|what|who|whose|where|when|is|are|was|were|do|does|did|has|have|any|count|list|find|check|look|see|tell|give|show|add up|sum up|work out|compare)\b|\?\s*$/i;
const HERE = /\b(?:this|first|on the|current) page\b|\bon (?:here|screen)\b|\bpage \d/i;
const OWNS = /\bpages?\b|\b(?:so far|at least|not all|only the first)\b/i;

/** @param read what he was told in this job  @returns { seen, all } when he has read only some of the pages, or null */
function partly(read) {
  const all = [...String(read).matchAll(PAGE)].map((m) => [Number(m[1]), Number(m[2])]).filter(([n, of]) => n && of > 1 && n <= of), last = all.at(-1);
  if (!last || last[1] > MOST) return null;
  const seen = new Set(all.filter(([, of]) => of === last[1]).map(([n]) => n));
  return seen.size < last[1] ? { seen: seen.size, all: last[1] } : null;
}

/** What speaks against an answer about the whole list, as a sentence without a full stop, or ''. */
function unread(wish, words, read) {
  if (!ASKS.test(wish || '') || !WHOLE.test(wish) || HERE.test(wish) || OWNS.test(words || '')) return '';
  const p = partly(read);
  return p ? `you have read ${p.seen} of ${p.all} pages, and they asked about all of it` : '';
}

module.exports = { unread, partly };
