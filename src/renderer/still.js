// Whether the screen has come to rest. A click changes something, that moves for a moment, and once it stands
// still the next look is worth having. Two things would make him wait for nothing, so he knows about them:
//   - a film, an advertisement or a visualizer never stands still. What goes on moving while he thinks and
//     nobody does anything is not what he waits for,
//   - what he did may show before he begins to wait. The screen just before it is kept to compare with.
// It goes by a small copy of the screen, and has no idea where that comes from.

export const COLS = 96, ROWS = 54; // of the small copy
const CELLS = COLS * ROWS;
const STEP_MS = 15;
const STIRS = 24; // red, green and blue together; less is noise
export const FEW = 0.0015 * CELLS; // so few dots may be a blinking cursor or a clock
const LOOKS = 6, LOOK_MS = 90, LEAST = 4; // while he thinks: so many looks, so far apart, and fewer say nothing
const MOSTLY = 0.5; // of the looks in which it moved, for something that keeps moving
const SLOT_MS = 100, NEW_SLOTS = 7, MORE_SLOTS = 4; // while he waits: so many tenths of a second in a row, fewer next to something that is known to move
const NEAR = 3; // dots between two things that belong together, and around them
const GONE_MS = 220, SURE_MS = 80; // what always moved has stood still for so long: it is covered, or over. And so much longer he looks where something always moves

const never = (cell) => cell === 0;

/** Calls `each` with every dot that differs, and tells how many. */
function stirred(a, b, each) {
  let n = 0;
  for (let c = 0, i = 0; c < CELLS; c++, i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) <= STIRS) continue;
    n++;
    each?.(c);
  }
  return n;
}

/** The rectangles around what is set, a little larger, as a film moves now here and now there. */
export function around(set) {
  const out = new Uint8Array(CELLS), left = Uint8Array.from(set, (v) => (v ? 1 : 0));
  for (let from = 0; from < CELLS; from++) {
    if (!left[from]) continue;
    left[from] = 0;
    let x0 = COLS, y0 = ROWS, x1 = 0, y1 = 0, n = 0;
    for (const queue = [from]; queue.length; ) {
      const at = queue.pop(), x = at % COLS, y = (at / COLS) | 0;
      [x0, y0, x1, y1, n] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y), n + 1];
      for (let v = Math.max(0, y - NEAR); v <= Math.min(ROWS - 1, y + NEAR); v++) {
        for (let u = Math.max(0, x - NEAR); u <= Math.min(COLS - 1, x + NEAR); u++) {
          if (!left[v * COLS + u]) continue;
          left[v * COLS + u] = 0;
          queue.push(v * COLS + u);
        }
      }
    }
    if (n <= 2) continue; // nobody waits for so little
    for (let y = Math.max(0, y0 - 1); y <= Math.min(ROWS - 1, y1 + 1); y++) out.fill(1, y * COLS + Math.max(0, x0 - 1), y * COLS + Math.min(COLS - 1, x1 + 1) + 1);
  }
  return out;
}

export class Still {
  /** @param eyes { copy(): the screen now as 96 x 54 dots with four numbers each, now(): ms, pause(ms) } */
  constructor({ copy, now = () => performance.now(), pause = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    Object.assign(this, { copy, now, pause });
    this.restless = null; // for each dot whether it keeps moving by itself, or null when nothing does
    this.before = null; // the screen just before the last thing that he did
    this.at = null; // the dot where he did it
    this.turn = 0;
  }

  /** Something is about to be done. @param at where on the screen, each from 0 to 1, if that is known */
  mark(at = null) {
    this.turn++;
    this.before = this.copy();
    this.at = at && Math.min(ROWS - 1, Math.floor(at.y * ROWS)) * COLS + Math.min(COLS - 1, Math.floor(at.x * COLS));
  }

  /** Another screen, or none: what was known of it counts for nothing. */
  forget() {
    this.turn++;
    this.restless = this.before = null;
  }

  /** Nobody does anything for a while: whatever moves does so by itself. It ends as soon as something is done. */
  async watch() {
    const turn = ++this.turn, times = new Uint8Array(CELLS);
    let last = this.copy(), looks = 0;
    while (looks < LOOKS) {
      await this.pause(LOOK_MS);
      if (turn !== this.turn) break;
      const next = this.copy();
      stirred(last, next, (c) => times[c]++);
      last = next;
      looks++;
    }
    if (looks < LEAST) return;
    const moving = times.map((n) => (n >= looks * MOSTLY ? 1 : 0)), old = this.restless;
    if (moving.every(never)) return void (this.restless = null);
    // The same film, which now moves somewhere else in its frame.
    const same = old && moving.some((v, c) => v && old[c]);
    this.restless = around(same ? moving.map((v, c) => v || old[c]) : moving);
  }

  /** Whether two larger grey copies are the same, apart from what keeps moving. */
  alike(a, b, width) {
    const k = width / COLS, { restless } = this;
    for (let i = 0; i < a.length; i++) {
      if (Math.abs(a[i] - b[i]) <= 6) continue;
      if (!restless || !restless[(((i / width) | 0) / k | 0) * COLS + (((i % width) / k) | 0)]) return false;
    }
    return true;
  }

  /** A larger grey copy with the film as it was in `old`, so that only the rest tells them apart. Not when the film is what he clicked on, or nearly all there is. */
  calmed(now, old, width) {
    const { restless, at } = this, k = width / COLS;
    if (!restless || !old || restless[at] || restless.reduce((n, v) => n + v, 0) > CELLS / 2) return now;
    return now.map((v, i) => (restless[(((i / width) | 0) / k | 0) * COLS + (((i % width) / k) | 0)] ? old[i] : v));
  }

  /**
   * Resolves once nothing moves any more.
   * @param quiet so long nothing has moved  @param max the longest that he waits
   * @param expectChange something is on its way, so a screen on which nothing happens yet is waited for longer
   * @param idle how long to wait for a first change; without one, nothing is going to happen
   * @param soon called with the ms that are left as long as nothing moves, and with -1 when it does
   * @returns whether anything has changed
   */
  async settle({ quiet = 110, max = 1100, expectChange = false, idle = Math.max(quiet, 140), soon = null }) {
    this.turn++;
    const start = this.now(), at = new Float64Array(CELLS).fill(-1), first = new Int16Array(CELLS), slots = new Uint8Array(CELLS), slotOf = new Int16Array(CELLS).fill(-1);
    let last = this.copy(), still = start, alive = 0; // when what always moves was last seen moving
    const outside = (c) => !this.restless?.[c];
    const { before } = this;
    this.before = null; // once: whoever waits again waits for something else
    let early = 0;
    if (before) stirred(before, last, (c) => outside(c) && early++);
    let moved = early > FEW;
    for (;;) {
      await this.pause(STEP_MS);
      const now = this.now(), next = this.copy(), slot = Math.floor((now - start) / SLOT_MS), need = this.restless ? MORE_SLOTS : NEW_SLOTS;
      let n = 0, known = 0, fresh = false;
      stirred(last, next, (c) => {
        if (!outside(c)) return void known++;
        n++;
        at[c] = now;
        if (slotOf[c] === slot) return;
        // In a row, but for a gap now and then.
        if (slot - slotOf[c] > 2) (first[c] = slot), (slots[c] = 0);
        slotOf[c] = slot;
        if (++slots[c] >= need && slots[c] >= MOSTLY * (slot - first[c] + 1)) fresh = true;
      });
      last = next;
      if (known) alive = now;
      if (n > FEW) {
        moved = true;
        still = now;
        soon?.(-1);
      }
      if (fresh) {
        // It has gone on for so long that it won't stop. What else has moved, and when?
        this.restless = around(slots.map((v, c) => (v >= need || this.restless?.[c] ? 1 : 0)));
        let ever = 0, lately = 0;
        for (let c = 0; c < CELLS; c++) if (at[c] >= 0 && outside(c)) ever++, at[c] > now - quiet && lately++;
        moved = early > FEW || ever > FEW;
        still = lately > FEW ? now : Math.max(start, now - quiet);
        alive = now;
      } else if (this.restless && now - (alive || start) >= GONE_MS) {
        this.restless = null;
        if (alive) (moved = true), (still = Math.max(still, alive)); // otherwise it was over before
      }
      // Nothing visible yet: a new window gets longer to appear than what a click brings up.
      const patience = moved ? quiet : expectChange ? max * 0.7 : this.restless ? idle + SURE_MS : idle;
      if (now - still >= patience || now - start >= max) return moved;
      soon?.(patience - (now - still));
    }
  }
}
