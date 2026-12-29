'use strict';
// Reproduce the caption-only comparison on the same index with the unchanged
// photos-bench.js driver. Run as a Node preload, see photos-pairs-bench.md.
require('./own-home');
const path = require('node:path');
const { Worker, isMainThread } = require('node:worker_threads');

if (isMainThread) {
  const rig = require('./photos-rig'), spawn = rig.spawn;
  // The rig supplies its own worker arguments, so the search worker needs
  // this preload explicitly. Leave image decoding and indexing alone.
  rig.spawn = (name) => name === 'worker'
    ? new Worker(path.resolve(__dirname, '../src/main/photos/worker.js'), { execArgv: ['--require', __filename] })
    : spawn(name);
} else {
  const { Finder } = require('../src/main/photos/find');
  Finder.prototype.rankPair = async (_, score) => score;
}
