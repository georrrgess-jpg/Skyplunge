'use strict';
// A pretend Tinkercad for the planner in src/main/craft/tinkercad. It knows nothing of the planner's own tables: the breadboards
// are written down as they stand in Fritzing's part files (in the units of those drawings), the Uno as in KiCad's footprint (in mm).

const span = (n, first, step) => Array.from({ length: n }, (_, i) => first + i * step);
const DRAWN = {
  // rows from the top: j … a; rails: the four lines at the edges
  small: { step: 9, cols: 30, x: 13.65, rows: { j: 45, i: 54, h: 63, g: 72, f: 81, e: 108, d: 117, c: 126, b: 135, a: 144 }, rail: { n: 25, x: 31, t: [9, 18], b: [171, 180] }, size: [292.4, 189] },
  mini: { step: 7.2, cols: 17, x: 11.822, rows: { j: 19.857, i: 27.057, h: 34.257, g: 41.457, f: 48.657, e: 70.257, d: 77.457, c: 84.657, b: 91.857, a: 99.057 }, size: [138.8, 118.9] },
  full: { step: 7.2, cols: 63, x: 10.92, rows: { j: 36, i: 43.2, h: 50.4, g: 57.6, f: 64.8, e: 86.4, d: 93.6, c: 100.8, b: 108, a: 115.2 }, rail: { n: 50, x: 25.333, t: [7.2, 14.4], b: [136.8, 144] }, size: [468.2, 151.2] },
};
const UNO_MM = {
  ioref: [2.54, 48.26], reset: [5.08, 48.26], '3v3': [7.62, 48.26], '5v': [10.16, 48.26], gnd2: [12.7, 48.26], gnd3: [15.24, 48.26], vin: [17.78, 48.26],
  a0: [22.86, 48.26], a1: [25.4, 48.26], a2: [27.94, 48.26], a3: [30.48, 48.26], a4: [33.02, 48.26], a5: [35.56, 48.26],
  0: [35.56, 0], 1: [33.02, 0], 2: [30.48, 0], 3: [27.94, 0], 4: [25.4, 0], 5: [22.86, 0], 6: [20.32, 0], 7: [17.78, 0],
  8: [13.72, 0], 9: [11.18, 0], 10: [8.64, 0], 11: [6.1, 0], 12: [3.56, 0], 13: [1.02, 0], gnd1: [-1.52, 0], aref: [-4.06, 0], sda: [-6.6, 0], scl: [-9.14, 0],
};

/** All holes of a board as [name, x, y], in hole distances. @param plusOuter which line of a rail is red  @param slip where the rails begin, beside what is drawn */
function drawn(kind, { plusOuter = [true, false], slip = 0 } = {}) {
  const d = DRAWN[kind], out = [];
  for (const [row, y] of Object.entries(d.rows)) span(d.cols, d.x, d.step).forEach((x, i) => out.push([`${row}${i + 1}`, x / d.step, y / d.step]));
  if (d.rail) for (const [k, side] of ['t', 'b'].entries()) for (const [line, y] of d.rail[side].entries()) {
    const outer = side === 't' ? line === 0 : line === 1, sign = outer === plusOuter[k] ? '+' : '-';
    for (let n = 1; n <= d.rail.n; n++) out.push([`${sign}${side}${n}`, d.rail.x / d.step + slip + (n - 1) + Math.floor((n - 1) / 5), y / d.step]);
  }
  return out;
}
const uno = () => Object.entries(UNO_MM).map(([n, [x, y]]) => [`uno.${n}`, x / 2.54, y / 2.54]);

/** Numbers that look random and are the same in every run. */
function dice(seed) {
  let a = seed >>> 0;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}

/** Lays holes on the canvas: enlarged, turned, moved. @returns Map name => [x, y] in pixels */
function lay(holes, { pitch, turn = 0, at: [ox, oy], mirrored = false }) {
  const r = (turn * Math.PI) / 180, out = new Map();
  for (const [n, x0, y] of holes) {
    const x = mirrored ? -x0 : x0;
    out.set(n, [ox + pitch * (x * Math.cos(r) - y * Math.sin(r)), oy + pitch * (x * Math.sin(r) + y * Math.cos(r))]);
  }
  return out;
}

/** What a click hits: { name: the nearest hole, inside: whether it lands in the hole itself, which is half a distance wide } */
function hit(map, [x, y], pitch) {
  let name = '', best = Infinity;
  for (const [n, p] of map) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < best) (best = d), (name = n); }
  return { name: best < pitch / 2 ? name : '', inside: best <= pitch / 4, off: best };
}

/**
 * A pretend workplane that does what the typed steps say, word by word.
 * @returns [{ name, shape, size, lo: [x, y, z], turn, hole }] and which of them ended in one piece
 */
function build(steps) {
  const things = [];
  let sel = null, copy = null, bed = 200, ruler = false;
  const size = (t) => { // the box around it, turned in quarters only
    let [l, w, h] = t.size;
    for (const [axis, deg] of t.turn) if (Math.round(deg / 90) % 2) [l, w, h] = axis === 'x' ? [l, h, w] : axis === 'y' ? [h, w, l] : [w, l, h];
    return [l, w, h];
  };
  const shown = () => things.filter((t) => !t.hidden);
  for (const { do: line } of steps) for (const part of line.split(/;\s*/)) {
    let m;
    if ((m = /^add (.+)$/.exec(part))) things.push((sel = { shape: m[1], size: [20, 20, 20], lo: [bed / 2 - 10, bed / 2 - 10, 0], turn: [], hole: false })), (copy = null);
    else if ((m = /^type length ([\d.]+), width ([\d.]+), height ([\d.]+)(.*)$/.exec(part))) sel.size = m.slice(1, 4).map(Number), (sel.params = m[4]);
    else if ((m = /^turn ([xyz]) (-?[\d.]+)$/.exec(part))) {
      const was = size(sel), mid = sel.lo.map((v, i) => v + was[i] / 2);
      sel.turn = [...sel.turn, [m[1], Number(m[2])]];
      size(sel).forEach((v, i) => (sel.lo[i] = mid[i] - v / 2));
    } else if ((m = /^type left (-?[\d.]+), front (-?[\d.]+), up (-?[\d.]+)$/.exec(part))) {
      if (!ruler) throw new Error('no ruler');
      const to = m.slice(1, 4).map(Number);
      if (copy) copy.step = to.map((v, i) => v - sel.lo[i]);
      sel.lo = to;
    } else if (part === 'key h') sel.hole = true;
    else if ((m = /^key ctrl\+d(?: x(\d+))?$/.exec(part))) for (let i = 0; i < Number(m[1] || 1); i++) {
      const step = copy?.step;
      sel = { ...sel, lo: sel.lo.map((v, k) => v + (step ? step[k] : 0)), turn: [...sel.turn] };
      things.push(sel);
      copy = { step };
    } else if (part === 'key r') ruler = true;
    else if (part === 'key ctrl+a') sel = shown();
    else if (part === 'key ctrl+g') {
      const id = Symbol('group'), was = sel.map((t) => t.group).filter(Boolean);
      for (const t of things) if (sel.includes(t) || was.includes(t.group)) (t.group = id), (t.cuts = t.hole ? sel.filter((s) => !s.hole).length : 0);
    } else if (part === 'key ctrl+h') for (const t of sel.length ? sel : [sel]) t.hidden = true;
    else if (part === 'key ctrl+shift+h') for (const t of things) t.hidden = false;
    else if ((m = /^set Width: (\d+), Length: (\d+)$/.exec(part))) bed = Math.max(Number(m[1]), Number(m[2]));
    else if (!/^(?:press Edit Grid|press Update Grid|click the front left corner|key f$)/.test(part)) throw new Error(`nobody could do “${part}”`);
  }
  return things.map((t) => ({ ...t, box: size(t) }));
}

module.exports = { DRAWN, drawn, uno, dice, lay, hit, build };
