'use strict';
// Reads days and times as papers write them. 03/04/2026 has two readings: both are given back, and only something else
// on the same paper can decide between them. The language or the country of a paper decides nothing.
//   readings(raw, { order, near }) -> { value, options, proof, why }     one date; '' and [] when it is none
//   all(text, { order, near, hint, spans }) -> [{ at, end, raw, value, options, proof, why }]   every date in a line; with `spans`
//     "20-22 June 2026" and "June 5 and 12, 2026" are two
//   settle(values) -> values      looks at all dates of a source together, and settles what the paper itself proves
//   times(text) -> [{ at, end, raw, value }]       every time in a line, as HH:MM
//   spoken(text, { near, order }) -> { value, options, why }     what they say or type on the card: "the fifth", "5 March", "3/4"
//   weekdayBeside(line, raw) -> 1..7 | 0, weekdayOf(iso) -> 1..7
//   order is '', 'dmy' or 'mdy'; near is a day (YYYY-MM-DD) for dates without a year; reasons in `proof` are
//   'one-reading' 'order' 'another-date' 'weekday' 'due'
const { datesIn, dateIn, day, MONTHS } = require('../rules/papers');

const WEEK = [
  'monday mon montag lundi lun lunes lunedi maandag', 'tuesday tue tues dienstag mardi martes martedi dinsdag', 'wednesday wed mittwoch mercredi mer miercoles mie mercoledi woensdag',
  'thursday thu thur thurs donnerstag jeudi jeu jueves jue giovedi gio donderdag', 'friday fri freitag vendredi ven viernes vie venerdi vrijdag', 'saturday sat samstag sonnabend samedi sam sabado sab sabato zaterdag',
  'sunday sun sonntag dimanche dim domingo dom domenica zondag',
];
const DAYS = new Map(WEEK.flatMap((l, i) => l.split(' ').map((w) => [w, i + 1])));
const SHORT = new Map([['Mo', 1], ['Di', 2], ['Mi', 3], ['Do', 4], ['Fr', 5], ['Sa', 6], ['So', 7]]);
const bare = (s) => String(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const weekdayOf = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay() || 7;

/** The name of a day right before a date, or right behind it. */
function weekdayBeside(line, raw) {
  const at = String(line).indexOf(raw);
  if (at < 0 || !raw) return 0;
  const before = /(?<!\p{L})(\p{L}{2,12})(\.?,?)\s*(?:the |den |dem |le |el |il |de )?$/u.exec(line.slice(0, at)), after = /^,?\s*\(?(\p{L}{3,12})(?!\p{L})/u.exec(line.slice(at + raw.length));
  if (before) {
    const got = DAYS.get(bare(before[1])) || (before[2] ? SHORT.get(before[1]) : 0);
    if (got) return got;
  }
  return (after && DAYS.get(bare(after[1]))) || 0;
}

// Months in the case that Polish uses in a date; the other names are known to papers.js.
const POLISH = 'stycznia lutego marca kwietnia maja czerwca lipca sierpnia września października listopada grudnia'.split(' ');
const monthOf = (word) => Number(dateIn(`1 ${word} 2026`).slice(5, 7)) || POLISH.indexOf(word.toLowerCase()) + 1;
const YEARLESS = /(?<![\p{L}\p{N}./-])(?:(\d\d?)(?:st|nd|rd|th|er|º)?\.? (?:of |de |d’|d')?(\p{L}{3,11})|(\p{Lu}\p{L}{2,10})\.? (\d\d?)(?:st|nd|rd|th)?)(?![\p{L}\p{N}]|[:.,/-]\d)(?!\.?,? (?:de |del )?\d{4})/gu;
const POLISH_FULL = /(?<![\p{L}\p{N}./-])(\d\d?) (stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia) (\d{4})(?!\d)/giu;
const LIKE_WORDS = /^(?:set|mar|dec|mag|ago|gen|ene|dic|lug|giu|out|oct)$/i; // these are words or parts of names as well, so they need their year

const first = (order) => (/^d/.test(order) ? 'day' : /^m/.test(order) ? 'month' : '');
const TWO = 'This date can be read in two ways.', NO_YEAR = 'The year isn’t printed beside it.';

/** The year in which a day without one lies: the next time that it comes, or a month ago at the most. */
function yearFor(m, d, near) {
  const y = Number(near.slice(0, 4)), from = new Date(`${near}T12:00:00Z`).getTime() - 31 * 864e5;
  for (const year of [y - 1, y, y + 1]) {
    const iso = day(year, m, d);
    if (iso && new Date(`${iso}T12:00:00Z`).getTime() >= from) return iso;
  }
  return '';
}

/** Two days that share the month and the year which stand behind the second, or before the first. */
const NTH = '(?:st|nd|rd|th|\\.)?', LINK = '\\s?(?:[-–—/&]|(?:to|until|till|and|bis|und|et|au|y|al|e|en|tot)(?!\\p{L}))\\s?(?:the |den |dem )?';
const SPANS = [
  [new RegExp(`(?<![\\p{L}\\d.,:/-])(\\d\\d?)${NTH}${LINK}(\\d\\d?)${NTH} (?:of |de |d['’])?(\\p{L}{3,11})\\.?,? (?:de |del )?(\\d{4})(?!\\d)`, 'giu'), 1, 2, 3, 4],
  [new RegExp(`(?<![\\p{L}\\d])(\\p{L}{3,11})\\.? (\\d\\d?)${NTH}${LINK}(\\d\\d?)${NTH},? (\\d{4})(?!\\d)`, 'giu'), 2, 3, 1, 4],
  [new RegExp(`(?<![\\p{L}\\d.,:/-])(\\d\\d?)\\.${LINK}(\\d\\d?)\\.(\\d\\d?)\\.(\\d{4})(?![\\d.])`, 'giu'), 1, 2, 3, 4],
];
function spansIn(line) {
  return SPANS.flatMap(([re, a, b, m, y]) => [...line.matchAll(re)].flatMap((x) => {
    const month = /^\d/.test(x[m]) ? Number(x[m]) : monthOf(x[m]), two = [a, b].map((i) => day(x[y], month, x[i]));
    if (!month || !two[0] || !two[1] || two[0] >= two[1]) return [];
    // The first ends behind its own number, and the second reaches to the end of the whole.
    const first = x.index + x[0].search(/\d/) + x[a].length, second = first + line.slice(first).search(/\d/), end = x.index + x[0].length, is = { options: [], proof: ['one-reading'], why: '' };
    return [{ at: x.index, end: first + /^(?:st|nd|rd|th|\.)?/i.exec(line.slice(first))[0].length, value: two[0], ...is }, { at: second, end, value: two[1], ...is }].map((d) => ({ ...d, raw: line.slice(d.at, d.end) }));
  }));
}

function all(text, { order = '', near = '', hint = '', spans = false } = {}) {
  const line = String(text).replace(/[\t\u00a0\u202f]/g, ' '), out = spans ? spansIn(line) : [], want = first(order);
  const a = datesIn(line, 'day'), b = datesIn(line, 'month');
  const free = (at, end) => !out.some((o) => at < o.end && end > o.at);
  a.forEach((x, i) => {
    const two = [...new Set([x.day, b[i]?.day].filter(Boolean))], raw = line.slice(x.at, x.end);
    if (!two.length || (spans && !free(x.at, x.end))) return;
    if (two.length === 1) return out.push({ at: x.at, end: x.end, raw, value: two[0], options: [], proof: ['one-reading'], why: '' });
    if (want) return out.push({ at: x.at, end: x.end, raw, value: want === 'day' ? x.day : b[i].day, options: [], proof: ['order'], why: '' });
    out.push({ at: x.at, end: x.end, raw, value: '', options: first(hint) === 'month' ? [b[i].day, x.day] : [x.day, b[i].day], proof: [], why: TWO });
  });
  for (const m of line.matchAll(POLISH_FULL)) {
    const iso = day(m[3], monthOf(m[2]), m[1]);
    if (iso && free(m.index, m.index + m[0].length)) out.push({ at: m.index, end: m.index + m[0].length, raw: m[0], value: iso, options: [], proof: ['one-reading'], why: '' });
  }
  if (near) {
    for (const m of line.matchAll(YEARLESS)) {
      const name = m[2] || m[3], month = LIKE_WORDS.test(name) ? 0 : monthOf(name), iso = month ? yearFor(month, Number(m[1] || m[4]), near) : '';
      if (iso && free(m.index, m.index + m[0].length)) out.push({ at: m.index, end: m.index + m[0].length, raw: m[0], value: iso, options: [], proof: [], why: NO_YEAR });
    }
  }
  return out.sort((x, y) => x.at - y.at);
}

function readings(raw, how = {}) {
  const [one] = all(String(raw).trim(), how);
  return one ? { value: one.value, options: one.options, proof: one.proof, why: one.why } : { value: '', options: [], proof: [], why: '' };
}

const PARTS = /(?<![\d./-])(\d\d?)([/-])(\d\d?)\2(?:\d{4}|\d\d)(?![\d]|[./-]\d)/;
/** What a date in figures says about the order: 14/03/2026 is day first. */
function speaks(raw) {
  const m = PARTS.exec(raw);
  return !m ? '' : Number(m[1]) > 12 && Number(m[3]) <= 12 ? 'dmy' : Number(m[3]) > 12 && Number(m[1]) <= 12 ? 'mdy' : '';
}

/**
 * All dates of one source together. A proof counts for the others too, as nobody changes the order within a paper; two
 * proofs that contradict one another prove nothing. Other values go through as they are.
 */
function settle(values) {
  const dates = values.filter((v) => v.type === 'date'), open = dates.filter((v) => v.options.length === 2);
  if (!open.length) return values;
  // The two readings of an open one, by their order. The parts are both 12 at the most.
  const both = (v) => {
    const m = PARTS.exec(v.raw), [, a, , b] = m || [];
    return m ? { dmy: v.options.find((o) => Number(o.slice(8)) === Number(a) && Number(o.slice(5, 7)) === Number(b)), mdy: v.options.find((o) => Number(o.slice(5, 7)) === Number(a) && Number(o.slice(8)) === Number(b)) } : {};
  };
  const votes = new Map(), vote = (order, why, own) => votes.set(order, [...(votes.get(order) || []), { why, own }]);
  for (const v of dates) if (speaks(v.raw)) vote(speaks(v.raw), 'another-date');
  for (const v of open) {
    const day = weekdayBeside(v.from?.quote || '', v.raw), two = both(v), fits = day ? ['dmy', 'mdy'].filter((o) => two[o] && weekdayOf(two[o]) === day) : [];
    if (fits.length === 1) vote(fits[0], 'weekday', v);
  }
  const issued = dates.filter((v) => v.role === 'date'), due = dates.filter((v) => v.role === 'due');
  if (issued.length === 1 && due.length === 1 && (issued[0].options.length || due[0].options.length)) {
    const read = (v, order) => v.value || both(v)[order], fits = ['dmy', 'mdy'].filter((o) => { const [a, b] = [read(issued[0], o), read(due[0], o)]; return a && b && a <= b; });
    if (fits.length === 1) vote(fits[0], 'due');
  }
  if (votes.size !== 1) return values;
  const [[order, list]] = votes;
  return values.map((v) => {
    const value = open.includes(v) && both(v)[order];
    if (!value) return v;
    const own = list.find((x) => x.own === v), why = own ? 'weekday' : list.find((x) => x.why === 'due') && ['date', 'due'].includes(v.role) ? 'due' : 'another-date';
    return { ...v, value, options: [], proof: [...v.proof, why], doubt: v.doubt === TWO ? '' : v.doubt };
  });
}

// --- times -------------------------------------------------------------------------------------
const TIME = /(?<![\d.,:/])(?:(\d\d?)[:.h](\d\d)(?::\d\d)?\s?(am|pm|a\.m\.|p\.m\.)?|(\d\d?)\s?(am|pm|a\.m\.|p\.m\.|uhr))(?![\p{L}\d]|[.,:/]\d)(\s?(?:uhr|h|hrs|uur|ore)(?!\p{L}))?/giu;
function times(text) {
  const out = [];
  for (const m of String(text).matchAll(TIME)) {
    let h = Number(m[1] ?? m[4]);
    const min = Number(m[2] || 0), half = (m[3] || m[5] || '').toLowerCase();
    // "12.50" is a price as easily as a time: with a point it needs its word.
    if (m[1] && m[0][m[1].length] === '.' && !m[6] && !/^[ap]/.test(half)) continue;
    if (/^[ap]/.test(half) && (h > 12 || !h)) continue;
    if (/^p/.test(half) && h < 12) h += 12;
    if (/^a/.test(half) && h === 12) h = 0;
    if (h < 24 && min < 60) out.push({ at: m.index, end: m.index + m[0].length, raw: m[0], value: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` });
  }
  return out;
}

// --- said or typed on the card -----------------------------------------------------------------
const ORDINAL = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ');
const inFigures = (s) => s.replace(/\b(twenty|thirty)[- ](first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)\b/gi, (_, t, o) => `${(/^tw/i.test(t) ? 20 : 30) + ORDINAL.indexOf(o.toLowerCase()) + 1}th`)
  .replace(/\bthirtieth\b/gi, '30th').replace(new RegExp(`\\b(${ORDINAL.join('|')})\\b`, 'gi'), (_, o) => `${ORDINAL.indexOf(o.toLowerCase()) + 1}th`);
function spoken(text, { near = '', order = '', today = '' } = {}) {
  const said = inFigures(String(text).trim()).replace(/^(?:on |the |it'?s |it is |to )+/i, '').replace(/[.!?]+$/, '').trim(), whole = all(said, { order });
  if (whole.length === 1) return { value: whole[0].value, options: whole[0].options, why: whole[0].why };
  if (whole.length) return { value: '', options: [], why: '' };
  const none = { value: '', options: [], why: '' }, year = near.slice(0, 4);
  if (!near) return none;
  // The days that have a name of their own are counted from today, and not from the date on the card.
  const off = { yesterday: -1, today: 0, tonight: 0, tomorrow: 1, 'the day before yesterday': -2, 'the day after tomorrow': 2 }[String(text).trim().toLowerCase().replace(/[.!?]+$/, '')];
  if (off !== undefined) return { ...none, value: new Date(Date.parse(`${today || near}T12:00:00Z`) + off * 864e5).toISOString().slice(0, 10) };
  // Only the day: the month and the year stay as they stand on the card.
  const alone = /^(\d\d?)(?:st|nd|rd|th|\.)?$/.exec(said);
  if (alone) return { ...none, value: day(year, near.slice(5, 7), alone[1]) };
  const part = /^(\d\d?)([./-])(\d\d?)\.?$/.exec(said);
  if (part) return readings(`${part[1]}${part[2]}${part[3]}${part[2]}${year}`, { order });
  const named = [...said.replace(/^(\p{L})/u, (c) => c.toUpperCase()).matchAll(YEARLESS)][0], month = named && monthOf(named[2] || named[3]);
  if (month && named[0].length > said.length - 3) return { ...none, value: day(year, month, Number(named[1] || named[4])) };
  return none;
}

module.exports = { readings, all, settle, times, spoken, weekdayBeside, weekdayOf, speaks, MONTHS, TWO, NO_YEAR };
