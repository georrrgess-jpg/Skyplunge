'use strict';
// How often something was pressed that has keys of its own, and whether its card may be shown. Kept per thing: the day, how
// often on that day and in all, the days on which its card was shown, and how often its keys were used after that. The program
// and the thing are told by our own table (../know/shortcuts.js), so no word of theirs can get in here.
const { read, write } = require('../safe-file');
const { byId } = require('../know/shortcuts');

const OFTEN = 5; // times in one day
const MOST_SHOWN = 2; // ignored so often, never again
const READING_S = 3; // that a card takes to read, which is taken off what it saves

const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

class Counts {
  /** @param file to keep them in, or '' */
  constructor({ file = '', now = Date.now } = {}) {
    Object.assign(this, { file, now, uses: {}, last: '', since: '' });
    let kept = null;
    try { kept = file ? read(file) : null; } catch {} // none yet
    const whole = (n) => (Number.isInteger(n) && n >= 0 ? n : 0), day = (d) => (/^\d{4}-\d\d-\d\d$/.test(d) ? d : '');
    if (kept && typeof kept === 'object') {
      this.last = day(kept.last);
      this.since = day(kept.since);
      for (const [id, u] of Object.entries(kept.uses || {})) if (byId(id) && u) this.uses[id] = { day: day(u.day), n: whole(u.n), all: whole(u.all), shown: whole(u.shown), keys: whole(u.keys), off: !!u.off };
    }
  }

  save() {
    if (!this.file) return;
    try { write(this.file, JSON.stringify({ last: this.last, since: this.since, uses: this.uses })); } catch (e) { console.error('Quicker ways:', e.message); }
  }

  of(id) {
    return (this.uses[id] ||= { day: '', n: 0, all: 0, shown: 0, keys: 0, off: false });
  }

  /** It was done the long way once more. @returns whether its card is due */
  pressed(id) {
    if (!byId(id)) return false;
    const u = this.of(id), today = dayOf(this.now());
    this.since ||= today;
    if (u.day !== today) Object.assign(u, { day: today, n: 0 });
    u.n++;
    u.all++;
    this.save();
    return this.due(id);
  }

  due(id) {
    const u = this.uses[id], today = dayOf(this.now());
    return !!u && u.day === today && u.n >= OFTEN && !u.off && !u.keys && u.shown < MOST_SHOWN && this.last !== today;
  }

  shown(id) {
    this.of(id).shown++;
    this.last = dayOf(this.now());
    this.save();
  }

  /** Its keys were used. @returns whether that was the first time */
  used(id) {
    const u = this.of(id);
    u.keys++;
    this.save();
    return u.keys === 1;
  }

  never(id) {
    this.of(id).off = true;
    this.save();
  }

  /** What a card was shown for: only the keys of these are looked for. */
  taught(program = '') {
    return Object.entries(this.uses).filter(([id, u]) => u.shown && (!program || byId(id).program === program)).map(([id]) => byId(id));
  }

  /** For the page. Seconds are from the table, times what was counted, less the reading of the cards. */
  view() {
    const items = Object.entries(this.uses).map(([id, u]) => {
      const { program, keys, does, saves } = byId(id);
      return { id, program, keys, does, saves, times: u.all, used: u.keys, cards: u.shown, saved: Math.max(0, Math.round((u.keys * saves - u.shown * READING_S) * 10) / 10), could: Math.round(u.all * saves), state: u.keys ? 'learned' : u.off || (u.shown >= MOST_SHOWN) ? 'left' : u.shown ? 'shown' : 'seen' };
    });
    const sum = (f) => items.reduce((n, i) => n + f(i), 0);
    return { items: items.sort((a, b) => b.used - a.used || b.times - a.times), since: this.since, saved: Math.max(0, Math.round(sum((i) => i.used * i.saves) - READING_S * sum((i) => i.cards))), learned: items.filter((i) => i.state === 'learned').length };
  }

  get any() {
    return Object.keys(this.uses).length > 0;
  }

  drop(id) {
    const was = this.uses[id];
    delete this.uses[id];
    this.save();
    return was;
  }

  back(id, u) {
    if (byId(id) && u) this.uses[id] = u;
    this.save();
  }

  forget() {
    Object.assign(this, { uses: {}, last: '', since: '' });
    this.save();
  }
}

module.exports = { Counts, OFTEN, MOST_SHOWN, READING_S, dayOf };
