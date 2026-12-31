'use strict';
// A table in a workbook that is open in Excel. ../../office/lines.js finds it and writes in it; here it becomes a Target,
// and what was written is compared with what was meant. A row that is there already is changed cell by cell.
const { fieldsOf } = require('../match');
const { back, same } = require('../shape');
const { Trouble } = require('../types');
const { quoted, letters, number } = require('../../office/excel');
const { bare, clear, pick, arrived, shown, told, undoOf, carried, struck, hashOf } = require('./common');

const APP = / +[-–] +(?:Microsoft )?Excel(?: .*)?$/i;
const PLAIN_SHEET = /^(?:sheet|tabelle|feuil|hoja|foglio|blad|ark|planilha|arkusz|munka|list)\s?\d*$/i;

/** What a window of Excel shows, by its title: "Costs.xlsx  -  Read-Only - Excel" */
const nameOf = (title) => clear(title.replace(APP, '').replace(/^\*/, '').replace(/(?: *\[[^\]]*\]| +-+ +(?:Read-Only|Protected View|Compatibility Mode|Saved.*|AutoRecovered.*|Last Modified.*|Repaired))+$/i, '').replace(/ *•.*$/, ''));
const pathOf = (file) => String(file).replace(/\\/g, '/').toLowerCase(), LOCAL = /^(?:[a-z]:\/|\/)/;

module.exports = (ctx) => {
  const office = () => ctx.parts.office?.inside.office || null, open = new Map(); // target id → { doc, sheet, at, heads, textual, times, last }

  /** Asks without making this workbook the one that a job of his goes on with. */
  async function ask(what, args, { doc, hwnd, signal } = {}) {
    const o = office(), pins = o.pins, had = pins?.get('excel');
    try {
      return await o.ask('excel', what, args, { signal, ...(doc ? { doc } : { hwnd }) });
    } finally {
      if (!doc && pins) had === undefined ? pins.delete('excel') : pins.set('excel', had);
    }
  }
  const windowOf = (file) => (office()?.can('excel') ? office().windows('excel').find((w) => bare(nameOf(w.title)).toLowerCase() === bare(file).toLowerCase()) : null) || null;
  const refOf = (doc, name, sheet = '', sheets = []) => ({ id: `excel:${doc.toLowerCase()}|${sheet.toLowerCase()}`, kind: 'excel', name: sheet && !PLAIN_SHEET.test(sheet) && sheets.length !== 1 ? `${bare(name)}, sheet ${sheet}` : bare(name), file: doc, doc, sheet });

  /** The workbooks that are open and meant. Without a name it is the one in front, or the only one. */
  async function find(wish, { signal } = {}) {
    const o = office(), said = wish.to?.name || '', named = wish.to?.sheet || '';
    if (!o?.can('excel')) return [];
    const all = o.windows('excel').map((w) => ({ w, name: nameOf(w.title) })).filter((x) => x.name);
    let mine = said ? pick(all, said, (x) => x.name) : all, sheet = named;
    const state = async ({ w, name }) => {
      try {
        const got = await ask('state', {}, { hwnd: w.id, signal });
        // One Excel has all of its workbooks: the window tells which of them this is.
        return bare(got.name).toLowerCase() === bare(name).toLowerCase() || all.length === 1 ? got : await ask('state', {}, { doc: name, signal }).catch(() => got);
      } catch (e) {
        throw told(e, name);
      }
    };
    if (said && !mine.length && all.length <= 4) {
      // "The March sheet" may be a page of a workbook that is called something else.
      const hits = [];
      for (const x of all) {
        const got = await ask('read', { at: 'A1' }, { hwnd: x.w.id, signal }).catch(() => null);
        for (const s of pick(got?.sheets || [], said, (n) => n)) hits.push(refOf(got.full, got.name, s, got.sheets));
      }
      return hits;
    }
    if (!mine.length) return [];
    if (!said && mine.length > 1 && mine[0].w.front) mine = mine.slice(0, 1);
    const out = new Map();
    for (const x of mine.slice(0, 8)) {
      const got = await state(x);
      if (named) {
        const { sheets = [] } = await ask('read', { at: 'A1' }, { doc: got.full, signal }).catch(() => ({}));
        [sheet = named] = pick(sheets, named, (n) => n);
      }
      const ref = refOf(got.full, got.name, sheet);
      out.set(ref.id, ref);
    }
    return [...out.values()];
  }

  async function lines(ref, signal) {
    try {
      return await ask('lines', { sheet: ref.sheet || '', ...(ref.at && { at: ref.at }) }, { doc: ref.doc, signal });
    } catch (e) {
      if (e.code === 'nothing' && /no (?:sheet|document)|is open/i.test(e.message)) throw new Trouble(/no sheet/.test(e.message) ? `There is no sheet “${ref.sheet}” in “${ref.name}”.` : `“${ref.name}” is not open any more.`, /no sheet/.test(e.message) ? 'no-target' : 'closed');
      throw told(e, ref.name);
    }
  }

  async function read(ref, { signal } = {}) {
    const state = await ask('state', {}, { doc: ref.doc, signal }).catch((e) => { throw told(e, ref.name); });
    if (state.readonly) throw new Trouble(`“${ref.name}” is open for reading only, so I can’t add to it now.`, 'open-elsewhere');
    // Excel can have only one of that name, and it may be the one from another folder.
    if (ref.file && state.full && LOCAL.test(pathOf(ref.file)) && LOCAL.test(pathOf(state.full)) && pathOf(ref.file) !== pathOf(state.full)) throw new Trouble(`Another “${bare(ref.file)}” is open in Excel, from another folder. Close that one first.`, 'open-elsewhere');
    // Without a name it stays with the sheet that was in front when it was opened first.
    const known = open.get(ref.id), got = await lines({ ...ref, sheet: ref.sheet || known?.sheet || '', at: ref.at || '' }, signal);
    if (got.locked) throw new Trouble(`The sheet “${got.sheet}” is protected, so I can’t write in it.`, 'locked');
    if (!got.at) throw new Trouble(`I found no table on the sheet “${got.sheet}”. Put the headings over its columns first.`);
    if (got.filtered && got.total) throw new Trouble('Some rows are hidden by a filter. Show them all first, and I can add to it.', 'locked');
    return got;
  }

  async function target(ref, { signal } = {}) {
    const got = await read(ref, { signal }), { fields, known } = fieldsOf({ heads: got.heads, rows: got.rows, formats: got.formats, formulas: got.formulas }), index = (key) => Number(key.slice(1)) - 1;
    // A column may hold days that are only text, or hours that are real ones. New entries are to be like the others.
    const cells = (f) => got.rows.slice(-30).map((r) => r.cells[index(f.key)]).filter((v) => v !== '' && v !== undefined);
    const textual = fields.filter((f) => f.type === 'date' && cells(f).length && cells(f).filter((v) => typeof v === 'string').length * 2 > cells(f).length).map((f) => f.key), times = fields.filter((f) => f.type === 'time' && /h/i.test(got.formats[index(f.key)] || '')).map((f) => f.key);
    open.set(ref.id, { doc: ref.doc, name: ref.name, sheet: got.sheet, at: got.at.split(':')[0], heads: got.heads, textual, times, last: open.get(ref.id)?.last || [] });
    return {
      id: ref.id, kind: 'excel', name: ref.name, place: got.total ? `row ${got.next}, above the total` : got.rows.length ? `below row ${got.next - 1}` : `row ${got.next}`,
      key: `${bare(ref.doc).toLowerCase()}|${got.sheet.toLowerCase()}|${got.heads.map((h) => clear(h).toLowerCase()).join(' ') || `${got.heads.length} columns`}`, many: true, fields, known, stamp: got.stamp, note: ref.note || '',
    };
  }

  const cellFor = (it, c) => (c.typed.t === 'd' ? (it.textual.includes(c.key) ? c.put : { date: c.typed.v }) : c.typed.t === 'n' ? (/^-?\d{1,15}(?:\.\d+)?$/.test(c.typed.v) ? Number(c.typed.v) : c.typed.v) : it.times.includes(c.key) ? { time: c.typed.v } : c.typed.v);
  const compare = (t, cells, line) => cells.flatMap((c) => { const f = t.fields.find((x) => x.key === c.key), found = line[Number(c.key.slice(1)) - 1]; return arrived(c, f, found) ? [] : [{ key: c.key, wanted: c.put, found: shown(found) }]; });

  async function write(t, rows, { signal } = {}) {
    const it = open.get(t.id), out = [], add = rows.filter((r) => r.how !== 'update'), change = rows.filter((r) => r.how === 'update'), last = [];
    if (!it) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    const call = (what, args) => ask(what, args, { doc: it.doc, signal }).catch((e) => { throw told(e, t.name); });
    carried(ctx);
    if (add.length) {
      const got = await call('append', { sheet: it.sheet, at: it.at, heads: it.heads, stamp: t.stamp, rows: add.map((r) => { const line = Array(it.heads.length).fill(''); for (const c of r.cells) line[Number(c.key.slice(1)) - 1] = cellFor(it, c); return line; }) });
      add.forEach((r, i) => { const wrong = compare(t, r.cells, got.rows[i].cells); out.push({ id: r.id, at: got.at[i], ok: !wrong.length, wrong }); });
      last.push({ step: got.undo, how: 'add' });
    } else if ((await lines({ ...it }, signal)).stamp !== t.stamp) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    const left = number(it.at.replace(/\d/g, ''));
    for (const r of change) {
      const wrong = [];
      for (const c of r.cells) {
        const cell = `${letters(left + Number(c.key.slice(1)) - 1)}${r.at}`, v = cellFor(it, c), text = v.date || v.time || v;
        try {
          // An equals sign in a name is part of the name.
          const got = await call('put', { at: `${quoted(it.sheet)}!${cell}`, rows: [[typeof text === 'string' && !v.date && !v.time && /^\s*[=+\-@]/.test(text) ? `'${text}` : String(text)]], sure: true });
          if (got.undo) last.push({ step: got.undo, how: 'update', at: r.at });
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          wrong.push({ key: c.key, wanted: c.put, found: '' });
        }
      }
      const line = (await call('lines', { sheet: it.sheet, at: it.at })).rows.find((x) => x.n === r.at);
      for (const w of line ? compare(t, r.cells, line.cells) : r.cells.map((c) => ({ key: c.key, wanted: c.put, found: '' }))) if (!wrong.some((x) => x.key === w.key)) wrong.push(w);
      out.push({ id: r.id, at: r.at, ok: !wrong.length, wrong });
    }
    it.last = last;
    return { rows: out, by: 'cells', said: clear(office().hint?.() || '') };
  }

  /** The same entry, by every value that was to be carried. */
  async function has(t, rows) {
    const it = open.get(t.id), ref = it ? { id: t.id, doc: it.doc, name: t.name, sheet: it.sheet, at: it.at } : null, now = ref ? await target(ref) : t;
    return new Set(rows.filter((r) => now.known.some((k) => r.cells.every((c) => { const f = now.fields.find((x) => x.key === c.key); return f && (f.formula || same(k.cells[c.key] || '', c.value, f.type) || same(k.cells[c.key] || '', back(c.put, f), f.type)); }))).map((r) => r.id));
  }

  async function takeOut(t, rows) {
    const it = open.get(t.id), o = office();
    if (!it || !o) throw new Trouble(`“${t.name}” is not open any more.`, 'closed');
    const back_ = (step) => o.helper.ask({ app: 'excel', do: 'undo', args: { step, redo: false }, doc: it.doc, windows: o.windows('excel').map((w) => Number(w.id)) }, {}).then((got) => { if (got?.stays) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed'); }, (e) => { throw told(e, t.name); });
    const gone = new Set(rows.filter((r) => r.how !== 'update').map((r) => r.at)), changed = new Set(rows.filter((r) => r.how === 'update').map((r) => r.at));
    for (const x of [...it.last].reverse()) {
      if (x.how === 'update' ? !changed.has(x.at) : !x.step?.rows.some((r) => gone.has(r.n))) continue;
      const stay = x.how === 'update' ? [] : x.step.rows.filter((r) => !gone.has(r.n)), step = stay.length ? { ...x.step, rows: x.step.rows.filter((r) => gone.has(r.n)), sums: [] } : x.step;
      await back_(step);
      const same_ = (s) => s.op === 'office' && (s.step === x.step || hashOf(s.step) === hashOf(x.step)), rest = stay.length ? { ...x.step, rows: stay, args: { ...x.step.args, rows: x.step.args.rows.filter((_, i) => stay.includes(x.step.rows[i])) } } : null;
      if (undoOf(ctx)) struck(ctx, same_, rest && { step: rest });
      x.step = rest;
    }
    it.last = it.last.filter((x) => x.step && !(x.how === 'update' && changed.has(x.at)));
  }

  async function show(t, at) {
    const it = open.get(t.id), o = office();
    if (!it || !o?.can('excel')) throw new Trouble(`“${t.name}” is not open any more.`, 'closed');
    await ask('goto', { sheet: it.sheet, at: `${it.at.replace(/\d+/, '')}${Number(at) || it.at.replace(/\D+/, '')}`, w: it.heads.length }, { doc: it.doc }).catch((e) => { throw told(e, t.name); });
    const w = windowOf(it.doc) || o.windows('excel')[0];
    if (w) await ctx.agent.bring(w.id);
  }

  return { find, open: target, write, has, takeOut, show, lines: (ref, { signal } = {}) => lines(ref, signal), isOpen: (file) => !!windowOf(file) };
};
