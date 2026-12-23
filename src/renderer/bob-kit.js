// What Bob's things are made of. All of them are small charms of pale light with a dark edge of glass, so that they
// stand out on him as well as on a white screen, and all of them wear his three colours.
// Everything is measured in his radius: he is the circle of 1 round 0,0, and there is room up to about 1.35.

export const TAU = Math.PI * 2;
export const WHITE = [255, 255, 255];
export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** 0 before `from`, 1 after `to`, and gently from one to the other */
export const glide = (v, from, to) => {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
/** How far it is through a round of so many seconds, 0 to 1 */
export const round = (t, seconds, start = 0) => ((((t + start) / seconds) % 1) + 1) % 1;
/** Up and down again within one round */
export const hump = (k) => Math.sin(clamp(k, 0, 1) * Math.PI);

export class Kit {
  /**
   * @param tones his three colours
   * @param of { t the time, s for how long this has been on show, k how much of it is there, value what it is about,
   *             look where his eyes are }
   */
  constructor(ctx, R, tones, { t = 0, s = 0, k = 1, value = {}, look = { x: 0, y: 0 } } = {}) {
    const [a, b, c] = tones, heart = mix(b, c, 0.5);
    Object.assign(this, { ctx, R, t, s, k, value, look });
    this.rgb = { a, b, c };
    this.a = css(mix(a, WHITE, 0.12));
    this.b = css(mix(b, WHITE, 0.08));
    this.c = css(mix(c, WHITE, 0.12));
    this.pale = css(mix(a, WHITE, 0.88));
    this.soft = css(mix(heart, WHITE, 0.62)); // for what lies behind or in shade
    this.ink = css(heart.map((v) => Math.round(v * 0.17 + 9)));
    this.edge = Math.max(0.05, 1.5 / R); // never thinner than can be seen
    ctx.lineJoin = ctx.lineCap = 'round';
  }

  /** Draws it moved, turned and sized */
  at(x, y, turn, size, paint) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    if (size !== 1) typeof size === 'number' ? ctx.scale(size, size) : ctx.scale(...size);
    paint();
    ctx.restore();
  }

  /** It comes up out of a point and goes back into it. */
  pop(x, y, paint) {
    const { ctx, k } = this;
    ctx.save();
    ctx.globalAlpha *= clamp(k * 1.6, 0, 1);
    ctx.translate(x, y);
    ctx.scale(Math.max(0.01, k), Math.max(0.01, k));
    ctx.translate(-x, -y);
    paint();
    ctx.restore();
  }

  fade(alpha, paint) {
    if (alpha <= 0.01) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, alpha);
    paint();
    ctx.restore();
  }

  /** A solid piece with its dark edge. `trace` lays the path. */
  piece(trace, fill = this.pale, edge = this.edge) {
    const { ctx } = this;
    ctx.beginPath();
    trace(ctx);
    if (edge) {
      ctx.strokeStyle = this.ink;
      ctx.lineWidth = edge * 2;
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    ctx.fill();
  }

  box(x, y, w, h, r, fill, edge) {
    this.piece((p) => p.roundRect(x, y, w, h, r), fill, edge);
  }

  disc(x, y, r, fill, edge) {
    this.piece((p) => p.arc(x, y, r, 0, TAU), fill, edge);
  }

  shape(points, fill, edge) {
    this.piece((p) => {
      points.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q)));
      p.closePath();
    }, fill, edge);
  }

  /** A line of light. With `edge` it is dark along both sides, for where it leaves him. */
  line(trace, width, color = this.pale, edge = 0) {
    const { ctx } = this;
    ctx.beginPath();
    if (typeof trace === 'function') trace(ctx);
    else trace.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    for (const [w, style] of edge ? [[width + edge * 2, this.ink], [width, color]] : [[width, color]]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
  }

  /** Letters and signs. The font is big and the drawing small: there are no letters of half a pixel. */
  sign(text, x, y, size, color = this.pale, { edge = this.edge, turn = 0, wide = 0 } = {}) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    ctx.scale(size / 100, size / 100);
    ctx.font = '700 100px Onest, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (wide) {
      const w = ctx.measureText?.(text)?.width || 0;
      if (w > (wide / size) * 100) ctx.scale((wide / size) * 100 / w, (wide / size) * 100 / w);
    }
    if (edge) {
      ctx.lineWidth = (edge * 200) / size;
      ctx.strokeStyle = this.ink;
      ctx.strokeText(text, 0, 6);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 6);
    ctx.restore();
  }

  /** A soft round patch of light */
  glow(x, y, r, tone = this.rgb.a, alpha = 0.6) {
    const { ctx } = this, g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(mix(tone, WHITE, 0.3), alpha));
    g.addColorStop(0.4, css(tone, alpha * 0.4));
    g.addColorStop(1, css(tone, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  /** A small light with four points */
  twinkle(x, y, r, color = this.pale, edge = this.edge) {
    if (r <= 0.01) return;
    this.piece((p) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU - TAU / 4, tip = [x + Math.cos(a) * r, y + Math.sin(a) * r], b = a + TAU / 8;
        i ? p.lineTo(...tip) : p.moveTo(...tip);
        p.lineTo(x + Math.cos(b) * r * 0.32, y + Math.sin(b) * r * 0.32);
      }
      p.closePath();
    }, color, edge);
  }
}
