'use strict';
// Big numbers on the monitors, so that everyone means the same one. They let the mouse
// through, never take the keyboard, and are gone after a few seconds.
const { grown } = require('../ease');

const STAY_MS = 3600, FADE_MS = 320, CHECK_MS = 2500;
const WIDTH = 460, HEIGHT = 380;

class Labels {
  constructor(ctx) {
    Object.assign(this, { ctx, open: new Map() });
    ctx.onQuit?.(() => this.close());
  }

  /** @param list monitors as monitors.js tells them */
  show(list) {
    this.close();
    const { ctx } = this, displays = ctx.screen.getAllDisplays();
    for (const m of list) {
      const d = displays.find((x) => String(x.id) === m.id);
      if (!d) continue;
      const { x, y, width, height } = d.workArea, size = grown({ width: WIDTH, height: HEIGHT }, ctx.large?.(), d.workArea), w = Math.min(size.width, width), h = Math.min(size.height, height);
      const win = ctx.makeWindow('monitors', { ...ctx.FLOATING, x: Math.round(x + (width - w) / 2), y: Math.round(y + (height - h) / 2), width: w, height: h, title: 'Bob’s monitor numbers' });
      win.setAlwaysOnTop(true, 'screen-saver', 3);
      win.setContentProtection?.(true);
      win.setIgnoreMouseEvents(true);
      const one = { win, timer: setTimeout(() => this.drop(one), CHECK_MS + STAY_MS) }; // should its page never come up
      this.open.set(m.id, one);
      win.webContents.once('did-finish-load', () => {
        if (win.isDestroyed()) return;
        ctx.send(win, 'settings', ctx.settings.view?.() || {});
        const kind = m.laptop ? 'Laptop' : m.tv ? 'TV' : m.label || '';
        ctx.send(win, 'desk:show', { n: m.n, name: m.name || (m.main ? 'Main' : m.side ? { left: 'Left', right: 'Right', middle: 'Middle', top: 'Top', bottom: 'Bottom' }[m.side] : ''), main: m.main, about: [m.main && m.name && 'Main', kind, `${m.w} × ${m.h}`].filter(Boolean).join(' · ') });
        win.showInactive();
        clearTimeout(one.timer);
        one.timer = setTimeout(() => {
          if (!win.isDestroyed()) ctx.send(win, 'desk:hide');
          one.timer = setTimeout(() => this.drop(one), FADE_MS);
        }, Math.min(20e3, ctx.stays?.(STAY_MS) ?? STAY_MS)); // nobody can close them, so they go in the end
      });
    }
  }

  drop(one) {
    clearTimeout(one.timer);
    if (!one.win.isDestroyed()) one.win.destroy();
    for (const [k, v] of this.open) if (v === one) this.open.delete(k);
  }

  close() {
    for (const one of [...this.open.values()]) this.drop(one);
  }
}

module.exports = { Labels };
