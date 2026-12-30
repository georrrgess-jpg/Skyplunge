'use strict';
// Photoshop from the inside, for ../packs/photoshop and ../parts/photoshop: no mouse, no window in front, and the user goes on
// with something else. The steps come in the photo language of ../craft/picture/ops.js. Here is decided which picture is
// meant, which files may be used, what has to be asked, where a new file goes and what undo has to know; the work itself is
// done by the fixed functions in ./script.
//
//   shop.run(steps, { signal, agreed: (question) => yes, known, step })   @returns { doc, done, notes, files } or { denied }
//   shop.state()       the open picture and its layers
//   shop.see()         the same as a small JPEG
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker } = require('worker_threads');
const { Helper } = require('../office/helper');
const { ComError } = require('../office/com-error');
const { leave, known: watched } = require('../leave');
const { mark } = require('../undo/back');
const { OPS, IMAGE } = require('../craft/picture/ops');
const { allowed, FILE } = require('../craft/picture/files');
const { sizeOf, DPI } = require('../craft/picture/sizes');
const { refuses } = require('../craft/picture/people');
const { codeFor } = require('./script');

const QUICK_MS = 25e3, STEP_MS = 40e3, SLOW_MS = 240e3, START_MS = 120e3, LONGEST_MS = 20 * 60e3;
const SLOW = new Set(['subject', 'cutout', 'raw', 'generate', 'expand', 'action', 'open', 'place', 'replace']);
const LINGER_MS = 6000; // after a stop: how long the step that runs may still tell how far it got
const FILES = new Set(['export', 'save', 'undo']); // steps that are jobs of their own
const NAMES_FILE = new Set(['open', 'place', 'replace']);
const MOST = 500; // pictures in one go
const PAPER = new Set(['pdf', 'tif', 'jpg', 'psd']);

/** The helper of Office with a thread and time limits of its own: a filter on a large picture takes longer than any cell. */
class PhotoshopHelper extends Helper {
  constructor(options = {}) {
    super({ make: (stop) => { const w = new Worker(path.join(__dirname, 'worker.js'), { workerData: { stop } }); return watched(w, () => leave(w, stop)); }, ...options });
  }

  give(job, signal) {
    this.limit = this.long = job.limit || QUICK_MS;
    return super.give(job, signal).catch((e) => { throw e.code === 'failed' && /reach Office/.test(e.message) ? new ComError('failed', 'I can’t reach Photoshop on this PC') : e; });
  }
}

const programs = () => [...new Set([process.env.ProgramFiles, process.env.ProgramW6432, 'C:\\Program Files'].filter(Boolean))].map((d) => path.join(d, 'Adobe'));
function installed() {
  return programs().some((d) => { try { return fs.readdirSync(d).some((n) => /^Adobe Photoshop (?!Elements)/i.test(n)); } catch { return false; } });
}

const clean = (name) => String(name).replace(/[<>:"|?*\\/\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 100).trim();
/** A file name that nothing has yet. */
function free(dir, base, ending) {
  for (let i = 1; ; i++) {
    const file = path.join(dir, `${base}${i > 1 ? ` ${i}` : ''}.${ending}`);
    if (!fs.existsSync(file)) return file;
  }
}
const says = (s) => s.op + (s.args.layer || s.args.text || s.args.name ? ` “${String(s.args.layer || s.args.text || s.args.name).slice(0, 30)}”` : '');

class Photoshop {
  /**
   * @param deps { input, settings?, documents: () => the user's Documents folder, undo: () => the pieces of ../parts/undo or null,
   *   helper, on: whether this PC could have it, there: () => whether it is installed }
   */
  constructor({ helper = new PhotoshopHelper(), on = process.platform === 'win32', there = installed, ...deps }) {
    Object.assign(this, { helper, on, there }, deps);
    this.pin = null; // the picture that this job is about: whoever looks at another one meanwhile is not in its way
    this.made = []; // files that came out of this, which may be used again
    this.last = null; // what undo would take back
  }

  /** A new job may be about another picture. */
  begin() {
    this.pin = null;
  }

  /** For somebody who works beside this one: the same Photoshop, with a picture of their own. */
  apart() {
    return Object.assign(Object.create(Photoshop.prototype), this, { pin: null, last: null, made: [...this.made] });
  }

  windows() { return this.input.listWindows().filter((w) => (w.exe || '').toLowerCase() === 'photoshop'); }
  front() { return this.on && !this.helper.missing.has('photoshop') && this.windows().some((w) => w.front); }

  /** Whether there is any use in telling of it. */
  here() {
    if (!this.on || this.helper.missing.has('photoshop')) return false;
    if (this.windows().length) return true;
    if (!this.looked || Date.now() - this.looked.at > 10 * 60e3) this.looked = { at: Date.now(), yes: !!this.there() };
    return this.looked.yes;
  }

  // --- one job ----------------------------------------------------------------------------------
  /**
   * @param job as ./script/main.jsx takes it  @param about { signal, start, limit }
   * @returns what came of it. With steps that is also how far they got, so only a job without any throws when it fails
   */
  async ask(job, { signal, start = false, limit = QUICK_MS } = {}) {
    if (!this.on) throw new ComError('missing', 'Photoshop can’t be reached on this PC');
    if (signal?.aborted) throw new ComError('stopped', 'it was stopped');
    const stop = path.join(os.tmpdir(), `bob-ps-stop-${process.pid}-${Math.random().toString(36).slice(2, 10)}`), late = new AbortController(), windows = this.windows().length > 0;
    let timer = null;
    // A script can't be broken off from outside. It looks for this file before each step, and what it had done by then is told.
    const cancel = () => {
      try { fs.writeFileSync(stop, ''); } catch {}
      (timer = setTimeout(() => late.abort(), LINGER_MS)).unref?.();
    };
    signal?.addEventListener('abort', cancel, { once: true });
    const whole = { ...job, doc: job.doc === undefined ? this.pin : job.doc, stop };
    const over = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (!late.signal.aborted) return fs.rm(stop, { force: true }, () => {});
      setTimeout(() => fs.rm(stop, { force: true }, () => {}), LONGEST_MS).unref?.(); // it still runs, and has yet to see it
    };
    try {
      const got = await this.helper.ask({ app: 'photoshop', do: job.do, code: codeFor(whole), windows, start, limit: Math.min(LONGEST_MS, limit + (start && !windows ? START_MS : 0)) }, { signal: late.signal });
      if (got.failed && !job.steps) throw new ComError(got.failed.code || 'failed', got.failed.why);
      if (got.doc && job.do !== 'one') this.pin = { id: got.doc.id, name: got.doc.name };
      return got;
    } finally { over(); }
  }

  state(signal) { return this.ask({ do: 'state' }, { signal }); }

  /** The picture as it looks now, as a data address. */
  async see(signal) {
    const file = path.join(os.tmpdir(), `bob-ps-see-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`);
    try {
      const got = await this.ask({ do: 'export', write: { file, as: 'jpg', long: 1000, shrink: true, quality: 70 } }, { signal, limit: 90e3 });
      return { doc: got.doc, url: `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}` };
    } finally { fs.rm(file, { force: true }, () => {}); }
  }

  // --- the steps ----------------------------------------------------------------------------------
  /** What is wrong before anything has begun: files that are not to be read, and what is not done to people. */
  check(steps, { known = '', wish = '' } = {}) {
    for (const { op, args } of steps) {
      if (NAMES_FILE.has(op)) {
        if (!allowed(args.file, { known: `${known}\n${this.made.join('\n')}` })) throw new ComError('nothing', `I may only use pictures that you name or that are in your own folders, so not ${args.file}`);
        if (!fs.existsSync(args.file)) throw new ComError('nothing', `there is no file ${args.file}`);
      }
      const no = op === 'generate' && (refuses(args.prompt) || (!args.prompt && refuses(wish)));
      if (no) throw new ComError('refused', no);
    }
    if (steps.length > 1 && steps.some((s) => s.op === 'undo')) throw new ComError('nothing', 'undo has to stand alone');
  }

  async run(steps, { signal, agreed = async () => false, known = '', wish = '', step = () => {} } = {}) {
    this.check(steps, { known, wish });
    if (steps[0].op === 'batch') return this.batch(steps, { signal, agreed, step, known });
    if (steps[0].op === 'undo') return this.undoLast(signal);
    for (const s of steps) if (OPS[s.op].asks && !(await agreed(OPS[s.op].asks(s.args)))) return { denied: true };
    const book = this.undo?.()?.current?.() || null, out = { doc: null, done: [], notes: [], files: [] };
    for (let i = 0; i < steps.length;) {
      let to = i;
      while (to < steps.length && !FILES.has(steps[to].op)) to++;
      try {
        if (to > i) await this.change(steps.slice(i, to), out, { signal, book });
        else {
          const s = steps[to++];
          if (s.op === 'save') { if (!(await this.save(out, { signal, agreed, book }))) return { ...out, denied: true }; }
          else await this.export(s.args, out, { signal, book });
          out.done.push(s.op);
        }
      } catch (e) {
        if (e.code === 'stopped' || !(steps.length > 1 || e.step)) throw e;
        // Which one it was, what stays and what was not done: nobody should have to guess, or do the first half twice.
        const bad = steps[out.done.length], left = steps.length - out.done.length - 1;
        throw Object.assign(new ComError(e.code || 'failed', `step ${out.done.length + 1} (${says(bad)}) did not work: ${e.message}.${out.done.length ? ` Done before it, and still there: ${out.done.join(', ')}.` : ' Nothing was changed.'}${left ? ` Not done: ${steps.slice(-left).map((s) => s.op).join(', ')}.` : ''}`), { done: out.done.length, out });
      }
      i = to;
    }
    return out;
  }

  async change(steps, out, { signal, book }) {
    const limit = steps.reduce((ms, s) => ms + (SLOW.has(s.op) ? SLOW_MS : STEP_MS), QUICK_MS), start = ['open', 'new'].includes(steps[0].op);
    const got = await this.ask({ do: 'run', steps: steps.map(({ op, args }) => ({ op, args })) }, { signal, start, limit });
    for (const u of got.undo || []) this.note(u, book);
    out.doc = got.doc || out.doc;
    out.notes.push(...(got.notes || []));
    out.done.push(...steps.slice(0, got.done).map((s) => s.op));
    if (got.stopped) throw new ComError('stopped', 'it was stopped');
    if (got.failed) throw Object.assign(new ComError(got.failed.code || 'failed', got.failed.why), { step: true });
  }

  // --- files ----------------------------------------------------------------------------------------
  /** What an export comes to in pixels. Paper gets the room round it that is cut off, on each side. */
  measures({ as, size, long, quality, print, bleed }, doc) {
    if (print && !PAPER.has(as)) throw new ComError('nothing', `print=yes is CMYK, which ${as} can’t hold; use as=pdf, tif or jpg`);
    if (bleed && !print) throw new ComError('nothing', 'bleed= is for print=yes');
    const it = size ? sizeOf(size) : null, edge = Math.round(((bleed || 0) / 25.4) * DPI) * 2, box = it ? [it.w + edge, it.h + edge] : edge ? [doc.w + edge, doc.h + edge] : null;
    return { as, ...(box ? { w: box[0], h: box[1] } : long ? { long } : {}), ...(quality ? { quality } : {}), ...(print ? { print: true, dpi: DPI } : it?.mm ? { dpi: DPI } : {}) };
  }

  async export(args, out, { signal, book }) {
    const doc = out.doc || (await this.state(signal)).doc, own = doc.full && FILE.test(doc.full) && fs.existsSync(path.dirname(doc.full));
    const dir = own ? path.dirname(doc.full) : path.join(this.documents(), 'Bob'), base = clean((args.name || '').replace(/\.(?:png|jpe?g|webp|tiff?|pdf|psd)$/i, '')) || clean(doc.name.replace(/\.\w{2,4}$/, '') + (args.size ? ` ${args.size}` : '')) || 'Picture';
    const write = this.measures(args, doc);
    fs.mkdirSync(dir, { recursive: true });
    const file = free(dir, base, args.as), got = await this.ask({ do: 'export', write: { ...write, file } }, { signal, limit: SLOW_MS });
    if (!fs.existsSync(file)) throw new ComError('failed', 'the file is not there, though Photoshop said nothing');
    out.doc = got.doc || out.doc;
    out.notes.push(...(got.notes || []));
    out.files.push({ path: file, w: got.file.w, h: got.file.h, dpi: got.file.dpi, mode: got.file.mode });
    this.made.push(file);
    await this.noteFile(file, book);
  }

  /** So that “undo that” can put a new file into the Recycle Bin. */
  async noteFile(file, book) {
    const undo = this.undo?.();
    if (!undo || !book) return;
    undo.journal.step(book, { op: 'made', how: 'export', time: Date.now(), to: file, stamp: await require('../undo/hands').stamp(file).catch(() => null) });
  }

  async save(out, { signal, agreed, book }) {
    const { doc, saved } = await this.state(signal), undo = this.undo?.();
    if (!doc.full) throw new ComError('nothing', `“${doc.name}” was never saved; export as=psd writes it into a new file`);
    if (saved) { out.doc = doc; out.notes.push('it was saved already'); return true; }
    if (!(await agreed(`Save over the file “${path.win32.basename(doc.full)}”?`))) return false;
    if (undo && book) {
      const before = await mark(doc.full).catch(() => null), copy = before && (await undo.journal.keep(book, doc.full));
      if (copy) undo.journal.step(book, { op: 'doc', win: String(this.windows()[0]?.id || ''), file: doc.full, copy, before, pending: true });
    }
    await this.ask({ do: 'save' }, { signal, limit: SLOW_MS });
    out.doc = doc;
    out.saved = doc.full;
    return true;
  }

  /** The same steps for every picture in a folder. The originals are opened, copied and closed as they were. */
  async batch([{ args: { folder } }, ...rest], { signal, agreed, step, known }) {
    if (!allowed(path.join(folder, 'picture.jpg')) && !allowed(folder, { known })) throw new ComError('nothing', `I may only use folders that you name or that are among your own, so not ${folder}`);
    const bad = rest.find((s) => ['open', 'new', 'save', 'undo', 'action'].includes(s.op)), files = this.pictures(folder);
    if (bad) throw new ComError('nothing', `${bad.op} is not for a whole folder; each picture is opened and closed by itself`);
    if (rest.slice(0, -1).some((s) => s.op === 'export')) throw new ComError('nothing', 'with a folder, export has to be the last line');
    const last = rest.at(-1)?.op === 'export' ? rest.pop().args : null;
    if (!rest.length && !last) throw new ComError('nothing', 'batch needs the steps for each picture after it');
    if (!files.length) throw new ComError('nothing', `there are no pictures in ${folder}`);
    if (files.length > MOST) throw new ComError('nothing', `there are ${files.length} pictures in it, and ${MOST} at once is the most`);
    for (const s of rest) if (OPS[s.op].asks && !(await agreed(`${OPS[s.op].asks(s.args)} That is for each of ${files.length} pictures.`))) return { denied: true };
    const day = new Date().toLocaleDateString('sv'), book = this.undo?.()?.current?.() || null, out = { doc: null, done: [], notes: [], files: [], failed: [], total: files.length };
    let dir = path.join(folder, `Bob ${day}`);
    for (let i = 2; fs.existsSync(dir); i++) dir = path.join(folder, `Bob ${day} ${i}`);
    fs.mkdirSync(dir, { recursive: true });
    out.folder = dir;
    const limit = rest.reduce((ms, s) => ms + (SLOW.has(s.op) ? SLOW_MS : STEP_MS), SLOW_MS);
    let same = 0;
    for (const [i, file] of files.entries()) {
      if (signal?.aborted) break;
      step(`Picture ${i + 1} of ${files.length}`);
      const ending = path.extname(file).slice(1).toLowerCase(), as = last?.as || { png: 'png', webp: 'webp', tif: 'tif', tiff: 'tif', psd: 'psd' }[ending] || 'jpg', to = free(dir, clean(path.basename(file, path.extname(file))) || 'Picture', as);
      try {
        // A print size with an edge but no size of its own depends on each picture, which only the script knows; so that needs size=.
        if (last?.bleed && !last.size) throw new ComError('nothing', 'for a whole folder, bleed= needs size= as well');
        const got = await this.ask({ do: 'one', doc: null, file, steps: rest.map(({ op, args }) => ({ op, args })), write: { ...this.measures({ ...last, as }, { w: 0, h: 0 }), file: to } }, { signal, limit, start: !i });
        if (got.stopped) break;
        if (got.failed) throw new ComError(got.failed.code, `${rest[got.done] ? `${says(rest[got.done])}: ` : ''}${got.failed.why}`);
        if (!fs.existsSync(to)) throw new ComError('failed', 'no file came out of it');
        out.files.push({ path: to });
        this.made.push(to);
        await this.noteFile(to, book);
        same = 0;
      } catch (e) {
        if (e.code === 'stopped') break;
        if (['missing', 'closed', 'busy', 'slow'].includes(e.code)) { out.broke = e.message; break; }
        out.failed.push({ name: path.basename(file), why: e.message });
        same = e.message === this.why ? same + 1 : 1;
        this.why = e.message;
        if (same >= 3 && !out.files.length) { out.broke = `the first three all failed the same way: ${e.message}`; break; }
      }
    }
    if (signal?.aborted) out.stopped = true;
    if (!out.files.length) fs.rmdir(dir, () => {});
    out.done = rest.map((s) => s.op);
    return out;
  }

  pictures(folder) {
    let names;
    try { names = fs.readdirSync(folder, { withFileTypes: true }); } catch { throw new ComError('nothing', `there is no folder ${folder}`); }
    return names.filter((d) => d.isFile() && IMAGE.test(d.name) && !/\.(?:xcf|avif)$/i.test(d.name) && !d.name.startsWith('.')).map((d) => path.join(folder, d.name)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  }

  // --- taking it back --------------------------------------------------------------------------
  /** Notes a change for undo. Without a job that is one of its own, as when it was done on the spot. */
  note(step, book) {
    this.last = { step, book: null, it: null };
    const undo = this.undo?.();
    if (!undo) return;
    const { journal } = undo, it = { op: 'office', app: 'photoshop', doc: step.doc.name, title: step.doc.name, step };
    if (book) { journal.step(book, it); this.last = { step, book, it }; return; }
    const { text = '', said = '' } = this.now || {}, own = journal.begin({ text, how: 'instant' });
    journal.step(own, it);
    journal.patch(own, { end: Date.now(), said, outcome: 'done' });
    journal.close(own);
    this.last = { step, book: own, it };
  }

  /** Bob's own `undo` line: what he did here last. */
  async undoLast(signal) {
    const last = this.last;
    const got = await this.ask(last ? { do: 'undo', doc: last.step.doc, undo: last.step, redo: false } : { do: 'undo' }, { signal, limit: STEP_MS });
    if (last?.it) this.undo?.()?.journal.mark?.(last.book, last.it, { undone: true });
    this.last = null;
    return { doc: got.doc, done: ['undo'], notes: got.notes || [], files: [] };
  }

  /** As ../undo/back wants it. Photoshop itself is asked whether everything is as Bob left it. */
  way(s, { redo }) {
    const act = async () => {
      const pin = this.pin;
      try {
        await this.ask({ do: 'undo', doc: s.step.doc, undo: s.step, redo }, { limit: STEP_MS });
      } catch (e) {
        if (['closed', 'gone', 'missing'].includes(e.code)) throw new Error(`“${s.title}” is not open any more, so what I did there stays`);
        throw ['changed', 'nothing'].includes(e.code) ? e : new Error(`Photoshop did not let me: ${e.message}`);
      } finally { this.pin = pin; }
      return {};
    };
    return { act, pretend() {} };
  }
}

module.exports = { Photoshop, PhotoshopHelper, installed, free, clean };
