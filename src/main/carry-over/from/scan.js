'use strict';
// A photo or a scan as a source: its pages through the reader of pictures that is on this PC, with the columns kept apart.
// Nothing of it goes anywhere. What cannot be read well enough is said, and no value is made out of it.
const { layout, worth } = require('../../ocr/layout');
const { LIMITS, Trouble } = require('../types');

const FEW = 20; // words of a page; a till slip may have less when it is sharp
const BLURRY = 'I can hardly read that scan. A sharper photo would do.';

/** Whether a page was read well enough to take values from it. */
function legible(read, { text, unsure }) {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length >= FEW) return worth(text);
  return words.length >= 4 && /\d/.test(text) && words.filter((w) => /\p{L}{3}/u.test(w)).length > 1 && unsure.length * 3 < words.length && !(read.missed > 0.3);
}

module.exports = (ctx) => {
  /**
   * @param pages the pages without words of their own, or nothing for a picture  @param step tells which page it is at
   * @returns { passages: [{ where, page, text }], unsure, cut }
   */
  async function read(file, { pages = [1], signal, deep = false, step = () => {} } = {}) {
    const reader = ctx.parts.ocr?.reader;
    if (!reader) throw new Trouble('I can’t read pictures on this PC.', 'scan-bad');
    const passages = [], unsure = new Set(), now = pages.slice(0, LIMITS.pages);
    let bad = 0, blank = 0, trouble = null, plain = '';
    for (const page of now) {
      signal?.throwIfAborted();
      if (now.length > 1) step(`Reading page ${page}`);
      let got, laid;
      try { got = await reader.read({ file, page, full: deep || /\.pdf$/i.test(file) }); laid = layout(got); } catch (e) {
        if (signal?.aborted) break;
        trouble = e;
        continue;
      }
      if (!laid.text.trim()) blank++;
      else if (!legible(got, laid)) { bad++; plain ||= laid.text; } else {
        passages.push({ where: now.length > 1 || page > 1 ? `page ${page}` : '', page, text: laid.text });
        laid.unsure.forEach((w) => unsure.add(w));
      }
    }
    signal?.throwIfAborted();
    if (!passages.length) {
      if (trouble && !bad && !blank) console.error('A scan could not be read:', trouble.message);
      throw new Trouble(BLURRY, 'scan-bad');
    }
    const cut = pages.length > now.length ? `only the first ${LIMITS.pages} scanned pages of ${pages.length}` : bad ? `not all of it: ${bad === 1 ? 'one page is' : `${bad} pages are`} too blurry` : '';
    return { passages, unsure: [...unsure], cut };
  }
  return { read };
};
module.exports.legible = legible;
