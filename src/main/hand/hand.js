'use strict';
// What is on hand: the last few things that he made, changed, showed or read out, so that "it", "the eggs" and "the
// one about the car" can be found again. Whoever makes something reports it with note(). Timers, reminders, lists and
// the like stand somewhere anyway and are asked for with `live`, however long ago they were set. Only in memory, a few
// things for ten minutes; nothing of it is written to a file.
const { fits, telling } = require('./words');

const FRESH_MS = 10 * 60e3, MOST = 10;
// What people call each sort. A name is not more fitting because it says "timer" as well.
const CALLED = {
  timer: 'timer countdown clock', alarm: 'alarm wake up', reminder: 'reminder remind task', todo: 'task to-do todo item', job: 'task job', list: 'list checklist', note: 'note sticky', counter: 'counter count score scoreboard tally', habits: 'habit habits tracker',
  countdown: 'countdown', event: 'event appointment meeting', file: 'file document paper', window: 'window program app', search: 'search results', result: 'result answer', mail: 'mail email message', fact: 'fact', picture: 'picture screenshot image photo', progress: 'progress bar', stopwatch: 'stopwatch',
};
const bare = (name, kind) => String(name).replace(new RegExp(`\\s+(?:${(CALLED[kind] || kind).split(' ').join('|')})$`, 'i'), '');

class Hand {
  /** @param live () => entries of what stands somewhere  @param now for tests */
  constructor({ now = Date.now, live = () => [] } = {}) {
    Object.assign(this, { now, live, noted: [], times: new Map() });
  }

  /**
   * He made, changed, showed or read out something.
   * @param e { kind, name, items: [names], id, at, before: the value it had, can: { remove, rename, change, more, open, undo … } functions, each => what he says or null }
   */
  note({ kind, name, items = [], id = '', at = this.now(), before = null, can = {}, ...more } = {}) {
    if (!kind || !name) return null;
    const same = (e) => e.kind === kind && (id ? e.id === id : e.name.toLowerCase() === String(name).toLowerCase());
    const e = { kind, name: String(name).slice(0, 200), items: items.map(String).slice(0, 60), id, at, before, can, ...more };
    this.noted = [...this.noted.filter((x) => !same(x)), e].slice(-MOST);
    return e;
  }
  /** What stands somewhere anyway has just been touched. */
  seen(ids, at = this.now()) {
    for (const id of [].concat(ids)) this.times.delete(id), this.times.set(id, at);
    while (this.times.size > 40) this.times.delete(this.times.keys().next().value);
  }
  forget(id) {
    this.noted = this.noted.filter((e) => e.id !== id);
  }

  /** Everything there is, the newest first. `at` is 0 for what has not come up lately. */
  all(kinds) {
    const there = this.held ? (this.held.all ||= this.gather()) : this.gather();
    return there.filter((e) => !kinds || [].concat(kinds).includes(e.kind));
  }
  /** While one sentence is looked at, nothing changes: what there is is then asked for once, not for each thing that it could mean. */
  still(look) {
    if (this.held) return look();
    this.held = {};
    try { return look(); } finally { this.held = null; }
  }
  gather() {
    const now = this.now(), standing = this.live().map((e) => ({ items: [], can: {}, before: null, ...e, live: true, at: Math.max(e.at || 0, this.times.get(e.id) || 0) })), ids = new Set(standing.map((e) => e.id));
    // Who made it says what can be done with it, who told of it what can be asked: one thing all the same.
    for (const e of standing) Object.assign(e, { can: { ...this.noted.find((x) => x.id && x.id === e.id && x.kind === e.kind)?.can, ...e.can } });
    return [...this.noted.filter((e) => now - e.at < FRESH_MS && !(e.id && ids.has(e.id))), ...standing]
      .sort((a, b) => b.at - a.at);
  }
  /** The newest of these kinds, at most ten minutes old. */
  latest(kinds) {
    const [e] = this.all(kinds);
    return e && this.now() - e.at < FRESH_MS ? e : null;
  }
  /** What fits these words, best first: [{ entry, item, sure }]. "The timer" fits every timer, though less than its name. */
  find(words, { kinds } = {}) {
    const out = [], said = telling(words);
    if (!said.length) return out;
    for (const entry of this.all(kinds)) {
      const called = CALLED[entry.kind] || entry.kind, name = [bare(entry.name, entry.kind), entry.words].filter(Boolean).join(' ');
      const sort = said.every((w) => telling(called).includes(w)), own = !sort && fits(words, name, called); // one that is called just "Alarm" is no better an alarm than "Wake up"
      if (own) out.push({ entry, item: '', sure: 0.6 + 0.4 * own });
      else if (sort) out.push({ entry, item: '', sure: 0.5 });
      for (const item of entry.items) {
        const by = fits(words, item);
        if (by) out.push({ entry, item, sure: 0.5 + 0.45 * by });
      }
    }
    return out.sort((a, b) => b.sure - a.sure || b.entry.at - a.entry.at);
  }
  /** A few short lines for a model that is asked about "it". */
  lines(max = 4) {
    const now = this.now();
    return this.all().filter((e) => now - e.at < FRESH_MS).slice(0, max).map((e) => {
      const q = (s, n) => `"${String(s).replace(/\s+/g, ' ').replace(/"/g, "'").slice(0, n)}"`, state = e.state?.() || '';
      return `${e.kind} ${q(e.name, 60)}${state ? ` (${state})` : ''}${e.items.length ? `: ${e.items.slice(0, 8).map((i) => q(i, 40)).join(', ')}${e.items.length > 8 ? ` and ${e.items.length - 8} more` : ''}` : ''}`;
    });
  }
}

module.exports = { Hand, FRESH_MS, bare };
