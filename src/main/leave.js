'use strict';
// How a thread that talks to Windows is let go. Ending it from outside is not safe: when that hits it within a call to
// Windows, all of Bob goes down with it. So it gets a sign, looks at that before each job, does nothing of what is still in
// line and ends by itself.
/** @returns the sign to hand to a new thread, as workerData: { stop } */
const sign = () => new Int32Array(new SharedArrayBuffer(4));

function leave(worker, stop) {
  Atomics.store(stop, 0, 1);
  worker.postMessage({}); // so that one that has nothing to do looks as well
}

/** In the thread, between two jobs: ends it when it has been let go. @returns whether it does */
function left(data) {
  if (!data?.stop || !Atomics.load(data.stop, 0)) return false;
  process.exit();
  return true;
}

module.exports = { sign, leave, left };
