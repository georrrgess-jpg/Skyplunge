'use strict';
// People put themselves right while they talk: "on Monday, no, I mean Tuesday, at 3". What was meant is
// what counts. It is only touched when what follows is of the same kind as something before it - a day for
// a day, a number for a number, a name for a name - and everything else is left to whoever understands more.

const { VERB } = require('./sense/verbs');

const WEEKDAY = '(?:(?:next|this|coming) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day(?: (?:morning|afternoon|evening|night))?';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const DAY = `(?:${WEEKDAY}|today|tonight|tomorrow(?: (?:morning|afternoon|evening|night))?|the day after tomorrow|next (?:week|month|year|weekend)|${MONTH} \\d{1,2}(?:st|nd|rd|th)?|(?:the )?\\d{1,2}(?:st|nd|rd|th)(?: of ${MONTH})?)`;
const WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|(?:a|one) hundred|half past \\w+|quarter (?:past|to) \\w+|noon|midnight';
const UNIT = '(?: ?(?:%|percent|seconds?|minutes?|hours?|days?|weeks?|months?|years?|dollars?|euros?|pounds?|cents?|people|persons?|guests?|copies|times|pages?|rows?|columns?|degrees|km|miles?|kilos?|grams?|cups?|lit(?:er|re)s?|a\\.?m\\b\\.?|p\\.?m\\b\\.?|o[\'’]clock))';
const NUMBER = `(?:[$€£]?\\d+(?:[.,:]\\d+)*|${WORDS})`;
const NAME = "\\p{Lu}[\\p{L}\\d'’&.+-]*(?: \\p{Lu}[\\p{L}\\d'’&.+-]*){0,3}";
const FILL = '(?:um+|uh+|er+m*|oh|well|like)';

const SAYS = [
  'no,? (?:wait|sorry|actually|make (?:that|it)|rather|not (?:that|this))(?:,? (?:no|i (?:mean|meant)|sorry|make (?:that|it)))?', 'no,? (?:i (?:mean|meant)(?: to say)?|it[\'’]s|that[\'’]s)', 'wait,? (?:no|sorry|i (?:mean|meant)|make (?:that|it)|actually)(?:,? (?:i (?:mean|meant)|make (?:that|it)|sorry))?',
  'sorry,? (?:no|i (?:mean|meant)(?: to say)?|make (?:that|it)|not that)', '(?:actually|no),? (?:make (?:that|it)|let[\'’]s (?:make it|say|do))', 'i (?:mean|meant)(?: to say)?', 'make (?:that|it)', 'or rather', '(?:let me )?correct(?:ion)?(?: that)?', 'scratch that', 'strike that', 'let[\'’]s (?:say|make it)', 'sorry', 'rather', 'actually', 'wait', 'no',
].join('|');
const WEAK = /^(?:no|sorry|rather|actually|wait|make (?:that|it))$/i; // these are said in other sentences as well, so they need a breath before them
const CUT = new RegExp(`(\\s*[,.;…–—-]+\\s*|\\s+)(?:${FILL}[\\s,.]+)*(${SAYS})(?:[\\s,.:…–—-]+${FILL})*(?:\\s*[,.:…–—-]+\\s*|\\s+)`, 'giu');
// What may follow the right word: the end, or how a sentence goes on.
const AFTER = /^(?:$|[.!?]*$|\s*,\s*|\s+(?:at|on|in|for|to|and|about|with|from|by|then|please|instead|using|because|so|until|before|after|as|through|of|if|when)\b)/i;

const last = (re, text) => [...text.matchAll(re)].at(-1);
const all = (source, flags = 'giu') => new RegExp(`(?<![\\p{L}\\d'’$€£])(?:${source})(?![\\p{L}\\d'’])`, flags);
const DAYS = all(DAY), NUMBERS = all(`(${NUMBER})(${UNIT})?`), NAMES = all(NAME, 'gu');
const isDay = new RegExp(`^(?:${WEEKDAY}|${MONTH}|i|i'm|i’m|ok|okay|no|yes)$`, 'iu');

const at = (source, flags) => new RegExp(`^((?:(?:on|at|to|for|in|by|from|with|the) )*)(${source})`, flags);
const [DAY_FIRST, NUMBER_FIRST, NAME_FIRST] = [at(DAY, 'iu'), new RegExp(`^((?:(?:on|at|to|for|in|by|from) )*)(${NUMBER})(${UNIT})?(?![\\p{L}\\d])`, 'iu'), new RegExp(`^((?:(?:to|for|in|with|from|on|at) )*)(${NAME})`, 'u')];
const PHRASE = /^((?:to|for|from|in|on|with|by|about|into) )([^,.!?]{2,40})/i;

const ON_LIST = /(\b(?:add|put|write|stick|pop|chuck) )([^.;!?]{2,80}?)( (?:to|on|onto) (?:the|my|our) (?:[\w'-]+ ){0,3}lists?)$/i;
const ITEM = /^\p{Ll}[\p{L}'-]{2,}(?: (?!(?:and|to|on|for|at|in|of|with|from|about|then|please)\b)[\p{L}'-]+){0,2}/u, NO_ITEM = /^(?:for|to|at|on|in|with|from|of|by|about|no|not|wait|sorry|it|it's|that|that's|this|them|these|those|i|we|you|he|she|they|don'?t|do|forget|leave|never|just|only|both|all|every\w*|nothing|anything|something|thanks|thank|please|okay|ok|yes|and|or|but|because|cos|what|who|how|why|when|where|is|are|maybe|actually|rather|instead|scratch|scrap|a (?:bit|lot)|the other|now|today|tonight|tomorrow|too|also|later|there|here|my|your)\b/i;

/** @returns the first half put right with how the second begins, or null when they have nothing in common */
function right(before, after) {
  const put = (m, text, rest, lead = '') => `${before.slice(0, m.index)}${text}${before.slice(m.index + m[0].length)}${lead}${rest}`;
  const goes = (n) => {
    const rest = after.slice(n);
    return AFTER.test(rest) ? rest.replace(/^\s*,\s*(?=(?:at|on|in|for|to|with|from|by|about|please|until|before|after)\b)/i, ' ') : null;
  };
  let b = DAY_FIRST.exec(after), a, rest;
  if (b && (a = last(DAYS, before)) && (rest = goes(b[0].length)) !== null) return put(a, b[2], rest);
  if ((b = NUMBER_FIRST.exec(after)) && (rest = goes(b[0].length)) !== null) {
    a = [...before.matchAll(NUMBERS)].filter((m) => !b[3] || !m[2] || same(b[3], m[2])).at(-1);
    if (a) return put(a, `${b[2]}${b[3] || a[2] || ''}`, rest);
  }
  // "Five chairs, no, six chairs and a table"
  const what = b && /^ (\p{L}{3,})(?!\p{L})/u.exec(after.slice(b[0].length));
  if (what && (rest = goes(b[0].length + what[0].length)) !== null) {
    a = [...before.matchAll(NUMBERS)].filter((m) => before.slice(m.index + m[0].length).toLowerCase().startsWith(what[0].toLowerCase())).at(-1);
    if (a) return `${before.slice(0, a.index)}${b[2]}${before.slice(a.index + a[0].length)}${rest}`;
  }
  if ((b = NAME_FIRST.exec(after)) && !isDay.test(b[2]) && (rest = goes(b[0].length)) !== null) {
    // The first word of a sentence has a capital whatever it is.
    a = [...before.matchAll(NAMES)].map((m) => (m.index > 0 && !/[.!?]\s*$/.test(before.slice(0, m.index)) ? m : m[0].includes(' ') && Object.assign([m[0].slice(m[0].indexOf(' ') + 1)], { index: m.index + m[0].indexOf(' ') + 1 }))).filter((m) => m && !isDay.test(m[0])).at(-1);
    if (a) return put(a, b[2], rest);
  }
  // "Add tea to my list, no, coffee": one thing for another. Of several it is the one that is called the same, "milk, no, oat milk".
  if ((b = ITEM.exec(after)) && !NO_ITEM.test(after) && !ORDERS.test(after) && (rest = goes(b[0].length)) !== null && (a = ON_LIST.exec(before))) {
    const items = a[2].split(/(\s*,\s*(?:and )?|\s+and\s+)/i), i = items.length === 1 ? 0 : items.findIndex((x, n) => n % 2 === 0 && x.split(' ').at(-1).toLowerCase() === b[0].split(' ').at(-1).toLowerCase());
    if (i >= 0) return `${before.slice(0, a.index)}${a[1]}${items.map((x, n) => (n === i ? b[0] : x)).join('')}${a[3]}${rest}`;
  }
  // "Send it to my boss, no, to my wife"
  if ((b = PHRASE.exec(after)) && (rest = goes(b[0].length)) !== null) {
    a = last(new RegExp(`(?<=\\s)${b[1]}[^,.!?]{2,40}$`, 'giu'), before);
    if (a) return put(a, b[0], rest);
  }
  return null;
}
const same = (x, y) => x.trim().slice(0, 3).toLowerCase() === y.trim().slice(0, 3).toLowerCase() || /[ap]\.?m|clock/i.test(`${x}`) === /[ap]\.?m|clock/i.test(`${y}`) && /[ap]\.?m|clock/i.test(x);

/** @returns the sentence as they meant it, or as it is */
function mended(text) {
  let t = text;
  for (let from = 0, n = 0; n < 6; n++) {
    CUT.lastIndex = from;
    const m = CUT.exec(t);
    if (!m) break;
    from = m.index + m[1].length + 1;
    const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length);
    const breath = /[,.;…–—-]/.test(m[1]) || new RegExp(`${FILL}[\\s,.]+$`, 'i').test(before);
    if (!before.trim() || /[?!]\s*$/.test(before) || (!breath && WEAK.test(m[2]))) continue;
    const done = right(before, after);
    if (done === null) continue;
    t = done;
    from = 0;
  }
  return t;
}

const FIRST = new RegExp(`^(?:(?:${FILL}|bob|hey bob|okay|ok|yes|yeah)[\\s,.]+)*(?:${SAYS})[\\s,.:…–—-]+(?=\\S)`, 'iu');
// What can stand in the place of something said before: "no Tuesday", "no, three".
const INSTEAD = new RegExp(`^(?:${DAY}|${NUMBER}(?![\\p{L}\\d])|(?:on|at|in|to|for|from|by|the|my|a|an|it|it's|its|that|that's|this|i|i'm|we|you|he|she|they|not|no|wait|sorry|make|rather|actually|instead|leave|stop|don't|thanks|thank|please|bob|yes|okay|red|blue|green|yellow|black|white|orange|purple|pink|brown|gr[ae]y)(?![\\p{L}\\d]))`, 'iu');
const ORDERS = new RegExp(`^${VERB}\\b`, 'i');
const LED = /^(?:(?:and|but|oh|ah|also|so|well|um+|uh+|please|ok(?:ay)?|bob|plus)[\s,.]+)*/i, MORE_OF_IT = /^(?:[\s\S]*?[\s,.])?(?:and|but|also|plus)[\s,.]+$/i;
/**
 * "And no interest, he's my brother", "no flowers, she's allergic", "no, nothing to eat either": what must not be in it, which was
 * taken for "no, interest" and became its opposite. @returns whether it is such a limit, and no correction
 */
function limits(text) {
  const t = text.trim().replace(/[‘’]/g, "'"), led = LED.exec(t)[0], m = /^no([\s,.]+)(?=\S)/i.exec(t.slice(led.length));
  if (!m) return false;
  const rest = t.slice(led.length + m[0].length);
  if (/^(?:nothing|none|never|no(?= \p{L})(?! (?:wait|i|it|not)\b)|neither|without|nobody|not (?:that|a|an|any|another|with|for|too)) ?\b/iu.test(rest)) return /[,.]/.test(m[1]) && !/^no\b[\s,]*(?:i|it|wait|sorry)\b/i.test(rest) && !/^not (?:that|a|an|any|another|with|for|too)\b.*, /i.test(rest);
  if (/[,.]/.test(m[1]) || INSTEAD.test(rest)) return false;
  if (/ instead\W*$/i.test(rest)) return false;
  if (MORE_OF_IT.test(led)) return true;
  if (ORDERS.test(rest)) return false; // "no open Word" is a wish
  if (/^\p{Ll}[\p{L}'-]*(?: [\p{L}'-]+){2,}$/u.test(rest.replace(/[.!\s]+$/, ''))) return true; // "no photos of the kids"
  return /,|\b(?:please|either|at all|whatsoever|anywhere|in (?:it|there|them)|on (?:it|there|them)|this time|for (?:me|him|her|them|us))\W*$|^more\b/i.test(rest);
}

/** "No, I mean Tuesday." by itself. @returns "Tuesday", or '' when it is no correction */
function corrects(text) {
  const m = !limits(text) && FIRST.exec(text.trim());
  return m ? text.trim().slice(m[0].length).replace(/[.!?\s]+$/, '') : '';
}

module.exports = { mended, corrects, limits };
