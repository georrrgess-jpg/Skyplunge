'use strict';
// Human-feeling mouse and keyboard on top of the raw platform backend, plus
// the watcher that notices when the real user takes over.
const EventEmitter = require('events');
const privateView = require('../private-view');

const backend = process.platform === 'win32' ? require('./win32') : require('./linux');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TAKEOVER_PX = 40;
const GLIDE_MS = { instant: 0, fast: 60, balanced: 150, slow: 440 };

class Aborted extends Error {
  constructor(why = 'aborted') {
    super(why);
    this.name = 'Aborted';
  }
}

/** Said to the model, and through it to the user. */
class OutOfReach extends Error {
  constructor(title) {
    super(`“${String(title || 'That window').replace(/\s+/g, ' ').slice(0, 60)}” runs as administrator, so Windows keeps Bob’s mouse and keyboard out of it, and nothing has happened. Don’t try again: ask the user to do this step themselves`);
    this.name = 'OutOfReach';
  }
}

const REPEATS_MS = 240;

/**
 * Windows knows its windows by number and refuses the same number as text, which is how it gets noted to be compared. That refusal
 * looked like a window without a title and without boxes, and like one that does not come to the front.
 */
const handle = (id) => (typeof id === 'string' && /^-?\d+$/.test(id) ? Number(id) : id);

class Input extends EventEmitter {
  constructor() {
    super();
    this.speed = 'fast';
    this.expected = null; // where Bob last left the pointer
    this.injectedAt = 0;
    this.ownEscAt = 0; // only Bob's own Escape is ignored, so yours works even while he types
    this.lastUserAt = 0;
    this.lastEsc = 0;
    this.escWasDown = false;
    this.escAt = this.polledAt = 0;
    this.watching = false;
    this.held = new Set();
    this.bobMovedLast = false;
    this.moved = {}; // which windows were put somewhere, and by which call
    this.sameScreen = () => true;
    this.raw = backend;
    this.share = null; // see ../desk/share.js
  }

  // --- user watcher -------------------------------------------------------
  startWatching() {
    this.polledAt = 0; // a tap from before he looked is none of his business
    if (this.timer) return;
    this.expected = backend.cursor();
    this.timer = setInterval(() => this.poll(), process.platform === 'win32' ? 12 : 60);
  }

  /** Windows rounds short waits up to 16 ms unless asked not to. Only while working, as it costs battery. */
  hurry(on) {
    this.hurrying = Math.max(0, (this.hurrying || 0) + (on ? 1 : -1));
    if (this.hurrying === (on ? 1 : 0)) backend.fineTimers?.(on);
  }

  stopWatching() {
    clearInterval(this.timer);
    this.timer = null;
    this.bobMovedLast = false;
  }

  poll() {
    const now = Date.now();
    const { down: esc, tapped } = backend.escape?.() || { down: backend.escapeDown() };
    // On a busy PC a whole tap falls between two looks. It counts too, unless Bob has pressed Escape himself since the last
    // one, or it is held: from a quarter of a second on, Windows presses a held key again and again.
    const missed = tapped && this.ownEscAt < this.polledAt && (this.escWasDown ? now - this.escAt < REPEATS_MS : !esc);
    this.polledAt = now;
    if (((esc && !this.escWasDown) || missed) && now - this.ownEscAt > 80) {
      this.escAt = now;
      if (now - this.lastEsc < 1000) {
        this.lastEsc = 0;
        this.emit('panic');
      } else this.lastEsc = now;
    }
    this.escWasDown = esc;

    if (this.gliding) return; // glide() checks for itself, step by step
    const p = backend.cursor();
    if (this.expected && Math.hypot(p.x - this.expected.x, p.y - this.expected.y) > TAKEOVER_PX) this.noteUser(p);
    else if (now - this.injectedAt > 150 && backend.anyKeyDown()) this.noteUser(p, true);
  }

  /** @param pressed a key or a button of the mouse is down */
  noteUser(p, pressed = false) {
    this.expected = p;
    // A window the user takes over is no longer safe for automatic cleanup.
    // Share can hide that activity and virtualize foreground() for Bob. Tell
    // the workspace only the real window handle, never the key or location.
    if (this.listenerCount('physical')) {
      let id;
      try { id = this.raw.foreground(); } catch { /* no reliable target */ }
      this.emit('physical', id || 0);
    }
    if (this.share?.beside(p, pressed)) return void (this.bobMovedLast = false); // in their own window on another monitor
    this.lastUserAt = Date.now();
    this.bobMovedLast = false;
    this.emit('user', { ...p, pressed });
  }

  userIdleFor() {
    return Date.now() - this.lastUserAt;
  }

  mark() {
    this.injectedAt = Date.now();
  }

  /** Windows drops what goes to a window that runs as administrator, and says nothing. So he does. @returns its name, or '' */
  blocked(id = this.foreground()) {
    try {
      return backend.outOfReach?.(id) ? backend.titleOf(id) || 'That window' : '';
    } catch {
      return '';
    }
  }
  reach(id) {
    this.permit(id);
    const title = this.blocked(id);
    if (title) throw new OutOfReach(title);
  }

  // Check the physical destination at dispatch. A queued job can lose focus
  // to a private page long after planning has finished. Key-up and button-up
  // must still be delivered if focus changes with a modifier held.
  permit(id) {
    if (!this.protectedGame && !privateView.active()) return;
    const target = id ?? backend.foreground();
    if (privateView.isProtected(target) || (!target && privateView.active()) || this.protectedGame?.(target)) {
      throw new Aborted('This window is reserved for you. Switch to a different window to continue.');
    }
  }

  permitPoint(x, y) {
    if (!this.protectedGame && !privateView.active()) return;
    if (x == null) ({ x, y } = backend.cursor());
    this.permit(this.windowAt(x, y));
  }

  // --- actions ------------------------------------------------------------
  async glide(x, y, signal) {
    return this.share ? this.share.during(() => this.glideNow(x, y, signal), signal, { stay: true }) : this.glideNow(x, y, signal);
  }
  async glideNow(x, y, signal) {
    if (signal?.aborted) throw new Aborted();
    this.permitPoint(x, y);
    const from = backend.cursor();
    const dist = Math.hypot(x - from.x, y - from.y);
    const base = GLIDE_MS[this.speed] ?? 110;
    // Between monitors there may be no screen under a straight path, so jump.
    // Nearby controls should take a fraction of a cross-window move.
    // Preserve Slow for people who follow the pointer as Bob works.
    const nearby = this.speed === 'fast' ? dist / 220 : this.speed === 'balanced' ? dist / 180 : 1.4;
    const ms = dist < 4 || !this.sameScreen(from, { x, y }) ? 0 : base * Math.min(nearby, 1.4, 0.55 + dist / 1400);
    this.emit('glide', { x, y, ms });
    this.gliding = this.bobMovedLast = true; // from the first moment, or his bar would take the click on what lies beneath it
    try {
      const t0 = Date.now();
      let last = from;
      while (ms > 0) {
        const t = Math.min(1, (Date.now() - t0) / ms);
        const e = 1 - Math.pow(1 - t, 3);
        if (signal?.aborted) throw new Aborted();
        const now = backend.cursor();
        if (Math.hypot(now.x - last.x, now.y - last.y) > TAKEOVER_PX) {
          this.noteUser(now);
          throw new Aborted('user');
        }
        last = { x: Math.round(from.x + (x - from.x) * e), y: Math.round(from.y + (y - from.y) * e) };
        backend.moveTo(last.x, last.y);
        if (t >= 1) break;
        await sleep(7);
      }
      if (signal?.aborted) throw new Aborted();
      if (!ms) backend.moveTo(Math.round(x), Math.round(y));
      this.expected = { x: Math.round(x), y: Math.round(y) };
      this.bobMovedLast = true;
      this.mark();
    } finally {
      this.gliding = false;
    }
  }

  async withMods(mods, fn) {
    const down = [];
    try {
      for (const m of mods) {
        this.press(m, true);
        down.push(m);
      }
      return await fn();
    } finally {
      for (const m of down.reverse()) this.press(m, false);
    }
  }

  press(name, down) {
    if (down) this.permit();
    if (/^esc(ape)?$/.test(name)) this.ownEscAt = Date.now();
    backend.keyEvent(name, down);
    if (down) this.held.add(name);
    else this.held.delete(name);
    this.mark();
  }

  /** @param sure asked when the pointer is there and nothing is pressed yet; it throws when that is no longer the place */
  async click(x, y, { button = 'left', count = 1, mods = [], signal, sure } = {}) {
    return this.share ? this.share.during(() => this.clickNow(x, y, { button, count, mods, signal, sure }), signal) : this.clickNow(x, y, { button, count, mods, signal, sure });
  }
  async clickNow(x, y, { button = 'left', count = 1, mods = [], signal, sure } = {}) {
    await this.glide(x, y, signal);
    if (signal?.aborted) throw new Aborted();
    await sure?.();
    if (signal?.aborted) throw new Aborted();
    await this.onSpot(x, y);
    if (signal?.aborted) throw new Aborted();
    this.reach(this.windowAt(x, y));
    this.emit('click', { x, y, button, count });
    await this.withMods(mods, async () => {
      for (let i = 0; i < count; i++) {
        if (signal?.aborted) throw new Aborted();
        if (i) {
          const p = backend.cursor();
          if (Math.hypot(p.x - Math.round(x), p.y - Math.round(y)) > 1) throw new Aborted('user');
        }
        this.permitPoint();
        this.mark(); // the look before the press may have taken a while, and his own button is not the user's
        backend.button(button, true);
        await sleep(12);
        backend.button(button, false);
        if (i < count - 1) await sleep(45);
      }
    });
    this.mark();
  }

  /** A nudge of the mouse in the last moment is too small to be a wish for it, but enough to miss a small button. */
  async onSpot(x, y) {
    const want = { x: Math.round(x), y: Math.round(y) };
    for (let i = 0; i < 3; i++) {
      const p = backend.cursor(), off = Math.hypot(p.x - want.x, p.y - want.y);
      if (off <= 1) return;
      if (off > TAKEOVER_PX) {
        this.noteUser(p);
        throw new Aborted('user');
      }
      backend.moveTo(want.x, want.y);
      await sleep(4);
    }
    const p = backend.cursor();
    if (Math.hypot(p.x - want.x, p.y - want.y) > 1) throw new Aborted('The pointer could not reach that control.');
  }

  /**
   * @param more { mods: keys held meanwhile, sure: asked before the button goes down, landing: asked over the target while it still is
   * down, which gives another place, or throws; then esc takes it back before the button is let go }
   */
  async drag(x, y, x2, y2, signal, more) {
    this.moved = {};
    return this.share ? this.share.during(() => this.dragNow(x, y, x2, y2, signal, more), signal) : this.dragNow(x, y, x2, y2, signal, more);
  }
  async dragNow(x, y, x2, y2, signal, { mods = [], sure, landing } = {}) {
    this.permitPoint(x2, y2);
    await this.glide(x, y, signal);
    if (signal?.aborted) throw new Aborted();
    await sure?.();
    if (signal?.aborted) throw new Aborted();
    await this.onSpot(x, y);
    if (signal?.aborted) throw new Aborted();
    this.permitPoint();
    await this.withMods(mods, async () => {
      this.mark();
      backend.button('left', true);
      try {
        await sleep(60);
        const speed = this.speed;
        this.speed = speed === 'instant' ? 'fast' : speed; // drop targets need to see movement
        try {
          await this.glide(x2, y2, signal);
          for (let i = 0; landing && i < 2; i++) {
            const next = await landing();
            if (signal?.aborted) throw new Aborted();
            if (!next) break;
            this.permitPoint(next.x, next.y);
            await this.glide(next.x, next.y, signal);
          }
        } catch (e) {
          if (landing) this.letGo(); // else it would be dropped on whatever lies there
          throw e;
        } finally {
          this.speed = speed;
        }
        await sleep(60);
      } finally {
        backend.button('left', false);
        this.mark();
      }
    });
  }

  /** Esc, which ends a drag without a drop. Bob's own, so that nobody takes it for the user's. */
  letGo() {
    this.ownEscAt = Date.now();
    try {
      backend.keyEvent('esc', true);
      backend.keyEvent('esc', false);
    } catch (e) {
      console.error('The drag could not be taken back:', e.message);
    }
  }

  /**
   * Draws one line through all the points with the button held, for paint programs and signatures.
   * @param pace how it is done where hundreds of lines follow each other: { step dots at a time, wait ms after each, down and up ms at the ends, hop: so near the next one begins without a glide }
   */
  async stroke(points, signal, pace) {
    return this.share ? this.share.during(() => this.strokeNow(points, signal, pace), signal) : this.strokeNow(points, signal, pace);
  }
  async strokeNow(points, signal, { step = 14, wait = 3, down = 40, up = 30, hop = 0, sure } = {}) {
    const from = backend.cursor(), first = points[0];
    if (hop && this.expected && Math.hypot(from.x - this.expected.x, from.y - this.expected.y) <= TAKEOVER_PX && Math.hypot(from.x - first.x, from.y - first.y) <= hop) {
      if (signal?.aborted) throw new Aborted();
      this.permitPoint(first.x, first.y);
      this.bobMovedLast = true;
      backend.moveTo(first.x, first.y);
      this.expected = { x: first.x, y: first.y };
      this.mark();
      await sleep(4);
    } else await this.glide(first.x, first.y, signal);
    if (signal?.aborted) throw new Aborted();
    await this.onSpot(first.x, first.y);
    // The canvas or its window may have moved during the approach.
    // The last target check and the press are synchronous.
    if (signal?.aborted) throw new Aborted();
    sure?.();
    if (signal?.aborted) throw new Aborted();
    this.permitPoint();
    backend.button('left', true);
    try {
      await sleep(down);
      this.gliding = true; // this loop watches for the user itself
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
        for (let k = 1; k <= steps; k++) {
          if (signal?.aborted) throw new Aborted();
          const at = backend.cursor();
          if (Math.hypot(at.x - this.expected.x, at.y - this.expected.y) > TAKEOVER_PX) {
            this.noteUser(at);
            throw new Aborted('user');
          }
          const p = { x: Math.round(a.x + ((b.x - a.x) * k) / steps), y: Math.round(a.y + ((b.y - a.y) * k) / steps) };
          this.permitPoint(p.x, p.y);
          backend.moveTo(p.x, p.y);
          this.expected = p;
          this.mark();
          await sleep(wait);
        }
      }
      await sleep(up);
    } finally {
      this.gliding = false;
      backend.button('left', false);
      this.mark();
    }
  }

  async scroll(x, y, amount, horizontal, signal) {
    return this.share ? this.share.during(() => this.scrollNow(x, y, amount, horizontal, signal), signal) : this.scrollNow(x, y, amount, horizontal, signal);
  }
  async scrollNow(x, y, amount, horizontal, signal) {
    if (x !== null) await this.glide(x, y, signal);
    const step = Math.sign(amount) * Math.max(1, Math.round(Math.abs(amount) / 8));
    for (let left = Math.abs(amount); left > 0; left -= Math.abs(step)) {
      if (signal?.aborted) throw new Aborted();
      this.permitPoint();
      backend.wheel(Math.sign(amount) * Math.min(left, Math.abs(step)), horizontal);
      await sleep(12);
    }
    this.mark();
  }

  async combo(keys, signal) {
    return this.share ? this.share.during(() => this.comboNow(keys, signal), signal) : this.comboNow(keys, signal);
  }
  async comboNow(keys, signal) {
    if (signal?.aborted) throw new Aborted();
    this.permit();
    keys.forEach((k) => backend.vkFor(k)); // reject unknown keys before pressing anything
    if (await this.desk?.(keys)) return; // a window to another monitor, see parts/desk.js
    if (keys.length === 2 && keys[0] === 'win' && (await this.place(keys[1]))) return;
    if (this.share) await this.share.sure(signal);
    if (signal?.aborted) throw new Aborted();
    this.reach();
    const mods = keys.slice(0, -1);
    const main = keys[keys.length - 1];
    await this.withMods(mods, async () => {
      this.press(main, true);
      await sleep(14);
      this.press(main, false);
    });
    await sleep(10);
  }

  /** The same key many times in a row, as when it is held down. */
  async taps(key, times, signal) {
    return this.share ? this.share.during(() => this.tapsNow(key, times, signal), signal) : this.tapsNow(key, times, signal);
  }
  async tapsNow(key, times, signal) {
    for (let i = 0; i < times; i++) {
      if (signal?.aborted) throw new Aborted();
      if (this.share && i % 12 === 0) await this.share.sure(signal);
      if (signal?.aborted) throw new Aborted();
      this.press(key, true);
      this.press(key, false);
      if (i % 4 === 3) await sleep(6);
    }
    await sleep(10);
  }

  /**
   * Puts the window in front on one half of its screen, or from there in a corner.
   * Windows' own win+left then offers the other windows for the free half, which
   * takes the keyboard and swallows whatever comes next, so Bob does it himself.
   * @param side left | right, then up | down for a corner
   * @returns false when that is a matter for Windows
   */
  async place(side) {
    if (!backend.setFrame) return false;
    const id = backend.foreground(), corner = side === 'up' || side === 'down';
    const near = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 3);
    if (corner ? !(this.placed?.id === id && near(backend.frame(id), this.placed.at)) : side !== 'left' && side !== 'right') return false;
    const room = backend.workArea(id);
    if (!room || !backend.foregroundTitle()) return false;
    delete this.moved[id];
    this.mark();
    if (backend.unfold(id)) await sleep(60);
    const old = backend.frame(id), half = Math.round(room.w / 2);
    const right = (corner ? this.placed.side : side) === 'right';
    const want = { x: right ? room.x + half : room.x, y: room.y, w: right ? room.w - half : half, h: room.h };
    if (corner) Object.assign(want, { y: side === 'down' ? room.y + Math.round(room.h / 2) : room.y, h: Math.round(room.h / 2) });
    else if (old && !backend.sizable(id)) Object.assign(want, { x: right ? room.x + room.w - old.w : room.x, y: old.y, w: old.w, h: old.h }); // a box of a fixed size only moves over
    let at = null;
    for (let i = 0; i < 2 && !near(at, want); i++) {
      if (!backend.setFrame(id, want)) return false;
      for (const end = Date.now() + 250; Date.now() < end && !near((at = backend.frame(id)), want); ) await sleep(15);
      // Some programs will not be that narrow: then their outer edge goes to the edge of the screen.
      if (right && at && at.w > want.w + 3) Object.assign(want, { x: room.x + room.w - at.w, w: at.w });
    }
    if (at && old && !near(at, want) && this.placed?.id !== id) at = await this.stirs(id, old);
    this.placed = { id, side: right ? 'right' : 'left', at: at || want };
    this.stays(id, want);
    return true;
  }

  // A completion uses one contiguous Unicode SendInput batch. No clipboard,
  // Enter, Tab, or asynchronous gap after the writer's last field check.
  complete(hwnd, words) {
    if (!words || words.length > 600 || /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(words) ||
        this.share?.work?.() || this.raw.anyKeyDown() || String(this.raw.foreground()) !== String(hwnd)) return false;
    this.reach(hwnd);
    this.raw.typeChunk(words);
    this.mark();
    return true;
  }

  /**
   * @param still asked before every few letters, with how many are out; once it says no, the rest stays unwritten. It may take its time
   * @param piece so many letters go out at once
   */
  async type(text, signal, still, piece) {
    return this.share ? this.share.during(() => this.typeNow(text, signal, still, piece), signal) : this.typeNow(text, signal, still, piece);
  }
  async typeNow(text, signal, still, piece = 12) {
    const chars = Array.from(text), { share } = this, before = share?.active ? await share.stands() : null;
    this.reach();
    if (!chars.length) return;
    // How many are out, in characters and in the units that a text is counted in; how often they had gone to their window by then
    let i = 0, out = 0, breaks = share?.breaks || 0, unsure = false;
    for (;;) {
      do {
        if (signal?.aborted) throw new Aborted();
        if (share) await share.sure(signal);
        if (share && share.breaks !== breaks) (breaks = share.breaks), (unsure = true);
        if (unsure) {
          const n = await share.arrived(before, text.slice(0, out), signal);
          if (n === null) continue;
          unsure = false;
          if (n < out) (out = n), (i = Array.from(text.slice(0, n)).length);
        }
        if (i < chars.length && still && !(await still(out))) return;
      } while (unsure || share?.away()); // while that was looked at they may have gone to their window
      if (i >= chars.length) return;
      if (signal?.aborted) throw new Aborted();
      this.permit();
      const some = chars.slice(i, i + piece).join('');
      backend.typeChunk(some);
      i += piece;
      out += some.length;
      this.mark();
      await sleep(8);
      if (i >= chars.length && !(share?.away() && share.tells(before, out))) return;
    }
  }

  /** The left button goes down and stays down until it is let go: "press and hold". */
  button(down) {
    if (down) this.permitPoint();
    backend.button('left', down);
    this.pressing = down;
    this.mark();
  }

  // Never leave the user with a stuck key or button.
  releaseAll() {
    if (this.pressing) {
      try {
        this.button(false);
      } catch {}
    }
    for (const k of [...this.held]) {
      try {
        this.press(k, false);
      } catch {}
    }
  }

  cursor() { return backend.cursor(); }
  foreground() { return this.share?.work() || backend.foreground(); }
  foregroundExe() { try { return backend.exeOfWindow?.(this.foreground()) || ''; } catch { return ''; } }
  foregroundTitle() {
    try {
      const work = this.share?.work();
      return (work ? backend.listWindows().find((w) => String(w.id) === String(work))?.title : backend.foregroundTitle()) || '';
    } catch { return ''; }
  }
  listWindows() {
    try {
      const work = this.share?.work(), all = backend.listWindows();
      return work ? all.map((w) => ({ ...w, front: String(w.id) === String(work) })) : all;
    } catch { return []; }
  }
  /** The window in front, as listWindows() gives it. */
  front() {
    try {
      if (this.share?.work()) return this.listWindows().find((w) => w.front);
      return backend.frontWindow ? backend.frontWindow() : backend.listWindows().find((w) => w.front);
    } catch {}
  }
  showForeground(how, id) { this.mark(); return backend.showForeground(how, handle(id)); }
  closeWindow(id) { this.mark(); return backend.closeWindow(handle(id)); }
  /** The window that a click at this point would go to, or 0. */
  windowAt(x, y) { try { return backend.windowAt?.(x, y) || 0; } catch { return 0; } }
  /** The same when it is one of Bob's own, and he is not at work in it; else 0. */
  ownAt(x, y) {
    try {
      const id = backend.windowAt?.(x, y);
      return id && backend.ownWindow?.(id) && String(id) !== String(this.foreground()) ? id : 0;
    } catch {
      return 0;
    }
  }
  /** The window whose own X is at this point, or 0. */
  closerAt(x, y) { try { return backend.closerAt?.(x, y) || 0; } catch { return 0; } }
  /** Where the X of a window is, or null. */
  closeSpot(id) { try { return backend.closeSpot?.(handle(id)) || null; } catch { return null; } }
  /** Boxes, menus and the like that lie on top of a window, topmost first. */
  popupsOver(id) { try { return backend.popupsOver?.(handle(id)) || []; } catch { return []; } }
  /** Whether a menu of this window is open, or has the keyboard with nothing dropped down. */
  menuOpen(id) { try { return !!backend.menuOpen?.(handle(id)); } catch { return false; } }
  /** The letters on the rows of the keyboard in use there, or null. */
  keyRows(id) { try { return backend.keyRows?.(handle(id)) || null; } catch { return null; } }
  titleOf(id) { try { return (id && backend.titleOf?.(handle(id))) || ''; } catch { return ''; } }
  /** Whether a window is a box of a fixed size, as dialogs are. */
  isBox(id) { try { return backend.sizable ? !backend.sizable(handle(id)) : false; } catch { return false; } }
  windowInfo(id) { return backend.windowInfo(handle(id)); }
  /** The inside of a window in real pixels: { x, y, w, h }, or null when it cannot be told. */
  area(id) { try { const a = backend.area(handle(id)); return a && a.w > 0 && a.h > 0 ? a : null; } catch { return null; } }
  /** Where a window is or goes back to: { state: 'normal' | 'max' | 'min', x, y, w, h } in real pixels, or null. */
  placement(id) { try { return backend.placement?.(handle(id)) || null; } catch { return null; } }
  /** Which program has this window: { pid, path } */
  programOf(id) { try { return backend.programOf?.(handle(id)) || { pid: 0, path: '' }; } catch { return { pid: 0, path: '' }; } }
  /** Whether all of these keys are down now, or undefined where that cannot be told. */
  holding(names) { try { return backend.holding?.(names); } catch {} }
  frame(id) { try { return backend.frame?.(handle(id)) || null; } catch { return null; } }
  /** Only a real, unprotected foreground window, never a shared virtual one. */
  taskWindow(id) {
    try {
      if (this.share?.work?.()) return null;
      this.permit(id);
      return backend.taskWindow?.(handle(id)) || null;
    } catch { return null; }
  }
  /** A single non-activating frame request. No unmaximizing, delayed retries,
   * focus changes or holding the frame against a subsequent manual move. */
  fitWindow(id, goal, still) {
    if (!backend.setFrame || !still()) return false;
    this.permit(id);
    this.moved[id] = {};
    this.mark();
    return !!backend.setFrame(handle(id), goal);
  }
  monitorAt(x, y) { try { return backend.monitorAt?.(x, y) || null; } catch { return null; } }
  raise(id) { this.mark(); return backend.raise?.(handle(id)); }
  /** Puts a window somewhere, at its usual, full or no size. @returns false when it may not be moved */
  async putWindow(id, { state = 'normal', ...want }) {
    if (!backend.setFrame) return false;
    this.mark();
    const near = (a) => a && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - want[k]) <= 3);
    const now = this.placement(id);
    if (!now) return false;
    // Told again meanwhile, it goes where it was sent last, and this one leaves it alone.
    const turn = (this.moved[id] = {}), mine = () => this.moved[id] === turn;
    if (now.state === state && near(now)) return true;
    // Out of full size first. One that was at full size before it was put away needs that twice.
    for (let i = 0; i < 2 && now.state !== 'normal' && mine() && backend.unfold(id); i++) await sleep(60);
    if (!mine()) return true;
    if (!near(backend.frame(id))) {
      const size = backend.frame(id), fixed = !backend.sizable(id) && size; // a box of a fixed size only moves
      if (fixed) Object.assign(want, { w: size.w, h: size.h });
      // On a screen with another scale Windows changes the size once more, so it is told twice.
      for (let i = 0; i < 3 && mine() && !near(backend.frame(id)); i++) {
        if (!backend.setFrame(id, want)) return false;
        for (const end = Date.now() + 160; Date.now() < end && mine() && !near(backend.frame(id)); ) await sleep(15);
      }
      if (mine() && !near(backend.frame(id))) await this.stirs(id, size);
    }
    if (!mine()) return true;
    if (state !== 'normal') backend.setState(id, state);
    else this.stays(id, want, turn);
    return true;
  }
  /** One that is still busy opening hears only later that it was moved. @returns where it then is */
  async stirs(id, from) {
    let at = backend.frame(id);
    for (const end = Date.now() + 2000; at && from && Date.now() < end && ['x', 'y', 'w', 'h'].every((k) => at[k] === from[k]); at = backend.frame(id)) await sleep(30);
    return at;
  }
  /** A window that has only just opened may put itself back where it wanted to be. Once that is seen, it is told again. */
  stays(id, want, turn = {}) {
    const same = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= 3);
    const at = this.frame(id), user = this.lastUserAt;
    this.moved[id] = turn;
    if (!at) return;
    for (const ms of [250, 600, 1100]) {
      setTimeout(() => {
        if (this.moved[id] !== turn || this.lastUserAt !== user) return; // it has been sent somewhere else since, or taken there by hand
        if (!same(this.frame(id), at) && this.placement(id)?.state === 'normal') backend.setFrame(id, want);
      }, ms).unref?.();
    }
  }
  /**
   * Windows often refuses a plain request for the front, and gives in after a tap of a harmless key. That key must not reach a
   * game or a private page: there he asks without it, and takes a no. Anywhere else the user's program has to get its keyboard back.
   */
  gentle(id) {
    return privateView.active() || this.protectedGame?.(backend.foreground()) || this.protectedGame?.(id) ? { keys: false } : undefined;
  }
  focusWindow(id, options) {
    id = handle(id);
    if (options?.keys === false) return backend.focusWindow(id, { keys: false });
    if (this.share?.quietly(id)) return true;
    this.mark();
    this.share?.goes(id);
    return backend.focusWindow(id, this.gentle(id));
  }
  /**
   * Lets a window that never takes the keyboard feel the mouse all the same. On Windows, Chromium throws away
   * the press of a click on such a window; only the release arrives, and no button of it would ever work. There
   * is one exception, made for touch screens, which holds for a single click. So it is asked for at each one.
   */
  takeClicks(win) {
    if (process.platform !== 'win32') return;
    const id = Number(win.getNativeWindowHandle().readBigUInt64LE());
    win.hookWindowMessage(0x21, () => win.isDestroyed() || win.isFocusable() || backend.letClick(id)); // WM_MOUSEACTIVATE
    // Now and then Windows goes on sending the mouse through a window that has just been told to take it, and the
    // click lands on whatever lies beneath. So as soon as one takes it, a look shows whether it does.
    const set = win.setIgnoreMouseEvents.bind(win);
    let turn = 0;
    win.setIgnoreMouseEvents = (ignore, options) => {
      set(ignore, options);
      const mine = ++turn;
      if (ignore) return;
      const look = (left) => {
        if (mine !== turn || win.isDestroyed() || this.gliding || !win.isVisible()) return;
        const p = backend.cursor(), under = backend.windowAt(p.x, p.y);
        if (under && !backend.ownWindow(under)) {
          this.leaks = [...(this.leaks || []).slice(-9), backend.styles(id, under)];
          set(true);
          set(false);
          win.moveTop();
        }
        if (left) setTimeout(look, 90, left - 1).unref?.();
      };
      setTimeout(look, 15, 4).unref?.();
    };
  }
  /** Gives one of Bob's own windows the keyboard. They don't take it when clicked, and Windows may then refuse a plain focus(). */
  focusOwn(win) {
    win.focus();
    if (process.platform === 'win32' && win.getNativeWindowHandle) {
      const id = Number(win.getNativeWindowHandle().readBigUInt64LE());
      if (Number(backend.foreground()) !== id) backend.focusWindow(id, this.gentle(id));
    }
    win.webContents?.focus?.();
  }
}

module.exports = { Input, Aborted, sleep, GLIDE_MS, handle };
