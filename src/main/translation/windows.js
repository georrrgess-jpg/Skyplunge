'use strict';
// The entire sheet ignores input. Its controls live in a separate, movable
// window so just those buttons can take a click, without ever taking focus.
const { protect } = require('../private-view');
const { refused } = require('./target');

const LOST = 'I couldn’t keep the translation controls open, so I stopped.';

class Surface {
  constructor(ctx, actions) {
    this.ctx = ctx;
    this.actions = actions;
    const listen = (win, name, fn) => ctx.listen(() => this[win], 'translation:' + name, fn);
    listen('bar', 'ready', () => this.ready('bar'));
    listen('sheet', 'sheet', () => this.ready('sheet'));
    listen('bar', 'stop', () => actions.stop());
    listen('bar', 'follow', (value) => {
      if (typeof value === 'boolean') actions.follow(value);
    });
  }

  async open({ area }) {
    const { screen, FLOATING, makeWindow } = this.ctx;
    const bounds = screen.screenToDipRect(null, { x: area.x, y: area.y, width: area.w, height: area.h });
    const work = screen.getDisplayMatching(bounds).workArea;
    const width = Math.min(442, work.width), height = 58;
    const x = Math.round(Math.max(work.x, Math.min(work.x + work.width - width, bounds.x + (bounds.width - width) / 2)));
    const y = Math.round(Math.max(work.y, Math.min(work.y + work.height - height - 10, bounds.y + bounds.height + 6)));
    this.sheet = makeWindow('translation', { ...FLOATING, ...bounds, title: 'Bob translation' });
    this.sheet.setIgnoreMouseEvents(true, { forward: true });
    this.bar = makeWindow('translation-bar', { ...FLOATING, movable: true, x, y, width, height, title: 'Translate a window' });
    this.releases = [protect(this.sheet), protect(this.bar)];
    for (const win of [this.sheet, this.bar]) {
      win.setAlwaysOnTop(true, win === this.sheet ? 'floating' : 'screen-saver', 1);
      const lost = () => {
        if (this.sheet === win || this.bar === win) this.actions.stop(LOST);
      };
      win.once('closed', lost);
      win.webContents.once('render-process-gone', lost);
      win.webContents.once('did-fail-load', lost);
    }
    const ok = await new Promise((resolve) => {
      this.waiting = { missing: new Set(['bar', 'sheet']), resolve, timer: setTimeout(() => resolve(false), 8500) };
    });
    if (!ok) throw refused(LOST);
  }

  ready(name) {
    const w = this.waiting;
    if (!w) return;
    w.missing.delete(name);
    if (w.missing.size) return;
    clearTimeout(w.timer);
    this.waiting = null;
    this.sheet.showInactive();
    this.bar.showInactive();
    w.resolve(true);
  }

  visible() {
    return this.waiting || this.bar?.isVisible() && this.sheet?.isVisible();
  }

  draw(frame) {
    this.ctx.send(this.sheet, 'translation:frame', frame);
  }

  status(state) {
    this.ctx.send(this.bar, 'translation:status', state);
  }

  close() {
    if (this.waiting) {
      clearTimeout(this.waiting.timer);
      this.waiting.resolve(false);
      this.waiting = null;
    }
    const windows = [this.sheet, this.bar];
    this.sheet = this.bar = null;
    for (const w of windows) if (w && !w.isDestroyed()) w.destroy();
    this.releases?.forEach((release) => release());
    this.releases = null;
  }
}

module.exports = { Surface };
