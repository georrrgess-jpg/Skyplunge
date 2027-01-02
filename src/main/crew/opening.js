'use strict';
// What people say before they come to the point: "Right, before the weekend:", "Ugh, I'm late,", "We're off to Porto from the
// ninth to the thirteenth of April.", "Two things.", "I'm going to keep writing here, so don't get in my way." None of it is
// something to do, and it may not hide that several things follow. It is taken off in front of the first order; each job is told
// the whole wish anyway, so the dates and reasons in it reach everybody (see `context` in ../parts/crew.js).
//
// Whoever says that they go on working here has asked for one thing with it: that nothing happens at their mouse.
const { clauses } = require('./clauses');

const PIECE = /((?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no|vs|etc))[.!?]+\s+|\s*[;:]\s+|\s*\.\.\.\s*|\s+[–—-]\s+|\s*,\s*(?:(?:so|and|but)\s+)*|\s+(?:so|and|but)\s+)/i;
const SIGH = /^(?:(?:right|ugh|argh|ah|oh|um+|uh|hm+|well|so|ok(?:ay)?|alright|all right|now|hey|hi|hello|bob|listen|look|good (?:morning|afternoon|evening)|phew|gosh|damn|sorry|quick(?:ly)?|anyway|here we go|let's (?:go|see|start)|busy day|lots to do)\s*)+$/i;
/** "Before the weekend", "for tomorrow", "a few things", "two things for the party". */
const HEADING = /^(?:(?:before|for|by|until|as for|about) (?:the |my |our )?(?:weekend|week|trip|party|meeting|holidays?|exam|test|evening|morning|afternoon|day|lunch|dinner|tomorrow|today|tonight|\w+day)|(?:just )?(?:a (?:few|couple(?: of)?)|some|two|three|four|five|six|several|\d) (?:\w+ )?(?:things|jobs|tasks|favou?rs)(?: (?:for (?:you|me|today|tomorrow|the \w+)|to do|please))*|here(?:'s| is| are) what i need|this is what i need|i need your help|i need (?:some|a little|a bit of) help)$/i;
/** How things stand with them. What they want, and what he is to do, is none of this. */
const STANDS = /^(?:(?:so|well|you know|anyway|right|now|today|tonight|tomorrow|(?:on |next |this )?\w+day|(?:next|this) (?:week|month|weekend)|after all|as you know|unfortunately|luckily|sadly)\s*,?\s+)*(?:i(?:'m| am|'ve| have|'ll| will)|we(?:'re| are|'ve| have|'ll| will)|he(?:'s| is| has)|she(?:'s| is| has)|they(?:'re| are|'ve| have)|it(?:'s| is| has)|there(?:'s| is| are)|that(?:'s| is)|(?:my|our|the) (?:[\w'-]+ ){0,3}?[\w-]+(?:'s| is| are| has| have| comes?| starts?| begins?| arrives?| wants?| needs?| broke| died| gets?)|i (?:just |still |really )?(?:got|get|have|had|need to (?:be|leave|go|finish|catch)|must|promised|forgot|slept|work|live|leave|start|can't|don't)|we (?:just |still )?(?:got|get|have|had|need to (?:be|leave|go|catch)|live|leave|start))\b/i;
/** What sounds like it and is a wish: "I'd like a poster", "I have to write a letter", "I need you to", "I want". */
const WANTS = /\b(?:want|(?:would|'d) (?:like|love|rather)|need(?! to (?:be|leave|go|finish|catch)\b)|(?:have|'ve got|got) to (?!be\b|leave\b|go\b|run\b|catch\b|finish\b)|wonder\w*|thinking (?:of|about)|looking for|searching for|trying to|supposed to|can you|could you|would you|will you|please|going to tell you|tell you|until i say|say go)\b/i;
const HOLD_ON = /\b(?:don't|do not) (?:do|start|begin) (?:anything|any of|it|yet)\b|\buntil i (?:say|tell)\b|\bwhen i say\b/i;
/** They go on at this computer themselves. */
const KEEPS = /\b(?:(?:i'm|i am|i'll|i will) (?:just )?(?:(?:going to|gonna) )?(?:keep|go on|carry on|continue|still) \w+|i(?:'m| am) (?:(?:still|busy) )?(?:typing|writing|working|playing|gaming|drawing|reading|watching|in a (?:call|meeting|game))|(?:don't|do not|without) (?:getting |get |you getting )?(?:in my way|disturb(?:ing)? me|bother(?:ing)? me|interrupt(?:ing)? me|tak(?:e|ing) (?:over )?(?:my|the) (?:mouse|screen|keyboard)|touch(?:ing)? (?:my|the) (?:mouse|screen|keyboard))|i need (?:my|the) (?:mouse|screen|keyboard|computer) myself)\b/i;
const KEEP_OUT = /^(?:(?:so|and|but|please|just)\s+)*(?:don't|do not) (?:get in my way|disturb me|bother me|interrupt me|take (?:over )?(?:my|the) (?:mouse|screen|keyboard)|touch (?:my|the) (?:mouse|screen|keyboard))(?: (?:please|meanwhile|while .*))?$/i;

const straight = (t) => String(t).replace(/[‘’]/g, "'");
let last = { text: null, found: null }; // the same words are looked at several times, one right after the other

/**
 * @param begins (piece) => whether it is something to do
 * @returns { text: without the opening, said: the opening or '', behind: whether nothing may happen at their mouse }
 */
function opening(text, begins) {
  if (last.text === text) return last.found;
  const plain = straight(text), none = { text, said: '', behind: false }, found = plain.length < 12 || HOLD_ON.test(plain) ? none : read(text, plain, begins);
  last = { text, found };
  return found;
}
function read(text, plain, begins) {
  const pieces = clauses(plain, PIECE), none = { text, said: '', behind: false };
  let at = 0, stated = false;
  for (let i = 0; i < pieces.length; i += 2) {
    const p = pieces[i].trim(), bare = p.replace(/^(?:(?:so|and|but|ok(?:ay)?|right|ugh|oh|well|hey|bob)[, ]+)+/i, '');
    if (p && !KEEP_OUT.test(p)) {
      if (begins(p) || begins(bare)) break;
      const says = STANDS.test(p) && !WANTS.test(p), rest = stated && !/[.!?;:]/.test(pieces[i - 1] || '') && !/^(?:to|can|could|would|will|please)\b/i.test(p) && p.split(' ').length < 9; // "... from the ninth, all five of us"
      if (!SIGH.test(p) && !HEADING.test(p) && !says && !rest) return none;
      stated ||= says;
    } else if (p) stated = true;
    at += pieces[i].length + (pieces[i + 1] || '').length;
  }
  // Nothing but an opening: then it is what they wanted to say.
  if (!at || at >= plain.length) return none;
  const said = text.slice(0, at).trim();
  return { text: text.slice(at), said, behind: KEEPS.test(straight(said)) };
}

const WHERE = /\b(?:to|in|for|at|near) (\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)((?: (?:from|between|on|in|until|over|this|next) [^.!?,;]{2,60})?)/u;
/**
 * "We're off to Porto from the ninth to the thirteenth of April. Find three hotels near the river": a search that names no place of its
 * own is about that one. Whoever looks things up begins with the words of his part, and not with what stands around it.
 */
function placed(part, said) {
  const m = WHERE.exec(said), trip = m && /\b(?:off to|going to|go to|trip|travel\w*|flying|fly|driving|holiday|visit\w*|staying|weekend in|days in|moving to|in)\b/i.test(said);
  return trip && !/(?<=\s)\p{Lu}\p{Ll}/u.test(part) && /\b(?:hotels?|flights?|trains?|restaurants?|caf[eé]s?|apartments?|rooms?|museums?|weather|things to do|sights?|bars?|shops?|tours?|parking|beach\w*|places?)\b/i.test(part) ? `${part}, ${/\b(?:flights?|trains?)\b/i.test(part) ? 'to' : 'in'} ${m[1]}${m[2]}` : part;
}

module.exports = { opening, placed };
