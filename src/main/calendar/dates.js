'use strict';
// Parse the date in a lookup without moving an elapsed time to tomorrow.
// Use the same local weekday, ordinal and numeric date rules as Tasks.
const { pull, referenceDay, dayKey, readSpan, MINUTE } = require('../tasks/when');
const { MONTH_FIRST, CLOCK24 } = require('../tasks/skill');
const { dayOf, minutes, span } = require('../connect/days');
const { validDay } = require('./events');

const options = (now) => ({ now, monthFirst: MONTH_FIRST(), h24: CLOCK24() });
const duration = (words) => {
  const value = readSpan(words.replace(/(\d)[- ]?(?=min|hour|hr)/i, '$1 '))?.ms / MINUTE;
  return Number.isInteger(value) && value > 0 && value <= 1440 ? value : null;
};
const numeral = '(?:\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\.?)?|noon)';
const clockRange = new RegExp('\\b(?:between|from) (' + numeral + ') (?:and|to|until|till) (' + numeral + ')(?=\\s|,|$)', 'i');
// "From half ten till eleven", "quarter past five till quarter to seven": the hour in words.
const SPOKEN = '(?:\\d{1,2}(?::\\d\\d)?|(?:half|quarter|five|ten|twenty)(?: past| to)? (?:\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midday)';
const spokenRange = new RegExp('(?:\\b(?:between|from) (' + SPOKEN + ') (?:and|to|until|till)|\\b(' + SPOKEN + ') (?:until|till)) (' + SPOKEN + ')(?=\\s|,|$)', 'i');
/** One hour in words, as minutes after midnight; what may be both is in the daytime, as with minutes(). */
function inWords(said) {
  const { spec, rest, found } = pull('at ' + said.replace(/midday/i, 'noon'), { now: 0, terse: true }), c = found && !rest && spec.clock?.length === 1 && spec.clock[0];
  return c ? (c.h < 7 && c.h > 0 ? c.h + 12 : c.h) * 60 + c.m : null;
}
function hours(words) {
  const m = clockRange.exec(words);
  const s = !m && spokenRange.exec(words);
  if (s) {
    const from = inWords(s[1] || s[2]);
    let to = inWords(s[3]);
    if (from === null || to === null) return;
    if (to <= from && to < 720) to += 720;
    return to > from ? { from, to, match: s[0] } : undefined;
  }
  if (!m) return;
  let from = minutes(m[1]), to = minutes(m[2]);
  if (from === null || to === null) return;
  // In a padded 24-hour range, 01:00 is one in the morning even on a
  // machine that normally writes afternoon appointments as "1 PM".
  if (/^0\d:\d\d$/.test(m[1])) from %= 720;
  if (/^0\d:\d\d$/.test(m[2])) to %= 720;
  const bare = (s) => /^\d{1,2}(:\d\d)?$/.test(s) && parseInt(s, 10) < 13 && !s.startsWith('0');
  if (bare(m[1]) && /a\.?m/i.test(m[2])) from %= 720;
  if (bare(m[1]) && /p\.?m/i.test(m[2]) && from < 720 && from + 720 < to) from += 720;
  if (bare(m[2]) && to < from && to < 720) to += 720;
  if (to <= from) return;
  return { from, to, match: m[0] };
}

function consistent(spec, now, words = '') {
  const dates = words.match(/\b(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.? (?:the )?\d{1,2}(?:st|nd|rd|th)?|\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|today|tomorrow|yesterday)\b/ig);
  if (dates?.length > 1 && !spec.end) return false;
  if (spec.rel?.work > 366 || spec.rel?.days > 36600 || spec.rel?.months > 1200) return false;
  if ([spec.date, spec.md, spec.dom, spec.rel].filter(Boolean).length > 1) return false;
  if (spec.wd !== undefined && (spec.md || spec.date)) {
    const actual = referenceDay({ ...spec, wd: undefined, clock: null }, now);
    if (!actual || actual.getDay() !== spec.wd) return false;
  }
  return !spec.vague && !spec.soft && !spec.sooner && !spec.same && !spec.mark && !spec.between;
}

const periods = { morning: [6, 12], afternoon: [12, 17], evening: [17, 22], night: [18, 24], tonight: [18, 24] };
function period(text, now, first = 0) {
  let words = text.trim().toLowerCase().replace(/^(?:for|to|on|in|during|over) /, '').replace(/^(?:at (?=the weekend$))?the /, '');
  const today = dayOf(now);
  const make = (d, count, mode, window) => {
    const day = dayKey(d);
    if (validDay(day)) return { from: +d, to: +dayOf(d, count), day, count, mode, window };
  };
  const h = hours(words);
  let window;
  // "After four", "before noon tomorrow", "from three on"
  const side = !h && /(?:^| )(after|past|before|until|till|from) (?:about |around )?(noon|midday|lunch|work|(?:half|quarter) (?:past|to) [\w:]+|[\w:]+(?: ?[ap]\.?m\.?| o['’]?clock)?)(?: (?:on|onwards?))?(?= (?:on |today|tonight|tomorrow|this |next |\w+day)|$)/.exec(words);
  if (side) {
    const said = side[2].replace(/midday|lunch/, 'noon').replace('work', '17:00').replace(/\bone\b/, '1'), got = pull('at ' + said, { ...options(now), terse: true }), c = got.found && !got.rest && got.spec.clock?.length === 1 && got.spec.clock[0];
    if (c) {
      const at = (c.sure || (said === 'noon') ? c.h : c.half ? (c.h % 12) + (c.half === 'pm' ? 12 : 0) : c.h < 7 ? c.h + 12 : c.h) * 60 + c.m;
      window = /before|un?til/.test(side[1]) ? { from: 0, to: at } : { from: at, to: 1440 };
      words = (words.slice(0, side.index) + words.slice(side.index + side[0].length)).trim().replace(/^on /, '');
      if (window.to <= window.from) return;
    }
  }
  if (h) {
    window = { from: h.from, to: h.to };
    words = words.replace(h.match, '').trim();
  }
  const week = /^(?:(last|next|this) )?(week|month)$/.exec(words);
  if (week) {
    const n = week[1] === 'last' ? -1 : week[1] === 'next' ? 1 : 0;
    if (week[2] === 'week') return make(dayOf(today, n * 7 - (today.getDay() + 7 - first) % 7), 7, 'week', window);
    const d = new Date(today.getFullYear(), today.getMonth() + n, 1);
    return make(d, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), 'month', window);
  }
  const month = /^(january|february|march|april|may|june|july|august|september|october|november|december)(?: (\d{4}))?$/.exec(words);
  if (month) {
    const m = 'january february march april may june july august september october november december'.split(' ').indexOf(month[1]);
    const y = Number(month[2]) || today.getFullYear() + Number(m < today.getMonth());
    return make(new Date(y, m, 1), new Date(y, m + 1, 0).getDate(), 'month', window);
  }
  if (/^(?:(?:this |next )?weekend|next \w+ days)$/.test(words)) {
    const d = span(words, now);
    if (d && d.days > 0 && d.days <= 30) return make(new Date(d.from), d.days, 'agenda', window);
    return;
  }
  if (!words || words === 'yesterday') return make(dayOf(now, words ? -1 : 0), 1, 'day', window);
  const { spec, rest, found } = pull(words, { ...options(now), terse: true });
  if (!found || rest || !consistent(spec, now, words) || spec.end || spec.rec || spec.every || spec.rel?.ms || spec.clock?.length > 1) return;
  let d = referenceDay(spec, now);
  if (spec.clock) {
    if (window) return;
    const [c] = spec.clock;
    const hour = c.sure ? c.h : c.half ? (c.h % 12) + (c.half === 'pm' ? 12 : 0) :
      spec.part === 'morning' ? c.h % 12 : spec.part || c.h < 7 ? (c.h % 12) + 12 : c.h;
    const from = hour * 60 + c.m;
    window = { from, to: from + 1, point: true };
    if (!d && !spec.md && !spec.date && spec.wd === undefined && !spec.dom) d = today;
    const wall = new Date(d);
    wall.setHours(hour, c.m);
    if (wall.getHours() !== hour || wall.getMinutes() !== c.m) return;
  } else if (spec.part && !window) {
    const [start, end] = periods[spec.part];
    window = { from: start * 60, to: end * 60 };
  }
  if (d) return make(d, 1, 'day', window);
}

module.exports = { duration, hours, options, period, consistent };
