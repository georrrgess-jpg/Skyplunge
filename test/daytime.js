'use strict';
// The clock that the tests on the pretend computer go by: each of their processes begins on a Tuesday at ten in the
// morning in Toronto, and time passes as always from there. Shortly after midnight Bob rightly asks which day "tomorrow"
// is, and near the turn of a month or a year "in ten days" has another name; a test that is not about that must not turn
// red when somebody happens to run it then. Such an hour is tried on purpose: a test that is about one gives it itself,
// and BOB_TEST_NOW="2028-02-29T00:30-05:00" npm test runs all of them as if it were that time.
const fs = require('node:fs');

const Real = Date, START = Real.now();
const at = Real.parse(process.env.BOB_TEST_NOW || '2026-09-15T10:00-04:00');
if (!(at > 0)) throw new Error(`BOB_TEST_NOW is no time: ${process.env.BOB_TEST_NOW}`);
/** How far this clock is from the real one. What a test starts reads it from here, so that all of them have the same time. */
const off = Number((process.env.BOB_TEST_CLOCK ||= String(at - START)));

/** Moves the clock of a whole world: of this process, and with `page` of a web page that is told times from here. */
function move(off) {
  const Real = globalThis.Date;
  class Moved extends Real {
    constructor(...given) {
      if (given.length) super(...given);
      else super(Real.now() + off);
    }

    static now() { return Real.now() + off; }
  }
  Object.defineProperty(Moved, 'name', { value: 'Date' });
  globalThis.Date = new Proxy(Moved, { apply: () => new Moved().toString() });
}
move(off);

// A file that is written meanwhile carries the real time; one that was given another time, or was there before, keeps it.
const began = Number(process.env.BOB_TEST_BEGAN ||= String(START)) - 2000;
const moved = (s) => {
  if (!s || typeof s.mtimeMs !== 'number') return s;
  for (const k of ['atime', 'mtime', 'ctime', 'birthtime']) {
    const was = s[`${k}Ms`];
    if (was < began || was > Real.now() + 2000) continue;
    for (const [name, value] of [[`${k}Ms`, was + off], [k, new Real(was + off)]]) Object.defineProperty(s, name, { value, writable: true, configurable: true, enumerable: true });
  }
  return s;
};
for (const n of ['statSync', 'lstatSync', 'fstatSync']) {
  const real = fs[n];
  fs[n] = (...a) => moved(real(...a));
}
for (const n of ['stat', 'lstat']) {
  const real = fs.promises[n];
  fs.promises[n] = async (...a) => moved(await real(...a));
}
for (const n of ['stat', 'lstat', 'fstat']) {
  const real = fs[n];
  fs[n] = (...a) => {
    const done = a.pop();
    return real(...a, (e, s) => done(e, moved(s)));
  };
}

/** The same clock for a page in a real browser: to be run there before anything else, as with addInitScript(). */
module.exports = { page: `(${move})(${off});` };
