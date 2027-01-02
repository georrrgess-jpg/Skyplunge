'use strict';
// What people say before they come to the point: "Right, before the weekend:", "Ugh, I'm late,", "We're off to Porto from the
// ninth to the thirteenth of April.", "Two things.", "I'm going to keep writing here, so don't get in my way." None of it is
// something to do, and it may not hide that several things follow. It is taken off in front of the first order, and `tells` says
// whether it is what the jobs are about: then each of them is told the whole wish (see `context` in ../parts/crew.js), and where the
// words behind it leave a doubt nothing is taken apart at all (see ./wishes.js and ./made.js).
//
// Whoever says that they go on working here has asked for one thing with it: that nothing happens at their mouse.
const { clauses } = require('./clauses');
const { isWhy } = require('../talk/reason');

const PIECE = /((?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no|vs|etc))[.!?]+\s+|\s*[;:]\s+|\s*\.\.\.\s*|\s+[–—-]\s+|\s*,\s*(?:(?:so|and|but)\s+)*|\s+(?:so|and|but)\s+)/i;
const SIGH = /^(?:(?:right|ugh|argh|ah|oh|um+|uh|hm+|well|so|ok(?:ay)?|alright|all right|now|hey|hi|hello|bob|listen|look|good (?:morning|afternoon|evening)|phew|gosh|damn|sorry|quick(?:ly)?|anyway|here we go|let's (?:go|see|start)|busy day|lots to do)\s*)+$/i;
/** "Before the weekend", "for tomorrow", "a few things", "two things for the party". */
const HEADING = /^(?:(?:before|for|by|until|as for|about) (?:the |my |our )?(?:weekend|week|trip|party|meeting|holidays?|exam|test|evening|morning|afternoon|day|lunch|dinner|tomorrow|today|tonight|\w+day)|(?:just )?(?:a (?:few|couple(?: of)?)|some|two|three|four|five|six|several|\d) (?:\w+ )?(?:things|jobs|tasks|favou?rs)(?: (?:for (?:you|me|today|tomorrow|(?:the|my|our|this) (?:[\w'-]+ ){0,2}[\w-]+)|to do|please))*|here(?:'s| is| are) what i need|this is what i need|i need your help|i need (?:some|a little|a bit of) help)$/i;
/** How things stand with them. What they want, and what he is to do, is none of this. */
const STANDS = /^(?:(?:so|well|you know|anyway|right|now|today|tonight|tomorrow|(?:on |next |this )?\w+day|(?:next|this) (?:week|month|weekend)|after all|as you know|unfortunately|luckily|sadly)\s*,?\s+)*(?:i(?:'m| am|'ve| have|'ll| will)|we(?:'re| are|'ve| have|'ll| will)|he(?:'s| is| has)|she(?:'s| is| has)|they(?:'re| are|'ve| have)|it(?:'s| is| has)|there(?:'s| is| are)|that(?:'s| is)|(?:my|our|the) (?:[\w'-]+ ){0,3}?[\w-]+(?:'s| is| are| has| have| comes?| starts?| begins?| arrives?| wants?| needs?| broke| died| gets?)|i (?:just |still |really )?(?:got|get|have|had|need to (?:be|leave|go|finish|catch)|must|promised|forgot|slept|work|live|leave|start|can't|don't)|we (?:just |still )?(?:got|get|have|had|need to (?:be|leave|go|catch)|live|leave|start))\b/i;
/** "The wifi drops every evening", "our tap drips": something of theirs does something, in the word that only things and other people have. */
const DOES = /^(?:[Mm]y|[Oo]ur|[Tt]he|[Hh]is|[Hh]er|[Tt]heir) (?:[\p{L}'-]+ ){1,3}(?!(?:as|is|was|has|this|its|his|plus|us|yes|always|sometimes|perhaps)\b)[\p{Ll}'-]{2,}[^s\W]s(?: |$)/u;
/** What sounds like it and is a wish: "I'd like a poster", "I have to write a letter", "I need you to", "I want". */
const WANTS = /\b(?:want|(?:would|'d) (?:like|love|rather)|need(?! to (?:be|leave|go|finish|catch)\b)|(?:have|'ve got|got) to (?!be\b|leave\b|go\b|run\b|catch\b|finish\b)|wonder\w*|thinking (?:of|about)|looking for|searching for|trying to|supposed to|can you|could you|would you|will you|please|going to tell you|tell you|until i say|say go)\b/i;
const HOLD_ON = /\b(?:don't|do not) (?:do|start|begin) (?:anything|any of|it|yet)\b|\buntil i (?:say|tell)\b|\bwhen i say\b/i;
/** They go on at this computer themselves. */
const KEEPS = /\b(?:(?:i'm|i am|i'll|i will) (?:just )?(?:(?:going to|gonna) )?(?:keep|go on|carry on|continue|still) \w+|i(?:'m| am) (?:(?:still|busy) )?(?:typing|writing|working|playing|gaming|drawing|reading|watching|in a (?:call|meeting|game))|(?:don't|do not|without) (?:getting |get |you getting )?(?:in my way|disturb(?:ing)? me|bother(?:ing)? me|interrupt(?:ing)? me|tak(?:e|ing) (?:over )?(?:my|the) (?:mouse|screen|keyboard)|touch(?:ing)? (?:my|the) (?:mouse|screen|keyboard))|i need (?:my|the) (?:mouse|screen|keyboard|computer) myself)\b/i;
const KEEP_OUT = /^(?:(?:so|and|but|please|just)\s+)*(?:don't|do not) (?:get in my way|disturb me|bother me|interrupt me|take (?:over )?(?:my|the) (?:mouse|screen|keyboard)|touch (?:my|the) (?:mouse|screen|keyboard))(?: (?:please|meanwhile|while .*))?$/i;

/** "Stick them together", "drop the rows": whatever is done there, it is no more of what they have said before, even if nobody here knows the word. */
const DEED = /^(?!(?:near|in|on|at|from|to|by|with|without|under|over|for|around|about|between|all|both|not|only|maybe|probably|close|next|of|until|till|after|before|during|since|plus|including|no|as|like|up|half|one|two|three)\b)[\p{L}'-]+ (?:them|it|the|my|our|their|his|her|all|every|each|an?|this|that|these|those|everything|up|out|together|off|away)\b/iu;

const straight = (t) => String(t).replace(/[‘’]/g, "'");
/** "My flight was cancelled" in any other words. What ought to be so is a wish, "the lights should be off", and praise is about what is there already. */
const HAPPENED = (p) => isWhy(p) && !/^(?:i|we) (?:\w+ )?(?:like|love|enjoy|prefer|hate)d?\b|\b(?:should|must|may|might|can|could|would|shall)\b/i.test(p);
const last = new WeakMap(); // the same words are looked at several times, one right after the other, by those who each have their own idea of an order

/**
 * @param begins (piece) => whether it is something to do
 * @returns { text: without the opening, said: the opening or '', tells: whether it says what the rest is about, behind: whether nothing may happen at their mouse }
 */
function opening(text, begins) {
  const before = last.get(begins);
  if (before?.text === text) return before.found;
  const plain = straight(text), none = { text, said: '', tells: false, behind: false }, found = plain.length < 12 || HOLD_ON.test(plain) ? none : read(text, plain, begins);
  last.set(begins, { text, found });
  return found;
}
function read(text, plain, begins) {
  const pieces = clauses(plain, PIECE), none = { text, said: '', tells: false, behind: false };
  let at = 0, stated = false, tells = false;
  for (let i = 0; i < pieces.length; i += 2) {
    const p = pieces[i].trim(), bare = p.replace(/^(?:(?:so|and|but|ok(?:ay)?|right|ugh|oh|well|hey|bob)[, ]+)+/i, '');
    if (p && !KEEP_OUT.test(p)) {
      if (begins(p) || begins(bare)) break;
      const says = (STANDS.test(p) || HAPPENED(p) || DOES.test(p)) && !WANTS.test(p), rest = stated && !/[.!?;:]/.test(pieces[i - 1] || '') && !/^(?:to|can|could|would|will|please)\b/i.test(p) && p.split(' ').length < 9 && !DEED.test(p); // "... from the ninth, all five of us"
      if (!SIGH.test(p) && !HEADING.test(p) && !says && !rest) return none;
      stated ||= says;
      tells ||= (says && !KEEPS.test(p)) || (HEADING.test(p) && /\b(?:for|about) (?!you\b|me\b|today\b|tomorrow\b)/i.test(p));
    } else if (p) stated = true;
    at += pieces[i].length + (pieces[i + 1] || '').length;
  }
  // Nothing but an opening: then it is what they wanted to say.
  if (!at || at >= plain.length) return none;
  const said = text.slice(0, at).trim();
  return { text: text.slice(at), said, tells, behind: KEEPS.test(straight(said)) };
}

/** "Grandpa turns eighty in March, find …": what a shorter reading of a sentence has left out in front of a comma, when it is more than a greeting or a please. */
function inFront(text, reading) {
  const flat = (t) => straight(t).toLowerCase().replace(/[.!?\s]+$/, ''), all = flat(text), at = all.lastIndexOf(flat(reading));
  const front = at > 0 && /[,;:.!?…–-]\s*(?:(?:so|and|but|then|now)\s+)?$/.test(all.slice(0, at)) ? all.slice(0, at).replace(/^(?:[a-z']+\s*[,!]\s*)+/, '').trim() : '';
  return front.split(/\s+/).length > 2 && !/\b(?:you|your|please|bob|thanks?)\b/.test(front) && !HEADING.test(front.replace(/\W+$/, '')) && !SIGH.test(front.replace(/\W+$/, '')) ? front : '';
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

module.exports = { opening, inFront, placed, WHERE };
