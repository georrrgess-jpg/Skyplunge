'use strict';
// How a text sounds best when it is read out: "$1,250.50" as 1,250 dollars and 50 cents, "3/4" as three
// quarters, a file by its name, an address by its site. Code, tables and the end of a long list are for the
// eyes, so they are only mentioned. On the screen everything stays as it was written.

const { later } = require('./later');

const MOST_ITEMS = 4; // of a list; of a longer one he reads fewer and says how many are left
const READ_ITEMS = 3;
const LONGEST = 700;

const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const COINS = { $: ['dollar', 'cent'], '€': ['euro', 'cent'], '£': ['pound', 'penny'], '¥': ['yen'], '₹': ['rupee'] };
const LAND = { US: '', C: 'Canadian ', CA: 'Canadian ', A: 'Australian ', AU: 'Australian ', NZ: 'New Zealand ', HK: 'Hong Kong ' };
const LARGE = { k: 'thousand', m: 'million', mn: 'million', b: 'billion', bn: 'billion', t: 'trillion', tn: 'trillion' };
const PER = { s: 'a second', sec: 'a second', min: 'a minute', h: 'an hour', hr: 'an hour', hour: 'an hour', day: 'a day', night: 'a night', week: 'a week', wk: 'a week', mo: 'a month', month: 'a month', yr: 'a year', year: 'a year', person: 'per person', user: 'per user', kg: 'a kilo', lb: 'a pound' };
const UNITS = { 'km/h': 'kilometers an hour', kmh: 'kilometers an hour', kph: 'kilometers an hour', mph: 'miles an hour', 'm/s': 'meters a second', km: 'kilometers', cm: 'centimeters', mm: 'millimeters', kg: 'kilos', mg: 'milligrams', ml: 'milliliters', lbs: 'pounds', lb: 'pounds', oz: 'ounces', ft: 'feet', TB: 'terabytes', GB: 'gigabytes', MB: 'megabytes', KB: 'kilobytes', kB: 'kilobytes', 'MB/s': 'megabytes a second', Mbps: 'megabits a second', GHz: 'gigahertz', MHz: 'megahertz', Hz: 'hertz', kWh: 'kilowatt hours', kW: 'kilowatts', ms: 'milliseconds', hrs: 'hours', hr: 'hours', mins: 'minutes', min: 'minutes', secs: 'seconds', sec: 'seconds', px: 'pixels', kcal: 'calories' };
const PARTS = { '1/2': 'half', '1/3': 'one third', '2/3': 'two thirds', '1/4': 'one quarter', '3/4': 'three quarters', '1/8': 'one eighth', '3/8': 'three eighths', '5/8': 'five eighths', '7/8': 'seven eighths', '1/6': 'one sixth', '5/6': 'five sixths', '1/16': 'one sixteenth' };
const SIGNS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const PAPER = /\.(?:docx?|xlsx?|pptx?|pdf|txt|png|jpe?g|gif|webp|svg|csv|md|rtf|odt|ods|odp|mp[34]|wav|mov|zip|heic)$/i; // what everybody knows without being told
const FILE = /(?<![\p{L}\p{N}@./\\-])[\p{L}\p{N}][\p{L}\p{N}_()-]*(?:\.[\p{L}\p{N}_()-]+)*\.(?:docx?|xlsx?|pptx?|pdf|txt|png|jpe?g|gif|webp|svg|csv|md|rtf|odt|ods|odp|mp[34]|wav|mov|zip|heic|js|ts|jsx|tsx|py|java|cs|cpp|html|css|json|ya?ml|exe|msi|bat|ps1|sh)(?![\p{L}\p{N}])/giu;

// Words of other languages that English doesn't have, and some that it has all the time.
const OTHERS = /(?<![\p{L}'’])(?:und|der|das|ist|nicht|ich|auf|eine|einen|que|está|los|las|para|una|por|est|les|une|vous|dans|pour|het|een|niet|sono|che|della|não|você|uma|jest|się)(?![\p{L}'’])/giu;
const OURS = /(?<![\p{L}'’])(?:the|is|of|and|to|in|it|your|you|for|on|a|at|are|i|i'm|it's|that|with|this|done|now)(?![\p{L}'’])/giu;
const count = (re, text) => (text.match(re) || []).length;
const english = (text) => !/[\u0370-\u1fff\u3040-\uffdc]/.test(text) && count(OTHERS, text) <= count(OURS, text);

const one = (n, word) => (word === 'yen' ? word : word === 'penny' ? (n === 1 ? 'penny' : 'pence') : `${word}${n === 1 ? '' : 's'}`);
const spaced = (digits) => digits.split('').join(' ');
const hour12 = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

/** What is there to be looked at. Without the marks, and with a word about what is left out. */
function forTheEyes(text) {
  let t = text.replace(/\r/g, '');
  // Of code that is written while he reads, only one end may be there yet.
  t = t.replace(/[ \t]*```[^\n]*\n?[^]*?(?:```|$)/g, (_, at) => (at ? '\nThe code is on your screen.\n' : 'The code is on your screen.\n'));
  let rows = 0;
  t = t.split('\n').flatMap((line) => {
    if (!/^\s*\|.*\|\s*$/.test(line)) {
      const was = rows;
      rows = 0;
      return was > 1 ? ['The table is on your screen.', line] : [line];
    }
    return ++rows === 1 && !/\|.*\|.*\|/.test(line) ? [line.replace(/\|/g, ' ')] : [];
  }).concat(rows > 1 ? ['The table is on your screen.'] : []).join('\n');
  return t.replace(/!?\[([^\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1');
}

/** Lines of a list end where a sentence does, and of a long one he reads the beginning. */
function lists(text) {
  const out = [];
  let items = [];
  const flush = () => {
    if (!items.length) return;
    const left = items.length > MOST_ITEMS ? items.length - READ_ITEMS : 0;
    const read = left ? items.slice(0, READ_ITEMS) : items;
    const short = read.every((s) => s.length < 40 && !/[.!?]$/.test(s));
    out.push(short ? `${read.length > 1 && !left ? `${read.slice(0, -1).join(', ')} and ${read.at(-1)}` : read.join(', ')}${left ? `, and ${left} more on your screen` : ''}.` : `${read.map((s) => (/[.!?:]$/.test(s) ? s : `${s}.`)).join(' ')}${left ? ` The other ${left} are on your screen.` : ''}`);
    items = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim(), m = /^(?:[-*•‣◦–]|\d{1,2}[.)])\s+(.+)$/.exec(line);
    if (m) {
      items.push(m[1].trim());
      continue;
    }
    if (!line) continue;
    flush();
    const bare = line.replace(/^#{1,6}\s+/, '');
    out.push(/[\p{L}\p{N}%)”"]$/u.test(bare) && text.includes('\n') ? `${bare}.` : bare);
  }
  flush();
  return out.join(' ');
}

const letters = (s) => s.replace(/[_-]+/g, ' ').replace(/ {2,}/g, ' ').trim();
/** "Q3_report-final.v2.docx" is Q3 report final v2 */
const nameOf = (file) => (PAPER.test(file) ? letters(file.replace(PAPER, '')).replace(/\.(?=\D)/g, ' ') : letters(file.replace(/\.(?=[^.]+$)/, ' dot ').replace(/\./g, ' ')));
const mailed = (s) => s.replace(/@/g, ' at ').replace(/\./g, ' dot ').replace(/_/g, ' underscore ').replace(/-/g, ' dash ').replace(/\+/g, ' plus ').replace(/ {2,}/g, ' ');

/** Addresses, paths and files: nobody wants to hear the slashes. */
function addresses(text, en) {
  let t = text.replace(/\bhttps?:\/\/(?:www\.)?([^\s/?#)\]>"”]+)[^\s)\]>"”]*/gi, (all, host) => {
    const end = /[.,!?;:]+$/.exec(all)?.[0] || '';
    return (/^[\d.:]+$|^localhost/.test(host.replace(/[.,!?;:]+$/, '')) ? 'the link' : host.replace(/[.,!?;:]+$/, '')) + end;
  });
  t = t.replace(/\bwww\.(?=[a-z0-9-]+\.)/gi, '');
  t = t.replace(/(?:\b[A-Za-z]:|\\)\\[^\s"“”<>|*?\\]*(?:[\\ ](?:[^\s"“”<>|*?\\]+(?= ?[^\s"“”<>|*?\\]*\\)|[^\s"“”<>|*?\\]+))*/g, (path) => {
    const end = /[.,!?;:]+$/.exec(path)?.[0] || '', last = path.slice(0, path.length - end.length).split('\\').filter(Boolean).at(-1);
    return `${/^[A-Za-z]:$/.test(last) ? `drive ${last[0].toUpperCase()}` : last}${end}`;
  });
  if (en) t = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, mailed);
  return t.replace(FILE, nameOf);
}

function money(t) {
  const sign = '(?:\\b(US|CA|AU|NZ|HK|C|A))?([$€£¥₹])', sum = '(\\d[\\d,]*)(?:\\.(\\d{1,2})(?!\\d))?', more = '(?:\\s?(k|mn?|bn?|tn?)(?![\\p{L}\\p{N}])|\\s(thousand|million|billion|trillion)\\b)?';
  const said = (land, coin, whole, part, short, long) => {
    const [name, small] = COINS[coin], n = Number(whole.replace(/,/g, '')), cents = part ? Number(part.padEnd(2, '0')) : 0, large = long || (short && LARGE[short.toLowerCase()]);
    const of = (LAND[land] || '') + name;
    if (large) return `${whole}${cents ? `.${part}` : ''} ${large} ${(LAND[land] || '') + one(2, name)}`;
    if (!small && cents) return `${whole}.${part} ${one(2, of)}`;
    if (!cents) return `${whole} ${name === 'yen' ? of : one(n, of)}`;
    return n ? `${whole} ${one(n, of)} and ${cents} ${one(cents, small)}` : `${cents} ${one(cents, small)}`;
  };
  // "$5-10" and "$5 to $10" are one sum with two ends.
  t = t.replace(new RegExp(`([$€£¥₹])(\\d[\\d,.]*?\\d|\\d)\\s?[-–—]\\s?\\1?(\\d[\\d,.]*\\d|\\d)(?![\\d%])${more}`, 'giu'), (_, coin, a, b, short, long) => `${a} to ${b}${short || long ? ` ${long || LARGE[short.toLowerCase()]}` : ''} ${one(2, COINS[coin][0])}`);
  t = t.replace(new RegExp(sign + sum + more, 'giu'), (_, ...m) => said(...m.slice(0, 6)));
  // "12 €", as others write it
  return t.replace(/(\d[\d,.]*)\s?([€£¥₹])(?!\d)/g, (_, n, coin) => `${n} ${n === '1' ? COINS[coin][0] : one(2, COINS[coin][0])}`);
}

function times(t) {
  return t
    .replace(/(\d:\d{2}(?:\s?[ap]\.?m\b\.?)?)\s?[-–—]\s?(?=\d{1,2}(?::\d{2}|\s?[ap]m))/gi, '$1 to ')
    .replace(/\b(\d{1,2}):00(?!:|\d)\s?([ap])(?:\.m\.|m\b)/gi, (_, h, half) => `${Number(h)} ${half.toUpperCase()}M`)
    .replace(/(?<![\d:])(\d{1,2}):00(?![:\d])/g, (all, h) => (Number(h) === 0 ? 'midnight' : Number(h) <= 12 ? `${Number(h)} o’clock` : Number(h) < 24 ? hour12(Number(h)) : all));
}

const date = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${MONTHS[m - 1]} ${d}${y ? `, ${y}` : ''}` : null);
/** @param dayFirst how dates are written where they live, for one that could be read both ways */
function dates(t, dayFirst) {
  return t
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => date(y, +m, +d) || all)
    .replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/])/g, (all, a, b, y) => ((+a > 12 || dayFirst) && +b <= 12 ? date(y, +b, +a) : date(y, +a, +b)) || all);
}

const PHONE = /(?<![\d\p{L}.,/-])(?:\+\d{1,3}[ -]?)?(?:\(\d{2,4}\)[ -]?|\d{2,4}[ -])\d{3,4}[ -]\d{3,4}(?![\d-])|(?<![\d\p{L}.,/-])\+\d{8,14}(?!\d)/gu;
const phones = (t) => t.replace(PHONE, (n) => `${n.startsWith('+') ? 'plus ' : ''}${(n.match(/\d+/g) || []).map((g) => spaced(g)).join(', ')}`);

const THING = /^ (?:cup|spoon|teaspoon|tablespoon|glass|liter|litre|pint|pound|kilo|mile|inch|hour|day|year|page|bottle|bag|slice|tank|degree|point|share)\b/i; // half a cup
const units = Object.keys(UNITS).sort((a, b) => b.length - a.length).map((u) => u.replace('/', '\\/')).join('|');
function numbers(t) {
  t = t.replace(/[½⅓⅔¼¾⅛⅜⅝⅞]/g, (c, at, all) => `${/\d/.test(all[at - 1] || '') ? ' ' : ''}${SIGNS[c]}`);
  // "On 3/4" is a day, and so is "3/4 at noon".
  t = t.replace(/(?<![\d/.])(?:(\d{1,3}) )?(\d{1,2}\/\d{1,2})(?![\d/]|\.\d)( of (?:a|an|the)\b)?/g, (all, whole, part, of = '', at) => {
    const word = PARTS[part];
    if (/\b(?:on|by|until|since|due|dated)\s$/i.test(t.slice(0, at))) return all;
    if (word && whole) return `${whole} and ${word === 'half' ? 'a half' : word}${of}`;
    if (word) return word + (of || (THING.test(t.slice(at + all.length)) ? (word === 'half' ? ' a' : ' of a') : ''));
    const [a, b] = part.split('/').map(Number);
    return [5, 10].includes(b) && a <= b && !whole ? `${a} out of ${b}${of}` : all;
  });
  return t
    .replace(/(\d+) ?(?:ft|feet|′|') ?(\d{1,2}) ?(?:in\b|″|")/g, '$1 feet $2')
    .replace(/(\d)\s?°\s?[CF]\b/g, '$1 degrees').replace(/(\d)\s?°/g, '$1 degrees')
    .replace(/(?<=^|[\s(])[-−](?=\d)/g, 'minus ')
    .replace(new RegExp(`(\\d)\\s?(${units})(?![\\p{L}\\p{N}/])`, 'gu'), (all, n, unit, at, whole) => `${n} ${n === '1' && !/[\d.,]$/.test(whole.slice(0, at)) ? UNITS[unit].replace(/s(?= |$)/, '').replace(/^foo?t$|^feet$/, 'foot') : UNITS[unit]}`)
    .replace(/(\d)\s?[x×]\s?(?=\d)/gi, '$1 by ')
    .replace(/(\d(?:\.\d+)?)[x×](?![\p{L}\p{N}])/giu, '$1 times')
    .replace(/(?<![\d.,-])(\d{1,4}(?:[.,]\d+)?)\s?[–—-]\s?(\d{1,4}(?:[.,]\d+)?)(?![\d-]|[.,]\d)/g, '$1 to $2')
    .replace(/(?<![\d.,])(\d{8,16})(?!\d|[.,]\d|%)/g, (n) => spaced(n)) // a number that names something, such as an order
    .replace(/(\d)\s*\+\s*(?=\d)/g, '$1 plus ').replace(/(\d)\+(?![\p{L}\p{N}])/gu, '$1 or more').replace(/(\d)\s*÷\s*(?=\d)/g, '$1 divided by ')
    .replace(/\s*=\s*(?=[\p{L}\p{N}$€£(-])/gu, ' is ')
    .replace(/\b([CF])#(?![\p{L}\p{N}])/gu, '$1 sharp').replace(/#(?=\d)/g, 'number ').replace(/\bNo\. (?=\d)/g, 'number ')
    .replace(/[~≈]\s?(?=[\d$€£])/g, 'about ').replace(/≥\s?/g, 'at least ').replace(/≤\s?/g, 'at most ');
}

const words = (t) =>
  t
    .replace(/\be\.g\.,?/gi, 'for example').replace(/\bi\.e\.,?/gi, 'that is').replace(/\betc\.(?=\s*$|\s+\p{Lu})/gu, 'and so on.').replace(/\betc\./gi, 'and so on').replace(/\bvs\.?(?= )/gi, 'versus').replace(/\bapprox\. ?/gi, 'about ').replace(/\bw\/o(?= )/gi, 'without').replace(/\bw\/ ?(?=\w)/gi, 'with ')
    .replace(/\band\/or\b/gi, 'or').replace(/(?<=\p{L}\p{L})\/(?=\p{L}\p{L})/gu, ' or ')
    .replace(/\s*(?:→|->|=>|›|»)\s*/g, ', then ')
    .replace(/\s+&\s+/g, ' and ');

const theirDay = later(() => {
  try {
    return new Intl.DateTimeFormat().formatToParts(new Date(2026, 11, 25)).find((p) => ['day', 'month'].includes(p.type))?.type === 'day';
  } catch {
    return false;
  }
});

/** "17 × 23 = 391": in a sum a dash is a minus, and a cross no measure. */
const summed = (t) => t.replace(/\d[\d.,]*(?:\s*[-−–+×x*÷/]\s*\d[\d.,]*)+(?=\s*=)/g, (sum) => sum.replace(/\s*[-−–]\s*/g, ' minus ').replace(/\s*[×x*]\s*/g, ' times ').replace(/\s*[÷/]\s*/g, ' divided by '));

/** @returns what a voice is to say for this text */
function aloud(text, { dayFirst = theirDay() } = {}) {
  let t = String(text);
  // Short code is part of a sentence. A whole command is not.
  t = forTheEyes(t).replace(/`([^`\n]+)`/g, (_, code) => (code.length > 28 || /[;{}()[\]|<>$=]|--?\w.*\s-/.test(code) ? 'the command on your screen' : code.replace(/(^|\s)--?(?=\w)/g, '$1'))).replace(/<\/?[a-z][a-z0-9]*(?: [^<>]*)?>/gi, ' ');
  t = lists(t);
  const en = english(t);
  t = addresses(t, en);
  if (en) t = words(numbers(phones(dates(times(money(summed(t))), dayFirst))));
  t = t
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u20e3*`#<>]/gu, '').replace(/_+/g, ' ')
    .replace(/[“”"]/g, '')
    .replace(/\s+[–—]\s+/g, ', ')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ').replace(/ (?=[.,!?;:](?:\s|$))/g, '').replace(/([.!?:])(?: ?\.)+(?=\s|$)/g, '$1')
    .trim();
  if (t.length <= LONGEST) return t;
  const cut = t.slice(0, LONGEST), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > LONGEST / 2 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(' '));
}

/** The price of something a while: "$20/month" to "$20 a month". Before anything else is read. */
const perWhile = (t) => t.replace(/(?<=[\d€£$¥₹kmb]\s?)\/\s?(sec|min|hour|hr|h|day|night|week|wk|month|mo|year|yr|person|user|kg|lb|s)\b(?![/.])/gi, (_, w) => ` ${PER[w.toLowerCase()]}`);

module.exports = { aloud: (text, how) => aloud(perWhile(String(text)), how) };
