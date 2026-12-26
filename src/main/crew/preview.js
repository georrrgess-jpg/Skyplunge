'use strict';
// Workshop owns a window only after a job starts on it or explicitly moves
// there. A timer, the user's pointer and focus changes never grant a target.
const { offLimits } = require('../text/selected');
const { isProtected, version } = require('../private-view');

const same = (a, b) => !!a && !!b && String(a.id) === String(b.id) && a.pid === b.pid &&
  a.exe === b.exe && a.title === b.title && !isProtected(a.id, a.since);

class Preview {
  constructor(ctx, forget) {
    this.ctx = ctx;
    this.forget = forget;
    this.targets = new WeakMap();
  }

  allowed(w) {
    return !!w?.id && !!w.exe && !!w.title && !isProtected(w.id) && !offLimits(w) &&
      !this.ctx.parts.sidekick?.isGame?.(w);
  }

  target(id) {
    if (!id) return null;
    const { input } = this.ctx, raw = input.raw;
    try {
      const since = version();
      const w = raw?.pidOf && raw.exeOfWindow && raw.titleOf
        ? { id, pid: raw.pidOf(id), exe: raw.exeOfWindow(id), title: raw.titleOf(id) }
        : input.listWindows().find((w) => String(w.id) === String(id));
      if (!this.allowed(w)) return null;
      const pid = w.pid || input.programOf?.(id)?.pid;
      if (!(pid > 0) || (raw?.pidOf && raw.pidOf(id) !== pid)) return null;
      return { id, pid, title: w.title, exe: w.exe, since };
    } catch {
      return null;
    }
  }

  bind(job, w) {
    if (!job) return;
    const previous = this.targets.get(job), target = this.target(w?.id);
    if (!target || target.exe !== w.exe || target.title !== w.title) this.targets.delete(job);
    else if (!same(previous, target)) this.targets.set(job, target);
    if (previous !== this.targets.get(job)) this.forget?.(job.id);
  }

  valid(job, target = this.targets.get(job)) {
    return !!target && this.targets.get(job) === target && same(target, this.target(target.id));
  }

  async picture(job, desk, width, current) {
    const target = this.targets.get(job);
    if (!desk || !this.valid(job, target) || !current()) return '';
    const src = await desk.picture(target.id, width);
    return current() && this.valid(job, target) ? src : '';
  }
}

module.exports = { Preview, same };
