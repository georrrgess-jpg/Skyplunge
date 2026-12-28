'use strict';
// What is kept of Discover on this PC: what they have found out in each picture, where the handles were left, and the
// pictures that were made for them.
const { read, writeSync } = require('../safe-file');

const MOST = 40; // pictures that were made
const nums = (list, most) => [...new Set((Array.isArray(list) ? list : []).filter((n) => Number.isInteger(n) && n >= 0 && n < most))];

class Kept {
  constructor(file, { now = Date.now } = {}) {
    Object.assign(this, { file, now, seen: {}, made: [], bin: null, timer: null, trouble: '' });
    try {
      const got = read(file) || {};
      for (const [id, s] of Object.entries(got.seen || {}).slice(0, 200)) if (s && typeof s === 'object') this.seen[id] = { at: Number(s.at) || 0, tries: nums(s.tries, 12), noticed: nums(s.noticed, 12), taught: nums(s.taught, 12), v: s.v && typeof s.v === 'object' ? Object.fromEntries(Object.entries(s.v).filter(([, n]) => Number.isFinite(n)).slice(0, 12)) : {} };
      this.made = (Array.isArray(got.made) ? got.made : []).filter((x) => x && typeof x.id === 'string' && x.script).slice(0, MOST);
    } catch { /* there is nothing yet */ }
  }
  of(id) { return this.seen[id] || null; }
  touch(id, more = {}) {
    const s = (this.seen[id] ||= { at: 0, tries: [], noticed: [], taught: [], v: {} });
    Object.assign(s, more, { at: this.now() });
    this.later();
    return s;
  }
  found(id, what, i) {
    const s = this.touch(id);
    if (Number.isInteger(i) && i >= 0 && i < 12 && !s[what].includes(i)) s[what].push(i), this.later();
  }
  add(one) {
    this.made = [one, ...this.made.filter((x) => x.id !== one.id)].slice(0, MOST);
    this.save();
  }
  remove(id) {
    const i = this.made.findIndex((x) => x.id === id);
    if (i < 0) return false;
    this.bin = { one: this.made[i], i, seen: this.seen[id] };
    this.made.splice(i, 1);
    delete this.seen[id];
    this.save();
    return true;
  }
  undo() {
    if (!this.bin) return false;
    const { one, i, seen } = this.bin;
    this.bin = null;
    this.made.splice(i, 0, one);
    if (seen) this.seen[one.id] = seen;
    this.save();
    return true;
  }
  /** What they have found out so far is forgotten. */
  forget() { this.seen = {}; this.save(); }
  later() { this.timer ||= setTimeout(() => this.save(), 1500); this.timer.unref?.(); }
  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try { writeSync(this.file, JSON.stringify({ seen: this.seen, made: this.made })); this.trouble = ''; } catch (e) { this.trouble = e.message; console.error('Discover:', e.message); }
  }
  close() { if (this.timer) this.save(); }
}
module.exports = { Kept };
