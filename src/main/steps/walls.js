'use strict';
// The same thing in the way, again. After the first go he has two more, by other ways; then he leaves it and says plainly what is
// in the way, instead of trying the same obstacle in ever new words. It is the same one when the same thing does not work for the
// same reason: another message, box or page means that he has got somewhere.
const { plain, short } = require('../outline');

const TRIES = 3; // the first go and two others

const targetOf = (cmd) => {
  const what = cmd.names?.[0] ?? cmd.label ?? cmd.name ?? cmd.target ?? cmd.range ?? cmd.at ?? '';
  return typeof what === 'string' ? what : '';
};

class Walls {
  constructor() {
    this.hits = new Map();
    this.last = null;
    this.met = false; // there was one, so the count of tries has been cut short
  }

  /** A step did not work. @param why the error, which tells what is there instead */
  hit(cmd, why) {
    const what = targetOf(cmd) || cmd.op, key = `${plain(what)}|${plain(why).replace(/\d+/g, '#').slice(0, 160)}`, times = (this.hits.get(key) || 0) + 1;
    this.hits.set(key, times);
    this.last = { what: short(what, 60), times, key };
  }

  /** What he has now tried often enough, once, or null. */
  over() {
    const { last } = this;
    this.last = null;
    if (!last || last.times < TRIES) return null;
    this.hits.delete(last.key);
    this.met = true;
    return last;
  }
}

module.exports = { Walls, TRIES };
