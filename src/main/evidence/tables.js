'use strict';
// A comparison is a set of snapshots. Only the chosen columns, their short
// citations, and the file identities survive a restart. No work starts on boot.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const safe = require('../safe-file');
const { isSecret } = require('../memory/secrets');
const { secretText, codeColumn } = require('./sensitive');
const { safeStat, assertLocalPath } = require('./local');

const limits = { files: 60, fields: 8, tables: 10, label: 80 };
const key = (s) => process.platform === 'win32' ? s.toLowerCase() : s;
const valid = (s, length) => typeof s === 'string' && s.length <= length && s.trim() && !secretText(s);
const label = (s) => {
  if (!valid(s, limits.label) || /[\r\n]/.test(s)) throw new Error('Give it a short name, without private codes.');
  return s.trim().replace(/\s+/g, ' ');
};
/** @param kept they come from the disk: a table that was fine when it was made still opens */
function columns(fields, kept = false) {
  if (!Array.isArray(fields) || !fields.length || fields.length > limits.fields) throw new Error('Choose between 1 and 8 columns.');
  const names = fields.map(label);
  if (!kept && names.some(codeColumn)) throw new Error('Leave out columns for private codes or account numbers.');
  if (new Set(names.map((s) => s.toLowerCase())).size !== fields.length) throw new Error('Give each column a different name.');
  return names;
}
function citation(cell, origin) {
  if (!valid(cell?.value, 220) || !valid(cell.quote, 500) || !valid(cell.where, 160) || !cell.quote.includes(cell.value)) return null;
  return { value: cell.value, quote: cell.quote, where: cell.where, conflict: !!cell.conflict, ...(cell.unsure ? { unsure: true } : {}), origin };
}
function fits(list) {
  return Array.isArray(list) && list.length <= limits.tables && list.every((t) => t?.id && label(t.name) && columns(t.fields, true) &&
    Array.isArray(t.rows) && t.rows.length <= limits.files && t.rows.every((r) => r?.id && path.isAbsolute(r.file) &&
      ['pending', 'ready', 'failed'].includes(r.state) && Array.isArray(r.cells) && r.cells.length === t.fields.length &&
      r.cells.every((c) => !c || [c.value, c.quote, c.where].every((s) => typeof s === 'string'))));
}
async function stamp(file) {
  const s = await safeStat(file);
  return [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs].join('/');
}
async function unchanged(row) {
  if (!row.stamp || await stamp(row.file).catch(() => '') !== row.stamp) {
    throw new Error('This file moved or changed. Choose “Read changed files again” first.');
  }
}
function newRow(file, fields) {
  return { id: randomUUID(), file, state: 'pending', cells: fields.map(() => null) };
}
function describe(t) {
  return { id: t.id, name: t.name, at: t.at, total: t.rows.length, done: t.rows.filter((r) => r.state !== 'pending').length,
    failed: t.rows.filter((r) => r.state === 'failed').length };
}
function item(list, id) {
  const value = list.find((v) => v.id === id);
  if (!value) throw new Error('Open that table again.');
  return value;
}
// Quoting alone is insufficient for spreadsheet formula prefixes.
function csvCell(v) {
  const s = String(v ?? ''), safe = /^[\s\u200b-\u200f\ufeff]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(s) ? "'" + s : s;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function csv(t, sources = true) {
  const header = ['Document', 'Status', 'Notes', ...t.fields.flatMap((s) => sources ? [s, s + ' · Location', s + ' · Quote', s + ' · Review'] : [s])];
  const rows = t.rows.map((r) => [path.basename(r.file), r.state, r.warning, ...r.cells.flatMap((c) => {
    if (!sources) return [c?.value];
    const status = !c ? (r.state === 'ready' ? 'Missing' : '') :
      [c.origin === 'ai' ? 'AI' : 'Local', c.conflict && 'Multiple values', c.unsure && 'Not named in the quote', c.checked && 'Checked'].filter(Boolean).join(' · ');
    return [c?.value, c?.where, c?.quote, status];
  })]);
  return '\ufeff' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

class Tables {
  constructor(file, { readDocument, notify = () => {} }) {
    this.file = file;
    this.readDocument = readDocument;
    this.notify = notify;
    this.list = safe.read(file, { fits }) || [];
    // One value that would not be kept today must not cost them all of their tables.
    for (const t of this.list) for (const r of t.rows) r.cells = r.cells.map((c) => c && citation(c, c.origin));
    this.tail = Promise.resolve();
    this.error = '';
  }
  summaries() { return this.list.map(describe); }
  view(id) {
    const t = this.list.find((v) => v.id === id);
    return { tables: this.summaries(), running: this.work?.id, error: this.error, limits,
      table: t && { ...describe(t), fields: t.fields, rows: t.rows.map(({ file, stamp, ...r }) => ({ ...r, name: path.basename(file) })) } };
  }
  row(id, row) { return item(item(this.list, id).rows, row); }

  // Serialize user edits and reader completions. Publish a change only after it
  // was saved, so a failed write leaves that document ready for an exact retry.
  edit(change, options) {
    const next = this.tail.then(async () => {
      const list = change(this.list);
      if (!list) return;
      await safe.write(this.file, JSON.stringify(list), options);
      this.list = list;
      this.error = '';
    });
    this.tail = next.catch(() => {});
    return next;
  }
  update(id, change, options) {
    return this.edit((list) => {
      const t = item(list, id), updated = change(t);
      if (updated) return list.map((v) => v === t ? updated : v);
    }, options);
  }
  changeRow(id, row, change, options) {
    return this.update(id, (t) => {
      const r = item(t.rows, row), updated = change(r);
      if (updated) return { ...t, rows: t.rows.map((v) => v === r ? updated : v) };
    }, options);
  }
  async start({ id, name, fields, files, mode = 'resume' }) {
    if (this.work) throw new Error('I’m still reading another table. Let it finish, or stop it first.');
    const fresh = !id;
    const t = fresh ? { id: randomUUID(), name: label(name), fields: columns(fields), rows: [], at: Date.now() } : item(this.list, id);
    const work = this.work = { id: t.id, control: new AbortController() };
    try {
      if (files) {
        const seen = new Set(t.rows.map((r) => key(r.file))), unique = [];
        for (const file of files) {
          assertLocalPath(file);
          if (isSecret(file)) throw new Error('One of these files has something private in its name, like a code. Rename it first.');
          if (!seen.has(key(file))) unique.push(file);
          seen.add(key(file));
        }
        if (!unique.length) throw new Error('Choose at least one new document.');
        if (seen.size > limits.files) throw new Error('A table holds up to 60 documents.');
        const additions = unique.map((file) => newRow(file, t.fields));
        if (fresh) await this.edit((list) => {
          if (list.length >= limits.tables) throw new Error('I keep only so many tables. Delete an older one first.');
          return [{ ...t, rows: additions }, ...list];
        });
        else await this.update(t.id, (v) => ({ ...v, rows: [...v.rows, ...additions] }));
      } else if (fresh) throw new Error('Choose documents first.');
      else if (mode === 'refresh' || mode === 'retry') {
        const reset = new Set();
        for (const row of t.rows) {
          if (work.control.signal.aborted) break;
          if (row.state === 'failed' || (mode === 'refresh' && row.state === 'ready' && await stamp(row.file).catch(() => '') !== row.stamp)) reset.add(row.id);
        }
        if (!work.control.signal.aborted && reset.size) await this.update(t.id, (v) => ({
          ...v, rows: v.rows.map((r) => reset.has(r.id) ? { ...newRow(r.file, t.fields), id: r.id } : r),
        }));
      }
      work.done = this.run(work);
      return t.id;
    } finally {
      if (!work.done && this.work === work) this.work = null;
    }
  }
  async run(work) {
    const { id, control: { signal } } = work;
    try {
      const table = item(this.list, id);
      for (const row of table.rows) {
        if (signal.aborted) break;
        if (row.state !== 'pending') continue;
        let result;
        try {
          const before = await stamp(row.file);
          signal.throwIfAborted();
          const doc = await this.readDocument(row.file, table.fields, { signal });
          signal.throwIfAborted();
          await unchanged({ file: row.file, stamp: before });
          const cells = table.fields.map((_, i) => citation(doc.cells[i], 'local'));
          const withheld = cells.some((v, i) => !v && doc.cells[i]);
          const warning = [valid(doc.warning, 500) && doc.warning, withheld && 'A sensitive or unverifiable result was left out.'].filter(Boolean).join(' ');
          result = { ...row, state: 'ready', stamp: before, cells, warning };
        } catch (err) {
          if (signal.aborted) break;
          const warning = !err.code && valid(err.message, 320) && !err.message.includes(row.file)
            ? err.message : 'Couldn’t read this file. Check that it’s available and contains readable text.';
          result = { ...row, state: 'failed', warning };
        }
        if (signal.aborted) break;
        await this.changeRow(id, row.id, () => signal.aborted ? null : result);
        this.notify({ id, progress: true });
      }
    } catch {
      this.error = 'Saving stopped. Check your disk space and resume from the last saved document.';
    } finally {
      if (this.work === work) this.work = null;
      this.notify({ id, finished: true });
    }
  }
  pause(id) {
    if (!this.work || (id && this.work.id !== id)) return;
    this.work.control.abort();
    return this.work.done;
  }
  async drop(id) {
    await this.pause(id);
    await this.edit((list) => list.filter((t) => t.id !== id));
    safe.forget(this.file);
    this.notify({ id, removed: true });
  }
  async check({ id, row, index, checked }) {
    const before = this.row(id, row);
    if (!Number.isInteger(index) || !before.cells[index]) throw new Error('Choose a result to check.');
    if (checked) await unchanged(before);
    await this.changeRow(id, row, (r) => {
      if (before !== r) throw new Error('Look at the updated document first.');
      return { ...r, cells: r.cells.map((c, i) => i === index ? { ...c, checked: !!checked } : c) };
    });
  }
  async fill({ id, row, stamp, indices }, answers, signal) {
    await this.changeRow(id, row, (r) => {
      signal.throwIfAborted();
      if (r.stamp !== stamp || r.state !== 'ready') throw new Error('This file changed meanwhile. Choose “Read changed files again” first.');
      return { ...r, cells: r.cells.map((c, i) => c || citation(answers[indices.indexOf(i)], 'ai')) };
    }, { signal, validate: () => unchanged(this.row(id, row)) });
  }
}
module.exports = { Tables, unchanged, csv, limits };
