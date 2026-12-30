'use strict';
// Hands a paragraph to the worker and gets the marks back. The worker is started with the first paragraph and goes to
// sleep with the switch; without it the dictionaries take no memory.
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const PATIENCE_MS = 4000;
const LOADS_MS = 20e3; // the dictionaries are being read, and everything that is asked meanwhile waits for that
function checker({ sources, make = () => new Worker(path.join(__dirname, 'worker.js'), { resourceLimits: { maxOldGenerationSizeMb: 700 } }) }) {
  let worker = null, n = 0, crashes = 0, loads = 0; // until when it may be reading dictionaries, 0 when it isn't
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
    const gone = () => { if (worker === mine) { worker = null; loads = 0; crashes++; end(); } };
    mine.on('error', gone);
    mine.on('exit', gone);
    mine.unref?.();
    load();
  }
  function load() {
    const until = (loads = Date.now() + LOADS_MS);
    ask({ load: sources() }).then(() => { if (loads === until) loads = 0; });
  }
  function ask(m) {
    return new Promise((done) => {
      const id = ++n, timer = setTimeout(() => { waiting.delete(id); done(null); }, Math.max(PATIENCE_MS, loads - Date.now()));
      timer.unref?.(); // Bob can be closed meanwhile
      waiting.set(id, { done, timer });
      worker.postMessage({ n: id, ...m });
    });
  }
  return {
    /** @returns the marks, or null when there is no answer */
    async check(text, how) {
      if (crashes > 3) return null;
      start();
      return ask({ text, ...how, now: Number(how.now || Date.now()) });
    },
    /** Other dictionaries. */
    reload() { if (worker) load(); },
    stop() { const old = worker; worker = null; crashes = loads = 0; end(); old?.terminate?.(); },
  };
}

module.exports = { checker };
