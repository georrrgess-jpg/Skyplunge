// A battery, two lamps and a switch, with voltage drawn as height; and the glowing wire of a lamp from close up.
import { alpha, clamp, lerp, mix, tone } from '../paint.js';
import { lattice } from '../scenery.js';

export function sim(v) {
  const on = v.shut ? 1 : 0, whole = v.way ? 1 / (1 / v.ohm1 + 1 / v.ohm2) : v.ohm1 + v.ohm2, amp = (on * v.volt) / whole, ampA = v.way ? (on * v.volt) / v.ohm1 : amp, ampB = v.way ? (on * v.volt) / v.ohm2 : amp, uA = ampA * v.ohm1, uB = ampB * v.ohm2;
  return { at: () => ({ v, on, uA, uB, out: { amp, ampA, ampB, wA: ampA ** 2 * v.ohm1, wB: ampB ** 2 * v.ohm2, whole, life: amp > 0.001 ? Math.min(999, 2.5 / amp) : 999, power: amp * v.volt } }) };
}
export const lives = true;
export const cover = { v: { way: 1, ohm2: 24 }, frame: { x: 800, y: 450, w: 1500 } };

// The board is seen aslant: (x, z) on it, and h the height above it
const P = (x, z, h = 0) => [x + (z - 0.5) * 210, 700 - z * 300 - h], H = 20; // units for a volt
export const follow = { loop: { a: (m) => (m.v.way ? P(745, 0.94, 60) : P(560, 0.94, 60 + H * m.v.volt * 0.75)), b: (m) => (m.v.way ? P(745, 0.42, 60) : P(950, 0.94, 60)), switch: () => P(620, 0, 10), cell: () => P(210, 0.5, 60) } };

function lamp(k, x, y, w, name) {
  const { c } = k, bright = clamp(Math.sqrt(w / 6)), hot = mix('#5a4038', mix('#ff7a2a', '#fff4d0', clamp(bright * 1.4 - 0.2)), clamp(bright * 3));
  if (bright > 0.02) k.bright(() => { k.glow(x, y - 62, 60 + 260 * bright, c.fire, 0.7 * bright); k.glow(x, y - 62, 30 + 70 * bright, '#fff3cf', 0.9 * bright); });
  k.shadow(x, y + 16, 46, 9, 0.4);
  k.rod(x - 20, y - 18, 40, 34, c.brass, { lie: false, r: 4 }); for (const q of [-12, -3, 6]) k.way([[x - 20, y + q], [x + 20, y + q - 4]]).line(tone(c.brass, -0.45), 2.4);
  k.soft([[x - 18, y - 18], [x - 26, y - 38], [x - 46, y - 62], [x - 38, y - 96], [x, y - 110], [x + 38, y - 96], [x + 46, y - 62], [x + 26, y - 38], [x + 18, y - 18]]).fill(alpha(mix(c.glass, '#fff0c0', bright), 0.2 + 0.35 * bright)).line(alpha(k.dark ? '#ffffff' : '#5c6678', 0.65), -1.6);
  k.way([[x - 9, y - 18], [x - 17, y - 62]]).line(c.steel, 2.6).way([[x + 9, y - 18], [x + 17, y - 62]]).line(c.steel, 2.6);
  const coil = Array.from({ length: 34 }, (_, i) => [x - 17 + i * 1.03, y - 62 + Math.sin(i * 1.5) * 5]); k.way(coil).line(hot, 3.6);
  k.soft([[x - 32, y - 84], [x - 20, y - 98], [x - 14, y - 94], [x - 28, y - 74]]).fill(alpha('#ffffff', 0.45));
  k.text(name, x, y + 34, { s: 14, w: 700 });
}
function loop(k, m, s) {
  const { c } = k, U = s.show.high ? m.v.volt * H : 0, hi = U * m.on + (m.on ? 0 : U), par = m.v.way;
  k.room(k.dark ? '#12141f' : '#f5f2ec', 800, 380, 1150);
  // The board
  const board = [P(90, -0.12), P(1240, -0.12), P(1240, 1.16), P(90, 1.16)];
  k.shadow(800, 760, 720, 40, 0.4);
  k.way(board.map(([x, y]) => [x, y + 20]), true).fill(k.dark ? '#1a2a2a' : '#a8c0b4'); k.way(board, true).solid(k.dark ? '#24403e' : '#d5e6da', [90, 340, 1300, 400], { up: 0.12, down: 0.16 });
  k.within(() => { for (let i = 0; i < 26; i++) for (let j = 0; j < 9; j++) k.disc(...P(130 + i * 44, -0.05 + j * 0.145), 2.6, 1.7).fill(alpha(k.dark ? '#ffffff' : '#2a4a40', 0.16)); });
  // The ways of the charge, as points with their height: falling only in the lamps
  const seg = (x0, z0, x1, z1, h0, h1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const q = i / n; return [lerp(x0, x1, q), lerp(z0, z1, q), lerp(h0, h1, q)]; });
  const mid = hi - (m.on ? m.uA * H * (s.show.high ? 1 : 0) : 0), open = m.on ? 0 : hi, ways = [];
  const up = seg(210, 0, 210, 0.94, 0, hi, 14), back = (x) => [...seg(x, 0.94, x, 0, open, open), ...seg(x, 0, 700, 0, open, open)], gap = seg(700, 0, 540, 0, open, 0, 6), end = seg(540, 0, 210, 0, 0, 0);
  if (!par) ways.push({ i: m.out.amp, pts: [...up, ...seg(210, 0.94, 490, 0.94, hi, hi), ...seg(490, 0.94, 630, 0.94, hi, m.on ? mid : hi, 14), ...seg(630, 0.94, 880, 0.94, m.on ? mid : hi, m.on ? mid : hi), ...seg(880, 0.94, 1020, 0.94, m.on ? mid : hi, open, 14), ...seg(1020, 0.94, 1130, 0.94, open, open), ...back(1130), ...gap, ...end] });
  else for (const z of [0.94, 0.42]) ways.push({ i: z > 0.5 ? m.out.ampA : m.out.ampB, z, pts: [...seg(210, 0, 210, 0.42, 0, z > 0.5 ? hi * 0.45 : hi * 0.45, 6), ...(z > 0.5 ? seg(210, 0.42, 210, 0.94, hi * 0.45, hi, 8) : seg(210, 0.42, 210, 0.94, hi * 0.45, hi, 8)), ...seg(210, 0.94, 480, 0.94, hi, hi, 6), ...(z > 0.5 ? [] : seg(480, 0.94, 480, 0.42, hi, hi, 6)), ...seg(480, z, 675, z, hi, hi, 6), ...seg(675, z, 815, z, hi, open, 14), ...seg(815, z, 1130, z, open, open, 8), ...seg(1130, z, 1130, 0, open, open, 6), ...seg(1130, 0, 700, 0, open, open), ...gap, ...end] });
  // Curtains from the wire down to the board show the height
  const top = Math.max(1, m.v.volt * H), tint = (h) => mix(c.blue, c.coral, clamp(h / Math.max(60, top)));
  if (s.show.high && U) for (const w of ways) for (let i = 1; i < w.pts.length; i++) { const a = w.pts[i - 1], b = w.pts[i]; if (a[2] + b[2] < 2) continue; k.way([P(...a), P(...b), P(b[0], b[1]), P(a[0], a[1])], true).fill(alpha(tint((a[2] + b[2]) / 2), 0.13)); }
  for (const w of ways) { const pts = w.pts.map((p) => P(...p)); k.way(w.pts.map((p) => P(p[0], p[1]))).line(alpha(c.shade, 0.24), 9); k.way(pts).line(tone(c.copper, -0.45), 11).line(c.copper, 7.5).line(alpha('#ffffff', 0.35), 2); }
  const under = (p) => (s.show.high && U > 30 ? k.way([P(p[0], p[1]), P(...p)]).line(alpha(c.ink, 0.2), -1.4) : null);
  const hA = m.on ? (hi + (par ? 0 : mid)) / 2 : hi, hB = m.on ? (par ? hi / 2 : mid / 2) : hi, A = par ? [745, 0.94, m.on ? hi / 2 : hi] : [560, 0.94, hA], B = par ? [745, 0.42, hB] : [950, 0.94, hB];
  under(A); under(B);
  lamp(k, ...P(A[0], A[1], A[2]), m.out.wA, 'A');
  // Charge on its way: more of it and faster with more current
  const fly = () => { for (const w of ways) { const pts = w.pts.map((p) => P(...p)), n = 26; k.run(pts, n, s.calm ? 0.02 : s.clock * clamp(w.i / 2.4, 0, 0.6) * 0.32, (x, y) => { k.ball(x, y - 2, 8, c.gold, { edge: 0.4 }); }); } };
  if (!par) fly();
  lamp(k, ...P(B[0], B[1], B[2]), m.out.wB, 'B');
  if (par) fly();
  // Battery, standing at the lift; and the switch
  const [bx, by] = P(210, 0.47, 0);
  k.shadow(bx, by + 40, 74, 14, 0.5);
  k.rod(bx - 46, by - 128, 92, 166, '#2b2f3c', { lie: false, r: 12 }); k.rod(bx - 46, by - 128, 92, 56, c.copper, { lie: false, r: 12 }); k.rod(bx - 15, by - 142, 30, 16, c.steel, { lie: false, r: 4 });
  k.text('+', bx, by - 98, { s: 20, w: 700, halo: false, col: '#2a1408' }).text(`${m.v.volt} V`, bx, by - 22, { s: 16, w: 700, halo: false, col: '#ffffff' });
  const [sx, sy] = P(540, 0, 4), [ex, ey] = P(700, 0, 4); k.ball(sx, sy, 13, c.steel); k.ball(ex, ey, 13, c.steel); k.at(sx, sy, m.on ? 0 : -0.62, () => { k.rod(0, -8, 160, 16, c.brass, { r: 7 }); k.rod(104, -15, 62, 30, c.red, { r: 12 }); });
  if (s.show.high && m.on && U > 40) { const [x, y] = P(1130, 0.94), [hx, hy] = par ? P(480, 0.94, hi) : P(300, 0.94, hi); k.text(`${m.v.volt} V high`, hx + 20, hy - 24, { s: 13.5, w: 700, col: c.coral }).text('0 V', x + 34, y, { s: 13.5, w: 700, col: c.blue }); if (!par) k.text(`${(m.v.volt - m.uA).toFixed(1)} V left`, ...P(750, 0.94, mid + 24), { s: 13.5, w: 700, col: tint(mid) }); }
  k.text(m.on ? (m.v.volt ? (m.out.amp > 4 ? `${m.out.amp.toFixed(1)} A: dangerously much` : `${m.out.amp.toFixed(2)} A leave the battery`) : 'No height, no current') : 'The way is open: nothing flows', 800, 820, { s: 15.5, w: 700, col: m.out.amp > 4 ? c.red : c.ink });

}
function thread(k, m, s) {
  const { c } = k, v = k.view, w = m.out.wA, heat = clamp(Math.sqrt(w / 6)), col = mix(mix(c.steel, c.iron, 0.3), mix('#ff6a1e', '#ffe9b0', clamp(heat * 1.3 - 0.3)), clamp(heat * 1.6)), a = 116, drift = s.calm ? 0 : s.clock * clamp(m.out.ampA / 1.2) * 190;
  k.ground(mix(k.dark ? '#120f16' : '#f6eee6', '#ff8a3a', 0.4 * heat));
  k.bright(() => k.glow(800, 450, 1000, c.fire, 0.4 * heat));
  lattice(k, { a, r: 45, col, clock: s.calm ? 0 : s.clock, jump: 1.5 + 15 * heat, x0: v.x0 - 60, y0: v.y0 - 60, x1: v.x1 + 60, y1: v.y1 + 60 });
  for (let i = 0; i < 70; i++) {
    const r = (n) => { const q = Math.sin(n * 91.7 + 3.1) * 9341.7; return q - Math.floor(q); }, wide = v.x1 - v.x0 + 200, x = v.x0 - 100 + ((((r(i) * wide + drift) % wide) + wide) % wide), y = v.y0 + r(i + 80) * (v.y1 - v.y0), zx = Math.sin(s.clock * (5 + r(i + 4) * 4) + i * 3) * 40, zy = Math.cos(s.clock * (4 + r(i + 5) * 5) + i * 7) * 36;
    k.way([[x + zx * 0.4, y + zy * 0.4], [x + zx, y + zy]]).line(alpha(c.blue, 0.4), 6); k.ball(x + zx, y + zy, 11, c.blue);
  }
  if (m.out.ampA > 0.005) k.arrow(560, 70, 480 * clamp(0.3 + m.out.ampA), 0, c.gold, { w: 7 });
  k.text(m.out.ampA > 0.005 ? 'they all drift this way' : 'without a push they dart about and get nowhere', 800, 116, { s: 14.5, w: 650 });
  if (heat > 0.05) k.bright(() => { for (let i = 0; i < 12; i++) { const q = (s.clock * 0.5 + i / 12) % 1, an = i * 2.4, x = 800 + Math.cos(an) * q * 900, y = 450 + Math.sin(an) * q * 520; k.way(Array.from({ length: 18 }, (_, j) => [x + Math.cos(an) * j * 6 - Math.sin(an) * Math.sin(j * 1.1) * 8, y + Math.sin(an) * j * 6 + Math.cos(an) * Math.sin(j * 1.1) * 8])).line(alpha('#ffd98a', heat * Math.sin(q * Math.PI)), 4); } });
}
export const places = { loop, thread };
