'use strict';
// Reads amounts and numbers as they stand on papers in many countries, letter by letter: signs and brackets, comma and
// point, currency. What can be read in two ways comes back as options and is never decided here.
//   amountsIn(text, { dec }) -> [{ at, end, raw, value, options, currency, why }]   every amount in a line
//   readAmount(raw, { dec, plain }) -> { value, options, currency, why }            one amount or number; '' when it is none
//   decOf(text) -> ',' | '.' | ''        the decimal sign that this text uses, '' when it uses none or both
//   currencyOf(text) -> 'EUR' | ''       of a word, a heading or a format; '' when there is none or more than one
//   cents(value) -> number               for sums: whole hundredths, so that 0.1 + 0.2 is 0.3

const CODES = 'EUR|USD|GBP|CHF|JPY|INR|AUD|CAD|NZD|SEK|NOK|DKK|PLN|CZK|HUF|ZAR|SGD|HKD|RON|BGN|TRY|BRL|MXN|CNY|KRW|ILS|AED';
const SIGNS = { '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR', '₺': 'TRY', '₽': 'RUB', '₩': 'KRW', '₪': 'ILS', zł: 'PLN', kč: 'CZK', ft: 'HUF', euro: 'EUR', euros: 'EUR', 'us$': 'USD', 'a$': 'AUD', 'au$': 'AUD', 'c$': 'CAD', 'ca$': 'CAD', 'nz$': 'NZD', 'hk$': 'HKD', 's$': 'SGD', 'r$': 'BRL', fr: 'CHF', 'fr.': 'CHF', sfr: 'CHF', 'sfr.': 'CHF' };
// A bare $ and kr belong to several countries. They are kept as '$' and 'kr', and never taken for one of them.
const COIN = `(?:(?:US|AU?|CA?|NZ|HK|S|R)\\$|[$€£¥₹₺₽₩₪]|(?:${CODES})(?![\\p{L}])|S?Fr\\.?(?![\\p{L}])|kr\\.?(?![\\p{L}])|zł|Kč|Ft(?![\\p{L}])|euros?(?![\\p{L}]))`;
const GAP = "[.,'’\\u00a0\\u202f\\u2009 ]";
const DIGITS = `(?:\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d{1,2})?|\\d{1,3}(?:${GAP}\\d{3})+(?:[.,]\\d{1,2})?|\\d+[.,]\\d{1,4}|\\d+)(?:[.,](?:[-–—]{1,2})(?!\\d))?`;
const MINUS = '[-\\u2212\\u2013]';
// A letter or another digit right beside it means that a piece of it was read wrong, or that it is a piece of something else.
const AMOUNT = new RegExp(`(?<![\\p{L}\\d.,/_#])(?<![\\p{L}\\d][-\\u2013])(?<!\\d:)(?<!\\d[.,]\\s)(\\(\\s?)?(${MINUS}\\s?)?(?:(${COIN})\\s?)?(${MINUS}\\s?)?(${DIGITS})(?!\\d)(${MINUS}(?![\\d\\p{L}]))?(?:\\s?(${COIN}))?(\\s?\\))?(?![\\p{L}\\d_/]|[.,]\\s?\\d|\\s?%|[-\\u2013]\\d|:\\d)`, 'giu');

const flatSpace = (s) => String(s).replace(/[\u00a0\u202f\u2009]/g, ' ');

/** The digits alone: "1.190,00" in every way that it can be read. @param plain a quantity, where 1.234 may also be a little over one */
function read(digits, { dec = '', plain = false } = {}) {
  const s = digits.replace(/[.,][-–—]{1,2}$/, ''), solid = s.replace(/['’\u00a0\u202f\u2009]/g, '');
  const spaced = / /.test(solid), t = solid.replace(/ /g, ''), seps = t.replace(/\d/g, '');
  const out = [];
  const add = (whole, part = '') => {
    const w = whole.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');
    if (w.length > 12) return;
    const v = part ? `${w}.${part}` : w;
    if (!out.includes(v)) out.push(v);
  };
  const last = t.search(/[.,]\d*$/), tail = last < 0 ? '' : t.slice(last + 1), sign = last < 0 ? '' : t[last];
  if (!seps) add(t);
  else if (seps.length > 1 && [...seps].every((c) => c === seps[0])) {
    if (tail.length === 3) add(t); // 1.234.567
  } else if (seps.length > 1) {
    if (tail.length === 3 && [...seps].slice(1).every((c) => c === seps[1]) && seps[0] !== sign) add(t.slice(0, last), tail); // 1.190,005 is no thousand
    else add(t.slice(0, last), tail);
  } else if (tail.length !== 3 || /^0?$/.test(t.slice(0, last))) add(t.slice(0, last), tail);
  else {
    // One sign with three digits behind it: thousands, unless this paper writes its cents with that sign.
    if (dec !== sign || !plain) add(t);
    if (dec === sign || (plain && !dec)) add(t.slice(0, last), tail);
  }
  // "2 100.00" can be two pieces for a hundred each. A comma for the cents goes with spaces for the thousands.
  if (spaced && out.length === 1 && dec !== ',' && sign !== ',') {
    const rest = solid.slice(solid.lastIndexOf(' ') + 1), alone = read(rest, { dec, plain });
    for (const v of alone) if (!out.includes(v)) out.push(v);
  }
  return out;
}

const money = (v) => { const [w, p = ''] = v.split('.'); return `${w}.${p.padEnd(2, '0')}`; };
const known = (coin) => {
  const c = String(coin || '').trim(), low = c.toLowerCase();
  return !c ? '' : new RegExp(`^(?:${CODES})$`, 'i').test(c) ? c.toUpperCase() : SIGNS[low] || (c === '$' ? '$' : /^kr\.?$/i.test(c) ? 'kr' : '');
};

function from(m, how, prose, again) {
  const [raw, open, minus1, before, minus2, digits, minus3, after, close] = m, list = read(digits, how).map((v) => (how.plain ? v : money(v)));
  const less = !!minus1 || !!minus2 || !!minus3 || (!!open && !!close && !again), sign = (v) => (less && Number(v) ? `-${v}` : v);
  const all = list.map(sign), loose = /\s$/.test(minus1 || '') && !open;
  // "Total - 12.00": a dash between two words, or a minus. Nobody can tell from this line alone.
  const bracket = prose && !!open && !!close && !minus1 && !minus2 && !minus3; // "the fee (12.00)" takes nothing away, "Discount (12.00)" does
  const options = loose || (bracket && less) ? [...list, ...all].slice(0, 4) : all;
  return { raw, value: options.length === 1 ? options[0] : '', options: options.length > 1 ? options : [], currency: known(before) || known(after), whole: !/[.,]\d{1,2}(?!\d)/.test(digits), why: options.length > 1 ? (loose ? 'The dash before it can be a minus.' : bracket ? 'The brackets can be a minus.' : 'This amount can be read in two ways.') : '' };
}

function amountsIn(text, how = {}) {
  const out = [], line = flat1(text);
  for (const m of line.matchAll(AMOUNT)) {
    // One bracket alone belongs to the words around it.
    const lone = m[1] && !m[8] ? m[1].length : 0, tail = m[8] && !m[1] ? m[8].length : 0;
    const got = from(lone || tail ? [m[0].slice(lone, m[0].length - tail || undefined), '', ...m.slice(2, 8), ''] : [...m], how, /\S/.test(line.slice(0, m.index)), !!out.length && !line.slice(out.at(-1).end, m.index).trim()); // "45.00 (EUR 41.20)" is the same in other money
    if (got.value || got.options.length) out.push({ at: m.index + lone, end: m.index + m[0].length - tail, ...got });
  }
  return out;
}
const flat1 = (s) => String(s).replace(/[\t\r\n]/g, ' ');

function readAmount(raw, how = {}) {
  const s = flat1(raw).trim(), [one] = amountsIn(s, how);
  if (!one || one.at !== 0 || one.end !== s.length) return { value: '', options: [], currency: '', why: '' };
  const { value, options, currency, why } = one;
  return { value, options, currency, why };
}

/** By the amounts that can only be read in one way: 12,50 and 1.190,00 speak for the comma. */
function decOf(text) {
  let comma = 0, point = 0;
  for (const m of flatSpace(text).matchAll(/(?<![\d.,/:-])(?:\d{1,3}(?:[.,' ]\d{3})*|\d+)([.,])\d\d(?![\d.,/:-]|\s?%)/g)) m[1] === ',' ? comma++ : point++;
  return comma && !point ? ',' : point && !comma ? '.' : '';
}

function currencyOf(text) {
  const all = new Set([...String(text).matchAll(new RegExp(`(?<![\\p{L}])${COIN}`, 'giu'))].filter(([x]) => !/^(?:fr|ft|kr)\.?$/i.test(x) || x.length < 4 && String(text).trim().length < 12).map(([x]) => known(x)).filter(Boolean));
  return all.size === 1 ? [...all][0] : '';
}

const cents = (v) => Math.round(Number(v) * 100);

// "Two hundred and thirty", "twelve fifty euros": an amount as it is said, in the figures that the rest of this file reads.
const ONES = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i]));
const TENS = Object.fromEntries('twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((w, i) => [w, (i + 2) * 10]));
function figures(text) {
  const m = /^((?:(?:a|an|and|point|hundred|thousand|[a-z]+(?:-[a-z]+)?) ?)+?)( ?(?:euros?|pounds?|dollars?|francs?|eur|usd|gbp|chf|cents?|pence))?$/i.exec(text), all = m ? m[1].toLowerCase().trim().split(/[ -]+/) : [];
  if (!all.length || !all.every((w) => w in ONES || w in TENS || ['a', 'and', 'point', 'hundred', 'thousand'].includes(w)) || !all.some((w) => w in ONES || w in TENS || w === 'hundred' || w === 'thousand')) return text;
  if (!all.some((w) => w in TENS || w === 'hundred' || w === 'thousand') && !m[2]) return text; // "one" and "the second" are other things
  const coin = (m[2] || '').replace(/pounds?/i, 'GBP').replace(/dollars?/i, 'USD').replace(/francs?/i, 'CHF');
  let sum = 0, part = 0, cents_ = '';
  const at = all.indexOf('point'), whole = at < 0 ? all : all.slice(0, at);
  if (at >= 0) cents_ = all.slice(at + 1).map((w) => (w in TENS ? TENS[w] / 10 : ONES[w] ?? '')).join('');
  for (const w of whole) {
    // "Twelve fifty" is 12.50 for one and 1250 for another.
    if ((w in TENS && part % 100) || (w in ONES && (part % 10 || (part % 100 && ONES[w] > 9)))) return text;
    if (w in ONES) part += ONES[w];
    else if (w in TENS) part += TENS[w];
    else if (w === 'hundred') part = (part || 1) * 100;
    else if (w === 'thousand') { sum += (part || 1) * 1000; part = 0; }
  }
  return `${sum + part}${cents_ && `.${cents_.padEnd(2, '0')}`}${coin}`;
}

module.exports = { figures, amountsIn, readAmount, decOf, currencyOf, cents, COIN, CODES };
