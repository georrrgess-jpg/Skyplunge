'use strict';
// Which pages of Bob's window were opened last: only their names and when. It fills the list at the left of the window
// and the cards on Start, so that what one uses is at hand without looking for it. It stays on this PC, goes with one
// press or one sentence (`lately` in parts/saved.js), and nothing is noted while no history is kept.
const { read, writeSync } = require('../safe-file');

const MOST = 40, SOON_MS = 3000;

class Lately {
  /** @param keeps () => whether anything may be noted down just now */
  constructor(file, keeps = () => true) {
    Object.assign(this, { file, keeps, pages: {}, timer: null });
    try {
      const { pages } = read(file) || {};
      for (const [name, at] of Object.entries(pages || {})) if (/^\w{1,30}$/.test(name) && Number.isFinite(at) && at > 0) this.pages[name] = at;
    } catch {} // then it begins anew
  }

  touch(page, at = Date.now()) {
    if (!this.keeps()) return;
    this.pages[page] = at;
    this.pages = Object.fromEntries(Object.entries(this.pages).sort(([, a], [, b]) => b - a).slice(0, MOST));
    this.timer ||= setTimeout(() => this.save(), SOON_MS);
    this.timer.unref?.();
  }

  /** { page: when } */
  view() {
    return this.keeps() ? { ...this.pages } : {};
  }

  forget() {
    this.pages = {};
    this.save();
  }

  save() {
    clearTimeout(this.timer);
    this.timer = null;
    try {
      writeSync(this.file, JSON.stringify({ pages: this.pages }));
    } catch (e) {
      console.error('Could not note which pages were opened:', e.message);
    }
  }
}

module.exports = { Lately };
