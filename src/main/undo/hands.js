'use strict';
// The few things that are ever done to a file, forwards and back. None of them can
// write over anything, and nothing is deleted for good: what goes, goes to the Recycle Bin.
const fs = require('fs');
const path = require('path');
const { look } = require('./pick');
const { key } = require('./where');
const bin = require('./bin');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HELD = new Set(['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY']);

/** What went wrong, in words for the user and the model. */
function plain(e, name) {
  if (HELD.has(e.code)) return `“${name}” is open in another program, or it may not be changed`;
  return { ENOSPC: 'the disk is full', ENOENT: `“${name}” is not there any more`, EEXIST: `there is a “${name}” already`, EROFS: 'that drive cannot be written to', ENAMETOOLONG: 'the name is too long' }[e.code] || e.message;
}
const told = (e, name) => Object.assign(new Error(plain(e, name)), { code: e.code });

/** A virus scanner or a preview may hold a file for a moment. */
async function patiently(fn, name) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!HELD.has(e.code) || i >= 3) throw told(e, name);
      await sleep(120 * (i + 1));
    }
  }
}

/** Whether something is called that already. */
const taken = async (to) => !!(await look(to));

/** Renames or moves. Between drives it is a copy, and the old one goes only once the new one is complete. @returns whether it was one */
async function move(from, to) {
  const was = await look(from), name = path.basename(from);
  if (!was) throw told({ code: 'ENOENT' }, name);
  if (from === to) return false;
  // "a.txt" may become "A.txt", which Windows takes for the same name.
  if (key(from) !== key(to) && (await taken(to))) throw told({ code: 'EEXIST' }, path.basename(to));
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  try {
    await patiently(() => fs.promises.rename(from, to), name);
    return false;
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    await copy(from, to);
    if (was.dir) await bin.put(from);
    else {
      const there = await look(to);
      if (there?.size !== was.size) throw new Error(`“${name}” did not arrive whole, so the old one stays`);
      await patiently(() => fs.promises.unlink(from), name);
    }
    return true;
  }
}

async function copy(from, to) {
  const was = await look(from), name = path.basename(from);
  if (!was) throw told({ code: 'ENOENT' }, name);
  if (await taken(to)) throw told({ code: 'EEXIST' }, path.basename(to));
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  if (was.dir) return patiently(() => fs.promises.cp(from, to, { recursive: true, force: false, errorOnExist: true, preserveTimestamps: true }), name);
  await patiently(() => fs.promises.copyFile(from, to, fs.constants.COPYFILE_EXCL), name);
  await fs.promises.utimes(to, new Date(), new Date(was.time)).catch(() => {});
}

/** "a.txt", or "a (2).txt" when that is there already. @param used names that are about to be given, as keys */
async function free(to, used = new Set()) {
  const { dir, name, ext } = path.parse(to);
  for (let n = 1; n < 1000; n++) {
    const p = n === 1 ? to : path.join(dir, `${name} (${n})${ext}`);
    if (!used.has(key(p)) && !(await taken(p))) return p;
  }
  throw new Error(`there are too many files called “${name}”`);
}

/** Makes a folder with those above it. @returns the ones that were not there, topmost first */
async function folder(dir) {
  const made = [];
  for (let d = dir; !(await look(d)); d = path.dirname(d)) made.unshift(d);
  await fs.promises.mkdir(dir, { recursive: true });
  return made;
}

/** What tells later whether a file is still as Bob left it. */
async function stamp(file) {
  const f = await look(file);
  return f && { size: f.size, time: f.time, id: f.id, ...(f.dir ? { dir: true } : {}) };
}
const unchanged = (now, then) => !!now && !!then && (now.dir ? !!then.dir : now.size === then.size && Math.abs(now.time - then.time) < 2);

module.exports = { move, copy, free, folder, stamp, unchanged, taken, plain, patiently, HELD };
