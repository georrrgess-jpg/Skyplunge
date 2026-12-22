'use strict';
// Times the way people say them. "Every weekday at half past eight" becomes a
// rule, a rule has a next moment, and both can be put back into words.
//
// Rules hold what the clock on the wall says ("9:00 on weekdays"), never a count of
// milliseconds, so they stay right when daylight saving starts or ends:
//   { type: 'once', day: '2026-12-24', times: [540] }          times are minutes after midnight
//   { type: 'at', at: ms }                                      "in 20 minutes"
//   { type: 'timer', ms, ends, left }                           counts down; `left` while it is paused
//   { type: 'day', n, times, anchor }                           every n days, counted from the day `anchor`
//   { type: 'week', n, days: [1, 5], times, anchor }            0 is Sunday
//   { type: 'month', n, dom | nth + wd, times, anchor }         dom -1 is the last day
//   { type: 'year', month, dom, times }
//   { type: 'every', ms, from, between: [540, 1020], days }     every so many minutes
//   { type: 'start' }                                           when Bob starts

const SECOND = 1000, MINUTE = 60e3, HOUR = 3600e3, DAY = 86400e3;
const MORNING = 9 * 60;
const PARTS = { morning: MORNING, afternoon: 14 * 60, evening: 18 * 60, night: 21 * 60, tonight: 20 * 60 };

// ------------------------------------------------------------------ numbers ---
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const alt = (list) => [...list].sort((a, b) => b.length - a.length).join('|');
const ONE = alt(ONES.slice(1));
const NUMBER = `(?:\\d+(?:\\.\\d+)?|(?:${alt(Object.keys(TENS))})(?:[- ](?:${ONES.slice(1, 10).join('|')}))?|${ONE})`;
const COUNT = `(?:${NUMBER}|an?|a couple(?: of)?|a few)`;

function toNumber(said) {
  const s = said.toLowerCase().trim().replace(/ of$/, '');
  if (/^\d/.test(s)) return Number(s);
  if (/^an?$/.test(s)) return 1;
  if (/couple/.test(s)) return 2;
  if (/few/.test(s)) return 5;
  const [a, b] = s.split(/[- ]/);
  return a in TENS ? TENS[a] + (b ? ONES.indexOf(b) : 0) : ONES.indexOf(a);
}

const ORDINALS = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first'.split(' ');
const ORDINAL = `(?:\\d{1,2}(?:st|nd|rd|th)|${alt(ORDINALS).replace(/-/g, '[- ]')})`;
const toOrdinal = (s) => (/^\d/.test(s) ? parseInt(s, 10) : ORDINALS.indexOf(s.toLowerCase().replace(' ', '-')) + 1);

// ----------------------------------------------------------------- calendar ---
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYNAME = `(?:${DAYS.join('|')})`;
const DAYSHORT = '(?:sun(?:day)?|mon(?:day)?|tues?(?:day)?|wed(?:nesday)?|thu(?:rs?)?(?:day)?|fri(?:day)?|sat(?:urday)?)';
const MONTHNAME = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?';
const dayIndex = (s) => DAYS.findIndex((d) => d.startsWith(s.toLowerCase().slice(0, 3)));
const monthIndex = (s) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3)));
const daysIn = (said) => [...new Set((said.match(new RegExp(`\\b${DAYSHORT}s?\\b`, 'gi')) || []).map(dayIndex))].sort((a, b) => a - b);

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const lastOf = (y, m) => new Date(y, m + 1, 0).getDate();
/** That minute of that day, by the clock on the wall. An hour skipped in spring gives the next one. */
const moment = (d, minutes) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(minutes / 60), minutes % 60).getTime();
/** Whole days between two dates; rounding takes care of days of 23 or 25 hours. */
const daysBetween = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));

// -------------------------------------------------------------- next moment ---
/** The first moment of this rule after `from`, or null when there is none left. */
function nextAfter(when, from) {
  if (!when || when.type === 'start') return null;
  if (when.type === 'at') return when.at > from ? when.at : null;
  if (when.type === 'timer') return when.ends && when.ends > from ? when.ends : null;
  const start = new Date(from);
  const first = (day) => {
    for (const t of when.times) {
      const at = moment(day, t);
      if (at > from) return at;
    }
    return null;
  };
  if (when.type === 'once') return first(parseDay(when.day));
  if (when.type === 'day' || when.type === 'week') {
    const anchor = parseDay(when.anchor);
    // One day back as well: a time after midnight may belong to the day before.
    for (let i = 0; i <= 7 * when.n + 7; i++) {
      const day = addDays(start, i);
      if (day < anchor && when.anchor !== dayKey(day)) continue;
      const fits = when.type === 'day' ? daysBetween(anchor, day) % when.n === 0 : when.days.includes(day.getDay()) && (daysBetween(mondayOf(anchor), mondayOf(day)) / 7) % when.n === 0;
      const at = fits && first(day);
      if (at) return at;
    }
    const later = addDays(anchor, 0);
    return later > start ? nextAfter(when, later.getTime() - 1) : null;
  }
  if (when.type === 'month') {
    const anchor = parseDay(when.anchor);
    for (let i = 0; i <= when.n * 2 + 1; i++) {
      const month = new Date(start.getFullYear(), start.getMonth() + i, 1);
      const passed = (month.getFullYear() - anchor.getFullYear()) * 12 + month.getMonth() - anchor.getMonth();
      if (passed < 0 || passed % when.n) continue;
      const day = dayOfMonth(when, month);
      const at = day && first(day);
      if (at) return at;
    }
    return null;
  }
  if (when.type === 'year') {
    for (let y = start.getFullYear(); y <= start.getFullYear() + 1; y++) {
      const at = first(new Date(y, when.month, Math.min(when.dom, lastOf(y, when.month))));
      if (at) return at;
    }
    return null;
  }
  if (when.type === 'every') {
    if (!when.between && !when.days) return when.from + (Math.floor(Math.max(0, from - when.from) / when.ms) + 1) * when.ms;
    const [a, b] = when.between || [0, 24 * 60 - 1];
    for (let i = 0; i <= 8; i++) {
      const day = addDays(start, i);
      if (when.days && !when.days.includes(day.getDay())) continue;
      const open = moment(day, a);
      const at = open > from ? open : open + (Math.floor((from - open) / when.ms) + 1) * when.ms;
      if (at <= moment(day, b)) return at;
    }
  }
  return null;
}

function dayOfMonth(when, month) {
  const y = month.getFullYear(), m = month.getMonth();
  if (when.dom) return new Date(y, m, when.dom < 0 ? lastOf(y, m) : Math.min(when.dom, lastOf(y, m)));
  if (when.nth < 0) {
    const last = new Date(y, m, lastOf(y, m));
    return addDays(last, -((last.getDay() - when.wd + 7) % 7));
  }
  const day = 1 + ((when.wd - month.getDay() + 7) % 7) + (when.nth - 1) * 7;
  return day <= lastOf(y, m) ? new Date(y, m, day) : null;
}

const repeats = (when) => !!when && !['once', 'at', 'timer'].includes(when.type);

const isTimes = (t) => Array.isArray(t) && t.length > 0 && t.length < 25 && t.every((x) => Number.isInteger(x) && x >= 0 && x < 1440);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(parseDay(s)) === s;
const isDays = (d) => Array.isArray(d) && d.length > 0 && d.every((x) => Number.isInteger(x) && x >= 0 && x < 7);
const isStep = (n) => Number.isInteger(n) && n > 0 && n < 400;
/** Whether a rule read from a file makes sense. */
function valid(when) {
  if (when === null) return true;
  if (typeof when !== 'object') return false;
  switch (when.type) {
    case 'start': return true;
    case 'at': return Number.isFinite(when.at);
    case 'timer': return when.ms > 0 && (Number.isFinite(when.ends) || Number.isFinite(when.left));
    case 'once': return isDay(when.day) && isTimes(when.times);
    case 'day': return isStep(when.n) && isTimes(when.times) && isDay(when.anchor);
    case 'week': return isStep(when.n) && isTimes(when.times) && isDay(when.anchor) && isDays(when.days);
    case 'month': return isStep(when.n) && isTimes(when.times) && isDay(when.anchor) && ((Number.isInteger(when.dom) && when.dom >= -1 && when.dom <= 31 && when.dom !== 0) || (isDays([when.wd]) && [-1, 1, 2, 3, 4, 5].includes(when.nth)));
    case 'year': return Number.isInteger(when.month) && when.month >= 0 && when.month < 12 && when.dom >= 1 && when.dom <= 31 && isTimes(when.times);
    case 'every': return when.ms >= MINUTE && Number.isFinite(when.from) && (!when.between || (isTimes(when.between) && when.between.length === 2 && when.between[0] < when.between[1])) && (!when.days || isDays(when.days));
    default: return false;
  }
}

// ------------------------------------------------------- a time on the clock ---
const AMPM = '[ap]\\.? ?m\\b\\.?';
const HOUR12 = `(?:\\d{1,2}|${alt(ONES.slice(1, 13))})`;
const MINUTES = "(?:(?:oh|o|zero) (?:one|two|three|four|five|six|seven|eight|nine)|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?)";
const HOURWORD = alt(ONES.slice(1, 13));
const NAMED = 'noon|midday|midnight';
const PAST = `(?:(?:a )?quarter|half|five|ten|twenty(?:[- ]five)?|5|10|20|25)(?: minutes)? (?:past|to|after|before|till) (?:${HOUR12}|noon|midnight)(?: ${AMPM}|${AMPM}| o'?clock)?`;
// Clear by itself, wherever it stands.
const CLEAR = `(?:${PAST}|\\d{1,2}[:.]\\d{2} ?${AMPM}|\\d{1,2}:\\d{2}|${HOUR12} ?${AMPM}|${HOUR12} o'?clock(?: ${AMPM})?(?: sharp)?|(?:${HOURWORD})[- ]${MINUTES}(?: ${AMPM})?|${HOUR12} ${MINUTES} ${AMPM}|${NAMED})`;
// Only a time after a word such as "at": "read chapter 9" has none.
const LOOSE = `(?:${CLEAR}|lunch ?time|lunch|\\d{1,2}\\.\\d{2}|half ${HOUR12}|[01]\\d[0-5]\\d(?: hours)?|2[0-3][0-5]\\d(?: hours)?|\\d{1,2} \\d{2}|${HOUR12})`;
const MORE = `(?:(?:,? and|,| &) (?:at )?${LOOSE})*`;

/** @returns { h, m, half: 'am' | 'pm' | null, sure } where `sure` means that 9 can only be nine in the morning */
function readClock(said, { h24 = false } = {}) {
  let t = said.toLowerCase().trim().replace(/ sharp$/, '').replace(/ hours$/, '');
  if (/^(?:noon|midday|lunch ?time|lunch)$/.test(t)) return { h: 12, m: 0, sure: true };
  if (t === 'midnight') return { h: 0, m: 0, sure: true, late: true };
  let half = null;
  t = t.replace(/ ?([ap])\.? ?m\.?$/, (_, x) => ((half = `${x}m`), ''));
  t = t.replace(/ ?o'?clock$/, '');
  let m = /^(?:a )?(.+?)(?: minutes)? (past|to|after|before|till) (.+)$/.exec(t);
  if (m) {
    const min = m[1] === 'quarter' ? 15 : m[1] === 'half' ? 30 : toNumber(m[1]);
    const base = readClock(m[3]);
    const total = (base.h * 60 + (/past|after/.test(m[2]) ? min : -min) + 1440) % 1440;
    return { h: Math.floor(total / 60), m: total % 60, half, sure: base.sure };
  }
  m = /^half (.+)$/.exec(t);
  if (m) return { h: toNumber(m[1]), m: 30, half };
  m = /^(\d{1,2})[:. ](\d{2})$/.exec(t) || /^(\d{2})(\d{2})$/.exec(t);
  if (m) {
    const h = Number(m[1]), min = Number(m[2]);
    if (h > 24 || min > 59) return null;
    return { h: h % 24, m: min, half, sure: !half && (h > 12 || h === 0 || (/^0/.test(m[1]) && !half) || (h24 && !/ /.test(t))) };
  }
  m = new RegExp(`^(${HOUR12})[- ](${MINUTES})$`).exec(t);
  if (m) return { h: toNumber(m[1]), m: toNumber(m[2].replace(/^(?:oh|o|zero) /, '')), half };
  if (!new RegExp(`^${HOUR12}$`).test(t)) return null;
  const h = toNumber(t);
  if (h > 24 || (half && (h > 12 || h === 0))) return null;
  return { h: h % 24, m: 0, half, sure: h > 12 || h === 0 };
}

/** Minutes after midnight, or a guess when only "7" was said. */
function settleClock(c, { part, wake, now, day, near } = {}) {
  const at = (h) => (h % 24) * 60 + c.m;
  if (c.half) return at((c.h % 12) + (c.half === 'pm' ? 12 : 0));
  if (c.sure) return at(c.h);
  const am = at(c.h % 12), pm = at((c.h % 12) + 12);
  if (part === 'morning') return am;
  if (part === 'afternoon' || part === 'evening') return pm;
  if (part === 'night' || part === 'tonight') return c.h >= 5 && c.h < 12 ? pm : am;
  if (near !== undefined) {
    const awake = [am, pm].filter((t) => t >= 6 * 60 && t < 23 * 60);
    const [x, y] = (awake.length ? awake : [am, pm]).sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
    if (y === undefined || Math.abs(x - near) !== Math.abs(y - near)) return x;
  }
  if (wake) return c.h >= 4 && c.h < 12 ? am : pm;
  const usual = c.h >= 7 && c.h < 12 ? am : pm; // people mean 7 in the morning and 3 in the afternoon
  if (!day) return usual;
  // Today: whichever is still to come.
  const ahead = [am, pm].filter((t) => moment(day, t) > now);
  return ahead.includes(usual) || !ahead.length ? usual : ahead[0];
}

// ------------------------------------------------- pieces of a time expression ---
const UNIT = '(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?)';
const SHORTUNIT = '(?:seconds?|secs?|minutes?|mins?|hours?|hrs?)';
const SPAN = `(?:half an hour|half hour|an hour and a half|an hour and ${NUMBER} ${SHORTUNIT}|${COUNT} and a half (?:hours|minutes)|${COUNT} hours?,?(?: and)? ${NUMBER} (?:minutes?|mins?)|${COUNT} (?:minutes?|mins?),?(?: and)? ${NUMBER} (?:seconds?|secs?)|(?:a )?quarter of an hour|(?:three )?quarters of an hour|${COUNT} ${UNIT})`;
const size = (u) => (/^s/.test(u) ? SECOND : /^mi/.test(u) ? MINUTE : /^h/.test(u) ? HOUR : /^d/.test(u) ? DAY : /^w/.test(u) ? 7 * DAY : 0);

/** "An hour and a half" to { ms }, "3 days" to { days: 3 }, "2 months" to { months: 2 }. */
function readSpan(said) {
  const s = said.toLowerCase().trim().replace(/^for /, '');
  if (/^half (?:an )?hour$/.test(s)) return { ms: 30 * MINUTE };
  if (/^(?:a )?quarter of an hour$/.test(s)) return { ms: 15 * MINUTE };
  if (/^(?:three )?quarters of an hour$/.test(s)) return { ms: 45 * MINUTE };
  let m = /^(.+?) and a half (hours|minutes)$/.exec(s) || (/^an hour and a half$/.test(s) && [0, 'an', 'hours']);
  if (m) return { ms: (toNumber(m[1]) + 0.5) * size(m[2]) };
  m = new RegExp(`^(${COUNT}) (hours?|minutes?|mins?),?(?: and)? (${NUMBER}) (${SHORTUNIT})$`).exec(s);
  if (m) return { ms: toNumber(m[1]) * size(m[2]) + toNumber(m[3]) * size(m[4]) };
  m = new RegExp(`^(${COUNT}) (${UNIT})$`).exec(s);
  if (!m) return null;
  const n = toNumber(m[1]);
  if (/^mo/.test(m[2])) return { months: n };
  return /^[dw]/.test(m[2]) ? { days: n * (/^w/.test(m[2]) ? 7 : 1) } : { ms: n * size(m[2]) };
}

const HOLIDAYS = { 'christmas eve': [11, 24], 'christmas day': [11, 25], christmas: [11, 25], 'boxing day': [11, 26], "new year's eve": [11, 31], "new year's day": [0, 1], "new year's": [0, 1], "valentine's day": [1, 14], halloween: [9, 31] };
const PART = '(?:morning|afternoon|evening|night)';
const LEAD = '(?:(?:starting|beginning|from|on|by|this|this coming|coming|for) )?';
const DAYLIST = (day) => `${day}(?:(?:,|,? and| &) (?:every |on )?${day})*`;
const JOIN = '(?: at| in the)?';

// Each piece is [pattern, what it adds, where it may stand]. The longest that fits wins.
const PIECES = [
  // --- on the clock
  [`(?:at|by|around|about|@|for)(?: about| around| exactly)? ${LOOSE}${MORE}`, clocks],
  [`(?:at )?${CLEAR}${MORE}`, clocks],
  [LOOSE, clocks, 'terse'],
  [`(?:in the|this|at|during the) (?:mornings?|afternoons?|evenings?|night)|tonight|this ${PART}`, (s, o) => { o.part = /tonight/.test(s) ? 'tonight' : new RegExp(PART).exec(s)[0]; if (/this|tonight/.test(s)) o.date ||= 'today'; }],
  ['first thing(?: in the morning)?', (s, o) => (o.part = 'morning')],
  ['first thing tomorrow(?: morning)?', (s, o) => Object.assign(o, { part: 'morning', date: 'tomorrow' })],
  ["(?:at |by )?(?:the )?end of (?:the )?(?:work ?)?day|eod|end of day", (s, o) => (o.clock = [{ h: 17, m: 0, sure: true }])],
  // --- days
  [`${LEAD}today`, (s, o) => (o.date = 'today')],
  [`${LEAD}(?:tomorrow|tmrw)(?: (?:${PART}))?`, (s, o) => dated(o, s, 'tomorrow')],
  [`(?:on )?(?:the )?day after tomorrow(?: ${PART})?`, (s, o) => dated(o, s, 'overmorrow')],
  [`${LEAD}(?:next )?${DAYNAME}(?: (?:${PART}))?(?: next week)?|next week(?: on)? ${DAYNAME}|(?:on |this |next )${DAYSHORT}`, weekday],
  [`${DAYSHORT}(?: ${PART})?`, weekday, 'terse'],
  ['(?:sometime )?next week', (s, o) => (o.date = 'nextweek')],
  ['next month', (s, o) => (o.date = 'nextmonth')],
  [`(?:on |at |over )?(?:this|the|next) weekend`, (s, o) => (o.date = /next/.test(s) ? 'nextweekend' : 'weekend')],
  [`${LEAD}(?:the )?(?:${ORDINAL}|\\d{1,2})(?: of)? ${MONTHNAME}(?:,? \\d{4})?(?: ${PART})?`, calendarDay],
  [`${LEAD}${MONTHNAME} (?:the )?(?:${ORDINAL}|\\d{1,2})(?:,? \\d{4})?(?: ${PART})?`, calendarDay],
  [`(?:on |by |for )the (?:${ORDINAL})`, (s, o) => (o.dom = toOrdinal(new RegExp(ORDINAL).exec(s)[0]))],
  [`(?:on |by |for |starting )?\\d{4}-\\d{2}-\\d{2}`, (s, o) => (o.date = /\d{4}.*/.exec(s)[0])],
  [`(?:on |by |for |starting )?\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?`, slashed],
  [`(?:on |at |by )?(?:${Object.keys(HOLIDAYS).sort((a, b) => b.length - a.length).join('|')})`, (s, o) => (o.md = HOLIDAYS[s.replace(/^(?:on|at|by) /, '')])],
  // --- from now
  [`(?:in|after) (?:about |around )?${SPAN}(?: from now)?|${SPAN} from (?:now|today)`, (s, o) => (o.rel = readSpan(s.replace(/^(?:in|after) (?:about |around )?/, '').replace(/ from (?:now|today)$/, '')))],
  [`(?:a|one|${NUMBER}) weeks? from (?:tomorrow|${DAYNAME})|${DAYNAME} week`, (s, o) => { weekday(s, o); o.addWeeks = /week$/.test(s) ? 1 : toNumber(s.split(' ')[0]); if (/tomorrow/.test(s)) o.date = 'tomorrow'; }],
  ['(?:in )?a (?:bit|while|little while)|later (?:today|on)|later|some ?time(?: today| soon)?|soon', (s, o) => (o.vague = true)],
  // --- again and again
  [`(?:every|each)(?: single)? day|every ?day|daily|once a day`, (s, o) => (o.rec = { unit: 'day', n: 1 })],
  [`(?:every|each)(?: single)? ${PART}|nightly|(?:in the )?mornings|(?:in the )?evenings`, (s, o) => Object.assign(o, { rec: o.rec || { unit: 'day', n: 1 }, part: /night/.test(s) ? 'night' : new RegExp(PART).exec(s)[0] })],
  [`(?:only )?(?:(?:every|each|on) )?(?:week ?days?|work(?:ing)? ?days?|business days?)(?: ${PART}s?)?(?: only)?|${DAYSHORT}(?: to | through | thru | till | until | ?- ?)${DAYSHORT}|from ${DAYSHORT} (?:to|through|thru|till|until) ${DAYSHORT}|every ${DAYSHORT} (?:to|through) ${DAYSHORT}`, dayRange],
  [`(?:only )?(?:(?:every|each) weekend|(?:on |at )?(?:the )?weekends)(?: ${PART}s?)?(?: only)?`, (s, o) => named(o, s, { unit: 'week', n: 1, days: [0, 6] })],
  [`(?:only )?(?:every|each)(?: single)? ${DAYLIST(`${DAYSHORT}s?`)}(?: ${PART}s?)?(?: only)?`, (s, o) => named(o, s, { unit: 'week', n: 1, days: daysIn(s) })],
  [`(?:only )?(?:on )?${DAYLIST(`${DAYNAME}s`)}(?: ${PART}s?)?(?: only)?`, (s, o) => named(o, s, { unit: 'week', n: 1, days: daysIn(s) })],
  [`(?:only )?on ${DAYNAME}(?:(?:,|,? and| &) (?:on )?${DAYNAME})+(?: only)?`, (s, o) => named(o, s, { unit: 'week', n: 1, days: daysIn(s) })],
  [`every (?:other|second|2nd) day|every ${NUMBER} days`, (s, o) => (o.rec = { unit: 'day', n: /other|second|2nd/.test(s) ? 2 : toNumber(s.split(' ')[1]) })],
  [`every (?:other|second|2nd) ${DAYNAME}(?: ${PART})?`, (s, o) => named(o, s, { unit: 'week', n: 2, days: [dayIndex(new RegExp(DAYNAME).exec(s)[0])] })],
  [`(?:every|each) week|weekly|once a week`, (s, o) => (o.rec = { unit: 'week', n: 1, days: o.rec?.days })],
  [`every (?:other|second|2nd) week|every ${NUMBER} weeks|every fortnight|fortnightly|bi-?weekly`, (s, o) => (o.rec = { unit: 'week', n: /^every (?!other|second|2nd|fort)/.test(s) ? toNumber(s.split(' ')[1]) : 2, days: o.rec?.days })],
  [`(?:every|each) month|monthly|once a month|every other month|every ${NUMBER} months|every quarter|quarterly`, (s, o) => (o.rec = { unit: 'month', n: /other/.test(s) ? 2 : /quarter/.test(s) ? 3 : /months$/.test(s) ? toNumber(s.split(' ')[1]) : 1 })],
  [`for the (?:${ORDINAL}|last day) of the month`, (s, o) => (o.dom = /last day/.test(s) ? -1 : toOrdinal(new RegExp(ORDINAL).exec(s)[0]))],
  [`(?:on |every |for )?(?:the )?(?:${ORDINAL}|last day)(?: day)? of (?:every|each|the) month|every (?:${ORDINAL})`, (s, o) => (o.rec = { unit: 'month', n: 1, dom: /last day/.test(s) ? -1 : toOrdinal(new RegExp(ORDINAL).exec(s)[0]) })],
  [`(?:on )?the last day(?! of)`, (s, o) => (o.dom = -1)],
  [`(?:on |every )?(?:the )?(?:first|second|third|fourth|last|1st|2nd|3rd|4th) ${DAYNAME} (?:of|in) (?:every|each|the) month`, (s, o) => { const [, n, d] = new RegExp(`(first|second|third|fourth|last|1st|2nd|3rd|4th) (${DAYNAME})`).exec(s); o.rec = { unit: 'month', n: 1, nth: n === 'last' ? -1 : toOrdinal(n), wd: dayIndex(d) }; }],
  [`(?:every|each) year|yearly|annually|once a year`, (s, o) => (o.rec = { unit: 'year' })],
  [`every (?:${MONTHNAME} (?:the )?(?:${ORDINAL}|\\d{1,2})|(?:${ORDINAL}|\\d{1,2})(?: of)? ${MONTHNAME})`, (s, o) => { calendarDay(s, o); o.rec = { unit: 'year' }; }],
  [`every hour on the hour|every ${COUNT} and a half hours|every (?:${COUNT} )?(?:minutes?|mins?|hours?|hrs?)|every half (?:an )?hour|every quarter of an hour|half[- ]hourly|hourly|every other hour|every couple(?: of)? (?:minutes|hours)`, interval],
  [`(?:between|from) ${LOOSE} (?:and|to|until|till) ${LOOSE}|(?:during|in) (?:work(?:ing)?|office|business) hours|during the (?:work ?)?day`, (s, o) => { const m = new RegExp(`(?:between|from) (${LOOSE}) (?:and|to|until|till) (${LOOSE})$`).exec(s); o.between = m ? [readClock(m[1]), readClock(m[2])] : [{ h: 9, m: 0, sure: true }, { h: 17, m: 0, sure: true }]; }],
  // --- with the PC
  ["(?:when(?:ever)?|every time|each time|as soon as|once) (?:(?:bob|you|windows|(?:the|my) (?:pc|computer|laptop)) (?:starts?(?: up)?|wakes?(?: up)?|boots?(?: up)?|turns? on|opens?|comes? on)|i (?:start|turn on|boot|boot up|open|log in to|log into|start up|log on to|switch on) (?:my |the )?(?:pc|computer|laptop)|i log (?:in|on))|(?:at|on) (?:start-?up|boot|log-?in|log ?on)", (s, o) => (o.start = true)],
  ['just (?:this )?once|only once|one time(?: only)?', (s, o) => (o.once = true)],
];

function clocks(s, o, c) {
  const list = s.replace(/^(?:at|by|around|about|@|for)(?: about| around| exactly)? /, '').split(/(?:,? and|,| &) (?:at )?/).map((x) => readClock(x, c));
  if (list.some((x) => !x)) return false;
  if (o.clock) return false; // two times that do not belong together
  o.clock = list;
}
function dated(o, s, day) {
  o.date = day;
  if (/^(?:starting|beginning|from) /.test(s)) o.starting = true;
  const part = new RegExp(`${PART}$`).exec(s);
  if (part) o.part = part[0];
}
function weekday(s, o) {
  if (o.wd !== undefined) return false;
  o.wd = dayIndex(new RegExp(`\\b(?:${DAYNAME}|${DAYSHORT})\\b`).exec(s.replace(/^(?:next|this|on|by|for|from|coming) /, ''))?.[0] || '');
  if (o.wd < 0) return delete o.wd, /tomorrow/.test(s) ? undefined : false;
  o.nextWeek = /\bnext\b/.test(s);
  if (/^(?:starting|beginning|from) /.test(s)) o.starting = true;
  const part = new RegExp(`${PART}(?= next week$|$)`).exec(s);
  if (part) o.part = part[0];
}
function calendarDay(s, o) {
  const m = monthIndex(new RegExp(`\\b${MONTHNAME}(?= |,|$)`).exec(s)[0]);
  const rest = s.replace(new RegExp(`\\b${MONTHNAME}(?= |,|$)`), ' ');
  const y = /\b(\d{4})\b/.exec(rest);
  const d = new RegExp(`\\b(?:${ORDINAL}|\\d{1,2})\\b`).exec(rest.replace(/\b\d{4}\b/, ''));
  o.md = [m, toOrdinal(d[0]) || Number(d[0]), y ? Number(y[1]) : undefined];
  if (o.md[1] < 1 || o.md[1] > 31) return false;
  if (/^(?:starting|beginning|from) /.test(s)) o.starting = true;
  const part = new RegExp(`${PART}$`).exec(s);
  if (part) o.part = part[0];
}
function slashed(s, o, { monthFirst }) {
  const [a, b, y] = /\d.*/.exec(s)[0].split('/').map(Number);
  const [m, d] = (monthFirst && a <= 12) || b > 12 ? [a, b] : [b, a];
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  o.md = [m - 1, d, y ? (y < 100 ? 2000 + y : y) : undefined];
}
function named(o, s, rec) {
  o.rec = { ...rec, n: o.rec?.unit === 'week' ? Math.max(o.rec.n, rec.n) : rec.n };
  const part = new RegExp(`(${PART})s?(?: only)?$`).exec(s);
  if (part) o.part = part[1];
}
function dayRange(s, o) {
  const m = new RegExp(`(${DAYSHORT})(?: to | through | thru | till | until | ?- ?)(${DAYSHORT})$`).exec(s);
  let days = [1, 2, 3, 4, 5];
  if (m) for (days = [dayIndex(m[1])]; days.at(-1) !== dayIndex(m[2]) && days.length < 7; ) days.push((days.at(-1) + 1) % 7);
  // "Every hour on weekdays" keeps the hour.
  if (o.every) o.every.days = days;
  else named(o, s, { unit: 'week', n: 1, days: days.sort((a, b) => a - b) });
}
function interval(s, o) {
  const t = s.replace(/^every /, '');
  const span = /hourly|on the hour/.test(t) ? { ms: /half/.test(t) ? HOUR / 2 : HOUR } : t === 'other hour' ? { ms: 2 * HOUR } : readSpan(/^(?:minute|hour|min|hr)$/.test(t) ? `1 ${t}` : t.replace(/^couple/, 'a couple'));
  if (!span?.ms) return false;
  o.every = { ms: span.ms, sharp: /on the hour/.test(t), days: o.rec?.unit === 'week' ? o.rec.days : undefined };
}

const FRONT = PIECES.map(([p, add, how]) => [new RegExp(`^(?:${p})(?=[\\s,.;:!?]|$)`), add, how]);
const BACK = PIECES.map(([p, add, how]) => [new RegExp(`(?:^|[\\s,(])(?:${p})$`), add, how]);

/** Takes one piece off that end of the text. @returns what is left, or null when there is no time there */
function bite(text, spec, end, options) {
  let best = null;
  for (const [re, add, how] of end === 'front' ? FRONT : BACK) {
    if (how === 'terse' && !options.terse) continue;
    const m = re.exec(text);
    if (!m) continue;
    const said = m[0].replace(/^[\s,(]+/, '');
    // "Buy tickets for Friday" says what to buy, not when.
    if (end === 'back' && !options.terse && !options.loose && /^(?:for|from) /.test(said) && !/^from .* (?:to|until|till) /.test(said)) continue;
    if (!best || said.length > best.said.length) best = { said, add, m };
  }
  if (!best) return null;
  const mine = structuredClone(spec);
  if (best.add(best.said, mine, options) === false) return null;
  for (const k of Object.keys(spec)) delete spec[k];
  Object.assign(spec, mine, { found: true });
  const left = end === 'front' ? text.slice(best.m[0].length) : text.slice(0, best.m.index);
  return end === 'front' ? left.replace(/^[\s,.;:]+/, '') : left.replace(/[\s,;:(]+$/, '');
}

const tidy = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');

/**
 * Reads the time at the start and at the end of a sentence.
 * @param options { now, h24, monthFirst, terse: "fri 9" counts too, wake: an alarm, ends: 'front' | 'back' | 'both', near: an earlier rule to change }
 * @returns { rest, found, spec }  `rest` keeps the capitals of what was said
 */
function pull(text, options = {}) {
  let rest = text.trim().replace(/\s+/g, ' ').replace(/[.!?,;\s]+$/, (m) => (/[ap]\.m\.$/i.test(text.trim()) ? m.replace(/[!?,;\s]/g, '') : ''));
  const spec = {};
  const ends = options.ends || 'both';
  for (const end of ['front', 'back']) {
    if (ends !== 'both' && ends !== end) continue;
    for (let i = 0; i < 8 && rest; i++) {
      const low = tidy(rest);
      if (low.length !== rest.length) break; // a letter that changes length when lowered; leave such text alone
      const left = bite(low, spec, end, options);
      if (left === null) break;
      rest = end === 'front' ? rest.slice(rest.length - left.length) : rest.slice(0, left.length);
    }
  }
  return { rest, found: !!spec.found, spec };
}

/** The date meant by a piece such as "next Friday", as the start of that day. */
function dateOf(spec, now) {
  const today = addDays(new Date(now), 0);
  const ahead = (wd, from = today) => addDays(from, (wd - from.getDay() + 7) % 7);
  let day = null;
  if (spec.md) {
    const [m, d, y] = spec.md;
    day = new Date(y || today.getFullYear(), m, Math.min(d, lastOf(y || today.getFullYear(), m)));
    if (!y && day < today) day = new Date(today.getFullYear() + 1, m, Math.min(d, lastOf(today.getFullYear() + 1, m)));
  } else if (spec.dom && !spec.rec) {
    const inMonth = (k) => new Date(today.getFullYear(), today.getMonth() + k, spec.dom < 0 ? lastOf(today.getFullYear(), today.getMonth() + k) : spec.dom);
    day = inMonth(0) < today ? inMonth(1) : inMonth(0);
  } else if (spec.wd !== undefined) {
    // "Next Friday" is the one in next week; plain "Friday" the first to come.
    // On a Tuesday, "Tuesday" is a week from now; today would be "today".
    day = spec.nextWeek ? addDays(mondayOf(today), 7 + ((spec.wd + 6) % 7)) : ahead(spec.wd, addDays(today, 1));
  } else if (spec.date) {
    if (/^\d/.test(spec.date)) day = isDay(spec.date) ? parseDay(spec.date) : null;
    else
      day = {
        today: () => today,
        tomorrow: () => addDays(today, 1),
        overmorrow: () => addDays(today, 2),
        nextweek: () => addDays(mondayOf(today), 7),
        nextmonth: () => new Date(today.getFullYear(), today.getMonth() + 1, 1),
        weekend: () => ahead(6),
        nextweekend: () => addDays(mondayOf(today), 12),
      }[spec.date]();
  } else if (spec.rel?.days) day = addDays(today, spec.rel.days);
  else if (spec.rel?.months) {
    const m = new Date(today.getFullYear(), today.getMonth() + spec.rel.months, 1);
    day = new Date(m.getFullYear(), m.getMonth(), Math.min(today.getDate(), lastOf(m.getFullYear(), m.getMonth())));
  }
  return day && spec.addWeeks ? addDays(day, 7 * spec.addWeeks) : day;
}

/**
 * Turns the pieces into a rule.
 * @param old the rule that is being changed, so that "move it to 10" keeps the days
 * @returns { when, guessed } or { unsure: 'time' | 'past' | 'clash' }; `guessed` is true when the hour was left out
 */
function settle(spec, { now = Date.now(), wake = false, old = null } = {}) {
  if (!spec.found) return { unsure: 'time' };
  if (spec.start) return spec.clock || spec.rec ? { unsure: 'clash' } : { when: { type: 'start' } };
  const today = addDays(new Date(now), 0);
  const part = spec.part;
  const usual = part ? PARTS[part] : spec.date === 'weekend' ? 10 * 60 : MORNING;
  const kept = old?.times;
  const times = (near) => {
    if (spec.clock) return [...new Set(spec.clock.map((c) => settleClock(c, { part, wake, near })))].sort((a, b) => a - b);
    return part ? [PARTS[part]] : kept || [usual];
  };
  const guessed = !spec.clock && !part && !kept;

  if (spec.every) {
    const { ms, days, sharp } = spec.every;
    if (spec.clock || ms < MINUTE) return { unsure: 'clash' };
    const from = sharp ? new Date(now).setMinutes(0, 0, 0) : now;
    const between = spec.between?.map((c) => settleClock(c));
    // "9 to 5" ends in the afternoon, "9 to 11" does not.
    const [, last] = spec.between || [];
    if (between && !last.sure && !last.half) between[1] = [settleClock({ ...last, half: 'am' }), settleClock({ ...last, half: 'pm' })].find((x) => x > between[0]) ?? 0;
    if (between && between[0] >= between[1]) return { unsure: 'clash' };
    return { when: { type: 'every', ms, from, ...(between ? { between } : {}), ...(days || spec.rec?.days ? { days: days || spec.rec.days } : {}) } };
  }
  if (spec.between) return { unsure: 'clash' };

  if (spec.rec) {
    const { unit, n = 1 } = spec.rec;
    if (spec.rel || spec.once) return { unsure: 'clash' };
    const start = (spec.starting && dateOf(spec, now)) || today;
    const base = { n, times: times(old?.times?.[0]), anchor: dayKey(start) };
    if (unit === 'day' && n > 1 && !spec.starting && moment(today, base.times.at(-1)) <= now) base.anchor = dayKey(addDays(today, 1)); // today's is over
    if (unit === 'day') return spec.wd !== undefined && !spec.starting ? { unsure: 'clash' } : { when: { type: 'day', ...base }, guessed };
    if (unit === 'week') {
      const days = spec.rec.days || (spec.wd !== undefined ? [spec.wd] : old?.days || [start.getDay()]);
      // "Every other Friday" begins with the first one to come.
      if (n > 1 && !spec.starting) for (let i = 0; i < 7; i++) if (days.includes(addDays(start, i).getDay()) && moment(addDays(start, i), base.times.at(-1)) > now) { base.anchor = dayKey(addDays(start, i)); break; }
      return { when: { type: 'week', ...base, days }, guessed };
    }
    if (unit === 'month') {
      if (spec.rec.nth) return { when: { type: 'month', ...base, nth: spec.rec.nth, wd: spec.rec.wd }, guessed };
      return { when: { type: 'month', ...base, dom: spec.rec.dom || spec.dom || start.getDate() }, guessed };
    }
    if (!spec.md && !(old?.type === 'year')) return { unsure: 'time' };
    return { when: { type: 'year', month: spec.md ? spec.md[0] : old.month, dom: spec.md ? spec.md[1] : old.dom, times: base.times }, guessed };
  }

  if (spec.rel?.ms) return spec.clock || spec.date ? { unsure: 'clash' } : { when: { type: 'at', at: now + spec.rel.ms } };

  let day = dateOf(spec, now);
  if (!day && old && repeats(old)) {
    if (old.type === 'every' || old.type === 'start') return { unsure: 'clash' };
    return { when: { ...old, times: times(old.times[0]) }, guessed };
  }
  if (day && old && repeats(old)) {
    // "Move it to Friday" fits something that happens on one day of the week.
    if (old.type === 'week' && spec.wd !== undefined && old.days.length === 1) return { when: { ...old, days: [spec.wd], times: times(old.times[0]) } };
    if (old.type === 'month' && spec.dom) return { when: { type: 'month', n: old.n, dom: spec.dom, times: times(old.times[0]), anchor: old.anchor } };
    if (!spec.once) return { unsure: 'repeats' };
  }
  if (spec.vague && !spec.clock && !day) return { unsure: 'time' };
  if (spec.clock?.length > 1) return { unsure: 'clash' };
  const c = spec.clock?.[0];
  const oldDay = !day && old?.type === 'once' ? parseDay(old.day) : null;
  if (!day && !oldDay) {
    // Only a time: the next one that comes round, and awake people mean the day, not 3 at night.
    if (!c) {
      if (!part) return { unsure: 'time' };
      day = moment(today, PARTS[part]) > now ? today : addDays(today, 1);
      return { when: { type: 'once', day: dayKey(day), times: [PARTS[part]] }, guessed };
    }
    const fixed = c.sure || c.half || part || wake;
    const options = fixed ? [settleClock(c, { part, wake })] : [settleClock({ ...c, half: 'am' }), settleClock({ ...c, half: 'pm' })];
    const all = [0, 1].flatMap((k) => options.map((t) => ({ day: addDays(today, k), t }))).filter((x) => moment(x.day, x.t) > now).sort((a, b) => moment(a.day, a.t) - moment(b.day, b.t));
    const awake = all.filter((x) => x.t >= 7 * 60 && x.t < 23 * 60);
    const { day: d, t } = (fixed ? all : awake.length ? awake : all)[0];
    return { when: { type: 'once', day: dayKey(d), times: [t] } };
  }
  day ||= oldDay;
  const isToday = dayKey(day) === dayKey(today);
  let t = c ? settleClock(c, { part, wake, now, day: isToday ? day : undefined, near: oldDay || old?.times ? old?.times?.[0] : undefined }) : times()[0];
  // "Tonight at one" and "tonight at midnight" are after midnight.
  if ((c?.late && c.h === 0) || (/night/.test(part || '') && t < 5 * 60)) day = addDays(day, 1);
  if (isToday && !c && !part && moment(day, t) <= now) t = Math.min(23 * 60, (Math.floor((new Date(now).getHours() * 60 + new Date(now).getMinutes()) / 60) + 2) * 60); // "today", said in the afternoon
  if (moment(day, t) <= now) {
    if (spec.wd !== undefined && !spec.nextWeek && !spec.md) day = addDays(day, 7);
    else if (oldDay && c) return settle({ found: true, clock: spec.clock, part }, { now, wake });
    else return { unsure: 'past' };
  }
  return { when: { type: 'once', day: dayKey(day), times: [t] }, guessed };
}

/** A whole text that is nothing but a time. @returns { when, guessed } or { unsure } */
function readWhen(text, options = {}) {
  const t = text.trim().replace(/^(?:um+|uh+|maybe|let's say|say|how about|make it|do it|please|just|to|at about)[\s,]+/i, '').replace(/[\s,]+(?:please|thanks|thank you|instead|then)$/i, '');
  if (/^(?:none|never|no time|whenever|any ?time|-)$/i.test(t)) return { when: null };
  const { rest, found, spec } = pull(t, { ...options, terse: true, ends: 'front' });
  if (!found || rest) return { unsure: 'words' };
  return settle(spec, options);
}

/** "A timer for 10 minutes" */
const spanIn = (text) => {
  const m = new RegExp(`(?:^|\\s)(${SPAN})(?=[\\s,.]|$)`, 'i').exec(tidy(text));
  const span = m && readSpan(m[1]);
  return span?.ms ? { ms: span.ms, at: m.index + m[0].length - m[1].length, said: m[1] } : null;
};

/** The same rule a while later or earlier: "push it back an hour". */
function shift(when, ms, now) {
  if (!when || when.type === 'start' || when.type === 'every') return null;
  if (when.type === 'at') return { type: 'at', at: Math.max(now + SECOND, when.at + ms) };
  if (when.type === 'timer') return when.ends ? { ...when, ms: Math.max(SECOND, when.ms + ms), ends: Math.max(now + SECOND, when.ends + ms) } : { ...when, ms: when.ms + ms, left: Math.max(SECOND, when.left + ms) };
  if (when.type === 'once') {
    const at = new Date(Math.max(now + MINUTE, moment(parseDay(when.day), when.times[0]) + ms));
    return { type: 'once', day: dayKey(at), times: [at.getHours() * 60 + at.getMinutes()] };
  }
  const times = when.times.map((t) => t + Math.round(ms / MINUTE));
  return times.every((t) => t >= 0 && t < 1440) ? { ...when, times } : null;
}

// ----------------------------------------------------------- back into words ---
/** "9 AM" or "9:00", depending on what the user's Windows shows. */
function clockText(minutes, h12 = true) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h12) return `${h}:${pad(m)}`;
  if (!m && h === 12) return 'noon';
  if (!m && h === 0) return 'midnight';
  return `${h % 12 || 12}${m ? `:${pad(m)}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nthText = (n) => (n < 0 ? 'last' : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`);

function spanText(ms) {
  const s = Math.round(ms / SECOND);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), left = s % 60;
  const part = (n, unit) => (n ? `${n} ${unit}${n === 1 ? '' : 's'}` : '');
  return list([part(h, 'hour'), part(m, 'minute'), h ? '' : part(left, 'second')].filter(Boolean)) || '0 seconds';
}

/** For the middle of what Bob says: "every weekday at 9 AM", "whenever I start". */
const inline = (text) => text.replace(/^(?:Every|On|Today|Tonight|Tomorrow|When)\b/, (w) => w.toLowerCase()).replace(/^when Bob starts$/, 'whenever I start');

/** "Every weekday at 9 AM", "Tomorrow at 3 PM". `long` is for speaking: "on Friday, January 1 at 9 AM". */
function whenText(when, { now = Date.now(), h12 = true, long = false } = {}) {
  if (!when) return '';
  const at = (times) => ` at ${list(times.map((t) => clockText(t, h12)))}`;
  const dayName = (d) => cap(DAYS[d]);
  const dates = (ms) => {
    const d = new Date(ms), away = daysBetween(new Date(now), d);
    const time = at([d.getHours() * 60 + d.getMinutes()]);
    if (away === 0) return `Today${time}`;
    if (away === 1) return d.getHours() + d.getMinutes() ? `Tomorrow${time}` : `Tonight${time}`; // midnight belongs to the evening before
    if (away > 1 && away < 7) return `${long ? 'On ' : ''}${dayName(d.getDay())}${time}`;
    const year = d.getFullYear() === new Date(now).getFullYear() || (away > 0 && away < 200) ? '' : `, ${d.getFullYear()}`;
    return long ? `On ${dayName(d.getDay())}, ${cap(MONTHS[d.getMonth()])} ${d.getDate()}${year}${time}` : `${dayName(d.getDay()).slice(0, 3)}, ${cap(MONTHS[d.getMonth()]).slice(0, 3)} ${d.getDate()}${year}${time}`;
  };
  const weekdays = (days, n = 1) => {
    const same = (x) => days.length === x.length && x.every((d) => days.includes(d));
    if (n === 1 && days.length === 7) return 'every day';
    if (n === 1 && same([1, 2, 3, 4, 5])) return 'every weekday';
    if (n === 1 && same([0, 6])) return 'every weekend';
    const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const names = list(sorted.map((d) => (days.length > 2 && !long ? dayName(d).slice(0, 3) : dayName(d))));
    return n === 1 ? `every ${names}` : n === 2 ? `every other ${names}` : `every ${n} weeks on ${names}`;
  };
  switch (when.type) {
    case 'start': return 'When Bob starts';
    case 'timer': return `${cap(spanText(when.ms))}`;
    case 'at': return dates(when.at);
    case 'once': return dates(moment(parseDay(when.day), when.times[0]));
    case 'day': return `${when.n === 1 ? 'Every day' : when.n === 2 ? 'Every other day' : `Every ${when.n} days`}${at(when.times)}`;
    case 'week': return cap(weekdays(when.days, when.n)) + at(when.times);
    case 'month': {
      const day = when.dom ? (when.dom < 0 ? 'last day' : nthText(when.dom)) : `${['', 'first', 'second', 'third', 'fourth', 'fifth'][when.nth] || 'last'} ${dayName(when.wd)}`;
      return `${when.n === 1 ? `On the ${day} of every month` : `Every ${when.n} months on the ${day}`}${at(when.times)}`;
    }
    case 'year': return `Every ${cap(MONTHS[when.month])} ${when.dom}${at(when.times)}`;
    case 'every': {
      const unit = when.ms % HOUR ? spanText(when.ms).replace(/^1 minute$/, 'minute') : when.ms === HOUR ? 'hour' : `${when.ms / HOUR} hours`;
      const hours = when.between ? ` from ${clockText(when.between[0], h12)} to ${clockText(when.between[1], h12)}` : '';
      return `Every ${unit}${hours}${when.days ? ` on ${weekdays(when.days).replace(/^every (weekday|weekend)$/, '$1s').replace(/^every /, '')}` : ''}`;
    }
    default: return '';
  }
}

module.exports = { pull, settle, readWhen, readSpan, spanIn, spanText, nextAfter, repeats, valid, shift, whenText, inline, clockText, dayKey, list, cap, toNumber, NUMBER, COUNT, MINUTE, HOUR, DAY };
