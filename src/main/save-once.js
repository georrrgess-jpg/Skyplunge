'use strict';
// Publish a finished download or export beside older versions. Only a byte-for-byte
// match under the requested name (or one of its numbered copies) is a retry.
const fs = require('fs/promises');
const { constants } = require('fs');
const path = require('path');
const { key } = require('./undo/where');
const { write } = require('./safe-file');

const pending = new Map();
const BLOCK = 256 * 1024;

// Two renders can include different timestamps for exactly the same input.
// Share work only while it is running, never trust an old path after completion.
function shareExports() {
  const jobs = new Map();
  return (input, make) => {
    if (jobs.has(input)) return jobs.get(input);
    const job = Promise.resolve().then(make).finally(() => jobs.delete(input));
    jobs.set(input, job);
    return job;
  };
}

// A second writer must see the first one's finished file, including on drives
// where the exclusive copy below takes a while. A failed save never blocks a retry.
function inTurn(dir, run) {
  const id = key(path.resolve(dir));
  const next = (pending.get(id) || Promise.resolve()).catch(() => {}).then(run).finally(() => {
    if (pending.get(id) === next) pending.delete(id);
  });
  pending.set(id, next);
  return next;
}

const unchanged = (a, b) => b.isFile() && a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeNs === b.mtimeNs && a.ctimeNs === b.ctimeNs;
const stat = (file) => fs.lstat(file, { bigint: true });

// A download can be gigabytes. Neither its size, a name nor a cached timestamp
// is enough to identify it. Don't follow links, or reuse a file changed as we read it.
async function identical(file, source, size) {
  let left, right;
  try {
    const was = await stat(file);
    if (!was.isFile() || Number(was.size) !== size) return false;
    const from = typeof source === 'string' ? await stat(source) : null;
    if (from ? !from.isFile() || from.size !== was.size : source.length !== size) return false;
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW || 0);
    left = await fs.open(file, flags);
    if (!unchanged(was, await left.stat({ bigint: true }))) return false;
    if (from) {
      right = await fs.open(source, flags);
      if (!unchanged(from, await right.stat({ bigint: true }))) return false;
    }
    const a = Buffer.allocUnsafe(Math.min(size, BLOCK)), b = right && Buffer.allocUnsafe(a.length);
    for (let i = 0; i < size; i += BLOCK) {
      const n = Math.min(BLOCK, size - i);
      if ((await left.read(a, 0, n, i)).bytesRead !== n) return false;
      if (right && (await right.read(b, 0, n, i)).bytesRead !== n) return false;
      if (!a.subarray(0, n).equals(right ? b.subarray(0, n) : source.subarray(i, i + n))) return false;
    }
    return unchanged(was, await stat(file)) && (!from || unchanged(from, await stat(source)));
  } catch {
    return false; // locked or inaccessible: preserve it and save the new version separately
  } finally {
    await Promise.all([left?.close(), right?.close()]);
  }
}

async function put(source, to) {
  try {
    await fs.link(source, to); // atomic, never replaces, preserves the Windows download mark
  } catch (e) {
    if (!['EXDEV', 'ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'ENOSYS', 'EINVAL'].includes(e.code)) throw e;
    await fs.copyFile(source, to, constants.COPYFILE_EXCL);
  }
}

// A private directory keeps partial files out of the way of watchers and other
// writers. Only remove our own known files, never a directory's contents wholesale.
async function discard(file) {
  await fs.unlink(file).catch(() => {});
  await fs.rmdir(path.dirname(file)).catch(() => {});
}

const root = (name) => name.replace(/ \(\d{1,3}\)$/, ''); // keep years, as in "Report (2025)"

async function finish(wanted, source, { download = false, check, before, checkDestination } = {}) {
  const { dir, name, ext, base } = path.parse(wanted);
  const size = typeof source === 'string' ? (await fs.lstat(source)).size : source.length;
  return inTurn(dir, async () => {
    if (checkDestination) await checkDestination(wanted);
    check?.();
    const files = await fs.readdir(dir);
    const stem = download ? root(name) : name;
    const matches = files.filter((f) => {
      const p = path.parse(f);
      return key(p.ext) === key(ext) && (key(p.name) === key(stem) || key(root(p.name)) === key(stem));
    });
    const taken = new Set(files.map(key));
    // Prefer the exact requested path when older duplicate copies already exist.
    matches.sort((a, b) => Number(key(b) === key(base)) - Number(key(a) === key(base)));
    for (const f of matches) {
      const file = path.join(dir, f);
      if (checkDestination) await checkDestination(file, true);
      if (await identical(file, source, size)) return { file, reused: true };
    }
    let tmp;
    try {
      if (typeof source !== 'string') {
        if (checkDestination) await checkDestination(wanted);
        tmp = path.join(await fs.mkdtemp(path.join(dir, '.bob-')), 'save.part');
        if (checkDestination) await checkDestination(tmp);
        await write(tmp, source);
      }
      for (let n = 1; n < 1000; n++) {
        const leaf = n === 1 ? base : `${stem} (${n})${ext}`;
        if (taken.has(key(leaf))) continue;
        const file = path.join(dir, leaf);
        if (checkDestination) await checkDestination(file);
        check?.();
        const failed = before?.(file);
        try {
          await put(tmp || source, file);
          return { file, reused: false };
        } catch (e) {
          failed?.();
          if (e.code !== 'EEXIST') throw e;
          if (checkDestination) await checkDestination(file, true);
          if (await identical(file, source, size)) return { file, reused: true };
        }
      }
      throw new Error('There are too many files with that name.');
    } finally {
      if (tmp) {
        await fs.unlink(tmp + '.new').catch(() => {});
        await discard(tmp);
      }
    }
  });
}

async function saveNew(wanted, bytes, options) {
  const data = typeof bytes === 'string' ? Buffer.from(bytes) : bytes;
  // Private exports require an existing, verified destination. Check it in
  // the queue, before any filesystem access, then again as the copy is made.
  if (!options?.checkDestination) await fs.mkdir(path.dirname(wanted), { recursive: true });
  return finish(wanted, data, options);
}

/** The caller provides a completed file in its own temporary directory. */
async function publish(wanted, tmp, options) {
  try {
    if (!(await fs.lstat(tmp)).isFile()) throw new Error('The download did not finish.');
    return await finish(wanted, tmp, options);
  } finally {
    await discard(tmp);
  }
}

// Some exporters choose their own filename. They write in an empty directory so
// the same comparison and exclusive publish apply to those results too.
async function saveExport(dir, make) {
  await fs.mkdir(dir, { recursive: true });
  const stage = await fs.mkdtemp(path.join(dir, '.bob-'));
  try {
    const tmp = await make(stage);
    if (path.dirname(tmp) !== stage) throw new Error('The export is outside its temporary folder.');
    return (await publish(path.join(dir, path.basename(tmp)), tmp)).file;
  } finally {
    await fs.rmdir(stage).catch(() => {});
  }
}

module.exports = { saveNew, saveExport, shareExports, publish, discard, identical };
