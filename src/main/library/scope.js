'use strict';
// Shared by the scanner and the foreground checks against an older index.
const path = require('path');
const fs = require('fs');

const key = (name) => process.platform === 'win32' ? name.toLowerCase() : name;
const under = (file, dir) => key(file).startsWith(key(dir.endsWith(path.sep) ? dir : dir + path.sep));
const PRIVATE = /pass ?w(?:or)?ds?|passwort|recovery.?(?:codes?|keys?|phrase)|backup.?codes|seed.?phrase|private.?key|credentials|keepass|2fa/i;

/** Keep a reference for "open it", never the passage, title or search terms. */
const reference = ({ id, path, name, place, mtime }) => ({ id, path, name, place, mtime });

async function present(file, mtime) {
  if (!file) return false;
  const s = await fs.promises.lstat(file).catch(() => null);
  return !!s?.isFile() && (mtime == null || Math.abs(s.mtimeMs - mtime) <= 1);
}

/** A saved number can point at a different document after a rebuild. */
async function currentFile(library, p) {
  if (!p?.path || library.includes?.(p.path) === false) return null;
  if (library.path) {
    const file = await library.path(p.id, p.mtime);
    return file === p.path ? file : null;
  }
  // In-process readers have no worker to check the file for them.
  return (await present(p.path, p.mtime)) ? p.path : null;
}

module.exports = { key, under, PRIVATE, reference, present, currentFile };
