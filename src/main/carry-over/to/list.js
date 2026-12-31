'use strict';
// A list that Bob has himself: a table or a checklist among his widgets, or the user's tasks. Lists in Excel and in files
// are found by ./index.js and go through ./excel.js and ./sheet-file.js.
const { fieldsOf } = require('../match');
const { same } = require('../shape');
const { Trouble } = require('../types');
const { clear, pick, arrived, hashOf, noted } = require('./common');
const added = require('./added');

const TASKS = /^(?:my |the |our )?(?:tasks?|task ?lists?|to-?dos?|to-?do ?lists?|aufgaben(?:liste)?|reminders?)$/i;
const LINE = { form: {}, choices: [], was: '', yours: '', need: false, formula: false }, MOST_ROWS = 40, MOST_ITEMS = 200;

module.exports = (ctx) => {
  const store = () => ctx.parts.widgets?.inside?.store || null, tasks = () => ctx.parts.tasks?.inside?.list || null, open = new Map();
  const nameOf = (w) => clear(w.title) || (w.kind === 'list' ? 'your list' : 'your table');
  const refOf = (w) => ({ id: `list:${w.id}`, kind: 'list', name: nameOf(w) });
  const TASK = { id: 'list:tasks', kind: 'list', name: 'your tasks' };

  async function find(wish) {
    const said = clear(wish.to?.name || '');
    if (TASKS.test(said) && tasks()) return [TASK];
    const all = (store()?.items || []).filter((w) => ['table', 'list'].includes(w.kind) && !w.data.week);
    if (!said) return all.length === 1 ? [refOf(all[0])] : all.filter((w) => w.open).slice(0, 6).map(refOf);
    return pick(all, said, (w) => w.title).slice(0, 6).map(refOf);
  }
  const widgetOf = (id) => store()?.get(id.replace(/^list:/, '')) || null;
  const gone = (t) => new Trouble(`The list “${t.name}” is not there any more.`, 'no-target');

  function look(ref) {
    if (ref.id === TASK.id) {
      const list = tasks();
      if (!list) throw gone(ref);
      const items = list.items.filter((t) => !t.done && !t.prompt);
      return { kind: 'tasks', fields: [{ ...LINE, key: 'text', label: 'Title', type: 'text', need: true }], known: items.map((t) => ({ at: '', cells: { text: t.title } })), stamp: hashOf('tasks') };
    }
    const w = widgetOf(ref.id);
    if (!w) throw gone(ref);
    if (w.kind === 'list') return { kind: 'list', w, fields: [{ ...LINE, key: 'text', label: 'Item', type: 'text', need: true }], known: w.data.items.filter((i) => !i.done).map((i) => ({ at: '', cells: { text: i.text } })), stamp: hashOf([w.id, 'list']) };
    // A table of his often begins with empty rows. They are filled first.
    const heads = w.data.cols, rows = w.data.rows.map((r, i) => ({ n: i + 1, cells: r })).filter((r) => r.cells.some((c) => c.trim()));
    if (!heads.some((h) => h.trim()) && !rows.length) throw new Trouble(`The table “${ref.name}” has no headings yet. Name its columns first.`);
    const { fields, known } = fieldsOf({ heads, rows, formats: [], formulas: [] });
    return { kind: 'table', w, fields, known, stamp: hashOf([w.id, heads]) };
  }
  async function target(ref) {
    const it = look(ref);
    open.set(ref.id, { wrote: open.get(ref.id)?.wrote || [] });
    return { id: ref.id, kind: 'list', name: ref.name, place: it.kind === 'table' ? 'at the end' : '', key: `list|${ref.id.slice(5)}|${it.fields.map((f) => f.label.toLowerCase()).join(' ')}`, many: true, fields: it.fields, known: it.known, stamp: it.stamp, note: '' };
  }

  async function write(t, rows, { signal } = {}) {
    const it = look(t), mine = open.get(t.id) || {}, out = [], id = t.id.slice(5);
    open.set(t.id, mine);
    if (it.stamp !== t.stamp) throw new Trouble(`The list “${t.name}” has changed in the meantime.`, 'changed');
    signal?.throwIfAborted();
    mine.wrote = [];
    if (it.kind === 'table') {
      const data = it.w.data.rows, free = [...data.keys()].filter((i) => !data[i].some((c) => c.trim())), add = rows.filter((r) => r.how !== 'update');
      // A gap in the middle belongs to the user; only what is empty at the end is taken.
      const last = data.findLastIndex((r) => r.some((c) => c.trim())), end = free.filter((i) => i > last), left = end.length + MOST_ROWS - data.length;
      if (add.length > left) throw new Trouble(left > 0 ? `“${t.name}” has room for ${left} more ${left === 1 ? 'row' : 'rows'}. A table of mine has ${MOST_ROWS} at most.` : `“${t.name}” is full: a table of mine has ${MOST_ROWS} rows at most.`);
      const next = data.map((r) => [...r]), at = new Map(), was = structuredClone(data);
      for (const r of rows) {
        const i = r.how === 'update' ? Number(r.at) - 1 : last + 1 + add.indexOf(r);
        if (r.how === 'update' && !next[i]) throw new Trouble(`The list “${t.name}” has changed in the meantime.`, 'changed');
        const line = next[i] || (next[i] = Array(it.w.data.cols.length).fill(''));
        for (const c of r.cells) line[Number(c.key.slice(1)) - 1] = c.put;
        at.set(r.id, i);
      }
      store().edit(id, { data: { rows: next } });
      const now = store().get(id).data.rows;
      for (const r of rows) {
        const line = now[at.get(r.id)] || [], wrong = r.cells.flatMap((c) => { const found = line[Number(c.key.slice(1)) - 1] ?? ''; return arrived(c, t.fields.find((f) => f.key === c.key), found) || (found.length > 70 && clear(c.put).startsWith(clear(found))) ? [] : [{ key: c.key, wanted: c.put, found }]; });
        out.push({ id: r.id, at: at.get(r.id) + 1, ok: !wrong.length, wrong });
        mine.wrote.push({ row: r.id, how: r.how, at: at.get(r.id), is: added.print(line.map((c) => c.trim())), was: was[at.get(r.id)] || null });
      }
      const fresh = mine.wrote.filter((w) => w.how !== 'update');
      if (fresh.length) noted(ctx, added.step('list', id, nameOf(it.w), fresh.map(({ is }) => ({ is }))));
      const changed = mine.wrote.filter((w) => w.how === 'update');
      for (const w of changed) noted(ctx, { ...added.step('list', id, nameOf(it.w), [{ is: w.is }]), was: w.was });
      return { rows: out, by: 'cells', said: '' };
    }
    const list = tasks(), ids = [];
    try {
      for (const r of rows) {
        const text = clear(r.cells.find((c) => c.key === 'text')?.put);
        let got = null, fresh = true;
        if (it.kind === 'tasks') {
          const n = list.items.length;
          try { got = list.add({ title: text }); } catch (e) { if (!out.length) throw new Trouble(/[.!?]$/.test(e.message) ? e.message : `${e.message}.`); }
          fresh = list.items.length > n;
          if (got && fresh) { const face = added.place(ctx, 'list', 'tasks').all().find((x) => x.id === got.id); ids.push({ id: got.id, is: face.is }); }
        } else {
          const had = new Map(store().get(id).data.items.map((i) => [i.id, i.done]));
          if (had.size < MOST_ITEMS) store().put(id, [text]);
          got = store().get(id).data.items.findLast((i) => clear(i.text).toLowerCase() === text.slice(0, MOST_ITEMS).toLowerCase());
          fresh = !!got && !had.has(got.id);
          if (fresh) ids.push({ id: got.id, is: added.print([got.text, false]) });
        }
        const found = clear(got?.title ?? got?.text ?? ''), ok = !!got && same(found, text, 'text');
        out.push({ id: r.id, at: '', ok, wrong: ok ? [] : [{ key: 'text', wanted: text, found }] });
        if (fresh && got) mine.wrote.push({ row: r.id, id: got.id });
      }
    } finally {
      if (ids.length) noted(ctx, added.step('list', id, t.name, ids));
    }
    return { rows: out, by: 'cells', said: '' };
  }

  async function has(t, rows) {
    const { known } = look(t);
    return new Set(rows.filter((r) => known.some((k) => r.cells.every((c) => same(k.cells[c.key] || '', c.value, t.fields.find((f) => f.key === c.key)?.type || 'text')))).map((r) => r.id));
  }
  async function takeOut(t, rows) {
    const mine = open.get(t.id), id = t.id.slice(5), gone_ = (mine?.wrote || []).filter((w) => rows.some((r) => r.id === w.row));
    if (!gone_.length) return;
    if (gone_[0].id) {
      const at = added.place(ctx, 'list', id), there = new Set(at.all().map((x) => x.id));
      at.drop(gone_.map((w) => w.id).filter((x) => there.has(x)));
      added.shrink(ctx, 'list', id, gone_.map(({ id: x }) => ({ id: x })));
    } else {
      const data = store().get(id).data.rows.map((r) => [...r]), out = new Set();
      for (const w of gone_) if (data[w.at] && added.print(data[w.at].map((c) => c.trim())) === w.is) { if (w.how === 'update') data[w.at] = w.was; else out.add(w.at); }
      store().edit(id, { data: { rows: data.filter((_, i) => !out.has(i)) } });
      added.shrink(ctx, 'list', id, gone_.map(({ is }) => ({ is })));
    }
    mine.wrote = mine.wrote.filter((w) => !gone_.includes(w));
  }
  async function show(t) {
    if (t.id === TASK.id) return void ctx.home?.open?.('tasks');
    const w = widgetOf(t.id);
    if (w && !w.open) store().edit(w.id, { open: true, folded: false });
  }
  return { find, open: target, write, has, takeOut, show, tasks: TASK };
};
