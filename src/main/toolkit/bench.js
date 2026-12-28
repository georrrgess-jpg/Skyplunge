'use strict';
// Where the heavy work is done: a worker of its own for each job, which is gone when the job is over or stopped.
const path = require('path');
const { Worker } = require('worker_threads');

/**
 * @param helpers { shrink(args) } what the worker asks for on the way
 * @returns run(act, args, { signal, report })
 */
module.exports = (helpers = {}) => (act, args = {}, { signal, report = () => {}, choose } = {}) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(Object.assign(new Error('stopped'), { code: 'aborted' }));
  const worker = new Worker(path.join(__dirname, 'worker.js'), { resourceLimits: { maxOldGenerationSizeMb: 3072 } });
  const over = (fn, v) => {
    signal?.removeEventListener('abort', stop);
    worker.removeAllListeners();
    worker.on('error', () => {}); // whatever still comes while it ends
    worker.terminate();
    fn(v);
  };
  const stop = () => over(reject, Object.assign(new Error('stopped'), { code: 'aborted' }));
  signal?.addEventListener('abort', stop, { once: true });
  worker.on('message', async (m) => {
    if (m.report) return report(...m.report);
    if (m.ask) {
      if (m.name === 'choose') {
        // Keep the source PDF open while the user chooses. No unchecked
        // pages are rendered and a changed source cannot replace this one.
        try {
          const value = await choose(m.args);
          if (!signal?.aborted) worker.postMessage({ answer: m.ask, value });
        } catch (error) { over(reject, error); }
        return;
      }
      const back = await Promise.resolve().then(() => { if (!Object.hasOwn(helpers, m.name)) throw new Error('unknown'); return helpers[m.name](m.args); }).then((value) => ({ value }), (e) => ({ error: e.message || 'failed' }));
      return worker.postMessage({ answer: m.ask, ...back });
    }
    over(...(m.error === undefined ? [resolve, m.value] : [reject, Object.assign(new Error(m.error), { code: m.code, said: m.said })]));
  });
  worker.on('error', (e) => over(reject, /heap|memory/i.test(e.message) ? Object.assign(new Error('it is too large for the memory of this PC'), { said: true }) : e));
  worker.on('exit', () => over(reject, new Error('the work ended too early')));
  worker.postMessage({ act, args });
});
