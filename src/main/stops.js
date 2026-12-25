'use strict';
// How somebody talks, as far as it matters for telling when they are done: how long they usually stop inside a
// sentence, and how often. Learned quietly on this PC, as three numbers. No sound and no words are kept.
const fs = require('fs');

const LEAST = 150, MOST = 2600; // ms. Shorter is between two words, longer was something else
const USUAL = 420; // until he knows better
const OFTEN = 0.12; // whoever stops in fewer sentences than that is not made to wait for it
const HIGH = 0.75; // of four stops, three are to fit in
const SAVE_MS = 5000;

class Stops {
  constructor(file = '') {
    this.file = file;
    Object.assign(this, { long: Math.log(USUAL), often: 0.25, seen: 0 });
    try {
      const { long, often, seen } = JSON.parse(fs.readFileSync(file, 'utf8'));
      if ([long, often, seen].every(Number.isFinite) && long > Math.log(LEAST) && long < Math.log(MOST) && often >= 0 && often <= 1) Object.assign(this, { long, often, seen });
    } catch {} // the first time
  }

  /** They stopped for so long, and went on. @param cut he had already begun by then */
  stopped(ms, cut = false) {
    if (!(ms >= LEAST && ms <= MOST)) return;
    const x = Math.log(ms), step = Math.max(0.09, 0.5 / (1 + this.seen / 4));
    this.long += step * (cut ? 1.6 : 1) * (x > this.long ? HIGH * Math.min(1, 2 * (x - this.long) + 0.3) : (HIGH - 1) * Math.min(1, this.long - x + 0.3));
    this.seen++;
    this.paused = true;
  }

  /** A request is over, with a stop in it or without. */
  over() {
    this.often += 0.12 * ((this.paused ? 1 : 0) - this.often);
    this.paused = false;
    this.save();
  }

  /** How long to give them when nothing else tells, in ms; 0 for somebody who talks straight on. */
  get usual() {
    if (this.often < OFTEN) return 0;
    return Math.min(MOST, Math.exp(this.long) * Math.min(1, 0.55 + this.often));
  }

  save() {
    if (!this.file) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.write(), SAVE_MS);
    this.timer.unref?.();
  }

  write() {
    clearTimeout(this.timer);
    if (!this.file) return;
    const { long, often, seen } = this, round = (n) => Math.round(n * 1000) / 1000;
    try {
      fs.writeFileSync(this.file, JSON.stringify({ long: round(long), often: round(often), seen }));
    } catch {} // then he learns it again
  }
}

module.exports = { Stops, USUAL };
