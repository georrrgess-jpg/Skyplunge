'use strict';
// Dates in what somebody typed: how they are written, which day they are in
// words ("today", "last month"), and back again on another day.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const M = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const monthOf = (s) => MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === s.slice(0, 3).toLowerCase());
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const real = (y, m, d) => {
  const t = new Date(y, m, d);
  return t.getMonth() === m && t.getDate() === d && y > 1900 && y < 2200 ? t : null;
};
const year = (s) => (s.length === 2 ? 2000 + Number(s) : Number(s));
const two = (s, long, short) => (s.length === 2 ? long : short);

// Each gives { date, format } for a match, or null.
const SHAPES = [
  [/\b(\d{4})([-/.])(\d{2})\2(\d{2})\b/g, (m) => ({ date: real(+m[1], m[3] - 1, +m[4]), format: `YYYY${m[2]}MM${m[2]}DD` })],
  [/\b(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})\b/g, (m, monthFirst) => {
    const first = m[2] !== '.' && (+m[3] > 12 || (monthFirst && +m[1] <= 12));
    const [d, mo] = first ? [m[3], m[1]] : [m[1], m[3]], y = two(m[4], 'YY', 'YYYY');
    const D = two(d, d > 9 && two(mo, 0, 1) ? 'D' : 'DD', 'D'), Mo = two(mo, mo > 9 && two(d, 0, 1) ? 'M' : 'MM', 'M');
    return { date: real(year(m[4]), mo - 1, +d), format: [first ? Mo : D, first ? D : Mo, y].join(m[2]) };
  }],
  [new RegExp(`\\b${M} (\\d{1,2})(,?) (\\d{4})\\b`, 'gi'), (m) => ({ date: real(+m[4], monthOf(m[1]), +m[2]), format: `${name(m[1])} D${m[3]} YYYY` })],
  [new RegExp(`\\b(\\d{1,2})(\\.?) ${M} (\\d{4})\\b`, 'gi'), (m) => ({ date: real(+m[4], monthOf(m[3]), +m[1]), format: `D${m[2]} ${name(m[3])} YYYY` })],
  [new RegExp(`\\b${M} (\\d{4})\\b`, 'gi'), (m) => ({ date: real(+m[2], monthOf(m[1]), 1), format: `${name(m[1])} YYYY`, month: true })],
];
const name = (s) => (s.length > 3 || s.toLowerCase() === 'may' ? 'MMMM' : 'MMM');

/** Every date in a text, as { at, text, date, format, month } with `month` when it is a whole month. */
function dates(text, { monthFirst = true } = {}) {
  const out = [];
  for (const [re, read] of SHAPES) {
    for (const m of text.matchAll(re)) {
      const got = read(m, monthFirst);
      if (!got.date || out.some((o) => m.index < o.at + o.text.length && o.at < m.index + m[0].length)) continue;
      out.push({ at: m.index, text: m[0], ...got });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

const WAYS = {
  today: (t) => t, yesterday: (t) => add(t, -1), tomorrow: (t) => add(t, 1),
  'the first of this month': (t) => new Date(t.getFullYear(), t.getMonth(), 1), 'the first of last month': (t) => new Date(t.getFullYear(), t.getMonth() - 1, 1), 'the first of next month': (t) => new Date(t.getFullYear(), t.getMonth() + 1, 1),
  'the last of this month': (t) => new Date(t.getFullYear(), t.getMonth() + 1, 0), 'the last of last month': (t) => new Date(t.getFullYear(), t.getMonth(), 0),
  'in a week': (t) => add(t, 7), 'in two weeks': (t) => add(t, 14), 'in 30 days': (t) => add(t, 30),
};
const MONTH_WAYS = { 'this month': 0, 'last month': -1, 'next month': 1 };

/** How one would say that date on that day, or '' when it is just some date. */
function inWords({ date, month }, now) {
  const t = day(now);
  if (month) return Object.keys(MONTH_WAYS).find((k) => new Date(t.getFullYear(), t.getMonth() + MONTH_WAYS[k], 1).getTime() === date.getTime()) || '';
  return Object.keys(WAYS).find((k) => WAYS[k](t).getTime() === date.getTime()) || '';
}

const wholeMonth = (format) => !/D/.test(format);

/**
 * The date somebody means by "today", "last month", "Friday", "March 2027" or a date in full.
 * @returns the date, or null when it isn't one, or is a whole month where a day is needed
 */
function meant(words, format, { now, monthFirst = true }) {
  const t = day(now), s = words.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/^(?:for|on|the date of) /, '').replace(/'s date$/, '').replace(/[.!?]+$/, '');
  if (Object.hasOwn(WAYS, s)) return WAYS[s](t);
  const month = (d) => (wholeMonth(format) ? d : null);
  if (Object.hasOwn(MONTH_WAYS, s)) return month(new Date(t.getFullYear(), t.getMonth() + MONTH_WAYS[s], 1));
  const ago = /^(\d{1,3}) days? ago$/.exec(s), inDays = /^in (\d{1,3}) days?$/.exec(s);
  if (ago || inDays) return add(t, ago ? -ago[1] : +inDays[1]);
  const wd = /^(last |next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/.exec(s);
  if (wd) {
    const away = (DAYS.findIndex((d) => d.toLowerCase() === wd[2]) - t.getDay() + 7) % 7;
    return add(t, wd[1] === 'last ' ? away - 7 : wd[1] === 'next ' && !away ? 7 : away);
  }
  const md = new RegExp(`^${M}(?: (\\d{1,2})(?:st|nd|rd|th)?)?$`, 'i').exec(s), dm = new RegExp(`^(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${M}$`, 'i').exec(s);
  if (md || dm) {
    const m = monthOf(md ? md[1] : dm[2]), d = Number(md ? md[2] : dm[1]);
    if (d) return real(t.getFullYear(), m, d);
    return month(new Date(t.getFullYear() - (m > t.getMonth() + 6 ? 1 : 0), m, 1)); // "November", said in January, is the last one
  }
  const full = dates(words, { monthFirst })[0];
  return full && full.text.length === words.trim().length ? (full.month ? month(full.date) : full.date) : null;
}

/** A date the way it was written when it was shown, such as "MM/DD/YYYY". */
function write(date, format) {
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
  const parts = { YYYY: y, YY: String(y).slice(2), MMMM: MONTHS[m], MMM: MONTHS[m].slice(0, 3), MM: String(m + 1).padStart(2, '0'), M: m + 1, DD: String(d).padStart(2, '0'), D: d };
  return format.replace(/YYYY|YY|MMMM|MMM|MM|M|DD|D/g, (k) => parts[k]);
}

module.exports = { dates, inWords, meant, write };
