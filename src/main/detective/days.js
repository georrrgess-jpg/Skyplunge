'use strict';
// The days in a column, whichever way they are written: 2026-03-04, 3/4/2026, 04.03.2026 or March 4, 2026. Whether 3/4 is
// in March or in April is told by the other rows. When nothing tells it, only the year counts, and no month is made up.
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const TIME = /^(?:T|,?\s+)(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*([ap])?\.?(?:m\.?)?\s*(?:Z|[+-]\d\d:?\d\d)?$/i;
const FULL = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/, SHORT = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d\d)(?!\d)/;
const NAMED = /^(\d{1,2})(?:st|nd|rd|th)?[\s.-]+([a-z]{3,9})\.?,?[\s-]+(\d{4}|\d\d)(?!\d)/i, FIRST = /^([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/i;
const WEEKDAY = /^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\.?,?\s+/i;
const two = (n) => String(n).padStart(2, '0');
// Excel draws the line for two digits at the same place.
const year = (s) => (s.length > 2 ? +s : +s + (+s < 30 ? 2000 : 1900));
const month = (s) => { const w = s.toLowerCase(); return w === 'sept' ? 9 : MONTHS.findIndex((m) => m === w || m.slice(0, 3) === w) + 1; };
const real = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return m > 0 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d; };

/** @returns { y, m, d, time } or, where the order is open, { y, a, b, time }; null when it is no day */
function parts(said) {
  if (said.length < 6 || said.length > 45 || !/\d/.test(said)) return null;
  const s = said.replace(WEEKDAY, '');
  let m, got;
  if ((m = FULL.exec(s))) got = { y: +m[1], m: +m[3], d: +m[4] };
  else if ((m = SHORT.exec(s))) {
    // 1.2.13 can be the number of a version or a chapter.
    if (m[4].length === 2 && m[2] !== '/' && !/^\d\d.\d\d.\d\d/.test(s)) return null;
    got = m[2] === '.' ? { y: year(m[4]), m: +m[3], d: +m[1] } : { y: year(m[4]), a: +m[1], b: +m[3] };
  } else if ((m = NAMED.exec(s))) got = { y: year(m[3]), m: month(m[2]), d: +m[1] };
  else if ((m = FIRST.exec(s))) got = { y: +m[3], m: month(m[1]), d: +m[2] };
  if (!got || (got.a ? !real(got.y, got.a, got.b) && !real(got.y, got.b, got.a) : !real(got.y, got.m, got.d))) return null;
  const rest = s.slice(m[0].length);
  if (!rest) return { ...got, time: '' };
  const t = TIME.exec(rest);
  if (!t || +t[1] > 23 || +t[2] > 59 || +(t[3] || 0) > 59) return null;
  const hour = t[4] ? (+t[1] % 12) + (/p/i.test(t[4]) ? 12 : 0) : +t[1];
  return { ...got, time: ` ${two(hour)}:${t[2]}${t[3] ? `:${t[3]}` : ''}` };
}

/** @returns { hits, vague, sample, parse } for a column; what parse() gives sorts as text and begins with the year */
function daysOf(texts) {
  let hits = 0, first = false, second = false, open = '';
  for (const s of texts) {
    const p = parts(s);
    if (!p) continue;
    hits++;
    if (!p.a) continue;
    if (p.a > 12) first = true;
    else if (p.b > 12) second = true;
    else if (p.a !== p.b) open ||= s;
  }
  const vague = !!open && first === second;
  const parse = (s) => {
    const p = parts(s);
    if (!p) return null;
    let { m, d } = p;
    if (p.a) {
      if (vague && p.a <= 12 && p.b <= 12 && p.a !== p.b) return `${p.y} ${s}`;
      const dayFirst = vague || first === second ? p.a > 12 : first;
      [m, d] = dayFirst ? [p.b, p.a] : [p.a, p.b];
      if (!real(p.y, m, d)) return null;
    }
    return `${String(p.y).padStart(4, '0')}-${two(m)}-${two(d)}${p.time}`;
  };
  return { hits, vague, sample: open, parse };
}
module.exports = { daysOf, parts };
