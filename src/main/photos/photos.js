'use strict';
// Bob's side of photo search. The work is done elsewhere: worker.js keeps and searches, eyes.js looks, a hidden page
// opens the pictures. Here it is decided when: only while nobody is at the PC and it is plugged in, or when they ask for
// it. The moment they come back, or the plug is out, whatever is looking at photos is ended.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { writeSync, read } = require('../safe-file');
const { key, under } = require('../library/scope');
const { Models, size } = require('./model');
const { Faces, gone } = require('./faces');
const { differs } = require('./same');

const AWAY_S = 180; // so long nobody has touched the PC
const EVERY_MS = 20e3, WATCH_MS = 500; // between two looks at whether it may begin, and whether it has to stop
const SCAN_MS = 6 * 3600e3; // between two looks at what is new
const HOME_MS = 5 * 60e3; // time at rest before the search process ends
const ANSWER_MS = 20e3, SEE_MS = 60e3;
const CLOSER = 640, CLOSER_MS = 20e3; // dots and time for a second look at two shots of the same people
const PREVIEW = 400, FACES = 1280; // dots on the longer side
const THROUGH = /\.(?:hei[cf]|tiff?)$/i; // only Windows opens these
const OFF = 'Photo search is switched off.', MISSING = 'Photo search has nothing to look with yet. Open “Your photos” and press “Download”.';

/** A process that is asked for things, and answers. */
class Worker {
  constructor(spawn, name) {
    Object.assign(this, { spawn, name, child: null, waiting: new Map(), next: 1 });
  }

  start() {
    if (this.child) return;
    const child = (this.child = this.spawn(this.name));
    child.on('message', (m) => {
      if (m.event) return this.event?.(m);
      const w = this.waiting.get(m.requestId);
      this.waiting.delete(m.requestId);
      clearTimeout(w?.timer);
      m.error ? w?.reject(new Error(m.error)) : w?.resolve(m.value);
    });
    const over = () => this.child === child && this.end('It stopped in the middle.', true);
    child.on('exit', over);
    child.on('error', over);
  }

  ask(act, wish, ms = ANSWER_MS) {
    this.start();
    const requestId = this.next++;
    return new Promise((resolve, reject) => {
      const timer = ms && setTimeout(() => (this.waiting.delete(requestId), this.end('It took too long.'), reject(new Error('It took too long.'))), ms);
      timer?.unref?.();
      this.waiting.set(requestId, { resolve, reject, timer });
      this.child.postMessage({ requestId, act, wish });
    });
  }

  end(why = 'It was stopped.', fell = false) {
    const { child } = this;
    this.child = null;
    if (child && !fell) child.terminate ? child.terminate() : child.kill();
    for (const w of this.waiting.values()) clearTimeout(w.timer), w.reject(Object.assign(new Error(why), { ended: true, fell }));
    this.waiting.clear();
    if (child) this.ended?.();
  }
}

class Photos extends EventEmitter {
  /**
   * @param deps { dir, leave() folders that are never looked into, spawn('worker' | 'eyes'), darkroom, calm(what) gives the hidden page the lowest priority, through(file) => PNG, usual() the Pictures
   *   folders, safe, fetch, wanted(), faces() the switches, idle() seconds, plugged(), may() whether Bob and the PC have time, now, away seconds }
   */
  constructor(deps) {
    super();
    Object.assign(this, { now: Date.now, calm() {}, may: () => true, through: null, leave: () => [], awayFor: AWAY_S, ...deps });
    this.file = path.join(this.dir, 'photos.db');
    this.config = path.join(this.dir, 'photos.json');
    const kept = read(this.config) || {}, list = (l) => (Array.isArray(l) ? l.filter((d) => typeof d === 'string' && path.isAbsolute(d)) : []);
    this.kept = { added: list(kept.added), without: list(kept.without), scanned: Number(kept.scanned) || 0 };
    this.models = new Models({ dir: path.join(this.dir, 'photo-models'), fetch: this.fetch, unpack: (from, to) => this.unpack(from, to) });
    this.people = new Faces({ file: path.join(this.dir, 'faces.bin'), safe: this.safe });
    this.worker = new Worker(this.spawn, 'worker');
    this.eyes = new Worker(this.spawn, 'eyes');
    this.worker.event = (m) => this.hear(m);
    this.worker.ended = () => {
      clearTimeout(this.home);
      this.ready = null;
    };
    this.at = { doing: '', done: 0, total: 0, part: 0, issue: '', numbers: null };
  }

  save(patch) {
    Object.assign(this.kept, patch);
    writeSync(this.config, JSON.stringify(this.kept, null, 1));
  }

  note(patch = {}) {
    Object.assign(this.at, patch);
    this.emit('status');
  }

  get has() {
    return this.models.has('photos');
  }

  // --- folders ------------------------------------------------------------------------------------
  roots() {
    const all = new Map(), off = new Set(this.kept.without.map(key));
    for (const own of [false, true]) for (const d of own ? this.kept.added : this.usual()) {
      const dir = path.resolve(d);
      if (!all.has(key(dir))) all.set(key(dir), { dir, on: !off.has(key(dir)), own });
    }
    return [...all.values()];
  }

  includes(file) {
    let near = null;
    for (const r of this.roots()) if (under(file, r.dir) && (!near || r.dir.length > near.dir.length)) near = r;
    return !!near?.on;
  }

  async folder(dir, how) {
    const at = path.resolve(dir), not = (l) => l.filter((d) => key(d) !== key(at));
    if (how === 'add' && !this.roots().some((r) => key(r.dir) === key(at))) this.save({ added: [...this.kept.added, at] });
    if (how === 'drop') this.save({ added: not(this.kept.added), without: not(this.kept.without) });
    else this.save({ without: how === 'off' ? [...not(this.kept.without), at] : not(this.kept.without) });
    this.save({ scanned: 0 });
    this.note();
    // What was in a folder that they took out is gone at once, not some night.
    if (how === 'off' || how === 'drop') await this.look({ quick: true }).catch(() => {});
  }

  // --- the process that keeps and searches ------------------------------------------------------------
  async ask(act, wish, ms) {
    if (this.quitting || this.clearing || !this.wanted()) throw new Error(OFF);
    this.ready ||= this.worker.ask('open', { file: this.file, models: this.models.dir }).then((n) => this.note({ numbers: n }), (e) => ((this.ready = null), Promise.reject(e)));
    const ready = this.ready;
    await ready;
    // A late thumbnail or search callback must not reopen a worker after
    // shutdown, disabling search or switching the index underneath it.
    if (this.quitting || this.clearing || !this.wanted() || this.ready !== ready || !this.worker.child) throw new Error(OFF);
    clearTimeout(this.home);
    try {
      return await this.worker.ask(act, wish, ms);
    } finally {
      // A scan can outlast the idle timer and be the last request of the day.
      if (this.ready === ready && !this.quitting && !this.clearing) this.rest();
    }
  }

  rest() {
    clearTimeout(this.home);
    (this.home = setTimeout(() => {
      if (this.going || this.scanning || this.worker.waiting.size) this.rest();
      else this.worker.end();
    }, HOME_MS)).unref?.();
  }

  hear(m) {
    if (m.event === 'looking') this.note({ doing: 'looking', done: m.done, total: m.total });
    if (m.event === 'gone' && this.people.able && fs.existsSync(this.people.file)) this.people.forget(m.ids);
    if (m.event === 'gone') this.emit('gone', m.ids);
  }

  warm() {
    if (this.wanted() && this.has) this.ask('warm', {}, 60e3).catch(() => {});
  }

  async unpack(from, to) {
    await new Promise((resolve, reject) => {
      const w = new Worker(this.spawn, 'unpack');
      w.ask('unpack', { from, to }, 180e3).then(resolve, reject).finally(() => w.end());
    });
  }

  // --- the download ----------------------------------------------------------------------------------
  /** @param what 'photos' or 'faces' */
  async fetchModels(what) {
    if (this.quitting) return;
    this.loading?.abort();
    const mine = (this.loading = new AbortController());
    let told = 0;
    this.note({ doing: 'loading', part: 0, issue: '', what });
    try {
      await this.models.get(what, { signal: mine.signal, report: ({ part, step }) => (Date.now() - told > 250 || step === 'ready') && ((told = Date.now()), this.note({ doing: step === 'ready' ? 'unpacking' : 'loading', part })) });
      this.note({ doing: '', part: 1 });
      this.tick();
    } catch (e) {
      if (mine.signal.aborted) return void this.note({ doing: '' });
      console.error('Photo search:', e.message);
      this.note({ doing: '', issue: e.plain ? e.message : 'I couldn’t get the download ready. Please try again.' });
    } finally {
      if (this.loading === mine) this.loading = null;
    }
  }

  // --- when it may ------------------------------------------------------------------------------------
  start() {
    clearInterval(this.timer);
    (this.timer = setInterval(() => this.tick(), EVERY_MS)).unref?.();
  }

  /** Why it does not go on right now: '' when it may. */
  held() {
    if (!this.plugged()) return 'battery';
    if (!this.may()) return 'busy';
    if (!this.hurried && this.idle() < this.awayFor) return 'here';
    return '';
  }

  tick() {
    if (this.going || this.quitting || this.clearing || !this.wanted() || !this.has || this.held()) return;
    this.going = this.work().catch((e) => e.ended || console.error('Photo search:', e.message)).finally(() => {
      this.going = null;
      clearInterval(this.watch);
      this.eyes.end();
      this.darkroom.end();
      this.note({ doing: '' });
    });
  }

  /** They asked for it to be done now. */
  hurry(on) {
    this.hurried = on;
    if (!on) this.halt();
    else if (this.held() !== 'battery') this.kept.scanned = 0, this.tick();
    this.note();
  }

  /** Ends whatever is looking, in the middle of a photo. That one comes again. */
  halt() {
    this.stopped = true;
    this.eyes.end();
    this.darkroom.end();
    if (this.scanning && this.worker.child) this.worker.ask('halt', {}).catch(() => {});
  }

  async look({ quick = false } = {}) {
    if (!this.wanted()) return null;
    this.scanning = true;
    try {
      const roots = this.roots(), n = await this.ask('scan', { roots: roots.filter((r) => r.on).map((r) => r.dir), skip: [...roots.filter((r) => !r.on).map((r) => r.dir), ...this.leave()], hurry: quick || !!this.hurried }, 0);
      if (n) this.save({ scanned: this.now() }), this.note({ numbers: n });
      return n;
    } finally {
      this.scanning = false;
      if (quick) this.note({ doing: '' });
    }
  }

  async work() {
    this.stopped = false;
    this.watch = setInterval(() => this.held() && this.halt(), WATCH_MS);
    this.watch.unref?.();
    if (this.now() - this.kept.scanned > SCAN_MS) {
      this.note({ doing: 'looking', done: 0, total: 0, issue: '' });
      if (!(await this.look())) return;
    }
    await this.pass('new');
    if (!this.stopped && this.faces() && this.models.has('faces')) await this.pass('faces');
    if (!this.stopped) this.hurried = false;
    if (!this.stopped) this.emit('finished');
  }

  /** Goes through all that wait. The next one is opened while this one is looked at. */
  async pass(what) {
    const faces = what === 'faces';
    let done = 0, told = 0, { numbers: n } = this.at;
    const total = faces ? n?.faceless || 0 : n?.waiting || 0;
    if (!total) return;
    this.note({ doing: faces ? 'faces' : 'seeing', done, total });
    while (!this.stopped) {
      const list = await this.ask('next', { what, n: 24 });
      if (!list.length) break;
      let ahead = this.develop(list[0], faces);
      for (const [i, p] of list.entries()) {
        const got = await ahead;
        if (this.stopped) return;
        ahead = list[i + 1] ? this.develop(list[i + 1], faces) : null;
        ahead?.catch(() => {});
        await this.one(p, got, faces);
        if (this.stopped) return;
        done++;
        if (Date.now() - told > 700) (told = Date.now()), this.note({ done: Math.min(done, total), total, numbers: await this.ask('numbers') });
      }
    }
    if (faces && !this.stopped) await this.people.tidy();
    if (faces) this.people.save();
    if (!this.stopped) this.note({ numbers: await this.ask('numbers') });
  }

  /** Opens one photo. @returns what the hidden page made of it, or { state } when it cannot be seen */
  async develop(p, faces) {
    const ext = path.extname(p.path).toLowerCase();
    try {
      if (!this.includes(p.path)) return { state: 'gone' };
      const s = await fs.promises.stat(p.path).catch(() => null);
      if (!s) return { state: 'gone' };
      if (s.size !== p.size || Math.abs(s.mtimeMs - p.mtime) > 1) return { state: 'later' }; // it has just been changed; the next look finds it
      if (process.platform === 'win32' && s.blocks === 0 && s.size > 4096) return { state: 'cloud' };
      // Without the part for HEIC every single one would start Windows' own script in vain.
      if ((this.cannot?.get(ext) || 0) >= 3) return { state: 'format' };
      const bytes = THROUGH.test(p.path) && this.through ? await this.through(p.path) : new Uint8Array(await fs.promises.readFile(p.path));
      if (this.stopped) return { state: 'later' };
      this.calm();
      return await this.darkroom.photo({ bytes, most: PREVIEW, ...(faces && { faces: FACES, only: 'faces' }) });
    } catch (e) {
      if (this.stopped) return { state: 'later' };
      if (['EBUSY', 'EPERM', 'EACCES', 'ETIMEDOUT'].includes(e.code)) return { state: 'later' }; // in use
      if (/^Windows can’t open/.test(e.message)) {
        (this.cannot ||= new Map()).set(ext, (this.cannot.get(ext) || 0) + 1);
        return { state: 'format' };
      }
      return { state: 'failed' };
    }
  }

  async one(p, got, faces) {
    if (got.state) {
      if (got.state === 'gone') return this.ask('forget', { ids: [p.id] });
      if (faces) return this.ask('faces', { id: p.id, n: 0 });
      return this.ask('mark', { id: p.id, state: got.state });
    }
    try {
      if (faces) {
        const found = await this.eyes.ask('faces', { dir: this.models.dir, big: got.big }, SEE_MS);
        if (!this.faces() || this.stopped) return; // switched off meanwhile
        this.people.add(p.id, found);
        return this.ask('faces', { id: p.id, n: found.length });
      }
      const small = Math.min(got.w, got.h) < 180, vector = small ? null : await this.eyes.ask('see', { dir: this.models.dir, views: got.views }, SEE_MS);
      if (this.stopped) return;
      await this.ask('done', { id: p.id, seen: { w: got.w, h: got.h, gray: got.gray, sharp: got.sharp, preview: got.preview, vector } });
    } catch (e) {
      if (this.stopped) return;
      if (e.fell || /too long/.test(e.message)) return this.ask(faces ? 'faces' : 'mark', { id: p.id, state: 'failed', n: 0 }); // it was too much for it
      throw e;
    }
  }

  /** Once more with those that could not be opened, as after the part for HEIC has been installed. */
  async again() {
    this.cannot = null;
    this.note({ numbers: await this.ask('again') });
    this.hurry(true);
  }

  // --- questions -----------------------------------------------------------------------------------------
  names() {
    return this.faces() && this.people.able && fs.existsSync(this.people.file) ? this.people.named() : [];
  }

  understand(said, base = null) {
    return this.ask('understand', { said, names: this.names(), base });
  }

  /** @param q see ask.js */
  async search(q, { most = 12, from = 0 } = {}) {
    if (!this.has) throw new Error(MISSING);
    const who = (q.who || []).map((g) => this.people.of(g.id));
    return this.ask('search', { q: { ...q, who }, most, from });
  }

  /**
   * Photos that are nearly the same, the best one of each group first. Those that show people are looked at once more, dot by
   * dot: eyes that are closed on one of two shots make it another photo, and which one is the better one is for the user to say.
   * @returns [{ photos, keep: [numbers of those that stay], unsure: whether it is up to them }]
   */
  async alike(ids, { stopped = () => false } = {}) {
    const groups = await this.ask('alike', { ids }, 60e3), until = this.now() + CLOSER_MS, out = [];
    for (const photos of groups) {
      const [best, ...others] = photos, keep = [best.id];
      const seen = new Map(); // the best one in each size that was needed: a small copy is not made larger
      if (photos.some((p) => p.people)) for (const p of others) {
        // What cannot be compared, or not in time, stays.
        const over = () => stopped() || this.now() > until, side = Math.min(CLOSER, Math.max(best.w, best.h), Math.max(p.w, p.h));
        if (!over() && !seen.has(side)) seen.set(side, await this.closer(best, side));
        const one = seen.get(side), two = one && !over() && (await this.closer(p, side));
        if (!two || differs(one, two)) keep.push(p.id);
      }
      out.push({ photos, keep, unsure: keep.length > 1 });
    }
    return out;
  }

  /** The dots of one photo, small. @param side the longer one @returns { w, h, rgb } or null */
  async closer(p, side) {
    try {
      const bytes = THROUGH.test(p.path) && this.through ? await this.through(p.path) : new Uint8Array(await fs.promises.readFile(p.path));
      return (await this.darkroom.photo({ bytes, faces: side, only: 'faces' })).big;
    } catch {
      return null;
    }
  }

  /** Something may hold a file for a moment: the process that has just ended, or a virus scanner. @returns what is still there */
  async wipe(files) {
    let left = gone(files);
    for (let i = 0; i < 10 && left.length; i++) {
      await new Promise((r) => setTimeout(r, 150));
      left = gone(left);
    }
    return left;
  }

  /** Off: nothing that was made of the photos stays on the disk. The photos themselves are not touched. */
  async clear({ models = true } = {}) {
    // The switch goes off first, and that clears without the download: what is asked for beyond that comes right after.
    if (this.clearing) return models && !this.clearing.models ? this.clearing.then(() => this.clear({ models })) : this.clearing;
    this.loading?.abort();
    this.halt();
    this.clearing = (async () => {
      await this.going?.catch(() => {});
      if (this.worker.child && this.ready) await this.worker.ask('drop', {}, 3000).catch(() => {});
      this.worker.end();
      const left = await this.wipe([...this.people.clear(), ...['', '-wal', '-shm', '-journal'].map((end) => this.file + end)]);
      if (models) await this.models.drop('photos').then(() => this.models.drop('faces')).then(() => fs.promises.rm(this.models.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })).catch(() => left.push('models'));
      this.save({ scanned: 0 });
      this.hurried = false;
      this.note({ doing: '', done: 0, total: 0, numbers: null, issue: left.length ? 'I couldn’t delete all of it. Please try again.' : '' });
      return !left.length;
    })().finally(() => (this.clearing = null));
    this.clearing.models = models;
    return this.clearing;
  }

  /** Face groups, the names with them. The photo search stays. */
  async clearFaces({ models = true } = {}) {
    if (this.at.doing === 'faces') this.halt(), await this.going?.catch(() => {});
    const left = await this.wipe(this.people.clear());
    if (this.wanted() && fs.existsSync(this.file)) await this.ask('faceless').catch(() => {});
    if (models) await this.models.drop('faces').catch(() => {});
    this.note(left.length ? { issue: 'I couldn’t delete the face groups. Please try again.' } : {});
    return !left.length;
  }

  /** What the page and Bob's words are made of. */
  status() {
    const has = this.has, numbers = this.at.numbers, held = this.held();
    const todo = !!numbers && (numbers.waiting > 0 || (this.faces() && this.models.has('faces') && numbers.faceless > 0));
    return { ...this.at, on: this.wanted(), has, size: size('photos'), kept: fs.existsSync(this.file), held, todo: todo || (has && !this.kept.scanned), hurried: !!this.hurried, scanned: this.kept.scanned, faces: this.faces(), facesHas: this.models.has('faces'), facesSize: size('faces'), able: this.people.able, unread: !!this.people.unread };
  }

  close() {
    this.quitting = true;
    clearInterval(this.timer);
    clearInterval(this.watch);
    clearTimeout(this.home);
    this.loading?.abort();
    this.halt();
    this.worker.end();
    if (this.people.timer) this.people.save();
  }
}

module.exports = { Photos, Worker, OFF, MISSING };
