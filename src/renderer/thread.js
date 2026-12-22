// The thread: one line of light along the bottom edge of the bar, fed by Bob.
// It swells with your voice, runs while he thinks, fills up as a plan is done,
// and lies still, undrawn, for the rest of the day.
import { themeFor } from './themes.js';

const TAU = Math.PI * 2;
const HEIGHT = 30, BASE = HEIGHT - 1.5; // the line itself, in the lowest pixels
const MOVING = new Set(['thinking', 'acting', 'drawing', 'asking']);

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pale = (c, t) => c.map((v) => Math.round(v + (255 - v) * t));
const css = (c, a) => `rgba(${c.join()},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export class Thread {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.accent = '#FFB020';
    this.width = this.to = 200;
    this.level = this.voice = this.swell = 0;
    this.mode = 'ready';
    this.show = {}; // how much of each look is on, from 0 to 1, so that one melts into the next
    this.plan = null;
    this.fill = 0;
    this.time = 0;
  }

  set accent(hex) {
    const t = themeFor(hex);
    this.tones = [t.a, t.b, t.c].map(rgb);
    this.wake?.();
  }

  /** @param mode ready, hearing, thinking, acting, drawing, asking, error or none */
  set(mode, { width, plan } = {}) {
    if (mode === this.mode && width === this.to && plan === this.plan && plan?.at === this.at) return;
    this.mode = mode;
    if (width) this.to = width;
    if (plan && !this.plan) this.fill = Math.max(0, plan.at - 1);
    this.plan = plan || null;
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
    const dt = Math.min(0.05, Math.max(0.001, (t - this.last) / 1000));
    this.last = t;
    this.time += dt;
    const ease = (from, to, rate) => from + (to - from) * Math.min(1, dt * rate);
    let busy = false;
    const calm = this.calm.matches;
    for (const k of ['ready', 'hearing', 'thinking', 'acting', 'drawing', 'asking', 'error', 'plan']) {
      const want = k === 'plan' ? +!!this.plan : +(k === this.mode);
      const now = this.show[k] || 0;
      this.show[k] = Math.abs(want - now) < 0.01 || calm ? want : ease(now, want, 11);
      busy ||= this.show[k] !== want;
    }
    this.width = Math.abs(this.to - this.width) < 0.5 || calm ? this.to : ease(this.width, this.to, 15);
    this.swell = ease(this.swell, this.level, this.level > this.swell ? 24 : 7);
    if (this.swell < 0.008) this.swell = 0;
    const goal = this.plan ? this.plan.at - 0.5 : 0;
    this.fill = Math.abs(goal - this.fill) < 0.004 || calm ? goal : ease(this.fill, goal, 6);
    this.draw();
    busy ||= this.width !== this.to || this.swell > 0 || this.fill !== goal || (MOVING.has(this.mode) && !calm) || (this.mode === 'hearing' && !calm);
    this.raf = busy ? requestAnimationFrame((n) => this.frame(n)) : null;
  }

  draw() {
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
    const rest = (show.ready || 0) * 0.55 + (show.asking || 0) * (0.75 + 0.25 * Math.sin(t * 4.2));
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

    if (show.plan > 0.01) this.drawPlan(ctx, W, along);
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
    const sway = (show.drawing || 0) * 0.34, loud = Math.max(this.swell, (show.hearing || 0) * 0.07);
    if (loud > 0.008) this.drawVoice(ctx, W, Math.min(1, loud), t);
    if (sway > 0.01) this.drawScribble(ctx, W, show.drawing, t, along);
  }

  bloom(ctx, x, r, tone, alpha, W) {
    if (x < -r || x > W + r) return;
    const g = ctx.createRadialGradient(x, BASE, 0, x, BASE, r);
    g.addColorStop(0, css(tone, alpha));
    g.addColorStop(1, css(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, BASE - r, r * 2, r * 2);
  }

  /** One stretch for each stage, lit as far as he has come. */
  drawPlan(ctx, W, along) {
    const n = this.plan?.steps.length || this.lastCount || 1, gap = 5, on = this.show.plan;
    this.lastCount = n;
    const left = 6, size = (W - left - 14 - gap * (n - 1)) / n;
    const lit = along(on, 0.1);
    for (let i = 0; i < n; i++) {
      const x = left + i * (size + gap), part = Math.max(0, Math.min(1, this.fill - i));
      ctx.fillStyle = css([255, 255, 255], 0.17 * on);
      ctx.beginPath();
      ctx.roundRect(x, BASE - 1.5, size, 3, 1.5);
      ctx.fill();
      if (part < 0.01) continue;
      ctx.save();
      ctx.clip();
      ctx.fillStyle = lit;
      ctx.fillRect(x, BASE - 2, size * part, 4);
      if (part < 1 && !this.calm.matches) {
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

  /** Three thin waves that rise from the edge, strongest near Bob's side of the middle. */
  drawVoice(ctx, W, loud, t) {
    const tones = this.tones, tall = Math.min(HEIGHT - 5, 5 + loud * 27);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [i, [wave, speed, high, tone]] of [[0.0155, 5.2, 1, 0], [0.021, -4.1, 0.74, 2], [0.029, 6.6, 0.52, 1]].entries()) {
      const at = (x) => {
        const u = x / W, edge = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 1.5;
        const k = 0.5 + 0.5 * Math.sin(x * wave * 2.6 + t * speed + i * 2.1) * Math.cos(x * wave * 1.1 - t * speed * 0.6 + i);
        return BASE - edge * k * tall * high;
      };
      ctx.beginPath();
      ctx.moveTo(0, BASE);
      for (let x = 0; x <= W; x += 5) ctx.lineTo(x, at(x));
      ctx.lineTo(W, BASE);
      const g = ctx.createLinearGradient(0, BASE - tall * high, 0, BASE);
      g.addColorStop(0, css(tones[tone], 0.34));
      g.addColorStop(1, css(tones[tone], 0.03));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.4;
      const s = ctx.createLinearGradient(0, 0, W, 0);
      s.addColorStop(0, css(tones[tone], 0));
      s.addColorStop(0.3, css(pale(tones[tone], 0.25), 0.4 + loud * 0.5));
      s.addColorStop(0.75, css(pale(tones[tone], 0.25), 0.3 + loud * 0.4));
      s.addColorStop(1, css(tones[tone], 0));
      ctx.strokeStyle = s;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** While he draws, the line writes. */
  drawScribble(ctx, W, on, t, along) {
    ctx.beginPath();
    const span = W * 0.42, head = ((t * 0.34) % 1.45) * W;
    for (let x = Math.max(0, head - span); x <= Math.min(W, head); x += 2) {
      const loop = Math.sin(x * 0.19) * 4.2 * Math.sin(Math.PI * Math.min(1, (head - x) / span));
      ctx.lineTo(x + Math.cos(x * 0.19) * 3, BASE - 6 - loop);
    }
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = along(0.95 * on, 0.3);
    ctx.stroke();
    ctx.fillStyle = along(0.25 * on);
    ctx.fillRect(0, BASE - 0.75, W, 1.5);
    if (head < W) this.bloom(ctx, head, 10, this.tones[0], 0.6 * on, W);
  }
}
