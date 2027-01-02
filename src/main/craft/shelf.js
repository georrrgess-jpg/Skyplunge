'use strict';
// What was made, with its source, so that "make the tail longer" next week goes on where it stopped. The files themselves are
// the user's, in Documents\Bob; what they have changed in one since is never written over. The versions before are kept too,
// each with its source, for "use the second version", and so is what came from other jobs and lay beside the source.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { read, writeSync, forget } = require('../safe-file');

const MOST = 60;
const EARLIER = 'Earlier versions'; // in the folder of the thing
const BEFORE = 8; // versions of one thing that can be brought back
const HELD = new Set(['EBUSY', 'EPERM', 'EACCES']); // it is open in another program
const INPUTS = 60 << 20; // what lay beside a source is copied as long as it is no larger than this in all
const nameOf = (title) => String(title).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)(?=\s*(?:\.|$))/i, '$& from Bob') || 'Made by Bob';
const stamp = (file) => { try { const s = fs.statSync(file); return `${s.size}:${Math.round(s.mtimeMs)}`; } catch { return ''; } };

/** The copy beside a file holds what was said as well. */
const alone = (file) => { try { forget(file); } catch (e) { console.error('Shelf:', e.message); } };

/** What may be written of a thing that was made off the record: what lies on the disk anyway, and nothing of what was said. */
const bare = (p) => ({
  id: p.id, tool: p.tool, title: path.basename(p.folder) || nameOf(''), brief: '', request: '', source: p.source, options: p.options, folder: p.folder,
  files: p.files.map((f) => ({ path: f.path, what: path.basename(f.path), stamp: f.stamp, ...(f.stay && { stay: true }), ...(f.again && { again: true }) })), picture: p.picture, score: p.score, findings: [], at: p.at, version: p.version,
  facts: Object.fromEntries(Object.entries(p.facts || {}).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')),
  ...(p.inputs ? { inputs: p.inputs.map((i) => ({ name: i.name, path: i.path, what: i.name, kind: i.kind })) } : {}), ...(p.used && { used: true }), passing: true,
});

/** Whether another program has it open: Windows then refuses to let anybody else write to it. */
const held = (file) => { try { fs.closeSync(fs.openSync(file, 'r+')); return false; } catch { return true; } };
/** Whether nothing lies in a folder but what Bob put there: Live and REAPER lay files of their own beside the sound that they use. */
const only = (dir, known) => { try { return fs.readdirSync(dir).every((n) => known.has(path.join(dir, n).toLowerCase())); } catch { return false; } };

class Shelf {
  /**
   * @param dir where the list and the sources are kept  @param home () => the folder for finished things
   * @param unsaid () => whether nothing of what they say may be written down now, see ../off-record.js
   */
  constructor({ dir, home, now = Date.now, unsaid = () => false }) {
    Object.assign(this, { dir, home, now, unsaid, file: path.join(dir, 'made.json') });
    this.all = null;
  }

  /** One written by another version of Bob, or by a hand, may lack something: whatever is asked about every sentence must not trip over it. */
  list() {
    const made = this.all ? null : read(this.file)?.made, text = (s, or = '') => (typeof s === 'string' && s ? s : or);
    return (this.all ||= (Array.isArray(made) ? made : []).filter((p) => p && text(p.id) && text(p.tool) && text(p.title) && Array.isArray(p.files)).map((p) => {
      const files = p.files.filter((f) => text(f?.path));
      return { ...p, source: text(p.source), files, folder: text(p.folder, files[0] ? path.dirname(files[0].path) : ''), version: p.version > 0 ? p.version : 1 };
    }));
  }
  get(id) { return this.list().find((p) => p.id === id) || null; }
  save() { fs.mkdirSync(this.dir, { recursive: true }); writeSync(this.file, JSON.stringify({ made: this.list().map((p) => (p.passing ? bare(p) : p)) })); }
  /** They keep no history from now on: what was said about the things that are here goes from the disk, and stays known until he is closed. */
  withdraw() {
    const said = this.list().filter((p) => !p.passing);
    for (const p of said) {
      p.passing = true;
      const old = this.before(p.id);
      if (old.length) alone(path.join(this.own(p.id), 'before.json')), this.writeBefore(p.id, old, true);
    }
    if (said.length) alone(this.file), this.save();
  }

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
   * It is all or nothing: when the disk is full or they press stop in the middle, everything lies as it did before.
   * @returns the entry { id, tool, title, request, source, options, folder, files: [{ path, what, stamp }], picture, score, at, version, inputs }
   */
  async put(thing, { note = async () => {}, ...how } = {}) {
    const back = []; // what takes each step back
    let entry;
    try {
      entry = await this.lay(thing, how, back);
    } catch (e) {
      for (const undo of back.reverse()) try { await undo(); } catch {}
      if (e.held && !how.fresh) return this.put(thing, { note, ...how, fresh: true });
      throw e;
    }
    for (const f of entry.fresh) await Promise.resolve(note(f)).catch((e) => console.error('Shelf:', e.message));
    return entry.entry;
  }

  /** @param fresh a folder of its own, as a file in the old one is held by another program  @param back steps to take it back are added here */
  async lay({ tool, title, brief = '', request, source, options, files, pictures = [], facts, score, findings, inputs = [], versions = [] }, { project = null, whole = false, fresh = false, signal = null }, back) {
    const now = project && this.get(project.id), going = () => { if (signal?.aborted) throw new Error('stopped'); };
    if (now && now.version > project.version) project = now; // another job has changed it meanwhile: that version is kept as well
    const known = (x) => project.theirs?.[x.path] ?? x.stamp; // as it was when the source was last read
    const lost = whole && project && (fresh || project.files.some((x) => fs.existsSync(x.path) && stamp(x.path) !== known(x)));
    const room = (dir) => { // one after the other, so that those that are new are known
      if (fs.existsSync(dir)) return;
      room(path.dirname(dir));
      fs.mkdirSync(dir);
      back.push(() => fs.rmdirSync(dir)); // only when nothing is in it
    };
    let folder = project && !lost && fs.existsSync(project.folder) ? project.folder : '';
    if (!folder) fs.mkdirSync(this.home(), { recursive: true });
    for (let n = 1; !folder; n++) { // looked for and made in one go: another job may be putting away one of the same name
      const at = path.join(this.home(), n === 1 ? nameOf(title) : `${nameOf(title)} ${n}`);
      if (!fs.existsSync(at)) room((folder = at));
    }
    const version = (project?.version || 0) + 1, out = [], added = [];
    for (const f of files) {
      going();
      const { name, ext } = path.parse(f.name ? f.name.replace(/[\\/]+/g, ' ') : f.path), base = nameOf(name.replace(project && !whole ? / v\d+$/ : /$^/, '')), sub = String(f.folder || '').split(/[\\/]/).filter(Boolean).map(nameOf).join(path.sep);
      const at = path.join(sub, `${base}${ext}`), into = path.join(folder, sub), before = project?.files.find((x) => path.relative(project.folder, x.path).toLowerCase() === at.toLowerCase()), about = { what: f.what || '', ...(f.kind && { kind: f.kind }), ...(f.again && { again: true }), ...((f.stay || f.again) && { stay: true }) };
      let to = path.join(folder, at);
      if (sub) room(into);
      const same = () => { try { return fs.readFileSync(to).equals(fs.readFileSync(f.path)); } catch (e) { throw HELD.has(e.code) ? Object.assign(e, { held: true }) : e; } };
      const alike = () => { try { return same(); } catch { return false; } };
      if ((whole && fs.existsSync(to) && same()) || (about.stay && fs.existsSync(to) && alike())) { out.push({ path: to, ...about, stamp: stamp(to) }); continue; }
      if (fs.existsSync(to)) {
        if (!about.stay && before && stamp(to) === known(before)) { // still as Bob made it, or what they changed is in the new one: the old one is kept beside it
          const old = path.join(folder, EARLIER, sub, `${base} v${project.version}${ext}`);
          room(path.dirname(old));
          if (!fs.existsSync(old)) await fsp.rename(to, old).then(() => back.push(() => fs.renameSync(old, to)), (e) => {
            if (!HELD.has(e.code)) throw e;
            if (whole) throw Object.assign(e, { held: true }); // its files belong together, so none may go by another name
          }); // else the new one lies beside it, as when they had changed it
        }
        for (let n = version; fs.existsSync(to); n++) to = path.join(into, `${base} v${n}${ext}`);
      }
      await fsp.copyFile(f.path, to, fs.constants.COPYFILE_EXCL).catch((e) => {
        if (e.code !== 'EEXIST') fs.rmSync(to, { force: true }); // half of it may be there
        throw e;
      });
      back.push(() => fs.rmSync(to, { force: true }));
      out.push({ path: to, ...about, stamp: stamp(to) });
      added.push(to);
    }
    going();
    const id = project?.id || `${this.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    // The thing itself is there now. What only Bob needs may fail, and is known until he is closed all the same.
    const own = (go) => { try { return go(); } catch (e) { return void console.error('Shelf:', e.message); } };
    const picture = (pictures[0] && own(() => {
      const to = path.join(this.dir, `${id}${path.extname(pictures[0])}`);
      fs.mkdirSync(this.dir, { recursive: true });
      fs.copyFileSync(pictures[0], to);
      return to;
    })) || '';
    const passing = !!project?.passing || this.unsaid();
    if (project) own(() => this.keepBefore(project, passing));
    const entry = { id, tool, title: project?.title || title, brief: project?.brief || brief || request, request, source, options, folder, files: out, picture, facts, score: score ?? null, findings: findings || [], at: this.now(), version, ...(passing ? { passing } : {}) };
    const lay = own(() => this.keepInputs(id, inputs)) || [];
    if (lay.length) entry.inputs = lay;
    // Of a first version the drafts are what can still be chosen between.
    if (!project && versions.length > 1) own(() => this.writeBefore(id, versions.slice(0, BEFORE).map((v) => ({ draft: v.n, source: v.source, options: v.options, facts: v.facts, score: v.score })), passing));
    const all = [entry, ...this.list().filter((p) => p.id !== id)];
    this.all = all.slice(0, MOST);
    own(() => this.save());
    for (const p of all.slice(MOST)) this.wipe(p); // nobody could find it any more, to delete it
    return { entry, fresh: added };
  }

  /** What belongs to one thing and is too much for the list. */
  own(id) { return path.join(this.dir, id.replace(/[^\w-]/g, '')); }

  /** @returns [{ version, … }] or [{ draft, … }], each with its source, the oldest first */
  before(id) { const all = read(path.join(this.own(id), 'before.json'))?.versions; return (Array.isArray(all) ? all : []).filter((v) => v && (v.version || v.draft)); }
  /** @param passing what was asked for with each of them is not written down */
  writeBefore(id, versions, passing = false) {
    fs.mkdirSync(this.own(id), { recursive: true });
    writeSync(path.join(this.own(id), 'before.json'), JSON.stringify({ versions: passing ? versions.map((v) => ({ ...v, ...(v.request ? { request: '' } : {}), ...(v.files ? { files: v.files.map((f) => ({ ...f, what: path.basename(f.path) })) } : {}), facts: {} })) : versions }));
  }
  keepBefore({ id, version, request, source, options, facts, score, files, at }, passing = false) {
    const used = !!this.get(id)?.used; // asked now: it may have been opened while the new version was being made
    this.writeBefore(id, [...this.before(id).filter((v) => v.version && v.version !== version), { version, request, source, options, facts, score, at, ...(used && { used }), files: files.map((f) => ({ ...f })) }].slice(-BEFORE), passing);
  }

  /**
   * Something of it was opened, shown, put into a program or handed on: whoever did so may have its files in a project of their own,
   * so the versions that are there now keep all of theirs for good.
   * @param what the id of a thing, or a file or folder that was opened
   */
  use(what) {
    const at = String(what || ''), low = (x) => path.resolve(x).toLowerCase(), inside = (a, b) => a === b || a.startsWith(b.endsWith(path.sep) ? b : b + path.sep);
    if (!at) return;
    for (const p of this.list()) {
      if (p.id !== at && !(path.isAbsolute(at) && p.folder && (inside(low(at), low(p.folder)) || inside(low(p.folder), low(at))))) continue;
      const old = this.before(p.id);
      if (old.some((v) => v.version && !v.used)) this.writeBefore(p.id, old.map((v) => (v.version ? { ...v, used: true } : v)), p.passing);
      if (!p.used) { p.used = true; this.save(); }
    }
  }

  /**
   * The large files of earlier versions that can be made again (`again`). They go only when the user asks for it, see ../parts/producer.js,
   * and even then not where something says that a program may have them in a project: a song without its sounds is worse than a full disk.
   * @returns { spare: [{ version, files, size }], kept: [the versions that may be in use] }
   */
  spare(id) {
    const p = this.get(id), old = p ? this.before(id) : [], spare = [], kept = [];
    for (const v of old) {
      const there = v.version && !v.gone ? (v.files || []).filter((f) => f.again && fs.existsSync(f.path)) : [], others = new Set([p, ...old.filter((x) => x !== v)].flatMap((x) => (x.files || []).map((f) => f.path.toLowerCase())));
      const files = there.map((f) => f.path).filter((f) => !others.has(f.toLowerCase())), rooms = [...new Set(files.map((f) => path.dirname(f)))].filter((d) => path.resolve(d) !== path.resolve(p.folder));
      if (!files.length) continue;
      // One file that was changed, moved or taken away, and they are at work with it.
      const inUse = v.used || v.files.some((f) => !this.whereIs(p, v, f)) || !rooms.every((d) => only(d, new Set([...others, ...files.map((f) => f.toLowerCase())]))) || files.some(held);
      if (inUse) kept.push(v.version); else spare.push({ version: v.version, files, size: files.reduce((a, f) => a + fs.statSync(f).size, 0) });
    }
    return { spare, kept };
  }
  /** Takes those of the versions named away that are still spare now. @returns the versions that went */
  sweep(id, versions) {
    const old = this.before(id), went = [];
    for (const s of this.spare(id).spare.filter((x) => versions.includes(x.version))) {
      for (const f of s.files) try { fs.rmSync(f); old.find((v) => v.version === s.version).gone = true; } catch {} // held after all: it stays
      for (const d of new Set(s.files.map((f) => path.dirname(f)))) try { fs.rmdirSync(d); } catch {} // only when nothing is left in it
      if (s.files.every((f) => !fs.existsSync(f))) went.push(s.version);
    }
    if (went.length || old.some((v) => v.gone)) this.writeBefore(id, old, this.get(id)?.passing);
    return went;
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
  /** What he keeps of one thing beside the list. */
  wipe(p) {
    if (p.picture) try { fs.unlinkSync(p.picture); } catch {}
    try { fs.rmSync(this.own(p.id), { recursive: true, force: true }); } catch {}
  }
}

module.exports = { Shelf, nameOf, alone };
