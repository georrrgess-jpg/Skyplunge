'use strict';
// No desktop, file or network handles in this thread. Errors shown outside it
// must not include a parser message with a name, a path or part of an answer.
const { workerData: { op, data }, parentPort } = require('node:worker_threads');

(async () => {
  const worker = op === 'locate' ? require('./doc-layout') : require('./doc-pdf');
  const value = await worker[op](data);
  parentPort.postMessage({ value }, value instanceof Uint8Array ? [value.buffer] : []);
})().catch((e) => {
  parentPort.postMessage({ error: e.shown ? e.message : 'I can’t read this form. Choose a plain PDF or a clear scan.' });
});
