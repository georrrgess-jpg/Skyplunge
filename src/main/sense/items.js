'use strict';
// One thing out of several that were named in a breath: "forget the butter" after "put butter and oat milk on the list" leaves
// the oat milk, and "not Lisa" leaves Tom. And the wishes that somebody has numbered himself: "One, … Two, …".
const { straight } = require('../language');

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const bare = (s) => String(s).trim().replace(/^(?:(?:the|a|an|my|some|any|to|for|from|with|on|in) )+/i, '').replace(/[\s,.!?]+$/, '');

/**
 * @param text "put butter, oat milk and bread on the list"
 * @param item "the oat milk"
 * @returns the text without that one, or null when it does not stand in a row there, or is all there is
 */
function takeOut(text, item) {
  const name = bare(item);
  if (!name) return null;
  const word = `(?:(?:the|a|an|my|some) )?${escaped(name)}(?:e?s)?`, t = String(text);
  for (const [cut, put] of [
    [`(?<=\\S), ${word}(?=,)`, ''], // "eggs, MILK, flour and salt"
    [`, ${word},? and (?=\\S)`, ' and '], // "eggs, MILK and flour"
    [`(?<=[\\w'’]),? (?:and|or) ${word}(?![\\w'’-]|,? and )`, ''], // "milk and FLOUR"
    [`(?<![\\w'’-]|and |or )${word}(?:, (?:and )?| and )(?=\\S)`, ''], // "MILK and flour"
  ]) {
    const re = new RegExp(cut, 'i'), m = re.exec(t);
    if (!m || (put === '' && /^(?:the )?\w/.test(m[0]) && /(?:^|\b(?:and|then) )$/i.test(t.slice(0, m.index)) && !m.index)) continue;
    let left = `${t.slice(0, m.index)}${put}${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
    // "Eggs, milk" was "eggs, milk and flour": the last two of a row are joined by a word.
    if (!put && / (?:and|or) /i.test(m[0]) && /^,? /.test(m[0])) left = left.replace(new RegExp(`^(.{0,${m.index}}), ([^,]+?)(?= (?:on|onto|to|in|into|for|from|at|with)\\b|$)`), (all, a, b) => (/,|\b\w+ \w+/.test(a) && b.split(' ').length < 4 ? `${a} and ${b}` : all));
    return left;
  }
  return null;
}

const COUNT = 'one two three four five six seven eight nine ten'.split(' '), NTH = 'first second third fourth fifth sixth'.split(' ');
const MARK = /(^|[.!?;:,]\s+|\s[–—-]\s+)(?:and |then )?(?:number |no\. ?)?(one|two|three|four|five|six|seven|eight|nine|ten|(?:first|second|third|fourth|fifth|sixth)(?:ly)?(?: of all)?|[1-9])(?:[,:)]|\.(?!\d)|\s[–—-])\s+(?=\S)/gi;
const LEADS = /^(?:(?:ok(?:ay)?|right|so|well|now|hey|alright|all right|please|bob|listen)[\s,.!]+)*(?:(?:i(?:'ve| have)?(?: got)?|there are|you have|here are|do) )?(?:just |these |a )?(?:one|two|three|four|five|six|seven|eight|nine|ten|few|couple(?: of)?|some|\d+) (?:\w+ )?(?:things?|jobs?|tasks?|wishes|requests|points?|favou?rs?)(?: (?:for you|to do|please|today|now))*[\s,.:;!–—-]*$/i;

/** "Okay, three things. One, dentist at three. Two, …" @returns the wishes, when they are numbered from one on without a gap; or null */
function numbered(text) {
  const t = straight(String(text || '')), marks = [];
  for (const m of t.matchAll(MARK)) {
    const said = m[2].toLowerCase(), n = COUNT.indexOf(said) + 1 || NTH.indexOf(said.replace(/ of all$|ly$/g, '').replace(/ly$/, '')) + 1 || Number(m[2]);
    if (n === marks.length + 1) marks.push({ from: m.index, to: m.index + m[0].length });
  }
  if (marks.length < 2) return null;
  const head = t.slice(0, marks[0].from).trim();
  if (head && !LEADS.test(`${head} `)) return null;
  const parts = marks.map((m, i) => t.slice(m.to, marks[i + 1]?.from).replace(/[\s,;.]+$/, '').trim());
  return parts.every((p) => p.split(' ').length > 1) ? parts : null;
}

module.exports = { takeOut, numbered };
