'use strict';
// What was made, with its source, so that "make the tail longer" next week goes on where it stopped. The files themselves are
// the user's, in Documents\Bob; what they have changed in one since is never written over. The versions before are kept too,
// each with its source, for "use the second version", and so is what came from other jobs and lay beside the source.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { read, writeSync } = require('../safe-file');

const MOST = 60;
const EARLIER = 'Earlier versions'; // in the folder of the thing
const BEFORE = 8; // versions of one thing that can be brought back
const INPUTS = 60 << 20; // what lay beside a source is copied as long as it is no larger than this in all
const nameOf = (title) => String(title).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)$/i, '$& from Bob') || 'Made by Bob';
const stamp = (file) => { try { const s = fs.statSync(file); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return ''; } };

class Shelf {
  /** @param dir where the list and the sources are kept  @param home () => the folder for finished things */
  constructor({ dir, home, now = Date.now }) {
    Object.assign(this, { dir, home, now, file: path.join(dir, 'made.json') });
    this.all = null;
  }

  list() { return (this.all ||= (read(this.file)?.made || []).filter((p) => p && typeof p.id === 'string' && p.tool && typeof p.title === 'string' && Array.isArray(p.files))); }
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
   * @param made what ./maker.js gives, and inputs: what lay beside the source, see ./inputs.js. A file may name a `folder` within
   *   that of the thing: “Stems”, or “src/pages”
   * @returns the entry { id, tool, title, request, source, options, folder, files: [{ path, what, stamp }], picture, score, at, version, inputs }
   */
  async put({ tool, title, request, source, options, files, pictures = [], facts, score, findings, inputs = [], versions = [] }, { project = null, whole = false, note = async () => {} } = {}) {
    const known = (x) => project.theirs?.[x.path] ?? x.stamp; // as it was when the source was last read
    const lost = whole && project && project.files.some((x) => fs.existsSync(x.path) && stamp(x.path) !== known(x));
    let folder = project && !lost && fs.existsSync(project.folder) ? project.folder : '';
    for (let n = 1; !folder; n++) {
      const at = path.join(this.home(), n === 1 ? nameOf(title) : `${nameOf(title)} ${n}`);
      if (!fs.existsSync(at)) await fsp.mkdir((folder = at), { recursive: true });
    }
    const version = (project?.version || 0) + 1, out = [];
    for (const f of files) {
      const { name, ext } = path.parse(f.name || f.path), base = nameOf(name.replace(project && !whole ? / v\d+$/ : /$^/, '')), sub = String(f.folder || '').split(/[\\/]/).filter(Boolean).map(nameOf).join(path.sep);
      const at = path.join(sub, `${base}${ext}`), into = path.join(folder, sub), before = project?.files.find((x) => path.relative(project.folder, x.path).toLowerCase() === at.toLowerCase()), about = { what: f.what || '', ...(f.kind && { kind: f.kind }) };
      let to = path.join(folder, at);
      if (sub) await fsp.mkdir(into, { recursive: true });
      if (whole && fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(f.path))) { out.push({ path: to, ...about, stamp: stamp(to) }); continue; }
      if (fs.existsSync(to)) {
        if (before && stamp(to) === known(before)) { // still as Bob made it, or what they changed is in the new one: the old one is kept beside it
          const old = path.join(folder, EARLIER, sub, `${base} v${project.version}${ext}`);
          await fsp.mkdir(path.dirname(old), { recursive: true });
          if (!fs.existsSync(old)) await fsp.rename(to, old);
        }
        for (let n = version; fs.existsSync(to); n++) to = path.join(into, `${base} v${n}${ext}`);
      }
      await fsp.copyFile(f.path, to, fs.constants.COPYFILE_EXCL);
      out.push({ path: to, ...about, stamp: stamp(to) });
      await note(to);
    }
    const id = project?.id || `${this.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    let picture = '';
    if (pictures[0]) {
      picture = path.join(this.dir, `${id}${path.extname(pictures[0])}`);
      await fsp.mkdir(this.dir, { recursive: true });
      await fsp.copyFile(pictures[0], picture);
    }
    if (project) this.keepBefore(project);
    const entry = { id, tool, title: project?.title || title, brief: project?.brief || request, request, source, options, folder, files: out, picture, facts, score: score ?? null, findings: findings || [], at: this.now(), version };
    const lay = this.keepInputs(id, inputs);
    if (lay.length) entry.inputs = lay;
    // Of a first version the drafts are what can still be chosen between.
    if (!project && versions.length > 1) this.writeBefore(id, versions.slice(0, BEFORE).map((v) => ({ draft: v.n, source: v.source, options: v.options, facts: v.facts, score: v.score })));
    const all = [entry, ...this.list().filter((p) => p.id !== id)];
    this.all = all.slice(0, MOST);
    this.save();
    all.slice(MOST).forEach((p) => this.wipe(p)); // nobody could find and delete the copies of what is off the list
    return entry;
  }

  /** What belongs to one thing and is too much for the list. */
  own(id) { return path.join(this.dir, id.replace(/[^\w-]/g, '')); }

  /** @returns [{ version, … }] or [{ draft, … }], each with its source, the oldest first */
  before(id) { return read(path.join(this.own(id), 'before.json'))?.versions || []; }
  writeBefore(id, versions) {
    fs.mkdirSync(this.own(id), { recursive: true });
    writeSync(path.join(this.own(id), 'before.json'), JSON.stringify({ versions }));
  }
  keepBefore({ id, version, request, source, options, facts, score, files }) {
    this.writeBefore(id, [...this.before(id).filter((v) => v.version && v.version !== version), { version, request, source, options, facts, score, files: files.map((f) => ({ ...f })) }].slice(-BEFORE));
  }

  keepInputs(id, inputs) {
    if (!inputs.length) return [];
    const dir = path.join(this.own(id), 'in');
    let left = INPUTS;
    fs.mkdirSync(dir, { recursive: true });
    return inputs.flatMap((i) => {
      const to = path.join(dir, i.name);
      if (path.resolve(i.path) !== path.resolve(to)) {
        if ((left -= i.size || 0) < 0) return [];
        try { fs.copyFileSync(i.path, to); } catch { return []; }
      }
      return [{ name: i.name, path: to, what: i.what, kind: i.kind, from: i.from }];
    });
  }

  /** The version that they mean by a number, a word or the one before: { source, options, … }, or null. The newest is `last`. */
  versionOf(id, which) {
    const p = this.get(id), old = this.before(id);
    if (!p) return null;
    const drafts = old.filter((v) => v.draft), done = old.filter((v) => v.version);
    if (which === 'before') return done.at(-1) || drafts.at(-2) || null;
    if (which === 'last') return p;
    return done.find((v) => v.version === which) || (which === p.version ? (drafts.find((v) => v.draft === which) || p) : drafts.find((v) => v.draft === which)) || null;
  }

  /** Where a file of an earlier version lies now, or '' when it has been changed or taken away since. */
  whereIs(p, { version }, f) {
    const { name, ext } = path.parse(f.path), dir = path.join(p.folder, EARLIER, path.relative(p.folder, path.dirname(f.path)));
    let others = [];
    try { others = fs.readdirSync(dir).filter((n) => n.startsWith(`${name} v`) && path.extname(n) === ext); } catch {}
    return [path.join(dir, `${name} v${version}${ext}`), f.path, ...others.map((n) => path.join(dir, n))].find((x) => fs.existsSync(x) && stamp(x) === f.stamp) || '';
  }

  /** Forgets how it was made. The files stay with the user. */
  drop(id) {
    const p = this.get(id);
    if (!p) return false;
    this.all = this.list().filter((x) => x !== p);
    this.wipe(p);
    this.save();
    return true;
  }
  /** His own picture of it, the earlier sources and the copies of what it was made from. */
  wipe(p) {
    if (p.picture) try { fs.unlinkSync(p.picture); } catch {}
    try { fs.rmSync(this.own(p.id), { recursive: true, force: true }); } catch {}
  }
}

module.exports = { Shelf, nameOf };
