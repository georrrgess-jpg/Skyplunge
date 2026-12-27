'use strict';
// Which documents there are, in the user's own folders. Only names, times and
// sizes are looked at here, nothing is opened.
const fs = require('fs');
const path = require('path');
const { canRead, PICTURE } = require('./extract');
const { PRIVATE } = require('./scope');

const DEEP = 9;
const MOST = 12000; // documents; the newest ones
const PICTURES = 3000; // the newest ones as well
const SMALL = 12 << 10, LARGE = 30 << 20; // an icon has no text worth looking for, and what is larger is no scan
// Folders full of what programs made, not people.
const SKIP = /^(?:\..*|\$.*|~.*|node_modules|bower_components|vendor|site-packages|__pycache__|v?env|dist|build|out|target|obj|bin|coverage|AppData|Application Data|Library|Program Files.*|Windows|System Volume Information|.*\.(?:app|photoslibrary|bundle))$/i;

/**
 * @param pictures whether there is a reader for them
 * @returns { files: [{ file, root, mtime, size, away: only in the cloud }], reached: roots that could be read, cloud: how many are only in the cloud }
 */
async function scan(roots, { pause = async () => {}, isWin = process.platform === 'win32', skip = [], pictures = false, cancelled = () => false } = {}) {
  const files = [], shots = [], reached = [], seen = new Set();
  let cloud = 0;
  const key = (dir) => isWin ? dir.toLowerCase() : dir;
  const left = new Set(skip.map(key));
  for (const root of roots) {
    let level = [root], ok = false;
    for (let deep = 0; level.length && deep < DEEP; deep++) {
      const next = [];
      for (const dir of level) {
        if (cancelled()) return {};
        const real = key(dir);
        if (seen.has(real) || left.has(real)) continue;
        seen.add(real);
        const entries = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => null);
        if (!entries) continue;
        if (dir === root) ok = true;
        const docs = [];
        for (const e of entries) {
          if (PRIVATE.test(e.name)) continue; // including a whole folder of passwords
          const at = path.join(dir, e.name);
          let { isDir, isFile } = { isDir: e.isDirectory(), isFile: e.isFile() };
          // Folders of OneDrive can look like links, and only a closer look tells them from real ones, which could go in circles.
          if (e.isSymbolicLink()) {
            const s = isWin ? await fs.promises.lstat(at).catch(() => null) : null;
            [isDir, isFile] = [!!s?.isDirectory(), !!s?.isFile()];
          }
          if (isDir) !SKIP.test(e.name) && next.push(at);
          else if (isFile && (canRead(e.name) || (pictures && PICTURE.test(e.name))) && !/^(?:~\$|\.)/.test(e.name)) docs.push(at);
        }
        for (let i = 0; i < docs.length; i += 32) {
          if (cancelled()) return {};
          const stats = await Promise.all(docs.slice(i, i + 32).map((f) => fs.promises.stat(f).catch(() => null)));
          stats.forEach((s, j) => {
            if (!s?.size) return;
            // It would have to be fetched from the cloud first, for which nobody has asked. A document is found by its name meanwhile.
            const shot = PICTURE.test(docs[i + j]), away = isWin && s.blocks === 0 && s.size > 4096;
            if (away) cloud++;
            if (away && shot) return;
            if (!shot || (s.size >= SMALL && s.size <= LARGE)) (shot ? shots : files).push({ file: docs[i + j], root, mtime: Math.round(s.mtimeMs), size: s.size, ...(away ? { away } : {}) });
          });
        }
        await pause();
      }
      level = next;
    }
    if (ok) reached.push(root);
  }
  for (const l of [files, shots]) l.sort((a, b) => !!a.away - !!b.away || b.mtime - a.mtime);
  return { files: [...files.slice(0, MOST), ...shots.slice(0, PICTURES)], reached, cloud, more: Math.max(0, files.length - MOST) };
}

/**
 * Those that have to be read: new, changed, or here at last after only their names were known.
 * What was read before it went to the cloud stays as it is known.
 */
function news(files, known) {
  return files.filter((f) => {
    const k = known.get(f.file);
    return !k || Math.abs(k.mtime - f.mtime) > 1 || k.size !== f.size || (k.state === 'cloud' && !f.away);
  });
}

module.exports = { scan, news };
