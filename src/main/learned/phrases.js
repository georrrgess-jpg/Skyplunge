'use strict';
// Whether they say that what Bob did was wrong, and what they say it should have been.
const { correction } = require('../sense/kind');
const { noNoise, apostrophes } = require('../language');

const START = /^(?:(?:hey|oh|ugh|um|well|sorry|bob|please|but|and|so|ok|okay|hmm)[\s,.!]+)+/i;
const NO = /^(?:(?:no+|nope|nah|wait)(?![\w'])[\s,.!;:-]*)+/i;
const THING = '(?:one|file|document|doc|folder|person|name|address|contact|page|site|tab|window|app|program|browser|sheet|spreadsheet|song|date|day|time|thing|picture|photo|email|account|button|place|way|version|column|row|cell|slide)';
// Nothing more than that it is wrong.
const BARE = new RegExp(`^(?:(?:that|this|it)(?:'s| is| was) (?:not (?:it|right|that|this|the (?:right )?${THING}|what i (?:wanted|asked(?: you)? for|meant|said|asked)(?: you to do)?)|(?:the )?wrong(?: ${THING})?|incorrect)|(?:the )?wrong(?: ${THING})?|not (?:that|this)(?: (?:one|${THING}))?|you (?:got|did|opened|picked|chose|clicked|took|sent|used|made) (?:it wrong|(?:that|the) wrong(?: (?:one|${THING}))?(?: again)?)|(?:that|it) (?:didn't|did not) work|you(?:'re| are) wrong|(?:that|this|it) (?:isn't|wasn't|is still not|still isn't) (?:it|right|correct|what i (?:wanted|asked(?: you)? for|meant|said|asked)|the (?:right )?${THING})|(?:(?:that|this|it)(?:'s| is) )?still (?:wrong|not (?:it|right|correct|what i (?:wanted|asked for|meant))|(?:the )?wrong ${THING})|(?:that|this|it)(?:'s| is| was) not correct|i (?:didn't|did not|never) (?:want|ask for|say|mean) (?:that|this|it)|not what i (?:asked(?: for)?|wanted|meant|said))$`, 'i');
// It is wrong, and here is how.
const FORGOT = /^you (?:forgot|missed|left out|skipped|didn't (?:do|add|include|send|save|finish|put)|did not (?:do|add|include|send|save|finish|put)|were supposed to|should have|should've|shouldn't have|weren't supposed to)\b.{3,}/i;
const SAID = /^(?:i (?:said|meant|wanted|asked for|(?:already |just )?told you(?: not)?(?: to)?)|(?:it |that )?should(?:'ve| have)? (?:be|been|say|go)|(?:it|that)(?:'s| is| was) supposed to)\b.{2,}/i;
const HOPES = /^(?:it |that )?should be (?:sunny|rain\w*|snow\w*|warm|cold|nice|fine|fun|easy|ready|open|there|here|ok|okay|enough|possible)\b/i; // is no word on what he did
const PARTS = 'spelling|order|amount|number|total|colou?r|title|size|font|format|formatting|subject|text|greeting|currency|language|tone|link|address|time|date|day|name|price|unit|units|font size|column|row|heading';
const OFF = new RegExp(`^(?:the|your|its) (?:${PARTS})s? (?:(?:is|are|was|were)(?: still)?(?: (?:spelled|written))?|(?:is|are) in) (?:wrong|incorrect|off|not right|the wrong .{2,30})$`, 'i');
const YOU = new RegExp(`^you (?:misspelled|mixed up|swapped|mistyped|cut off) .{2,60}$|^you (?:got|spelled|wrote|typed) (?:the |my |his |her |their )?.{2,40} wrong$|^you (?:sent|put|wrote|typed|saved|moved|pasted|added|did|set|copied) (?:it|that|this|them|the .{2,30}) (?:to|in|into|on|for|at|with|as) the wrong .{2,30}$`, 'i');
const TOO = /^(?:(?:that|this|it)(?:'s| is| was) )?(?:still )?(?:way |much |a bit |a little |far )?too (?:long|short|big|small|formal|casual|stiff|friendly|detailed|vague|wordy|simple|complicated|technical|many .{2,20})(?:(?:[,.;:-]+ ?|(?= (?:make|keep|cut|shorten)\b) )(?:and )?(.{3,}))?$/i;
const PARTLY = /^(?:(?:that's |that is )?(?:almost|nearly|close|close enough|not quite|not bad)[\s]*,|that's (?:almost|nearly) (?:it|right),?|good,) ?(?:but|only) (?!don't|do not|thanks).{4,}/i;
const OTHER_WAY = /^(?:(?:that|this|it)(?:'s| is) )?(?:backwards|(?:the )?(?:other|wrong) way (?:a)?round|upside down|in the wrong order)$/i;
const NAMES_IT = /^(?:not (?:him|her|them|\p{Lu}[\p{L}.' -]{1,30}|\d[\d.,:]*)|wrong \p{Lu}[\p{L}.' -]{1,30})[,.;] (?:[Ii] (?:mean|meant) )?(.{2,60})$|^((?:\p{Lu}|\d)[\p{L}\d.,:' -]{0,40}),? not (?:\p{Lu}|\d)[\p{L}\d.,:' -]{0,30}$/u;
const NOT_THAT = new RegExp(`^not (?:that|this|the)(?: [\\w-]+){0,4}?(?: ${THING})?[\\s,.;:-]+(?:the|an?|my|in|on|to|i (?:want|meant|mean))\\b.{2,}`, 'i');
const USE = /^(?:use|open|try|take|pick|choose|put|send|do|play|go) .{2,80} instead$/i;
// For good, or at least for the next time.
const NEXT = /^(?:(?:for )?(?:the )?next time(?: i (?:ask|say|want|do)(?: you)?(?: for)?(?: (?:this|that|it))?)?|in (?:the )?future|from now on|for the future|(?:every|each) time i (?:ask|say|want|do)(?: you)?(?: for)?(?: (?:this|that|it))?|when(?:ever)? i (?:ask|say|want|do)(?: you)?(?: for)? (?:this|that|it))\b(?![\s,:]*(?:i|we|he|she|they)(?:'ll| will| see| go| am| meet| have)\b)[\s,:]*(.{3,})$/i;
const DEEDS = '(?:use|open|do|save|send|put|make|write|ask|check|start|include|add|keep|give|answer|call|say|show|sort|name|sign|format|round|leave|begin|print|translate|read|close|pick|choose|take|set|convert)';
// Only when it points at what he has just done: "always use Chrome" is about everything.
const ALWAYS = new RegExp(`^(?:you (?:should|must) |i want you to )?((?:always|never) ${DEEDS}\\b(?=.*\\b(?:it|this|that|these|those|them)\\b).{3,})$`, 'i');
const WANT = /^(?:remember )?(?:that )?(i (?:always )?(?:want|like|prefer|need) (?:it|this|that|them|these|those) .{3,})$/i;
const SO = /^(?:(?:please )?(?:always |keep )?(?:do|doing) (?:it|that|this) (?:(?:exactly |just )?(?:like|the same as) (?:this|that)|this way|that way|the same way)(?: (?:every time|always|from now on|next time|again next time|in (?:the )?future))?|that's (?:how|the way) i (?:want|like) (?:it|that|this)(?: done)?(?: (?:every time|always|from now on|next time))?)$/i;
const NEXT_LAST = /^(.{6,}?)[\s,]+(?:next time|from now on|in (?:the )?future|every time(?: from now on)?)$/i;
const NEVER = /^(?:(?:don't|do not|never)(?: (?:ever|you ever))? (.{2,80}?) again|(?:don't|do not) (?:ever|you ever) (.{2,80}?)(?: again)?|stop ((?:opening|using|asking|saying|doing|adding|sending|putting|making|writing|calling|closing|changing|moving|clicking|suggesting|repeating|showing|switching|deleting|saving|starting) .{2,80}))$/i;
const PRAISE = /^(?:(?:perfect|great|good|nice|lovely|exactly|yes|yeah|yep|super|excellent|thanks|thank you|love it|that's (?:it|right|perfect|great|good|better|correct))[\s,.!:;-]+(?:and |now )?)+/i;
const THAT = /^(?:do|doing|did|done) ?(?:that|this|it)$/i;
const LEARN = /^(?:learn (?:from )?(?:that|this|it)|remember (?:that|this|it) for next time|remember how (?:i|to) (?:did|do) (?:that|this|it)|(?:and )?(?:get|do) it right next time)$/i;
const UNDO = /^(?:undo|reverse|revert|take back)(?: (?:that|this|it|what you did|everything(?: you did)?))?$|^(?:put|change|set|bring|switch|turn) (?:it|that|this|them|everything) back(?: (?:to )?(?:the way|how|as|like) (?:it|they|that) (?:was|were|had been)(?: before)?)?$/i;

const FINE = /^\W*(?:no+|nope|nah)?[\s,.!]*(?:thanks|thank you|cheers|no worries|no problem)\b/i; // "no thanks" is about an offer
const ASKS = /^(?:what|who|when|where|why|how|which|is|are|do (?:i|you|we|they|my|the|people)|does|did|can|will|should)\b/i;

const plain = (raw) => noNoise(apostrophes(String(raw).replace(/[‘’]/g, "'"))).replace(/^\W+/, '').replace(/[\s.!?,]+$/, '').replace(/[\s,]+(?:please|bob|thanks)$/i, '').replace(START, '').trim();

/**
 * @returns null when it is no such thing, else { bare: true when they do not say what it should be, to: what it should be, as an order
 *          of its own if it is one, undo: true when they only took it back }
 */
function objection(raw) {
  const t = plain(raw);
  if (!t || t.length > 300 || FINE.test(String(raw).trim())) return null;
  if (UNDO.test(t)) return { bare: true, undo: true, to: '' };
  const no = NO.test(t), rest = t.replace(NO, '');
  if (no && !rest) return { bare: true, to: '' };
  if (BARE.test(rest)) return { bare: true, to: '' };
  if (OTHER_WAY.test(rest)) return { bare: false, to: 'the other way round' };
  const named = NAMES_IT.exec(rest), long = TOO.exec(rest);
  if (named) return { bare: false, to: (named[1] || named[2]).replace(/[\s,]+$/, '') };
  if (long) return { bare: false, to: long[1] ? order(long[1]) : rest };
  if (OFF.test(rest) || YOU.test(rest) || PARTLY.test(rest)) return { bare: false, to: rest.replace(/^.{0,30}?,? (?:but|only) /i, '').replace(/^i (?:wanted|meant|want) /i, '') };
  // "That's the wrong file, I meant the one from May"
  const two = /^(.{3,60}?)[,.;:!-]+\s*(?:and )?(.{3,})$/.exec(rest);
  if (two && BARE.test(two[1].trim())) return { bare: false, to: order(two[2]) };
  if (HOPES.test(rest)) return null;
  if (NOT_THAT.test(rest)) return { bare: false, to: order(rest) };
  const c = correction(t);
  if (c && (c.firm || no)) return { bare: false, to: c.to };
  if (no && rest.length > 2 && !/^(?:thanks|thank you|worries|problem|need|i'm (?:good|fine)|(?:that|it|this)(?:'s| is| was| looks) (?:all|fine|okay|ok|good|great|right|correct|perfect|it for now)|not (?:now|yet|really)|don't|stop|wait|never ?mind|leave it|cancel|idea|clue|way|doubt|wonder|matter|more|one|longer|sound|internet|reason|rush|hurry|kidding|big deal|biggie|go ahead|you can|keep going|carry on|go on)\b/i.test(rest)) return { bare: false, to: order(rest) };
  if (FORGOT.test(rest) || SAID.test(rest) || USE.test(rest)) return { bare: false, to: order(rest) };
  return null;
}
/** "I meant the one from May" to "the one from May" */
const order = (t) => t.replace(/^(?:i (?:said|meant|wanted|asked for|want|mean|(?:already |just )?told you(?: to)?)|(?:it |that )?should(?:'ve| have)? (?:be|been)|not [^,.;]{2,40}[,.;]+)\s+/i, '').replace(/ instead$/i, '').trim();

/** A rule for the next time, in their words, or ''. `that` is true when it only points at what he has just done, `right` when he did it as they want it. */
function rule(raw) {
  const t = plain(raw).replace(NO, '').replace(PRAISE, '');
  if (t.length > 240 || ASKS.test(t)) return null;
  if (LEARN.test(t)) return { text: '', learn: true };
  if (SO.test(t)) return { text: '', right: true };
  const next = NEXT.exec(t) || NEXT_LAST.exec(t);
  if (next) return { text: next[1].trim(), that: false };
  const never = NEVER.exec(t);
  if (never) return { text: t, that: THAT.test(never[1] || never[2] || never[3]) };
  const always = ALWAYS.exec(t) || (/\balways\b|^remember\b/i.test(t) && WANT.exec(t));
  return always ? { text: always[1].trim(), that: false } : null;
}

// --- whether there is something to learn from it ------------------------------------------------
/** How an answer is to be: that holds for the next one as well. What it says is no matter of wishes. */
const FORM = /\b(?:shorter|longer|brief(?:er|ly)?|simpler|slower|simple words|plain(?:er)? (?:words|english)|easy words|too (?:long|short|formal|casual|stiff|technical|complicated|detailed|wordy|vague|simple)|in (?:euros?|dollars?|pounds|metric|miles|kilomet(?:er|re)s?|celsius|fahrenheit|kilos?|grams|cups|bullet points|bullets|numbers|one (?:sentence|word|line)|(?:two|three|four|five) (?:sentences|words|lines|steps)|german|english|french|spanish|italian|dutch|turkish|polish|portuguese|a (?:list|table))|(?:as|with) (?:a (?:list|table)|bullet points|examples?|numbers|steps|sources?)|more (?:formal|casual|detail(?:ed)?|friendly)|less (?:formal|detail(?:ed)?|technical)|without (?:the )?(?:introduction|small talk|disclaimers?|jargon)|just the (?:answer|number|result)|don't (?:repeat|read out|explain|spell))\b/i;
/** He was wrong, in what he did or in how he understood them. An addition, a change of mind or a choice between two is none of it. */
const AT_FAULT = /\b(?:i (?:said|meant|mean|wanted|asked for|(?:already |just )?told you)|not like (?:that|this)|wrong|incorrect|misspelled|mixed up|backwards|upside down|(?:is|was|were) supposed to|you (?:forgot|missed|left out|skipped|misread|misheard|didn't|did not|should have|should've|shouldn't have)|(?:isn't|wasn't|is not|was not|'s not|not) what i|too (?:long|short|big|small|formal|casual|stiff|friendly|detailed|vague|wordy|simple|complicated|technical)|next time|always|never|every time)\b/i;
/** What he was to find or to open: with the wrong one he has taken the name for something else. */
const TO_FIND = /^(?:(?:please|can you|could you|hey|bob|now)[ ,]+)*(?:open|get|find|bring up|pull up|show|go to|launch|switch to|fetch|look up|start|play|use)\b/i;
const POINTING = /^(?:(?:good|okay|ok|now|please|and|so|yes|great|perfect)[ ,]+)*(?:\w+ ){1,2}?(?:it|this|that|these|those|them|one|all)(?: (?:now|please|here|there|away|off|up|down|out))*$/i;
/**
 * @param wrong what objection() has made of it  @param ask what he was asked  @param chat whether he had answered and not done something
 * @returns whether the next time should be different because of it
 */
function teaches(raw, wrong, { ask = '', chat = false } = {}) {
  const t = plain(raw);
  if (chat) return FORM.test(t);
  if (POINTING.test(plain(ask))) return false; // "send it", "close this": the next time it is about something else
  if (/^(?:\W*(?:oh|no|nah|um),? )*(?:wait|actually)\b/i.test(t) && !AT_FAULT.test(t)) return false;
  if (wrong.bare || AT_FAULT.test(t) || FORM.test(t)) return true;
  return TO_FIND.test(plain(ask)) && !/^nah\b/i.test(t) && (TO_FIND.test(wrong.to) || /\bone\b|,? not\b/i.test(t) || /^(?:the |my )?[\p{L}\d][\p{L}\d .'-]{1,40}$/u.test(wrong.to));
}

module.exports = { objection, rule, plain, teaches, FORM };
