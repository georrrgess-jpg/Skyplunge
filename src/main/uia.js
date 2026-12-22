'use strict';
const path = require('path');
const { Worker } = require('worker_threads');
const { Outline, PRESSABLE } = require('./outline');

// Also worth clicking when they carry the name asked for: check box, combo box, edit box,
// list item, radio button, tab, text, tree item, picture, group and custom parts of web pages.
const CLICKABLE = new Set([...PRESSABLE, 50002, 50003, 50004, 50007, 50013, 50019, 50020, 50024, 50006, 50025, 50026]);

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const OUTLINE_MS = 250; // what a step will wait for the list of things on screen
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Uia {
  /** @param slow true for the second worker, which does the long searches so that safety checks never queue behind them */
  constructor({ slow = false } = {}) {
    this.pending = new Map();
    this.next = 1;
    this.ready = false;
    this.scout = slow ? this : new Uia({ slow: true });
    this.desk = process.platform === 'win32' ? require('./input/win32') : null; // knows windows and their menus
    if (process.platform === 'win32') this.spawn();
  }

  spawn() {
    this.ready = false;
    const worker = new Worker(path.join(__dirname, 'uia-worker.js'));
    this.worker = worker;
    worker.on('message', (m) => {
      if (m.id === undefined) {
        if (this.worker === worker) this.ready = m.ready;
        return;
      }
      this.pending.get(m.id)?.(m.result);
    });
    worker.on('error', (e) => {
      console.error('UI Automation is unavailable:', e.message);
      if (this.worker === worker) this.ready = false;
    });
    worker.unref();
  }

  ask(msg, timeout = 180) {
    if (!this.ready) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = this.next++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(null);
        // A hung app is blocking the worker. Start a new one; the old one ends once it gets free.
        const stuck = this.worker;
        stuck.once('message', () => stuck.terminate());
        this.spawn();
      }, timeout);
      this.pending.set(id, (r) => {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(r);
      });
      this.worker.postMessage({ id, ...msg });
    });
  }

  /** For the safety checks: a worker that is restarting gets a moment, and a check that got no answer a second try. */
  async sure(msg) {
    for (let i = 0; i < 2; i++) {
      for (let k = 0; k < 20 && this.worker && !this.ready; k++) await sleep(25);
      const r = await this.ask(msg);
      if (r || !this.worker) return r;
    }
    return null;
  }

  /** What is at a physical pixel: { name, type, x, y, w, h, button? }, or null. Asking twice at once costs one answer. */
  at(x, y) {
    const spot = `${Math.round(x)},${Math.round(y)}`;
    if (this.looking?.spot !== spot) {
      const answer = this.sure({ kind: 'point', x: Math.round(x), y: Math.round(y) });
      const looking = (this.looking = { spot, answer });
      const forget = () => this.looking === looking && (this.looking = null);
      answer.then(forget, forget);
    }
    return this.looking.answer;
  }

  /** Name of the pressable thing at a physical pixel, or '' */
  async nameAt(x, y) {
    const r = await this.at(x, y);
    return (r && (PRESSABLE.has(r.type) ? r.name : r.button)) || '';
  }

  /** Name of the focused thing if Enter would press it, or '' */
  async focusedName() {
    const r = await this.sure({ kind: 'focus' });
    return r && PRESSABLE.has(r.type) ? r.name || '' : '';
  }

  /** Browser tabs, or [] when they can't be read in time. */
  async tabs(hwnd, info) {
    const r = await this.scout.ask({ kind: 'tabs', hwnd, bottom: info.y + 64 * info.scale }, 900);
    // Chrome tells more than the title there.
    return Array.isArray(r) ? r.map((t) => ({ ...t, name: t.name.replace(/ - (?:High memory usage|Memory usage|Inactive tab|Audio playing|Audio muted|Part of (?:unnamed )?group)\b.*$/i, '') })) : [];
  }

  /**
   * Everything on screen in a window that one can press or type in, as an
   * Outline: { items: [{ id, name, type, x, y, w, h, value?, on?, focused? }], text(shot, toShot) },
   * x and y being the middle in physical pixels. What a dialog or menu holds comes first.
   * @returns null when the program does not say so in time, which must never hold anything up
   */
  async outline(hwnd, { max = 120, patience = OUTLINE_MS } = {}) {
    const { scout } = this;
    if (!scout.ready || !hwnd) return null;
    // A program that took far too long a moment ago is not asked at every step.
    if (this.heavy?.hwnd === hwnd && Date.now() < this.heavy.until && patience <= OUTLINE_MS) return null;
    if (this.taking?.hwnd !== hwnd) {
      const taking = (this.taking = { hwnd });
      taking.answer = this.takeOutline(hwnd, max).catch((e) => void console.error('No outline:', e.message));
      taking.answer.then(() => this.taking === taking && (this.taking = null));
    }
    return Promise.race([this.taking.answer, sleep(patience).then(() => null)]);
  }

  async takeOutline(hwnd, max) {
    const at = Date.now(), { desk } = this;
    const box = desk.windowInfo(hwnd), exe = desk.exeOfWindow(hwnd), browser = BROWSER.test(exe);
    const raw = await this.scout.ask({
      kind: 'outline',
      hwnd,
      popups: desk.popupsOver(hwnd),
      words: !browser && (box.width * box.height) / box.scale ** 2 < 6e5, // a message box means little without its words
      rows: exe !== 'excel', // each cell is one; `cell` is for those
    }, 2500);
    if (Date.now() - at > 800) this.heavy = { hwnd, until: Date.now() + 8000 };
    if (!Array.isArray(raw)) return null;
    const outline = new Outline(raw, { hwnd, at, box, browser, max, onShown: (o) => (this.numbered = o) });
    // A browser gets its pages ready for this only once it is asked. Until then there are just its own buttons.
    if (browser && !outline.items.some((r) => !r.frame)) return null;
    return (this.seen = outline);
  }

  /** The windows to search: menus and lists that lie on top first. */
  layers(hwnd) {
    return [...(this.desk?.popupsOver(hwnd) || []), hwnd];
  }

  /**
   * The thing in a window that goes by one of these names, tried in order.
   * @returns the one match, null when there is none, or { many: n } when it isn't clear which.
   *          One with `away` set has to be scrolled to first.
   */
  async find(hwnd, names, { exact = false } = {}) {
    const all = await this.scout.ask({ kind: 'named', hwnds: this.layers(hwnd), names, partly: !exact }, 1500);
    if (!Array.isArray(all)) return null;
    for (const seen of [all.filter((e) => !e.away), all.filter((e) => e.away)]) {
      for (const partly of exact ? [false] : [false, true]) {
        for (const wanted of names) {
          const name = wanted.toLowerCase();
          // Half a name is only good enough for a real button.
          const hits = seen.filter((e) => (partly ? PRESSABLE.has(e.type) && e.name.length < 60 && e.name.toLowerCase().includes(name) : CLICKABLE.has(e.type) && e.name.toLowerCase() === name));
          if (!hits.length) continue;
          // A button and the text inside it are one thing.
          hits.sort((a, b) => PRESSABLE.has(b.type) - PRESSABLE.has(a.type));
          const apart = hits.filter((e, i) => !hits.slice(0, i).some((o) => Math.abs(o.x - e.x) <= o.w / 2 + 2 && Math.abs(o.y - e.y) <= o.h / 2 + 2));
          const best = apart.filter((e) => PRESSABLE.has(e.type));
          if (best.length === 1 || apart.length === 1) return { ...(best[0] || apart[0]), wanted };
          return { many: apart.length, wanted };
        }
      }
    }
    return null;
  }

  /** Whether anything in view carries one of these texts, whatever kind of thing it is. */
  async sees(hwnd, names) {
    const all = await this.scout.ask({ kind: 'named', hwnds: this.layers(hwnd), names, partly: true }, 1500);
    return Array.isArray(all) && all.some((e) => !e.away);
  }

  /**
   * Does something to one thing without the mouse.
   * @param how 'scroll' to bring it into view, 'focus' to put the cursor in it, 'press' when the mouse can't get at it
   * @returns how it was done, '' when it can't, null when the program does not answer, as it may have opened a dialog
   */
  act(hwnd, { name, type, x, y }, how) {
    return this.scout.ask({ kind: 'act', hwnds: this.layers(hwnd), target: { name, type, x, y }, how }, 1500);
  }

  /** The text of a page, document or terminal, or '' when the program doesn't share it. */
  async text(hwnd, { tail = false } = {}) {
    const r = await this.scout.ask({ kind: 'text', hwnd, tail }, 3000);
    return typeof r === 'string' ? r.replace(/\ufffc/g, '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
  }

  /** What has the keyboard, as { name, type, x, y, w, h, password }, or null when Windows can't say. @param value also what is written in it */
  focused({ value = false } = {}) {
    return this.ask({ kind: 'focus', value });
  }

  /** true, false, or null when Windows can't say. */
  async focusedIsEditable() {
    const r = await this.ask({ kind: 'focus' });
    if (!r || !r.type) return null;
    return r.type === 50004 ? !r.password : r.type === 50030 ? null : false; // edit box, document
  }

  async focusedIsPassword() {
    const r = await this.sure({ kind: 'focus' });
    return !!r?.password;
  }
}

module.exports = { Uia };
