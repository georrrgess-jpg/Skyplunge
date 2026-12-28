'use strict';
// The worksheets, each in a file of its own on this PC, with what they have answered and how it was marked. They are read
// when they are first wanted, and written a moment after something has changed.
const crypto = require('crypto');
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const { read, write, writeSync, forget } = require('../safe-file');
const { sound, text, TYPES } = require('./check');
const { tidy, sum } = require('./marks');
const { KINDS, LEVELS } = require('./make');

const SAVE_MS = 500, AGAIN_MS = 60e3, MOST = 200, MOST_QUESTIONS = 40;
const id = () => crypto.randomBytes(6).toString('hex'), isId = (v) => /^[0-9a-f]{12}$/.test(v || '');
const num = (v, or = 0) => (Number.isFinite(v) ? v : or);
const STATES = new Set(['right', 'almost', 'wrong', 'blank', 'open']);

const mark = (m, q) => (m && STATES.has(m.state) ? { got: Math.min(q.points, Math.max(0, num(m.got))), of: q.points, state: m.state, remark: text(m.remark, 500), where: text(m.where, 200), by: text(m.by, 8), parts: Array.isArray(m.parts) ? m.parts.map((p) => (p === null ? null : !!p)) : null } : null);
/** What they did with a question. */
const workOf = (w, q) => ({ a: tidy(q, w?.a), hints: Math.min(3, num(w?.hints)), steps: Math.min(20, num(w?.steps)), said: (Array.isArray(w?.said) ? w.said : []).slice(-12).map((s) => ({ kind: text(s?.kind, 8), title: text(s?.title, 60), text: text(s?.text, 2000), where: text(s?.where, 200), you: text(s?.you, 400) })).filter((s) => s.text), mark: mark(w?.mark, q), seen: !!w?.seen, tries: num(w?.tries) });

/** A question from the file. It was looked over when it was made; here only its form is made sure of. */
function kept(q) {
  if (!q || !Object.hasOwn(TYPES, q.type) || typeof q.q !== 'string') return null;
  const list = (v) => (Array.isArray(v) ? v : []), needs = { choice: 'choices', many: 'choices', gaps: 'gaps', label: 'gaps', table: 'gaps', match: 'pairs', order: 'items', write: 'rubric' }[q.type];
  if (needs && !list(q[needs]).length) return null;
  if (q.type === 'match' && list(q.left).length !== q.pairs.length) return null;
  return { ...q, id: isId(q.id) ? q.id : id(), topic: text(q.topic, 60) || 'General', points: Math.max(0.5, num(q.points, 1)), level: num(q.level, 2), hints: list(q.hints).map(String), steps: list(q.steps).filter((s) => typeof s?.do === 'string').map((s) => ({ do: s.do, why: String(s.why || '') })), mistake: String(q.mistake || '') };
}
/** A sheet as it may stand in the file, whoever wrote it. null when it is none. */
function sheetOf(s) {
  const questions = (Array.isArray(s?.questions) ? s.questions : []).map(kept).filter(Boolean).slice(0, MOST_QUESTIONS), of = Object.fromEntries(questions.map((q) => [q.id, q]));
  if (!s || typeof s !== 'object') return null;
  return {
    id: isId(s.id) ? s.id : id(), title: text(s.title, 80) || 'Practice', subject: text(s.subject, 40), intro: text(s.intro, 400), kind: Object.hasOwn(KINDS, s.kind) ? s.kind : 'practice', level: Object.hasOwn(LEVELS, s.level) ? s.level : 'mixed',
    minutes: Math.min(300, Math.max(0, Math.round(num(s.minutes)))), from: text(s.from, 20), source: text(s.source, 200), left: text(s.left, 300), topic: text(s.topic, 400), notes: String(s.notes || '').slice(0, 24000),
    texts: (Array.isArray(s.texts) ? s.texts : []).map((t) => ({ title: text(t?.title, 120), text: text(t?.text, 6000) })).filter((t) => t.text), questions,
    work: Object.fromEntries(Object.entries(s.work || {}).filter(([k]) => of[k]).map(([k, w]) => [k, workOf(w, of[k])])),
    at: Math.min(Math.max(0, num(s.at)), Math.max(0, questions.length - 1)), made: num(s.made, Date.now()), used: num(s.used, num(s.made, Date.now())), spent: Math.max(0, num(s.spent)), help: s.help !== false, timed: s.timed === true, done: num(s.done) || null,
    scores: (Array.isArray(s.scores) ? s.scores : []).filter((x) => Number.isFinite(x?.part)).map((x) => ({ at: num(x.at), part: Math.min(1, Math.max(0, x.part)) })).slice(-20), deck: text(s.deck, 20), gone: num(s.gone) || null,
  };
}

/** Events: 'change' (sheet or null) */
class Sheets extends EventEmitter {
  constructor(dir, { now = Date.now } = {}) {
    super();
    Object.assign(this, { dir, now, list: null, dirty: new Set(), bin: [], trouble: '', timer: null });
  }

  /** All of them, the last used first. */
  get all() {
    if (!this.list) this.load();
    return this.list;
  }
  load() {
    this.list = [];
    let names = [];
    try {
      names = fs.readdirSync(this.dir).filter((n) => /^[0-9a-f]{12}\.json$/.test(n));
    } catch {} // there are none yet
    for (const n of names) {
      const file = path.join(this.dir, n), s = sheetOf(read(file));
      if (!s) continue;
      s.id = n.slice(0, 12);
      if (s.gone || !s.questions.length) drop(file); // deleted before the last end, or never more than a name
      else this.list.push(s);
    }
    this.list.sort((a, b) => b.used - a.used);
  }

  changed(sheet = null) {
    if (sheet) this.dirty.add(sheet);
    this.emit('change', sheet);
    if (this.dirty.size) this.timer ||= setTimeout(() => this.save(), SAVE_MS);
  }
  file(sheet) {
    return path.join(this.dir, `${sheet.id}.json`);
  }
  async save() {
    clearTimeout(this.timer);
    this.timer = null;
    const list = [...this.dirty];
    this.dirty.clear();
    try {
      for (const s of list) await write(this.file(s), JSON.stringify(s));
      this.well('');
    } catch (e) {
      list.forEach((s) => this.dirty.add(s));
      console.error('Worksheets could not be saved:', e.message);
      this.well(e.code === 'ENOSPC' ? 'Your disk is full, so your answers are not saved. I’ll try again.' : 'Your answers could not be saved just now. I’ll try again.');
      this.timer = setTimeout(() => this.save(), AGAIN_MS);
      this.timer.unref?.();
    }
  }
  well(trouble) {
    if (trouble === this.trouble) return;
    this.trouble = trouble;
    this.emit('change', null);
  }
  close() {
    clearTimeout(this.timer);
    for (const s of this.dirty) {
      try {
        writeSync(this.file(s), JSON.stringify(s));
      } catch (e) {
        console.error('Worksheets could not be saved:', e.message);
      }
    }
    this.dirty.clear();
  }

  get(sheet) {
    return this.all.find((s) => s.id === sheet) || null;
  }
  /** The one that is meant: by its name, a word of it, or its subject. */
  named(name) {
    const bare = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:my|the|a|an|last|latest|worksheets?|sheets?|assignment|homework|practice|test|problem set|problems|exercises|on|about|of)\b/g, ' ').replace(/\s+/g, ' ').trim(), want = bare(name);
    if (!want) return null;
    const list = want.split(' '), all = this.all.map((s) => [s, bare(`${s.title} ${s.subject}`).split(' ')]);
    return (all.find(([, n]) => list.every((w) => n.includes(w))) || all.find(([, n]) => list.every((w) => w.length > 3 && n.some((x) => x.startsWith(w.slice(0, Math.max(4, w.length - 2)))))))?.[0] || null;
  }

  /** Throws when there is no room for one more. It is asked before anything is paid for. */
  spare() {
    if (this.all.length >= MOST) throw new Error('That is as many worksheets as I can keep. Delete one first.');
  }
  add(from) {
    this.spare();
    const s = sheetOf({ ...from, id: '', made: this.now(), used: this.now() });
    this.all.unshift(s);
    if (s.questions.length) this.changed(s);
    else this.emit('change', s);
    return s;
  }
  /** One more question. @param after the id of the one it comes behind */
  put(sheet, question, after = '') {
    if (sheet.questions.length >= MOST_QUESTIONS) throw new Error('This worksheet is as long as it can be.');
    const q = kept({ ...question, id: '' }), at = after ? sheet.questions.findIndex((x) => x.id === after) + 1 : 0;
    if (!q) return null;
    sheet.questions.splice(at || sheet.questions.length, 0, q);
    this.changed(sheet);
    return q;
  }
  work(sheet, q) {
    return (sheet.work[q.id] ||= workOf(null, q));
  }
  used(sheet) {
    sheet.used = this.now();
    this.list = [sheet, ...this.all.filter((s) => s !== sheet)];
    this.changed(sheet);
  }
  rename(sheet, title) {
    sheet.title = text(title, 80) || sheet.title;
    this.changed(sheet);
  }
  /** The same questions, with nothing done on them. */
  copy(sheet) {
    return this.add({ ...structuredClone(sheet), title: `${sheet.title.replace(/ \(copy\)$/, '').slice(0, 72)} (copy)`, work: {}, at: 0, spent: 0, done: null, scores: [] });
  }
  /** Everything on it from the beginning; what they scored stays. */
  again(sheet) {
    Object.assign(sheet, { work: {}, at: 0, spent: 0, done: null });
    this.used(sheet);
  }
  /** It goes from the disk at the next start, so that also after a power cut the way back is there. */
  remove(sheet) {
    this.bin.push({ sheet, at: this.all.indexOf(sheet) });
    this.bin = this.bin.slice(-20);
    this.list = this.all.filter((s) => s !== sheet);
    sheet.gone = this.now();
    this.changed(sheet);
  }
  undo() {
    const last = this.bin.pop();
    if (!last) return null;
    last.sheet.gone = null;
    this.all.splice(last.at, 0, last.sheet);
    this.changed(last.sheet);
    return last.sheet;
  }
  /** Leaves no trace of one that never became a sheet. */
  scrap(sheet) {
    this.list = this.all.filter((s) => s !== sheet);
    this.dirty.delete(sheet);
    drop(this.file(sheet));
    this.emit('change', null);
  }

  sum(sheet) {
    return sum(sheet.questions.map((q) => ({ q, mark: sheet.work[q.id]?.mark })));
  }
}
function drop(file) {
  try {
    fs.rmSync(file, { force: true });
    forget(file);
  } catch {} // it is asked again at the next start
}

module.exports = { Sheets, sheetOf, sound, MOST_QUESTIONS };
