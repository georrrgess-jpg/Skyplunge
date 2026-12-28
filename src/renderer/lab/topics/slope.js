// The slope of a line: a mountain track over squared paper, a hill on which it changes, and the hill from very close.
import { alpha, clamp, dice, mix, tone } from '../paint.js';
import { hills, sky, tree } from '../scenery.js';

const TOPS = [[4.6, 1.75, 3.7], [8.6, 1.0, 1.9]]; // where, how wide, how high
const hill = (x) => 0.7 + TOPS.reduce((n, [a, w, h]) => n + h * Math.exp(-(((x - a) / w) ** 2)), 0);
const slant = (x) => TOPS.reduce((n, [a, w, h]) => n - (2 * h * (x - a) * Math.exp(-(((x - a) / w) ** 2))) / w ** 2, 0);
export function sim(v) {
  const step = (hill(v.at + v.run) - hill(v.at)) / v.run, steep = slant(v.at);
  return { at: (t) => ({ v, t, out: { rise: v.m * v.run, grade: 100 * v.m, tilt: (Math.atan(v.m) * 180) / Math.PI, y: v.m * v.at + v.b, steep, step, off: Math.abs(step - steep) } }) };
}
const U = 112, X0 = 240, Y0 = 740, X = (x) => X0 + x * U, Y = (y) => Y0 - y * U;
export const cover = { v: { m: 0.45, at: 4.2, b: 0.8 }, frame: { x: 780, y: 470, w: 1300 } };
export const drags = {
  line: [{ var: 'at', dir: 'x', name: 'The car', at: (m) => [X(m.v.at), Y(m.out.y) - 30], to: (x) => clamp((x - X0) / U, 0, 10) }, { var: 'm', dir: 'y', name: 'Slope', at: (m) => [X(10), clamp(Y(m.v.m * 10 + m.v.b), 60, 850)], to: (x, y, v) => ((Y0 - y) / U - v.b) / 10 }],
  curve: [{ var: 'at', dir: 'x', name: 'The car', at: (m) => [X(m.v.at), Y(hill(m.v.at)) - 30], to: (x) => clamp((x - X0) / U, 0, 10) }],
};
const spot = (m, f, q = 0) => [X(m.v.at + m.v.run * q), Y(f(m.v.at + m.v.run * q))];
export const follow = {
  line: { car: (m) => [X(m.v.at), Y(m.out.y) - 30], over: (m) => [X(m.v.at + m.v.run / 2), Y(m.out.y)], up: (m) => [X(m.v.at + m.v.run), Y(m.out.y + m.out.rise / 2)] },
  curve: { touch: (m) => spot(m, hill), cross: (m) => spot(m, hill, 1), lens: (m) => spot(m, hill) },
};

function squares(k, on) {
  const { c } = k, v = k.view, col = k.dark ? '#cdd8ff' : '#24427a';
  if (on) { for (let x = Math.ceil((v.x0 - X0) / U); X(x) < v.x1; x++) k.way([[X(x), v.y0], [X(x), v.y1]]).line(alpha(col, x ? 0.16 : 0), -1); for (let y = Math.ceil((Y0 - v.y1) / U); Y(y) > v.y0; y++) k.way([[v.x0, Y(y)], [v.x1, Y(y)]]).line(alpha(col, y ? 0.16 : 0), -1); }
  k.way([[X(0), v.y0], [X(0), v.y1]]).line(alpha(col, 0.62), -2); k.way([[v.x0, Y(0)], [v.x1, Y(0)]]).line(alpha(col, 0.62), -2);
  for (let x = 1; x <= 10; x++) k.text(String(x), X(x), Y(0) + 20, { s: 12, w: 650, col: k.dark ? '#dfe5f6' : c.ink }); for (let y = 1; y <= 6; y++) k.text(String(y), X(0) - 18, Y(y), { s: 12, w: 650, col: k.dark ? '#dfe5f6' : c.ink });
}
/** The land under a track. @param f its height */
function ground(k, f, seed) {
  const { c, g } = k, v = k.view, pts = []; for (let x = v.x0 - 30; x <= v.x1 + 30; x += 12) pts.push([x, Y(f((x - X0) / U)) + 13]);
  const body = () => k.way([...pts, [v.x1 + 30, v.y1 + 40], [v.x0 - 30, v.y1 + 40]], true), l = g.createLinearGradient(0, 200, 0, 900); l.addColorStop(0, mix(c.leaf, k.dark ? '#24503c' : '#bfe0a4', 0.35)); l.addColorStop(1, mix(c.leaf2, k.dark ? '#16281f' : '#8cc48a', 0.45));
  body().fill(l); body().within(() => { for (let j = 1; j < 9; j++) k.way(pts.map(([x, y], i) => [x, y + j * 62 + 9 * Math.sin(i / 7 + j * 2)])).line(alpha(c.shade, k.dark ? 0.13 : 0.06), 20); });
  k.way(pts).line(tone(c.leaf2, 0.1), 7);
  for (let i = 0; i < 9; i++) { const x = -1.6 + i * 1.62 + dice(i + seed) * 0.7; k.dim(0.92, () => tree(k, X(x), Y(f(x)) + 62 + dice(i + seed + 3) * 74, 50 + 20 * dice(i), i + seed)); }
}
function track(k, f, turn) {
  const { c } = k, v = k.view, at = (x, d) => { const a = turn(x); return [X(x) + Math.sin(a) * d, Y(f(x)) + Math.cos(a) * d]; }, from = (v.x0 - X0) / U - 0.2, to = (v.x1 - X0) / U + 0.2, rail = [];
  for (let x = Math.floor(from * 6) / 6; x < to; x += 1 / 6) { const [px, py] = at(x, 10); k.at(px, py, -turn(x), () => k.rect(-5, -5, 10, 12, 2).fill(tone(c.wood, -0.3))); }
  for (let x = from; x < to; x += 0.08) rail.push(at(x, 3)); k.tube(rail, 9, c.steel);
}
/** A red car as on a mountain railway: it leans with the track, its seats stay level. */
function car(k, x, y, a, clock) {
  const { c } = k; k.at(x, y, -a, () => {
    k.shadow(0, 6, 66, 8, 0.4);
    for (const w of [-32, 32]) { k.ball(w, -9, 11, c.lead); k.at(w, -9, clock * 2, () => k.way([[-7, 0], [7, 0]]).line(c.steel, 2.4).way([[0, -7], [0, 7]]).line(c.steel, 2.4)); }
    k.box(-56, -64, 112, 48, 10, c.red, { up: 0.24, down: 0.28 }); k.rect(-56, -34, 112, 7).fill('#f6ead0'); k.box(-62, -73, 124, 12, 6, tone(c.red, -0.3)); for (let i = 0; i < 4; i++) k.rect(-47 + i * 25, -57, 19, 19, 4).solid(k.dark ? '#ffe2a0' : '#cfeaf8', [-47 + i * 25, -57, 19, 19], { edge: 0.5 });
  });
}
const wide = (n) => String(Number(n.toFixed(2)));

function line(k, m, s) {
  const { c } = k, f = (x) => m.v.m * x + m.v.b, a = Math.atan(m.v.m), v = m.v, day = k.dark ? 0.08 : 1, y = f(v.at), end = [X(v.at + v.run), Y(f(v.at + v.run))], here = [X(v.at), Y(y)], up = m.out.rise;
  sky(k, 900, { day, sun: [150, 110, 34], stars: 46 }); hills(k, 700, 260, 1.2, mix('#1e2a4c', '#cfe0ea', day)); hills(k, 780, 170, 3.9, mix('#1b3040', '#bcd8cc', day));
  ground(k, f, 4); squares(k, s.show.grid); track(k, f, () => a);
  // The same step again and again: always as high
  if (Math.abs(up) > 0.04 && v.run >= 0.4) for (let i = -12; i < 12; i++) { const x = v.at + i * v.run; if (!i || x < 0 || x + v.run > 10.4) continue; k.way([[X(x), Y(f(x))], [X(x + v.run), Y(f(x))], [X(x + v.run), Y(f(x + v.run))]]).line(alpha(k.dark ? '#ffffff' : c.ink, 0.34), -1.8, [5, 5]); }
  k.way([here, [end[0], here[1]], end], true).fill(alpha(c.gold, k.dark ? 0.3 : 0.34)); k.way([here, [end[0], here[1]]]).line(k.dark ? '#ffd76a' : '#b87a00', -6); k.way([[end[0], here[1]], end]).line(c.coral, -6);
  const side = up >= 0 ? 1 : -1; k.text(`${wide(v.run)} across`, (here[0] + end[0]) / 2, here[1] + side * 26, { s: 16, w: 700, col: c.gold }); if (Math.abs(up) > 0.02) k.text(`${wide(Math.abs(up))} ${up > 0 ? 'up' : 'down'}`, end[0] + 14, (here[1] + end[1]) / 2, { s: 16, w: 700, col: c.coral, align: 'left' });
  car(k, here[0], here[1], a, v.at * 6);
  k.text(`slope = ${wide(Math.abs(up))} ÷ ${wide(v.run)} = ${up < 0 ? '−' : ''}${wide(Math.abs(v.m))}`, 700, 72, { s: 22, w: 750 }).text(`y = ${v.m < 0 ? '−' : ''}${wide(Math.abs(v.m))} · x ${v.b < 0 ? '−' : '+'} ${wide(Math.abs(v.b))}`, 700, 112, { s: 15, w: 600, col: c.dust });
  // What a road sign would say
  const sx = 118, sy = 640; k.rod(sx - 5, sy, 10, 170, c.steel, { lie: false }); k.at(sx, sy - 34, 0, () => { k.way([[0, -58], [57, 40], [-57, 40]], true).solid('#ffffff', [-60, -62, 120, 104], { up: 0, down: 0.05, lift: 5 }).line(c.red, 11); k.way([[-34, 30], [34, 30], [34, m.v.m >= 0 ? 0 : 30], [-34, m.v.m >= 0 ? 30 : 0]], true).fill('#22242e'); k.text(`${Math.round(Math.abs(m.out.grade))}%`, 0, -8, { s: 11.5, w: 800, halo: false, col: '#22242e' }); });
}
function curve(k, m, s) {
  const { c } = k, v = m.v, day = k.dark ? 0.08 : 1, [x, y] = spot(m, hill), [x2, y2] = spot(m, hill, 1), t = m.out.steep, q = m.out.step;
  sky(k, 900, { day, sun: [1500, 110, 34], stars: 46 }); hills(k, 720, 220, 2.6, mix('#1e2a4c', '#cfe0ea', day)); hills(k, 790, 150, 5.2, mix('#1b3040', '#bcd8cc', day));
  ground(k, hill, 9); squares(k, s.show.grid); track(k, hill, (p) => Math.atan(slant(p)));
  const far = (px, py, g0, w) => { const n = 1 / Math.hypot(1, g0); return [[px - w * n, py + w * n * g0], [px + w * n, py - w * n * g0]]; };
  k.way(far(x, y, q, 620)).line(alpha(k.dark ? '#ffd76a' : '#b87a00', 0.95), -3, [9, 7]); k.way(far(x, y, t, 420)).line(k.dark ? '#c4b2ff' : c.violet, -5);
  k.way([[x, y], [x2, y]]).line(alpha(k.dark ? '#ffd76a' : '#b87a00', 0.8), -2.4); k.way([[x2, y], [x2, y2]]).line(alpha(c.coral, 0.9), -2.4);
  car(k, x, y, Math.atan(t), v.at * 6); k.ball(x2, y2, 12, c.gold); k.ball(x, y, 9, c.violet);
  k.text(Math.abs(t) < 0.04 ? 'flat: slope 0' : `slope here ${t < 0 ? '−' : ''}${wide(Math.abs(t))}`, 760, 66, { s: 21, w: 750, col: c.violet }).text(`over a step of ${wide(v.run)}: ${q < 0 ? '−' : ''}${wide(Math.abs(q))}`, 760, 106, { s: 15, w: 650, col: c.gold });
}
function close(k, m) {
  const { c, g } = k, v = k.view, W = 0.25, Z = 1600 / W, x0 = m.v.at, y0 = hill(x0), px = (x) => 800 + (x - x0) * Z, py = (y) => 450 - (y - y0) * Z, pts = [];
  sky(k, 900, { day: k.dark ? 0.08 : 1, stars: 30 });
  for (let i = -6; i <= 46; i++) { const x = x0 + (i / 40 - 0.5) * W; pts.push([px(x), py(hill(x))]); } const a = Math.min(v.x0, pts[0][0]) - 10, b = Math.max(v.x1, pts.at(-1)[0]) + 10;
  k.way([[a, pts[0][1]], ...pts, [b, pts.at(-1)[1]], [b, v.y1 + 300], [a, v.y1 + 300]], true); const l = g.createLinearGradient(0, 200, 0, 900); l.addColorStop(0, mix(c.leaf, c.leaf2, 0.2)); l.addColorStop(1, tone(c.leaf2, -0.2)); g.fillStyle = l; g.fill();
  for (let i = -10; i < 90; i++) { const q = i / 80, j = clamp(q, 0, 0.999) * 52 | 0, p = pts[j]; if (p) k.way([[p[0] + (q * 52 - j) * 30, p[1] + 14], [p[0] + (q * 52 - j) * 30 + (dice(i) - 0.5) * 24, p[1] - 12 - dice(i + 5) * 22]]).line(mix(c.leaf, c.leaf2, dice(i + 1)), 5); }
  k.way(pts).line(c.steel, 20).line(tone(c.steel, 0.5), 5);
  const t = m.out.steep, n = 760 / Math.hypot(1, t); k.way([[800 - n, 450 + n * t], [800 + n, 450 - n * t]]).line(k.dark ? '#c4b2ff' : c.violet, -4, [12, 8]);
  k.disc(800, 450, 18).fill(c.violet).line('#ffffff', -3); k.arc(800, 450, 150, -Math.atan(Math.max(0, t)), -Math.atan(Math.min(0, t))).line(c.gold, -4); k.way([[800, 450], [1010, 450]]).line(alpha(c.ink, 0.5), -2, [6, 6]);
  k.text('One line for the hill, one that touches it: from here nobody can tell them apart', 800, 66, { s: 16, w: 650 });
}
export const places = { line, curve, close };
