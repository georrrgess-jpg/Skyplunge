'use strict';
// Looks at photos, in a process of its own with the lowest priority. It keeps nothing and knows no file names: dots come
// in, directions go out. When the user comes back it is simply ended, which stops it in the middle of a sum.
const os = require('os');
const { Sight } = require('./net');

const port = process.parentPort || require('worker_threads').parentPort;
try {
  if (process.parentPort) os.setPriority(os.constants.priority.PRIORITY_LOW);
} catch {}

let sight = null, faces = null;
const DO = {
  async see({ dir, views }) {
    sight ||= await Sight.open(dir);
    return sight.see(views);
  },
  async faces({ dir, big }) {
    faces ||= await require('./faces-net').Finder.open(dir);
    return faces.find(big);
  },
};

port.on('message', async (e) => {
  const { requestId, act, wish } = e.data || e;
  try {
    port.postMessage({ requestId, value: await DO[act](wish) });
  } catch (err) {
    port.postMessage({ requestId, error: err.message });
  }
});
