'use strict';
// At the end of a job: the parts of the wish, one by one, held against what was done and what Bob is about to say. A part of
// which not one word of its own turns up in either was most likely forgotten. He is asked about it once, before the user hears
// "done"; when it is done after all, that costs him one short answer.
//
// It keeps quiet about what may well have been left out on purpose or cannot be seen: parts with a condition, questions, and
// jobs that have left no trace in words at all.
const { wish, telling, begins } = require('./wish');
const { SIGNS } = require('../asked');

/** What ends in words that need none of theirs: "the third one" may be the answer. */
const TELLS = /^(?:tell|explain|say|give me|show|describe|compare|read|answer|find out|list|recommend|suggest|ping|let me know|check|see|look|summari[sz]e|count|work out|figure out)\b/i;
/** What leaves nothing behind that could be looked for: leaving something alone, waiting, and what they do themselves. */
const TRACELESS = /^(?:(?:ask|nudge|warn|ping|call|remind|alert) me|\w+ (?:nobody|nothing|no one)|quit \w+ing|avoid|like|bar|keep|leave|let me|wait|give (?:it|that|them)|stop|hold|go (?:on|ahead|easy)|carry on|take your time|have|i|we|you)\b/i;
const SILENT = /^\s*(?:key |click \d+ \d+\s*$|drag |double |set )/m, FEW = 3;
/** "Tell me when it is there": the last words are just that. */
const LATER = /^(?:tell|let|ping|warn|call|notify|alert) (?:me|us)\b.*\b(?:when|once|if|as soon as|know)\b/i;
/** "Play it" has no thing of its own to look for, and pressing the right link does it. */
const things = (p, own) => own.length > (own.includes(telling(p.text.split(' ')[0])[0]) ? 1 : 0);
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

/** "And the same on Saturday but at ten" is a second thing to do in one breath with the first. What it is for or when has to turn up. */
const SAME = /\b(?:and|but|then)(?: then| also)? (the same (?:thing )?(?:on|for|with|to|in|at) (?:the |my |our )?[\w'’-]+(?: [\w'’-]+)?)/i;

/**
 * @param request their words  @param trail what was done  @param said with which he wants to finish
 * @returns { missing: parts without a sign, broken: limits that were not kept }
 */
function ticked(request, trail, said = '') {
  const none = { missing: [], broken: [] }, did = trail.text();
  if (!request || request.length > 1500 || !did) return none;
  const w = wish(request);
  const broken = [...w.keep, ...w.parts.flatMap((p) => p.not)].filter((k) => { const m = FORBIDS.exec(k); return m && LEFT[m[1].toLowerCase()]?.test(did) && !w.parts.some((p) => p.text.toLowerCase().startsWith(m[1].toLowerCase())); });
  if (w.hint || w.unsure) return { missing: [], broken };
  const seen = new Set([...telling(`${did}\n${said}`), ...numbers(`${did}\n${said}`)]);
  const again = SAME.exec(request)?.[1].replace(/ (?:but|and|at|with|as|just|only)\b.*$/i, ''), also = again && telling(again.replace(/^the same(?: thing)?/i, ''));
  if (also?.length && !also.some((x) => seen.has(x))) return { missing: [again], broken };
  if (w.parts.length < 2) return { missing: [], broken };
  const own = w.parts.map((p, i) => { const others = new Set(w.parts.flatMap((q, n) => (n === i ? [] : telling(q.text)))); return telling(p.text).filter((x) => !others.has(x)); });
  const shows = own.map((list) => list.some((x) => seen.has(x)));
  // Most parts do not show: what was done does not speak in their words, and says nothing about what is missing.
  if (shows.filter(Boolean).length < w.parts.length / 2) return { missing: [], broken };
  // "Save it" leaves ctrl+s behind, and "make it bold" a key: a short part may be behind what has no words.
  const silent = SILENT.test(did), signed = (p) => { const sign = SIGNS.find(([re]) => re.test(p.text)); return sign && (sign[1](did, `${request}\n${did}`) || sign[2].test(said)); };
  const missing = w.parts.filter((p, i) => things(p, own[i]) && !(silent && own[i].length < FEW) && !signed(p) && !shows[i] && !p.when.length && !p.under && !p.loose && begins(p.text, true) && !TRACELESS.test(p.text) && !LATER.test(p.text) && !(p.question || TELLS.test(p.text)));
  return { missing: missing.map((p) => p.text), broken };
}

module.exports = { ticked };
