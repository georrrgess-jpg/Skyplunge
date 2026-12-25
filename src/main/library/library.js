'use strict';
// Bob's side of the search in the user's documents. The work is done in a process
// of its own (./worker.js), which is started when it is needed, sent home when it
// is not, and replaced when a broken document takes it down.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { writeSync } = require('../safe-file');

const AGAIN_MS = 20 * 60e3; // between two looks at what has changed
const STALE_MS = 90e3; // a question asked later than this after the last look has another one started
const HOME_MS = 5 * 60e3; // without work for so long, the process ends
const STUCK_MS = 90e3; // for one document
const ANSWER_MS = 15e3;
const MOST_FALLS = 6;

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
    this.status = { state: 'idle', done: 0, total: 0, files: 0, letters: 0, empty: 0, scans: 0, unread: 0, locked: 0, failed: 0, cloud: 0, more: 0, roots: {} };
    this.child = null;
    this.waiting = new Map();
    this.next = 1;
    this.falls = 0;
    this.lookedAt = 0;
  }

  save() {
    writeSync(this.config, JSON.stringify(this.folders, null, 1));
  }

  /** [{ dir, on, own: added by the user }] */
  roots() {
    const all = [...new Set([...this.usual(), ...this.folders.added].map((d) => path.resolve(d)))];
    return all.map((dir) => ({ dir, on: !this.folders.without.includes(dir), own: this.folders.added.includes(dir) }));
  }

  // --- the process ------------------------------------------------------------------------------
  start() {
    if (this.child) return this.ready;
    if (this.falls >= MOST_FALLS) return Promise.reject(new Error('The search in your files has stopped working. Open “Your files” in my window and press “Start over”.'));
    const child = (this.child = this.spawn());
    child.on('message', (m) => this.child === child && this.hear(m));
    child.on('error', (e) => console.error('Library:', e?.message || e));
    child.on('exit', () => this.child === child && this.fell());
    return (this.ready = this.send('open', { file: this.file }).then((n) => this.note(n)));
  }

  send(act, wish = {}, ms = ANSWER_MS) {
    const id = this.next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => (this.waiting.delete(id), reject(new Error('Searching your files took too long.'))), ms);
      timer.unref?.();
      this.waiting.set(id, { resolve, reject, timer });
      this.child.postMessage({ id, act, ...wish });
    });
  }

  async ask(act, wish, ms) {
    await this.start();
    this.keep();
    return this.send(act, wish, ms);
  }

  hear(m) {
    if (m.event === 'status') return this.note(m.status);
    if (m.event === 'trouble') return console.error('Library:', m.message);
    if (m.event === 'at') {
      clearTimeout(this.stuck);
      this.reading = m.file;
      if (m.file) (this.stuck = setTimeout(() => this.kill(), STUCK_MS)).unref?.();
      return;
    }
    const w = this.waiting.get(m.id);
    if (!w) return;
    this.waiting.delete(m.id);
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
    if (quietly) this.dropped('Searching your files was stopped.');
  }

  dropped(why) {
    clearTimeout(this.stuck);
    clearTimeout(this.home);
    for (const w of this.waiting.values()) clearTimeout(w.timer), w.reject(new Error(why));
    this.waiting.clear();
  }

  /** It went down by itself, most likely over the document it was reading. That one is left out from now on. */
  fell() {
    this.child = null;
    this.falls++;
    const { reading } = this;
    this.reading = null;
    this.dropped('Searching your files was interrupted. Please try again.');
    if (reading) {
      this.folders.avoid = [...new Set([...this.folders.avoid, reading])].slice(-200);
      this.save();
    }
    this.note({ state: 'idle' });
    if (reading && this.wanted() && this.falls < MOST_FALLS) this.update();
  }

  // --- what it is asked to do ----------------------------------------------------------------------
  /** Looks for what is new or has changed, and reads that. */
  async update() {
    clearTimeout(this.timer);
    if (!this.wanted() || this.closed) return;
    (this.timer = setTimeout(() => this.update(), AGAIN_MS)).unref?.();
    this.lookedAt = this.now();
    try {
      await this.pace();
      await this.ask('update', { roots: this.roots().filter((r) => r.on).map((r) => r.dir), skip: this.folders.without, avoid: this.folders.avoid, pictures: this.pictures() });
    } catch (e) {
      console.error('Library:', e.message);
    }
  }

  /** @param hurry somebody waits for it */
  async pace(hurry = false) {
    clearTimeout(this.slower);
    if (hurry) (this.slower = setTimeout(() => this.pace(), 60e3)).unref?.();
    await this.ask('ease', { by: hurry ? 0.1 : this.busy ? 8 : this.onBattery() ? 5 : 1.5 }).catch(() => {});
  }

  /** Bob is working, and needs the PC more. */
  setBusy(on) {
    this.busy = on;
    if (this.child && this.status.state !== 'idle') this.pace();
  }

  /** @returns see Index.search */
  async search(question, options) {
    if (!this.wanted()) throw new Error('The search in your files is switched off.');
    const list = await this.ask('search', { question: String(question).slice(0, 400), options });
    if (this.now() - this.lookedAt > STALE_MS) this.update(); // what was saved just now is there for the next question
    return list;
  }

  /** Sees to it that what was saved a moment ago is in there too, as far as that goes in a few seconds. */
  async fresh({ within = 4000, old = 10e3 } = {}) {
    if (this.now() - this.lookedAt < old && this.status.state === 'idle') return;
    const end = Date.now() + within;
    if (this.status.state === 'idle') await this.update();
    await this.pace(true);
    const looked = new Promise((resolve) => {
      const seen = (s) => s.state === 'idle' && resolve(this.off('status', seen));
      this.on('status', seen);
      setTimeout(() => resolve(this.off('status', seen)), Math.max(0, end - Date.now())).unref?.();
    });
    await looked;
  }

  /** The next file with pages that only the reader of pictures can read: { file, mtime, size, pages }, or null */
  nextScan(without) {
    return this.ask('waiting', { without });
  }

  /** What it found there. */
  seen(file, pages) {
    return this.ask('seen', { ...file, pages }, STUCK_MS);
  }

  /** The words of one document of theirs, by its path. With the search switched off, nothing of it is kept anywhere. */
  async words(file) {
    if (this.wanted()) return this.ask('words', { file }, 30e3);
    const child = this.spawn();
    try {
      return await new Promise((resolve, reject) => {
        setTimeout(() => reject(new Error('Reading that took too long.')), 30e3).unref?.();
        child.on('message', (m) => m.id === 1 && (m.error ? reject(new Error(m.error)) : resolve(m.value)));
        child.on('exit', () => reject(new Error('I couldn’t read that one. It may be damaged.')));
        child.postMessage({ id: 1, act: 'words', file });
      });
    } finally {
      child.terminate ? child.terminate() : child.kill();
    }
  }

  path(id) {
    return this.ask('path', { id: Number(id) });
  }

  async include(dir, on) {
    const at = path.resolve(dir), { folders } = this;
    folders.without = folders.without.filter((d) => d !== at);
    if (!on) folders.without.push(at);
    this.save();
    this.falls = 0;
    await this.update();
  }

  async add(dir) {
    const at = path.resolve(dir), { folders } = this;
    folders.without = folders.without.filter((d) => d !== at);
    if (!this.usual().map((d) => path.resolve(d)).includes(at) && !folders.added.includes(at)) folders.added.push(at);
    this.save();
    await this.update();
  }

  async removeFolder(dir) {
    const { folders } = this;
    folders.added = folders.added.filter((d) => d !== dir);
    folders.without = folders.without.filter((d) => d !== dir);
    this.save();
    await this.update();
  }

  /** Nothing of the documents stays behind on the disk. */
  async clear() {
    clearTimeout(this.timer);
    if (!this.child && !fs.existsSync(this.file)) return this.note({ state: 'idle', files: 0, letters: 0, roots: {} });
    this.falls = 0;
    try {
      await this.pace(true);
      await this.ask('drop', {}, 30e3);
    } catch {}
    this.kill(true);
    // The process has done this already, unless it was past hearing. Windows may hold a file for a moment more.
    for (let i = 0; i < 10 && fs.existsSync(this.file); i++) {
      try {
        for (const end of ['', '-wal', '-shm', '-journal']) fs.rmSync(this.file + end, { force: true });
      } catch {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    this.note({ state: 'idle', done: 0, total: 0, files: 0, letters: 0, empty: 0, scans: 0, unread: 0, locked: 0, failed: 0, cloud: 0, more: 0, roots: {} });
  }

  async rebuild() {
    await this.clear();
    this.folders.avoid = [];
    this.save();
    await this.update();
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    clearTimeout(this.slower);
    this.kill(true);
  }
}

module.exports = { Library };
