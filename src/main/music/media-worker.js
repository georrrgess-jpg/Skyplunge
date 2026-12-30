'use strict';
// A thread of its own for the media controls of Windows, as a program that hangs can make them hang too.
const { parentPort, workerData } = require('worker_threads');
const { left } = require('../leave');

let media = null, why = '';
try {
  media = require('./winrt');
  media.start();
} catch (e) {
  [media, why] = [null, e.message];
}

const JOBS = { sessions: () => media.sessions(), act: (m) => media.act(m.app, m.deed, m.value) };
parentPort.on('message', (m) => {
  if (left(workerData, () => media?.end())) return;
  let result = null, error;
  try {
    if (media) result = JOBS[m.kind](m);
  } catch (e) {
    error = e.message;
    media.reset(); // the service behind it may have started anew
  }
  parentPort.postMessage({ id: m.id, result, error });
});
parentPort.postMessage({ ready: !!media, error: why });
