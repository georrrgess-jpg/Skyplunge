'use strict';
// Talks to the Office programs in a thread of its own, one job after the other, as any call can be held up
// by a dialog or a long calculation. ./helper.js gives up on it then and starts another.
const { parentPort, workerData } = require('worker_threads');
const { left } = require('../leave');
const { Com } = require('./com');
const { perform } = require('./jobs');

const com = new Com({ stop: workerData.stop });
parentPort.on('message', ({ id, ...job }) => {
  if (left(workerData, () => com.close())) return;
  let answer;
  try {
    answer = { result: perform(com, job) };
  } catch (e) {
    answer = { error: { code: e.code || 'failed', message: e.message, number: e.number } };
  } finally {
    com.release();
    // Whoever closes Bob waits for this a moment, so that no program is left without anybody to let go of it.
    Atomics.store(workerData.stop, 1, 1);
    Atomics.notify(workerData.stop, 1);
  }
  parentPort.postMessage({ id, ...answer });
});
