'use strict';
// Numbers as people write them in a contract: in figures or in words, with or without a unit of time.
// "Three days" and "3 days" are the same amount here, so a deadline that was moved is never taken for new wording.
const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const VALUE = new Map([...ONES.map((w, i) => [w, i + 1]), ...TENS.map((w, i) => [w, (i + 2) * 10]),
  ['half', 0.5], ['twice', 2], ['double', 2], ['triple', 3], ['dozen', 12], ['hundred', 100], ['thousand', 1000], ['million', 1e6]]);
const word = '(?:' + [...VALUE.keys()].join('|') + ')';
const amounts = new RegExp('(?<![\\p{L}\\p{N}])' + word + 's?(?![\\p{L}\\p{N}])', 'iu');

const DAYS = { minute: 1 / 1440, hour: 1 / 24, day: 1, night: 1, week: 7, fortnight: 14, month: 30.4, quarter: 91, year: 365 };
const unit = '(?:' + Object.keys(DAYS).join('|') + ')s?';
const which = '(?:(?:business|calendar|working|full|whole|consecutive|clear)\\s+)?';
// Forty hours a week is how much somebody works, and eighteen years is how old they are. Neither is a deadline.
const until = '(?![\\p{L}\\p{N}])(?!\\s+(?:per|a|an|each|every|old|or older|of age)(?![\\p{L}]))';
const figure = '(?:\\d+(?:[.,]\\d+)?|(?:a\\s+)?' + word + '(?:[-\\s]+' + word + ')*)';
const spans = new RegExp('(?<![\\p{L}\\p{N}])' + figure + '[-\\s]+' + which + unit + until, 'iu');
const unitNext = new RegExp('^[-\\s]*' + which + unit + until, 'iu'), unitOnly = new RegExp('^\\W*' + which + unit + '\\W*$', 'iu');
const numberLast = new RegExp(figure + '[-\\s]*$', 'iu'), hasNumber = (s) => /\d/.test(s) || amounts.test(s);

/** Whether what was changed is part of a time span whose other half stands before or after it. */
function inSpan(left, right, before, after) {
  if (hasNumber(left) && hasNumber(right)) return unitNext.test(after);
  return unitOnly.test(left) && unitOnly.test(right) && numberLast.test(before);
}

/** The first amount in a text as a number, or null. Reads 1,200.50 as well as 1.200,50. */
function amount(text) {
  const figures = /\d(?:[\d.,\u00a0\u202f’' ]*\d)?/.exec(text)?.[0];
  if (figures) {
    const bare = figures.replace(/[\s\u00a0\u202f’']/g, ''), cut = Math.max(bare.lastIndexOf('.'), bare.lastIndexOf(','));
    const whole = cut < 0 || (bare.length - cut - 1 === 3 && !/^0/.test(bare));
    return whole ? Number(bare.replace(/[.,]/g, '')) : Number(bare.slice(0, cut).replace(/[.,]/g, '') + '.' + bare.slice(cut + 1));
  }
  let sum = null, part = 0;
  for (const w of text.toLowerCase().split(/[^\p{L}]+/u)) {
    const n = VALUE.get(w.replace(/s$/, '')) ?? VALUE.get(w);
    if (n === undefined) {
      if (sum !== null || part) break;
      continue;
    }
    if (n >= 1000) (sum = (sum || 0) + (part || 1) * n), (part = 0);
    else if (n === 100 || n === 12 && w.startsWith('dozen')) part = (part || 1) * n;
    else part += n;
  }
  return sum === null && !part ? null : (sum || 0) + part;
}
/** How long a time span is, in days, or null. */
function days(text) {
  const n = amount(text), u = new RegExp('(?<![\\p{L}])(' + Object.keys(DAYS).join('|') + ')s?(?![\\p{L}])', 'iu').exec(text)?.[1].toLowerCase();
  return n === null || !u ? null : n * DAYS[u];
}
module.exports = { amounts, spans, inSpan, amount, days };
