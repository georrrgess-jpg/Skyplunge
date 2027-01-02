'use strict';
// Word, Excel, PowerPoint and classic Outlook for ../packs/office and ../parts/office: which one is meant, which
// document, what has to be asked first, and what the journal has to know to take it back.
const fs = require('fs');
const path = require('path');
const { Helper } = require('./helper');
const { PROGRAMS } = require('./attach');
const { ComError } = require('./com-error');
const { mark } = require('../undo/back');

const EXES = { winword: 'word', excel: 'excel', powerpnt: 'powerpoint', outlook: 'outlook' };
const ENDING = { word: '.docx', excel: '.xlsx', powerpoint: '.pptx' };
const LOCAL = /^(?:[a-z]:[\\/]|\\\\|\/)/i; // and not an address in the cloud
const win = path.win32;

class Office {
  /**
   * @param deps { agent, input, documents: () => the user's Documents folder, undo: () => the pieces of ../parts/undo or null,
   *   helper, on: whether this PC could have it }
   */
  constructor({ helper = new Helper(), on = process.platform === 'win32', ...deps }) {
    Object.assign(this, { helper, on }, deps);
    this.pins = new Map(); // the document that this job is about, by program: whoever opens another one meanwhile is not in its way
    this.warned = new Set(); // workbooks where he has said that Excel's own undo starts afresh
    this.mails = []; // as they were numbered last
    this.draft = null;
  }

  /** A new job may be about another document. */
  begin() {
    this.pins.clear();
    this.emptied = '';
    this.draft = null;
  }

  windows(key) {
    return this.input.listWindows().filter((w) => EXES[(w.exe || '').toLowerCase()] === key).sort((a, b) => !!b.front - !!a.front);
  }

  /** The program that Bob works in now, if it is one of these: 'word', 'excel', … or ''. */
  front() {
    if (!this.on) return '';
    const w = this.input.listWindows().find((x) => x.front), key = EXES[(w?.exe || '').toLowerCase()] || '';
    return key && !this.helper.missing.has(key) ? key : '';
  }

  /** Whether there is any use in telling of this one. */
  can(key) {
    return this.on && !this.helper.missing.has(key) && this.windows(key).length > 0;
  }

  /**
   * Does one job without mouse, keyboard or focus.
   * @param hwnd one window of it that is meant, whether it is in front or not
   */
  async ask(key, what, args = {}, { signal, start = false, doc, hwnd } = {}) {
    if (!this.on) throw new ComError('missing', `${PROGRAMS[key].name} can’t be reached on this PC`);
    const all = this.windows(key), first = all.find((w) => String(w.id) === String(hwnd)), windows = first ? [first, ...all.filter((w) => w !== first)] : all;
    const pin = doc || (hwnd === undefined ? this.pins.get(key) : undefined);
    const got = await this.helper.ask({ app: key, do: what, args, start, doc: pin, windows: windows.map((w) => Number(w.id)), title: windows[0]?.title || '' }, { signal });
    if (got.full && !doc) this.pins.set(key, got.full);
    if (got.undo) this.note(key, got);
    if (got.emptied && !this.warned.has(got.full)) this.warned.add(got.full), (this.emptied = got.undo ? 'mine' : 'all');
    return got;
  }

  /** What there is to say once after a change in a workbook: Excel forgets what the user did before it. '' when nothing was lost. */
  hint() {
    const lost = this.emptied;
    this.emptied = '';
    return lost ? ` Ctrl+Z in Excel can’t go back past this any more${lost === 'mine' ? '; “undo that” takes back what I did' : ''}.` : '';
  }

  /** Another document from now on. */
  async use(key, doc, signal) {
    const got = await this.ask(key, 'state', {}, { signal, doc });
    this.pins.set(key, got.full);
    return got;
  }

  // --- taking it back --------------------------------------------------------------------------
  /** Notes a change for undo. Without a job that is one of its own, as when it was done on the spot. */
  note(key, { undo: step, name = '', full = '' }) {
    const undo = this.undo?.();
    if (!undo) return;
    const { journal } = undo, job = undo.current(), it = { op: 'office', app: key, doc: full, title: name || PROGRAMS[key].name, step };
    if (job) return void journal.step(job, it);
    const { text = '', said = '' } = this.now || {}, own = journal.begin({ text, how: 'instant' });
    journal.step(own, it);
    journal.patch(own, { end: Date.now(), said, outcome: 'done' });
    journal.close(own);
  }

  /** As ../undo/back wants it. The program itself looks whether everything is as Bob left it. */
  way(s, { redo }) {
    const act = async () => {
      try {
        const got = await this.helper.ask({ app: s.app, do: 'undo', args: { step: s.step, redo }, doc: s.doc || undefined, windows: this.windows(s.app).map((w) => Number(w.id)) });
        if (got?.stays) return { stays: got.stays, note: got.note };
      } catch (e) {
        if (['closed', 'gone'].includes(e.code) || (e.code === 'nothing' && / is open/.test(e.message))) throw new Error(`“${s.title}” is not open any more, so what I did there stays`);
        throw e.code === 'nothing' ? e : new Error(`${PROGRAMS[s.app].name} did not let me: ${e.message}`);
      }
      return {};
    };
    return { act, pretend() {} };
  }

  // --- files ----------------------------------------------------------------------------------------
  /** Where a file with this name goes: beside the document when that is on this PC, or else in Documents. */
  fileFor(key, state, name, ending = ENDING[key]) {
    const clean = (name || state.name.replace(/\.\w{2,5}$/, '')).trim().replace(/^["“]|["”]$/g, '');
    const file = clean.toLowerCase().endsWith(ending) ? clean : `${clean.replace(/\.(?:docx?|xlsx?|pptx?|pdf)$/i, '')}${ending}`;
    if (LOCAL.test(file)) return file;
    if (/[<>:"|?*\\/]/.test(file)) throw new ComError('nothing', 'a file can’t have that name');
    return win.join(LOCAL.test(state.folder) ? state.folder : this.documents(), file);
  }

  /**
   * Saves a document, under another name when one is given.
   * @param agreed (question) => whether they said yes
   * @returns { file } or { denied }
   */
  async save(key, { name = '', signal, agreed }) {
    const now = await this.ask(key, 'state', {}, { signal });
    if (!name && !now.folder) throw new ComError('nothing', `“${now.name}” was never saved, so it needs a name: save as NAME`);
    if (!name && now.readonly) throw new ComError('nothing', `“${now.name}” can only be read, so it needs another name: save as NAME`);
    const as = name ? this.fileFor(key, now, name) : '', there = as && fs.existsSync(as);
    if (there && as.toLowerCase() !== now.full.toLowerCase() && !(await agreed(`Replace the file “${win.basename(as)}”?`))) return { denied: true };
    if (!as || there) await this.keep(as || now.full, key);
    const got = await this.ask(key, 'save', { as }, { signal, doc: now.full });
    this.pins.set(key, got.full);
    return { file: got.full, name: got.name };
  }

  /** Deletes a slide. The deck is kept as it was beside the journal, or else the question is asked first. */
  async cut(key, { n, signal, agreed }) {
    const undo = this.undo?.(), { journal } = undo || {}, job = undo?.current(), folder = job && journal.dir && journal.days() > 0 ? journal.folderOf(job) : '';
    if (folder) fs.mkdirSync(folder, { recursive: true });
    const copy = folder ? path.join(folder, `slides-${Date.now().toString(36)}.pptx`) : '';
    const got = await this.ask(key, 'cut', { n, copy }, { signal });
    if (!got.ask) return got;
    return (await agreed(`${got.ask.charAt(0).toUpperCase()}${got.ask.slice(1)}?`)) ? this.ask(key, 'cut', { n, sure: true }, { signal }) : { denied: true };
  }

  /** What a file was like before it is written over. ../undo/watch looks at the end of the job whether it was. */
  async keep(file, key) {
    const undo = this.undo?.(), job = undo?.current();
    if (!job || !LOCAL.test(file)) return;
    const before = await mark(file).catch(() => null), copy = before && (await undo.journal.keep(job, file));
    if (copy) undo.journal.step(job, { op: 'doc', win: String(this.windows(key)[0]?.id || ''), file, copy, before, pending: true });
  }

  async pdf(key, { name = '', signal, agreed }) {
    const now = await this.ask(key, 'state', {}, { signal }), file = this.fileFor(key, now, name, '.pdf');
    if (fs.existsSync(file) && !(await agreed(`Replace the file “${win.basename(file)}”?`))) return { denied: true };
    const got = await this.ask(key, 'pdf', { file }, { signal, doc: now.full });
    return { ...got, file };
  }
}

module.exports = { Office, EXES };
