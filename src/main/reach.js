'use strict';
// With the keyboard to everything of Bob's that lies on the desktop: the bar, the tasks, a card, the widgets, the board.
// None of these windows takes the keyboard by itself, so that nobody loses their place while they write. F6 goes on from one
// to the next, as between the parts of any window in Windows, Shift F6 goes back, and Escape puts away what may be put away
// and gives the keyboard back to the program it came from.

const STEP = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] };

class Reach {
  constructor(input) {
    this.input = input;
    this.all = [];
    this.at = null; // the one that has the keyboard from here
    this.before = null; // the program that had it
  }

  /**
   * @param one.win    () => its window
   * @param one.shown  () => whether there is something to see
   * @param one.name   what it is called: "the card"
   * @param one.take   (on) => gives it the keyboard or takes it away, for a window that sees to that itself
   * @param one.move   (x, y) => moves it, with Alt and the arrows
   * @param one.before (id) => the program that had the keyboard before it, or puts that there
   * @param one.away   () => puts it away; without this Escape only gives the keyboard back
   */
  add(one) {
    this.all.push(one);
    return () => (this.all = this.all.filter((x) => x !== one));
  }

  here() {
    return this.all.filter((x) => {
      const win = x.win();
      return win && !win.isDestroyed() && x.shown();
    });
  }

  /** The one after this window, or null when there is no other. */
  next(win, back = false) {
    const here = this.here(), i = here.findIndex((x) => x.win() === win);
    const to = here[(i + (back ? -1 : 1) + here.length) % here.length];
    return !to || to.win() === win ? null : to;
  }

  /** @param from the one that has the keyboard now */
  go(one, from = this.at) {
    const before = from?.before?.() || this.before || this.input.foreground(); // the program they came from, and not one of his own windows
    if (from && from !== one) from.take ? from.take(false, { back: false }) : this.leave(from, false);
    this.at = one;
    this.before = before;
    if (one.take) return one.take(true), void one.before?.(before);
    const win = one.win();
    win.setFocusable(true);
    this.input.focusOwn(win);
    win.setAlwaysOnTop(true, 'screen-saver', one.level ?? 3); // changing focusability can drop this
  }

  /** For a window that does not see to it itself. @param back whether the program they came from gets the keyboard */
  leave(one, back = true) {
    const win = one.win(), { before } = this;
    this.at = this.before = null;
    if (win && !win.isDestroyed()) {
      win.setFocusable(false);
      win.setAlwaysOnTop(true, 'screen-saver', one.level ?? 3);
    }
    if (back && before) this.input.focusWindow(before, { keys: false });
  }

  /** A key in one of his windows. @returns whether it was meant for this */
  key(win, { type, key, shift, control, alt, meta }) {
    if (type !== 'keyDown' || control || meta) return false;
    const one = this.all.find((x) => x.win() === win);
    if (alt) return !!(STEP[key] && one?.move && this.at === one && (one.move(...STEP[key]), true));
    if (key === 'F6') {
      const to = this.next(win, shift);
      if (to) this.go(to, one);
      return !!to;
    }
    if (key !== 'Escape' || !one || one.take || this.at !== one) return false; // the others know what Escape is there
    this.leave(one);
    one.away?.();
    return true;
  }

  /** The keyboard went elsewhere, by a click for instance. */
  lost(win) {
    if (this.at?.win() !== win) return;
    if (!this.at.take) return this.leave(this.at, false);
    this.at = this.before = null;
  }
}

module.exports = { Reach };
