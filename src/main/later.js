'use strict';
/** What takes a while to make and may never be needed: made when it is first asked for, not while Bob starts, and kept. */
const later = (make) => {
  let made;
  return () => (made ??= make());
};

module.exports = { later };
