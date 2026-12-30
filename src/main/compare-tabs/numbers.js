// Comparable quantities from direct quotes. Never invent exchange rates or prorate a yearly bill.
'use strict';
const { amounts, numberOf, NO_CENTS } = require('./amounts');
const free = /^(?:(?:shipping|delivery|versand|envío|livraison)\s*:?\s*)?(?:free|gratis|kostenlos|gratuit[ea]?|included|incluid[oa]|inclus|versandkostenfrei)(?: (?:shipping|delivery|versand|envío|livraison))?\.?$/i;
const approximate = /\b(?:from|starting|up to|ab|desde|à partir|trial|first|introductory|optional|after|then|renew\w*|mínimo|danach|erste\w*)\b|\d\s*[-–]\s*[$€£\d]/i;
const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });
const money = ({ n, unit, rate }) => (unit.length === 1 ? unit : unit + ' ') +
  n.toLocaleString('en-US', NO_CENTS.has(unit) && Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(n * 100 - Math.round(n * 100)) > 1e-6 ? 4 : 2 }) +
  ({ 12: '/month', 52: '/week', 4: '/quarter', 1: '/year' }[rate] || '');
// How a plain number is written. "1,500 kg" is a ton and a half in London and a bag of flour in Berlin.
const SMALL = /^(?:g|ml|mm|mb|sq\.? ?ft|sqft|ft2|ft²|square feet|hours?|days?)$/;
const units = [
  ['m²', 1, /^(?:m²|m2|sqm|sq\.? m|square meters?)$/], ['m²', .09290304, /^(?:ft²|ft2|sq\.? ft|sqft|square feet)$/],
  ['cm', 1, /^cm$/], ['cm', 100, /^m$/], ['cm', .1, /^mm$/], ['cm', 2.54, /^(?:in|inches|inch|")$/], ['cm', 30.48, /^(?:ft|feet)$/],
  ['kg', 1, /^kg$/], ['kg', .001, /^g$/], ['kg', .45359237, /^lbs?$/], ['L', 1, /^(?:l|litres?|liters?)$/], ['L', .001, /^ml$/],
  ['months', 12, /^(?:yrs?|years?|jahre?|ans?|años?)$/], ['months', 1, /^(?:months?|mos?|monate?|mois|meses)$/],
  ['days', 7, /^(?:weeks?|wochen|semaines?|semanas?)$/], ['days', 1, /^(?:days?|tage?|jours?|días?)$/],
  ['hours', 1, /^(?:h|hours?|hrs?|stunden|horas?)$/], ['hours', 1 / 60, /^(?:min|minutes?|minutos?)$/],
  ['GB', 1, /^gb$/], ['GB', 1000, /^tb$/], ['GB', .001, /^mb$/],
];
function quantity(label, cell) {
  if (!cell) return null;
  const s = cell.value.trim(), values = amounts(s);
  if (values.length === 1 && !approximate.test(s)) {
    const q = values[0];
    // A bare amount quoted from a monthly offer keeps its period.
    // The source also tells whose dollar it is: "$15" out of "US $15".
    const context = q.n === null ? [] : amounts(cell.quote).filter((x) => x.n === q.n && (x.unit === q.unit || x.value.includes(q.value) || /^[$¥]$/.test(q.unit)));
    if (!context.length || new Set(context.map((x) => x.rate + x.unit)).size > 1 || context.some((x) => x.rate === null || x.about || x.other)) return null;
    q.unit = context[0].unit;
    if (!q.rate) q.rate = context[0].rate;
    if (q.rate !== context[0].rate || /(?:\/|per )\s*(?:day|night|hour|person|item|unit|seat|user|member)\b/i.test(cell.quote)) return null;
    if (label === 'Monthly fee' && q.rate !== 12) return null;
    return { unit: q.unit, n: q.n, rate: q.rate, value: q.value, text: money(q), cash: true };
  }
  if (values.length || approximate.test(s)) return null;
  const m = /^(\d{1,3}(?: \d{3})+(?:[.,]\d+)?|\d+(?:[.,'’]\d+)*)\s*(.*?)\.?$/i.exec(s);
  if (!m) return null;
  const rest = m[2].toLowerCase(), counted = label === 'Rating count';
  let n = numberOf(m[1], { dotted: counted, comma: counted || !rest || SMALL.test(rest) });
  if (n === null) return null;
  if (label === 'Rating') {
    const r = /^(?:\/|out of |von |sur |de )\s*(5|10|100)(?: stars?)?$/.exec(rest);
    if (r && n <= +r[1]) return { n: n * 5 / +r[1], unit: '/5', text: fmt(n * 5 / +r[1]) + '/5' };
  }
  if (label === 'Rating count' && Number.isInteger(n) && /^(?:ratings?|reviews?|votes?|avis|bewertungen|reseñas)?$/.test(rest)) return { n, unit: 'ratings', text: fmt(n) };
  if (!rest) return { n, unit: '', text: fmt(n) };
  for (const [unit, factor, re] of units) if (re.test(rest)) {
    n = +((n * factor).toFixed(4));
    return { n, unit, text: fmt(n) + ' ' + unit };
  }
  return null;
}
function currencies(table) {
  return [...new Set(table.columns.flatMap((c) => Object.values(c.cells).filter((cell) => cell?.q?.cash).map((cell) => cell.q.unit)))];
}
// Rates belong to this comparison only. A bare dollar sign stays separate from USD, CAD and AUD.
function exchange(table, input) {
  if (input === null) return null;
  const units = currencies(table), { unit, rates } = input || {};
  if (units.length < 2 || !units.includes(unit) || !rates || typeof rates !== 'object' || Array.isArray(rates) ||
      Object.keys(rates).length !== units.length - 1) throw Error('Choose a currency and fill in every other rate.');
  for (const from of units) {
    if (from === unit) continue;
    if (!Object.hasOwn(rates, from) || !Number.isFinite(rates[from]) || rates[from] <= 0) throw Error('Enter a positive rate for ' + from + '.');
  }
  const fx = { unit, rates: { ...rates } };
  for (const col of table.columns) for (const cell of Object.values(col.cells)) {
    if (cell?.q?.cash) convert(cell, fx);
  }
  return fx;
}
// Work from hundredths of a cent, since "$0.125" is a price too, and correct floating-point noise at a half-cent boundary.
const PARTS = 10000;
const roundCents = (n) => Math.round(n + Math.min(1e-7, Number.EPSILON * n));
function convert(cell, fx) {
  const q = cell?.q;
  if (!fx || !q?.cash || q.unit === fx.unit) return cell;
  const factor = fx.rates[q.unit], cents = roundCents(Math.round(q.n * PARTS) * factor / 100);
  if (!Number.isSafeInteger(cents) || (q.n > 0 && !cents)) throw Error('That rate gives an amount outside the display range.');
  const converted = { ...q, unit: fx.unit, n: cents / 100 };
  converted.text = money(converted);
  return { ...cell, q: converted, original: q.text, originalUnit: q.unit, factor };
}
function total(cells, months, fx) {
  const price = cells.Price, extra = [cells.Shipping, cells['Monthly fee'], cells['Setup fee']].filter(Boolean);
  if (!price?.q?.cash) return null;
  const charges = [price, ...extra].filter((c) => c.q?.cash);
  if (new Set(charges.map((c) => c.q.unit + ':' + c.q.n + ':' + c.quote)).size !== charges.length) return null;
  // Count every payment of an explicit minimum commitment. An optional
  // term, early exit fee or unclear renewal needs human review.
  let billed = months;
  const term = cells.Contract;
  if (term && charges.some((c) => c.q.rate)) {
    const definite = /\b(?:minimum|commitment|fixed.term|bindung|mindestlaufzeit|permanencia|plazo mínimo|engagement|durée minimale)\b/iu.test(term.quote);
    const ambiguous = /\b(?:cancel|optional|up to|early termination|without|no minimum|sans engagement|sin permanencia|keine mindestlaufzeit)\b/iu.test(term.quote);
    if (definite && !ambiguous) {
      const duration = term.q?.unit === 'months' ? term.q : quantity('Contract', {
        quote: term.quote, value: term.value.match(/\b\d+\s*[- ]?\s*(?:months?|years?|monate?|jahre?|mois|ans?|meses|años?)\b/iu)?.[0].replace(/-/, ' ') || '',
      });
      if (duration?.unit !== 'months' || !Number.isSafeInteger(duration.n) || duration.n <= 0) return null;
      billed = Math.max(months, duration.n);
    } else if (/early termination|exit fee|cancellation fee/i.test(term.quote)) return null;
  }
  const parts = [], unit = fx?.unit || price.q.unit;
  let cents = 0;
  for (const cell of [price, ...extra]) {
    if (!cell.q && !cell.terms && free.test(cell.value) && !/\d/.test(cell.value)) continue;
    if (!cell.q?.cash || (!fx && cell.q.unit !== unit) || approximate.test(cell.quote)) return null;
    const factor = cell.q.unit === unit ? 1 : fx.rates[cell.q.unit];
    const times = cell.q.rate ? Math.ceil(billed * cell.q.rate / 12) : 1;
    cents += Math.round(cell.q.n * PARTS) * times * factor;
    parts.push(cell.q.text + (times === 1 ? '' : ' × ' + times) + (cell.q.unit === unit ? '' : ' × ' + factor));
  }
  // Avoid multiplying rounding errors across the chosen duration.
  cents = roundCents(cents / (PARTS / 100));
  if (!Number.isSafeInteger(cents)) return null;
  const q = { n: cents / 100, unit, cash: true, rate: 0 };
  q.text = money(q);
  const changed = charges.some((cell) => cell.q.unit !== unit);
  return { q, value: q.text, quote: parts.join(' + ') + (billed > months ? ' · Minimum term ' + billed + ' months' : ''), by: changed ? 'Your rates' : 'Calculation',
    original: changed ? total(cells, months)?.value : undefined };
}
module.exports = { quantity, amounts, total, money, approximate, exchange, convert, currencies };
