'use strict';
// The day by which something large has to be ready, as people say it in the middle of a sentence: "in March", "by June", "on
// the 14th", "in three weeks", "at Christmas". connect/days.js reads a day that stands alone; here the words around it count,
// as "by June" is the last day of May and "in March" only a guess. Pure: `now` is given, nothing is kept.
//
//   deadlineIn(text, now, { monthFirst, near, answer }) → null | { day, sure, label, said, last?, took? }
//       day 'YYYY-MM-DD', never past; sure: they named a day, and did not only hint at one; label: how to say it ("9 March",
//       "March"); said: the words as they stand in `text`, to be cut out of a title; last: the other end of "from the 9th to the 13th"
//       took: "12/3" and "next Friday" can be two days; these are the words that one of them was taken for
//       near: { day, month } the day that they speak of, so that "the 9th" is the one in its month; month: only the month of it is known
//       answer: they were asked for a day, so a bare "9" is one
//   dayIn(text, now, { near }) → 'YYYY-MM-DD' | null   one certain day, for an answer or a move; two that fit are none
//   nice(day, now) → 'today' | 'tomorrow' | 'yesterday' | 'Friday' | '9 March' | '9 March 2028'
//   add(day, n), between(a, b), isDay(key), long(day), date(day)  for keys of days; by the calendar, never by 24 hours
const { span, dayKey, dayOf, isDay, MONTH, WEEKDAY } = require('../connect/days');
const { HOLIDAYS } = require('../tasks/when');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SEASONS = { spring: 2, summer: 5, autumn: 8, fall: 8, winter: 11 };
const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, 'a couple of': 2, 'a couple': 2, 'a few': 3, half: 0.5, 'half a': 0.5 };
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth',
  'twenty[- ]first', 'twenty[- ]second', 'twenty[- ]third', 'twenty[- ]fourth', 'twenty[- ]fifth', 'twenty[- ]sixth', 'twenty[- ]seventh', 'twenty[- ]eighth', 'twenty[- ]ninth', 'thirtieth', 'thirty[- ]first'];

// --- keys of days, counted as numbers: no clock change can lose one of them ------------------------------------------------
const number = (day) => Date.UTC(+day.slice(0, 4), day.slice(5, 7) - 1, +day.slice(8, 10)) / 864e5;
const keyed = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const add = (day, n) => keyed(number(day) + n);
const between = (a, b) => number(b) - number(a);
const today = (now) => dayKey(new Date(now));
const key = (y, m, d) => dayKey(new Date(y, m, d));

function nice(day, now) {
  const n = between(today(now), day), [y, m, d] = day.split('-').map(Number);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${d} ${MONTHS[m - 1]}${Math.abs(n) > 300 ? ` ${y}` : ''}`;
}
/** "9 March", whatever year it is. */
const date = (day) => `${Number(day.slice(8))} ${MONTHS[day.slice(5, 7) - 1]}`;
/** "Tuesday, March 9, 2027", for whoever has to look something up for that day. */
function long(day) {
  const [y, m, d] = day.split('-').map(Number);
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

// --- what stands in a sentence -----------------------------------------------------------------------------------------------
const ORD = `(\\d{1,2})(?:st|nd|rd|th)|(${NTH.slice().reverse().join('|')})`; // "twenty-first" before "first"
const NTH_RE = NTH.map((w) => new RegExp(`^${w}$`, 'i'));
const dateOf = (digits, word) => (digits ? Number(digits) : NTH_RE.findIndex((re) => re.test(word || '')) + 1);
const monthOf = (word) => MONTHS.findIndex((m) => m.toLowerCase().startsWith(word.toLowerCase().slice(0, 3)));
const YEAR = '(?:,? (20\\d\\d))?';
const FEASTS = Object.keys(HOLIDAYS).sort((a, b) => b.length - a.length).join('|');
const BY = '(?:by|before|until|till|no later than|not later than)';
const LEAD = `(?:(${BY}|in time for|in|at|on|for|over|during|around|about|from|is|was) )?(?:the )?`;
const re = (s, flags = 'giu') => new RegExp(`(?<![\\p{L}\\p{N}'’-])(?:${s})(?![\\p{L}\\p{N}]|[-'’]\\p{L})`, flags);
// After "the 14th" comes the end or a word that goes on with the sentence. "The 3rd floor" and "his 10th birthday" are no days.
const GOES_ON = /^(?:\s*(?:$|[.,;:!?)–—-])|\s+(?:and|but|so|at|with|to|until|till|or|then|because|if|when|where|while|is|are|please|for|as|now|instead|in|not|after|before|i|we|it|he|she|they|my|our|from|already|latest|around|about|noon|morning|afternoon|evening|any|works|suits|fits)(?!\p{L}))/iu;

/** Easter Sunday, as it is reckoned since Gauss. */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return key(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
const thanksgiving = (y) => key(y, 10, 1 + ((4 - new Date(y, 10, 1).getDay() + 7) % 7) + 21);
const feastDay = (name, y) => (name === 'easter' ? easter(y) : name === 'thanksgiving' ? thanksgiving(y) : key(y, ...HOLIDAYS[name]));

/** The next time that a date comes round; one with a year may lie in the past, and then it is none. */
function dated(date, month, year, now) {
  if (date < 1 || date > 31 || month < 0) return null;
  const here = today(now), from = year ? Number(year) : new Date(now).getFullYear();
  for (let y = from; y <= (year ? from : from + 8); y++) {
    const day = key(y, month, date);
    if (Number(day.slice(8)) === date && day >= here) return day; // 29 February waits for its year
  }
  return null;
}
const EARLIER = 10; // days: so much sooner a day may have become by a bare number; before that, the later one is meant
/** "The 14th": of this month, or of the next one that has it; of a month that is spoken of, that one's. */
function dateSoon(date, now, near = null) {
  const d = new Date(now), here = today(now);
  if (near?.day && date >= 1 && date <= 31) {
    const [y, m] = near.day.split('-').map(Number), all = (near.month ? [0] : [-1, 0, 1]).map((k) => key(y, m - 1 + k, date)).filter((x) => Number(x.slice(8)) === date && x >= here);
    const later = all.find((x) => x >= near.day), sooner = all.filter((x) => x < near.day).at(-1);
    const got = near.month ? all[0] : sooner && (!later || between(sooner, near.day) <= EARLIER) ? sooner : later;
    if (got) return got;
    if (near.month && date > Number(key(y, m, 0).slice(8))) return null; // June has no 31st
  }
  for (let k = 0; k < 3 && date >= 1 && date <= 31; k++) {
    const day = key(d.getFullYear(), d.getMonth() + k, date);
    if (Number(day.slice(8)) === date && day >= here) return day;
  }
  return null;
}
/** The first day of a stretch as a guess; of one that has begun, the middle of what is left. */
const within = (first, last, now) => (first >= today(now) ? first : add(today(now), Math.floor(Math.max(0, between(today(now), last)) / 2)));
const isBy = (lead) => new RegExp(`^${BY}$`, 'i').test(lead || '');

// Each reads one way to name a day: [pattern, (match, now, options) => { day, sure, label?, last?, point } or null]. The first
// that fits a place in the sentence has it, so what says more stands before what says less. `point`: it names one day.
/** Whether this PC writes the month first. It decides what "3/4" is taken for, and not that it is certain. */
const monthLeads = () => new Date(2020, 10, 25).toLocaleDateString([]).startsWith('11');
const point = (day, more = {}) => (day ? { day, sure: true, point: true, ...more } : null);
/** "Before the 9th" is the 8th. */
const upTo = (lead, day) => (/^before$/i.test(lead || '') && day ? add(day, -1) : day);
const range = (first, last) => (first && last && last > first ? point(first, { last }) : null);
const WAYS = [
  [re(`${LEAD}(\\d{4}-\\d{2}-\\d{2})(?:(?: to | until | ?[–-] ?)(\\d{4}-\\d{2}-\\d{2}))?`), ([, lead, a, b], now) => (!isDay(a) || a < today(now) ? null : b && isDay(b) ? range(a, b) : point(upTo(lead, a)))],
  // "From the 9th to the 13th of March", "9-13 March", "March 9 to 13"
  [re(`${LEAD}(?:${ORD}|(\\d{1,2}))(?: ?[–-] ?| (?:to|until|till|through) (?:the )?)(?:${ORD}|(\\d{1,2}))(?: of)? ${MONTH}${YEAR}`), ([, , a, aw, an, b, bw, bn, month, year], now) => {
    const first = dated(dateOf(a || an, aw), monthOf(month), year, now);
    return range(first, first && dated(dateOf(b || bn, bw), monthOf(month), first.slice(0, 4), now));
  }],
  [re(`${LEAD}${MONTH} (?:the )?(?:${ORD}|(\\d{1,2}))(?: ?[–-] ?| (?:to|until|till|through) (?:the )?)(?:${ORD}|(\\d{1,2}))(?! ?(?:am|pm|:))${YEAR}`), ([, , month, a, aw, an, b, bw, bn, year], now) => {
    const first = dated(dateOf(a || an, aw), monthOf(month), year, now);
    return range(first, first && dated(dateOf(b || bn, bw), monthOf(month), first.slice(0, 4), now));
  }],
  [re(`(?:from )?${MONTH} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: ?[–-] ?| to | until | till | through )${MONTH} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?${YEAR}`), ([, m1, d1, m2, d2, year], now) => {
    const first = dated(Number(d1), monthOf(m1), year, now);
    return range(first, first && dated(Number(d2), monthOf(m2), null, dayOf(first)));
  }],
  [re(`(from |between )?(?:${WEEKDAY},? )?(?:the )?(?:${ORD})(?: to | until | till | through | and | ?[–-] ?)(?:${WEEKDAY},? )?(?:the )?(?:${ORD})`), ([all, from, , a, aw, , b, bw], now, { near }) => {
    if (!from && (aw || / and /i.test(all))) return null; // "the second and the third"
    if (/ and /i.test(all) && !/^between/i.test(from)) return null;
    const first = dateSoon(dateOf(a, aw), now, near);
    return range(first, first && dateSoon(dateOf(b, bw), dayOf(first)));
  }],
  [re(`(?:from )?${WEEKDAY}(?: to | until | till | through )${WEEKDAY}`), ([, a, b], now) => {
    const day = (name, at) => dayKey(new Date(span(name.toLowerCase(), at).from)), first = day(a, now);
    return range(first, day(b, +dayOf(first)));
  }],
  // "The first Saturday in March", "the last weekend of March"
  [re(`(?:(${BY}|on|for|over|at) )?(?:the )?(first|second|third|fourth|last) (?:${WEEKDAY}|weekend) (?:of|in) ${MONTH}${YEAR}`), ([, lead, which, name, month, year], now) => {
    const nth = (y) => {
      const [from, to] = [key(y, monthOf(month), 1), key(y, monthOf(month) + 1, 0)], want = name ? WEEKDAYS.findIndex((d) => d.toLowerCase() === name.toLowerCase()) : 6, first = add(from, (want - dayOf(from).getDay() + 7) % 7);
      const day = /last/i.test(which) ? add(first, 7 * Math.floor(between(first, to) / 7)) : add(first, 7 * ['first', 'second', 'third', 'fourth'].indexOf(which.toLowerCase()));
      return day >= today(now) && day <= to ? day : null;
    }, y = year ? Number(year) : new Date(now).getFullYear();
    return point(upTo(lead, nth(y) || (year ? null : nth(y + 1))));
  }],
  // "Three weeks before Christmas" is a day of its own and not Christmas.
  [re(`(?:(${BY}|on) )?(a|one|two|three|four|\\d{1,2}) (day|week)s? before (${FEASTS}|easter|thanksgiving)`), ([, , n, unit, name], now) => point(add(feast(name.toLowerCase(), now), -(COUNT[n.toLowerCase()] || Number(n)) * (/week/i.test(unit) ? 7 : 1)))],
  // One day of a month
  [re(`${LEAD}(?:${WEEKDAY},? )?(?:the )?(?:${ORD}|(\\d{1,2}))(?: of)? ${MONTH}${YEAR}`), ([, lead, , d, w, n, month, year], now) => point(upTo(lead, dated(dateOf(d || n, w), monthOf(month), year, now)))],
  [re(`${LEAD}(?:${WEEKDAY},? )?${MONTH} (?:the )?(?:${ORD}|(\\d{1,2})(?! ?(?:am|pm|:)))${YEAR}`), ([, lead, , month, d, w, n, year], now) => point(upTo(lead, dated(dateOf(d || n, w), monthOf(month), year, now)))],
  [re(`${LEAD}(?:${ORD}) of (this|the|next|the next) month`), ([, lead, d, w, which], now) => {
    const at = new Date(now), date = dateOf(d, w), day = key(at.getFullYear(), at.getMonth() + (/next/i.test(which) ? 1 : 0), date);
    return Number(day.slice(8)) === date && day >= today(now) ? point(upTo(lead, day)) : null;
  }],
  [re(`${LEAD}(\\d{1,2})([/.])(\\d{1,2})(?:[/.](20\\d\\d|\\d\\d))?`), (match, now, { monthFirst }) => {
    const [all, lead, a, mark, b, y] = match, dots = mark === '.';
    if (!lead && !y && dots && !(/^\d\d\.\d\d$/.test(all) && match.input[match.index + all.length] === '.')) return null; // "4.5" is a number, and "09.03." a day
    // With dots the day stands first wherever they are used for days.
    const clear = dots || a > 12 || b > 12 || Number(a) === Number(b), first = dots || a > 12 ? false : b > 12 ? true : monthFirst ?? monthLeads(), [m, d] = first ? [a, b] : [b, a];
    const day = Number(m) <= 12 ? dated(Number(d), m - 1, y && (y.length < 4 ? `20${y}` : y), now) : null, sure = clear || monthFirst !== undefined;
    return day && { ...point(upTo(lead, day)), sure, ...(!sure && { took: all.slice((lead || '').length).replace(/^\s*(?:the )?/, '') }) };
  }],
  // Parts of a month and the whole of one
  [re(`(?:(${BY}|in|at|around|towards|for|on) )?(?:the )?(end|last day|late|early|beginning|start|first week|middle|mid)[- ](?:of )?(?:the )?(?:(this|next|the) (month|year)|month|year|${MONTH}${YEAR})`), ([all, lead, part, which, unit, month, year], now) => {
    const at = new Date(now), y = at.getFullYear(), whole = month ? null : unit || /year$/i.test(all) ? (/year/i.test(unit || all) ? 'year' : 'month') : 'month', next = /next/i.test(which || '') ? 1 : 0;
    const [from, to] = whole === 'year' ? [key(y + next, 0, 1), key(y + next, 11, 31)] : whole ? [key(y, at.getMonth() + next, 1), key(y, at.getMonth() + next + 1, 0)] : monthly(monthOf(month), year, now);
    const late = /^(?:end|last|late)/i.test(part), day = late ? to : /^mid/i.test(part) ? add(from, Math.floor(between(from, to) / 2)) : from;
    return day < today(now) ? null : { day, sure: isBy(lead) || /^last/i.test(part), point: /^last/i.test(part) };
  }],
  [re(`(?:(${BY}|in|for|at) )?(?:the )?(second|third|last) week (?:of|in) ${MONTH}${YEAR}`), ([, lead, which, month, year], now) => {
    const [from, to] = monthly(monthOf(month), year, now), day = /last/i.test(which) ? add(to, -6) : add(from, /second/i.test(which) ? 7 : 14);
    return day < today(now) ? null : isBy(lead) ? { day: add(day, 6), sure: true } : { day, sure: false };
  }],
  [re(`(?:(${BY}|at) )?(?:the )?(end|beginning|start) of (20\\d\\d)`), ([, lead, part, y], now) => {
    const day = key(Number(y), /end/i.test(part) ? 11 : 0, /end/i.test(part) ? 31 : 1);
    return day < today(now) ? null : { day, sure: isBy(lead) };
  }],
  [re(`(${BY}|in|to|for|during|around|over|this|next|sometime in) (?:the )?(next |this |coming )?${MONTH}${YEAR}`), ({ input, 1: lead, 2: which, 3: month, 4: year }, now) => {
    if (/^to$/i.test(lead) && !MOVES.test(input)) return null; // “moved to April”
    let [from, to] = monthly(monthOf(month), year, now);
    if (/next/i.test(which || lead) && between(today(now), from) < 45 && !year) [from, to] = monthly(monthOf(month), Number(from.slice(0, 4)) + 1, now);
    if (!isBy(lead) || /^until|till/i.test(lead)) return isBy(lead) ? ready(add(to, 0), now) : to < today(now) ? null : { day: within(from, to, now), sure: false, label: `${MONTHS[monthOf(month)]}${year ? ` ${year}` : ''}` };
    if (from <= today(now)) [from] = monthly(monthOf(month), Number(from.slice(0, 4)) + 1, now); // "by March" in March
    return ready(add(from, -1), now);
  }],
  [re('(?:(by|before|for|in|until) )?(this|next) (month|year)'), ([, lead, which, unit], now) => {
    const at = new Date(now), y = at.getFullYear(), next = /next/i.test(which) ? 1 : 0, year = /year/i.test(unit);
    const from = year ? key(y + next, 0, 1) : key(y, at.getMonth() + next, 1), to = year ? key(y + next, 11, 31) : key(y, at.getMonth() + next + 1, 0);
    if (isBy(lead) && next) return ready(add(from, -1), now);
    return { day: next ? from : within(from, to, now), sure: false, label: `${which} ${unit}`.toLowerCase() };
  }],
  [re('(?:in|during|by|before) (20\\d\\d)'), ([all, y], now) => {
    const from = key(Number(y), 0, 1), by = /^b/i.test(all);
    return key(Number(y), 11, 31) < today(now) ? null : by ? ready(add(from, -1), now) : { day: within(from, key(Number(y), 11, 31), now), sure: false, label: y };
  }],
  // So long from now
  [re(`(?:(in|within|after) )?(?:(about|around|roughly|some) )?(a couple of|a couple|a few|half a|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,3}) (day|week|fortnight|month|year)s?(?:['’]s?)?(?: time)?( from now| from today)?`), ([, lead, about, n, unit, after], now) => {
    if (!lead && !after) return null; // "three days in Rome"
    const many = COUNT[n.toLowerCase()] ?? Number(n), d = new Date(now), months = { month: 1, year: 12 }[unit.toLowerCase()];
    let day = null;
    if (months) {
      const whole = Math.floor(many * months), last = new Date(d.getFullYear(), d.getMonth() + whole + 1, 0).getDate();
      day = whole ? key(d.getFullYear(), d.getMonth() + whole, Math.min(d.getDate(), last)) : add(today(now), 15);
    } else day = add(today(now), Math.round(many * { day: 1, week: 7, fortnight: 14 }[unit.toLowerCase()]));
    return day > '2100' || many > 400 ? null : { day, sure: (!months || /within/i.test(lead || '')) && !about && !/couple|few|half/i.test(n), point: !months };
  }],
  [re(`(?:in )?a (week|fortnight) (?:from|after|on) (tomorrow|today|${WEEKDAY})`), ([, unit, from], now) => point(add(dayKey(new Date(span(from.toLowerCase(), now).from)), /week/i.test(unit) ? 7 : 14))],
  [re('(?:in )?the week after next'), (m, now) => ({ day: add(dayKey(new Date(span('next week', now).from)), 7), sure: false, label: 'the week after next' })],
  [re(`(?:(two|three|four|\\d{1,2}) weeks from (tomorrow|today|${WEEKDAY})|(?:on )?${WEEKDAY} week)`), ([, n, from, , day], now) => point(add(dayKey(new Date(span((from || day).toLowerCase(), now).from)), 7 * (n ? COUNT[n.toLowerCase()] || Number(n) : 1)))],
  // Feasts and seasons
  [re(`${LEAD}(${FEASTS}|easter|thanksgiving)(?! (?:party|card|cards|dinner|present|presents|gift|gifts|tree|list|lunch|market)(?!\\p{L}))`), ([, lead, name], now) => (lead || /^(?:new|valentine|christmas (?:eve|day)|boxing)/i.test(name) ? { ...point(upTo(lead, feast(name.toLowerCase(), now))), sure: !/^(?:over|around|about|during)$/i.test(lead || '') } : null)],
  [re(`(${BY}|in|this|next|over|during|for) (?:the |this |next )?(spring|summer|autumn|fall|winter)`), ([, lead, season], now) => {
    if (/^fall$/i.test(season) && !/^(?:in|this|next|by)$/i.test(lead)) return null;
    const [from, to] = monthly(SEASONS[season.toLowerCase()], null, now, 3);
    return isBy(lead) && add(from, -1) >= today(now) ? { day: add(from, -1), sure: false } : { day: within(from, to, now), sure: false, label: season.toLowerCase() };
  }],
  // This week and the next
  [re(`(?:(${BY}|at|for) )?(?:the )?end of (?:the |this |next )?week`), ([all], now) => {
    const d = new Date(now).getDay(), friday = add(today(now), (5 - d + 7) % 7 + (/next/i.test(all) ? 7 : 0));
    return point(friday);
  }],
  [re('(?:(by|before|on|over|for|at|during|until) )?(?:the )?(this |next |coming )?weekend'), ([, lead, which], now) => {
    const d = span(`${/next/i.test(which || '') ? 'next ' : ''}weekend`, now), day = dayKey(new Date(d.from));
    return lead || which ? { day: isBy(lead) ? later(add(day, -1), now) : day, sure: isBy(lead) } : null;
  }],
  [re('(?:(by|before|in|during|for|until) )?next week'), ([, lead], now) => {
    const monday = dayKey(new Date(span('next week', now).from));
    return isBy(lead) ? ready(add(monday, -1), now) : { day: monday, sure: false, label: 'next week' };
  }],
  [re(`(?:(${BY}|on|for|from) )?(?:the )?(day after tomorrow|tomorrow|today|tonight)`), ([, lead, day], now) => point(later(upTo(lead, dayKey(new Date(span(day, now).from))), now))],
  [re(`(?:(${BY}|on|for|from|to|is|was) )?(?:(this|next|coming) )?${WEEKDAY}(?:,? the (?:${ORD}))?`), ([all, lead, which, name, d, w], now, { near }) => {
    if (d || w) return point(upTo(lead, dateSoon(dateOf(d, w), now, near)));
    const got = span(`${which ? `${which.toLowerCase()} ` : ''}${name.toLowerCase()}`, now) || null;
    // "Next Friday" on a Monday is this week's for some: the sooner one is planned for, and he says that it is a guess.
    if (!got) return { day: dayKey(new Date(span(name.toLowerCase(), now).from)), sure: false, point: true, took: all.slice((lead ? `${lead} ` : '').length) };
    return point(later(upTo(lead, dayKey(new Date(got.from))), now));
  }],
  // "The 14th", last, as it says the least
  [re(`(?:(${BY}|on|for|from|to|is|was|around|about) )?(the )?(?:${ORD})`), (m, now, { near }) => {
    const [all, lead, the, d, w] = m, rest = m.input.slice(m.index + all.length), alone = m.index === 0 && !rest.replace(/[.!?\s]/g, '');
    if ((!lead && !the && !alone) || !GOES_ON.test(rest)) return null;
    if (w && /^(?:first|second|third)$/i.test(w) && !/^(?:on|by|before|until|till|from|to)$/i.test(lead || '') && !alone) return null; // "the second is cheaper"
    return point(upTo(lead, dateSoon(dateOf(d, w), now, near)), { sure: !/^(?:around|about)$/i.test(lead || '') });
  }],
];
const later = (day, now) => (day && day < today(now) ? today(now) : day);
/** The last day before a stretch begins: certain, as whoever says "by June" has named an end. */
const ready = (day, now) => (day < today(now) ? null : { day, sure: true });
const feast = (name, now) => { const y = new Date(now).getFullYear(), day = feastDay(name, y); return day >= today(now) ? day : feastDay(name, y + 1); };
/** First and last day of the next such month, or of `many` months from there; one that goes on counts. */
function monthly(month, year, now, many = 1) {
  const at = new Date(now);
  let y = year ? Number(year) : at.getFullYear() - (many > 1 ? 1 : 0);
  while (!year && key(y, month + many, 0) < today(now)) y++;
  return [key(y, month, 1), key(y, month + many, 0)];
}

const INSTEAD = /\b(?:not|instead of|rather than|no longer)\s+(?:(?:on|by|in|at|for)\s+)?(?:the\s+)?$/i;
const MOVES = /\b(?:mov(?:e|ed|es|ing)|chang(?:e|ed|es)|shift(?:ed)?|postponed?|push(?:ed)?|reschedul(?:e|ed)|switch(?:ed)?|brought forward|delayed)\b/i;

/** "In March, the 9th until the 13th": a bare number is of the month that is named beside it. */
const BESIDE = new RegExp(`(?<![\\p{L}\\d])(?:in|during|for|this|next|early|late|mid)[- ]${MONTH}${YEAR}(?![\\p{L}\\d])`, 'iu');
function beside(t, now) {
  const [, month, year] = BESIDE.exec(t) || [];
  return month ? { day: monthly(monthOf(month), year, now)[0], month: true } : null;
}

/** All days that stand in a text, in their order. */
function all(text, now, given = {}) {
  const t = String(text ?? '').slice(0, 2000).replace(/[‘’]/g, "'"), taken = [], near = beside(t, now) || given.near || null, options = { ...given, near };
  if (!/\d|day|week|fortnight|month|year|end|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|christmas|easter|halloween|new|thanksgiving|spring|summer|autumn|fall|winter|tomorrow|tonight|th\b|first|second|third|valentine/i.test(t)) return taken;
  // In "moved from the 9th to the 10th" the two are no stretch: only where it goes to counts.
  const moves = MOVES.test(t);
  for (const [pattern, reads] of WAYS) {
    pattern.lastIndex = 0;
    for (let m; (m = pattern.exec(t)); ) {
      if (/[\p{L}]\.$/u.test(m[0])) m[0] = m[0].slice(0, -1); // the end of the sentence, and not of “Mar.”
      const from = m.index, to = from + m[0].length;
      if (!m[0]) { pattern.lastIndex++; continue; }
      if (taken.some((x) => from < x.to && x.from < to)) continue;
      const got = reads(m, now, options);
      if (!got || (got.last && moves)) { pattern.lastIndex = from + Math.max(1, m[0].search(/\s|$/)); continue; }
      const { day, sure = true, label = nice(got.day, now), ...more } = got;
      taken.push({ day, sure, label, said: m[0], lead: (m[0].match(new RegExp(`^${BY}`, 'i')) || [''])[0], ...more, from, to });
    }
  }
  taken.sort((a, b) => a.from - b.from);
  const left = taken.filter((x) => !INSTEAD.test(t.slice(0, x.from)) && !(moves && taken.length > 1 && /^from /i.test(x.said)));
  return left.map((x) => ({ ...x, due: /\b(?:due|deadline|hand(?:ed)? in|ready(?! for)|done|finished|finish|leave|leaving|fly|flying|flight)\b[^.;,]{0,30}$/i.test(t.slice(0, x.from)) }));
}

const EITHER = /^,? or(?: maybe| perhaps| on| even)?(?: the)? ?$/i;
const ONLY_MONTH = new RegExp(`^\\s*${MONTH}${YEAR}[.!?\\s]*$`, 'i');
function deadlineIn(text, now, options) {
  if (ONLY_MONTH.test(String(text ?? ''))) { // "March", as the answer to "when?"
    const got = deadlineIn(`in ${String(text).trim()}`, now, options);
    return got && { ...got, said: got.said.slice(3) };
  }
  const number = options?.answer && /^(?:(?:on|it's|its|for) )?(?:the )?(\d{1,2})[.!\s]*$/i.exec(String(text ?? '').trim());
  if (number) { const day = dateSoon(Number(number[1]), now, options.near); return day && { day, sure: true, label: nice(day, now), said: String(text).trim() }; }
  const found = all(text, now, options);
  if (!found.length) return null;
  // "The 9th or the 10th" is not decided yet: planned for the first, and said.
  const [a, b] = found, t = String(text).slice(0, 2000);
  if (b && a.point && b.point && EITHER.test(t.slice(a.to, b.from))) return { day: a.day, sure: false, label: a.label, said: t.slice(a.from, b.to), took: t.slice(a.from, b.to).replace(/^(?:on|by|for) /i, '') };
  // What they call the end counts more than what is named by the way, and a day more than a month.
  const weight = (x) => (x.due ? 4 : 0) + (x.lead ? 2 : 0) + (x.sure ? 1 : 0);
  // "We leave on the 9th and come back on the 14th": of two that weigh the same, the first.
  const best = found.reduce((a, b) => (weight(b) > weight(a) ? b : a));
  return { day: best.day, sure: best.sure, label: best.label, said: best.said, ...(best.last && { last: best.last }), ...(best.took && !best.sure && { took: best.took }) };
}

function dayIn(text, now, options) {
  const t = String(text ?? '').trim(), bare = /^(?:the )?(\d{1,2})[.!]?$/i.exec(t);
  if (bare) return dateSoon(Number(bare[1]), now, options?.near); // "9", as the answer to "which day?"
  const days = new Set(all(t, now, options).map((x) => (x.sure && x.point ? x.day : '?')));
  const [day] = days;
  return days.size === 1 && day !== '?' ? day : null;
}

module.exports = { deadlineIn, dayIn, nice, long, date, add, between, isDay, today, number, keyed };
