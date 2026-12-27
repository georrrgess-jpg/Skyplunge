'use strict';
// Some native promises and test adapters cannot be cancelled. Stop waiting
// immediately and consume a late reply, without starting the next operation.
async function untilStopped(signal, start) {
  if (!signal) return start();
  signal.throwIfAborted();
  let cancel;
  try {
    const value = await new Promise((resolve, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
      Promise.resolve(start()).then(resolve, reject);
    });
    signal.throwIfAborted();
    return value;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

module.exports = { untilStopped };
