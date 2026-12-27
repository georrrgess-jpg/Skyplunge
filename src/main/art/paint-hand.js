'use strict';
// The hand that draws a planned picture on the sheet of a paint program: layer by layer, with a look at the sheet after
// each one. What did not land is drawn again, what lies a little off is put right, a fill that ran out is taken back.
// When the user takes the mouse he waits, and goes on with the very line where he stopped.
const { Aborted } = require('../input');
const { uncover } = require('../aim');
const { SWATCHES } = require('./hand');
const { Paper, flood, distance, apart, colourAt } = require('./paint-eye');
const { untilStopped } = require('./pending');

const NUDGE = 24; // dots: further than a mouse moves when the table is bumped
const REST_MS = 2200; // so long the mouse has to lie still before he takes it again
const PATIENCE_MS = 12 * 60e3; // after that nobody is coming back
const TWICE_MS = 520, NEAR = 5; // two presses so close in time and place are one double click for a program
const ROUNDS = 2;
const LOOK_MS = 6000;
const BATCH = 24; // a single layer can contain hundreds of strokes
const stalled = (message = 'the last strokes aren’t showing up in Paint') => Object.assign(new Error(message), { dead: true });
const OWN_MS = 4000; // so long something else may lie in front when nobody has touched anything
const LID_MS = 7000; // so long he waits for a message that lies over the sheet to go away again
const WAITING = { user: 'Paused. I’ll go on when you let go of the mouse', window: 'Paused while you’re in another window. Say “go on” to carry on', wait: 'Paused. Say “go on” to carry on' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const costs = (step, n) => (Array.isArray(step.ms) ? step.ms[n] || 0 : (step.ms || 0) / (step.strokes.length || 1));
const cost = (step) => step.strokes.reduce((sum, _, n) => sum + costs(step, n), 0);

/** "about 2 minutes", "about 40 seconds" */
const about = (ms) => (ms > 100e3 ? `about ${Math.round(ms / 60e3)} minutes` : ms > 52e3 ? 'about a minute' : `about ${Math.max(5, Math.round(ms / 10e3) * 10)} seconds`);

const rename = ({ n, open }) => ({ share: n, open });

// A successful input call doesn't mean Paint applied it. A single dropped
// stroke can be the entire drawing, too short to trigger batch repair.
function changed(seen, before) {
  if (!seen?.data || (before && (before.width !== seen.width || before.height !== seen.height))) return false;
  for (let i = 0; i < seen.data.length; i++) {
    if (i % 4 !== 3 && Math.abs(seen.data[i] - (before?.data[i] ?? 255)) > 8) return true;
  }
  return false;
}

class PaintHand {
  /**
   * @param deps app (paint-app.js), input, look(area) the dots there, tell(text) for the bar, say(text) once in his own words,
   *   touchUp(image, seen, box, options) more steps where it is still unlike the picture, or null, signal, now()
   * @param box { x, y, w, h } the sheet on the screen
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, tell() {}, say() {}, note() {}, touchUp: null, pause: sleep, restMs: REST_MS, patienceMs: PATIENCE_MS }, deps);
    this.sheet = { ...this.box }; // where it was when the plan was made
    this.map = { kx: 1, ky: 1, dx: 0, dy: 0 }; // what he aims beside a place so that the line lands on it
    this.moved = { x: 0, y: 0 }; // how far the window has been moved since
    this.waits = this.goOn = this.enough = this.more = false;
    this.under = []; // lines that another window lay over
    this.stays = ''; // such a window that did not go away
    this.lids = 0; // so long he has waited for such windows
    this.told = this.away = 0;
    this.left = 0;
    this.slow = 1;
    this.count = { lines: 0, again: 0, undone: 0, rounds: 0, pauses: 0, skipped: 0 };
    this.retried = new WeakSet(); // the first-stroke check and layer repair must not both replay a line
  }

  /** What they say meanwhile. @returns whether it changed anything */
  steer(how) {
    if (how === 'wait') this.waits = true;
    else if (how === 'on') this.waits = false;
    else if (how === 'faster') this.app.pace = Math.max(0, this.app.pace - 1), (this.limit = Math.max(this.now() - this.start - this.away + 8000, this.limit * 0.6));
    else if (how === 'slower') this.app.pace = Math.min(2, this.app.pace + 1), (this.limit *= 1.5);
    else if (how === 'enough') this.enough = true;
    else if (how === 'detail') (this.more = true), (this.limit *= 1.6);
    else return false;
    if (how !== 'wait') this.goOn = true;
    this.show(true);
    return true;
  }

  /** How much longer it takes, as far as that can be told. */
  get rest() {
    return Math.max(0, Math.min(this.left * this.slow, this.limit - (this.now() - this.start - this.away)));
  }
  show(force = false) {
    const t = this.now();
    if (!force && t - this.told < 2500) return;
    this.told = t;
    this.tell(this.waits ? WAITING.wait : `Drawing in Paint, ${about(this.rest)} left`);
  }

  // ------------------------------------------------------------- their mouse ---
  mine() {
    if (this.signal?.aborted) throw new Aborted();
    const p = this.input.cursor(), left = this.input.expected;
    if (left && Math.hypot(p.x - left.x, p.y - left.y) > NUDGE) {
      this.input.noteUser(p);
      throw new Aborted('user');
    }
    if (this.input.userIdleFor() < this.now() - this.since) throw new Aborted('user');
  }

  key() {
    const id = this.input.foreground(), a = id ? this.input.area(id) : null;
    return a ? [id, a.x, a.y, a.w, a.h].join() : '';
  }

  /** Whether everything is as he left it; else he waits until it is. */
  async ready() {
    if (this.waits) await this.yields('wait');
    try {
      this.mine();
    } catch (e) {
      if (e.message !== 'user') throw e;
      await this.yields('user');
    }
    // Nobody has touched anything: what is open in Paint now has been left there by himself.
    await this.tidy();
    if (this.key() !== this.window) await this.yields('window');
  }

  /** Closes what he has left open in Paint himself. @param waits whether he waits for the mouse when somebody takes it meanwhile */
  async tidy(waits = true) {
    if (!this.app.open?.().length) return;
    try {
      await this.app.shut(0);
    } catch (e) {
      if (e.message !== 'user') throw e;
      if (waits) await this.yields('user');
    }
  }

  /** Waits until the mouse is free and Paint is in front again, or they say so. */
  async yields(why) {
    const from = this.now();
    this.goOn = false;
    this.clean = false; // what they may have drawn meanwhile is theirs
    this.count.pauses++;
    this.note(`pause ${this.count.pauses}: ${why}, after ${this.count.lines} lines, in front is ${this.input.foreground()}, Paint is ${this.window}`);
    this.tell(WAITING[why]);
    let tries = 0, spoke = false;
    if (!this.said && why === 'user') (this.said = spoke = true), this.say('The mouse is yours. I’ll go on drawing when you let go of it.');
    for (;;) {
      if (this.signal?.aborted) throw new Aborted();
      if (this.now() - from > this.patienceMs) throw Object.assign(new Error('waited'), { waited: true });
      const [id] = this.window.split(','), at = this.input.foreground(), front = String(at), still = this.input.userIdleFor() > (this.goOn ? 350 : this.restMs);
      if (!this.input.area(this.app.id)) throw Object.assign(new Error('Paint was closed before the drawing was finished'), { closed: true });
      // Something has come to the front by itself. When nobody touches anything for a while it is not theirs to put away.
      const theirs = why !== 'window' || this.input.userIdleFor() < this.now() - from;
      if (!theirs && !this.waits && front !== id) {
        if (this.app.open?.().length) await this.tidy(false);
        else if (this.now() - from > Math.min(OWN_MS, this.patienceMs / 5) * (tries + 1)) {
          if (++tries > 3) throw Object.assign(new Error('something else stays in front of Paint, and I can’t get past it'), { closed: true });
          this.note(`brings Paint to the front, ${tries}`);
          this.input.focusWindow(this.app.id);
          await this.pause(300);
        }
      } else if (theirs && !this.said && why === 'window') (this.said = spoke = true), this.say('I’ve paused the drawing. Come back to Paint, or say “go on”.');
      if (!this.waits && still) {
        if (front !== id && (this.goOn || this.asides(at))) {
          this.input.focusWindow(this.app.id);
          await this.pause(300);
        }
        // His own dialog may still be there from before. One of theirs, such as "Save as", he waits for.
        this.signal?.throwIfAborted();
        if (this.app.busy && front !== id && String(this.input.foreground()) === front && (this.input.popupsOver?.(this.app.id) || []).some((h) => String(h) === front)) await this.input.combo(['esc'], this.signal), await this.pause(200);
        if (String(this.input.foreground()) === id) {
          this.app.checkWindow?.();
          if (this.app.busy) await this.input.combo(['esc'], this.signal), await this.pause(150); // the newer Paint has its dialogs inside the window
          break;
        }
        if (front === id) continue;
      }
      await this.pause(80);
    }
    this.goOn = this.app.busy = false;
    // Only what they took counts for nothing: what he waited for of himself is his own time.
    if (why !== 'window' || this.input.userIdleFor() < this.now() - from) this.away += this.now() - from;
    this.note(`goes on after ${this.now() - from} ms`);
    if (spoke) this.say('Thanks, I’m drawing again.');
    this.since = this.now();
    this.input.expected = this.input.cursor();
    await this.follow();
    this.app.tool = ''; // they may have taken another tool or colour meanwhile
    this.app.rgb = null;
    this.app.sizes = {};
    this.show(true);
  }

  /** They have asked or answered him something in his own bar: that keeps nobody from drawing on. */
  asides(id) {
    if (this.input.programOf?.(id)?.pid !== process.pid) return false;
    const a = this.input.area(id);
    return !a || a.h < 260;
  }

  /** The window has been moved or made larger or smaller: the sheet goes with it. */
  async follow() {
    const now = this.key();
    if (now === this.window) return;
    const [, x, y, w, h] = this.window.split(',').map(Number), a = this.input.area(this.app.id);
    if (!a) throw stalled('Paint closed while I was waiting');
    if (Math.abs(a.w - w) > 2 || Math.abs(a.h - h) > 2) {
      // Of another size it lays its sheet elsewhere, perhaps partly out of view. He puts it back as it was.
      await this.input.putWindow?.(this.app.id, this.frame);
      await this.pause(350);
    }
    const b = this.input.area(this.app.id);
    if (!b) throw stalled('Paint closed while I was waiting');
    if (Math.abs(b.w - w) > 2 || Math.abs(b.h - h) > 2) throw Object.assign(new Error('the Paint window has another size now, so I can’t find my place in it again'), { closed: true });
    this.moved.x += b.x - x;
    this.moved.y += b.y - y;
    this.shiftTools(b.x - x, b.y - y);
    this.window = this.key();
  }
  shiftTools(dx, dy) {
    if (!dx && !dy) return;
    for (const r of new Set(Object.values(this.app.has))) if (r) (r.x += dx), (r.y += dy);
    for (const p of this.app.squares.values()) (p.x += dx), (p.y += dy);
  }

  // ---------------------------------------------------------------- the sheet ---
  /** From the plan to the screen, and never off the sheet. */
  put({ x, y }, a = this.app.input.area(this.app.id)) {
    const { sheet: s, map: m, moved: o } = this, left = s.x + o.x, top = s.y + o.y;
    if (!a) throw stalled('Paint closed before the stroke');
    return {
      x: Math.round(Math.max(left + 1, Math.min(left + s.w - 2, a.x + a.w - 2, left + m.dx + (x - s.x) * m.kx))),
      y: Math.round(Math.max(top + 1, Math.min(top + s.h - 2, a.y + a.h - 2, top + m.dy + (y - s.y) * m.ky))),
    };
  }
  here(p) { return { x: p.x - this.sheet.x, y: p.y - this.sheet.y }; }
  async see() {
    await this.pause(130); // until the last line is on the screen
    this.signal?.throwIfAborted();
    if (this.key() !== this.window) await this.ready();
    this.app.checkWindow?.();
    const { sheet: s, moved: o } = this;
    const seen = await this.look({ x: s.x + o.x, y: s.y + o.y, w: s.w, h: s.h });
    this.app.checkWindow?.();
    return seen;
  }

  // ------------------------------------------------------------------ drawing ---
  /** The right tool, size and colour. @returns false when it cannot be had */
  async takes({ tool, size, rgb, swatch }, uses) {
    const { app } = this;
    if (!(await app.take(tool === 'fill' ? 'fill' : tool === 'pencil' ? 'pencil' : 'brush'))) return false;
    if (tool !== 'fill' && size) this.size = (await app.size(size / app.scale)) * app.scale;
    const want = rgb || SWATCHES.find((s) => s.name === swatch)?.rgb;
    if (!want) return true;
    this.rgb = await app.colour(want, { often: (uses.get(want.join()) || 0) > 1 });
    return !!this.rgb;
  }

  /** Does something with the mouse, again from the start when they have taken it in the middle. */
  async hold(fn) {
    for (let had = this.count.pauses, interrupted = 0; ;) {
      await this.ready();
      try {
        // After each pause, however it came about, there may be another tool in Paint's hand.
        if (this.count.pauses !== had && this.step) await this.takes(this.step, this.uses);
        had = this.count.pauses;
        return await fn();
      } catch (e) {
        if (!(e instanceof Aborted) && e.name !== 'Aborted') throw e;
        if (e.message !== 'user' || this.signal?.aborted) throw e;
        if (++interrupted >= 3) throw stalled('the mouse kept moving during the same step. I left the drawing in place');
        await this.yields('user');
      }
    }
  }

  /** The window of another program that would get the mouse there instead of Paint: a message in the corner, a small player on top of all. 0 when there is none */
  lid({ x, y }) {
    const { input, app } = this, at = input.windowAt?.(x, y);
    return !at || String(at) === String(app.id) ? 0 : at;
  }

  /** Waits until nothing lies there any more. Once the button is down Paint has the mouse, so only the first dot counts. @returns whether that is so */
  async bare(p) {
    if (!this.lid(p)) return true;
    await uncover(this, p); // it may be one of his own
    const from = this.now(), over = () => (this.lids += this.now() - from, this.away += this.now() - from);
    this.note(`something lies over ${p.x},${p.y}: ${this.lid(p)}`);
    for (let id; (id = this.lid(p)); await this.pause(150)) {
      if (this.signal?.aborted) throw new Aborted();
      if (String(id) === this.stays || this.now() - from + this.lids > LID_MS * 2 || this.now() - from > LID_MS) return (this.stays = String(id)), over(), false; // it is not waited for twice
      this.mine();
    }
    over();
    return true;
  }

  /** @returns false when something lies over its place, so that it was not drawn */
  async line(points) {
    // One native window measurement for the whole path. The window key
    // below is checked again immediately before the button goes down.
    const area = this.app.input.area(this.app.id);
    let p = points.map((q) => this.put(q, area)), { last } = this;
    if (this.lid(p[0]) && !this.lid(p.at(-1))) p.reverse();
    if (!(await this.bare(p[0]))) return false;
    if (last && this.now() - last.at < TWICE_MS && Math.hypot(p[0].x - last.x, p[0].y - last.y) < NEAR) {
      if (Math.hypot(p.at(-1).x - last.x, p.at(-1).y - last.y) >= NEAR && !this.lid(p.at(-1))) p = [...p].reverse();
      else await this.pause(TWICE_MS - (this.now() - last.at));
    }
    await this.app.ready();
    if (this.key() !== this.window) throw stalled('the Paint window changed before a stroke');
    this.last = { x: p[0].x, y: p[0].y, at: this.now() };
    if (p.length === 1) p.push({ x: p[0].x + 1, y: p[0].y });
    const sure = () => {
      this.signal?.throwIfAborted();
      if (this.key() !== this.window || this.lid(p[0])) throw stalled('the Paint window changed before a stroke');
      this.app.checkPoint?.(p[0].x, p[0].y, true);
    };
    await this.input.stroke(p, this.signal, { ...this.app.speed, sure });
    this.paper.stroke(points.map((q) => this.here(q)), this.size, this.rgb);
    this.count.lines++;
    return true;
  }

  /**
   * Goes through the whole plan on a sheet in his mind: how far each fill is meant to run, and whether what is left of
   * it in the end is as it should be. A fill that would spoil the picture is left out from the start.
   */
  async rehearse(steps, start = null) {
    const paper = new Paper(this.sheet, start).owned(), { expected } = this, fills = [];
    for (const [i, step] of steps.entries()) {
      if (i % 12 === 11) await new Promise((r) => setImmediate(r));
      if (this.signal?.aborted) throw new Aborted();
      const rgb = step.rgb || [0, 0, 0];
      for (const [n, points] of step.strokes.entries()) {
        if (n % 128 === 127) {
          await new Promise((resolve) => setImmediate(resolve));
          this.signal?.throwIfAborted();
        }
        if (step.tool === 'fill') (paper.by = fills.length + 1), fills.push({ step, n, rgb, ...rename(paper.fill(this.here(points[0]), rgb)), shows: 0, wrong: 0 });
        else (paper.by = 0), paper.stroke(points.map((q) => this.here(q)), step.size || 1, rgb);
      }
    }
    const { width: w, height: h, owner } = paper;
    if (expected?.data) {
      for (let i = 0; i < owner.length; i += 3) {
        const f = owner[i] && fills[owner[i] - 1];
        if (!f) continue;
        const x = Math.floor((((i % w) + 0.5) * expected.width) / w), y = Math.floor(((Math.floor(i / w) + 0.5) * expected.height) / h), j = (y * expected.width + x) * 4;
        f.shows++;
        if (apart([expected.data[j], expected.data[j + 1], expected.data[j + 2]], f.rgb) > 90) f.wrong++;
      }
    }
    this.meant = new Map();
    for (const f of fills) {
      if (!this.meant.has(f.step)) this.meant.set(f.step, []);
      this.meant.get(f.step)[f.n] = { share: f.share, ok: expected?.data ? f.wrong <= f.shows * 0.5 : !(f.open && f.share > 0.2) };
    }
  }

  /**
   * Fills, but only what is closed. How far each would run is worked out from what is there now and held against what
   * was meant, and a look afterwards shows whether it did.
   */
  async fill(step) {
    let seen = await this.see(), mended = false;
    const kx = seen.width / this.sheet.w, ky = seen.height / this.sheet.h, all = seen.width * seen.height, meant = this.meant.get(step) || [];
    const { pauses } = this.count, alone = () => this.count.pauses === pauses; // the last thing on the sheet is his own only while nobody else had the mouse
    let mask = new Uint8Array(all), done = 0;
    for (const [n, [point]] of step.strokes.entries()) {
      if (this.enough || this.spent) break;
      this.left -= costs(step, n) * this.each;
      const at = this.here(point), x = Math.round(at.x * kx), y = Math.round(at.y * ky), plan = meant[n], reach = () => flood(seen, x, y, { mask: Uint8Array.from(mask) });
      if (!plan?.ok) { this.count.skipped++; continue; }
      let own = reach();
      const runs = () => own.n > plan.share * all * 1.3 + all * 0.002;
      if (runs() && !mended && this.fresh.length) {
        // A line of its edge is missing, perhaps: that is put right first.
        mended = true;
        const now = await this.check(false);
        await this.hold(() => this.takes(step, this.uses));
        if (now?.data) (seen = now), (own = reach());
      }
      if (!own.n || apart(colourAt(seen, x, y), this.rgb) < 6) continue; // there already
      if (runs()) { this.count.skipped++; continue; }
      const clicked = await this.hold(async () => {
        await this.app.ready();
        const q = this.put(point);
        if (!(await this.bare(q))) return false;
        const sure = () => {
          if (this.key() !== this.window) throw stalled('the Paint window changed before a fill');
          this.app.checkPoint(q.x, q.y, true);
        };
        sure();
        await this.input.click(q.x, q.y, { signal: this.signal, sure });
        return true;
      });
      if (!clicked) { this.count.skipped++; continue; }
      mask = own.mask;
      done++;
      this.show();
    }
    if (!done) return;
    const after = await this.see();
    let out = 0, planned = 0;
    for (let i = 0, j = 0; i < all; i++, j += 4) {
      if (mask[i]) planned++;
      else if (apart([after.data[j], after.data[j + 1], after.data[j + 2]], this.rgb) < 20 && apart([seen.data[j], seen.data[j + 1], seen.data[j + 2]], this.rgb) > 40) out++;
    }
    if (alone() && out > Math.max(300, planned * 0.3)) {
      for (let i = 0; i < done; i++) {
        await this.hold(async () => alone() && this.app.key('ctrl', 'z'));
        await this.pause(60);
      }
      this.count.undone += done;
      this.paper.take(await this.see());
      return;
    }
    this.paper.take(after);
  }

  /** After a layer: is all of it there, and where it should be? */
  async check(first, seen = null) {
    const lines = this.fresh;
    seen ||= await this.see();
    this.fresh = [];
    if (!lines.length) return seen;
    let gone = this.paper.missing(seen, lines);
    if (!first && !gone.length) return seen;
    // A screenshot can be one frame behind, especially when Paint is catching up.
    if (gone.length > 2) {
      await this.pause(240);
      seen = await this.see();
      gone = this.paper.missing(seen, lines);
      if (!first && !gone.length) return seen;
    }
    const whole = this.paper.shift(seen);
    if (whole.sure && Math.hypot(whole.dx, whole.dy) >= 2) {
      this.count.moved = [whole.dx, whole.dy];
      this.map.dx += -whole.dx;
      this.map.dy += -whole.dy;
      return first && this.clean ? 'again' : seen;
    }
    // Pulled apart rather than moved: one side fits here, the other there.
    const sides = [{ w: 0.4 }, { x: 0.6, w: 0.4 }, { h: 0.4 }, { y: 0.6, h: 0.4 }].map((p) => this.paper.shift(seen, p));
    const wide = sides[1].dx - sides[0].dx, high = sides[3].dy - sides[2].dy;
    if (first && this.clean && sides.filter((s) => s.sure).length >= 2 && Math.max(Math.abs(wide), Math.abs(high)) >= 4) {
      const kx = 1 + wide / (this.sheet.w * 0.6), ky = 1 + high / (this.sheet.h * 0.6);
      this.map.dx -= sides[0].dx - (kx - 1) * this.sheet.w * 0.2;
      this.map.dy -= sides[2].dy - (ky - 1) * this.sheet.h * 0.2;
      this.map.kx /= kx;
      this.map.ky /= ky;
      return 'again';
    }
    if (!gone.length) return seen;
    const none = gone.length > lines.length * 0.5 && lines.length > 5;
    if (none) {
      // The window may have stopped painting long after it drew its first layer.
      Object.assign(this.app, { tool: '', rgb: null, sizes: {} });
    }
    if (gone.length > 3 && this.app.pace < 2) this.app.pace++;
    let held = '';
    const tried = [];
    for (const l of gone) {
      if (this.enough || this.spent) break;
      if (this.retried.has(l.raw)) continue;
      const key = [l.step.tool, l.step.size, l.rgb].join();
      if (key !== held && !(await this.hold(() => this.takes((this.step = l.step), this.uses)))) continue;
      held = key;
      this.retried.add(l.raw);
      if (!(await this.hold(() => this.line(l.raw)))) continue;
      this.count.again++;
      tried.push(l);
      if (tried.length === 3) {
        await this.pause(180);
        if (this.paper.missing(await this.see(), tried).length === tried.length) throw stalled();
        tried.length = 0;
      }
    }
    return gone.length ? this.see() : seen;
  }

  /** All of the time he was given is over, whatever took it. */
  get spent() { return this.now() - this.start - this.away > this.limit; }

  /** Draws these steps. @returns what the sheet looks like then, or 'again' when all of it lay beside its place */
  async steps(steps, { ms = 0, start = null } = {}) {
    const strokes = steps.reduce((n, s) => n + cost(s), 0) || 1;
    let seen = null, layer = steps[0]?.layer, first = !this.count.lines, looked = this.now();
    this.each = (ms || strokes) / strokes; // changing colours and tools takes its share
    this.left = strokes * this.each;
    this.tell('Working out the strokes');
    await this.rehearse(steps, start);
    this.show(true);
    for (const step of steps) {
      // Not after every handful of lines: a look takes as long as three of them.
      if (step.layer !== layer && (first ? this.fresh.length > 7 : this.now() - looked > LOOK_MS)) {
        seen = await this.check(first);
        if (seen === 'again') return seen;
        first = false;
        looked = this.now();
      }
      layer = step.layer;
      const spent = () => this.now() - this.start - this.away;
      if (this.enough) break;
      if (!this.clean && step.tool === 'fill') { this.count.skipped += step.strokes.length; continue; }
      if (spent() > this.limit) { this.count.skipped += step.strokes.length; this.left -= cost(step) * this.each; continue; }
      this.step = step;
      const took = await this.hold(() => this.takes(step, this.uses));
      this.show();
      if (!took) { this.left -= cost(step) * this.each; this.count.skipped += step.strokes.length; continue; }
      if (step.tool === 'fill') {
        await this.fill(step);
        // A previous layer's screenshot predates this fill. Don't plan repairs
        // from it if this is the last step.
        seen = null;
        continue;
      }
      const began = this.now(), { away } = this, long = cost(step) > 1200;
      let drawn = 0;
      for (const [n, raw] of step.strokes.entries()) {
        if (this.enough || spent() > this.limit) { this.count.skipped += step.strokes.length - n; break; }
        const landed = await this.hold(() => this.line(raw));
        if (landed) this.fresh.push({ points: raw.map((q) => this.here(q)), raw, size: this.size, rgb: this.rgb, step });
        else this.under.push({ raw, step });
        drawn += costs(step, n);
        this.left -= costs(step, n) * this.each;
        this.show();
        if (n === 0 && long && landed) await this.sees(step, raw);
        if ((landed && this.fresh.length % BATCH === 0) || (this.fresh.length >= 6 && this.now() - looked >= LOOK_MS)) {
          const frame = await this.see();
          // Detect a frozen canvas within a long run, without running alignment
          // on every frame. Keep the first layer together for its calibration.
          const tail = this.fresh.slice(-10);
          if (!first || this.paper.missing(frame, tail).length > tail.length / 2) {
            seen = await this.check(first, frame);
            if (seen === 'again') return seen;
            first = false;
            if (this.step !== step && !(await this.hold(() => this.takes((this.step = step), this.uses)))) throw stalled('the brush is no longer available');
          }
          looked = this.now();
        }
      }
      this.done += drawn;
      this.real += this.now() - began - (this.away - away);
      if (this.done > 1500) this.slow = Math.max(0.4, Math.min(5, this.real / this.done));
    }
    await this.late();
    if (this.fresh.length) seen = await this.check(first);
    return seen;
  }

  /** What had to be left out because another window lay there, once that has gone. */
  async late() {
    this.stays = '';
    let held = null, shut = false;
    for (const { raw, step } of this.under.splice(0)) {
      if (shut || this.enough || this.now() - this.start - this.away > this.limit) { this.count.skipped++; continue; }
      if (held !== step && !(await this.hold(() => this.takes((this.step = step), this.uses)))) continue;
      held = step;
      if (await this.hold(() => this.line(raw))) this.fresh.push({ points: raw.map((q) => this.here(q)), raw, size: this.size, rgb: this.rgb, step });
      else (shut = true), this.count.skipped++;
    }
  }

  /** The first line of a long step: is it the colour that he thinks he holds? */
  async sees(step, raw) {
    // A thin line may lie a dot or two beside its place, and that is not another colour.
    const there = async () => {
      const seen = await this.see(), k = seen.width / this.sheet.w, near = [];
      for (const f of [0.2, 0.5, 0.8]) {
        const i = (raw.length - 1) * f, a = raw[Math.floor(i)], b = raw[Math.ceil(i)], p = this.here({ x: a.x + (b.x - a.x) * (i % 1), y: a.y + (b.y - a.y) * (i % 1) });
        for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) near.push(apart(colourAt(seen, p.x * k + u, p.y * k + v), this.rgb));
      }
      return Math.min(...near) < 48;
    };
    if (await there()) return;
    await this.pause(220);
    if (await there() || this.enough || this.spent || this.retried.has(raw)) return;
    // Try a fresh tool once. Never send a third copy of the same stroke.
    this.note(`the first line of a step is not there: ${step.tool} ${step.size} ${this.rgb}`);
    this.retried.add(raw);
    this.app.rgb = null;
    this.app.squares.delete(this.rgb.join());
    this.app.tool = '';
    if (!(await this.hold(() => this.takes(step, this.uses)))) throw stalled('the brush is no longer available');
    if (await this.hold(() => this.line(raw))) this.count.again++;
  }

  /**
   * @param plan { steps, ms, expected } from mouse-plan.js @param image what it is drawn after
   * @param over what is on the sheet already, when it is not empty
   * @returns { ok, lines, ms, cut: '' | 'waited' | 'enough' | 'time', error: how far from what was planned }
   */
  async draw(plan, image, { seconds = 180, over = null } = {}) {
    if (!this.app.inFront) throw stalled('Paint is no longer in front');
    this.start = this.since = this.now();
    this.window = this.key();
    this.frame = this.input.placement?.(this.app.id) || this.input.frame?.(this.app.id);
    this.limit = Math.max(20, seconds * 1.35) * 1000;
    this.expected = plan.expected;
    [this.done, this.real, this.fresh, this.under, this.stays] = [0, 0, [], [], ''];
    this.paper = new Paper(this.sheet, over);
    this.clean = !over; // only then may he begin again on an empty sheet: what somebody else has drawn is never cleared
    const uses = (this.uses = new Map());
    for (const s of plan.steps) if (s.rgb) uses.set(s.rgb.join(), (uses.get(s.rgb.join()) || 0) + 1);
    let cut = '', error = null, seen = null;
    try {
      for (let i = 0; i < 2; i++) {
        seen = await this.steps(plan.steps, { ms: plan.ms, start: over });
        if (seen !== 'again') break;
        if (i || this.enough || this.spent || !this.clean) throw stalled('the strokes still don’t line up. I left the drawing in place');
        // It is a new sheet with nothing on it but his own lines: off with them, and once more in the right place.
        await this.wipe();
        Object.assign(this, { fresh: [], under: [], paper: new Paper(this.sheet) });
        this.count.lines = 0;
      }
      const goal = plan.expected?.data ? plan.expected : image;
      if (seen === 'again' || !seen) seen = await this.see();
      if (goal) error = distance(seen, goal);
      for (let i = 0; i < ROUNDS + (this.more ? 1 : 0) && this.touchUp && !this.enough; i++) {
        const room = (this.limit - (this.now() - this.start - this.away)) / 1000;
        if (room < 6) break;
        this.tell('Looking at it closely');
        const more = await untilStopped(this.signal, () => this.touchUp(image, seen, this.sheet, { seconds: Math.min(room, seconds * (this.more ? 0.5 : 0.25)) }, this.signal));
        const steps = Array.isArray(more) ? more : more?.steps;
        if (!steps?.length) break;
        this.paper.take(seen);
        this.expected = image; // from here on the picture itself is what counts
        this.count.rounds++;
        const now = await this.steps(steps, { ms: more.ms, start: seen });
        if (!now || now === 'again') break;
        seen = now;
        const then = goal ? distance(seen, goal) : 0, better = error === null || then < error * 0.97;
        error = goal ? then : null;
        if (!better && !this.more) break;
      }
      this.app.checkWindow?.();
      if (!this.enough && !changed(seen, over)) {
        await this.pause(240);
        this.app.checkWindow?.();
        if (!changed(await this.see(), over)) throw stalled('no new strokes are showing up on the Paint canvas');
      }
      cut = this.enough ? 'enough' : this.count.skipped > this.count.lines * 0.25 ? 'time' : '';
    } catch (e) {
      if (!e.waited) throw e;
      cut = 'waited';
    }
    return { ok: cut !== 'waited', ...this.count, ms: this.now() - this.start - this.away, cut, error };
  }

  /** Takes his own lines off a sheet that was empty when he began. */
  async wipe() {
    if (!this.clean) return;
    await this.hold(async () => {
      if (!this.clean) throw stalled('the drawing changed while I was waiting');
      await this.app.key('ctrl', 'a');
      await this.pause(120);
      await this.app.key('delete');
      await this.pause(200);
    });
    Object.assign(this.app, { tool: '' }); // selecting has put the brush down
  }
}

module.exports = { PaintHand, about, WAITING };
