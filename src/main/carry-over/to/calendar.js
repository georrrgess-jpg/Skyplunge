'use strict';
// Dates into a calendar: the connected one that can be written in, or Bob's own. Nobody is invited and nothing rings:
// a date is an entry, not a reminder.
const { hashOf, clear, noted, undoOf } = require('./common');
const added = require('./added');
const { Trouble } = require('../types');
const { same } = require('../shape');

const LINE = { key: '', form: {}, choices: [], was: '', yours: '', need: false, formula: false };
const FIELDS = [
  { ...LINE, key: 'title', label: 'Title', type: 'text', need: true }, { ...LINE, key: 'day', label: 'Day', type: 'date', need: true },
  { ...LINE, key: 'time', label: 'Time', type: 'time' }, { ...LINE, key: 'minutes', label: 'Minutes', type: 'number' },
  { ...LINE, key: 'place', label: 'Place', type: 'text' }, { ...LINE, key: 'notes', label: 'Notes', type: 'text' },
];
const pad = (n) => String(n).padStart(2, '0'), HOUR = 60;
const local = (day, time = '') => { const [y, m, d] = day.split('-').map(Number), [h, min] = time ? time.split(':').map(Number) : [0, 0]; return new Date(y, m - 1, d, h, min); };
const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const timeOf = (at) => { const d = new Date(at); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

module.exports = (ctx) => {
  const now = ctx.now || Date.now, open = new Map(); // target id → { account, wrote: [{ row, id }] }
  /** The connected calendar that takes new dates, if there is one. One that can only be read is none. */
  function connected() {
    const c = ctx.parts.connections;
    if (!c?.has?.('calendar') || !c.calendars) return null;
    try {
      return { calendars: c.calendars, account: c.calendars.target({ title: '', start: now(), end: now() + HOUR * 60e3, allDay: false }) };
    } catch {
      return null;
    }
  }
  const own = () => (ctx.parts.calendar?.add ? ctx.parts.calendar : null);
  const find = async (wish) => {
    const c = /\b(?:bob|own|local)\b/i.test(wish.to?.name || '') ? null : connected();
    return c || own() ? [{ id: `calendar:${c ? c.account.id : 'own'}`, kind: 'calendar', name: c ? clear(c.account.name || 'your calendar') : 'your calendar' }] : [];
  };
  const cells = (e) => ({ title: clear(e.title), day: e.day, time: e.time, minutes: e.minutes ? String(e.minutes) : '', place: clear(e.place), notes: clear(e.notes) });
  const ofOwn = (x) => ({ id: x.id, title: x.title, day: x.day, time: x.time, minutes: x.time ? x.minutes : 0, place: x.place, notes: x.notes });
  const ofOther = (e) => ({ id: String(e.n ?? e.uid ?? ''), title: e.title, day: e.allDay ? e.day || dayOf(e.start) : dayOf(e.start), time: e.allDay ? '' : timeOf(e.start), minutes: e.allDay ? 0 : Math.round((e.end - e.start) / 60e3), place: e.place || '', notes: e.text || '' });

  /** What is there already. In a connected calendar only the days are asked for that something is meant for. */
  async function entries(it, days, signal) {
    if (!it.account) return own().items().map(ofOwn);
    const list = days.length ? days.toSorted() : [dayOf(now())], from = local(list[0]).getTime(), to = local(list.at(-1)).getTime() + (days.length ? 1 : 120) * 864e5;
    const got = await it.calendars.list(from, to, { account: it.account.id, interactive: false });
    signal?.throwIfAborted();
    return got.events.map(ofOther);
  }
  async function target(ref, { signal } = {}) {
    const c = ref.id === 'calendar:own' ? null : connected();
    if (!c && !own()) throw new Trouble('I can’t reach a calendar here.', 'no-target');
    if (ref.id !== 'calendar:own' && `calendar:${c?.account.id}` !== ref.id) throw new Trouble('That calendar is not connected any more.', 'closed');
    const it = { ...(c || {}), wrote: open.get(ref.id)?.wrote || [] };
    open.set(ref.id, it);
    // Whether a date is there already is looked at again before writing; without a network the dates can still be checked.
    const known = (await entries(it, [], signal).catch((e) => { if (e.name === 'AbortError') throw e; return []; })).slice(0, 5000).map((e) => ({ at: '', cells: cells(e) }));
    return { id: ref.id, kind: 'calendar', name: ref.name, place: '', key: c ? `calendar|${c.account.id}` : 'calendar|own', many: true, fields: FIELDS.map((f) => ({ ...f })), known, stamp: hashOf([ref.id]), note: '' };
  }

  const read = (r) => { const v = (k) => clear(r.cells.find((c) => c.key === k)?.typed.v ?? ''); return { title: v('title').slice(0, 180), day: v('day'), time: v('time').slice(0, 5), minutes: Math.min(1440, Math.max(0, Math.round(Number(v('minutes'))) || 0)), place: v('place').slice(0, 240), notes: v('notes').slice(0, 2000) }; };
  const twin = (e, all) => all.find((x) => x.day === e.day && x.time === e.time && clear(x.title).toLowerCase() === e.title.toLowerCase());
  const compare = (r, e) => { const has = cells(e); return r.cells.flatMap((c) => (same(has[c.key] || '', c.key === 'minutes' ? String(read(r).minutes) : c.typed.v, FIELDS.find((f) => f.key === c.key)?.type) || clear(has[c.key]) === read(r)[c.key] || (c.key === 'minutes' && !e.time) ? [] : [{ key: c.key, wanted: c.put, found: has[c.key] || '' }])); };

  async function write(t, rows, { signal } = {}) {
    const it = open.get(t.id), out = [], ids = [], wanted = rows.map((r) => [r, read(r)]);
    if (!it || (it.account && connected()?.account.id !== it.account.id)) throw new Trouble('That calendar is not connected any more.', 'closed');
    const there = it.account ? await entries(it, wanted.map(([, e]) => e.day), signal).catch(() => []) : [];
    it.wrote = [];
    try {
      for (const [r, e] of wanted) {
        signal?.throwIfAborted();
        try {
          let saved;
          if (it.account) saved = twin(e, there) ? false : await it.calendars.add(event(e), it.account);
          else saved = own().add({ ...e, minutes: e.minutes || HOUR, repeat: 'once', alert: null });
          if (saved === false) { out.push({ id: r.id, at: '', ok: true, wrong: [] }); continue; } // it is there already, and once is enough
          if (!it.account) ids.push({ id: saved.id, is: String(saved.at) });
          it.wrote.push({ row: r.id, id: saved?.id, saved, step: it.account ? undoOf(ctx)?.current?.()?.steps.findLast((s) => s.op === 'calendar') : null });
          const now_ = it.account ? (saved?.title ? ofOther(saved) : twin(e, await entries(it, [e.day], signal))) : ofOwn(own().items().find((x) => x.id === saved.id) || {}), wrong = now_ ? compare(r, now_) : [];
          out.push({ id: r.id, at: '', ok: !wrong.length, wrong });
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          out.push({ id: r.id, at: '', ok: false, wrong: r.cells.filter((c) => c.key === 'title' || c.key === 'day').map((c) => ({ key: c.key, wanted: c.put, found: '' })), why: err.message });
        }
      }
    } finally {
      if (ids.length) noted(ctx, added.step('calendar', 'own', 'your calendar', ids));
    }
    if (out.length && out.every((x) => x.why)) throw new Trouble(/[.!?]$/.test(out[0].why) ? out[0].why : `The calendar did not take it: ${out[0].why}.`);
    return { rows: out.map(({ why, ...x }) => x), by: 'cells', said: '' };
  }
  /** As ../../connect takes an event; a connected calendar gets no guests. */
  const event = (e) => {
    const start = local(e.day, e.time).getTime();
    return { title: e.title, place: e.place, text: e.notes, guests: [], ...(e.time ? { allDay: false, start, end: start + (e.minutes || HOUR) * 60e3 } : { allDay: true, day: e.day, lastDay: e.day, start, end: local(dayOf(start + 36 * HOUR * 60e3)).getTime() }) };
  };
  async function has(t, rows) {
    const it = open.get(t.id) || {}, all = await entries(it, rows.map((r) => read(r).day).filter(Boolean)).catch(() => null);
    const list = all ? all : t.known.map((k) => ({ ...k.cells }));
    return new Set(rows.filter((r) => twin(read(r), list)).map((r) => r.id));
  }
  async function takeOut(t, rows) {
    const it = open.get(t.id), gone = it?.wrote.filter((w) => rows.some((r) => r.id === w.row)) || [];
    for (const w of gone) {
      if (it.account && w.saved?.account) {
        const job = undoOf(ctx)?.current?.(), n = job?.steps.length || 0;
        await it.calendars.remove(w.saved);
        // Neither the adding nor this taking out is left for "undo that".
        if (job) for (const s of [w.step, ...job.steps.slice(n)].filter(Boolean)) undoOf(ctx).journal.mark(job, s, { failed: true });
      }
      if (!it.account && own().items().some((x) => x.id === w.id)) own().drop(w.id);
    }
    if (it && !it.account) added.shrink(ctx, 'calendar', 'own', gone.map((w) => ({ id: w.id })));
    if (it) it.wrote = it.wrote.filter((w) => !gone.includes(w));
  }
  const show = async () => { ctx.home?.open?.('calendar'); };
  return { find, open: target, write, has, takeOut, show };
};
