'use strict';
// Arithmetic on explicit clock readings and durations. Appointments, dates
// and guesses about whether "five" is AM or PM belong elsewhere.
const { figures } = require('./language');
const { readSpan, spanText, clockText, MINUTE } = require('./tasks/when');

function clock(s) {
  if (/^(?:noon|midday|midnight)$/.test(s)) return { minutes: s === 'midnight' ? 0 : 720, named: true, h12: true };
  const m = /^(\d{1,2})(?::([0-5]\d))?(?: ?([ap])\.?m\.?)?$/.exec(s);
  if (!m) return null;
  const [, h, minute, part] = m;
  let hour = Number(h);
  if (part) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (part === 'p' ? 12 : 0);
  } else if (h.length !== 2 || hour > 23 || !minute) return null;
  return { minutes: hour * 60 + Number(minute || 0), h12: !!part };
}

function duration(s) {
  // A timer may use an estimate for "a few minutes". A calculation may
  // only use precise quantities, even before "and a half".
  if (/\b(?:few|couple|for)\b|^quarters\b/.test(s)) return null;
  if (/ and a half (hours|minutes)$/.test(s) && !/^\d+ and /.test(s)) return null;
  const span = s.replace(/^3 quarters of an hour$/, 'three quarters of an hour').replace(/^1 hour and a half$/, 'an hour and a half');
  const ms = readSpan(span)?.ms;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}

const measure = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** The answer in words, or null unless the entire question is arithmetic. */
function timeMaths(question) {
  if (question.length > 120 || !/\b(?:hours?|minutes?|seconds?|hrs?|mins?|secs?|how long)\b/i.test(question)) return null;
  const t = figures(question.toLowerCase());
  const shift = /^(?:what time (?:is|will it be|would it be)|what's|what is) (.+?) (before|after) (.+)$/.exec(t);
  if (shift) {
    const at = clock(shift[3]), ms = duration(shift[1]);
    if (!at || !ms || ms % MINUTE || ms >= 1440 * MINUTE) return null;
    const value = (at.minutes + (shift[2] === 'before' ? -1 : 1) * ms / MINUTE + 1440) % 1440;
    const answer = clockText(value, at.h12);
    return at.h12 ? answer.replace(/^[a-z]/, (c) => c.toUpperCase()) : answer.padStart(5, '0');
  }
  const interval = /^how (long|many hours|many minutes)(?: is it| are there)? (?:from (.+?) (?:to|until|till) (.+)|between (.+?) and (.+))$/.exec(t);
  if (interval) {
    const from = clock(interval[2] || interval[4]), to = clock(interval[3] || interval[5]);
    if (!from || !to || (!from.named && !to.named && from.h12 !== to.h12)) return null;
    // "From 11 PM to 1 AM" crosses midnight. "Between" doesn't say
    // which way round to count if the times go backwards.
    const minutes = to.minutes - from.minutes;
    if (!minutes || (interval[4] && minutes < 0)) return null;
    const length = (minutes + 1440) % 1440;
    return interval[1] === 'many minutes' ? measure(length, 'minute') : spanText(length * MINUTE);
  }
  // Leave simple conversions like "3 hours in minutes" to facts.units.
  const howMany = /^how many (minutes|seconds) (?:are there in|are in|in|is|are) (.+)$/.exec(t);
  if (howMany && /(?:hours?|minutes?|mins?) .*(?:half|minutes?|seconds?|mins?|secs?)$|quarter(?:s)? of an hour$/.test(howMany[2])) {
    const ms = duration(howMany[2]), unit = howMany[1].slice(0, -1), scale = unit === 'minute' ? MINUTE : 1000;
    return ms && ms % scale === 0 ? measure(ms / scale, unit) : null;
  }
  const split = /^(?:what's |what is |convert )?(\d+) minutes? (?:in|to|into) hours and minutes$/.exec(t);
  if (split) {
    const ms = Number(split[1]) * MINUTE;
    if (Number.isSafeInteger(ms)) return ms ? spanText(ms) : '0 minutes';
  }
  return null;
}

module.exports = { timeMaths };
