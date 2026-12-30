'use strict';
// At the end of a job: the parts of the wish, one by one, held against what was done and what Bob is about to say. A part of
// which not one word of its own turns up in either was most likely forgotten. He is asked about it once, before the user hears
// "done"; when it is done after all, that costs him one short answer.
//
// It keeps quiet about what may well have been left out on purpose or cannot be seen: parts with a condition, questions, and
// jobs that have left no trace in words at all.
const { wish, telling, begins } = require('./wish');

const TELLS = /^(?:tell|explain|say|give me|show|describe|compare|read|answer|find out|list|recommend|suggest|ping|let me know|check|see|look|summari[sz]e|count|work out|figure out)\b/i;
/** What leaves nothing behind that could be looked for: leaving something alone, waiting, and what they do themselves. */
const TRACELESS = /^(?:keep|leave|let me|wait|give (?:it|that|them)|stop|hold|go (?:on|ahead|easy)|carry on|take your time|have|i|we|you)\b/i;
const BRIEF = 4; // words in "All done.": whoever was to tell them something has not
/** Deeds that must not happen when they said so, and what they leave behind. */
const FORBIDS = /^(?:(?:but |and )?(?:please )?(?:don'?t|do not|never|without|no)) (send|submit|publish|post|share|save|print|close|quit|delete|remove|buy|order)(?:ing)?\b/i;
const LEFT = {
  send: /^(?:press|click) .*\bsend\b|ctrl\+enter|\bmail send\b/im, submit: /^(?:press|click) .*\bsubmit\b/im, publish: /^(?:press|click) .*\bpublish\b/im, post: /^(?:press|click) .*\bpost\b/im, share: /^(?:press|click) .*\bshare\b/im,
  save: /ctrl\+s\b|^(?:press|click) .*\bsave\b/im, print: /ctrl\+p\b|^(?:press|click) .*\bprint\b/im, close: /alt\+f4|ctrl\+w\b|^close\b/im, quit: /alt\+f4/im,
  delete: /^(?:press|click) .*\b(?:delete|remove)\b|^key (?:shift\+)?delete\b/im, remove: /^(?:press|click) .*\b(?:delete|remove)\b/im, buy: /^(?:press|click) .*\b(?:buy|place order|check ?out)\b/im, order: /^(?:press|click) .*\b(?:buy|place order|check ?out)\b/im,
};

// "Forty" is typed as 40.
const COUNT = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = { 20: 'twenty', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy', 80: 'eighty', 90: 'ninety', 100: 'hundred' };
const numbers = (s) => (s.match(/\d+/g) || []).flatMap((n) => telling(COUNT[+n] || TENS[+n] || ''));

/**
 * @param request their words  @param trail what was done  @param said with which he wants to finish
 * @returns { missing: parts without a sign, broken: limits that were not kept }
 */
function ticked(request, trail, said = '') {
  const none = { missing: [], broken: [] }, did = trail.text();
  if (!request || request.length > 1500 || !did) return none;
  const w = wish(request);
  const broken = [...w.keep, ...w.parts.flatMap((p) => p.not)].filter((k) => { const m = FORBIDS.exec(k); return m && LEFT[m[1].toLowerCase()]?.test(did) && !w.parts.some((p) => p.text.toLowerCase().startsWith(m[1].toLowerCase())); });
  if (w.hint || w.unsure || w.parts.length < 2) return { missing: [], broken };
  const seen = new Set([...telling(`${did}\n${said}`), ...numbers(`${did}\n${said}`)]), told = said.trim().split(/\s+/).length;
  const own = w.parts.map((p, i) => { const others = new Set(w.parts.flatMap((q, n) => (n === i ? [] : telling(q.text)))); return telling(p.text).filter((x) => !others.has(x)); });
  const shows = own.map((list) => list.some((x) => seen.has(x)));
  // Not one part shows: what was done does not speak in their words, and says nothing about what is missing.
  if (!shows.some(Boolean)) return { missing: [], broken };
  const missing = w.parts.filter((p, i) => own[i].length && !shows[i] && !p.when.length && !p.under && !p.loose && (p.question || begins(p.text, true)) && !TRACELESS.test(p.text) && !((p.question || TELLS.test(p.text)) && told > BRIEF));
  return { missing: missing.map((p) => p.text), broken };
}

module.exports = { ticked };
