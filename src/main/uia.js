'use strict';
const path = require('path');
const { Worker } = require('worker_threads');

// UIA control types that a person would press: button, hyperlink, menu item, split button.
const PRESSABLE = new Set([50000, 50005, 50011, 50031]);

// Also worth clicking when they carry the name asked for: check box, combo box, edit box,
// list item, radio button, tab, text, tree item, picture, group and custom parts of web pages.
const CLICKABLE = new Set([...PRESSABLE, 50002, 50003, 50004, 50007, 50013, 50019, 50020, 50024, 50006, 50025, 50026]);

class Uia {
  /** @param slow true for the second worker, which does the long searches so that safety checks never queue behind them */
  constructor({ slow = false } = {}) {
    this.pending = new Map();
    this.next = 1;
    this.ready = false;
    this.scout = slow ? this : new Uia({ slow: true });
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
      for (let k = 0; k < 20 && this.worker && !this.ready; k++) await new Promise((r) => setTimeout(r, 25));
      const r = await this.ask(msg);
      if (r || !this.worker) return r;
    }
    return null;
  }

  /** Name of the pressable thing at a physical pixel, or '' */
  async nameAt(x, y) {
    const r = await this.sure({ kind: 'point', x: Math.round(x), y: Math.round(y) });
    return r && PRESSABLE.has(r.type) ? r.name || '' : '';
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
   * The thing in a window that goes by one of these names, tried in order.
   * @returns the one match, null when there is none, or { many: n } when it isn't clear which
   */
  async find(hwnd, names, { exact = false } = {}) {
    for (const partly of exact ? [false] : [false, true]) {
      const types = [...(partly ? PRESSABLE : CLICKABLE)];
      const all = await this.scout.ask({ kind: 'named', hwnd, names, partly, types }, 1500);
      if (!Array.isArray(all)) return null;
      // Half a name is only good enough for a real button.
      const hits = all.filter((e) => (partly ? PRESSABLE : CLICKABLE).has(e.type) && (!partly || e.name.length < 60));
      if (!hits.length) continue;
      // A button and the text inside it are one thing.
      hits.sort((a, b) => PRESSABLE.has(b.type) - PRESSABLE.has(a.type));
      const apart = hits.filter((e, i) => !hits.slice(0, i).some((o) => Math.abs(o.x - e.x) <= o.w / 2 + 2 && Math.abs(o.y - e.y) <= o.h / 2 + 2));
      const best = apart.filter((e) => PRESSABLE.has(e.type));
      if (best.length === 1 || apart.length === 1) return best[0] || apart[0];
      return { many: apart.length, wanted: hits[0].wanted };
    }
    return null;
  }

  /** Whether anything in view carries one of these texts, whatever kind of thing it is. */
  async sees(hwnd, names) {
    const all = await this.scout.ask({ kind: 'named', hwnd, names, partly: true, types: [] }, 1500);
    return Array.isArray(all) && all.length > 0;
  }

  /** The text of a page, document or terminal, or '' when the program doesn't share it. */
  async text(hwnd, { tail = false } = {}) {
    const r = await this.scout.ask({ kind: 'text', hwnd, tail }, 3000);
    return typeof r === 'string' ? r.replace(/\ufffc/g, '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : '';
  }

  /** What has the keyboard, as { name, type }, or null when Windows can't say. */
  focused() {
    return this.ask({ kind: 'focus' });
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
