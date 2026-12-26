'use strict';
// The brush for small pictures and large figures: shapes that have light on them, always
// from the upper left, and cool shade away from it. What it makes are the plain shapes of
// scene.js, so a picture can be moved, printed and saved like everything else.
const { mix } = require('./theme');

const f = (n) => Number(n.toFixed(1));
const C = {
  red: '#e5484d', orange: '#f0803c', amber: '#f5b03f', yellow: '#ffd75e', gold: '#eeb735', green: '#4fae5a', leaf: '#6abf55', moss: '#2f7d4a', teal: '#2bb3a3', sky: '#7cc7f2', blue: '#3f86e0', navy: '#35508f',
  violet: '#8a63e0', pink: '#ec6fa5', wood: '#b87f4c', bark: '#8a5a36', stone: '#a4acbb', rock: '#7d7f92', steel: '#bcc6d6', iron: '#66728a', ink: '#38405c', cream: '#fff0d6', paper: '#fbfaf5', white: '#ffffff',
  skin: '#f0b890', brick: '#cc6a45', sand: '#ecd29b', water: '#3fa3e8', ice: '#d3ecfa', flesh: '#ee8f8c', blood: '#d63a45', bone: '#f6ecd6', soil: '#8b6243', lava: '#ff6a2b',
};
const colour = (c) => C[c] || c;
const lit = (c, k = 0.3) => mix(c, '#ffffff', k), low = (c, k = 0.24) => mix(c, '#2a1650', k);
const oval = (x, y, rx, ry = rx) => `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0Z`;

class Paint {
  constructor(scene) {
    this.scene = scene;
    this.dark = scene.theme.dark;
    this.els = [];
  }
  put(e) {
    this.els.push(e);
    return this;
  }
  /** From light to shade, across. */
  vol(c, { a = 0.26, b = 0.2, down = false } = {}) {
    c = colour(c);
    const from = lit(c, a), to = low(c, b);
    return this.scene.gradient(`p${down ? 'v' : 'd'}${from.slice(1)}${to.slice(1)}`, [from, to], down ? { x2: 0, y2: 1 } : { x2: 1, y2: 1 });
  }
  /** Any two or more colours, one under the other or side by side. */
  run(stops, { across = false } = {}) {
    const all = stops.map((s) => (Array.isArray(s) ? [colour(s[0]), s[1]] : colour(s)));
    return this.scene.gradient(`r${across ? 'x' : 'y'}${all.map((s) => (Array.isArray(s) ? `${s[0].slice(1)}_${Math.round(s[1] * 100)}` : s.slice(1))).join('-')}`, all, across ? { x2: 1, y2: 0 } : { x2: 0, y2: 1 });
  }
  /** A shape with volume; d flat, one that is lit from above, one with colours of its own. */
  f(d, c, set) { return this.put({ t: 'path', d, fill: this.vol(c), ...set }); }
  v(d, c, set) { return this.put({ t: 'path', d, fill: this.vol(c, { down: true }), ...set }); }
  q(d, c, o) { return this.put({ t: 'path', d, fill: colour(c), ...(o === undefined ? {} : { o }) }); }
  n(d, stops, set = {}) {
    const { across, ...more } = set;
    return this.put({ t: 'path', d, fill: this.run(stops, { across }), ...more });
  }
  l(d, c, sw = 3, o, dash) { return this.put({ t: 'path', d, fill: 'none', stroke: colour(c), sw, ...(o === undefined ? {} : { o }), ...(dash ? { dash } : {}) }); }
  /** A ball, a flat disc, an oval, a box. */
  b(x, y, r, c, a = 0.45) {
    c = colour(c);
    const stops = [lit(c, a), c, low(c, 0.26)];
    return this.put({ t: 'circle', x: f(x), y: f(y), r: f(r), fill: this.scene.light(`b${c.slice(1)}${Math.round(a * 100)}`, stops) });
  }
  c(x, y, r, c, o) { return this.put({ t: 'circle', x: f(x), y: f(y), r: f(r), fill: colour(c), ...(o === undefined ? {} : { o }) }); }
  o(x, y, r, c, sw = 3, o) { return this.put({ t: 'circle', x: f(x), y: f(y), r: f(r), fill: 'none', stroke: colour(c), sw, ...(o === undefined ? {} : { o }) }); }
  e(x, y, rx, ry, c) {
    c = colour(c);
    return this.put({ t: 'path', d: oval(x, y, rx, ry), fill: this.scene.light(`b${c.slice(1)}45`, [lit(c, 0.45), c, low(c, 0.26)]) });
  }
  E(x, y, rx, ry, c, o) { return this.q(oval(x, y, rx, ry), c, o); }
  r(x, y, w, h, r, c, set) { return this.put({ t: 'rect', x: f(x), y: f(y), w: f(w), h: f(h), r: Math.min(r, w / 2, h / 2), fill: this.vol(c, { down: true }), ...set }); }
  R(x, y, w, h, r, c, o) { return this.put({ t: 'rect', x: f(x), y: f(y), w: f(w), h: f(h), r: Math.min(r, w / 2, h / 2), fill: colour(c), ...(o === undefined ? {} : { o }) }); }
  /** A round bar standing or lying: light along its middle. */
  tube(x, y, w, h, r, c, { lying = false } = {}) {
    c = colour(c);
    return this.put({ t: 'rect', x: f(x), y: f(y), w: f(w), h: f(h), r: Math.min(r, w / 2, h / 2), fill: this.run([low(c, 0.18), lit(c, 0.38), c, low(c, 0.3)], { across: !lying }) });
  }
  /** Light and shade that lie on top. */
  s(d, o = 0.35) { return this.q(d, '#ffffff', o); }
  d(d, o = 0.14) { return this.q(d, '#1c1038', o); }
  /** A soft shine around a middle. */
  glow(x, y, r, c, o = 0.6) {
    c = colour(c);
    return this.put({ t: 'circle', x: f(x), y: f(y), r: f(r), fill: this.scene.light(`g${c.slice(1)}${Math.round(o * 100)}`, [[c, o], [c, o * 0.45], [c, 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) });
  }
  /** A part with a place, a size, a turn and a motion of its own. */
  g(x, y, k, turn, fn, move, o) {
    const mine = this.els;
    this.els = [];
    fn(this);
    const els = this.els;
    this.els = mine;
    return this.put({ t: 'g', x: f(x), y: f(y), k: Number(k.toFixed(3)), els, ...(turn ? { turn } : {}), ...(move ? { move } : {}), ...(o === undefined ? {} : { o }) });
  }
  /** What fn paints, seen only inside an outline. */
  clip(d, fn) {
    this.g(0, 0, 1, 0, fn);
    this.els.at(-1).clip = d;
    return this;
  }
  /** A soft shadow on the ground, and light that spills over something: both without an edge. */
  under(x, y, rx, ry = rx * 0.16, o = 0.3) { return this.put({ t: 'path', d: oval(x, y, rx, ry), fill: this.scene.light(`u${Math.round(o * 100)}`, [['#150b30', o], ['#150b30', o * 0.45], ['#150b30', 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) }); }
  /** What runs along a way, drop by drop. @param gap a part of 72 */
  stream(d, c, sw = 5, { gap = 18, ms = 2600, o } = {}) {
    return this.g(0, 0, 1, 0, () => this.l(d, c, sw, o, `0.1 ${gap - 0.1}`), { how: 'flow', ms });
  }
  /** Another of the small pictures. */
  use(name, x, y, k = 1, turn = 0, move) {
    return this.g(x, y, k, turn, () => require('./pics').paintPic(this, name), move);
  }
}

module.exports = { Paint, C, oval, lit, low, colour };
