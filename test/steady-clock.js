'use strict';
// A clock that only goes on when nobody has anything left to do: a minute of waiting takes no time, and every run comes out the
// same to the millisecond, however busy the machine is. For measuring how long a job would take (steady-bench.js).
const { performance } = require('node:perf_hooks');

/** Puts the clock in place of the real one. @returns { now(), run(promise), off() } */
function clock() {
  const real = { setTimeout, clearTimeout, setInterval, clearInterval, now: Date.now, perf: performance.now }, step = setImmediate;
  const timers = new Map(), start = real.now();
  let now = start, next = 1;
  class Timer {
    constructor(fn, ms, args, every) {
      Object.assign(this, { fn, args, every, n: next++ });
      this.ms = Math.max(1, Number(ms) || 0);
      this.refresh();
    }
    refresh() {
      this.at = now + this.ms;
      timers.set(this.n, this);
      return this;
    }
    ref() { return this; }
    unref() { return this; }
    hasRef() { return true; }
    close() { timers.delete(this.n); }
    [Symbol.toPrimitive]() { return this.n; }
  }
  const clear = (t) => t && timers.delete(typeof t === 'object' ? t.n : Number(t));
  globalThis.setTimeout = (fn, ms, ...args) => new Timer(fn, ms, args, false);
  globalThis.setInterval = (fn, ms, ...args) => new Timer(fn, ms, args, true);
  globalThis.clearTimeout = globalThis.clearInterval = clear;
  // `await require('node:util').promisify(setTimeout)` and the like
  globalThis.setTimeout[require('node:util').promisify.custom] = (ms, value) => new Promise((r) => globalThis.setTimeout(r, ms, value));
  Date.now = () => Math.floor(now);
  performance.now = () => now - start;
  const quiet = async () => {
    for (let i = 0; i < 3; i++) await new Promise((r) => step(r));
    while (process.getActiveResourcesInfo().some((x) => /^FSReq/.test(x))) await new Promise((r) => step(r)); // a file is being written
  };
  return {
    now: () => now - start,
    /** Lets time pass until the promise has settled. @param most ms on this clock */
    async run(promise, most = Infinity) {
      let over = false, failed = null;
      const end = now + most;
      promise.then(() => (over = true), (e) => ((over = true), (failed = e)));
      for (;;) {
        await quiet();
        if (over) break;
        let first = null;
        for (const t of timers.values()) if (!first || t.at < first.at || (t.at === first.at && t.n < first.n)) first = t;
        if (!first) throw new Error('nothing is left that could go on');
        if (first.at > end) throw new Error('it took too long');
        now = Math.max(now, first.at);
        if (first.every) first.refresh();
        else timers.delete(first.n);
        first.fn(...first.args);
      }
      if (failed) throw failed;
      return promise;
    },
    /** What still waits is of the job before. */
    clean: () => timers.clear(),
    off() {
      Object.assign(globalThis, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout, setInterval: real.setInterval, clearInterval: real.clearInterval });
      Date.now = real.now;
      performance.now = real.perf;
    },
  };
}

module.exports = { clock };
