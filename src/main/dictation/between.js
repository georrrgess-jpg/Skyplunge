'use strict';
// What is said in the middle of a dictation and is no part of it: "hang on, coming! … where was I, and look forward to".
// Only what is set off like an interruption counts, so that "please hang on to the tickets" stays in the letter.

const EDGE = '(?:^|[,.!?…–—]\\s*)', POLITE = '(?:(?:oh|sorry|okay|ok|right|so|now|all right|alright|yes|well|wait)[\\s,.!–—]+)*';
const OUT = new RegExp(`${EDGE}${POLITE}(?:hang on|hold on|(?:just )?(?:one|a) (?:moment|second|sec|minute)|just a (?:moment|second|sec|minute)|wait a (?:moment|second|sec|minute)|excuse me a (?:moment|second|minute)|be right (?:back|with you|there)|i'll be right (?:back|with you|there))(?: please)?(?=\\s*(?:[,.!?…–—]|$))`, 'i');
const BACK = new RegExp(`${EDGE}((?:(?:oh|sorry|okay|ok|right|so|now|all right|alright|yes|well)[\\s,.!–—]+)*)(?:where (?:was i|were we)|what was i saying|as i was saying|(?:right|okay|ok),? i'm back|i(?:'m| am) back(?= ?[,.!])|back to (?:the|my|our) (?:letter|text|dictation))(?=\\s*(?:[,.!?…–—]|$))[\\s,.!?…–—]*`, 'i');
const LAST = /(?:^|[.!?…]\s+)(?:(?:okay|ok|all right|alright|right|great|good|done|so|that's (?:it|all))[,.!\s]+)+(?:(?:now|please|and|then)\s+)*((?:save|print) (?:it|this|that|the (?:letter|document|file|text|note))(?: (?:as|under|in|to) [^.!?]{1,60})?(?: (?:now|please|twice|once))?)[.!?\s]*$/i;

const plain = (w) => w.toLowerCase().replace(/[’]/g, '\'').replace(/[^\p{L}\p{N}']/gu, '');

/** What goes on after it, without the words with which they found back in: "… look forward to" + "and look forward to seeing". */
function onward(before, after) {
  const a = before.trim().split(/\s+/).map(plain), b = after.trim().split(/\s+/);
  for (let n = Math.min(10, a.length, b.length); n > 0; n--) {
    if (b.slice(0, n).every((w, i) => plain(w) && plain(w) === a[a.length - n + i])) return b.slice(n).join(' ');
  }
  return after.trim();
}

/**
 * @param said as it was written down  @param left whether they have gone off in the middle before, and are not back yet
 * @returns null when there is nothing of the kind, or { text: what of it belongs to the letter, out: they went off, back: what follows
 *   after an earlier going off }
 */
function between(said, left = false) {
  const s = String(said).replace(/[’]/g, '\'');
  const back = BACK.exec(s), out = OUT.exec(s);
  const until = (m) => s.slice(0, m.index + (/^[.!?…]/.test(m[0]) ? 1 : 0)).replace(/[\s,–—]+$/, '');
  if (out && back && back.index >= out.index) {
    const before = until(out), rest = s.slice(back.index + back[0].length);
    return { text: [before, onward(before, rest)].filter(Boolean).join(' ') };
  }
  if (out && !back) return { text: until(out), out: true };
  // "Where was I?" alone may be a line of a story. After going off it can only be the way back.
  if (back && !out && (left || (back.index === 0 && back[1]))) return { text: s.slice(back.index + back[0].length), back: true };
  return null;
}

/** "Kind regards. Okay, save it as neighbours." @returns { text, then } or null */
function closing(said) {
  const m = LAST.exec(String(said).replace(/[’]/g, '\''));
  return m && { text: said.slice(0, m.index + (/^[.!?…]/.test(m[0]) ? 1 : 0)).trim(), then: m[1] };
}

module.exports = { between, closing, onward };
