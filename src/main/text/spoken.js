'use strict';
// How a person would read a text aloud: a heading with a pause after it, a list one by one, a table by its
// columns, a link by whose it is, "e.g." as "for example". What is shown meanwhile stays as it is written.
const { sentences } = require('./demands');
const { tongueOf } = require('./tongue');

const ITEM = /^\s*(?:([-*•◦▪·–])|(\d{1,3})[.)]|([a-z])\))[ \t]+(.*)$/, ROW = /^\s*\|(.*)\|\s*$/, RULE = /^\s*\|?[\s:|-]*-{2,}[\s:|-]*$/, HEAD = /^\s*#{1,6}\s+(.*?)\s*#*$/;
const STOP = /[.!?:;,…]["”’)\]]*$/;

/** "docs.example.org/a/b?c" is "a link to docs.example.org". */
function link(url) {
  const host = url.replace(/^(?:https?:\/\/)?(?:www\.)?/i, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
  return `a link to ${host.replace(/\./g, ' dot ')}`;
}
const mail = (m) => m.replace(/@/g, ' at ').replace(/\./g, ' dot ').replace(/_/g, ' underscore ').replace(/-/g, ' dash ');

// Only for English: in other languages the voice knows better.
const SHORT = [
  [/\be\.\s?g\.,?/gi, 'for example'], [/\bi\.\s?e\.,?/gi, 'that is'], [/\betc\./gi, 'et cetera'], [/\bapprox\./gi, 'approximately'], [/\bvs\.?(?=\s)/gi, 'versus'], [/\bw\/o\b/gi, 'without'], [/\bw\/(?=\s?\w)/gi, 'with '], [/\bb\/c\b/gi, 'because'],
  [/\b(?:incl)\./gi, 'including'], [/\bexcl\./gi, 'excluding'], [/\bdept\./gi, 'department'], [/\bappt\./gi, 'appointment'], [/(\d\s?)mins?\.(?=\s|$)/gi, '$1minutes'], [/(\d\s?)hrs?\.(?=\s|$)/gi, '$1hours'], [/(\d\s?)secs?\.(?=\s|$)/gi, '$1seconds'], [/\bmin\.(?=\s|$)/gi, 'minimum'], [/\bmax\.(?=\s|$)/gi, 'maximum'], [/\bno\.\s?(?=\d)/gi, 'number '], [/\bnos\.\s?(?=\d)/gi, 'numbers '], [/\bp\.\s?(?=\d)/g, 'page '], [/\bpp\.\s?(?=\d)/g, 'pages '], [/\bfig\.\s?(?=\d)/gi, 'figure '], [/\bvol\.\s?(?=\d)/gi, 'volume '], [/\bch\.\s?(?=\d)/gi, 'chapter '], [/\bsec\.\s?(?=\d)/gi, 'section '], [/\bext\.\s?(?=\d)/gi, 'extension '], [/\bQty\b\.?/gi, 'quantity'],
  [/(?<=\p{Lu}\p{Ll}+ )St\.(?=\s+(?:It|The|We|He|She|You|They|There|This|That|And|But|My|Our|Please|I)\b)/gu, 'Street.'], [/(?<=\p{Lu}\p{Ll}+ )St\.(?=,|\s*$|\s+[\p{Ll}\d])/gu, 'Street'], [/(?<=\p{L} )Ave\./gu, 'Avenue'], [/(?<=\p{L} )Rd\./gu, 'Road'], [/(?<=\p{L} )Blvd\./gu, 'Boulevard'],
  [/\bDr\.\s(?=\p{Lu})/gu, 'Doctor '], [/\bProf\.\s/g, 'Professor '], [/\bMt\.\s(?=\p{Lu})/gu, 'Mount '], [/\bSt\.\s(?=\p{Lu})/gu, 'Saint '], [/\bJan\.(?=\s?\d)/g, 'January'], [/\bFeb\.(?=\s?\d)/g, 'February'], [/\bAug\.(?=\s?\d)/g, 'August'], [/\bSept?\.(?=\s?\d)/g, 'September'], [/\bOct\.(?=\s?\d)/g, 'October'], [/\bNov\.(?=\s?\d)/g, 'November'], [/\bDec\.(?=\s?\d)/g, 'December'],
  [/\bASAP\b/g, 'as soon as possible'], [/\bFYI\b/g, 'for your information'], [/\bTBD\b/g, 'to be decided'], [/\bTBC\b/g, 'to be confirmed'], [/\bEOD\b/g, 'end of day'], [/\bCOB\b/g, 'close of business'], [/\bN\/A\b/gi, 'not applicable'], [/\bQ([1-4])\b(?=\s|$|[.,;:])/g, 'quarter $1'], [/\bRe:\s/g, 'Regarding: '],
];
const TIMES = { K: 'thousand', M: 'million', B: 'billion', bn: 'billion', T: 'trillion' };
const MONEY = { $: 'dollars', '€': 'euros', '£': 'pounds', '¥': 'yen' }, ONE = { $: 'dollar', '€': 'euro', '£': 'pound', '¥': 'yen' };
const UNITS = { km: 'kilometres', cm: 'centimetres', mm: 'millimetres', kg: 'kilograms', mg: 'milligrams', ml: 'millilitres', mph: 'miles an hour', 'km/h': 'kilometres an hour', kWh: 'kilowatt hours', GB: 'gigabytes', MB: 'megabytes', TB: 'terabytes', KB: 'kilobytes', GHz: 'gigahertz', hrs: 'hours', hr: 'hours', mins: 'minutes', min: 'minutes', secs: 'seconds', sec: 'seconds', lbs: 'pounds', lb: 'pounds', tsp: 'teaspoons', tbsp: 'tablespoons', g: 'grams', oz: 'ounces', ft: 'feet', sqft: 'square feet', '°C': 'degrees Celsius', '°F': 'degrees Fahrenheit', '°': 'degrees' };
const singular = (word) => (word === 'feet' ? 'foot' : word.replace(/^(\w+?)s( an hour| hours?| Celsius| Fahrenheit)?$/, '$1$2').replace(/ hours$/, ' hour'));
const NTHS = { '1/2': 'a half', '1/3': 'a third', '2/3': 'two thirds', '1/4': 'a quarter', '3/4': 'three quarters', '½': 'a half', '⅓': 'a third', '⅔': 'two thirds', '¼': 'a quarter', '¾': 'three quarters' };
const CODES = { USD: 'dollars', EUR: 'euros', GBP: 'pounds' };
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');

function english(t) {
  for (const [rule, word] of SHORT) t = t.replace(rule, (all, ...m) => {
    const at = m.find((x) => typeof x === 'number'), whole = m.at(typeof m.at(-1) === 'object' ? -2 : -1), said = word.replace('$1', m[0]);
    // The full stop of "etc." may be the one of the sentence too.
    return /\.$/.test(all) && (at + all.length >= whole.trimEnd().length || (/^etc/i.test(all) && /^\s+\p{Lu}/u.test(whole.slice(at + all.length)))) ? `${said}.` : /,$/.test(all) ? `${said},` : said;
  });
  return t
    .replace(/\b(Chapter|Part|Act|Volume|Section|Phase|Book|World War) ([IVX]+)\b/g, (all, what, n) => (ROMAN[n] ? `${what} ${ROMAN[n]}` : all))
    .replace(/(?<=\s)@(?=\s)/g, 'at').replace(/(\d)'(\d{1,2})"/g, '$1 foot $2')
    .replace(/\b(USD|EUR|GBP)\s?(\d+(?:,\d{3})*(?:\.\d+)?)/g, (_, c, n) => `${n} ${CODES[c]}`).replace(/(\d)\s?(USD|EUR|GBP)\b/g, (_, d, c) => `${d} ${CODES[c]}`)
    .replace(/(?<=\d|\d\s?(?:[KMBT]|bn)|dollars|euros|pounds)\s?\/\s?(month|year|week|day|night|person|hour)\b/g, (_, w) => ` ${w === 'hour' ? 'an' : 'a'} ${w}`)
    .replace(/(?<![\d/]|\d )(?:1\/2|½) (cup|tsp|tbsp|teaspoon|tablespoon|hour|inch|mile|pound|litre|liter|pint|day)s?\b/g, (_, w) => `half ${/^[hi]/.test(w) ? 'an' : 'a'} ${singular(UNITS[w] || w)}`)
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => (MONTHS[m - 1] && d < 32 ? `${MONTHS[m - 1]} ${Number(d)}, ${y}` : all))
    .replace(/([$€£¥])\s?(\d[\d,]*(?:\.\d+)?)\s?(K|M|B|bn|T)\b/g, (_, c, n, k) => `${n} ${TIMES[k]} ${MONEY[c]}`)
    .replace(/([$€£¥])\s?(\d[\d,]*)(?:\.(\d{2}))?(?![\d.]*\d)/g, (_, c, n, cents) => `${n} ${n === '1' ? ONE[c] : MONEY[c]}${cents && Number(cents) ? ` and ${Number(cents)} ${c === '£' ? 'pence' : 'cents'}` : ''}`)
    .replace(/(\d)\s?(km\/h|mph|tsp|tbsp|(?<=\d\d\s?)g|km|cm|mm|kg|mg|ml|kWh|GB|MB|TB|KB|GHz|hrs?|mins?|secs?|lbs?|oz|sqft|ft|°C|°F|°)(?![\p{L}\d])/gu, (all, d, u, at, whole) => `${d} ${d === '1' && !/[\d.,]1$/.test(whole.slice(0, at + 1)) ? singular(UNITS[u]) : UNITS[u]}`)
    .replace(/(?<![\d/])(\d+ )?([1-3]\/[234]|[½⅓⅔¼¾])(?![\d/])/g, (all, n, f) => (NTHS[f] ? `${n ? `${n.trim()} and ` : ''}${NTHS[f]}` : all))
    .replace(/(\d)\s?[–—-]\s?([$€£]?\d)(?![\d-]*-\d)/g, (all, a, b, at, whole) => (/\d-\d+$|(?:\)|\+\d[\d\s().]*)\s?\d*$/.test(whole.slice(0, at + 1)) || (/\b(?:call|phone|tel|dial|fax|number)\b/i.test(whole) && /^\d{4}/.test(whole.slice(at + all.length - 1))) || /^\d*-\d/.test(whole.slice(at + all.length)) ? all : `${a} to ${b}`)) // 10-12, but not a phone number
    .replace(/(^|[\s(])#(\d)/g, '$1number $2').replace(/(\d)\s?%/g, '$1 percent').replace(/(\w)\s*&\s*(?=\w)/g, '$1 and ').replace(/(\d)\s?[x×*]\s?(?=\d[\d.,]*\s*=)/g, '$1 times ').replace(/(\d)\s?\*\s?(?=\d)/g, '$1 times ').replace(/(\d)\s?÷\s?(?=\d)/g, '$1 divided by ').replace(/(\d)\s?[x×]\s?(\d)/g, '$1 by $2').replace(/(^|[\s(])[-−](?=[$€£]?\d)/g, '$1minus ')
    .replace(/(\s)[=](?=\s)/g, '$1equals').replace(/(\d\s?)\+(?=\s?\d)/g, '$1 plus ').replace(/(\d)\+(?=\s|$)/g, '$1 or more').replace(/(^|\s)~\s?(?=\d)/g, '$1about ').replace(/≤/g, ' at most ').replace(/≥/g, ' at least ').replace(/(\p{L})\/(?=\p{L}{2})/gu, '$1 or ').replace(/ or or /g, ' or ').replace(/(?<=\S) \/ (?=\S)/g, ', ');
}

/** What the voice says for a line. */
function spoken(line, inEnglish = true) {
  let t = line.replace(/(^|\s)[*_~]{2,}(?=\s|$)/g, '$1')
    .replace(/\[([^\]]+)\]\((?:https?:|mailto:)[^)]+\)/g, '$1').replace(/(\*\*|__|~~)(?=\S)(.+?)\1/g, '$2').replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1$2').replace(/`([^`]+)`/g, '$1')
    .replace(/(?:https?:\/\/|\bwww\.)[^\s<>()[\]"“”]*[^\s<>()[\]"“”.,;:!?]/gi, link).replace(/(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, mail)
    .replace(/\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]*/gu, (m) => (/^[©®™]/.test(m) ? '' : ''))
    .replace(/\s*(?:→|⇒|=>|->|➜|►)\s*/g, ', then ').replace(/(\s)[|](?=\s)/g, ',').replace(/\s*(?:\.{4,}|_{3,}|-{3,}|={3,})\s*/g, ' ').replace(/([!?])\1+/g, '$1');
  if (inEnglish) t = english(t);
  return t.replace(/(?<!\s)\s+([,.;:!?])/g, '$1').replace(/,\s*,+/g, ',').replace(/\s+/g, ' ').trim();
}

/**
 * A text as what is read one after the other.
 * @returns [{ say, show, block, alone }]: `block` counts paragraphs, headings and points, `alone` when a pause belongs before the next
 */
function lines(text) {
  const out = [], all = String(text).replace(/\r\n?/g, '\n').replace(/\ufffc/g, '').split('\n');
  const language = tongueOf(text), en = !language || language === 'en';
  let block = 0, head = null, open = ''; // the paragraph whose lines are broken by hand
  const put = (show, say, alone) => {
    const s = say.trim();
    if (/[\p{L}\p{N}]/u.test(s)) out.push({ say: alone && !STOP.test(s) ? `${s}.` : s, show: show.trim(), block, alone });
  };
  const prose = (t, alone) => {
    for (const [a, b] of sentences(t)) put(t.slice(a, b), spoken(t.slice(a, b), en), false);
    if (alone && out.length && out.at(-1).block === block) {
      const last = out.at(-1);
      last.alone = true;
      if (!STOP.test(last.say)) last.say += '.';
    }
  };
  const end = () => {
    if (open) (block++, prose(open, true));
    open = '';
  };
  all.forEach((line, i) => {
    const item = ITEM.exec(line), row = ROW.exec(line) || (line.includes('\t') && line.trim() && (all[i + 1]?.includes('\t') || all[i - 1]?.includes('\t')) ? [0, line.replace(/\t/g, '|')] : null), title = HEAD.exec(line);
    if (!row) head = null;
    if (!line.trim() || /^\s*[-=_*•]{3,}\s*$/.test(line)) return end();
    if (row) {
      end();
      if (RULE.test(line)) return;
      const cells = row[1].split('|').map((c) => c.trim());
      block++;
      // The first row names the columns, when it is all words and the next one is there.
      if (!head) {
        head = cells.every((c) => c && !/\d/.test(c) && c.length < 40) && cells.length > 1 ? cells : [];
        return put(cells.join('  '), cells.filter(Boolean).map((c) => spoken(c, en)).join(', '), true);
      }
      return put(cells.join('  '), cells.map((c, k) => (c ? `${head[k] && k ? `${spoken(head[k], en)}: ` : ''}${spoken(c, en)}` : '')).filter(Boolean).join(', '), true);
    }
    if (title) (end(), block++, put(title[1], spoken(title[1], en), true));
    else if (item) {
      end();
      block++;
      const words = item[4].replace(/^\[( |x)\]\s*/i, (_, x) => (x.trim() ? 'Done: ' : ''));
      const from = out.length;
      prose(words, true);
      if (item[2] && out[from]) Object.assign(out[from], { say: `${item[2]}. ${out[from].say}`, show: `${item[2]}. ${out[from].show}` });
    } else {
      // A line that was broken by hand goes on in the next one. A short one without a full stop stands alone.
      const next = all[i + 1], long = line.trim().length > 45;
      open = open ? `${open} ${line.trim()}` : line.trim();
      if (!(long && next?.trim() && !STOP.test(line.trim()) && /^\s*[\p{Ll}\d(“"]/u.test(next)) && !(long && next?.trim() && /[,–-]$/.test(line.trim()))) end();
    }
  });
  end();
  return out;
}

module.exports = { lines, spoken };
