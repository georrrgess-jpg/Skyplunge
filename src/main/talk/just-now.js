'use strict';
// "Shorter, please", right after an answer, means that answer and not the text in the window behind him. "Which one is
// cheaper", right after a comparison, means its table. Here such words are told from all others; ../parts/just-now.js knows
// what was said and made.

const flat = (s) => String(s).trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|so|um|uh|and|well|hm+|please|bob|sorry|wait|no|yes|yeah|thanks|great|cool)[ ,.!]+)*/i, '').replace(/^(?:can|could|would|will) you (?:please |just |maybe )?/i, '').replace(/^(?:i(?:'d| would) like you to|i want you to|just|maybe|now) /i, '').replace(/(?:[ ,]+(?:please|bob|thanks|thank you|for me|now|then|if you can))*[ .!?]*$/i, '');

const IT = '(?:that|it|this|your (?:last )?answer|what you (?:just )?said|the answer)';
const LANG = '(?:english|german|french|spanish|italian|portuguese|dutch|polish|russian|ukrainian|turkish|arabic|hebrew|hindi|chinese|mandarin|japanese|korean|swedish|norwegian|danish|finnish|greek|czech|romanian|hungarian|vietnamese|thai|latin|croatian|serbian|bulgarian)';
const HOW = `(?:(?:a (?:bit|little) |much |even |way |more )?(?:shorter|simpler|simply|clearer|clearly|briefer|slower|longer|easier)|more (?:simply|briefly|clearly|detailed)|differently|again|in (?:other|simple|simpler|plain|fewer|your own|a few|two|three|one) (?:words?|sentences?|terms)|in (?:one|a|two|three) (?:sentences?|words?)|in (?:plain |simple )?${LANG}|in (?:more|less) detail|like (?:i(?:'m| am| was| were)|you would to) (?:a )?(?:5|five|six|ten|twelve|kid|child|beginner|\\d+)(?:[- ]year[- ]old|years old)?|(?:for|to) (?:a|my|an) (?:child|kid|beginner|five[- ]year[- ]old|grandma|dummy|\\w+[- ]year[- ]old))`;

/** Words about how he speaks: they can be meant for nobody's text. */
const OF_HIS_WORDS = [
  new RegExp(`^(?:say|tell me|put|explain|phrase|word|give me|describe|answer) ${IT}(?: ${HOW})+$`, 'i'),
  new RegExp(`^(?:explain|say|answer)(?: ${HOW})+$`, 'i'),
  new RegExp(`^(?:like (?:i'm|i am|i was) (?:a )?(?:5|five|six|ten|child|kid)|in (?:other|simple|simpler|plain|fewer) (?:words|terms)|in (?:one|a) (?:sentence|word))$`, 'i'),
  /^(?:that|it)(?:'s| is| was) (?:(?:a (?:bit|little)|way|much|far|just|still) )*(?:too )?(?:long|complicated|short|hard to (?:follow|understand)|confusing|technical|much(?: at once)?|vague|abstract)$/i,
  /^(?:(?:give me|show me|do you have|have you got|got|name) )?(?:an?|another|one|some|a few) (?:(?:real|concrete|simple|good|quick|real-life|other|more) )*examples?(?: (?:of|for) (?:that|it|this))?$|^(?:like what|for example|such as)$/i,
  /^i (?:don't|didn't|do not|did not|still don't) (?:quite |really )?(?:get|understand|follow)(?: (?:that|it|this|you|a word))?$|^what do you mean(?: by that)?$/i,
  /^(?:tell me|say|give me) (?:a (?:bit|little) )?more(?: (?:about|on) (?:that|it|this))?$|^(?:more|in more) detail$|^go (?:deeper|into (?:more )?detail)$|^elaborate(?: on that)?$/i,
];
/** The same words would do for what is selected in a window. */
const OF_EITHER = [
  new RegExp(`^(?:make ${IT} )?(?:a (?:bit|little) |much |even )?(?:shorter|simpler|longer|clearer|briefer|less technical)$|^(?:shorten|simplify|summari[sz]e|sum up|rephrase|reword|paraphrase|expand) ${IT}$`, 'i'),
  new RegExp(`^(?:translate|put|turn) ${IT} (?:in)?to ${LANG}$|^(?:and |now )?in(?:to)? ${LANG}$`, 'i'),
  new RegExp(`^(?:(?:put|make|turn|give me) ${IT} )?(?:as|in|into) (?:a )?(?:(?:short|bulleted|numbered) )?(?:list|bullet points|bullets|steps|table)$`, 'i'),
];
const READ = new RegExp(`^(?:read|say|repeat) ${IT}(?: back| aloud| out loud| out| again| once more)*(?: to me)?$|^read (?:me )?(?:your|the) (?:last )?answer(?: back| again| aloud| out)*(?: to me)?$`, 'i');
const COPY = new RegExp(`^copy ${IT}(?: (?:to|into|on|onto) (?:the|my) clipboard)?$|^put ${IT} (?:on|in|into) (?:the|my) clipboard$`, 'i');
const NOTE = new RegExp(`^(?:put|save|write|add|keep|stick|jot|note|take)(?: down)? ${IT}(?: down)? (?:in(?:to)?|to|as|on) (?:my |a |the )?(?:sticky )?notes?$|^(?:make|take) (?:a )?note of ${IT}$|^(?:note|write|jot) ${IT} down$`, 'i');
const ONWARD = new RegExp(`^(?:e-?mail|send|mail|text|forward|message|write|put|paste|insert|type|add|save) ${IT} (?:to|in|into|as|at|here|down) .{0,80}|^(?:write|put|type|paste|insert) ${IT} (?:here|down|in here)$|^(?:write|draft|make) (?:an? )?(?:e-?mail|mail|letter|document|message)(?: to [\\w .'-]{2,40})? (?:with|from|out of|about) ${IT}$`, 'i');

/**
 * What a sentence wants of the answer that he has just given.
 * @returns null, or { what: 'reshape' | 'read' | 'copy' | 'note' | 'onward', sure } where `sure` is false when it could as
 * well be about a text in their window
 */
function ofAnswer(text) {
  const t = flat(text);
  if (!t || t.length > 120) return null;
  if (OF_HIS_WORDS.some((re) => re.test(t))) return { what: 'reshape', sure: true };
  if (READ.test(t)) return { what: 'read', sure: /\bback\b|\banswer\b|\bsaid\b/i.test(t) };
  const own = /\b(?:your (?:last )?answer|the answer|what you (?:just )?said)\b/i.test(t);
  if (COPY.test(t)) return { what: 'copy', sure: own };
  if (NOTE.test(t)) return { what: 'note', sure: own };
  if (OF_EITHER.some((re) => re.test(t))) return { what: 'reshape', sure: own };
  if (ONWARD.test(t)) return { what: 'onward', sure: own };
  return null;
}

// Questions that lean on a result, whatever it is.
const ON_RESULT = [
  /^(?:are you (?:really |quite |absolutely )?sure(?: about (?:that|this|it|the \w+))?|how sure are you(?: about (?:that|it))?|is (?:that|this|it) (?:really )?(?:right|true|correct|accurate|up to date|current|reliable)|(?:really|seriously))$/i,
  /^did you (?:really |actually )?(?:check|verify|look|read|consider|compare|double-check|include|think of)\b.{0,60}$/i,
  /^why (?:that|this|the \w+|not the \w+|did you (?:pick|choose|recommend|say|take|leave)|do you (?:recommend|prefer|say|think))\b.{0,50}$/i,
  /^what (?:did|have) you (?:leave|left|miss|missed|skip|skipped|ignored?|cut|exclude|excluded)(?: out)?$|^what(?:'s| is) missing$|^did you (?:leave|miss|skip|forget) (?:anything|something)(?: out)?$/i,
  /^what (?:should|do) i (?:have to |need to )?(?:watch|look) out for$|^(?:is there )?anything (?:i should|to) (?:know|watch out for|be careful (?:about|with)|worry about|keep in mind)$|^what(?:'s| is|'re| are) the (?:catch|downsides?|risks?|drawbacks?|cons|pros|pros and cons)$|^any (?:risks|downsides|drawbacks)$/i,
  /^(?:is|are|was|were|isn't|aren't) there (?:an?|any|some(?:thing)?|anything) (?:\w+ )?(?:\w+er|better|cheaper|else|other|similar|less \w+|more \w+)(?: (?:ones?|options?|alternatives?|choices?))?(?: .{0,30})?$|^(?:any|a|anything|something) (?:\w+er|better|cheaper) (?:ones?|options?)?$/i,
  /^(?:and |so )?which (?:one|of (?:them|these|those|the \w+)|(?:is|was|would|has|do|does|did)\b).{0,60}$/i,
  /^where (?:did|do) you (?:get|have|find|read) (?:that|this|it|them)(?: from)?$|^(?:what(?:'s| is| are|'re) (?:your|the) sources?|says who|according to whom)$/i,
  /^how (?:did you (?:do|make|get|find|decide|come up with|come to) (?:that|it|this|them)|come)$/i,
  /^(?:and )?what about (?:the )?.{2,40}$/i,
  /^what (?:else (?:did you (?:find|do|change|see)|is there|came up)|was the (?:cheapest|best|second|worst|first|last)\b.{0,30})$/i,
  /^(?:and )?(?:the|how much (?:is|was|are) the) (?:first|second|third|fourth|last|other|cheapest|most expensive|best) (?:ones?)?$/i,
];
const CHANGED = /^what (?:exactly )?(?:did|have) you (?:just )?(?:changed?|do|done|touch(?:ed)?)(?: (?:there|here|just now|exactly))?$/i;

const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const EVERYDAY = new Set('the and for with from this that what when your not one two three best price prices note notes result results source sources total name type size table monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tomorrow english google windows microsoft chrome word excel'.split(' '));
/** Names something that stands in the result: "does the Clara have Bluetooth". A name is a capital in the middle of a line, or what a row begins with. */
const names = (text, result) => {
  const there = new Set([...result.matchAll(/(?<=[\p{L}\p{N},:(] )\p{Lu}[\p{L}\p{N}-]{2,}/gu)].map((m) => plain(m[0])));
  for (const [, first] of result.matchAll(/^\|\s*([^|\n]{2,60})\|/gm)) for (const w of first.match(/[\p{L}\p{N}-]{3,}/gu) || []) there.add(plain(w));
  return (plain(text).match(/[\p{L}\p{N}-]{3,}/gu) || []).some((w) => !EVERYDAY.has(w) && there.has(w.replace(/'s$/, '')));
};

/** @returns whether it asks about the result: '' | 'about' | 'changed' */
function ofResult(text, result = '') {
  const t = flat(text);
  if (!t || t.length > 140) return '';
  if (CHANGED.test(t)) return 'changed';
  if (ON_RESULT.some((re) => re.test(t))) return 'about';
  return /^(?:who|what|when|where|which|why|how|is|are|was|were|does|did|do|has|have|can|could|would|will|should)\b/i.test(t) && !/\b(?:my|calendar|weather|e-?mails?|open|close|send|book|order|remind)\b|^do i have\b/i.test(t) && names(t, result) ? 'about' : '';
}

module.exports = { ofAnswer, ofResult };
