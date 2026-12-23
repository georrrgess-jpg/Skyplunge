'use strict';
// The card with a text that Bob does not put anywhere by himself: a long answer, a translation, or
// new words for a text that can only be read. It comes up beside the pointer, takes no
// keyboard away, and clicks beside it go through to what is below.
const WIDTH = 408, HEIGHT = 440, PAD = 24, GAP = 18, EDGE = 12;
const LEAVE_MS = 200;

class TextCard {
  /** @param on { copy(), replace(), read(), closed() } */
  constructor(ctx, on) {
    Object.assign(this, { ctx, on });
    this.shown = this.ready = this.over = false;
    const { listen } = ctx, win = () => this.win;
    listen(win, 'text:ready', () => {
      this.ready = true;
      this.send('settings', ctx.settings.view?.() || {});
      if (this.shown) this.show(this.now);
    });
    listen(win, 'text:rect', (r) => (this.rect = r && [r.x, r.y, r.width, r.height].every(Number.isFinite) ? r : null));
    for (const what of ['copy', 'replace', 'read']) listen(win, `text:${what}`, () => this.shown && !this.now.busy && on[what]());
    listen(win, 'text:close', () => this.hide());
    listen(win, 'text:grab', () => this.grab());
    listen(win, 'text:drop', () => this.drop());
    ctx.onSettings((s) => this.send('settings', s || ctx.settings.view?.() || {}));
  }

  send(channel, data) {
    if (this.win && !this.win.isDestroyed()) this.ctx.send(this.win, channel === 'settings' ? channel : `text:${channel}`, data);
  }

  create() {
    if (this.win && !this.win.isDestroyed()) return;
    this.ready = false;
    const { makeWindow, FLOATING } = this.ctx;
    this.win = makeWindow('text', { ...FLOATING, width: WIDTH + 2 * PAD, height: HEIGHT + 2 * PAD, title: 'Bob’s card' });
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.win.setContentProtection(true);
    this.win.setIgnoreMouseEvents(true);
  }

  /** @param about { title, text, busy: it is still being written, replace: whether it can be put in the place of the old, note } */
  show(about) {
    this.now = about;
    const fresh = !this.shown;
    this.shown = true;
    this.at = about.at || this.at;
    this.create();
    if (!this.ready) return;
    clearTimeout(this.leaving);
    if (fresh || !this.spot) this.place();
    this.send('show', { ...about, up: this.up });
    if (this.timer) return;
    this.move();
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.timer = setInterval(() => this.look(), 40);
  }

  /** Beside the pointer, where the text is, and not over it. */
  place() {
    const { screen, eyes } = this.ctx, p = screen.getCursorScreenPoint();
    const { workArea: w } = screen.getDisplayNearestPoint?.(p) || eyes.current();
    const right = p.x + GAP + WIDTH <= w.x + w.width - EDGE;
    this.up = p.y + GAP + HEIGHT > w.y + w.height - EDGE;
    const x = right ? p.x + GAP : p.x - GAP - WIDTH, y = this.up ? p.y - GAP - HEIGHT : p.y + GAP;
    this.spot = this.inside({ x, y }, w);
  }

  inside({ x, y }, w) {
    return { x: Math.max(w.x + EDGE, Math.min(w.x + w.width - WIDTH - EDGE, x)), y: Math.max(w.y + EDGE, Math.min(w.y + w.height - HEIGHT - EDGE, y)) };
  }

  hide() {
    if (!this.shown) return;
    this.drag = null;
    this.shown = this.over = false;
    clearInterval(this.timer);
    this.timer = this.spot = null;
    this.on.closed?.();
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setIgnoreMouseEvents(true);
    this.send('hide');
    this.leaving = setTimeout(() => this.win.isDestroyed() || this.win.hide(), LEAVE_MS);
  }

  move() {
    this.win.setBounds({ x: Math.round(this.spot.x) - PAD, y: Math.round(this.spot.y) - PAD, width: WIDTH + 2 * PAD, height: HEIGHT + 2 * PAD });
  }

  /** The window takes the mouse only where there is something to see. */
  look() {
    const p = this.ctx.screen.getCursorScreenPoint(), { rect: r, spot } = this;
    if (this.drag) {
      this.spot = { x: p.x - this.drag.dx, y: p.y - this.drag.dy };
      return this.move();
    }
    const left = spot.x - PAD + (r?.x || 0), top = spot.y - PAD + (r?.y || 0);
    const on = !!r && p.x >= left && p.x < left + r.width && p.y >= top && p.y < top + r.height;
    if (on === this.over) return;
    this.over = on;
    this.win.setIgnoreMouseEvents(!on);
  }

  grab() {
    if (!this.shown || !this.spot) return;
    const p = this.ctx.screen.getCursorScreenPoint();
    this.drag = { dx: p.x - this.spot.x, dy: p.y - this.spot.y };
  }

  drop() {
    if (!this.drag) return;
    this.drag = null;
    const { workArea } = this.ctx.screen.getDisplayNearestPoint({ x: Math.round(this.spot.x + WIDTH / 2), y: Math.round(this.spot.y + HEIGHT / 2) });
    this.spot = this.inside(this.spot, workArea);
    this.move();
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.leaving);
  }
}

module.exports = { TextCard };
