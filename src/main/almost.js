'use strict';
// A name that is nowhere on the screen just so, although it is plain which thing is meant: "Zurueck" for Zurück, "Save" for
// Speichern, "Dark theme" for "Theme: dark", a mail by its sender and subject. This comes last, when nothing has the name
// itself, and it only counts when exactly one thing fits. What deletes, sends, buys or closes is never pressed on a guess.
const { plain, tidyName, isCloser, PRESSABLE, holds } = require('./outline');
const { abroad, bare, telling, turned, opposite } = require('./agree');
const { labelRisk, replaces } = require('./risk');

const KINDS = new Set([...PRESSABLE, 50002, 50007, 50013, 50019, 50024, 50029, 50035]);
/** As it is written without the letters of its own: "Straße" and "Strasse", "zurück" and "zurueck". */
const folded = (s) => s.replace(/ß/g, 'ss').replace(/([aou])e/g, '$1');
const wordsOf = (s) => folded(s).split(' ').filter(Boolean);
const letters = (w) => /^\p{L}+$/u.test(w);

/** One and several of a thing: "Order" and "Orders". */
const several = (a, b) => {
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  return s.length > 2 && letters(l) && (l === `${s}s` || l === `${s}es` || l === `${s}n` || l === `${s}en` || (s.endsWith('y') && l === `${s.slice(0, -1)}ies`));
};
/** Whether two words differ by a slip: a letter twice, two that have changed places, or in a long word one that is wrong. "Contact" is no slip of "Contract". */
function slip(a, b) {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length < 5 || l.length - s.length > 1 || s[0] !== l[0] || !letters(s) || !letters(l)) return false;
  let i = 0, k = 0;
  while (i < s.length && s[i] === l[i]) i++;
  while (k < s.length - i && s.at(-1 - k) === l.at(-1 - k)) k++;
  const x = s.slice(i, s.length - k), y = l.slice(i, l.length - k);
  if (!x && y.length === 1 && (l[i] === l[i - 1] || l[i] === l[i + 1])) return true;
  if (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]) return true;
  return s.length >= 8 && x.length <= 1 && y.length <= 1;
}

const sameSet = (a, b) => a.length === b.length && a.length > 1 && [...a].sort().join(' ') === [...b].sort().join(' ');
/** The same words in the same order, but for one that is a little different. */
const oneOff = (said, name, like) => ((a, b) => a.length === b.length && a.filter((w, i) => w !== b[i]).length === 1 && a.every((w, i) => w === b[i] || like(w, b[i])))(said.split(' '), name.split(' '));

// From the surest to the least sure. The first ones are the same name in other letters, the last ones only come close to it.
const SURE = [
  (said, name) => folded(said) === folded(name) || folded(bare(said)) === folded(name),
  (said, name) => abroad(bare(said), name),
  (said, name) => sameSet(wordsOf(said), wordsOf(name)) || sameSet(wordsOf(bare(said)), wordsOf(name)),
];
const CLOSE = [
  (said, name) => oneOff(said, name, several),
  (said, name) => oneOff(said, name, slip),
  // Some words of a long name, such as the row of a mail: at least two that say something, and every one of them has to be there.
  (said, name) => {
    const has = new Set(wordsOf(name)), all = wordsOf(said).filter((w) => w.length > 1 || /\d/.test(w));
    return telling(said).length > 1 && all.every((w) => has.has(w));
  },
];

/**
 * @param items what is on the screen, see outline.js  @param close also what only comes close
 * @returns { item, wanted, near } like pick(), or null when nothing fits or more than one thing does
 */
function almost(items, names, { types = null, close = false } = {}) {
  for (const way of close ? [...SURE, ...CLOSE] : SURE) for (const n of names) {
    const said = plain(n).replace(/^(?:the|a|my) (?=.)/, '');
    if (said.length < 2 || labelRisk(n) || isCloser(n)) continue;
    const hits = items.filter((r) => r.name && !r.off && !r.frame && (types ? types.has(r.type) : KINDS.has(r.type) || r.presses) && fits(way, said, r));
    const front = hits.some((r) => r.front) ? hits.filter((r) => r.front) : hits;
    const one = front.filter((r, i) => !front.some((o, k) => o !== r && plain(o.name) === plain(r.name) && holds(o, r) && (!holds(r, o) || k < i)));
    if (one.length === 1) return { item: one[0], wanted: n, near: true };
    if (one.length) return null; // which of them, somebody else has to say
  }
  return null;
}

function fits(way, said, r) {
  const name = plain(r.name);
  if (!name || !way(said, name)) return false;
  if (/^(?:yes|ok)$/.test(bare(said)) && !replaces(r.name)) return false; // a yes in a language that the questions do not know
  return (way === SURE[1] || (!turned(said, name) && !opposite(said, name))) && !isCloser(r.name) && !labelRisk(tidyName(r.name));
}

module.exports = { almost, folded, several, slip };
