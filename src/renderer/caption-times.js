// When each word of a sentence is said, as far as it can be told: a long word takes longer than a short one, and there is a
// breath at a comma and at a full stop. For captions.js.
const LETTER_MS = 62, WORD_MS = 90; // of his voice at its usual pace

/** @param about { ms: of sound there is so far, done: whether that is all of it, pace: 0.7 to 1.5 } @returns ms after the beginning, for each word */
export function when(words, { ms = 0, done = false, pace = 1.1 } = {}) {
  const long = words.map((w) => WORD_MS + w.length * LETTER_MS + (/[.!?…:]["”’)]*$/.test(w) ? 260 : /[,;–]$/.test(w) ? 140 : 0));
  const sum = long.reduce((a, b) => a + b, 0) || 1, guess = (sum * 1.1) / (pace || 1.1);
  const all = done && ms > 0 ? ms : Math.max(guess, ms); // more sound than was guessed: it takes at least as long as that
  let at = 0;
  return long.map((l) => { const from = at; at += (l / sum) * all; return Math.round(from); });
}
