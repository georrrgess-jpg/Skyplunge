'use strict';
// What the critic keeps on this PC: his verdicts with small pictures of the versions, what they like in things of each kind,
// and how they write, as figures only. Locked away like everything private. All of it can be shown and deleted, see
// ../parts/saved.js; a verdict goes with the thing that it is about.
const fs = require('fs');
const path = require('path');
const { keep, forKind } = require('./taste');

const MOST = 40, PICTURES = 5, SIDE = 480;

class Kept {
  /** @param db { read, put } as from daily/common.js  @param dir for the pictures  @param shrink (file, side) => data URL or ''  @param unsaid whether they keep no history: then a verdict on something of theirs is only remembered until he is closed */
  constructor({ db, dir, shrink = () => '', now = Date.now, unsaid = () => false }) {
    Object.assign(this, { db, dir, shrink, now, unsaid, broken: false });
    this.load();
  }
  load() {
    let raw = {};
    try { raw = this.db.read() || {}; this.broken = false; } catch { this.broken = true; }
    this.verdicts = Array.isArray(raw.verdicts) ? raw.verdicts.filter((v) => v?.id && Array.isArray(v.points)) : [];
    this.notes = Array.isArray(raw.notes) ? raw.notes.filter((n) => n?.id && n.say && n.kind) : [];
    this.manner = raw.manner?.long > 0 ? raw.manner : null;
  }
  save() {
    if (this.broken) return; // what can not be read now may be readable again with the next start
    try { this.db.put({ verdicts: this.verdicts.filter((v) => !v.passing), notes: this.notes.filter((n) => !n.passing), manner: this.manner }); } catch (e) { console.error('Critic:', e.message); }
  }

  get(id) { return this.verdicts.find((v) => v.id === id) || null; }
  get last() { return this.verdicts[0] || null; }

  /** @param v { id, by: 'made' | 'text' | 'asked', kind, title, request, score, points, findings, rounds: [{ n, score, picture: a file }], pick, … } */
  put(v) {
    const old = this.get(v.id), passing = !!old?.passing || this.unsaid(), some = passing ? [] : this.choice(v.rounds || [], v.pick);
    const rounds = (v.rounds || []).map((r) => ({ n: r.n, score: r.score ?? null, points: (r.points || []).map((p) => ({ name: p.name, score: p.score })), picture: some.includes(r) ? this.picture(v.id, r) : '' }));
    const entry = { ...v, rounds, passing, at: this.now() };
    if (old) this.wipe(old, rounds.map((r) => r.picture));
    const gone = this.verdicts.filter((x) => x.id !== v.id).slice(MOST - 1);
    this.verdicts = [entry, ...this.verdicts.filter((x) => x.id !== v.id)].slice(0, MOST);
    gone.forEach((x) => this.wipe(x));
    this.save();
    return entry;
  }
  /** The first, the one that was kept, and what lies between, as far as there is room. */
  choice(rounds, pick) {
    const all = rounds.filter((r) => r.picture), must = [all[0], all.find((r) => r.n === pick)].filter(Boolean);
    return [...new Set([...must, ...all.slice().reverse()])].slice(0, PICTURES);
  }
  picture(id, { n, picture: file }) {
    try {
      const small = this.shrink(file, SIDE), ext = small ? 'jpg' : path.extname(file).slice(1).toLowerCase() || 'png';
      const to = path.join(this.dir, `${id.replace(/[^\w-]/g, '')}-${this.now().toString(36)}-${n}.${ext}`);
      fs.mkdirSync(this.dir, { recursive: true });
      if (small) fs.writeFileSync(to, Buffer.from(small.split(',')[1], 'base64')); else fs.copyFileSync(file, to);
      return to;
    } catch { return ''; }
  }
  wipe(v, but = []) { for (const r of v.rounds || []) if (r.picture && !but.includes(r.picture) && path.dirname(r.picture) === this.dir) try { fs.unlinkSync(r.picture); } catch {} }
  /** They keep no history from now on: what he thought of their things goes. What belongs to a thing that he made, and what they like, is known until he is closed, but no longer written down. */
  withdraw() {
    const gone = this.verdicts.filter((v) => v.where !== 'made');
    const said = [...this.verdicts, ...this.notes].some((x) => !x.passing);
    this.verdicts = this.verdicts.filter((v) => v.where === 'made');
    gone.forEach((v) => this.wipe(v));
    for (const v of this.verdicts) { this.wipe(v); for (const r of v.rounds || []) r.picture = ''; }
    for (const x of [...this.verdicts, ...this.notes]) x.passing = true;
    if (said) this.save();
  }
  drop(id) {
    const v = this.get(id);
    if (!v) return false;
    this.verdicts = this.verdicts.filter((x) => x !== v);
    this.wipe(v);
    this.save();
    return true;
  }

  // --- what they like -----------------------------------------------------------------------------------
  hear(text, kind) {
    const had = new Set(this.notes), next = keep(this.notes, text, kind, this.now());
    if (!next) return null;
    // Only what is new in it is of today: what was kept before they switched the history off is kept.
    this.notes = this.unsaid() ? next.map((n) => (had.has(n) ? n : { ...n, passing: true })) : next;
    this.save();
    return this.notes[0];
  }
  taste(kind) { return forKind(this.notes, kind); }
  forget(id) {
    if (id === 'manner') { const had = !!this.manner; this.manner = null; this.save(); return had; }
    const had = this.notes.length;
    this.notes = this.notes.filter((n) => n.id !== id);
    if (had !== this.notes.length) this.save();
    return had !== this.notes.length;
  }
  write(manner) { this.manner = manner; this.save(); }
}

module.exports = { Kept, MOST };
