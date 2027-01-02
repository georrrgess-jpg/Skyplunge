'use strict';
/** What takes a while to make and may never be needed: made when it is first asked for, not while Bob starts, and kept. */
const later = (make) => {
  let made;
  return () => (made ??= make());
};

/**
 * What is made of some words is the same each time, and with one sentence every part of him asks for it anew: so it is kept.
 * Once there are too many, all are forgotten and it begins again, so that they weigh little; of long texts only the last is kept.
 * @param find (text) => something that hangs on nothing but the text  @param most so many are kept
 */
const LONG = 300;
const remembered = (find, most = 400) => {
  const known = new Map();
  let long, last;
  return (text) => {
    if (typeof text !== 'string') return find(text);
    if (text.length > LONG) {
      if (text !== long) [last, long] = [find(text), text];
      return last;
    }
    const was = known.get(text);
    if (was !== undefined || known.has(text)) return was;
    const is = find(text);
    if (known.size >= most) known.clear();
    known.set(text, is);
    return is;
  };
};

const own = (x) => (Array.isArray(x) ? x.slice() : x && Object.getPrototypeOf(x) === Object.prototype ? { ...x } : x);
/** The same for what comes back as { … } or [ … ]: everybody gets one of their own, and may write in it. Only the outermost is their own. */
const understood = (find, most) => {
  const known = remembered(find, most);
  return (text) => own(known(text));
};

/**
 * A list of patterns that the same words are held against time and again: which of them fit is found out once, and only as far as somebody asks.
 * @param list [RegExp], none of them with g or y  @returns (text) => what fits, in the order of the list, as [its place in the list, the match]
 */
const sieve = (list) => {
  const known = remembered(() => ({ at: 0, hits: [] }), 200);
  return function* (text) {
    const seen = known(text);
    for (let i = 0; ; i++) {
      while (i >= seen.hits.length) {
        if (seen.at >= list.length) return;
        const at = seen.at++, m = list[at].exec(text);
        if (m) seen.hits.push([at, m]);
      }
      yield seen.hits[i];
    }
  };
};

module.exports = { later, remembered, understood, sieve };
