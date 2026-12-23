'use strict';
// Goes through the scans and pictures of the library while nobody is at the PC, page by page,
// so that "What does my lease say about pets?" is answered from a paper that was only photographed.
const { layout, worth } = require('./layout');

const EVERY_MS = 30e3; // between two looks at whether it may
const AWAY_S = 60; // so long nobody has touched the PC
const PAGES = 40; // of one document
const ROUND = 400; // pages in one go; the rest of a large collection comes the next time they are away
const REST = 0.6; // of the time a page took, so that the fan stays quiet
// Whoever photographs these wants them safe, not quoted.
const KEEP_OUT = /\b(?:recovery (?:codes?|keys?|phrase)|backup codes?|seed phrase|private key|wiederherstellungs(?:code|schlüssel))\b/i;
const GONE = new Set(['busy', 'slow', 'gone']); // worth another try some other day

class Background {
  /** @param deps { library, reader, idle() seconds, may() whether Bob and the PC have time, sleep } */
  constructor({ library, reader, idle, may = () => true, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    Object.assign(this, { library, reader, idle, may, sleep });
    this.part = null; // a document that they came back in the middle of
    this.skipped = new Set();
    this.done = 0;
  }

  start(every = EVERY_MS) {
    (this.timer = setInterval(() => this.go().catch((e) => console.error('Reading scans:', e.message)), every)).unref?.();
  }

  stop() {
    clearInterval(this.timer);
    this.closed = true;
  }

  free() {
    const { library, reader } = this;
    return !this.closed && reader.able && library.wanted() && library.status.scans > this.skipped.size && library.status.state === 'idle' && this.idle() >= AWAY_S && this.may();
  }

  /** @returns how many pages it has read */
  async go() {
    if (this.going) return 0;
    if (this.idle() < AWAY_S) this.done = 0; // they are back, so the next time is another round
    if (!this.free()) return 0;
    this.going = true;
    const from = this.done;
    try {
      await this.reader.ready().catch(() => {}); // where nothing can be read here, `able` tells it from now on
      while (this.free() && this.done < ROUND) if (!(await this.one())) break;
    } finally {
      this.going = false;
    }
    return this.done - from;
  }

  async one() {
    const f = await this.library.nextScan([...this.skipped]);
    if (!f) return false;
    const same = this.part && this.part.file === f.file && this.part.mtime === f.mtime, pages = same ? this.part.pages : new Map();
    this.part = { file: f.file, mtime: f.mtime, pages };
    const isPdf = /\.pdf$/i.test(f.file);
    for (const page of f.pages.slice(0, PAGES)) {
      if (pages.has(page)) continue;
      if (!this.free()) return false; // the rest of it when they are gone again
      const t = Date.now();
      try {
        const { blocks, text } = layout(await this.reader.read({ file: f.file, page, calm: true, full: isPdf }));
        pages.set(page, (isPdf ? text.length > 20 : worth(text)) && !KEEP_OUT.test(text) ? blocks.map(({ text: s, head }) => ({ text: s, head })) : []);
      } catch (e) {
        if (e.code === 'none') return false;
        if (GONE.has(e.code)) return (this.skipped.add(f.file), (this.part = null), true);
        pages.set(page, []); // remembered as one without words, or it would come again every day
      }
      this.done++;
      await this.sleep((Date.now() - t) * REST);
    }
    this.part = null;
    const { file, mtime, size } = f;
    if (!(await this.library.seen({ file, mtime, size }, [...pages]))) this.skipped.add(f.file); // changed since; the next look at the folders finds it
    return true;
  }

  /** The folders have been looked at again, so what was in the way may be gone. */
  again() {
    if (!this.going) this.skipped.clear();
  }
}

module.exports = { Background, PAGES, AWAY_S };
