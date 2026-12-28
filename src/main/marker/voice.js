'use strict';
// What is said to have a text marked, and to the marks once they are there.

const POLITE = /^(?:(?:hey|hi|ok|okay|oh|bob|please|now|so|and|well|can you|could you|would you|will you|i want you to|i'd like you to|let's)[, ]+)+/i;
const THING = '(?:sentences?|parts?|passages?|bits?|lines?|things?|points?|places?|stuff|text|words|statements?|paragraphs?|clauses?)';
const VERB = '(?:just )?(?:mark|highlight|underline|flag|point out|show me|find|light up)';
const KEY = '(?:important|key|main|crucial|relevant|essential|central|most important|critical|interesting)';
const PLACE = "(?: (?:for me|here|there|on (?:this|the|my) (?:page|screen|site|website|web page)|(?:in|of|from) (?:this|that|the|my) (?:open |current )?(?:article|page|text|contract|paper|document|pdf|report|post|agreement|file|lease|letter|study|window|word document|web page|website|terms|email|mail)|in what i(?:'m| am) reading|(?:in|of) what i(?:'m| am) reading(?: now)?|of it|in it|in here))*";
const PURPOSE = "(?:[,:]? (?:and )?(?:for|if|when|because|given that|considering|knowing that|since|with (?:the )?(?:question|purpose)|my question is|my purpose is|i want to know|i'm (?:looking|deciding|thinking)|to (?:help me )?(?:decide|find out|understand|know|see|answer|judge|check)|to|about|on) ?:? ?(.+))?";

const WHOLE = [
  new RegExp(`^${VERB}(?: me)?(?: (?:all|only|just))?(?: (?:of )?the| those| these| all the| the few)? ${THING}(?: (?:here|in (?:here|this|it)))? (?:that|which) (?:really |actually )?(?:matters?|count|are (?:really )?${KEY}|is ${KEY}|i (?:should|need to|must|have to) (?:know|read|see|notice)|i shouldn't miss)( (?:most|to me|for me))?${PLACE}${PURPOSE}$`, 'i'),
  new RegExp(`^${VERB}(?: me)?(?: (?:only|just|all))? (?:what(?:'s| is| really)?|whatever(?: is|'s)?|everything that(?:'s| is)?|anything that(?:'s| is)?) (?:really |actually )?(?:matters?|counts|${KEY})(?: (?:most|to me|for me))?()${PLACE}${PURPOSE}$`, 'i'),
  new RegExp(`^${VERB}(?: me)?(?: (?:all|only|just))?(?: (?:of )?the| all the| the few)? ${KEY} (?:${THING}|ideas?|facts?|messages?|claims?|arguments?)()${PLACE}${PURPOSE}$`, 'i'),
];
// The question itself says what is wanted.
const ANSWERS = [
  new RegExp(`^(?:mark|highlight|underline|flag)(?: me)? (?:the |all the )?${THING}? ?(?:that|which|where it) (?:answers?|says?|tells? me|explains?|deals? with|talks? about|speaks? (?:about|of)|concerns?) (.+?)${PLACE}$`, 'i'),
  new RegExp(`^(?:mark|highlight|underline|flag)(?: me)? (?:everything|anything|the ${THING}|all (?:the )?${THING}|what(?:ever)?(?: it says| is said)?) (?:about|on|concerning|regarding) (.+?)${PLACE}$`, 'i'),
];
const RISKS = new RegExp(`^(?:mark|highlight|underline|flag)(?: me)?(?: (?:only|just|all))?(?: the| all the| any)? (?:risks?|dangers?|catch(?:es)?|drawbacks?|downsides?|traps|pitfalls|problems|counter ?arguments?|what speaks against (?:it|this|that)|what's against it)${PLACE}$`, 'i');
const NUMBERS = new RegExp(`^(?:mark|highlight|underline|flag)(?: me)?(?: (?:only|just|all))?(?: the| all the| any)? (?:(?:important |key )?(?:numbers?|dates?|amounts?|deadlines?|figures|sums)(?:(?: and|,|, and) (?:the )?(?:numbers?|dates?|amounts?|deadlines?|figures|sums))*)${PLACE}$`, 'i');
const FILE = /^(.+?) (?:in|of|from) (?:the |my )?(?:file |document |pdf )?["“']?([^"”']{2,120}?\.(?:pdf|docx))["”']?((?: and save (?:it|them|that) (?:as|in|into) a copy)?)$/i;
const COPY = /^(?:(?:save|write|put|keep|store) (?:the |these |those |my )?(?:marks|highlights|them) (?:as (?:real )?highlights )?(?:in|into|to|as) a copy(?: of (?:it|the (?:file|pdf|document)))?|(?:make|save|give me) (?:me )?a (?:marked|highlighted) copy|(?:make|turn) (?:the marks|them) (?:into )?real highlights)$/i;

const NAMED = "(?:the |my |your |these |those |all (?:the |my )?)?(?:marks|marked (?:sentences|parts|passages|lines|bits)|highlights|markings)";
const FOLLOW = [
  [new RegExp(`^(?:(?:show|make|give me|i want|put|leave) )?(?:less|fewer|not (?:so|as|that) many) (?:marks|highlights)(?: please)?$|^mark less$|^(?:that's |there are |these are )?too many marks$|^only the most important (?:marks|ones)$`, 'i'), 'less', /^(?:less|fewer|too many|not so many|a bit less|a few less|less please|make it less)$/i],
  [/^(?:(?:show|make|give me|i want|put) )?(?:some |a few )?more (?:marks|highlights)$|^mark (?:some |a bit )?more$|^too few marks$/i, 'more', /^(?:more|some more|a bit more|a few more|more please|too few)$/i],
  [new RegExp(`^(?:show(?: me)?|mark|leave|keep|go back to) (?:all (?:of )?)?(?:${NAMED}|them all)(?: again)?$|^all (?:the )?marks(?: again)?$`, 'i'), 'normal', /^(?:all(?: of them)?(?: again)?|everything again|show (?:me )?(?:them )?all(?: again)?|normal|as before)$/i],
  [/^(?:show (?:me )?)?(?:only|just) the marks (?:about|for|on|with) (?:the )?(?:risks?|dangers)$/i, 'against', /^(?:show (?:me )?|mark |leave |keep )?(?:only|just) (?:the )?(?:risks?|dangers?|catch(?:es)?|drawbacks?|downsides?|counter ?arguments?|what speaks against (?:it|this)|arguments? against(?: it)?|warnings?)$/i],
  [/^(?:show (?:me )?)?(?:only|just) the marks (?:about|for|on|with) (?:the )?(?:numbers?|dates?)(?: and (?:dates?|numbers?))?$/i, 'number', /^(?:show (?:me )?|mark |leave |keep )?(?:only|just) (?:the )?(?:numbers?|dates?|amounts?|deadlines?|figures)(?: and (?:the )?(?:dates?|numbers?|amounts?|deadlines?))?$/i],
  [/^(?:show (?:me )?)?(?:only|just) the marks (?:about|for|on|with) (?:the )?answers?$/i, 'answer', /^(?:show (?:me )?|mark |leave |keep )?(?:only|just) (?:the |my )?(?:answers?|what answers (?:it|my question))(?: to my question)?$/i],
  [/^(?:show (?:me )?)?(?:only|just) the marks (?:about|for|on|with) (?:the )?main points?$/i, 'main', /^(?:show (?:me )?|mark |leave |keep )?(?:only|just) (?:the )?main points?$/i],
  [new RegExp(`^(?:read|tell|say)(?: me)?(?: out| aloud)? ${NAMED}(?: (?:out|to me|aloud|out loud|out to me))*$|^what (?:did you mark|are the marks|have you marked)$`, 'i'), 'read', /^read (?:them|those|these)(?: (?:out|to me|aloud|out loud|out to me))*$|^read (?:me )?(?:them|those)$/i],
  [new RegExp(`^copy ${NAMED}(?: (?:with (?:the )?link|for me|to (?:the )?clipboard))*$|^(?:put|get) ${NAMED} (?:on|in|to) (?:the |my )?clipboard$`, 'i'), 'copy', /^copy (?:them|those|these)(?: (?:with (?:the )?link|for me|to (?:the )?clipboard))*$/i],
  [/^(?:(?:go to|jump to|show(?: me)?|take me to) )?(?:the )?next (?:mark|highlight|marked (?:sentence|part|passage))$/i, 'next', /^(?:(?:go to|jump to|show(?: me)?) )?(?:the )?next(?: one)?$/i],
  [/^(?:(?:go to|jump to|show(?: me)?|take me to|back to) )?(?:the )?(?:previous|last|earlier) (?:mark|highlight|marked (?:sentence|part|passage))$|^(?:one )?mark back$/i, 'back', /^(?:(?:go to|jump to|show(?: me)?|back to) )?(?:the )?previous(?: one)?$|^(?:go )?one back$/i],
  [new RegExp(`^(?:clear|remove|delete|hide|take away|take off|get rid of|drop|dismiss|erase|undo) ${NAMED}(?: (?:again|away|off|now))?$|^(?:take|put) ${NAMED} (?:away|off)$|^(?:marks|highlights) (?:off|away)$|^no more marks$|^stop marking$`, 'i'), 'clear', /^(?:clear|remove|hide|take away) (?:them|those|these)(?: (?:all|again))?$|^take them (?:away|off)$/i],
];

const tidy = (s) => String(s || '').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/(?:,? (?:please|thanks|thank you|bob))+[.!?]*$/i, '').replace(/[.!?]+$/, '').replace(POLITE, '').trim();
const wish = (s) => String(s || '').replace(/^(?:me[,:]? ?|my (?:question|purpose)(?: is)?:? ?|the question (?:is|of)?:? ?)/i, '').trim().slice(0, 300);
const EMPTY = /^(?:me|it|this|that|us|now|later|here)?$/i;

/**
 * @param active there are marks to talk about, and they were spoken of a moment ago
 * @returns { act: 'mark', purpose, only, file, copy } | { act: 'less' | 'more' | …, sure } | { act: 'save' } | null
 */
function understand(text, { active = false } = {}) {
  if (typeof text !== 'string' || text.length > 420 || /\n/.test(text)) return null;
  let t = tidy(text), file = '', copy = false;
  for (const [named, act, bare] of FOLLOW) {
    if (named.test(t)) return { act, sure: true };
    if (active && bare.test(t)) return { act, sure: false };
  }
  if (COPY.test(t)) return { act: 'save' };
  const m = FILE.exec(t);
  if (m) [, t, file] = m, (copy = !!m[3]);
  else if (/ and save (?:it|them|that) (?:as|in|into) a copy$/i.test(t)) copy = true, t = t.replace(/ and save .+$/i, '');
  const more = { ...(file && { file }), ...(copy && { copy }) };
  if (RISKS.test(t)) return { act: 'mark', purpose: '', only: 'against', ...more };
  if (NUMBERS.test(t)) return { act: 'mark', purpose: '', only: 'number', ...more };
  for (const way of WHOLE) {
    const found = way.exec(t);
    if (!found) continue;
    const why = wish(found[2]);
    return { act: 'mark', purpose: EMPTY.test(why) ? '' : why, only: '', ...more };
  }
  for (const way of ANSWERS) {
    const found = way.exec(t);
    // "Highlight the word about here" is not a wish of this kind; a question has two words at least, or is about one thing.
    if (found && !EMPTY.test(found[1]) && !/^["“].*["”]$/.test(found[1])) return { act: 'mark', purpose: wish(found[1]), only: '', ...more };
  }
  return null;
}

module.exports = { understand };
