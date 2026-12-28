'use strict';
// One disposable thread per document. A slow parser must be stoppable even in a synchronous loop.
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { kindOf, canRead } = require('../library/extract');
const { assertLocalPath, safeStat, UnsafeFile } = require('./local');

const extensions = ['pdf', 'docx', 'docm', 'rtf', 'xlsx', 'xlsm', 'pptx', 'pptm', 'md', 'markdown', 'csv', 'tsv', 'txt'];
const stopped = () => Object.assign(new Error('Reading was stopped.'), { name: 'AbortError', code: 'aborted' });

async function readDocument(file, fields, { signal } = {}) {
  if (signal?.aborted) throw stopped();
  assertLocalPath(file);
  const kind = kindOf(file);
  if (!extensions.includes(kind) || !canRead(file)) throw new Error('I can’t read that kind of file for a table. PDF, Word, Excel, PowerPoint, CSV and text files work.');
  if (!Array.isArray(fields) || fields.length > 100 || fields.some((f) => typeof f !== 'string' || f.length > 220)) {
    throw new Error('Use up to 100 columns with short names.');
  }

  const worker = new Worker(path.join(__dirname, 'reader-worker.js'), {
    workerData: { file, kind, fields },
    resourceLimits: { maxOldGenerationSizeMb: 256 },
  });
  return new Promise((resolve, reject) => {
    const checking = new AbortController();
    let done = false;
    const finish = (error, result) => {
      if (done) return;
      done = true;
      checking.abort();
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.terminate().catch(() => {});
      if (error) reject(error);
      else resolve(result);
    };
    const stop = () => finish(stopped());
    const timer = setTimeout(() => finish(new Error('This file took too long to read. Try a smaller one.')), 30000);
    // Terminating a worker during native module initialization can crash the
    // process. Keep Windows checks here and only ever inspect the chosen path.
    worker.on('message', async ({ checkLocal, error, result }) => {
      if (done) return;
      if (!checkLocal) return finish(error && new Error(error), result);
      try {
        const stat = await safeStat(file, checking.signal);
        if (!done) worker.postMessage(stat);
      } catch (err) {
        finish(err instanceof UnsafeFile ? err : new Error(err?.code === 'ENOENT' ?
          'The file could not be found. Choose it again.' : 'This document could not be read. Check that it is accessible.'));
      }
    });
    worker.once('error', () => finish(new Error('I couldn’t finish reading this file. It may be too large or damaged.')));
    worker.once('exit', () => finish(new Error('I had to stop reading this file halfway. Try it again.')));
    signal?.addEventListener('abort', stop, { once: true });
  });
}

module.exports = { readDocument, extensions };
