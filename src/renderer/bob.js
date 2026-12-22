// Bob himself. One set of numbers describes a face; every mood is a different
// set, and springs carry him between them so he never snaps.

const MOODS = {
  //          eyeW eyeH  eyeY  gap  arc  mouthW curve open mouthY  hue sway
  asleep:   { ew: 0.13, eh: 0.022, ey: -0.02, gap: 0.21, arc: 0, mw: 0.15, mc: 0.05, mo: 0, my: 0.23, mix: 0, sway: 0.3 },
  ready:    { ew: 0.082, eh: 0.17, ey: -0.07, gap: 0.19, arc: 0, mw: 0.27, mc: 0.11, mo: 0, my: 0.17, mix: 0, sway: 1 },
  hearing:  { ew: 0.094, eh: 0.2, ey: -0.09, gap: 0.195, arc: 0, mw: 0.19, mc: 0.1, mo: 0.05, my: 0.19, mix: 0.1, sway: 0.6 },
  thinking: { ew: 0.08, eh: 0.15, ey: -0.1, gap: 0.185, arc: 0, mw: 0.12, mc: 0.03, mo: 0, my: 0.2, mix: 0.35, sway: 1.6 },
  acting:   { ew: 0.085, eh: 0.145, ey: -0.06, gap: 0.19, arc: 0, mw: 0.27, mc: 0.12, mo: 0, my: 0.17, mix: 0.05, sway: 0.8 },
  happy:    { ew: 0.12, eh: 0.05, ey: -0.05, gap: 0.2, arc: 1, mw: 0.3, mc: 0.11, mo: 0.13, my: 0.12, mix: 0, sway: 1.2 },
  asking:   { ew: 0.088, eh: 0.18, ey: -0.1, gap: 0.19, arc: 0, mw: 0.1, mc: 0.02, mo: 0.09, my: 0.2, mix: 0.6, sway: 0.8 },
  sorry:    { ew: 0.08, eh: 0.12, ey: -0.03, gap: 0.19, arc: 0, mw: 0.19, mc: -0.09, mo: 0, my: 0.24, mix: 0.8, sway: 0.4 },
};

const STATE_MOOD = {
  off: 'asleep', ready: 'ready', hearing: 'hearing', thinking: 'thinking', acting: 'acting',
  yielding: 'ready', watching: 'hearing', asking: 'asking', error: 'sorry', done: 'happy',
};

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
    this.size = size;
    this.accent = accent;
    this.level = 0;
    this.smoothLevel = 0;
    this.look = { x: 0, y: 0 };
    this.eye = { x: 0, y: 0 };
    this.now = { ...MOODS.ready };
    this.vel = Object.fromEntries(Object.keys(this.now).map((k) => [k, 0]));
    this.bounce = 0;
    this.bounceV = 0;
    this.blink = 0;
    this.nextBlink = 1.4;
    this.mood = 'ready';
    this.resize(size);
    if (!still) this.start();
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
    this.bounceV += mood === 'happy' ? 5.5 : mood === 'asleep' ? 0 : 2.4;
    if (mood !== 'asleep') this.nextBlink = Math.min(this.nextBlink, 0.25);
  }

  /** Direction to look in, each axis from -1 to 1. */
  lookAt(x, y) {
    this.look = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
  }

  start() {
    let last = performance.now();
    let skip = 0;
    const frame = (t) => {
      this.raf = requestAnimationFrame(frame);
      // Asleep, he only needs a few frames a second.
      if (this.mood === 'asleep' && ++skip % 6) return;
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
    const S = this.canvas.width;
    const base = hexToRgb(this.accent);
    const coral = [255, 106, 78];
    const body = mix(base, coral, Math.max(0, f.mix) * 0.55);
    const lvl = this.smoothLevel;

    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);

    const R = S * 0.36;
    // Voice halo
    if (lvl > 0.02) {
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, R * (1.04 + lvl * (0.16 + i * 0.16)), 0, Math.PI * 2);
        ctx.fillStyle = css(body, (0.26 - i * 0.12) * Math.min(1, lvl * 3));
        ctx.fill();
      }
    }

    // Breathing, bounce and voice all squash the same body.
    const breathe = Math.sin(t * 1.7) * 0.012;
    const sq = breathe + this.bounce * 0.55 + lvl * 0.05;
    ctx.translate(Math.sin(t * 0.9) * S * 0.006 * f.sway, Math.sin(t * 1.7) * S * 0.008 - this.bounce * S * 0.09);
    ctx.rotate(Math.sin(t * 1.1) * 0.035 * f.sway + this.eye.x * 0.05);
    ctx.scale(1 - sq * 0.6, 1 + sq);

    // Body
    const g = ctx.createRadialGradient(-R * 0.34, -R * 0.46, R * 0.08, 0, 0, R * 1.05);
    g.addColorStop(0, css(mix(body, [255, 255, 255], 0.62)));
    g.addColorStop(0.32, css(mix(body, [255, 240, 190], 0.2)));
    g.addColorStop(0.74, css(body));
    g.addColorStop(1, css(mix(body, [214, 62, 34], 0.42)));
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    // Light bouncing back up from below, and a soft highlight on top
    ctx.save();
    ctx.clip();
    const under = ctx.createRadialGradient(R * 0.2, R * 1.1, R * 0.1, R * 0.1, R * 0.9, R * 0.9);
    under.addColorStop(0, 'rgba(255,236,196,.55)');
    under.addColorStop(1, 'rgba(255,236,196,0)');
    ctx.fillStyle = under;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.beginPath();
    ctx.ellipse(-R * 0.36, -R * 0.62, R * 0.34, R * 0.17, -0.55, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.filter = `blur(${S * 0.012}px)`;
    ctx.fill();
    ctx.filter = 'none';
    ctx.restore();

    // Face
    const D = R * 2;
    const ink = '#3A1A0C';
    const lx = this.eye.x * D * 0.075, ly = this.eye.y * D * 0.055;
    ctx.translate(lx, ly);

    ctx.fillStyle = css([255, 92, 72], 0.26);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * D * (f.gap + 0.095), D * 0.105, D * 0.062, D * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const shut = this.mood === 'asleep' ? 0 : Math.sin(Math.min(1, this.blink) * Math.PI);
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ex = s * D * f.gap, ey = D * f.ey;
      if (f.arc > 0.5) {
        ctx.lineWidth = D * 0.052;
        ctx.beginPath();
        ctx.moveTo(ex - D * 0.068, ey + D * 0.035);
        ctx.quadraticCurveTo(ex, ey - D * 0.085, ex + D * 0.068, ey + D * 0.035);
        ctx.stroke();
      } else {
        const w = D * Math.max(0.02, f.ew), h = D * Math.max(0.022, f.eh * (1 - shut * 0.9));
        ctx.beginPath();
        ctx.roundRect(ex - w / 2, ey - h / 2, w, h, Math.min(w, h) / 2);
        ctx.fill();
        if (h > D * 0.09) {
          ctx.fillStyle = 'rgba(255,255,255,.9)';
          ctx.beginPath();
          ctx.arc(ex + w * 0.12, ey - h * 0.24, w * 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ink;
        }
      }
    }

    const mw = D * f.mw, my = D * f.my, curve = D * f.mc;
    const open = D * Math.max(0, f.mo + (this.speaking ? 0.05 + Math.abs(Math.sin(t * 13)) * 0.08 : 0));
    ctx.lineWidth = D * 0.05;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (f.mc < 0.045 && open > D * 0.03) {
      // A small round "oh?"
      ctx.ellipse(0, my + open * 0.35, mw * 0.5, open * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      return ctx.restore();
    }
    ctx.moveTo(-mw / 2, my);
    ctx.bezierCurveTo(-mw * 0.32, my + curve * 1.34, mw * 0.32, my + curve * 1.34, mw / 2, my);
    if (open > D * 0.02) {
      ctx.bezierCurveTo(mw * 0.4, my + curve * 1.34 + open * 1.5, -mw * 0.4, my + curve * 1.34 + open * 1.5, -mw / 2, my);
      ctx.fill();
    }
    ctx.stroke();
    ctx.restore();
  }
}
