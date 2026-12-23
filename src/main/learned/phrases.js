'use strict';
// Whether they say that what Bob did was wrong, and what they say it should have been.
const { correction } = require('../sense/kind');
const { noNoise, apostrophes } = require('../language');

const START = /^(?:(?:hey|oh|ugh|um|well|sorry|bob|please|but|and|so|ok|okay|hmm)[\s,.!]+)+/i;
const NO = /^(?:(?:no+|nope|nah|wait)(?![\w'])[\s,.!;:-]*)+/i;
const THING = '(?:one|file|document|doc|folder|person|name|address|contact|page|site|tab|window|app|program|browser|sheet|spreadsheet|song|date|day|time|thing|picture|photo|email|account|button|place|way|version|column|row|cell|slide)';
// Nothing more than that it is wrong.
const BARE = new RegExp(`^(?:(?:that|this|it)(?:'s| is| was) (?:not (?:it|right|that|this|the (?:right )?${THING}|what i (?:wanted|asked(?: you)? for|meant|said|asked)(?: you to do)?)|(?:the )?wrong(?: ${THING})?|incorrect)|(?:the )?wrong(?: ${THING})?|not (?:that|this)(?: (?:one|${THING}))?|you (?:got|did|opened|picked|chose|clicked|took|sent|used|made) (?:it wrong|(?:that|the) wrong(?: (?:one|${THING}))?(?: again)?)|(?:that|it) (?:didn't|did not) work|not what i (?:asked(?: for)?|wanted|meant|said))$`, 'i');
// It is wrong, and here is how.
const FORGOT = /^you (?:forgot|missed|left out|skipped|didn't (?:do|add|include|send|save|finish|put)|did not (?:do|add|include|send|save|finish|put)|were supposed to|should have|should've|shouldn't have|weren't supposed to)\b.{3,}/i;
const SAID = /^(?:i (?:said|meant|wanted|asked for)|it should(?:'ve| have)? (?:be|been|say|go)|(?:that|it)(?:'s| is) supposed to)\b.{2,}/i;
const NOT_THAT = new RegExp(`^not (?:that|this|the)(?: [\\w-]+){0,4}?(?: ${THING})?[\\s,.;:-]+(?:the|an?|my|in|on|to|i (?:want|meant|mean))\\b.{2,}`, 'i');
const USE = /^(?:use|open|try|take|pick|choose|put|send|do|play|go) .{2,80} instead$/i;
// For good, or at least for the next time.
const NEXT = /^(?:(?:for )?next time|in (?:the )?future|from now on|the next time|for the future)\b[\s,:]*(.{3,})$/i;
const NEXT_LAST = /^(.{6,}?)[\s,]+(?:next time|from now on|in (?:the )?future|every time(?: from now on)?)$/i;
const NEVER = /^(?:(?:don't|do not|never)(?: (?:ever|you ever))? (.{2,80}?) again|stop (\w+ing .{2,80}))$/i;
const THAT = /^(?:do|doing|did|done) ?(?:that|this|it)$/i;
const LEARN = /^(?:learn from (?:that|this|it)|remember (?:that|this|it) for next time|remember how (?:i|to) (?:did|do) (?:that|this|it)|(?:and )?(?:get|do) it right next time)$/i;
const UNDO = /^(?:undo|reverse|revert|take back)(?: (?:that|this|it|what you did|everything(?: you did)?))?$|^(?:put|change) (?:it|that) back$/i;

const FINE = /^\W*(?:no+|nope|nah)?[\s,.!]*(?:thanks|thank you|cheers|no worries|no problem)\b/i; // "no thanks" is about an offer
const ASKS = /^(?:what|who|when|where|why|how|which|is|are|do|does|did|can|will|should)\b/i;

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
  // "That's the wrong file, I meant the one from May"
  const two = /^(.{3,60}?)[,.;:!-]+\s*(?:and )?(.{3,})$/.exec(rest);
  if (two && BARE.test(two[1].trim())) return { bare: false, to: order(two[2]) };
  if (NOT_THAT.test(rest)) return { bare: false, to: order(rest) };
  const c = correction(t);
  if (c && (c.firm || no)) return { bare: false, to: c.to };
  if (no && rest.length > 2 && !/^(?:thanks|thank you|worries|problem|need|i'm (?:good|fine)|(?:that|it|this)(?:'s| is| was| looks) (?:all|fine|okay|ok|good|great|right|correct|perfect|it for now)|not (?:now|yet|really)|don't|stop|wait|never ?mind|leave it|cancel)\b/i.test(rest)) return { bare: false, to: order(rest) };
  if (FORGOT.test(rest) || SAID.test(rest) || USE.test(rest)) return { bare: false, to: order(rest) };
  return null;
}
/** "I meant the one from May" to "the one from May" */
const order = (t) => t.replace(/^(?:i (?:said|meant|wanted|asked for|want|mean)|it should(?:'ve| have)? (?:be|been)|not [^,.;]{2,40}[,.;]+)\s+/i, '').replace(/ instead$/i, '').trim();

/** A rule for the next time, in their words, or ''. `that` is true when it only points at what he has just done. */
function rule(raw) {
  const t = plain(raw).replace(NO, '');
  if (t.length > 240 || ASKS.test(t)) return null;
  if (LEARN.test(t)) return { text: '', learn: true };
  const next = NEXT.exec(t) || NEXT_LAST.exec(t);
  if (next) return { text: next[1].trim(), that: false };
  const never = NEVER.exec(t);
  if (!never) return null;
  return { text: t, that: THAT.test(never[1] || never[2]) };
}

module.exports = { objection, rule, plain };
