'use strict';
// What is spelled out while talking: "anna dot smith at gmail dot com", "five five five, one two three four",
// "S I O B H A N". Written down as it is meant, before anybody else sees the sentence.

const ENDS = 'com|org|net|edu|gov|info|biz|io|co|ai|app|dev|me|tv|uk|us|ca|au|nz|ie|de|fr|es|it|nl|be|ch|at|se|no|dk|fi|pl|pt|br|mx|in|jp|eu|online|shop|blog|cloud|tech|xyz';
const MAILERS = /^(?:g-?mail|google ?mail|outlook|hot ?mail|live|msn|yahoo|ymail|i-?cloud|me|mac|proton(?: ?mail)?|pm|aol|gmx|web|zoho|fast ?mail|hey|mail)$/i;
const CHAR = { dot: '.', point: '.', period: '.', underscore: '_', dash: '-', hyphen: '-', minus: '-', plus: '+', slash: '/' };
const LINK = '(?:\\s+(?:dot|point|underscore|dash|hyphen|minus|plus)\\s+|[._+-])';
const HOST = `[\\p{L}\\d]+(?:(?:\\s+(?:dash|hyphen)\\s+|-)[\\p{L}\\d]+)*`, DOT = '(?:\\s+dot\\s+|\\s*\\.(?=[\\p{L}\\d]))';
const MAIL = new RegExp(`(?<![\\p{L}\\d@.])((?:[\\p{L}\\d]+${LINK})*[\\p{L}\\d]+(?: \\d+)?)(?:\\s+at(?:\\s+sign)?\\s+|@)((?:i |g |hot |proton |google |fast )?${HOST}(?:${DOT}${HOST})*${DOT}(?:${ENDS}))(?![\\p{L}\\d])`, 'giu');
const SITE = new RegExp(`(?<![\\p{L}\\d@.])((?:w{3}|triple w|double u double u double u)${DOT})?(${HOST}(?:\\s+dot\\s+${HOST})*?)\\s+dot\\s+((?:co\\s+dot\\s+)?(?:${ENDS}))((?:(?:\\s+slash\\s+|\\/)[\\p{L}\\d-]+)*)(?![\\p{L}\\d])`, 'giu');
const NO_NAME = /^(?:me|us|you|him|her|them|it|here|there|look|meet|is|are|was|be|or|and|sale|available|shop|buy|order|find|read|see|up|book|work|works|online|page|site|out)$/i;
const ASKED = /(?:\b(?:e-?mail|mail|address|contact|write to|send (?:it |this |that )?to|is|to|cc|copy))\W*$/i;

const joined = (s) => s.replace(/\s+(dot|point|period|underscore|dash|hyphen|minus|plus|slash)\s+/gi, (_, w) => CHAR[w.toLowerCase()]).replace(/\s+/g, '');

function addresses(text) {
  let t = text.replace(MAIL, (all, name, host, at) => {
    const sure = /[\d._+-]|\s/.test(name), known = MAILERS.test(host.replace(new RegExp(`${DOT}(?:${ENDS})(?:${DOT}(?:${ENDS}))*$`, 'iu'), ''));
    if (!sure && (NO_NAME.test(name) || (!known && !ASKED.test(text.slice(0, at))))) return all;
    return `${joined(name)}@${joined(host)}`.toLowerCase();
  });
  t = t.replace(SITE, (_, www, host, end, path) => `${www ? 'www.' : ''}${joined(host)}.${joined(end)}${path.replace(/\s+slash\s+/gi, '/')}`.toLowerCase());
  return t;
}

const DIGITS = { zero: '0', oh: '0', o: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
const DIGIT = `(?:(?:double|triple)\\s+)?(?:${Object.keys(DIGITS).join('|')})`;
const ROW = new RegExp(`(?<![\\p{L}\\d'’-])${DIGIT}(?:[\\s,-]+${DIGIT}){2,}(?![\\p{L}\\d'’])`, 'giu');
const CODE = /\b(?:number|code|pin|extension|ext|room|flight|zip|post ?code|phone|digits|suite|gate|order|ticket|dial|call)\b\W*(?:\w+\W+){0,2}$/i;
/** @returns digits in groups where they made a breath between them */
const digits = (text) =>
  text.replace(ROW, (row, at) => {
    const words = row.match(/[a-z]+/gi);
    let n = '', times = 1;
    for (const part of row.split(/(\s*[,-]\s*|\s+)/)) {
      const w = part.toLowerCase();
      if (/^\s*[,-]\s*$/.test(part)) n += n && !n.endsWith('-') ? '-' : '';
      else if (w === 'double' || w === 'triple') times = w === 'double' ? 2 : 3;
      else if (DIGITS[w]) (n += DIGITS[w].repeat(times)), (times = 1);
    }
    const all = n.replace(/-/g, '');
    // "One, two, three" is how somebody counts.
    if (/^(?:oh?|o)$/i.test(words[0]) || ((all.length < 4 || [...all].every((d, i) => !i || d - all[i - 1] === 1)) && !CODE.test(text.slice(0, at)))) return row;
    // Every digit by itself, as they were read out one by one.
    return n.split('-').every((g) => g.length === 1) ? all : n;
  });

const LETTERS = /(?<![\p{L}\d'’&])(?:capital\s+)?(\p{L})(?:(?:\s*[-–.]\s*|\s+)(?:capital\s+)?\p{L}(?![\p{L}'’])){2,}/giu;
// Three letters are a name after such words, if they can be spoken as one: "my name is T I M", but not "J F K" or "I B M".
const NAMES = /(?:\bspel(?:led|t|ling|ls?)|\b(?:my|his|her|their|the|first|last|middle|sur|nick) ?names?|\bcall (?:me|him|her|them)|\bnamed)\b[\s:,“"']*(?:(?:is|it|as|like|that|this|out)\b[\s:,“"']*){0,2}$/i;
const SPOKEN = /^(?:[^aeiou][aeiouy][^aeiou]|[^aeiou][aeiouy]{2}|[aeiou][^aeiou][aeiouy]|[aeiou]{2}[^aeiou]|[aeiou](?:([^aeiou])\1|sh|rt|lf))$/i;
/** "S-I-O-B-H-A-N" as one word. Capitals are kept where it is no name: "the N H S". @param name it is known to be one */
function letters(text, { name = false } = {}) {
  return text.replace(LETTERS, (row, ...more) => {
    const all = row.replace(/\bcapital\b/gi, ' ').match(/\p{L}/gu);
    // "I a m" and the like are words, not letters.
    const word = all.join('');
    if ((!/[-–.]/.test(row) && word !== word.toUpperCase()) || 'abcdefghijklmnopqrstuvwxyz'.includes(word.toLowerCase())) return row;
    const at = more.find((x) => typeof x === 'number'), short = all.length === 3 && !/-/.test(row);
    return short && !(SPOKEN.test(word) && (name || NAMES.test(text.slice(0, at)))) ? all.join('').toUpperCase() : all[0].toUpperCase() + all.slice(1).join('').toLowerCase();
  });
}

/** @returns the sentence with what was spelled out in it written as it is meant */
const spelled = (text) => (/\bdot\b|\bat\b|\b(?:zero|one|two|three|four|five|six|seven|eight|nine)\b/i.test(text) ? digits(addresses(text)) : text);

module.exports = { spelled, letters, addresses, digits };
