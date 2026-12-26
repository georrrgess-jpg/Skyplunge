'use strict';
// Typing “keep going” temporarily gives the keyboard to Bob's own bar.
// Keep a short-lived reference to the original window, never a picture,
// and never let any other foreground window take its place.
const { still, unchangedTarget, refused, MOVED } = require('./target');

const TYPING_MS = 60000, HANDOFF_MS = 650, TRANSFER_MS = 300;
const same = (a, b) => String(a) === String(b);

function handle(ctx, win) {
  if (!win || win !== ctx.windows?.()?.island || win.isDestroyed()) throw refused(MOVED);
  const b = win.getNativeWindowHandle();
  const id = b.length === 8 ? b.readBigUInt64LE() : b.length === 4 ? b.readUInt32LE() : 0;
  if (!id) throw refused(MOVED);
  return id;
}

class Composer {
  constructor(ctx, win, { target, language, source, request, charges }, lost) {
    const id = handle(ctx, win);
    still(ctx, target);
    if (same(target.id, id) || (target.browser && !target.address)) throw refused(MOVED);
    Object.assign(this, { ctx, win, target, language, source, request, charges, id });
    this.began = Date.now();
    this.until = this.began + TYPING_MS;
    this.lost = () => lost(this);
    // The main process can restore the app synchronously on submit, before
    // the composer has formally closed. Check after that transition.
    this.blur = () => queueMicrotask(() => { if (!this.closed) this.check(); });
    win.once('closed', this.lost);
    win.on('blur', this.blur);
    win.webContents?.once('render-process-gone', this.lost);
    this.timer = setInterval(() => this.check(), 100);
    this.timer.unref?.();
  }

  leave(win) {
    if (win !== this.win || this.leaving) return this.lost();
    this.leaving = true;
    this.until = Math.min(this.until, Date.now() + HANDOFF_MS);
    this.check();
  }

  check() {
    try {
      if (this.closed || Date.now() >= this.until || !same(this.id, handle(this.ctx, this.win))) throw refused(MOVED);
      unchangedTarget(this.ctx, this.target);
      const front = this.ctx.input.raw.foreground();
      if (same(front, this.target.id)) {
        if (this.leaving) { this.returned = true; return true; }
        if (!this.seen && Date.now() - this.began < TRANSFER_MS) return false;
      }
      if (this.returned) throw refused(MOVED);
      if (same(front, this.id)) {
        this.seen = true;
        return false;
      }
      // During SetForegroundWindow, Windows can briefly report no handle.
      // A different nonzero handle is always a loss, even for one tick.
      if (!front && (this.leaving || (!this.seen && Date.now() - this.began < TRANSFER_MS))) return false;
    } catch { /* a missing identity ends the handoff */ }
    this.lost();
    return false;
  }

  close() {
    this.closed = true;
    clearInterval(this.timer);
    this.win.removeListener('closed', this.lost);
    this.win.removeListener('blur', this.blur);
    if (!this.win.isDestroyed()) this.win.webContents?.removeListener('render-process-gone', this.lost);
  }
}

module.exports = { Composer };
