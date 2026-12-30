'use strict';
// Notes down what is in front: its title, its address or file, and the first words of pages and documents. No
// pictures and no keys. Whatever cannot be shown to be all right is left out: a page counts only once the
// browser's own history has it too, and there a private window never leaves a trace. The same page may be in the
// history from another day, though, so each window has to prove itself first: by one page that was opened while the
// window was in front. A window never turns from an ordinary one into a private one, so once is enough.
const path = require('path');
const EventEmitter = require('events');
const { isBrowser } = require('../apps');
const { blot } = require('../memory/secrets');
const { cleanUrl, openTitle, forbidden, hostOf } = require('../spaces/safe');
const { bare } = require('../spaces/history');
const { NAMES, KEYS, NOBODY, pageTitle, UNSAVED } = require('../spaces/look');

const LOOK_MS = 3000;
const DWELL_MS = 5000; // what is only flicked past is not worth keeping
const PROVE_MS = 5 * 60e3; // reading a browser's history is work for the disk
const FRESH_MS = 20e3; // a browser takes this long to write a page into its history
const LETTERS = 1200;
const PENDING = 200;
const SLACK_MS = LOOK_MS + 1000; // between two looks a window can have come to the front, and a page been opened in it
const READS = /^(?:winword|excel|powerpnt|notepad|acrobat|acrord32|sumatrapdf|foxit\w*|onenote|obsidian)$/; // of others only the title is kept, as in a chat the words are somebody else's too
const OWN = /^(?:bob|electron)$/;

/** The names in "Slack, reddit.com" that they do not want in it. */
const skips = (text) => String(text || '').toLowerCase().split(/[,;\n]+/).map((s) => s.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(Boolean);

const windowKey = (w) => `${w.id} ${w.exe || ''}`;

class Watcher extends EventEmitter {
  /**
   * @param deps { store, input, uia, lookUp, filesOf, fileOf(window) => a path or '', skip(): the text of the setting,
   *               may(): whether he may look now, idle(): seconds since they touched anything, now }
   */
  constructor(deps) {
    super();
    Object.assign(this, { fileOf: async () => '', skip: () => '', may: () => true, idle: () => 0, now: Date.now }, deps);
    this.pending = []; // pages that the browser's history has not confirmed yet
    this.proven = new Map(); // address in the bar → whole address, or null when it is not in the history
    this.unproven = new Set(); // browsers whose history can't be read
    this.ordinary = new Set(); // windows of browsers that have proven to be no private ones
    this.ahead = null; // the window in front: { id, since, at }
    this.current = null;
    this.pausedUntil = 0;
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.look().catch((e) => console.error('Rewind:', e.message)), LOOK_MS);
    this.prover = setInterval(() => this.prove().catch((e) => console.error('Rewind:', e.message)), PROVE_MS);
    this.timer.unref?.();
    this.prover.unref?.();
  }

  stop() {
    clearInterval(this.timer);
    clearInterval(this.prover);
    this.timer = this.prover = this.current = this.ahead = null;
    this.pending = [];
    this.proven.clear();
    this.ordinary.clear();
  }

  pause(ms) {
    this.pausedUntil = ms ? this.now() + ms : 0;
    this.current = null;
  }
  get paused() {
    return this.now() < this.pausedUntil;
  }

  left(w, url = '') {
    const list = skips(this.skip()), app = (NAMES[w.exe] || w.exe || '').toLowerCase(), host = hostOf(url);
    return list.some((s) => s === app || s === (w.exe || '').toLowerCase() || (host && (host === s || host.endsWith(`.${s}`))));
  }

  async look() {
    if (this.looking) return;
    this.looking = true;
    try {
      await this.see();
    } finally {
      this.looking = false;
    }
  }

  async see() {
    const at = this.now();
    if (this.paused || !this.may() || this.idle() > 120) return void (this.current = this.ahead = null);
    const all = this.input.listWindows(), w = all.find((x) => x.front);
    this.gone(all);
    // Since when it is in front, without a gap: after one nobody knows what else was there meanwhile.
    const same = w && this.ahead?.id === w.id && at >= this.ahead.at && at - this.ahead.at <= 2 * SLACK_MS;
    this.ahead = w ? { id: w.id, since: same ? this.ahead.since : at, at } : null;
    if (!w?.title || forbidden(w) || NOBODY.test(w.exe || '') || OWN.test(w.exe || '') || !openTitle(w.title) || this.left(w)) return void (this.current = null);
    const key = `${w.id}|${bare(w.title)}`;
    if (this.current?.key !== key || at < this.current.last) return void (this.current = { key, from: at, last: at, what: null, tries: 0 });
    const c = this.current, before = c.last;
    c.last = at;
    if (c.no) return;
    if (!c.what) {
      if (at - c.from < DWELL_MS) return;
      const what = await this.read(w);
      if (this.current !== c || this.input.listWindows().find((x) => x.front)?.id !== w.id) return; // they are elsewhere by now
      if (!what) return void (++c.tries >= 3 && (c.no = true));
      if (what === 'no') return void (c.no = true);
      c.what = what;
      return this.keep(what, c.from, at, w);
    }
    this.keep(c.what, Math.max(c.from, before), at, w);
  }

  /** The number of a window that was closed can be given to a new one, which has proven nothing. */
  gone(all) {
    const open = new Set(all.map(windowKey));
    for (const k of this.ordinary) if (!open.has(k)) this.ordinary.delete(k);
    for (const p of this.pending) if (!open.has(p.win)) p.closed = true;
  }

  /** @returns what is to be kept, 'no' when it is nobody's business, or null when it can't be told just now */
  async read(w) {
    const app = NAMES[w.exe] || w.exe || '', title = pageTitle(w.title).replace(/^(?:\(\d+\+?\)|[•●*])\s*/, '').trim().slice(0, 200);
    if (!isBrowser(w)) {
      const file = (await Promise.resolve(this.fileOf(w)).catch(() => '')) || '';
      const text = READS.test(w.exe || '') ? await this.words(w, false) : '';
      if (UNSAVED.test(title) && !text) return 'no';
      return { kind: file ? 'file' : 'window', app, title: file ? path.basename(file) : title, file, text };
    }
    const browser = KEYS[w.exe];
    if (!browser) return 'no'; // without its history nobody can say that the window is not a private one
    const bar = await Promise.resolve(this.uia.address(w.id, this.input.windowInfo(w.id))).catch(() => null);
    if (!bar) return null;
    if (bar.hidden !== false) return this.shut(w);
    const shown = bar.address.trim(), url = cleanUrl(/^https?:/i.test(shown) ? shown : `https://${shown}`);
    if (!/^(?:https?:\/\/)?[^\s/]+\.[^\s/]+(?:[/?#]\S*)?$/i.test(shown) || !url || this.left(w, url)) return 'no';
    const text = await this.words(w, true), after = await Promise.resolve(this.uia.address(w.id, this.input.windowInfo(w.id))).catch(() => null);
    if (after?.hidden) return this.shut(w);
    if (after?.address !== bar.address) return null; // the words may be those of another page
    return { kind: 'page', app, title, url, shown, browser, text };
  }

  /** It says that it is a private window, if only now: nothing that was seen in it may stay. */
  shut(w) {
    const key = windowKey(w);
    this.ordinary.delete(key);
    this.pending = this.pending.filter((p) => p.win !== key);
    return 'no';
  }

  async words(w, page) {
    const text = await Promise.resolve(this.uia.text(w.id, { page })).catch(() => '');
    return blot(String(text || '').slice(0, LETTERS * 3).replace(/\s+/g, ' ').trim()).slice(0, LETTERS);
  }

  keep(what, from, to, w) {
    if (what.kind !== 'page') return void (this.store.add(what, from, to), this.emit('kept'));
    const win = windowKey(w), whole = this.ordinary.has(win) && this.proven.get(what.shown);
    if (whole) return void (this.store.add({ ...what, url: whole }, from, to), this.emit('kept'));
    const p = this.pending.find((x) => x.win === win && !x.closed && x.what.shown === what.shown), since = this.ahead?.since ?? from, last = p?.spans.at(-1);
    if (last && last[1] >= from - 1) last[1] = to;
    else if (p) p.spans.push([from, to, since]);
    else this.pending.push({ what, win, spans: [[from, to, since]], tries: 0 });
    if (this.pending.length > PENDING) this.pending.shift();
  }

  /** Asks the browsers' histories about the pages that wait. @param now also those that were opened only a moment ago */
  async prove({ now = false } = {}) {
    if (this.proving) return this.proving;
    const waiting = this.pending.filter((p) => now || this.now() - p.spans[0][0] > FRESH_MS);
    if (!waiting.length) return;
    this.proving = (async () => {
      for (const browser of new Set(waiting.map((p) => p.what.browser))) {
        const mine = waiting.filter((p) => p.what.browser === browser);
        const { seen, visits, read } = await this.lookUp({ files: this.filesOf(browser), titles: [], urls: [...new Set(mine.map((p) => p.what.shown))], visits: mine.some((p) => !this.ordinary.has(p.win)) });
        read ? this.unproven.delete(browser) : this.unproven.add(browser);
        const still = mine.filter((p) => this.pending.includes(p)); // the others were forgotten meanwhile
        // The browser wrote it down while this window was in front, so it is this window that it was opened in.
        const own = still.filter((p) => { const at = visits?.get(p.what.shown); return at && p.spans.some(([, to, since]) => at >= since - SLACK_MS && at <= to + SLACK_MS); });
        const ordinary = new Set([...this.ordinary, ...own.map((p) => p.win)]);
        for (const p of own) if (!p.closed) this.ordinary.add(p.win);
        for (const p of still) {
          const url = cleanUrl(seen.get(p.what.shown) || ''), sure = ordinary.has(p.win);
          if (url && sure) {
            this.proven.set(p.what.shown, url);
            for (const [a, b] of p.spans) this.store.add({ ...p.what, url }, a, b);
          }
          // One that the history has only from another time waits until its window has proven itself, or is closed.
          if (url ? sure || p.closed : !now && ++p.tries >= 2) this.pending.splice(this.pending.indexOf(p), 1);
        }
      }
      if (this.proven.size > 3000) this.proven.clear();
      this.emit('kept');
    })().finally(() => (this.proving = null));
    return this.proving;
  }

  /** What waits is forgotten like the rest. */
  forget({ from = 0, host = '' } = {}) {
    this.pending = this.pending.filter((p) => (host ? hostOf(p.what.url) !== host : p.spans.at(-1)[1] < from));
    this.proven.clear();
    this.current = null;
  }
}

module.exports = { Watcher, skips, DWELL_MS, LOOK_MS };
