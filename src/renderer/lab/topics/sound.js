// A speaker, the air and an ear; the molecules from close up; and the inner ear.
import { TAU, alpha, clamp, dice, lerp, mix, through, tone } from '../paint.js';

const FAR = 3, X0 = 250, X1 = 1290; // the way from cone to ear, in metres and in the picture
const IN = [(T) => [331.3 * Math.sqrt(1 + T / 273.15), 1.2], (T) => [972 * Math.sqrt(1 + T / 273.15), 0.17], (T) => [1402.4 + 5.01 * T - 0.055 * T * T + 0.00022 * T ** 3, 1000], () => [0, 0]];
export function sim(v) {
  const [speed, dense] = IN[v.where](Math.max(v.where === 2 ? 0 : -40, v.temp)), rms = 20e-6 * 10 ** (v.level / 20), amp = v.where === 3 ? 0 : rms * Math.SQRT2, long = speed / v.freq, w = TAU * v.freq, wide = amp ? (amp / (dense * speed * w)) * 1e6 : 0;
  // The picture runs slower for high notes, so that one still sees the wave go.
  const phase = (t) => w * t * 1e-3, hear = v.where !== 3 && v.level > (v.freq < 200 ? 28 : v.freq > 3500 ? 8 : 6) ? 1 : 0;
  return { at: (t) => ({ v, t, speed, long, amp, phase: phase(t), out: { speed, long: Math.min(long, 99), press: amp * Math.sin(phase(t) - (speed ? (TAU * FAR) / long : 0)), amp, wide, late: speed ? (FAR / speed) * 1000 : 0, hear } }) };
}
/** What one hears: the note itself, as loud as a PC may well play it. */
export const voice = (m) => [[m.v.freq, m.out.hear ? clamp((m.v.level - 10) / 100) ** 1.6 : 0]];
export const pace = (v) => clamp(262 / v.freq, 0.09, 2.6);
export const cover = { t: 3, v: { level: 88 }, frame: { x: 800, y: 460, w: 1500 } };
/** How hard the air is pressed together at x, -1 to 1. */
const wave = (m, x) => (m.speed ? Math.sin(m.phase - ((x - X0) / (X1 - X0)) * ((TAU * FAR) / m.long)) : 0);
const loud = (m) => (m.speed ? clamp(m.v.level / 100, 0.04, 1.1) : 0);
/** Where a spot of air is just now: it swings about its place. */
const moved = (m, x) => { if (!m.speed) return x; const L = (m.long / FAR) * (X1 - X0); return x - Math.cos(m.phase - ((x - X0) / L) * TAU) * Math.min(L / 9, 40) * loud(m); };
export const follow = { room: { dense: (m) => { if (!m.speed) return [640, 430]; const L = (m.long / FAR) * (X1 - X0), at = X0 + ((((m.phase - Math.PI / 2) / TAU) % 1) + 1) % 1 * L; let best = at; for (let x = at; x < X1; x += L) if (Math.abs(x - 640) < Math.abs(best - 640)) best = x; return [clamp(best, 330, 1200), 430]; } } };
const MATTER = (k, w) => [k.c.water, k.c.gold, k.c.water, k.c.faint][w];

function room(k, m, s) {
  const { c } = k, v = k.view, floor = 690, col = MATTER(k, m.v.where), empty = m.v.where === 3, L = loud(m);
  if (empty) { k.ground('#070a18', '#0e1230'); for (let i = 0; i < 90; i++) k.disc(-400 + dice(i) * 2400, -200 + dice(i + 90) * 1200, k.u(0.6 + dice(i + 4))).fill(alpha('#ffffff', 0.6)); }
  else if (m.v.where === 2) k.ground(k.dark ? '#0e2c46' : '#cfe8f6', k.dark ? '#0a1c30' : '#8fc4e4');
  else { k.room(k.dark ? '#171b28' : '#f6f2ea', 800, 300, 1200); k.rect(v.x0 - 5, floor, v.x1 - v.x0 + 10, 900).fill(k.dark ? '#221e26' : '#dfd2c0'); }
  // The pressure: bands that bend round the speaker
  const bands = 90;
  if (!empty) for (let i = 0; i < bands; i++) { const x = lerp(X0, X1, (i + 0.5) / bands), q = wave(m, x) * L; if (q > 0.02) { const r = x - 60; k.arc(60, 440, r, -Math.asin(clamp(250 / r, -1, 1)) * 0.98, Math.asin(clamp(250 / r, -1, 1)) * 0.98).line(alpha(col, 0.62 * q), (X1 - X0) / bands + 0.5); } }
  // Molecules, or a spring of dots: dense and thin
  const N = empty ? 0 : 900;
  for (let i = 0; i < N; i++) { const x0 = X0 + dice(i) * (X1 - X0), x = moved(m, x0), h = 238, y = 440 + (dice(i + 5000) * 2 - 1) * h * clamp((x0 - 60) / 460, 0.42, 1) + Math.sin(s.clock * 3 + i) * 2; k.disc(x, y, 2.5).fill(alpha(k.dark ? tone(col, 0.45) : tone(col, -0.35), 0.85)); }
  if (s.show.one && !empty) for (let i = 0; i < 6; i++) { const x0 = 380 + i * 165; k.way([[x0 - 44, 440 - 40 + i * 16], [x0 + 44, 440 - 40 + i * 16]]).line(alpha(c.coral, 0.6), -1.6, [4, 4]); k.ball(moved(m, x0), 440 - 40 + i * 16, 10, c.coral); }
  if (s.show.curve) {
    const y = 440, H = 150 * L, pts = [];
    for (let i = 0; i <= 260; i++) { const x = lerp(X0, X1, i / 260); pts.push([x, y - wave(m, x) * H]); }
    k.way([[X0, y], [X1, y]]).line(alpha(empty ? '#ffffff' : c.ink, 0.35), -1.2, [6, 6]);
    k.way(pts).line(alpha(empty ? '#0e1230' : c.paper, 0.7), -6).line(k.dark ? '#7ef0d8' : '#0a7f72', -3);
    if (m.long < 3.4 && m.speed) { const Lx = (m.long / FAR) * (X1 - X0), a = follow.room.dense(m)[0]; const from = a + Lx > X1 ? a - Lx : a; if (Lx > 60) k.span(from, 232, from + Lx, 232, m.long < 1 ? `${(m.long * 100).toFixed(0)} cm` : `${m.long.toFixed(2)} m`, { col: empty ? '#ffffff' : c.ink }); }
  }
  // Speaker
  const push = Math.sin(m.phase) * 13 * clamp(m.v.level / 100, 0.05, 1.1);
  k.shadow(150, floor + 6, 130, 14, 0.5);
  k.box(50, 210, 170, 480, 12, k.dark ? '#5a4034' : '#8a6248', { lift: 12 });
  k.rect(62, 222, 146, 456, 8).fill(k.dark ? '#241a18' : '#3a2a24');
  for (const [y, r] of [[510, 62], [320, 34]]) {
    k.disc(136, y, r + 10).solid(c.iron, [126 - r, y - r - 10, 2 * r + 20, 2 * r + 20], {});
    k.disc(136, y, r).fill('#15161d');
    k.disc(136, y, r * (0.92 + push * 0.002)).solid(c.lead, [136 - r, y - r, r * 2, r * 2], { up: 0.1, down: 0.5 });
    k.disc(136, y, r * (0.42 + push * 0.006)).solid(tone(c.lead, -0.35), [136 - r / 2, y - r / 2, r, r], { up: 0.5, down: 0.4 });
  }
  k.way([[212, 250], [212 + 26 + push, 330], [212 + 26 + push, 550], [212, 630]]).line(alpha(c.steel, 0.8), 5);
  // A face from the side, looking at the speaker
  const skin = c.skin;
  k.soft([[1500, 900], [1420, 760], [1428, 676], [1380, 676], [1332, 664], [1322, 628], [1330, 604], [1312, 590], [1322, 566], [1310, 548], [1292, 520], [1322, 452], [1324, 392], [1350, 300], [1440, 232], [1560, 240], [1640, 330], [1640, 480], [1604, 620], [1640, 780], [1700, 900]], true, 8).solid(skin, [1292, 232, 350, 620], { up: 0.14, down: 0.3, edge: 0.5, lift: 8 });
  k.soft([[1330, 372], [1356, 270], [1450, 204], [1580, 222], [1668, 330], [1664, 500], [1612, 610], [1570, 566], [1548, 480], [1520, 410], [1440, 386], [1420, 330]], true, 8).solid(k.dark ? '#3a2a2e' : '#5a4038', [1330, 204, 338, 400], { up: 0.24, down: 0.3 });
  k.disc(1352, 454, 12, 8).fill('#ffffff').disc(1347, 454, 6, 7).fill('#3a2a26').way([[1334, 428], [1354, 420], [1378, 428]]).line(k.dark ? '#3a2a2e' : '#5a4038', 6); k.way([[1330, 612], [1352, 614], [1366, 606]]).line(tone(c.flesh, -0.25), 4);
  k.soft([[1462, 432], [1500, 402], [1548, 420], [1556, 480], [1524, 528], [1496, 564], [1470, 546], [1474, 500]]).solid(tone(skin, 0.05), [1462, 402, 94, 162], { up: 0.24, down: 0.24, edge: 0.7 });
  k.soft([[1484, 446], [1512, 430], [1532, 452], [1526, 492], [1502, 522], [1492, 500], [1506, 472], [1492, 462]]).fill(tone(skin, -0.42));
  k.text(empty ? 'Nothing to carry the push' : `${m.speed.toFixed(0)} metres a second`, 235, 748, { s: 15, w: 700, col: empty ? '#ffffff' : c.ink });
}

function air(k, m, s) {
  const { c } = k, v = k.view, col = MATTER(k, m.v.where), L = 760, D = 105 * loud(m), go = m.speed ? m.phase : 0, at = (x) => -Math.cos(go - (x / L) * TAU) * D;
  k.ground(k.dark ? '#10141f' : '#f7f6f2');
  const veil = k.g.createLinearGradient(v.x0, 0, v.x1, 0);
  for (let i = 0; i <= 48; i++) veil.addColorStop(i / 48, alpha(col, 0.38 * loud(m) * Math.max(0, m.speed ? Math.sin(go - (lerp(v.x0, v.x1, i / 48) / L) * TAU) : 0)));
  k.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0).fill(veil);
  const a = 74;
  if (m.v.where === 3) { k.text('Empty: nobody here to push', 800, 450, { s: 17, w: 700 }); return; }
  for (let j = Math.floor(v.y0 / a) - 1; j * a < v.y1 + a; j++) for (let i = Math.floor(v.x0 / a) - 3; i * a < v.x1 + 3 * a; i++) {
    const n = i * 57 + j * 131, x0 = (i + 0.5 * (j & 1)) * a + (dice(n) - 0.5) * 40, y = j * a + (dice(n + 9) - 0.5) * 40 + Math.cos(s.clock * 7 + n) * 6, x = x0 + at(x0) + Math.sin(s.clock * 6.3 + n * 3) * 6, me = i === 11 && j === 6;
    const turn = s.clock * (dice(n) - 0.5) * 3 + n;
    if (m.v.where === 1) k.ball(x, y, me ? 17 : 13, me ? c.coral : c.gold);
    else if (m.v.where === 2) { k.ball(x + Math.cos(turn - 0.9) * 14, y + Math.sin(turn - 0.9) * 14, 8, '#eef0f4'); k.ball(x + Math.cos(turn + 0.9) * 14, y + Math.sin(turn + 0.9) * 14, 8, '#eef0f4'); k.ball(x, y, 14, me ? c.gold : c.red); }
    else { const o = dice(n + 3) < 0.21, q = me ? c.coral : o ? c.red : c.blue; k.ball(x - Math.cos(turn) * 9, y - Math.sin(turn) * 9, 13, q); k.ball(x + Math.cos(turn) * 9, y + Math.sin(turn) * 9, 13, q); }
    if (me) { k.way([[x0 - D, y + 32], [x0 + D, y + 32]]).line(c.coral, -2); for (const e of [-1, 1]) k.way([[x0 + e * D, y + 25], [x0 + e * D, y + 39]]).line(c.coral, -2); }
  }
  k.arrow(600, 70, 400, 0, c.gold, { w: 6 });
  k.text('the push travels', 800, 38, { s: 14, w: 650, col: c.gold });
}
follow.air = { mol: (m) => { const n = 11 * 57 + 6 * 131, x0 = 11 * 74 + (dice(n) - 0.5) * 40; return [x0 + (m.speed ? -Math.cos(m.phase - (x0 / 760) * TAU) * 105 * loud(m) : 0), 6 * 74]; }, thick: (m) => { const q = (((m.phase / TAU - 0.25) % 1) + 1) % 1 * 760; return [q < 260 ? q + 760 : q, 640]; } };

function ear(k, m, s) {
  const { c } = k, v = k.view, bone = c.bone, flesh = mix(c.skin, c.flesh, 0.35), q = Math.sin(m.phase - 1) * 12 * loud(m), deep = clamp(1 - Math.log(m.v.freq / 40) / Math.log(100));
  k.ground(tone(flesh, k.dark ? -0.45 : 0.12), tone(flesh, k.dark ? -0.56 : -0.02));
  for (let i = 0; i < 46; i++) k.disc(-200 + dice(i) * 2000, -80 + dice(i + 60) * 1060, 10 + 22 * dice(i + 7), 8 + 14 * dice(i + 8)).fill(alpha(tone(bone, -0.2), k.dark ? 0.09 : 0.24));
  // The canal, the drum, the hollow behind it
  k.way([...through([[v.x0 - 20, 270], [120, 300], [340, 330], [566, 300]], false, 8), ...through([[540, 610], [330, 580], [120, 620], [v.x0 - 20, 640]], false, 8)], true).fill(k.dark ? '#1a1118' : '#6b4440');
  if (m.speed) for (let i = 0; i < 9; i++) { const x = (((m.phase / TAU) % 1) + i - 1) * 74 - 40; if (x > v.x0 - 60 && x < 530) k.way([[x, 326], [x + 10, 450], [x, 580]]).line(alpha(k.dark ? '#7ef0d8' : '#a9f2e2', 0.65 * loud(m)), 9); }
  k.soft([[580, 290], [760, 230], [960, 280], [1010, 420], [960, 600], [760, 660], [600, 620], [550, 450]]).fill(k.dark ? '#241722' : '#8a5a54');
  const drum = through([[572, 296], [556 + q * 1.5, 450], [548, 616]], false, 12);
  k.way(drum).line(tone(c.skin, -0.45), 19).line(c.skin, 13);
  // Hammer, anvil and stirrup pass it on
  const b = (pts, w) => k.way(through(pts, false, 8)).line(tone(bone, -0.5), w + 6).line(bone, w).line(alpha('#ffffff', 0.4), w * 0.25);
  b([[562 + q * 1.3, 500], [606 + q, 400], [668 + q * 0.6, 312]], 24); k.ball(676 + q * 0.5, 304, 36, bone);
  b([[712 + q * 0.4, 318], [770 + q * 0.5, 350], [782 + q, 440], [812 + q * 1.2, 480]], 25); k.ball(724 + q * 0.4, 318, 30, tone(bone, -0.06));
  b([[822 + q * 1.4, 482], [880 + q * 1.6, 446], [936 + q * 1.6, 440]], 13); b([[822 + q * 1.4, 482], [880 + q * 1.6, 524], [936 + q * 1.6, 530]], 13); k.rect(932 + q * 1.6, 424, 16, 122, 7).solid(bone, [932, 424, 16, 122], {});
  // The snail: two turns and a half. High notes shake it at its beginning, low ones deep inside
  const coil = []; for (let i = 0; i <= 130; i++) { const u = i / 130, a = Math.PI * 0.98 - u * TAU * 2.5, r = 210 * (1 - u) ** 0.86 + 16; coil.push([1180 + Math.cos(a) * r, 480 + Math.sin(a) * r * 0.94, u]); }
  const shell = coil.map(([x, y]) => [x, y]);
  k.way(shell).line(tone(bone, -0.42), 86).line(tone(bone, -0.06), 76);
  k.way(shell).line(mix(c.water, c.violet, 0.35), 54);
  for (let i = 0; i < coil.length - 1; i++) { const [x, y, u] = coil[i], near = m.out.hear * Math.exp(-(((u - deep * 0.94) / 0.055) ** 2)), sh = near * Math.sin(m.phase * 1 + i) * 9 * loud(m), a = Math.atan2(coil[i + 1][1] - y, coil[i + 1][0] - x) + Math.PI / 2; if (near > 0.04) k.glow(x, y, 46, c.gold, near * 0.55); k.way([[x + Math.cos(a) * (sh - 7), y + Math.sin(a) * (sh - 7)], [x + Math.cos(a) * (sh + 7), y + Math.sin(a) * (sh + 7)]]).line(mix(c.bone, c.gold, near), 3.4); }
  k.tube(through([[1380, 640], [1460, 760], [1620, 820], [v.x1 + 40, 900]]), 46, c.gold, { light: 0.4 });
  if (m.out.hear) k.bright(() => k.run(through([[1380, 640], [1460, 760], [1620, 820], [1900, 900]]), 6, s.clock * 0.9, (x, y) => k.glow(x, y, 26, '#fff1c0', 0.9)));
  k.text('to the brain', 1500, 852, { s: 14, w: 650, col: c.gold });
  k.text(m.out.hear ? `${Math.round(m.v.freq)} Hz shakes it here` : 'too soft to be heard', 1180, 772, { s: 14, w: 650 });
}
export const places = { room, air, ear };
