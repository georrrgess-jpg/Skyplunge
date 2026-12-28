'use strict';
// The sign on the screen that Bob is watching: what he has seen so far, and
// Stop. It stays until the lesson is over and can be moved out of the way. Clicks
// beside it go through, and Bob's own pictures don't show it.
const { grown } = require('../ease');

const WIDTH = 316, HEIGHT = 420, PAD = 24, EDGE = 14;
const LEAVE_MS = 220;

class WatchPanel {
  /**
   * @param on { stop(), cancel() }, or what else its page may send
   * @param as which page it is: ../video uses the same panel for a step that waits for the user
   */
  constructor(ctx, on, { page = 'teach', title = 'Bob is watching', name = 'the list of steps', width = WIDTH, height = HEIGHT, keys = false } = {}) {
    Object.assign(this, { ctx, on, page, title, name, width, height, keys });
    this.shown = this.ready = this.over = false;
    const { listen } = ctx, win = () => this.win;
    listen(win, `${page}:ready`, () => {
      this.ready = true;
      this.send('settings', ctx.settings.view?.() || {});
      if (this.shown) this.show();
    });
    listen(win, `${page}:rect`, (r) => (this.rect = r && [r.x, r.y, r.width, r.height].every(Number.isFinite) ? r : null));
    for (const [what, run] of Object.entries(on)) listen(win, `${page}:${what}`, (data) => this.shown && run(data));
    listen(win, `${page}:grab`, () => this.grab());
    listen(win, `${page}:drop`, () => this.drop());
    ctx.reach?.add({ name, win, shown: () => this.shown, move: (x, y) => this.nudge(x, y) });
    ctx.onSettings((s) => {
      this.send('settings', s || ctx.settings.view?.() || {});
      if (this.shown && this.at && !this.drag) this.fit(), this.nudge(0, 0);
    });
  }

  send(channel, data) {
    if (this.win && !this.win.isDestroyed()) this.ctx.send(this.win, channel === 'settings' ? channel : `${this.page}:${channel}`, data);
  }

  /** It grows with its words, see ease.js. */
  fit() {
    ({ width: this.wide, height: this.high } = grown({ width: this.width, height: this.height }, this.ctx.large?.(), this.ctx.eyes?.current?.().workArea));
  }

  create() {
    if (this.win && !this.win.isDestroyed()) return;
    this.ready = false;
    const { makeWindow, FLOATING } = this.ctx;
    this.fit();
    this.win = makeWindow(this.page, { ...FLOATING, width: this.wide + 2 * PAD, height: this.high + 2 * PAD, title: this.title, ...(this.keys ? { focusable: true } : {}) });
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.win.setContentProtection(true);
    this.win.setIgnoreMouseEvents(true);
  }

  show(steps = this.steps || []) {
    this.shown = true;
    this.steps = steps;
    this.create();
    if (!this.ready) return;
    clearTimeout(this.leaving);
    if (!this.at) {
      const { workArea: w } = this.ctx.eyes.current();
      this.at = { x: w.x + w.width - this.wide - EDGE, y: w.y + w.height - this.high - EDGE };
    }
    this.move();
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.send('show', Array.isArray(steps) ? { steps } : steps);
    this.timer ||= setInterval(() => this.look(), 40);
  }

  seen(steps) {
    this.steps = steps;
    if (this.shown && this.ready) this.send('steps', { steps });
  }

  hide() {
    if (!this.shown) return;
    this.drop();
    this.shown = this.over = false;
    this.at = null;
    clearInterval(this.timer);
    this.timer = null;
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setIgnoreMouseEvents(true);
    this.send('hide');
    this.leaving = setTimeout(() => this.win.isDestroyed() || this.win.hide(), LEAVE_MS);
  }

  move() {
    this.win.setBounds({ x: Math.round(this.at.x) - PAD, y: Math.round(this.at.y) - PAD, width: this.wide + 2 * PAD, height: this.high + 2 * PAD });
  }

  /** The window takes the mouse only where there is something to see. */
  look() {
    const p = this.ctx.screen.getCursorScreenPoint(), { rect: r, at } = this;
    if (this.drag) {
      this.at = { x: p.x - this.drag.dx, y: p.y - this.drag.dy };
      return this.move();
    }
    const on = !!r && p.x >= at.x - PAD + r.x && p.x < at.x - PAD + r.x + r.width && p.y >= at.y - PAD + r.y && p.y < at.y - PAD + r.y + r.height;
    if (on === this.over) return;
    this.over = on;
    this.win.setIgnoreMouseEvents(!on);
  }

  grab() {
    if (!this.shown || !this.at) return;
    const p = this.ctx.screen.getCursorScreenPoint();
    this.drag = { dx: p.x - this.at.x, dy: p.y - this.at.y };
  }

  drop() {
    if (!this.drag) return;
    this.drag = null;
    const { workArea: w } = this.ctx.screen.getDisplayNearestPoint({ x: this.at.x + this.wide / 2, y: this.at.y + this.high / 2 });
    this.at = { x: Math.max(w.x, Math.min(w.x + w.width - this.wide, this.at.x)), y: Math.max(w.y, Math.min(w.y + w.height - this.high, this.at.y)) };
    this.move();
  }

  nudge(x, y) {
    if (!this.shown || !this.at) return;
    this.drag = { dx: 0, dy: 0 };
    this.at = { x: this.at.x + x, y: this.at.y + y };
    this.drop();
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.leaving);
  }
}

module.exports = { WatchPanel };
