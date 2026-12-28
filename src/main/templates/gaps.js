'use strict';
// A gap in a template, as it stands in the text: ‹receiver: person›, ‹due: date, in two weeks, as Monday, October 13›,
// ‹price: amount, as $1,250.00›, ‹size: small | large›, ‹note›. Written so that somebody who opens the file in a text editor
// understands it, and one that is left open is easy to see. Dates and amounts look the way they looked in the first text.
const { dayOf } = require('../facts');

const KINDS = ['person', 'date', 'amount', 'choice', 'text'];
const GAP = /‹([^‹›\n]{1,240})›/g;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const keyOf = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** One gap from what stands between ‹ and ›. */
function read(inside) {
  const i = inside.indexOf(':'), name = (i < 0 ? inside : inside.slice(0, i)).trim(), rest = i < 0 ? '' : inside.slice(i + 1).trim();
  const g = { key: keyOf(name), name, kind: 'text', options: [], when: '', as: '' };
  if (rest.includes('|')) return { ...g, kind: 'choice', options: [...new Set(rest.split('|').map((s) => s.trim()).filter(Boolean))].slice(0, 40) };
  const m = /^(person|date|amount|text|long)\b\s*(?:,\s*)?(.*)$/is.exec(rest);
  if (!m) return { ...g, when: rest };
  g.kind = m[1].toLowerCase() === 'long' ? 'text' : m[1].toLowerCase();
  if (m[1].toLowerCase() === 'long') g.long = true;
  const as = /(?:^|,\s*)as\s+(.+)$/is.exec(m[2]);
  g.as = as ? as[1].trim() : '';
  g.when = (as ? m[2].slice(0, as.index) : m[2]).trim().replace(/,$/, '');
  return g;
}
/** @returns [{ from, to, key, name, kind, options, when, as }] in the order of the text */
const gapsIn = (text) => [...String(text).matchAll(GAP)].map((m) => ({ from: m.index, to: m.index + m[0].length, ...read(m[1]) })).filter((g) => g.key);
/** Each gap once: the first one that says more than its name tells what kind it is. */
function each(text) {
  const all = new Map();
  for (const { from, to, ...g } of gapsIn(text)) {
    const had = all.get(g.key);
    if (!had || (had.kind === 'text' && !had.when && (g.kind !== 'text' || g.when))) all.set(g.key, { ...g, name: had?.name || g.name });
  }
  return [...all.values()];
}
const clean = (s) => String(s || '').replace(/[‹›\n\r|]/g, ' ').replace(/\s+/g, ' ').trim();
function write({ name, kind = 'text', options = [], when = '', as = '', long }) {
  const n = clean(name).replace(/:/g, '').slice(0, 60) || 'text';
  if (kind === 'choice' && options.length > 1) return `‹${n}: ${options.map(clean).filter(Boolean).join(' | ')}›`.slice(0, 240).replace(/[^›]$/, '›');
  const more = [clean(when), as && `as ${clean(as)}`].filter(Boolean).join(', ');
  if (kind === 'text' || kind === 'choice') return long ? `‹${n}: long›` : `‹${n}${more ? `: text, ${more}` : ''}›`;
  return `‹${n}: ${kind}${more ? `, ${more}` : ''}›`;
}

// --- dates -------------------------------------------------------------------------------------------------------------
const M = MONTHS.map((m) => m.slice(0, 3)).join('|');
/** A date as it is written in a text. @returns { date, looks } or null */
function readDate(s, now = new Date()) {
  const t = String(s).trim();
  let m = new RegExp(`^(?:(?:${DAYS.join('|')}|(?:Sun|Mon|Tues?|Wed|Thu(?:rs)?|Fri|Sat)\\.?),? )?(?:(${M})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\.? (?:of )?(${M})[a-z]*\\.?)(?:,? (\\d{4}))?$`, 'i').exec(t);
  const make = (y, mo, d) => { const x = new Date(y, mo, d); return x.getMonth() === mo && d > 0 ? x : null; };
  if (m) {
    const mo = MONTHS.findIndex((x) => x.slice(0, 3).toLowerCase() === (m[1] || m[4]).toLowerCase()), date = make(Number(m[5]) || now.getFullYear(), mo, Number(m[2] || m[3]));
    return date && { date };
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) { const date = make(+m[1], m[2] - 1, +m[3]); return date && { date }; }
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?$/.exec(t);
  if (m) { const date = make(m[3] ? (m[3].length < 3 ? 2000 : 0) + Number(m[3]) : now.getFullYear(), m[2] - 1, +m[1]); return date && { date }; }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(t);
  if (m) { const y = (m[3].length < 3 ? 2000 : 0) + Number(m[3]), date = make(y, m[1] - 1, +m[2]) || make(y, m[2] - 1, +m[1]); return date && { date }; }
  return null;
}
/** What they say for a date: "in two weeks", "next Friday", "October 13", "13.10." or a date in any other form. */
function dateFrom(said, now = new Date()) {
  const t = String(said || '').trim();
  if (!t) return null;
  const months = /^in (\d+|an?|one|two|three|four|five|six) months?$/i.exec(t);
  if (months) { const n = Number(months[1]) || { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[months[1].toLowerCase()], d = new Date(now.getFullYear(), now.getMonth() + n, 1), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return new Date(d.getFullYear(), d.getMonth(), Math.min(now.getDate(), last)); }
  if (/^(?:the )?end of (?:the|this) month$/i.test(t)) return new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const weekday = DAYS.findIndex((d) => new RegExp(`^(?:on |this )?${d}$`, 'i').test(t));
  if (weekday >= 0) return plus(day(now), (weekday - now.getDay() + 7) % 7 || 7);
  return readDate(t, now)?.date || dayOf(t.replace(/^on /i, ''), now)?.date || null;
}
/** The date in the way the sample was written. */
function showDate(date, as = '') {
  const s = as.trim(), y = date.getFullYear(), mo = date.getMonth(), d = date.getDate(), two = (n) => String(n).padStart(2, '0');
  let m;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${y}-${two(mo + 1)}-${two(d)}`;
  if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?$/.exec(s))) return `${m[1].length > 1 && m[1][0] === '0' || m[2][0] === '0' || (m[1].length > 1 && m[2].length > 1) ? `${two(d)}.${two(mo + 1)}` : `${d}.${mo + 1}`}.${m[3] ? (m[3].length < 3 ? two(y % 100) : y) : ''}`;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/.exec(s))) {
    const dayFirst = Number(m[1]) > 12, pad = m[1][0] === '0' || m[2][0] === '0' ? two : String;
    return `${dayFirst ? `${pad(d)}/${pad(mo + 1)}` : `${pad(mo + 1)}/${pad(d)}`}/${m[3].length < 3 ? two(y % 100) : y}`;
  }
  const weekday = new RegExp(`^(${DAYS.join('|')}|Sun|Mon|Tue|Tues|Wed|Thu|Thurs|Fri|Sat)\\b\\.?`, 'i').exec(s), long = weekday && weekday[1].length > 5, name = weekday ? `${long || DAYS.some((x) => x.toLowerCase() === weekday[1].toLowerCase()) ? DAYS[date.getDay()] : DAYS[date.getDay()].slice(0, 3)}${s[weekday[0].length] === ',' ? ',' : ''} ` : '';
  const month = new RegExp(`\\b(?:${M})[a-z]*`, 'i').exec(s), full = !month || month[0].length > 3 || /^may$/i.test(month[0]), mon = full ? MONTHS[mo] : MONTHS[mo].slice(0, 3);
  const nth = /\d(?:st|nd|rd|th)\b/i.test(s) ? `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}` : String(d);
  const first = month && /\d/.test(s.slice(0, month.index)); // 13 October
  const year = !s || /\d{4}/.test(s) ? (first ? ` ${y}` : `, ${y}`) : '';
  return `${name}${first ? `${nth}${/\d\. /.test(s) ? '.' : ''} ${mon}` : `${mon} ${nth}`}${year}`;
}

// --- amounts -----------------------------------------------------------------------------------------------------------
/** "1.250,50 €", "$1,250.5", "1250" as a number, or null */
function readAmount(said) {
  let s = String(said || '').replace(/[^\d.,'’ \u00a0-]/g, '').replace(/['’\s\u00a0]/g, '');
  if (!/\d/.test(s)) return null;
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.');
  const decimal = comma >= 0 && dot >= 0 ? (comma > dot ? ',' : '.') : comma >= 0 ? (/,\d{3}(?!\d)/.test(s) ? '' : ',') : dot >= 0 ? ((s.match(/\./g).length > 1 || (/\.\d{3}$/.test(s) && !/^0\./.test(s))) ? '' : '.') : '';
  s = [...s].filter((c) => /[\d-]/.test(c) || c === decimal).join('').replace(decimal || '\0', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
/** The amount in the way the sample was written: the same sign, the same marks, as many digits behind. */
function showAmount(n, as = '') {
  const m = /^(\D*?)(-?\d[\d.,'’ \u00a0]*)(\D*)$/.exec(as.trim());
  if (!m) return String(n);
  const digits = m[2].trim(), comma = digits.lastIndexOf(','), dot = digits.lastIndexOf('.');
  const european = comma >= 0 && (dot >= 0 ? comma > dot : !/,\d{3}(?!\d)/.test(digits)) || (dot >= 0 && comma < 0 && /\.\d{3}$/.test(digits) && !/^0\./.test(digits));
  const point = european ? ',' : '.', behind = /(?:^|\d)([.,])(\d+)$/.exec(digits), places = behind && behind[1] === point && !(behind[2].length === 3 && behind[1] !== point) ? behind[2].length : 0;
  const group = /\d([.,'’ \u00a0])\d{3}(?!\d)/.exec(digits)?.[1] ?? (Math.abs(readAmount(digits) ?? 0) < 1000 ? (european ? '.' : ',') : '');
  const show = Math.max(places, Number.isInteger(n) ? 0 : 2), [whole, rest] = Math.abs(n).toFixed(show).split('.');
  return `${n < 0 ? '-' : ''}${m[1]}${whole.replace(/\B(?=(\d{3})+$)/g, group === point ? '' : group)}${rest ? point + rest : ''}${m[2].slice(m[2].trimEnd().length)}${m[3]}`;
}

/** What they wrote into a gap, as it goes into the text. @returns { text } or { wrong: why } */
function settle(g, said, now = new Date()) {
  const s = String(said ?? '').trim();
  if (!s) return { text: null };
  if (/[‹›]/.test(s)) return { wrong: 'Please leave out ‹ and ›.' };
  if (g.kind === 'date') { const d = dateFrom(s, now); return d ? { text: showDate(d, g.as), date: d } : { wrong: `I don’t know which day “${s.slice(0, 40)}” is.` }; }
  if (g.kind === 'amount') {
    const n = readAmount(s);
    if (n === null) return { wrong: 'That is no number.' };
    // What they wrote with a sign of its own stays as it is: "€ 20" is no "$20".
    return { text: g.as && !/[^\d.,'’ \u00a0-]/.test(s.replace(g.as.replace(/[\d.,'’ \u00a0-]/g, ''), '')) ? showAmount(n, g.as) : s, number: n };
  }
  if (g.kind === 'choice' && g.options.length) { const o = g.options.find((x) => x.toLowerCase() === s.toLowerCase()); return { text: o || s }; }
  return { text: s };
}
/** @param values { key: words as they go into the text }; a gap without words stays open, with its name alone */
const fill = (text, values) => String(text).replace(GAP, (all, inside) => { const g = read(inside), v = values[g.key]; return v == null || v === '' ? `‹${g.name}›` : v; });

module.exports = { KINDS, GAP, gapsIn, each, write, read, readDate, dateFrom, showDate, readAmount, showAmount, settle, fill, keyOf, MONTHS, DAYS };
