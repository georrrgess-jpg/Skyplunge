'use strict';
// Tracing takes half a second of arithmetic, drawing after a picture up to two; here it does not hold up the mouse.
const { parentPort } = require('worker_threads');
const { trace } = require('./trace');
const { replicate } = require('./replicate');

/** For the mouse in a paint program: the strokes, or what is to be mended in those that are there. */
function mouse(image, { box, seen, ...options }) {
  const { planPicture, touchUp } = require('./mouse-plan');
  return seen ? touchUp(image, seen, box, options) : planPicture(image, box, options);
}

parentPort.on('message', ({ job, image, options }) => {
  try {
    parentPort.postMessage({ job, value: options?.mouse ? mouse(image, options.mouse) : (options?.after ? replicate : trace)(image, options) });
  } catch (e) {
    parentPort.postMessage({ job, error: e.message });
  }
});
