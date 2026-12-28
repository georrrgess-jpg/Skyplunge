'use strict';
// Which kinds and places of the ring are used, as numbers and nothing else: no words, no names of files, no window. They
// stay on this PC, stand beside each place in Settings, and go with one press.
const { KINDS } = require('./kinds');
const { CHOICE } = require('./places');
const { read, write, forget } = require('../safe-file');

const DAY = 864e5;
const LEARNED_DAYS = 21, LEARNED_USES = 40; // after so long, and so many times, the words are known by heart

class Counts {
  constructor(file, { now = Date.now } = {}) {
    Object.assign(this, { file, now });
    const was = read(file) || {}, num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    this.kept = { since: num(was.since), offered: num(was.offered), open: {}, done: {} };
    for (const k of KINDS) {
      if (num(was.open?.[k])) this.kept.open[k] = num(was.open[k]);
      const done = Object.fromEntries(CHOICE[k].filter((id) => num(was.done?.[k]?.[id])).map((id) => [id, num(was.done[k][id])]));
      if (Object.keys(done).length) this.kept.done[k] = done;
    }
  }

  save() {
    return write(this.file, JSON.stringify(this.kept)).catch((e) => console.error('The ring’s counts:', e.message));
  }

  /** @param id what was chosen, or '' when the ring was closed again without */
  used(kind, id = '') {
    if (!KINDS.includes(kind)) return;
    const { kept } = this;
    kept.since ||= this.now();
    kept.open[kind] = (kept.open[kind] || 0) + 1;
    if (id && CHOICE[kind].includes(id)) (kept.done[kind] ||= {})[id] = (kept.done[kind][id] || 0) + 1;
    return this.save();
  }

  times(kind, id) {
    return this.kept.done[kind]?.[id] || 0;
  }

  get total() {
    return Object.values(this.kept.open).reduce((n, v) => n + v, 0);
  }

  /** Whether the words may go: asked once, after the first weeks. */
  get known() {
    const { kept, now } = this;
    return !kept.offered && kept.since > 0 && now() - kept.since >= LEARNED_DAYS * DAY && Object.values(kept.done).flatMap(Object.values).reduce((n, v) => n + v, 0) >= LEARNED_USES;
  }

  offered() {
    this.kept.offered = this.now();
    return this.save();
  }

  /**
   * What would make a ring better, for whoever looks at Settings: a place that was never used in all that time, beside a step
   * that has no place. Only told there; nothing moves by itself.
   */
  idle(kind, set) {
    return (this.kept.open[kind] || 0) >= 25 ? set.filter((id) => id !== 'ask' && !this.times(kind, id)) : [];
  }

  async clear() {
    const { offered } = this.kept;
    this.kept = { since: 0, offered, open: {}, done: {} };
    await this.save();
    forget(this.file); // nor in the copy beside it
  }
}

module.exports = { Counts, LEARNED_DAYS, LEARNED_USES };
