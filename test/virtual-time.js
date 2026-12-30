'use strict';
// Time that passes by itself, for tests in which the order of small waits decides: nobody waits for real, a run of minutes takes
// milliseconds, and the same numbers give the same run every time, on a busy machine too. Timers come as late as Windows has them:
// at its next tick of 15.6 ms, and now and then a good deal later.
const real = { setTimeout, clearTimeout, setInterval, clearInterval, now: Date.now }, { setImmediate: soon } = global;
const TICK = 15.6;

/**
 * Runs `work` in such a time, with nothing else beside it.
 * @param o { late: () => ms that a timer is late, most: ms of that time after which it is taken for endless }  @returns what comes of it
 */
async function virtually(work, { late = () => 0, most = 600e3 } = {}) {
  let now = 1.8e12, id = 0, timers = [], over = false, failed = null, result;
  const end = now + most, add = (one) => (timers.push(Object.assign(one, { id: ++id, unref: () => one, ref: () => one })), one), drop = (one) => void (timers = timers.filter((x) => x !== one));
  Object.assign(global, {
    setTimeout: (f, ms = 0, ...rest) => add({ at: Math.max(now + 1, Math.ceil((now + Math.max(0, ms)) / TICK) * TICK) + late(), run: () => f(...rest) }),
    setInterval: (f, ms, ...rest) => add({ at: now + ms + late(), every: ms, run: () => f(...rest) }), clearTimeout: drop, clearInterval: drop,
  });
  Date.now = () => Math.floor(now);
  try {
    Promise.resolve(work()).then((r) => ([over, result] = [true, r]), (e) => ([over, failed] = [true, e]));
    for (;;) {
      await new Promise((r) => soon(r)); // all that follows by itself comes first
      if (over) break;
      if (!timers.length || now > end) throw new Error(timers.length ? 'it never comes to an end' : 'nothing is left to wait for');
      const next = timers.reduce((a, b) => (b.at < a.at || (b.at === a.at && b.id < a.id) ? b : a));
      now = Math.max(now, next.at);
      if (next.every) next.at = now + next.every + late();
      else drop(next);
      next.run();
    }
  } finally {
    const { now: clock, ...rest } = real;
    Object.assign(global, rest);
    Date.now = clock;
  }
  if (failed) throw failed;
  return result;
}

module.exports = { virtually };
