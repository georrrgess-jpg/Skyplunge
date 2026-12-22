// Bob himself. One set of numbers describes a face; every mood is a different
// set, and springs carry him between them so he never snaps.
import { themeFor } from './themes.js';

const MOODS = {
  // eye width/height/height on face/gap, arc = smiling eyes, mouth width/curve/open/height, brow = eyebrow strength and tilt
  asleep:   { ew: 0.15, eh: 0.024, ey: 0.0, gap: 0.2, arc: 0, mw: 0.13, mc: 0.045, mo: 0, my: 0.2, brow: 0, tilt: 0, warm: 0, sway: 0.3, glow: 0.35 },
  ready:    { ew: 0.108, eh: 0.215, ey: -0.05, gap: 0.185, arc: 0, mw: 0.27, mc: 0.12, mo: 0, my: 0.15, brow: 0, tilt: 0, warm: 0, sway: 1, glow: 0.6 },
  hearing:  { ew: 0.125, eh: 0.25, ey: -0.07, gap: 0.19, arc: 0, mw: 0.2, mc: 0.1, mo: 0.05, my: 0.18, brow: 0.7, tilt: -0.1, warm: 0, sway: 0.6, glow: 1 },
  thinking: { ew: 0.105, eh: 0.19, ey: -0.08, gap: 0.18, arc: 0, mw: 0.13, mc: 0.03, mo: 0, my: 0.19, brow: 1, tilt: 0.25, warm: 0.1, sway: 1.6, glow: 0.8 },
  acting:   { ew: 0.108, eh: 0.18, ey: -0.05, gap: 0.185, arc: 0, mw: 0.29, mc: 0.13, mo: 0.03, my: 0.14, brow: 0.8, tilt: -0.22, warm: 0, sway: 0.8, glow: 0.9 },
  happy:    { ew: 0.13, eh: 0.05, ey: -0.05, gap: 0.195, arc: 1, mw: 0.32, mc: 0.12, mo: 0.15, my: 0.09, brow: 0, tilt: 0, warm: 0, sway: 1.3, glow: 1 },
  wave:     { ew: 0.12, eh: 0.23, ey: -0.06, gap: 0.19, arc: 0, mw: 0.32, mc: 0.12, mo: 0.13, my: 0.1, brow: 0.6, tilt: -0.15, warm: 0, sway: 2, glow: 1 },
  asking:   { ew: 0.115, eh: 0.23, ey: -0.08, gap: 0.185, arc: 0, mw: 0.1, mc: 0.02, mo: 0.09, my: 0.18, brow: 1, tilt: 0.3, warm: 0.45, sway: 0.8, glow: 0.9 },
  sorry:    { ew: 0.105, eh: 0.16, ey: -0.02, gap: 0.185, arc: 0, mw: 0.19, mc: -0.09, mo: 0, my: 0.23, brow: 1, tilt: 0.5, warm: 0.6, sway: 0.4, glow: 0.5 },
};

const STATE_MOOD = {
  off: 'asleep', ready: 'ready', hearing: 'hearing', thinking: 'thinking', acting: 'acting',
  yielding: 'ready', watching: 'hearing', asking: 'asking', error: 'sorry', done: 'happy', wave: 'wave', happy: 'happy',
};

const TAU = Math.PI * 2;
const INK = '#2B1030';
const WHITE = [255, 255, 255];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export class Bob {
  constructor(canvas, { accent = '#FFB020', size = 40, still = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.accent = accent;
    this.level = 0;
    this.smoothLevel = 0;
    this.look = { x: 0, y: 0 };
    this.eye = { x: 0, y: 0 };
    this.now = { ...MOODS.ready };
    this.vel = Object.fromEntries(Object.keys(this.now).map((k) => [k, 0]));
    this.bounce = this.bounceV = 0;
    this.blink = 0;
    this.nextBlink = 1.4;
    this.hand = 0;
    this.sparks = [];
    this.mood = 'ready';
    this.resize(size);
    this.still = still;
    if (!still) this.start();
  }

  set accent(hex) {
    const t = themeFor(hex);
    this.tones = [t.a, t.b, t.c].map(hexToRgb);
  }

  resize(size) {
    const dpr = Math.max(2, window.devicePixelRatio || 1);
    this.size = size;
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
    this.canvas.style.width = this.canvas.style.height = `${size}px`;
  }

  setState(state) {
    const mood = STATE_MOOD[state] || 'ready';
    if (mood === this.mood) return;
    this.mood = mood;
    this.bounceV += mood === 'happy' || mood === 'wave' ? 6 : mood === 'asleep' ? 0 : 2.6;
    if (mood === 'happy' || mood === 'wave') this.burst();
    if (mood !== 'asleep') this.nextBlink = Math.min(this.nextBlink, 0.25);
  }

  burst(n = 12) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + Math.random() * 0.4;
      const v = 0.55 + Math.random() * 0.5;
      this.sparks.push({ x: Math.cos(a) * 0.86, y: Math.sin(a) * 0.86, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.3, life: 1, r: 0.05 + Math.random() * 0.055, tone: i % 3, star: i % 2 === 0, spin: Math.random() * 3 });
    }
  }

  /** Direction to look in, each axis from -1 to 1. */
  lookAt(x, y) {
    this.look = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }

  start() {
    let last = performance.now(), n = 0;
    const frame = (t) => {
      this.raf = requestAnimationFrame(frame);
      // Asleep, he needs a few frames a second; waiting, half of them will do.
      const every = this.mood === 'asleep' ? 6 : this.mood === 'ready' && this.smoothLevel < 0.03 && !this.sparks.length && !this.speaking ? 2 : 1;
      if (++n % every) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      this.step(dt, t / 1000);
      this.draw(t / 1000);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  step(dt, t) {
    const target = MOODS[this.mood];
    for (const k of Object.keys(target)) {
      const a = (target[k] - this.now[k]) * 210 - this.vel[k] * 21;
      this.vel[k] += a * dt;
      this.now[k] += this.vel[k] * dt;
    }
    this.bounceV += (-this.bounce * 260 - this.bounceV * 13) * dt;
    this.bounce += this.bounceV * dt;
    this.smoothLevel += (this.level - this.smoothLevel) * Math.min(1, dt * (this.level > this.smoothLevel ? 26 : 9));
    this.hand += ((this.mood === 'wave' ? 1 : 0) - this.hand) * Math.min(1, dt * 11);

    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 1.1 * dt;
      s.vx *= 1 - 1.6 * dt;
      s.life -= dt * 1.25;
    }
    if (this.sparks.length) this.sparks = this.sparks.filter((s) => s.life > 0);

    let { x, y } = this.look;
    if (this.mood === 'thinking') {
      x = Math.sin(t * 2.1) * 0.75;
      y = -0.55 + Math.cos(t * 1.3) * 0.2;
    }
    const ease = Math.min(1, dt * 12);
    this.eye.x += (x - this.eye.x) * ease;
    this.eye.y += (y - this.eye.y) * ease;

    this.nextBlink -= dt;
    if (this.nextBlink <= 0) {
      this.blink = 1;
      this.nextBlink = Math.random() < 0.18 ? 0.22 : 2.2 + Math.random() * 3.4;
    }
    this.blink = Math.max(0, this.blink - dt * 7.5);
  }

  draw(t) {
    const { ctx, now: f } = this;
    const S = this.canvas.width, R = S * 0.35, lvl = this.smoothLevel;
    const [a, b, c] = this.tones;
    const red = [255, 74, 92];
    const A = mix(a, red, Math.max(0, f.warm) * 0.45), B = mix(b, red, Math.max(0, f.warm) * 0.5), C = c;

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);

    // The light he gives off
    const aura = ctx.createRadialGradient(0, 0, R * 0.8, 0, 0, S / 2);
    aura.addColorStop(0, css(B, 0.55 * f.glow));
    aura.addColorStop(0.45, css(C, 0.2 * f.glow));
    aura.addColorStop(1, css(C, 0));
    ctx.fillStyle = this.still ? 'transparent' : aura;
    ctx.fillRect(-S / 2, -S / 2, S, S);

    // Rings for your voice, and for his
    const loud = Math.max(lvl, this.speaking ? 0.25 + Math.abs(Math.sin(t * 9)) * 0.2 : 0);
    if (loud > 0.02) {
      for (const [i, tone] of [C, B].entries()) {
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(S * 0.485, R * (1.1 + loud * (0.32 - i * 0.16))), 0, TAU);
        ctx.fillStyle = css(tone, 0.3 * Math.min(1, loud * 3));
        ctx.fill();
      }
    }

    if (this.mood === 'thinking') {
      for (let i = 0; i < 3; i++) {
        const p = t * 3.1 + (i * TAU) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(p) * R * 1.27, Math.sin(p) * R * 1.27, R * (0.075 + 0.02 * Math.sin(t * 6 + i)), 0, TAU);
        ctx.fillStyle = css(mix([A, B, C][i], WHITE, 0.25));
        ctx.fill();
      }
    }

    // Breathing, bounce and voice all squash the same body.
    const sq = Math.sin(t * 1.7) * 0.012 + this.bounce * 0.55 + lvl * 0.05;
    ctx.save();
    ctx.translate(Math.sin(t * 0.9) * S * 0.006 * f.sway, Math.sin(t * 1.7) * S * 0.008 - this.bounce * S * 0.09);
    ctx.rotate(Math.sin(t * 1.1) * 0.035 * f.sway + this.eye.x * 0.05);
    ctx.scale(1 - sq * 0.6, 1 + sq);

    if (this.hand > 0.02) this.drawHand(ctx, R, t, A, B);

    // Body: three colours running round him, lit from the top left
    const spin = Math.sin(t * 0.5) * 0.35;
    const g = ctx.createLinearGradient(-R * Math.cos(0.9 + spin), -R * Math.sin(0.9 + spin), R * Math.cos(0.9 + spin), R * Math.sin(0.9 + spin));
    g.addColorStop(0, css(mix(A, WHITE, 0.12)));
    g.addColorStop(0.42, css(A));
    g.addColorStop(0.75, css(B));
    g.addColorStop(1, css(C));
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const glow = (x, y, r, tone, alpha) => {
      const q = ctx.createRadialGradient(x, y, 0, x, y, r);
      q.addColorStop(0, css(tone, alpha));
      q.addColorStop(1, css(tone, 0));
      ctx.fillStyle = q;
      ctx.fillRect(-R, -R, R * 2, R * 2);
    };
    glow(-R * 0.4, -R * 0.5, R * 1.0, mix(A, WHITE, 0.75), 0.75);
    glow(R * 0.25, R * 1.1, R * 0.8, mix(C, WHITE, 0.65), 0.6);
    // Glass edge
    const rim = ctx.createLinearGradient(-R * 0.75, -R * 0.75, R * 0.35, R * 0.35);
    rim.addColorStop(0, 'rgba(255,255,255,0.6)');
    rim.addColorStop(0.75, 'rgba(255,255,255,0)');
    ctx.strokeStyle = rim;
    ctx.lineWidth = R * 0.07;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.965, 0, TAU);
    ctx.stroke();
    ctx.restore();
    // Shine
    ctx.fillStyle = 'rgba(255,255,255,.78)';
    ctx.beginPath();
    ctx.ellipse(-R * 0.47, -R * 0.65, R * 0.2, R * 0.095, -0.62, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-R * 0.72, -R * 0.4, R * 0.045, 0, TAU);
    ctx.fill();

    this.drawFace(ctx, R * 2, t, f);
    ctx.restore();

    this.drawExtras(ctx, R, t, [A, B, C]);
    ctx.restore();
  }

  drawHand(ctx, R, t, A, B) {
    const k = this.hand;
    ctx.save();
    ctx.translate(R * (0.8 + 0.22 * k), -R * 0.12 * k);
    ctx.rotate(0.5 + Math.sin(t * 13) * 0.42 * k);
    ctx.scale(k, k);
    ctx.fillStyle = css(mix(B, A, 0.4));
    ctx.beginPath();
    ctx.roundRect(-R * 0.15, -R * 0.62, R * 0.3, R * 0.7, R * 0.15);
    ctx.fill();
    ctx.fillStyle = css(mix(A, WHITE, 0.2));
    ctx.beginPath();
    ctx.arc(0, -R * 0.56, R * 0.22, 0, TAU);
    ctx.arc(-R * 0.2, -R * 0.44, R * 0.09, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawFace(ctx, D, t, f) {
    ctx.translate(this.eye.x * D * 0.075, this.eye.y * D * 0.055);
    ctx.fillStyle = 'rgba(255,48,110,.36)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * D * (f.gap + 0.105), D * 0.115, D * 0.068, D * 0.044, 0, 0, TAU);
      ctx.fill();
    }

    const shut = this.mood === 'asleep' ? 0 : Math.sin(Math.min(1, this.blink) * Math.PI);
    ctx.fillStyle = ctx.strokeStyle = INK;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const ex = s * D * f.gap, ey = D * f.ey;
      if (f.arc > 0.5) {
        ctx.lineWidth = D * 0.056;
        ctx.beginPath();
        ctx.moveTo(ex - D * 0.075, ey + D * 0.035);
        ctx.quadraticCurveTo(ex, ey - D * 0.1, ex + D * 0.075, ey + D * 0.035);
        ctx.stroke();
      } else {
        const w = D * Math.max(0.02, f.ew), h = D * Math.max(0.024, f.eh * (1 - shut * 0.9));
        ctx.beginPath();
        ctx.roundRect(ex - w / 2, ey - h / 2, w, h, Math.min(w, h) / 2);
        ctx.fill();
        if (h > D * 0.1) {
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(ex + w * 0.1, ey - h * 0.24, w * 0.24, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.6)';
          ctx.beginPath();
          ctx.arc(ex - w * 0.14, ey + h * 0.24, w * 0.12, 0, TAU);
          ctx.fill();
          ctx.fillStyle = INK;
        }
      }
      if (f.brow > 0.05) {
        ctx.globalAlpha = Math.min(1, f.brow);
        ctx.lineWidth = D * 0.032;
        const by = ey - D * (f.eh / 2 + 0.065), lift = D * 0.045 * f.tilt;
        ctx.beginPath();
        ctx.moveTo(ex - D * 0.05, by + s * lift);
        ctx.quadraticCurveTo(ex, by - D * 0.022, ex + D * 0.05, by - s * lift);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    const mw = D * f.mw, my = D * f.my, curve = D * f.mc;
    const open = D * Math.max(0, f.mo + (this.speaking ? 0.05 + Math.abs(Math.sin(t * 13)) * 0.09 : 0));
    ctx.lineWidth = D * 0.05;
    ctx.beginPath();
    if (f.mc < 0.045 && open > D * 0.03) {
      ctx.ellipse(0, my + open * 0.35, mw * 0.5, open * 0.75, 0, 0, TAU); // a small round "oh?"
      ctx.fill();
      return;
    }
    ctx.moveTo(-mw / 2, my);
    ctx.bezierCurveTo(-mw * 0.32, my + curve * 1.34, mw * 0.32, my + curve * 1.34, mw / 2, my);
    if (open > D * 0.02) {
      // An open grin: the top edge is nearly straight and there is a tongue in it
      const mouth = new Path2D();
      mouth.moveTo(-mw / 2, my);
      mouth.quadraticCurveTo(0, my + curve * 0.35, mw / 2, my);
      mouth.bezierCurveTo(mw * 0.46, my + curve * 0.9 + open * 1.25, -mw * 0.46, my + curve * 0.9 + open * 1.25, -mw / 2, my);
      ctx.fill(mouth);
      ctx.save();
      ctx.clip(mouth);
      ctx.fillStyle = '#FF6B8B';
      ctx.beginPath();
      ctx.ellipse(0, my + curve * 0.75 + open * 1.1, mw * 0.3, open * 0.55 + D * 0.02, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = D * 0.034;
      ctx.stroke(mouth);
      return;
    }
    ctx.stroke();
  }

  drawExtras(ctx, R, t, tones) {
    for (const s of this.sparks) {
      ctx.save();
      ctx.translate(s.x * R, s.y * R);
      ctx.rotate(s.spin + t * 3);
      ctx.globalAlpha = Math.min(1, s.life * 1.6);
      ctx.fillStyle = css(mix(tones[s.tone], WHITE, 0.3));
      const r = s.r * R * (0.5 + s.life * 0.8);
      ctx.beginPath();
      if (s.star) {
        for (let i = 0; i < 8; i++) ctx.lineTo(Math.cos((i * TAU) / 8) * r * (i % 2 ? 0.6 : 2), Math.sin((i * TAU) / 8) * r * (i % 2 ? 0.6 : 2));
      } else ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    if (this.mood === 'asleep') {
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 2; i++) {
        const p = (t * 0.35 + i * 0.5) % 1;
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
        ctx.font = `900 ${R * (0.3 + p * 0.22)}px Nunito, sans-serif`;
        ctx.fillText('z', R * (0.72 + p * 0.38 + Math.sin(p * 6) * 0.05), -R * (0.62 + p * 0.5));
      }
      ctx.globalAlpha = 1;
    }
  }
}
