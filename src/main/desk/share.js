'use strict';
// Two at one PC: Bob works on one monitor while the user goes on in their own windows on another.
// Windows has one pointer and one keyboard for both. So what the user does over there does not stop
// him, and what he does with the mouse and keys is fitted into the moments between: when they
// neither move, type nor have a menu open, he takes both for an instant, and gives the pointer and
// their window back as they were. As soon as they do something on his monitor, it is theirs again.
//
// While their window is in front, everybody who asks which window is in front is told Bob's, as
// that is what the work is about.
const { Aborted } = require('../input');

const MOUSE_REST_MS = 280; // after the last move of theirs
const KEY_REST_MS = 900; // ...and after the last key: between two words nobody wants to lose the keyboard
const LINGER_MS = 350; // he keeps it so long for the next step, instead of giving it back in between
const LONGEST_MS = 1500; // without a step
const SAY_MS = 1500; // he waits so long before he says so
const MENU_MS = 25e3; // a menu that stands open so long has been forgotten
const PRESS_MS = 700; // a window that comes to the front so soon after a press of theirs is theirs
const LATELY_MS = 90e3;
const BETWEEN_MS = 1500; // while one window gives way to another none is in front, on a busy PC for a good while
const READS = 80; // letters before the cursor by which he knows how far he has got
const LOST = 48; // no more than that can have gone astray in one go
const DUMB = 3; // a program that has said nothing so often does not tell what stands there
const SETTLE_MS = 500, SEEN_MS = 2500; // what stands there has come to rest after so long, as a busy program answers before it takes the letters that wait for it; the longest that he looks
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => !!a && !!b && String(a) === String(b);

class Share {
  /**
   * @param deps { raw: the backend of ../input, displayAt(point) the id of the monitor there, bobs() the id of his, on() whether it is wanted
   *               and there is more than one monitor, busy() a job is running, said(waiting), behind(n) the last n letters before the cursor }
   */
  constructor({ input, raw, displayAt, bobs, on, busy, said = () => {}, behind = async () => null, now = Date.now }) {
    Object.assign(this, { input, raw, displayAt, bobs, on, busy, said, behind, now });
    this.reset();
  }

  reset() {
    this.stop();
    Object.assign(this, { home: 0, homeAt: null, theirs: 0, held: null, movedAt: 0, keyAt: 0, pressAt: 0, hereAt: 0, none: 0, depth: 0, breaks: 0, dumb: 0, nothing: 0 });
  }

  /** While a job runs. */
  start() {
    this.reset();
    if (!this.on()) return;
    this.goes(this.raw.foreground());
    this.timer = setInterval(() => this.tick(), 50);
    this.timer.unref?.();
  }
  stop() {
    if (this.held) this.release();
    clearInterval(this.timer);
    this.timer = null;
  }

  get active() {
    return !!this.timer && this.busy() && this.on();
  }

  monitorOf(id) {
    const b = this.raw.windowInfo(id);
    return b && b.width > 0 ? this.displayAt({ x: b.x + b.width / 2, y: b.y + b.height / 2 }) : null;
  }
  isHis(display) {
    return display === null || display === this.bobs() || display === this.homeAt;
  }
  alive(id) {
    return !!id && (this.raw.exists ? this.raw.exists(id) : this.raw.listWindows().some((w) => same(w.id, id)));
  }

  // --- what the user does ------------------------------------------------------------------------
  /**
   * The user has moved the mouse or pressed something.
   * @returns true when it was in their own place, so that it is no business of his
   */
  beside(p, pressed) {
    if (!this.active) return false;
    const typing = pressed && !this.raw.buttonDown?.(), front = this.raw.foreground();
    const his = typing ? this.isHis(this.monitorOf(front)) : this.isHis(this.displayAt(p));
    if (his) {
      if (pressed) this.hereAt = this.now();
      if (pressed) this.theirs = 0;
      return false;
    }
    this[typing ? 'keyAt' : 'movedAt'] = this.now();
    if (pressed) this.pressAt = this.now();
    if (pressed && !this.held) this.belongs(front);
    return true;
  }

  /** The window that is theirs, unless it is one of Bob's own, such as the box to write to him. */
  belongs(front) {
    if (front && !this.isHis(this.monitorOf(front)) && this.raw.listWindows().some((w) => same(w.id, front))) this.theirs = front;
  }

  /**
   * Which window is in front, and whose it is. A press of theirs can fall into the same moment as one of his
   * and go unnoticed, so it is the window that counts: one on their side that he has not gone to is theirs.
   */
  look() {
    const front = this.raw.foreground();
    if (!front || same(front, this.theirs) || same(front, this.home)) return front;
    if (this.monitorOf(front) === this.bobs()) return this.held || this.now() - this.pressAt > PRESS_MS || !this.theirs ? (this.goes(front), front) : front;
    const now = this.now();
    if (now - Math.max(this.movedAt, this.pressAt) < LATELY_MS || (!this.held && !this.isHis(this.displayAt(this.raw.cursor())))) this.belongs(front);
    return front;
  }

  /** They have only come through his monitor on the way to theirs. */
  passed() {
    return this.active && this.movedAt >= (this.input.lastUserAt || 0) && this.movedAt > 0 && this.now() - this.hereAt > 1500;
  }

  tick() {
    if (!this.active) return;
    if (this.held) {
      const last = Math.max(this.input.injectedAt || 0, this.held.at);
      if (!this.depth && this.now() - last > (this.held.done ? LINGER_MS : LONGEST_MS)) this.release();
      return;
    }
    const front = this.raw.foreground();
    this.look();
    // Something of his came up in front of them, such as a program that he has started.
    if (this.theirs && !same(front, this.theirs) && this.isHis(this.monitorOf(front)) && this.now() - this.pressAt < LATELY_MS && this.now() - (this.input.injectedAt || 0) > LINGER_MS && this.alive(this.theirs) && !this.raw.menuOpen?.(front)) {
      this.home = front;
      this.raw.focusWindow(this.theirs);
    }
  }

  // --- which window is meant --------------------------------------------------------------------------
  /** Bob's window when theirs is in front of it, or 0 when what is in front is the one. */
  work() {
    if (!this.active) return 0;
    const front = this.look();
    if (!this.theirs || !same(front, this.theirs)) return 0;
    if (this.alive(this.home) && !same(this.home, this.theirs)) return this.home;
    const his = this.raw.listWindows().find((w) => !w.minimized && !same(w.id, this.theirs) && this.isHis(this.monitorOf(w.id)));
    return (this.home = his?.id || 0);
  }
  /**
   * He goes to another window on his side while theirs is in front. It is laid on top there and is his from
   * now on, but the keyboard stays with them until he has something to press.
   */
  quietly(id) {
    if (!this.work() || same(id, this.theirs) || !this.isHis(this.monitorOf(id)) || this.raw.listWindows().some((w) => same(w.id, id) && w.minimized)) return false;
    this.home = id;
    this.raw.raise?.(id);
    return true;
  }
  /** He goes to another window himself. When it lies on their side, he works on both, and there is no side of theirs. */
  goes(id) {
    this.home = id;
    const at = id ? this.monitorOf(id) : null;
    this.homeAt = at === this.bobs() ? null : at;
    if (same(id, this.theirs)) this.theirs = 0;
  }

  // --- taking and giving back ----------------------------------------------------------------------------
  /** Whether mouse and keyboard are with the user on another monitor. */
  needed() {
    if (!this.active) return false;
    this.look();
    return !this.isHis(this.displayAt(this.raw.cursor())) || (!!this.theirs && same(this.raw.foreground(), this.theirs));
  }

  free() {
    const now = this.now();
    if (this.raw.buttonDown?.() || now - this.movedAt < MOUSE_REST_MS || now - this.keyAt < KEY_REST_MS) return false;
    return !this.theirs || !this.raw.menuOpen?.(this.theirs) || now - Math.max(this.movedAt, this.keyAt) > MENU_MS;
  }

  /** Waits for a moment in which they need neither, and takes both. */
  async take(signal) {
    if (this.held) return void Object.assign(this.held, { done: false, at: this.now() });
    if (!this.needed()) return;
    const since = this.now();
    let told = false;
    while (!this.free()) {
      if (!told && this.now() - since > SAY_MS) this.said((told = true));
      await sleep(25);
      if (signal?.aborted) throw new Aborted();
      if (!this.active) return;
    }
    if (told) this.said(false);
    if (!this.needed()) return;
    const front = this.raw.foreground(), p = this.raw.cursor(), goal = this.work();
    this.held = { at: this.now(), window: this.theirs && same(front, this.theirs) ? front : 0, pointer: this.isHis(this.displayAt(p)) ? null : p, done: false };
    if (!goal || same(goal, front)) return;
    for (let i = 0; i < 2; i++) {
      this.raw.focusWindow(goal);
      for (let n = 0; n < 40; n++) {
        if (same(this.raw.foreground(), goal)) return;
        await sleep(8);
      }
    }
    const { at } = this.held;
    this.release();
    if (Math.max(this.movedAt, this.keyAt, this.pressAt) > at) return this.take(signal); // they have clicked in theirs meanwhile, which is no fault of his window
    throw new Error('Windows would not bring that window to the front'); // or the keys would go to theirs
  }

  /** The step is over. What follows at once still gets it as it is. */
  letGo() {
    if (this.held && !this.depth) Object.assign(this.held, { done: true, at: this.now() });
  }

  pointerBack() {
    const { held } = this;
    if (!held?.pointer) return;
    const p = this.raw.cursor(), mine = this.input.expected;
    // Unless they have moved it meanwhile, which says where they want it.
    if (mine && Math.hypot(p.x - mine.x, p.y - mine.y) < 6 && this.isHis(this.displayAt(p))) {
      this.raw.moveTo(held.pointer.x, held.pointer.y);
      this.input.expected = { ...held.pointer };
      this.input.bobMovedLast = false;
      this.input.mark();
    }
  }

  /** Gives both back. A menu of his that is open would close with that, so then they get the pointer only. */
  release() {
    const { held } = this;
    if (!held) return;
    this.pointerBack();
    const front = this.raw.foreground();
    if (held.window && !same(front, held.window) && this.raw.menuOpen?.(front) && this.now() - held.at < 20e3 && this.timer) return void (held.pointer = null);
    this.held = null;
    if (!held.window || same(front, held.window)) return;
    if (this.isHis(this.monitorOf(front))) this.home = front;
    if (this.alive(held.window)) this.raw.focusWindow(held.window);
  }

  /** Whether a key of his would go astray right now: into their window, or nowhere, as theirs is only just coming up. */
  away() {
    if (!this.active) return false;
    if (this.raw.buttonDown?.()) return true;
    const front = this.look();
    if (!front) return this.now() - (this.none ||= this.now()) < BETWEEN_MS;
    this.none = 0;
    return !!this.theirs && same(front, this.theirs);
  }

  /** Before every few keys: have they gone to their window in the middle of it? Then he waits and goes on where he was, and none of it lands in there. */
  async sure(signal) {
    for (let first = true; this.away(); first = false) {
      if (first) this.breaks++;
      if (!this.raw.buttonDown?.() && !this.raw.foreground()) {
        await sleep(8);
        if (signal?.aborted) throw new Aborted();
        continue;
      }
      this.held = null;
      this.movedAt = this.now();
      if (this.raw.buttonDown?.()) {
        await sleep(15);
        if (signal?.aborted) throw new Aborted();
      } else await this.take(signal);
    }
  }

  /** Before he looks at what has the cursor: that has to be in his window, and stay there until he has seen it. */
  async stay(signal) {
    if (this.away()) await this.sure(signal);
    if (this.held) Object.assign(this.held, { done: false, at: this.now() });
  }

  /** Whether that box is on his side. The keyboard follows a window that has come to the front only a moment later, and until then theirs is named. */
  holds({ x, y }) {
    return this.isHis(this.displayAt({ x, y }));
  }

  /** What stands before the cursor, or null when the program does not say. */
  async stands() {
    const r = await Promise.resolve(this.behind(READS)).catch(() => null);
    return typeof r?.text === 'string' ? r.text : null;
  }

  /** Whether what is read there will say how much of so many letters has arrived. */
  tells(before, n) {
    return before !== null || n >= READS + LOST;
  }

  /**
   * They have gone to their window while he typed. Letters that were on their way at that moment may have arrived nowhere, as for
   * an instant no window has the keyboard. So he looks how far his text has got before he goes on.
   * @param before what stood there when he began, or null  @param typed what he has sent since
   * @returns how much of it has arrived, all of it where nobody can tell, or null when they have gone there again meanwhile
   */
  async arrived(before, typed, signal) {
    const all = typed.length;
    const window = this.raw.foreground();
    if (!this.tells(before, all) || same(window, this.dumb)) return all;
    const has = (text) => {
      for (let n = all; n >= Math.max(0, all - LOST); n--) if (text === ((before || '') + typed.slice(0, n)).slice(-READS)) return n;
      return all; // the program writes it its own way, which is not for here
    };
    let last, since = this.now();
    for (const end = since + SEEN_MS; ; await sleep(20)) {
      const text = await this.stands(), at = this.now();
      if (signal?.aborted) throw new Aborted();
      if (this.away()) return null;
      this.nothing = text === null ? this.nothing + 1 : 0;
      if (this.nothing >= DUMB) this.dumb = window; // asked once, and not after every click of theirs
      if (same(window, this.dumb)) return all;
      if (text !== last) (last = text), (since = at);
      if (text === ((before || '') + typed).slice(-READS) || at - since > SETTLE_MS || at > end) return text === null ? all : has(text);
    }
  }

  /** For whatever uses the real mouse or keys. @param stay the pointer has to rest there for a moment */
  async during(fn, signal, { stay = false } = {}) {
    if (!this.depth) await this.take(signal);
    this.depth++;
    try {
      return await fn();
    } finally {
      this.depth--;
      if (!this.depth && this.held) {
        if (!stay) this.pointerBack();
        this.held.at = this.now();
      }
    }
  }
}

module.exports = { Share };
