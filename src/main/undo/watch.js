'use strict';
// Looks over Bob's shoulder while he works with mouse and keyboard, so that this can be
// taken back as well: what a document was like before he typed in it, what was in a folder
// before he dragged files about, which windows were there, and in which one he typed.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { appOf, pageTitle } = require('../guides');
const { isBrowser } = require('../apps');
const { labelRisk } = require('../risk');
const { inside, look } = require('./pick');
const { key, same } = require('./where');
const { mark } = require('./back');
const hands = require('./hands');
const bin = require('./bin');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (promise, ms) => Promise.race([promise, sleep(ms).then(() => undefined)]);

const LETTERS = new Set(['type', 'write', 'live', 'paste', 'fill', 'set', 'insert', 'cell', 'change']);
const EDITS = /^(?:backspace|delete|del|enter|return|space|tab|ctrl\+(?:shift\+)?[xvbiukzy]|ctrl\+(?:enter|backspace|delete|shift\+v|[1-9])|shift\+(?:insert|delete)|.)$/i;
const SAVES = /^(?:ctrl\+(?:shift\+)?s|f12|alt\+f4|ctrl\+w|ctrl\+f4)$/i;
const POINTS = new Set(['click', 'double', 'right', 'middle', 'drag', 'press', 'menu', 'list', 'stroke']);
const OPENS = new Set(['open', 'file']);
const SENDS = new Set(['whatsapp', 'discord', 'slack', 'teams', 'telegram', 'signal', 'messenger', 'terminal']); // enter sends or runs it, and no ctrl+z brings it back
const WHOLE = 119000; // of a longer text Windows gives only the beginning, so nobody can tell what has changed

const digest = (text) => crypto.createHash('sha1').update(text).digest('hex');
const combos = (cmd) => (cmd.op === 'key' ? cmd.combos.map((c) => c.join('+')) : []);
const isFolder = (w) => !!w && /^(?:explorer|pcmanfm|thunar|nautilus)$/i.test(w.exe || '') && !!w.title;

/** Which folders are open in File Explorer: [{ id, name, path }]. It takes about half a second, on the side. */
function openFolders() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; (New-Object -ComObject Shell.Application).Windows() | ForEach-Object { try { '{0}|{1}|{2}' -f $_.HWND, $_.LocationName, $_.Document.Folder.Self.Path } catch {} }";
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 5000 }, (err, out) => resolve(err ? [] : String(out).split(/\r?\n/).map((l) => /^(\d+)\|([^|]*)\|(.+)$/.exec(l)).filter(Boolean).map(([, id, name, p]) => ({ id, name, path: p.trim() })))));
}

class Watch {
  /**
   * @param deps { agent, input, uia, files, journal, where, tasks(): the task list or null, folders(): see openFolders }
   */
  constructor(deps) {
    Object.assign(this, { folders: openFolders }, deps);
    this.job = null;
    this.reset();
  }

  reset() {
    this.docs = new Map(); // window → a promise that its document is safe
    this.typed = new Map(); // window → { step, before }
    this.listings = new Map(); // folder → what was in it
    this.looked = new Map(); // "window|title" → a promise of its folder
    this.acts = new Set();
    this.opened = false;
    this.windows = null; // those that were open at the start
  }

  /** A job begins, or goes on. @param windows those that were open before, if something was done for it already */
  begin(job, windows = null) {
    this.job = job;
    this.reset();
    if (job.assistAccess || this.agent.assistPrivate?.()) return;
    this.windows = windows || this.ids();
    this.ahead();
  }

  /** Looks at what is in front while there is time for it, so that no key has to wait for that later. */
  ahead(w = this.front()) {
    if (!w || this.job?.assistAccess || this.agent.assistPrivate?.(w.id) || isBrowser(w)) return;
    if (isFolder(w)) return void this.folderAhead(w);
    const id = String(w.id);
    if (SENDS.has(appOf(w)) || this.typed.has(id)) return;
    const t = { title: w.title, exe: w.exe || '', before: '' };
    t.ready = this.textOf(w).then((text) => (t.before = text));
    this.typed.set(id, t);
  }

  ids() {
    return new Set(this.input.listWindows().map((w) => String(w.id)));
  }

  /** The window in front. */
  front() {
    return this.agent.front() || null;
  }

  // --- before a command ----------------------------------------------------------------
  /** Waits only where it has to: the state from before is gone once the command has run. */
  async before(cmd) {
    if (!this.job || this.job.assistAccess || this.agent.assistPrivate?.()) return;
    const keys = combos(cmd), w = this.front();
    if (cmd.op === 'task') this.list = this.tasks?.()?.items.map((t) => structuredClone(t));
    if (!w) return;
    if (isFolder(w)) {
      if (LETTERS.has(cmd.op) || POINTS.has(cmd.op) || keys.some((k) => EDITS.test(k) || /^f2$|\+n$|^ctrl\+z$/i.test(k))) await within(this.folderAhead(w), 1500);
      return;
    }
    if (isBrowser(w)) return;
    const letters = LETTERS.has(cmd.op) || keys.some((k) => EDITS.test(k));
    if (letters || POINTS.has(cmd.op)) this.guardDocument(w);
    if (letters) {
      this.ahead(w);
      const t = this.typed.get(String(w.id));
      if (t && !t.sure) {
        await within(t.ready, 400);
        t.sure = true;
        if (!t.before) t.ready = null; // what comes in from now on may have the new letters in it
        t.first = t.before;
      }
    }
    // The document itself changes only when it is saved, so only then the copy has to be there.
    if (keys.some((k) => SAVES.test(k)) || (POINTS.has(cmd.op) && /\b(?:save|close|yes|replace)\b/i.test(cmd.label || cmd.names?.join(' ') || ''))) await within(this.docs.get(String(w.id)), 2500);
  }

  async textOf(w) {
    if (this.job?.assistAccess || this.agent.assistPrivate?.(w.id)) return '';
    const text = await Promise.resolve(this.uia.text?.(w.id)).catch(() => '');
    return text && text.length < WHOLE ? digest(text) : '';
  }

  /** Keeps a copy of the document in this window, as it is on the disk now. */
  guardDocument(w) {
    if (this.job?.assistAccess || this.agent.assistPrivate?.(w.id)) return;
    const id = String(w.id);
    if (this.docs.has(id)) return this.docs.get(id);
    const { job } = this;
    const work = this.documentsOf(w).then(async (found) => {
      for (const file of found) {
        if (job.steps.some((s) => s.op === 'doc' && same(s.file, file))) continue;
        const before = await mark(file), copy = await this.journal.keep(job, file);
        if (copy) this.journal.step(job, { op: 'doc', win: id, file, copy, before, pending: true });
      }
    }).catch((e) => console.error('Could not keep a copy:', e.message));
    this.docs.set(id, work);
    return work;
  }

  /** "*Budget.xlsx - Excel" to the files of that name. More than one may have it, so all of them are kept until it shows which one changed. */
  async documentsOf(w) {
    if (this.job?.assistAccess || this.agent.assistPrivate?.(w.id)) return [];
    const title = pageTitle(w.title).replace(/^[*●•]\s*/, '');
    const name = title.split(/\s+[-–—]\s+(?=[^-–—]*$)/)[0].replace(/\s*(?:\[[^\]]*\]|\((?:read-only|protected view|[^)]*mode)\)|[-–—]\s*(?:saved|protected view|read-only|compatibility mode|autorecovered).*)$/gi, '').trim();
    if (!name || name === title || /^(?:untitled|document\d*|book\d*|presentation\d*|new tab)$/i.test(name)) return [];
    if (path.isAbsolute(name)) return (await look(name)) ? [name] : []; // some editors show the whole path
    const hits = (await this.files.find(name)).filter((h) => h.score === 3);
    const program = { excel: /\.(?:xlsx?|csv|tsv|ods)$/i, word: /\.(?:docx?|rtf|odt|txt)$/i, powerpoint: /\.(?:pptx?|odp)$/i }[appOf(w)];
    return hits.map((h) => h.file).filter((f) => !program || program.test(f)).slice(0, 4);
  }

  // --- folders ------------------------------------------------------------------------------
  /** Notes what is in the folder in front, before anything there is changed. */
  folderAhead(w = this.front()) {
    if (!isFolder(w)) return null;
    const id = `${w.id}|${w.title}`;
    if (!this.looked.has(id)) {
      this.looked.set(id, this.folderIn(w).then(async (dir) => {
        if (!dir || this.listings.has(key(dir)) || this.where.against(dir)) return dir;
        const files = await inside(dir).catch(() => null);
        if (files && !this.listings.has(key(dir))) this.listings.set(key(dir), { dir, files });
        return dir;
      }).catch(() => null));
    }
    return this.looked.get(id);
  }

  /** The folder that a window of File Explorer shows, or null. */
  async folderIn(w = this.front()) {
    if (!isFolder(w)) return null;
    const open = (await this.folders()).filter((f) => String(f.id) === String(w.id));
    // One window can hold several tabs, and only the title tells which one is showing.
    const shown = open.length > 1 ? open.filter((f) => f.name && w.title.toLowerCase().startsWith(f.name.toLowerCase())) : open;
    return shown.length === 1 && path.isAbsolute(shown[0].path) ? shown[0].path : null;
  }

  /** What has happened in the folders that were in front, worked out from what is there now. */
  async compare(job, listings) {
    const all = [...listings.values()];
    if (!all.length) return;
    const known = new Set(job.steps.flatMap((s) => [s.from, s.to, s.file].filter(Boolean).map(key)));
    const was = new Map(), now = new Map();
    for (const { files } of all) for (const f of files) if (f.id) was.set(f.id, f);
    for (const { dir } of all) for (const f of await inside(dir).catch(() => [])) if (f.id) now.set(f.id, f);
    const fresh = (p) => !known.has(key(p));
    const add = (step) => this.journal.step(job, step);
    const paths = new Set([...now.values()].map((f) => key(f.file)));
    for (const [id, f] of was) {
      const there = now.get(id);
      if (there?.file === f.file || !fresh(f.file)) continue;
      const stamp = { size: f.size, time: f.time, id, ...(f.dir ? { dir: true } : {}) };
      if (there) {
        if (fresh(there.file)) add({ op: 'move', how: same(path.dirname(there.file), path.dirname(f.file)) ? 'rename' : 'move', from: f.file, to: there.file, was: stamp, seen: true });
        continue;
      }
      if (paths.has(key(f.file)) || (await look(f.file).catch(() => null))) continue; // saved anew by its program
      const at = await bin.find(f.file);
      if (at && at.at > job.at - 2000) add({ op: 'bin', from: f.file, at: { file: at.file, note: at.note }, seen: true });
      else add({ op: 'out', what: `“${path.basename(f.file)}” has left its folder, and I did not see where to`, seen: true });
    }
    for (const [id, f] of now) {
      if (was.has(id) || !fresh(f.file) || /\.(?:crdownload|part|tmp|download)$/i.test(f.name)) continue;
      if (all.some(({ files }) => files.some((g) => key(g.file) === key(f.file)))) continue; // the same document, written anew
      if (f.dir && !(await fs.promises.readdir(f.file).catch(() => ['?'])).length) add({ op: 'folder', to: f.file, seen: true });
      else add({ op: 'made', how: 'new', to: f.file, time: f.time, stamp: await hands.stamp(f.file), seen: true });
    }
  }

  // --- after a command ------------------------------------------------------------------------
  did(cmd) {
    const { job } = this;
    if (!job || job.assistAccess || this.agent.assistPrivate?.()) return;
    if (cmd.then) return void this.did(cmd.then); // "if Accept: press Accept"
    if (OPENS.has(cmd.op)) this.opened = true;
    if (cmd.op === 'open') this.page(cmd.target);
    if (cmd.op === 'task') this.taskChanged(job);
    const w = this.front();
    this.ahead(w); // the next step may already change something there
    if (!w || isFolder(w)) return;
    const letters = LETTERS.has(cmd.op) || combos(cmd).some((k) => EDITS.test(k)), id = String(w.id);
    const kept = this.typed.get(id);
    if (letters && kept?.first && !kept.step) kept.step = this.journal.step(job, { op: 'typed', win: id, exe: kept.exe, title: w.title, before: kept.first });
    else if ((letters && !kept?.first) || POINTS.has(cmd.op)) this.acted(job, w);
    // Without a question first, as with approval switched off, nobody else notices what went out.
    const sent = ['click', 'press', 'menu'].includes(cmd.op) && labelRisk(cmd.name || cmd.label || cmd.names?.[0]);
    if (sent) this.out(`“${String(cmd.name || cmd.label || cmd.names[0]).slice(0, 40)}” in ${pageTitle(w.title).slice(0, 40)}`);
  }

  acted(job, w) {
    const name = pageTitle(w.title).split(/\s+[-–—|]\s+/).at(-1).slice(0, 60);
    if (!name || this.acts.has(name)) return;
    this.acts.add(name);
    this.journal.step(job, { op: 'acts', win: String(w.id), title: name });
  }

  page(target) {
    const m = /^(?:https?:\/\/)?(?:www\.)?([\w-]+(?:\.[\w-]+)+)/i.exec(target || '');
    if (m && !this.job.steps.some((s) => s.op === 'page' && s.name === m[1])) this.journal.step(this.job, { op: 'page', name: m[1] });
  }

  /** Something that no undo reaches: it was sent, bought or deleted elsewhere. */
  out(what) {
    if (this.job && !this.job.steps.some((s) => s.op === 'out' && s.what === what)) this.journal.step(this.job, { op: 'out', what });
  }

  taskChanged(job) {
    const list = this.tasks?.(), before = new Map((this.list || []).map((t) => [t.id, t]));
    if (!list) return;
    const made = list.items.filter((t) => !before.has(t.id)).map((t) => t.id), gone = [...before.keys()].filter((id) => !list.get(id));
    const changed = list.items.filter((t) => before.has(t.id) && face(before.get(t.id)) !== face(t)).map((t) => before.get(t.id));
    if (made.length + gone.length + changed.length) this.journal.step(job, { op: 'tasks', made, gone, changed, after: faces(list, [...made, ...changed.map((t) => t.id)]) });
  }

  /** The text once the last letters have arrived: some programs show them a good while after the keys. */
  async comeToRest(w, first) {
    let last = await within(this.textOf(w), 1500);
    for (let i = 0; last && i < 8; i++) {
      await sleep(120);
      const now = await within(this.textOf(w), 1500);
      if (now === last && now !== first) break;
      last = now;
    }
    return last;
  }

  // --- the end ---------------------------------------------------------------------------------
  /** Settles what only shows once everything has come to rest. */
  async finish(patience = 500) {
    const { job, docs, typed, opened, windows, listings } = this;
    if (!job) return;
    this.job = null;
    if (job.assistAccess) return;
    await Promise.all(docs.values());
    for (const [id, t] of typed) {
      const w = t.step && this.input.listWindows().find((x) => String(x.id) === id);
      if (!t.step) continue;
      const after = w ? await this.comeToRest(w, t.first) : '';
      // Nothing to see of it: the program does not show its text, so nobody could tell whether ctrl+z has brought it back.
      if (!after || after === t.first) this.journal.mark(job, t.step, { failed: after === t.first && !!w, blind: true });
      else this.journal.mark(job, t.step, { after, title: w.title });
    }
    await sleep(patience); // a program may still be writing, and a window still be coming up
    await this.compare(job, listings);
    await this.documents(job);
    if (opened && !this.job) this.newWindows(job, windows);
  }

  /** Which of the documents that were kept have really changed. */
  async documents(job) {
    for (const step of job.steps.filter((s) => s.op === 'doc' && s.pending)) {
      const now = await mark(step.file).catch(() => null);
      const same = !now || (now.size === step.before.size && now.hash === step.before.hash);
      this.journal.mark(job, step, same ? { pending: false, failed: true } : { pending: false, after: now });
      // With the document as it was, there is nothing left of what he pressed in its window.
      if (!same) for (const s of job.steps.filter((x) => x.op === 'acts' && x.win === step.win && !x.failed)) this.journal.mark(job, s, { failed: true });
      if (same) await fs.promises.unlink(step.copy).catch(() => {});
    }
  }

  newWindows(job, before) {
    for (const w of this.input.listWindows()) {
      if (before.has(String(w.id)) || job.steps.some((s) => s.op === 'window' && s.win === String(w.id))) continue;
      this.journal.step(job, { op: 'window', win: String(w.id), exe: w.exe || '', title: w.title });
    }
  }
}

/** What the user can see of a task, to tell whether it is still as Bob left it. */
const face = ({ title, prompt, when, on, done }) => digest(JSON.stringify([title, prompt, when, on, done]));
const faces = (list, ids) => Object.fromEntries(ids.map((id) => [id, list.get(id)]).filter(([, t]) => t).map(([id, t]) => [id, face(t)]));

module.exports = { Watch, openFolders, isFolder, digest, face, faces, sleep };
