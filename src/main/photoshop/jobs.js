'use strict';
// One call into Photoshop: finds the program, has it run the text from ./script.js and reads the answer. There is only ever
// one Photoshop, so asking Windows for it while it runs gives that one and never opens a second.
const { ComError } = require('../office/com-error');

const PROGID = 'Photoshop.Application';
const QUIET = 1; // psNeverShowDebugger: a mistake comes back as an error and opens no window

function attach(com, { windows = false, start = false }) {
  if (!com.clsid(PROGID)) throw new ComError('missing', 'Photoshop is not installed');
  const app = com.running(PROGID);
  if (app) return app;
  if (!windows && !start) throw new ComError('closed', 'Photoshop is not open');
  return com.start(PROGID);
}

/** @param job { code, windows: whether a window of it is there, start: whether it may be started } */
function perform(com, job) {
  let got;
  try {
    got = attach(com, job).get('DoJavaScript', job.code, undefined, QUIET);
  } catch (e) {
    if (e.code === 'busy') throw new ComError('busy', 'Photoshop is busy, perhaps with an open dialog, a crop or words being typed; finish that first', e.number);
    throw e;
  }
  try {
    return JSON.parse(got);
  } catch {
    throw new ComError('failed', 'Photoshop gave no answer that I can read');
  }
}

module.exports = { perform, PROGID };
