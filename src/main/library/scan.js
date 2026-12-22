'use strict';
// Which documents there are, in the user's own folders. Only names, times and
// sizes are looked at here, nothing is opened.
const fs = require('fs');
const path = require('path');
const { canRead } = require('./extract');

const DEEP = 9;
const MOST = 12000; // documents; the newest ones
// Folders full of what programs made, not people.
const SKIP = /^(?:\..*|\$.*|~.*|node_modules|bower_components|vendor|site-packages|__pycache__|v?env|dist|build|out|target|obj|bin|coverage|AppData|Application Data|Library|Program Files.*|Windows|System Volume Information|.*\.(?:app|photoslibrary|bundle))$/i;
// Nobody wants to be quoted from these.
const PRIVATE = /pass ?w(?:or)?ds?|passwort|recovery.?(?:codes?|keys?|phrase)|backup.?codes|seed.?phrase|private.?key|credentials|keepass|2fa/i;

/**
 * @returns { files: [{ file, root, mtime, size }], reached: roots that could be read, cloud: how many are only in the cloud }
 */
async function scan(roots, { pause = async () => {}, isWin = process.platform === 'win32', skip = [] } = {}) {
  const files = [], reached = [], seen = new Set();
  let cloud = 0;
  const left = new Set(skip);
  for (const root of roots) {
    let level = [root], ok = false;
    for (let deep = 0; level.length && deep < DEEP; deep++) {
      const next = [];
      for (const dir of level) {
        const real = isWin ? dir.toLowerCase() : dir;
        if (seen.has(real) || left.has(dir)) continue;
        seen.add(real);
        const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => null);
        if (!entries) continue;
        if (dir === root) ok = true;
        const docs = [];
        for (const e of entries) {
          const at = path.join(dir, e.name);
          let { isDir, isFile } = { isDir: e.isDirectory(), isFile: e.isFile() };
          // Folders of OneDrive can look like links, and only a closer look tells them from real ones, which could go in circles.
          if (e.isSymbolicLink()) {
            const s = isWin ? await fs.promises.lstat(at).catch(() => null) : null;
            [isDir, isFile] = [!!s?.isDirectory(), !!s?.isFile()];
          }
          if (isDir) !SKIP.test(e.name) && next.push(at);
          else if (isFile && canRead(e.name) && !/^(?:~\$|\.)/.test(e.name) && !PRIVATE.test(e.name)) docs.push(at);
        }
        for (let i = 0; i < docs.length; i += 32) {
          const stats = await Promise.all(docs.slice(i, i + 32).map((f) => fs.promises.stat(f).catch(() => null)));
          stats.forEach((s, j) => {
            if (!s?.size) return;
            // It would have to be fetched from the cloud first, for which nobody has asked.
            if (isWin && s.blocks === 0 && s.size > 4096) return void cloud++;
            files.push({ file: docs[i + j], root, mtime: Math.round(s.mtimeMs), size: s.size });
          });
        }
        await pause();
      }
      level = next;
    }
    if (ok) reached.push(root);
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return { files: files.slice(0, MOST), reached, cloud, more: Math.max(0, files.length - MOST) };
}

module.exports = { scan };
