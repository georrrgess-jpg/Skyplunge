'use strict';
// Bob's side of the search in the user's documents. The work is done in a process
// of its own (./worker.js), which is started when it is needed, sent home when it
// is not, and replaced when a broken document takes it down.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { writeSync } = require('../safe-file');
const { key, under, PRIVATE } = require('./scope');

const AGAIN_MS = 20 * 60e3; // between two looks at what has changed
const STALE_MS = 90e3; // a question asked later than this after the last look has another one started
const HOME_MS = 5 * 60e3; // without work for so long, the process ends
const STUCK_MS = 90e3; // for one document
const ANSWER_MS = 15e3;
const MOST_FALLS = 6;
const OFF = 'The search in your files is switched off.';
const STOPPED = 'Searching your files was stopped.';
const INTERRUPTED = 'Searching your files was interrupted. Please try again.';
const blank = () => ({ state: 'idle', done: 0, total: 0, files: 0, letters: 0, empty: 0, scans: 0, unread: 0, locked: 0, failed: 0, cloud: 0, more: 0, roots: {}, issue: '' });

class Library extends EventEmitter {
  /**
   * @param deps { dir: where the index is kept, spawn() a new process or worker, roots() the user's folders,
   *               wanted() whether they want this at all, onBattery(), pictures() whether there is a reader for them, now }
   */
  constructor({ dir, spawn, roots, wanted = () => true, onBattery = () => false, pictures = () => false, now = Date.now }) {
    super();
    Object.assign(this, { dir, spawn, usual: roots, wanted, onBattery, pictures, now });
    this.file = path.join(dir, 'index.db');
    this.config = path.join(dir, 'folders.json');
    this.folders = { added: [], without: [], avoid: [] };
    try {
      const saved = JSON.parse(fs.readFileSync(this.config, 'utf8'));
      for (const k of Object.keys(this.folders)) this.folders[k] = (saved[k] || []).filter((f) => typeof f === 'string' && path.isAbsolute(f));
    } catch {}
    this.status = blank();
    this.child = null;
    this.waiting = new Map();
    this.next = 1;
    this.falls = 0;
    this.lookedAt = 0;
    this.revision = 0;
  }

  save(folders = this.folders) {
    writeSync(this.config, JSON.stringify(folders, null, 1));
    this.folders = folders;
  }

  /** [{ dir, on, own: added by the user }] */
  roots() {
    const all = new Map();
    const off = new Set(this.folders.without.map(key));
    for (const own of [false, true]) for (const d of own ? this.folders.added : this.usual()) {
      const dir = path.resolve(d), name = key(dir);
      if (!all.has(name)) all.set(name, { dir, on: !off.has(name), own });
    }
    return [...all.values()];
  }

  /** The most specific folder wins, even while the worker still has rows from the last scan. */
  includes(file, roots = this.roots()) {
    let closest;
    for (const r of roots) {
      if (closest && closest.dir.length >= r.dir.length) continue;
      if (under(file, r.dir)) closest = r;
    }
    return !!closest?.on && !file.slice(closest.dir.length).split(path.sep).some((name) => PRIVATE.test(name));
  }

  // --- the process ------------------------------------------------------------------------------
  start() {
    if (this.closed || this.clearing || !this.wanted()) return Promise.reject(new Error(this.wanted() ? STOPPED : OFF));
    if (this.child) return this.ready;
    if (this.falls >= MOST_FALLS) return Promise.reject(new Error('The search in your files has stopped working. Open “Your files” in my window and press “Start over”.'));
    const child = (this.child = this.spawn());
    child.on('message', (m) => this.child === child && this.hear(m));
    child.on('error', () => {
      if (this.child !== child) return;
      this.kill();
      if (this.child === child) this.fell();
    });
    child.on('exit', () => this.child === child && this.fell());
    return (this.ready = this.send('open', { file: this.file }).then((n) => {
      if (this.child === child && !this.clearing) this.note({ ...n, issue: '' });
    }, (error) => {
      // Never reuse a failed startup promise. The next search gets a fresh worker.
      if (this.child === child) {
        this.kill(true);
        if (!this.clearing) this.note({ state: 'idle', issue: INTERRUPTED });
      }
      throw error;
    }));
  }

  send(act, wish = {}, ms = ANSWER_MS) {
    const requestId = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(requestId);
        reject(new Error('Searching your files took too long.'));
        if (act === 'search' || act === 'path') {
          this.kill(true);
          this.lookedAt = 0;
          this.note({ state: 'idle', issue: INTERRUPTED });
        }
      }, ms);
      timer.unref?.();
      this.waiting.set(requestId, { resolve, reject, timer });
      try {
        // A file may be requested twice at once. Only the envelope identifies its reply.
        this.child.postMessage({ requestId, act, wish });
      } catch (e) {
        clearTimeout(timer);
        this.waiting.delete(requestId);
        reject(e);
      }
    });
  }

  async ask(act, wish, ms) {
    const ready = this.start();
    await ready;
    if (!this.child || this.ready !== ready || this.clearing || !this.wanted()) throw new Error(this.wanted() ? STOPPED : OFF);
    this.keep();
    const value = await this.send(act, wish, ms);
    if (this.clearing || !this.wanted() || this.ready !== ready) throw new Error(this.wanted() ? STOPPED : OFF);
    return value;
  }

  hear(m) {
    if (m.event && this.clearing) return;
    if (m.event === 'status') return this.note(m.status.state === 'looking' ? { ...m.status, issue: '' } : m.status);
    if (m.event === 'trouble') return this.note({ issue: 'I couldn’t finish checking your folders. Some matches may be missing.' });
    if (m.event === 'at') {
      clearTimeout(this.stuck);
      this.reading = m.file;
      if (m.file) (this.stuck = setTimeout(() => this.kill(), STUCK_MS)).unref?.();
      return;
    }
    const w = this.waiting.get(m.requestId);
    if (!w) return;
    this.waiting.delete(m.requestId);
    clearTimeout(w.timer);
    m.error ? w.reject(new Error(m.error)) : w.resolve(m.value);
  }

  note(status) {
    this.status = { ...this.status, ...status };
    if (this.status.state === 'idle' && this.child) this.keep();
    this.emit('status', this.status);
  }

  /** Sends it home once nothing has been wanted of it for a while. */
  keep() {
    clearTimeout(this.home);
    (this.home = setTimeout(() => (this.status.state === 'idle' ? this.kill(true) : this.keep()), HOME_MS)).unref?.();
  }

  kill(quietly = false) {
    const { child } = this;
    if (!child) return;
    if (quietly) this.child = null;
    child.terminate ? child.terminate() : child.kill();
    if (quietly) this.dropped(STOPPED);
  }

  dropped(why) {
    this.ready = null;
    this.reading = null;
    clearTimeout(this.stuck);
    clearTimeout(this.home);
    clearTimeout(this.slower);
    for (const w of this.waiting.values()) clearTimeout(w.timer), w.reject(new Error(why));
    this.waiting.clear();
  }

  /** It went down by itself, most likely over the document it was reading. That one is left out from now on. */
  fell() {
    this.child = null;
    this.falls++;
    const { reading } = this;
    this.dropped(INTERRUPTED);
    if (this.clearing || this.closed) return;
    this.lookedAt = 0;
    if (reading) {
      this.folders.avoid = [...new Set([...this.folders.avoid, reading])].slice(-200);
      try { this.save(); } catch {} // still skipped for this run
    }
    this.note({ state: 'idle', issue: INTERRUPTED });
    if (reading && this.wanted() && this.falls < MOST_FALLS) this.update();
  }

  // --- what it is asked to do ----------------------------------------------------------------------
  /** Looks for what is new or has changed, and reads that. */
  async update({ hurry = false, changed = false } = {}) {
    if (this.clearing) await this.clearing;
    clearTimeout(this.timer);
    if (!this.wanted() || this.closed) return false;
    (this.timer = setTimeout(() => this.update(), AGAIN_MS)).unref?.();
    this.lookedAt = this.now();
    try {
      await this.ask('update', { changed, by: this.speed(hurry), roots: this.roots().filter((r) => r.on).map((r) => r.dir), skip: this.folders.without, avoid: this.folders.avoid, pictures: this.pictures() });
      return true;
    } catch {
      this.lookedAt = 0;
      if (!this.closed && !this.clearing && this.wanted()) this.note({ state: 'idle', issue: INTERRUPTED });
      return false;
    }
  }

  /** @param hurry somebody waits for it */
  speed(hurry) {
    clearTimeout(this.slower);
    if (hurry) (this.slower = setTimeout(() => this.pace(), 60e3)).unref?.();
    return hurry ? 0.1 : this.busy ? 8 : this.onBattery() ? 5 : 1.5;
  }

  async pace(hurry = false) {
    if (!this.child || this.closed || this.clearing || !this.wanted()) return false;
    return this.ask('ease', { by: this.speed(hurry) }).then(() => true, () => false);
  }

  /** Bob is working, and needs the PC more. */
  setBusy(on) {
    this.busy = on;
    if (this.child && this.status.state !== 'idle') this.pace();
  }

  /** @returns see Index.search */
  async search(question, options) {
    const revision = this.revision;
    const list = await this.ask('search', { question: String(question).slice(0, 400), options });
    if (this.revision !== revision) return [];
    if (this.now() - this.lookedAt > STALE_MS) this.update(); // what was saved just now is there for the next question
    const roots = this.roots();
    return list.filter((p) => this.includes(p.path, roots));
  }

  /** Sees to it that what was saved a moment ago is in there too, as far as that goes in a few seconds. */
  async fresh({ within = 4000, old = 10e3 } = {}) {
    if (!this.wanted() || this.closed || this.clearing) return;
    if (this.now() - this.lookedAt < old && this.status.state === 'idle') return;
    let timer, seen;
    const deadline = new Promise((resolve) => { timer = setTimeout(resolve, within); timer.unref?.(); });
    try {
      await Promise.race([deadline, this.status.state === 'idle' ? this.update({ hurry: true }) : this.pace(true)]);
      // A small folder can finish before the acknowledgement reaches us.
      if (this.status.state === 'idle') return;
      await Promise.race([deadline, new Promise((resolve) => {
        seen = (s) => s.state === 'idle' && resolve();
        this.on('status', seen);
      })]);
    } finally {
      clearTimeout(timer);
      if (seen) this.off('status', seen);
    }
  }

  /** The next file with pages that only the reader of pictures can read: { file, mtime, size, pages }, or null */
  async nextScan(without) {
    if (!this.wanted() || this.closed || this.clearing) return null;
    const next = await this.ask('waiting', { without });
    return next && this.includes(next.file) ? next : null;
  }

  /** What it found there. */
  async seen(file, pages) {
    if (!this.wanted() || this.closed || this.clearing || !this.includes(file.file)) return false;
    return this.ask('seen', { ...file, pages }, STUCK_MS);
  }

  /** The words of one document of theirs, by its path; with `lines` as they stand on the page, and its tables. With the search switched off, nothing of it is kept anywhere. */
  async words(file, { lines = false } = {}) {
    if (this.closed) throw new Error(STOPPED);
    if (this.wanted()) return this.ask('words', { file, ...(lines && { lines }) }, 30e3);
    const child = this.spawn();
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Reading that took too long.')), 30e3);
        timer.unref?.();
        child.on('message', (m) => m.requestId === 1 && (m.error ? reject(new Error(m.error)) : resolve(m.value)));
        child.on('error', reject);
        child.on('exit', () => reject(new Error('I couldn’t read that one. It may be damaged.')));
        child.postMessage({ requestId: 1, act: 'words', wish: { file, ...(lines && { lines }) } });
      });
    } finally {
      clearTimeout(timer);
      child.terminate ? child.terminate() : child.kill();
    }
  }

  async path(id, mtime) {
    const fileId = typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : id;
    if (!Number.isSafeInteger(fileId) || fileId < 1) return null;
    const revision = this.revision;
    const file = await this.ask('path', { fileId, mtime });
    return file && this.revision === revision && this.includes(file) ? file : null;
  }

  invalidate() {
    this.revision++;
    this.emit('invalidate');
  }

  async change(folders) {
    this.save({ ...this.folders, ...folders });
    this.invalidate();
    this.falls = 0;
    this.note({});
    await this.update({ changed: true });
  }

  async include(dir, on) {
    const at = path.resolve(dir), without = this.folders.without.filter((d) => key(d) !== key(at));
    if (!on) without.push(at);
    await this.change({ without });
  }

  async add(dir) {
    const at = path.resolve(dir), added = [...this.folders.added];
    if (!this.roots().some((r) => key(r.dir) === key(at))) added.push(at);
    await this.change({ added, without: this.folders.without.filter((d) => key(d) !== key(at)) });
  }

  async removeFolder(dir) {
    if (!this.roots().some((r) => r.own && r.dir === dir)) return;
    const keep = (d) => key(d) !== key(dir);
    await this.change({ added: this.folders.added.filter(keep), without: this.folders.without.filter(keep) });
  }

  /** Nothing of the documents stays behind on the disk. */
  clear() {
    if (this.clearing) return this.clearing;
    this.invalidate();
    clearTimeout(this.timer);
    clearTimeout(this.slower);
    this.lookedAt = 0;
    this.falls = 0;
    return (this.clearing = this.erase().finally(() => { this.clearing = null; }));
  }

  async erase() {
    // Do not start a worker (or schedule one for later) to delete an already closed index.
    if (this.child) {
      await this.send('drop', {}, 1500).catch(() => {});
      this.kill(true);
    }
    let remaining = ['', '-wal', '-shm', '-journal'].map((end) => this.file + end);
    remaining.push(this.config + '.tmp'); // interrupted writes can still name a skipped document
    // Windows can hold any one of these files after the main database is gone.
    for (let i = 0; i < 10 && remaining.length; i++) {
      if (i) await new Promise((r) => setTimeout(r, 150));
      remaining = remaining.filter((name) => {
        try { fs.rmSync(name, { force: true }); return false; } catch { return true; }
      });
    }
    if (this.folders.avoid.length) {
      try { this.save({ ...this.folders, avoid: [] }); } catch { remaining.push(this.config); }
    }
    this.note({ ...blank(), issue: remaining.length ? 'I couldn’t remove all the saved file information. Please try again.' : '' });
  }

  async rebuild() {
    await this.clear();
    return !this.status.issue && this.update();
  }

  close() {
    this.closed = true;
    this.invalidate();
    clearTimeout(this.timer);
    clearTimeout(this.slower);
    this.kill(true);
  }
}

module.exports = { Library };
