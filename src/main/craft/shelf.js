'use strict';
// What was made, with its source, so that "make the tail longer" next week goes on where it stopped. The files themselves are
// the user's, in Documents\Bob; what they have changed in one since is never written over.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { read, writeSync } = require('../safe-file');

const MOST = 60;
const nameOf = (title) => String(title).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)$/i, '$& from Bob') || 'Made by Bob';
const stamp = (file) => { try { const s = fs.statSync(file); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return ''; } };

class Shelf {
  /** @param dir where the list and the sources are kept  @param home () => the folder for finished things */
  constructor({ dir, home, now = Date.now }) {
    Object.assign(this, { dir, home, now, file: path.join(dir, 'made.json') });
    this.all = null;
  }

  list() { return (this.all ||= (read(this.file)?.made || []).filter((p) => p && p.id && p.tool)); }
  get(id) { return this.list().find((p) => p.id === id) || null; }
  save() { fs.mkdirSync(this.dir, { recursive: true }); writeSync(this.file, JSON.stringify({ made: this.list() })); }

  /** The entry with what the user has changed in its files since, so that going on with it keeps their work. */
  newest(id, reread) {
    const p = this.get(id), touched = p && p.files.some((f) => stamp(f.path) !== f.stamp);
    if (!touched) return p;
    const source = reread(p);
    return source ? { ...p, source, theirs: Object.fromEntries(p.files.map((f) => [f.path, stamp(f.path)])) } : p;
  }

  /**
   * Puts a finished thing into the user's folder and remembers how it was made.
   * @param project the one that was gone on with, or null  @param whole the files refer to each other by name, so the newest take
   *   the places of the older ones, which are all kept beside them; when theirs could not be read, a new folder is begun
   * @param note(file) is told of each file, for undoing
   * @returns the entry { id, tool, title, request, source, options, folder, files: [{ path, what, stamp }], picture, score, at, version }
   */
  async put({ tool, title, request, source, options, files, pictures = [], facts, score, findings }, { project = null, whole = false, note = async () => {} } = {}) {
    const known = (x) => project.theirs?.[x.path] ?? x.stamp; // as it was when the source was last read
    const lost = whole && project && project.files.some((x) => fs.existsSync(x.path) && stamp(x.path) !== known(x));
    let folder = project && !lost && fs.existsSync(project.folder) ? project.folder : '';
    for (let n = 1; !folder; n++) {
      const at = path.join(this.home(), n === 1 ? nameOf(title) : `${nameOf(title)} ${n}`);
      if (!fs.existsSync(at)) await fsp.mkdir((folder = at), { recursive: true });
    }
    const version = (project?.version || 0) + 1, out = [];
    for (const f of files) {
      const { name, ext } = path.parse(f.name || f.path), base = nameOf(name), sub = (f.folder || '').split(/[\\/]/).filter(Boolean).map(nameOf).join(path.sep);
      let to = path.join(folder, sub, `${base}${ext}`);
      const before = project?.files.find((x) => (whole ? x.path : path.basename(x.path)).toLowerCase() === (whole ? to : `${base}${ext}`).toLowerCase());
      if (sub) await fsp.mkdir(path.dirname(to), { recursive: true });
      if (whole && fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(f.path))) { out.push({ path: to, what: f.what || '', stamp: stamp(to) }); continue; }
      if (fs.existsSync(to)) {
        if (before && stamp(to) === known(before)) { // still as Bob made it, or what they changed is in the new one: the old one is kept beside it
          const old = path.join(folder, 'Earlier versions', sub, `${base} v${project.version}${ext}`);
          await fsp.mkdir(path.dirname(old), { recursive: true });
          if (!fs.existsSync(old)) await fsp.rename(to, old);
        }
        for (let n = version; fs.existsSync(to); n++) to = path.join(folder, `${base} v${n}${ext}`);
      }
      await fsp.copyFile(f.path, to, fs.constants.COPYFILE_EXCL);
      out.push({ path: to, what: f.what || '', stamp: stamp(to) });
      await note(to);
    }
    const id = project?.id || `${this.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    let picture = '';
    if (pictures[0]) {
      picture = path.join(this.dir, `${id}${path.extname(pictures[0])}`);
      await fsp.mkdir(this.dir, { recursive: true });
      await fsp.copyFile(pictures[0], picture);
    }
    const entry = { id, tool, title: project?.title || title, brief: project?.brief || request, request, source, options, folder, files: out, picture, facts, score: score ?? null, findings: findings || [], at: this.now(), version };
    this.all = [entry, ...this.list().filter((p) => p.id !== id)].slice(0, MOST);
    this.save();
    return entry;
  }

  /** Forgets how it was made. The files stay with the user. */
  drop(id) {
    const p = this.get(id);
    if (!p) return false;
    this.all = this.list().filter((x) => x !== p);
    if (p.picture) try { fs.unlinkSync(p.picture); } catch {}
    this.save();
    return true;
  }
}

module.exports = { Shelf, nameOf };
