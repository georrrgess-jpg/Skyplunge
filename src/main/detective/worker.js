'use strict';
// Only structured messages enter this worker. The parser receives selected bytes,
// never a file path. No dynamic modules or commands come from a question.
const { workerData, parentPort } = require('node:worker_threads');
const { engine } = require('./engine');
const { catalog } = require('./catalog');
let engineHere;
parentPort.on('message', (message) => {
  try {
    if (message.open) {
      const input = catalog(workerData);
      workerData.length = 0;
      engineHere = engine(input);
      parentPort.postMessage({ value: { report: engineHere.report, schema: engineHere.schema } });
    } else {
      parentPort.postMessage({ value: engineHere.answer(message.plan) });
    }
  } catch (error) {
    const message = error.code?.startsWith('ERR_SQLITE') ? 'I couldn’t safely run that question. Try a simpler comparison.' :
      error.message.length > 300 ? 'I couldn’t read this table. Try saving it again as a CSV.' : error.message;
    parentPort.postMessage({ error: message });
  }
});
