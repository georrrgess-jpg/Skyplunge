'use strict';
// A weekday and a date that do not go together: "Thursday the fourteenth" when the 14th is a Wednesday. Looking for the next month
// in which they do put an event half a year away, and dropping one of the two put it on a day nobody meant. So he asks, see ../parts/dates.js.
const { dayKey } = require('./when');

const ONES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
const ORDINAL = Object.fromEntries([...ONES.map((w, i) => [w, i + 1]), ...ONES.slice(0, 9).map((w, i) => [`twenty-${w}`, 21 + i]), ['thirtieth', 30], ['thirty-first', 31]]);
const WORD = `(?:twenty|thirty)[- ](?:${ONES.slice(0, 9).join('|')})|thirtieth|${[...ONES].reverse().join('|')}`;
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\b\\.?)';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const suffix = (n) => `${n}${n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
// Only where a date can stand: "the first class flight" and "the second interview" are no days.
const DATE = new RegExp(`(\\b(?:on|for|to|until|till|by|from|of|${DAYS.join(',?|')},?|${MONTH}) (?:the )?)(${WORD})(?=$|[,.;!?]| (?:at|from|of|for|in the|to|until|and|with|${MONTH}|${DAYS.join('|')})\\b)`, 'gi');
const MONTHLY = new RegExp(`\\b(the )(${WORD})(?= of (?:${MONTH}|every|each|the|next|this))`, 'gi');

/** "For the sixteenth" as "for the 16th", so that whoever reads dates in figures reads this one. */
const figures = (text) => String(text).replace(MONTHLY, (_, lead, w) => lead + suffix(ORDINAL[w.toLowerCase().replace(' ', '-')])).replace(DATE, (_, lead, w) => lead + suffix(ORDINAL[w.toLowerCase().replace(' ', '-')]));

const WD = `(${DAYS.join('|')})`, N = '(\\d{1,2})(?:st|nd|rd|th)';
const ONE = new RegExp(`\\b(?:on )?${WD},? (?:the )?(?:${N}(?: (?:of )?(${MONTH}))?|(\\d{1,2}) (?:of )?(${MONTH}))(?![\\w:])`, 'i'), TWO = new RegExp(`\\b(?:on )?${WD},? (?:the )?(${MONTH}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?![\\w:])`, 'i');

/**
 * @returns null when the weekday fits the date or there are not both, or { match, said, near }: the words, the day with that date, and
 *   the nearest day that is that weekday
 */
function misfit(text, now = Date.now()) {
  const t = figures(text), one = ONE.exec(t), two = !one && TWO.exec(t), m = one || two;
  if (!m) return null;
  const wd = DAYS.indexOf(m[1].toLowerCase()), n = Number(one ? m[2] || m[4] : m[3]), month = one ? m[3] || m[5] : m[2], today = new Date(new Date(now).setHours(0, 0, 0, 0));
  if (n < 1 || n > 31) return null;
  const mo = month ? MONTHS.indexOf(month.toLowerCase().slice(0, 3)) : -1;
  let said = null;
  for (let k = 0; k < 13 && !said; k++) {
    const d = new Date(today.getFullYear(), today.getMonth() + k, n);
    if (d.getDate() === n && d >= today && (mo < 0 || d.getMonth() === mo)) said = d;
  }
  if (!said || said.getDay() === wd) return null;
  const off = (wd - said.getDay() + 7) % 7, near = new Date(said);
  near.setDate(near.getDate() + (off > 3 ? off - 7 : off));
  if (near < today) near.setDate(near.getDate() + 7);
  return { text: t, match: m[0], said, near };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const label = (d) => `${cap(DAYS[d.getDay()])} the ${suffix(d.getDate())}`;
/** The sentence with that day instead. */
const settled = (fit, day) => fit.text.replace(fit.match, `on ${dayKey(day)}`);

module.exports = { figures, misfit, label, settled, suffix };
