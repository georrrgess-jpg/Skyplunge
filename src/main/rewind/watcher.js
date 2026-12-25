'use strict';
// Notes down what is in front: its title, its address or file, and the first words of pages and documents. No
// pictures and no keys. Whatever cannot be shown to be all right is left out: a page counts only once the
// browser's own history has it too, and there a private window never leaves a trace.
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
const READS = /^(?:winword|excel|powerpnt|notepad|acrobat|acrord32|sumatrapdf|foxit\w*|onenote|obsidian)$/; // of others only the title is kept, as in a chat the words are somebody else's too
const OWN = /^(?:bob|electron)$/;

/** The names in "Slack, reddit.com" that they do not want in it. */
const skips = (text) => String(text || '').toLowerCase().split(/[,;\n]+/).map((s) => s.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')).filter(Boolean);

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
    this.timer = this.prover = this.current = null;
    this.pending = [];
    this.proven.clear();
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
    if (this.paused || !this.may() || this.idle() > 120) return void (this.current = null);
    const w = this.input.listWindows().find((x) => x.front);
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
      return this.keep(what, c.from, at);
    }
    this.keep(c.what, Math.max(c.from, before), at);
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
    if (bar.hidden) return 'no';
    const shown = bar.address.trim(), url = cleanUrl(/^https?:/i.test(shown) ? shown : `https://${shown}`);
    if (!/^(?:https?:\/\/)?[^\s/]+\.[^\s/]+(?:[/?#]\S*)?$/i.test(shown) || !url || this.left(w, url)) return 'no';
    const text = await this.words(w, true), after = await Promise.resolve(this.uia.address(w.id, this.input.windowInfo(w.id))).catch(() => null);
    if (after?.address !== bar.address || after.hidden) return null; // the words may be those of another page
    return { kind: 'page', app, title, url, shown, browser, text };
  }

  async words(w, page) {
    const text = await Promise.resolve(this.uia.text(w.id, { page })).catch(() => '');
    return blot(String(text || '').slice(0, LETTERS * 3).replace(/\s+/g, ' ').trim()).slice(0, LETTERS);
  }

  keep(what, from, to) {
    if (what.kind !== 'page') return void (this.store.add(what, from, to), this.emit('kept'));
    const whole = this.proven.get(what.shown);
    if (whole) return void (this.store.add({ ...what, url: whole }, from, to), this.emit('kept'));
    const p = this.pending.find((x) => x.what.shown === what.shown);
    if (p) p.spans.at(-1)[1] >= from - 1 ? (p.spans.at(-1)[1] = to) : p.spans.push([from, to]);
    else this.pending.push({ what, spans: [[from, to]], tries: 0 });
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
        const { seen, read } = await this.lookUp({ files: this.filesOf(browser), titles: [], urls: [...new Set(mine.map((p) => p.what.shown))] });
        read ? this.unproven.delete(browser) : this.unproven.add(browser);
        for (const p of mine) {
          const url = cleanUrl(seen.get(p.what.shown) || '');
          if (!this.pending.includes(p)) continue; // forgotten meanwhile
          if (url) {
            this.proven.set(p.what.shown, url);
            for (const [a, b] of p.spans) this.store.add({ ...p.what, url }, a, b);
          }
          if (url || (!now && ++p.tries >= 2)) this.pending.splice(this.pending.indexOf(p), 1);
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
    this.current = null;
  }
}

module.exports = { Watcher, skips, DWELL_MS, LOOK_MS };
