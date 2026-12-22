'use strict';
// Tracing takes half a second of arithmetic; here it does not hold up the mouse.
const { parentPort } = require('worker_threads');
const { trace } = require('./trace');

parentPort.on('message', ({ job, image, options }) => {
  try {
    parentPort.postMessage({ job, value: trace(image, options) });
  } catch (e) {
    parentPort.postMessage({ job, error: e.message });
  }
});
