'use strict';
// The one door for everything about documents: it looks at what was dropped, says what it is, and hands it to the tool
// that fits. It also keeps the last five documents, so that yesterday's comparison is one press away.
// Files come from the drop area of a page, dropped or chosen there. Each path is checked here before anything is opened,
// and the page only ever gets names and numbers back.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { record } = require('../daily/common');
const { forget: clean } = require('../safe-file');
const { readDocument } = require('../evidence/reader');
const { assertLocalPath, safeStat, UnsafeFile } = require('../evidence/local');
const { kindOf } = require('../library/extract');
const { understand, read, TOOLS, KINDS, PRESETS, MOST } = require('../documents/look');

const KEEP = 5;
const NAMES = { changes: 'Compare two versions', manuscript: 'Review a long text', comments: 'Work through comments', doctor: 'Check a spreadsheet', evidence: 'Table from files', pdf: 'Work on a PDF', paperwork: 'Fill in a form' };

module.exports = (ctx) => {
  const { home, app, talk } = ctx;
  const vault = record(ctx, 'documents'), file = path.join(app.getPath('userData'), 'documents-private.json');
  let visit = null, batch = null, work = null, list;

  // --- the last five ----------------------------------------------------------------------------
  const good = (x) => x && typeof x.id === 'string' && Object.hasOwn(NAMES, x.tool) && typeof x.name === 'string' && Array.isArray(x.files) && Number.isFinite(x.at);
  function kept() {
    if (list) return list;
    try { list = (vault.read().list || []).filter(good).slice(0, KEEP); } catch { list = []; } // locked, or another Windows account
    return list;
  }
  function keep(next) {
    list = next;
    try {
      if (next.length) vault.put({ list: next });
      else vault.list().forEach((x) => vault.drop(x.id)), clean(file), fs.rmSync(file, { force: true });
    } catch {} // without encryption they are only known until he is closed
    if (visit) home.tell('documents', { recent: shown() });
  }
  /** What one of the tools has just opened. @param ref the table it belongs to, for one that is kept by itself */
  function used({ tool, name, files = [], ref }) {
    if (!Object.hasOwn(NAMES, tool) || !name) return;
    const key = (x) => x.tool + '\n' + (x.ref || x.files.join('\n')), now = { id: randomUUID(), tool, name: String(name).slice(0, 200), files: [...files], ...(ref && { ref }), at: Date.now() };
    const was = kept().find((x) => key(x) === key(now));
    keep([was ? { ...now, id: was.id } : now, ...kept().filter((x) => x !== was)].slice(0, KEEP));
  }
  const shown = () => kept().map(({ id, tool, name, at }) => ({ id, tool, name, at, of: NAMES[tool] }));
  const drop = (id) => keep(kept().filter((x) => x.id !== id));

  // --- a visit to the page --------------------------------------------------------------------------
  function current(id) {
    if (!visit || visit.id !== id || home.window() !== visit.win || visit.win.isDestroyed?.()) throw Error('Open Documents again.');
    return visit;
  }
  function stop() {
    work?.abort();
    work = null;
  }
  const seen = () => batch && { id: batch.id, title: batch.found.title, text: batch.found.text, best: batch.found.best, others: batch.found.others,
    files: batch.docs.map((d) => ({ name: d.name, words: d.count })) };
  async function look(files) {
    if (!Array.isArray(files) || !files.length) throw Error('Choose a file first.');
    if (files.length > MOST) throw Error('That is too much at once. Up to ' + MOST + ' files work.');
    stop();
    const task = work = new AbortController();
    try {
      for (const f of files) {
        assertLocalPath(f);
        if (!KINDS.includes(kindOf(f))) throw Error('I can’t read “' + path.basename(f) + '” here. PDF, Word, Excel, PowerPoint, text and pictures work.');
      }
      const docs = await read([...new Set(files)], { signal: task.signal, reader: ctx.evidence?.readDocument || readDocument });
      task.signal.throwIfAborted();
      const found = understand(docs);
      if (!found) throw Error('None of my tools takes these together. Drop files of one kind.');
      batch = { id: randomUUID(), docs, found };
      return seen();
    } catch (e) {
      if (task.signal.aborted) throw Error('Stopped.');
      if (e?.code === 'ENOENT') throw Error('I can’t find that file any more.');
      if (e?.absent) throw Error('I can’t find that file any more, or can’t open it.'); // Windows does not say which
      if (e?.code && /^E[A-Z]+$/.test(e.code)) throw Error('I can’t open that file. Close it in other programs, or drop a copy.');
      throw e;
    } finally { if (work === task) work = null; }
  }
  /** Hands the files to the part behind a tool; its page finds them there when it opens. */
  function hand(tool, files, more) {
    const part = ctx.parts?.[tool];
    if (!part?.give) throw Error('This tool did not start. Close me and open me again.');
    part.give(files, more);
    return { page: tool };
  }
  const steps = {
    look: ({ files }) => look(files),
    use({ id, tool }) {
      const offer = batch?.id === id && [batch.found.best, ...batch.found.others].find((x) => x.tool === tool);
      if (!offer) throw Error('Drop the files once more.');
      const { docs } = batch;
      batch = null;
      return hand(tool, docs.map((d) => d.file), offer.preset && { preset: PRESETS[offer.preset] });
    },
    other() { stop(); batch = null; },
    async again({ id }) {
      const x = kept().find((r) => r.id === id);
      if (!x) throw Error('That one is no longer in the list.');
      if (x.ref) {
        if (!ctx.parts?.[x.tool]?.list?.().some((t) => t.id === x.ref)) { drop(id); throw Error('That table was deleted, so I took it out of the list.'); }
        return hand(x.tool, [], { ref: x.ref });
      }
      for (const f of x.files) {
        try { await safeStat(f); } catch (e) {
          if (e?.absent) throw Error('I can’t find “' + path.basename(f) + '” any more, or can’t open it. It may have been moved, renamed or deleted.');
          throw e instanceof UnsafeFile ? e : Error('I can’t find “' + path.basename(f) + '” any more. It was moved, renamed or deleted.');
        }
      }
      return hand(x.tool, x.files);
    },
    forget({ id }) {
      const at = kept().findIndex((r) => r.id === id), was = kept()[at];
      if (was) drop(id), (visit.gone = { was, at });
    },
    back() {
      const g = visit.gone;
      visit.gone = null;
      if (g) keep(kept().toSpliced(g.at, 0, g.was).slice(0, KEEP));
    },
    clear: () => keep([]),
  };
  /** Files dropped on the page of one tool. It is the same door: the paths are looked at here, and the tool gets them as its own. */
  function take({ tool, files } = {}) {
    if (!home.window()?.isVisible()) throw Error('Drop the file once more.');
    const can = Object.hasOwn(TOOLS, String(tool)) && TOOLS[tool];
    if (!can || !Array.isArray(files) || !files.length) throw Error('Drop the file once more.');
    if (files.length > can.most) throw Error(can.most === 1 ? 'One file at a time, please.' : 'That is too much at once. Up to ' + can.most + ' files work.');
    for (const f of files) {
      assertLocalPath(f);
      if (!can.kinds.includes(kindOf(f))) throw Error('I can’t read “' + path.basename(f) + '” here. What works: ' + can.kinds.join(', ') + '.');
    }
    return hand(tool, files);
  }
  home.page('documents', {
    take,
    enter() {
      const win = home.window();
      if (!win || win.isDestroyed?.()) throw Error('Open this page again.');
      visit = { id: randomUUID(), win };
      return { id: visit.id, recent: shown(), names: NAMES, kinds: KINDS };
    },
    leave(id) {
      if (visit?.id !== id) return;
      visit = null;
      stop();
      batch = null;
    },
    // A drop comes from another window, so this one need not have the keyboard yet: it only has to be in sight.
    ...Object.fromEntries(Object.entries(steps).map(([name, fn]) => [name, ({ id, data } = {}) => {
      const check = () => { if (!current(id).win.isVisible()) throw Error('Open Documents again.'); };
      check();
      return fn(data || {});
    }])),
  });
  talk.on?.('stopped', stop);
  return { used, list: () => kept().map(({ id, name, at }) => ({ id, name, at })), drop, look };
};
module.exports.TOOLS = TOOLS;
