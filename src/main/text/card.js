'use strict';
// The card with a text that Bob does not put anywhere by himself: a long answer, a translation, or
// new words for a text that can only be read. It comes up beside the pointer, takes no
// keyboard away, and clicks beside it go through to what is below.
// It also stands beside a text that he has just changed: as a narrow strip with its level, its dialect and its versions, and
// as a card that compares old and new. What is chosen there goes to `on.act`; nothing of it is kept once it is closed.
const { grown } = require('../ease');
const manner = require('../manner');

const WIDTH = 408, HEIGHT = 440, PAD = 24, GAP = 18, EDGE = 12;
const SIZES = { text: [WIDTH, HEIGHT], strip: [760, 430], versions: [464, 560], compare: [464, 600] };
const LOW = 54; // so high is the strip while nothing of it is open
const LEAVE_MS = 200, FIND_MS = 350;
const STAYS_MS = 8000, OPEN_MS = 45000; // the strip goes by itself: with nothing open, and with something open that nobody looks at
const TOGETHER_MS = { usual: 600, dialect: 250 }; // choices this close together are one. A dialect is mostly done for nothing, so it need not wait for more
const OFFERED_AT = 2; // so many times a day the same choice, and he asks whether it should stay
const ACTS = new Set(['version', 'compare', 'ways', 'way', 'mine', 'live']);
const STEP = 60; // so far one kept card lies below the other: the titles of all of them can be read

class TextCard {
  /**
   * @param on { copy(), replace(), read(), closed(), act(what, value): what was chosen, see ACTS and 'choose'; its promise is over when that is done }
   * @param kept it comes up in the corner instead of beside the pointer, `kept` places below the first one, and its window goes with it
   */
  constructor(ctx, on, { kept = -1 } = {}) {
    Object.assign(this, { ctx, on, kept });
    this.shown = this.ready = this.over = this.open = false;
    this.mode = 'text';
    this.chosen = { day: '', times: new Map() }; // how often what was chosen today
    const { listen } = ctx, win = () => this.win;
    listen(win, 'text:ready', () => {
      this.ready = true;
      this.send('settings', ctx.settings.view?.() || {});
      if (this.shown) this.show(this.now);
    });
    listen(win, 'text:rect', (r) => (this.rect = r && [r.x, r.y, r.width, r.height].every(Number.isFinite) ? r : null));
    for (const what of ['copy', 'replace', 'read']) listen(win, `text:${what}`, () => this.shown && !this.now.busy && on[what]());
    listen(win, 'text:do', (d) => d && typeof d.what === 'string' && this.did(d.what, d.value));
    listen(win, 'text:open', (is) => ((this.open = !!is), (this.since = Date.now())));
    listen(win, 'text:close', () => this.shutIt());
    listen(win, 'text:grab', () => this.grab());
    listen(win, 'text:drop', () => this.drop());
    this.reached = { name: 'the card', win: () => this.win, shown: () => this.shown, away: () => this.shutIt(), move: (x, y) => this.nudge(x, y) };
    ctx.reach?.add(this.reached);
    ctx.onSettings((s) => {
      this.send('settings', s || ctx.settings.view?.() || {});
      if (this.shown && this.spot && !this.drag) this.drag = { dx: 0, dy: 0 }, this.fit(ctx.eyes.current().workArea), this.drop();
    });
  }

  /** How large it is: it grows with the words in it, see ease.js */
  fit(area) {
    const [width, height] = SIZES[this.mode];
    ({ width: this.wide, height: this.high } = grown({ width, height }, this.ctx.large?.(), area));
  }

  send(channel, data) {
    if (this.win && !this.win.isDestroyed()) this.ctx.send(this.win, channel === 'settings' ? channel : `text:${channel}`, data);
  }

  create() {
    if (this.win && !this.win.isDestroyed()) return;
    this.ready = false;
    const { makeWindow, FLOATING } = this.ctx;
    if (!this.wide) this.fit();
    this.win = makeWindow('text', { ...FLOATING, width: this.wide + 2 * PAD, height: this.high + 2 * PAD, title: 'Bob’s card' });
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.win.setContentProtection(true);
    this.win.setIgnoreMouseEvents(true);
  }

  /** Closed while it was still being written: then the rest of that text does not bring it up again. */
  shutIt() {
    const writing = this.shown && this.now?.busy && this.now;
    this.hide(true);
    this.always = null;
    this.shut = writing || null;
  }

  /**
   * @param about { title, text, busy: it is still being written, replace: whether it can be put in the place of the old, note,
   *   mode: 'text', 'strip', 'versions' or 'compare', versions: [{ text, now }], choice, offers, measured: { grade, band }, tongue, old, pairs, ways: { at, list } }
   */
  show(about) {
    const { mode = 'text' } = about;
    if (mode === 'strip' && this.ctx.settings.get?.('rewriteStrip') === false) return;
    if (mode !== 'text') about = this.filled(about);
    this.gone = false;
    if (this.shut?.title === about.title) {
      if (!about.busy) this.shut = null;
      return;
    }
    this.shut = null;
    clearTimeout(this.leaving);
    this.now = about;
    this.since = Date.now();
    const fresh = !this.shown, other = this.mode !== mode;
    this.mode = mode;
    this.shown = true;
    this.at = about.at || this.at;
    this.create();
    if (!this.ready) return;
    if (fresh || !this.spot) this.place();
    else if (other) this.resize();
    if (mode !== 'strip' || this.timer) return this.reveal();
    // First the place: a strip that jumps a moment later would be looked at twice.
    const slow = new Promise((r) => setTimeout(r, FIND_MS));
    Promise.race([this.beside(about), slow]).then(() => this.shown && this.now === about && this.reveal());
  }

  reveal() {
    this.send('show', { ...this.now, up: this.up });
    if (this.timer) return;
    this.move();
    this.win.showInactive();
    this.win.setAlwaysOnTop(true, 'screen-saver', 3);
    this.timer = setInterval(() => this.look(), 40);
  }

  /** What the page needs for the choices: the lists, as far as they fit the language of the text, and the sentences side by side. */
  filled(about) {
    const { offers = {}, old, text = '' } = about, tongue = about.tongue || manner.dialect(text)?.key.slice(0, 2) || manner.level(text)?.tongue || 'en';
    const { levels = manner.LEVELS, dialects = manner.DIALECTS, tones = manner.TONES } = offers;
    const only = (all, ...keys) => all.map((x) => Object.fromEntries(keys.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])));
    let { pairs } = about;
    if (!pairs && old && about.mode === 'compare') {
      try { pairs = require('./compare').pairs(old, text); } catch { pairs = [{ was: [0, old.length], is: [0, text.length] }]; }
    }
    return { ...about, mode: about.mode, tongue, pairs, always: this.always && Date.now() - this.always.at < OPEN_MS ? { said: this.always.said } : null, choice: about.choice || {},
      offers: { levels: only(levels, 'key', 'name', 'line', 'grade'), dialects: only(dialects, 'key', 'name', 'line', 'tongue').filter((d) => d.tongue === tongue), tones: only(tones, 'key', 'name', 'line') } };
  }

  /** The same place for another size: where it stood, as far as there is room. */
  resize() {
    const { high } = this, { workArea } = this.ctx.screen.getDisplayNearestPoint?.({ x: Math.round(this.spot.x + 60), y: Math.round(this.spot.y + (this.up ? high - 20 : 20)) }) || this.ctx.eyes.current();
    this.fit(workArea);
    this.spot = this.inside({ x: this.spot.x, y: this.up ? this.spot.y + high - this.high : this.spot.y }, workArea);
    if (this.win && !this.win.isDestroyed()) this.move();
  }

  /** The strip goes under the line where the new text ends, once that is known: beside it, never on it. */
  async beside(about) {
    const { uia, input, toDip, screen } = this.ctx, hwnd = about.win || input?.foreground?.();
    const caret = (await Promise.resolve(uia?.writing?.(hwnd, { letters: 1 })).catch(() => null))?.caret;
    if (!caret || !toDip || this.now !== about || !this.spot || this.drag || this.over) return;
    const a = toDip({ x: caret.x, y: caret.y }), b = toDip({ x: caret.x + (caret.w || 0), y: caret.y + (caret.h || 0) });
    const { workArea: w } = screen.getDisplayNearestPoint({ x: Math.round(a.x), y: Math.round(a.y) });
    this.fit(w);
    const low = LOW * (this.ctx.large?.() || 1), top = b.y + EDGE, last = w.y + w.height - EDGE;
    this.up = top + this.high > last;
    if (this.up && top + low > last) return void this.place(); // it ends at the very bottom: then where the pointer is
    this.spot = this.inside({ x: a.x - 80, y: this.up ? top + low - this.high : top }, w);
    if (this.timer) this.reveal(), this.move();
  }

  // --- what is chosen on it -----------------------------------------------------------------------
  did(what, value) {
    if (!this.shown || (this.now.busy && what !== 'version')) return;
    this.since = Date.now();
    if (what === 'choose') return this.choose(value);
    if (what === 'hold') return this.hold(value === true);
    if (what === 'back') return this.show({ ...this.now, mode: 'strip', ways: null });
    if (what === 'copy') {
      const one = this.now.versions?.[value - 1];
      if (one) return (this.now = { ...this.now, text: one.text }), this.on.copy();
    }
    if (ACTS.has(what)) return this.act(what, value);
  }

  choose(value) {
    const patch = manner.clean(value, { ends: true });
    if (!Object.keys(patch).length) return;
    this.wanted = { ...this.wanted, ...patch };
    clearTimeout(this.choosing);
    this.choosing = setTimeout(() => {
      const all = this.wanted;
      this.wanted = null;
      if (!this.shown || !all) return;
      this.count(all);
      this.act('choose', all);
    }, Object.keys(this.wanted).some((k) => k !== 'dialect') ? TOGETHER_MS.usual : TOGETHER_MS.dialect);
  }

  /** Has it done, and shows that it is being done. */
  async act(what, value) {
    const mine = (this.doing = {}), { now } = this;
    this.release();
    this.send('wait', true);
    try {
      await this.on.act?.(what, value);
    } finally {
      if (this.doing === mine) {
        this.doing = null;
        this.since = Date.now();
        this.send('wait', false);
        if (this.gone) this.hide();
        else if (what === 'choose' && this.now === now && this.shown) this.reveal(); // nothing came of it, so the old choice stands there again
      }
    }
  }

  /** Who came here with the keyboard gives it back to the document, where the change is made. */
  release() {
    const { reach } = this.ctx;
    if (reach?.at && reach.at === this.reached) reach.leave(reach.at);
  }

  /** The same level or dialect chosen twice in a day: whether it should stay so is asked once, and after a no never again. */
  count(choice) {
    const { settings, parts } = this.ctx, day = new Date().toDateString(), lasting = parts?.manner;
    if (this.chosen.day !== day) this.chosen = { day, times: new Map() };
    for (const k of ['dialect', 'level']) {
      const v = choice[k];
      if (!v) continue;
      const times = (this.chosen.times.get(v) || 0) + 1;
      this.chosen.times.set(v, times);
      if (times < OFFERED_AT || !lasting || (settings.get('mannerNo') || []).includes(v) || lasting.inForce({}).choice[k] === v) continue;
      const name = (k === 'dialect' ? manner.dialectOf(v) : manner.levelOf(v))?.name;
      this.chosen.times.set(v, -Infinity); // once
      if (name) return void (this.always = { at: Date.now(), k, v, said: k === 'dialect' ? `Always ${name}?` : `Always “${name}” when I write for you?` });
    }
  }
  hold(yes) {
    const { always } = this, { settings, parts } = this.ctx;
    if (!always) return;
    if (yes) parts?.manner?.set({ [always.k]: always.v }, { hold: 'always' });
    else settings.set({ mannerNo: [...new Set([...(settings.get('mannerNo') || []), always.v])].slice(-40) });
    this.ctx.broadcast?.();
    this.always = null;
    this.now.always = null;
    this.reveal();
  }

  /** Nobody looks at it, points at it or has the keyboard in it, and nothing is on its way. */
  spent() {
    if (this.mode !== 'strip') return false;
    if (this.over || this.drag || this.doing || this.wanted || this.now.busy || this.win?.isFocused?.()) this.since = Date.now();
    return Date.now() - this.since > (this.open || this.now.always ? OPEN_MS : STAYS_MS);
  }

  /** Beside the pointer, where the text is, and not over it. */
  place() {
    if (this.kept >= 0) {
      const { workArea: w } = this.ctx.eyes.current();
      this.fit(w);
      this.up = false;
      this.spot = this.inside({ x: w.x + w.width - this.wide - 2 * EDGE, y: w.y + 2 * EDGE + this.kept * STEP }, w);
      return;
    }
    const { screen, eyes } = this.ctx, p = screen.getCursorScreenPoint();
    const { workArea: w } = screen.getDisplayNearestPoint?.(p) || eyes.current();
    this.fit(w);
    const right = p.x + GAP + this.wide <= w.x + w.width - EDGE;
    this.up = p.y + GAP + this.high > w.y + w.height - EDGE;
    const x = right ? p.x + GAP : p.x - GAP - this.wide, y = this.up ? p.y - GAP - this.high : p.y + GAP;
    this.spot = this.inside({ x, y }, w);
  }

  inside({ x, y }, w) {
    return { x: Math.max(w.x + EDGE, Math.min(w.x + w.width - this.wide - EDGE, x)), y: Math.max(w.y + EDGE, Math.min(w.y + w.height - this.high - EDGE, y)) };
  }

  /** What is done from the strip may put the card away and bring the strip again: then it simply stays. @param at once */
  hide(atOnce = false) {
    if (this.doing && this.shown && !atOnce) return void (this.gone = true);
    this.doing = null;
    this.shut = null;
    clearTimeout(this.choosing);
    this.wanted = null;
    if (!this.shown) return;
    this.drag = null;
    this.shown = this.over = this.open = false;
    clearInterval(this.timer);
    this.timer = this.spot = null;
    this.on.closed?.();
    if (!this.win || this.win.isDestroyed()) return;
    this.win.setIgnoreMouseEvents(true);
    this.send('hide');
    this.leaving = setTimeout(() => this.win.isDestroyed() || (this.kept >= 0 ? this.win.destroy() : this.win.hide()), LEAVE_MS);
  }

  move() {
    this.win.setBounds({ x: Math.round(this.spot.x) - PAD, y: Math.round(this.spot.y) - PAD, width: this.wide + 2 * PAD, height: this.high + 2 * PAD });
  }

  /** The window takes the mouse only where there is something to see. */
  look() {
    const p = this.ctx.screen.getCursorScreenPoint(), { rect: r, spot } = this;
    if (this.drag) {
      this.spot = { x: p.x - this.drag.dx, y: p.y - this.drag.dy };
      return this.move();
    }
    if (this.spent()) return this.hide();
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
    const { workArea } = this.ctx.screen.getDisplayNearestPoint({ x: Math.round(this.spot.x + this.wide / 2), y: Math.round(this.spot.y + this.high / 2) });
    this.spot = this.inside(this.spot, workArea);
    this.move();
  }

  nudge(x, y) {
    if (!this.shown || !this.spot) return;
    this.drag = { dx: 0, dy: 0 };
    this.spot = { x: this.spot.x + x, y: this.spot.y + y };
    this.drop();
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.leaving);
    clearTimeout(this.choosing);
  }

  /** A new account must never inherit the old card, including a hidden renderer. */
  reset() {
    this.hide(true);
    this.close();
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = this.now = this.shut = this.rect = this.always = null;
    this.chosen = { day: '', times: new Map() };
    this.mode = 'text';
    this.ready = false;
  }
}

module.exports = { TextCard };
