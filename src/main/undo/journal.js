'use strict';
// What Bob did, job by job, so that it can be taken back. Each job has a small file of
// its own to which every change is added before it is made: when the PC goes off in the
// middle, what was done up to then is still known. Kept on this PC only, for as many
// days as the user likes; with 0 days nothing is written down and it ends with Bob.
//
// A step is { op, ... }:
//   move    { how: 'rename' | 'move', from, to, via?, was }     was: size, time and id of the file
//   made    { how: 'copy' | 'text' | 'zip' | 'new', from?, to, stamp }
//   folder  { to }
//   bin     { from, at }                                        at: where in the Recycle Bin
//   doc     { file, copy, before, after }                       a document that was changed; copy: how it was
//   typed   { win, title, before, after }                       marks of the text in that window
//   setting { name, before, after }     tasks { made, gone, changed, after }
//   window  { win, title, exe }         one that he opened
//   office  { app, doc, title, step }   what was done inside a program, as ../office tells it
//   field   { win, title, exe, target, before, after }   a box in a window that was not in front
//   pc      { what, name, before, after }                       a switch of the PC, as ../pc/skill.js tells it
//   windows { was, after }              windows that were moved: [{ id, exe, name, state, x, y, w, h }]
//   own     { what: 'setup' | 'routine', name, gone }       something of the user's that Bob keeps and that was deleted
//   acts    { title }   page { name }   out { what }            these cannot be taken back
// `failed` it did not happen after all, `undone` it has been taken back.
const fs = require('fs');
const path = require('path');

const MOST = 200; // jobs
const DAY = 86400e3;
const OWN = 0o600;

class Journal {
  /** @param days () => how long to keep things */
  constructor(dir, { days = () => 7, room = 500 << 20, now = Date.now } = {}) {
    Object.assign(this, { dir, days, room, now });
    this.jobs = []; // newest first
    this.files = new Map(); // job → its open file
  }

  /** What is there from earlier. Reading it can wait until Bob has started, or until somebody asks. */
  load() {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.dir) return;
    const names = fs.existsSync(this.dir) ? fs.readdirSync(this.dir).filter((n) => /^[\w-]+\.jsonl$/.test(n)) : [];
    for (const n of names) {
      const job = this.read(path.join(this.dir, n));
      if (job && !this.get(job.id)) this.jobs.push(Object.assign(job, { old: true }));
    }
    this.jobs.sort((a, b) => b.at - a.at);
    this.prune();
  }

  read(file) {
    let job = null;
    try {
      for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (!line) continue;
        let e;
        try {
          e = JSON.parse(line);
        } catch {
          continue; // cut off in the middle
        }
        if (e.job) job = { ...e.job, steps: [], cut: true };
        else if (!job) return null;
        else if (e.step) job.steps.push(e.step);
        else if (e.mark && job.steps[e.n]) Object.assign(job.steps[e.n], e.mark);
        else if (e.patch) Object.assign(job, { cut: false }, e.patch);
      }
    } catch (e) {
      console.error('History:', e.message);
    }
    return job && typeof job.id === 'string' && /^[\w-]+$/.test(job.id) ? job : null;
  }

  write(job, entry) {
    if (!this.dir || !(this.days() > 0)) return;
    try {
      let f = this.files.get(job);
      if (f === undefined) {
        fs.mkdirSync(this.dir, { recursive: true });
        const file = this.fileOf(job), fresh = !fs.existsSync(file);
        this.files.set(job, (f = fs.openSync(file, 'a', OWN)));
        if (fresh) {
          const { steps, ...about } = job;
          fs.writeSync(f, `${JSON.stringify({ job: about })}\n`);
          for (const s of steps) if (s !== entry.step) fs.writeSync(f, `${JSON.stringify({ step: s })}\n`);
        }
      }
      fs.writeSync(f, `${JSON.stringify(entry)}\n`);
    } catch (e) {
      console.error('History:', e.message); // the job itself goes on
    }
  }

  fileOf(job) {
    return path.join(this.dir, `${job.id}.jsonl`);
  }

  /** @param about { text, by, how: 'job' | 'instant' } */
  begin(about) {
    const at = this.now();
    const job = { id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at, ...about, steps: [] };
    this.jobs.unshift(job);
    for (const old of this.jobs.slice(MOST)) this.drop(old);
    return job;
  }

  /** Notes a change that is about to be made. */
  step(job, step) {
    job.steps.push(step);
    this.write(job, { step });
    return step;
  }

  /** What came of it. */
  mark(job, step, mark) {
    Object.assign(step, mark);
    this.write(job, { n: job.steps.indexOf(step), mark });
  }

  patch(job, patch) {
    Object.assign(job, patch);
    this.write(job, { patch });
  }

  /** Nothing more is coming for now. */
  close(job) {
    const f = this.files.get(job);
    if (f !== undefined) fs.closeSync(f);
    this.files.delete(job);
  }

  get(id) {
    return this.jobs.find((j) => j.id === id) || null;
  }

  // --- copies of documents ------------------------------------------------------------
  folderOf(job) {
    return path.join(this.dir, 'copies', job.id);
  }

  /** Keeps a document as it is now. @returns the copy, or null when it cannot be kept */
  async keep(job, file, { largest = 50 << 20 } = {}) {
    if (!this.dir || !(this.days() > 0)) return null;
    const s = await fs.promises.stat(file).catch(() => null);
    if (!s?.isFile() || s.size > largest) return null;
    const dir = this.folderOf(job);
    await fs.promises.mkdir(dir, { recursive: true });
    const copy = path.join(dir, `${this.now().toString(36)}${Math.random().toString(36).slice(2, 5)}${path.extname(file)}`);
    try {
      await fs.promises.copyFile(file, copy, fs.constants.COPYFILE_EXCL);
    } catch (e) {
      console.error('Could not keep a copy:', e.message); // held by its program
      return null;
    }
    this.makeRoom(job);
    return copy;
  }

  size() {
    let sum = 0;
    for (const job of this.jobs) sum += this.weigh(job);
    return sum;
  }

  weigh(job) {
    if (!this.dir) return 0;
    try {
      return fs.readdirSync(this.folderOf(job)).reduce((n, f) => n + fs.statSync(path.join(this.folderOf(job), f)).size, 0);
    } catch {
      return 0;
    }
  }

  dropCopies(job) {
    if (!this.dir) return;
    let names = [];
    try {
      names = fs.readdirSync(this.folderOf(job));
    } catch {
      return;
    }
    for (const n of names) fs.rmSync(path.join(this.folderOf(job), n), { force: true });
    fs.rmSync(this.folderOf(job), { force: true, recursive: true });
  }

  /** The copies of the oldest jobs go first when they take too much room; the rest of those jobs can still be undone. */
  makeRoom(but = null) {
    let sum = this.size();
    for (const job of [...this.jobs].reverse()) {
      if (sum <= this.room) return;
      if (job === but) continue;
      sum -= this.weigh(job);
      this.dropCopies(job);
    }
  }

  drop(job) {
    this.jobs = this.jobs.filter((j) => j !== job);
    this.erase(job);
  }

  /** Takes a job off the disk. */
  erase(job) {
    this.close(job);
    if (!this.dir) return;
    this.dropCopies(job);
    fs.rmSync(this.fileOf(job), { force: true });
  }

  /** Lets go of what is too old. When nothing is to be kept, only what is known until Bob is closed is left. */
  prune() {
    if (!(this.days() > 0)) {
      for (const job of this.jobs) this.erase(job);
      this.jobs = this.jobs.filter((j) => !j.old);
      return;
    }
    const oldest = this.now() - this.days() * DAY;
    for (const job of this.jobs.filter((j) => j.at < oldest)) this.drop(job);
    this.makeRoom();
  }

  clear() {
    this.load(); // or what is older than today would stay
    for (const job of [...this.jobs]) this.drop(job);
    // What could not be read, and copies whose job is gone, are the user's just as much.
    if (!this.dir || !fs.existsSync(this.dir)) return;
    for (const n of fs.readdirSync(this.dir)) if (n === 'copies' || /\.jsonl$/.test(n)) fs.rmSync(path.join(this.dir, n), { force: true, recursive: true });
  }
}

module.exports = { Journal };
