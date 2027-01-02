'use strict';
// When somebody has to be somewhere: "book a table for Saturday at seven", "tell Sam that Friday at nine works". A wrong
// hour would be a false warning, so where two readings are likely there is none. The dates themselves are read by the task
// list (../tasks/when.js); here it is found out which words of a longer sentence are the date and which are the hour, and
// whether "seven" is in the morning or the evening.
const { pull, settle } = require('../tasks/when');

const MINUTE = 60e3, HOUR = 3600e3;
const NUMS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const MIN = { fifteen: 15, thirty: 30, 'forty five': 45, 'forty-five': 45, 'oh five': 5, ten: 10, twenty: 20 };
const H = `(?:1[0-2]|0?[1-9]|${NUMS.join('|')})`;
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const NTH = '(?:\\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|twenty[- ](?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|thirtieth|thirty[- ]first)';
// The longest way of saying a day comes first.
const DATE = new RegExp(`\\b(?:the day after tomorrow|(?:next |this |coming )?${DAY},?(?: the)? (?:${NTH}(?: of ${MONTH})?|${MONTH} (?:\\d{1,2}(?:st|nd|rd|th)?|${NTH}))|${MONTH} (?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?|${NTH})(?!:|\\d)|(?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?|${NTH}) (?:of )?${MONTH}|\\d{4}-\\d\\d-\\d\\d|(?:next |this |coming )?${DAY}|tomorrow|today|tonight|(?<=\\b(?:on|for|from|to|until) )the ${NTH})\\b`, 'gi');
/** What is wanted by a day, or since one, has nobody be anywhere on it. */
const DEADLINE = /\b(?:by|before|until|till|since|after|due(?: on)?|last|every|each|from last)(?: the)? $/i;
const FIGURE = new RegExp(`\\b(?:(noon|midday|midnight)|(half|quarter|ten|twenty|five) (?:(past|to) )?(${H})|(${H}|1[3-9](?=:)|2[0-3](?=:))(?::([0-5]\\d)| (${Object.keys(MIN).join('|')})(?! (?:people|persons|minutes|percent)\\b))?(?:\\s?(a\\.?m\\b\\.?|p\\.?m\\b\\.?)| o'?clock)?)(?![\\w:.]*\\d)`, 'gi');
const PART = /\b(morning|afternoon|evening|night|tonight)\b/i;

const num = (s) => (/^\d/.test(s) ? Number(s) : NUMS.indexOf(s.toLowerCase()) + 1);
const SOCIAL = /\b(?:table|dinner|supper|restaurant|drinks?|party|cinema|movies?|film|concert|theat(?:er|re)|gig|show|bar|pub|come over|come round|date|barbecue|bbq|opera|club)\b/i;
const EARLY = /\b(?:breakfast|school|sunrise)\b/i;
const TRAVEL = /\b(?:flights?|train|bus|ferry|plane|alarm|wake|run|gym|swim|shift)\b/i;

/** Seven for dinner is in the evening and nine at the dentist's in the morning. @returns minutes after midnight, or -1 when it could be either */
function halfOf(h, text, part) {
  if (h === 12) return part === 'night' ? 0 : 12;
  if (part) return part === 'morning' ? h : part === 'night' || part === 'tonight' ? (h >= 5 ? h + 12 : h) : h + 12;
  if (EARLY.test(text)) return h >= 5 ? h : -1;
  if (TRAVEL.test(text)) return -1;
  if (SOCIAL.test(text)) return h === 11 && /\bbrunch|lunch\b/i.test(text) ? 11 : h + 12;
  if (h === 7) return /\b(?:come|join|be there|meet|see (?:you|him|her|them)|visit)\b/i.test(text) ? 19 : -1;
  return h < 7 ? h + 12 : h;
}

/** The hour in the sentence. @returns { at: minutes, text without it } or { none } or { unsure } */
function hourIn(text) {
  const part = PART.exec(text)?.[1].toLowerCase();
  const found = [];
  for (const m of text.matchAll(FIGURE)) {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length), clear = m[1] || m[2] || m[6] || m[8] || /clock/i.test(m[0]);
    if (m[2] && !m[3] && !/^half$/i.test(m[2])) continue;
    if (m[2] && !/^(?:half|quarter)$/i.test(m[2]) && !/\b(?:at|for|around|about) $/i.test(before)) continue;
    // "At seven", and not "at 5 Main Street", "for two", "3 people".
    if (!clear && !(/\b(?:at|from|between|around|about|@) $|\b(?:from|between) (?:\w+) (?:and|to|till|until) $/i.test(before) && /^(?:$|[\s]*[.,;!?]|\s+(?:in|on|for|to|till|until|with|works?|is|are|and|or|suits?|would|will|tomorrow|today|tonight|this|next|sharp|please|then|because|but|if|that|instead|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)/i.test(after))) continue;
    if (!m[8] && !m[1] && /^\s*(?:minutes?|hours?|people|persons|guests|days?|weeks?|%|percent|dollars?|euros?|pounds?|kids|tickets?|times)\b/i.test(after)) continue;
    let h, min = 0;
    if (m[1]) h = /midnight/i.test(m[1]) ? 24 : 12;
    else if (m[2]) {
      const off = { half: 30, quarter: 15, ten: 10, twenty: 20, five: 5 }[m[2].toLowerCase()], to = /to/i.test(m[3] || '');
      h = num(m[4]);
      const base = halfOf(h, text, part);
      if (base < 0) return { unsure: true };
      found.push({ at: base * 60 + (to ? -off : off), from: m.index, to: m.index + m[0].length });
      continue;
    } else {
      h = num(m[5]);
      min = m[6] ? Number(m[6]) : m[7] ? MIN[m[7].toLowerCase()] : 0;
      if (m[8]) h = (h % 12) + (/^p/i.test(m[8]) ? 12 : 0);
      else if (h < 13 && (h = halfOf(h, text, part)) < 0) return { unsure: true };
    }
    found.push({ at: h * 60 + min, from: m.index, to: m.index + m[0].length });
  }
  if (!found.length) return { none: true, part };
  // "From two to three" is one appointment, "at four or five" is none yet.
  if (found.length > 1 && !(/\b(?:from|between) $/i.test(text.slice(0, found[0].from)) && /^\s*(?:to|till|until|and|-|–)\s*$/.test(text.slice(found[0].to, found[1].from)))) return { unsure: true };
  return { at: found[0].at, until: found[1]?.at > found[0].at ? found[1].at : 0, part, span: [found[0].from, found.at(-1).to] };
}

/**
 * The day and hour that a sentence is about.
 * @returns { from, to, spans: where the day and the hour stand in the text, clock: whether an hour was named, day: ms of its midnight, days, loose: "next Friday", which some take for this one } or null when there is none, or it is not certain
 */
function momentIn(text, now = Date.now()) {
  const t = String(text).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
  const dates = [...t.matchAll(DATE)].filter((m) => !DEADLINE.test(t.slice(0, m.index)));
  if (!dates.length || dates.length > 2) return null;
  const dayOf = (said) => {
    const { found, spec } = pull(said.replace(/^(?=the \w+$)/i, 'on ').replace(/^(\d{1,2}|the \w+) (?!of)(?=[a-z]+$)/i, '$1 of '), { now, terse: true });
    const { when } = found ? settle(spec, { now }) : {};
    if (!when || !['once', 'at'].includes(when.type)) return 0;
    return when.type === 'at' ? new Date(when.at).setHours(0, 0, 0, 0) : new Date(`${when.day}T00:00:00`).getTime();
  };
  const [first, second] = dates.map((m) => (/^(?:today|tonight)$/i.test(m[0]) ? new Date(now).setHours(0, 0, 0, 0) : dayOf(m[0])));
  if (!first || (dates.length === 2 && !second)) return null;
  // Two days are a stay when one goes on to the other, and a choice or two things otherwise.
  if (second && !(second > first && /^\s*(?:to|till|until|through|-|–)\s*(?:the\s*)?$/i.test(t.slice(dates[0].index + dates[0][0].length, dates[1].index)))) return null;
  // Without the date, so that "the 30th at 11:15" and "January 14" are not read as hours.
  const rest = dates.reduce((s, m) => s.replace(m[0], ' '.repeat(m[0].length)), t), hour = hourIn(/\btonight\b/i.test(t) ? `${rest} tonight` : rest);
  if (hour.unsure && !second) return { day: first, days: 1, from: first, to: first + 24 * HOUR, clock: false, loose: true, unsure: true };
  const day = (ms, minutes) => new Date(ms).setHours(0, minutes, 0, 0), loose = /^next /i.test(dates[0][0]);
  if (second) return { day: first, days: Math.round((second - first) / (24 * HOUR)) + 1, from: first, to: day(second, 24 * 60), clock: false, loose };
  if (hour.none) {
    const [a, b] = { morning: [6, 12], afternoon: [12, 17], evening: [17, 22], night: [18, 24], tonight: [18, 24] }[hour.part] || [0, 24];
    return { day: first, days: 1, from: day(first, a * 60), to: day(first, b * 60), clock: false, part: !!hour.part, loose };
  }
  const from = day(first, hour.at);
  if (from <= now) return null; // it is over, so something was read wrongly
  return { day: first, days: 1, from, to: hour.until ? day(first, hour.until) : from + 60 * MINUTE, clock: true, loose, spans: [[dates[0].index, dates[0].index + dates[0][0].length], hour.span] };
}

module.exports = { momentIn };
