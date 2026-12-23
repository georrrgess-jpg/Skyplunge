'use strict';
// What talking like on the phone may cost in a day. It is kept on disk, so that starting
// Bob anew does not start the day anew.
const fs = require('fs');
const { writeSync } = require('../safe-file');
const { PER_MINUTE } = require('./line');

const NEAR = 0.8; // of the day's money: time to say so
const today = (at) => new Date(at).toLocaleDateString('sv');

class Allowance {
  /** @param limit () => dollars a day */
  constructor(file, limit, now = Date.now) {
    Object.assign(this, { file, limit, now });
    this.kept = { day: '', usd: 0, warned: false, offered: false, asked: 0 };
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      for (const [k, v] of Object.entries(this.kept)) if (typeof saved?.[k] === typeof v) this.kept[k] = saved[k];
    } catch {}
    if (!(this.kept.usd >= 0)) this.kept.usd = 0;
  }

  /** What was spent today. After midnight it is a new day. */
  day() {
    const day = today(this.now());
    if (this.kept.day !== day) Object.assign(this.kept, { day, usd: 0, warned: false });
    return this.kept;
  }

  /** @param open what the line that is open now has cost and is not in here yet */
  left(open = 0) {
    return Math.max(0, this.limit() - this.day().usd - open);
  }

  minutes(open = 0) {
    return this.left(open) / PER_MINUTE;
  }

  spend(usd) {
    this.day().usd += usd;
    this.save();
  }

  /** Is it time to say that the day's money runs out? Only once a day. */
  near(open = 0) {
    return !this.day().warned && this.left(open) <= this.limit() * (1 - NEAR);
  }

  mark(patch) {
    Object.assign(this.day(), patch);
    this.save();
  }

  save() {
    try {
      writeSync(this.file, JSON.stringify(this.kept));
    } catch (e) {
      console.error('Could not note what talking cost:', e.message);
    }
  }
}

module.exports = { Allowance };
