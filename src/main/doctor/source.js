'use strict';
// One file that somebody chose, read once and never written to, and a changed copy that goes beside it. The spreadsheet
// check and the comments use the same.
const path = require('node:path');
const { safeStat, safeParent } = require('../evidence/local');
const { saveNew } = require('../save-once');
const { bytes, current, stamp } = require('../changes/read');

const kindOf = (file) => path.extname(file).slice(1).toLowerCase();
async function local(file, { kinds, most, wrong }, signal) {
  const kind = kindOf(file);
  if (!kinds.includes(kind)) throw Error(wrong(kind));
  const stat = await safeStat(file, signal);
  if (!stat.size) throw Error('That file is empty.');
  if (stat.size > most << 20) throw Error(`That file is larger than ${most} MB. That is too much for me at once.`);
  return { file, name: path.basename(file), kind, stamp: stamp(stat), folder: path.dirname(file) };
}
/** Writes the copy under a name of its own. The file it comes from is never the target, whatever was chosen. */
async function save(source, destination, data, { signal, check }) {
  const checkDestination = async (file, exists) => {
    if (source.file && source.file.toLowerCase() === file.toLowerCase()) throw Error('Choose another name, so that your file stays as it is.');
    exists ? await safeStat(file, signal) : await safeParent(file, signal);
  };
  await checkDestination(destination);
  return saveNew(destination, data, { checkDestination, check: () => { signal.throwIfAborted(); check(true); } });
}
/** What a person gets to read when something about a file goes wrong. */
function plainly(err, stopped) {
  if (err.code && /^E[A-Z]+$/.test(err.code)) return Error('I can’t open that file. Close it in other programs, or choose a copy on this PC.');
  return stopped ? Error('Stopped. Your file is as it was.') : err;
}
module.exports = { local, bytes, current, save, kindOf, plainly };
