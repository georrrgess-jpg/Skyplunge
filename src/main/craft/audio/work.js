'use strict';
// The long sums over a recording, in a thread of their own, so that Bob goes on listening while an hour of sound is worked on.
// One order { do: 'measure' | 'master' | 'beats' | 'mix', … } gives one answer; everything goes from file to file.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

if (isMainThread || !workerData?.bobSound) {
  /** @returns the answer. Rejects with "stopped" when the signal says so */
  const work = (order, { signal, step } = {}) => new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error('stopped'));
    const w = new Worker(__filename, { workerData: { bobSound: order }, resourceLimits: { maxOldGenerationSizeMb: 1024 } });
    const over = (f, x) => { signal?.removeEventListener('abort', stop); w.terminate(); f(x); }, stop = () => over(reject, new Error('stopped'));
    signal?.addEventListener('abort', stop, { once: true });
    w.on('message', (m) => (m.step ? step?.(m.step) : m.error ? over(reject, Object.assign(new Error(m.error), { said: m.said, mend: m.mend })) : over(resolve, m.answer)));
    w.on('error', (e) => over(reject, /memory/i.test(e.message) ? Object.assign(new Error('That recording is too large for the memory of this PC.'), { said: true }) : e));
  });
  module.exports = { work };
} else {
  const orders = require('./orders');
  try {
    const order = workerData.bobSound;
    Promise.resolve(orders[order.do](order, (text) => parentPort.postMessage({ step: text }))).then((answer) => parentPort.postMessage({ answer }), fail);
  } catch (e) { fail(e); }
  function fail(e) { parentPort.postMessage({ error: e.message || String(e), said: !!e.said, mend: !!e.mend }); }
}
