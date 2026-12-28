'use strict';
// Holds one document with its comments in a thread of its own. Ending the thread forgets all of it.
const { parentPort, workerData } = require('node:worker_threads');
const { Session } = require('./session');
const docx = require('./docx');
const pdf = require('./pdf');

let session;
const DO = {
  async open() {
    const bytes = Buffer.from(workerData.data), { kind } = workerData;
    session = new Session(kind === 'pdf' ? await pdf.read(bytes) : docx.read(bytes), { bytes: kind === 'pdf' ? null : bytes, kind });
    return { ...session.view(), bare: session.doc.bare || 0 };
  },
  view: () => session.view(),
  packet({ style, only, extra }) { session.style = style || ''; const { payload, left } = session.packet(only, extra); return { payload, left }; },
  sort({ answer }) { const n = session.sort(answer); return { n, view: session.view() }; },
  version({ id, answer, said }) { const d = session.version(id, answer, said); return d ? session.view() : null; },
  decide({ id, ...how }) { session.decide(id, how); return session.view(); },
  all({ ids }) { const done = session.all(ids); return { done, view: session.view() }; },
  back({ ids }) { for (const id of ids) session.decide(id, { state: 'open' }); return session.view(); },
  save: ({ author }) => session.save({ author }),
  /** The text beside the list, a stretch at a time. */
  text({ from = 0, most = 400 }) { return { rows: session.doc.rows.slice(from, from + most).map((r) => ({ i: r.i, text: r.text, page: r.page })), all: session.doc.rows.length }; },
};
parentPort.on('message', async ({ id, name, args }) => {
  try { parentPort.postMessage({ id, value: await DO[name](args || {}) }); } catch (e) {
    parentPort.postMessage({ id, error: e.said ? e.message : 'Something in this document is unusual, and I could not go on. Your file is as it was.' });
  }
});
