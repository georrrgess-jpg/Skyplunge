'use strict';
// The hidden page with the canvas (renderer/darkroom.js), from the side of the main process: starts it when it is
// needed, asks it for one thing at a time, and lets it go when nobody has asked for a while.
const IDLE_MS = 45e3;
const SLOW_MS = 60e3;
const WHY = { unreadable: 'I can’t read what is in it', locked: 'it is locked with a password', large: 'it is too large for me', under: 'it can’t be made that small' };

class Darkroom {
  /** @param makeWindow, send, listen as in parts.js */
  constructor({ makeWindow, send, listen }) {
    Object.assign(this, { makeWindow, send, win: null, jobs: new Map(), count: 0, last: Promise.resolve() });
    listen(() => this.win, 'canvas:darkready', () => this.ready?.());
    listen(() => this.win, 'canvas:darkdone', ({ job, value, error }) => {
      const j = this.jobs.get(job);
      this.jobs.delete(job);
      if (error === undefined) j?.resolve(value);
      else j?.reject(Object.assign(new Error(WHY[error] || error), { code: error, said: Object.hasOwn(WHY, error) }));
    });
    for (const n of ['picture', 'photo', 'piece', 'shrink', 'pdfopen', 'pdfpage', 'pdfdots', 'pdfwords', 'pdfclose']) this[n] = (args) => this.ask(n, args);
  }

  open() {
    if (this.win && !this.win.isDestroyed()) return this.loaded;
    const win = (this.win = this.makeWindow('darkroom', { width: 200, height: 200, skipTaskbar: true, focusable: false }));
    win.webContents.on('render-process-gone', () => {
      if (this.win !== win) return;
      this.end('it is too large for the memory of this PC');
    });
    return (this.loaded = new Promise((resolve, reject) => {
      const late = setTimeout(() => (this.win === win && this.end('failed'), reject(new Error('the page for pictures did not start'))), 20e3);
      this.ready = () => (clearTimeout(late), resolve());
    }));
  }

  /** Starts it before it is needed, while they are still speaking. */
  warm() {
    if (this.win) return;
    Promise.resolve().then(() => this.open()).catch(() => {});
    this.rest();
  }

  rest() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.end('over'), IDLE_MS);
    this.idle.unref?.();
  }

  /** One after the other: two large pictures at once would only take the memory twice. */
  ask(name, args) {
    const mine = this.last.then(() => this.now(name, args));
    this.last = mine.catch(() => {});
    return mine;
  }

  async now(name, args) {
    await this.open();
    clearTimeout(this.idle);
    try {
      return await new Promise((resolve, reject) => {
        const job = ++this.count, late = setTimeout(() => this.end('it took too long'), SLOW_MS);
        const over = (fn) => (v) => (clearTimeout(late), fn(v));
        this.jobs.set(job, { resolve: over(resolve), reject: over(reject) });
        this.send(this.win, 'canvas:darkroom', { job, name, args });
      });
    } finally {
      this.rest();
    }
  }

  end(why = 'over') {
    clearTimeout(this.idle);
    const { win } = this;
    this.win = null;
    for (const j of this.jobs.values()) j.reject(Object.assign(new Error(why), { said: true }));
    this.jobs.clear();
    if (win && !win.isDestroyed()) win.destroy();
  }
}

module.exports = { Darkroom };
