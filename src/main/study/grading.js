'use strict';
// Whether an answer is right, where that can be told without the model. "Unsure" is an honest
// answer here: a wrong "wrong" is worse than a question to the model that costs a tenth of a cent.
const { stem, split } = require('../memory/words');

const LEAD = /^(?:(?:um+|uh+|er+|erm|hmm+|well|so|okay|ok|oh|bob|like|i (?:think|guess|believe|would say|'d say)|i'm (?:pretty |fairly |quite )?sure|maybe|probably|perhaps|is (?:it|that)|it'?s|it is|it was|they(?:'re| are| were)|that'?s|that (?:is|was|would be)|that'd be|this is|the answer(?: is|'s)?|must be|could (?:it )?be|would (?:it )?be|be|called|because|due to|to)\b[\s,.:]*)+/i;
const TAIL = /[\s,]*\b(?:i (?:think|guess|believe|suppose)|maybe|probably|perhaps|right|isn'?t it|or something(?: like that)?|please|bob)\s*[.?!]*$/i;
const SMALL = new Set('a an the of in on at to by for and is are was were it its their his her that which from with'.split(' '));
const NOT = /\b(?:not|no|never|none|without|isn't|aren't|wasn't|don't|doesn't|didn't|cannot|can't|nor|neither)\b|n't\b/i;
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const TIMES = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const ORDER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };

/** "nineteen forty-five" and "two hundred and six" as digits. */
function inDigits(words) {
  const out = [];
  let now = null, sum = 0;
  const end = () => (now !== null || sum) && (out.push(String(sum + (now || 0))), (now = null), (sum = 0));
  for (const [i, w] of words.entries()) {
    const one = ONES.indexOf(w), ten = TENS[w], big = TIMES[w];
    if (one >= 0) now = now === null ? one : now % 100 === 0 && now >= 100 ? now + one : now >= 20 && now % 10 === 0 && one < 10 ? now + one : (end(), one);
    else if (ten) now = now !== null && now % 100 === 0 && now >= 100 ? now + ten : now !== null && now >= 10 && now < 100 ? now * 100 + ten : (end(), ten); // "nineteen forty"
    else if (big && now !== null) big === 100 ? (now *= 100) : ((sum += now * big), (now = null));
    else if (big && /^\d/.test(out.at(-1) || '')) out.push(String(Number(out.pop()) * big));
    else if (w === 'and' && (now >= 100 || sum) && (ONES.includes(words[i + 1]) || TENS[words[i + 1]])) continue;
    else end(), out.push(ORDER[w] ? String(ORDER[w]) : w.replace(/^(\d+)(?:st|nd|rd|th)$/, '$1'));
  }
  end();
  return out;
}

const bare = (text) => String(text || '').replace(/[’‘]/g, "'").trim().replace(LEAD, '').replace(TAIL, '').trim();
/** The words that count, as they are compared. */
const wordsOf = (text) => inDigits(split(bare(text).replace(/(\p{N})(?=\p{L})|(\p{L})(?=\p{N})/gu, '$1$2 '))).filter((w) => !SMALL.has(w) && !/^(?:st|nd|rd|th)$/.test(w));
const isNumber = (w) => /^\d/.test(w);

/** How many letters must change to make one of the other. Two that have changed places are one. */
function apart(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** @returns 'same', 'spelled' for a slip of the pen, or '' @param others words that mean something of their own in these notes */
function alike(said, meant, others) {
  if (said === meant || stem(said) === stem(meant)) return 'same';
  if (isNumber(said) || isNumber(meant) || others.has(said) || meant.length < 5 || said.slice(0, 2) !== meant.slice(0, 2)) return '';
  return apart(said, meant) <= (meant.length > 9 ? 2 : 1) ? 'spelled' : '';
}

function against(said, answer, { spoken, others }) {
  const has = wordsOf(said), wants = wordsOf(answer);
  if (!wants.length || !has.length) return 'unsure';
  const left = [...has];
  let spelled = false, missing = 0;
  for (const w of wants) {
    const at = left.findIndex((h) => alike(h, w, others) === 'same'), near = at >= 0 ? at : left.findIndex((h) => alike(h, w, others));
    if (near < 0) missing++;
    else (spelled ||= at < 0), left.splice(near, 1);
  }
  const numbers = wants.filter(isNumber);
  if (missing) {
    // Only a number was asked for, and it is another one.
    return numbers.length === 1 && numbers[0] === wants[0] && has.some(isNumber) && !has.includes(numbers[0]) && left.length <= 3 ? 'wrong' : 'unsure';
  }
  // All of it is there. What else they said must not turn it round, or offer a second answer.
  if (NOT.test(said) !== NOT.test(answer) || left.some(isNumber) || /\bor\b/i.test(bare(said)) !== /\bor\b/i.test(answer)) return 'unsure';
  // In a longer sentence the order says who does what to whom.
  const list = /,|;|\band\b/i.test(answer);
  if (!list && wants.length > 4) {
    const order = wants.map((w) => has.findIndex((h) => alike(h, w, others)));
    if (order.some((n, i) => i && n < order[i - 1])) return 'unsure';
  }
  if (left.length > (wants.length > 3 ? 3 : 2)) return 'unsure';
  return spelled && !spoken ? 'spelled' : 'right';
}

/**
 * @param card { a, also, q }  @param o { spoken: misspelling is the ear's fault, others: words of other answers in the deck }
 * @returns 'right', 'spelled' (right but for a letter), 'wrong' or 'unsure'
 */
function judge(card, said, { spoken = false, others = new Set() } = {}) {
  const own = new Set([card.a, ...(card.also || [])].flatMap(wordsOf)), rest = new Set([...others].filter((w) => !own.has(w)));
  const found = [card.a, ...(card.also || [])].map((a) => against(said, a, { spoken, others: rest }));
  return ['right', 'spelled'].find((f) => found.includes(f)) || (found.every((f) => f === 'wrong') || (found[0] === 'wrong' && !found.includes('unsure')) ? 'wrong' : 'unsure');
}

/** Words that are right somewhere else in the deck: "efferent" is no misspelled "afferent". */
const vocabulary = (cards) => new Set(cards.flatMap((c) => [c.a, ...(c.also || []), c.q].flatMap(wordsOf)));

module.exports = { judge, vocabulary, wordsOf, inDigits, apart, bare };
