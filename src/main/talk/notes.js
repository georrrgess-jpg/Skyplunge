'use strict';
// What he has found out about one sentence, kept until he does something about it. Before a sentence is acted on, several places
// ask the same skills about the same words: whether it is over, whether it was for him, whether it is two things, and at last who
// takes it. Nearly all of them say no each time, and that was half of the work on a sentence. A "no" is therefore kept, together
// with what the skill looked at to say it: it counts for the next one only as long as that is the same.
// A yes is never kept. It carries what is to be done, and is made anew for the moment in which it is done.

const LIVES_MS = 2500; // no sentence is waited for longer than this; afterwards the world may be another
const MOST = 60; // answers a skill, for a dictation with many sentences

class Notes {
  /** @param stands () => what an answer may depend on beside the words: the window in front, whether a job is running, ... */
  constructor(stands) {
    Object.assign(this, { stands, on: false, at: 0, as: null, noes: new Map(), facts: new Map(), doubles: new WeakMap(), part: false });
  }
  // `part`: the same words are looked at as a part of a wish, where nobody looks for several wishes in them. What is a no there is none for the whole.

  /** A sentence begins to be dealt with. @param same it goes on being: after a wait, or on its way to being done */
  open(same = false) {
    if (same && this.on && Date.now() - this.at < LIVES_MS) return;
    this.clear();
    Object.assign(this, { on: true, at: Date.now(), as: null });
  }

  /** Something has been done, or it is about something else now. */
  close() {
    this.on = false;
    this.clear();
  }

  /** What was found before counts no more once anything around has changed. */
  settle() {
    if (!this.on) return;
    if (Date.now() - this.at >= LIVES_MS) return this.close();
    const now = this.stands();
    if (this.as && now.some((x, i) => x !== this.as[i])) this.clear();
    this.as = now;
  }

  clear() {
    this.noes.clear();
    this.facts.clear();
  }

  /** The same for what he has read in the words himself. */
  fact(id, find) {
    this.settle();
    if (!this.on) return find();
    if (this.part) id = `part ${id}`;
    if (!this.facts.has(id)) {
      const found = find();
      if (!this.on) return found;
      this.facts.set(id, found);
    }
    return this.facts.get(id);
  }

  /** skill.match(text, about), or the no from a moment ago. */
  ask(skill, text, about = {}) {
    if (!this.on || skill.fickle) return skill.match(text, about);
    let mine = this.noes.get(skill);
    if (!mine) this.noes.set(skill, (mine = new Map()));
    const key = this.part ? `part ${text}` : text, had = mine.get(key);
    if (had?.some(({ looked, size }) => looked.every(([k, v]) => about[k] === v) && (!size || size === Object.keys(about).length))) return null;
    const looked = [], seen = new Set();
    let whole = false;
    const watched = new Proxy(about, {
      get(o, k) {
        if (!seen.has(k)) seen.add(k), looked.push([k, o[k]]);
        return o[k];
      },
      has(o, k) {
        if (!seen.has(k)) seen.add(k), looked.push([k, o[k]]);
        return k in o;
      },
      ownKeys(o) { whole = true; return Reflect.ownKeys(o); }, // it hands them on, whatever they are
    });
    const found = skill.match(text, watched);
    if (found) return found;
    // A question that is asked back ("is something else going on?") may be answered otherwise the next time.
    if (looked.some(([, v]) => typeof v === 'function')) return found;
    const note = { looked, size: whole ? Object.keys(about).length : 0 };
    if (had) had.length < 6 && had.push(note);
    else if (mine.size < MOST) mine.set(key, [note]);
    return found;
  }

  /** The skill for those who ask it by themselves. */
  double(skill) {
    let it = this.doubles.get(skill);
    if (!it) this.doubles.set(skill, (it = Object.create(skill, { match: { value: (text, about) => this.ask(skill, text, about) } })));
    return it;
  }
}

module.exports = { Notes };
