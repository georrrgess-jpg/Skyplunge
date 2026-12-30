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
const NTH = { eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 }; // "the eighteenth century"

/** "nineteen forty-five" and "two hundred and six" as digits. */
function inDigits(words) {
  const out = [];
  let now = null, sum = 0;
  const end = () => (now !== null || sum) && (out.push(String(sum + (now || 0))), (now = null), (sum = 0));
  for (const [i, w] of words.entries()) {
    const nth = ORDER[w] && now >= 20 && now < 100 && now % 10 === 0 ? ORDER[w] : 0; // "twenty eighth"
    const one = nth || ONES.indexOf(w), ten = nth ? 0 : TENS[w], big = TIMES[w];
    if (one >= 0) now = now === null ? one : now % 100 === 0 && now >= 100 ? now + one : now >= 20 && now % 10 === 0 && one < 10 ? now + one : now >= 10 && now < 21 && one >= 10 ? now * 100 + one : (end(), one); // "nineteen fourteen"
    else if (ten) now = now !== null && now % 100 === 0 && now >= 100 ? now + ten : now !== null && now >= 10 && now < 100 ? now * 100 + ten : (end(), ten); // "nineteen forty"
    else if (big && now !== null) big === 100 ? (now *= 100) : ((sum += now * big), (now = null));
    else if (big && /^\d/.test(out.at(-1) || '')) out.push(String(Number(out.pop()) * big));
    else if (w === 'and' && (now >= 100 || sum) && (ONES.includes(words[i + 1]) || TENS[words[i + 1]])) continue;
    else end(), out.push(ORDER[w] || NTH[w] ? String(ORDER[w] || NTH[w]) : w.replace(/^(\d+)(?:st|nd|rd|th)$/, '$1'));
  }
  end();
  // "Nineteen oh five" and "two oh six": between two numbers an "oh" is a nought.
  for (let i = out.length - 2; i > 0; i--) if (out[i] === 'oh' && /^\d+$/.test(out[i - 1]) && /^\d$/.test(out[i + 1])) out.splice(i - 1, 3, `${out[i - 1]}0${out[i + 1]}`);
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

// One or two letters that make another word of it: no slip of the pen, but the very thing that is asked.
const CONTRAST = [['hypo', 'hyper'], ['inter', 'intra'], ['macro', 'micro'], ['endo', 'exo'], ['endo', 'ecto'], ['ante', 'anti'], ['pre', 'pro'], ['mono', 'homo'], ['homo', 'hetero'], ['iso', 'homo'], ['stalac', 'stalag'], ['af', 'ef'], ['ab', 'ad'], ['mit', 'mei']];
const ENDS = [['ase', 'ose'], ['ate', 'ite'], ['ate', 'ide'], ['ite', 'ide'], ['ine', 'ide'], ['ane', 'ene'], ['ene', 'yne'], ['ane', 'yne'], ['ose', 'ase'], ['ic', 'ous'], ['ium', 'ine']];
const opposed = (a, b) => [[a, b], [b, a]].some(([x, y]) => CONTRAST.some(([p, r]) => x.startsWith(p) && y.startsWith(r) && !(p + r === 'stalacstalag' && y.startsWith('stalagt'))) || ENDS.some(([p, r]) => x.replace(/s$/, '').endsWith(p) && y.replace(/s$/, '').endsWith(r)));

const sound = (letter) => (letter === 'k' ? 'c' : letter === 'z' ? 's' : letter);
/** @returns 'same', 'spelled' for a slip of the pen, or '' @param others words that mean something of their own in these notes */
function alike(said, meant, others) {
  if (said === meant || stem(said) === stem(meant)) return 'same';
  if (isNumber(said) || isNumber(meant) || others.has(said) || meant.length < 5 || sound(said[0]) !== sound(meant[0]) || opposed(said, meant)) return '';
  let same = 0;
  while (same < said.length && sound(said[same]) === sound(meant[same])) same++;
  if ((same > 1 || meant.length > 6) && apart(said, meant) <= (meant.length > 9 ? 2 : 1)) return 'spelled';
  return same >= 6 && same / Math.max(said.length, meant.length) >= 0.65 ? 'same' : ''; // "judicial" and "judiciary"
}

const OF = /^(?:da|de|di|del|van|von|der|den|la|le|al|ibn|bin)$/i; // da Vinci, van Gogh
const YES = /^(?:yes|yeah|yep|yup|ya|sure|of course|certainly|definitely|absolutely|true|correct|indeed)$/i, NO = /^(?:no|nope|nah|not (?:really|at all)|never|false|certainly not|of course not)$/i;
const IS = '(?:(?:it|they|he|she|that|this|we|you) )?(?:is|are|was|were|does|do|did|can|has|have|will)';
// Whole answers that are a yes or a no without the word: "I think so" is left as "so" below.
const SO = /^(?:so|(?:that|it)(?:'s| is) (?:true|right|correct))$/, NOT_SO = /^(?:i (?:don't|do not) think so|(?:that|it)(?:'s| is) (?:false|wrong|incorrect|not true|not right|not correct))$/;
/** 1 for a yes, -1 for a no, 0 for neither. "It isn't" is a no as well. */
function yesNo(text) {
  const t = String(text).toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+/g, ' ').replace(/\b(?:um+|uh+|i think|i guess|i believe|i'd say)\b/g, ' ').replace(/\s+/g, ' ').trim(), [first] = t.split(' ');
  if (SO.test(t) || NOT_SO.test(t)) return SO.test(t) ? 1 : -1;
  if (YES.test(t) || (YES.test(first) && !NOT.test(t) && !/\bbut\b/.test(t)) || new RegExp(`^${IS}$`).test(t)) return 1;
  return NO.test(t) || (/^(?:no|nope|nah)$/.test(first) && !/\bbut\b/.test(t)) || new RegExp(`^${IS}(?:n't| not)$|^(?:it|they|he|she)(?:'s|'re) not$`).test(t) ? -1 : 0;
}

const UP = /\b(?:increas\w*|ris(?:es?|ing|en)|rose|rais\w+|grow\w*|go(?:es|ing)? up|went up|(?:gets?|becomes?|makes? it) (?:bigger|larger|higher|more|greater|stronger|faster)|expand\w*|climb\w*|higher|bigger|larger)\b/i;
const DOWN = /\b(?:decreas\w*|fall\w*|fell|lower\w*|drop\w*|go(?:es|ing)? down|went down|(?:gets?|becomes?|makes? it) (?:smaller|lower|less|weaker|slower)|shrink\w*|shrank|reduc\w*|declin\w*|sinks?|diminish\w*|smaller)\b/i;
const FILL = /\b(?:it|its|they|them|this|that|the|a|will|would|makes?|causes?|gets?|to|also|then|too|just|simply|always|normally|usually|does|do)\b|[.,!?]/gi;
/** 1 for more, -1 for less, 0 when it says something else besides. */
function way(text) {
  const t = bare(text), up = UP.test(t), down = DOWN.test(t);
  if (up === down || NOT.test(t) || t.replace(UP, ' ').replace(DOWN, ' ').replace(FILL, ' ').trim()) return 0;
  return up ? 1 : -1;
}

const UNITS = [['km', 'kilomet(?:er|re)s?'], ['m', 'met(?:er|re)s?'], ['cm', 'centimet(?:er|re)s?'], ['mm', 'millimet(?:er|re)s?'], ['kg', 'kilo(?:gram(?:me)?)?s?'], ['g', 'gram(?:me)?s?'], ['s', 'sec(?:ond)?s?'], ['h', 'hours?|hrs?'], ['min', 'minutes?|mins?'], ['percent', '%|per cent'], ['celsius', 'c(?= *$)|centigrade'], ['fahrenheit', 'f(?= *$)'], ['degree', '°|degrees?'], ['usd', '\\$|dollars?'], ['eur', '€|euros?'], ['l', 'lit(?:er|re)s?'], ['j', 'joules?'], ['v', 'volts?'], ['w', 'watts?'], ['n', 'newtons?'], ['hz', 'hertz']];
const BELOW = /^(?:[-\u2212\u2013]\s?(?=\d)|(?:minus|negative) )/i; // -3
const ERA = /\b(?:b\.? ?c\.?(?: ?e\.?)?|before christ)(?![\p{L}])/iu, SINCE = /\b(?:a\.? ?d\.?|c\.? ?e\.?|anno domini)(?![\p{L}])/iu;
/** Before Christ or after, where both say it: 476 BC is not 476 AD. */
const otherEra = (a, b) => (ERA.test(a) && !ERA.test(b) && SINCE.test(b)) || (ERA.test(b) && !ERA.test(a) && SINCE.test(a));
/** A number with what it is measured in: { n, unit }, or null when it is not only that. */
function measured(text) {
  const own = bare(text), plain = own.replace(BELOW, '');
  let t = ` ${inDigits(split(plain.toLowerCase().replace(/°/g, ' degrees ').replace(/%/g, ' percent ').replace(/\$/g, ' usd ').replace(/€/g, ' eur ').replace(/\//g, ' per ').replace(/\bper seconds?\b/g, 'per sec').replace(/\ban? (?=hundred|thousand|million)/g, 'one ').replace(/(\d),(?=(?:\d\d?|\d{4,})(?!\d))/g, '$1.').replace(/(\d)[ ,](?=\d{3}\b)/g, '$1').replace(/(\d)(?:st|nd|rd|th)\b/g, '$1').replace(/(\d)(?=\p{L})/gu, '$1 '))).join(' ')} `;
  // As numbers are said aloud: "three and a half" is 3.5, "three point one four" is 3.14.
  t = t.replace(/ (\d+) and a half(?: (hundred|thousand|million|billion))? /, (_, n, big) => ` ${(Number(n) + 0.5) * (TIMES[big] || 1)} `).replace(/ (?:(\d+) )?point((?: \d+)+) /, (_, n, d) => ` ${n || 0}.${d.replace(/ /g, '')} `);
  t = t.replace(/ (?:about|around|roughly|approximately|exactly|nearly|almost|circa|some|the|at|in|of|is|a|an|and) /g, ' ').replace(/ (?:about|around|roughly|approximately|exactly|a|an) /g, ' ');
  for (const [short, long] of UNITS) t = t.replace(new RegExp(`(?<![\\p{L}])(?:${long})(?![\\p{L}])`, 'gu'), short);
  const m = /^\s*(?:(usd|eur) )?(\d+(?:\.\d+)?)((?: (?!\d)[\p{L}]+){0,4})\s*$/u.exec(t.replace(/\s+/g, ' '));
  return m && { n: Number(m[2]) * (plain === own ? 1 : -1), unit: `${m[1] || ''}${(m[3] || '').trim()}`.replace(/\bdegree\b/g, '').replace(/\s+/g, ' ').trim(), loose: /\b(?:about|around|roughly|approximately|nearly|almost|circa)\b/i.test(text) };
}

// What makes a formula of letters and numbers. In "carbon dioxide" and "TCP" there is none of it.
const PLAIN = /^\s*-?\d[\d.,\s]*%?\s*$|^\s*\d*\s?(?:[a-z]{1,2}|[A-Z])\s*$|^\s*\w{1,3}\s*[-−]\s*\w{1,3}\s*$/; // "2" and "2x", for which somebody may say "sqrt(4)" and "x + x"
const MATH = /[=^*/+±√<>≤≥²³π|]|sqrt|\de(?!\p{L})|\\[a-z]|^\s*\$?\s*[-−–]\s?(?:[\d.]|\p{L}(?!\p{L}))|(?<!\p{L})(?:sin|cos|tan|ln|log|exp)h?(?:\s*\(|\s+\d*\p{L}(?!\p{L})|\s+\d)|\d[.,]\d/iu, SIGNS = /[=+\-*/^±√<>]/g;
/**
 * Numbers and formulas can be written in many ways: 1/2 and 0,5, "x = 3 or x = 2", c²m for mc².
 * @returns 'right', 'unsure' where the words are the same and what stands between them is not, as in m/a and ma, or '' when it is for the words to tell
 */
function reckoned(said, answer, asked) {
  const own = bare(said), wordy = (t) => /\p{L}{4,}/u.test(t.replace(/\\[a-z]+|sqrt|(?:arc)?(?:sin|cos|tan)h?/gi, ''));
  if (wordy(answer) || (!MATH.test(answer) && (!MATH.test(own) || !PLAIN.test(answer) || wordy(own) || /^[12]\d{3}$/.test(answer.trim())))) return ''; // "1945/46" is a time, not a sum
  const { sameAnswer, compare, numberIn, flat } = require('../sheets/sums');
  const is = sameAnswer(own, answer, { asked }), close = (t) => flat(t).toLowerCase().replace(/\s/g, '');
  const lone = (t) => (/\b(?:or|and)\b|;|=.*=/i.test(t) || /=/.test(t.replace(/^\s*[a-z]\w{0,3}\s*=/i, '')) ? null : numberIn(t)), want = lone(answer), got = want && lone(own);
  if (got) {
    const { state } = compare({ value: want.n, unit: want.unit, tolerance: 0.0005 }, own);
    if (state === 'right') return state;
    // Fractions are read as numbers nowhere else, and a minus is easily passed over.
    if (state) return !got.unit && is !== true && (/\d\s*[/^]|sqrt|[√*|]/.test(`${own} ${answer}`) || got.n === -want.n) ? 'wrong' : '';
  }
  if (is) return 'right';
  // The words of "R = IV" and "V = IR" are the same, and those of "sinh(2x)" and "2 sinh(x)".
  if (((is === false && (MATH.test(own) || !/\p{L}{3}/u.test(own))) || [own, answer].every((t) => /=|\w\(/.test(t))) && close(own) !== close(answer)) return 'unsure';
  const signs = (t) => (flat(t).match(SIGNS) || []).sort().join('');
  return /[\d=^*/+±√<>²³]/.test(own) && signs(own) !== signs(answer) ? 'unsure' : '';
}

const compact = (s) => split(bare(s)).join('');
// Amounts that are said in words, in the forms a card may have them.
const SAID = [[/^(?:(?:a|one) )?half$/, ['1/2', '0.5', '50 percent']], [/^(?:(?:a|one) )?quarter$/, ['1/4', '0.25', '25 percent']], [/^three quarters$/, ['3/4', '0.75', '75 percent']], [/^(?:a|one) third$/, ['1/3']], [/^two thirds$/, ['2/3']], [/^(?:a|one) dozen$/, ['12']], [/^(?:an|one) hour and a half$/, ['90 minutes', '1.5 hours']]];
/** Whether "a half", "a quarter", "a dozen" or "an hour and a half" is the amount of the answer. */
function amount(said, answer) {
  const [, forms] = SAID.find(([re]) => re.test(split(bare(said)).join(' '))) || [], want = forms && measured(answer);
  return !!forms && forms.some((f, _, all, m = measured(f)) => f === answer.replace(/\s+/g, '') || (want && m && m.n === want.n && (m.unit === want.unit || (!m.unit && want.unit !== 'percent'))));
}
const HOMONYMS = { for: '4', fore: '4', to: '2', too: '2', won: '1', ate: '8', sex: '6', tree: '3', fife: '5' };
/** A year that is said in halves, "12 15", or without its century, "'89". */
function year(text, answer) {
  if (!/^[12]\d{3}$/.test(answer)) return '';
  const all = wordsOf(text), n = all.filter(isNumber);
  if (n.length === 1 && n[0].length === 2 && all.length === 1 && Number(answer) > 1900) return n[0] === answer.slice(2) ? answer : '';
  return n.length === 2 && n.join('') === answer ? answer : '';
}

/** What of a list they had: 'almost' for half of it or more, and nothing else. */
function some(said, answer, others) {
  if (!/,/.test(answer) || NOT.test(said)) return '';
  const items = answer.split(/,|;|\band\b|&/).map(wordsOf).filter((x) => x.length), left = wordsOf(said);
  if (items.length < 3 || items.some((x) => x.length > 3)) return '';
  const had = items.filter((item) => {
    const at = item.map((w) => left.findIndex((h) => alike(h, w, others)));
    if (at.some((i) => i < 0)) return false;
    at.sort((a, b) => b - a).forEach((i) => left.splice(i, 1));
    return true;
  });
  return !left.length && had.length < items.length && had.length * 2 >= items.length ? 'almost' : '';
}

function against(said, answer, { spoken, others, asked, who, question }) {
  const yes = yesNo(answer);
  if (yes && split(answer).length === 1) return yesNo(said) ? (yesNo(said) === yes ? 'right' : 'wrong') : /^(?:no|yes)$/i.test(answer.trim()) && yes < 0 && NOT.test(said) && wordsOf(said).every((w) => asked.has(w) || NOT.test(w)) ? 'right' : 'unsure';
  const sum = reckoned(said, answer, question);
  if (sum) return sum;
  if (/\p{L}/u.test(answer) && compact(said) === compact(answer) && !(/\d/.test(answer) && BELOW.test(bare(said)) !== BELOW.test(bare(answer)))) return 'right'; // "a t p", "carbondioxide"
  if (amount(said, answer)) return 'right';
  const up = way(answer);
  if (up && way(said)) return way(said) === up ? 'right' : 'wrong';
  if (year(said, answer.trim())) return 'right';
  const want = measured(answer), got = want && measured(said);
  if (want && got) {
    if (/^[a-z]$/.test(want.unit) && !got.unit && !UNITS.some(([short]) => short === want.unit)) return 'unsure'; // "2" is not all of "2x"
    if (got.unit !== want.unit && !(got.unit && want.unit) && [got, want].some((x) => x.unit === 'percent') && Math.abs((got.unit ? got.n : got.n * 100) - (want.unit ? want.n : want.n * 100)) < 1e-9) return 'unsure'; // 0.5 and 50 percent
    const fits = !got.unit || !want.unit || got.unit === want.unit;
    if (got.n === want.n) return fits ? 'right' : 'unsure';
    if (got.unit && !want.unit && !wordsOf(got.unit).every((w) => asked.has(w))) return 'unsure'; // "23 pairs" may be the "46" of the card
    const near = Math.abs(got.n - want.n) <= Math.abs(want.n) * (got.loose ? 0.06 : 0.015) && !/^[12]\d{3}$/.test(answer.trim());
    return fits && !near && !(/^[12]\d{3}$/.test(answer.trim()) && got.n < 100) ? 'wrong' : 'unsure';
  }
  const has = wordsOf(said).map((w, _, all) => (all.length === 1 && want && spoken !== false ? HOMONYMS[w] || w : w)), wants = wordsOf(answer);
  if (want && HOMONYMS[split(said).join(' ')] === String(want.n)) return 'right';
  if (!wants.length || !has.length) return 'unsure';
  // Whoever is asked for by name is known by the last part of it.
  const name = wants.filter((w) => !OF.test(w)), given = has.filter((w) => !OF.test(w));
  if (who && name.length === 2 && name.every((w) => !isNumber(w)) && given.some((h) => alike(h, name[1], others)) && given.every((h) => alike(h, name[1], others) || alike(h, name[0], others) || /^(?:president|mr|mrs|ms|dr|doctor|king|queen|sir|lord|lady|general|saint|st|professor|prof|captain|composer|painter|writer|author)$/.test(h) || asked.has(h))) return given.some((h) => alike(h, name[1], others) === 'same') ? 'right' : spoken ? 'right' : 'spelled';
  const left = [...has];
  let spelled = false, missing = 0;
  for (const w of wants) {
    const at = left.findIndex((h) => alike(h, w, others) === 'same'), near = at >= 0 ? at : left.findIndex((h) => alike(h, w, others));
    if (near < 0) missing++;
    else (spelled ||= at < 0), left.splice(near, 1);
  }
  const numbers = wants.filter(isNumber);
  if (missing) {
    if (some(said, answer, others)) return 'almost';
    // Only a number was asked for, and it is another one.
    return numbers.length === 1 && numbers[0] === wants[0] && has.filter(isNumber).length === 1 && has.find(isNumber).length >= numbers[0].length - 1 && !has.includes(numbers[0]) && left.length <= 3 ? 'wrong' : 'unsure';
  }
  // All of it is there. What else they said must not turn it round, or offer a second answer; words of the question are no answer.
  const more = left.filter((w) => !asked.has(w)), list = /,|;|\band\b/i.test(answer);
  if (NOT.test(said) !== NOT.test(answer) || more.some(isNumber) || /\bor\b/i.test(bare(said)) !== /\bor\b/i.test(answer)) return 'unsure';
  if (more.length && /,/.test(answer)) return 'unsure'; // one too many in a list
  if (more.length && !list && /\b(?:and|also|plus)\b|,/i.test(bare(said))) return 'unsure';
  // In a longer sentence the order says who does what to whom.
  if (wants.length > 4 && !/,/.test(answer.replace(/^.*?:/, '')) ? true : !list && wants.length > 4) {
    const order = wants.map((w) => has.findIndex((h) => alike(h, w, others)));
    if (order.some((n, i) => i && n < order[i - 1]) && !swapped(wants, has, answer)) return 'unsure';
  }
  if (more.length > (wants.length > 3 ? 3 : 2)) return 'unsure';
  return spelled && !spoken ? 'spelled' : 'right';
}
/** "Between Germany and the Allies" and "between the Allies and Germany" are the same. */
function swapped(wants, has, answer) {
  const m = /\bbetween (.+?) and (.+?)$/i.exec(answer);
  return !!m && wordsOf(`${answer.slice(0, m.index)} between ${m[2]} ${m[1]}`).join(' ') === has.join(' ');
}

/**
 * @param card { a, also, q }  @param o { spoken: misspelling is the ear's fault, others: words of other answers in the deck }
 * @returns 'right', 'spelled' (right but for a letter), 'almost' (half of a list), 'wrong' or 'unsure'
 */
function judge(card, said, { spoken = false, others = new Set() } = {}) {
  if (/\d/.test(card.a) && otherEra(String(said), card.a)) return 'wrong';
  const all = [card.a, ...(card.also || [])], own = new Set(all.flatMap(wordsOf)), rest = new Set([...others].filter((w) => !own.has(w)));
  const how = { spoken, question: card.q || '', others: rest, asked: new Set(wordsOf(card.q || '').filter((w) => !own.has(w))), who: /^\s*(?:who|which (?:person|president|king|queen|composer|painter|writer|author|scientist)|name the (?:person|author|writer|composer|painter|scientist))\b/i.test(card.q || '') };
  const found = all.map((a) => against(said, a, how)), best = ['right', 'spelled'].find((f) => found.includes(f));
  if (best) return best;
  // "Canberra, not Sydney": what they rule out themselves is no answer.
  const but = /^(.{2,}?),? (?:and |but )?(?:not|rather than|instead of) (.{2,40})$/i.exec(String(said).replace(/[’‘]/g, "'").trim());
  if (but && !NOT.test(card.a) && !NOT.test(but[1]) && !wordsOf(but[2]).some((w) => own.has(w)) && split(but[1]).length > 0 && !/\b(?:is|are|was|were|does|do|did|can|has|have|it's|will|so)$/i.test(but[1])) {
    const [again] = ['right', 'spelled'].filter((f) => all.some((a) => against(but[1], a, how) === f));
    if (again) return again;
  }
  if (found.includes('almost')) return 'almost';
  const numbers = wordsOf(said).filter(isNumber), no = numbers.length === 1 && !own.has(numbers[0]) && all.some((a) => measured(a)) && wordsOf(said).length <= 2 && (numbers[0].length > 2 || !/\b[12]\d{3}\b/.test(all.join(' ')));
  return found.every((f) => f === 'wrong') || (found[0] === 'wrong' && (!found.includes('unsure') || no)) || (no && found.includes('wrong')) ? 'wrong' : 'unsure';
}

/** Words that are right somewhere else in the deck: "efferent" is no misspelled "afferent". */
const vocabulary = (cards) => new Set(cards.flatMap((c) => [c.a, ...(c.also || []), c.q].flatMap(wordsOf)));

module.exports = { judge, vocabulary, wordsOf, inDigits, apart, bare, measured, yesNo };
