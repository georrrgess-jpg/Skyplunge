'use strict';
// Which of his letters are still on their way. A browser answers a look before it takes the letters that wait for it, and a
// shortcut that moves the cursor waits among them. So its word that the cursor is in the box is true at that moment, and says
// nothing of where those letters will land: thirty of them once came down in the address bar, with every look in between
// telling that all was well. Where a field shows what is in it, only a few are therefore ever on their way at once.
const AHEAD = 8; // letters that may be on their way in a box when the next few go out; in a page it is asked less often, so there it is
const FAR = 24, ASK = 16; // as many as that, and he asks after so many
const LATE_MS = 800; // a box that has shown some of them gets as long for the next ones
const UNTOLD_MS = 900; // and one that has never shown any as long until it counts as one that does not tell
const TAIL = 8; // letters by which a place in the text is known

const bare = (s) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** How many of `mine` have arrived at most, going by the last letters of a part of it that `has` knows. */
function upTo(mine, has) {
  for (let n = mine.length; n > 0; n--) if (has(mine.slice(Math.max(0, n - TAIL), n))) return n;
  return 0;
}

/** How many of the letters `out` a box does not show yet. It may write capitals, spaces and signs its own way. @param was what it held before the first of them */
function missing(was, value, out) {
  const mine = bare(out);
  if (value === was) return mine.length;
  // They came behind or before what was there, and that is still the same: then what has been added are his.
  const more = value.startsWith(was) ? value.slice(was.length) : value.endsWith(was) ? value.slice(0, -was.length) : null, is = bare(more ?? value);
  return Math.max(0, mine.length - (more === null ? upTo(mine, (tail) => is.includes(tail)) : is.length));
}

/** The same by the words before the cursor in a page, or null when they are none of his. */
function missingBefore(was, text, out) {
  const mine = bare(out);
  if (text === was) return mine.length;
  const is = bare(text), n = upTo(mine, (tail) => is.endsWith(tail));
  return n ? mine.length - n : null;
}

/**
 * Whether the next letters may go out.
 * @param was what the field showed before the first one  @param page it is asked for the words before the cursor
 * @returns { ask(out): whether it is time to ask, next(seen, out): 'go', 'wait' or 'stuck', left: letters on their way as he last knew, untold: it shows nothing of them }
 */
function arrivals(was, { page = false, late = LATE_MS, untold = UNTOLD_MS } = {}) {
  let last = was, since = Date.now(), told = false, there = 0;
  return {
    left: 0,
    untold: false,
    ask(out) {
      return !this.untold && (!page || out.length - there >= ASK);
    },
    next(seen, out) {
      const at = Date.now(), text = typeof seen === 'string' ? seen : last, go = () => ((since = at), 'go');
      if (this.untold) return 'go';
      if (text !== last) (told = true), (last = text), (since = at);
      const left = page ? missingBefore(was, text, out) : missing(was, text, out);
      this.left = left ?? 0;
      there = out.length - this.left;
      if (left === null || left <= (page ? FAR : AHEAD)) return go();
      if (at - since < (told ? late : untold)) return 'wait';
      if (told) return 'stuck';
      this.untold = true;
      return 'go';
    },
  };
}

module.exports = { arrivals, missing, missingBefore, bare, AHEAD };
