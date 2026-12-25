'use strict';
// "Yesterday afternoon", "last Tuesday around 3", "two hours ago": the span of time that is meant, always in the past.
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, 'a couple of': 2, 'a few': 3, half: 0.5, 'half an': 0.5 };
const MINUTE = 60e3, HOUR = 3600e3;
const PARTS = { morning: [5, 12], afternoon: [12, 18], evening: [17, 24], night: [18, 28], lunchtime: [11, 14], lunch: [11, 14] };
const NUMBER = `(?:\\d+|${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')})`;

const day = (now, back = 0, hour = 0) => {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, hour).getTime();
};

/** @returns { from, to, label, rest: the text without it }, or null when no time is named */
function past(text, now = Date.now()) {
  let rest = ` ${text} `, from, to, label = '', back = null;
  const take = (re) => {
    const m = re.exec(rest);
    if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return m;
  };
  let m;
  if ((m = take(new RegExp(`\\b(?:about |around |like |some )?(${NUMBER}) (minute|hour|day|week)s? ago\\b`, 'i')))) {
    const n = Number(m[1]) || NUMBERS[m[1].toLowerCase()], unit = m[2].toLowerCase(), said = m[0].trim();
    if (unit === 'day' || unit === 'week') {
      const b = Math.round(n * (unit === 'week' ? 7 : 1)), wide = unit === 'week' ? 3 : 0;
      return done(day(now, b + wide), day(now, b - wide - 1), said);
    }
    const ms = n * (unit === 'hour' ? HOUR : MINUTE), slack = Math.max(10 * MINUTE, ms * 0.35);
    return done(now - ms - slack, Math.min(now, now - ms + slack), said);
  }
  if (take(/\b(?:the )?day before yesterday\b/i)) [back, label] = [2, 'the day before yesterday'];
  else if (take(/\blast night\b/i)) return done(day(now, 1, 18), day(now, 0, 4), 'last night');
  else if (take(/\byesterday\b/i)) [back, label] = [1, 'yesterday'];
  else if (take(/\blast week\b/i)) return done(day(now, (new Date(now).getDay() + 6) % 7 + 7), day(now, (new Date(now).getDay() + 6) % 7), 'last week');
  else if (take(/\bthis week\b/i)) return done(day(now, (new Date(now).getDay() + 6) % 7), now, 'this week');
  else if (take(/\b(?:the )?(?:last|past) few days\b|\bthe other day\b|\brecently\b/i)) return done(day(now, 6), now, 'in the last days');
  else if (take(/\blast month\b/i)) {
    const d = new Date(now);
    return done(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime(), 'last month');
  } else if ((m = take(new RegExp(`\\b(?:on |last |this past )?(${DAYS.join('|')})\\b`, 'i')))) {
    back = (new Date(now).getDay() - DAYS.indexOf(m[1].toLowerCase()) + 7) % 7 || 7;
    label = `on ${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}`;
  } else if (take(/\b(?:today|earlier today)\b/i)) [back, label] = [0, 'today'];
  else if (take(/\b(?:just now|a (?:moment|minute|second|while) ago|a (?:little|short) while ago)\b/i)) return done(now - 45 * MINUTE, now, 'a moment ago');
  else if (take(/\bearlier\b/i)) [back, label] = [0, 'today'];

  const part = take(/\b(?:in the |this |at )?(morning|afternoon|evening|night|lunchtime|lunch)\b/i)?.[1].toLowerCase();
  const clock = take(/\b(?:at|around|about|near) (?:about |around )?(noon|midnight|\d{1,2})(?::(\d\d))?\s*(?:o'?clock)?\s*([ap])?\.?m?\.?(?=\W)/i);
  if (back === null && !part && !clock) return null;
  back ??= 0;
  if (clock) {
    let h = clock[1].toLowerCase() === 'noon' ? 12 : clock[1].toLowerCase() === 'midnight' ? 0 : Number(clock[1]);
    if (h > 24) return null;
    const half = clock[3]?.toLowerCase() || (part === 'morning' ? 'a' : part ? 'p' : '');
    if (half === 'p' && h < 12) h += 12;
    else if (half === 'a' && h === 12) h = 0;
    else if (!half && h >= 1 && h <= 7) h += 12; // nobody means five in the night
    let at = day(now, back, h) + Number(clock[2] || 0) * MINUTE;
    if (at > now && !label) at = day(now, back + 1, h) + Number(clock[2] || 0) * MINUTE, (label = 'yesterday');
    return done(at - 40 * MINUTE, Math.min(now, at + 40 * MINUTE), `${label || 'today'} around ${new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`);
  }
  if (part) {
    const [a, b] = PARTS[part];
    return done(day(now, back, a), Math.min(now, day(now, back, b)), back ? `${label} ${part === 'night' || part === 'lunch' ? `at ${part}` : back === 1 ? part : `in the ${part}`}` : `this ${part}`);
  }
  from = day(now, back);
  to = back ? day(now, back - 1) : now;
  return done(from, to, label);

  function done(a, b, said) {
    return { from: a, to: b, label: said, rest: rest.replace(/\s+/g, ' ').trim() };
  }
}

module.exports = { past };
