'use strict';
// Whether Windows still tells Bob what the mouse does. A hook that has answered too late a few times is dropped without a
// word. The pointer gives it away: it has moved and nothing was heard of it, twice in a row, since once may be a program
// that has put it somewhere else.
const EVERY_MS = 1000;

class Watchdog {
  constructor() {
    Object.assign(this, { at: 0, was: null, calls: 0, misses: 0 });
  }

  /** @param p where the pointer is  @param calls how often the hook was asked so far  @returns whether it has to be set again */
  lost({ x, y }, calls, now) {
    if (now - this.at < EVERY_MS) return false;
    const moved = !!this.was && (this.was.x !== x || this.was.y !== y), deaf = calls === this.calls;
    Object.assign(this, { at: now, was: { x, y }, calls });
    if (!deaf) this.misses = 0; // where nothing has moved nothing can be told
    else if (moved) this.misses++;
    if (this.misses < 2) return false;
    this.misses = 0;
    return true;
  }
}

module.exports = { Watchdog, EVERY_MS };
