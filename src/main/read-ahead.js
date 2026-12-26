'use strict';
// While the model thinks, what is in the window in front is read, as the next command nearly always needs it. Nothing
// is touched or changed by that. It is thrown away as soon as anything has been done, see `fresh` in aim.js.
const FIRST_MS = 450, EVERY_MS = 850, TIMES = 3; // answers seldom begin earlier; and what was read a while ago no longer counts

/** @returns a function that ends it, for when the first line is there */
function readAhead(bob, signal) {
  if (!bob.uia.outline) return () => {};
  let timer = null, times = 0;
  const stop = () => clearTimeout(timer);
  const read = () => {
    if (signal.aborted) return;
    const w = bob.front();
    if (w) Promise.resolve(bob.uia.outline(w.id, { patience: 300 })).catch(() => {});
    if (++times < TIMES) timer = setTimeout(read, EVERY_MS);
  };
  timer = setTimeout(read, FIRST_MS);
  return stop;
}

module.exports = { readAhead };
