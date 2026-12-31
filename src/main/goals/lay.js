'use strict';
// Lays the steps of a goal out over the days: backwards from the due day, so that it is known by when each has to be done, and
// then forwards. What others wait for goes to the first day on which there is room; what nothing hangs on is spread over the time
// that there is, and packing is for the last days: nobody packs in February for a trip in July. Pure: the busy times are given, and the same
// input gives the same days.
//
//   lay(goal, { rows, partial, hours, load, now }) → { days, last, tight, late, cut, fits, partial }
//       rows: [{ start, end }] busy times; hours: { start: 9, end: 17 }; load: { '2027-02-20': minutes } the user's steps of other goals
//       days: { s1: '2027-02-23' } of every step that is not over; last: { s1: day | null } by when it must be done
//       tight: it has to be just then, or it stands where there is hardly room; late: it cannot be done in time, or their day for it is over
//       cut: the fewest steps that are only nice to have (`extra`) whose loss would heal it, never the hotel or the passport; fits: whether all can be done in time
//   place(goal, lie) → { goal, lay }     the same goal with these days, none of them after the due day while that is still to come
//   lasts(goal) → { s1: day | null }     only the way backwards: without a calendar, null without a due day. A decision whose
//                                        last day is today is the one that has to be taken now (its `day` is only when it would be good)
//   strain(goal, now) → { late: Set, tight: Set }   of a goal that has its days, for the page
//   loadOf(goals, but) → { day: minutes }           the user's open steps of the goals that go on, for `load`
//
// A day that still holds is kept, so that a change moves only what it has to. A step of the user's whose day has gone by is late
// only when time presses: then it keeps its day for two days, to be seen, while what follows moves. With weeks to go it moves on.
const { openings } = require('../calendar/planner');
const { number, keyed, today: dayAt } = require('./when');
const { over } = require('./store');

const A_DAY = 60; // minutes of theirs, over all goals
const MOST = 2; // steps of theirs on one day
const GRACE = 2; // days that a missed step is left standing
const PRESSING = 7; // days before its last one from which on a missed step is late
const LONG = 14, SPREAD = 0.6; // from so many days on the steps are spread, over so much of the time, so that room is left at the end
const FEW = 3, WINDOW = 2; // what has to be done so many days before at the latest belongs to the end, and not weeks ahead
const THINK = 3; // days that they have for a decision, where there is time
const AHEAD = 120; // days that are looked at when there is no due day
const FREE = 21 * 60, EVENING = [9 * 60, FREE]; // a day off is longer than one of work
const MINUTE = 60e3;

const localDay = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
const weekend = (n) => { const d = (n + 4) % 7; return d === 0 || d === 6; }; // 1 January 1970 was a Thursday
const bobs = (a, b) => a.who === 'bob' && b.who === 'bob';

/** By when each open step has to be done, as numbers of days. */
function backwards(goal, open) {
  const due = goal.due ? number(goal.due.day) : Infinity, after = new Map(open.map((s) => [s.id, []])), last = new Map();
  for (const s of open) for (const n of s.needs) after.get(n)?.push(s);
  const of = (s) => {
    if (last.has(s.id)) return last.get(s.id);
    let day = due - (s.latest || 0);
    for (const f of after.get(s.id)) day = Math.min(day, Math.min(of(f), f.fixed && f.day ? number(f.day) : Infinity) - (bobs(s, f) ? 0 : 1));
    last.set(s.id, day);
    return day;
  };
  open.forEach(of);
  return last;
}
const named = (n) => (Number.isFinite(n) ? keyed(n) : null);
function lasts(goal) {
  const open = goal.steps.filter((s) => !over(s)), last = backwards(goal, open);
  return Object.fromEntries(open.map((s) => [s.id, named(last.get(s.id))]));
}

/** How long the longest opening of a day is, looked up once for each. */
function gaps({ rows = [], hours, now }) {
  const prefs = hours && hours.end > hours.start ? hours : { start: 9, end: 17 }, by = new Map(), seen = new Map();
  for (const r of [...rows].filter((r) => r.end > r.start && r.end > now).sort((a, b) => a.start - b.start)) {
    for (let d = Math.max(localDay(r.start), localDay(now)), to = Math.min(d + 400, localDay(r.end - 1)); d <= to; d++) by.has(d) ? by.get(d).push(r) : by.set(d, [r]);
  }
  return (d) => {
    if (!seen.has(d)) {
      const free = weekend(d), window = free ? { from: EVENING[0], to: EVENING[1] } : undefined, { gaps: list } = openings(by.get(d) || [], keyed(d), prefs, now, 1, window);
      seen.set(d, { most: list.reduce((n, g) => Math.max(n, (g.end - g.start) / MINUTE), 0), whole: free ? EVENING[1] - EVENING[0] : (prefs.end - prefs.start) * 60, free });
    }
    return seen.get(d);
  };
}

/** One way through. When comfort has cost somebody else's last day, a second one takes the first day that there is. */
function through(steps, goal, deps) {
  const got = pass(steps, goal, deps);
  if (got.fits) return got;
  const quick = pass(steps, goal, deps, true);
  return quick.fits ? quick : got;
}
function pass(steps, goal, { gap, load, today }, hurry = false) {
  const open = steps.filter((s) => !over(s)), last = backwards({ ...goal, steps }, open), due = goal.due ? number(goal.due.day) : null;
  const by = new Map(open.map((s) => [s.id, s])), at = new Map(), tight = new Set(), late = new Set(), used = new Map(), waiting = new Map(open.map((s) => [s.id, s]));
  let fits = true;
  const usedOn = (d) => used.get(d) || { n: 0, minutes: 0 }, take = (d, s, sign = 1) => { const u = usedOn(d); used.set(d, { n: u.n + sign, minutes: u.minutes + sign * s.minutes }); };
  const was = (s) => (s.day ? number(s.day) : null), theirs = (s) => s.who === 'you';
  // What has its day already keeps the place, before anything new is put anywhere.
  const kept = new Set(open.filter((s) => theirs(s) && was(s) !== null && was(s) >= today));
  for (const s of kept) take(was(s), s);

  const room = (d, s, level) => {
    const { most, whole, free } = gap(d), u = usedOn(d), others = load[keyed(d)] || 0, minutes = u.minutes + others;
    if (u.n >= MOST) return false;
    if (level === 3) return true;
    // What is longer than a day of work goes to a day off, and only without one is it spread by the user.
    if (most < (free || level === 2 ? Math.min(s.minutes, whole) : s.minutes)) return false;
    if (level === 2) return true;
    if (minutes && minutes + s.minutes > A_DAY) return false;
    return level === 1 || (!u.n && !others && !free);
  };
  const look = (s, from, to, level) => { for (let d = from; d <= to; d++) if (room(d, s, level)) return d; return null; };
  const weekendFor = (s, from, to) => { for (let d = from; d <= to; d++) if (gap(d).free && !usedOn(d).n && room(d, s, 1)) return d; return null; };

  function theirDay(s, from, end) {
    // The event has moved away: nobody shops for a party three weeks ahead because it once was tomorrow.
    const day = was(s), early = s.latest !== null && s.latest <= FEW && Number.isFinite(end) && day < good(s, from, end) - WINDOW;
    if (kept.has(s)) {
      take(day, s, -1);
      // A calendar that has filled up moves it, but not an evening on which today's opening is over.
      if (s.fixed || (day >= from && day <= end && !hurry && !early && (day === today || room(day, s, 2)))) return day;
    } else if (day !== null && (s.fixed || (end - today < PRESSING && (day >= today - GRACE || end < today)))) return day; // missed, and to be seen
    const hard = Number.isFinite(end) ? end : from + AHEAD;
    // The last day before the event is left free, unless the step belongs there or there is no other.
    const soft = due !== null && s.latest === null && (s.earliest === null || s.earliest > 1) && due - 2 >= from ? Math.min(hard, due - 2) : hard;
    const start = good(s, from, hard);
    if (!hurry) for (const [on, to] of start > from ? [[start, soft], [start, hard], [from, soft], [from, hard]] : [[from, soft], [from, hard]]) {
      const found = look(s, on, to, 0) ?? weekendFor(s, on, to) ?? look(s, on, to, 1);
      if (found !== null) return found;
    }
    for (const level of [2, 3]) {
      const found = look(s, from, hard, level);
      if (found !== null) { if (!room(found, s, 1)) tight.add(s.id); return found; }
    }
    return look(s, Math.max(from, hard + 1), Math.max(from, hard + 1) + AHEAD, 3) ?? from;
  }

  const lastOf = (s) => last.get(s.id);
  const awaited = new Set(open.flatMap((s) => s.needs)), calm = open.filter((s) => theirs(s) && !awaited.has(s.id) && !s.needs.some((n) => by.has(n)) && !(s.latest !== null && s.latest <= FEW)).sort((a, b) => lastOf(a) - lastOf(b));
  /** From when on it is good to do it; before that only when there is no other day. */
  function good(s, from, end) {
    if (!Number.isFinite(end) || awaited.has(s.id) || s.earliest !== null) return from;
    if (s.latest !== null && s.latest <= FEW) return Math.max(from, end - WINDOW);
    const n = calm.indexOf(s);
    return n < 0 || end - from <= LONG ? from : from + Math.floor((end - from) * SPREAD * n / calm.length);
  }
  while (waiting.size) {
    let s = null;
    for (const x of waiting.values()) if (!x.needs.some((n) => waiting.has(n)) && (!s || lastOf(x) < lastOf(s))) s = x;
    s ||= waiting.values().next().value; // a circle, which nobody lets through
    waiting.delete(s.id);
    const end = lastOf(s);
    let from = Math.max(today, due !== null && s.earliest !== null ? due - s.earliest : -Infinity);
    for (const n of s.needs) if (at.has(n)) from = Math.max(from, Math.max(today, at.get(n)) + (bobs(by.get(n), s) ? 0 : 1));
    let day;
    if (theirs(s)) day = theirDay(s, from, end);
    else if (s.fixed && was(s) !== null) day = was(s);
    else if (was(s) !== null && was(s) >= from && was(s) <= end) day = was(s);
    else day = s.who === 'decide' ? from + Math.max(0, Math.min(THINK, Math.floor(((Number.isFinite(end) ? end : from + 4 * THINK) - from) / 4))) : from;
    at.set(s.id, day);
    if (theirs(s) && day >= today) take(day, s);
    if (day > end || end < today) { late.add(s.id); fits = false; }
    else if (theirs(s) && day < today && (s.fixed || end - today < PRESSING)) late.add(s.id);
    if (day < from && day >= today) tight.add(s.id); // put before what it builds on
    if (theirs(s) && day === end && day - today <= 1) tight.add(s.id);
  }
  for (const x of late) tight.delete(x);
  return { at, last, tight, late, fits };
}

function lay(goal, { rows = [], partial = false, hours, load = {}, now }) {
  const deps = { gap: gaps({ rows, hours, now }), load: load || {}, today: number(dayAt(now)) }, got = through(goal.steps, goal, deps);
  const inOrder = (set) => goal.steps.filter((s) => set.has(s.id)).map((s) => s.id);
  return { days: Object.fromEntries([...got.at].map(([id, d]) => [id, keyed(d)])), last: Object.fromEntries([...got.last].map(([id, d]) => [id, named(d)])),
    tight: inOrder(got.tight), late: inOrder(got.late), cut: got.fits ? [] : spare(goal, got, deps), fits: got.fits, partial: !!partial };
}

/** The fewest leaves without which the rest is in time: one, else two, as a third is no small change any more. */
function spare(goal, { late }, deps) {
  const needed = new Set(goal.steps.filter((s) => !over(s)).flatMap((s) => s.needs)), leaves = goal.steps.filter((s) => s.extra && !over(s) && !needed.has(s.id) && s.state !== 'going');
  // What is late itself first, then what takes most of their time.
  leaves.sort((a, b) => late.has(b.id) - late.has(a.id) || (b.who === 'you') - (a.who === 'you') || b.minutes - a.minutes);
  const heals = (ids) => through(goal.steps.filter((s) => !ids.includes(s.id)), goal, deps).fits;
  for (const s of leaves) if (heals([s.id])) return [s.id];
  for (const [n, a] of leaves.slice(0, 8).entries()) for (const b of leaves.slice(n + 1, 8)) if (heals([a.id, b.id])) return [a.id, b.id];
  return [];
}

function place(goal, lie) {
  const got = lay(goal, lie), due = goal.due && goal.due.day >= dayAt(lie.now) ? goal.due.day : '';
  // However little fits: nobody checks his passport on the day after he has left.
  const day = (s) => { const d = got.days[s.id]; return d && due && d > due && !s.fixed ? due : d; };
  return { goal: { ...goal, steps: goal.steps.map((s) => (day(s) && day(s) !== s.day ? { ...s, day: day(s) } : s)) }, lay: got };
}

function strain(goal, now) {
  const today = number(dayAt(now)), open = goal.steps.filter((s) => !over(s)), last = backwards(goal, open), late = new Set(), tight = new Set();
  for (const s of open) {
    const day = s.day ? number(s.day) : null, end = last.get(s.id);
    if (end < today || (day !== null && (day > end || (s.who === 'you' && day < today && (s.fixed || end - today < PRESSING))))) late.add(s.id);
    else if (s.who === 'you' && day === end && day - today <= 1) tight.add(s.id);
  }
  return { late, tight };
}

function loadOf(goals, but = '') {
  const load = {};
  for (const g of goals) if (g.state === 'on' && g.id !== but) for (const s of g.steps) if (s.who === 'you' && s.day && !over(s)) load[s.day] = (load[s.day] || 0) + s.minutes;
  return load;
}

module.exports = { lay, place, lasts, strain, loadOf };
