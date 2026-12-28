'use strict';
// A date, an address, a phone number, an amount, a colour or a link in a line of text, and which of them the pointer is on.
// Only what stands there beyond doubt: a wrong guess would put six wrong things around the pointer.
const { isCard, isIban } = require('../memory/secrets');

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DAY = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,? (?:the )?)?';
const NTH = '(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th|\\.)?';
const CLOCK = '(?:,? (?:at |@ ?|from )?(?:\\d{1,2}:\\d{2}(?: ?[ap]\\.?m\\b\\.?)?|\\d{1,2} ?[ap]\\.?m\\b\\.?))?';
const DATES = [
  new RegExp(`\\b${DAY}${NTH} (?:of )?${MONTH}(?:,? (?:19|20)\\d{2})?\\b${CLOCK}`, 'giu'),
  new RegExp(`\\b${DAY}${MONTH} ${NTH}(?:,? (?:19|20)\\d{2})?(?![\\d:])${CLOCK}`, 'giu'),
  new RegExp(`(?<![\\d./-])(?:19|20)\\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])(?![\\d-])(?:[T ]\\d{2}:\\d{2})?`, 'g'),
  new RegExp(`(?<![\\d./-])${DAY}(?:0?[1-9]|[12]\\d|3[01])([./-])(?:0?[1-9]|[12]\\d|3[01])\\1(?:(?:19|20)\\d{2}|\\d{2})(?![\\d./-]*\\d)${CLOCK}`, 'giu'),
];

const SIGN = '[$€£¥₹]|(?:US|CA|AU|NZ|HK)\\$', CODE = '(?:USD|EUR|GBP|CHF|JPY|CAD|AUD|INR|SEK|NOK|DKK|PLN|CZK|zł|kr\\.?|euros?|dollars?|pounds?)';
const FIGURE = '\\d{1,3}(?:[.,\'’   ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
const AMOUNT = new RegExp(`(?<![\\p{L}\\p{N}.,])-?(?:(?:${SIGN}) ?(?:${FIGURE})(?: ?(?:k|m|bn|million|billion)\\b)?|(?:USD|EUR|GBP|CHF|JPY|CAD|AUD|INR) (?:${FIGURE})|(?:${FIGURE}) ?(?:[€£¥]|${CODE}(?![\\p{L}])))(?![\\p{N}%])`, 'giu');

const PHONE = /(?<![\p{L}\p{N}.,/#-])(?:\+\d{1,3}[ .-]?(?:\(0?\d{1,4}\)[ .-]?)?|\(\+?\d{1,5}\)[ .-]?|0\d|\d{3}[ .-])[\d ()./-]{4,17}\d(?![\p{L}\p{N}]|[.,/-]\d)/gu;
const CALLED = /\b(?:tel(?:efon|ephone)?|phone|mobile?|mobil|cell|call|text|handy|hotline|fax|whatsapp|t|m|p)\b\.?\s*(?:no\.?|number|us(?: at| on)?|me(?: at| on)?|at|on)?\s*[:.]?\s*$/iu;

const LINK = /(?:https?:\/\/|www\.)[^\s<>"“”]+|(?<![@\p{L}\p{N}./-])(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+(?:com|org|net|io|gov|edu|dev|app|info|co\.uk|de|fr|es|it|nl|ch|at|eu|uk|ca|au)(?:\/[^\s<>"“”]*)?(?![\p{L}\p{N}@])/giu;
const MAIL = /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

const HEX = /(?<![\p{L}\p{N}&#/])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})(?![\p{L}\p{N}])/giu;
const FUNCTION = /\b(?:rgb|hsl)a?\(\s*\d{1,3}(?:\.\d+)?(?:deg)?\s*[, ]\s*\d{1,3}(?:\.\d+)?%?\s*[, ]\s*\d{1,3}(?:\.\d+)?%?(?:\s*[,/]\s*[\d.]+%?)?\s*\)/gi;

const WAY = `(?:${'street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|court|ct|place|pl|square|sq|terrace|way|parkway|pkwy|highway|hwy|circle|crescent|close|gardens|row|mews|quay|walk'.replace(/[a-z]+/g, (w) => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}|${w.toUpperCase()}`)})`;
const TOWN = '(?:,? (?:\\p{Lu}[\\p{L}.\'’-]+ ?){1,3}(?:,? [A-Z]{2}(?: \\d{5}(?:-\\d{4})?)?| ?,? ?[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}| \\d{4,5})?)?';
const ADDRESSES = [
  new RegExp(`(?<![\\p{L}\\p{N}#])\\d{1,5}[A-Za-z]?(?:-\\d{1,4})?,? (?:[NSEW]\\.? )?(?:\\p{Lu}[\\p{L}'’.-]*|\\d{1,3}(?:st|nd|rd|th))(?: \\p{Lu}[\\p{L}'’.-]*){0,3} ${WAY}\\b\\.?(?:,? (?:apt|suite|ste|unit|flat|floor|fl)\\.? ?#?[\\dA-Za-z]+)?${TOWN}`, 'gu'),
  // Musterstraße 12, 12345 Ort and its relatives
  /(?<![\p{L}])(?:\p{Lu}[\p{L}.-]+ ){0,2}\p{Lu}?[\p{L}.-]*(?:stra(?:ß|ss)e|str\.|weg|platz|allee|gasse|ring|damm|ufer)\s?\d{1,4} ?[a-z]?(?![\p{L}\d])(?:,? (?:[A-Z]{1,2}-)?\d{4,5} \p{Lu}[\p{L}.-]+(?: \p{Lu}?[\p{L}.-]+){0,2})?/gu,
  /(?<![\p{L}\p{N}])\d{1,4}(?: ?(?:bis|ter))?,? (?:rue|avenue|boulevard|place|quai|chemin|allée|impasse) (?:(?:de|du|des|la|le|les|l'|d'|l’|d’) ?)*\p{Lu}[\p{L}'’-]*(?: \p{Lu}?[\p{L}'’-]+){0,3}(?:,? \d{5} \p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+){0,2})?/gu,
  /(?<![\p{L}])(?:calle|c\/|avenida|avda\.|plaza|via|viale|piazza|corso) (?:(?:de|del|della|di|la|las|los) )*\p{Lu}[\p{L}'’-]+(?: \p{L}[\p{L}'’-]+){0,3},? \d{1,4}(?:,? \d{5} \p{Lu}[\p{L}'’-]+)?/giu,
];

/** The names of colours that are said for a swatch: “Dark blue, Accent 1”, “Orange”. */
const NAMED = {
  black: '#000000', white: '#FFFFFF', gray: '#808080', grey: '#808080', silver: '#C0C0C0', red: '#FF0000', maroon: '#800000', orange: '#FFA500', gold: '#FFD700', yellow: '#FFFF00', olive: '#808000', lime: '#00FF00', green: '#008000',
  teal: '#008080', cyan: '#00FFFF', turquoise: '#40E0D0', blue: '#0000FF', navy: '#000080', indigo: '#4B0082', purple: '#800080', violet: '#EE82EE', magenta: '#FF00FF', pink: '#FFC0CB', brown: '#A52A2A', beige: '#F5F5DC',
};

const NUMBERS = /\b(?:[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?|\d(?:[ -]?\d){12,18})\b/g;
const digits = (s) => s.replace(/\D/g, '');
const all = (re, text) => [...text.matchAll(re)].map((m) => ({ at: m.index, value: m[0] }));
const trimmed = (hits, end = /[\s.,;:!?)\]]+$/) => hits.map((h) => ({ ...h, value: h.value.replace(end, '') }));
const leadless = (hits) => hits.map((h) => { const n = /^\s*/.exec(h.value)[0].length; return { at: h.at + n, value: h.value.slice(n) }; });

function phones(text) {
  return leadless(trimmed(all(PHONE, text), /[\s(./-]+$/)).filter(({ at, value }) => {
    const n = digits(value).length, before = text.slice(0, at).split('\n').at(-1);
    if (n < 7 || n > 15 || isCard(value) || /^\d{1,4}([./-])\d{1,2}\1\d{1,4}$/.test(value) || /\b(?:iban|vat|ust|no|nr|order|invoice|ref|isbn|account|konto)\b\W*$/i.test(before)) return false;
    return CALLED.test(before) || /^[+(]/.test(value) || (/[ ()./-]/.test(value) && /^(?:0\d[\d ()/-]*[ /-]|\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}$)/.test(value));
  });
}

/** Everything of it in a text: [{ kind, at, value }], the surest first where two lie over each other. */
function values(text) {
  // An account or card number is none of these, and has pieces that look like one.
  const t = String(text || '').replace(NUMBERS, (n) => (isIban(n) || isCard(n) ? '\u0000'.repeat(n.length) : n)), out = [];
  const add = (kind, hits) => {
    for (const h of hits) if (h.value && !out.some((o) => h.at < o.at + o.value.length && o.at < h.at + h.value.length)) out.push({ kind, ...h });
  };
  add('link', trimmed([...all(MAIL, t), ...all(LINK, t)]));
  add('colour', [...all(HEX, t).filter(({ value }) => value.length !== 4 || /[a-f]/i.test(value)), ...all(FUNCTION, t)]);
  // A house number and a street may hold what looks like a date (“1 May Street”), and a number of a phone what looks like an amount.
  add('address', trimmed(ADDRESSES.flatMap((re) => all(re, t)), /[\s,;:]+$/));
  add('date', DATES.flatMap((re) => trimmed(all(re, t), /[\s,;:]+$/)).filter(({ value }) => dateOf(value)));
  add('amount', trimmed(all(AMOUNT, t), /\s+$/));
  add('phone', phones(t));
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The one that the pointer is on.
 * @param offset the letter of the line that the pointer is at, or null when only the whole is known: then it has to be
 *   nearly all that stands there, or what the one line is about, such as “Phone: 555 0100”
 * @returns { kind, value } or null
 */
function valueAt(text, offset = null) {
  const found = values(text);
  if (offset != null) {
    const hit = found.find((v) => offset >= v.at - 1 && offset <= v.at + v.value.length);
    return hit ? { kind: hit.kind, value: hit.value } : null;
  }
  if (found.length !== 1) return null;
  const [one] = found, rest = (text.slice(0, one.at) + text.slice(one.at + one.value.length)).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return rest.length <= Math.max(14, one.value.length * 0.7) && rest.split(' ').filter(Boolean).length <= 2 ? { kind: one.kind, value: one.value } : null;
}

/** Which comes first where a date is only figures. In the US and a few others it is the month. */
const MONTH_FIRST = /^(?:US|PH|CA|FM|MH|PW|BZ)$/;
/**
 * @param country two letters, for “03/04/2027”
 * @returns { y, m, d, h, min, unsure }: m from 1, h undefined without a time; `unsure` when only the country decided; or null
 */
function dateOf(text, { country = 'US', now = new Date() } = {}) {
  const t = String(text).toLowerCase();
  let y, m, d, unsure = false, x;
  if ((x = /\b((?:19|20)\d{2})-(\d{2})-(\d{2})/.exec(t))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = /(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})/.exec(t))) {
    const [a, b] = [+x[1], +x[3]];
    y = +x[4] < 100 ? 2000 + +x[4] : +x[4];
    const first = x[2] === '/' ? MONTH_FIRST.test(country) : false;
    unsure = a <= 12 && b <= 12 && a !== b && x[2] === '/';
    [m, d] = a > 12 ? [b, a] : b > 12 ? [a, b] : first ? [a, b] : [b, a];
  } else {
    const name = new RegExp(`\\b(${MONTHS.map((n) => n.slice(0, 3)).join('|')})`).exec(t.replace(/\b(?:mon|sat|sun)(?:day)?\b/g, (w) => ' '.repeat(w.length)));
    if (!name) return null;
    m = MONTHS.findIndex((n) => n.startsWith(name[1])) + 1;
    const year = /\b((?:19|20)\d{2})\b/.exec(t), day = /(?<![\d:])(\d{1,2})(?:st|nd|rd|th|\.)?(?![\d:]| ?[ap]\.?m\b)/.exec(year ? t.replace(year[1], '    ') : t);
    if (!day) return null;
    d = +day[1];
    // Without a year it is the next one that comes.
    y = year ? +year[1] : now.getFullYear() + (new Date(now.getFullYear(), m - 1, d + 1) < now ? 1 : 0);
  }
  const at = new Date(y, m - 1, d);
  if (at.getMonth() !== m - 1 || at.getDate() !== d) return null;
  const c = /(?<!\d)(\d{1,2}):(\d{2})(?: ?([ap])\.?m)?/.exec(t) || /\b(\d{1,2})()(?: ?([ap])\.?m)\b/.exec(t);
  let h, min;
  if (c && +c[1] < 24 && +(c[2] || 0) < 60) {
    h = +c[1] % (c[3] ? 12 : 24) + (c[3] === 'p' ? 12 : 0);
    min = +(c[2] || 0);
  }
  return { y, m, d, h, min, unsure };
}
const upper = (s) => s[0].toUpperCase() + s.slice(1);
/** “March 14, 2027”, and with `time` “at 3:30 pm” behind it. */
const dateSaid = ({ y, m, d, h, min }, { time = true } = {}) => `${upper(MONTHS[m - 1])} ${d}, ${y}${time && h !== undefined ? ` at ${h % 12 || 12}${min ? `:${String(min).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}` : ''}`;

/** The number in an amount, whichever of dot and comma parts the cents. @returns { n, code } with the code of its currency, or null */
function amountOf(text) {
  const t = String(text), raw = /\d[\d.,'’   ]*/.exec(t)?.[0].replace(/[\s'’  .,]+$/, '').replace(/[\s'’  ]/g, '');
  if (!raw) return null;
  const cents = /([.,])(\d{1,2})$/.exec(raw), n = Number(cents ? `${raw.slice(0, cents.index).replace(/[.,]/g, '') || 0}.${cents[2]}` : raw.replace(/[.,]/g, ''));
  const times = /\d ?(?:k)\b/i.test(t) ? 1e3 : /\d ?(?:m|million)\b/i.test(t) ? 1e6 : /\d ?(?:bn|billion)\b/i.test(t) ? 1e9 : 1;
  const code = /€|\beuros?\b/i.test(t) ? 'EUR' : /£|\bpounds?\b/i.test(t) ? 'GBP' : /₹/.test(t) ? 'INR' : /¥/.test(t) ? 'JPY' : /(CA|AU|NZ|HK)\$/.exec(t)?.[1].concat('D') || (/\$|\bdollars?\b/i.test(t) ? 'USD' : /\bzł/i.test(t) ? 'PLN' : /\b(USD|EUR|GBP|CHF|JPY|CAD|AUD|INR|SEK|NOK|DKK|PLN|CZK)\b/.exec(t)?.[1] || '');
  return Number.isFinite(n) ? { n: (/^\s*-/.test(t) ? -1 : 1) * n * times, code } : null;
}

const two = (n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0').toUpperCase();
/** @returns '#RRGGBB' of what is written as a colour, or of the name of a swatch, or '' */
function colourOf(text) {
  const t = String(text).trim();
  let m = /#([\da-f]{3}|[\da-f]{6})(?:[\da-f]{2})?(?![\p{L}\d])/iu.exec(t);
  if (m) return `#${(m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]).toUpperCase()}`;
  if ((m = /rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/i.exec(t))) return `#${two(+m[1])}${two(+m[2])}${two(+m[3])}`;
  if ((m = /hsla?\(\s*([\d.]+)(?:deg)?[, ]+([\d.]+)%?[, ]+([\d.]+)%?/i.exec(t))) {
    const [h, s, l] = [+m[1] / 30, +m[2] / 100, +m[3] / 100], a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min((n + h) % 12 - 3, 9 - (n + h) % 12, 1));
    return `#${two(f(0) * 255)}${two(f(8) * 255)}${two(f(4) * 255)}`;
  }
  // “Orange”, “Orange, Accent 2, Lighter 40%”: how Office and others call the fields of their palettes. A tint has no exact number.
  m = /^(?:(?:dark|light|bright|pale) )?(\p{L}+)(?:, (?:accent|text|background)\b.*)?$/iu.exec(t);
  return m && !/^(?:dark|light|bright|pale) |lighter|darker/i.test(t) ? NAMED[m[1].toLowerCase()] || '' : '';
}
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Two lighter and two darker ones of the same hue, for “shades”. */
function shades(hex) {
  const rgb = rgbOf(hex), mix = (to, k) => `#${rgb.map((c) => two(c + (to - c) * k)).join('')}`;
  return [mix(255, 0.7), mix(255, 0.35), hex, mix(0, 0.3), mix(0, 0.6)];
}

module.exports = { values, valueAt, dateOf, dateSaid, amountOf, colourOf, rgbOf, shades, NAMED };
