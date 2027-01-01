'use strict';
// Letters as people and programs count them. "👍🏽" is four units for JavaScript and one letter for the backspace key, so what is
// taken out again is counted in whole letters, and a text is never cut in the middle of one.
let made = null; // when it is first needed, not while he starts
const whole = () => (made ||= new Intl.Segmenter('en', { granularity: 'grapheme' }));
const each = (text) => [...whole().segment(text)];

const count = (text) => (/^[\x20-\x7e]*$/.test(text) ? text.length : each(text).length);
/** Whether a backspace may take less than a whole letter of it: programs differ there. */
const joined = (text) => /[^\u0000-\u02ff\u0370-\uabff]/.test(text) && each(text).some((s) => s.segment.length > 1);
/** The last place at or before `i` where a letter of the text begins. */
function edge(text, i) {
  if (i <= 0 || i >= text.length) return Math.max(0, Math.min(i, text.length));
  return whole().segment(text).containing(i).index;
}

module.exports = { count, joined, edge };
