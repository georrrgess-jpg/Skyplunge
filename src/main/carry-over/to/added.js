'use strict';
// Takes dates out of Bob's own calendar and entries out of his lists again, for "undo that". Only what is still exactly as
// it was put there goes; the rest stays and is named. The history keeps no titles, only a print of each.
const { hashOf, undoOf } = require('./common');

const text = (s, n = 48) => (String(s).length > n ? `${String(s).slice(0, n - 1).trimEnd()}…` : String(s));
const print = (v) => hashOf(v).slice(0, 12);
const names = (a) => (a.length > 2 ? `${a.length} of them` : a.map((x) => `“${text(x)}”`).join(' and '));

/** How a kind of place is read and emptied: { all(): [{ id, is, name }], drop(ids) }, or null when it is not there. */
function place(ctx, to, id) {
  if (to === 'calendar') {
    const own = ctx.parts.calendar;
    return own?.drop ? { all: () => own.items().map((x) => ({ id: x.id, is: String(x.at), name: x.title })), drop: (ids) => ids.forEach((x) => own.drop(x)) } : null;
  }
  if (id === 'tasks') {
    const list = ctx.parts.tasks?.inside.list, face = (t) => print([t.title, t.when, t.done, t.on]);
    return list ? { all: () => list.items.map((t) => ({ id: t.id, is: face(t), name: t.title })), drop: (ids) => list.remove(...ids) } : null;
  }
  const store = ctx.parts.widgets?.inside.store, w = store?.get(id);
  if (!w) return null;
  if (w.kind === 'list') return { all: () => store.get(id).data.items.map((i) => ({ id: i.id, is: print([i.text, !!i.done]), name: i.text })), drop: (ids) => store.drop(id, ids) };
  // The rows of a table have no name of their own; the last one that reads like it is the one.
  const row = (r) => print(r.map((c) => c.trim()));
  return { all: () => store.get(id).data.rows.map((r, i) => ({ id: `${row(r)}:${i}`, is: row(r), name: r.find((c) => c.trim()) || 'a row' })), back: (id_, was) => { const rows = [...store.get(id).data.rows]; rows[Number(id_.split(':')[1])] = was; store.edit(id, { data: { rows } }); }, drop: (ids) => { const out = new Set(ids.map((x) => Number(x.split(':')[1]))); store.edit(id, { data: { rows: store.get(id).data.rows.filter((_, i) => !out.has(i)) } }); } };
}

/** What stands behind these prints now: { same: [ids], changed: [names] }. One that is gone is neither. */
function sort(at, ids) {
  const all = at.all(), used = new Set(), out = { same: [], changed: [] };
  for (const want of ids) {
    const it = want.id ? all.find((x) => x.id === want.id) : all.findLast((x) => x.is === want.is && !used.has(x.id));
    if (!it) { if (!want.id) out.lost = (out.lost || 0) + 1; continue; }
    if (it.is === want.is) out.same.push(it.id), used.add(it.id);
    else out.changed.push(it.name);
  }
  return out;
}

/** The step of a thing that was just added. @param ids [{ id, is }], where a row of a table has only `is` */
const step = (to, id, name, ids) => ({ op: 'added', to, id, ids, n: ids.length, name });

function way(ctx, s, { redo }) {
  if (s.to === 'file') return redo ? { why: 'ask me again to put that into the sheet' } : require('./file-rows').way(s);
  if (redo) return { why: s.to === 'calendar' ? 'ask me again to put the dates into your calendar' : 'ask me again to put that into the list' };
  const at = place(ctx, s.to, s.id);
  if (!at) return { why: s.to === 'calendar' ? 'I can’t reach your calendar at the moment' : `the list “${text(s.name)}” is not there any more` };
  const now = sort(at, s.ids), stay = now.changed.length || now.lost || 0;
  const left = !stay ? '' : now.changed.length ? `${names(now.changed)} ${stay === 1 ? 'has' : 'have'} been changed since, so I left ${stay === 1 ? 'it' : 'them'}` : `${stay === 1 ? 'a row' : `${stay} rows`} in “${text(s.name)}” ${stay === 1 ? 'has' : 'have'} been changed or deleted since`;
  if (!now.same.length) return stay ? { why: left } : { skip: true };
  return { act: async () => {
    const { same } = sort(place(ctx, s.to, s.id) || at, s.ids);
    if (s.was) for (const id of same) at.back(id, s.was); // a row that was there before and was only changed
    else at.drop(same);
    if (!stay) return {};
    // The next "undo" is not to look for those that are out already.
    shrink(ctx, s.to, s.id, s.ids.filter((x) => same.some((id) => id === x.id || (!x.id && id.startsWith(`${x.is}:`)))), s);
    const where = s.to === 'calendar' ? 'your calendar' : s.id === 'tasks' ? 'your tasks' : `“${text(s.name)}”`;
    return { stays: left, note: `${same.length === 1 ? 'the other one is' : `the other ${same.length} are`} out of ${where} again` };
  } };
}
/** What he has taken out himself, as it was not right, is no part of the history. @param gone [{ id }] or [{ is }] */
function shrink(ctx, to, id, gone, only = null) {
  const journal = undoOf(ctx)?.journal;
  for (const job of (journal?.jobs || []).slice(0, only ? undefined : 6)) for (const s of job.steps) {
    if ((only && s !== only) || s.op !== 'added' || s.to !== to || s.id !== id || s.failed || s.undone) continue;
    const ids = [...s.ids];
    for (const g of gone) { const i = ids.findIndex((x) => (g.id ? g.id === x.id : g.is === x.is)); if (i >= 0) ids.splice(i, 1); }
    if (ids.length < s.ids.length) journal.mark(job, s, ids.length ? { ids, n: ids.length } : { failed: true });
  }
}
module.exports = { shrink, way, step, print, place, sort };
