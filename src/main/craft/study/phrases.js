'use strict';
// What people say when they want one formula as LaTeX, and the formulas they name inside of a longer wish. Without a model.
//
//   understand(text) => { said, latex, sure, notes, name } | null       heard(text) => the same, as a list
const { late } = require('../../late');
const { toLatex } = late(() => require('./equation'));

const TEX = '(?:la ?tex|tex)(?: code| form| notation| syntax)?', POLITE = '(?:(?:please|hey|ok(?:ay)?|bob|now|and)[, ]+)*(?:(?:can|could|would) you (?:please )?)?', END = '(?:,? please)?[.!?]*$';
const ONE = [
  new RegExp(`^${POLITE}(?:(?:write|give|get|show|tell|make|type|copy|convert|turn|put)(?: me)? )?(?:the |some )?${TEX}(?: code)? (?:for|of)(?: the (?:equation|formula|expression)(?: of| for)?)?:? (.+?)${END}`, 'i'),
  new RegExp(`^${POLITE}what(?:’s|'s| is) (?:the )?${TEX} (?:for|of):? (.+?)${END}`, 'i'),
  new RegExp(`^${POLITE}(?:write|give me|type|convert|turn|put|copy|translate|say|make)(?: me)? (?:the (?:equation|formula|expression) (?:of |for )?)?(.+?) (?:in|into|as|to) ${TEX}${END}`, 'i'),
  new RegExp(`^${POLITE}how (?:do|would|can) (?:i|you) (?:write|type|say) (.+?) in ${TEX}${END}`, 'i'),
];
// “… plus one over two”: the ear cannot tell how much stands above the line.
const OVER = /\b(?:plus|minus)\s+[\w. ]{1,30}?\bover\b/i, CLEAR = /\ball (?:of (?:it|that) )?over|quantity|brackets?|parenthes[ie]s|[()]/i;

function read(said) {
  const f = toLatex(said);
  if (!f) return null;
  const notes = [...f.notes];
  if (!f.name && OVER.test(said) && !CLEAR.test(said)) notes.push('Only the last part stands above the line. If you mean everything before it, say “all over”.');
  return { said, latex: f.latex, name: f.name, notes, sure: f.sure && notes.length === 0 };
}

function understand(text) {
  const t = String(text || '').trim();
  if (t.length > 400) return null;
  for (const re of ONE) { const m = re.exec(t), f = m && read(m[1].replace(/^["“]|["”]$/g, '').trim()); if (f) return f; }
  return null;
}

// In a wish for a whole document only what is plainly announced as mathematics is taken; the model reads the rest itself.
const NAMED = /\b(?:the )?(?:equation|formula|integral equation|expression)s?(?: for| of|:)? ([^,;.!?“”"]{4,160})/gi, QUOTED = /[“"]([^”"]{4,160})[”"]/g, BARE = /\b((?:the )?(?:integral|derivative|sum|limit|product) (?:from|of|as|over) [^,;.!?“”"]{4,160})/gi;
function heard(text) {
  const out = new Map();
  for (const re of [QUOTED, NAMED, BARE]) for (const m of String(text || '').matchAll(re)) {
    // The sentence may go on after the formula: words are taken from its end until it is one.
    const words = m[1].trim().split(/\s+/);
    for (let n = words.length; n >= Math.max(2, words.length - 14); n--) {
      if (/^(?:an?|the|and|with|its?|my|in|on|for)$/i.test(words[n - 1])) continue;
      const said = words.slice(0, n).join(' '), f = read(said);
      if (f) { if (![...out.values()].some((x) => x.latex === f.latex)) out.set(said, f); break; }
    }
  }
  return [...out.values()].slice(0, 12);
}
module.exports = { understand, heard };
