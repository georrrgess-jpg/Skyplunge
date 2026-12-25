'use strict';
// A clock that can be put forward: a day goes by in seconds, and everything that waits for its time gets it in the
// right order. It also knows how many timers there are. For a process of its own, see day.js.
const real = { setTimeout: global.setTimeout, setInterval: global.setInterval, setImmediate: global.setImmediate, now: Date.now, Date };
const timers = new Map();
let ahead = 0, next = 1;
const now = () => real.now() + ahead;

class Timer {
  constructor(fn, ms, args, every) {
    Object.assign(this, { fn, ms: Math.max(1, Number(ms) || 1), args, every, id: next++ });
    this.at = now() + this.ms;
    timers.set(this.id, this);
  }
  unref() { return this; }
  ref() { return this; }
  hasRef() { return true; }
  refresh() { this.at = now() + this.ms; timers.set(this.id, this); return this; }
  close() { timers.delete(this.id); return this; }
  [Symbol.toPrimitive]() { return this.id; }
}
const stop = (t) => void (t && timers.delete(typeof t === 'object' ? t.id : Number(t)));

function due() {
  const at = now();
  for (const t of [...timers.values()].filter((x) => x.at <= at).sort((a, b) => a.at - b.at || a.id - b.id)) {
    if (!timers.has(t.id)) continue;
    if (t.every) t.at = now() + t.ms;
    else timers.delete(t.id);
    t.fn(...t.args);
  }
}

const breathe = () => new Promise((r) => real.setImmediate(r));
/** @param step ms at a time */
async function skip(ms, step = 1000) {
  for (; ms > 0; ms -= step) {
    ahead += Math.min(step, ms);
    due();
    await breathe();
  }
}

function install() {
  global.setTimeout = (fn, ms, ...args) => new Timer(fn, ms, args, false);
  global.setTimeout[require('node:util').promisify.custom] = (ms, value) => new Promise((r) => new Timer(() => r(value), ms, [], false));
  global.setInterval = (fn, ms, ...args) => new Timer(fn, ms, args, true);
  global.clearTimeout = global.clearInterval = stop;
  global.Date = class extends real.Date {
    constructor(...a) { a.length ? super(...a) : super(now()); }
    static now() { return now(); }
  };
  real.setInterval(due, 1);
}

module.exports = { install, skip, timers, real, breathe };
