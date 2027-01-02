'use strict';
// The user's tasks, in their own order, kept in a file that survives a crash.
//
// A task: { id, title, prompt, when, on, done, from, rang, last, made }
//   prompt  what Bob should do; '' for a plain to-do or a reminder
//   localOnly true when saved as a free shortcut, even if the app later disappears
//   when    a rule from ./when, or null
//   on      whether its rule counts; `done` is the moment it was finished, or 0
//   from    everything up to this moment has been dealt with, so nothing runs twice
//   rang    when a reminder went off that nobody has answered yet, or 0
//   skip    until this moment something that repeats stays quiet, for "not today", or 0
//   pauses  optional future [start, end] skips, so "not tomorrow" leaves today alone
//   again   one extra moment, for "remind me again in 10 minutes", or 0
//   foreign true when its words are not the user's own: Bob wrote them down, maybe from a page
//   by      'YYYY-MM-DD', a day to be shown and nothing more: such a task has no `when`, so that nothing rings
//   says    what is to be said instead of its title: the result of a job that they wanted to hear at this time
//   goal    the id of the goal whose step it stands for, see ../goals/chores.js
//   seen    for one that waits for something, what the last look found: { url, print, at } or { mails, at }, see ./news
//   last    { at, how: 'done' | 'failed' | 'asked' | 'unanswered' | 'stopped' | 'skipped' | 'missed' | 'limit', text, usd }
const EventEmitter = require('events');
const { refuseSecret } = require('../memory/secrets');
const fs = require('fs');
const path = require('path');
const { hurt } = require('../safe-file');
const { valid, nextAfter, repeats, isOver, sameSchedule, dayKey } = require('./when');
const { isAlarm } = require('./words');
const { isDay } = require('../connect/days');

const MOST = 300;
const KEEP_DONE_MS = 30 * 86400e3; // finished ones clear themselves away after a month
const HOWS = ['done', 'failed', 'asked', 'unanswered', 'stopped', 'skipped', 'missed', 'limit'];
const line = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const moment = (n) => (Number.isFinite(n) && n > 0 ? n : 0);

/** 'timer' | 'reminder' | 'job' | 'todo' */
const kindOf = (t) => (t.when?.type === 'timer' ? 'timer' : t.prompt ? 'job' : t.when ? 'reminder' : 'todo');

// A skipped day may have ended while Bob was closed. Keep the exception
// until the clock has accounted for that day, including on the first look.
function exception(t, from) {
  const skip = moment(t.skip) > from ? t.skip : 0;
  const ranges = Array.isArray(t.pauses) ? t.pauses.filter((r) => Array.isArray(r) && moment(r[0]) && moment(r[1]) > Math.max(from, skip) && r[0] <= r[1]) : [];
  const pauses = [];
  for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
    const last = pauses.at(-1);
    if (last && start <= last[1] + 1) last[1] = Math.max(last[1], end);
    else pauses.push([start, end]);
  }
  return { ...(skip ? { skip } : {}), ...(pauses.length ? { pauses } : {}) };
}

/** The clock and calendar must agree, including when the skip begins tomorrow. */
function scheduled(t, after) {
  let at = nextAfter(t.when, Math.max(after, t.skip || 0));
  for (const [start, end] of t.pauses || []) {
    if (at === null || at < start) break;
    if (at <= end) at = nextAfter(t.when, end);
  }
  return at;
}

const isPrint = (s) => typeof s === 'string' && /^[0-9a-f]{24}$/.test(s);
const looked = (s) => {
  if (!s || !moment(s.at)) return null;
  if (Array.isArray(s.mails)) return s.mails.length <= 50 && s.mails.every(isPrint) ? { mails: s.mails, at: s.at } : null;
  return (s.print === '' || isPrint(s.print)) && typeof s.url === 'string' && s.url.length < 2000 ? { url: s.url, print: s.print, at: s.at } : null;
};

/** The answer it waits for, see ../parts/awaiting.js */
const awaited = (a) => a && ['missing', 'comes'].includes(a.how) && line(a.who, 80)
  ? { how: a.how, who: line(a.who, 80), address: line(a.address, 200), since: moment(a.since), about: line(a.about, 120), todo: line(a.todo, 120) } : null;
const byOf = (day) => (typeof day === 'string' && isDay(day) ? day : '');
const goalOf = (id) => (typeof id === 'string' && /^[\w-]{1,40}$/.test(id) ? id : '');

/** A task as it may be, whatever the file or a caller says. Null when there is nothing to save. */
function sound(t, now) {
  const title = line(t?.title, 140);
  if (!title) return null;
  const when = t.when && valid(t.when) ? t.when : null;
  return {
    id: /^t[a-z0-9]{4,24}$/.test(t.id) ? t.id : `t${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`,
    title,
    ...(isAlarm(t) ? { alarm: true } : {}),
    prompt: String(t.prompt ?? '').trim().slice(0, 2000),
    ...(t.localOnly === true && t.prompt ? { localOnly: true } : {}),
    when,
    on: t.on !== false,
    done: moment(t.done),
    from: moment(t.from) || now,
    rang: moment(t.rang),
    again: moment(t.again),
    ...exception(t, moment(t.from) || now),
    last: t.last && HOWS.includes(t.last.how) ? { at: moment(t.last.at) || now, how: t.last.how, text: line(t.last.text, 400), usd: Math.max(0, Number(t.last.usd) || 0) } : null,
    fails: Math.max(0, Math.min(99, Number(t.fails) || 0)),
    made: moment(t.made) || now,
    ...(t.foreign ? { foreign: true } : {}),
    ...(looked(t.seen) ? { seen: looked(t.seen) } : {}),
    ...(awaited(t.awaits) ? { awaits: awaited(t.awaits) } : {}),
    ...(!when && byOf(t.by) ? { by: t.by } : {}),
    ...(goalOf(t.goal) ? { goal: t.goal } : {}),
    ...(line(t.says, 900) ? { says: line(t.says, 900) } : {}),
  };
}

/** Events: change() */
class TaskList extends EventEmitter {
  constructor(file, { now = Date.now, costs = () => true } = {}) {
    super();
    Object.assign(this, { file, now, costs });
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

  /** The next moment of a task, optionally after a calendar boundary, or null. */
  next(t, after = t.from) {
    if (!t.on || t.done) return null;
    const since = Math.max(t.from, after);
    const at = scheduled(t, since);
    return t.again > since && (at === null || t.again < at) ? t.again : at;
  }

  /** An open task that is the same as this one. Two timers may well be alike. */
  twin({ title, prompt = '', when = null, alarm = false, goal = '' }) {
    if (when?.type === 'timer') return null;
    const now = this.now(), name = line(title, 140).toLowerCase(), work = String(prompt ?? '').trim().slice(0, 2000);
    const wake = isAlarm({ title: name, prompt: work, alarm });
    return this.items.find((x) => !x.done && x.title.toLowerCase() === name && x.prompt === work && isAlarm(x) === wake && sameSchedule(x.when, when, now) &&
      (!goal || x.goal === goal)) || null; // what they wrote down themselves never becomes a step of a goal, and does not go with it
  }

  // --- changing -----------------------------------------------------------
  /** Only changing what the task does can lift the restriction it was saved with. */
  keepLocal(t) {
    if (t.prompt && !t.localOnly && !this.costs(t.prompt)) t.localOnly = true;
  }

  /** @returns the new task, or the one that was already there */
  add({ title, prompt = '', when = null, on = true, foreign = false, alarm = false, by = '', goal = '', says = '' }) {
    refuseSecret(title, `${prompt} ${says}`);
    const now = this.now();
    const t = sound({ title, prompt, when, on, foreign, alarm, by, goal, says, from: now, made: now }, now);
    if (!t) throw new Error('a task needs a title');
    if (when && !t.when) throw new Error('that time makes no sense');
    const twin = this.twin(t);
    if (twin?.goal && !t.goal) {
      delete twin.goal; // now they want it themselves, so it stays when the goal goes
      this.changed();
    }
    if (twin) return says && twin.says !== t.says && ((twin.says = t.says), this.changed()), twin;
    if (this.items.length >= MOST) throw new Error(`the list is full (${MOST} tasks)`);
    this.keepLocal(t);
    this.items.unshift(t);
    this.changed();
    return t;
  }

  edit(id, patch) {
    const t = this.get(id);
    if (!t || ('when' in patch && !valid(patch.when))) return null;
    refuseSecret(patch.title, patch.prompt);
    const now = this.now();
    if ('title' in patch) {
      t.title = line(patch.title, 140) || t.title; // what Bob does stays as it is; only the card gets another name
      delete t.foreign;
    }
    if ('prompt' in patch) {
      const prompt = String(patch.prompt).trim().slice(0, 2000);
      if (prompt !== t.prompt) delete t.localOnly;
      t.prompt = prompt;
      delete t.seen;
    }
    if ('prompt' in patch || 'when' in patch) this.keepLocal(t);
    if ('by' in patch) {
      if (byOf(patch.by) && !t.when) t.by = patch.by;
      else delete t.by;
    }
    if ('when' in patch) {
      delete t.skip;
      delete t.pauses;
      if (patch.when) delete t.by; // from now on it is an hour that counts
      // Changing the time of a disabled action is not permission to run it.
      let when = patch.when;
      if (!t.on && when?.type === 'timer' && when.ends) when = { ...when, ends: null, left: Math.max(1000, when.ends - now) };
      Object.assign(t, { when, from: now, done: 0, rang: 0, again: 0, fails: 0, last: t.last?.how === 'missed' ? null : t.last });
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
    delete t.pauses;
    Object.assign(t, sound({ ...was, ...patch }, this.now()), { id });
    this.changed();
    return t;
  }

  turn(id, on) {
    const t = this.get(id);
    if (!t) return null;
    const now = this.now();
    // "Turn on all my alarms" must not undo exceptions on ones already on.
    if (on && t.on && !t.done && this.next(t, now) !== null) return t;
    if (on) this.keepLocal(t);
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
    delete t.pauses;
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
    const now = this.now();
    for (const copy of copies) {
      const { id, title, prompt, when, on, done, rang, again, foreign, by } = copy;
      const t = this.get(id);
      if (!t) continue;
      delete t.skip;
      delete t.pauses;
      if (foreign) t.foreign = true;
      else delete t.foreign;
      if (copy.localOnly) t.localOnly = true;
      else delete t.localOnly;
      if (by && !when) t.by = by;
      else delete t.by;
      Object.assign(t, { title, prompt, when, on, done, from: now, rang: rang || 0, again: again > now ? again : 0, ...exception(copy, now) });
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

module.exports = { TaskList, kindOf, scheduled };
