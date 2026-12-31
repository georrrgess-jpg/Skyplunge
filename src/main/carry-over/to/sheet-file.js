'use strict';
// A list in a file that is closed: .xlsx, .csv and .tsv. ../../rules/sheet.js reads it and puts all rows in with one writing.
// Where that would break something, such as a sum at the foot of the list, Excel is opened and ./excel.js does it.
const fs = require('node:fs');
const path = require('node:path');
const Sheet = require('../../rules/sheet');
const { mark } = require('../../undo/back');
const { fieldsOf } = require('../match');
const { back, same } = require('../shape');
const { Trouble } = require('../types');
const Rows = require('./file-rows');
const { bare, clear, pick, wordsOf, arrived, shown, undoOf, noted, struck, hashOf, away } = require('./common');

const KINDS = /\.(?:xlsx|xlsm|csv|tsv)$/i, WAIT_MS = 15000, LOOK_MS = 400;
const WHY = { total: 'adding to this one without breaking its total row', formulas: 'adding to this one, as Excel works out some of its columns', merged: 'adding to this one, as some of its cells are joined', protected: 'writing in this one, as it is protected', macros: 'adding to this one, as it has macros', several: 'adding to this one, as there are several tables on the sheet', below: 'adding to this one, as something else stands under the list', filtered: 'adding to this one, as some rows are hidden by a filter' };
const pause = (ms, signal) => new Promise((resolve, reject) => { const t = setTimeout(resolve, ms); signal?.addEventListener('abort', () => { clearTimeout(t); reject(signal.reason); }, { once: true }); });

module.exports = (ctx, excel) => {
  const open = new Map(); // target id → what is private of it: { file, sheet, state, textual, wrote }

  const refOf = (file) => ({ id: `file:${file.toLowerCase()}`, kind: 'sheet-file', name: bare(file), file });
  /** Lists of that name in the folders of the user. Two in different folders are both shown, with where they are. */
  async function find(wish, { signal } = {}) {
    const said = wish.to?.name || '', words = wordsOf(said).join(' ');
    if (path.isAbsolute(said) && KINDS.test(said)) return fs.existsSync(said) ? [refOf(said)] : [];
    if (!words) return [];
    const files = ctx.files || ctx.agent?.files, got = ((await files.find(words)) || []).map((x) => x.file).filter((f) => KINDS.test(f) && !path.basename(f).startsWith('~'));
    signal?.throwIfAborted();
    const best = pick(got, said, bare).slice(0, 5);
    return best.map((f) => ({ ...refOf(f), ...(best.length > 1 && { name: best.filter((x) => bare(x) === bare(f)).length > 1 ? `${path.basename(f)} in ${path.basename(path.dirname(f))}` : path.basename(f) }) }));
  }

  async function read(file, sheet) {
    const name = bare(file);
    if (/\.(?:xls|ods|numbers)$/i.test(file)) throw new Trouble(`“${name}” is in an older form. Save it as .xlsx, and I can add to it.`);
    if (!KINDS.test(file)) throw new Trouble('I can add to Excel files (.xlsx) and to CSV files.');
    const s = await fs.promises.stat(file).catch(() => null);
    if (!s?.isFile()) throw new Trouble(`I don’t find “${name}” there any more.`, 'no-target');
    if (away(s)) throw new Trouble(`“${name}” is only in OneDrive. Open it once, then I can add to it.`);
    try {
      return await Sheet.table(file, { sheet });
    } catch (e) {
      if (e.held) throw new Trouble(`“${name}” is open in another program, so I can’t add to it now.`, 'open-elsewhere');
      if (e.name === 'Trouble') throw e;
      throw new Trouble(/no sheet/.test(e.message) ? `There is no sheet “${sheet}” in “${name}”.` : /password/.test(e.message) ? `“${name}” has a password, or it is in the old .xls form.` : `I can’t read “${name}”: ${e.message}.`, /no sheet/.test(e.message) ? 'no-target' : 'no');
    }
  }
  const hasExcel = () => { const o = ctx.parts.office?.inside.office; return !!o?.on && !o.helper.missing.has('excel'); };
  const through = (ref) => ({ ...ref, kind: 'excel', doc: ref.file, sheet: ref.sheet || '' });

  async function target(ref, { signal } = {}) {
    if (excel.isOpen(ref.file)) return excel.open(through(ref), { signal });
    const got = await read(ref.file, ref.sheet);
    if (got.open) throw new Trouble(`“${ref.name}” is open in another program, so I can’t add to it now.`, 'open-elsewhere');
    if (got.why === 'empty') throw new Trouble(`I found no table in “${ref.name}”. Put the headings over its columns first.`);
    if (!got.plain && !hasExcel()) throw new Trouble(got.why === 'total' ? 'I can’t add to this one without breaking its total row. With Excel on this PC I could.' : `${WHY[got.why] ? `Without Excel I can’t go on with ${WHY[got.why]}` : 'I can’t add to this one'}.`);
    if (got.why === 'protected') throw new Trouble(`“${ref.name}” is protected, so I can’t write in it.`, 'locked');
    const { fields, known } = fieldsOf(got), at = (key) => Number(key.slice(1)) - 1, cells = (f) => got.rows.slice(-30).map((r) => r.cells[at(f.key)]).filter((v) => v !== '');
    // In a text file each cell is written as the others are; in a workbook only where days are kept as text.
    const csv = !/\.xls[xm]$/i.test(ref.file), textual = fields.filter((f) => csv || (f.type === 'date' && cells(f).length && cells(f).filter((v) => typeof v === 'string').length * 2 > cells(f).length)).map((f) => f.key), times = fields.filter((f) => f.type === 'time' && /h/i.test(got.formats[at(f.key)] || '')).map((f) => f.key);
    open.set(ref.id, { file: ref.file, name: ref.name, sheet: got.sheet, heads: got.heads, textual, times, plain: got.plain, ref, wrote: open.get(ref.id)?.wrote || null });
    return {
      id: ref.id, kind: 'sheet-file', name: got.sheets > 1 && ref.sheet ? `${ref.name}, sheet ${got.sheet}` : ref.name, place: got.rows.length ? `below row ${got.next - 1}` : `row ${got.next}`, many: true, fields, known, stamp: got.hash,
      key: `${bare(ref.file).toLowerCase()}|${got.sheet.toLowerCase()}|${got.heads.map((h) => clear(h).toLowerCase()).join(' ') || `${got.heads.length} columns`}`, note: got.plain ? '' : 'I open it in Excel for this.',
    };
  }

  const cellFor = (it, c) => (it.textual.includes(c.key) ? c.put : c.typed.t === 'd' ? { date: c.typed.v } : c.typed.t === 'n' ? (/^-?\d{1,15}(?:\.\d+)?$/.test(c.typed.v) ? Number(c.typed.v) : c.typed.v) : it.times.includes(c.key) ? { time: c.typed.v } : c.typed.v);
  const lineOf = (it, r) => { const line = Array(it.heads.length).fill(''); for (const c of r.cells) line[Number(c.key.slice(1)) - 1] = cellFor(it, c); return line; };

  /** Excel opens it, and as soon as it has it, ./excel.js goes on with the same rows. */
  async function inExcel(t, it, rows, signal) {
    const files = ctx.files || ctx.agent?.files;
    await files.open(it.file);
    const ref = through({ ...it.ref, sheet: it.sheet });
    let next = null;
    for (const end = Date.now() + WAIT_MS; !next; ) {
      await pause(LOOK_MS, signal);
      if (excel.isOpen(it.file)) next = await excel.open(ref, { signal }).catch((e) => { if (e.code === 'no-target') throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed'); if (e.name === 'AbortError' || Date.now() > end || !['locked', 'closed'].includes(e.code)) throw e; return null; });
      if (!next && Date.now() > end) throw new Trouble(`Excel didn’t open “${t.name}” in time. Open it, then say it again.`, 'closed');
    }
    // What it says now has to be what the card was about.
    if (next.fields.map((f) => f.key + f.label).join() !== t.fields.map((f) => f.key + f.label).join() || hashOf(next.known.slice(-20).map((k) => k.at)) !== hashOf(t.known.slice(-20).map((k) => k.at))) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    it.wrote = null;
    return excel.write(next, rows, { signal });
  }

  async function write(t, rows, { signal } = {}) {
    const it = open.get(t.id);
    if (excel.isOpen(it?.file || t.id.replace(/^file:/, ''))) throw new Trouble(`“${t.name}” is open now.`, 'changed'); // the card is made again from what stands there
    const now = it && (await read(it.file, it.sheet));
    if (now?.open) throw new Trouble(`“${t.name}” is open in another program, so I can’t add to it now.`, 'open-elsewhere');
    if (!now || now.hash !== t.stamp) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    if (!it.plain || rows.some((r) => r.how === 'update')) {
      if (!hasExcel()) throw new Trouble('A row that is there already I can only change with Excel.');
      return inExcel(t, it, rows, signal);
    }
    signal?.throwIfAborted();
    const undo = undoOf(ctx), job = undo?.current?.() || null, copy = job ? await undo.journal.keep(job, it.file) : null, before = await mark(it.file), old = await fs.promises.readFile(it.file);
    const out = await put(t, it, rows, now.hash);
    // No copy could be kept, as the disk is full or nothing is to be kept: then the rows themselves are known by a print, and can be taken out one by one.
    const step = copy ? { op: 'doc', file: it.file, copy, before, after: await mark(it.file) } : job ? await Rows.step(it, t.name, out.rows.map((r) => r.at)) : null;
    if (step) noted(ctx, step);
    it.wrote = { old, rows, out, step };
    return out;
  }
  async function put(t, it, rows, hash) {
    let got;
    try {
      got = await Sheet.addAll(it.file, rows.map((r) => lineOf(it, r)), { hash, sheet: it.sheet });
    } catch (e) {
      if (e.changed || e.why) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
      if (e.held) throw new Trouble(`“${t.name}” is open in another program, so I can’t add to it now.`, 'open-elsewhere');
      throw e;
    }
    const seen = await read(it.file, it.sheet);
    return { rows: rows.map((r, i) => {
      const line = seen.rows.find((x) => x.n === got.rows[i].n)?.cells || [], wrong = r.cells.flatMap((c) => { const found = line[Number(c.key.slice(1)) - 1]; return arrived(c, t.fields.find((f) => f.key === c.key), found) ? [] : [{ key: c.key, wanted: c.put, found: shown(found) }]; });
      return { id: r.id, at: got.rows[i].n, ok: !wrong.length, wrong };
    }), by: 'file', said: '' };
  }

  async function has(t, rows) {
    const it = open.get(t.id), now = it ? await target(it.ref) : t;
    if (now.kind === 'excel') return excel.has(now, rows);
    return new Set(rows.filter((r) => now.known.some((k) => r.cells.every((c) => { const f = now.fields.find((x) => x.key === c.key); return f && (same(k.cells[c.key] || '', c.value, f.type) || same(k.cells[c.key] || '', back(c.put, f), f.type)); }))).map((r) => r.id));
  }

  /** The file as it was, and then once more without the rows that did not arrive as they should. */
  async function takeOut(t, rows) {
    const it = open.get(t.id), { old, step } = it?.wrote || {};
    if (!old) return excel.takeOut(t, rows); // Excel has done it
    const gone = new Set(rows.map((r) => r.id)), stay = it.wrote.rows.filter((r) => !gone.has(r.id));
    if (step?.after && (await mark(it.file))?.hash !== step.after.hash) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    const tmp = `${it.file}.bob-${process.pid}.tmp`;
    try {
      await fs.promises.writeFile(tmp, old);
      await fs.promises.rename(tmp, it.file);
    } catch (e) {
      await fs.promises.unlink(tmp).catch(() => {});
      throw e;
    }
    if (stay.length) it.wrote = { ...it.wrote, rows: stay, out: await put(t, it, stay, '') };
    else it.wrote = null;
    if (step) struck(ctx, (s) => s === step || (step.copy && s.op === 'doc' && s.copy === step.copy), !stay.length ? null : step.copy ? { after: await mark(it.file) } : await Rows.step(it, t.name, it.wrote.out.rows.map((r) => r.at)));
  }

  const show = async (t) => { const it = open.get(t.id); if (it) await (ctx.files || ctx.agent.files).open(it.file); };
  return { find, open: target, write, has, takeOut, show, read };
};
