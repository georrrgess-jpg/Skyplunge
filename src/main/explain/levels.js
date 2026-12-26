'use strict';
// How deep they want it: in a sentence, the idea, how it works, the details. The first three are other ways through what
// is written already, so they come at once and cost nothing; the details are written when they are asked for, and kept.
const { plain } = require('./wishes');

const LEVELS = ['In a sentence', 'The idea', 'How it works', 'The details'];

/** The scenes that carry the idea: how it opens, what it is like, and all of it together. */
function ideaOf(story) {
  const { scenes } = story, n = scenes.length, like = scenes.findIndex((s) => s.kind === 'like'), all = scenes.findLastIndex((s) => s.kind === 'recap');
  return [...new Set([0, like > 0 ? like : n > 5 ? Math.floor((n - 1) / 2) : 0, all > 0 ? all : n - 1])].filter((i) => i >= 0 && i < n).sort((a, b) => a - b);
}
/** The picture that stands for the whole. */
const wholeOf = (story) => { const k = story.scenes.findLastIndex((s) => s.kind === 'recap'); return k >= 0 ? k : 0; };

const RULES = [
  [/^(?:(?:just |only |say it |tell me |explain it |sum it up |put it |give it to me )*in (?:a|one)(?: single)? sentence|(?:just )?(?:the )?(?:very )?(?:short|shortest) version|(?:just )?(?:give me )?the gist(?: of it)?|sum it up)$/, 1],
  [/^(?:(?:just |only |show me |give me |tell me )*the (?:main |basic |core |big )?idea(?: of it| behind it)?|(?:what's|what is) the (?:main |basic |core |big )?idea(?: here| behind it)?)$/, 2],
  [/^(?:how (?:does (?:it|this|that)|it) (?:really |actually )?works?(?: then| exactly)?|(?:show me |play |give me |tell me )?the (?:whole|full|entire|complete) (?:thing|explanation|story|version)|all of it)$/, 3],
  [/^(?:(?:show me |give me |tell me |now |and )*(?:all )?the details|(?:in|into) (?:full |more )?detail|(?:one )?level (?:deeper|down))$/, 4],
];
/** "Just the idea", "in one sentence" @returns 1 to 4, or 0 */
function levelIn(said) {
  const t = plain(said);
  return RULES.find(([re]) => re.test(t))?.[1] || 0;
}

const NTH = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8 };
const N = `(\\d{1,2}|${Object.keys(NTH).join('|')})`, STEP = '(?:steps?|scenes?|pictures?)';
const PAIR = [new RegExp(`^(?:show(?: me)?|put|compare|see) (?:the )?(?:${STEP} )?${N}(?: ${STEP})? (?:and|with|to|next to|beside) (?:the )?(?:${STEP} )?${N}(?: ${STEP})?(?: (?:side by side|next to each other|beside each other|together))?$`)];
/** "Compare step 2 and 4", "show steps two and four side by side" @returns [1, 3] or null */
function pairIn(said) {
  const t = plain(said), m = new RegExp(`\\b${STEP}\\b`).test(t) && PAIR.map((re) => re.exec(t)).find(Boolean), to = (s) => (NTH[s] || Number(s)) - 1;
  return m && m[1] !== m[2] ? [to(m[1]), to(m[2])] : null;
}

/** What they do with a part: "take the compressor away", "go into this", "what is this?" @returns { how: 'without' | 'deeper' | 'what', name: '' for the one they point at } or null */
function partIn(said) {
  const t = plain(said).replace(/^(?:and |now |so |ok |okay |then )+/, ''), THIS = /^(?:this|that|it|this (?:one|part|thing|bit)|that (?:one|part|thing|bit)|here)$/;
  const m = /^(?:what (?:happens|if|would happen)(?: (?:if|when))? )?(?:(?:i|we|you) )?(?:take|took|leave|left|remove|removed) (?:(?:away|out) )?(?:the )?(.{2,50}?)(?: (?:away|out|off))?$/.exec(t);
  if (m && (/\b(?:away|out|remove|removed)\b/.test(t))) return { how: 'without', name: THIS.test(m[1]) ? '' : m[1] };
  const into = /^(?:(?:let's )?go|look|take me|zoom|dive|step|open(?: up)?)(?: (?:in|inside|into|in to|inside of|deeper into))? (?:the )?(.{2,50})$/.exec(t);
  if (into && /\b(?:into|inside|in to|open)\b/.test(t)) return { how: 'deeper', name: THIS.test(into[1]) ? '' : into[1] };
  if (/^(?:what(?:'s| is| does)|tell me about|explain) (?:this|that)(?: (?:one|part|thing|bit))?(?: (?:here|do|for|doing))?$/.test(t)) return { how: 'what', name: '' };
  const what = /^what(?:'s| is| does| do| are) (?:the |a |an )?(.{2,50}?)(?: (?:do|for|again|here|in this))?$/.exec(t);
  return what && !THIS.test(what[1]) ? { how: 'what', name: what[1] } : null;
}
const PUT_BACK = /^(?:put (?:it|that|this|the .{2,40}) back(?: in)?|bring (?:it|that) back|with (?:it|everything) again|back (?:in|as it was))$/;

module.exports = { LEVELS, ideaOf, wholeOf, levelIn, pairIn, partIn, putBack: (said) => PUT_BACK.test(plain(said)) };
