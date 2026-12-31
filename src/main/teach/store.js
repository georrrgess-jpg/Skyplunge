'use strict';
// The skills Bob was taught, in a file of the user's own on this PC. Whatever
// comes in, taught, typed or from a file, goes through the same checks.
const EventEmitter = require('events');
const crypto = require('crypto');
const { read, write, writeSync } = require('../safe-file');
const { check, visible, gaps, valueOf, filledIn, started, MOST } = require('./lines');
const { READY } = require('./ready');
const know = require('../video/knowhow');
const keep = require('../master/keep');
const { added } = require('../master/grade');

const KINDS = new Set(['text', 'date', 'amount', 'file', 'choice', 'folder', 'number']);
const MOST_SKILLS = 200, FILE_KIND = 'bob-skill';
const OUTSIDE = /^["“']?(?:[\\/~]|[a-z]:|%|[a-z][\w+.-]+:)|(?:^|[\\/])\.\.(?:[\\/]|$)/i;
const tidyText = (s, most) => visible(String(s ?? '')).replace(/[|{}\s]+/g, ' ').trim().slice(0, most);

/** "My weekly invoice" and "the weekly invoices" are the same name. */
const keyOf = (name) => name.toLowerCase().replace(/[‘’']s?\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/^(?:(?:do|run|make|start|create|the|my|a|an|our|this|please)\s+)+/i, '').replace(/s\b/g, '').trim();

/** @returns a skill made only of what is known and allowed. Throws with words for the user. @param from 'file' for somebody else's */
function proper(raw, { from = '' } = {}) {
  if (!raw || typeof raw !== 'object') throw new Error('That is not a skill.');
  const name = tidyText(raw.name, 60);
  if (!/\p{L}{2}/u.test(name)) throw new Error('The skill needs a name with letters in it.');
  if (!Array.isArray(raw.lines) || !raw.lines.length) throw new Error('This skill has no steps.');
  if (raw.lines.length > MOST.lines) throw new Error(`A skill can have ${MOST.lines} steps at most.`);
  const lines = raw.lines.map((l) => (check(l, { from }), l.trim()));
  // What was understood of it, see ../master. A skill from before that has none, and works as it always did.
  const master = keep.proper(raw.master, lines, { from });
  const used = new Set([...lines.flatMap(gaps), ...keep.gapsIn(master)]), params = [];
  for (const p of (Array.isArray(raw.params) ? raw.params : []).slice(0, MOST.params)) {
    if (!p || !/^[a-z][a-z0-9_]{0,23}$/.test(p.key) || !used.has(p.key) || params.some((x) => x.key === p.key)) continue;
    const kind = KINDS.has(p.kind) ? p.kind : 'text';
    if (kind === 'date' && !/^(?=.*[YM])[YMD\s,./-]{2,20}$/.test(p.format || '')) throw new Error('One of the dates in this skill is written in a way I don’t know.');
    params.push({ key: p.key, label: tidyText(p.label, 40) || p.key, kind, value: visible(String(p.value ?? '')).trim().slice(0, 600), ask: !!p.ask, ...(kind === 'date' ? { format: p.format } : {}), ...belongs(p, raw.params, from) });
  }
  for (const k of used) if (!params.some((p) => p.key === k)) throw new Error(`The skill has a gap called “${k}” that nothing is said about.`);
  // What a gap is filled with when nobody says anything is part of the step: "key {a}" is fine, and with "win+r" in it it is not.
  if (from === 'file') {
    const now = filledIn({ lines, params }, Object.fromEntries(params.map((p) => [p.key, valueOf(p) ?? '']).filter(([, v]) => v)), { from });
    if (started(now)) throw new Error('This skill wants to use a command window, which one from a file may not.');
    // Which file it is about, only the user says. A name is fine, a place is not.
    if (params.some((p) => (p.source || ['file', 'folder'].includes(p.kind)) && [p.value, p.like, p.dir].some((v) => v && OUTSIDE.test(v)))) throw new Error('This skill names a file outside your own folders, which one from a file may not.');
  }
  const wordings = [...new Set((Array.isArray(raw.wordings) ? raw.wordings : []).map((w) => tidyText(w, 80)).filter((w) => /\p{L}{2}/u.test(w) && keyOf(w) !== keyOf(name)))].slice(0, 8);
  // What he has learned from a video about each step, see ../video/knowhow.js. Somebody else's program is another one.
  const learned = lines.map((l) => /^learned\s+(s\d+)/i.exec(l)?.[1]).filter(Boolean), how = learned.length ? know.proper(raw.how) : null;
  if (learned.some((id) => !how?.steps.some((s) => s.id === id))) throw new Error('One of the steps from the video is no longer known.');
  return { name, about: tidyText(raw.about, 160), wordings, lines, params, ...(how ? { how } : {}), ...(master ? { master } : {}) };
}
/** How a value goes with another one: "beach small" follows from the file "beach.jpg", ".png" from the format. */
function belongs(p, all, from) {
  const other = (k) => k !== p.key && all.some((x) => x?.key === k), short = (s, n) => visible(String(s)).trim().slice(0, n);
  return {
    ...(p.of && other(p.of) && typeof p.like === 'string' && p.like.includes('{}') ? { of: p.of, like: short(p.like, 200), ...(p.cap ? { cap: true } : {}), ...(Array.isArray(p.and) && p.and.length < 12 && p.and.every((k) => other(k) && p.like.includes(`{${k}}`)) ? { and: [...p.and] } : {}) } : {}), ...(p.ends && other(p.ends) ? { ends: p.ends } : {}), ...(p.source ? { source: true } : {}), ...(/^s\d{1,3}$/.test(p.made || '') ? { made: p.made } : {}), ...(p.dir ? { dir: short(p.dir, 200) } : {}),
    ...(Array.isArray(p.options) && p.options.length ? { options: p.options.slice(0, 20).map((o) => tidyText(o, 60)).filter(Boolean) } : {}), ...(from !== 'file' && p.src?.file ? { src: { file: short(p.src.file, 300), column: short(p.src.column || '', 60), row: Number(p.src.row) || 0 } } : {}),
  };
}

/** Events: 'changed' */
class Skills extends EventEmitter {
  constructor(file) {
    super();
    this.file = file;
    this.items = [];
    try {
      const saved = read(file, { copy: true, fits: (v) => Array.isArray(v?.skills) });
      for (const s of saved?.skills || []) {
        try {
          const from = s.from === 'file' ? 'file' : s.from === 'ready' ? 'ready' : 'taught';
          this.items.push({ ...proper(s, { from }), id: String(s.id), from, made: Number(s.made) || 0, runs: Number(s.runs) || 0, last: Number(s.last) || 0, ...(s.better && Array.isArray(s.better.lines) ? { better: { ...proper({ ...s, ...s.better }, { from }), at: Number(s.better.at) || 0 } } : {}) });
        } catch (e) {
          console.error('A skill could not be read:', e.message);
        }
      }
    } catch (e) {
      console.error('The skills could not be read:', e.message);
    }
  }

  text() {
    return JSON.stringify({ version: 1, skills: this.items }, null, 1);
  }

  changed() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      // All staged and queued revisions share a shutdown signal. Only the
      // last writer may report that everything has reached disk.
      const { signal } = this.pending ||= new AbortController();
      const saving = write(this.file, this.text(), { signal }).then(() => {
        if (this.writing === saving) this.pending = null;
      }, (error) => {
        if (!signal.aborted) console.error('The skills could not be saved:', error.message);
      });
      this.writing = saving;
    }, 150);
    this.emit('changed');
  }

  close() {
    if (!this.timer && !this.pending) return;
    clearTimeout(this.timer);
    this.timer = null;
    // A previous save may still be syncing its .new file. Prevent that
    // revision from overwriting the final snapshot after close returns.
    this.pending?.abort();
    this.pending = null;
    try {
      writeSync(this.file, this.text());
    } catch (error) {
      console.error('The skills could not be saved:', error.message);
    }
  }

  get(id) {
    return this.items.find((s) => s.id === id) || null;
  }

  /** The skill that goes by this name or one of its other wordings, and nothing that is only like it. */
  named(name) {
    const key = keyOf(name);
    return (key && this.items.find((s) => [s.name, ...s.wordings].some((n) => keyOf(n) === key))) || null;
  }

  free(name) {
    let n = name;
    for (let i = 2; this.named(n); i++) n = `${name} ${i}`;
    return n;
  }

  add(raw, from = 'taught') {
    if (this.items.length >= MOST_SKILLS) throw new Error('There are too many skills already. Delete one first.');
    const s = proper(raw, { from });
    const skill = { ...s, name: this.free(s.name), wordings: s.wordings.filter((w) => !this.named(w)), id: crypto.randomUUID(), from, made: Date.now(), runs: 0, last: 0 };
    this.items.unshift(skill);
    this.changed();
    return skill;
  }

  /** @param change { name, wordings, lines, params, about, better } */
  update(id, change) {
    const s = this.get(id);
    if (!s) throw new Error('This skill is no longer there.');
    if (change.name !== undefined && this.named(change.name) && this.named(change.name) !== s) throw new Error('Another skill has that name already.');
    // One from a file stays under its stricter rules, or a change could smuggle in what the import refused.
    const master = change.master === undefined && change.lines && s.master ? keep.refit(s.master, s.lines, change.lines) : change.master === undefined ? s.master : change.master;
    const next = proper({ ...s, ...change, master }, { from: s.from });
    if (!next.master) delete s.master;
    Object.assign(s, next);
    if (change.lines) delete s.better;
    this.changed();
    return s;
  }

  /** The way it went when the model had to help out. It is only used once the user has said so. */
  offer(id, { lines, params }) {
    const s = this.get(id);
    if (!s) return false;
    // It is the same skill with other steps: what he knows of its stages is not needed twice.
    const { master, ...way } = proper({ ...s, master: s.master && keep.refit(s.master, s.lines, lines), lines, params: params || s.params }, { from: s.from });
    s.better = { ...way, at: Date.now() };
    this.changed();
    return true;
  }

  settleOffer(id, yes) {
    const s = this.get(id);
    if (!s?.better) return null;
    const { lines, params } = s.better;
    delete s.better;
    if (yes) Object.assign(s, { lines, params, ...(s.master ? { master: keep.proper(keep.refit(s.master, s.lines, lines), lines, { from: s.from }) || undefined } : {}) });
    this.changed();
    return s;
  }

  /** @param run how it went, see ../master/grade.js */
  ran(id, run = null) {
    const s = this.get(id);
    if (!s) return;
    if (run && s.master) s.master.runs = added(s.master.runs, run);
    if (run?.trial) return this.changed();
    s.runs++;
    s.last = Date.now();
    this.changed();
  }

  remove(id) {
    const i = this.items.findIndex((s) => s.id === id);
    if (i < 0) return null;
    const [gone] = this.items.splice(i, 1);
    this.changed();
    this.emit('removed', { skill: structuredClone(gone), at: i });
    return { skill: gone, at: i };
  }

  putBack({ skill, at }) {
    if (this.get(skill.id)) return;
    skill.name = this.free(skill.name);
    this.items.splice(Math.min(at, this.items.length), 0, skill);
    this.changed();
  }

  /** The ready-made ones that are not in the list. */
  ready() {
    return READY.filter((r) => !this.items.some((s) => s.from === 'ready' && keyOf(s.name) === keyOf(r.name)));
  }
}

/** For somebody else: what it does, and none of what was filled in last time. */
const pack = (s) => JSON.stringify({ kind: FILE_KIND, version: 1, name: s.name, about: s.about, wordings: s.wordings, lines: s.how ? s.lines.flatMap((l) => know.shared(l, s.how)) : s.lines, params: s.params.map(({ src, ...p }) => ({ ...p, value: p.kind === 'date' || !p.ask ? p.value : '' })), ...(s.master ? { master: keep.shared(s.master) } : {}) }, null, 2);

/** @returns a skill out of a file, or throws with the reason */
function unpack(text) {
  let raw;
  if (text.length > 400000) throw new Error('This file is too large to be a skill.');
  try { raw = JSON.parse(text); } catch { throw new Error('This file is not a skill.'); }
  if (raw?.kind !== FILE_KIND) throw new Error('This file is not a skill.');
  return proper(raw, { from: 'file' });
}

module.exports = { Skills, proper, pack, unpack, keyOf };
