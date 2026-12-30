// Amounts of money as shops all over the world write them. What can be read in two ways is marked and never guessed:
// a blank cell is a question, a wrong price is a wrong choice.
'use strict';
// ---------------------------------------------------------------- the currency
const CODES = 'USD|EUR|GBP|CAD|AUD|NZD|CHF|JPY|CNY|INR|SGD|HKD|TWD|KRW|BRL|MXN|ARS|CLP|SEK|NOK|DKK|PLN|CZK|HUF|RON|BGN|ILS|ZAR|THB|PHP|IDR|MYR|VND|AED|SAR|QAR|KWD|BHD|OMR|JOD|TND|UAH|RUB|PKR|LKR|EGP|NGN|KES|COP(?=\\s?[$\\d]{4})';
const SIGNS = {
  'US$': 'USD', 'U.S.$': 'USD', 'CA$': 'CAD', 'C$': 'CAD', 'CDN$': 'CAD', 'CAN$': 'CAD', 'AU$': 'AUD', 'A$': 'AUD', 'NZ$': 'NZD', 'HK$': 'HKD', 'S$': 'SGD', 'SG$': 'SGD', 'R$': 'BRL', 'MX$': 'MXN', 'MEX$': 'MXN', 'NT$': 'TWD', 'AR$': 'ARS',
  'CN¥': 'CNY', 'JP¥': 'JPY', '円': 'JPY', '元': 'CNY', RMB: 'CNY', '€': 'EUR', '£': 'GBP', '₹': 'INR', '₩': 'KRW', '원': 'KRW', '₫': 'VND', '฿': 'THB', '₱': 'PHP', '₪': 'ILS', '₺': 'TRY', TL: 'TRY', '₽': 'RUB', 'РУБ': 'RUB', '₴': 'UAH', '₦': 'NGN',
  'ZŁ': 'PLN', 'KČ': 'CZK', FT: 'HUF', SFR: 'CHF', 'FR.': 'CHF', RP: 'IDR', RM: 'MYR',
};
// Without a word these stand for several countries, and stay apart from each of them: "$", "kr", "Rs".
const BARE = new Set(['$', 'KR', 'RS']);
const sign = "(?:(?<![\\p{L}\\d$])(?:U\\.S\\.|[A-Z]{1,3}))?[$¥￥£]|[€₹₩원₫฿₱₪₺₽₴₦円元]|(?<!\\p{L})(?:zł|Kč|Ft|kr|Kr|KR|руб|TL|RMB|Rs|SFr|Fr\\.(?=\\s?\\d)|Rp|RM)(?!\\p{L})\\.?";
const code = '(?<!\\p{L})(?:' + CODES + '|usd|eur|gbp|cad|aud|chf|Euros?|euros?)(?!\\p{L})\\$?';
const money = '(?:' + code + '|' + sign + ')';
// ---------------------------------------------------------------- the number
// In "$10 200 mm" the next measurement is not a thousands group. A space in "1 200 €" still is.
const MEASURE = '(?!\\s*(?:mm|cm|m²?|kg|g|ml|lb|gb|tb|GB|TB|days?|hours?|reviews?|ratings?)(?!\\w))';
const digits = "(?:\\d{1,3}(?: \\d{3}(?!\\d))+(?:[.,]\\d{1,2}(?!\\d))?" + MEASURE + "|\\d+(?:[.,'’]\\d+)*)";
const BIG = { k: 1e3, thousand: 1e3, tsd: 1e3, mil: 0, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, m: 1e6, mn: 1e6, mio: 1e6, million: 1e6, millions: 1e6, millionen: 1e6, bn: 1e9, billion: 1e9 };
const big = '(?:\\s?(k|K|M|mn|Mio|thousand|Tsd|mil|lakhs?|lacs?|Lakhs?|crores?|Crores?|Cr|cr|millions?|Millionen|bn|billion)(?![\\p{L}\\d]))?';
const pattern = new RegExp('(' + money + ')\\s*(' + digits + ')' + big + '|(?<![\\d.,])(' + digits + ')(?:[.,][-–—]+)?' + big + '\\s*(' + money + ')', 'gu');
const NO_CENTS = new Set(['JPY', 'KRW', 'CLP', 'VND', 'IDR', '¥']);
// Where a dot stands between the thousands, as in "1.299 €". A shop that writes "$1.299" may be in Chile or at a pump.
const DOTTED = new Set([...NO_CENTS, 'EUR', 'BRL', 'CHF', 'DKK', 'NOK', 'SEK', 'KR', 'PLN', 'CZK', 'HUF', 'RON', 'TRY', 'ARS', 'COP', 'RUB', 'UAH', 'TWD']);
const MILLS = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'TND']); // three places behind the point
/**
 * @param by { dotted, mills } what a single dot or comma before three digits means; without a word it is unclear
 * @returns the number, or null when it can be read in two ways or in none
 */
function numberOf(text, { dotted = false, mills = false, comma = true } = {}) {
  let s = text;
  if (/[ '’]/.test(s)) {
    const [whole, rest = ''] = s.split(/(?=[.,]\d{1,2}$)/);
    if (!/^\d{1,3}(?:[ '’]\d{3})+$/.test(whole)) return null;
    s = whole.replace(/[ '’]/g, '') + rest;
  }
  const marks = [...new Set(s.replace(/\d/g, ''))];
  if (!marks.length) return Number(s);
  const last = s.search(/[.,]\d*$/), before = s.slice(0, last), after = s.slice(last + 1);
  const grouped = (t, mark) => {
    const g = t.split(mark);
    return g[0].length > 0 && g[0] !== '0' && g.at(-1).length === 3 && (g[0].length <= 3 && g.slice(1).every((x) => x.length === 3) ||
      mark === ',' && g.length > 2 && g[0].length <= 2 && g.slice(1, -1).every((x) => x.length === 2)); // 1,25,000 in India
  };
  if (marks.length === 2) return s[last] !== before.replace(/\d/g, '')[0] && grouped(before, before.replace(/\d/g, '')[0]) && new Set(before.replace(/\d/g, '')).size === 1 ? Number(before.replace(/[.,]/g, '') + '.' + after) : null;
  const [mark] = marks;
  if (s.split(mark).length > 2) return grouped(s, mark) ? Number(s.replaceAll(mark, '')) : null;
  if (after.length !== 3) return after.length < 3 || mark === '.' ? Number(before + '.' + after) : null;
  if (/^0+$/.test(before) || before.length > 3) return Number(before + '.' + after);
  if (mark === '.' && mills) return Number(s);
  if (mark === '.' ? dotted : comma) return Number(before + after);
  return null;
}
// ------------------------------------------------- how often it is to be paid
const WEEK = /^(?:weekly|weeks?|wk|semana|semanal|wochen?|wöchentlich|semaine|hebdomadaire|settimana|settimanale|vecka|uge|uke|pw|週)$/i;
const MONTH = /^(?:mo|mos|mth|mths|months?|monthly|mensual(?:es)?|mes|meses|mois|mensuel(?:le)?s?|monate?|monatlich|mese|mensile|mês|mensal|maand|maandelijks|månad|måned|mies|miesiąc|miesięcznie|месяц|мес|pcm|ay|月|月額)$/i;
const YEAR = /^(?:jährlich|jahre?|yr|yrs|years?|yearly|annual|annually|annum|anual|año|an|année|annuel(?:le)?|anno|annuale|ano|jaar|jaarlijks|år|rok|rocznie|год|pa|年|年額)$/i;
const QUARTER = /^(?:quarter|quarterly|qtr|quartal|vierteljährlich|trimestre|trimestral|trimestriel(?:le)?|trimestrale|kwartaal|kvartal)$/i;
const ODD = /^(?:fortnight|fortnightly|biweekly|bi|semi|half|halbjahr|halbjährlich|semester|semestre|semestral|semestriel(?:le)?|bimonthly|decade|season|term)$/i;
const THING = /^(?:nightly|daily|hourly|täglich|stündlich|each|apiece|pp|ppn|pppn|ea)$/i;
const every = (word) => (WEEK.test(word) ? 52 : MONTH.test(word) ? 12 : YEAR.test(word) ? 1 : QUARTER.test(word) ? 4 : 0);
/** @returns payments in a year, 0 for one payment, or null for something that has no such number ("a night", "every 3 months") */
function rateAfter(after) {
  const s = after.replace(/^\s*[)*]?\s*/, '').replace(/^p\/m\b/i, '/month').replace(/^p\/w\b/i, '/week').replace(/^p\.\s?a\.(?!\p{L})/iu, '/year').replace(/^p\.\s?m\.(?!\p{L})/iu, '/month').replace(/^p\.\s?p\./i, 'pp');
  const m = /^(?:(\/|(?:per|par|pro|al|alla|à|por|cada|each|every|a|an|im|je|al|jede[nrs]?|alle|tous les|toutes les|for|für|für)(?!\p{L}))\s*)?(\d+|one|two|three|four|six|twelve|calendar|cada|other|every)?\s*[- ]?\s*([\p{L}²]+)?/iu.exec(s);
  const [, link = '', count = '', word = ''] = m || [];
  const hard = /^(?:\/|per|par|pro|por|cada|every|jede[nrs]?|alle|tous les|toutes les)$/i.test(link);
  if (/^calendar$/i.test(count)) return every(word) || null;
  if (count && (every(word) || ODD.test(word)) && (link || /^-/.test(s))) return /^(?:1|one)$/i.test(count) ? every(word) || null : null;
  if (count && hard) return null;
  if (/^each$/i.test(link) && !word || THING.test(word)) return null;
  if (!word) return hard ? null : 0;
  if (/^an$/i.test(word) && !link) return 0; // "10 an" is no year, "10 €/an" is
  if (every(word)) return /^(?:for|für)$/i.test(link) ? null : every(word);
  if (ODD.test(word)) return null;
  if (hard) return null; // per person, per kg, or something nobody has thought of
  return /^(?:a|an|al|alla|à|je|each)$/i.test(link) && /^(?:day|night|nights?|hour|hr|week(?:end)?|person|head|piece|pop|go|time|seat|user|member|ticket|class|lesson|session|room|bed|notte|noche|nuit|nacht|tag|stück|stunde|persona|personne|día|jour|giorno)$/i.test(word) ? null : 0;
}
const LEAD = /(?:^|[^\p{L}])(monthly|annual(?:ly)?|weekly|yearly|quarterly|nightly|daily|hourly|monatlich(?:e[rns]?)?|jährlich(?:e[rns]?)?|mensual|mensuel|月額|年額)\s*(?:(?:service|membership|maintenance|subscription|platform|access|admin|processing)\s+)?(?:fee|charge|price|cost|rent|rate|subscription|gebühr|miete|preis)?\s*(?:of|is|:|von)?\s*$/iu;
function rateBefore(before) {
  const word = LEAD.exec(before)?.[1].replace(/(lich)e[rns]?$/i, '$1');
  return !word ? 0 : /^(?:nightly|daily|hourly)$/i.test(word) ? null : every(word);
}
// ------------------------------------------------------ what it is the price of
// Only the start of a range, or true for a while.
const ABOUT = /(?:^|[^\p{L}])(?:from|start(?:s|ing)?(?: at| from)?|as low as|up to|under|around|about|approx\.?|circa|ca\.?|ab|bis zu|desde|hasta|à partir de|dès|jusqu['’]à|a partir de|a partire da|da|vanaf|från|fra|od|от|at least|first \S+(?: \S+)?|then|danach|zwischen|between)\s*(?:only |just |nur |solo |seulement |nu )?[:(]?\s*$/iu;
// Not what one pays: the price of before, a discount, or how much one has to spend for something.
const OTHER = /(?:^|[^\p{L}])(?:was|were|rrp|msrp|srp|list(?: price)?|regular(?:ly)?(?: price)?|reg\.?|original(?:ly)?(?: price)?|old price|previous(?:ly)?(?: price)?|compare at|instead of|statt|anstatt|uvp|bisher|früher|vorher|antes|avant|au lieu de|prima|invece di|save|saving|savings of|you save|sparen sie|du sparst|ahorras?|économisez|risparmi|discount(?: of)?|coupon|voucher(?: for)?|rabatt(?: von)?|cash ?back(?: of)?|credit of|orders? (?:over|above|of|from)|over|above|spend|bestellwert(?: von)?|mindestbestellwert|minimum order(?: of| value)?|worth|valued at|value of)\s*:?\s*$/iu;
const OTHER_AFTER = /^\s*(?:\)\s*)?(?:off|discount|rabatt|ersparnis|savings?|cash ?back|gift cards?|vouchers?|coupons?|de descuento|de réduction|de remise|di sconto|günstiger|less|cheaper|minimum order|mindestbestellwert|trade-?in|or more|and up|und mehr|\+(?!\s*\p{L}))(?!\p{L})/iu;
const RANGE = new RegExp('^\\s*(?:[-–—]|to|bis|or|oder|à|a|hasta)\\s*' + money + '?\\s*\\d', 'iu');
const RANGE_BEFORE = new RegExp('\\d\\s*' + money + '?\\s*(?:[-–—]|to|bis|hasta)\\s*$', 'u');

function unitOf(token, text, after, before) {
  const raw = token.replace(/\s/g, '').toUpperCase(), plain = raw.replace(/(?<!^|[A-Z]{0,3})\.$/, '');
  if (/^EUROS?$/.test(raw)) return 'EUR';
  if (raw === '¥' || raw === '￥') {
    // Japan and China share the sign. The words around it tell, or nobody does.
    if (/\b(?:RMB|CNY)\b|人民币|元/.test(text)) return 'CNY';
    return /\p{Script=Han}/u.test(text) && !/[\p{Script=Hiragana}\p{Script=Katakana}円税]|月額|年額|送料/u.test(text) ? '¥' : 'JPY';
  }
  if (raw === '$') {
    const named = new RegExp('^\\s*\\(?(' + CODES + ')(?![\\p{L}]|\\s*\\d)', 'u').exec(after)?.[1] || /(?:^|[^\p{L}])(US|CA|AU|NZ|HK|SG|MX|CAN)\s$/u.exec(before)?.[1];
    return named ? SIGNS[named + '$'] || named : '$';
  }
  const known = SIGNS[raw] || SIGNS[raw.replace(/\.$/, '')] || (new RegExp('^(?:' + CODES + ')\\$?$').test(raw) ? raw.replace('$', '') : '');
  return known || (BARE.has(raw.replace(/\.$/, '')) ? raw.replace(/\.$/, '').replace(/^KR$/, 'kr').replace(/^RS$/, 'Rs') : plain);
}
/**
 * Every amount in a text: { unit, n, rate, value, index, about, other }. `n` is null when the number is unclear, `rate`
 * is null when it is the price of a night, a person or a kilogram.
 */
function amounts(s) {
  return [...s.matchAll(pattern)].map((m) => {
    const before = s.slice(0, m.index), after = s.slice(m.index + m[0].length);
    const unit = unitOf(m[1] || m[6], s, after, before), shown = m[2] || m[4], power = m[3] || m[5];
    const litre = /^\s*(?:\/|per|pro|par|je|por)\s*(?:l|litre|liter|gal\w*|kwh|kg|min\w*|g|ml|unit|page|word)(?!\p{L})/iu.test(after);
    const key = unit.toUpperCase();
    let n = numberOf(shown, { dotted: DOTTED.has(key) && !litre, mills: MILLS.has(key), comma: !litre });
    if (power) n = n === null || !BIG[power.toLowerCase()] ? null : +(n * BIG[power.toLowerCase()]).toFixed(4);
    // Something is stuck to it that nobody has read: "$45x", "$1.299.5".
    if (!power && m[2] && /^(?:[\d\p{L}]|[.,'’]\d)/u.test(after) && !/^(?:p|m|a|\p{Script=Han})/iu.test(after)) n = null;
    const tail = after.replace(new RegExp('^\\s*\\(?(?:' + CODES + ')\\)?(?![\\p{L}\\d])', 'u'), '').replace(/^[.,][-–—]+/, '');
    const next = rateAfter(tail), rate = next === null ? null : next || rateBefore(before);
    return { unit, n, rate, value: m[0], index: m.index,
      about: ABOUT.test(before) || RANGE.test(tail) || RANGE_BEFORE.test(before),
      other: OTHER.test(before) || OTHER_AFTER.test(tail) || /(?:^|[\s(])[-−–]$/.test(before) && !/\d\s*[-−–]$/.test(before) };
  });
}
module.exports = { amounts, numberOf, NO_CENTS };
