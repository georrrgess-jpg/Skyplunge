'use strict';
// The small card with the keys, beside the place where they have just pressed. Clicks go through it, it never takes the
// keyboard, it is in none of Bob's own pictures, and it goes away by itself. Also the nod: the same card, smaller, with a tick.
const SIZE = { card: { width: 340, height: 128 }, nod: { width: 230, height: 76 } }; // with room for the shadow
const SHOWN_MS = { card: 7000, nod: 1700 };
const LEAVES_MS = 260, GAP = 14;

class Card {
  constructor(ctx, { times = {} } = {}) {
    Object.assign(this, { ctx, ms: { ...SHOWN_MS, ...times }, ready: false, what: null });
    this.off = ctx.listen(() => this.win, 'signs:carded', () => {
      this.ready = true;
      this.deliver();
    });
    ctx.onSettings?.((s) => this.win && !this.win.isDestroyed() && ctx.send(this.win, 'settings', s || ctx.settings.view?.() || {}));
  }

  create() {
    if (this.win && !this.win.isDestroyed()) return;
    this.ready = false;
    const { makeWindow, FLOATING } = this.ctx, win = (this.win = makeWindow('quicker', { ...FLOATING, ...SIZE.card, show: false, title: 'Bob · a quicker way' }));
    win.setAlwaysOnTop?.(true, 'floating');
    win.setIgnoreMouseEvents?.(true);
    win.setContentProtection?.(true);
    win.on?.('closed', () => this.win === win && ((this.win = null), (this.ready = false)));
  }

  /** @param what { kind: 'card' | 'nod', keys, does, saves }  @param at where on the screen it was pressed */
  show(what, at) {
    clearTimeout(this.over);
    this.what = { ...what, at };
    this.create();
    this.deliver();
  }

  deliver() {
    const { what, ctx, win } = this;
    if (!what || !this.ready || !win) return;
    const p = ctx.toDip(what.at), area = ctx.screen.getDisplayNearestPoint(p).workArea, big = ctx.large?.() || 1;
    const width = Math.round(SIZE[what.kind].width * big), height = Math.round(SIZE[what.kind].height * big);
    // Under the place and a little to the right, so that it covers neither the button nor what they look at next.
    const x = Math.min(Math.max(area.x, p.x + GAP), area.x + area.width - width), below = p.y + GAP + 8;
    const y = below + height <= area.y + area.height ? below : Math.max(area.y, p.y - height - GAP);
    win.setBounds({ x, y, width, height });
    ctx.send(win, 'settings', ctx.settings.view?.() || {});
    ctx.send(win, 'signs:card', { kind: what.kind, keys: what.keys, does: what.does, saves: what.saves });
    win.showInactive?.();
    this.over = setTimeout(() => this.hide(), this.ms[what.kind]);
    this.over.unref?.();
  }

  get visible() {
    return !!this.what;
  }

  hide() {
    clearTimeout(this.over);
    if (!this.what) return;
    this.what = null;
    const { win, ctx } = this;
    if (!win || win.isDestroyed?.()) return;
    ctx.send(win, 'signs:card', null);
    setTimeout(() => !this.what && win === this.win && !win.isDestroyed?.() && win.hide?.(), LEAVES_MS).unref?.();
  }

  close() {
    this.hide();
    this.off?.();
    if (this.win && !this.win.isDestroyed?.()) this.win.destroy?.();
    this.win = null;
  }
}

module.exports = { Card, SHOWN_MS };
