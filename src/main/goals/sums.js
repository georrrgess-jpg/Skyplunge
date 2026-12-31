'use strict';
// Sums of money as they are said: “2k”, “a thousand euros”, “twenty-five cents”, “a dollar and a half”. Either all of the words
// for a number are understood or none: half of them would be another sum. Pure.
//
//   number(words) → 25 | null              “twenty-five”, “1,200”, “1.200,50”, “2k”, “a hundred and twenty”; null when a word is left over
//   money(text) → dollars | null           what somebody lets Bob spend; an euro counts as a dollar here, and the page shows it
//   tidy(value, was) → '2,000 euros' | value | ''    a sum of a goal as it is kept and said back: figures and its currency. was: the
//                                          value before, for the currency; '' for nothing or less; words that hold no sum stay
//   sumIn(text) → { value, sign } | null   for comparing: the first sum in it, however it is written
const ONES = { zero: 0, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { hundred: 100, thousand: 1000, grand: 1000, million: 1e6 };
const WORD = [...Object.keys(ONES), ...Object.keys(TENS), ...Object.keys(BIG), 'half', 'couple', 'dozen'].join('|');

const straight = (s) => String(s ?? '').replace(/[‘’`´]/g, "'").replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
/** "1,200" and "1.200" are twelve hundred, "1.20" is one and twenty hundredths. */
function figures(s) {
  const t = s.replace(/[' ](?=\d{3}(?!\d))/g, ''), m = /^(\d+(?:[.,]\d{3})*)(?:([.,])(\d{1,2}))?$/.exec(t);
  if (!m || (/[.,]/.test(m[1]) && !/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(m[1]))) return null;
  return Number(m[1].replace(/[.,]/g, '')) + (m[3] ? Number(m[3]) / 10 ** m[3].length : 0);
}
function number(words) {
  const t = straight(words).toLowerCase().replace(/^(?:about|around|roughly|up to|at most|only|just|some|the) /, ''), k = /^([\d.,' ]+) ?(k|thousand|grand|hundred|m|million)$/.exec(t);
  if (k) { const n = /^\d+[.,]\d{1,2}$/.test(k[1].trim()) ? Number(k[1].replace(',', '.')) : figures(k[1].trim()); return n === null ? null : Math.round(n * ({ k: 1000, m: 1e6 }[k[2]] || BIG[k[2]]) * 100) / 100; }
  if (/^\d/.test(t)) return figures(t);
  if (t === 'half' || t === 'half a' || t === 'half an') return 0.5;
  if (t === 'a couple' || t === 'a couple of') return 2;
  if (t === 'a dozen') return 12;
  let all = 0, part = 0, last = '', any = false, half = 0;
  const list = t.replace(/ and a half$/, () => { half = 0.5; return ''; }).split(/[ -]+/).filter(Boolean);
  for (const [n, w] of list.entries()) {
    if (w === 'and' && any && n < list.length - 1 && /^(?:hundred|thousand|grand|million)$/.test(last)) continue;
    if (Object.hasOwn(ONES, w)) { if (/^(?:one|tens)$/.test(last)) { if (last === 'one' || ONES[w] > 9 || ONES[w] < 1 || w.length < 3) return null; } part += ONES[w]; last = 'one'; }
    else if (Object.hasOwn(TENS, w)) { if (last === 'one' || last === 'tens') return null; part += TENS[w]; last = 'tens'; }
    else if (w === 'hundred') { part = (part || 1) * 100; last = w; }
    else if (Object.hasOwn(BIG, w)) { all += (part || 1) * BIG[w]; part = 0; last = w; }
    else return null;
    any = true;
  }
  return any ? all + part + half : null;
}

const FIG = "\\d[\\d.,']*(?: \\d{3}(?!\\d))*(?: ?(?:k|m|thousand|hundred|grand|million)(?![\\p{L}]))?", SAID = `(?:(?:${WORD})(?:(?:[ -]| and )(?=(?:${WORD})\\b))?)+(?: and a half)?`;
const N = `(?:${FIG}|\\b${SAID})`;
const NAMES = [['€', 'euros', '€|euros?|eur'], ['$', 'dollars', '\\$|dollars?|bucks?|usd'], ['£', 'pounds', '£|pounds?|quid|gbp'], ['Fr', 'francs', 'francs?|chf'], ['kr', 'kronor', 'kr|krona|kronor|kroner|krone|sek|nok|dkk'], ['zł', 'zł', 'zł|zloty|pln'], ['¥', 'yen', '¥|yen|jpy'], ['₹', 'rupees', '₹|rupees?|inr']];
const ANY = NAMES.map(([, , re]) => re).join('|'), nameOf = (s) => NAMES.find(([, , re]) => new RegExp(`^(?:${re})$`, 'i').test(s));
const SUM = new RegExp(`([€$£¥₹]) ?(-?${FIG})|(-?${N}) ?(${ANY})(?![\\p{L}])`, 'iu'), MINUS = /(?:^|[\s(])(?:-|minus )\s?(?:[€$£¥₹] ?)?\d|\d+ ?(?:euros?|dollars?|€|\$)? less than nothing/i;

/** The words before a currency may begin with others that are no number: “spend two dollars”. */
function read(text) {
  const t = straight(text), m = SUM.exec(t);
  if (!m) return null;
  const got = nameOf(m[1] || m[4]), words = (m[2] || m[3]).replace(/^-/, '').replace(/[.,']+$/, '');
  return { value: number(words), sign: got[0], name: got[1], rest: t.slice(m.index + m[0].length), before: t.slice(0, m.index), less: MINUS.test(t) };
}

function money(text) {
  const t = straight(text), cents = new RegExp(`(${N}) ?(?:cents?|ct|¢)(?![\\p{L}])`, 'iu').exec(t);
  if (MINUS.test(t)) return null;
  if (/\bhalf an? (?:dollar|euro|pound)\b/i.test(t)) return 0.5;
  const got = read(t);
  if (got) {
    // A number just before it that was not taken along was not understood: “a hundred twelvety dollars” is no sum.
    if (got.value === null || new RegExp(`(?:\\d|\\b(?:${WORD}))[ -]*$`, 'iu').test(got.before.replace(/\b(?:a|an)\s*$/i, ''))) return null;
    if (/^ and a half\b/i.test(got.rest)) return got.value + 0.5;
    const more = new RegExp(`^(?: and)? (${N})(?: ?(?:cents?|ct))?(?=\\s*(?:$|[.,!?]| (?:on|for|at)\\b))`, 'iu').exec(got.rest), and = more && number(more[1]);
    if (more && (and === null || and >= 100)) return null;
    return Math.round((got.value + (and || 0) / 100) * 100) / 100;
  }
  const n = cents && number(cents[1]);
  return n === null || !cents ? null : Math.round(n) / 100;
}

const shown = (n) => n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function tidy(value, was = '') {
  const t = straight(value), got = read(t), only = new RegExp(`^(?:about |around |roughly |up to |at most |max(?:imum)? )?(-?${N})(?: (?:in total|altogether|or so|at most|max))?$`, 'iu').exec(t);
  if (MINUS.test(t)) return '';
  const n = got ? got.value : only ? number(only[1]) : null;
  if (n === null || n === undefined) return t;
  if (!(n > 0)) return '';
  const name = got?.name || read(was)?.name || '', mark = !got?.name && !read(was) && /[€$£¥₹]/.exec(was)?.[0];
  // What else stands with it is theirs: “800 euros without the flight”.
  const more = got ? straight(`${got.before.replace(/^(?:about|around|roughly|up to|at most|max(?:imum)?)\s*/i, '')} ${got.rest}`) : '';
  return `${mark || ''}${shown(n)}${name ? ` ${name}` : ''}${more ? ` ${more}` : ''}`.trim();
}
function sumIn(text) {
  const got = read(text);
  if (got) return got.value === null ? null : { value: got.value, sign: got.sign };
  const n = number(straight(text));
  return n === null ? null : { value: n, sign: '' };
}

module.exports = { number, money, tidy, sumIn };
