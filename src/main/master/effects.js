'use strict';
// While somebody shows Bob a job, this looks which files come of it: a new one, another name, another folder. Only
// names, sizes and dates in the user's own folders are read, nothing in them, and it is all forgotten with the lesson.
// What a stage has made is how he knows next time that it worked, and often it is a shorter way than the mouse.
const fs = require('fs');
const path = require('path');

const PRIVATE = /^(?:\..*|~\$.*|desktop\.ini|thumbs\.db|.*\.(?:tmp|crdownload|part|partial|download|lock))$/i;
const MOST = 1500, DEEP = 1; // files in one folder; how many folders further down
const LOOK_MS = 700;

/** What is in a folder, and in those right in it. @returns Map(path => { size, time, ino, dir }) */
async function snapshot(dirs, deep = DEEP) {
  const out = new Map();
  const into = async (dir, left) => {
    const list = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
    if (list.length > MOST) return;
    await Promise.all(list.map(async (e) => {
      if (PRIVATE.test(e.name) || e.isSymbolicLink()) return;
      const file = path.join(dir, e.name), st = await fs.promises.stat(file, { bigint: false }).catch(() => null);
      if (!st) return;
      out.set(file, { size: st.size, time: st.mtimeMs, ino: st.ino, dir: st.isDirectory() });
      if (st.isDirectory() && left > 0) await into(file, left - 1);
    }));
  };
  await Promise.all([...new Set(dirs)].map((d) => into(d, deep)));
  return out;
}

const alike = (a, b) => a.dir === b.dir && a.size === b.size && Math.abs(a.time - b.time) < 2;

/** The files in a folder, however deep, by their names from there. */
function inside(dir, most = 400) {
  const out = new Map(), into = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (PRIVATE.test(e.name) || e.isSymbolicLink() || out.size > most) continue;
      const f = path.join(d, e.name);
      e.isDirectory() ? into(f) : out.set(path.relative(dir, f), fs.statSync(f).size);
    }
  };
  try { into(dir); } catch { return new Map(); }
  return out;
}
/** The folder that this new one is a copy of: the same files under the same names. The looks do not go that deep, so it is read here. */
function twinOf(dir, was, now) {
  const mine = inside(dir);
  if (!mine.size || mine.size > 400) return '';
  const same = (from) => { const theirs = inside(from); return theirs.size === mine.size && [...mine].every(([f, size]) => theirs.get(f) === size); };
  const all = [...was].filter(([f, o]) => o.dir && now.has(f) && f !== dir && !dir.startsWith(f + path.sep)).map(([f]) => f);
  return all.sort((a, b) => (path.basename(b) === path.basename(dir)) - (path.basename(a) === path.basename(dir))).slice(0, 60).find(same) || '';
}

/** What is different between two looks. @returns [{ what: 'made'|'changed'|'renamed'|'moved'|'copied'|'folder'|'gone', file, to }] */
function difference(was, now) {
  const fresh = [...now].filter(([f]) => !was.has(f)), lost = new Map([...was].filter(([f]) => !now.has(f))), out = [];
  const inside = (f, dirs) => dirs.some((d) => f.startsWith(d + path.sep));
  const moved = []; // folders that went somewhere else, whose files are no news
  for (const [file, about] of fresh.sort((a, b) => a[0].length - b[0].length)) {
    if (inside(file, moved)) continue;
    // The number of a file in the file system stays when it is renamed or moved. Where there is none, its size and time do.
    const from = [...lost].find(([, o]) => o.dir === about.dir && (about.ino && o.ino ? o.ino === about.ino : alike(o, about)) && (about.dir || alike(o, about)))?.[0];
    if (from) {
      lost.delete(from);
      if (about.dir) { moved.push(file); for (const f of [...lost.keys()]) if (inside(f, [from])) lost.delete(f); }
      out.push({ what: path.dirname(from) === path.dirname(file) ? 'renamed' : 'moved', file: from, to: file });
      continue;
    }
    if (about.dir) {
      // One that is there with everything that lies in another one is a copy of it, and no new folder.
      const like = twinOf(file, was, now);
      if (like) { moved.push(file); out.push({ what: 'copied', file: like, to: file, dir: true }); } else out.push({ what: 'folder', to: file });
      continue;
    }
    // A copy keeps its time in File Explorer, though not everywhere; one of the same name and size is a copy as well.
    // Files created together often have identical sizes and timestamps.
    // Prefer the actual name. Never teach a random source on a tie.
    const candidates = about.size ? [...was].filter(([f, o]) => now.has(f) && !o.dir && o.size === about.size && path.extname(f) === path.extname(file)) : [];
    const named = candidates.filter(([f]) => path.basename(f) === path.basename(file));
    const same = (named.length ? named : candidates).filter(([, o]) => alike(o, about));
    const twin = named.length === 1 ? named[0] : same.length === 1 ? same[0] : null;
    out.push(twin ? { what: 'copied', file: twin[0], to: file } : { what: 'made', to: file });
  }
  for (const [file] of lost) if (!inside(file, [...lost.keys()].filter((f) => f !== file))) out.push({ what: 'gone', file });
  for (const [file, o] of now) if (!o.dir && was.has(file) && (was.get(file).size !== o.size || Math.abs(was.get(file).time - o.time) > 2) && !was.get(file).dir) out.push({ what: 'changed', to: file });
  return out;
}

class Effects {
  /** @param dirs () => the folders to look at: Desktop, Documents, Downloads, Pictures  @param open async () => folders open in File Explorer */
  constructor({ dirs, open = async () => [] }) {
    Object.assign(this, { dirs, open });
  }

  async start() {
    this.on = true;
    this.seen = null;
    this.line = this.first();
    await this.line;
  }
  async first() {
    this.folders = [...new Set([...this.dirs(), ...(await this.open().catch(() => []))].filter(Boolean))];
    this.seen = await snapshot(this.folders);
  }

  /** What has happened since the last look. Looks come one after the other. */
  news() {
    return (this.line = Promise.resolve(this.line).then(async () => {
      if (!this.seen) return [];
      const now = await snapshot(this.folders), was = this.seen;
      this.seen = now;
      return difference(was, now);
    }).catch(() => []));
  }

  stop() {
    this.on = false;
    this.seen = null;
  }
}

/** Several looks at one save: "made" and then "changed" is one new file, and one that came and went is none. */
function settled(list) {
  const out = [];
  for (const e of list) {
    const before = out.findIndex((o) => o.to && (o.to === e.to || o.to === e.file));
    if (e.what === 'changed' && before >= 0) continue;
    // A slow look sees the new place before the old one is empty: that is one file on its way, not a copy and one thrown away.
    const twin = e.what === 'gone' && out.find((o) => o.what === 'copied' && !o.dir && o.file === e.file);
    if (twin) { twin.what = path.dirname(twin.file) === path.dirname(twin.to) ? 'renamed' : 'moved'; continue; }
    if (e.what === 'gone' && before >= 0 && out[before].what !== 'changed') { const [o] = out.splice(before, 1); if (o.file && o.what !== 'copied') out.push({ what: 'gone', file: o.file }); continue; }
    if (['renamed', 'moved'].includes(e.what) && before >= 0) {
      const o = out[before];
      out[before] = o.file && o.what !== 'copied' ? { what: path.dirname(o.file) === path.dirname(e.to) ? 'renamed' : 'moved', file: o.file, to: e.to } : { ...o, to: e.to };
      continue;
    }
    out.push(e);
  }
  return out;
}

module.exports = { Effects, snapshot, difference, settled, LOOK_MS };
