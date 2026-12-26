'use strict';
// The hand that draws a planned picture on the sheet of a paint program: layer by layer, with a look at the sheet after
// each one. What did not land is drawn again, what lies a little off is put right, a fill that ran out is taken back.
// When the user takes the mouse he waits, and goes on with the very line where he stopped.
const { Aborted } = require('../input');
const { SWATCHES } = require('./hand');
const { Paper, flood, distance, apart, colourAt } = require('./paint-eye');

const NUDGE = 24; // dots: further than a mouse moves when the table is bumped
const REST_MS = 2200; // so long the mouse has to lie still before he takes it again
const PATIENCE_MS = 12 * 60e3; // after that nobody is coming back
const TWICE_MS = 520, NEAR = 5; // two presses so close in time and place are one double click for a program
const ROUNDS = 2;
const WAITING = { user: 'Paused. I’ll go on when you let go of the mouse', window: 'Paused while you’re in another window. Say “go on” to carry on', wait: 'Paused. Say “go on” to carry on' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** "about 2 minutes", "about 40 seconds" */
const about = (ms) => (ms > 100e3 ? `about ${Math.round(ms / 60e3)} minutes` : ms > 52e3 ? 'about a minute' : `about ${Math.max(5, Math.round(ms / 10e3) * 10)} seconds`);

class PaintHand {
  /**
   * @param deps app (paint-app.js), input, look(area) the dots there, tell(text) for the bar, say(text) once in his own words,
   *   touchUp(image, seen, box, options) more steps where it is still unlike the picture, or null, signal, now()
   * @param box { x, y, w, h } the sheet on the screen
   */
  constructor(deps) {
    Object.assign(this, { now: Date.now, tell() {}, say() {}, touchUp: null, pause: sleep, restMs: REST_MS, patienceMs: PATIENCE_MS }, deps);
    this.sheet = { ...this.box }; // where it was when the plan was made
    this.map = { kx: 1, ky: 1, dx: 0, dy: 0 }; // what he aims beside a place so that the line lands on it
    this.moved = { x: 0, y: 0 }; // how far the window has been moved since
    this.waits = this.goOn = this.enough = this.more = false;
    this.told = this.away = 0;
    this.left = 0;
    this.slow = 1;
    this.count = { lines: 0, again: 0, undone: 0, rounds: 0, pauses: 0, skipped: 0 };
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
    if (this.key() !== this.window) await this.yields('window');
  }

  /** Waits until the mouse is free and Paint is in front again, or they say so. */
  async yields(why) {
    const from = this.now();
    this.goOn = false;
    this.count.pauses++;
    this.tell(WAITING[why]);
    if (!this.said && why !== 'wait') (this.said = true), this.say(why === 'user' ? 'The mouse is yours. I’ll go on drawing when you let go of it.' : 'I’ve paused the drawing. Come back to Paint, or say “go on”.');
    for (;;) {
      if (this.signal?.aborted) throw new Aborted();
      if (this.now() - from > this.patienceMs) throw Object.assign(new Error('waited'), { waited: true });
      const [id] = this.window.split(','), at = this.input.foreground(), front = String(at), still = this.input.userIdleFor() > (this.goOn ? 350 : this.restMs);
      if (!this.input.area(this.app.id)) throw Object.assign(new Error('Paint was closed before the drawing was finished'), { closed: true });
      if (!this.waits && still) {
        if (front !== id && (this.goOn || this.asides(at))) {
          this.input.focusWindow(this.app.id);
          await this.pause(300);
        }
        if (String(this.input.foreground()) === id) break;
        if (front === id) continue;
      }
      await this.pause(80);
    }
    this.goOn = false;
    this.away += this.now() - from;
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
    if (Math.abs(a.w - w) > 2 || Math.abs(a.h - h) > 2) {
      // Of another size it lays its sheet elsewhere, perhaps partly out of view. He puts it back as it was.
      await this.input.putWindow?.(this.app.id, this.frame);
      await this.pause(350);
    }
    const b = this.input.area(this.app.id);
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
  put({ x, y }) {
    const { sheet: s, map: m, moved: o } = this, a = this.app.input.area(this.app.id), left = s.x + o.x, top = s.y + o.y;
    return {
      x: Math.round(Math.max(left + 1, Math.min(left + s.w - 2, a.x + a.w - 2, left + m.dx + (x - s.x) * m.kx))),
      y: Math.round(Math.max(top + 1, Math.min(top + s.h - 2, a.y + a.h - 2, top + m.dy + (y - s.y) * m.ky))),
    };
  }
  here(p) { return { x: p.x - this.sheet.x, y: p.y - this.sheet.y }; }
  async see() {
    await this.pause(130); // until the last line is on the screen
    const { sheet: s, moved: o } = this;
    return this.look({ x: s.x + o.x, y: s.y + o.y, w: s.w, h: s.h });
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
    for (;;) {
      await this.ready();
      try {
        return await fn();
      } catch (e) {
        if (!(e instanceof Aborted) && e.name !== 'Aborted') throw e;
        if (e.message !== 'user' || this.signal?.aborted) throw e;
        await this.yields('user');
        if (this.step) await this.takes(this.step, this.uses);
      }
    }
  }

  async line(points) {
    let p = points.map((q) => this.put(q)), { last } = this;
    if (last && this.now() - last.at < TWICE_MS && Math.hypot(p[0].x - last.x, p[0].y - last.y) < NEAR) {
      if (Math.hypot(p.at(-1).x - last.x, p.at(-1).y - last.y) >= NEAR) p = [...p].reverse();
      else await this.pause(TWICE_MS - (this.now() - last.at));
    }
    this.last = { x: p[0].x, y: p[0].y, at: this.now() };
    if (p.length === 1) p.push({ x: p[0].x + 1, y: p[0].y });
    await this.input.stroke(p, this.signal, this.app.speed);
    this.paper.stroke(points.map((q) => this.here(q)), this.size, this.rgb);
    this.count.lines++;
  }

  /**
   * Fills, but only what is closed. How far each would run is worked out beforehand from what is there, and a look
   * afterwards shows whether it did.
   */
  async fill(step) {
    let seen = await this.see();
    const kx = seen.width / this.sheet.w, ky = seen.height / this.sheet.h, all = seen.width * seen.height, mask = new Uint8Array(all), done = [];
    for (const [point] of step.strokes) {
      const at = this.here(point), x = Math.round(at.x * kx), y = Math.round(at.y * ky), own = flood(seen, x, y, { mask: Uint8Array.from(mask) });
      if (!own.n || apart(colourAt(seen, x, y), this.rgb) < 6 || !this.fits(own, mask, seen, step)) { this.count.skipped++; continue; }
      await this.hold(async () => { this.mine(); const q = this.put(point); await this.input.click(q.x, q.y, { signal: this.signal }); });
      for (let i = 0; i < all; i++) if (own.mask[i]) mask[i] = 1;
      done.push({ at, own });
      this.left -= step.ms / step.strokes.length;
    }
    if (!done.length) return;
    const after = await this.see();
    let out = 0, planned = 0;
    for (let i = 0; i < all; i++) {
      planned += mask[i];
      if (!mask[i] && apart([after.data[i * 4], after.data[i * 4 + 1], after.data[i * 4 + 2]], this.rgb) < 20 && apart([seen.data[i * 4], seen.data[i * 4 + 1], seen.data[i * 4 + 2]], this.rgb) > 40) out++;
    }
    if (out > Math.max(300, planned * 0.3)) {
      for (let i = 0; i < done.length; i++) await this.hold(() => this.app.key('ctrl', 'z')), await this.pause(60);
      this.count.undone += done.length;
      seen = await this.see();
      this.paper.take(seen);
      return;
    }
    this.paper.take(after);
  }

  /** Would this fill colour what the picture has in this colour, or half of the rest as well? */
  fits({ n, open, mask }, before, seen, step) {
    const { expected } = this, all = seen.width * seen.height;
    if (step.ground) return true; // the whole paper is meant
    if (!expected?.data) return !(open && n > all * 0.2);
    let wrong = 0, told = 0;
    for (let i = 0; i < all; i += 7) {
      if (!mask[i] || before[i]) continue;
      const x = Math.floor((((i % seen.width) + 0.5) * expected.width) / seen.width), y = Math.floor(((Math.floor(i / seen.width) + 0.5) * expected.height) / seen.height), j = (y * expected.width + x) * 4;
      told++;
      if (apart([expected.data[j], expected.data[j + 1], expected.data[j + 2]], this.rgb) > 90) wrong++;
    }
    return !told || wrong < told * (step.layer ? 0.45 : 0.6);
  }

  /** After a layer: is all of it there, and where it should be? */
  async check(first) {
    const lines = this.fresh, seen = await this.see();
    this.fresh = [];
    if (!lines.length) return seen;
    const whole = this.paper.shift(seen);
    if (whole.sure && Math.hypot(whole.dx, whole.dy) >= 2) {
      this.count.moved = [whole.dx, whole.dy];
      this.map.dx += -whole.dx;
      this.map.dy += -whole.dy;
      return first ? 'again' : seen;
    }
    // Pulled apart rather than moved: one side fits here, the other there.
    const sides = [{ w: 0.4 }, { x: 0.6, w: 0.4 }, { h: 0.4 }, { y: 0.6, h: 0.4 }].map((p) => this.paper.shift(seen, p));
    const wide = sides[1].dx - sides[0].dx, high = sides[3].dy - sides[2].dy;
    if (first && sides.filter((s) => s.sure).length >= 2 && Math.max(Math.abs(wide), Math.abs(high)) >= 4) {
      const kx = 1 + wide / (this.sheet.w * 0.6), ky = 1 + high / (this.sheet.h * 0.6);
      this.map.dx -= sides[0].dx - (kx - 1) * this.sheet.w * 0.2;
      this.map.dy -= sides[2].dy - (ky - 1) * this.sheet.h * 0.2;
      this.map.kx /= kx;
      this.map.ky /= ky;
      return 'again';
    }
    const gone = this.paper.missing(seen, lines);
    if (!gone.length) return seen;
    if (gone.length > lines.length * 0.5 && lines.length > 5) {
      // Not a line lost here and there: he has another tool in his hand.
      if (this.retook) throw Object.assign(new Error('nothing that I draw shows up on the sheet'), { dead: true });
      this.retook = true;
      Object.assign(this.app, { tool: '', rgb: null, sizes: {} });
    }
    if (gone.length > 3 && this.app.pace < 2) this.app.pace++;
    let held = '';
    for (const l of gone) {
      if (this.enough) break;
      const key = [l.step.tool, l.step.size, l.rgb].join();
      if (key !== held && !(await this.hold(() => this.takes((this.step = l.step), this.uses)))) continue;
      held = key;
      await this.hold(() => this.line(l.raw));
      this.count.again++;
      if (l === gone[2] && gone.length > lines.length * 0.5) { const now = await this.see(); if (this.paper.missing(now, gone.slice(0, 3)).length === 3) throw Object.assign(new Error('nothing that I draw shows up on the sheet'), { dead: true }); }
    }
    return gone.length ? this.see() : seen;
  }

  /** Draws these steps. @returns what the sheet looks like then, or 'again' when all of it lay beside its place */
  async steps(steps, { check = true } = {}) {
    let seen = null, layer = steps[0]?.layer, first = !this.count.lines;
    for (const [i, step] of steps.entries()) {
      if (step.layer !== layer && check) {
        seen = await this.check(first);
        if (seen === 'again') return seen;
        first = false;
        layer = step.layer;
      }
      if (this.enough) break;
      this.step = step;
      const took = await this.hold(() => this.takes(step, this.uses));
      this.show();
      if (!took) { this.left -= step.ms; this.count.skipped += step.strokes.length; continue; }
      if (step.tool === 'fill') { await this.fill(step); continue; }
      const began = this.now(), each = step.ms / step.strokes.length, away = this.away;
      for (const [n, raw] of step.strokes.entries()) {
        const spent = this.now() - this.start - this.away;
        if (this.enough || (spent > this.limit && n)) { this.count.skipped += step.strokes.length - n; this.left -= each * (step.strokes.length - n); break; }
        // Slower here than planned: the smallest of a step go first, and nothing of what comes last is lost for it.
        if (n > 2 && i && this.left * this.slow > (this.limit - spent) * 1.15 && n > step.strokes.length * Math.max(0.35, (this.limit - spent) / (this.left * this.slow))) { this.count.skipped += step.strokes.length - n; this.left -= each * (step.strokes.length - n); break; }
        await this.hold(() => this.line(raw));
        this.fresh.push({ points: raw.map((q) => this.here(q)), raw, size: this.size, rgb: this.rgb, step });
        this.left -= each;
        this.show();
        if (n === 0 && step.ms > 1200) await this.sees(step, raw);
      }
      this.done += step.ms;
      this.real += this.now() - began - (this.away - away);
      if (this.done > 1500) this.slow = Math.max(0.4, Math.min(5, this.real / this.done));
    }
    if (check && this.fresh.length) seen = await this.check(first);
    return seen;
  }

  /** The first line of a long step: is it the colour that he thinks he holds? */
  async sees(step, raw) {
    const seen = await this.see(), p = this.here(raw[Math.floor(raw.length / 2)]), kx = seen.width / this.sheet.w;
    if (apart(colourAt(seen, p.x * kx, p.y * kx), this.rgb) < 48) return;
    this.app.rgb = null;
    this.app.squares.delete(this.rgb.join());
    this.app.tool = '';
    await this.hold(() => this.takes(step, this.uses));
    await this.hold(() => this.line(raw));
    this.count.again++;
  }

  /**
   * @param plan { steps, ms, expected } from mouse-plan.js @param image what it is drawn after
   * @returns { ok, lines, ms, cut: '' | 'waited' | 'enough' | 'time', error: how far from what was planned }
   */
  async draw(plan, image, { seconds = 170 } = {}) {
    this.start = this.since = this.now();
    this.window = this.key();
    this.frame = this.input.placement?.(this.app.id) || this.input.frame?.(this.app.id);
    this.limit = Math.max(20, seconds * 1.35) * 1000;
    this.expected = plan.expected;
    this.left = plan.ms || plan.steps.reduce((n, s) => n + s.ms, 0);
    [this.done, this.real, this.fresh] = [0, 0, []];
    this.paper = new Paper(this.sheet);
    const uses = (this.uses = new Map());
    for (const s of plan.steps) if (s.rgb) uses.set(s.rgb.join(), (uses.get(s.rgb.join()) || 0) + 1);
    let cut = '', error = null, seen = null;
    try {
      this.show(true);
      const total = this.left;
      for (let i = 0; i < 3; i++) {
        seen = await this.steps(plan.steps);
        if (seen !== 'again') break;
        // It is a new sheet with nothing on it but his own lines: off with them, and once more in the right place.
        await this.wipe();
        Object.assign(this, { left: total, fresh: [], paper: new Paper(this.sheet) });
        this.count.lines = 0;
      }
      const goal = plan.expected?.data ? plan.expected : image;
      if (seen === 'again' || !seen) seen = await this.see();
      if (goal) error = distance(seen, goal);
      for (let i = 0; i < ROUNDS + (this.more ? 1 : 0) && this.touchUp && !this.enough; i++) {
        const room = (this.limit - (this.now() - this.start - this.away)) / 1000;
        if (room < 6) break;
        this.tell('Looking at it closely');
        const more = await this.touchUp(image, seen, this.sheet, { seconds: Math.min(room, seconds * (this.more ? 0.5 : 0.25)) });
        const steps = Array.isArray(more) ? more : more?.steps;
        if (!steps?.length) break;
        this.left = steps.reduce((n, s) => n + s.ms, 0);
        this.paper.take(seen);
        this.count.rounds++;
        const now = await this.steps(steps);
        if (!now || now === 'again') break;
        seen = now;
        const then = goal ? distance(seen, goal) : 0, better = error === null || then < error * 0.97;
        error = goal ? then : null;
        if (!better && !this.more) break;
      }
      cut = this.enough ? 'enough' : this.count.skipped > this.count.lines * 0.25 ? 'time' : '';
    } catch (e) {
      if (!e.waited) throw e;
      cut = 'waited';
    }
    return { ok: true, ...this.count, ms: this.now() - this.start - this.away, cut, error };
  }

  /** Takes his own lines off a sheet that was empty when he began. */
  async wipe() {
    await this.hold(async () => {
      await this.app.key('ctrl', 'a');
      await this.pause(120);
      await this.app.key('delete');
      await this.pause(200);
    });
    Object.assign(this.app, { tool: '' }); // selecting has put the brush down
  }
}

module.exports = { PaintHand, about, WAITING };
