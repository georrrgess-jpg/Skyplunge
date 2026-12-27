'use strict';
// Makes the new words fit where the old ones stood: the same spaces and line breaks around them,
// the same kind of line ends, and formatting only where there was some before.
const { toRich } = require('../markup');
const { unmarked } = require('./marks');

const TITLE_SMALL = /^(?:a|an|and|as|at|but|by|for|from|in|into|nor|of|on|or|over|the|to|up|via|vs|with)$/i;
/** Capitals and small letters need no model. */
function letters(text, how) {
  if (how === 'upper') return text.toLocaleUpperCase();
  if (how === 'lower') return text.toLocaleLowerCase();
  const mixed = /\p{Ll}/u.test(text);
  let first = true;
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*|[.!?:\n]/gu, (w) => {
    if (/^[.!?:\n]$/.test(w)) return (first = true), w;
    const small = !first && TITLE_SMALL.test(w);
    first = false;
    if (/^\p{Lu}{2,}$/u.test(w) && mixed) return w; // USA
    const lead = w.codePointAt(0) > 0xffff ? 2 : 1;
    return small ? w.toLocaleLowerCase() : w.slice(0, lead).toLocaleUpperCase() + w.slice(lead).toLocaleLowerCase();
  });
}

/** The words of a text without the space around them, and that space. */
function core(text) {
  const [, lead, words, trail] = /^(\s*)([^]*?)(\s*)$/.exec(text);
  return { lead, words, trail };
}

/**
 * @param s what was taken, see selected.js  @param out the new words, with marks when `rich`
 * @returns { text, html, now }: for the clipboard, and `now` as it will stand there, or null when it must not be put there
 */
function fit(s, out, { rich = false } = {}) {
  const { lead, words, trail } = core(s.text);
  // Marks that nobody asked for would stand there as stars.
  if (!rich && !/[*#`]|\]\(/.test(words)) out = unmarked(out);
  if (s.cell) {
    if (/^[=+@-]/.test(out)) return null; // it would become a formula
    const text = /[\n\t]/.test(out) ? `"${out.replace(/"/g, '""')}"` : out;
    return { text, now: out };
  }
  const ends = (t) => (/\r\n/.test(s.raw || '') ? t.replace(/\r?\n/g, '\r\n') : t);
  if (!rich) return { text: ends(`${lead}${out}${trail}`), now: `${lead}${out}${trail}` };
  const made = toRich(out);
  made.html = made.html.replace(/&lt;(\/?)u&gt;/g, '<$1u>').replace(/~~(?=\S)(.+?)~~/g, '<s>$1</s>');
  made.text = made.text.replace(/<\/?u>|~~/g, '');
  const one = /^<p>((?:(?!<p>)[^])*)<\/p>$/.exec(made.html);
  const alone = one && !/\n/.test(trail), style = s.font ? ` style="${s.font.replace(/"/g, "'")}"` : '';
  const space = (t) => t.replace(/\n/g, '').replace(/ /g, '&nbsp;');
  const html = alone ? `<span${style}>${space(lead)}${one[1]}${space(trail)}</span>` : `<div${style}>${made.html.replace(/<p>/g, `<p style="margin:0">`)}</div>`;
  return { text: ends(`${lead}${made.text}${trail}`), html, now: `${lead}${made.text.replace(/^(\s*)• /gm, '$1')}${trail}` };
}

module.exports = { fit, core, letters };
