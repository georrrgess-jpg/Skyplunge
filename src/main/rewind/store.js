'use strict';
// What was on the screen, in words: one file for each day, encrypted by Windows for this user account.
// An entry is one page, document or program of a day: { id, kind: 'page' | 'file' | 'window', app, title, url, file, text, spans: [[from, to]] }.
// Only today is held in memory; the other days are read when something is looked for, and let go again.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { writeSync } = require('../safe-file');

const DAY = /^\d{4}-\d\d-\d\d$/;
const SAVE_MS = 60e3, HOLD_MS = 5 * 60e3;
const MOST = 1500; // entries of a day
const SPANS = 40, GAP_MS = 60e3; // shorter pauses are none

const dayOf = (at) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const startOf = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};
const nextDay = (at) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
};
const lasted = (e) => e.spans.reduce((ms, [a, b]) => ms + b - a, 0);
const lastSeen = (e) => e.spans.at(-1)?.[1] || 0;
const same = (a, b) => a.kind === b.kind && (a.url || b.url ? a.url === b.url : a.file || b.file ? a.file === b.file : a.app === b.app && a.title === b.title);

class Store {
  /** @param deps { dir, safe: Electron's safeStorage, days(): how long it is kept, now } */
  constructor({ dir, safe, days = () => 30, now = Date.now }) {
    Object.assign(this, { dir, safe, days, now, held: new Map(), changed: new Set() });
  }

  get able() {
    return this.safe.isEncryptionAvailable();
  }

  file(day) {
    return path.join(this.dir, `${day}.dat`);
  }

  /** The days that there is something of, newest first. */
  list() {
    let files = [];
    try {
      files = fs.readdirSync(this.dir);
    } catch {}
    const saved = files.filter((f) => f.endsWith('.dat')).map((f) => f.slice(0, -4)).filter((d) => DAY.test(d));
    return [...new Set([...saved, ...[...this.held].filter(([, l]) => l.length).map(([d]) => d)])].sort().reverse();
  }

  /** The entries of a day. */
  day(day) {
    let list = this.held.get(day);
    if (list) return list;
    list = [];
    try {
      const all = JSON.parse(this.safe.decryptString(fs.readFileSync(this.file(day))));
      if (Array.isArray(all)) list = all.filter((e) => e && typeof e.id === 'string' && Array.isArray(e.spans) && e.spans.length);
    } catch {} // not there, or of another Windows account
    this.held.set(day, list);
    if (day !== dayOf(this.now())) this.letGo();
    return list;
  }

  letGo() {
    clearTimeout(this.letting);
    this.letting = setTimeout(() => {
      const today = dayOf(this.now());
      for (const d of this.held.keys()) if (d !== today && !this.changed.has(d)) this.held.delete(d);
    }, HOLD_MS);
    this.letting.unref?.();
  }

  touch(day) {
    this.changed.add(day);
    if (this.saving) return;
    this.saving = setTimeout(() => this.save(), SAVE_MS);
    this.saving.unref?.();
  }

  save() {
    clearTimeout(this.saving);
    this.saving = null;
    for (const day of [...this.changed].sort().reverse()) {
      const list = this.held.get(day) || [];
      try {
        if (list.length) writeSync(this.file(day), this.safe.encryptString(JSON.stringify(list)));
        else fs.rmSync(this.file(day), { force: true });
        this.changed.delete(day);
        this.trouble = '';
      } catch (e) {
        this.trouble = e.code === 'ENOSPC' ? 'Your disk is full, so what I note now can’t be kept. Make some room, and I go on by myself.' : 'What I note now can’t be written to the disk just now. I keep trying.';
        console.error('Rewind could not be saved:', e.message);
      }
    }
    if (this.trouble && this.changed.size) (this.saving = setTimeout(() => this.save(), SAVE_MS)).unref?.();
  }

  /** Something was in front from one time to another. What goes past midnight belongs to both days. @returns the entry */
  add(what, from, to) {
    if (to < from) return null; // the clock was set back meanwhile
    if (to >= nextDay(from)) {
      this.add(what, from, nextDay(from) - 1);
      return this.add(what, nextDay(from), to);
    }
    const day = dayOf(from), list = this.day(day);
    let e = list.find((x) => same(x, what));
    if (!e) {
      if (list.length >= MOST) return null;
      list.push((e = { id: randomUUID().slice(0, 8), kind: what.kind, app: what.app, title: what.title, ...(what.url && { url: what.url }), ...(what.file && { file: what.file }), text: '', spans: [] }));
    }
    if (what.title) e.title = what.title;
    if (what.text) e.text = what.text;
    const last = e.spans.at(-1);
    if (last && from - last[1] < GAP_MS) last[1] = Math.max(last[1], to);
    else e.spans.push([from, to]);
    if (e.spans.length > SPANS) e.spans.splice(1, 1); // the first and the latest say the most
    this.touch(day);
    return e;
  }

  get(id) {
    for (const list of this.held.values()) {
      const e = list.find((x) => x.id === id); // it was shown a moment ago, so its day is still there
      if (e) return e;
    }
    for (const day of this.list()) {
      const e = this.day(day).find((x) => x.id === id);
      if (e) return e;
    }
    return null;
  }

  /** All that was there in a span of time, one day after the other, newest first. */
  *eachDay(from = 0, to = Infinity) {
    for (const day of this.list()) {
      if (startOf(day) > to || nextDay(startOf(day)) <= from) continue;
      yield this.day(day).filter((e) => e.spans.some(([a, b]) => a <= to && b >= from));
    }
  }
  within(from = 0, to = Infinity) {
    return [...this.eachDay(from, to)].flat();
  }

  /** Lets go of what fits, or of a span of time. @returns how many entries were touched */
  forget({ id = '', host = '', from = null, to = this.now() } = {}) {
    let n = 0;
    for (const day of this.list()) {
      if (from !== null && (startOf(day) > to || nextDay(startOf(day)) <= from)) continue;
      const list = this.day(day), left = [];
      for (const e of list) {
        if (from !== null) {
          const spans = e.spans.flatMap(([a, b]) => (b < from || a > to ? [[a, b]] : [a < from ? [a, from] : null, b > to ? [to, b] : null].filter(Boolean)));
          if (spans.length !== e.spans.length || spans.some(([a, b], i) => a !== e.spans[i][0] || b !== e.spans[i][1])) n++;
          if (spans.length) left.push({ ...e, spans });
        } else if ((id && e.id === id) || (host && hostOf(e.url) === host)) n++;
        else left.push(e);
      }
      this.held.set(day, left);
      this.changed.add(day);
    }
    this.save();
    return n;
  }

  /** All of it, also from the disk. */
  clear() {
    clearTimeout(this.saving);
    this.saving = null;
    for (const day of this.list()) fs.rmSync(this.file(day), { force: true });
    this.held.clear();
    this.changed.clear();
  }

  /** What is older than they want to keep goes. */
  prune() {
    const d = new Date(this.now()), oldest = dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - this.days() + 1).getTime());
    for (const day of this.list()) {
      if (day >= oldest) continue;
      this.held.delete(day);
      this.changed.delete(day);
      fs.rmSync(this.file(day), { force: true });
    }
  }

  close() {
    this.save();
    clearTimeout(this.saving);
    clearTimeout(this.letting);
  }
}

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

module.exports = { Store, dayOf, startOf, nextDay, lasted, lastSeen, hostOf };
