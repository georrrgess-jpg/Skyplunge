'use strict';
// Word parsing and map construction can be expensive. Keep indexing off the
// main thread and publish only a newly verified, still-current Word copy.
const path = require('node:path');
const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { safeStat, safeParent } = require('../evidence/local');
const { publish, discard } = require('../save-once');
const { compose } = require('./plan');

if (!isMainThread && workerData?.manuscript) {
  try {
    const map = require('./map').build(workerData.paragraphs);
    parentPort.postMessage({ map: { ...map, noticed: require('./notice').notice(map) } });
  }
  catch (e) { parentPort.postMessage({ error: e.message }); }
}

function index(paragraphs, signal) {
  signal?.throwIfAborted();
  return new Promise((resolve,reject) => {
    const worker = new Worker(__filename, { workerData: { manuscript: true, paragraphs }, resourceLimits: { maxOldGenerationSizeMb: 384 } });
    const end = (e, map) => {
      signal?.removeEventListener('abort', stop);
      clearTimeout(timer);
      worker.removeAllListeners('exit');
      worker.terminate().catch(() => {});
      if (e) reject(e);
      else resolve(map);
    };
    const stop = () => end(Error('Stopped reading.'));
    const failed = () => end(Error('That text is too long for me, or I can’t read it.'));
    const timer = setTimeout(failed, 45000);
    worker.once('message', ({ error, map }) => end(error && Error(error), map));
    worker.once('error', failed);
    worker.once('exit', failed);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

const stamp = async (file, signal) => {
  const s = await safeStat(file, signal);
  if (Number(s.size) > (64 << 20)) throw Error('Choose a file up to 64 MB.');
  return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join('/');
};
const changed = () => Error('The file was changed. Read it again and look at the new text.');
async function verify(source, signal) {
  if (await stamp(source.file,signal) !== source.stamp) throw changed();
  const hash = createHash('sha256').update(await fs.readFile(source.file,{ signal })).digest('hex');
  if (hash !== source.hash || await stamp(source.file,signal) !== source.stamp) throw changed();
}

async function open(file, signal) {
  if (typeof file !== 'string' || !/\.(?:docx|txt)$/i.test(file)) throw Error('Choose a Word document or a plain text file.');
  const before = await stamp(file,signal);
  const { paragraphs, sourceHash } = await require('../library/revisions').read(file,{ signal });
  signal.throwIfAborted();
  const map = await index(paragraphs,signal);
  if (before !== await stamp(file,signal)) throw changed();
  return { file, name: path.basename(file), hash: sourceHash, stamp: before, map };
}

/** @param steps the passes in their order, [{ map, edits, accepted }] */
async function exportCopy(source, destination, { allowProtected }, steps, signal, valid) {
  if (!steps.some((s) => s.edits.length)) throw Error('Include at least one change.');
  if (!/\.docx$/i.test(destination) || path.resolve(destination).toLowerCase() === path.resolve(source.file).toLowerCase()) throw Error('Choose a new Word file for the copy.');
  const check = () => { signal.throwIfAborted(); valid(); };
  const checkDestination = async (file, existing) => {
    await (existing ? safeStat : safeParent)(file,signal);
    check();
  };
  await checkDestination(destination);
  await verify(source,signal);
  check();
  const { changes, order, orderReason, acceptKinds } = compose(steps);
  const dir = await fs.mkdtemp(path.join(path.dirname(destination), '.bob-'));
  const staged = path.join(dir,'review.docx');
  let publishing = false;
  try {
    check();
    const result = await require('../library/revisions').write(source.file, staged, changes, {
      sourceHash: source.hash, allowProtected, acceptKinds, order, orderReason, signal,
    });
    if (!result?.verified || result.sourceHash !== source.hash || !result.changes || result.tracked + result.accepted !== result.changes)
      throw Error('The copy was not in order, so I didn’t save it. Your text is as it was.');
    await verify(source,signal);
    check();
    publishing = true; // publish owns staging cleanup, even on failure
    const saved = await publish(destination,staged,{ check, checkDestination });
    return { name: path.basename(saved.file), tracked: result.tracked, accepted: result.accepted, verified: true };
  } finally { if (!publishing) await discard(staged); }
}

module.exports = { index, stamp, verify, open, exportCopy };
