'use strict';
// Puts what a program is to be started with into one line, as Windows wants it. The program takes the line apart again by
// the rules of CommandLineToArgvW: a backslash means itself, except where a quotation mark follows, and there two are one.

/** One argument, in quotation marks only where it needs them. */
function quoted(arg) {
  const s = String(arg);
  if (s && !/[\s"]/.test(s)) return s;
  // Also those at the end are doubled, since the closing quotation mark comes right after them.
  return `"${s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`;
}

module.exports = { quoted, commandLine: (args) => args.map(quoted).join(' ') };
