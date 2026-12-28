'use strict';
// What a page costs that they write themselves with suggestions from OpenAI: measured on their own typing, and
// until they have written a page, by the typist of test/writing-bench.js. A page is some 250 words.
const PAGE = 1500; // letters
const TYPICAL = { small: 0.0026, large: 0.026 }; // dollars, see the bench

const fresh = () => ({ small: { letters: 0, usd: 0 }, large: { letters: 0, usd: 0 } });
const number = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
/** What was kept before, as far as it can be read. */
function kept(raw) {
  const out = fresh();
  for (const k of Object.keys(out)) out[k] = { letters: number(raw?.[k]?.letters), usd: number(raw?.[k]?.usd) };
  return out;
}
/** @param small whether the small model writes them  @returns { usd, pages } for one page; pages is 0 while it is an estimate */
function perPage(all, small) {
  const kind = small ? 'small' : 'large', { letters, usd } = all[kind];
  return letters >= PAGE ? { usd: (usd / letters) * PAGE, pages: Math.round(letters / PAGE) } : { usd: TYPICAL[kind], pages: 0 };
}

module.exports = { PAGE, TYPICAL, fresh, kept, perPage };
