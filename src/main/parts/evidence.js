'use strict';
// "Table from files": dates, names and amounts out of many files in one table.
// Only the native chooser and the door of Documents can add a path. The
// renderer gets opaque IDs, even for temporary selections. Only a single,
// reviewed packet can go to OpenAI.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { tidy } = require('../language');
const { saveNew } = require('../save-once');
const { protect } = require('../private-view');
const { Tables, csv, limits, unchanged } = require('../evidence/tables');
const { readDocument, extensions } = require('../evidence/reader');
const { assertLocalPath } = require('../evidence/local');

const OPEN = /^(?:(?:open|show|start|make|create|bring up) (?:me )?(?:an? |the |my |new )?)?(?:evidence tables?|tables? (?:from|out of) (?:my |these |the |some )?(?:files|documents|invoices|contracts|receipts))$|^put (?:my |these |the |some )?(?:files|documents|invoices|contracts|offers|receipts|quotes) (?:in|into) (?:a|one) table$|^compare (?:my |these |the |some )?(?:documents|files|invoices|contracts|offers|pdfs|receipts|quotes)(?: side by side| in a table)?$/i;
module.exports = (ctx) => {
  const { home, app, talk, agent, shell } = ctx;
  const dialog = () => (ctx.electron || require('electron')).dialog;
  const read = ctx.evidence?.readDocument || readDocument;
  const help = () => ctx.evidence?.answers || require('../evidence/answers');
  const tables = new Tables(path.join(app.getPath('userData'), 'evidence-tables.json'), {
    readDocument: read, notify: (data) => home.tell('evidence', data),
  });
  let page, preview, assist, timer, requested, given;
  const current = (session, front = false) => {
    if (!page || session !== page.session || home.window() !== page.win ||
        (front && !(page.win?.isFocused() && page.win?.isVisible()))) throw new Error('Click into my window and try again.');
    return page;
  };
  function cancel() {
    clearTimeout(timer);
    preview = null;
    assist?.abort();
  }
  function leave(session) {
    if (!page || page.session !== session) return;
    cancel();
    const { win, closed, release } = page;
    page = null;
    release();
    win?.removeListener?.('closed', closed);
    if (win && !win.isDestroyed()) {
      win.webContents?.removeListener?.('render-process-gone', closed);
    }
  }
  function stop() {
    cancel();
    home.tell('evidence', { stopped: true });
    return tables.pause();
  }
  talk.on('stopped', stop);
  ctx.onQuit?.(stop);
  const named = () => [...page.choices].map(([id, file]) => ({ id, name: path.basename(file) }));
  async function drop(id) {
    cancel();
    await tables.drop(id);
  }
  function view(id) {
    return { ...tables.view(id), canAsk: !!ctx.settings?.key?.() };
  }
  async function start({ session, ids, name, fields, id, mode }) {
    const p = current(session, true);
    if (assist) throw new Error('Finish looking at the passages first.');
    cancel();
    let files;
    if (ids !== undefined) {
      if (!Array.isArray(ids) || !ids.length || ids.length > limits.files) throw new Error('Choose 1 to 60 files.');
      files = ids.map((token) => {
        const file = p.choices.get(token);
        if (!file) throw new Error('Choose that file again.');
        return file;
      });
    }
    const selected = await tables.start({ id, name, fields, files, mode });
    p.choices.clear();
    noted(selected);
    return view(selected);
  }
  /** One of the last five on the Documents page. */
  function noted(id) {
    const { table } = tables.view(id);
    if (table) ctx.parts?.documents?.used?.({ tool: 'evidence', name: table.name, ref: id });
  }
  async function prepare({ session, id, row }) {
    current(session, true);
    if (tables.work || assist) throw new Error('Let me finish reading first.');
    if (!ctx.settings.key()) throw new Error('This needs your OpenAI key. You can add it in Settings.');
    cancel();
    const r = tables.row(id, row), fields = tables.view(id).table.fields;
    const indices = fields.map((_, i) => i).filter((i) => !r.cells[i]);
    if (r.state !== 'ready' || !indices.length) throw new Error('There are no empty columns to check here.');
    const task = assist = new AbortController();
    try {
      await unchanged(r);
      const missing = indices.map((i) => fields[i]);
      const { passages } = await read(r.file, missing, { signal: task.signal });
      await unchanged(r);
      task.signal.throwIfAborted();
      current(session, true);
      const packet = help().prepare(passages, missing);
      if (!packet.fields.length) throw new Error(`${missing.length > 1 ? 'These columns look' : `“${missing[0]}” looks`} private, so I don’t send anything about ${missing.length > 1 ? 'them' : 'it'} to OpenAI.`);
      if (!packet.excerpts.length) throw new Error('I found no passage that could answer this.');
      const token = randomUUID();
      preview = { token, id, row, indices: packet.fields.map((f) => fields.indexOf(f)), stamp: r.stamp, packet, until: Date.now() + 120000 };
      timer = setTimeout(() => { preview = null; }, 120000);
      timer.unref?.();
      return { token, fields: packet.fields, excerpts: packet.excerpts, held: missing.filter((f) => !packet.fields.includes(f)) };
    } finally {
      if (assist === task) assist = null;
    }
  }
  async function send({ session, token }) {
    current(session, true);
    const ticket = preview;
    if (assist || !ticket || token !== ticket.token || Date.now() >= ticket.until) throw new Error('Look at the passages once more before you send them.');
    preview = null;
    clearTimeout(timer);
    const task = assist = new AbortController(), { id, row } = ticket;
    try {
      if (agent.spent >= agent.limit) throw new Error('Your spending limit is reached, so nothing was sent. You can raise it under Cost.');
      const r = tables.row(id, row);
      if (r.stamp !== ticket.stamp) throw new Error('That file was changed. Read it again first.');
      await unchanged(r);
      task.signal.throwIfAborted();
      current(session, true);
      const cells = await help().answer(ctx, ticket.packet, task.signal);
      task.signal.throwIfAborted();
      await unchanged(r);
      await tables.fill(ticket, cells, task.signal);
      return view(id);
    } finally {
      if (assist === task) assist = null;
    }
  }
  home.page('evidence', {
    async enter() {
      if (page) leave(page.session);
      const win = home.window?.(), session = randomUUID(), closed = () => leave(session);
      page = { win, session, closed, choices: new Map(), release: protect(win) };
      win?.once?.('closed', closed);
      win?.webContents?.once?.('render-process-gone', closed);
      const id = requested || (given ? null : tables.work?.id), from = given;
      requested = given = null;
      for (const file of from?.files || []) page.choices.set(randomUUID(), file);
      if (id) noted(id);
      return { session, ...view(id), ...(from && { given: { files: named(), preset: from.preset } }) };
    },
    leave,
    view({ session, id }) { current(session); return view(id); },
    /** What was dropped on this very page. */
    given({ session }) {
      const p = current(session), from = given;
      given = null;
      for (const file of from?.files || []) if (![...p.choices.values()].includes(file)) p.choices.set(randomUUID(), file);
      if (p.choices.size > limits.files) throw new Error('Up to 60 files work at a time.');
      return named();
    },
    async choose({ session, keep = [] }) {
      const p = current(session, true);
      const { canceled, filePaths } = await dialog().showOpenDialog(p.win, {
        title: 'Choose files for the table', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Documents with text', extensions }],
      });
      current(session);
      if (canceled) return null;
      const choices = new Map([...p.choices].filter(([token]) => keep.includes(token)));
      const known = new Set(choices.values());
      for (const file of filePaths) {
        if (known.has(file)) continue;
        assertLocalPath(file);
        if (!extensions.includes(path.extname(file).slice(1).toLowerCase())) {
          throw new Error('I can’t read one of these here. PDF, Word, Excel, PowerPoint, CSV and text files work.');
        }
        choices.set(randomUUID(), file);
        known.add(file);
      }
      if (choices.size > limits.files) throw new Error('Up to 60 files work at a time.');
      p.choices = choices;
      return named();
    },
    start, prepare, send,
    cancel({ session }) { current(session); cancel(); },
    async pause({ session, id }) { current(session); await tables.pause(id); return view(id); },
    async check(data) { current(data.session, true); await tables.check(data); return view(data.id); },
    async show({ session, id, row }) {
      current(session, true);
      const r = tables.row(id, row);
      await unchanged(r);
      current(session, true);
      shell.showItemInFolder(r.file);
    },
    async remove({ session, id }) { current(session, true); await drop(id); return view(); },
    async save({ session, id, sources }) {
      const p = current(session, true);
      const table = tables.list.find((v) => v.id === id);
      if (!table) throw new Error('Open a table first.');
      const { filePath, canceled } = await dialog().showSaveDialog(p.win, {
        title: 'Save the table for Excel', filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }],
        defaultPath: table.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.csv',
      });
      if (!filePath || canceled) return null;
      current(session);
      if (!tables.list.includes(table)) throw new Error('The table was changed. Look at it and save it again.');
      const file = /\.csv$/i.test(filePath) ? filePath : filePath + '.csv';
      const result = await saveNew(file, csv(table, sources !== false));
      return { name: path.basename(result.file), reused: result.reused };
    },
  });
  talk.use({
    order: 8.15,
    match(text, info = {}) {
      if (info.wasAsked || info.practice) return null;
      const words = tidy(text);
      if (/^pause (?:my |the )?(?:evidence )?table$/i.test(words) && tables.work) return { care: 'now', run: async () => {
        await tables.pause();
        return { answer: 'Paused. Your completed rows are saved.' };
      } };
      if (/^(?:resume|continue) (?:my |the )?evidence table$/i.test(words) || (/^(?:resume|continue) (?:my |the )?table(?: from (?:my |the )?files)?$/i.test(words) && tables.summaries().some((t) => t.done < t.total))) return { care: 'soon', run: async () => {
        if (tables.work) return { answer: 'I’m already reading files for a table.' };
        if (assist || preview) return { answer: 'Finish looking at the passages first.' };
        const pending = tables.summaries().filter((t) => t.done < t.total);
        if (!pending.length) return { answer: 'There is no paused table.' };
        if (pending.length > 1) {
          home.open('evidence');
          return { answer: 'Open the table you mean and choose “Go on”.' };
        }
        requested = await tables.start({ id: pending[0].id });
        home.open('evidence');
        return { answer: 'I’ll read the rest of the files.' };
      } };
      if (/^(?:how far (?:along )?is (?:my |the )?(?:evidence )?table(?: from (?:my |the )?files)?|(?:my |the )?evidence table (?:status|progress))$/i.test(words) && (/evidence/i.test(words) || tables.list.length)) return { care: 'now', run: () => {
        const list = tables.summaries(), latest = list.find((t) => t.id === tables.work?.id) || list[0];
        if (!latest) return { answer: 'You have no tables from files.' };
        const rest = latest.done < latest.total && !tables.work ? ' The table is paused.' : '';
        const failed = latest.failed ? ' I couldn’t read ' + latest.failed + ' of them.' : '';
        return { answer: 'I’ve read ' + latest.done + ' of ' + latest.total + ' files.' + failed + rest };
      } };
      if (!OPEN.test(words)) return null;
      return { care: 'soon', run: () => {
        home.open('evidence');
        return { answer: 'Drop your files in, and I’ll put dates, names and totals into one table.' };
      } };
    },
  });
  /** Files from the door of Documents, or a table that is kept already. The page finds them when it opens. */
  function give(files, { preset, ref } = {}) {
    requested = ref || null;
    given = ref ? null : { files: files.slice(0, limits.files), preset };
  }
  return { list: () => tables.summaries(), drop, give };
};
