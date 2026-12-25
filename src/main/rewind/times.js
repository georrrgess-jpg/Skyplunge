'use strict';
// "Yesterday afternoon", "last Tuesday around 3", "two hours ago", "the 14th", "before lunch": the span of time
// that is meant, always in the past.
const { rxi } = require('../patterns');
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY = DAYS.join('|');
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'forty five': 45, 'a couple of': 2, 'a couple': 2, 'a few': 3, several: 4, half: 0.5, 'half an': 0.5, 'an hour or two': 1.5, 'one or two': 1.5, 'a week or two': 1.5, 'two or three': 2.5, 'three or four': 3.5 };
const MINUTE = 60e3, HOUR = 3600e3;
const PARTS = { morning: [5, 12], afternoon: [12, 18], evening: [17, 24], night: [18, 28], lunchtime: [11, 14], lunch: [11, 14] };
const MEALS = { 'before breakfast': [4, 8], 'after breakfast': [8, 11], 'before lunch': [8, 12.5], 'after lunch': [12.5, 15.5], 'before dinner': [15, 19], 'after dinner': [19, 24], 'before work': [5, 9], 'after work': [16.5, 22], 'before bed': [20, 26] };
const NUMBER = `(?:\\d+|${Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join('|')})`;
const MONTH = `(?:${MONTHS.map((m) => (m.length > 3 ? `${m.slice(0, 3)}(?:${m.slice(3)})?` : m)).join('|')}|sept)`;

const day = (now, back = 0, hour = 0) => {
  const d = new Date(now), h = Math.floor(hour);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, h, Math.round((hour - h) * 60)).getTime();
};
const saidAt = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** @returns { from, to, label, rest: the text without it, at: the very moment, when one was named }, or null when no time is named */
function past(text, now = Date.now()) {
  let rest = ` ${text.replace(/\b(\w+)'s (?=\w)/g, (m, w) => (/^(?:yesterday|today)$/i.test(w) || DAYS.includes(w.toLowerCase()) ? `${w} ` : m))} `, label = '', back = null, at = null;
  // "Half past nine", "a quarter to 3": said as the clock shows it, so that the hour is found below.
  rest = rest.replace(/\b(?:(at|around|about|near|by) )?(half|(?:a )?quarter) (past|to) (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, (all, lead, share, way, h) => {
    const n = Number(h) || 'one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(h.toLowerCase()) + 1, to = /to/i.test(way);
    return `${lead || 'at'} ${to ? (n + 10) % 12 + 1 : n}:${/half/i.test(share) ? 30 : to ? 45 : 15}`;
  });
  // "A week ago on Monday" and "Monday morning last week" are the Monday of last week, and the part of the day is kept.
  rest = rest.replace(rxi`\\b(?:a|one) week ago (?:on )?(${WEEKDAY})\\b`, '$1 last week').replace(rxi`\\b(${WEEKDAY}) (morning|afternoon|evening|night),? (?:of )?last week\\b`, '$1 last week $2');
  const take = (re) => {
    const m = re.exec(rest);
    if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    return m;
  };
  const weekday = (new Date(now).getDay() + 6) % 7; // days since Monday
  const backTo = (name) => (new Date(now).getDay() - DAYS.indexOf(name.toLowerCase()) + 7) % 7 || 7;
  const big = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();
  let m;
  if ((m = take(rxi`\\b(?:about |around |like |some |maybe )?(${NUMBER})(?: (?:(minute|hour|day|week|month)s?))?( and a half)?(?: (minute|hour|day|week|month)s?)? ago\\b`)) && (m[2] || m[4] || /hour|week/.test(m[1]))) {
    const n = (Number(m[1]) || NUMBERS[m[1].toLowerCase()]) + (m[3] ? 0.5 : 0), unit = (m[2] || m[4] || /hour|week/.exec(m[1])[0]).toLowerCase(), said = m[0].trim(), loose = /couple|few|several| or /i.test(m[1]);
    if (unit === 'day' || unit === 'week' || unit === 'month') {
      const b = Math.round(n * { day: 1, week: 7, month: 30.4 }[unit]), wide = { day: loose ? 1 : 0, week: loose ? 8 : 3, month: 12 }[unit];
      // "Two days ago in the evening": that one day, and its part or hour is still to be heard.
      if (unit !== 'day' || wide || !b) return done(day(now, b + wide), day(now, Math.max(0, b - wide) - 1), said);
      [back, label] = [b, said];
    } else {
      const ms = n * (unit === 'hour' ? HOUR : MINUTE), slack = Math.max(10 * MINUTE, ms * 0.35);
      at = now - ms;
      return done(at - slack, Math.min(now, at + slack), said);
    }
  }
  if ((m = take(rxi`\\b(?:in |over |within |during )?the (?:last|past) (?:(${NUMBER}) )?(minute|hour)s?\\b`))) return done(now - (Number(m[1]) || NUMBERS[m[1]?.toLowerCase()] || 1) * (m[2].toLowerCase() === 'hour' ? HOUR : MINUTE), now, `in ${m[0].trim().replace(/^(?:in|over|within|during) /i, '')}`);
  // "In the last three days", "over the past two weeks": whole days back, up to now.
  if ((m = take(rxi`\\b(?:in |over |within |during )?the (?:last|past) (${NUMBER}) (day|week)s\\b(?! of\\b)`))) return done(day(now, Math.round((Number(m[1]) || NUMBERS[m[1].toLowerCase()]) * (m[2].toLowerCase() === 'week' ? 7 : 1))), now, `in ${m[0].trim().replace(/^(?:in|over|within|during) /i, '')}`);
  // "Tuesday last week" is not the last Tuesday.
  if (back !== null) { /* the day is counted already */ } else if ((m = take(rxi`\\b(?:on )?(${WEEKDAY})(?:,)? (?:of )?last week\\b|\\blast week,? (?:on )?(${WEEKDAY})\\b`))) {
    const name = m[1] || m[2];
    back = weekday + 7 - ((DAYS.indexOf(name.toLowerCase()) + 6) % 7);
    label = `on ${big(name)} last week`;
  } else if (take(/\b(?:the )?day before yesterday\b/i)) [back, label] = [2, 'the day before yesterday'];
  else if (take(/\b(?:the )?night before last\b/i)) return done(day(now, 2, 18), day(now, 1, 4), 'the night before last');
  else if (take(/\b(?:the )?week before last\b/i)) return done(day(now, weekday + 14), day(now, weekday + 7), 'the week before last');
  else if (take(/\b(?:the )?weekend before last\b/i)) return done(day(now, weekday + 9), day(now, weekday + 7), 'the weekend before last');
  else if (take(/\b(?:about |around )?a fortnight ago\b/i)) return done(day(now, 17), day(now, 10), 'a fortnight ago');
  else if (take(/\blate yesterday\b(?! (?:morning|afternoon|evening|night))/i)) return done(day(now, 1, 18), day(now), 'late yesterday');
  else if (take(/\blast year\b/i)) return done(new Date(new Date(now).getFullYear() - 1, 0, 1).getTime(), new Date(new Date(now).getFullYear(), 0, 1).getTime(), 'last year');
  else if (take(/\blate last night\b/i)) return done(day(now, 1, 21), day(now, 0, 4), 'late last night');
  else if (take(/\blast night\b/i)) return done(day(now, 1, 18), day(now, 0, 4), 'last night');
  else if (take(/\byesterday\b/i)) [back, label] = [1, 'yesterday'];
  else if (take(/\b(?:(?:on|at|over|during) )?(?:the|last|this|this past) weekend\b/i)) {
    const b = weekday >= 5 && !/last/i.test(text) ? weekday - 5 : weekday + 2; // days since that Saturday
    return done(day(now, b), Math.min(now, day(now, b - 2)), 'at the weekend');
  } else if (take(/\blast week\b/i)) return done(day(now, weekday + 7), day(now, weekday), 'last week');
  else if (take(/\bthe other week\b/i)) return done(day(now, 21), day(now, 4), 'the other week');
  else if (take(/\b(?:earlier )?this week\b/i)) return done(day(now, weekday), now, 'this week');
  else if (take(/\b(?:earlier )?this month\b/i)) return done(new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime(), now, 'this month');
  else if (take(/\b(?:in |over )?(?:the )?(?:last|past) few days\b|\bthe other (?:day|night|evening)\b|\b(?:recently|lately|these days)\b/i)) return done(day(now, 6), now, 'in the last days');
  else if (take(/\blast month\b/i)) {
    const d = new Date(now);
    return done(new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime(), 'last month');
  } else if ((m = take(rxi`\\b(?:on )?(?:the )?(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b(?! ?[:%])|\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH})\\b|\\bon the (\\d{1,2})(?:st|nd|rd|th)\\b`))) {
    const d = new Date(now), name = (m[1] || m[4] || '').slice(0, 3).toLowerCase(), date = Number(m[2] || m[3] || m[5]);
    const month = name ? MONTHS.findIndex((x) => x.startsWith(name)) : d.getMonth();
    // The last one that there has been: not every month has a 31st, nor every year a 29th of February.
    let that = null;
    for (let i = 0; i < 9 && !that; i++) {
      const one = name ? new Date(d.getFullYear() - i, month, date) : new Date(d.getFullYear(), month - i, date);
      if (one <= d && one.getDate() === date) that = one;
    }
    if (!that) return null;
    back = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12) - new Date(that.getFullYear(), that.getMonth(), that.getDate(), 12)) / 864e5);
    label = `on ${that.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`;
  } else if ((m = take(new RegExp(`\\b(?:back )?in (${MONTHS.join('|')})\\b`, 'i')))) {
    const d = new Date(now), i = MONTHS.indexOf(m[1].toLowerCase()), y = d.getFullYear() - (i > d.getMonth() ? 1 : 0);
    return done(new Date(y, i, 1).getTime(), Math.min(now, new Date(y, i + 1, 1).getTime()), `in ${big(m[1])}`);
  } else if ((m = take(rxi`\\b(?:on |last |this past )?(${WEEKDAY})\\b`))) {
    [back, label] = [backTo(m[1]), `on ${big(m[1])}`];
    if (back === 1 && /\blast\b/i.test(m[0])) [back, label] = [8, `on ${big(m[1])} last week`]; // the one of yesterday would be called that
  }
  else if (take(/\b(?:so far |earlier |already )?today\b/i)) [back, label] = [0, 'today'];
  else if (take(/\b(?:just now|a (?:moment|minute|second|while|bit) ago|a (?:little|short) while ago)\b/i)) return done(now - 45 * MINUTE, now, 'a moment ago');
  else if (take(/\b(?:earlier on|earlier)\b/i)) [back, label] = [0, 'today'];
  take(/\b(?:ages|a (?:long )?(?:while|time)) (?:ago|back)\b|\ba while back\b|\bsome time ago\b/i); // any time at all

  if ((m = take(/\b(?:between|from) (\d{1,2})(?::(\d\d))?\s*([ap]m)? (?:and|to|until|till) (\d{1,2})(?::(\d\d))?\s*([ap]m)?\b/i))) {
    const hour = (h, half) => Number(h) % 12 + (/p/i.test(half || m[6] || m[3] || (Number(h) >= 8 && Number(h) < 12 ? 'a' : 'p')) ? 12 : 0);
    const on = (n) => [day(now, n, hour(m[1], m[3])) + Number(m[2] || 0) * MINUTE, day(now, n, hour(m[4], m[6])) + Number(m[5] || 0) * MINUTE];
    const off = back === null && on(0)[0] > now ? 1 : 0, [a, b] = on(off || back || 0); // "between 2 and 4", said in the morning
    if (b > a && a < now) return done(a, Math.min(now, b), `${label || (off ? 'yesterday' : 'today')} between ${saidAt(a)} and ${saidAt(b)}`);
  }
  const meal = take(new RegExp(`\\b(?:just |right |shortly )?(${Object.keys(MEALS).join('|')})\\b`, 'i'))?.[1].toLowerCase();
  if (meal) {
    const [a, b] = MEALS[meal], from = day(now, back ?? 0, a);
    const off = from > now && back === null ? 1 : 0;
    return done(day(now, (back ?? 0) + off, a), Math.min(now, day(now, (back ?? 0) + off, b)), `${label || (off ? 'yesterday' : 'today')} ${meal}`);
  }
  const first = take(/\bfirst thing\b/i), part = take(/\b(?:in the |this |at |late |early )?(morning|afternoon|evening|night|lunchtime|lunch|tonight)\b/i)?.[1].toLowerCase().replace('tonight', 'evening') || (first ? 'morning' : undefined);
  const clock = take(/\b(?:at|around|about|near|by) (?:about |around |like )?(noon|midnight|\d{1,2})(?:[:.]([0-5]\d))?\s*(?:o'?clock|ish)?\s*([ap])?\.?m?\.?(?=\W)(?!\s+\p{L}+s\b)|\b(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b\.?/iu);
  if (back === null && !part && !clock) return null;
  back ??= 0;
  if (clock) {
    const [, said = clock[4], minutes = clock[5], ap = clock[6]] = clock;
    let h = said.toLowerCase() === 'noon' ? 12 : said.toLowerCase() === 'midnight' ? 0 : Number(said);
    if (h > 24) return null;
    const half = ap?.toLowerCase() || (part === 'morning' ? 'a' : part ? 'p' : '');
    if (half === 'p' && h < 12) h += 12;
    else if (half === 'a' && h === 12) h = 0;
    else if (!half && h >= 1 && h <= 7) h += 12; // nobody means five in the night
    at = day(now, back, h) + Number(minutes || 0) * MINUTE;
    if (at > now && !label) at = day(now, back + 1, h) + Number(minutes || 0) * MINUTE, (label = 'yesterday');
    return done(at - 40 * MINUTE, Math.min(now, at + 40 * MINUTE), `${label || 'today'} around ${saidAt(at)}`);
  }
  if (part) {
    const [a, b] = first ? [5, 10] : PARTS[part], off = back === 0 && !label && day(now, 0, a) > now ? 1 : 0; // "in the evening", said at three
    return done(day(now, back + off, a), Math.min(now, day(now, back + off, b)), back + off ? `${label || 'yesterday'} ${part === 'night' || part === 'lunch' ? `at ${part}` : back + off === 1 || /^on \p{L}+$/u.test(label) ? part : `in the ${part}`}` : `this ${part}`);
  }
  return done(day(now, back), back ? day(now, back - 1) : now, label);

  function done(a, b, said) {
    return { from: a, to: b, label: said, rest: rest.replace(/\s+/g, ' ').trim(), ...(at !== null && { at }) };
  }
}

module.exports = { past };
