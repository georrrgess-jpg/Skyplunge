'use strict';
// Check the same path for a read, a refresh or a saved document's identity.
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');

class UnsafeFile extends Error {}
const local = () => { throw new UnsafeFile('Choose a local file on this PC.'); };
const linked = () => { throw new UnsafeFile('Choose a local copy outside linked or synced folders.'); };
const regular = () => { throw new UnsafeFile('Choose a regular document file.'); };
const copy = () => { throw new UnsafeFile('Save a local copy of this file first.'); };

// Reject aliases, device names and alternate streams before resolving anything.
// A saved path can come back on a different drive mapping after a restart.
function assertLocalPath(file) {
  const win = process.platform === 'win32';
  if (typeof file !== 'string' || file.length > 32767 || /[\0-\x1f\p{Cs}]/u.test(file)) local();
  if (win ? !/^[a-z]:[\\/]/i.test(file) : !/^\/[^\\/]/.test(file)) local();
  const names = file.slice(win ? 3 : 1).split(win ? /[\\/]/ : '/');
  if (names.length > 256) local(); // Bound the number of folder checks per saved row.
  for (const name of names) {
    if (!name || name === '.' || name === '..' || name.includes(':')) local();
    if (win && (/[<>?"*|]|[. ]$/.test(name) ||
        /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/i.test(name))) local();
  }
  return names;
}

let driveType, attributes;
async function checkDrive(root) {
  try {
    if (!driveType) {
      const kernel = require('koffi').load('kernel32.dll');
      attributes = promisify(kernel.func('uint32 __stdcall GetFileAttributesW(str16 path)').async);
      driveType = promisify(kernel.func('uint32 __stdcall GetDriveTypeW(str16 root)').async);
    }
    // Cache the bindings only. Accept removable, fixed, optical and RAM drives.
    if ([2, 3, 5, 6].includes(await driveType(root))) return;
  } catch {} // An unavailable drive check must not permit a read.
  local();
}

// Some reparse points and cloud placeholders don't look like links to Node.
async function checkAttributes(at, folder) {
  const flags = await attributes(path.win32.toNamespacedPath(at)).catch(local);
  if (flags === 0xffffffff) {
    const { code } = await fs.lstat(at).catch((e) => e); // 'ENOENT' when it is gone: some have better words for that
    throw Object.assign(new UnsafeFile('The file could not be found or opened. Choose it again.'), { code });
  }
  if (flags & (0x1000 | 0x40000 | 0x400000)) copy(); // Offline or recall on open/data access.
  if (flags & 0x400) linked();
  if (folder && !(flags & 0x10)) regular();
}

// Also used before creating a new private document. The leaf may not exist
// yet, but every directory leading to it must already exist on this device.
async function safeParent(file, signal) {
  signal?.throwIfAborted();
  const names = assertLocalPath(file);
  const win = process.platform === 'win32';
  const leaf = names.pop(), sep = win ? '\\' : '/';
  let at = win ? file.slice(0, 2) : '';
  if (win) await checkDrive(at + '\\');
  // A full-path lstat would already follow a linked ancestor, even if we
  // stopped before opening the file. Ask about each parent in turn.
  for (const name of names) {
    signal?.throwIfAborted();
    at += sep + name;
    if (win) await checkAttributes(at, true);
    else {
      const stat = await fs.lstat(at);
      if (stat.isSymbolicLink()) linked();
      if (!stat.isDirectory()) regular();
    }
  }
  signal?.throwIfAborted();
  return at + sep + leaf;
}

async function safeStat(file, signal) {
  const at = await safeParent(file, signal);
  const win = process.platform === 'win32';
  if (win) await checkAttributes(at, false);
  signal?.throwIfAborted();
  const stat = await fs.lstat(at, { bigint: true });
  if (stat.isSymbolicLink()) linked();
  if (!stat.isFile()) regular();
  if (win && stat.blocks === 0n && stat.size > 4096) copy();
  return stat;
}
module.exports = { assertLocalPath, safeParent, safeStat, UnsafeFile };
