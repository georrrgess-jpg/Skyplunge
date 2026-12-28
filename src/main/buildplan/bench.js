'use strict';
// Where a piece of furniture is put together before anybody saws: pieces are laid in space in millimetres, step by step, and
// the joints are found where two of them touch. From the same pieces come the parts list, the boards to buy and the drawings.
const { WOODS, SIZES, buy } = require('./stock');
const { Units } = require('./units');
const { turnBy, out: turned } = require('../holo/measure');

const AX = { x: 0, y: 1, z: 2 }, NEAR = 0.6; // closer than this two pieces touch
const LETTER = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + ((i / 26) | 0) - 1)}${String.fromCharCode(65 + (i % 26))}`);

class Bench {
  /** @param o { wood, kind: 'cm' | 'in' } */
  constructor(o) {
    this.o = o;
    this.u = new Units(o.kind);
    this.sizes = SIZES[this.u.kind];
    this.t = this.sizes.board;
    this.wood = WOODS[o.wood] || WOODS.pine;
    this.parts = [];
    this.steps = [];
    this.extra = []; // things to buy besides wood and screws
  }

  /** The next step. @param title in three or four words @param text what to do, in one to three short sentences */
  step(title, text, more = {}) {
    this.steps.push({ title, text, parts: [], joints: [], ...more });
    return this;
  }

  /**
   * One piece.
   * @param s { long, wide, thick, lie: which way its length, width and thickness go, as 'yzx', at: its middle, stock, from: where it comes in from, turn, points (an outline in the plane of length and width), holes, note, metal }
   */
  piece(name, { long, wide, thick = this.t, lie = 'xzy', at, stock = 'board', from = null, turn = null, points = null, holes = null, note = '', look = null, rip = null, id = null }) {
    const size = [0, 0, 0];
    [long, wide, thick].forEach((v, i) => (size[AX[lie[i]]] = v));
    const p = { id: id || `b${this.parts.length + 1}`, name, l: long, w: wide, t: thick, lie, at: at.map((v) => Number(v.toFixed(3))), size, stock, note, step: this.steps.length - 1, from: from || [0, 1, 0], ...(turn && { turn }), ...(points && { points }), ...(holes && { holes }), ...(look && { look }), ...(rip && { rip }) };
    this.parts.push(p);
    this.steps.at(-1)?.parts.push(p.id);
    return p;
  }
  board(name, s) {
    return this.piece(name, s);
  }
  stick(name, s) {
    return this.piece(name, { stock: 'stick', ...s });
  }
  /** What is bought and not made: glass, a hinge, rope. It is drawn, but it is in no cut list. */
  bought(name, s) {
    return this.piece(name, { stock: 'bought', ...s });
  }

  /**
   * Fixes pieces to each other wherever they touch. The one whose flat side lies on the other is screwed through.
   * @param kind 'screw' | 'pocket' | 'nail' | 'glue'
   */
  join(through, into, kind = 'screw', { n = null, text = '' } = {}) {
    for (const a of [through].flat()) for (const b of [into].flat()) {
      const t = touch(a, b);
      if (!t) continue;
      const { k, sign, min, max } = t, span = [0, 1, 2].map((i) => (i === k ? 0 : max[i] - min[i])), along = span.indexOf(Math.max(...span)), other = 3 - k - along;
      const many = n || (kind === 'nail' ? Math.max(2, Math.round(span[along] / 150) + 1) : span[along] <= 90 ? 1 : span[along] <= 220 ? 2 : span[along] <= 420 ? 3 : Math.ceil(span[along] / 180));
      const edge = Math.min(span[along] * 0.18, this.u.inches ? 38.1 : 40), places = [];
      const head = sign > 0 ? a.at[k] - a.size[k] / 2 : a.at[k] + a.size[k] / 2;
      for (let i = 0; i < many; i++) {
        const q = [0, 0, 0];
        q[k] = head;
        q[along] = many === 1 ? (min[along] + max[along]) / 2 : min[along] + edge + ((span[along] - 2 * edge) * i) / (many - 1);
        q[other] = (min[other] + max[other]) / 2;
        places.push(q);
      }
      const n_ = [0, 0, 0], dir = [0, 0, 0];
      n_[k] = dir[k] = sign;
      // Slanted, from the inside of the rail: its head ends up in the middle of the wood, not far from the end.
      let look = n_.map((v) => -v);
      if (kind === 'pocket') {
        const flat = AX[a.lie[2]], inside = Math.sign(-a.at[flat]) || 1, lean = 0.26;
        dir[k] = sign * Math.cos(lean);
        dir[flat] = -inside * Math.sin(lean);
        look = [0, 0, 0];
        look[flat] = inside;
        for (const q of places) (q[k] = (sign > 0 ? max[k] : min[k]) - sign * 13), (q[flat] = a.at[flat] + inside * 3);
      }
      places.forEach((q) => q.forEach((v, i) => (q[i] = Number(v.toFixed(2)))));
      const mid = [0, 1, 2].map((i) => (min[i] + max[i]) / 2), deep = a.size[k];
      this.steps.at(-1).joints.push({ kind, a: a.id, b: b.id, at: mid, dir, n: n_, look, places: kind === 'glue' ? [] : places, long: kind === 'nail' ? 25 : kind === 'pocket' ? 32 : Math.min(screwFor(deep), deep + b.size[k] - 4), text });
    }
    return this;
  }

  also(name, n = 1, unit = '') {
    const was = this.extra.find((e) => e.name === name);
    if (was) was.n += n;
    else this.extra.push({ name, n, unit });
    return this;
  }

  /** All of it, worked out. @param more { id, title, about, tools, safety, notes } */
  finish(more) {
    const { u, parts, steps, o } = this, groups = new Map();
    for (const p of parts) {
      if (p.stock === 'bought') continue;
      const key = [p.name, u.round(p.l), u.round(p.w), u.round(p.t), p.stock, p.note].join('|');
      groups.has(key) ? groups.get(key).push(p) : groups.set(key, [p]);
    }
    const pieces = [...groups.values()].sort((a, b) => a[0].step - b[0].step || b[0].l * b[0].w - a[0].l * a[0].w).map((all, i) => {
      const [p] = all, letter = LETTER(i);
      for (const q of all) q.letter = letter;
      return { letter, name: p.name, n: all.length, l: u.round(p.l), w: u.round(p.w), t: p.t, stock: p.stock, note: p.note, ...(p.rip && { from: p.rip }) };
    });
    const joints = steps.flatMap((s) => s.joints), screws = new Map(), nails = joints.filter((j) => j.kind === 'nail').reduce((n, j) => n + j.places.length, 0);
    for (const j of joints) if (j.kind === 'screw' || j.kind === 'pocket') { const name = screwName(j, u); screws.set(name, (screws.get(name) || 0) + j.places.length); }
    const skin = parts.filter((p) => p.stock !== 'bought').reduce((s, p) => s + 2 * (p.l * p.w + p.l * p.t + p.w * p.t), 0) / 1e6;
    const hardware = [
      ...[...screws].map(([name, n]) => ({ name, n: n + Math.ceil(n * 0.1) })), // a few more, as one always falls down
      ...(nails ? [{ name: u.inches ? 'Small nails, 1"' : 'Small nails, 25 mm', n: nails + 4 }] : []),
      ...(joints.length ? [{ name: more.outside ? 'Waterproof wood glue' : 'Wood glue', n: 1, unit: 'bottle' }] : []),
      ...this.extra, { name: 'Sandpaper, 120 and 180 grit', n: 2, unit: 'sheets each' }, { name: `${more.finish || 'Oil or varnish'}, for ${u.inches ? `${Math.ceil(skin * 10.76)} square feet` : `${Number(skin.toFixed(1))} m²`} and two coats`, n: 1 },
    ];
    const tools = ['Tape measure, pencil and square', o.wood === 'plywood' || o.wood === 'mdf' ? 'Circular saw with a guide, or have it cut in the shop' : 'Saw', 'Drill, 3 mm bit and countersink'.replace('3 mm', u.inches ? '1/8"' : '3 mm'), ...(joints.some((j) => j.kind === 'pocket') ? ['Pocket-hole jig'] : []), ...(nails ? ['Hammer'] : []), 'Two clamps', ...(more.tools || [])];
    const flat = buy(pieces, { wood: o.wood, kind: u.kind });
    steps.forEach((s, i) => (s.n = i + 1));
    return { id: more.id, title: more.title, about: more.about || '', o, u, parts, steps, pieces, buy: flat.list, waste: flat.waste, big: flat.big, hardware, tools, safety: more.safety || [], notes: more.notes || [], size: more.size || [o.w, o.h, o.d], ...(more.asks && { asks: more.asks }), wood: this.wood };
  }
}

/** The screw that goes through a board of this thickness and twice as deep into the next */
const screwFor = (deep) => [30, 35, 40, 50, 60, 70, 80, 90, 100, 120].find((v) => v >= Math.max(deep * 2.2, deep + 30)) || 120;
const INCH = [[30, '1 1/4'], [35, '1 1/4'], [40, '1 5/8'], [50, '2'], [60, '2 1/2'], [70, '2 1/2'], [80, '3'], [90, '3 1/2'], [100, '4'], [120, '5']];
const screwName = (j, u) => {
  const mm = [30, 35, 40, 50, 60, 70, 80, 90, 100, 120].reduce((a, v) => (v <= j.long + 0.5 ? v : a), 30), inch = INCH.find(([v]) => v === mm)[1];
  if (j.kind === 'pocket') return u.inches ? 'Pocket-hole screws, 1 1/4"' : 'Pocket-hole screws, 32 mm';
  return u.inches ? `Wood screws, #8 × ${inch}"` : `Wood screws, ${mm > 60 ? 5 : 4} × ${mm} mm`;
};

/** The room that a piece takes, also when it leans */
function roomOf(p) {
  if (!p.turn) return { min: p.at.map((v, i) => v - p.size[i] / 2), max: p.at.map((v, i) => v + p.size[i] / 2) };
  const m = turnBy(p.turn), all = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => turned(m, [x * p.size[0] / 2, y * p.size[1] / 2, z * p.size[2] / 2]))));
  return { min: [0, 1, 2].map((i) => p.at[i] + Math.min(...all.map((q) => q[i]))), max: [0, 1, 2].map((i) => p.at[i] + Math.max(...all.map((q) => q[i]))) };
}
/** Where two pieces lie on each other. @returns { k: across which axis, sign: which way it is from the first to the second, min, max } or null */
function touch(a, b) {
  if (a.turn || b.turn) return null;
  const [p, q] = [roomOf(a), roomOf(b)];
  let best = null;
  for (let k = 0; k < 3; k++) for (const sign of [1, -1]) {
    const gap = sign > 0 ? q.min[k] - p.max[k] : p.min[k] - q.max[k];
    if (Math.abs(gap) > NEAR) continue;
    const min = [0, 1, 2].map((i) => Math.max(p.min[i], q.min[i])), max = [0, 1, 2].map((i) => Math.min(p.max[i], q.max[i])), [i, j] = [0, 1, 2].filter((x) => x !== k), wide = (max[i] - min[i]) * (max[j] - min[j]);
    if (max[i] - min[i] < 1 || max[j] - min[j] < 1) continue;
    if (!best || wide > best.wide) { const face = sign > 0 ? p.max[k] : p.min[k]; min[k] = max[k] = face; best = { k, sign, min, max, wide }; }
  }
  return best;
}

module.exports = { Bench, touch, roomOf, screwName, LETTER };
