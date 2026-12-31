'use strict';
// What Bob keeps of the large things that he carries through: goals with their facts, steps and results. Encrypted by Windows
// in one file, by way of record() in daily/common.js; what may not be written down stays in memory until Bob is closed.
//
//   new Goals({ db, unsaid, now, changed })
//       db: record(ctx, 'goals'), or a function that gives it (then nothing is read before the first use), or null
//       unsaid(): off-record.js, whether nothing may be written now; changed(id): told after every change, null after load()
//   .load()                       once, by itself. Mends what is broken; a step that was `going` is open again and its `hold` is spent
//   .list()  .get(id)             the last changed first; the goals themselves, frozen: put() or mark() changes them
//   .add(goal, { id })            a new one, with id, dates, and a title that nobody else has. Throws an Error that may be read out.
//                                 id: the one that it had while it was planned, so that a page that is open on it stays so
//   .put(goal, { note, undo })    the whole goal in a new state; the one before goes on the undo pile. note: a line for its log.
//                                 undo: false for what Bob does by himself: a result that has come in, the days laid anew
//   .mark(id, stepId, patch, { spent, note })   how a step goes. No undo, written at once. The goal, or null when there is none any more
//   .back(id)  .can(id)           the state before the last put, or a goal that was just dropped; whether there is one
//   .drop(id)                     gone from the file and its copies; true when it was there. Throws when the file would not let go of it
//   choosable(goal, step): a decision with options that still hold;  holds(goal, step): nothing before it is looked for anew
//   .kept                         false while the last change is only in memory; .trouble: 'unreadable' when the file could not be opened
//
// A goal goes to `done` by itself when all of its steps are over, and back to `on` when one is open again.
//
// Undo keeps what was done meanwhile: money stays spent, and a step that the undone change had nothing to do with keeps how far
// it is. A step that runs, and did not run in the state that comes back, is `open` there; change.js halts() says which jobs to stop.
//
// In a private session a change by the user (`undo` true) must never reach the file, not even later: the goal lives on in memory
// as `private`, and the file keeps it as it was. What a job brings meanwhile is written when the session is over.
const { randomBytes } = require('node:crypto');
const { bare } = require('../aides/private');
const { isDay } = require('./when');

const OPEN = 8, ALL = 40, STEPS = 24, FACTS = 24, LETTERS = 6000, ROWS = 40, SOURCES = 8, UNDO = 10, LOG = 30, FILES = 12;
const STATES = ['draft', 'on', 'paused', 'done'], KINDS = ['trip', 'project', 'event', 'move', 'learn', 'other'], WHO = ['bob', 'you', 'decide'];
const STEP = ['open', 'going', 'done', 'part', 'failed', 'stale', 'held', 'skipped'], TYPES = ['text', 'day', 'money', 'number'], FROM = ['said', 'calendar', 'guess'];

// --- a goal as it may be ---------------------------------------------------------------------------------------------------------
// The number of a passport or another paper, which no plan needs and nobody should find in a file.
const PAPER = /\b((?:passports?|visa|identity cards?|id cards?|ids?|driving licen[cs]e|licen[cs]e|insurance|policy|social security|tax|account|membership|booking)(?: card)?(?: (?:number|no\.?|nr\.?|code|id))?(?: is|:| =|,)? {1,3})((?=[A-Z\d-]{0,20}\d)(?=(?:[-A-Z]*\d){4})[A-Z\d][A-Z\d-]{5,19})\b/gi;
const secret = (s) => bare(s).replace(PAPER, '$1[number left out]');
/** Words of the user or of a page: one line, so long at most, and without keys, passwords and the numbers of cards and papers. */
const line = (s, most = 200) => (typeof s === 'string' || typeof s === 'number' ? secret(String(s).replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, most)) : '');
const long = (s, most = LETTERS) => (typeof s === 'string' ? secret(s.replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').trim().slice(0, most)) : '');
const one = (list, v, other) => (list.includes(v) ? v : other);
const count = (v, most, other = 0) => (Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : other);
const cents = (v) => Math.round(count(v, 1000) * 1e6) / 1e6;
const list = (v) => (Array.isArray(v) ? v : []);
const words = (v, most, letters) => [...new Set(list(v).map((x) => line(x, letters)).filter(Boolean))].slice(0, most);
const id = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : '');
const day = (v) => (typeof v === 'string' && isDay(v) ? v : '');
const before = (v) => (Number.isInteger(v) && v >= 0 && v <= 730 ? v : null); // days before the due day
const KEY = /^[a-z][a-z0-9_]{0,30}$/;

function sourceOf(s) {
  const url = typeof s?.url === 'string' && /^https?:\/\/\S+$/i.test(s.url) ? s.url.slice(0, 1000) : '';
  return url ? { title: line(s.title, 160) || url, url } : null;
}
/** A result. Paths are left as they are: nothing but this PC sees them, and one letter less is another file. */
function result(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rows = list(raw.table?.rows).slice(0, ROWS).map((r) => (Array.isArray(r) ? { cells: r } : r)).filter((r) => Array.isArray(r?.cells))
    .map((r) => ({ cells: r.cells.slice(0, 12).map((c) => line(c, 300)), ...(sourceOf({ url: r.href }) && { href: r.href.slice(0, 1000) }) }));
  const out = { line: line(raw.line, 300), text: long(raw.text), table: rows.length ? { head: list(raw.table.head).slice(0, 12).map((c) => line(c, 80)), rows } : null,
    files: [...new Set(list(raw.files).filter((f) => typeof f === 'string' && f && f.length < 1000 && !/[\0\r\n]/.test(f)))].slice(0, FILES),
    sources: list(raw.sources).map(sourceOf).filter(Boolean).slice(0, SOURCES), project: id(raw.project), checked: raw.checked === true, print: id(raw.print) };
  return out.line || out.text || out.table || out.files.length ? out : null;
}
function checkOf(raw) {
  return raw && typeof raw === 'object' ? { say: line(raw.say, 240), count: Math.round(count(raw.count, 40)), fields: words(raw.fields, 8, 40), max: KEY.test(raw.max || '') ? raw.max : '' } : null;
}
/** One step, whatever a file or the model says; null when there is nothing to do in it. */
function step(raw, name = '') {
  if (!raw || typeof raw !== 'object') return null;
  const title = line(raw.title, 120), who = one(WHO, raw.who, 'you');
  if (!title) return null;
  const options = who === 'decide' ? list(raw.options).map((o) => ({ label: line(typeof o === 'string' ? o : o?.label, 100), why: line(o?.why, 200) })).filter((o) => o.label).slice(0, 4) : [];
  const latest = before(raw.latest), earliest = before(raw.earliest);
  return { id: id(raw.id) || name, title, who, make: who === 'bob' ? (typeof raw.make === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(raw.make) ? raw.make : 'text') : '',
    what: long(raw.what, 1200), check: who === 'bob' ? checkOf(raw.check) || { say: title, count: 0, fields: [], max: '' } : null,
    uses: [...new Set(list(raw.uses).filter((k) => KEY.test(k)))].slice(0, FACTS), needs: [...new Set(list(raw.needs).filter(id))].slice(0, STEPS), minutes: Math.round(count(raw.minutes, 1440, 15)),
    latest, ...(raw.extra === true && { extra: true }), earliest: earliest !== null && latest !== null && earliest < latest ? null : earliest, // it would have no day at all
    day: day(raw.day), fixed: raw.fixed === true && !!day(raw.day), state: one(STEP, raw.state, 'open'), redo: raw.redo === true, tries: Math.round(count(raw.tries, 99)), why: line(raw.why, 240), hold: cents(raw.hold), usd: cents(raw.usd),
    at: count(raw.at, 1e14), look: line(raw.look, 120), out: result(raw.out), old: result(raw.old), base: id(raw.base),
    options, pick: options.length ? Math.min(options.length - 1, Math.round(count(raw.pick, 3))) : 0, answer: who === 'decide' ? line(raw.answer, 200) : '', assumed: who === 'decide' && raw.assumed === true, task: id(raw.task), event: id(raw.event) };
}
/** Takes out needs that nobody meets, and of a circle the one that closes it. Works on steps that are the caller's own. */
function straighten(steps) {
  const by = new Map(steps.map((s) => [s.id, s])), done = new Set(), above = new Set();
  const walk = (s) => {
    above.add(s.id);
    s.needs = s.needs.filter((n) => {
      if (!by.has(n) || above.has(n)) return false;
      if (!done.has(n)) walk(by.get(n));
      return true;
    });
    above.delete(s.id);
    done.add(s.id);
  };
  for (const s of steps) if (!done.has(s.id)) walk(s);
  return steps;
}
function fact(raw) {
  if (!raw || !KEY.test(raw.key || '') || raw.key === 'due') return null; // the due day has a place of its own
  const label = line(raw.label, 60) || raw.key.replace(/_/g, ' '), head = `${label}: `, value = line(`${head}${raw.value ?? ''}`, 360); // “Passport number” says what the letters beside it are
  return { key: raw.key, label, value: value.startsWith(head) ? value.slice(head.length) : line(raw.value, 300), type: one(TYPES, raw.type, 'text'), from: one(FROM, raw.from, 'guess') };
}
const only = (all, key) => { const seen = new Set(); return all.filter((x) => x && !seen.has(x[key]) && seen.add(x[key])); };

function sound(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const wish = long(raw.wish, 1000), title = line(raw.title, 60) || line(wish, 60);
  if (!title) return null;
  const taken = new Set(list(raw.steps).map((s) => s?.id)), free = () => { let n = 1; while (taken.has(`s${n}`)) n++; taken.add(`s${n}`); return `s${n}`; };
  const steps = straighten(only(list(raw.steps).filter((s) => line(s?.title)).map((s) => step(s, id(s?.id) ? '' : free())), 'id').slice(0, STEPS)), due = day(raw.due?.day);
  const lastDay = day(raw.due?.last);
  return { id: id(raw.id), title, names: words(list(raw.names).map((n) => String(n ?? '').toLowerCase()), 6, 40), kind: one(KINDS, raw.kind, 'other'), wish, done: line(raw.done, 300), state: one(STATES, raw.state, 'draft'),
    due: due ? { day: due, ...(lastDay > due && { last: lastDay }), sure: raw.due.sure === true, from: one(FROM, raw.due.from, 'guess'), is: line(raw.due.is, 40), event: typeof raw.due.event === 'string' ? raw.due.event.slice(0, 300) : '' } : null,
    facts: only(list(raw.facts).map(fact), 'key').slice(0, FACTS), steps, limit: cents(raw.limit), guess: cents(raw.guess), spent: cents(raw.spent), private: raw.private === true,
    at: count(raw.at, 1e14), changed: count(raw.changed, 1e14), begun: count(raw.begun, 1e14), log: list(raw.log).map((l) => ({ at: count(l?.at, 1e14), text: line(l?.text, 200) })).filter((l) => l.text).slice(-LOG) };
}

// --- questions to a goal ------------------------------------------------------------------------------------------------------------
const stepOf = (goal, which) => goal?.steps.find((s) => s.id === which) || null;
const factOf = (goal, key) => goal?.facts.find((f) => f.key === key) || null;
const over = (s) => !!s && (s.state === 'done' || s.state === 'skipped');
/** Whether all that a step builds on is there. */
const free = (goal, s) => s.needs.every((n) => { const need = stepOf(goal, n); return !need || over(need); });

/** Whether what a choice was made from still holds: while that is looked for anew, the old options are none to recommend. */
const holds = (goal, s) => s.needs.every((n) => { const need = stepOf(goal, n); return !need || ((over(need) || !need.out) && holds(goal, need)); });
const choosable = (goal, s) => s.who === 'decide' && !over(s) && s.options.length > 0 && holds(goal, s);

/** Bob's steps that could begin now, the one with the least room first, then the one that most others wait for. */
function ready(goal, today) {
  if (!goal) return [];
  const { lasts } = require('./lay'), { between } = require('./when'), last = lasts(goal), behind = new Map(goal.steps.map((s) => [s.id, new Set()]));
  const spread = (s, who) => { for (const n of s.needs) { const all = behind.get(n); if (all && !all.has(who)) { all.add(who); spread(stepOf(goal, n), who); } } };
  for (const s of goal.steps) if (!over(s)) spread(s, s.id);
  const can = goal.steps.filter((s) => s.who === 'bob' && (s.state === 'open' || (s.state === 'stale' && s.redo)) && free(goal, s) && !(goal.due && s.earliest !== null && between(today, goal.due.day) > s.earliest));
  const room = (s) => (last[s.id] ? between(today, last[s.id]) : 1e6);
  return can.map((s, n) => ({ s, n })).sort((a, b) => room(a.s) - room(b.s) || behind.get(b.s.id).size - behind.get(a.s.id).size || a.n - b.n).map((x) => x.s);
}

/** How far it is, by effort: an afternoon of theirs counts more than a phone call. What was skipped is no part of it. */
function progress(goal) {
  const all = (goal?.steps || []).filter((s) => s.state !== 'skipped'), weight = (s) => Math.min(8, Math.max(1, s.minutes / 15));
  const done = all.filter((s) => s.state === 'done'), sum = (l) => l.reduce((n, s) => n + weight(s), 0);
  return { done: done.length, all: all.length, part: all.length ? sum(done) / sum(all) : 0 };
}

// --- the store -------------------------------------------------------------------------------------------------------------------------
function frozen(x) {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); Object.values(x).forEach(frozen); }
  return x;
}
/** What of a step a change can have had to do with: its order, what it goes by, how far it was and what it builds on; not the day. */
function mark(goal, s) {
  if (!s) return '';
  const { day: _day, fixed: _fixed, task: _task, event: _event, ...rest } = s;
  return JSON.stringify([rest, s.uses.map((k) => (k === 'due' ? goal.due?.day : factOf(goal, k)?.value)), s.needs.map((n) => { const need = stepOf(goal, n); return need && [need.state, need.base]; })]);
}
const newId = () => { let out = ''; while (out.length < 8) out += randomBytes(12).toString('base64').replace(/[^a-z]/g, ''); return out.slice(0, 8); };

class Goals {
  constructor({ db = null, unsaid = () => false, now = Date.now, changed = () => {} } = {}) {
    Object.assign(this, { unsaid, now, changed, kept: true, trouble: '', goals: null });
    this.source = db;
    this.piles = new Map(); // id -> earlier states
    this.gone = new Map(); // id -> a goal that was dropped, until Bob is closed
    this.files = new Map(); // id -> how the file has a goal that was changed in a private session
  }

  get db() {
    if (typeof this.source === 'function') this.source = this.source() || null;
    return this.source;
  }

  load() {
    if (this.goals) return this.goals;
    this.goals = [];
    let raw = null;
    try {
      raw = this.db?.read()?.goals;
    } catch {
      this.trouble = 'unreadable'; // from another account of Windows, or damaged. What is there is put aside, not written over
      try { this.db.aside?.(); } catch {}
    }
    const rested = (s) => (s.state === 'going' ? { ...s, state: s.out && s.base ? 'stale' : 'open', redo: !!(s.out && s.base), hold: 0 } : { ...s, hold: 0 });
    for (const g of only(list(raw).map(sound), 'id').slice(0, ALL)) {
      if (!g.id) g.id = newId();
      const held = g.steps.reduce((n, s) => n + (s.state === 'going' ? s.hold : 0), 0); // what it has really cost nobody knows any more
      this.goals.push(frozen({ ...g, private: false, spent: cents(g.spent + held), steps: g.steps.map(rested) }));
    }
    return this.goals;
  }

  list() { return [...this.load()].sort((a, b) => b.changed - a.changed || b.at - a.at); }
  get(which) { return this.load().find((g) => g.id === which) || null; }

  /** All that may be written, written. What cannot be is kept in memory, and the next change tries again. */
  write() {
    if (this.unsaid()) return void (this.kept = false);
    const rows = this.rows();
    try {
      if (!this.db) throw new Error('nowhere to write');
      if (rows.length) this.db.put({ goals: rows });
      this.kept = true;
    } catch (e) {
      this.kept = false;
      this.failed = e;
    }
  }
  rows(without = '') { return this.goals.map((g) => this.files.get(g.id) || g).filter((g) => !g.private && g.id !== without); }
  /** The file goes with the last goal, and its copies with it. */
  wipe() {
    if (this.db?.clear) this.db.clear();
    else for (const r of this.db?.list?.() || []) this.db.drop(r.id);
  }
  set(goal) {
    frozen(goal);
    const at = this.goals.findIndex((g) => g.id === goal.id);
    if (at < 0) this.goals.push(goal);
    else this.goals[at] = goal;
    return goal;
  }
  /** A title that no other goal has: “Trip to Lisbon 2”. */
  named(goal) {
    const taken = new Set(this.goals.filter((g) => g.id !== goal.id).map((g) => g.title.toLowerCase()));
    let title = goal.title;
    for (let n = 2; taken.has(title.toLowerCase()); n++) title = `${goal.title.slice(0, 56)} ${n}`;
    return title;
  }
  /** Over when all of its steps are, and on again when one is not. */
  settled(goal) {
    const all = goal.steps.length > 0 && goal.steps.every(over);
    if (goal.state === 'on' && all) return { ...goal, state: 'done', changed: this.now() };
    if (goal.state === 'done' && !all && goal.steps.length) return { ...goal, state: 'on', changed: this.now() };
    return goal;
  }

  add(raw, { id: own = '' } = {}) {
    this.load();
    if (this.goals.filter((g) => g.state !== 'done').length >= OPEN) throw new Error('Eight goals are open already. Finish or forget one, then I’ll take this on.');
    const at = this.now(), g = sound({ state: 'draft', ...raw, id: id(own) && !this.get(own) && !this.gone.has(own) ? own : newId(), at, changed: at });
    if (!g) throw new Error('I didn’t get what the goal is.');
    g.title = this.named(g);
    g.private = !!this.unsaid() || !this.db;
    // The oldest finished ones make room.
    for (const old of this.goals.filter((x) => x.state === 'done').sort((a, b) => a.changed - b.changed).slice(0, Math.max(0, this.goals.length + 1 - ALL))) this.leave(old.id);
    this.set(g);
    this.failed = null;
    this.write();
    if (!g.private && this.failed?.code === 'refused') this.set({ ...this.get(g.id), private: true }); // Windows cannot encrypt it
    this.changed(g.id);
    return this.get(g.id);
  }

  put(goal, { note = '', undo = true } = {}) {
    const was = this.get(goal?.id), at = this.now(), clean = was && sound(goal);
    if (!clean) throw new Error('That goal is no longer there.');
    if (undo) {
      const pile = [...(this.piles.get(was.id) || []), was].slice(-UNDO);
      this.piles.set(was.id, pile);
      if (this.unsaid() && !was.private && !this.files.has(was.id)) this.files.set(was.id, was);
    } else this.carry(was, clean);
    const next = this.settled({ ...clean, title: this.named(clean), at: was.at, private: was.private || this.files.has(was.id), changed: undo ? at : was.changed, log: note ? [...clean.log, { at, text: line(note) }].slice(-LOG) : clean.log });
    this.set(next);
    this.write();
    this.changed(next.id);
    return this.get(next.id);
  }

  mark(which, stepId, patch, { spent = 0, note = '' } = {}) {
    const was = this.get(which), old = stepOf(was, stepId), at = this.now();
    if (!was) return null;
    const next = old && { ...step({ ...old, ...patch, id: old.id }), needs: old.needs };
    const g = { ...was, spent: cents(was.spent + cents(spent)), steps: next ? was.steps.map((s) => (s === old ? next : s)) : was.steps, log: note ? [...was.log, { at, text: line(note) }].slice(-LOG) : was.log };
    this.carry(was, g);
    this.set(this.settled(g));
    this.write();
    this.changed(which);
    return this.get(which);
  }

  /** What Bob has done meanwhile goes into the states before it too, and into what the file has: money always, and a step where the change that led from there had nothing to do with it. */
  carry(was, next) {
    const steps = next.steps.map((s) => [stepOf(was, s.id), s]).filter(([old, s]) => old && old !== s), prints = new Map(steps.map(([old]) => [old.id, mark(was, old)])), usd = next.spent - was.spent;
    const into = (g) => {
      const news = new Map(steps.filter(([old]) => mark(g, stepOf(g, old.id)) === prints.get(old.id)).map(([, s]) => [s.id, s]));
      return news.size || usd ? frozen({ ...g, spent: cents(g.spent + usd), steps: g.steps.map((s) => (news.has(s.id) ? { ...news.get(s.id), day: s.day, fixed: s.fixed } : s)) }) : g;
    };
    if (this.piles.has(was.id)) this.piles.set(was.id, this.piles.get(was.id).map(into));
    if (this.files.has(was.id)) this.files.set(was.id, into(this.files.get(was.id)));
  }

  can(which) { return this.gone.has(which) || !!this.piles.get(which)?.length; }

  back(which) {
    const lost = this.gone.get(which);
    this.load();
    if (lost) {
      this.gone.delete(which);
      // Its tasks and events went with it, so those that are still open get new ones.
      const g = this.set({ ...lost, title: this.named(lost), steps: lost.steps.map((s) => (over(s) ? s : { ...s, task: '', event: '' })) });
      this.write();
      this.changed(which);
      return g;
    }
    const pile = this.piles.get(which), is = this.get(which);
    if (!is || !pile?.length) return null;
    const was = pile.pop();
    if (!pile.length) this.piles.delete(which);
    // One that runs goes on only if it runs for just what comes back.
    const runs = (s) => s.state !== 'going' || mark(was, s) === mark(is, stepOf(is, s.id));
    const steps = was.steps.every(runs) ? was.steps : was.steps.map((s) => (runs(s) ? s : { ...s, state: s.out && s.base ? 'stale' : 'open', redo: !!(s.out && s.base), hold: 0 }));
    const g = this.set({ ...was, steps });
    if (!was.private) this.files.delete(which); // back to what the file has
    this.write();
    this.changed(which);
    return g;
  }

  leave(which) {
    this.goals = this.goals.filter((g) => g.id !== which);
    this.piles.delete(which);
    this.files.delete(which);
  }

  drop(which) {
    const was = this.get(which);
    if (!was) return false;
    // Deleting is the one thing that is written in a private session too, and first: what is still in the file is not gone.
    if ((!was.private || this.files.has(which)) && this.db) {
      const rows = this.rows(which);
      if (rows.length) {
        this.db.put({ goals: rows });
        this.db.wipe?.(); // the copies beside it still hold what was dropped
      } else this.wipe();
    }
    this.leave(which);
    this.gone.set(which, frozen({ ...was, steps: was.steps.map((s) => (s.state === 'going' ? { ...s, state: 'open', hold: 0 } : s)) }));
    if (this.gone.size > UNDO) this.gone.delete(this.gone.keys().next().value);
    this.changed(which);
    return true;
  }
}

module.exports = { Goals, newId, sound, step, result, straighten, stepOf, factOf, over, free, holds, choosable, ready, progress, line, KEY, KINDS, LIMITS: { OPEN, ALL, STEPS, FACTS, LETTERS } };
