'use strict';
// The little window beside Bob's bar: where it stands, when it goes away again,
// and that it never takes the mouse or the keyboard unless the user reaches for it.
const EventEmitter = require('events');
const { grown } = require('../ease');
const { letGo, onLeft } = require('../input/own');

const WIDTH = 372, PAD = 24; // the window is a little larger than the panel, for its shadow
const BAR_WINDOW = 620, BAR_HALF = 270, GAP = 16, EDGE = 12, TOP = 10;
const LEAST = 230; // this much height it always has
const MOST = 640;
const GLANCE_MS = 7000; // after a change it shows itself for this long
const OPEN_MS = 30000; // ...and after "open my tasks" for this long
const RING_MS = 120000; // a reminder stays up this long while somebody is there
const LEAVE_MS = 170; // the way out, as in tasks.css

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const close = (a, b) => a && b && ['x', 'y', 'width', 'height'].every((k) => a[k] === b[k]);

/**
 * Where the panel goes. All of it stays on one screen, whatever has become of the monitors since.
 * @param spot { id, bounds, x, y } where the user left it, from the corner of the free area, or null
 * @param at where the bar stands along the top edge, see bar-place.js
 * @returns { x, y, max, display } the corner of the panel and how tall it may grow
 */
function placeFor(spot, displays, bar, at = 0.5, large = 1) {
  const kept = spot && (displays.find((d) => d.id === spot.id) || displays.find((d) => close(d.bounds, spot.bounds)));
  const display = kept || bar;
  const { workArea: w, bounds: b } = display;
  const wide = grown({ width: WIDTH, height: MOST }, large, w).width, half = Math.min(BAR_HALF * large, w.width / 2);
  const right = w.x + w.width - wide - EDGE;
  let x, y;
  if (kept) [x, y] = [w.x + spot.x, w.y + spot.y];
  else {
    const bar = grown({ width: BAR_WINDOW, height: 0 }, large, b).width, room = Math.min(b.width, bar), middle = b.x + (b.width - room) * at + room / 2;
    x = Math.round(middle + half + GAP);
    y = Math.max(b.y + TOP, w.y);
    if (x > right && at > 0.5) x = Math.round(middle - half - GAP - wide); // it stands far right, so to the left of it
    if (x > right || x < w.x + EDGE) y = Math.max(y, b.y + 44 + 48 * large); // no room beside the bar, so below it
  }
  x = clamp(x, w.x + EDGE, Math.max(w.x + EDGE, right));
  y = clamp(y, w.y, Math.max(w.y, w.y + w.height - LEAST - EDGE));
  return { x: Math.round(x), y: Math.round(y), max: Math.min(MOST * large, w.y + w.height - Math.round(y) - EDGE), display };
}

/** Events: opening(), closed() */
class Panel extends EventEmitter {
  /**
   * @param deps { ctx, list, ringing: () => whether something waits for an answer, busy: () => whether something is going on, here: () => whether somebody is there }
   */
  constructor({ ctx, list, ringing, busy, here }) {
    super();
    Object.assign(this, { ctx, list, ringing, busy, here });
    this.shown = this.over = this.typing = this.ready = false;
    this.rect = null; // the part of the window that can be seen
    this.until = 0;
    this.onReady = [];
  }

  // --- the window -------------------------------------------------------------
  create() {
    if (this.win && !this.win.isDestroyed()) return;
    const { makeWindow, FLOATING, screen } = this.ctx;
    const tall = Math.max(...screen.getAllDisplays().map((d) => d.workArea.height));
    this.tall = tall;
    this.fit();
    this.win = makeWindow('tasks', { ...FLOATING, ...this.size, title: 'Bob’s tasks' });
    this.top();
    this.win.setContentProtection(true); // Bob must not see it on his pictures of the screen
    this.win.setIgnoreMouseEvents(true);
    this.win.on('close', (e) => {
      if (this.quitting) return;
      e.preventDefault(); // Alt+F4
      this.close();
    });
    onLeft(this.ctx.input, this.win, () => this.type(false, { back: false }));
  }

  /** It grows with the words in it, see ease.js. */
  fit() {
    const { width, height } = grown({ width: WIDTH, height: MOST }, this.ctx.large?.(), this.ctx.eyes.current().workArea);
    this.wide = width;
    this.size = { width: width + 2 * PAD, height: Math.min(height, this.tall) + 2 * PAD };
  }

  top() {
    this.win.setAlwaysOnTop(true, 'screen-saver', 2);
  }

  /** The part of it that the user sees, on the screen, or null. */
  seen() {
    const { rect: r, at } = this;
    return this.shown && r ? { x: at.x - PAD + r.x, y: at.y - PAD + r.y, width: r.width, height: r.height } : null;
  }

  send(channel, data) {
    this.ctx.send(this.win, `tasks:${channel}`, data);
  }

  /** The page has loaded. */
  began() {
    this.ready = true;
    this.onReady.splice(0).forEach((fn) => fn());
    if (this.shown) return;
    // The first time a window is drawn takes longest, so that happens now, with nothing to see on it.
    this.place();
    this.win.showInactive();
    this.top();
    this.leaving = setTimeout(() => this.win.isDestroyed() || this.win.hide(), 400);
  }

  place() {
    if (!this.win || this.drag) return;
    const { screen, eyes } = this.ctx;
    this.fit();
    const at = placeFor(this.list.panel.spot, screen.getAllDisplays(), this.ctx.parts?.bar?.seat?.() || eyes.current(), this.ctx.settings?.get('barAt'), this.ctx.large?.());
    this.max = at.max;
    this.moveTo(at.x, at.y);
    this.send('place', { max: at.max });
  }

  moveTo(x, y) {
    this.at = { x, y };
    this.win.setBounds({ x: x - PAD, y: y - PAD, ...this.size });
  }

  // --- showing and hiding -------------------------------------------------------
  isOpen() {
    return this.shown;
  }

  /**
   * @param ids  cards to point out
   * @param stay how long it stays when nobody touches it
   * @param keyboard whether the user came by keyboard and should land in it
   */
  show(ids = [], { stay = GLANCE_MS, keyboard = false } = {}) {
    this.create();
    if (!this.ready) return void this.onReady.push(() => this.show(ids, { stay, keyboard }));
    this.until = Math.max(this.until, Date.now() + (this.ctx.stays?.(stay) ?? stay));
    clearTimeout(this.leaving);
    if (!this.shown) {
      this.shown = true;
      this.emit('opening');
      this.place();
      this.win.showInactive();
      this.watch ||= setInterval(() => this.look(), 40);
    }
    this.top();
    this.win.moveTop(); // the board may lie over it
    this.send('show', { ids, keyboard, pinned: !!this.list.panel.pinned });
    if (keyboard) this.type(true);
  }

  open(options = {}) {
    this.show([], { stay: OPEN_MS, ...options });
  }

  close() {
    if (!this.shown) return;
    this.type(false);
    this.shown = this.over = false;
    this.until = 0;
    this.rect = null;
    clearInterval(this.watch);
    this.watch = null;
    this.win.setIgnoreMouseEvents(true);
    this.send('hide');
    this.leaving = setTimeout(() => this.win.isDestroyed() || this.win.hide(), LEAVE_MS);
    this.emit('closed');
  }

  toggle(options) {
    if (this.shown) this.close();
    else this.open(options);
  }

  pin(on) {
    this.list.keepPanel({ pinned: !!on });
    this.until = Math.max(this.until, Date.now() + GLANCE_MS);
    this.send('pinned', !!on);
  }

  /** Runs while the panel can be seen: is the user's own pointer on it, and has it been here long enough? */
  look() {
    const { screen, input } = this.ctx;
    const now = Date.now();
    if (!this.drag) {
      const p = screen.getCursorScreenPoint();
      const r = this.rect;
      const on = !!r && p.x >= this.at.x - PAD + r.x && p.x < this.at.x - PAD + r.x + r.width && p.y >= this.at.y - PAD + r.y && p.y < this.at.y - PAD + r.y + r.height;
      this.reach(on && !input.bobMovedLast); // Bob's own clicks go through to what lies beneath
    }
    if (this.ringing()) {
      if (!this.rangSince) this.rangSince = now;
      if (!this.here()) this.rangSince = now; // it waits until somebody comes
    } else this.rangSince = 0;
    const held = this.over || this.typing || this.drag || this.busy() || (this.rangSince && now - this.rangSince < RING_MS);
    if (held) this.until = Math.max(this.until, now + 2500);
    if (!this.list.panel.pinned && now > this.until) this.close();
  }

  reach(on) {
    if (on === this.over) return;
    this.over = on;
    this.win.setIgnoreMouseEvents(!on);
    this.send('hover', on);
  }

  // --- the keyboard ---------------------------------------------------------------
  /** The window takes the keyboard only while there is something to type into. */
  type(on, { back = true } = {}) {
    if (!this.win || this.typing === on) return;
    this.typing = on;
    const { input } = this.ctx;
    if (on) {
      this.before = input.foreground();
      this.win.setFocusable(true);
      input.focusOwn(this.win);
    } else {
      letGo(input, this.win, back ? this.before : null);
      this.before = null;
      this.send('typed');
    }
    this.top(); // changing focusability can drop this
  }

  // --- moving it --------------------------------------------------------------------
  grab() {
    if (this.drag || !this.shown) return;
    const p = this.ctx.screen.getCursorScreenPoint();
    const d = { dx: p.x - this.at.x, dy: p.y - this.at.y };
    d.follow = () => {
      const now = this.ctx.screen.getCursorScreenPoint();
      if (now.x - d.dx !== this.at.x || now.y - d.dy !== this.at.y) this.moveTo(now.x - d.dx, now.y - d.dy);
    };
    d.timer = setInterval(d.follow, 8);
    this.drag = d;
  }

  drop() {
    if (!this.drag) return;
    clearInterval(this.drag.timer);
    this.drag.follow();
    this.drag = null;
    this.keep();
  }

  /** To a place by its name, on this monitor or another one. */
  put({ v = '', h = '', d = null }) {
    if (!this.at) return;
    const { workArea: a } = d || this.ctx.screen.getDisplayNearestPoint({ x: this.at.x + this.wide / 2, y: this.at.y + 20 });
    const tall = Math.min(this.rect?.height || this.rect?.h || 360, a.height), free = { x: a.width - this.wide - EDGE * 2, y: a.height - tall - EDGE * 2 };
    const at = (n, room) => EDGE + Math.max(0, Math.round(n * room));
    this.at = { x: a.x + at({ left: 0, right: 1 }[h] ?? 0.5, free.x), y: a.y + at({ top: 0, bottom: 1 }[v] ?? (v ? 0.5 : 0), free.y) };
    this.keep();
  }

  nudge({ x = 0, y = 0 }) {
    this.at = { x: this.at.x + clamp(Number(x) || 0, -200, 200), y: this.at.y + clamp(Number(y) || 0, -200, 200) };
    this.keep();
  }

  /** Remembers the place, on the monitor where the middle of its head is. */
  keep() {
    const d = this.ctx.screen.getDisplayNearestPoint({ x: this.at.x + this.wide / 2, y: this.at.y + 20 });
    const w = d.workArea;
    this.list.keepPanel({ spot: { id: d.id, bounds: d.bounds, x: this.at.x - w.x, y: this.at.y - w.y } });
    this.place();
    // Keep what it was put right to, so that it does not creep back later.
    this.list.keepPanel({ spot: { ...this.list.panel.spot, x: this.at.x - w.x, y: this.at.y - w.y } });
  }
}

module.exports = { Panel, placeFor, WIDTH, PAD };
