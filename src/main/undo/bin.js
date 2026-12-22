'use strict';
// The Recycle Bin: putting something in, and getting that very thing out again.
// Windows keeps each file there as $R….ext, with a small $I….ext beside it that says
// where it came from and when. To get it out, the file goes back under its old name.
const fs = require('fs');
const path = require('path');
const { same } = require('./where');

const isWin = process.platform === 'win32';
const EPOCH = 11644473600000; // Windows counts from the year 1601

/** What a $I file says: { from, size, at } or null. */
function readNote(b) {
  if (b.length < 28) return null;
  const version = Number(b.readBigInt64LE(0));
  const at = Number(b.readBigInt64LE(16) / 10000n) - EPOCH, size = Number(b.readBigInt64LE(8));
  const text = version === 1 ? b.subarray(24, 24 + 520) : version === 2 ? b.subarray(28, 28 + b.readInt32LE(24) * 2) : null;
  return text && { from: text.toString('utf16le').replace(/\0[^]*$/, ''), size, at };
}

const bin = (module.exports = {
  /** Set by the part at the start, as only Electron can do this. */
  trash: async () => {
    throw new Error('the Recycle Bin cannot be reached');
  },
  /** Where the bins are that a file may be in: one for each user of its drive. Those of others cannot be read. */
  async places(file) {
    if (!isWin) return [path.join(process.env.XDG_DATA_HOME || path.join(require('os').homedir(), '.local', 'share'), 'Trash')];
    const root = path.join(path.parse(file).root, '$Recycle.Bin');
    return (await fs.promises.readdir(root).catch(() => [])).map((n) => path.join(root, n));
  },

  /** @returns { file, note, at } of what is in the bin from this place, the newest of them, or null */
  async find(from) {
    const hits = [];
    for (const dir of await bin.places(from)) {
      const names = await fs.promises.readdir(dir).catch(() => []);
      const windows = names.filter((n) => /^\$I/i.test(n));
      for (const n of windows) {
        const note = await fs.promises.readFile(path.join(dir, n)).then(readNote, () => null);
        if (note && same(note.from, from)) hits.push({ file: path.join(dir, n.replace(/^\$I/i, '$R')), note: path.join(dir, n), at: note.at });
      }
      if (isWin || windows.length) continue;
      // Linux, where Bob is only tried out.
      for (const n of await fs.promises.readdir(path.join(dir, 'info')).catch(() => [])) {
        const text = await fs.promises.readFile(path.join(dir, 'info', n), 'utf8').catch(() => '');
        const was = /^Path=(.+)$/m.exec(text)?.[1];
        if (was && decodeURIComponent(was) === from) hits.push({ file: path.join(dir, 'files', n.replace(/\.trashinfo$/, '')), note: path.join(dir, 'info', n), at: Date.parse(/^DeletionDate=(.+)$/m.exec(text)?.[1]) || 0 });
      }
    }
    return hits.sort((a, b) => b.at - a.at)[0] || null;
  },

  /** @returns where it is now, to be found again even when something of the same name follows it there */
  async put(file) {
    const name = path.basename(file);
    try {
      await bin.trash(file);
    } catch (e) {
      throw new Error(`“${name}” could not go to the Recycle Bin; it may be open in a program, or that drive has none`, { cause: e });
    }
    if (await fs.promises.lstat(file).catch(() => null)) throw new Error(`“${name}” is still there; it may be open in a program`);
    const at = await bin.find(file);
    return at && { file: at.file, note: at.note };
  },

  /** Whether it is still in there. */
  has: async (at) => !!at && !!(await fs.promises.lstat(at.file).catch(() => null)),

  /** Puts it back where it came from. Nothing may be there. */
  async out(at, to) {
    if (await fs.promises.lstat(to).catch(() => null)) throw new Error(`there is a “${path.basename(to)}” already`);
    await fs.promises.mkdir(path.dirname(to), { recursive: true });
    await fs.promises.rename(at.file, to);
    await fs.promises.unlink(at.note).catch(() => {}); // or the bin would go on showing something that is gone
  },
});
module.exports.readNote = readNote;
