'use strict';
// Only the native chooser can add a path. The renderer gets opaque IDs, even
// for temporary selections. Only a single, reviewed packet can go to OpenAI.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { tidy } = require('../language');
const { saveNew } = require('../save-once');
const { protect } = require('../private-view');
const { Tables, csv, limits, unchanged } = require('../evidence/tables');
const { readDocument, extensions } = require('../evidence/reader');
const { assertLocalPath } = require('../evidence/local');

const OPEN = /^(?:(?:open|show|start|make|create|bring up) (?:me )?(?:an? |the |my |new )?)?evidence tables?$|^compare (?:my |these |the |some )?(?:documents|files|invoices|contracts|offers|pdfs|receipts|quotes)(?: side by side| in a table)?$/i;
module.exports = (ctx) => {
  const { home, app, talk, agent, shell } = ctx;
  const dialog = () => (ctx.electron || require('electron')).dialog;
  const read = ctx.evidence?.readDocument || readDocument;
  const help = () => ctx.evidence?.answers || require('../evidence/answers');
  const tables = new Tables(path.join(app.getPath('userData'), 'evidence-tables.json'), {
    readDocument: read, notify: (data) => home.tell('evidence', data),
  });
  let page, preview, assist, timer, requested;
  const current = (session, front = false) => {
    if (!page || session !== page.session || home.window() !== page.win ||
        (front && !(page.win?.isFocused() && page.win?.isVisible()))) throw new Error('Bring Evidence tables to the front and try again.');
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
  async function drop(id) {
    cancel();
    await tables.drop(id);
  }
  function view(id) {
    return { ...tables.view(id), canAsk: !!ctx.settings?.key?.() };
  }
  async function start({ session, ids, name, fields, id, mode }) {
    const p = current(session, true);
    if (assist) throw new Error('Finish checking the excerpts first.');
    cancel();
    let files;
    if (ids !== undefined) {
      if (!Array.isArray(ids) || !ids.length || ids.length > limits.files) throw new Error('Choose 1 to 60 documents.');
      files = ids.map((token) => {
        const file = p.choices.get(token);
        if (!file) throw new Error('Select the document again.');
        return file;
      });
    }
    const selected = await tables.start({ id, name, fields, files, mode });
    p.choices.clear();
    return view(selected);
  }
  async function prepare({ session, id, row }) {
    current(session, true);
    if (tables.work || assist) throw new Error('Wait for the current read to finish.');
    if (!ctx.settings.key()) throw new Error('Add your OpenAI key in Settings to ask for help.');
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
      if (!packet.excerpts.length || !packet.fields.length) throw new Error('There are no suitable excerpts for these columns.');
      const token = randomUUID();
      preview = { token, id, row, indices: packet.fields.map((f) => fields.indexOf(f)), stamp: r.stamp, packet, until: Date.now() + 120000 };
      timer = setTimeout(() => { preview = null; }, 120000);
      timer.unref?.();
      return { token, fields: packet.fields, excerpts: packet.excerpts };
    } finally {
      if (assist === task) assist = null;
    }
  }
  async function send({ session, token }) {
    current(session, true);
    const ticket = preview;
    if (assist || !ticket || token !== ticket.token || Date.now() >= ticket.until) throw new Error('Review the excerpts again before sending.');
    preview = null;
    clearTimeout(timer);
    const task = assist = new AbortController(), { id, row } = ticket;
    try {
      if (agent.spent >= agent.limit) throw new Error('Session limit reached. Check Pace and cost before trying again.');
      const r = tables.row(id, row);
      if (r.stamp !== ticket.stamp) throw new Error('Review the updated document first.');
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
      const id = requested || tables.work?.id;
      requested = null;
      return { session, ...view(id) };
    },
    leave,
    view({ session, id }) { current(session); return view(id); },
    async choose({ session, keep = [] }) {
      const p = current(session, true);
      const { canceled, filePaths } = await dialog().showOpenDialog(p.win, {
        title: 'Choose documents to compare', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Documents with text', extensions }],
      });
      current(session);
      if (canceled) return null;
      const choices = new Map([...p.choices].filter(([token]) => keep.includes(token)));
      const known = new Set(choices.values());
      for (const file of filePaths) {
        if (known.has(file)) continue;
        assertLocalPath(file);
        if (!extensions.includes(path.extname(file).slice(1).toLowerCase())) {
          throw new Error('Choose supported documents on this PC.');
        }
        choices.set(randomUUID(), file);
        known.add(file);
      }
      if (choices.size > limits.files) throw new Error('Choose up to 60 documents at a time.');
      p.choices = choices;
      return [...choices].map(([id, file]) => ({ id, name: path.basename(file) }));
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
      if (!table) throw new Error('Open a table before saving.');
      const { filePath, canceled } = await dialog().showSaveDialog(p.win, {
        title: 'Save a CSV copy', filters: [{ name: 'CSV spreadsheet', extensions: ['csv'] }],
        defaultPath: table.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.csv',
      });
      if (!filePath || canceled) return null;
      current(session);
      if (!tables.list.includes(table)) throw new Error('The table changed. Check it and save again.');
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
      if (/^pause (?:my |the )?evidence table$/i.test(words) && tables.work) return { care: 'now', run: async () => {
        await tables.pause();
        return { answer: 'Paused. Your completed rows are saved.' };
      } };
      if (/^(?:resume|continue) (?:my |the )?evidence table$/i.test(words)) return { care: 'soon', run: async () => {
        if (tables.work) return { answer: 'I’m already reading documents for a table.' };
        if (assist || preview) return { answer: 'Finish reviewing the excerpts first.' };
        const pending = tables.summaries().filter((t) => t.done < t.total);
        if (!pending.length) return { answer: 'I have no paused evidence tables.' };
        if (pending.length > 1) {
          home.open('evidence');
          return { answer: 'Open the table you want and choose Resume.' };
        }
        requested = await tables.start({ id: pending[0].id });
        home.open('evidence');
        return { answer: 'I’ll read the remaining documents on this PC.' };
      } };
      if (/^(?:how far (?:along )?is (?:my |the )?evidence table|(?:my |the )?evidence table (?:status|progress))$/i.test(words)) return { care: 'now', run: () => {
        const list = tables.summaries(), latest = list.find((t) => t.id === tables.work?.id) || list[0];
        if (!latest) return { answer: 'You have no saved evidence tables.' };
        const rest = latest.done < latest.total && !tables.work ? ' The table is paused.' : '';
        const failed = latest.failed ? ' I couldn’t read ' + latest.failed + ' of them.' : '';
        return { answer: 'I processed ' + latest.done + ' of ' + latest.total + ' documents.' + failed + rest };
      } };
      if (!OPEN.test(words)) return null;
      return { care: 'soon', run: () => {
        home.open('evidence');
        return { answer: 'Choose the documents and columns in Evidence tables. I’ll look for matching text on this PC.' };
      } };
    },
  });
  return { list: () => tables.summaries(), drop };
};
