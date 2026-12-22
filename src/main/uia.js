'use strict';
const path = require('path');
const { Worker } = require('worker_threads');

// UIA control types that a person would press: button, hyperlink, menu item, split button.
const PRESSABLE = new Set([50000, 50005, 50011, 50031]);

class Uia {
  constructor() {
    this.pending = new Map();
    this.next = 1;
    this.ready = false;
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

  /** Name of the pressable thing at a physical pixel, or '' */
  async nameAt(x, y) {
    const r = await this.ask({ kind: 'point', x: Math.round(x), y: Math.round(y) });
    return r && PRESSABLE.has(r.type) ? r.name || '' : '';
  }

  /** Name of the focused thing if Enter would press it, or '' */
  async focusedName() {
    const r = await this.ask({ kind: 'focus' });
    return r && PRESSABLE.has(r.type) ? r.name || '' : '';
  }

  /** Browser tabs, or [] when they can't be read in time. */
  async tabs(hwnd, info) {
    const r = await this.ask({ kind: 'tabs', hwnd, bottom: info.y + 64 * info.scale }, 900);
    return Array.isArray(r) ? r : [];
  }

  /** true, false, or null when Windows can't say. */
  async focusedIsEditable() {
    const r = await this.ask({ kind: 'focus' });
    if (!r || !r.type) return null;
    return r.type === 50004 ? !r.password : r.type === 50030 ? null : false; // edit box, document
  }

  async focusedIsPassword() {
    const r = await this.ask({ kind: 'focus' });
    return !!r?.password;
  }
}

module.exports = { Uia };
