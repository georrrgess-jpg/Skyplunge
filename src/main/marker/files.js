'use strict';
// PDF and Word files, read and copied in a worker of their own: a paper of 200 pages must not hold Bob up.
const fs = require('node:fs/promises');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const KINDS = { '.pdf': 'pdf', '.docx': 'word' };
const LARGEST = 60 << 20;
const kindOf = (file) => KINDS[path.extname(String(file)).toLowerCase()] || '';

async function work({ kind, bytes, marks }) {
  const tool = kind === 'pdf' ? require('./pdf') : require('./word'), data = Buffer.from(bytes);
  if (kind === 'word') return marks ? tool.copy(data, marks) : strip(await tool.read(data));
  const read = await tool.read(data);
  return marks ? tool.copy(data, read.blocks, marks) : strip(read);
}
const strip = ({ blocks, ...more }) => ({ ...more, blocks: blocks.map(({ kind, text }) => ({ kind, text })) });

if (!isMainThread && workerData?.bobMarks) {
  work(workerData.bobMarks).then((result) => parentPort.postMessage({ result }), (e) => parentPort.postMessage({ error: e.message }));
}

function run(job, signal) {
  signal?.throwIfAborted();
  const worker = new Worker(__filename, { workerData: { bobMarks: job }, resourceLimits: { maxOldGenerationSizeMb: 512 } });
  return new Promise((resolve, reject) => {
    const stop = () => end(Object.assign(Error('Stopped.'), { name: 'AbortError' }));
    const timer = setTimeout(() => end(Error('That file takes too long to read.')), 90000);
    function end(error, value) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.terminate().catch(() => {});
      error ? reject(error) : resolve(value);
    }
    signal?.addEventListener('abort', stop, { once: true });
    worker.once('message', ({ error, result }) => end(error && Error(error), result));
    worker.once('error', () => end(Error('I couldn’t read that file.')));
    worker.once('exit', () => end(Error('I couldn’t read that file.')));
  });
}

async function load(file) {
  const kind = kindOf(file);
  if (!kind) throw Error('I can mark PDF and Word files (.docx).');
  const stat = await fs.stat(file).catch(() => { throw Error('I can’t open that file. Is it still there?'); });
  if (!stat.isFile() || !stat.size) throw Error('That file is empty.');
  if (stat.size > LARGEST) throw Error('That file is larger than 60 MB. Take a shorter one.');
  return { kind, bytes: await fs.readFile(file).catch(() => { throw Error('I can’t open that file. Close it in other programs first.'); }) };
}

/** @returns { kind, title, blocks, partly, scan } */
async function read(file, signal) {
  const it = await load(file);
  return { kind: it.kind, ...await run(it, signal) };
}

/** Real highlights in a copy beside the original, which stays as it is. @returns { file, count, signed } */
async function copy(file, marks, { signal, dir = path.dirname(file), save = require('../save-once').saveNew } = {}) {
  const it = await load(file), { bytes, count, signed } = await run({ ...it, marks }, signal), ext = path.extname(file);
  if (!count) throw Error('I couldn’t find the marked words in the file again, so I saved nothing.');
  signal?.throwIfAborted();
  const saved = await save(path.join(dir, path.basename(file, ext) + ' - marked' + ext), Buffer.from(bytes));
  return { file: typeof saved === 'string' ? saved : saved.file, count, signed };
}

module.exports = { read, copy, kindOf };
