'use strict';
// A pattern put together from named pieces, made once for each place in the code where it stands. Whatever he hears is
// held against hundreds of them with every word, so none may be put together again each time. Only constants belong in
// one: rx`^(?:${MAKE}) it$` stays what it was the first time.
const { Opened } = require('./opening');

const kept = new WeakMap(); // the parts of a template, one object for each place -> its pattern

const maker = (flags, front = '', back = '') => (parts, ...pieces) => {
  let re = kept.get(parts);
  if (!re) {
    const source = front + parts.reduce((all, part, i) => all + pieces[i - 1] + part) + back;
    kept.set(parts, (re = source.startsWith('^') ? new Opened(source, flags) : new RegExp(source, flags)));
  }
  return re;
};

module.exports = { rx: maker(''), rxi: maker('i'), exactly: maker('i', '^(?:', ')$') };
