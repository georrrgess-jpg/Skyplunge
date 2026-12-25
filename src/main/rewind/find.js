'use strict';
// Which of what was on the screen do they mean? Words count most in a title, then in the address, then in the text.
const { split, stem, EMPTY } = require('../memory/words');
const { kinOf } = require('../library/synonyms');
const { hostOf, lasted, lastSeen } = require('./store');

// Words of the question that say nothing about the page.
const ASKED = new Set('site website webpage page web article video document doc file files thing stuff tab tabs program app window open opened opening have having look looked looking see saw seen read reading watch watched watching visit visited find found show remember remind again back name called earlier before rewind history screen work worked working last time when online internet browser other first long ago link address url'.split(' ').map(stem));
const KINDS = [[/\b(?:web ?)?(?:sites?|websites?|pages?|web ?pages?|articles?|videos?|tabs?|links?|blog|shop|store|recipe|post)\b/i, 'page'], [/\b(?:documents?|docs?|files?|spreadsheets?|sheets?|pdfs?|presentations?|slides|letter)\b/i, 'file'], [/\b(?:apps?|programs?|windows?)\b/i, 'window']];

const kindIn = (text) => KINDS.find(([re]) => re.test(text))?.[1] || '';
const wordsOf = (text) => [...new Set(split(text).filter((w) => !EMPTY.has(w)).map(stem))].filter((w) => !ASKED.has(w));

/** How well an entry fits: the share of the words that it has, by where they are. */
function fit(e, words) {
  if (!words.length) return 1;
  const title = new Set(split(e.title).map(stem)), text = new Set(split(e.text || '').map(stem));
  const place = `${hostOf(e.url)} ${e.app} ${e.file || ''}`.toLowerCase(), path = `${e.url || ''}`.toLowerCase();
  let sum = 0;
  for (const w of words) {
    const near = kinOf(w);
    sum += title.has(w) ? 1 : place.includes(w) && w.length > 2 ? 0.95 : near.some((k) => title.has(k)) ? 0.6 : path.includes(w) && w.length > 3 ? 0.6 : text.has(w) ? 0.55 : near.some((k) => text.has(k)) ? 0.3 : 0;
  }
  return sum / words.length;
}

/**
 * @param ask { words, kind, from, to }
 * @returns [{ e, score }], best first, the same page of several days once
 */
function find(store, { words = [], kind = '', from = 0, to = Infinity }, most = 12, now = store.now()) {
  const best = new Map();
  for (const e of store.within(from, to)) {
    const how = fit(e, words);
    if (how < 0.29) continue;
    const there = e.spans.reduce((ms, [a, b]) => ms + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
    const kinship = !kind || e.kind === kind ? 0.12 : kind === 'page' ? -0.25 : 0;
    const score = how + kinship + Math.min(0.14, Math.log10(1 + there / 60e3) * 0.09) + 0.06 * Math.exp(-Math.max(0, now - lastSeen(e)) / (10 * 86400e3));
    const id = e.url || e.file || `${e.app}|${e.title}`, had = best.get(id);
    if (!had || had.score < score || (had.score === score && lastSeen(e) > lastSeen(had.e))) best.set(id, { e, score, fit: how });
  }
  return [...best.values()].sort((a, b) => b.score - a.score || lastSeen(b.e) - lastSeen(a.e)).slice(0, most);
}

module.exports = { find, fit, kindIn, wordsOf, lasted };
