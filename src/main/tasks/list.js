'use strict';
// The user's tasks, in their own order, kept in a file that survives a crash.
//
// A task: { id, title, prompt, when, on, done, from, rang, last, made }
//   prompt  what Bob should do; '' for a plain to-do or a reminder
//   when    a rule from ./when, or null
//   on      whether its rule counts; `done` is the moment it was finished, or 0
//   from    everything up to this moment has been dealt with, so nothing runs twice
//   rang    when a reminder went off that nobody has answered yet, or 0
//   skip    until this moment something that repeats stays quiet, for "not today", or 0
//   again   one extra moment, for "remind me again in 10 minutes", or 0
//   foreign true when its words are not the user's own: Bob wrote them down, maybe from a page
//   seen    for one that waits for something, what the last look found: { url, print, at } or { mails, at }, see ./news
//   last    { at, how: 'done' | 'failed' | 'asked' | 'unanswered' | 'stopped' | 'skipped' | 'missed' | 'limit', text, usd }
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { hurt } = require('../safe-file');
const { valid, nextAfter, repeats, isOver, whenText, dayKey } = require('./when');

const MOST = 300;
const KEEP_DONE_MS = 30 * 86400e3; // finished ones clear themselves away after a month
const HOWS = ['done', 'failed', 'asked', 'unanswered', 'stopped', 'skipped', 'missed', 'limit'];
const line = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const moment = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

/** 'timer' | 'reminder' | 'job' | 'todo' */
const kindOf = (t) => (t.when?.type === 'timer' ? 'timer' : t.prompt ? 'job' : t.when ? 'reminder' : 'todo');

const isPrint = (s) => typeof s === 'string' && /^[0-9a-f]{24}$/.test(s);
const looked = (s) => {
  if (!s || !moment(s.at)) return null;
  if (Array.isArray(s.mails)) return s.mails.length <= 50 && s.mails.every(isPrint) ? { mails: s.mails, at: s.at } : null;
  return (s.print === '' || isPrint(s.print)) && typeof s.url === 'string' && s.url.length < 2000 ? { url: s.url, print: s.print, at: s.at } : null;
};

/** A task as it may be, whatever the file or a caller says. Null when there is nothing to save. */
function sound(t, now) {
  const title = line(t?.title, 140);
  if (!title) return null;
  const when = t.when && valid(t.when) ? t.when : null;
  return {
    id: /^t[a-z0-9]{4,24}$/.test(t.id) ? t.id : `t${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    title,
    prompt: String(t.prompt ?? '').trim().slice(0, 2000),
    when,
    on: t.on !== false,
    done: moment(t.done),
    from: moment(t.from) || now,
    rang: moment(t.rang),
    again: moment(t.again),
    ...(moment(t.skip) > now ? { skip: moment(t.skip) } : {}),
    last: t.last && HOWS.includes(t.last.how) ? { at: moment(t.last.at) || now, how: t.last.how, text: line(t.last.text, 400), usd: Math.max(0, Number(t.last.usd) || 0) } : null,
    fails: Math.max(0, Math.min(99, Number(t.fails) || 0)),
    made: moment(t.made) || now,
    ...(t.foreign ? { foreign: true } : {}),
    ...(looked(t.seen) ? { seen: looked(t.seen) } : {}),
  };
}

/** Events: change() */
class TaskList extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, now });
    this.items = [];
    this.spent = { day: '', usd: 0 }; // what ran by itself has cost today
    this.panel = {}; // where the panel was left: { display, x, y, pinned }
    this.bin = []; // what was deleted lately, for undo
    this.load();
  }

  // --- the file -----------------------------------------------------------
  load() {
    const read = (file) => {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!Array.isArray(data?.items)) throw new Error('not a list of tasks');
      return data;
    };
    let data = null;
    try {
      data = read(this.file);
    } catch (e) {
      if (e.code !== 'ENOENT') {
        console.error('The task list could not be read, so the copy is used:', e.message);
        try {
          fs.renameSync(this.file, `${this.file}.broken`); // kept, in case someone wants to look
        } catch {}
      }
      try {
        data = read(`${this.file}.bak`);
      } catch {}
      if (e.code !== 'ENOENT') hurt(this.file, data ? 'copy' : '');
    }
    const now = this.now();
    const seen = new Set();
    for (const raw of data?.items || []) {
      const t = sound(raw, now);
      if (!t || seen.has(t.id) || (t.done && t.done < now - KEEP_DONE_MS)) continue;
      seen.add(t.id);
      this.items.push(t);
      if (this.items.length >= MOST) break;
    }
    if (data?.panel && typeof data.panel === 'object') this.panel = data.panel;
    if (typeof data?.spent?.day === 'string' && data.spent.usd > 0) this.spent = { day: data.spent.day, usd: Number(data.spent.usd) };
  }

  text() {
    return JSON.stringify({ version: 1, panel: this.panel, spent: this.spent, items: this.items }, null, 1);
  }

  /** Writes beside the old file and swaps the two, so there is a whole list at every moment. */
  save() {
    this.stale = true;
    this.writing ||= (async () => {
      while (this.stale && !this.closed) {
        this.stale = false;
        const text = this.text();
        try {
          await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
          const f = await fs.promises.open(`${this.file}.tmp`, 'w', 0o600);
          try {
            await f.writeFile(text);
            await f.sync();
          } finally {
            await f.close();
          }
          if (this.closed) break; // the last word was written by flush()
          await fs.promises.copyFile(this.file, `${this.file}.bak`).catch(() => {});
          // flush() can run during the backup or any retry delay. Check again
          // and commit the completed file in the same turn. A queued rename
          // could otherwise put an older list back after the final save.
          for (let i = 0; ; i++) {
            if (this.closed) break;
            try {
              fs.renameSync(`${this.file}.tmp`, this.file);
              break;
            } catch (e) {
              if (i >= 5) throw e;
              await new Promise((r) => setTimeout(r, 40 * (i + 1)));
            }
          }
        } catch (e) {
          console.error('Could not save the tasks:', e.message);
        }
      }
      this.writing = null;
    })();
    return this.writing;
  }

  /** Bob is closing: write what is left right now. */
  flush() {
    if (!this.writing && !this.stale) return;
    try {
      const tmp = `${this.file}.last`;
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(tmp, this.text(), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
      this.closed = true;
      this.stale = false;
    } catch (e) {
      console.error('Could not save the tasks:', e.message);
    }
  }

  changed() {
    this.save();
    this.emit('change');
  }

  keepPanel(patch) {
    Object.assign(this.panel, patch);
    this.save();
  }

  /** Kept in the file, so that starting Bob again does not open the purse again. */
  spend(usd) {
    this.spent = { day: dayKey(new Date(this.now())), usd: this.spentToday() + usd };
    this.save();
  }

  spentToday() {
    return this.spent.day === dayKey(new Date(this.now())) ? this.spent.usd : 0;
  }

  // --- reading ------------------------------------------------------------
  get(id) {
    return this.items.find((t) => t.id === id) || null;
  }

  /** Those that still matter. */
  open() {
    return this.items.filter((t) => !t.done);
  }

  count() {
    return this.items.filter((t) => t.on && !t.done).length;
  }

  /** The next moment of a task, or null. */
  next(t) {
    if (!t.on || t.done) return null;
    const at = nextAfter(t.when, Math.max(t.from, t.skip || 0));
    return t.again && (at === null || t.again < at) ? t.again : at;
  }

  /** An open task that is the same as this one. Two timers may well be alike. */
  twin({ title, when = null }) {
    const now = this.now(), same = whenText(when, { now });
    return when?.type === 'timer' ? null : this.items.find((x) => !x.done && x.title.toLowerCase() === title.toLowerCase() && whenText(x.when, { now }) === same) || null;
  }

  // --- changing -----------------------------------------------------------
  /** @returns the new task, or the one that was already there */
  add({ title, prompt = '', when = null, on = true, foreign = false }) {
    const now = this.now();
    if (this.items.length >= MOST) throw new Error(`the list is full (${MOST} tasks)`);
    const t = sound({ title, prompt, when, on, foreign, from: now, made: now }, now);
    if (!t) throw new Error('a task needs a title');
    if (when && !t.when) throw new Error('that time makes no sense');
    const twin = this.twin(t);
    if (twin) return twin;
    this.items.unshift(t);
    this.changed();
    return t;
  }

  edit(id, patch) {
    const t = this.get(id);
    if (!t) return null;
    const now = this.now();
    if ('title' in patch) {
      t.title = line(patch.title, 140) || t.title; // what Bob does stays as it is; only the card gets another name
      delete t.foreign;
    }
    if ('prompt' in patch) (t.prompt = String(patch.prompt).trim().slice(0, 2000)), delete t.seen;
    if ('when' in patch) {
      if (!valid(patch.when)) return null;
      delete t.skip;
      Object.assign(t, { when: patch.when, from: now, on: true, done: 0, rang: 0, again: 0, fails: 0, last: t.last?.how === 'missed' ? null : t.last });
    }
    this.changed();
    return t;
  }

  /** Notes something about a task that is no choice of the user, such as how a run went. */
  mark(id, patch) {
    const t = this.get(id);
    if (!t) return null;
    const was = { ...t };
    delete t.skip; // it is put back while it still counts
    Object.assign(t, sound({ ...was, ...patch }, this.now()), { id });
    this.changed();
    return t;
  }

  turn(id, on) {
    const t = this.get(id);
    if (!t) return null;
    const now = this.now();
    if (t.when?.type === 'timer') {
      // Off is a pause: it goes on from where it stood.
      if (!on && t.when.ends) t.when = { ...t.when, ends: null, left: Math.max(1000, t.when.ends - now) };
      else if (on && !t.when.ends) t.when = { ...t.when, ends: now + t.when.left, left: null };
    } else if (on && isOver(t.when, now)) delete (t.when = { ...t.when }).until; // its days are over, and it is to go on
    else if (on && t.when && t.when.type !== 'back' && !repeats(t.when) && !nextAfter(t.when, now)) {
      // Its moment has passed, so it means the next time the clock says that.
      const at = new Date(t.when.type === 'at' ? t.when.at : now);
      const times = t.when.times || [at.getHours() * 60 + at.getMinutes()];
      const day = dayKey(new Date(now));
      const today = { type: 'once', day, times };
      const d = new Date(now);
      t.when = nextAfter(today, now) ? today : { ...today, day: dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) };
    }
    delete t.skip;
    Object.assign(t, { on: !!on, from: now, rang: 0, again: 0, fails: 0, done: on ? 0 : t.done });
    this.changed();
    return t;
  }

  /** Ticks a task off, or takes the tick away. */
  tick(id, done = true) {
    const t = this.get(id);
    if (!t) return null;
    const now = this.now();
    // Something that repeats is never finished, only done for now.
    if (repeats(t.when) && !isOver(t.when, now)) Object.assign(t, { rang: 0, again: 0, from: now });
    else Object.assign(t, { done: done ? now : 0, rang: 0, again: 0, from: now });
    this.changed();
    return t;
  }

  remove(...ids) {
    const gone = this.items.map((t, at) => ({ t, at })).filter(({ t }) => ids.includes(t.id));
    if (!gone.length) return [];
    this.bin.push(Object.assign(gone, { when: this.now() }));
    if (this.bin.length > 20) this.bin.shift();
    this.items = this.items.filter((t) => !ids.includes(t.id));
    this.changed();
    return gone.map((g) => g.t);
  }

  /** Gone for good, such as a timer that has rung. */
  forget(id) {
    this.items = this.items.filter((t) => t.id !== id);
    this.changed();
  }

  /**
   * Brings back a deleted task, or everything that went last, where it was.
   * @param together everything that went with it as well
   * @returns the tasks
   */
  undo(id = null, together = false) {
    const gone = id ? this.bin.find((b) => b.some((g) => g.t.id === id)) : this.bin.at(-1);
    const back = (gone || []).filter((g) => !id || together || g.t.id === id);
    if (!back.length) return [];
    // What was due meanwhile is not due any more.
    for (const { t, at } of back) this.items.splice(Math.min(at, this.items.length), 0, { ...t, from: this.now() });
    const left = gone.filter((g) => !back.includes(g));
    this.bin = this.bin.flatMap((b) => (b !== gone ? [b] : left.length ? [Object.assign(left, { when: gone.when })] : []));
    this.changed();
    return back.map((g) => this.get(g.t.id));
  }

  /** Puts tasks back to how they were, in all that the user decides. */
  restore(copies) {
    for (const { id, title, prompt, when, on, done } of copies) {
      const t = this.get(id);
      if (t) Object.assign(t, { title, prompt, when, on, done, from: this.now(), rang: 0, again: 0 });
    }
    this.changed();
  }

  /** What was due and still waits for them: it rang and nobody answered, it was missed, or it did not work out. The oldest first. */
  overdue() {
    const since = (t) => t.rang || (t.last && ['missed', 'unanswered', 'failed', 'limit'].includes(t.last.how) ? t.last.at : 0);
    return this.open().filter((t) => t.on && since(t)).map((t) => ({ t, at: since(t) })).sort((a, b) => a.at - b.at);
  }

  clearDone() {
    return this.remove(...this.items.filter((t) => t.done).map((t) => t.id));
  }

  /** @param before the id it should stand in front of, or null for the end */
  move(id, before) {
    const t = this.get(id);
    if (!t || id === before) return;
    const rest = this.items.filter((x) => x !== t);
    const at = before ? rest.findIndex((x) => x.id === before) : -1;
    rest.splice(at < 0 ? rest.length : at, 0, t);
    this.items = rest;
    this.changed();
  }
}

module.exports = { TaskList, kindOf };
