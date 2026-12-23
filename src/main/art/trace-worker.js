'use strict';
// Tracing takes half a second of arithmetic, drawing after a picture up to two; here it does not hold up the mouse.
const { parentPort } = require('worker_threads');
const { trace } = require('./trace');
const { replicate } = require('./replicate');

parentPort.on('message', ({ job, image, options }) => {
  try {
    parentPort.postMessage({ job, value: (options?.after ? replicate : trace)(image, options) });
  } catch (e) {
    parentPort.postMessage({ job, error: e.message });
  }
});
