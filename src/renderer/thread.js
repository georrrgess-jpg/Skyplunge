// The thread: one line of light along the bottom edge of the bar, fed by Bob.
// It swells with your voice, runs while he thinks, fills up as a plan is done,
// and lies still, undrawn, for the rest of the day.
import { themeFor, isLight } from './themes.js';
import { sameBeat, pulse, pulsing } from './bob.js';
import { calm } from './ease.js';

const TAU = Math.PI * 2;
const HEIGHT = 30, BASE = HEIGHT - 1.5; // the line itself, in the lowest pixels
const MOVING = new Set(['hearing', 'thinking', 'acting', 'drawing', 'asking']);
const QUICK = new Set(['thinking', 'hearing']); // the rest takes its time, and needs only every other frame

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
let day = false; // on light glass a pale line would not be seen, so there the colours stay as deep as they are
const pale = (c, t) => (day ? c : c.map((v) => Math.round(v + (255 - v) * t)));
const css = (c, a) => `rgba(${c.join()},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export class Thread {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.accent = '#FFB020';
    this.width = this.to = 200;
    this.level = this.voice = this.swell = 0;
    this.mode = 'ready';
    this.work = 'pulse';
    this.show = {}; // how much of each look is on, from 0 to 1, so that one melts into the next
    this.plan = null;
    this.fill = 0;
    this.time = this.since = 0;
  }

  set accent(hex) {
    const t = themeFor(hex);
    this.tones = [t.a, t.b, t.c].map(rgb);
    this.wake?.();
  }

  /** @param mode ready, hearing, thinking, acting, drawing, asking, error or none */
  set(mode, { width, plan } = {}) {
    if (mode === this.mode && width === this.to && plan === this.plan && plan?.at === this.at) return;
    if (mode !== this.mode) this.since = this.time;
    this.mode = mode;
    if (width) this.to = width;
    if (plan && !this.plan) this.fill = Math.max(0, plan.at - 1);
    this.plan = plan;
    this.at = plan?.at;
    this.wake();
  }

  /** How loud it is, 0 to 1: you, or Bob. */
  hear(level) {
    this.level = level;
    if (level > 0.02) this.wake();
  }

  wake() {
    if (this.raf || !this.ctx) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  frame(t) {
    if (this.steady && !QUICK.has(this.mode) && sameBeat(t, this.last)) return void (this.raf = requestAnimationFrame((n) => this.frame(n)));
    const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000));
    this.last = t;
    this.time += dt;
    const ease = (from, to, rate) => from + (to - from) * Math.min(1, dt * rate);
    let busy = false;
    const still = calm() || (this.work === 'steady' && ['thinking', 'acting', 'drawing'].includes(this.mode));
    for (const k of ['ready', 'hearing', 'thinking', 'acting', 'drawing', 'asking', 'error', 'plan']) {
      const want = k === 'plan' ? +!!this.plan : +(k === this.mode);
      const now = this.show[k] || 0;
      this.show[k] = Math.abs(want - now) < 0.01 || still ? want : ease(now, want, 11);
      busy ||= this.show[k] !== want;
    }
    this.width = Math.abs(this.to - this.width) < 0.5 || still ? this.to : ease(this.width, this.to, 15);
    this.swell = still ? 0 : ease(this.swell, this.level, this.level > this.swell ? 24 : 7);
    if (this.swell < 0.008) this.swell = 0;
    const goal = this.plan ? this.plan.at - 0.5 : 0;
    this.fill = Math.abs(goal - this.fill) < 0.004 || still ? goal : ease(this.fill, goal, 6);
    this.draw();
    busy ||= this.width !== this.to || this.fill !== goal;
    this.steady = !busy; // nothing but the slow light is moving, or Bob's own voice
    busy ||= this.swell > 0 || (MOVING.has(this.mode) && !still && (this.mode !== 'asking' || pulsing(this.time - this.since)));
    this.raf = busy ? requestAnimationFrame((n) => this.frame(n)) : null;
  }

  draw() {
    day = isLight();
    const { canvas, ctx, show, time: t } = this, dpr = window.devicePixelRatio || 1;
    const W = Math.round(this.width), w = Math.round(W * dpr), h = Math.round(HEIGHT * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w / dpr}px`;
      canvas.style.height = `${h / dpr}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, HEIGHT);
    const [a, b, c] = this.tones;
    const along = (alpha, light = 0) => {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, css(pale(a, light), 0));
      g.addColorStop(0.07, css(pale(a, light), alpha));
      g.addColorStop(0.5, css(pale(b, light), alpha));
      g.addColorStop(0.86, css(pale(c, light), alpha));
      g.addColorStop(1, css(pale(c, light), 0));
      return g;
    };
    const line = (style, thick = 1.5, from = 0, to = W) => {
      if (to - from < 0.5) return;
      ctx.fillStyle = style;
      ctx.fillRect(from, BASE - thick / 2, to - from, thick);
    };

    // At rest: a little of Bob's light spills along the edge.
    const rest = (show.ready || 0) * 0.55 + (show.asking || 0) * (0.85 + 0.15 * pulse(t - this.since));
    if (rest > 0.01) {
      const g = ctx.createLinearGradient(0, 0, W, 0);
      const far = 0.45 + 0.5 * (show.asking || 0);
      g.addColorStop(0, css(a, 0));
      g.addColorStop(0.05, css(a, 0.8 * rest));
      g.addColorStop(far, css(b, 0.16 * rest + 0.6 * (show.asking || 0) * rest));
      g.addColorStop(1, css(c, 0));
      line(g);
    }
    if (show.error > 0.01) line(css([255, 115, 132], 0.75 * show.error), 1.5, W * 0.03, W * 0.95);

    const flow = 1 - (show.plan || 0);
    if ((show.thinking || 0) + (show.acting || 0) * flow > 0.01) {
      // Light on its way: quick little packets while he thinks, one long steady stream while he works
      line(along(0.2 * Math.max(show.thinking || 0, (show.acting || 0) * flow)));
      const run = (speed, length, count, alpha) => {
        for (let i = 0; i < count; i++) {
          const x = (((t * speed + i / count) % 1) * (1 + length) - length) * W, len = length * W;
          const g = ctx.createLinearGradient(x, 0, x + len, 0);
          g.addColorStop(0, css(b, 0));
          g.addColorStop(0.8, css(pale(a, 0.45), alpha));
          g.addColorStop(1, css(pale(a, 0.45), 0));
          line(g, 2, Math.max(0, x), Math.min(W, x + len));
          this.bloom(ctx, x + len * 0.8, 13, a, alpha * 0.55, W);
        }
      };
      if (show.thinking > 0.01) run(0.62, 0.3, 2, show.thinking * (1 - 0.7 * (show.plan || 0)));
      if (show.acting * flow > 0.01) run(0.42, 0.6, 1, show.acting * flow);
    }
    const loud = Math.max(this.swell, (show.hearing || 0) * 0.08);
    if (loud > 0.008) this.drawVoice(ctx, W, Math.min(1, loud), t);
    if (show.drawing * flow > 0.01) this.drawScribble(ctx, W, show.drawing * flow, t, along); // a plan needs the room for its words
    // Whatever runs along the edge comes out of Bob and dies away before the far end.
    const ends = ctx.createLinearGradient(0, 0, W, 0);
    for (const [at, alpha] of [[0, 0], [0.05, 1], [0.84, 1], [1, 0]]) ends.addColorStop(at, css([0, 0, 0], alpha));
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = ends;
    ctx.fillRect(0, 0, W, HEIGHT);
    ctx.globalCompositeOperation = 'source-over';
    if (show.plan > 0.01) this.drawPlan(ctx, W, along);
  }

  bloom(ctx, x, r, tone, alpha, W, y = BASE) {
    if (x < -r || x > W + r) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(tone, alpha));
    g.addColorStop(1, css(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** One stretch for each stage, lit as far as he has come. */
  drawPlan(ctx, W, along) {
    const n = this.plan?.steps.length || this.lastCount || 1, on = this.show.plan;
    this.lastCount = n;
    if (this.work !== 'classic' && this.plan) {
      // A whole colored segment represents the current step. Do not invent
      // a percentage. Bound both draw cost and gap size on very long plans.
      const count = Math.min(n, Math.max(1, Math.floor((W - 24) / 9)));
      const at = Math.min(count - 1, Math.max(0, Math.floor((this.plan.at - 1) * count / n)));
      const pitch = Math.max(5, (W - 20) / count), size = pitch - Math.min(5, pitch / 3);
      for (let i = 0; i < count; i++) {
        const x = 8 + i * pitch, active = i === at;
        const out = i < at && count === n && this.plan.left?.includes(i + 1); // he had to leave it
        ctx.fillStyle = out ? css(day ? [185, 36, 56] : [255, 127, 138], on) : i < at ? css(day ? [15, 128, 98] : [91, 220, 174], on)
          : active ? css(this.tones[0], on) : css(day ? [20, 21, 26] : [255, 255, 255], 0.22 * on);
        ctx.beginPath();
        ctx.roundRect(x, HEIGHT - 5, size, 3.5, 1.75);
        ctx.fill();
        if (active && this.work === 'pulse' && !calm()) {
          const p = x + size * (0.5 - 0.5 * Math.cos(this.time * 4));
          this.bloom(ctx, p, 12, this.tones[0], 0.75 * on, W, HEIGHT - 4);
          this.bloom(ctx, p, 5, [255, 255, 255], on, W, HEIGHT - 4);
        }
      }
      return;
    }
    const gap = Math.max(0, Math.min(5, (W - 23) / (n * 2)));
    const left = 9, size = (W - left - 14 - gap * (n - 1)) / n;
    const lit = along(on, 0.1);
    for (let i = 0; i < n; i++) {
      const x = left + i * (size + gap), part = Math.max(0, Math.min(1, this.fill - i));
      ctx.fillStyle = css(day ? [20, 21, 26] : [255, 255, 255], (day ? 0.13 : 0.17) * on);
      ctx.beginPath();
      ctx.roundRect(x, BASE - 1.5, size, 3, 1.5);
      ctx.fill();
      if (part < 0.01) continue;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = lit;
      ctx.fillRect(x, BASE - 2, size * part, 4);
      if (part < 1 && !calm()) {
        // A glint runs up to the point he has reached, again and again.
        const p = x + ((this.time * 0.75) % 1) * size * part * 1.3 - size * 0.15;
        const g = ctx.createLinearGradient(p - 16, 0, p + 10, 0);
        g.addColorStop(0, css([255, 255, 255], 0));
        g.addColorStop(0.7, css([255, 255, 255], 0.85 * on));
        g.addColorStop(1, css([255, 255, 255], 0));
        ctx.fillStyle = g;
        ctx.fillRect(x, BASE - 2, size * part, 4);
      }
      ctx.restore();
      if (part < 1) this.bloom(ctx, x + size * part, 11, this.tones[1], 0.5 * on, W);
    }
  }

  /** Your voice: three sheets of light that rise from the edge and roll through one another. */
  drawVoice(ctx, W, loud, t) {
    const tall = 3 + Math.min(1, loud * 1.25) * 15;
    ctx.save();
    if (!day) ctx.globalCompositeOperation = 'lighter';
    for (const [wide, speed, high, tone, turn] of [[210, 3, 1, 1, 0], [165, -3.8, 0.9, 2, 2.2], [120, 5, 0.74, 0, 4.1]]) {
      const colour = this.tones[tone];
      ctx.beginPath();
      ctx.moveTo(-2, HEIGHT + 2); // its other sides lie outside the picture, so one shape does for the light and its crest
      for (let x = -2; x <= W + 7; x += 7) {
        const u = x / W, edge = Math.min(1, u * 5) * Math.min(1, (1 - u) * 3.2);
        // Two waves of unlike length never repeat, so it looks like water and not like a meter.
        const k = 0.5 + 0.36 * Math.sin((x / wide) * TAU + t * speed + turn) + 0.14 * Math.sin((x / wide) * 2.3 * TAU - t * speed * 1.6);
        ctx.lineTo(x, BASE - Math.max(0, edge) * k * tall * high);
      }
      ctx.lineTo(W + 7, HEIGHT + 2);
      const g = ctx.createLinearGradient(0, BASE - tall * high, 0, BASE);
      g.addColorStop(0, css(colour, 0.42));
      g.addColorStop(1, css(colour, 0.1));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = css(pale(colour, 0.35), 0.35 + loud * 0.5);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
    const g = ctx.createLinearGradient(0, 0, W, 0);
    this.tones.forEach((c, i) => g.addColorStop(0.1 + i * 0.38, css(pale(c, 0.5), 0.55 + loud * 0.45)));
    ctx.fillStyle = g;
    ctx.fillRect(0, BASE - 0.75, W, 1.5);
  }

  /** While he draws, the line writes. */
  drawScribble(ctx, W, on, t, along) {
    const span = W * 0.5, head = ((t * 0.36) % 1.6) * W;
    const at = (x) => [x - Math.sin(x * 0.3) * 6, BASE - 7 + Math.cos(x * 0.3) * 4.5 * Math.min(1, x / 40)];
    ctx.beginPath();
    for (let x = Math.max(0, head - span); x <= Math.min(W, head); x += 1.5) ctx.lineTo(...at(x));
    ctx.lineWidth = 1.6;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = along(0.95 * on, 0.3);
    ctx.stroke();
    ctx.fillStyle = along(0.25 * on);
    ctx.fillRect(0, BASE - 0.75, W, 1.5);
    if (head < W) this.bloom(ctx, at(head)[0], 10, this.tones[0], 0.6 * on, W, at(head)[1]);
  }
}
