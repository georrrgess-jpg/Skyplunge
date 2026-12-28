'use strict';
// Which photos there are in the user's folders. Names, times and sizes are looked at, and from new ones the few
// kilobytes in which the camera wrote when and where. Nothing is fetched from the cloud.
const fs = require('fs');
const path = require('path');
const { under } = require('../library/scope');
const { factsOf } = require('./facts');

const PHOTO = /\.(?:jpe?g|jfif|png|webp|hei[cf]|avif|tiff?|bmp)$/i;
const SKIP = /^(?:\..*|\$.*|~.*|node_modules|__pycache__|AppData|.*\.(?:app|photoslibrary|bundle|lrdata))$/i;
const SHOT = /screen ?(?:shot|clip|capture)|screen_?shot|bildschirm(?:foto|aufnahme)|^snip(?:ping)?\b|captura de pantalla|capture d.?[eé]cran/i;
const LEAST = 12 << 10, MOST_BYTES = 80 << 20; // smaller is an icon or a sign; larger a scan of a map, for which the memory is too dear
const MOST = 60000, DEEP = 14;

/** @returns { files: [{ file, root, mtime, size, away }], reached: roots that could be read } or null when it was stopped */
async function scan(roots, { skip = [], pause = async () => {}, stopped = () => false, isWin = process.platform === 'win32' } = {}) {
  const files = [], reached = [], seen = new Set(), key = (d) => (isWin ? d.toLowerCase() : d), left = new Set(skip.map(key));
  for (const root of roots) {
    let level = [root];
    for (let deep = 0; level.length && deep < DEEP; deep++) {
      const next = [];
      for (const dir of level) {
        if (stopped()) return null;
        if (seen.has(key(dir)) || left.has(key(dir))) continue;
        seen.add(key(dir));
        const list = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => null);
        if (!list) continue;
        if (dir === root) reached.push(root);
        const found = [];
        for (const e of list) {
          const at = path.join(dir, e.name);
          let [isDir, isFile] = [e.isDirectory(), e.isFile()];
          if (e.isSymbolicLink() && isWin) { // folders of OneDrive can look like links
            const s = await fs.promises.lstat(at).catch(() => null);
            [isDir, isFile] = [!!s?.isDirectory(), !!s?.isFile()];
          }
          if (isDir) !SKIP.test(e.name) && next.push(at);
          else if (isFile && PHOTO.test(e.name) && !e.name.startsWith('.')) found.push(at);
        }
        for (let i = 0; i < found.length; i += 32) {
          const stats = await Promise.all(found.slice(i, i + 32).map((f) => fs.promises.stat(f).catch(() => null)));
          stats.forEach((s, j) => {
            if (!s || s.size < LEAST || s.size > MOST_BYTES) return;
            files.push({ file: found[i + j], root, mtime: Math.round(s.mtimeMs), size: s.size, born: s.birthtimeMs, away: isWin && s.blocks === 0 });
          });
        }
        await pause();
      }
      level = next;
    }
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return { files: files.slice(0, MOST), reached };
}

/**
 * Brings what is known up to date: new and changed photos wait to be looked at, moved ones keep what is known, and what
 * is gone goes from here too. What lies on a drive that is not plugged in is not gone.
 * @returns whether it came to its end
 */
async function refresh(store, places, { roots, skip = [], pause = async () => {}, stopped = () => false, report = () => {} }) {
  const got = await scan(roots, { skip, pause, stopped });
  if (!got) return false;
  const { files, reached } = got, known = store.known(), there = new Set(files.map((f) => f.file)), within = (f, dirs) => dirs.some((d) => under(f, d));
  const gone = [...known.values()].filter((p) => !there.has(p.path) && (within(p.path, reached) || !within(p.path, roots) || within(p.path, skip)));
  const print = (name, size, mtime) => `${path.basename(name).toLowerCase()} ${size} ${Math.round(mtime)}`, lost = new Map(gone.map((p) => [print(p.path, p.size, p.mtime), p]));
  let n = 0;
  for (const f of files) {
    if (stopped()) return false;
    const k = known.get(f.file);
    report(++n, files.length);
    if (k && k.size === f.size && Math.abs(k.mtime - f.mtime) <= 1 && !(k.state === 'cloud' && !f.away) && !(k.state === 'ok' && f.away)) continue;
    if (k && f.away) { // what was seen before it went to the cloud stays as it is known
      if (k.state !== 'ok') store.mark(k.id, 'cloud');
      continue;
    }
    const was = !k && lost.get(print(f.file, f.size, f.mtime));
    if (was) {
      lost.delete(print(f.file, f.size, f.mtime));
      gone.splice(gone.indexOf(was), 1);
      store.sql.moved.run(f.file, f.root, f.mtime, was.id);
      continue;
    }
    const facts = f.away ? {} : await factsOf(f.file, { mtimeMs: f.mtime, size: f.size, birthtimeMs: f.born }).catch(() => ({}));
    const folder = path.basename(path.dirname(f.file));
    store.add({ ...f, state: f.away ? 'cloud' : 'new', kind: SHOT.test(path.basename(f.file)) || SHOT.test(folder) ? 'screenshot' : '', facts, place: facts.lat === undefined ? null : places.at(facts.lat, facts.lon) });
    if (n % 16 === 0) await pause();
  }
  store.together(() => store.forget(gone.map((p) => p.id)));
  return true;
}

module.exports = { scan, refresh, PHOTO };
