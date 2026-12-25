'use strict';
/** \n, \t and \\ in what the model writes on one line. */
module.exports = { unescapeText: (s) => s.replace(/\\(n|t|\\)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : '\\')) };
