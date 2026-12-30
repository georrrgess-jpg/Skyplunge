'use strict';
// Days and hours, as people say them and as the model writes them.
const { rx } = require('../patterns');
const DAY = 86400e3;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\.?';
const WEEKDAY = `(${DAYS.join('|')})`;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Midnight, by the clock on the wall, of '2026-12-24' or of the day of a moment, `more` days later. */
function dayOf(day, more = 0) {
  if (typeof day === 'string') {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d + more);
  }
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + more);
}
/** So many minutes after midnight by the clock on the wall. On a day when the clocks change, midnight and nine hours is not nine o'clock. */
const onClock = (day, minute) => {
  const d = new Date(day);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, minute).getTime();
};
const daysBetween = (a, b) => Math.round((dayOf(b) - dayOf(a)) / DAY);

/** Whether '2026-02-30' is a day at all. */
const isDay = (key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && dayKey(dayOf(key)) === key;

/**
 * "tomorrow", "next week", "friday", "2026-12-24 to 2026-12-27", "december 24" to days.
 * @returns { from, to: ms, `to` not included; label, days } or null
 */
function span(text, now = Date.now()) {
  const t = text.toLowerCase().trim().replace(/[.?!]+$/, '').replace(/^(?:on|for|the|over the|during) /, '').replace(/^the /, '');
  const make = (day, days = 1, label = '') => ({ from: dayOf(day).getTime(), to: dayOf(day, days).getTime(), days, label: label || dayName(dayOf(day), now) });
  const today = dayOf(now), week = (n) => dayOf(now, -((today.getDay() + 6) % 7) + 7 * n); // weeks begin on Monday
  if (!t || t === 'today' || t === 'tonight' || t === 'this evening' || t === 'this afternoon' || t === 'this morning') return make(today);
  if (t === 'yesterday') return make(dayOf(now, -1));
  if (/^tomorrow(?: morning| afternoon| evening| night)?$/.test(t)) return make(dayOf(now, 1));
  if (t === 'day after tomorrow') return make(dayOf(now, 2));
  const { HOLIDAYS } = require('../tasks/when'), feast = Object.hasOwn(HOLIDAYS, t) && HOLIDAYS[t];
  if (feast) return make(new Date(today.getFullYear() + (new Date(today.getFullYear(), ...feast) < today), ...feast));
  if (t === 'this week' || t === 'week' || t === 'rest of the week') return { ...make(today, 7 - ((today.getDay() + 6) % 7), 'this week') }; // what is over is of no interest
  if (t === 'next week') return make(week(1), 7, 'next week');
  if (t === 'this month' || t === 'month' || t === 'rest of the month') return make(today, new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1, 'this month');
  if (t === 'next month') return make(new Date(today.getFullYear(), today.getMonth() + 1, 1), new Date(today.getFullYear(), today.getMonth() + 2, 0).getDate(), 'next month');
  if (/^(?:rest of (?:the|my) day|later(?: today)?|later on)$/.test(t)) return make(today);
  if (/^(?:next )?(?:couple of|few) days$/.test(t)) return make(today, 3, 'the next three days');
  if (/^(?:this |coming |next )?weekend$/.test(t)) {
    const sat = dayOf(now, (6 - today.getDay() + 7) % 7 - (today.getDay() === 0 ? 7 : 0));
    return t.startsWith('next') ? make(dayOf(sat, 7), 2, 'next weekend') : make(today.getDay() === 0 ? today : sat, today.getDay() === 0 ? 1 : 2, 'this weekend');
  }
  let m = /^next (\d{1,2}|two|three|four|five|six|seven|ten) days$/.exec(t);
  if (m) {
    const n = Number(m[1]) || { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 }[m[1]];
    return make(today, Math.min(62, n), `the next ${n} days`);
  }
  m = rx`^(this |next |coming )?${WEEKDAY}(?: morning| afternoon| evening| night)?$`.exec(t);
  if (m) {
    const ahead = (DAYS.indexOf(m[2]) - today.getDay() + 7) % 7 || 7;
    // On a Monday, "next Friday" is for some this week's and for others next week's. That is not for Bob to decide.
    if (m[1] === 'next ' && ahead < 7 && dayOf(now, ahead) < week(1)) return null;
    return make(dayOf(now, ahead));
  }
  m = /^(\d{4}-\d{2}-\d{2})(?:\s*(?:to|until|\.\.|–|-)\s*(\d{4}-\d{2}-\d{2}))?$/.exec(t);
  if (m && isDay(m[1]) && (!m[2] || (isDay(m[2]) && m[2] >= m[1]))) return make(dayOf(m[1]), Math.min(366, m[2] ? daysBetween(dayOf(m[1]), dayOf(m[2])) + 1 : 1), m[2] && m[2] !== m[1] ? `${dayName(dayOf(m[1]), now)} to ${dayName(dayOf(m[2]), now)}` : '');
  m = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(t); // "the 31st"
  if (m) {
    for (let k = 0; k < 3; k++) {
      const day = new Date(today.getFullYear(), today.getMonth() + k, Number(m[1]));
      if (day.getDate() === Number(m[1]) && day >= today) return make(day);
    }
    return null;
  }
  m = rx`^(?:${MONTH} (\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH})$`.exec(t);
  if (m) {
    const month = MONTHS.findIndex((x) => x.startsWith((m[1] || m[4]).slice(0, 3))), date = Number(m[2] || m[3]);
    let day = new Date(today.getFullYear(), month, date);
    if (day.getMonth() !== month) return null;
    if (day < today) day = new Date(today.getFullYear() + 1, month, date);
    return make(day);
  }
  return null;
}

/** "today", "tomorrow", "Friday", "Friday, January 8" */
function dayName(day, now = Date.now()) {
  const n = daysBetween(now, day), d = new Date(day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1 && n < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(Math.abs(n) > 300 ? { year: 'numeric' } : {}) });
}

/** "9 AM", "2:30 PM" or "14:30", as this PC writes the time. */
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/:00(?=\s?[AP]M)/i, '').replace(/\u202f/g, ' ');
/** For the model: 2026-12-24 14:30 */
const stamp = (ms) => `${dayKey(new Date(ms))} ${pad(new Date(ms).getHours())}:${pad(new Date(ms).getMinutes())}`;

/** "9", "9:30", "9 am", "3 in the afternoon" to minutes after midnight, or null. A bare "3" is the afternoon. */
function minutes(text) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|o'?clock)?(?: in the (morning|afternoon|evening))?$/i.exec(text.trim());
  if (/^noon$/i.test(text.trim())) return 720;
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0), half = m[3]?.[0].toLowerCase(), part = m[4]?.toLowerCase();
  if (h > 23 || min > 59 || ((half === 'a' || half === 'p') && (h > 12 || !h))) return null;
  if (half === 'p' || (!half && /afternoon|evening/.test(part || '')) || (half === 'o' && /afternoon|evening/.test(part || ''))) h = (h % 12) + 12;
  else if (half === 'a' || part === 'morning') h %= 12;
  else if (h >= 1 && h < 7) h += 12;
  return h * 60 + min;
}

module.exports = { DAY, WEEKDAY, MONTH, dayKey, dayOf, onClock, isDay, span, dayName, clock, stamp, minutes, daysBetween };
