'use strict';
// The study guides, in a file on this PC, with how far they have been read and how well each part is known. The notes that a
// guide was made from lie beside it, one file each, so that a part can still be told in another way and one that was
// interrupted can be finished.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const { read, writeSync } = require('../safe-file');
const { shaped, clean, paragraphs, drawing, formula, list } = require('./check');
const { WAYS } = require('./maker');
const EXAMPLE = require('./example');

const EXAMPLE_ID = 'e0e0e0e0e0e0'; // the guide that is there from the beginning, until they delete it
const SAVE_MS = 500, AGAIN_MS = 60e3, BIN = 10, MOST = 200, MOST_PARTS = 24;
const id = () => crypto.randomBytes(6).toString('hex');
const isId = (v) => /^[0-9a-f]{12}$/.test(v);
const ratio = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

const soundWay = (w) => {
  const say = paragraphs(w?.say, 5);
  return say.length ? { title: clean(w.title, 80), say, figure: drawing(w.figure), formulas: list(w.formulas, 2).map(formula).filter(Boolean), ...(w.field && { field: clean(w.field, 80) }) } : null;
};
/** A part as it may stand in the file, with what they made of it. */
function soundPart(p) {
  const s = shaped(p);
  return s && {
    id: isId(p.id) ? p.id : id(), ...s, seen: p.seen === true, know: ['yes', 'not'].includes(p.know) ? p.know : '',
    ways: Object.fromEntries(Object.keys(WAYS).map((k) => [k, soundWay(p.ways?.[k])]).filter(([, w]) => w)), way: p.way === 'simpler' || p.way === 'deeper' ? p.way : '',
    taught: list(p.taught, 30).filter((t) => Number.isFinite(t?.at) && Number.isFinite(t?.score)).map((t) => ({ at: t.at, score: ratio(t.score) })),
  };
}
const soundGuide = (g) => ({
  id: isId(g?.id) ? g.id : id(), title: clean(g?.title, 80) || 'Study guide', idea: clean(g?.idea, 320), kind: ['topic', 'notes', 'deck', 'example'].includes(g?.kind) ? g.kind : 'notes', source: clean(g?.source, 200), left: clean(g?.left, 240),
  made: Number(g?.made) || Date.now(), at: Number(g?.at) || 0, here: isId(g?.here) ? g.here : '', deck: isId(g?.deck) ? g.deck : '',
  todo: Number.isInteger(g?.todo) && g.todo >= 0 ? g.todo : null, // the piece at which writing it was interrupted; null when it is whole
  parts: list(g?.parts, MOST_PARTS).map(soundPart).filter(Boolean),
});

/** How well a part is known, 0 to 1: what they have explained counts, their own word for it half, and having read it a little. */
function level(p) {
  const shown = p.taught.at(-1)?.score;
  if (shown !== undefined) return p.know === 'not' ? Math.min(shown, 0.5) : shown;
  return p.know === 'yes' ? 0.5 : p.know === 'not' ? 0.1 : p.seen ? 0.15 : 0;
}
const grasp = (g) => (g.parts.length ? g.parts.reduce((n, p) => n + level(p), 0) / g.parts.length : 0);
const wordsIn = (p) => [...p.say.map((x) => x.t), p.example?.t, ...p.terms.map((t) => `${t.w} ${t.m}`), ...p.mistakes.map((m) => `${m.think} ${m.but}`)].filter(Boolean).join(' ').split(/\s+/).length + (p.figure ? 30 : 0) + p.formulas.length * 20 + p.check.length * 25;
/** Minutes that what has not been read yet will take, at the pace of somebody who learns. */
const minutes = (g) => Math.ceil(g.parts.filter((p) => !p.seen).reduce((n, p) => n + wordsIn(p), 0) / 170);

/** Events: 'change' (the guide it is about, or null) */
class Guides extends EventEmitter {
  constructor(file, { now = Date.now } = {}) {
    super();
    Object.assign(this, { file, dir: file.replace(/\.json$/, ''), now, all: [], field: '', bin: [], trouble: '', gone: false });
    try {
      const saved = read(file, { copy: true }) || {};
      this.all = list(saved.guides, MOST).map(soundGuide).filter((g) => g.parts.length || g.todo !== null);
      this.field = clean(saved.field, 80);
      this.gone = saved.exampleGone === true;
    } catch (e) {
      console.error('Study guides:', e.message);
    }
    if (!this.gone && !this.get(EXAMPLE_ID)) this.all.push(soundGuide({ ...EXAMPLE, id: EXAMPLE_ID, made: 1 }));
  }

  changed(guide = null) {
    this.emit('change', guide);
    this.timer ||= setTimeout(() => this.save(), SAVE_MS);
  }
  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, JSON.stringify({ guides: this.all, field: this.field, exampleGone: this.gone }));
      if (this.trouble) (this.trouble = ''), this.emit('change', null);
    } catch (e) {
      console.error('Study guides could not be saved:', e.message);
      const was = this.trouble;
      this.trouble = e.code === 'ENOSPC' ? 'Your disk is full, so your guides and marks are not saved. I’ll try again.' : 'Your guides and marks could not be saved just now. I’ll try again.';
      if (this.trouble !== was) this.emit('change', null);
      this.timer = setTimeout(() => this.save(), AGAIN_MS);
      this.timer.unref?.();
    }
  }
  close() {
    if (this.timer) this.save();
  }

  get(guide) {
    return this.all.find((g) => g.id === guide) || null;
  }
  part(guide, part) {
    return guide?.parts.find((p) => p.id === part) || null;
  }
  /** The guide that is meant, by its name or a word of it. */
  named(name) {
    const plain = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(?:my|the|an?|on|about|for|of|study|guides?|cheat|sheets?|notes?|class|exam|test)\b/g, ' ').replace(/\s+/g, ' ').trim(), want = plain(name);
    if (!want) return null;
    const words = want.split(' '), all = this.all.map((g) => [g, plain(g.title), plain(`${g.title} ${g.source}`)]);
    return (all.find(([, n]) => n === want) || all.find(([, n]) => words.every((w) => n.split(' ').includes(w))) || all.find(([, , n]) => words.every((w) => n.split(' ').includes(w))) || [])[0] || null;
  }
  /** The one they had open last. */
  get last() {
    return this.all.reduce((a, g) => (g.at > (a?.at || 0) ? g : a), null);
  }

  // --- the notes beside it ---
  notesOf(guide) {
    try {
      return fs.readFileSync(path.join(this.dir, `${guide.id}.txt`), 'utf8');
    } catch {
      return '';
    }
  }
  keepNotes(guide, text) {
    fs.mkdirSync(this.dir, { recursive: true });
    writeSync(path.join(this.dir, `${guide.id}.txt`), text);
  }
  /** Notes whose guide is gone for good go too. */
  sweep() {
    const have = new Set([...this.all, ...this.bin.map((b) => b.guide)].map((g) => `${g.id}.txt`));
    try {
      for (const f of fs.readdirSync(this.dir)) if (/^[0-9a-f]{12}\.txt$/.test(f) && !have.has(f)) fs.rmSync(path.join(this.dir, f), { force: true });
    } catch { /* there is no such folder yet */ }
  }

  // --- changing it ---
  /** Throws when there is no room for one more. It is asked before anything is paid for. */
  spare() {
    if (this.all.length >= MOST) throw new Error('That is as many guides as I can keep. Delete one first.');
  }
  add(guide) {
    this.spare();
    const g = soundGuide({ made: this.now(), at: this.now(), ...guide });
    this.all.unshift(g);
    this.changed(g);
    return g;
  }
  grow(guide, part) {
    const p = soundPart(part);
    if (!p || guide.parts.length >= MOST_PARTS) return null;
    guide.parts.push(p);
    this.changed(guide);
    return p;
  }
  edit(guide, patch) {
    if ('title' in patch) guide.title = clean(patch.title, 80) || guide.title;
    for (const k of ['idea', 'left', 'here', 'at', 'todo', 'deck']) if (k in patch) guide[k] = patch[k];
    this.changed(guide);
  }
  mark(guide, part, patch) {
    if ('seen' in patch) part.seen = patch.seen === true;
    if ('know' in patch) (part.know = ['yes', 'not'].includes(patch.know) ? patch.know : ''), part.know && (part.seen = true);
    if ('way' in patch) part.way = ['simpler', 'deeper'].includes(patch.way) && part.ways[patch.way] ? patch.way : '';
    this.changed(guide);
  }
  tell(guide, part, way, what) {
    const w = soundWay(what);
    if (!w) return null;
    part.ways[way] = w;
    if (way === 'simpler' || way === 'deeper') part.way = way;
    this.changed(guide);
    return w;
  }
  taught(guide, part, score) {
    part.taught = [...part.taught, { at: this.now(), score: ratio(score) }].slice(-30);
    part.seen = true;
    if (score >= 0.8 && part.know === 'not') part.know = '';
    this.changed(guide);
  }
  /** Read from the beginning again. */
  afresh(guide) {
    for (const p of guide.parts) Object.assign(p, { seen: false, know: '', taught: [], way: '' });
    guide.here = '';
    this.changed(guide);
  }

  remove(guide) {
    this.bin.push({ guide, at: this.all.indexOf(guide) });
    this.all = this.all.filter((g) => g !== guide);
    if (guide.id === EXAMPLE_ID) this.gone = true;
    this.bin = this.bin.slice(-BIN);
    this.changed();
  }
  undo() {
    const last = this.bin.pop();
    if (!last) return false;
    this.all.splice(last.at, 0, last.guide);
    if (last.guide.id === EXAMPLE_ID) this.gone = false;
    this.changed(last.guide);
    return true;
  }
}

module.exports = { Guides, EXAMPLE_ID, soundGuide, level, grasp, minutes };
