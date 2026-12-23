'use strict';
// A look at the set: the desktop as it stands before the camera runs, and one short trial.
module.exports = require('./film/rig')({
  name: 'look', look: true, scale: 1,
  async setup(k) {
    console.log(JSON.stringify(k.raw.listWindows().slice(0, 6)));
  },
  async play(k) {
    await k.job('Write a note', ['open notepad\nexpect Notepad | Untitled\nwrite Hello from a real Windows desktop.\ndone There you go.\n']);
  },
});
