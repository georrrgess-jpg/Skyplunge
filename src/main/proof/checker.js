'use strict';
// Hands a paragraph to the worker and gets the marks back. The worker is started with the first paragraph and goes to
// sleep with the switch; without it the dictionaries take no memory.
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const PATIENCE_MS = 4000;
function checker({ sources, make = () => new Worker(path.join(__dirname, 'worker.js'), { resourceLimits: { maxOldGenerationSizeMb: 700 } }) }) {
  let worker = null, n = 0, crashes = 0;
  const waiting = new Map();
  function end(value = null) {
    for (const [, w] of waiting) { clearTimeout(w.timer); w.done(value); }
    waiting.clear();
  }
  function start() {
    if (worker) return;
    const mine = (worker = make());
    mine.on('message', (m) => {
      const w = waiting.get(m.n);
      if (!w) return;
      waiting.delete(m.n);
      clearTimeout(w.timer);
      if (!m.error) crashes = 0;
      w.done(m.error ? null : m.marks ?? m.ok ?? null);
    });
    const gone = () => { if (worker === mine) { worker = null; crashes++; end(); } };
    mine.on('error', gone);
    mine.on('exit', gone);
    mine.unref?.();
    ask({ load: sources() }, 20e3);
  }
  function ask(m, patience = PATIENCE_MS) {
    return new Promise((done) => {
      const id = ++n;
      waiting.set(id, { done, timer: setTimeout(() => { waiting.delete(id); done(null); }, patience) });
      worker.postMessage({ n: id, ...m });
    });
  }
  return {
    /** @returns the marks, or null when there is no answer */
    async check(text, how) {
      if (crashes > 3) return null;
      const first = !worker;
      start();
      return ask({ text, ...how, now: Number(how.now || Date.now()) }, first ? 20e3 : PATIENCE_MS);
    },
    /** Other dictionaries. */
    reload() { if (worker) ask({ load: sources() }, 20e3); },
    stop() { const old = worker; worker = null; crashes = 0; end(); old?.terminate?.(); },
  };
}

module.exports = { checker };
