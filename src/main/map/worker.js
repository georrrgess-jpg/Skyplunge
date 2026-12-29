'use strict';
// A single snapshot per thread keeps scanning and clustering off the UI process.
const { Worker, workerData, parentPort } = require('node:worker_threads');

function snapshot(spec, signal) {
  signal.throwIfAborted();
  const worker = new Worker(__filename, { workerData: { map: spec }, resourceLimits: { maxOldGenerationSizeMb: 384 } });
  return new Promise((resolve, reject) => {
    const stop = () => finish(Error('Mapping stopped.'));
    const timer = setTimeout(() => finish(Error('That took too long. Try a smaller folder.')), 60000);
    let done = false;
    function finish(err, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      worker.terminate().catch(() => {});
      if (err) reject(err);
      else resolve(value);
    }
    signal.addEventListener('abort', stop, { once: true });
    worker.once('message', (result) => finish(null, result));
    worker.once('error', (err) => finish(Error(err.message.startsWith('I couldn’t find separate') ? err.message : 'I couldn’t read this selection. Check Your files and try again.')));
    worker.once('exit', () => finish(Error('Mapping stopped early. Try a smaller folder.')));
  });
}

if (workerData?.map) parentPort.postMessage(require('./sources').build(workerData.map));
module.exports = { snapshot };
