'use strict';
// Where the text is looked at: a thread of its own, so that neither typing nor Bob waits for it. It keeps no text.
const { parentPort } = require('node:worker_threads');
const { check } = require('./check');
const { read } = require('./dictionaries');

let speller = null;
parentPort.on('message', ({ n, load, text, caret, now, people, mine, never }) => {
  try {
    if (load) { speller = load.length ? read(load) : null; return parentPort.postMessage({ n, ok: true }); }
    const known = new Set(mine), not = new Set(never);
    const marks = check(text, speller, { caret, now: new Date(now), people, mine: (w) => known.has(w), never: ({ kind, words }) => not.has(`${kind}:${words.toLowerCase()}`) });
    parentPort.postMessage({ n, marks });
  } catch (e) { parentPort.postMessage({ n, error: e.message }); }
});
