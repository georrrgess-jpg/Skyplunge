'use strict';
// What people add while something is being made for them, or right after: "oh, and use our template, it's on the desktop", "and
// leave the prices out", "it should be A3", "doors at eight", "the flea market page, can the tables be six euros instead?". None of
// it names a job the way ./aware.js and ./whose.js need it, so each of these went to the large model with a picture of the screen,
// which did not even know the one who makes the thing.
//
// Asked last of all: whatever somebody else on this PC understands is theirs.
const { by } = require('./whose');
const { HANDED } = require('./aware');

const straight = (s) => String(s).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const MORE = /^(?:(?:oh|ah|and|also|plus|but|or|wait|actually|by the way|one more thing|sorry|so|ok(?:ay)?|hey|bob|please)\b[, :.]*|(?:yes|no)\s*[,.:]\s*)+/i;
/** Verbs of a change that need the thing that is there; "write", "find" and "send" begin something new. */
const CHANGES = /^(?:please |maybe |just |can you |could you )*(?:leave (?:the |out |all |off |my |our |any )|leave [\w' ]+ out\b|take (?:out|off|away) |drop the |lose the |use (?:the|our|my|a|an|this|that|more|less|only|some)\b|keep (?:it|the|them|everything)\b|add (?:a|an|the|some|our|my|that|in)\b|put (?:a|an|the|our|my|in|some|that|them|it)\b|(?:without|with|no|not|only|more|less|fewer) |make (?:it|the|them|that|everything) |change (?:it|the|that) |mention |include |say (?:that|in)\b|write (?:it|that|them|the \w+) (?:in|on|as|above|below|smaller|bigger|larger)\b|don't (?:put|use|write|mention|forget|show|make)\b|swap |replace |move the |round |cent(?:er|re) |align )/i;
const SHOULD = /^(?:it|they|that|the [\p{L}' -]{2,40}?|all [\p{L}' ]{2,30}?|everything) (?:should(?:n't| not)?|must(?:n't| not)?|needs? to|has to|have to|can't|cannot|may|can|could) (?:be|have|say|look|fit|go|stand|come|use|show|start|end|only|also|not)\b/iu;
/** "The flea market page, can the tables be six euros instead?" */
const NAMED = /^(?:(?:about|for|on|in) )?((?:the|my|our|that|this) [\p{L}\d' -]{2,50}?)(?: (?:you (?:made|did|wrote|built)(?: (?:me|for me|us|for us))?|from (?:before|earlier|just now)))?\s*[,:–-]\s+(.+)$/iu;
const WISHES = /^(?:(?:can|could|should|may|must) (?:the|it|they|there|we|you|i)\b|i(?:'d| would) (?:like|prefer|rather)|i want\b|please\b|make\b|it(?:'s| is)? (?:too|not)\b|there(?:'s| is| are)\b|the .* (?:is|are) (?:too|wrong|missing|still)\b)/i;
/** Not about a thing: said of themselves, to him, or a question. */
const TALK = /^(?:i|i'm|i'll|i've|i'd|we|we're|you|you're|he|she|who|what|where|when|why|how|which|is|are|do|does|did|was|were|will|would|has|have|if|thanks?|thank|good|great|nice|well done|cool|perfect|hello|hi|bye|yes|no|yeah|okay|ok|never ?mind|stop|wait|hmm?|let's|let me|tell|show|open|close|play|call|ring|find|search|look|google|send|write|draft|remind|set|start|go|read|book|order|buy|type|click|press|scroll|turn|next|back|again)\b/i;
/** Another place is named: there it belongs, and not into what is made. */
const ELSEWHERE = /\b(?:(?:my|the|our) (?:[\w-]+ )?(?:lists?|calendar|notes?|inbox|clipboard|diary|cart|basket|playlist|reminders?|to-?dos?|fridge|phone)|window|tab|browser|volume|brightness|screen|monitor|display|desktop|taskbar|mouse|keyboard|microphone|mic|speakers?|headphones|headset|camera|webcam|printer|folder|music|wi-?fi|bluetooth|alarm|timer)\b/i;

/**
 * @param items what is being made, or was made last: [{ kind, text, title }]
 * @returns { act: 'sure' | 'perhaps', items, text } for what is to be changed in one of them, or null.
 *   `perhaps`: a few words without a deed, such as "doors at eight": one small question tells what they are for
 */
function afterthought(text, items) {
  const t = straight(text), asks = /\?$/.test(t), plain = t.replace(/[.!?]+$/, '');
  if (!items.length || plain.length < 4 || plain.length > 300 || /["“]/.test(plain)) return null;
  const named = NAMED.exec(plain), it = named && by(named[1], items);
  if (it?.length === 1 && (CHANGES.test(named[2]) || WISHES.test(named[2]) || SHOULD.test(named[2]))) return { act: 'sure', items: it, text: plain };
  const lead = MORE.exec(plain)?.[0] || '', rest = plain.slice(lead.length), first = rest.split(/, (?:it's|it is|they're|they are|that's|we|i|because|as|since)\b|[.;] /i)[0];
  if (!rest || ELSEWHERE.test(first) || HANDED.test(first)) return null; // "put it into Tinkercad": it goes there as it is
  if (SHOULD.test(rest) && !asks) return { act: 'sure', items, text: rest };
  if (!asks && CHANGES.test(rest)) return { act: 'sure', items, text: rest };
  if (asks || TALK.test(rest)) return null;
  const many = rest.split(' ').length;
  if (many > 1 && many < 9) return { act: 'perhaps', items, text: rest };
  // "It's for ten year olds so keep it simple, and no more than eight slides": each piece would do alone, and one of them is surely
  // a change. "It's bin day, so put the bins out" reads the same, which is why it is asked about.
  const pieces = many < 40 ? rest.split(/(?:,\s*|\s+)(?:so|and|but)\s+|,\s+|[.;]\s+/i).filter(Boolean) : [], each = pieces.length > 1 ? pieces.map((p) => afterthought(p, items)?.act) : [];
  return each.length && each.every(Boolean) && each.includes('sure') ? { act: 'perhaps', items, text: rest } : null;
}

module.exports = { afterthought };
