'use strict';
// Dates as people write them in a plan, counted in days, or in weeks, months and so on where only those are given.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NAME = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const UNITS = { w: 'week', week: 'week', weeks: 'week', wk: 'week', d: 'day', day: 'day', days: 'day', month: 'month', months: 'month', m: 'month', sprint: 'sprint', sprints: 'sprint', year: 'year', years: 'year', hour: 'hour', hours: 'hour', h: 'hour' };
const DAY = 864e5;
const dayOf = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY);
const month = (s) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());

/** @returns { unit: 'date', from, to } (`to` is the end of that day, month or quarter) or { unit: 'week', from, to } or null */
function readDate(text, year = new Date().getFullYear()) {
  const s = String(text).trim().replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1');
  let m;
  const made = (y, mo, d) => ({ unit: 'date', from: dayOf(y, mo, d), to: dayOf(y, mo, d) + 1, year: y, day: true });
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return made(+m[1], m[2] - 1, +m[3]);
  if ((m = /^(\d{1,2})\.(\d{1,2})\.?(\d{4})?$/.exec(s)) && m[2] <= 12) return made(+(m[3] || year), m[2] - 1, +m[1]);
  if ((m = new RegExp(`^${NAME}\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?$`, 'i').exec(s))) return made(+(m[3] || year), month(m[1]), +m[2]);
  if ((m = new RegExp(`^(\\d{1,2})\\s+${NAME}(?:,?\\s+(\\d{4}))?$`, 'i').exec(s))) return made(+(m[3] || year), month(m[2]), +m[1]);
  if ((m = new RegExp(`^${NAME}(?:\\s+(\\d{4}))?$`, 'i').exec(s))) return { unit: 'date', from: dayOf(+(m[2] || year), month(m[1]), 1), to: dayOf(+(m[2] || year), month(m[1]) + 1, 1), year: +(m[2] || year), month: month(m[1]) };
  if ((m = /^q([1-4])(?:\s+(\d{4}))?$/i.exec(s))) return { unit: 'date', from: dayOf(+(m[2] || year), (m[1] - 1) * 3, 1), to: dayOf(+(m[2] || year), m[1] * 3, 1), year: +(m[2] || year) };
  if ((m = /^(\d{4})$/.exec(s)) && m[1] > 1500 && m[1] < 2200) return { unit: 'date', from: dayOf(+m[1], 0, 1), to: dayOf(+m[1] + 1, 0, 1), year: +m[1] };
  if ((m = /^([a-z]+)\s*(\d{1,3})$/i.exec(s)) && UNITS[m[1].toLowerCase()]) return { unit: UNITS[m[1].toLowerCase()], from: +m[2] - 1, to: +m[2] };
  if ((m = /^(\d{1,3})$/.exec(s))) return { unit: '', from: +m[1] - 1, to: +m[1] };
  return null;
}

/** When something was, in days: "1969", "July 1969", "Q2 2025", "c. 1200", "44 BC". Null where the words do not say. */
function momentOf(text) {
  const s = String(text).trim().replace(/^(?:c\.?|ca\.?|circa|around|about|in)\s*(?=\d)/i, ''), d = readDate(s), m = /^(\d{1,4})\s*(BCE?|AD|CE)$|^(\d{3,4})$/i.exec(s);
  if (d?.unit === 'date') return d.from;
  return m ? (/^b/i.test(m[2] || '') ? -1 : 1) * (m[1] || m[3]) * 365.25 - 719528 : null;
}

const short = (d) => {
  const x = new Date(d * DAY);
  return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()][0].toUpperCase()}${MONTHS[x.getUTCMonth()].slice(1)}`;
};

/** "Jan 3 - Jan 20", "week 2 to 4", "3 weeks from May 1", "after Design, 2 weeks" */
function spanOf(text, before = []) {
  const s = String(text).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[,;]$/, '');
  const length = /(\d+(?:\.\d+)?)\s*(d|days?|w|wks?|weeks?|months?|sprints?|hours?|years?)\b/i;
  const after = /\bafter\s+([^,]+?)(?:\s*,|\s+for\b|$)/i.exec(s);
  const last = before.find((q) => after && q.label.toLowerCase() === after[1].trim().toLowerCase()) || (after ? before.at(-1) : null);
  const long = (unit, m) => (unit === 'date' ? +m[1] * ({ d: 1, w: 7, m: 30, s: 14, y: 365, h: 1 / 24 })[m[2][0].toLowerCase()] : +m[1]);
  if (last) {
    const m = length.exec(s.replace(after[0], ' '));
    return m ? done(last.unit, last.to, last.to + long(last.unit, m)) : null;
  }
  const cut = s.split(/\s*(?:–|—|->|→|\.\.+|\bto\b|\buntil\b|\bthrough\b)\s*|\s+-\s+|(?<!\d{4}-\d{1,2})(?<=\d)-(?=\d{1,2}$)|(?<=[a-z]\s\d{1,2})-(?=[a-z])|(?<=\d\s?[a-z]{3})-(?=\d)|(?<=[a-z]{3})-(?=[a-z]{3})/i).filter(Boolean);
  if (cut.length >= 2) {
    const b0 = readDate(cut[1]);
    let a = readDate(cut[0], b0?.year), b = b0;
    if (!a) {
      // "3 - 20 January", "week 1 - 3"
      const m = new RegExp(`^(\\d{1,2})\\s+(${NAME}.*)$`, 'i').exec(cut[1]);
      a = m && readDate(`${cut[0]} ${m[2]}`);
    }
    if (a && a.unit === 'date' && (!b || b.unit === '')) b = readDate(`${cut[1]} ${MONTHS[new Date(a.from * DAY).getUTCMonth()]} ${a.year}`);
    else if (a && a.unit === '' && b?.unit === 'date') a = readDate(`${cut[0]} ${MONTHS[new Date(b.from * DAY).getUTCMonth()]} ${b.year}`);
    else if (a && b && (a.unit === '' || b.unit === '')) a.unit = b.unit = a.unit || b.unit;
    if (!a || !b || a.unit !== b.unit) return null;
    if (b.to <= a.from && a.unit === 'date') b.to += 365; // over New Year
    return b.to > a.from ? done(a.unit, a.from, b.to) : null;
  }
  const m = length.exec(s), start = readDate(s.replace(length, ' ').replace(/\b(?:from|for|starting|start)\b/gi, ' ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' '));
  if (m && start) return done(start.unit, start.from, start.from + long(start.unit, m));
  const one = readDate(s);
  if (!one) return null;
  return one.day ? { ...done('date', one.from, one.to), point: true, say: short(one.from) } : done(one.unit, one.from, one.to);
}
/** Whole months are called by their names. */
function done(unit, from, to) {
  if (unit !== 'date') return { unit, from, to, say: '' };
  const a = short(from), b = short(Math.ceil(to) - 1), [m, n] = [a, b].map((s) => s.split(' ')[1]);
  const whole = /^1 /.test(a) && /^1 /.test(short(Math.ceil(to)));
  return { unit, from, to, say: whole ? (m === n ? m : `${m} – ${n}`) : `${a} – ${b}` };
}

/** Where the lines of the plan stand and what is written there. */
function dateTicks(lo, hi, unit) {
  const out = [];
  if (unit !== 'date') {
    const name = unit ? unit[0].toUpperCase() + unit.slice(1) : '', step = Math.max(1, Math.ceil((hi - lo) / 12)), many = hi - lo > 7;
    for (let v = Math.floor(lo); v <= Math.ceil(hi - 1e-6); v += step) out.push({ at: v, ...(v < hi - 1e-6 ? { label: step > 1 ? String(v + 1) : !name ? String(v + 1) : many ? `${name[0]}${v + 1}` : `${name} ${v + 1}`, mid: v + 1 } : {}) });
    if (out.at(-1).at < hi) out.push({ at: Math.ceil(hi) });
    return out;
  }
  const days = hi - lo;
  if (days <= 75) {
    const step = days <= 10 ? 1 : days <= 21 ? 2 : days <= 40 ? 7 : 14;
    let v = lo;
    if (step >= 7) while (new Date(v * DAY).getUTCDay() !== 1) v--; // weeks begin on Monday
    for (; ; v += step) {
      out.push({ at: v, ...(v < hi ? { label: short(v) } : {}) });
      if (v >= hi) break;
    }
    return out;
  }
  const a = new Date(lo * DAY), step = days <= 400 ? 1 : days <= 1100 ? 3 : 12;
  let y = a.getUTCFullYear(), m = Math.floor(a.getUTCMonth() / step) * step;
  for (; ; m += step) {
    const at = dayOf(y, m, 1), next = dayOf(y, m + step, 1), d = new Date(at * DAY), mo = d.getUTCMonth(), yy = d.getUTCFullYear();
    const name = step === 12 ? String(yy) : step === 3 ? `Q${mo / 3 + 1}${mo === 0 || !out.length ? ` ${yy}` : ''}` : `${MONTHS[mo][0].toUpperCase()}${MONTHS[mo].slice(1)}${mo === 0 && days > 150 ? ` ${yy}` : ''}`;
    out.push({ at, ...(at < hi ? { label: name, mid: next } : {}) });
    if (at >= hi) break;
  }
  return out;
}

/** The same day a year later. */
const yearOn = (d) => {
  const x = new Date(d * DAY);
  return dayOf(x.getUTCFullYear() + 1, x.getUTCMonth(), x.getUTCDate());
};

module.exports = { momentOf, readDate, spanOf, dateTicks, short, yearOn };
