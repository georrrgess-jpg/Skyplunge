'use strict';
// The same thing for a whole list: "put each of these addresses into the form", "do the same for Mark, Lena and Tom".
// Only the first one needs thinking. What was done for it is turned into a pattern here, with {1}, {2} … where its
// words stood, and `each` in ../packs/repeat.js does the others with it.
const { CHECKS } = require('../routines');

const MOST = 100; // as many rounds as go in one repetition
const LONG = 300; // letters in one cell
const THINGS = '(?:(?:e-?mail |web |postal |street |phone )?(?:address(?:es)?|names?|numbers?|words?|terms?|questions?|people|contacts?|guests?|customers?|clients?|members?|items?|things?|entries|entry|lines?|rows?|records?|products?|codes?|links?|dates?|amounts?|prices?|emails?|cities|city|titles?))';
const COPIED = '(?: (?:that |which )?(?:I(?:’ve|\'ve| have| just)? copied|(?:are |is )?(?:on|in|from) (?:my |the )?clipboard))';
const EACH = `(?:(?:each|every)(?: single)?(?: one)?|all) of (?:these|those|them|the)(?: ${THINGS})?${COPIED}?|(?:all )?(?:these|those) ${THINGS}${COPIED}?|each(?: of the)? ${THINGS}${COPIED}`;
const ONE_BY_ONE = '(?:,? (?:one by one|one at a time|one after the other|in turn))?';
const VERB = '(put|add|enter|type|fill(?: in)?|paste|insert|write|invite|register|look up|search(?: for)?|google)';
const WHERE = '((?:in|into|to|on|onto|at|with) (?:the |this |that |my |a )?[^,.;:]{2,60}?)';
const FIRST = new RegExp(`^${VERB} (?:${EACH})${ONE_BY_ONE}(?: ${WHERE})?${ONE_BY_ONE}$`, 'i');
const LEAD = '(?:(?:ok(?:ay)?|great|good|perfect|thanks|and|now|then|please|can you|could you|just)[, ]+)*';
const SAME = new RegExp(`^${LEAD}(?:(?:do|repeat) )?(?:exactly )?(?:the same(?: thing)?|that|this|it)(?: again)? (?:for|with|to) (.+?)$`, 'i');
const POINTS = new RegExp(`^(?:${EACH}|(?:all )?the (?:others?|other ones|rest)(?: of (?:them|these|those|the ${THINGS}))?${COPIED}?)$`, 'i');
// Files, mails and what is on his own lists have their own quicker ways; a second wish in it is one for the model.
const ELSEWHERE = /\b(?:files?|folders?|photos?|pictures?|pdfs?|screenshots?|windows?|tabs?|mails?|messages?|inbox|zip)\b|\b(?:and|then|but|except|unless|if|when|because)\b/i;
const NOT_NAMES = /^(?:all|every|each|any|both|some|the|this|that|these|those|my|your|his|her|it|them|me|us|you|now|today|tomorrow|next|last|other|another)\b|\b(?:files?|folders?|photos?|pictures?|pdfs?|screenshots?|windows?|tabs?|mails?|messages?|slides?|sheets?|pages?|minutes?|hours?)\b/i;

const trimmed = (s) => s.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');

/**
 * What a sentence wishes for a whole list, or null.
 * @returns { verb, where } for the first of a list that they have copied; { same: ['Mark', 'Lena'] } or
 *          { same: null } (the copied ones) for what was done last
 */
function manyOf(said) {
  const text = trimmed(said), one = FIRST.exec(text);
  if (one) {
    const verb = one[1].toLowerCase(), where = one[2] || '';
    if (ELSEWHERE.test(where) || (!where && !/^(?:invite|register|look up|search|google)/.test(verb))) return null;
    return { verb, where };
  }
  const like = SAME.exec(text)?.[1];
  if (!like) return null;
  if (POINTS.test(like)) return { same: null };
  const names = like.split(/\s*,\s*(?:and |or )?|\s+and\s+/i).map((s) => s.replace(/^["“”']+|["“”']+$/g, '').trim()).filter(Boolean);
  return names.length > 1 && names.every((n) => n.length <= 60 && n.split(' ').length <= 6 && !NOT_NAMES.test(n)) ? { same: names } : null;
}

const HEADS = /^(?:(?:first|last|full|e-?mail|street|postal|phone|zip|post)?[ _-]?(?:name|address|e-?mail|phone|number|city|town|country|state|street|zip|code|postcode|company|title|date|amount|price|quantity|item|product|age|role|notes?)|telephone|mobile)$/i;
/** The rows of a copied list or table. @returns { heads, rows: [['Dana', '5 Oak St'], …] } */
function rowsOf(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
  let rows = lines.map((l) => l.split('\t').map((c) => c.trim()));
  if (rows.every((r) => r.length === 1)) rows = rows.map(([c]) => [c.replace(/^(?:[-*•‣–]|\d{1,3}[.)])\s+/, '')]);
  if (rows.length === 1 && rows[0].length === 1 && (rows[0][0].match(/[,;]/g) || []).length >= 2) rows = rows[0][0].split(/\s*[,;]\s*(?:and )?/).filter(Boolean).map((c) => [c]);
  const heads = rows.length > 1 && rows[0].length > 1 && rows[0].every((c) => HEADS.test(c)) ? rows.shift() : null;
  if (!heads && rows.length > 2 && rows[0].length === 1 && HEADS.test(rows[0][0].replace(/s$/, ''))) rows.shift();
  return { heads, rows: rows.filter((r) => r.some(Boolean)) };
}
/** Whether these can stand in the lines of a repetition as they are: its signs may not be in them. */
const plain = (rows) => rows.every((r) => r[0] && r.every((c) => c.length <= LONG && !/[|{}\\]|=>|\s;|;\s|:\s|:$/.test(c)));

/**
 * The first of them as a wish of its own: put name “Dana”, address “5 Oak St” into the form.
 * @param marked for the model: then what was copied always stands in quotation marks, as it may read like a request
 */
function firstOf({ verb, where }, row, heads, marked = false) {
  const quoted = (c) => `“${c.replace(/[“”]/g, '"')}”`;
  const what = heads ? row.map((c, i) => c && `${heads[i].toLowerCase()} ${quoted(c)}`).filter(Boolean).join(', ') : row.filter(Boolean).map((c) => (marked || row.length > 1 || !/^(?:look up|search|google)/.test(verb) ? quoted(c) : c)).join(', ');
  return `${verb} ${what}${where ? ` ${where}` : ''}`;
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = /^(?:type|press|cell|menu|file|inside|expect|until|open)\b/; // where a word of theirs may stand
const typedIn = (line) => (/^type\s+/.test(line) ? line.replace(/^type\s+/, '').replace(/\\[nt]/g, ' ').trim() : /^inside .*?\|\s*set\s.*?:\s?(.+)$/i.exec(line)?.[1].trim() || '');
/** Steps that find their place by a name, a key or a cell. A click on a spot would hit the same spot each time. */
const lasts = (e) => !/…$/.test(e.line) && (e.sure || (e.op === 'inside' && /\|\s*(?:press|set)\s/i.test(e.line)));

/**
 * What was done for the first one, as lines for the others.
 * @param job { text, trail }  @param row what the first one was, or null to find it in the request itself
 * @param like the next one, which tells what to look for then
 * @returns { lines, was: the first one } or null
 */
function wayOf({ text = '', trail }, row, like = []) {
  const all = trail?.entries || [], wish = text.toLowerCase();
  if (!all.length || trail.mixed || trail.noReplay || all.some((e) => !lasts(e) || ['each', 'repeat', 'end'].includes(e.op))) return null;
  let cells = row;
  if (!cells) {
    const typed = [...new Set(all.map((e) => typedIn(e.line)).filter((s) => s.length > 1 && wish.includes(s.toLowerCase())))];
    if (typed.length !== like.length) return null; // nobody can tell which of his words the new ones stand for
    cells = typed;
  }
  let lines = all.map((e) => e.line);
  // Longer ones first, or "Oak" would be taken out of "Oakland".
  const order = cells.map((c, i) => [c, i + 1]).filter(([c]) => c).sort((a, b) => b[0].length - a[0].length);
  const used = new Set();
  for (const [c, n] of order) {
    const one = new RegExp(`(?<![\\p{L}\\p{N}{])${escaped(c)}(?![\\p{L}\\p{N}}])`, 'giu');
    lines = lines.map((l) => (WORDS.test(l) ? l.replace(one, () => (used.add(n), `{${n}}`)) : l));
  }
  if (!used.has(1) || !lines.some((l) => /^(?:type|press|inside|file)\b.*\{\d\}/.test(l))) return null;
  // In a sheet the next one goes a row further down.
  const spots = lines.filter((l) => /^cell\s/.test(l)), row1 = /^cell\s+(?:.*!)?\$?[a-z]{1,3}\$?(\d{1,6})$/i;
  if (spots.length) {
    if (!spots.every((l) => row1.test(l)) || new Set(spots.map((l) => row1.exec(l)[1])).size > 1) return null;
    lines = lines.map((l) => (row1.test(l) ? l.replace(/\d+$/, (n) => `{n+${n}}`) : l));
  }
  // He is there already. Going there again each time would open one tab after another.
  const acts = lines.findIndex((l) => !/^(?:open|focus|file)\s/.test(l) && !CHECKS.has(l.split(' ')[0]));
  if (acts > 0 && !lines.slice(0, acts).some((l) => /\{\d\}/.test(l))) lines = lines.slice(acts);
  return { lines, was: cells };
}

/** The whole of it for `each`. */
const roundsOf = (rows, lines) => [`each ${rows.map((r) => r.join(' ; ')).join(' | ')}${rows.length === 1 ? ' |' : ''}`, ...lines, 'end'];

module.exports = { manyOf, rowsOf, plain, firstOf, wayOf, roundsOf, MOST };
