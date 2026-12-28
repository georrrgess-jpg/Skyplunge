'use strict';
// When something is to be, in the words of a place or a trade: "this arvo", "in a fortnight", "Tuesday week", "by EOD",
// "0800", "gone nine". Each becomes a time that the task list knows. "Half seven" is half past seven in English; in German,
// Dutch and the languages of the North it is an hour earlier, so whoever speaks one of those too is asked.

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], DAY = `(${DAYS.join('|')})`;
const HOURS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
const PART = 'morning|afternoon|evening|night';
/** Days until the Tuesday after the next one. */
const weekOn = (name, now, weeks = 1) => { const n = (DAYS.indexOf(name.toLowerCase()) - now.getDay() + 7) % 7 || 7; return n + 7 * weeks; };
const END = '(?:eod|e\\.o\\.d\\.|cob|c\\.o\\.b\\.|cop|(?:the )?close of (?:business|play)|(?:the )?end of (?:play|business|(?:the )?(?:business|working|work) day))';

const RULES = [
  [/\b(?:this|the|dis) (?:arvo|avo|avvy|avie|aft|aftie)\b/gi, () => 'this afternoon'], [new RegExp(`\\b(tomorrow|yesterday|${DAYS.join('|')}) (?:arvo|avo|avvy|aft)\\b`, 'gi'), (m) => `${m[1]} afternoon`], [/\barvo\b/gi, () => 'afternoon'],
  [/\b(?:in )?a fortnight(?:['’]?s time)? (?:from )?(?:today|now|time)\b|\bin (?:a|one) fortnight(?:['’]?s time)?\b/gi, () => 'in 14 days'], [/\bin (?:a couple of|two) fortnights\b/gi, () => 'in 28 days'],
  [new RegExp(`\\b(?:on )?a fortnight on ${DAY}\\b|\\b(?:on )?${DAY} fortnight\\b`, 'gi'), (m, now) => `in ${weekOn(m[1] || m[2], now, 2)} days`],
  [new RegExp(`\\b(?:on |in )?a week (?:on |next |from |this )?${DAY}\\b|\\b(?:on )?${DAY} week\\b`, 'gi'), (m, now) => `in ${weekOn(m[1] || m[2], now)} days`],
  [/\ba week (?:from )?(?:today|now)\b|\b(?:this|the) day week\b|\btoday week\b/gi, () => 'in 7 days'], [/\ba week tomorrow\b|\btomorrow week\b/gi, () => 'in 8 days'],
  // "End of the day" is five o'clock here already, see tasks/when.js, and so is what an office calls it.
  [new RegExp(`\\b(?:by|at|before|for|till|until|around)? ?${END}(?: (?:on |of )?(today|tomorrow|(?:next )?(?:${DAYS.join('|')})))?(?=$|[,.!?]| (?:to|tae|about|that|and|please)\\b)`, 'gi'), (m) => ` ${m[1] ? `${/^(?:today|tomorrow)$/i.test(m[1]) ? '' : 'on '}${m[1]} ` : ''}at 5 pm${m[1] ? '' : ' today'}`],
  [new RegExp(`\\b(?:by|at|before)? ?(?:eow|(?:the )?end of (?:the )?(?:work(?:ing)? )?week)(?=$|[,.!?]| (?:to|tae|about|that|and|please)\\b)`, 'gi'), () => ' on Friday at 5 pm'],
  [new RegExp(`\\b(?:first thing|bright and early)(?: (?:in the morning|tomorrow(?: morning)?))\\b|\\btomorrow(?: morning)? first thing\\b|\\bfirst thing\\b`, 'gi'), () => 'tomorrow at 9 am'],
  [/\b(?:at |for )?([01]\d|2[0-3])([0-5]\d)(?: ?(?:hours|hrs|h))\b/gi, (m) => `at ${Number(m[1])}:${m[2]}`], [/\b(at|for|by) (0\d|1\d|2[0-3])([0-5]0)\b(?! ?(?:\w+ )?(?:words|people|dollars|pounds|euros|percent|%))/gi, (m) => `${m[1]} ${Number(m[2])}:${m[3]}`],
  [new RegExp(`\\bat (?:just )?(?:gone|bang on|on the dot of|around about) (\\d{1,2}|${HOURS})\\b`, 'gi'), (m) => `at ${m[1]}`], [new RegExp(`\\b(?:directly|bang on|sharp|dead on) at\\b`, 'gi'), () => 'at'], [new RegExp(`\\bat (\\d{1,2}|${HOURS}) (?:sharp|on the dot|ish|hey|like|so|then)\\b`, 'gi'), (m) => `at ${m[1]}`], [new RegExp(`\\b(half[- ](?:${HOURS})|\\d{1,2}:\\d\\d) (?:sharp|ish|like|so|then)\\b`, 'gi'), (m) => m[1]],
  [new RegExp(`\\bquarter of (\\d{1,2}|${HOURS})\\b`, 'gi'), (m) => `quarter to ${m[1]}`], [new RegExp(`\\b(quarter|ten|twenty|five) (?:till|til|before) (\\d{1,2}|${HOURS})\\b`, 'gi'), (m) => `${m[1]} to ${m[2]}`],
  [new RegExp(`\\bat the (\\d{1,2}|${HOURS})\\b(?! (?:o|of|hundred))`, 'gi'), (m) => `at ${m[1]}`], [new RegExp(`\\bfor (\\d{1,2}|${HOURS}) hours in (?:the )?(${PART})\\b`, 'gi'), (m) => `for ${m[1]} ${m[2] === 'morning' ? 'am' : 'pm'}`],
  [/\bin (?:the )?half (?:an )?hour['’]?s? time\b/gi, () => 'in half an hour'], [/\bin (\d+|\w+) (minutes|hours|days|weeks)['’]? time\b/gi, (m) => `in ${m[1]} ${m[2]}`], [/\bon the morrow\b/gi, () => 'tomorrow'], [/\bthis evenin['’]?\b/gi, () => 'this evening'],
];

/** @returns the text with times that are known here */
function times(text, now = new Date()) {
  let t = text;
  for (const [re, to] of RULES) t = t.replace(re, (...a) => { const m = a.slice(0, a.findIndex((x, i) => i && typeof x === 'number')); return to(m, now); });
  return t === text ? text : t.replace(/ {2,}/g, ' ').trim();
}

const HALF = new RegExp(`\\bhalf[- ](\\d{1,2}|${HOURS})\\b(?! (?:past|an|a|percent|of|minutes?|hours?|o['’]clock past))`, 'i');
const EARLIER = /^(?:de|nl|sv|da|no|nb|nn|fi|is|et|cs|sk|sl|hu|ru|pl|hr|sr|ca|af|lb|fy)(?:-|$)/i;
/**
 * "Half seven" said by somebody whose other language means half past six by it.
 * @param languages those they speak with him, ['en-GB', 'de']  @returns [the sentence at half past, the sentence an hour earlier], or null
 */
function twoTimes(text, languages = []) {
  const m = HALF.exec(text);
  if (!m || !languages.some((l) => EARLIER.test(l))) return null;
  const names = HOURS.split('|'), n = Number(m[1]) || names.indexOf(m[1].toLowerCase()) + 1;
  if (!(n >= 1 && n <= 12)) return null;
  const at = (h) => text.slice(0, m.index) + `${h}:30` + text.slice(m.index + m[0].length);
  return { late: { text: at(n), says: `${n}:30` }, early: { text: at(n === 1 ? 12 : n - 1), says: `${n === 1 ? 12 : n - 1}:30` } };
}

const MANY = { k: 1e3, grand: 1e3, thou: 1e3, lakh: 1e5, lac: 1e5, mil: 1e6, mill: 1e6, crore: 1e7, bn: 1e9 }, SMALLS = ['a', ...HOURS.split('|')];
/** "4k", "250 grand", "two lakhs", "3 mil" as the number they are. */
const amounts = (text) => text.replace(new RegExp(`(?<![\\w.])(\\d+(?:\\.\\d+)?|a|${HOURS}) ?(k|grand|thou|lakh|lac|mil|mill|crore|bn)s?\\b`, 'gi'), (m, n, of) => String(Math.round((Number(n) || Math.max(1, SMALLS.indexOf(n.toLowerCase()))) * MANY[of.toLowerCase()])));

module.exports = { amounts, times, twoTimes, weekOn };
