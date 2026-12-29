'use strict';
// Puts windows where they belong: on a monitor, on a part of one, side by side, and back
// again. By exact frames and nothing else, so no key is pressed, no mouse is moved, and
// Windows never offers other windows for the free half.
const { fit, relative } = require('../spaces/place');
const layout = require('./layout');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NEAR = 4;
const near = (a, b) => !!a && !!b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= NEAR);
const smaller = (a, b) => !!a && !!b && (a.w < b.w - NEAR || a.h < b.h - NEAR);
const told = (words) => Object.assign(new Error(words), { told: true }); // to be said as it stands

class Mover {
  /** @param front (id) => promise: gives a window the keyboard */
  constructor({ input, monitors, front }) {
    Object.assign(this, { input, monitors, front });
    this.last = null; // what the last move changed, for "put it back"
    this.holding = new Set();
  }

  /** Those that can be moved about, front to back. */
  windows() {
    return this.input.listWindows().filter((w) => w.title && !(w.exe === 'explorer' && /^(?:Program Manager)?$/.test(w.title)));
  }

  /** Where a window is: { state, x, y, w, h, monitor }. One at full size counts by what it covers and not by where it goes back to. */
  where(id, all = this.monitors.list()) {
    const at = this.input.placement(id);
    if (!at) return null;
    let seen = at;
    if (at.state === 'max') {
      const i = this.input.windowInfo(id);
      seen = { x: i.x, y: i.y, w: i.width, h: i.height };
    } else if (at.state === 'normal') seen = this.input.frame?.(id) || at; // one that Windows has docked goes back to something else
    return { ...at, ...(at.state === 'normal' && { x: seen.x, y: seen.y, w: seen.w, h: seen.h }), monitor: this.monitors.of(seen, all) };
  }

  /** Remembers how things are, before they are changed. */
  begin(ids) {
    const front = this.windows().find((w) => w.front)?.id;
    this.last = { at: Date.now(), front, was: ids.map((id) => ({ id, ...this.where(id) })).filter((w) => w.state) };
  }

  /** An optional fit for a freshly opened task. Keep the explicit move and
   * "put it back" history separate. The caller records a checked History step. */
  async fitTask(id, goal, still) {
    if (this.holding.size || !this.input.fitWindow?.(id, goal, still)) return false;
    // SetWindowPos can queue to another UI thread. Observe only.
    for (let n = 0; n <= 12; n++) {
      if (near(this.input.frame(id), goal)) return true;
      if (n < 12) await sleep(15);
    }
    return false;
  }

  /**
   * Where a window should go.
   * @param spot a part of the monitor, 'max', 'min', 'centre', or nothing: as it is now
   * @returns { state, x, y, w, h }
   */
  goal(now, to, spot) {
    const from = now.monitor;
    // One at full size may go back to a place on another monitor than the one it fills.
    const usual = now.state === 'max' && this.monitors.of(now).id !== from.id ? layout.centred(from.work, from.work) : { x: now.x, y: now.y, w: now.w, h: now.h };
    const moved = from.id === to.id ? usual : fit(relative(usual, from), from, to);
    if (spot === 'max') return { state: 'max', ...moved };
    if (spot === 'min') return { state: 'min', x: now.x, y: now.y, w: now.w, h: now.h };
    if (spot === 'centre') return { state: 'normal', ...layout.centred(now.state === 'max' ? { ...to.work } : moved, to.work) };
    if (spot) return { state: 'normal', ...layout.part(spot, to.work) };
    return { state: now.state === 'max' ? 'max' : 'normal', ...moved };
  }

  /** Puts one window there and sees to it that it got there. @returns { fixed: it only comes in one size } */
  async set(id, goal, name = 'that window') {
    const { input } = this, old = this.where(id);
    if (!old) throw told(`${cap(name)} is not there any more.`);
    if (goal.state === old.state && near(goal, old)) return { same: true };
    // Windows shows a window at full size on the monitor that its usual frame is on, so that goes over first.
    const ok = await input.putWindow(id, goal);
    if (!ok) throw told(`Windows won’t let me move ${name}. It most likely runs as administrator.`);
    if (goal.state !== 'normal') return {};
    const got = input.frame?.(id) || input.placement(id), to = this.monitors.of(goal);
    if (!got || near(got, goal)) return {};
    const back = layout.inside(got, to.work);
    // One that has not stirred at all has not heard yet, and will still go there. It must not be sent back.
    if (!near(back, got) && !near(got, old)) await input.putWindow(id, { state: 'normal', ...back });
    return { fixed: Math.abs(got.w - old.w) <= NEAR && Math.abs(got.h - old.h) <= NEAR && !near({ ...got, x: 0, y: 0 }, { ...goal, x: 0, y: 0 }), larger: smaller(goal, got) };
  }

  /**
   * Puts several windows at once.
   * @param list [{ id, name, to: a monitor, spot }]
   * @param keep the last thing before this belongs to it, for undo
   * @returns [{ name, fixed, larger }] of those that would not come out as asked
   */
  async put(list, { keep = false } = {}) {
    if (!keep) this.begin(list.map((l) => l.id));
    const all = this.monitors.list();
    const jobs = list.map((l) => {
      const now = this.where(l.id, all);
      if (!now) throw told(`${cap(l.name)} is not there any more.`);
      return { ...l, now, to: l.to || now.monitor };
    });
    const done = await Promise.all(jobs.map((j) => this.set(j.id, (j.goal = this.goal(j.now, j.to, j.spot)), j.name).then((r) => ({ ...r, name: j.name }), (error) => ({ error, name: j.name }))));
    const failed = done.find((d) => d.error);
    if (failed) throw failed.error;
    // Two that share a monitor, and one of them won't be that narrow.
    if (jobs.length === 2 && jobs[0].to.id === jobs[1].to.id && layout.OPPOSITE[jobs[0].spot] === jobs[1].spot && done.some((d) => d.larger)) {
      const tall = /top|bottom/.test(jobs[0].spot), got = jobs.map((j) => this.input.frame?.(j.id) || this.input.placement(j.id));
      const order = /^(?:left|top)/.test(jobs[0].spot) ? [0, 1] : [1, 0];
      const share = layout.yielding(order.map((i) => got[i]), jobs[0].to.work, tall);
      if (share) {
        await Promise.all(order.map((i, n) => this.input.putWindow(jobs[i].id, { state: 'normal', ...share[n] })));
        done.forEach((d) => (d.larger = false));
      }
    }
    // All of them on top of whatever else is open, and the first with the keyboard.
    const shown = jobs.filter((j) => j.spot !== 'min');
    for (const j of shown.slice(1).reverse()) this.input.raise(j.id);
    const front = this.windows().find((w) => w.front)?.id;
    if (shown.some((j) => j.id === front)) this.input.raise(front);
    else if (shown.length) await this.front(shown[0].id);
    return done.filter((d) => d.fixed || d.larger);
  }

  /**
   * Many at once, each to a frame or a state of its own. What cannot be moved stays, and the others go all the same.
   * @param jobs [{ id, name, goal: { state, x, y, w, h } }]  @returns { moved, stayed, odd: those that would not go that small }
   */
  async frames(jobs) {
    this.begin(jobs.map((j) => j.id));
    const done = await Promise.allSettled(jobs.map((j) => this.set(j.id, j.goal, j.name)));
    return { moved: done.filter((d) => d.status === 'fulfilled').length, stayed: done.filter((d) => d.status === 'rejected').length, odd: jobs.map((j, i) => ({ ...j, ...done[i].value })).filter((j) => j.larger || j.fixed) };
  }

  /** Makes a window larger or smaller, or changes its state. */
  async size(id, way, name, factor) {
    this.begin([id]);
    const now = this.where(id);
    if (!now) throw told(`${cap(name)} is not there any more.`);
    if (way === 'restore') {
      if (now.state !== 'normal') return this.set(id, { ...now, state: 'normal' }, name);
      return this.set(id, { state: 'normal', ...layout.centred({ ...now.monitor.work }, now.monitor.work) }, name);
    }
    const grow = /bigger|wider|taller/.test(way), { work } = now.monitor;
    if (now.state === 'max' && grow) return { full: true };
    const from = now.state === 'max' ? { x: work.x, y: work.y, w: work.w, h: work.h } : now;
    const want = layout.sized(from, work, way, factor ? (grow ? factor : 1 / factor) : undefined);
    if (grow && near(want, from)) return { full: true };
    if (!factor && way === 'bigger' && want.w > work.w * 0.95 && want.h > work.h * 0.95) return this.set(id, { ...now, state: 'max' }, name);
    const r = await this.set(id, { state: 'normal', ...want }, name);
    await this.front(id);
    return r;
  }

  /** Two windows take each other's place. */
  async swap(a, b, names) {
    this.begin([a, b]);
    const all = this.monitors.list(), [x, y] = [this.where(a, all), this.where(b, all)];
    if (!x || !y) throw told('One of them is not there any more.');
    const to = (at) => ({ state: at.state === 'min' ? 'normal' : at.state, x: at.x, y: at.y, w: at.w, h: at.h });
    await Promise.all([this.set(a, to(y), names[0]), this.set(b, to(x), names[1])]);
    this.input.raise(b);
    this.input.raise(a);
  }

  /** Everything on the one monitor goes to the other, and the other way round. */
  async exchange(one, two) {
    const all = this.monitors.list();
    const jobs = this.windows().filter((w) => !w.minimized).map((w) => ({ id: w.id, name: w.title, now: this.where(w.id, all) })).filter((j) => j.now && [one.id, two.id].includes(j.now.monitor.id));
    return this.many(jobs.map((j) => ({ ...j, to: j.now.monitor.id === one.id ? two : one })));
  }

  /** Every window that can be seen goes to one monitor. */
  async gather(to) {
    const all = this.monitors.list();
    return this.many(this.windows().filter((w) => !w.minimized).map((w) => ({ id: w.id, name: w.title, now: this.where(w.id, all), to })).filter((j) => j.now && j.now.monitor.id !== to.id));
  }

  /** What cannot be moved stays, and the others go all the same. @returns { moved, stayed } */
  async many(jobs) {
    this.begin(jobs.map((j) => j.id));
    const done = await Promise.allSettled(jobs.map((j) => this.set(j.id, this.goal(j.now, j.to), j.name)));
    return { moved: done.filter((d) => d.status === 'fulfilled').length, stayed: done.filter((d) => d.status === 'rejected').length };
  }

  /** Everything back to how it was before the last move. @returns how many windows, or 0 */
  async undo() {
    const { last } = this;
    this.last = null;
    const was = (last?.was || []).filter((w) => this.input.placement(w.id));
    if (!was.length) return 0;
    this.holding.clear();
    await Promise.all(was.map(({ id, state, x, y, w, h }) => this.input.putWindow(id, { state, x, y, w, h })));
    if (last.front && was.some((w) => w.id !== last.front)) this.input.raise(last.front);
    return was.length;
  }

  /**
   * A window that has just been opened: many programs put themselves where they were last time, a moment after
   * they are first seen. So its place is looked at for a while, until the user takes hold of it.
   */
  async hold(id, goal, { ms = 1200, signal } = {}) {
    const { input } = this, since = Date.now(), key = {};
    this.holding.add(key);
    let good = 0, tries = 0;
    while (Date.now() - since < ms && good < 4 && this.holding.has(key) && !signal?.aborted) {
      await sleep(70);
      const now = this.where(id);
      if (!now) break;
      const there = now.state === goal.state && (goal.state === 'max' ? now.monitor.id === this.monitors.of(goal).id : near(now, goal) || (tries > 1 && this.monitors.of(goal).id === now.monitor.id));
      if (there) good++;
      else if (tries++ < 4) (good = 0), await input.putWindow(id, goal);
      if (input.userIdleFor?.() < Date.now() - since) break;
    }
    this.holding.delete(key);
  }
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

module.exports = { Mover, told, cap, sleep };
