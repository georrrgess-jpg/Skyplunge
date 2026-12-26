// Bob himself: a small globe of dark glass with light in it. One set of numbers
// describes a face; every mood is a different set, and springs carry him between
// them so he never snaps. He is only drawn when something about him changes.
import { themeFor } from './themes.js';
import { Kit, TAU, WHITE, clamp, mix, css, glide, hump } from './bob-kit.js';
import { ACTS, whimFor } from './bob-acts.js';
import { headband, nightcap, ring } from './bob-things.js';

// Lengths are parts of his width.
//   eyes   ew width, eh height, ey place, gap between, arc (1 smiling, -1 closed), lid (0 open, 1 shut), slant (+ focused, - worried), raise (one eye up)
//   mouth  mw width, mc curve, mo open, my place, smirk
//   body   lean, lit (how full of light), warm (towards red), sway
const MOODS = {
  asleep:   { ew: 0.194, eh: 0.05, ey: 0.022, gap: 0.182, arc: -1, lid: 0, slant: 0, raise: 0, mw: 0.11, mc: 0.033, mo: 0, my: 0.166, smirk: 0, lean: 0.08, lit: 0.19, warm: 0, sway: 0 },
  ready:    { ew: 0.118, eh: 0.224, ey: -0.048, gap: 0.177, arc: 0, lid: 0, slant: 0, raise: 0, mw: 0.202, mc: 0.076, mo: 0, my: 0.148, smirk: 0.004, lean: -0.024, lit: 0.61, warm: 0, sway: 0.5 },
  quiet:    { ew: 0.112, eh: 0.18, ey: -0.035, gap: 0.175, arc: 0, lid: 0.12, slant: 0, raise: 0.08, mw: 0.16, mc: 0.048, mo: 0, my: 0.15, smirk: 0, lean: -0.074, lit: 0.34, warm: 0, sway: 0 },
  hearing:  { ew: 0.124, eh: 0.252, ey: -0.057, gap: 0.181, arc: 0, lid: 0, slant: 0, raise: 0.18, mw: 0.12, mc: 0.04, mo: 0.013, my: 0.15, smirk: 0, lean: -0.115, lit: 0.77, warm: 0, sway: 0.35 },
  watching: { ew: 0.12, eh: 0.235, ey: -0.05, gap: 0.17, arc: 0, lid: 0, slant: 0, raise: 0, mw: 0.19, mc: 0.07, mo: 0, my: 0.165, smirk: 0, lean: 0, lit: 0.66, warm: 0, sway: 0 },
  thinking: { ew: 0.105, eh: 0.185, ey: -0.05, gap: 0.16, arc: 0, lid: 0.06, slant: 0, raise: 0.22, mw: 0.095, mc: 0.012, mo: 0, my: 0.175, smirk: 0.008, lean: 0.05, lit: 0.62, warm: 0, sway: 0.9 },
  acting:   { ew: 0.115, eh: 0.175, ey: -0.035, gap: 0.165, arc: 0, lid: 0.12, slant: 0.09, raise: 0, mw: 0.19, mc: 0.055, mo: 0, my: 0.16, smirk: 0.014, lean: 0, lit: 0.78, warm: 0, sway: 0.4 },
  drawing:  { ew: 0.11, eh: 0.18, ey: -0.02, gap: 0.16, arc: 0, lid: 0.12, slant: 0.06, raise: 0, mw: 0.09, mc: 0.03, mo: 0, my: 0.17, smirk: 0.012, lean: 0.06, lit: 0.8, warm: 0, sway: 0.4 },
  happy:    { ew: 0.165, eh: 0.12, ey: -0.05, gap: 0.175, arc: 1, lid: 0, slant: 0, raise: 0, mw: 0.27, mc: 0.075, mo: 0.09, my: 0.11, smirk: 0, lean: 0, lit: 1, warm: 0, sway: 0.8 },
  wave:     { ew: 0.12, eh: 0.235, ey: -0.05, gap: 0.17, arc: 0, lid: 0, slant: 0, raise: 0.1, mw: 0.28, mc: 0.08, mo: 0.08, my: 0.115, smirk: 0.015, lean: 0.12, lit: 1, warm: 0, sway: 1 },
  asking:   { ew: 0.118, eh: 0.235, ey: -0.06, gap: 0.17, arc: 0, lid: 0, slant: 0, raise: 0.26, mw: 0.05, mc: 0.006, mo: 0.055, my: 0.175, smirk: 0, lean: 0.12, lit: 0.9, warm: 0.1, sway: 0.3 },
  tired:    { ew: 0.124, eh: 0.17, ey: -0.012, gap: 0.18, arc: 0, lid: 0.49, slant: -0.035, raise: 0, mw: 0.135, mc: 0.035, mo: 0, my: 0.164, smirk: 0, lean: 0.082, lit: 0.28, warm: 0, sway: 0.3 },
  sorry:    { ew: 0.112, eh: 0.185, ey: -0.01, gap: 0.17, arc: 0, lid: 0.12, slant: -0.42, raise: 0, mw: 0.15, mc: -0.05, mo: 0, my: 0.215, smirk: 0, lean: -0.05, lit: 0.42, warm: 0.8, sway: 0 },
};

// Keep his familiar silhouette. Changes to the eyes, chin and tilt show whose turn it is.
MOODS.patient = { ...MOODS.ready, lid: 0.21, ey: -0.015, raise: 0.23, mw: 0.16, mc: 0.047, lean: -0.105, sway: 0 };
MOODS.poised = { ...MOODS.ready, eh: 0.26, ey: -0.075, gap: 0.173, mw: 0.11, mc: 0.035, mo: 0.04, lean: 0.06, lit: 0.85 };
MOODS.busy = { ...MOODS.acting, ew: 0.126, eh: 0.205, gap: 0.18, slant: 0.16, raise: 0.19, mw: 0.19, smirk: 0.03, lean: -0.065, lit: 0.91 };
// These two lights ride the face springs too. They give way to glasses, tools and other props.
const REST = { ready: 1, quiet: 0.82, hearing: 0.82, tired: 0.88, asleep: 1 };
for (const [mood, face] of Object.entries(MOODS)) {
  face.rest = REST[mood] || 0;
  face.moon = mood === 'asleep' ? 1 : 0;
}
const STATE_MOOD = {
  off: 'asleep', ready: 'ready', muted: 'quiet', hearing: 'hearing', thinking: 'thinking', acting: 'acting', drawing: 'drawing',
  yielding: 'patient', soon: 'poised', watching: 'watching', asking: 'asking', error: 'sorry', done: 'happy', wave: 'wave', happy: 'happy',
};
const BUSY = new Set(['thinking', 'acting', 'drawing', 'hearing', 'busy']); // these never stand still
const QUICK = new Set(['thinking']); // and this one moves fast enough to need every frame
const QUIET_MS = 1000 / 31; // slow light looks the same at half the work, and he can be busy for minutes. Loudness arrives no faster either
/** The same moments for everything on the page, so that Bob and his thread share a picture instead of taking turns. */
export const sameBeat = (a, b) => Math.floor(a / QUIET_MS) === Math.floor(b / QUIET_MS);

/** A question pulses until you have surely seen it. Then its light stands still, however long you leave it open. */
const PULSE = 5;
export const pulse = (seconds) => (seconds < PULSE ? Math.sin(seconds * 4.2) * Math.min(1, (PULSE - seconds) / 1.5) : 0);
export const pulsing = (seconds) => seconds < PULSE;

// Things he may wear besides what belongs to an activity
const BAND = { worn: headband, still: 0.3 }, CAP = { worn: nightcap, still: 0, quiet: true };
const RING = { back: (K) => ring(K, K.value), still: 0 };
const OPEN_TO = new Set(['ready', 'quiet', 'thinking', 'acting', 'drawing', 'happy', 'busy']); // the moods in which what he does may show; the others matter more
const LISTENS_MS = 4500; // somebody who talks for so long has his whole ear
const TIRED_MS = 4 * 60e3, LATE_MS = 40e3; // left alone for so long, by day and by night
const LONGEST = 12; // seconds that anything may stay with nothing going on

const RED = [255, 62, 84];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const shade = (c, k) => c.map((v) => Math.round(v * k)); // darker, but no greyer
const bow = (u) => (Math.sqrt(1 - 0.84 * u * u) - 0.4) / 0.6; // an even curve: 1 in the middle, 0 at both ends

export class Bob {
  /**
   * @param body  his own width, as a part of the canvas; the rest is room for his glow
   * @param above how far up there is room, in his radius. In the bar the screen ends soon; for a tall hat he ducks a little
   */
  constructor(canvas, { accent = '#FFB020', size = 40, still = false, body = 0.7, above = 2 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.accent = accent;
    this.body = body;
    this.above = above;
    this.duck = 0;
    this._level = 0; // how loud you are, 0 to 1
    this._speaking = false;
    this.voice = null; // how loud he is; null when nobody can measure it
    this.smoothLevel = this.smoothVoice = 0;
    this.look = { x: 0, y: 0 };
    this.eye = { x: 0, y: 0 };
    this.glance = null;
    this.now = { ...MOODS.ready };
    this.vel = Object.fromEntries(Object.keys(this.now).map((k) => [k, 0]));
    this.bounce = this.bounceV = 0;
    this.blink = this.wink = 0;
    this.nextBlink = 1.4;
    this.nextFancy = 14;
    this.orbit = this.sweep = 0; // how much of each light is showing
    this.phase = 0.4;
    this.sparks = [];
    this.kept = {};
    this.pokes = 0;
    this.mood = 'ready';
    this.doing = null; // what he is busy with, see bob-acts.js
    this.things = new Map(); // what he has with him, with how much of it is there
    this.eyes = [-1, 1].map((side) => ({ x: side * this.now.gap * 2, y: this.now.ey * 2, k: 1 }));
    this.grow = 1;
    this.squint = 0;
    this.whims = [];
    this.touched();
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.calm = { get matches() { return reduced?.matches || globalThis.document?.documentElement?.dataset?.motion === 'less'; } };
    this.resize(size);
    this.still = still;
    if (!still) this.start();
  }

  set accent(hex) {
    const t = themeFor(hex);
    this.tones = [t.a, t.b, t.c].map(hexToRgb);
    this.wake?.();
  }

  resize(size = this.size) {
    const dpr = window.devicePixelRatio || 1;
    this.dpr = dpr;
    this.size = size;
    // One canvas pixel for each screen pixel is sharpest; an ordinary screen gets twice that, for smooth edges.
    const px = Math.round(size * dpr);
    this.canvas.width = this.canvas.height = px * (dpr < 1.2 ? 2 : 1);
    this.canvas.style.width = this.canvas.style.height = `${px / dpr}px`;
    this.wake?.();
  }

  setState(state, parallel = false) {
    const mood = parallel && (state === 'acting' || state === 'thinking') ? 'busy' : STATE_MOOD[state] || 'ready';
    if (mood === this.mood) return;
    const was = this.mood;
    this.mood = mood;
    this.moodAt = performance.now();
    this.glance = this.fancy = null;
    this.touched();
    this.winkSoon = 0;
    if (mood === 'asleep') {
      this._level = this.laugh = this.wink = this.blink = 0;
      this._speaking = false;
    }
    if (!this.calm?.matches) {
      this.bounceV += mood === 'happy' || mood === 'wave' ? 5.4 : mood === 'asleep' ? 0 : was === 'asleep' ? 3.2 : mood === 'quiet' ? 0 : 1.8;
      if (mood === 'happy' || mood === 'wave') this.burst();
      if (mood === 'wave') this.winkSoon = 0.75;
    }
    if (was === 'asleep' || mood === 'hearing') this.nextBlink = 1.6;
    else if (mood !== 'asleep') this.nextBlink = Math.min(this.nextBlink, 0.3);
    this.wake();
  }

  /**
   * What he is busy with, or how he feels about it. It shows while he works or rests, never over listening or a question.
   * @param doing null, or { name: one of ACTS, at, of: the stage of a long job, long: true once it has taken long, and what
   *              the thing itself needs, such as { answer } of a sum or { kind, night } of the weather }
   */
  setDoing(doing) {
    const to = doing?.name && !ACTS[doing.name] ? { ...doing, name: '' } : doing || null;
    if (JSON.stringify(to) === JSON.stringify(this.doing)) return;
    // Something else, or the same once more: it begins at its beginning.
    if (to?.name !== this.doing?.name || to?.answer !== this.doing?.answer) {
      this.doingAt = performance.now();
      this.hopped = 0;
      this.glance = this.fancy = null;
      this.touched();
      if (this.bounceV < 1.6 && to?.name && !this.calm?.matches && this.mood !== 'asleep') this.bounceV += 1.6;
      this.nextBlink = Math.min(this.nextBlink, 0.25);
    }
    this.doing = to;
    this.wake();
  }

  /** The activity that shows just now, if any */
  get act() {
    if (this.mood === 'hearing') return performance.now() - this.moodAt > LISTENS_MS ? 'listen' : '';
    if (!OPEN_TO.has(this.mood)) return '';
    return this.doing?.name || (this.mood === 'drawing' ? 'draw' : '');
  }

  /** Seconds since that began */
  get span() {
    const from = this.mood === 'hearing' ? this.moodAt + LISTENS_MS : this.doing?.name ? this.doingAt : this.moodAt;
    return Math.max(0, (performance.now() - (from || 0)) / 1000);
  }

  /** Somebody is there, so he is wide awake. */
  touched() {
    this.idleAt = performance.now();
    const hour = new Date().getHours();
    this.late = hour >= 23 || hour < 5;
  }

  /** Left alone for long he gets tired, late at night sooner. */
  get tired() {
    return this.mood === 'ready' && !this.act && performance.now() - this.idleAt > (this.late ? LATE_MS : TIRED_MS);
  }

  /** The face he is on his way to */
  target() {
    const act = ACTS[this.act];
    if (act) return { ...MOODS.acting, sway: 0.4, ...(this.doing?.answer && act.solved && (this.span > 0.6 || this.calm?.matches) ? act.solved : act.face) };
    const base = MOODS[this.tired ? 'tired' : this.mood];
    return this.fancy?.face ? { ...base, ...this.fancy.face } : base;
  }

  /** What he should have with him: [name, what it is, what it is about] */
  wanted() {
    const act = this.act, list = [], d = this.doing;
    if (act) list.push([act, ACTS[act], act === 'listen' ? {} : d || {}]);
    if (OPEN_TO.has(this.mood) && d?.of > 1) list.push(['ring', RING, { at: d.at, of: d.of }]);
    if (d?.long && act && ACTS[act].head) list.push(['band', BAND, {}]);
    if (this.late && !act && (this.mood === 'asleep' || this.tired)) list.push(['cap', CAP, {}]);
    if (this.fancy?.thing) list.push([this.fancy.name, { front: this.fancy.thing }, {}]);
    return list;
  }

  /** Small lights that float off him when he is pleased. */
  burst(n = 9, flat = false) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.06 + (0.88 * (i + Math.random() * 0.7)) / n);
      const v = (0.42 + Math.random() * 0.5) * (flat ? 1.7 : 1);
      this.sparks.push({ x: Math.cos(a) * 0.95, y: Math.sin(a) * 0.95, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, r: 0.022 + Math.random() * 0.036, tone: i % 3, ...(flat ? { flat: true, turn: Math.random() * 6, spin: Math.random() * 14 - 7 } : {}) });
    }
    this.wake();
  }

  /** You touched him. */
  poke() {
    this.pokes = performance.now() - (this.pokedAt || 0) < 1500 ? this.pokes + 1 : 1;
    this.pokedAt = performance.now();
    this.touched();
    this.fancy = this.glance = null;
    if (!this.calm?.matches) this.bounceV -= 5;
    this.laugh = this.pokes > 2 ? 1.5 : 0.7;
    if (this.pokes === 3 && !this.calm?.matches) this.burst(7);
    this.wake();
  }

  /** Direction to look in, each axis from -1 to 1. */
  lookAt(x, y) {
    if (this.calm?.matches) return;
    const to = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
    if (Math.abs(to.x - this.look.x) + Math.abs(to.y - this.look.y) < Math.max(0.015, 2 / this.size)) return;
    this.look = to;
    if (this.fancy?.look || this.fancy?.turn) this.fancy = null;
    this.glance = null;
    if (this.mood !== 'asleep') this.wake();
  }

  set level(v) {
    this._level = this.mood === 'asleep' || !Number.isFinite(v) ? 0 : clamp(v, 0, 1);
    if (this._level > 0.2 && performance.now() - this.idleAt >= 1000) this.touched();
    if (!this.calm?.matches && Math.abs(this._level - this.smoothLevel) > 0.03) this.wake();
  }
  get level() {
    return this._level;
  }
  set speaking(on) {
    const next = this.mood !== 'asleep' && on;
    if (this._speaking === next) return;
    this._speaking = next;
    this.wake();
  }
  get speaking() {
    return this._speaking;
  }

  // ----------------------------------------------------------------- time ---
  start() {
    this.running = true;
    this.last = performance.now();
    this.wake();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.raf = null;
  }

  /** Something changed, so draw until he is at rest again. */
  wake() {
    if (!this.running || this.raf) return;
    clearTimeout(this.timer);
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  frame(t) {
    this.raf = null;
    if (!this.running) return;
    if (this.dpr !== (window.devicePixelRatio || 1)) {
      this.resize();
      cancelAnimationFrame(this.raf); // it asks for a picture, and this is one already
      this.raf = null;
    }
    const since = t - this.last;
    const lively = this.lively();
    if (!lively && sameBeat(t, this.last)) return void (this.raf = requestAnimationFrame((n) => this.frame(n)));
    this.last = t;
    // A held expression lasts for wall time, even if the mouse wakes him before its timer.
    this.step(clamp(since / 1000, 0.001, 0.05), t / 1000, since / 1000);
    this.draw(t / 1000);
    if (this.raf) return; // a burst or the end of an activity already asked for the next picture
    if (lively || this.moving()) {
      // A slow idle gesture can wait most of a beat before asking the compositor for another picture.
      // A click, a new task or a voice still wakes him immediately, even on a fast display.
      if (this.fancy && !lively) this.timer = setTimeout(() => this.wake(), QUIET_MS * 0.75);
      else this.raf = requestAnimationFrame((n) => this.frame(n));
      return;
    }
    // Nothing moves. Sleep until the next blink or whim, and draw nothing until then.
    if (this.mood === 'asleep' || this.calm?.matches) return;
    const wait = Math.max(0.05, Math.min(this.nextBlink, this.nextPose()));
    this.timer = setTimeout(() => {
      this.nextBlink -= wait;
      if (this.fancy) this.fancy.left -= wait;
      else this.nextFancy -= wait;
      this.last = performance.now() - 16;
      this.wake();
    }, wait * 1000);
  }

  /** He can stop drawing while he holds a smile or looks in one direction. */
  nextPose() {
    const f = this.fancy;
    if (!f) return this.nextFancy;
    if (!f.look?.length) return f.left;
    const hold = f.time / f.look.length;
    return f.left - hold * (Math.ceil(f.left / hold) - 1);
  }

  /** Is he doing something that needs every frame? */
  lively() {
    if (this.calm?.matches) return false;
    return (QUICK.has(this.mood) && !this.act) || this.sparks.length > 0 || this.laugh > 0 || (this.moodAt != null && performance.now() - this.moodAt < 700);
  }

  moving() {
    if (this.calm?.matches) return false;
    if (this.act || BUSY.has(this.mood) || (this.mood === 'asking' && pulsing(this.age(this.last / 1000)))) return true;
    if (this.speaking || this.smoothVoice > 0.01 || Math.abs(this.smoothLevel - this.level) > 0.01) return true;
    const wanted = this.wanted();
    if (wanted.length !== this.things.size || [...this.things.values()].some((o) => Math.abs(o.k - 1) + Math.abs(o.v) > 0.01)) return true;
    if (wanted.some(([name, , value]) => name === 'ring' && value.at !== this.things.get(name)?.value.at)) return true;
    if (this.blink > 0 || this.wink > 0 || this.winkSoon > 0 || Math.abs(this.bounce) + Math.abs(this.bounceV) > 0.004) return true;
    if (this.fancy?.thing || this.fancy?.beat || this.fancy?.turn) return true;
    if (this.orbit + this.sweep > 0.01) return true;
    if (Math.abs(this.duck - Math.max(0, (ACTS[this.act]?.tall || 0) - this.above)) > 0.004) return true;
    const to = this.gaze(0);
    if (Math.abs(to.x - this.eye.x) + Math.abs(to.y - this.eye.y) > 0.006) return true;
    const target = this.target();
    return Object.keys(target).some((k) => Math.abs(target[k] - this.now[k]) > 0.0015 || Math.abs(this.vel[k]) > 0.004);
  }

  /** For how many seconds he has been looking like this */
  age(t) {
    return t - (this.moodAt || 0) / 1000;
  }

  gaze(t) {
    if (this.calm?.matches) t = 0;
    if (this.mood === 'asleep') return { x: 0, y: 0 };
    const act = ACTS[this.act];
    if (act?.gaze) return act.gaze(this.calm?.matches ? act.still || 0 : this.span, this.doing || {});
    // Check one side, then the other, with time to look at each.
    if (this.mood === 'busy') return { x: 0.47 * Math.tanh(4 * Math.sin(t * 2.2)), y: -0.12 + 0.21 * Math.cos(t * 4.4) };
    if (this.mood === 'patient') return { x: this.look.x * 0.65, y: 0.28 };
    if (this.mood === 'poised') return { x: 0.3, y: -0.45 };
    if (this.mood === 'thinking') return { x: 0.34 + Math.sin(t * 1.4) * 0.3, y: -0.62 + Math.cos(t * 1.1) * 0.12 };
    if (this.mood === 'asking') return { x: this.look.x * 0.4, y: 0.12 };
    if (this.fancy?.turn) return { x: 0.52 - this.turn, y: -0.34 };
    return this.glance || this.look;
  }

  get turn() {
    return this.fancy?.turn ? hump(this.fancy.left / this.fancy.time) ** 2 : 0;
  }

  step(dt, t, elapsed = dt) {
    const act = ACTS[this.act], span = this.span, calm = this.calm?.matches;
    if (this.doing && ['ready', 'quiet'].includes(this.mood) && span > LONGEST) this.setDoing(null);
    if (calm) this.fancy = this.glance = null;
    const target = this.target();
    for (const k of Object.keys(target)) {
      if (calm) {
        this.now[k] = target[k];
        this.vel[k] = 0;
        continue;
      }
      // Two half steps keep the spring steady when a frame comes late.
      for (let i = 0; i < 2; i++) {
        this.vel[k] += ((target[k] - this.now[k]) * 300 - this.vel[k] * 25) * (dt / 2);
        this.now[k] += this.vel[k] * (dt / 2);
      }
    }
    for (let i = 0; i < 2; i++) {
      this.bounceV += (-this.bounce * 300 - this.bounceV * 14) * (dt / 2);
      this.bounce += this.bounceV * (dt / 2);
    }
    const ease = (from, to, rate) => from + (to - from) * Math.min(1, dt * rate);
    this.smoothLevel = ease(this.smoothLevel, this.level, this.level > this.smoothLevel ? 26 : 8);
    if (this.smoothLevel < 0.004) this.smoothLevel = 0;
    this.carry(dt, calm);
    this.grow = calm ? act?.grows || 1 : ease(this.grow, act?.grows || 1, 12);
    const low = Math.max(0, (act?.tall || 0) - this.above);
    this.duck = calm ? low : ease(this.duck, low, 14);
    this.squint = calm ? act?.wink || 0 : ease(this.squint, act?.wink || 0, 14);
    // The setting can change halfway through any gesture. Leave one settled pose, with no animation to resume later.
    if (calm) {
      this.bounce = this.bounceV = this.orbit = this.sweep = this.smoothLevel = 0;
      this.laugh = this.blink = this.wink = this.winkSoon = this.sparks.length = 0;
      this.smoothVoice = this.speaking ? 0.32 : 0;
      this.eye = { ...this.gaze(0) };
      return;
    }
    if (act?.hops && span > this.hopped * 0.62 && this.hopped < act.hops.length) {
      this.bounceV += act.hops[this.hopped];
      if (act.burst?.[this.hopped]) this.burst(act.burst[this.hopped], true);
      this.hopped++;
    }
    const own = !this.speaking ? 0 : this.voice ?? Math.max(0, 0.4 + 0.34 * Math.sin(t * 13.3) + 0.26 * Math.sin(t * 21.7 + 1));
    this.smoothVoice = ease(this.smoothVoice, own, 24);
    for (const [k, on, rate] of [['orbit', this.mood === 'thinking' && !act, 7], ['sweep', this.mood === 'acting' || this.mood === 'drawing' ? (act ? act.sweep || 0 : 1) : 0, 7]]) {
      this[k] = ease(this[k], Number(on), rate);
      if (!on && this[k] < 0.01) this[k] = 0;
    }
    this.phase += dt * (this.mood === 'thinking' ? 2 : this.mood === 'acting' ? 1.5 : this.mood === 'asleep' ? 0.1 : 0.5 + this.smoothLevel * 2);

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 1.9 * dt;
      s.vy = s.vy * (1 - 1.9 * dt) - 0.1 * dt;
      s.life -= dt * (s.flat ? 0.75 : 1.25);
      if (s.flat) {
        s.vy += 0.75 * dt;
        s.turn += s.spin * dt;
      }
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((s) => s.life > 0);

    const to = this.gaze(t);
    this.eye.x = ease(this.eye.x, to.x, 13);
    this.eye.y = ease(this.eye.y, to.y, 13);

    this.laugh = Math.max(0, (this.laugh || 0) - dt);
    if (this.winkSoon > 0 && (this.winkSoon -= dt) <= 0) this.wink = 1;
    this.wink = Math.max(0, this.wink - dt * 3.2);
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      if (this.mood !== 'asleep') this.blink = 1;
      this.nextBlink = Math.random() < 0.16 ? 0.24 : 2.4 + Math.random() * 3.8;
    }
    this.blink = Math.max(0, this.blink - dt * 6.6);
    this.whim(this.fancy ? Math.max(dt, elapsed) : dt);
  }

  /** What he has with him comes and goes on springs, as his face does. */
  carry(dt, calm) {
    const wanted = new Map(this.wanted().map(([name, def, value]) => [name, { def, value }]));
    for (const [name, w] of wanted) if (!this.things.has(name)) this.things.set(name, { ...w, k: calm ? 1 : 0, v: 0, at: performance.now() - (name === this.act ? this.span * 1000 : 0) });
    for (const [name, o] of this.things) {
      const w = wanted.get(name);
      if (w) {
        o.value = w.value;
        if (name === this.act) o.at = performance.now() - this.span * 1000;
      }
      if (calm) {
        o.k = 1;
        o.v = 0;
        if (!w) this.things.delete(name);
        continue;
      }
      for (let i = 0; i < 2; i++) {
        o.v += w ? ((1 - o.k) * 260 - o.v * 22) * (dt / 2) : (-o.k * 420 - o.v * 42) * (dt / 2);
        o.k += o.v * (dt / 2);
      }
      if (!w && o.k < 0.03) this.things.delete(name);
    }
  }

  /** Now and then, with nothing to do, he does something small of his own accord. */
  whim(dt) {
    if (this.fancy) {
      this.fancy.left -= dt;
      const f = this.fancy;
      if (f.look) this.glance = f.look[Math.min(f.look.length - 1, Math.floor((1 - f.left / f.time) * f.look.length))] || this.look;
      if (f.left <= 0) {
        this.fancy = this.glance = null;
        if (f.end) this.bounceV += f.end;
      }
      return;
    }
    if (this.mood !== 'ready' || this.act) return void (this.nextFancy = Math.max(this.nextFancy, 9));
    this.nextFancy -= dt;
    if (this.nextFancy > 0) return;
    this.nextFancy = 11 + Math.random() * 16;
    const w = whimFor(Math.random(), this.whims, this.tired ? 'tired' : 'awake');
    this.whims = [w.name, ...this.whims].slice(0, 3);
    if (w.wink) this.wink = 1;
    if (w.hop) this.bounceV += w.hop;
    if (w.look) this.glance = w.look[0] || this.look;
    if (w.look || w.face || w.turn || w.beat) this.fancy = { ...w, left: w.time };
  }

  // -------------------------------------------------------------- picture ---
  draw(t) {
    const { ctx, now: f } = this;
    const S = this.canvas.width, R = (S * this.body) / 2, calm = this.calm?.matches;
    const lvl = this.smoothLevel, talk = this.smoothVoice;
    const [a, b, c] = this.tones.map((tone, i) => mix(tone, RED, Math.max(0, f.warm) * [0.55, 0.85, 0.5][i]));
    const lit = clamp(f.lit + lvl * 0.3 + talk * 0.18 + (this.laugh > 0 ? 0.2 : 0) + (this.mood === 'asking' && !calm ? pulse(this.age(t)) * 0.12 : 0), 0, 1.15);

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2 + this.duck * R);

    if (!this.still) {
      const loud = Math.max(lvl, talk * 0.8);
      ctx.drawImage(this.keep('aura', S, [lit * 0.6, loud, ...b, ...c], (g) => this.drawAura(g, S, R, lit, b, c, loud)), -S / 2, -S / 2);
      this.drawRing(ctx, S, R, loud, b);
    }

    // Breathing, bounce and voice all squash the same body.
    const breath = this.mood === 'asleep' || calm ? 0 : Math.sin(this.phase * 2.2) * 0.008;
    const sq = breath + this.bounce * 0.5 + lvl * 0.035 + (this.laugh > 0 && !calm ? Math.sin(t * 26) * 0.03 * Math.min(1, this.laugh * 2) : 0);
    ctx.save();
    ctx.translate(0, -this.bounce * S * 0.07);
    ctx.scale(1 - sq * 0.6, 1 + sq);
    const act = ACTS[this.act], beat = calm ? null : act ? act.beat?.(this.span) : this.fancy?.beat?.(this.fancy.time - this.fancy.left);
    if (beat) {
      ctx.translate(0, -beat.up * R);
      if (beat.squash) ctx.scale(1 - beat.squash * 0.6, 1 + beat.squash);
    }
    const kits = [...this.things.values()].map((o) => {
      const s = calm ? 9 : (performance.now() - o.at) / 1000, still = calm || o.def.quiet;
      return { def: o.def, kit: new Kit(ctx, R, [a, b, c], { t: still ? o.def.still || 0 : s, s, k: o.k, value: o.def === ACTS.listen ? { loud: lvl * 1.6 } : o.value, look: this.eye }) };
    });
    /** One layer of all he has with him, measured in his radius */
    const layer = (name, place) => {
      for (const { def, kit } of kits) {
        if (!def[name]) continue;
        ctx.save();
        ctx.scale(R, R);
        place(kit, () => def[name](kit, this.eyes));
        ctx.restore();
      }
    };
    const fades = (kit, paint) => kit.fade(kit.k, paint);
    layer('back', (kit, paint) => kit.pop(0, 0, paint));
    if (this.orbit > 0.02) this.drawOrbit(ctx, R, t, a, c, true);
    const D = Math.ceil(R) * 2;
    ctx.drawImage(this.keep('glass', D, [lit, this.phase * 0.4, ...a, ...b, ...c], (g) => this.drawGlass(g, R, lit, a, b, c)), -D / 2, -D / 2);
    if (f.rest > 0.02 && this.size >= 40) this.drawSky(ctx, R, f, a);
    layer('skin', fades);
    if (this.sweep > 0.02) this.drawSweep(ctx, R, a, c);
    const tilt = f.lean + (beat?.tilt || 0) + (calm ? 0 : Math.sin(this.phase * 1.3) * 0.02 * f.sway);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.985, 0, TAU);
    ctx.clip();
    ctx.rotate(tilt);
    this.drawFace(ctx, R, f, lit, talk, a, act?.closes && !calm ? act.closes(this.span) : 0);
    ctx.restore();
    layer('frame', fades);
    ctx.drawImage(this.keep('shine', D, [lit, Math.sin(this.phase) * 0.18, ...a], (g) => this.drawShine(g, R, lit, a)), -D / 2, -D / 2);
    ctx.save();
    ctx.rotate(tilt);
    // What he wears comes from above, and turns a little with his face.
    layer('worn', (kit, paint) => kit.fade(kit.k * 1.4, () => kit.at(this.eye.x * 0.03, this.eye.y * 0.03 - (1 - kit.k) * 0.4, 0, 1, paint)));
    layer('held', (kit, paint) => paint());
    ctx.restore();
    if (this.orbit > 0.02) this.drawOrbit(ctx, R, t, a, c, false);
    layer('front', (kit, paint) => kit.pop(0.25, 0.9, paint));
    ctx.restore();

    for (const s of this.sparks) {
      const r = s.r * R * (0.6 + s.life * 0.6), x = s.x * R, y = s.y * R;
      if (s.flat) {
        // A piece of paper that turns as it falls
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.turn);
        ctx.scale(1, Math.cos(s.turn * 2.3));
        ctx.fillStyle = css(mix([a, b, c][s.tone], WHITE, 0.25), Math.min(1, s.life * 2.4));
        const w = R * (0.1 + s.r), h = R * 0.085;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
        continue;
      }
      this.spot(ctx, x, y, r * 3.4, [a, b, c][s.tone], 0.5 * Math.min(1, s.life * 1.5));
      ctx.fillStyle = css(mix([a, b, c][s.tone], WHITE, 0.6), Math.min(1, s.life * 1.6));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Painting light is the dear part, and it wanders slowly. So it is kept, and painted anew only when it would look different.
   * @param key what it depends on: numbers from 0 to 1, or colours from 0 to 255
   */
  keep(name, size, key, paint) {
    const had = this.kept[name];
    if (had?.size === size && had.key.every((v, i) => Math.abs(v - key[i]) < (i < 2 ? 0.03 : 4))) return had.canvas;
    const canvas = had?.canvas || new OffscreenCanvas(size, size);
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.translate(size / 2, size / 2);
    paint(g);
    this.kept[name] = { canvas, size, key };
    return canvas;
  }

  /** A soft round patch of light. */
  spot(ctx, x, y, r, tone, alpha, core = 0.45, left = 0.38) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(tone, alpha));
    g.addColorStop(core, css(tone, alpha * left));
    g.addColorStop(1, css(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** The light he gives off, which swells with your voice and with his. */
  drawAura(ctx, S, R, lit, b, c, loud) {
    const reach = Math.min(S / 2, R * (1.24 + lit * 0.2 + loud * 0.12));
    const g = ctx.createRadialGradient(0, 0, R * 0.9, 0, 0, reach);
    g.addColorStop(0, css(b, Math.min(0.75, 0.42 * lit + loud * 0.3)));
    g.addColorStop(0.4, css(mix(b, c, 0.6), Math.min(0.4, 0.15 * lit + loud * 0.16)));
    g.addColorStop(1, css(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(-S / 2, -S / 2, S, S);
  }

  /** When he hears you the ring gathers at the sides. His own voice still travels all the way round. */
  drawRing(ctx, S, R, loud, b) {
    if (loud < 0.03) return;
    if (this.mood === 'hearing' && !this.speaking) {
      const ear = clamp(this.things.get('listen')?.k || 0, 0, 1);
      if (ear === 1) return; // the longer listening pose has an ear of its own
      const v = Math.sqrt(clamp(loud, 0, 1)) * (1 - ear);
      ctx.lineCap = 'round';
      for (const side of [0, Math.PI]) for (let i = 0; i < 2; i++) {
        const length = (0.27 + v * 0.34) * (i ? 0.53 : 1);
        ctx.strokeStyle = css(mix(b, WHITE, i ? 0.3 : 0.62), v * (i ? 0.76 : 1));
        ctx.lineWidth = R * (i ? 0.045 : 0.065);
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(S * 0.48, R * (1.095 + i * 0.12 + 0.08 * v)), side - length, side + length);
        ctx.stroke();
      }
      return;
    }
    ctx.strokeStyle = css(mix(b, WHITE, 0.35), Math.min(0.75, loud * 1.1));
    ctx.lineWidth = R * 0.035;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(S * 0.485, R * (1.05 + loud * 0.24)), 0, TAU);
    ctx.stroke();
  }

  /** Dark glass with the light held in its wall. The fuller of light he is, the further in it reaches. */
  drawGlass(ctx, R, lit, a, b, c) {
    const p = this.phase, soft = 0.4 + 0.6 * lit, heart = mix(b, c, 0.5);
    const all = (style) => {
      ctx.fillStyle = style;
      ctx.fillRect(-R, -R, R * 2, R * 2);
    };
    // A cool, dark core gives the warm colours depth, even with a pale custom accent.
    const core = mix([22, 14, 36], shade(heart, 0.12 + 0.13 * lit), 0.56);
    all(css(core));
    // Three colours wander round the inside.
    const at = (angle, r) => [Math.cos(angle) * R * r, Math.sin(angle) * R * r];
    this.spot(ctx, ...at(2.05 + Math.sin(p) * 0.35, 0.95), R * (1 + lit * 0.38), a, soft, 0.45, 0.62);
    this.spot(ctx, ...at(0.25 + Math.sin(p * 0.8 + 1) * 0.42, 0.95), R * (0.95 + lit * 0.4), c, soft, 0.48, 0.58);
    this.spot(ctx, ...at(3.7 + Math.sin(p * 0.7 + 2) * 0.4, 1.05), R * (0.95 + lit * 0.4), b, soft, 0.48, 0.58);
    // The wall glows evenly, brightest at the very edge.
    const g = ctx.createRadialGradient(0, -R * 0.06, R * 0.5, 0, 0, R);
    g.addColorStop(0, css(b, 0));
    g.addColorStop(0.48, css(b, 0.19 * soft));
    g.addColorStop(0.8, css(mix(b, a, 0.25), 0.74 * soft));
    g.addColorStop(0.94, css(mix(a, WHITE, 0.24), 0.96 * soft));
    g.addColorStop(1, css(b, 0.57));
    all(g);
    // Behind the face it stays deep, so that his eyes always read.
    this.spot(ctx, 0, -R * 0.03, R * 0.93, core, 0.94, 0.63, 0.73);
    // The curved base of the glass bends the light back up from below.
    const pool = ctx.createLinearGradient(-R * 0.09, R * 0.52, R * 0.1, R * 0.94);
    pool.addColorStop(0, css(c, 0));
    pool.addColorStop(0.6, css(b, 0.32 * soft));
    pool.addColorStop(1, css(mix(a, WHITE, 0.31), 0.74 * soft));
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.89, 0.31, Math.PI - 0.31);
    ctx.bezierCurveTo(-R * 0.42, R * 0.74, R * 0.44, R * 0.65, R * 0.85, R * 0.27);
    ctx.fill();
    // Cut out once, at the end: cutting each layer would make the edge hard.
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(0, 0, R - 0.5, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  /** At work: a bright stretch of light runs round the rim. */
  drawSweep(ctx, R, a, c) {
    const s = ctx.createConicGradient(this.phase * 2.6, 0, 0);
    s.addColorStop(0, css(a, 0));
    s.addColorStop(0.2, css(mix(a, WHITE, 0.55), 0.95 * this.sweep));
    s.addColorStop(0.26, css(a, 0));
    s.addColorStop(0.5, css(c, 0));
    s.addColorStop(0.72, css(mix(c, WHITE, 0.3), 0.6 * this.sweep));
    s.addColorStop(0.77, css(c, 0));
    ctx.strokeStyle = s;
    ctx.lineWidth = R * 0.145;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.92, 0, TAU);
    ctx.stroke();
  }

  /** What the glass reflects of the room. */
  drawShine(ctx, R, lit, a) {
    // The dome: pale at the top, gone by the brow.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.93, 0, TAU);
    ctx.clip();
    const dome = ctx.createLinearGradient(-R * 0.07, -R * 0.95, R * 0.08, -R * 0.32);
    dome.addColorStop(0, css(mix(a, WHITE, 0.78), 0.4));
    dome.addColorStop(0.57, css(WHITE, 0.08));
    dome.addColorStop(1, css(WHITE, 0));
    ctx.fillStyle = dome;
    ctx.beginPath();
    ctx.ellipse(-R * 0.12, -R * 0.76, R * 0.74, R * 0.39, -0.16, 0, TAU);
    ctx.fill();
    // A broken reflection tracks the light within the glass, clear of his eyes.
    if (this.size >= 40) {
      ctx.strokeStyle = css(WHITE, 0.46 + 0.26 * lit);
      ctx.lineCap = 'round';
      ctx.lineWidth = R * 0.062;
      const glint = -2.65 + Math.sin(this.phase) * 0.052;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.835, glint, glint + 0.39);
      ctx.stroke();
      ctx.lineWidth = R * 0.04;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.835, glint + 0.5, glint + 0.59);
      ctx.stroke();
      ctx.strokeStyle = css(mix(a, WHITE, 0.75), 0.17 + 0.19 * lit);
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.87, 0.56, 1.12);
      ctx.stroke();
    }
    ctx.restore();
    // The edge catches light at the top left, and his own at the bottom right.
    const rim = ctx.createLinearGradient(-R * 0.62, -R * 0.78, R * 0.6, R * 0.8);
    rim.addColorStop(0, 'rgba(255,255,255,0.95)');
    rim.addColorStop(0.28, 'rgba(255,255,255,0.12)');
    rim.addColorStop(0.7, css(mix(a, WHITE, 0.5), 0.05 + 0.15 * lit));
    rim.addColorStop(1, css(mix(a, WHITE, 0.7), 0.3 + 0.6 * lit));
    ctx.strokeStyle = rim;
    ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.beginPath();
    ctx.arc(0, 0, R - ctx.lineWidth / 2, 0, TAU);
    ctx.stroke();
  }

  /** A point of light caught in the glass. Once in a while he watches it travel, and it becomes a moon at bedtime. */
  drawSky(ctx, R, f, a) {
    const moon = clamp(f.moon, 0, 1), turn = this.turn;
    const angle = 0.72 - turn * 1.26, r = 0.77 - 0.11 * moon;
    const x = Math.sin(angle) * r, y = -Math.cos(angle) * r + 0.095 * (this.things.get('cap')?.k || 0);
    // Let him look right up at a corner without running a reflection into his eyes.
    const away = glide(this.eye.y, -0.94, -0.28);
    const star = (1 - moon) * away * clamp(f.rest, 0, 1);
    ctx.save();
    ctx.scale(R, R);
    ctx.translate(x, y);
    if (star > 0.02) {
      const s = 0.112 + 0.051 * turn;
      this.spot(ctx, 0, 0, s * 2.4, a, 0.48 * star);
      ctx.fillStyle = css(mix(a, WHITE, 0.84), star * 0.95);
      ctx.beginPath();
      ctx.moveTo(0, -s);
      for (const [dx, dy] of [[0.85, 0], [0, 1], [-0.85, 0], [0, -1]]) ctx.quadraticCurveTo(0, 0, dx * s, dy * s);
      ctx.fill();
    }
    if (moon > 0.02) {
      this.spot(ctx, 0, 0, 0.36, a, 0.57 * moon);
      ctx.fillStyle = css(mix(a, WHITE, 0.68), moon);
      ctx.beginPath();
      ctx.arc(0, 0, 0.18, -TAU / 4, 0, true);
      ctx.bezierCurveTo(0.042, 0.029, -0.029, -0.042, 0, -0.18);
      ctx.fill();
      if (this.size >= 60) {
        ctx.beginPath();
        ctx.arc(0.1, -0.11, 0.031, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Eyes and mouth are light too. They sit on a ball, so they turn away as he looks aside. */
  drawFace(ctx, R, f, lit, talk, a, closed = 0) {
    const D = R * 2, ball = R * 0.9;
    const reach = Math.max(1, Math.hypot(this.eye.x, this.eye.y));
    const yaw = this.eye.x * 0.36 / reach, pitch = this.eye.y * 0.3 / reach;
    const place = (x, y) => {
      const lon = Math.asin(clamp(x / ball, -1, 1)), lat = Math.asin(clamp(y / ball, -1, 1));
      return { x: ball * Math.sin(lon + yaw), y: ball * Math.sin(lat + pitch), kx: Math.cos(lon + yaw) / Math.cos(lon), ky: Math.cos(lat + pitch) / Math.cos(lat) };
    };
    const bright = clamp(0.71 + lit * 0.64, 0, 1);
    const ink = css(shade(mix(a, WHITE, 0.92), bright)), halo = mix(a, WHITE, 0.15);
    ctx.lineJoin = ctx.lineCap = 'round';
    const laugh = Math.min(1, (this.laugh || 0) * 3);
    const shut = this.mood === 'asleep' ? 0 : Math.max(closed, Math.sin(Math.min(1, this.blink) * Math.PI));
    const winked = Math.max(this.squint, Math.sin(Math.min(1, this.wink) * Math.PI) ** 0.6 || 0), big = this.grow;

    for (const side of [-1, 1]) {
      const up = f.raise * (side === 1 ? 1 : -0.45);
      const p = place(side * D * f.gap, D * (f.ey - up * 0.05));
      const arc = clamp(f.arc + (1 - f.arc) * Math.max(laugh, side === 1 ? winked : 0), -1, 1);
      const open = (1 - shut * 0.93 * (1 - Math.abs(arc))) * (1 + up * 0.16);
      const size = side === 1 ? big : 1; // what a magnifying glass is held to
      const w = D * (f.ew + (0.165 - f.ew) * Math.max(0, arc - f.arc)) * p.kx * size, h = D * f.eh * open * p.ky * size;
      this.eyes[side === 1 ? 1 : 0] = { x: p.x / R, y: p.y / R, k: p.kx };
      this.spot(ctx, p.x, p.y, D * 0.24, halo, 0.42 * bright, 0.4, 0.42);
      const blush = clamp(Math.max(arc, f.rest), 0, 1);
      if (blush > 0.03 && this.size >= 36) {
        const cheek = place(side * D * (f.gap + 0.087), D * (f.ey + 0.145 - Math.abs(arc) * 0.053));
        const rose = mix(this.tones[1], [255, 94, 118], 0.55);
        this.spot(ctx, cheek.x, cheek.y, D * 0.13, rose, 0.72 * blush);
        ctx.beginPath();
        ctx.ellipse(cheek.x, cheek.y, D * 0.049 * cheek.kx, D * 0.019, side * 0.09, 0, TAU);
        ctx.fillStyle = css(mix(rose, WHITE, 0.36), 0.84 * blush);
        ctx.fill();
      }
      let eye = ink;
      if (f.rest > 0.02 && h > R * 0.18 && this.size >= 60) {
        eye = ctx.createLinearGradient(p.x, p.y, p.x, p.y + h / 2);
        eye.addColorStop(0, ink);
        eye.addColorStop(1, css(shade(mix(WHITE, a, 0.34 * f.rest), bright)));
      }
      ctx.fillStyle = ctx.strokeStyle = eye;
      this.drawEye(ctx, p.x, p.y, w, Math.max(D * 0.032, h + (D * 0.05 - h) * Math.abs(arc)), { arc, lid: f.lid, slant: f.slant * side, line: D * 0.05 });
    }

    const m = place(0, D * f.my);
    const mw = D * (f.mw + laugh * 0.05) * m.kx;
    const mo = D * Math.max(0, f.mo + laugh * 0.05 + talk * 0.1), mc = D * (f.mc + laugh * 0.02);
    this.spot(ctx, m.x, m.y + mc * 0.4, D * 0.2, halo, 0.3 * bright, 0.4, 0.4);
    ctx.fillStyle = ctx.strokeStyle = ink;
    this.drawMouth(ctx, m.x, m.y, mw, mc, mo, D * 0.046, f.smirk * D);
  }

  /** Fills a shape and rounds it off with a line of the same light, so that nothing on his face has a corner. */
  shape(ctx, x, y, top, bottom, line) {
    ctx.beginPath();
    for (const [px, py] of top) ctx.lineTo(x + px, y + py);
    for (const [px, py] of bottom.reverse()) ctx.lineTo(x + px, y + py);
    ctx.closePath();
    ctx.lineWidth = line;
    ctx.fill();
    ctx.stroke();
  }

  /** One eye: a capsule that can bend into a smile (arc 1) or a sleeping curve (arc -1), with a lid that can slant. */
  drawEye(ctx, x, y, w, h, { arc, lid, slant, line }) {
    // Everything is drawn a little smaller, as the line round it adds that much again.
    const thin = Math.min(line, h), n = 16, half = (w - thin) / 2, tall = Math.max(0, h - thin) / 2, r = Math.min(half, tall);
    const bend = Math.abs(arc), rise = w * 0.32 * Math.sign(arc);
    const top = [], bottom = [];
    for (let i = 0; i <= n; i++) {
      const u = -Math.cos((i / n) * Math.PI), px = u * half; // more points near the ends, where it curves most
      const over = Math.max(0, Math.abs(px) - (half - r)), round = Math.sqrt(Math.max(0, r * r - over * over));
      const low = tall - r + round;
      const high = Math.min(low, Math.max(-low, -tall + lid * h - slant * px * 1.6));
      const curve = rise * (0.5 - bow(u));
      top.push([px, high + (curve - high) * bend]);
      bottom.push([px, low + (curve - low) * bend]);
    }
    this.shape(ctx, x, y, top, bottom, thin);
  }

  drawMouth(ctx, x, y, w, curve, open, line, smirk) {
    const n = 20, grin = Math.min(1, open / line), oh = open ? 0.5 * clamp(1.4 - w / (open * 2), 0, 1) : 0; // small and open is a round "oh"
    const top = [], bottom = [];
    for (let i = 0; i <= n; i++) {
      const u = -Math.cos((i / n) * Math.PI), k = bow(u), part = open * Math.sqrt(1 - u * u);
      const mid = curve * (k - 0.35) - smirk * u;
      top.push([(u * w) / 2, mid - curve * k * grin * 0.6 - part * oh]); // open, the upper lip is nearly straight
      bottom.push([(u * w) / 2, mid + part * (1 - oh)]);
    }
    this.shape(ctx, x, y, top, bottom, line);
  }

  /** While he thinks, two small lights circle him, passing behind and in front. */
  drawOrbit(ctx, R, t, a, c, behind) {
    const rx = R * 1.26, ry = R * 0.55, tail = 16, gap = 0.06;
    ctx.save();
    ctx.rotate(-0.3);
    for (const [turn, tone] of [[0, a], [Math.PI, c]]) {
      const head = t * 3.4 + turn, at = (p) => [Math.cos(p) * rx, Math.sin(p) * ry];
      for (let i = tail; i > 0; i--) {
        const p = head - i * gap;
        if (Math.sin(p) < 0 !== behind) continue;
        const k = (1 - i / (tail + 1)) ** 2;
        ctx.strokeStyle = css(mix(tone, WHITE, 0.2), k * 0.5 * this.orbit);
        ctx.lineWidth = R * 0.07 * k;
        ctx.beginPath();
        ctx.moveTo(...at(p));
        ctx.lineTo(...at(p + gap * 1.1));
        ctx.stroke();
      }
      if (Math.sin(head) < 0 !== behind) continue;
      const [x, y] = at(head), near = 0.8 + 0.2 * Math.sin(head);
      this.spot(ctx, x, y, R * 0.34 * near, tone, 0.75 * this.orbit);
      ctx.fillStyle = css(mix(tone, WHITE, 0.75), this.orbit);
      ctx.beginPath();
      ctx.arc(x, y, R * 0.075 * near, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}
