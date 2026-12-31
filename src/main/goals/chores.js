'use strict';
// The user's own steps, where they look for such things: on the task list, once it is their turn within a week, and in the
// calendar when they have asked for that. Ticked there or on the page is the same tick. Nothing of it can ring: these tasks
// have a day and no hour, and the events have no alert. What was taken off the list stays off it, and the step stays.
//
//   chores(ctx, { store, changed, now, unsaid }) → { sync(goal), drop(goal), calendar(goal, stepIds) → how many, pull(), stop() }
//       changed(goalId): a tick on the list has changed the goal
//       sync(goal)       the list as the goal has it by now; also after its days were laid anew
//       drop(goal)       the goal itself, as the store may have let go of it already: open tasks and events ahead go, ticked ones stay,
//                        and so does a task that they have put on the list themselves as well
//       calendar(goal, stepIds)   without stepIds all of their open steps that have a day
//       pull()           ticks that were made on the list, taken over; it does so by itself while Bob runs
const { over, free } = require('./store');
const { settledBy } = require('./change');
const { fill } = require('./plan');
const { add, today, between } = require('./when');

const WEEK = 7, OPEN = 3;

module.exports = function chores(ctx, { store, changed = () => {}, now = Date.now, unsaid = () => false }) {
  const list = () => ctx.parts?.tasks?.inside?.list || null, days = () => ctx.parts?.calendar || null;
  const said = new Map(); // task -> the title that it was given here, so that a name of theirs is left alone
  const laid = new Map(); // event -> the day on which it was seen where the step has it, so that one that they have moved is left alone
  const took = new Set(); // tasks and events that went with their step, and come back with it when that is undone
  const had = new Map(); // goal -> the events of its steps, for those whose step is gone
  let busy = false, heard = null, looked = false;
  const quietly = (what, fn) => { try { return fn(); } catch (e) { return void console.error('Goals,', `${what}:`, e.message); } };
  const events = () => new Map((quietly('calendar', () => days()?.items?.()) || []).map((x) => [x.id, x]));
  const theirs = (s) => s.who === 'you' && !over(s);

  /** From the list to the goals. */
  function pull() {
    const tasks = list();
    listen(tasks);
    if (!tasks || busy || !store.goals) return;
    const first = !looked;
    looked = true;
    for (const g of store.goals) {
      if (!['on', 'paused', 'done'].includes(g.state)) continue;
      let news = false;
      for (const s of g.steps) {
        const t = s.task && s.who === 'you' ? tasks.get(s.task) : null;
        if (!t || s.state === 'skipped' || !!t.done === (s.state === 'done')) continue;
        // The page was ticked, and Bob ended before the list could follow: what the page has is the newer one.
        if (first && !t.done && s.at > (t.changed || t.at || 0) && t.goal) { busy = true; try { tasks.tick(t.id, true); } finally { busy = false; } continue; }
        store.mark(g.id, s.id, t.done ? { state: 'done', at: t.done, look: '', why: '', tries: 0, redo: false } : { state: 'open', look: '', why: '' });
        if (t.done) for (const id of settledBy(store.get(g.id), s.id).skip) store.mark(g.id, id, { state: 'skipped', at: t.done });
        news = true;
      }
      if (news) changed(g.id);
    }
  }
  const onList = () => { if (!busy) quietly('tasks', pull); };
  function listen(tasks) {
    if (!tasks || heard === tasks) return;
    heard?.off?.('change', onList);
    heard = tasks;
    tasks.on?.('change', onList);
  }

  function sync(goal) {
    const tasks = list();
    if (!tasks || busy || !goal) return goal;
    if (!looked) quietly('tasks', pull); // what was ticked before this goal was looked at for the first time counts
    goal = store.get(goal.id) || goal;
    if (goal.private) return goal; // the list is a file that anybody on this PC can read
    if (goal.state === 'draft') return early(goal, tasks);
    busy = true;
    try {
      const here = today(now()), items = events(), back = [];
      for (const s of goal.steps) {
        const t = s.task && tasks.get(s.task);
        if (!t && theirs(s) && took.delete(s.task)) store.mark(goal.id, s.id, { task: '' });
        if (t && (s.who !== 'you' || s.state === 'skipped')) { if (t.goal) took.add(t.id), tasks.remove(t.id); }
        else if (t && !!t.done !== (s.state === 'done')) tasks.tick(t.id, s.state === 'done');
        if (s.task && s.who !== 'you') store.mark(goal.id, s.id, { task: '' });
        if (t?.goal && theirs(s)) {
          const title = nameOf(s, goal), patch = {};
          if (!t.when && s.day && t.by !== s.day) patch.by = s.day;
          if (said.has(t.id) && said.get(t.id) !== title && t.title === said.get(t.id)) patch.title = title;
          if (Object.keys(patch).length) tasks.edit(t.id, patch);
          said.set(t.id, patch.title || said.get(t.id) || t.title);
        }
        const e = s.event && items.get(s.event);
        if (e) {
          if (e.day === s.day) laid.set(e.id, s.day);
          else if (theirs(s) && s.day && s.day >= here && laid.get(e.id) === e.day) move(goal, s, e);
          if (!theirs(s) && s.state !== 'done' && e.day >= here) unplan(e);
        } else if (theirs(s) && took.delete(s.event)) store.mark(goal.id, s.id, { event: '' }), back.push(s.id);
      }
      goal = store.get(goal.id) || goal;
      // Tasks of steps that are gone.
      const known = new Set(goal.steps.map((s) => s.task).filter(Boolean)), lost = tasks.items.filter((t) => t.goal === goal.id && !t.done && !known.has(t.id));
      if (lost.length) lost.forEach((t) => took.add(t.id)), tasks.remove(...lost.map((t) => t.id));
      for (const id of had.get(goal.id) || []) if (!goal.steps.some((s) => s.event === id) && items.get(id)?.day >= here) unplan(items.get(id));
      had.set(goal.id, goal.steps.map((s) => s.event).filter(Boolean));
      if (back.length) calendar(goal, back);
      goal = store.get(goal.id) || goal;
      if (goal.state === 'on' && !unsaid()) {
        const open = goal.steps.filter((s) => theirs(s) && s.task && tasks.get(s.task) && !tasks.get(s.task).done).length;
        const next = goal.steps.filter((s) => theirs(s) && !s.task && s.day && s.day <= add(here, WEEK) && free(goal, s)).sort((a, b) => between(b.day, a.day) || b.minutes - a.minutes).slice(0, Math.max(0, OPEN - open));
        for (const s of next) quietly('tasks', () => {
          const title = nameOf(s, goal), t = tasks.add({ title, by: s.day, goal: goal.id, foreign: true });
          if ((store.get(goal.id) || goal).steps.some((x) => x.task === t.id)) return; // two steps of one name need one line
          said.set(t.id, title);
          store.mark(goal.id, s.id, { task: t.id });
        });
      }
    } finally {
      busy = false;
      listen(tasks);
    }
    return store.get(goal.id) || goal;
  }
  /** The beginning was undone: what it had put on the list goes, and comes back with the next one. */
  function early(goal, tasks) {
    const mine = tasks.items.filter((t) => t.goal === goal.id && !t.done);
    if (!mine.length) return goal;
    busy = true;
    try {
      for (const t of mine) took.add(t.id);
      tasks.remove(...mine.map((t) => t.id));
      for (const s of goal.steps) if (mine.some((t) => t.id === s.task)) store.mark(goal.id, s.id, { task: '' });
    } finally {
      busy = false;
    }
    return store.get(goal.id) || goal;
  }
  const unplan = (e) => { took.add(e.id); quietly('calendar', () => days().drop(e.id)); };
  const nameOf = (s, goal) => fill(s.title, goal).slice(0, 140);

  function move(goal, s, e) {
    quietly('calendar', () => {
      const { id, at, rang, ...rest } = e, next = days().add({ ...rest, alert: null, day: s.day }).id || ''; // none when the same stands there already: that one is theirs
      days().drop(id);
      if (next) laid.set(next, s.day);
      store.mark(goal.id, s.id, { event: next });
    });
  }

  function calendar(goal, stepIds) {
    const cal = days();
    goal = store.get(goal?.id) || goal;
    if (!cal?.add || !goal) return 0;
    const items = events(), here = today(now()), want = goal.steps.filter((s) => (stepIds?.length ? stepIds.includes(s.id) : true) && theirs(s) && s.day >= here && !(s.event && items.has(s.event)));
    let n = 0;
    for (const s of want) {
      const { id } = cal.add({ title: `${nameOf(s, goal)} (${goal.title})`.slice(0, 180), day: s.day, time: '', notes: s.what && s.what !== s.title ? fill(s.what, goal).slice(0, 1000) : '', alert: null });
      if (!id) continue; // it stands there already
      laid.set(id, s.day);
      store.mark(goal.id, s.id, { event: id });
      n++;
    }
    had.set(goal.id, (store.get(goal.id) || goal).steps.map((s) => s.event).filter(Boolean));
    return n;
  }

  function drop(goal) {
    if (!goal) return;
    const tasks = list(), here = today(now()), items = events();
    busy = true;
    try {
      const gone = (tasks?.items || []).filter((t) => t.goal === goal.id && !t.done).map((t) => t.id);
      if (gone.length) quietly('tasks', () => tasks.remove(...gone));
      for (const s of goal.steps) if (s.event && items.get(s.event)?.day >= here) quietly('calendar', () => days().drop(s.event));
    } finally {
      busy = false;
    }
  }

  function stop() { heard?.off?.('change', onList); heard = null; }
  return { sync, drop, calendar, pull: () => quietly('tasks', pull), stop };
};
