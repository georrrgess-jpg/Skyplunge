'use strict';
// From a text to its marks: cut, look whether they are there already, ask once, check, and work out what "less", "more"
// and "only the risks" would show, so that none of these costs anything afterwards.
const { sentences } = require('./sentences');
const { pick, share, KINDS, LEVELS } = require('./choose');
const { request } = require('./request');
const { ranked: local } = require('./local');

const FEWEST = 100; // words; a tenth of less than that is not even one sentence
const VIEWS = [...Object.keys(LEVELS), ...KINDS]; // the bits of a mask, in this order

/** Every view there is, worked out at once. @returns { less: [n], normal, more, main, number, answer, against } */
function views({ ranked, list, words }) {
  const out = Object.fromEntries(Object.keys(LEVELS).map((level) => [level, pick(ranked, list, words, { level }).map((m) => m.n)]));
  for (const only of KINDS) out[only] = pick(ranked, list, words, { only }).map((m) => m.n);
  return out;
}

/**
 * @param blocks [{ kind: 'h' | 'p', text }]
 * @param where what tells this text from others: the address of the page or the path of the file; '' keeps nothing
 * @param ask the question to the model, or null: then the PC chooses by itself
 * @returns { list, words, ranked, by: 'model' | 'pc', free, partly, views, kindOf(n) }
 */
async function choose({ blocks, lang, purpose = '', title = '', where = '', about = {} }, { ask = null, keep = null, signal } = {}) {
  const cut = sentences(blocks, lang);
  if (cut.words < FEWEST) throw Object.assign(Error('This text is so short that it needs no marks.'), { short: true });
  let found = where && keep?.find(where, purpose, cut), why = '';
  const free = !!found;
  // What the PC chose without a key gives way to the model once there is one.
  if (found && found.by === 'pc' && ask) found = null;
  if (!found && ask) {
    try { found = { ...await request(cut, { purpose, title }, ask, signal), by: 'model' }; } catch (e) {
      signal?.throwIfAborted();
      why = e.message;
    }
  }
  if (!found) found = { ranked: local(cut, blocks, purpose), by: 'pc', sent: cut.list.length };
  signal?.throwIfAborted();
  if (where && keep && !why && !(free && found.at)) keep.add(where, purpose, cut, found, about);
  const all = { ...cut, ...found, purpose, why, free: free && !!found.at, partly: found.sent < cut.list.length }, kinds = new Map(found.ranked.map((m) => [m.n, m.kind]));
  return { ...all, views: views(all), kindOf: (n) => kinds.get(n), share: (view) => share((all.views || views(all))[view].map((n) => ({ n })), cut.list, cut.words) };
}

/** The marks as they go to the page: [block, from, to, kind, views as bits, number]. */
function packed({ list, views: v, kindOf }) {
  const masks = new Map();
  VIEWS.forEach((name, bit) => v[name].forEach((n) => masks.set(n, (masks.get(n) || 0) | 1 << bit)));
  return [...masks].sort((a, b) => a[0] - b[0]).map(([n, mask]) => { const s = list[n - 1]; return [s.b, s.s, s.e, KINDS.indexOf(kindOf(n)), mask, n]; });
}

module.exports = { choose, packed, views, VIEWS };
