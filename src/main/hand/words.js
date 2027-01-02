'use strict';
// The words in which people speak of something that is there: "the eggs", "that pasta timer of mine", "the one about
// the car". What is left of them can be held against a name. No order of words counts, and no ending.
const { remembered } = require('../later');
const { straight, VERBS } = require('../language');

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|oh|so|well|now|please|bob|actually|hmm+|um+|uh+|right|alright|sorry|oops|can you|could you|would you|will you|i want you to|i'd like you to|i'd like to|i want to|i need you to|let's|just|go ahead and|and then|then)[\s,.!]+)+/i;
const AFTER = /(?:[\s,.]+(?:please|bob|for me|thanks|thank you|now|then|will you|would you|if you can|real quick|quickly|okay|ok))+$/i;
/** The sentence without what is only wrapped around it. A "no" and an "and" at the beginning say something, so they stay. */
const plain = remembered((text) => straight(String(text || '')).replace(/\s+/g, ' ').trim().replace(/[.!?…,;\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim());

// "Of" and "about" say nothing about which one; neither does what every one of its kind is called.
const EMPTY = new Set(`the a an my your our his her their its that this those these there here it one ones thing things to for of about at on in and with from off out up me i we you is are was were be been
  please some any every bit lot now again already still just only also too as well much many more another other do does did done have has had got get will would should could can called named saying says say`.split(/\s+/));
const PAST = { bought: 'buy', paid: 'pay', sent: 'send', took: 'take', taken: 'take', made: 'make', wrote: 'write', written: 'write', went: 'go', gone: 'go', fed: 'feed', met: 'meet', told: 'tell', brought: 'bring', gave: 'give', given: 'give', rang: 'ring', ran: 'run', swam: 'swim', ate: 'eat', drank: 'drink', slept: 'sleep', loaves: 'loaf', knives: 'knife', leaves: 'leaf', men: 'man', women: 'woman', children: 'child', people: 'person', feet: 'foot', teeth: 'tooth' };
const stem = (w) => {
  const s = PAST[w] || w.replace(/'s?$/, '');
  if (s.length < 4) return s;
  return s.replace(/ies$/, 'y').replace(/(ch|sh|ss|x|o)es$/, '$1').replace(/([^aeious])s$|([aeiou])s$/, '$1$2').replace(/(\w{3,})(?:ing|ed|ation|ion)$/, (_, w) => w.replace(/([^aeiouls])\1$/, '$1')).replace(/e$/, '');
};
const all = (s) => (straight(String(s || '')).toLowerCase().match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) || []);
/** The words that say which one, by their stem. */
const telling = remembered((s) => all(s).filter((w) => !EMPTY.has(w)).map(stem));
/** One and the same word, or one that is only misheard or misspelt by a letter. */
function near(a, b) {
  if (a === b) return true;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (/\d/.test(a + b) || s.length < 4 || l.length - s.length > 1) return s.length >= 5 && l.startsWith(s) && l.length - s.length <= 3 && !/\d/.test(l);
  if (l.startsWith(s)) return true;
  if (s.length < 5) return false;
  let i = 0, k = 0;
  while (i < s.length && s[i] === l[i]) i++;
  while (k < s.length - i && s.at(-1 - k) === l.at(-1 - k)) k++;
  return i > 0 && s.length - i - k <= 1 && l.length - i - k <= 1;
}

/**
 * How well what was said fits a name: 1 when it is the name, less for a part of it, 0 when a word of it is not in it.
 * @param extra words that may be said along with it, such as what kind of thing it is
 */
function fits(said, name, extra = '') {
  const want = telling(said), has = telling(name), more = telling(extra);
  if (!want.length) return 0;
  const hit = want.filter((w) => has.some((h) => near(w, h)));
  if (!hit.length || !want.every((w) => hit.includes(w) || more.some((h) => near(w, h)))) return 0;
  const exact = hit.every((w) => has.includes(w)) ? 0 : 0.05;
  return Math.max(0.1, Math.min(1, new Set(hit).size / Math.max(1, new Set(has).size)) - exact);
}

const ONES = { a: 1, an: 1, one: 1, two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const NTH = { first: 0, '1st': 0, top: 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, fifth: 4, '5th': 4, sixth: 5, '6th': 5, last: -1, bottom: -1 };
/** "The second one", "number two", "the last". @returns a place, from the end when below 0, or null */
function place(said) {
  const m = /^(?:the |my )?(first|second|third|fourth|fifth|sixth|\dst|\dnd|\drd|\dth|last|top|bottom)(?: (?:one|of (?:them|those|these)|thing|item))?$/i.exec(said) || /^(?:the )?(?:number|no\.?|#) ?(\d|one|two|three|four|five|six)$/i.exec(said);
  if (!m) return null;
  const w = m[1].toLowerCase();
  return NTH[w] ?? ((ONES[w] || Number(w)) - 1);
}

// "Cancel the timer", "buy bread", "text Tom": something to be done. It is never the new name of a thing.
const ORDER = new RegExp(`^(?:(?:please|just|and|then|also|can you|could you) )*(?:${VERBS.join('|')}|cancel|add|pause|unpause|end|drop|scrap|kill|clear|forget|lose|extend|shorten|set|call|ring|text|tell|ask|send|e-?mail|message|remind|wake|buy|pay|book|order|pick up|leave|keep|hold|check|tick|cross|strike|scratch|swap|replace|rename|read|say|speak|answer|reply|post|share|mail|invite|help|explain|translate|summari[sz]e|draw|build|create|watch|listen|look|wait|continue|restart|repeat|let|do|don't)\\b(?! (?:timer|alarm)$)`, 'i');
/** Also by how it is built: in a name no article stands behind a word that is no "for" or "of": "descale the kettle". */
const ordered = (words) => ORDER.test(words) || /^(?!(?:for|of|to|at|in|on|with|and|from)\b)[\p{L}'-]+ (?:the|my|our) /iu.test(words) || /,/.test(words);

/** How often it comes, in the words that tell it from another: "the weekday one". */
const rhythm = (when) => (when?.type === 'day' ? 'daily everyday' : when?.type !== 'week' ? '' : when.days.every((d) => d > 0 && d < 6) ? 'weekday weekly' : when.days.every((d) => d % 6 === 0) ? 'weekend weekly' : 'weekly');

module.exports = { ordered, rhythm, plain, telling, near, stem, fits, place, ONES };
