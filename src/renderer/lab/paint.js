// The hand that draws the living pictures of Discover: solid things in soft light from the upper left, on a calm ground.
// A picture is drawn in the units of its own place; widths and words that are given in pixels stay the same however far
// one has gone in. Every picture is drawn anew for the size it has, see stage.js.

const HUES = {
  light: { coral: '#ee6139', gold: '#e3a008', pink: '#e5559c', violet: '#7a55e8', blue: '#2f7de8', teal: '#0aa594', green: '#3f9a3c', red: '#cf3348' },
  dark: { coral: '#ea6a42', gold: '#c98d08', pink: '#e2559c', violet: '#9b82f3', blue: '#3f8ef0', teal: '#12a796', green: '#4ca648', red: '#dc4f60' },
};
/** What things are made of, on the dark ground and on the light one. */
const STUFF = {
  dark: {
    paper: '#11131c', paper2: '#1b1f2d', ink: '#f3f1ea', dust: '#a7acbb', faint: '#3a4054', shade: '#05060b', steel: '#8b96a8', iron: '#5b6577', lead: '#3f4759', brass: '#d2a24c', copper: '#cf7f4d', glass: '#8fc6e8', water: '#3d93cf', deep: '#17406e',
    wood: '#a8744a', stone: '#8a8378', soil: '#6d4c39', rock: '#7a5f56', magma: '#ff7a3a', fire: '#ffb14a', leaf: '#58a552', leaf2: '#2f7040', skin: '#e3a987', flesh: '#c65a5e', blood: '#d8434f', vein: '#5a72c9', bone: '#e8dfca', night: '#0b1024', sky: '#1d3358', sky2: '#3a5b86', cloth: '#5a78c8', wall: '#2a3044',
  },
  light: {
    paper: '#faf8f4', paper2: '#ece8df', ink: '#1f2230', dust: '#5d6272', faint: '#cbc8c0', shade: '#46405a', steel: '#a9b4c4', iron: '#7d8899', lead: '#5c6678', brass: '#dcab52', copper: '#d98a58', glass: '#a9d7f0', water: '#5fb2e4', deep: '#2c6ca8',
    wood: '#c08a5b', stone: '#b5ac9e', soil: '#94694c', rock: '#a8877b', magma: '#ff7436', fire: '#ffab3d', leaf: '#6cb85f', leaf2: '#3f8a4c', skin: '#f0bd9c', flesh: '#dc7a7a', blood: '#d63f4b', vein: '#6a82d6', bone: '#f3ead6', night: '#1a2145', sky: '#cfe6f7', sky2: '#eef6fb', cloth: '#6f8fdc', wall: '#e3ddd1',
  },
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const memo = new Map();
const kept = (key, make) => {
  let v = memo.get(key);
  if (v === undefined) {
    if (memo.size > 6000) memo.clear();
    memo.set(key, (v = make()));
  }
  return v;
};
export const mix = (a, b, t) => kept(`${a}${b}${(t = Math.round(t * 100) / 100)}`, () => {
  const p = rgb(a), q = rgb(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * Math.max(0, Math.min(1, t))).toString(16).padStart(2, '0')).join('')}`;
});
/** Lighter towards warm light, darker towards a cool shade. @param t -1 to 1 */
export const tone = (c, t) => (t >= 0 ? mix(c, '#fff6e6', t) : mix(c, '#0d0a26', -t));
export const alpha = (c, a) => kept(`${c}/${(a = Math.round(Math.max(0, Math.min(1, a)) * 200) / 200)}`, () => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; });
const light = (c) => /^#[\da-f]{6}$/i.test(c) && [1, 3, 5].reduce((n, i) => n + parseInt(c.slice(i, i + 2), 16), 0) > 600;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The same dice each time, so that a stone lies where it lay. */
export const dice = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const TAU = Math.PI * 2;

const lengths = new WeakMap(), stamps = new Map();
/** Where one is after a share of a way. @param pts [[x, y], ...]  @returns [x, y, direction] */
export function along(pts, share) {
  let far = lengths.get(pts);
  if (!far) {
    far = [0];
    for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    lengths.set(pts, far);
  }
  const all = far.at(-1), want = clamp(share) * all;
  let i = 1;
  while (i < far.length - 1 && far[i] < want) i++;
  const a = pts[i - 1], b = pts[i], t = (want - far[i - 1]) / (far[i] - far[i - 1] || 1);
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[1] - a[1], b[0] - a[0])];
}
/** A smooth way through some points, as many small steps. */
export function through(pts, closed = false, n = 14) {
  const out = [], at = (i) => (closed ? pts[(i + pts.length) % pts.length] : pts[clamp(i, 0, pts.length - 1)]), last = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < last; i++) {
    const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n, u = t * t, w = u * t;
      out.push([0, 1].map((k) => 0.5 * (2 * a[k] + (b[k] - p[k]) * t + (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k]) * u + (3 * a[k] - p[k] - 3 * b[k] + q[k]) * w)));
    }
  }
  if (!closed) out.push(pts.at(-1));
  return out;
}

export class Kit {
  /** @param g the 2D context  @param look { dark, text: how large words are, font } */
  constructor(g, look) {
    this.g = g;
    this.look(look);
    this.px = 1; // pixels for one unit
    this.view = { x0: 0, y0: 0, x1: 1600, y1: 900 };
  }
  look({ dark = true, text = 1, font = 'Onest, "Segoe UI", sans-serif', strong = false } = {}) {
    Object.assign(this, { dark, size: text, font, strong, c: { ...STUFF[dark ? 'dark' : 'light'], ...HUES[dark ? 'dark' : 'light'] } });
  }
  hue(name) { return this.c[name] || (/^#[\da-f]{6}$/i.test(name || '') ? name : this.c.blue); }
  /** How much of a thing of this size is to be seen: nothing below `a` pixels, all of it above `b`. */
  see(size, a = 6, b = 14) { return smooth(a, b, size * this.px); }
  /** So many pixels, in the units of the place. */
  u(px) { return px / this.px; }

  // --- grounds ---
  /** All that can be seen, in one colour or from one to the next, from above to below. */
  ground(...cols) {
    const { g, view: v } = this;
    if (cols.length < 2) g.fillStyle = cols[0] || this.c.paper;
    else {
      const l = g.createLinearGradient(0, 0, 0, 900);
      cols.forEach((c, i) => l.addColorStop(i / (cols.length - 1), c));
      g.fillStyle = l;
    }
    g.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, v.y1 - v.y0 + 4);
  }
  /** The usual ground: paper with a breath of light in the middle. */
  room(col = this.c.paper, x = 800, y = 380, r = 1000) {
    const { g, view: v } = this, l = g.createRadialGradient(x, y, 0, x, y, r);
    l.addColorStop(0, tone(col, this.dark ? 0.075 : 0.5));
    l.addColorStop(1, tone(col, this.dark ? -0.25 : -0.05));
    g.fillStyle = l;
    g.fillRect(v.x0 - 2, v.y0 - 2, v.x1 - v.x0 + 4, v.y1 - v.y0 + 4);
  }
  glow(x, y, r, col, a = 0.5) {
    const { g } = this;
    if (!(r > 0) || a <= 0.004) return;
    const l = g.createRadialGradient(x, y, 0, x, y, r);
    l.addColorStop(0, alpha(col, a));
    l.addColorStop(0.4, alpha(col, a * 0.42));
    l.addColorStop(1, alpha(col, 0));
    g.fillStyle = l;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // --- ways to go round something ---
  way(pts, closed = false) {
    const { g } = this;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    if (closed) g.closePath();
    return this;
  }
  soft(pts, closed = true, n) { return this.way(through(pts, closed, n), closed); }
  rect(x, y, w, h, r = 0) { this.g.beginPath(); this.g.roundRect(x, y, w, h, r); return this; }
  disc(x, y, r, r2 = r, turn = 0) { this.g.beginPath(); this.g.ellipse(x, y, Math.max(0, r), Math.max(0, r2), turn, 0, TAU); return this; }
  arc(x, y, r, a, b) { this.g.beginPath(); this.g.arc(x, y, Math.max(0, r), a, b); return this; }
  fill(col) { this.g.fillStyle = col; this.g.fill(); return this; }
  /** @param w in units; a negative one is in pixels */
  line(col, w = -1.5, dash = null) {
    const { g } = this, s = w < 0 ? -w / this.px : w;
    g.strokeStyle = col;
    g.lineWidth = s;
    g.lineCap = g.lineJoin = 'round';
    if (dash) g.setLineDash(dash.map((d) => (w < 0 ? d / this.px : d)));
    g.stroke();
    if (dash) g.setLineDash([]);
    return this;
  }
  /** Fills what has been gone round as a solid: light from the upper left, shade at the lower right, a fine edge. */
  solid(col, [x, y, w, h], { up = 0.24, down = 0.3, edge = 0.42, lift = 0 } = {}) {
    const { g } = this, l = g.createLinearGradient(x, y, x + w * 0.45, y + h);
    l.addColorStop(0, tone(col, up));
    l.addColorStop(0.45, col);
    l.addColorStop(1, tone(col, -down));
    if (lift) {
      g.save();
      g.shadowColor = alpha(this.c.shade, this.dark ? 0.6 : 0.28);
      g.shadowBlur = lift * this.px * this.dpr;
      g.shadowOffsetY = lift * 0.45 * this.px * this.dpr;
      g.fillStyle = l;
      g.fill();
      g.restore();
    } else (g.fillStyle = l), g.fill();
    if (edge) this.line(alpha(tone(col, -0.55), edge), -1.2);
    return this;
  }
  box(x, y, w, h, r, col, o) {
    this.rect(x, y, w, h, r).solid(col, [x, y, w, h], o);
    if (h * this.px > 14 && !o?.flat) this.way([[x + r, y + this.u(1.4)], [x + w - r, y + this.u(1.4)]]).line(alpha(tone(col, 0.7), 0.55), -1.2);
    return this;
  }
  /** Round metal seen from the side: a rod, a pipe, a cylinder. @param lie true when it lies */
  rod(x, y, w, h, col, { lie = w > h, r = 0, edge = 0.4 } = {}) {
    const { g } = this, l = lie ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
    for (const [at, t] of [[0, -0.34], [0.16, 0.08], [0.3, 0.52], [0.42, 0.14], [0.72, -0.18], [0.93, -0.46], [1, -0.3]]) l.addColorStop(at, tone(col, t));
    this.rect(x, y, w, h, r).fill(l);
    if (edge) this.line(alpha(tone(col, -0.6), edge), -1);
    return this;
  }
  ball(x, y, r, col, { edge = 0.35, shine = 0.62 } = {}) {
    const { g } = this, size = r * this.px * this.dpr;
    if (r * this.px < 2) return this.disc(x, y, Math.max(r, this.u(0.7))).fill(col);
    if (size > 90) return this.sphere(g, x, y, r, col, edge, shine);
    // Hundreds of atoms are stamped, not painted one by one.
    const step = Math.ceil(Math.log(size) / 0.07), key = `${col} ${step} ${edge} ${shine}`;
    let stamp = stamps.get(key);
    if (!stamp) {
      const have = Math.exp(step * 0.07), half = Math.ceil(have + 2);
      if (stamps.size > 700) stamps.clear();
      stamp = document.createElement('canvas');
      stamp.width = stamp.height = half * 2;
      stamp.share = half / have;
      const sg = stamp.getContext('2d');
      this.sphere(sg, half, half, have, col, edge && have > 6 * this.dpr ? edge : 0, shine, this.dpr);
      stamps.set(key, stamp);
    }
    const w = r * stamp.share;
    g.drawImage(stamp, x - w, y - w, w * 2, w * 2);
    return this;
  }
  sphere(g, x, y, r, col, edge, shine, line = 1 / this.px) {
    const l = g.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.06, x, y, r * 1.02);
    l.addColorStop(0, tone(col, shine));
    l.addColorStop(0.42, col);
    l.addColorStop(1, tone(col, -0.46));
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fillStyle = l;
    g.fill();
    if (edge) (g.strokeStyle = alpha(tone(col, -0.6), edge)), (g.lineWidth = line), g.stroke();
    return this;
  }
  /** A pipe or a cable along a way: shade, body and light. */
  tube(pts, w, col, { light = 0.45, edge = 0.5 } = {}) {
    this.way(pts).line(tone(col, -edge), w).line(col, w * 0.8);
    if (w * this.px > 5) {
      const { g } = this;
      g.save();
      g.translate(-w * 0.12, -w * 0.16);
      this.way(pts).line(alpha(tone(col, 0.6), light), w * 0.22);
      g.restore();
    }
    return this;
  }
  shadow(x, y, rx, ry, a = 0.34) {
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const l = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    l.addColorStop(0, alpha(this.c.shade, this.dark ? a * 1.5 : a * 0.8));
    l.addColorStop(1, alpha(this.c.shade, 0));
    g.fillStyle = l;
    g.fillRect(-rx, -rx, rx * 2, rx * 2);
    g.restore();
    return this;
  }
  /** Something bright in the dark: light, fire, a spark. */
  bright(fn) { const { g } = this; g.save(); if (this.dark) g.globalCompositeOperation = 'lighter'; fn(); g.restore(); return this; }
  at(x, y, turn, fn, scale = 1) { const { g } = this; g.save(); g.translate(x, y); if (turn) g.rotate(turn); if (scale !== 1) g.scale(scale, scale); fn(); g.restore(); return this; }
  within(fn) { const { g } = this; g.save(); g.clip(); fn(); g.restore(); return this; }
  dim(a, fn) { const { g } = this; if (a <= 0.004) return this; g.save(); g.globalAlpha *= clamp(a); fn(); g.restore(); return this; }

  // --- what moves and what is said ---
  /** Things that go along a way. @param n how many  @param phase 0 to 1 and on, how far they have come */
  run(pts, n, phase, fn) {
    for (let i = 0; i < n; i++) { const s = (((phase + i / n) % 1) + 1) % 1, [x, y, d] = along(pts, s); fn(x, y, d, s, i); }
    return this;
  }
  /** An arrow; its width and head are in pixels, so that it is as clear from afar. @param name written at its head */
  arrow(x, y, dx, dy, col, { w = 3.5, name = '', dash = null, side = 0, at = 1 } = {}) {
    const far = Math.hypot(dx, dy) * this.px;
    if (far < 5) return this;
    const { g } = this, h = this.u(Math.min(w * 3.6, far * 0.5)), a = Math.atan2(dy, dx), ex = x + dx, ey = y + dy, bx = ex - Math.cos(a) * h * 0.82, by = ey - Math.sin(a) * h * 0.82;
    for (const [c, more] of [[alpha(this.c.paper, 0.75), 2.6], [col, 0]]) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(bx, by);
      this.line(c, -(w + more), dash);
      g.beginPath(); g.moveTo(ex, ey);
      for (const s of [1, -1]) g.lineTo(ex - Math.cos(a + s * 0.44) * h, ey - Math.sin(a + s * 0.44) * h);
      g.closePath();
      if (more) this.line(c, -more);
      this.fill(c);
    }
    if (name) this.text(name, x + dx * at + Math.cos(a) * this.u(at === 1 ? 10 : 0) + Math.cos(a + Math.PI / 2) * this.u(16) * side, y + dy * at + Math.sin(a) * this.u(at === 1 ? 13 : 0) + Math.sin(a + Math.PI / 2) * this.u(16) * side, { col, w: 650, align: Math.abs(Math.cos(a)) < 0.4 || at !== 1 ? 'center' : dx > 0 ? 'left' : 'right' });
    return this;
  }
  /** Words in the picture itself. @param o { s: size in pixels, col, align, w: weight, halo } */
  text(words, x, y, { s = 13, col = this.c.ink, align = 'center', w = 550, halo = true, turn = 0, base = 'middle' } = {}) {
    if (this.mute) return this;
    const { g } = this, size = (s * this.size) / this.px, pale = !this.dark && halo && light(col); // light words, as in space, stand on dark
    g.save();
    g.translate(x, y);
    if (turn) g.rotate(turn);
    // Very small and very large sizes are drawn unevenly, so the letters are always set at their size on the screen.
    g.scale(1 / this.px, 1 / this.px);
    g.font = `${w} ${size * this.px}px ${this.font}`;
    g.textAlign = align;
    g.textBaseline = base;
    if (halo) {
      g.strokeStyle = pale ? 'rgba(10,12,24,0.82)' : alpha(this.c.paper, 0.82);
      g.lineWidth = 3.4;
      g.lineJoin = 'round';
      g.strokeText(words, 0, 0);
    }
    g.fillStyle = !halo || pale ? col : this.dark ? tone(col, col === this.c.ink ? 0 : 0.32) : tone(col, col === this.c.ink ? 0 : -0.36);
    g.fillText(words, 0, 0);
    if (this.said && halo && !turn) { const t = g.getTransform(), w0 = g.measureText(words).width, h0 = s * this.size + 5, x0 = t.e / this.dpr - (align === 'center' ? w0 / 2 : align === 'right' ? w0 : 0); this.said.push({ x: x0, y: t.f / this.dpr - h0 / 2, w: w0, h: h0 }); }
    g.restore();
    return this;
  }
  /** A length with its two ends and what it is. */
  span(x1, y1, x2, y2, words, { col = this.c.dust, off = 0, side = -1 } = {}) {
    const a = Math.atan2(y2 - y1, x2 - x1), nx = Math.cos(a + Math.PI / 2), ny = Math.sin(a + Math.PI / 2), o = this.u(off), e = this.u(5);
    const p = [x1 + nx * o, y1 + ny * o], q = [x2 + nx * o, y2 + ny * o];
    this.way([p, q]).line(col, -1.4);
    for (const [x, y] of [p, q]) this.way([[x - nx * e, y - ny * e], [x + nx * e, y + ny * e]]).line(col, -1.4);
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) * this.px > 26) this.text(words, (p[0] + q[0]) / 2 + nx * this.u(13 * side), (p[1] + q[1]) / 2 + ny * this.u(13 * side), { col });
    return this;
  }
}
