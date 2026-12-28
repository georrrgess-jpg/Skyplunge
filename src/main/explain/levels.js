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

const ASK = "(?:(?:can|could) (?:i|we|you) |(?:let me|let's|lets) |i(?:'d| would)? (?:want|like|love) to |i wanna )?", WHERE = '(?:in there|inside(?: of)?(?: (?:it|this|that|there|here))?)';
const PART = '(?:the |a |an |one of the |one )?(.{2,50}?)', TAIL = '(?: (?:a (?:bit|little) )?(?:closer|further|deeper|more closely|please|for me|now|then))*';
const INSIDE = [
  // "zoom into that", "zoom in on the compressor", "take me inside the cell", "open up the battery"
  `${ASK}(?:zoom|zoom right|go|look|step|dive|drill|peek|see|get|take me|bring me|fly)(?: (?:in|right in|straight in|down|deeper))? (?:into|inside(?: of)?|in to|in on|in at) ${PART}${TAIL}`, `${ASK}open(?: up)? ${PART}(?: up)?`,
  `(?:show me|let me see|see|let's see|i want to see|i'd like to see) (?:the inside|the insides|inside|what's inside|what is inside|what's in|the inner workings|a (?:close ?up|closer look))(?: of| at| into)? ${PART}`,
  // "what happens inside the valve?", "what's in the nucleus?", "what does the inside of a leaf look like?"
  `(?:so |but )?what(?:'s| is| goes| happens| does| do we find| do you find)(?: (?:really|actually|exactly))?(?: (?:going on|happening|there|on))? (?:inside(?: of)?|in|within) ${PART}`, `what does (?:the inside of|it look like (?:inside|in)) ${PART}(?: look like)?`, `how does (?:the |an? )?(.{2,50}?) (?:work|look) (?:on the )?inside`,
  // "more detail on the valve", "tell me more about the valve"
  `(?:${ASK}(?:go|get) )?(?:into )?(?:a (?:bit|little) )?more (?:detail|details|depth) (?:on|about|of|for|in) ${PART}`, `(?:tell me|show me|explain|say) (?:a (?:bit|little) )?more (?:about|of|on) ${PART}`, `(?:go|dig|get) (?:a (?:bit|little) )?(?:deeper|further) (?:into|on|in) ${PART}`,
].map((r) => new RegExp(`^(?:${r})$`));
const INSIDE_HERE = new RegExp(`^(?:${ASK}(?:zoom(?: right| further)? in (?:there|here)|(?:go|look|step|see|take me|show me|peek) (?:right |further )?(?:inside|in there|in here)|open (?:it|this|that)(?: up)?)|(?:i want to see |show me |let me see |so |but )?what(?:'s| is| goes| happens| does| it looks like)(?: (?:really|actually|exactly))?(?: (?:going on|happening|on))? ${WHERE}(?: look like)?|what(?:'s| is) in (?:it|this|that)|what does (?:it|this|that) look like (?:on the )?inside|how does (?:it|this|that) (?:work|look) (?:on the )?inside)${TAIL}$`);
/** What they want to see from the inside. @returns its name, '' for the one that is meant just now, or null */
function insideOf(t) {
  if (/^(?:go|zoom|look|get|take me) (?:in|into) (?:full |more |great |further )?(?:detail|depth)/.test(t)) return null;
  if (INSIDE_HERE.test(t)) return '';
  for (const re of INSIDE) {
    const m = re.exec(t)?.[1];
    if (m && !/^(?:detail|depth|me|my .*|mind|google|the .* app|.*\b(?:file|folder|app|window|website|tab|browser)s?)$/.test(m)) return m;
  }
  return null;
}

/** What they do with a part: "take the compressor away", "go into this", "what is this?" @returns { how: 'without' | 'deeper' | 'what', name: '' for the one they point at, here: they mean what is spoken of just now } or null */
function partIn(said) {
  const t = plain(said).replace(/^(?:and |now |so |ok |okay |then )+/, ''), THIS = /^(?:this|that|it|this (?:one|part|thing|bit)|that (?:one|part|thing|bit)|here)$/;
  const m = /^(?:what (?:happens|if|would happen)(?: (?:if|when))? )?(?:(?:i|we|you) )?(?:take|took|leave|left|remove|removed) (?:(?:away|out) )?(?:the )?(.{2,50}?)(?: (?:away|out|off))?$/.exec(t);
  if (m && (/\b(?:away|out|remove|removed)\b/.test(t))) return { how: 'without', name: THIS.test(m[1]) ? '' : m[1] };
  const into = insideOf(t);
  if (into !== null) return { how: 'deeper', name: THIS.test(into) ? '' : into, here: THIS.test(into) || !into };
  if (/^(?:what(?:'s| is| does)|tell me about|explain) (?:this|that)(?: (?:one|part|thing|bit))?(?: (?:here|do|for|doing))?$/.test(t)) return { how: 'what', name: '' };
  const what = /^what(?:'s| is| does| do| are) (?:the |a |an )?(.{2,50}?)(?: (?:do|for|again|here|in this))?$/.exec(t);
  return what && !THIS.test(what[1]) ? { how: 'what', name: what[1] } : null;
}
/** "Put it next to a plant cell", "versus a diesel" @returns what it is to stand beside, or '' */
const BESIDE = [/^(?:(?:can you |now )?(?:put|show|draw|see|set|place|hold)(?: me)? (?:it|this|that) (?:next to|beside|alongside|against|side by side with|together with)|(?:and )?(?:versus|vs)|(?:show me |put )?(?:it|this|that) (?:and|with) (?=.* side by side$)|split the (?:picture|screen|view) with|show me the difference (?:to|from|between (?:it|this|that) and)) (?:the |an? )?(.{2,60}?)(?: (?:side by side|next to (?:it|this|that)))?$/];
const besideIn = (said) => BESIDE.map((re) => re.exec(plain(said).replace(/\bvs\./, 'vs'))?.[1]).find(Boolean) || '';

const PUT_BACK = /^(?:put (?:it|that|this|the .{2,40}) back(?: in)?|bring (?:it|that) back|with (?:it|everything) again|back (?:in|as it was))$/;

module.exports = { LEVELS, ideaOf, wholeOf, levelIn, pairIn, partIn, besideIn, putBack: (said) => PUT_BACK.test(plain(said)) };
