'use strict';
// How a thread that talks to Windows is let go. Ending it from outside is not safe: when that hits it within a call to
// Windows, all of Bob goes down with it. So it gets a sign, looks at that before each job, does nothing of what is still in
// line and ends by itself. Closing Bob ends every thread that is left, so he waits a moment for these ones first.
const PATIENCE = 1500; // ms; one that hangs in a call to a program that does not answer must not keep him from closing

/** @returns the sign to hand to a new thread, as workerData: { stop } */
const sign = () => new Int32Array(new SharedArrayBuffer(4));

function leave(worker, stop) {
  Atomics.store(stop, 0, 1);
  worker.postMessage({}); // so that one that has nothing to do looks as well
}

/** In the thread, between two jobs: ends it when it has been let go. @param bye what it gives back to Windows before  @returns whether it does */
function left(data, bye) {
  if (!data?.stop || !Atomics.load(data.stop, 0)) return false;
  try {
    bye?.();
  } catch {} // it goes all the same
  process.exit();
  return true;
}

let closing = false;
const threads = new Map(); // every thread that is within Windows now and then, and how it is asked to go
/** Has farewell() wait for this thread. @param ask how it is asked to end, more than once if need be  @returns the thread */
function known(worker, ask = () => worker.postMessage('stop')) {
  threads.set(worker, ask);
  worker.once('exit', () => threads.delete(worker));
  if (closing) ask(); // too late for a new one
  return worker;
}
const inside = () => threads.size;
const askAll = () => threads.forEach((ask) => {
  try {
    ask();
  } catch {} // it is gone already
});

/** Asks all of them to go, and waits until they have, but no longer than `ms`. @returns how many are still within a call */
async function farewell(ms = PATIENCE) {
  closing = true;
  askAll();
  let timer;
  const gone = [...threads.keys()].map((w) => new Promise((done) => w.once('exit', done)));
  await Promise.race([Promise.all(gone), new Promise((done) => (timer = setTimeout(done, ms)))]);
  clearTimeout(timer);
  return threads.size;
}

/**
 * What app.on('before-quit') does about them. Without such a thread he closes at once, as any app does.
 * @param over () => Windows itself is being closed: then nothing may be held up
 * @param end (hung) closes him, `hung` threads being still within a call
 */
function parting({ end, over = () => false, ms = PATIENCE }) {
  let waiting = false;
  return (event) => {
    if (over()) return askAll();
    if (!waiting && !inside()) return undefined;
    event.preventDefault();
    if (waiting) return undefined; // he is on his way
    waiting = true;
    return farewell(ms).then(end, () => end(inside()));
  };
}

module.exports = { sign, leave, left, known, farewell, parting, inside, askAll };
