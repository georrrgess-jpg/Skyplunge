'use strict';
// What the board and the hologram have in common as windows: each covers a whole monitor and lets the mouse through beside
// its panel, so "moving it" is up to its page (../../renderer/seat.js), and only another monitor moves the window itself.
// Remembers where they have put each kind of thing, and has the next one stand there again.
const ANSWER_MS = 900;

const spot = (d) => ({ id: d.id, bounds: d.bounds });
const over = (d, p) => p.x >= d.bounds.x && p.x < d.bounds.x + d.bounds.width && p.y >= d.bounds.y && p.y < d.bounds.y + d.bounds.height;

class Keeper {
  /** @param o { name: that of its page, window(), rect(): the panel in the window's own pixels } */
  constructor({ screen, eyes, settings, send }, { name, window, rect }) {
    Object.assign(this, { screen, eyes, settings, send, name, window, rect, there: null, last: null, count: 0, waiting: new Map() });
    this.where = this.where.bind(this);
    this.box = this.box.bind(this);
  }

  displays() {
    return this.screen.getAllDisplays?.() || [this.eyes.current()];
  }
  get kept() {
    const all = this.settings.get?.('placed');
    return all && typeof all === 'object' ? all : {};
  }
  /** The monitor where they had this kind of thing last, as long as it is plugged in. */
  home(kind) {
    const on = this.kept[kind]?.on;
    return (on && this.displays().find((d) => d.id === on.id || JSON.stringify(d.bounds) === JSON.stringify(on.bounds))) || null;
  }
  area(kind) {
    return ((this.there && this.displays().find((d) => d.id === this.there)) || this.home(kind) || this.eyes.current()).workArea;
  }
  /** How it stood there, for the page. */
  seat(kind) {
    const at = this.kept[kind]?.at;
    return at && ['w', 'tall', 'aspect', 'x', 'y', 'gx', 'gy'].every((k) => Number.isFinite(at[k])) ? at : null;
  }
  keep(kind, at) {
    this.last = at || null;
    if (!kind || !this.settings.set) return;
    const { [kind]: old, ...rest } = this.kept, d = this.display();
    // One on the monitor where he is anyway follows him to the next.
    const on = d && (this.there || old?.on) && this.displays().length > 1 ? spot(d) : null;
    if (at || on || old) this.settings.set({ placed: at || on ? { ...rest, [kind]: { at: at || null, ...(on ? { on } : {}) } } : rest });
  }
  /** It has been put away. */
  leave() {
    this.there = null;
    this.last = null;
  }

  live() {
    const w = this.window();
    return w && !w.isDestroyed() ? w : null;
  }
  display() {
    const b = this.live()?.getBounds();
    return b && this.screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  }
  /** Onto another monitor. */
  go(d) {
    const w = this.live();
    this.there = d.id;
    w?.setBounds(d.workArea);
  }
  /** While they drag it: once the pointer is on another monitor it goes on there. */
  follow() {
    const w = this.live(), all = this.displays();
    if (!w || all.length < 2) return;
    const p = this.screen.getCursorScreenPoint(), d = all.find((x) => over(x, p));
    if (!d || d.id === this.display()?.id) return;
    this.go(d);
    this.send(w, `${this.name}:hop`, { x: p.x - d.workArea.x, y: p.y - d.workArea.y });
  }

  /** Its middle on the monitor, 0 to 1 each way, and which one that is. */
  where() {
    const w = this.live(), r = this.rect();
    if (!w) return null;
    const b = w.getBounds();
    return { x: r ? (r.x + r.w / 2) / b.width : 0.5, y: r ? (r.y + r.h / 2) / b.height : 0.5, on: this.display()?.id };
  }
  /** The panel itself on the whole desktop. */
  box() {
    const w = this.live(), r = this.rect();
    if (!w || !r) return null;
    const b = w.getBounds();
    return { x: b.x + r.x, y: b.y + r.y, width: r.w, height: r.h };
  }

  /** Moves or sizes it as ../../renderer/seat.js understands it, on monitor d. @returns its box once it is there */
  ask(wish, d = null) {
    if (d && d.id !== this.display()?.id) this.go(d);
    const w = this.live(), n = ++this.count, { still = false, ...rest } = wish;
    if (!w) return Promise.resolve(null);
    const a = w.getBounds(), own = (b) => b && { ...b, x: b.x - a.x, y: b.y - a.y }; // the desktop's pixels are not the window's
    return new Promise((resolve) => {
      const done = () => (clearTimeout(timer), this.waiting.delete(n), resolve(this.box())), timer = setTimeout(done, ANSWER_MS);
      this.waiting.set(n, done);
      this.send(w, `${this.name}:seat`, { n, still, wish: { ...rest, ...(rest.box ? { box: own(rest.box) } : {}), ...(rest.corner ? { corner: { ...(rest.corner.x !== undefined ? { x: rest.corner.x - a.x } : {}), ...(rest.corner.y !== undefined ? { y: rest.corner.y - a.y } : {}) } } : {}) } });
    });
  }
  seated({ n, at }) {
    this.last = at || null;
    this.waiting.get(n)?.();
  }
}

module.exports = { Keeper };
