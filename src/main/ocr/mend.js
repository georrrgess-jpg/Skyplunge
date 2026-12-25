'use strict';
// Typical mix-ups of a reader of pictures (0 and O, 1 and l, rn and m) put right, but only where what stands around them
// proves it: the form of an amount, a date or an address, check digits that fit, or a beginning that no word has.
// Everything else stays as it was read. Part numbers, passwords and names are full of letters beside numbers.
const { isCard, isIban } = require('../memory/secrets');

const AS = { O: '0', o: '0', Q: '0', l: '1', I: '1', '|': '1', '!': '1', S: '5', B: '8', Z: '2' };
const digits = (s) => s.replace(/[OoQlI|!SBZ]/g, (c) => AS[c]);
const count = (s, re) => (s.match(re) || []).length;

const MONEY = /^[$€£¥]?\d{1,3}(?:(?:([.,'’])\d{3}(?:\1\d{3})*)|\d*)(?:[.,]\d{2})?[$€£¥]?$/, SIGNED = /^[$€£¥]|[$€£¥]$/, CENTS = /[.,]\d{2}[$€£¥]?$/;
const dayOk = (d, m) => (d >= 1 && d <= 31 && m >= 1 && m <= 12) || (m >= 1 && m <= 31 && d >= 1 && d <= 12);
/** Whether a word that is all numbers now is an amount, a date, a time, a share or a year. */
function proven(s, was) {
  let m;
  if ((m = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s))) return dayOk(+m[1], +m[3]) && (m[4].length === 2 || /^(?:1[89]|20)/.test(m[4]));
  if ((m = /^((?:19|20)\d{2})-(\d{2})-(\d{2})$/.exec(s))) return dayOk(+m[3], +m[2]);
  if ((m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(s))) return +m[1] < 24 && +m[2] < 60;
  if (/^\d{1,3}(?:[.,]\d{1,2})?%$/.test(s)) return true;
  if (MONEY.test(s) && (SIGNED.test(s) || CENTS.test(s))) return true;
  return /^(?:19|20)\d{2}$/.test(s) && /^[12]/.test(was) && !/[^\dO]/.test(was);
}
/** One word. "2.5l" are litres and "10B" is a house, so a single letter at the end is left alone, but not an O. */
function number(word) {
  const [, open, was, close] = /^([("'“]*)(.*?)([)"'”.,;:?]*)$/u.exec(word), wrong = count(was, /[OoQlI|!SBZ]/g), right = count(was, /\d/g);
  if (!wrong || !right || /[^\dOoQlI|!SBZ$€£¥%.,:/'’-]/.test(was) || wrong > right + (SIGNED.test(was) ? 1 : 0)) return word;
  if (wrong === 1 && /\d[a-zA-Z|!]$/.test(was) && !/[.,:]\d*O$/.test(was)) return word;
  const s = digits(was);
  return proven(s, was) ? open + s + close : word;
}

/** An account number whose check digits only fit when it is put right in one way. */
function account(s) {
  if (isIban(s.toUpperCase())) return s;
  const at = [...s].flatMap((c, i) => (i > 1 && AS[c] ? [i] : [])).slice(0, 8), hits = [], all = [...s];
  if (!at.length) return s;
  const every = all.map((c, i) => (i > 1 && AS[c]) || c).join('');
  if (isIban(every) && /^..[\d ]+$/.test(every)) return every;
  for (let bits = 1; bits < 1 << at.length; bits++) {
    const t = all.map((c, i) => (at.includes(i) && bits & (1 << at.indexOf(i)) ? AS[c] : c)).join('');
    if (isIban(t.toUpperCase())) hits.push(t);
  }
  return hits.length === 1 ? hits[0].toUpperCase() : s;
}
const IBAN = /(?<![\p{L}\p{N}])[A-Z]{2}[\dOoQlI|SBZ]{2}(?: ?[\dA-Zlo|]{4}){2,7}(?: ?[\dA-Zlo|]{1,3})?(?![\p{L}\p{N}])/gu;
const CARD = /(?<![\p{L}\p{N}])[\dOolI|SBZ]{4}(?:[ -][\dOolI|SBZ]{4}){3}(?![\p{L}\p{N}])/gu;
const PHONE = /(?<![\p{L}\p{N}])\+[\dOolI|SB][\dOolI|SB ()/-]{7,20}[\dOolI|SB](?![\p{L}\p{N}])/gu;

const ENDS = 'com|org|net|edu|gov|info|io|eu|de|at|ch|fr|es|it|nl|be|dk|se|no|pl|pt|ie|uk|us|ca|au|nz';
const ADDRESS = new RegExp(`(?<![\\w@])([\\w+-]+(?:\\.[\\w+-]+)*)(?:@|©|®|\\(@\\))([\\w-]+(?:\\. ?[\\w-]+)*)(\\. ?|,)(${ENDS}|corn|c0m|cam|c0rn|0rg)(?![\\w@-])`, 'giu');
const SPACED = new RegExp(`((?:^|[:;|\\t] ?)[\\w+-]+(?:\\.[\\w+-]+)*)(?: @ ?|@ )((?:[\\w-]+\\.)+(?:${ENDS}))(?![\\w@-])`, 'gimu');
const HOSTS = { grnail: 'gmail', gmai1: 'gmail', 'gma1l': 'gmail', gmaii: 'gmail', hotrnail: 'hotmail', hotmai1: 'hotmail', 'out1ook': 'outlook', outiook: 'outlook', 'ic1oud': 'icloud', 'yah0o': 'yahoo', yaho0: 'yahoo' };
const TOPS = { corn: 'com', c0m: 'com', cam: 'com', c0rn: 'com', '0rg': 'org' };

const AFTER_I = "(?:am|have|was|will|would|can|cannot|can['’]t|could|do|did|don['’]t|think|want|need|know|hope|like|love|must|should|had|got|went|thank|agree|wish)";
const LONELY = new RegExp(`(?<![^\\s"“(])[l|](?= ${AFTER_I}\\b)`, 'gu'), SHORT_I = /(?<![\p{L}\p{N}|])[l|](?=['’](?:m|ve|ll|d)\b)/gu;
// Words that every page has, as they come out when an m is taken for r and n. None of the left ones is a word.
const RN = new Set('time times same name names from some come home more may must make made number numbers amount payment customer month months company email mail member members document documents information important moment remember summer system family women them claim'.split(' ').flatMap((w) => [...w].flatMap((c, i) => (c === 'm' ? [`${w.slice(0, i)}rn${w.slice(i + 1)}`] : []))).filter((w) => !['corne', 'horne', 'rnade', 'thern'].includes(w)));
const ZERO = { '0f': 'of', n0t: 'not', f0r: 'for', y0u: 'you', y0ur: 'your', fr0m: 'from', '0ur': 'our', w1th: 'with', th1s: 'this', wi11: 'will', wil1: 'will' };

/** @param all the whole text, in which the same word may stand once more and right */
function word(w, all) {
  const [, open, was, close] = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(w);
  if (was.length < 2 || /[@/\\_]/.test(was)) return w;
  const low = was.toLowerCase(), first = (s) => (was[0] !== low[0] && /\p{L}/u.test(was[0]) ? s[0].toUpperCase() + s.slice(1) : s);
  if (Object.hasOwn(ZERO, low)) return open + first(ZERO[low]) + close;
  if (/^\p{Ll}{4,}$/u.test(was)) {
    if (RN.has(was) || /^rn[aeiouy]/.test(was)) return open + was.replace('rn', 'm') + close; // no word begins like that
    if (/^vv[aeiouhr]/.test(was)) return `${open}w${was.slice(2)}${close}`;
    if (/rnents?$/.test(was)) return open + was.replace(/rnent(s?)$/, 'ment$1') + close;
  }
  // A number inside of a word, when the word itself stands in the same text.
  if (/^\p{L}[\p{Ll}01]*\p{Ll}$/u.test(was) && /[01]/.test(was) && was.length > 3) {
    const right = [...new Set(['l', 'i'].map((c) => was.replace(/0/g, 'o').replace(/1/g, c)))].filter((s) => all.has(s.toLowerCase()));
    if (right.length === 1) return open + right[0] + close;
  }
  return w;
}

/**
 * @param text what was read; cells of a row are apart by a tab
 * @returns { text, doubts }: `doubts` are numbers whose check digits do not fit, so that something in them was read wrongly
 */
function mend(text, { english = true, code = false } = {}) {
  if (code) return { text, doubts: [] };
  const doubts = [], all = new Set(text.toLowerCase().match(/\p{L}{3,}/gu) || []);
  let t = text
    .replace(ADDRESS, (_, who, host, dot, top) => `${who}@${host.replace(/ /g, '').replace(/[\w]+/g, (h) => HOSTS[h.toLowerCase()] || h)}.${TOPS[top.toLowerCase()] || top}`)
    .replace(SPACED, '$1@$2')
    .replace(/(?<![\w@])(www)[., ] ?(?=[\w-]+\.[a-z]{2})/g, '$1.')
    .replace(/(?<=^|\t)([$€£¥]? ?\d{1,3}(?:[.,]\d{3})*[.,]) (\d{2})(?=\t|$)/gm, '$1$2') // an amount that fills its cell
    .replace(IBAN, (s) => account(s))
    .replace(CARD, (s) => (isCard(digits(s)) ? digits(s) : s))
    .replace(PHONE, (s) => (count(s, /\d/g) >= 2 * count(s, /[OolI|SB]/g) ? digits(s) : s));
  if (english) t = t.replace(LONELY, 'I').replace(SHORT_I, 'I');
  t = t.replace(/[^\s]+/gu, (w) => {
    const n = /\d/.test(w) ? number(w) : w;
    return n !== w ? n : english || /^(?:rn|vv)/.test(w) ? word(w, all) : w;
  });
  for (const [s] of t.matchAll(IBAN)) if (/^[A-Z]{2}\d{2}/.test(s) && /\bIBAN\b/i.test(t) && !isIban(s.toUpperCase())) doubts.push(s);
  return { text: t, doubts };
}

module.exports = { mend };
