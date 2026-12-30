'use strict';
// Dates, times and numbers in the form a box of a page wants, from the words a person uses. What could mean two days
// is not guessed: 03/04/2027 is in March for some and in April for others.

const MONTHS = [
  ['january', 'jan', 'januar', 'janvier', 'enero', 'gennaio', 'janeiro', 'januari'], ['february', 'feb', 'februar', 'février', 'fevrier', 'febrero', 'febbraio', 'fevereiro', 'februari'],
  ['march', 'mar', 'märz', 'maerz', 'mars', 'marzo', 'março', 'maart'], ['april', 'apr', 'avril', 'abril', 'aprile'], ['may', 'mai', 'mayo', 'maggio', 'maio', 'mei'],
  ['june', 'jun', 'juni', 'juin', 'junio', 'giugno', 'junho'], ['july', 'jul', 'juli', 'juillet', 'julio', 'luglio', 'julho'], ['august', 'aug', 'août', 'aout', 'agosto', 'augustus'],
  ['september', 'sep', 'sept', 'septembre', 'septiembre', 'settembre', 'setembro'], ['october', 'oct', 'oktober', 'okt', 'octobre', 'octubre', 'ottobre', 'outubro'],
  ['november', 'nov', 'novembre', 'noviembre', 'novembro'], ['december', 'dec', 'dezember', 'dez', 'décembre', 'decembre', 'diciembre', 'dicembre', 'dezembro'],
];
const monthOf = (word) => MONTHS.findIndex((m) => m.includes(word.toLowerCase().replace(/\.$/, ''))) + 1;
const two = (n) => String(n).padStart(2, '0');
const real = (y, m, d) => {
  const at = new Date(Date.UTC(y, m - 1, d));
  return y > 999 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? { y, m, d } : null;
};
/** @returns { y, m, d }, null for something else, or 'either' where it could be two days. */
function dayOf(text, now = new Date()) {
  const t = String(text).trim().replace(/^(?:\p{L}+day|\p{L}+tag|mittwoch|(?:mon|tue|wed|thu|fri|sat|sun)\.?),?\s+/iu, '').replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1');
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) return real(+m[1], +m[2], +m[3]);
  const year = (s) => { // no year: the next time that day comes
    if (s) return s.length === 2 ? 2000 + +s : +s;
    return 0;
  };
  const next = (y, mo, d) => {
    if (y) return real(y, mo, d);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), this_ = now.getFullYear();
    return real(Date.UTC(this_, mo - 1, d) < today ? this_ + 1 : this_, mo, d);
  };
  if ((m = /^(\d{1,2})\.?\s+(?:of\s+|de\s+)?(\p{L}+\.?),?(?:\s+(?:de\s+)?(\d{4}|\d{2}))?$/u.exec(t)) && monthOf(m[2])) return next(year(m[3]), monthOf(m[2]), +m[1]);
  if ((m = /^(\p{L}+\.?)\s+(\d{1,2}),?(?:\s+(\d{4}|\d{2}))?$/u.exec(t)) && monthOf(m[1])) return next(year(m[3]), monthOf(m[1]), +m[2]);
  if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?$/.exec(t))) return next(year(m[3]), +m[2], +m[1]);
  if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})$/.exec(t))) {
    const [a, b, y] = [+m[1], +m[2], year(m[3])];
    if (a > 12) return real(y, b, a);
    if (b > 12 || a === b) return real(y, a, b);
    return 'either';
  }
  return null;
}
function timeOf(text) {
  const m = /^(?:at\s+)?(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|uhr|h|o.clock)?$/i.exec(String(text).trim());
  if (!m || (!m[2] && !m[3])) return /^noon$/i.test(text) ? '12:00' : /^midnight$/i.test(text) ? '00:00' : null;
  let h = +m[1];
  if (/^[ap]/i.test(m[3] || '')) {
    if (h < 1 || h > 12) return null;
    h = h % 12 + (/^p/i.test(m[3]) ? 12 : 0);
  }
  return h < 24 && +(m[2] || 0) < 60 ? `${two(h)}:${m[2] || '00'}` : null;
}
/** The ISO week, for boxes that take a week. */
function weekOf({ y, m, d }) {
  const at = new Date(Date.UTC(y, m - 1, d));
  at.setUTCDate(at.getUTCDate() + 4 - (at.getUTCDay() || 7));
  const from = Date.UTC(at.getUTCFullYear(), 0, 1);
  return `${at.getUTCFullYear()}-W${two(Math.ceil(((at - from) / 86400000 + 1) / 7))}`;
}
/** A date in the page's own form: "dd.mm.yyyy", "m/d/yy", "jj/mm/aaaa". */
const inForm = ({ y, m, d }, form) => form.replace(/([dtjgma y])\1*/gi, (run) => {
  const c = run[0].toLowerCase(), long = run.length > 1;
  if (c === 'm') return long ? two(m) : String(m);
  if (c === 'y' || c === 'a' || (c === 'j' && run.length > 2)) return run.length === 2 ? two(y % 100) : String(y);
  return 'dtjg'.includes(c) ? (long ? two(d) : String(d)) : run;
});
const FORM = /\b[dmyj]{1,4}([./-])[dmyj]{1,4}\1[dmyj]{1,4}\b/i;

/**
 * What to type into this box for these words.
 * @param el a control of the page as the link reports it: { kind, form, name }
 * @returns { value } or { ask: what to write instead }
 */
function valueFor(el, text, now) {
  const value = String(text).trim();
  const twice = { ask: 'That could be two different days. Write the month as a word, like 4 March 2027.' };
  if (el.kind === 'time') {
    const at = timeOf(value);
    return at ? { value: at } : { ask: 'This box takes a time, like 14:30.' };
  }
  if (el.kind === 'datetime-local') {
    const m = /^(.+?)(?:T|,?\s+(?:at\s+)?)(\d{1,2}(?:[:.]\d{2})?\s*(?:[ap]\.?m\.?)?)$/i.exec(value), day = m && dayOf(m[1], now), at = m && timeOf(m[2]);
    return day === 'either' ? twice : day && at ? { value: `${day.y}-${two(day.m)}-${two(day.d)}T${at}` } : { ask: 'This box takes a day and a time, like 4 March 2027 14:30.' };
  }
  if (el.kind === 'month') {
    const m = /^(\p{L}+)\s+(\d{4})$/u.exec(value);
    if (/^\d{4}-\d{2}$/.test(value)) return { value };
    return m && monthOf(m[1]) ? { value: `${m[2]}-${two(monthOf(m[1]))}` } : { ask: 'This box takes a month and a year, like March 2027.' };
  }
  if (['date', 'week'].includes(el.kind)) {
    if (el.kind === 'week' && /^\d{4}-W\d{2}$/.test(value)) return { value };
    const day = dayOf(value, now);
    if (day === 'either') return twice;
    if (!day) return { ask: 'This box takes a day, like 4 March 2027.' };
    return { value: el.kind === 'week' ? weekOf(day) : `${day.y}-${two(day.m)}-${two(day.d)}` };
  }
  if (['number', 'range'].includes(el.kind)) {
    const n = value.replace(/[ \u00a0'’](?=\d{3}\b)/g, '').replace(/,(?=\d{3}\b)/g, '').replace(/^(-?\d+),(\d{1,2})$/, '$1.$2');
    const m = /^[^\d-]{0,2}(-?\d*\.?\d+)\s*\p{L}{0,8}$/u.exec(n);
    return m ? { value: m[1] } : { ask: 'This box takes a number.' };
  }
  const form = el.form || (el.kind ? '' : FORM.exec(el.name || '')?.[0].toLowerCase());
  if (form) {
    const fits = new RegExp(`^${form.replace(/[.]/g, '\\.').replace(/([dmyajt])\1*/g, (run) => `\\d{${run.length === 1 ? '1,2' : run.length}}`)}$`).test(value);
    if (fits) return { value };
    const day = dayOf(value, now);
    if (day === 'either') return { ask: `That could be two different days. This box wants ${form}.` };
    if (day) return { value: inForm(day, form) };
  }
  return { value: String(text) };
}
module.exports = { valueFor, dayOf, timeOf };
