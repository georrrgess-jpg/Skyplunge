'use strict';
// While exactly one job runs, half a sentence is about that job: "oh, and no balloons", "actually, no, Porto. And make it the
// second week", "no, not Leo, Theo", "oh, and we're five people, not four". It names nothing that ./aware.js, ./whose.js or
// ./afterthought.js know, and went to the large model with a picture of the screen. What tells it is how it begins ("no", "oh,
// and"), and that it is no whole wish: a piece that says how, for whom or what not, or a word in the place of one of theirs.
//
// `sure`: every piece is of that kind. `perhaps`: one of them may be something else, so the small question asks. Anything
// that is a wish of its own, a question or a word to somebody is none of it.
const { begins } = require('./wishes');
const { straight } = require('../language');
const { swap, instead } = require('../talk/swap');

const TURN = "(?:no+(?=\\s*[,.:;!…–—-]|\\s+(?:not|no|wait|actually|sorry|i mean|i meant|it|make|in|at|for|the|my)\\b|$)|nope|nah|wait|actually|sorry|i mean|i meant|rather|or rather|hold on|hang on|on second thoughts?|come to think of it)", MORE = '(?:and|also|plus|one more thing|another thing|by the way|i forgot|i forgot to say|what i forgot)', SOFT = '(?:oh|ah|well|ok(?:ay)?|so|but|hey|bob|please|hm+|u[hm]+)';
const LEAD = new RegExp(`^(?:(?:${TURN}|${MORE}|${SOFT})(?:[\\s,.:…–—-]+|$))+`, 'i');
const TURNED = new RegExp(`(?:^|[\\s,.])${TURN}(?=[\\s,.:…–—-]|$)`, 'i'), ADDED = new RegExp(`(?:^|[\\s,.])${MORE}(?=[\\s,.:…–—-]|$)`, 'i');
/** How, for whom, from where or what not: nothing of this is a sentence. */
const HOW = /^(?:with(?:out)?|not(?! (?:now|yet|you|me|really|sure|today|bad|at all|that|this)\b)|no(?! (?:idea|way|problem|worries|thanks|need|rush|hurry|wonder|matter|one|more)\b)|nothing|something|anything|only|just|at (?:most|least)|(?:not )?(?:more|less|fewer) than|under|over|below|above|preferably|ideally|if possible|as|in the style of|for (?:the |my |our |an? |about )?(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|kids|children|adults|beginners|people|under|less|[\p{L}]+ (?:people|persons|adults|children|kids)\b)) ?\S/iu;
const WHERE = /^(?:for|in|at|on|from|to|near|by|around|until|till|before|after|between|like|about) \S/i;
const MAKE = /^(?:make|keep|have|let|leave|do|write|give) (?:it|that|them|this) (?!(?:up|off|out|on|down|alone|be|go|a (?:break|rest|minute|moment|second))\b)\S/i;
const ELSEWHERE = /\b(?:(?:my|the|our) (?:[\w-]+ )?(?:lists?|calendar|notes?|inbox|clipboard|diary|cart|basket|playlist|reminders?|to-?dos?|fridge|phone)|window|tab|browser|volume|brightness|screen|monitor|desktop|taskbar|mouse|keyboard|microphone|mic|speakers?|headphones|camera|printer|wi-?fi|bluetooth|alarm|timer|music|louder|quieter|brighter screen)\b/i;
/** Said to somebody or of themselves, and nothing for a job. */
const TALK = /^(?:then )?(?:thanks?|thank you|cheers|never ?mind|stop|wait|really|seriously|sure|fine|good|great|nice|cool|perfect|yes|yeah|okay|ok|hello|hi|bye|come|go|leave|look|listen|you|he|she|i(?!t)|i'\w+|we|who|what|where|when|why|how|which|is|are|am|do|does|did|was|were|will|would|can|could|should|has|have|if|let's|let me|not (?:now|yet|you|me|really|sure|today|bad|at all|that|this)|no (?:idea|way|problem|worries|need|rush|hurry|wonder|matter|one|more)|mum|mom|dad|honey|darling|love|dude|mate|guys|kids)\b/i;
const AMOUNT = /\b(?:we(?:'re| are)|there(?:'s| is| are| will be)|it(?:'s| is)|they(?:'re| are)) /i;
const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
/** "Four people" and "4 people" are the same. */
const counted = (s) => String(s).replace(/\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, (w) => SMALL.indexOf(w.toLowerCase()));
const fits = (own, said) => { const now = swap(own, said); return !!now && now !== own && now.length > own.length * 0.5 && now !== `${own} ${said}`; };

/** One piece of it. @returns 3 when it takes up a word of theirs, 2 when it is about a job like this, 1 when it may be, 0 when it is something else */
function piece(p, own, turned) {
  if (/\?$/.test(p) || ELSEWHERE.test(p)) return 0;
  const was = counted(own), not = /^(.*?)(?:,? )?\b(?:and )?(?:not|instead of|rather than) (.{1,40})$/i.exec(p), said = counted(p);
  // "We're five people, not four", "in June, not May": what it is not stands in what they had asked for.
  if (instead(was, said) || (not && not[1] && new RegExp(`(?<![\\p{L}\\d])${counted(not[2]).replace(/^(?:the|an?|in|on|at|for) /i, '').replace(/[^\p{L}\p{N} ]/gu, '.')}(?![\\p{L}\\d])`, 'iu').test(was))) return 3;
  if (MAKE.test(p)) return 2;
  if (/, (?:leave|stop|come|go|don't|put|give|take|look|wait)\b/i.test(p)) return 0; // "no, Tom, leave it"
  if (begins(p) || TALK.test(p)) return AMOUNT.test(p) && p.split(' ').length < 12 && !begins(p) ? 1 : 0;
  if (/^not .+,/i.test(p)) return 1; // "not Leo, Theo", and nothing was said of a Leo
  if (HOW.test(p)) return 2;
  const many = p.split(' ').length;
  if (many > 10) return 0;
  // Like for like: "Porto" for the Lisbon, "in June" for the May of their wish.
  if (many < 6 && fits(own, p)) return turned ? 3 : 1;
  return WHERE.test(p) || many < 7 ? 1 : 0;
}

/**
 * @param job { text, title } the only one that is under way
 * @returns { act: 'sure' | 'perhaps', text, tied: whether it takes up what stands in the job } or null when it is none of its business
 */
function onlyOne(text, job) {
  const t = straight(String(text || '')).trim(), lead = LEAD.exec(t)?.[0] || '';
  if (!lead || t.length > 220 || /["“?]/.test(t)) return null;
  const turned = TURNED.test(lead), added = ADDED.test(lead);
  if (!turned && !added) return null;
  const own = String(job.text || '').split('\n')[0], rest = t.slice(lead.length).replace(/[.!…\s]+$/, '');
  const list = rest.split(/[.;!…]+\s+|,\s+(?=(?:and|but|also) )/).map((s) => s.replace(LEAD, '').replace(/[.!…,\s]+$/, '').trim()).filter(Boolean);
  if (!list.length) return null;
  const found = list.map((p) => piece(p, own, turned));
  if (found.includes(0)) return null;
  // "No, Madrid" alone may be an answer to somebody else as well, and "no, Tom" a word to Tom.
  const bare = list.length === 1 && /^no+[\s,.]+$/i.test(lead) && !HOW.test(rest) && !/\bnot\b/i.test(rest);
  return { act: found.every((n) => n > 1) && !bare ? 'sure' : 'perhaps', text: turned && !/\bnot\b/i.test(rest) ? `no, ${rest}` : rest, tied: found.includes(3) };
}

module.exports = { onlyOne };
