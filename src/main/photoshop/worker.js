'use strict';
// Talks to Photoshop in a thread of its own, as a filter can take minutes and an open dialog holds a call up until somebody
// closes it. ../office/helper.js gives the jobs and gives up on it when it has to.
const { parentPort, workerData } = require('worker_threads');
const { left } = require('../leave');
const { Com } = require('../office/com');
const { perform } = require('./jobs');

const com = new Com({ stop: workerData.stop, patience: 6000 });
parentPort.on('message', ({ id, ...job }) => {
  if (left(workerData, () => com.close())) return;
  let answer;
  try {
    answer = { result: perform(com, job) };
  } catch (e) {
    answer = { error: { code: e.code || 'failed', message: e.message, number: e.number } };
  } finally {
    com.release();
    Atomics.store(workerData.stop, 1, 1);
    Atomics.notify(workerData.stop, 1);
  }
  parentPort.postMessage({ id, ...answer });
});
