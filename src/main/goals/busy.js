'use strict';
// What a goal has to know of their calendars: when they are busy, on which day the thing is that a goal is for, and whether it
// has moved. All of it is found on this PC. No title of an event ever leaves this file, neither to a plan nor to a page.
//
//   busy(ctx, { from, to }) → Promise<{ rows: [{ start, end }], partial, hours }>    at most 120 days; ms or 'YYYY-MM-DD'
//       partial: not all of it could be seen, which is said and never taken for free time.  hours: { start, end } of their day
//   occasion(ctx, names, { from, to }) → Promise<null | { day, last, event }>        "Lisbon" in March; two different ones: null
//       event: an id that means nothing to anybody else, for `due.event`
//   moved(ctx, goal) → Promise<null | { day }>                                       the event of `due.event` lies on another day now
const { createHash } = require('node:crypto');
const { intervals } = require('../calendar/planner');
const { dayKey, dayOf, isDay } = require('../connect/days');
const { add, today } = require('./when');

const MOST = 120, WAIT_MS = 3000, HOURS = { start: 9, end: 17 };
const DAY = 864e5;
const ms = (v) => (typeof v === 'string' && isDay(v) ? dayOf(v).getTime() : Number(v));
const opaque = (kind, id) => `${kind}:${createHash('sha1').update(String(id)).digest('base64url').slice(0, 20)}`;

/** Events that Bob has put there for a goal: they do not make a day full for the next look. */
function own(ctx) {
  try {
    return new Set((ctx.parts?.goals?.inside?.store?.goals || []).flatMap((g) => g.steps.map((s) => s.event)).filter(Boolean));
  } catch { return new Set(); }
}

/** All that is on, with its titles: for this file only. */
async function seen(ctx, { from, to }, wait = WAIT_MS) {
  const start = ms(from), end = Math.min(ms(to), start + MOST * DAY), { calendar, connections } = ctx.parts || {}, out = [];
  let partial = false;
  if (!(end > start)) return { events: out, partial };
  try {
    const items = calendar?.items?.() || [], by = new Map(items.map((x) => [x.id, x])), mine = own(ctx);
    for (const r of intervals(items, { from: start, to: end })) {
      const x = by.get(r.id);
      // A birthday that stands there every year takes nobody's day.
      out.push({ start: r.start, end: r.end, title: x.title, id: opaque('b', r.id), busy: !mine.has(r.id) && (!!x.time || x.repeat !== 'yearly') });
    }
  } catch { partial = true; }
  if (connections?.has?.('calendar') && connections.calendars) {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('late')), wait); });
    try {
      const got = await Promise.race([connections.calendars.list(start, end, { interactive: false }), late]);
      if (got.failed?.length) partial = true;
      for (const e of got.events || []) if (!e.declined && e.end > start && e.start < end) out.push({ start: +e.start, end: +e.end, title: String(e.title || ''), id: opaque('c', `${e.uid || e.ref?.id || `${e.title} ${e.start}`}`), busy: e.busy !== false });
    } catch {
      partial = true;
    } finally {
      clearTimeout(timer);
    }
  }
  return { events: out.sort((a, b) => a.start - b.start || a.end - b.end), partial };
}

async function busy(ctx, range, { wait } = {}) {
  const { events, partial } = await seen(ctx, range, wait), hours = ctx.parts?.calendar?.hours?.();
  return { rows: events.filter((e) => e.busy && e.end > e.start).map(({ start, end }) => ({ start, end })), partial, hours: hours && hours.end > hours.start ? hours : HOURS };
}

const plain = (s) => ` ${String(s ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
// Words that say what kind of thing it is and not which: they count only when there is no better one.
const LOOSE = /^(?:trip|travel|holidays?|vacation|journey|project|party|event|plan|move|moving|visit|meeting|dinner|lunch|day|weekend|big|new|the|my|our)$/;
/** Those whose title has the most of the names in it, as whole words. */
function matching(events, names) {
  const all = [...new Set(names.map((n) => plain(n).trim()).filter((n) => n.length > 2))], sharp = all.filter((n) => !LOOSE.test(n)), look = sharp.length ? sharp : all;
  const hits = events.map((e) => ({ e, n: look.filter((w) => plain(e.title).includes(` ${w} `)).length })).filter((x) => x.n), top = Math.max(0, ...hits.map((x) => x.n));
  return hits.filter((x) => x.n === top).map((x) => x.e);
}

async function occasion(ctx, names, range, { wait } = {}) {
  const { events } = await seen(ctx, range, wait), hits = matching(events, names || []);
  if (!hits.length) return null;
  // The flight on the day and the hotel over five days are one trip. The same words three weeks later are another one.
  const groups = [];
  for (const e of hits) {
    const last = groups.at(-1);
    if (last && e.start < last.end + DAY) { last.end = Math.max(last.end, e.end); last.list.push(e); } else groups.push({ start: e.start, end: e.end, list: [e] });
  }
  if (groups.length !== 1) return null;
  const [g] = groups, [first] = g.list;
  return { day: dayKey(new Date(g.start)), last: dayKey(new Date(Math.max(g.start, g.end - 1))), event: first.id };
}

async function moved(ctx, goal, { now = Date.now(), wait } = {}) {
  const { due } = goal || {};
  if (!due?.event || !due.day) return null;
  // Around the day that is known, as it may have gone either way, and never before today.
  const here = today(now), from = add(due.day, -MOST / 2) > here ? add(due.day, -MOST / 2) : here;
  const { events, partial } = await seen(ctx, { from, to: add(from, MOST) }, wait), days = [...new Set(events.filter((e) => e.id === due.event).map((e) => dayKey(new Date(e.start))))];
  if (partial || !days.length || days.includes(due.day)) return null;
  return { day: days[0] };
}

module.exports = { busy, occasion, moved, matching };
