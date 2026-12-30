'use strict';
// The picture of a circuit on the breadboard: every hole, leg and wire where ./breadboard.js put it, seen from above, with the
// board and the modules in front of it. Wires run at right angles in lanes of their own, so that each can be followed.
//
//   draw(circuit, plan, { title, screens }) => Paint, see ../shape/paint.js
const { Paint } = require('../shape/paint');
const { where, SIZE } = require('./breadboard');
const { LEDS, rings, ohms, farads } = require('./library');

const INK = { yellow: '#f2b90f', green: '#22a04b', blue: '#2a6fdb', white: '#f4f4f2', purple: '#8b46c8', brown: '#8a5a33', pink: '#ea6aa6', teal: '#119c9c', gray: '#8d959e', lime: '#9ac11b', red: '#d92b2b', black: '#23262b', orange: '#ef7d1a' };
const RING = { black: '#1d1d1d', brown: '#7b4a21', red: '#cf2c25', orange: '#ee7a1b', yellow: '#f0cb1f', green: '#2d9b46', blue: '#2b62c4', violet: '#8344b5', grey: '#8b8f94', white: '#f3f3f3', gold: '#c49a3a', silver: '#b9bdc2' };
const dark = (hex, by = 0.62) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('')}`;

/** Corners as small arcs. */
function rounded(points, r = 9) {
  const at = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.5), out = [at[0]];
  for (let i = 1; i < at.length - 1; i++) {
    const [a, b, c] = [at[i - 1], at[i], at[i + 1]], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), d = Math.min(r, l1 / 2, l2 / 2), p = [b[0] + (a[0] - b[0]) / l1 * d, b[1] + (a[1] - b[1]) / l1 * d], q = [b[0] + (c[0] - b[0]) / l2 * d, b[1] + (c[1] - b[1]) / l2 * d];
    for (let k = 0; k <= 5; k++) { const t = k / 5; out.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]); }
  }
  out.push(at[at.length - 1]);
  return out;
}

/** The order of the lanes with the fewest crossings: each wire is [x below, x above, both below?]. */
function lanes(list) {
  const n = list.length, order = list.map((_, i) => i).sort((a, b) => list[a][0] - list[b][0]);
  const hits = (up, lo) => { // the wire in the upper lane against the one in the lower lane
    const [a, b, flat1] = list[up], [c, d, flat2] = list[lo], [l1, r1] = a < b ? [a, b] : [b, a], [l2, r2] = c < d ? [c, d] : [d, c], down = flat1 ? [a, b] : [a], high = flat2 ? [] : [d]; // a flat one goes down at both ends
    return high.filter((v) => v > l1 && v < r1).length + down.filter((v) => v > l2 && v < r2).length + (down.some((v) => high.some((w) => Math.abs(v - w) < 4)) ? 50 : 0);
  };
  let better = true;
  for (let turn = 0; better && turn < 60; turn++) { better = false; for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) { const cost = () => { let s = 0; for (let p = i; p <= k; p++) for (let q = p + 1; q <= k; q++) s += hits(order[p], order[q]); return s; }; const before = cost(); [order[i], order[k]] = [order[k], order[i]]; if (cost() < before) better = true; else [order[i], order[k]] = [order[k], order[i]]; } }
  return order; // from the uppermost lane to the lowest
}

function draw(c, plan, { title = '', screens = {} } = {}) {
  const P = plan.board === 'half' ? 28 : 22, { cols, rail } = SIZE[plan.board], used = new Set(plan.wires.flatMap((w) => [w.from, w.to]));
  const beside = plan.places.filter((x) => x.beside).map((x) => c.byId.get(x.part.toLowerCase()));

  // ----- where everything stands -----
  const items = [];
  if (c.board) {
    const b = c.board;
    items.push({ board: b, id: 'board', w: Math.max(b.top.length, b.bottom.length) + 1.4, h: b.key === 'uno' || b.key === 'mega' ? 10.5 : 7.4 });
  }
  for (const p of beside) { const n = p.lib.pins.length; items.push({ part: p, id: p.id, w: Math.max(n + 1.4, { lcd: 13, lcd2004: 14, lcdpins: 17.5, sonar: 10, l298n: 14.4, servo: 7.4, keypad: 9.4, relay: 8, stepper: 10, battery: 7, neopixel: 11, oled: 7, motor: 6.4, pump: 6.4 }[p.type] || 7), h: { keypad: 8.4, stepper: 7.6, l298n: 7.4, oled: 7.4, lcd: 7, lcd2004: 8, lcdpins: 7.4 }[p.type] || 6.6 }); }
  const under = c.board ? plan.wires.flatMap((w) => [w.from, w.to]).filter((e) => e.startsWith('board.') && !c.board.top.includes(e.slice(6))).length : 0;
  const step = 11, left = Math.max(P * 1.6, 30) + under * step, gap = P * 1.5, wide = items.reduce((n, i) => n + i.w * P + gap, left) - gap + 40, bbw = (cols + 1.6) * P;
  const sides = plan.wires.filter((w) => [w.from, w.to].some((h) => /^[+-]t/.test(h)) && [w.from, w.to].some((h) => h.includes('.') || /^[+-]b/.test(h))).length;
  const W = Math.ceil(Math.max(wide, bbw + 90 + sides * step * 2, 980)), head = title ? 64 : 24;
  const bx = Math.round((W - bbw) / 2 + P * 1.3), by = head + sides * step + P * 4.8, X = (x) => bx + x * P, Y = (y) => by + y * P, at = (h) => { const [x, y] = where(plan.board, h); return [X(x), Y(y)]; };
  const floor = Y(15.4);
  const outer = plan.wires.filter((w) => w.from.includes('.') || w.to.includes('.'));
  const lane = 12, channel = 30 + outer.length * lane, base = floor + channel;
  // Pins of what stands in front are half a step off the columns, so that no wire runs along another.
  let x = left + Math.max(0, (W - wide) / 2);
  for (const i of items) { i.x = bx + (Math.round((x - bx) / P) + 0.5 - 0.7) * P; i.y = base; x = i.x + i.w * P + gap; }
  const pinAt = (ref) => {
    const dot = ref.indexOf('.'), id = ref.slice(0, dot), pin = ref.slice(dot + 1), i = items.find((k) => k.id === id);
    if (i.board) { const t = i.board.top.indexOf(pin), k = t >= 0 ? t : i.board.bottom.indexOf(pin); return [i.x + (k + 0.7) * P, t >= 0 ? i.y : i.y + i.h * P, t < 0]; }
    const n = i.part.lib.pins.length, k = i.part.lib.pins.findIndex((q) => q.n === pin), from = Math.round((i.w - n) / 2 - 0.2) + 0.7;
    return [i.x + (from + k) * P, i.y, false];
  };
  const H = Math.ceil(base + Math.max(1, ...items.map((i) => i.h)) * P + under * step + 56);
  const p = new Paint(W, H, { background: '#ffffff' });
  const say = (tx, ty, s, o = {}) => p.text(tx, ty, s, { size: 13, fill: '#1c2430', anchor: 'middle', ...o });
  if (title) p.text(30, 40, title, { size: Math.max(15, Math.min(26, 26 * (W - 290) / p.widthOf(title, { size: 26, bold: true }))), bold: true, fill: '#17202c' });
  if (title) p.text(W - 30, 40, 'Breadboard, seen from above', { size: 15, fill: '#66707d', anchor: 'end' });

  // ----- the breadboard -----
  p.rect(X(-1.3), Y(-4.35), bbw, 19.7 * P, { r: 9, fill: '#f6f5f1', stroke: '#c9c6bd', width: 1.6 });
  p.rect(X(-1.3), Y(4.95), bbw, 1.1 * P, { fill: '#e7e4dc' });
  for (const [s, y, col] of [['+', -3.95, '#d9423a'], ['-', -2.02, '#3a63c4'], ['+', 13.05, '#d9423a'], ['-', 14.95, '#3a63c4']]) { p.line(X(-0.4), Y(y), X(cols - 0.6), Y(y), { stroke: col, width: 1.8 }); for (const q of [-0.85, cols - 0.15]) say(X(q), Y(s === '+' ? (y < 0 ? -3.5 : 13.5) : (y < 0 ? -2.5 : 14.5)) + 6, s === '+' ? '+' : '–', { size: 17, bold: true, fill: col }); }
  const hole = (h) => { const [hx, hy] = at(h), s = P * 0.17; p.rect(hx - s, hy - s, 2 * s, 2 * s, { r: 1.5, fill: '#4b4e52' }); };
  for (let k = 1; k <= cols; k++) { for (const r of 'abcdefghij') hole(r + k); }
  for (let k = 1; k <= rail; k++) for (const r of ['+t', '-t', '+b', '-b']) hole(r + k);
  for (const r of 'abcdefghij') for (const q of [-0.85, cols - 0.15]) say(X(q), at(`${r}1`)[1] + 4, r, { size: 12, fill: '#7a7f86' });

  // ----- the wires -----
  const cable = (points, color, plain) => { const line = plain ? points : rounded(points), k = INK[color], w = P * 0.2; p.path([line], { stroke: '#ffffff', width: w + 5.5, opacity: 0.75 }); p.path([line], { stroke: dark(k, color === 'white' ? 0.55 : 0.6), width: w + 2, cap: 'round' }); p.path([line], { stroke: k, width: w - 0.4, cap: 'round' }); for (const [ex, ey] of [points[0], points[points.length - 1]]) p.circle(ex, ey, P * 0.13, { fill: '#5c6168', stroke: dark(k, 0.5), width: 1 }); };
  // The way up between two columns. Where a wire goes already, the other side of the column, or close beside it.
  const ways = [], way = (col, ya, yb) => { const a = plan.around(col), lo = Math.min(ya, yb), hi = Math.max(ya, yb), free = (v) => !ways.some((w) => Math.abs(w[0] - v) < 0.25 && w[1] < hi && w[2] > lo), v = [a, ...(Math.abs(col - a) === 0.5 ? [2 * col - a] : []), a - 0.3, a + 0.3].find(free) ?? a; ways.push([v, lo, hi]); return X(v - 1); };
  const long = [], drawn = [];
  let far = 0;
  const lows = outer.flatMap((w) => [w.from, w.to]).filter((e) => e.startsWith('board.') && pinAt(e)[2]).sort((a, b) => pinAt(a)[0] - pinAt(b)[0]);
  for (const w of outer) {
    const ends = [w.from, w.to].map((h) => (h.includes('.') ? { out: true, ref: h, xy: pinAt(h) } : { xy: at(h), ref: h })).sort((a, b) => (b.out ? 1 : 0) - (a.out ? 1 : 0)), [a, z] = ends, start = [];
    let ax = a.xy[0];
    if (a.xy[2]) { const k = lows.indexOf(a.ref), brd = items[0]; const off = (k + 1) * step + 8; ax = brd.x - off; start.push([a.xy[0], a.xy[1]], [a.xy[0], a.xy[1] + off + 4], [ax, a.xy[1] + off + 4]); } else start.push([a.xy[0], a.xy[1]]);
    if (z.out) { let zx = z.xy[0]; const end = [[z.xy[0], z.xy[1]]]; if (z.xy[2]) { const k = lows.indexOf(z.ref), off = (k + 1) * step + 8; zx = items[0].x - off; end.unshift([zx, z.xy[1] + off + 4], [z.xy[0], z.xy[1] + off + 4]); } long.push({ w, x: [ax, zx], start, end, flat: true }); } else if (/^[+-]t/.test(z.ref)) { far++; const sx = X(cols + 0.3) + 6 + far * step, ty = Y(-4.4) - far * step; long.push({ w, x: [ax, sx], start, end: [[sx, ty], [z.xy[0], ty], z.xy] }); } else if ('fghij'.includes(z.ref[0])) { const sx = way(Number(z.ref.slice(1)), z.xy[1], floor); long.push({ w, x: [ax, sx], start, end: [[sx, z.xy[1]], z.xy] }); } else long.push({ w, x: [ax, z.xy[0]], start, end: [z.xy] });
  }
  const sorted = lanes(long.map((l) => [...l.x, l.flat]));
  sorted.forEach((i, k) => { const l = long[i], y = floor + 20 + k * lane; drawn.push([[...l.start, [l.x[0], y], [l.x[1], y], ...l.end], l.w]); });
  const inner = plan.wires.filter((w) => !w.from.includes('.') && !w.to.includes('.'));
  let sag = 0;
  for (const w of inner) {
    const a = at(w.from), z = at(w.to), side = (h) => (/^[+-]/.test(h) ? h[1] : 'fghij'.includes(h[0]) ? 't' : 'b');
    if (/^[+-]b/.test(w.from) && /^[+-]t/.test(w.to)) { far++; const sx = X(cols + 0.3) + 6 + far * step; drawn.push([[a, [sx, a[1]], [sx, z[1]], z], w]); } else if (/^[+-]/.test(w.to) && side(w.from) !== side(w.to)) { // to the rail on the other side: down beside the part, not over it
      const sx = way(Number(w.from.slice(1)), a[1], z[1]), jog = Y(z[1] < a[1] ? -1.45 : 12.45);
      drawn.push([[a, [sx, a[1]], ...(Math.abs(sx - z[0]) < 3 ? [[z[0], a[1]]] : [[sx, jog], [z[0], jog]]), z], w]);
    } else if (/^[a-j]/.test(w.from) && /^[a-j]/.test(w.to) && side(w.from) !== side(w.to)) { // from one half to the other: along below the rows, then up between two columns
      const [low, top] = side(w.from) === 'b' ? [a, z] : [z, a], ref = side(w.from) === 'b' ? w.to : w.from, sx = way(Number(ref.slice(1)), top[1], low[1]), y = low[1] + P * (0.42 + 0.3 * (sag++ % 2));
      drawn.push([Math.abs(sx - low[0]) < P ? [low, [sx, low[1]], [sx, top[1]], top] : [low, [low[0], y], [sx, y], [sx, top[1]], top], w]);
    } else if (a[1] === z[1]) { const between = plan.legs.map((l) => l.hole).concat(plan.wires.flatMap((o) => [o.from, o.to])).some((h) => !h.includes('.') && h !== w.from && h !== w.to && at(h)[1] === a[1] && at(h)[0] > Math.min(a[0], z[0]) && at(h)[0] < Math.max(a[0], z[0])); const out = P * (0.45 + 0.3 * (between ? sag++ % 3 : 0)) * (a[1] < Y(5) ? -1 : 1); drawn.push([between ? [a, [a[0], a[1] + out], [z[0], z[1] + out], z] : [a, z], w]); } else drawn.push([[a, z], w]);
  }
  // The parts lie on the board, long wires go under them, short ones too.
  for (const [pts, w] of drawn.filter((d) => inner.includes(d[1]))) cable(pts, w.color, pts.length === 2);
  for (const [pts, w] of drawn.filter((d) => !inner.includes(d[1]))) cable(pts, w.color);

  // The numbers of the columns stay readable where a wire comes down over them.
  for (let k = 1; k <= cols; k++) if (k === 1 || k % 5 === 0) for (const y of [-0.85, 11.85]) { const w = p.widthOf(String(k), { size: 11 }) + 6; p.rect(X(k - 1) - w / 2, Y(y) - 7, w, 14, { r: 3, fill: '#f6f5f1' }); say(X(k - 1), Y(y) + 4, String(k), { size: 11, fill: '#5f646b' }); }

  // ----- the parts on it -----
  const foot = (h) => { const [hx, hy] = at(h), s = P * 0.12; p.rect(hx - s, hy - s, 2 * s, 2 * s, { r: 1, fill: '#d5dade', stroke: '#4d5359', width: 1 }); };
  const letters = (pins, dy) => { for (const [n, h] of Object.entries(pins)) { const [hx, hy] = at(h), size = Math.min(P * 0.42, P * 0.9 * 12 / p.widthOf(n, { size: 12, bold: true })), w = p.widthOf(n, { size, bold: true }) + 3; p.rect(hx - w / 2, hy + dy - size * 0.45, w, size * 0.9, { r: 2, fill: '#f6f5f1' }); say(hx, hy + dy + size * 0.36, n, { size, bold: true, fill: '#9a2b12' }); } };
  const lead = (h, x2, y2) => { const [x1, y1] = at(h); p.line(x1, y1, x2, y2, { stroke: '#6f757c', width: 3.4, cap: 'round' }); p.line(x1, y1, x2, y2, { stroke: '#c5cad0', width: 1.8, cap: 'round' }); };
  for (const pl of plan.places.filter((q) => !q.beside)) {
    const part = c.byId.get(pl.part.toLowerCase()), { lib, type } = part, hs = Object.values(pl.pins), pts = hs.map(at), cx = pts.reduce((n, q) => n + q[0], 0) / pts.length, cy = pts.reduce((n, q) => n + q[1], 0) / pts.length, minX = Math.min(...pts.map((q) => q[0])), maxX = Math.max(...pts.map((q) => q[0])), minY = Math.min(...pts.map((q) => q[1])), maxY = Math.max(...pts.map((q) => q[1]));
    const beside2 = plan.places.some((q) => !q.beside && q !== pl && Object.values(q.pins).length === 2 && Object.values(q.pins).every((h) => Math.abs(at(h)[0] - cx - P) < 1)); // then its name stands at the left
    const tag = (s, x0 = cx + P * 0.72) => { const tx = beside2 ? 2 * cx - x0 + 9 : x0, w = p.widthOf(s, { size: 12, bold: true }); p.rect(tx - 11, cy - w / 2 - 3, 14, w + 6, { r: 3, fill: '#f6f5f1', opacity: 0.88 }); p.text(tx, cy + w / 2, s, { size: 12, bold: true, fill: '#1c2430', turn: -90 }); };
    if (lib.sits.as === 'two' && !lib.sits.flat) {
      hs.forEach((h) => lead(h, cx, cy));
      if (type === 'resistor') {
        const w = P * 0.36, h = P * 1.25;
        p.rect(cx - w, cy - h, 2 * w, 2 * h, { r: w * 0.7, fill: '#e3c491', stroke: '#9b7c46', width: 1.3 });
        rings(part.value).forEach((col, i) => p.rect(cx - w + 0.7, cy + (i === 3 ? h * 0.62 : -h * 0.72 + i * h * 0.38) - 2.4, 2 * w - 1.4, 4.8, { fill: RING[col] }));
        tag(`${part.id} ${ohms(part.value)}`);
      } else if (type === 'capacitor') {
        if (part.polar) { const r = P * 0.95; p.circle(cx, cy, r, { fill: '#25364f', stroke: '#101a28', width: 1.5 }); p.circle(cx, cy, r * 0.68, { fill: '#c7ccd2' }); const m = at(pl.pins['-'])[1] > cy ? 1 : -1; say(cx, cy + m * r * 0.84 + 4.5, '–', { size: 14, bold: true, fill: '#ffffff' }); } else p.circle(cx, cy, P * 0.62, { fill: '#e0912f', stroke: '#95591a', width: 1.4 });
        tag(`${part.id} ${farads(part.value)}`, cx + P * (part.polar ? 1.3 : 1));
      } else if (type === 'diode') { const w = P * 0.32, h = P * 0.95, k = at(pl.pins.K)[1] > cy ? 1 : -1; p.rect(cx - w, cy - h, 2 * w, 2 * h, { r: 3, fill: '#2b2d31', stroke: '#111111', width: 1.2 }); p.rect(cx - w, cy + k * h * 0.62 - 3, 2 * w, 6, { fill: '#d6d9dd' }); tag(`${part.id} ${part.name}`); } else if (type === 'ldr') { p.circle(cx, cy, P * 0.72, { fill: '#d9b06a', stroke: '#8c6a2f', width: 1.5 }); for (let i = -2; i <= 2; i++) p.line(cx - P * 0.42, cy + i * P * 0.2, cx + P * 0.42, cy + i * P * 0.2, { stroke: '#a33d22', width: 2 }); tag(`${part.id} LDR`, cx + P * 1.05); } else { p.circle(cx, cy, P * 0.5, { fill: '#2f3338', stroke: '#111111', width: 1.4 }); tag(`${part.id} NTC 10k`, cx + P * 0.85); }
    } else if (type === 'buzzer') { p.circle(cx, cy, P * 2.3, { fill: '#26292d', stroke: '#0d0e10', width: 1.6 }); p.circle(cx, cy, P * 0.42, { fill: '#0b0c0d' }); const k = at(pl.pins['+'])[1] > cy ? 1 : -1; say(cx - P * 0.62, cy + k * P * 1.45 + 7, '+', { size: 19, bold: true, fill: '#ffffff' }); say(cx + P * 1.3, cy + 4, part.id, { size: 12, bold: true, fill: '#ffffff' }); hs.forEach(foot); } else if (type === 'led') {
      const [ax] = at(pl.pins.A), [zx] = at(pl.pins.C), col = LEDS[part.color][1], r = P * 0.98;
      hs.forEach((h) => lead(h, cx, cy));
      p.circle(cx, cy, r, { fill: col, stroke: dark(col, 0.66), width: 1.8 });
      const flat = zx > ax ? 1 : -1; // the flat side of the rim marks the cathode
      p.line(cx + flat * r * 0.86, cy - r * 0.5, cx + flat * r * 0.86, cy + r * 0.5, { stroke: dark(col, 0.5), width: 4 });
      p.circle(cx - r * 0.3, cy - r * 0.32, r * 0.24, { fill: '#ffffff', opacity: 0.75 });
      hs.forEach(foot);
      p.circle(ax - P * 0.45, cy - P * 0.82, 7, { fill: '#f6f5f1' }); say(ax - P * 0.45, cy - P * 0.82 + 5, '+', { size: 15, bold: true, fill: '#b3261e' });
      p.text(ax + P * 0.5, Y(-1.35) + 5, part.id, { size: 12, bold: true, fill: '#1c2430', anchor: 'end' });
    } else if (type === 'button') { p.rect(cx - P * 1.25, cy - P * 1.18, P * 2.5, P * 2.36, { r: 4, fill: '#3a3e44', stroke: '#17191c', width: 1.5 }); p.circle(cx, cy, P * 0.8, { fill: '#c8413a', stroke: '#7d221d', width: 1.6 }); for (const [hx, hy] of pts) p.rect(hx - 3, hy - 3, 6, 6, { fill: '#c5cad0' }); say(cx, cy + 5, part.id, { size: 13, bold: true, fill: '#ffffff' }); } else if (lib.sits.as === 'dip') {
      const seven = type === '7segment', pad = seven ? P * 0.75 : -P * 0.32;
      if (seven) { p.rect(minX - P * 0.45, minY - pad, maxX - minX + P * 0.9, maxY - minY + 2 * pad, { r: 4, fill: '#23262a', stroke: '#0c0d0e', width: 1.5 }); const s = P * 1.2, sx = cx - P * 0.2; for (const q of [[[-1, -2], [1, -2]], [[1, -2], [1, 0]], [[1, 0], [1, 2]], [[-1, 2], [1, 2]], [[-1, 0], [-1, 2]], [[-1, -2], [-1, 0]], [[-1, 0], [1, 0]]]) p.line(sx + q[0][0] * s * 0.62, cy + q[0][1] * s * 0.62, sx + q[1][0] * s * 0.62, cy + q[1][1] * s * 0.62, { stroke: '#e8483f', width: 7, cap: 'round' }); p.circle(sx + s * 1.05, cy + s * 1.24, 4.5, { fill: '#e8483f' }); say(maxX - 4, cy + 4, part.id, { size: 12, bold: true, fill: '#ffffff' }); for (const [n, h] of Object.entries(pl.pins)) { const [hx, hy] = at(h); foot(h); say(hx, hy + (hy < cy ? P * 0.56 : -P * 0.3), n.replace(/^COM.*/, 'com').replace(/^DP$/, 'dp'), { size: P * 0.4, bold: true, fill: '#f3d67a' }); } } else {
        for (const [hx, hy] of pts) p.line(hx, hy, hx, cy, { stroke: '#aeb4ba', width: 6 });
        p.rect(minX - P * 0.45, minY - pad, maxX - minX + P * 0.9, maxY - minY + 2 * pad, { r: 3, fill: '#2a2d31', stroke: '#101113', width: 1.5 });
        p.arc(minX - P * 0.45, cy, P * 0.28, -90, 90, { fill: '#55595f' });
        p.circle(minX, maxY + pad - P * 0.3, 3.2, { fill: '#dfe3e7' });
        say(cx, cy + 5, `${part.id}  ${part.name}`, { size: 14, bold: true, fill: '#ffffff' });
      }
    } else if (type === 'pot') { p.rect(minX - P * 0.8, minY - P * 1.55, maxX - minX + P * 1.6, P * 3.1, { r: 5, fill: '#2f62b3', stroke: '#17386d', width: 1.6 }); p.circle(cx, cy, P * 1.08, { fill: '#e9edf2', stroke: '#8f98a3', width: 1.4 }); p.line(cx, cy, cx + P * 0.62, cy - P * 0.62, { stroke: '#4a525c', width: 5, cap: 'round' }); say(cx, cy + P * 1.4, `${part.id}  ${ohms(part.value)}`, { size: 11, bold: true, fill: '#ffffff' }); } else if (type === 'rgb') { hs.forEach((h) => lead(h, cx, cy)); p.circle(cx, cy, P * 1.08, { fill: '#eef2f8', stroke: '#8a94a3', width: 1.6 }); [['#e5342b', -90], ['#2fae4a', 30], ['#2f6fe0', 150]].forEach(([col, a]) => p.circle(cx + Math.cos(a * Math.PI / 180) * P * 0.4, cy + Math.sin(a * Math.PI / 180) * P * 0.4, P * 0.26, { fill: col })); Object.entries(pl.pins).forEach(([n, h]) => { const [hx, hy] = at(h); say(hx, hy - P * 1.32, n === 'COM' ? 'com' : n, { size: 10.5, bold: true, fill: '#1c2430' }); }); p.text(maxX + P * 0.6, cy - P * 0.4, part.id, { size: 12, bold: true, fill: '#1c2430' }); } else if (type === 'switch') { p.rect(minX - P * 0.6, cy - P * 0.8, maxX - minX + P * 1.2, P * 1.6, { r: 3, fill: '#c7ccd2', stroke: '#6d747c', width: 1.5 }); p.rect(minX - P * 0.2, cy - P * 0.64, maxX - minX + P * 0.4, P * 0.36, { r: 2, fill: '#6d747c' }); p.rect(minX - P * 0.1, cy - P * 0.7, P * 0.95, P * 0.46, { r: 2, fill: '#26292d' }); hs.forEach(foot); say(cx, cy + P * 0.66, part.id, { size: P * 0.42, bold: true }); } else if (type === 'mosfet') { // Thin, as from above, so that the legs and the holes beside them stay visible. The tab is at the back when the writing looks at you.
      const x0 = minX - P * 0.75, w = maxX - minX + P * 1.5, y0 = cy - P * 0.82, room = P > 24;
      hs.forEach((h) => { lead(h, at(h)[0], cy - P * 0.3); foot(h); });
      p.rect(x0, y0, w, P * 0.17, { fill: '#b6bcc3', stroke: '#6d747c', width: 1 });
      p.rect(x0, y0 + P * 0.17, w, P * 0.45, { r: 2, fill: '#26292d', stroke: '#0d0e10', width: 1.2 });
      if (room) say(cx, y0 + P * 0.535, `${part.id} ${part.name}`, { size: 10.5, bold: true, fill: '#ffffff' }); else p.text(x0 + w + 4, y0 + P * 0.6, `${part.id} ${part.name}`, { size: 11, bold: true, fill: '#1c2430' });
      if (room) p.text(x0 + w + 3, y0 + 5, 'tab', { size: 9.5, fill: '#66707d' });
      letters(pl.pins, P * 0.5);
    } else { // TO-92: the flat side with the writing looks down
      const rx = (maxX - minX) / 2 + P * 0.42, ry = P * 0.62, line = [], y0 = cy - P * 0.2;
      hs.forEach((h) => { lead(h, at(h)[0], y0); foot(h); });
      for (let a = 180; a <= 360; a += 12) line.push([cx + Math.cos(a * Math.PI / 180) * rx, y0 + Math.sin(a * Math.PI / 180) * ry]);
      p.path([line], { fill: '#2a2d31', stroke: '#0d0e10', width: 1.4, close: true });
      say(cx, y0 - P * 0.13, part.id, { size: P * 0.4, bold: true, fill: '#ffffff' });
      p.text(cx + rx + 4, y0 - 2, part.name || '', { size: 11, bold: true, fill: '#1c2430' });
      letters(pl.pins, P * 0.5);
    }
  }

  // ----- what stands in front -----
  const pinRow = (i, names, y, below, mark) => names.forEach((n, k) => {
    if (!n) return;
    const [hx] = below === 'part' ? pinAt(`${i.id}.${n}`) : [i.x + (k + 0.7) * P], on = mark(n), s = P * 0.2, dir = below === true ? -1 : 1;
    p.rect(hx - s, y - s, 2 * s, 2 * s, { r: 1.5, fill: on ? '#f3d67a' : i.board && i.board.cpu !== 'avr' ? '#6a727c' : '#3a3f45', stroke: on ? '#8a6a14' : '#24272b', width: 1 });
    const size = P > 24 ? 13 : 11.5, t = n.replace(/^GND\.\d+$/, 'GND').replace(/_/g, ' '), w = p.widthOf(t, { size, bold: on });
    if (/^[+-]$/.test(t)) { say(hx, y + s + 19, t === '-' ? '–' : '+', { size: 20, bold: true, fill: i.light ? '#1c2430' : '#ffffff' }); return; }
    p.text(hx + size * 0.36, dir > 0 ? y + s + 7 + w : y - s - 7, t, { size, bold: on, fill: i.light ? '#1c2430' : '#ffffff', turn: -90, opacity: on ? 1 : 0.72 });
  });
  for (const i of items) {
    const w = i.w * P, h = i.h * P, mid = i.x + w / 2, bottom = i.y + h;
    if (i.board) {
      const b = i.board, right = b.key === 'esp32';
      p.rect(i.x, i.y - P * 0.5, w, h + P, { r: 10, fill: b.look, stroke: dark(b.look), width: 2 });
      const usbW = P * 2, ux = right ? i.x + w - usbW * 0.72 : i.x - usbW * 0.28;
      p.rect(ux, i.y + h / 2 - P * 1.1, usbW, P * 2.2, { r: 3, fill: '#c9ced4', stroke: '#7b828a', width: 1.5 });
      say(ux + usbW / 2, i.y + h / 2 + 5, 'USB', { size: 12, bold: true, fill: '#4a525c' });
      const chip = P * (b.cpu === 'avr' ? 4.4 : 3.2), ch = P * 1.5, qx = mid + P * (right ? -5.4 : 2.6);
      if (b.key !== 'nano') p.rect(qx, i.y + h / 2 - ch / 2, chip, ch, { r: 3, fill: '#1f2226', stroke: '#0c0d0f', width: 1.2 });
      if (b.key !== 'nano') say(qx + chip / 2, i.y + h / 2 + 4, { avr: b.key === 'mega' ? 'ATmega2560' : 'ATmega328P', esp32: 'ESP32', rp2040: 'RP2040' }[b.cpu], { size: 11, fill: '#c9ced4' });
      say(b.key === 'nano' ? mid : right ? mid + P * 2.2 : mid - P * 2.4, i.y + h / 2 + 7, b.name, { size: P * 0.78, bold: true, fill: '#ffffff' });
      pinRow(i, b.top, i.y, false, (n) => used.has(`board.${n}`));
      pinRow(i, b.bottom, bottom, true, (n) => used.has(`board.${n}`));
      continue;
    }
    const { part } = i, { type, lib } = part, tone = { lcd: '#1d7a4a', lcd2004: '#1d7a4a', lcdpins: '#1d7a4a', sonar: '#1c5fa8', servo: '#2f6fc9', motor: '#c7ccd2', pump: '#c7ccd2', battery: '#2e3238', relay: '#1c5fa8', relaycoil: '#1f7fc4', dht11: '#3c8fd6', dht22: '#f1f3f5', oled: '#1f3f7a', pir: '#1d7a4a', l298n: '#b23a30', stepper: '#1d7a4a', keypad: '#24282d', neopixel: '#23272c', joystick: '#8d2a24' }[type] || '#24507f';
    i.light = ['#c7ccd2', '#f1f3f5'].includes(tone);
    p.rect(i.x, i.y - P * 0.5, w, h + P * 0.5, { r: 9, fill: tone, stroke: dark(tone, 0.7), width: 2 });
    const longest = Math.max(...lib.pins.map((q) => p.widthOf(q.n, { size: P > 24 ? 13 : 11.5, bold: true }))) + P * 0.2 + 12, y0 = i.y + longest, room2 = bottom - y0, ink = i.light ? '#1c2430' : '#ffffff';
    const label = (lib.name.replace(/ \d+ ?V$/, '').length * P * 0.3 < w ? lib.name : part.name || lib.name), one = `${part.id}`, size = Math.min(14, 14 * (w - 12) / p.widthOf(label, { size: 14 }));
    say(mid, bottom - 10, label, { size, fill: ink });
    say(mid, bottom - 28, one, { size: 15, bold: true, fill: ink });
    const box = { y: y0 + 2, h: room2 - 48 };
    if (/^lcd/.test(type) || type === 'oled') {
      const text = (screens[part.id] || '').split('\n').map((l) => l.trimEnd()), oled = type === 'oled', sw = w - P * 1.2, sh = Math.max(34, box.h), fs = oled ? 11 : Math.min(17, sw / (type === 'lcd2004' ? 13 : 10.4));
      p.rect(mid - sw / 2, box.y, sw, sh, { r: 3, fill: oled ? '#07090c' : '#b9d432', stroke: '#1b2a12', width: 2 });
      const shown = text.filter((l, k) => (oled ? l : k < (type === 'lcd2004' ? 4 : 2)));
      shown.slice(0, 4).forEach((l, k) => p.text(mid - sw / 2 + 8, box.y + (sh / (Math.min(4, shown.length) + 0.4)) * (k + 0.85), l, { size: Math.min(fs, sh / shown.length * 0.75), bold: !oled, fill: oled ? '#7fd3ff' : '#22300a' }));
    } else if (type === 'sonar') { const r = Math.min(box.h / 2 + 6, P * 1.75); for (const s of [-1, 1]) { p.circle(mid + s * w * 0.3, box.y + box.h / 2, r, { fill: '#c5cbd2', stroke: '#6d757e', width: 2 }); p.circle(mid + s * w * 0.3, box.y + box.h / 2, r * 0.62, { fill: '#59616a' }); } } else if (type === 'servo') { p.circle(mid, box.y + box.h / 2, Math.min(P * 0.8, box.h * 0.5), { fill: '#1d4a8f' }); p.line(mid, box.y + box.h / 2, mid + P * 1.9, box.y + box.h / 2 - P * 0.7, { stroke: '#f2f4f6', width: 10, cap: 'round' }); p.circle(mid, box.y + box.h / 2, 3.5, { fill: '#59616a' }); } else if (type === 'motor' || type === 'pump') { p.circle(mid, box.y + box.h / 2, Math.min(P * 1.1, box.h * 0.6), { fill: '#f7f8f9', stroke: '#59616a', width: 2 }); say(mid, box.y + box.h / 2 + 8, 'M', { size: 22, bold: true }); } else if (type === 'battery') { say(mid, box.y + box.h / 2 + 9, `${Number(part.value.toFixed(1))} V`, { size: 26, bold: true, fill: '#f0b93a' }); } else if (type === 'relay' || type === 'relaycoil') { p.rect(mid - P * 1.6, box.y, P * 3.2, Math.max(26, box.h), { r: 3, fill: '#1f7fc4', stroke: '#0f4a76', width: 1.5 }); say(mid, box.y + box.h / 2 + 5, 'RELAY', { size: 12, bold: true, fill: '#ffffff' }); } else if (/^dht/.test(type)) { for (let k = 0; k < 4; k++) for (let q = 0; q < 5; q++) p.rect(mid - P * 1.55 + q * P * 0.66, box.y + k * box.h / 4, P * 0.42, box.h / 4 - 4, { r: 1.5, fill: i.light ? '#b8bfc7' : '#1f5e97' }); } else if (type === 'pir') { p.arc(mid, box.y + box.h, Math.min(P * 1.7, box.h), 180, 360, { fill: '#f1f3f5', stroke: '#aab2ba', width: 1.5, close: true }); } else if (type === 'neopixel') { const n = Math.min(8, part.count); for (let k = 0; k < n; k++) { const hue = [['#e5342b'], ['#f2902a'], ['#f2d31a'], ['#2fae4a'], ['#22b5b5'], ['#2f6fe0'], ['#8d4fd0'], ['#ee6fa8']][k][0], s = Math.min(box.h, w / n - 8); p.rect(i.x + (k + 0.5) * w / n - s / 2, box.y + (box.h - s) / 2, s, s, { r: 2, fill: '#f1f3f5' }); p.circle(i.x + (k + 0.5) * w / n, box.y + box.h / 2, s * 0.32, { fill: hue }); } } else if (type === 'keypad') { const s = Math.min((box.h + 4) / 4, w / 5); [...'123A456B789C*0#D'].forEach((k, q) => { const kx = mid + (q % 4 - 1.5) * s * 1.3, ky = box.y + (Math.floor(q / 4) + 0.5) * s; p.rect(kx - s * 0.55, ky - s * 0.42, s * 1.1, s * 0.84, { r: 2, fill: q % 4 === 3 ? '#c8413a' : '#2f6fc9' }); say(kx, ky + s * 0.28, k, { size: s * 0.7, bold: true, fill: '#ffffff' }); }); } else if (type === 'stepper') { p.circle(mid, box.y + box.h / 2, Math.min(P * 1.6, box.h * 0.6), { fill: '#c7ccd2', stroke: '#6d757e', width: 2 }); p.circle(mid, box.y + box.h / 2 - 8, 6, { fill: '#e0b43a', stroke: '#8a6a14', width: 1.5 }); }
    pinRow(i, lib.pins.map((q) => q.n), i.y, 'part', (n) => used.has(`${part.id}.${n}`));
  }
  return p;
}

module.exports = { draw, rounded, INK };
