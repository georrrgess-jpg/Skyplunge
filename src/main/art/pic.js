'use strict';
// A picture being painted: shapes with light on them, in the manner of one
// medium, written out as SVG. Everything it writes is made here from numbers
// and known colours, so nothing from outside can end up in the markup.
const C = require('./colour');

/** The same words always give the same picture. */
function random(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const c of String(seed)) h = Math.imul(h ^ c.codePointAt(0), 3432918353), (h = (h << 13) | (h >>> 19));
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const f = (v) => (Math.abs(v) < 0.005 ? '0' : String(Math.round(v * 100) / 100));
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b-\u001f]/g, '');

/** A smooth line through points given as x, y, x, y. `tight` from 0 (straight) to 1. */
function smooth(n, closed = false, tight = 1) {
  const pts = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  const N = pts.length, k = tight / 6;
  const at = (i) => (closed ? pts[(i + N) % N] : pts[Math.max(0, Math.min(N - 1, i))]);
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) * k)} ${f(b[1] + (c[1] - a[1]) * k)} ${f(c[0] - (e[0] - b[0]) * k)} ${f(c[1] - (e[1] - b[1]) * k)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? `${d}Z` : d;
}
const straight = (n, closed = true) => n.reduce((d, v, i) => d + (i % 2 ? ` ${f(v)}` : `${i ? 'L' : 'M'}${f(v)}`), '') + (closed ? 'Z' : '');
const oval = (cx, cy, rx, ry = rx) => `M${f(cx - rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx + rx)} ${f(cy)}A${f(rx)} ${f(ry)} 0 1 1 ${f(cx - rx)} ${f(cy)}Z`;
const rect = (x, y, w, h, r = 0) => {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  return r ? `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z` : `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;
};

// How each medium puts a shape down. `line`: drawn with outlines on paper rather than with filled shapes.
const MEDIA = {
  paint: { grain: 0.12 },
  flat: { flat: true, grain: 0 },
  watercolour: { wash: true, paper: '#fbf7ee', grain: 0.2 },
  pastel: { grain: 0.4, soft: true, paper: '#f6efe4' },
  ink: { line: '#23222b', paper: '#fbf8f0', width: 3.2, hatch: true, grain: 0.12 },
  pencil: { line: '#4a4a52', paper: '#f8f6f1', width: 2.6, hatch: true, rough: true, grain: 0.22 },
  colouring: { line: '#1c1c22', paper: '#ffffff', width: 4.6, grain: 0 },
  chalk: { line: '#f4f1e6', paper: '#2c3a36', width: 4, chalk: true, rough: true, grain: 0.18 },
  blueprint: { line: '#dbeaff', paper: '#1f4e9e', width: 2.4, grain: 0.15 },
  neon: { neon: true, paper: '#0d0a1f', width: 4, grain: 0.1 },
  papercut: { flat: true, cut: true, grain: 0.16 },
};

// Light of the time of day: what it does to every colour in the picture.
const LIGHT = {
  day: { sky: ['#4f9fe3', '#93cdf3', '#d9effa'], haze: '#cfe6f3', light: '#fff6da', dark: '#33407a', on: '#ffffff', warm: '#fff3c4', side: -1 },
  dawn: { sky: ['#7d8fd0', '#e7b3cf', '#ffdcb0'], haze: '#f3cdc9', light: '#ffe2bd', dark: '#4a3c78', on: '#ffe9dd', warm: '#ffe0a8', side: 1 },
  sunset: { sky: ['#4b3f8f', '#d0638f', '#ff9a5a', '#ffd27a'], haze: '#f29a7c', light: '#ffc98a', dark: '#3b2561', on: '#ffd9bd', warm: '#ffdc8a', side: 1 },
  dusk: { sky: ['#1d2458', '#5a4a96', '#c97a9e', '#f7b58c'], haze: '#8a76ad', light: '#e9b6c9', dark: '#211b4a', on: '#dccbe6', warm: '#ffd08a', side: 1, lamps: true },
  night: { sky: ['#0a1030', '#182458', '#33438a'], haze: '#2c3b78', light: '#b9ccff', dark: '#080b26', on: '#7f90cf', warm: '#ffd27a', side: 1, lamps: true, stars: true },
  storm: { sky: ['#3b4658', '#65738a', '#a3b0bf'], haze: '#8896a6', light: '#dbe4ee', dark: '#232a3c', on: '#b7c1cf', warm: '#e9eef5', side: -1 },
  overcast: { sky: ['#a9b8c6', '#c6d1da', '#e4e9ea'], haze: '#cfd8dc', light: '#f4f3ec', dark: '#3f4a62', on: '#e6e9ea', warm: '#fff7e0', side: -1 },
  winter: { sky: ['#8fb6dc', '#c5dcef', '#f3f1ee'], haze: '#dfeaf3', light: '#fff4e4', dark: '#40507f', on: '#eef4ff', warm: '#fff0cf', side: 1 },
  space: { sky: ['#070716', '#141137', '#2c1c5a'], haze: '#1b1744', light: '#dfe4ff', dark: '#05040f', on: '#d7d9f5', warm: '#ffd98a', side: -1, lamps: true, stars: true },
  underwater: { sky: ['#5fd0e0', '#1f86b8', '#0d3f77'], haze: '#1f7aa8', light: '#c9fbff', dark: '#0a2a5c', on: '#e4f6fa', warm: '#e8ffff', side: -1 },
  studio: { sky: ['#fbf4e6', '#f4e6cd', '#e8d3b4'], haze: '#f3e6d0', light: '#fff8e6', dark: '#4a3a5e', on: '#ffffff', warm: '#fff3cf', side: -1 },
};
const TIMES = { sunny: 'day', noon: 'day', morning: 'dawn', sunrise: 'dawn', golden: 'sunset', evening: 'sunset', twilight: 'dusk', midnight: 'night', rain: 'storm', rainy: 'storm', stormy: 'storm', cloudy: 'overcast', grey: 'overcast', foggy: 'overcast', snow: 'winter', snowy: 'winter', galaxy: 'space', cosmos: 'space', sea: 'underwater', ocean: 'underwater', deep: 'underwater', plain: 'studio' };
const timeOf = (word) => (Object.hasOwn(LIGHT, word) ? word : Object.hasOwn(TIMES, word) ? TIMES[word] : null);

class Pic {
  /** @param w,h in pixels; inside, the picture is always 1000 units high */
  constructor({ w = 1536, h = 1024, medium = 'paint', time = 'day', seed = 'bob', clear = false, sticker = false } = {}) {
    Object.assign(this, { w, h, H: 1000, W: Math.round((1000 * w) / h), clear, sticker, seed });
    this.medium = Object.hasOwn(MEDIA, medium) ? medium : 'paint';
    this.m = MEDIA[this.medium];
    this.rnd = random(seed);
    this.defs = new Map();
    this.out = [];
    this.size = 0; // letters written so far
    this.setTime(time);
  }

  setTime(time) {
    this.time = timeOf(time) || 'day';
    this.light = LIGHT[this.time];
  }

  between(a, b) {
    return a + (b - a) * this.rnd();
  }

  define(key, make) {
    if (!this.defs.has(key)) {
      const id = `a${this.defs.size}`;
      this.defs.set(key, { id, text: make(id) });
    }
    return this.defs.get(key).id;
  }

  /** A colour as it looks in this light, and through this much air. */
  tone(colour, far = 0) {
    const l = this.light;
    return C.mix(C.under(colour, l.on), l.haze, C.clamp(far) * 0.82);
  }

  stops(list) {
    return list.map(([at, c, o]) => `<stop offset="${f(at)}" stop-color="${c}"${o === undefined ? '' : ` stop-opacity="${f(o)}"`}/>`).join('');
  }

  linear(list, { x1 = 0, y1 = 0, x2 = 0, y2 = 1, abs = false } = {}) {
    const s = this.stops(list);
    return `url(#${this.define(`l${x1},${y1},${x2},${y2},${abs}${s}`, (id) => `<linearGradient id="${id}" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"${abs ? ' gradientUnits="userSpaceOnUse"' : ''}>${s}</linearGradient>`)})`;
  }

  radial(list, { cx = 0.5, cy = 0.5, r = 0.5 } = {}) {
    const s = this.stops(list);
    return `url(#${this.define(`r${cx},${cy},${r}${s}`, (id) => `<radialGradient id="${id}" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}">${s}</radialGradient>`)})`;
  }

  // `k` is the scale of what is hatched: the pen has the same width on a mouse and on a barn.
  hatch(colour, strength, k = 1, turn = 0) {
    const by = 1.25 ** Math.round(Math.log(k) / Math.log(1.25)), gap = f((strength > 0.66 ? 9 : strength > 0.4 ? 13 : 19) / by), w = f((strength > 0.66 ? 2.3 : 1.6) / by);
    return `url(#${this.define(`h${colour}${gap}${turn}`, (id) => `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(${(this.m.rough ? 52 : 45) + turn})"><path d="M0 0V${gap}" stroke="${colour}" stroke-width="${w}" stroke-opacity="${this.m.rough ? 0.55 : 0.8}"/></pattern>`)})`;
  }

  /** Only the side of a shape that lies away from the light. */
  shady() {
    const x = this.light.side < 0 ? [0.15, 1] : [0.85, 0];
    return this.define(`shady${x}`, (id) => `<linearGradient id="${id}g" x1="${x[0]}" y1="0.1" x2="${x[1]}" y2="0.9"><stop offset=".42" stop-color="#000"/><stop offset=".74" stop-color="#fff"/></linearGradient><mask id="${id}" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#${id}g)"/></mask>`);
  }

  write(s) {
    this.out.push(s);
    this.size += s.length;
  }

  group(attrs, fn) {
    this.write(`<g ${attrs}>`);
    fn();
    this.write('</g>');
  }

  /** Everything inside is cut off at the edge of this shape. */
  within(d, fn) {
    const id = this.define(`c${d}`, (i) => `<clipPath id="${i}"><path d="${d}"/></clipPath>`);
    this.group(`clip-path="url(#${id})"`, fn);
  }

  /**
   * Puts down one shape.
   * @param o far: air in front of it, 0 to 1. flat: no light and shade on it. raw: keep this exact colour (lamps, eyes).
   *   op: opacity. fill: a gradient of one's own. bare: never outlined. k: the scale it is drawn at.
   *   up: light from straight above, for the ground and long things. soft: blurred edges, in units
   */
  shape(d, colour, o = {}) {
    const { m } = this, k = o.k || 1, op = o.op === undefined ? 1 : o.op;
    const c = o.raw ? colour : this.tone(colour, o.far);
    const opacity = op < 1 ? ` opacity="${f(op)}"` : '';
    const blur = o.soft ? ` filter="url(#${this.blur(o.soft / k)})"` : '';
    if (m.line || m.neon) return this.outline(d, c, o, k, op);
    if (o.fill) return this.write(`<path d="${d}" fill="${o.fill}"${opacity}${blur}/>`);
    if (m.wash && !o.raw) return this.wash(d, c, o, k, op);
    const plain = o.flat || o.raw || m.flat;
    const { light, dark, side } = this.light;
    let fill = c;
    if (!plain && o.up) fill = this.linear([[0, C.lit(c, 0.2, light)], [0.4, c], [1, C.shade(c, 0.24, dark)]]);
    else if (!plain) fill = this.radial([[0, C.lit(c, 0.34, light)], [0.45, c], [1, C.shade(c, 0.3, dark)]], { cx: side < 0 ? 0.34 : 0.66, cy: 0.26, r: 0.86 });
    this.write(`<path d="${d}" fill="${fill}"${opacity}${blur}/>`);
  }

  blur(by) {
    const v = f(by);
    return this.define(`b${v}`, (id) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${v}"/></filter>`);
  }

  // Watercolour: a thin wash, darker where the paint pooled at the rim.
  wash(d, c, o, k, op) {
    const pale = C.mix(c, '#fffdf6', 0.24), deep = C.shift(c, -0.05, 1.18);
    const fill = o.flat ? pale : this.linear([[0, C.mix(c, '#fffdf6', 0.42)], [0.55, pale], [1, deep]], { x1: 0.2, x2: 0.6 });
    this.write(`<path d="${d}" fill="${fill}" stroke="${C.shift(c, -0.1, 1.2)}" stroke-width="${f(2.6 / k)}" stroke-opacity=".42" opacity="${f(op * 0.94)}"/>`);
  }

  outline(d, c, o, k, op) {
    const { m } = this;
    const width = (m.width * (o.fine ? 0.6 : 1)) / k;
    if (m.neon) {
      if (o.bare) return;
      const glow = C.shift(c, 0.12, 1.5);
      this.write(`<path d="${d}" fill="${m.paper}" stroke="${glow}" stroke-opacity=".3" stroke-width="${f(width * 3.4)}" stroke-linejoin="round"/><path d="${d}" fill="${m.paper}" stroke="${C.mix(glow, '#ffffff', 0.35)}" stroke-width="${f(width)}" stroke-linejoin="round" opacity="${f(op)}"/>`);
      return;
    }
    if (o.bare && (this.medium === 'colouring' || this.medium === 'blueprint')) return;
    const dark = 1 - C.luma(c);
    // Eyes and other small dark things stay solid, or a face would lose its look.
    const solid = o.raw && dark > 0.55 ? (m.chalk || this.medium === 'blueprint' ? m.line : C.mix(m.line, c, 0.2)) : null;
    const base = m.chalk ? C.mix(m.paper, c, 0.34) : m.paper;
    this.write(`<path d="${d}" fill="${solid || base}"${op < 1 ? ` fill-opacity="${f(op)}"` : ''}/>`);
    if (!solid && m.hatch) {
      const pen = C.mix(m.line, c, 0.35);
      if (dark > 0.24) this.write(`<path d="${d}" fill="${this.hatch(pen, dark * 1.15, k)}" opacity="${f(op)}"/>`);
      // A second set of lines on the shaded side makes it round.
      if (k > 1 && !o.flat && !o.fine && !o.bare && !o.up) this.write(`<path d="${d}" fill="${this.hatch(pen, 0.5, k, dark > 0.24 ? 68 : 0)}" mask="url(#${this.shady()})" opacity="${f(op * 0.85)}"/>`);
    }
    if (!o.bare) this.write(`<path d="${d}" fill="none" stroke="${m.chalk ? C.mix(m.line, c, 0.45) : m.line}" stroke-width="${f(width)}" stroke-linejoin="round" stroke-linecap="round" opacity="${f(op)}"/>`);
  }

  /** A line of paint. `ends`: 'butt' for flat ends. */
  stroke(d, colour, width, o = {}) {
    const { m } = this, k = o.k || 1;
    let c = o.raw ? colour : this.tone(colour, o.far), w = width;
    // A tail or an arm in a line drawing is two lines with paper between them, not one fat bar.
    const line = m.width / k;
    if (m.line && width > line * 3.2 && !o.dash && C.luma(colour) > 0.09) {
      const at = `fill="none" stroke-linecap="${o.ends || 'round'}" stroke-linejoin="round"`;
      this.write(`<path d="${d}" ${at} stroke="${m.chalk ? C.mix(m.line, c, 0.4) : m.line}" stroke-width="${f(width)}"/><path d="${d}" ${at} stroke="${m.paper}" stroke-width="${f(width - line * 2)}"/>`);
      return;
    }
    if (m.line) [c, w] = [m.chalk ? C.mix(m.line, c, 0.4) : m.line, Math.min(width, Math.max(m.width / k, width * 0.45))];
    else if (m.neon) c = C.mix(C.shift(c, 0.12, 1.5), '#ffffff', 0.2);
    this.write(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="${o.ends || 'round'}" stroke-linejoin="round"${o.op < 1 ? ` opacity="${f(o.op)}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash.map(f).join(' ')}"` : ''}/>`);
  }

  /** Light around a lamp, the sun, a window. */
  glow(cx, cy, r, colour, strength = 0.7) {
    if (this.m.line || this.sticker) return;
    const fill = this.radial([[0, colour, strength], [0.25, colour, strength * 0.55], [0.6, colour, strength * 0.16], [1, colour, 0]]);
    this.write(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}"/>`);
  }

  /** The soft dark patch that puts a thing on the ground. */
  ground(cx, cy, rx, ry = rx * 0.2, strength = 0.42) {
    if (this.m.neon || this.sticker || this.medium === 'colouring' || this.medium === 'blueprint') return;
    const c = this.m.chalk ? '#121a18' : this.light.dark, s = this.m.line ? strength * 0.5 : strength;
    this.write(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${this.radial([[0, c, s], [0.55, c, s * 0.55], [1, c, 0]])}"/>`);
  }

  /** Words, kept short. The font is one that every Windows has. */
  words(text, x, y, size, colour, { font = 'sans', bold = true, anchor = 'middle', rim } = {}) {
    const family = { sans: "'Segoe UI', 'Nunito', Arial, sans-serif", serif: "Georgia, 'Times New Roman', serif", hand: "'Segoe Print', 'Comic Sans MS', cursive", poster: "Impact, 'Arial Black', 'Arial Narrow', sans-serif" }[font] || 'sans-serif';
    this.write(`<text x="${f(x)}" y="${f(y)}" font-family="${family}" font-size="${f(size)}" font-weight="${bold ? 800 : 400}" text-anchor="${anchor}" fill="${colour}"${rim ? ` stroke="${rim}" stroke-width="${f(size * 0.12)}" stroke-linejoin="round" paint-order="stroke"` : ''}>${escape(String(text).slice(0, 60))}</text>`);
  }

  /** Where a thing stands: a small world of its own, 100 units high, feet at 0,0 and up is minus. */
  at(x, y, size, { flip = false, turn = 0, far = 0 } = {}) {
    return new Spot(this, { x, y, k: size / 100, flip, turn, far });
  }

  finish() {
    const { W, H, m } = this;
    const filters = [];
    let look = '';
    const add = (key, make) => this.define(key, make);
    // Where water has run the paper shows through. Over dark colours that would look like smoke, so there only a breath of it.
    const run = { night: 0.22, space: 0.22, storm: 0.22, sunset: 0.3 }[this.time] || 0.5;
    if (m.wash) look = ` filter="url(#${add('wash', (id) => `<filter id="${id}" x="-3%" y="-3%" width="106%" height="106%"><feTurbulence type="fractalNoise" baseFrequency=".013" numOctaves="4" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="26" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="3" seed="9" result="b"/><feColorMatrix in="b" values="0 0 0 0 1  0 0 0 0 .99  0 0 0 0 .95  ${f(1.05 * run)} 0 0 0 ${f(-0.54 * run)}" result="bloom"/><feComposite in="bloom" in2="d" operator="in" result="pale"/><feMerge><feMergeNode in="d"/><feMergeNode in="pale"/></feMerge></filter>`)})"`;
    else if (m.rough) look = ` filter="url(#${add('rough', (id) => `<filter id="${id}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${m.chalk ? 6 : 5}" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="g"/><feColorMatrix in="g" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 ${m.chalk ? 1.95 : 2.1}" result="t"/><feComposite in="d" in2="t" operator="in"/></filter>`)})"`;
    else if (m.soft) look = ` filter="url(#${add('soft', (id) => `<filter id="${id}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".11 .05" numOctaves="3" seed="5" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="17" xChannelSelector="R" yChannelSelector="G"/></filter>`)})"`;
    else if (this.medium === 'ink') look = ` filter="url(#${add('hand', (id) => `<filter id="${id}" x="-2%" y="-2%" width="104%" height="104%"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="7" xChannelSelector="R" yChannelSelector="G"/></filter>`)})"`;
    // Cut out along a white border: the outline is blurred and hardened again, which makes it wide and round.
    let cut = '';
    if (this.sticker) cut = ` filter="url(#${add('sticker', (id) => `<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceAlpha" stdDeviation="13" result="wide"/><feComponentTransfer in="wide" result="edge"><feFuncA type="linear" slope="26" intercept="-.4"/></feComponentTransfer><feFlood flood-color="#ffffff"/><feComposite in2="edge" operator="in" result="border"/><feDropShadow in="border" dx="0" dy="7" stdDeviation="7" flood-color="#1c1430" flood-opacity=".38" result="card"/><feMerge><feMergeNode in="card"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`)})"`;
    const paper = this.clear ? '' : `<rect width="${W}" height="${H}" fill="${m.paper || this.tone('#ffffff')}"/>`;
    // Tooth of the paper, laid over everything at the end.
    let grain = '';
    if (m.grain && !this.clear) {
      const id = add('grain', (i) => `<filter id="${i}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" seed="11"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  1.3 0 0 0 -.45"/></filter>`);
      grain = `<rect width="${W}" height="${H}" filter="url(#${id})" opacity="${f(m.grain * 0.5)}" style="mix-blend-mode:${m.chalk ? 'overlay' : 'multiply'}"/>`;
      const g2 = add('sparkle', (i) => `<filter id="${i}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="23"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 1.6 0 0 -.72"/></filter>`);
      grain += `<rect width="${W}" height="${H}" filter="url(#${g2})" opacity="${f(m.grain * 0.45)}"/>`;
    }
    const frame = `<clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath>`;
    const defs = [...this.defs.values()].map((d) => d.text).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${W} ${H}"><defs>${frame}${defs}${filters.join('')}</defs><g clip-path="url(#frame)">${paper}<g${cut}><g${look}>${this.out.join('')}</g></g>${grain}</g></svg>`;
  }
}

/** A place in the picture with its own scale, in which a tree, a cat or a house is built. */
class Spot {
  constructor(pic, { x, y, k, flip, turn, far }) {
    Object.assign(this, { pic, k, far, flip });
    this.open = `<g transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${f(turn)})` : ''} scale(${f(flip ? -k : k)} ${f(k)})">`;
    this.side = pic.light.side * (flip ? -1 : 1);
  }

  draw(fn) {
    const { pic } = this;
    const cut = pic.m.cut ? ` filter="url(#${pic.define('cut', (id) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="${pic.light.dark}" flood-opacity=".45"/></filter>`)})"` : '';
    pic.write(cut ? `<g${cut}>${this.open}` : this.open);
    fn(this);
    pic.write(cut ? '</g></g>' : '</g>');
  }

  opts(o) {
    return { far: this.far, k: this.k, ...o };
  }

  blob(c, n, o) { this.pic.shape(smooth(n, true, o?.tight ?? 1), c, this.opts(o)); }
  poly(c, n, o) { this.pic.shape(straight(n), c, this.opts(o)); }
  oval(c, x, y, rx, ry = rx, o) { this.pic.shape(oval(x, y, rx, ry), c, this.opts(o)); }
  box(c, x, y, w, h, r = 0, o) { this.pic.shape(rect(x, y, w, h, r), c, this.opts(o)); }
  path(c, d, o) { this.pic.shape(d, c, this.opts(o)); }
  line(c, w, n, o) { this.pic.stroke(smooth(n, false, o?.tight ?? 1), c, w, this.opts(o)); }
  curve(c, w, d, o) { this.pic.stroke(d, c, w, this.opts(o)); }
  ground(x, y, rx, ry, s) { this.pic.ground(x, y, rx, ry, s); }
  glow(x, y, r, c, s) { this.pic.glow(x, y, r, c, s); }
  within(d, fn) { this.pic.within(d, fn); }
  turn(deg, x, y, fn) { this.pic.group(`transform="rotate(${f(deg)} ${f(x)} ${f(y)})"`, fn); }
  /** The same thing on both sides, as on a face. */
  both(fn) {
    fn(1);
    this.pic.group('transform="scale(-1 1)"', () => fn(-1));
  }
  rnd(a, b) { return this.pic.between(a, b); }
}

module.exports = { Pic, Spot, random, smooth, straight, oval, rect, escape, f, MEDIA, LIGHT, timeOf };
