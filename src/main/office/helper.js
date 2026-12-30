'use strict';
// Gives jobs to ./worker.js and waits for the answer, but not for ever.
const path = require('path');
const { Worker } = require('worker_threads');
const { leave, known } = require('../leave');
const { ComError } = require('./com-error');

const LIMIT_MS = 9000; // a little more than the worker's own patience with a busy program
const LONG_MS = 45000; // for starting a program, saving and making a PDF
const LONG = new Set(['save', 'pdf', 'create', 'send', 'list']);
const REST_MS = 5 * 60000; // after that long without work the thread ends

class Helper {
  /** @param make how a worker is made, for tests */
  constructor({ make = (stop) => { const w = new Worker(path.join(__dirname, 'worker.js'), { workerData: { stop } }); return known(w, () => leave(w, stop)); }, limit = LIMIT_MS, long = LONG_MS } = {}) {
    Object.assign(this, { make, limit, long });
    this.missing = new Set(); // programs that turned out not to be installed
    this.last = Promise.resolve();
    this.next = 1;
    this.worker = null;
    this.restarts = 0;
  }

  /** One after the other: a job's time only runs once those before it are done. @returns what ./jobs gives, or throws a ComError */
  ask(job, { signal } = {}) {
    const mine = this.last.then(() => this.give(job, signal));
    this.last = mine.catch(() => {});
    return mine;
  }

  give(job, signal) {
    if (signal?.aborted) return Promise.reject(new ComError('stopped', 'it was stopped'));
    const w = (this.worker ||= this.spawn()), id = this.next++;
    clearTimeout(this.rest);
    return new Promise((resolve, reject) => {
      const done = (fn, v) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        w.answer = null;
        if (this.worker === w) (this.rest = setTimeout(() => this.end(), REST_MS)).unref?.();
        fn(v);
      };
      const leave = (code, message) => {
        this.abandon(w);
        done(reject, new ComError(code, message));
      };
      const timer = setTimeout(() => leave('slow', 'it did not answer; it may have a dialog open'), job.start || LONG.has(job.do) ? this.long : this.limit);
      // What is being done is let finish, as half a change would be worse; nothing new is begun.
      const cancel = () => leave('stopped', 'it was stopped');
      signal?.addEventListener('abort', cancel);
      w.answer = (m) => {
        if (m.gone) return leave('failed', m.gone);
        if (m.id !== id) return undefined;
        if (!m.error) return done(resolve, m.result);
        if (m.error.code === 'missing') this.missing.add(job.app);
        return done(reject, new ComError(m.error.code, m.error.message, m.error.number));
      };
      w.worker.postMessage({ id, ...job });
    });
  }

  spawn() {
    const stop = new Int32Array(new SharedArrayBuffer(4)), worker = this.make(stop), w = { worker, stop, answer: null };
    worker.on('message', (m) => w.answer?.(m));
    worker.on('error', (e) => {
      console.error('The Office helper stopped:', e.message);
      if (this.worker === w) this.worker = null;
      w.answer?.({ gone: 'I can’t reach Office on this PC' });
    });
    worker.unref?.();
    return w;
  }

  /** A thread within a call can't be ended; it ends as soon as it gets out of that. */
  abandon(w) {
    Atomics.store(w.stop, 0, 1);
    if (this.worker === w) this.worker = null;
    this.restarts++;
    w.worker.once('message', () => w.worker.terminate());
  }

  end() {
    clearTimeout(this.rest);
    if (this.worker) leave(this.worker.worker, this.worker.stop); // it may be within a call to Word just now
    this.worker = null;
  }
}

module.exports = { Helper };
