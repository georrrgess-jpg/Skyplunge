'use strict';
// The clock that the tests on the pretend computer go by: each of their processes begins on a Tuesday at ten in the
// morning in Toronto, and time passes as always from there. Shortly after midnight Bob rightly asks which day "tomorrow"
// is, and near the turn of a month or a year "in ten days" has another name; a test that is not about that must not turn
// red when somebody happens to run it then. Such an hour is tried on purpose: a test that is about one gives it itself,
// and BOB_TEST_NOW="2028-02-29T00:30-05:00" npm test runs all of them as if it were that time.
const fs = require('node:fs');
const threads = require('node:worker_threads');

const Real = Date, START = Real.now();
const begin = Real.parse(process.env.BOB_TEST_NOW || '2026-09-15T10:00-04:00');
if (!(begin > 0)) throw new Error(`BOB_TEST_NOW is no time: ${process.env.BOB_TEST_NOW}`);
/** How far this clock is from the real one. What a test starts reads it from here, so that all of them have the same time. */
const off = Number((process.env.BOB_TEST_CLOCK ||= String(begin - START)));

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
  return (to) => { off = to; };
}
const set = move(off);

// A file that is written meanwhile carries the real time; one that was given another time, or was there before, keeps it.
const began = Number(process.env.BOB_TEST_BEGAN ||= String(START)) - 2000;
const moved = (s) => {
  if (!s) return s;
  const big = typeof s.mtimeMs === 'bigint', put = (k, value) => Object.defineProperty(s, k, { value, writable: true, configurable: true, enumerable: true });
  for (const k of ['atime', 'mtime', 'ctime', 'birthtime']) {
    const was = Number(s[`${k}Ms`]);
    if (!(was >= began && was <= Real.now() + 2000)) continue;
    put(`${k}Ms`, big ? s[`${k}Ms`] + BigInt(off) : was + off);
    if (big) put(`${k}Ns`, s[`${k}Ns`] + BigInt(off) * 1000000n);
    put(k, new Real(was + off));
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
const { open } = fs.promises;
fs.promises.open = async (...a) => { // what is opened this way is asked for its times by itself
  const handle = await open(...a), kind = Object.getPrototypeOf(handle), { stat } = kind;
  if (!stat.moved) kind.stat = Object.assign(async function (...b) { return moved(await stat.apply(this, b)); }, { moved: true });
  return handle;
};

// A thread that is started with settings of its own would otherwise go by the real time, and find other times at the files.
// Of this process's own settings only what is loaded first goes along: a newer Node starts a test with dozens that no thread takes.
const first = process.execArgv.filter((a, i, all) => /^--(?:require|import)=./.test(a) || /^(?:-r|--require|--import)$/.test(a) || /^(?:-r|--require|--import)$/.test(all[i - 1] || ''));
const { Worker } = threads;
threads.Worker = class extends Worker {
  constructor(file, options = {}) {
    super(file, { ...options, execArgv: [...(options.execArgv || first), '--require', __filename] });
  }
};

/** For a test that is about an hour: from now on it is this time in this process. Threads, programs and files keep the other. */
const at = (time) => set(Real.parse(time) - Real.now());

/** `page` is the same clock for a page in a real browser: to be run there before anything else, as with addInitScript(). */
module.exports = { at, page: `(${move})(${off});` };
