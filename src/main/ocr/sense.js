'use strict';
// How much what was read looks like something that somebody wrote: a word is a word, a number a number. The reader of
// Windows never says how sure it is, so this and a second reading are what Bob knows about it.

const LITTLE = new Set(`the of and to in is for on with that are this you be or not it at a an by from as was have has will can i we my your our
der die das und ist mit von den zu nicht ein eine dem im am sie wir für auf le la les et est des une pour dans que du au el los las por con para una del il che di per non och att det som en het een van op je og er til de`.split(/\s+/));
const WORD = /^[^\p{L}\p{N}\s]{0,2}(?:\p{L}\p{Ll}*(?:['’.-]\p{L}?\p{Ll}*)*|\p{Lu}+(?:[-'’]\p{Lu}+)*(?:['’]?s)?|\p{Lu}\p{Ll}+\p{Lu}\p{Ll}+|[\p{Lo}\p{M}]+)[^\p{L}\p{N}\s]{0,3}$/u;
const NUMBER = /^[^\p{L}\p{N}\s]{0,2}[+-]?[$€£¥]?\p{N}[\p{N}.,:/ -]*(?:%|°|[$€£¥]|st|nd|rd|th|am|pm|[a-z]{1,2})?[^\p{L}\p{N}\s]{0,2}$/iu;
const CODE = /^[^\p{L}\p{N}\s]{0,2}\p{Lu}{1,4}[-/]?\p{N}[\p{N}\p{Lu}/-]*[^\p{L}\p{N}\s]{0,2}$/u;
const PLACE = /^[(<]?(?:https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|de|uk|eu|io|exe|pdf|docx?|xlsx?|png|jpe?g|txt|js|py))[)>.,;]?$/i;
const SIGN = /^(?:[&+=–—•*%$€£|/@#©®✓☐☑☒·-]|[.,:;!?])$/u;

/** @returns 1 for what is surely a word, a number or an address, 0 for what is not */
function good(word) {
  if (WORD.test(word)) return word.replace(/[^\p{L}]/gu, '').length > 1 || /^[^\p{L}]*[aiou][^\p{L}]*$/iu.test(word) ? 1 : 0.4;
  return NUMBER.test(word) || PLACE.test(word) ? 1 : CODE.test(word) ? 0.8 : SIGN.test(word) ? 0.5 : 0;
}

/** @returns { score, doubt, letters }: larger is better, for readings of the same picture */
function sense(lines) {
  let score = 0, letters = 0, fine = 0, known = 0, words = 0;
  for (const b of lines.flat()) {
    const n = b.text.replace(/[^\p{L}\p{N}]/gu, '').length, g = good(b.text);
    (words += 1), (letters += n), (fine += g * n);
    score += g >= 0.8 ? n + 0.5 : g * n - 0.6 * Math.max(1, n);
    if (LITTLE.has(b.text.replace(/[^\p{L}]/gu, '').toLowerCase())) known++;
  }
  return { score: score + 3 * known, letters, words, doubt: letters < 12 || fine < 0.85 * letters };
}

module.exports = { sense, good, LITTLE };
