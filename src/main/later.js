'use strict';
/** What takes a while to make and may never be needed: made when it is first asked for, not while Bob starts, and kept. */
const later = (make) => {
  let made;
  return () => (made ??= make());
};

/**
 * What is made of some words is the same each time, and with one sentence every part of him asks for it anew: so it is kept.
 * Once there are too many, all are forgotten and it begins again, so that they weigh little; a long text is never kept.
 * @param find (text) => a string that hangs on nothing but the text  @param most so many are kept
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
