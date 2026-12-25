'use strict';
// Says when a task is due. It goes by the clock on the wall and looks at it
// again and again, because a sleeping PC stops every timer and people set their
// clocks. Each moment counts once: it is ticked off before anything is started.
const EventEmitter = require('events');
const { nextAfter, dayKey } = require('./when');

const LOOK_MS = 20000; // how long a wake from sleep may go unnoticed
const LATE_MS = 90000; // later than this and the PC was off or asleep

/**
 * Events: due(task, at), missed([{ task, at }]), day() a new day has begun
 * The clock and the timers can be handed in, so that tests need not wait.
 */
class Clock extends EventEmitter {
  constructor(list, { now = Date.now, later = setTimeout, cancel = clearTimeout } = {}) {
    super();
    Object.assign(this, { list, now, later, cancel });
    list.on('change', () => this.running && this.plan());
  }

  /** @param boot true when Bob has just started: tasks for that moment are due */
  start({ boot = true } = {}) {
    this.running = true;
    this.today = new Date(this.now()).toDateString();
    this.look();
    if (boot) for (const t of this.list.open()) if (t.on && t.when?.type === 'start') this.emit('due', t, this.now());
  }

  stop() {
    this.running = false;
    this.cancel(this.timer);
  }

  /** The soonest moment of all, or null. */
  soonest() {
    let first = null;
    for (const t of this.list.items) {
      const at = this.list.next(t);
      if (at !== null && (first === null || at < first)) first = at;
    }
    return first;
  }

  plan() {
    this.cancel(this.timer);
    const next = this.soonest();
    if (next === null) return void (this.timer = null); // nothing to wait for costs nothing
    this.timer = this.later(() => this.look(), Math.max(5, Math.min(LOOK_MS, next - this.now())));
  }

  /** What has come due since the last look. Also to be called when the PC wakes up. */
  look() {
    if (!this.running) return;
    const now = this.now();
    const due = [], missed = [];
    for (const t of [...this.list.items]) {
      if (!t.on || t.done || !(t.when || t.again)) continue;
      // The clock was set back: what lies ahead of it now is to be done again, what it already did is not.
      if (t.from > now + LATE_MS) {
        const begun = t.when?.anchor && t.when.anchor <= dayKey(new Date(t.from)); // it must not wait for the day it was made
        this.list.mark(t.id, { from: now, ...(begun ? { when: { ...t.when, anchor: dayKey(new Date(now)) } } : {}) });
      }
      // Nobody misses one of many: "every 20 minutes" simply goes on.
      const since = Math.min(now, Math.max(t.skip || 0, t.when?.type === 'every' ? Math.max(t.from, now - LATE_MS) : t.from)); // "not today" is not missed either
      let at = null;
      // Only the latest of a pile counts.
      for (let next = nextAfter(t.when, since); next !== null && next <= now; next = nextAfter(t.when, next)) at = next;
      if (t.again && t.again <= now) at = Math.max(at, t.again);
      if (at === null) continue;
      (now - at <= LATE_MS ? due : missed).push([t, at]);
      this.list.mark(t.id, { from: now, again: t.again <= now ? 0 : t.again });
    }
    this.plan();
    for (const [t, at] of due) this.emit('due', t, at);
    if (missed.length) this.emit('missed', missed.map(([task, at]) => ({ task, at })));
    const today = new Date(now).toDateString();
    if (today !== this.today) this.emit('day', (this.today = today));
  }
}

module.exports = { Clock, LATE_MS };
