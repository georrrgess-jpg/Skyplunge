'use strict';
/** What takes a while to make and may never be needed: made when it is first asked for, not while Bob starts, and kept. */
const later = (make) => {
  let made;
  return () => (made ??= make());
};

/**
 * What is made of some words is the same each time, and with one sentence every part of him asks for it anew: kept for the
 * last ones. @param find (text) => a string  @param most so many are kept, and none that is long, so that they weigh nothing
 */
const remembered = (find, most = 1000) => {
  const known = new Map();
  return (text) => {
    let is = known.get(text);
    if (is !== undefined) return is;
    is = find(text);
    if (text.length > 300) return is;
    if (known.size >= most) known.clear();
    known.set(text, is);
    return is;
  };
};

module.exports = { later, remembered };
