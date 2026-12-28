'use strict';
// Makes the networks out of the download, once, in a process of its own: it holds 180 MB in its hands for a second.
const port = process.parentPort || require('worker_threads').parentPort;
port.on('message', async (e) => {
  const { requestId, wish } = e.data || e;
  try {
    await require('./net').unpack(wish.from, wish.to);
    port.postMessage({ requestId, value: true });
  } catch (err) {
    port.postMessage({ requestId, error: err.message });
  }
});
