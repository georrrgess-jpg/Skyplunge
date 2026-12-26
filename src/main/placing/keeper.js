'use strict';
// What the board and the hologram have in common as windows: each covers a whole monitor and lets the mouse through beside
// its panel, so "moving it" is up to its page (../../renderer/seat.js), and only another monitor moves the window itself.
// Remembers where they have put each kind of thing, and has the next one stand there again.
const ANSWER_MS = 1600;

const spot = (d) => ({ id: d.id, bounds: d.bounds });
const over = (d, p) => p.x >= d.bounds.x && p.x < d.bounds.x + d.bounds.width && p.y >= d.bounds.y && p.y < d.bounds.y + d.bounds.height;

class Keeper {
  /** @param o { name: that of its page, window(), rect(): the panel in the window's own pixels } */
  constructor({ screen, eyes, settings, send }, { name, window, rect }) {
    Object.assign(this, { screen, eyes, settings, send, name, window, rect, there: null, last: null, past: [], on: null, up: false, count: 0, waiting: new Map() });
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
    const at = this.kept[kind]?.at, good = at && ['w', 'tall', 'aspect', 'x', 'y', 'gx', 'gy'].every((k) => Number.isFinite(at[k])) ? at : null;
    if (!this.up) Object.assign(this, { up: true, last: good, on: null, past: [] });
    return good;
  }
  /** It stands otherwise now, by their hand or by what was said. Where it was before is known, to go back there. */
  turned(at) {
    const on = this.display()?.id;
    if (JSON.stringify(at) === JSON.stringify(this.last) && (!this.on || this.on === on)) return;
    this.past = [...this.past, { at: this.last, on: this.on || this.gone || on }].slice(-12);
    Object.assign(this, { last: at, on, gone: null });
  }
  /** Where it was before. @returns its box, or null when it has not been moved */
  back() {
    const was = this.past.pop(), n = this.past.length;
    if (!was) return Promise.resolve(null);
    return this.ask({ as: was.at }, this.displays().find((d) => d.id === was.on)).then((box) => ((this.past.length = Math.min(n, this.past.length)), box)); // or "back" would only go to and fro
  }
  /** Before all the other things of his */
  front() {
    this.live()?.moveTop?.();
  }
  keep(kind, at) {
    this.turned(at || null);
    if (!kind || !this.settings.set) return;
    const { [kind]: old, ...rest } = this.kept, d = this.display();
    // One on the monitor where he is anyway follows him to the next.
    const on = d && (this.there || old?.on) && this.displays().length > 1 ? spot(d) : null;
    if (at || on || old) this.settings.set({ placed: at || on ? { ...rest, [kind]: { at: at || null, ...(on ? { on } : {}) } } : rest });
  }
  /** It has been put away. */
  leave() {
    Object.assign(this, { there: null, last: null, on: null, past: [], up: false });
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
    this.gone = this.on || this.display()?.id;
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
  box(r = this.rect()) {
    const w = this.live();
    if (!w || !r) return null;
    const b = w.getBounds();
    return { x: b.x + r.x, y: b.y + r.y, width: r.w, height: r.h };
  }

  /** Moves or sizes it as ../../renderer/seat.js understands it, on monitor d. With `still` it is for now only, and the next one stands where they usually have it. @returns its box once it is there, with how wide it was before that in `from`, null when the page does not say */
  ask(wish, d = null) {
    if (d && d.id !== this.display()?.id) this.go(d);
    const w = this.live(), n = ++this.count, { still = false, ...rest } = wish;
    if (!w) return Promise.resolve(null);
    const a = w.getBounds(), own = (b) => ({ x: b.x - a.x, y: b.y - a.y, w: b.width, h: b.height }); // the desktop's pixels are not the window's
    return new Promise((resolve) => {
      const done = (late) => (clearTimeout(timer), this.waiting.delete(n), resolve(late === true ? null : this.box() && { ...this.box(late?.rect), from: late?.from || null })), timer = setTimeout(done, ANSWER_MS, true);
      this.waiting.set(n, done);
      this.send(w, `${this.name}:seat`, { n, still, wish: { ...rest, ...(rest.box ? { box: own(rest.box) } : {}), ...(rest.corner ? { corner: { ...(rest.corner.x !== undefined ? { x: rest.corner.x - a.x } : {}), ...(rest.corner.y !== undefined ? { y: rest.corner.y - a.y } : {}) } } : {}) } });
    });
  }
  seated({ n, at, rect, from }) {
    this.turned(at || null);
    this.waiting.get(n)?.({ rect: rect || undefined, from });
  }
}

module.exports = { Keeper };
