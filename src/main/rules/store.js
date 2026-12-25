'use strict';
// The rules, what each has done, and what was in their folders when Bob last looked: one file beside his settings.
const fs = require('fs');
const EventEmitter = require('events');
const { write, writeSync } = require('../safe-file');
const { sound } = require('./rule');

const MOST = 60, RUNS = 200, HANDS = 4000;

/** Events: 'changed' */
class Store extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, now, rules: [], runs: [], folders: {}, mails: {}, done: [] });
    let saved = null;
    try {
      saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') fs.copyFile(file, `${file}.broken`, () => {}); // nothing is written over that may still be mended
    }
    for (const r of Array.isArray(saved?.rules) ? saved.rules : []) {
      try {
        this.rules.push({ ...r, ...sound(r), on: r.on === true });
      } catch {} // one that nobody could run
    }
    if (Array.isArray(saved?.runs)) this.runs = saved.runs.filter((r) => r && typeof r === 'object').slice(-RUNS);
    // What was under way when he was closed did not come to an end.
    for (const r of this.runs) if (r.state === 'going') Object.assign(r, { state: 'failed', why: 'I was closed in the middle of it' });
    if (saved?.folders && typeof saved.folders === 'object') this.folders = saved.folders;
    if (saved?.mails && typeof saved.mails === 'object') this.mails = saved.mails;
    if (Array.isArray(saved?.done)) this.done = saved.done.slice(-HANDS);
  }

  get(id) {
    return this.rules.find((r) => r.id === id) || null;
  }
  /** "the invoice rule", "invoices" */
  named(text) {
    const t = String(text).toLowerCase().replace(/^(?:the|my) /, '').replace(/ (?:rule|automation|one)$/, '').trim(), bare = (s) => s.toLowerCase().replace(/s\b/g, '');
    if (!t) return null;
    const fits = [(r) => r.name.toLowerCase() === t, (r) => bare(r.name) === bare(t), (r) => bare(t).split(/\s+/).every((w) => bare(`${r.name} ${JSON.stringify([r.trigger, r.steps.map((s) => s.act)])}`).includes(w))];
    for (const f of fits) {
      const hits = this.rules.filter(f);
      if (hits.length) return hits.length === 1 ? hits[0] : hits.at(-1);
    }
    return null;
  }

  add(rule) {
    const same = this.rules.find((r) => r.name.toLowerCase() === rule.name.toLowerCase());
    if (!same && this.rules.length >= MOST) throw new Error('there are too many rules already; delete one first');
    const made = { id: same?.id || `r${this.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, on: false, first: false, made: this.now(), ...rule };
    same ? this.rules.splice(this.rules.indexOf(same), 1, made) : this.rules.push(made);
    this.changed();
    return made;
  }
  set(id, patch) {
    const r = this.get(id);
    if (!r) throw new Error('That rule is no longer there.');
    Object.assign(r, patch);
    this.changed();
    return r;
  }
  remove(id) {
    const at = this.rules.findIndex((r) => r.id === id);
    if (at < 0) return null;
    const [gone] = this.rules.splice(at, 1);
    this.changed();
    return gone;
  }

  begin(run) {
    const r = { id: `u${this.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: this.now(), state: 'going', back: [], ...run };
    this.runs.push(r);
    if (this.runs.length > RUNS) this.runs.splice(0, this.runs.length - RUNS);
    this.changed();
    return r;
  }
  /** A file that is through, whatever it is called from now on, so that no rule ever takes it up again. */
  mark(...ids) {
    this.done.push(...ids.filter((id) => id && !this.done.includes(id)));
    if (this.done.length > HANDS) this.done.splice(0, this.done.length - HANDS);
    this.save();
  }

  changed() {
    this.save();
    this.emit('changed');
  }
  text() {
    const { rules, runs, folders, mails, done } = this;
    return JSON.stringify({ rules, runs, folders, mails, done });
  }
  save() {
    this.timer ||= setTimeout(() => {
      this.timer = null;
      this.saving = (this.saving || Promise.resolve()).then(() => write(this.file, this.text())).catch((e) => console.error('Rules:', e.message));
    }, 250);
    this.timer.unref?.();
  }
  close() {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, this.text());
    } catch (e) {
      console.error('Rules:', e.message);
    }
  }
}

module.exports = { Store };
