'use strict';
// Holds one workbook in a thread of its own, so that Bob's bar goes on moving while a large one is read. Ending the
// thread is how a job is stopped, and how everything about the workbook is forgotten.
const { parentPort, workerData } = require('node:worker_threads');
const { Session } = require('./session');
const { packet } = require('./plain');

let session;
const DO = {
  links() { return session.links(); },
  examine: ({ links }) => session.examine(links),
  map: ({ n, id }) => session.map(n, id), explain: ({ n }) => session.explain(n), why: ({ n, at }) => session.why(n, at), find: ({ words }) => session.find(words),
  step: ({ id, option, own }) => session.step(id, option, own), accept: ({ id, option, own }) => session.accept(id, option, own), undo: ({ id }) => session.undo(id), progress: () => session.progress(),
  save: () => session.save(), packet: ({ ids }) => packet(session, ids),
};
parentPort.on('message', ({ id, name, args }) => {
  try {
    if (name === 'open') { session = new Session(Buffer.from(workerData.data), workerData.kind, { file: workerData.file }); parentPort.postMessage({ id, value: session.links() }); return; }
    const value = DO[name](args || {});
    parentPort.postMessage({ id, value });
  } catch (e) {
    parentPort.postMessage({ id, error: e.said ? e.message : /password|damaged/.test(e.message) ? `I can’t read this file: ${e.message}.` : 'I couldn’t read this workbook. Open it in Excel, save it once more as .xlsx, and try again.' });
  }
});
