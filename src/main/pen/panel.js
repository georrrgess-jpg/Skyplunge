'use strict';
// The controls of the live typing: a small window beside the document that shows what is being typed and
// what comes next, with all that can be turned. It comes up only when they ask for it. It never takes the
// keyboard from the document, but for as long as they write in it themselves, and then the typing waits.
// Where they have put it is kept (`penAt` in the settings: numbers only); on its own account it moves only
// to get off the line that is being written.
const { grown } = require('../ease');
const { letGo, onLeft } = require('../input/own');
const lay = require('../placing/layout');

const WIDTH = 384, SMALL = 336, HEIGHT = 680, PAD = 24, EDGE = 12;
const LOOK_MS = 40, CARET_MS = 1600, LEAVE_MS = 180, SLIDE_MS = 220;
const STEADY_MS = 5000; // so long it stays where they have just dragged it, whatever is written under it
const LEAST = 0.8, MOST = 1.6; // how small and large it may be made
const FIRST = { tall: 480, short: 150 }; // until its page has said how high it is

const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const num = (v, or) => (Number.isFinite(v) ? v : or);
const close = (a, b) => a && b && ['x', 'y', 'width', 'height'].every((k) => a[k] === b[k]);
const inside = (b, a) => ({ x: Math.round(clamp(b.x, a.x + EDGE, a.x + a.width - b.width - EDGE)), y: Math.round(clamp(b.y, a.y + EDGE, a.y + a.height - b.height - EDGE)) });

/** The line that is being written, with the room that its next words take. */
const lineOf = (caret) => caret && { x: caret.x - 420, y: caret.y - caret.height * 1.5, width: 640, height: caret.height * 5 };

/**
 * Where it goes. @param o { size, spot: where they have put it, displays, here: the monitor of the document, doc: its box, caret, others: boxes it should not cover, not: where it must not stay }
 * @returns { x, y, display }
 */
function placeFor({ size, spot = null, displays, here, doc = null, caret = null, others = [], not = null }) {
  const line = lineOf(caret), kept = spot && (displays.find((d) => d.id === spot.id && close(d.bounds, spot.bounds)) || displays.find((d) => close(d.bounds, spot.bounds)));
  const box = (at) => ({ ...at, ...size });
  if (kept) {
    const at = inside(box({ x: kept.workArea.x + spot.x, y: kept.workArea.y + spot.y }), kept.workArea);
    if (!line || !lay.overlap(box(at), line)) return { ...at, display: kept };
  }
  const display = kept || here, a = display.workArea, right = a.x + a.width - size.width - EDGE, bottom = a.y + a.height - size.height - EDGE;
  const next = doc && here === display ? lay.beside(box({ x: 0, y: 0 }), doc, '', a) : null;
  // Beside the document when there is room, else in a corner: the one that hides least of the line, of his other things and of the text.
  const all = [next && inside(next, a), kept && inside(box({ x: a.x + spot.x, y: a.y + spot.y }), a), { x: right, y: bottom }, { x: right, y: a.y + 64 }, { x: a.x + EDGE, y: bottom }, { x: a.x + EDGE, y: a.y + 64 }].filter(Boolean);
  const free = not ? all.filter((p) => lay.overlap(box(p), not) < size.width * size.height * 0.3) : all;
  const text = doc && { x: doc.x + doc.width * 0.2, y: doc.y + 120, width: doc.width * 0.6, height: Math.max(0, doc.height - 160) };
  const cost = (p) => (line ? lay.overlap(box(p), line) * 20 : 0) + others.reduce((n, o) => n + lay.overlap(box(p), o) * 4, 0) + (text ? lay.overlap(box(p), text) : 0);
  return { ...(free.length ? free : all).reduce((best, p) => (cost(p) < cost(best) - 1 ? p : best)), display };
}

class PenPanel {
  /**
   * @param ctx that of the parts
   * @param deps { pen, state: () => all that is not in the pen: the style, what is left, …, doc: () => the box of the document or null, caret: () => that of its cursor, on: { do(what, value) } }
   */
  constructor(ctx, { pen, state, doc = () => null, caret = async () => null, others = () => [], act }) {
    Object.assign(this, { ctx, pen, state, doc, caret, others, act });
    this.shown = this.ready = this.over = this.typing = false;
    this.rect = this.at = this.win = this.drag = null;
    const { listen } = ctx, win = () => this.win;
    listen(win, 'pen:ready', () => {
      this.ready = true;
      this.send('settings', ctx.settings.view?.() || {});
      if (this.shown) this.begin();
    });
    listen(win, 'pen:rect', (r) => r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && this.sized(r));
    listen(win, 'pen:grab', () => this.grab());
    listen(win, 'pen:drop', () => this.drop());
    listen(win, 'pen:nudge', (d) => this.nudge(num(d?.x, 0), num(d?.y, 0)));
    listen(win, 'pen:close', () => this.hide());
    listen(win, 'pen:small', (on) => this.shrink(!!on));
    listen(win, 'pen:keys', (on) => this.type(!!on));
    listen(win, 'pen:do', (d) => d && typeof d.what === 'string' && act(d.what, d.value));
    ctx.reach?.add({ name: 'the typing controls', win, shown: () => this.shown, take: (on, how = {}) => this.type(on, { back: how.back !== false }), before: (id) => (id ? (this.before = id) : this.before), move: (x, y) => this.nudge(x, y), away: () => this.hide() });
    ctx.onSettings?.((s) => {
      this.send('settings', s || ctx.settings.view?.() || {});
      this.protect();
      if (this.shown) this.fit(), this.tell();
    });
    for (const e of ['begin', 'end', 'state', 'left']) pen.on(e, () => this.tell());
    pen.on('moment', () => this.moment());
  }

  // --- what is kept -----------------------------------------------------------------------------
  get kept() {
    const k = this.ctx.settings.get('penAt');
    return k && typeof k === 'object' ? k : {};
  }
  keep(patch) {
    this.ctx.settings.set({ penAt: { ...this.kept, ...patch } });
  }
  get scale() {
    return clamp(num(this.kept.k, 1), LEAST, MOST);
  }

  // --- the window -------------------------------------------------------------------------------
  send(channel, data) {
    if (this.win && !this.win.isDestroyed()) this.ctx.send(this.win, channel === 'settings' ? channel : `pen:${channel}`, data);
  }
  /** Bob must not see it on his pictures of the screen, unless they want him and his things to be recorded. */
  protect() {
    if (this.win && !this.win.isDestroyed()) this.win.setContentProtection(!this.ctx.settings.get('seen'));
  }
  create() {
    if (this.win && !this.win.isDestroyed()) return;
    this.ready = false;
    const { makeWindow, FLOATING, input } = this.ctx;
    this.measure();
    this.win = makeWindow('pen-panel', { ...FLOATING, width: this.wide + 2 * PAD, height: this.high + 2 * PAD, title: 'Bob’s typing controls' });
    this.win.setAlwaysOnTop(true, 'screen-saver', 2);
    this.protect();
    this.win.setIgnoreMouseEvents(true);
    this.win.on('close', (e) => {
      if (this.quitting) return;
      e.preventDefault(); // Alt+F4
      this.hide();
    });
    onLeft(input, this.win, () => this.type(false, { back: false }));
  }
  /** How large the window is. Its page says how much of the height it uses. */
  measure() {
    const area = this.area(), k = this.scale * (this.ctx.large?.() || 1);
    const { width, height } = grown({ width: this.kept.small ? SMALL : WIDTH, height: HEIGHT }, k, area);
    this.wide = width;
    this.high = Math.min(height, area.height - 2 * EDGE);
  }
  /** The same for its page, which is drawn larger or smaller as a whole. */
  page() {
    return { wide: Math.round(this.wide / this.scale), high: Math.round(this.high / this.scale) };
  }
  area() {
    const { screen, eyes } = this.ctx, at = this.at;
    return (at ? screen.getDisplayNearestPoint({ x: Math.round(at.x + 100), y: Math.round(at.y + 20) }) : eyes.current()).workArea;
  }
  fit() {
    this.measure();
    if (this.at) this.moveTo(inside({ ...this.at, width: this.wide, height: this.tall() }, this.area()));
  }
  tall() {
    return this.rect?.height || (this.kept.small ? FIRST.short : FIRST.tall) * this.scale;
  }
  sized(r) {
    const grew = !this.rect || Math.abs(r.height - this.rect.height) > 1 || Math.abs(r.width - this.rect.width) > 1;
    this.rect = r;
    // What opens at its lower end must not go off the screen.
    if (grew && this.shown && !this.drag && this.at) this.moveTo(inside({ ...this.at, width: this.wide, height: r.height }, this.area()));
  }
  moveTo({ x, y }) {
    this.at = { x, y };
    if (this.win && !this.win.isDestroyed()) this.win.setBounds({ x: x - PAD, y: y - PAD, width: this.wide + 2 * PAD, height: this.high + 2 * PAD });
  }

  /** The panel on the desktop, or null. */
  box() {
    return this.shown && this.at ? { x: this.at.x, y: this.at.y, width: this.rect?.width || this.wide, height: this.tall() } : null;
  }

  // --- showing it ---------------------------------------------------------------------------------
  /** @param o { view: 'rhythm', 'text' or 'new', keyboard: they came with the keyboard } */
  async show({ view = '', keyboard = false } = {}) {
    this.view = view;
    this.create();
    clearTimeout(this.leaving);
    if (this.shown) {
      if (view) this.send('view', view);
      this.win.moveTop?.();
      return this.box();
    }
    this.shown = true;
    this.measure();
    const { screen, eyes } = this.ctx, doc = this.doc(), here = doc ? screen.getDisplayNearestPoint({ x: Math.round(doc.x + doc.width / 2), y: Math.round(doc.y + doc.height / 2) }) : eyes.current();
    const caret = await Promise.race([Promise.resolve(this.caret()).catch(() => null), new Promise((r) => setTimeout(r, 300, null))]);
    if (!this.shown) return null;
    const { x, y } = placeFor({ size: { width: this.wide, height: this.tall() }, spot: this.kept.spot, displays: screen.getAllDisplays(), here, doc, caret, others: this.others() });
    this.moveTo({ x, y });
    this.steady = 0;
    if (this.ready) this.begin();
    this.lookedAt = 0;
    this.timer ||= setInterval(() => this.look(), LOOK_MS);
    this.timer.unref?.();
    if (keyboard) this.type(true);
    return this.box();
  }
  begin() {
    this.sentVersion = 0;
    this.send('size', this.page());
    this.send('open', { view: this.view, typing: !!this.pen.now });
    this.tell();
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver', 2);
  }
  /** The typing goes on without it. */
  hide() {
    if (!this.shown) return;
    this.type(false);
    this.drop({ keep: false });
    this.shown = this.over = false;
    clearInterval(this.timer);
    this.timer = null;
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setIgnoreMouseEvents(true);
    this.send('hide');
    this.leaving = setTimeout(() => this.win?.isDestroyed() || this.shown || this.win.hide(), LEAVE_MS);
    this.leaving.unref?.();
  }
  close() {
    this.quitting = true;
    clearInterval(this.timer);
    clearTimeout(this.leaving);
    clearInterval(this.sliding);
  }

  // --- what is in it ----------------------------------------------------------------------------------
  /** Everything but the letters that go by. */
  tell() {
    if (!this.shown || !this.ready || this.telling) return;
    this.telling = setTimeout(() => {
      this.telling = null;
      if (!this.shown) return;
      this.send('size', this.page());
      this.send('state', { ...this.state(), small: !!this.kept.small, scale: this.scale });
      this.moment();
    }, 0);
  }
  /** Letters that the model has written since the page was shown the text. */
  since() {
    return Math.max(0, (this.pen.now?.fed || 0) - (this.fed || 0));
  }
  /** The letters that go by, as he types them. */
  moment() {
    if (!this.shown || !this.ready) return;
    const { now } = this.pen, v = this.pen.view();
    if (!v) return;
    if (v.version !== this.sentVersion) {
      this.sentVersion = v.version;
      this.fed = now.fed;
      this.send('source', { version: v.version, text: this.pen.all() });
    }
    this.send('now', { state: v.state, left: v.left, all: v.all, version: v.version, ms: v.ms, speed: v.speed, why: v.why, stray: now.stray.join('') });
  }

  // --- the mouse and the keyboard ---------------------------------------------------------------------------
  /** Lets the mouse through where there is nothing to see, and moves out of the way of what is being written. */
  look() {
    const { screen, input } = this.ctx, p = screen.getCursorScreenPoint(), b = this.box();
    if (this.drag) return this.follow(p);
    const on = !!b && p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height && !input.bobMovedLast; // his own clicks go through to what lies below
    if (on !== this.over) {
      this.over = on;
      this.win.setIgnoreMouseEvents(!on);
    }
    const t = Date.now();
    if (this.pen.now && !on && !this.typing && !this.asking && t - (this.lookedAt || 0) > CARET_MS && t > this.steady) {
      this.lookedAt = t;
      this.asking = this.aside().catch(() => {}).finally(() => (this.asking = null));
    }
  }
  async aside() {
    const doc = this.doc(), b = this.box();
    if (!b || !doc || !lay.overlap(b, doc)) return;
    const line = lineOf(await this.caret()), now = this.box();
    if (!line || !now || this.drag || this.typing || this.over || !lay.overlap(now, line)) return;
    const a = this.area(), free = lay.clear(now, [line, ...this.others()], a, { least: now.width }) || lay.clear(now, [line], a, { least: now.width });
    if (free && free.k === 1) this.slide(inside(free.box, a));
  }
  slide(to) {
    clearInterval(this.sliding);
    const from = this.at, t0 = Date.now(), still = this.ctx.settings.get('motion') === 'less';
    if (still || !from) return this.moveTo(to);
    this.sliding = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / SLIDE_MS), e = 1 - (1 - k) ** 3;
      if (this.drag || !this.shown) return clearInterval(this.sliding);
      this.moveTo({ x: Math.round(from.x + (to.x - from.x) * e), y: Math.round(from.y + (to.y - from.y) * e) });
      if (k === 1) clearInterval(this.sliding);
    }, 12);
  }

  /** The keyboard is in the panel only while they write there. The typing waits meanwhile, as it goes to the document. */
  type(on, { back = true } = {}) {
    if (!this.win || this.win.isDestroyed() || this.typing === on || (on && !this.shown)) return;
    this.typing = on;
    const { input } = this.ctx;
    if (on) {
      this.before = this.pen.now?.window || input.foreground();
      this.free = this.pen.now ? this.pen.hold('Waiting while you write in the panel') : null;
      this.win.setFocusable(true);
      input.focusOwn(this.win);
    } else {
      letGo(input, this.win, back ? this.before : null);
      this.free?.();
      this.free = null;
      this.send('left');
    }
    this.win.setAlwaysOnTop(true, 'screen-saver', 2); // changing focusability can drop this
    this.tell();
  }

  grab() {
    if (!this.shown || this.drag || !this.at) return;
    clearInterval(this.sliding);
    const p = this.ctx.screen.getCursorScreenPoint();
    this.drag = { dx: p.x - this.at.x, dy: p.y - this.at.y, from: { ...this.at } };
  }
  follow(p) {
    const x = p.x - this.drag.dx, y = p.y - this.drag.dy;
    if (x !== this.at.x || y !== this.at.y) this.moveTo({ x, y });
  }
  drop({ keep = true } = {}) {
    const { drag } = this;
    if (!drag) return;
    this.follow(this.ctx.screen.getCursorScreenPoint());
    this.drag = null;
    if (keep && (drag.from.x !== this.at.x || drag.from.y !== this.at.y)) this.settle();
  }
  nudge(x, y) {
    if (!this.shown || !this.at) return;
    this.moveTo({ x: this.at.x + clamp(x, -200, 200), y: this.at.y + clamp(y, -200, 200) });
    this.settle();
  }
  /** Put somewhere by a wish of theirs. */
  to({ x, y }) {
    if (!this.shown) return;
    clearInterval(this.sliding);
    this.moveTo({ x: Math.round(x), y: Math.round(y) });
    this.settle();
  }
  /** Into the corner that is farthest from what is being written, where nothing of the screen is free. */
  async corner() {
    const { screen } = this.ctx, b = this.box(), here = screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
    const { x, y } = placeFor({ size: { width: b.width, height: b.height }, displays: [here], here, doc: this.doc(), caret: await Promise.resolve(this.caret()).catch(() => null), others: this.others(), not: b });
    this.to({ x, y });
  }
  /** It stays where it was put, on the monitor where its middle is. */
  settle() {
    const { screen } = this.ctx, b = this.box(), d = screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }), at = inside(b, d.workArea);
    this.moveTo(at);
    this.steady = Date.now() + STEADY_MS;
    this.keep({ spot: { id: d.id, bounds: d.bounds, x: at.x - d.workArea.x, y: at.y - d.workArea.y } });
  }
  /** Only the line that goes by and the buttons, or all of it. */
  shrink(on) {
    if (!!this.kept.small === on) return;
    const was = this.wide;
    this.keep({ small: on });
    this.rect = null;
    this.measure();
    // It grows and shrinks towards the side where it stands.
    if (this.at) {
      const a = this.area(), right = this.at.x + was / 2 > a.x + a.width / 2;
      this.moveTo(inside({ x: right ? this.at.x + was - this.wide : this.at.x, y: this.at.y, width: this.wide, height: this.tall() }, a));
    }
    this.tell();
  }
  /** @param k how much larger, 0 for the usual size. Below what can still be read, it shows less instead. */
  size(k) {
    const to = this.scale * k;
    if (!k && this.kept.small) this.shrink(false);
    if (!k) return this.scaled(1);
    if (k < 1 && to < LEAST - 0.02 && !this.kept.small) return this.shrink(true);
    if (k > 1 && this.kept.small && this.scale >= 1) return this.shrink(false);
    this.scaled(to);
  }
  scaled(to) {
    this.keep({ k: clamp(Math.round(to * 100) / 100, LEAST, MOST) });
    this.rect = null;
    this.fit();
    this.tell();
  }
}

module.exports = { PenPanel, placeFor, lineOf, PAD, WIDTH };
