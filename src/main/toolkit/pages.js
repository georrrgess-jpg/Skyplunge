'use strict';
// Which pages are meant: "pages 2 to 4 and the last one" to "2-4,last", and that to numbers once it is
// known how many there are.
const SMALL = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** Numbers that are said as words, "the third page" as well, become figures. */
const figures = (s) => s.toLowerCase()
  .replace(new RegExp(`\\b(?:${SMALL.join('|')})\\b`, 'g'), (w) => String(SMALL.indexOf(w) + 1))
  .replace(new RegExp(`\\b(?:${ORDER.slice(1).join('|')})\\b`, 'g'), (w) => String(ORDER.indexOf(w) + 1))
  .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, '$1');

/**
 * @param said "pages 2 to 4, 7 and the last one", "the first three pages", "the odd pages"
 * @returns "2-4,7,last" or null when it is not about pages
 */
function read(said) {
  let s = figures(said).replace(/[–—]/g, '-').replace(/\bpages?(?: numbers?| no\.?)?\b|\bpg?s?\.(?=\s?\d)/g, ' ').replace(/\b(?:the|of|numbered|numbers?|ones?|only|just|on)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(?:all|every|each|whole|entire)$/.test(s)) return 'all';
  if (/^(?:odd|uneven)$/.test(s)) return 'odd';
  if (/^(?:even|every (?:other|2))$/.test(s)) return 'even';
  s = s.replace(/\bcover\b/g, 'first').replace(/\b(\d+) (?:to|till|until|up to|through|thru|-) (?=\d|last|end)/g, '$1-').replace(/\b(\d+)\s*-\s*(?:end|last)\b/g, '$1-last').replace(/\b(?:from |starting (?:at|from|with) )(\d+)(?: on(?:wards?)?)?$/g, '$1-last').replace(/\b(\d+) on(?:wards?)?$/, '$1-last').replace(/\b(\d+)\s*-\s*(\d+)/g, '$1-$2').replace(/\bfrom /g, '');
  const out = [];
  for (const part of s.split(/\s*(?:,|;|&|\+|\band\b|\bthen\b| )\s*/).filter(Boolean)) {
    const before = out.at(-1);
    if (/^\d{1,4}$/.test(part) && (before === 'first' || before === 'last')) out[out.length - 1] = `${before}:${Number(part)}`;
    else if (/^(?:first|last)$/.test(part) || /^\d{1,4}(?:-(?:\d{1,4}|last))?$/.test(part)) out.push(part);
    else return null;
  }
  return out.length ? out.join(',') : null;
}

const said = (message) => Object.assign(new Error(message), { said: true }); // in words for the user
/**
 * @param spec from `read`, or as it is written for the model: "3,1,2", "2-4,last", "odd", "5-3" goes backwards
 * @returns numbers from 1, in the order in which they are named
 */
function numbers(spec, count) {
  const out = [], beyond = [];
  const add = (n) => (n >= 1 && n <= count ? out.push(n) : beyond.push(n));
  for (const part of String(spec).toLowerCase().split(/[\s,;]+/).filter(Boolean)) {
    const [, end, many] = /^(first|last)(?::?(\d+))?$/.exec(part) || [], [, from, to] = /^(\d+|last)-(\d+|last|end)$/.exec(part) || [];
    if (part === 'all') for (let n = 1; n <= count; n++) add(n);
    else if (part === 'odd' || part === 'even') for (let n = part === 'odd' ? 1 : 2; n <= count; n += 2) add(n);
    else if (part === 'reverse') for (let n = count; n; n--) add(n);
    else if (end) {
      const k = Math.min(count, Number(many || 1));
      for (let n = 1; n <= k; n++) add(end === 'first' ? n : count - k + n);
    } else if (from) {
      const at = (x) => (/\d/.test(x) ? Number(x) : count), a = at(from), b = at(to);
      if (a > count || b > count) beyond.push(Math.max(a, b));
      else for (let n = a; a <= b ? n <= b : n >= b; n += a <= b ? 1 : -1) add(n);
    } else if (/^\d+$/.test(part)) add(Number(part));
    else throw new Error(`"${part}" is no page; write them like 2-4,7,last`);
  }
  if (beyond.length) throw said(`there is no page ${beyond[0]}, as it has ${count === 1 ? 'only one' : `only ${count}`}`);
  if (!out.length) throw said('no page is left');
  return out;
}

/** 2, 3, 4, 7 to "pages 2 to 4 and 7" */
function told(list) {
  const runs = [];
  for (const n of list) runs.at(-1)?.[1] === n - 1 ? (runs.at(-1)[1] = n) : runs.push([n, n]);
  const s = runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a} and ${b}` : `${a} to ${b}`));
  return `page${list.length === 1 ? '' : 's'} ${s.length > 6 ? `${s.slice(0, 5).join(', ')} and ${list.length - 5} more` : s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s[0]}`;
}

module.exports = { read, numbers, told, figures };
