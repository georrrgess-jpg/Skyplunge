// A plant in the sun, a cut through its leaf, one green grain in it, and the membrane where light becomes chemistry.
import { TAU, alpha, along, clamp, dice, lerp, mix, through, tone } from '../paint.js';
import { hills, sky } from '../scenery.js';

/** After Farquhar, von Caemmerer and Berry: the slower of two steps sets the pace. */
function pace(v) {
  const T = v.temp, warm = 2 ** ((T - 25) / 10) / (1 + Math.exp(0.42 * (T - 38))) * (1 + Math.exp(0.42 * -13)), comp = 43 * 1.037 ** (T - 25), Km = 710 * 1.07 ** (T - 25), dark = 1.1 * 2 ** ((T - 25) / 10);
  const g = 0.02 + 0.98 * (v.open / 100), J = 118 * warm, I = v.light * 20 * 0.3, flow = (I + J - Math.sqrt((I + J) ** 2 - 4 * 0.86 * I * J)) / (2 * 0.86) || 0;
  let ci = v.co2 * 0.7, lamp = 0, gas = 0, gross = 0;
  for (let i = 0; i < 40; i++) { // what is used up has to come in through the pores
    gas = Math.max(0, (62 * warm * (ci - comp)) / (ci + Km)); lamp = Math.max(0, ((flow / 4) * (ci - comp)) / (ci + 2 * comp));
    gross = Math.min(gas, lamp);
    ci = lerp(ci, Math.max(comp, v.co2 - (gross - dark) / (0.19 * g)), 0.25);
  }
  return { gross, dark, rate: gross - dark, lamp, gas, warm };
}
export function sim(v) {
  const p = pace(v), g = v.open / 100, vapour = 0.611 * Math.exp((17.27 * v.temp) / (v.temp + 237.3)) * 0.4;
  const limit = v.open < 25 && p.gas <= p.lamp ? 3 : p.warm < 0.45 ? 2 : p.lamp < p.gas ? 0 : 1, water = (0.004 + 0.3 * g) * (vapour / 101) * 18 * 3600;
  return { at: () => ({ v, limit, live: clamp(p.gross / 28), out: { rate: p.rate, sugar: p.rate * 1e-6 * 3600 * 30, oxy: Math.max(0, p.gross) * 1e-6 * 3600 * 24, water, limit, lamp: p.lamp - p.dark, gas: p.gas - p.dark } }) };
}
export const lives = true;
export const cover = { v: { light: 75 }, frame: { x: 800, y: 440, w: 1420 } };
const HOLDS = ['Light is what it lacks', 'Carbon dioxide is what it lacks', 'The warmth is not right for it', 'The pores are shut: no gas gets in'];

const STEM = through([[800, 700], [806, 560], [794, 420], [806, 300], [812, 190]], false, 12), LEAVES = [[0.2, -1, 0.9], [0.32, 1, 1], [0.5, -1, 1.02], [0.62, 1, 0.98], [0.78, -1, 0.8], [0.88, 1, 0.66]];
const blade = (w, h) => [[0, 0], [w * 0.22, -h * 0.72], [w * 0.55, -h], [w * 0.86, -h * 0.5], [w, 0], [w * 0.84, h * 0.4], [w * 0.5, h * 0.76], [w * 0.2, h * 0.5]];
function plant(k, m, s) {
  const { c } = k, sun = m.v.light / 100, day = clamp(k.dark ? sun * 0.62 : 0.3 + sun * 0.7), floor = 700, limp = (1 - clamp(m.v.open / 40)) * 0.35, v = k.view;
  sky(k, floor, { day, stars: 40 });
  if (sun > 0.01) { const x = 330, y = 160; k.bright(() => { k.glow(x, y, 300, '#ffd98a', 0.2 + 0.6 * sun); }); k.disc(x, y, 58).fill(mix('#d8893a', '#ffe08a', sun)); k.disc(x - 8, y - 9, 44).fill(alpha('#fff3c0', 0.5 * sun)); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + s.clock * 0.05; k.way([[x + Math.cos(a) * 78, y + Math.sin(a) * 78], [x + Math.cos(a) * (96 + 26 * sun), y + Math.sin(a) * (96 + 26 * sun)]]).line(alpha('#ffd98a', 0.75 * sun + 0.1), 5); } }
  hills(k, 640, 130, 2, mix('#203046', '#b8d6c2', day)); hills(k, 690, 90, 5, mix('#1c3a30', '#93bf84', day));
  // The ground, cut open
  k.rect(v.x0 - 5, floor, v.x1 - v.x0 + 10, 1300).fill(mix(c.soil, '#1a1210', k.dark ? 0.35 : 0));
  for (let i = 0; i < 80; i++) { const x = -400 + dice(i) * 2400, y = floor + 26 + dice(i + 50) * 420; k.disc(x, y, 5 + dice(i + 9) * 12, 4 + dice(i + 8) * 7, dice(i) * 3).fill(alpha(i % 3 ? tone(c.soil, -0.35) : c.stone, 0.45)); }
  k.soft([...Array.from({ length: 36 }, (_, i) => [v.x0 - 40 + (i * (v.x1 - v.x0 + 80)) / 35, floor - 7 + (i % 2) * 9]), [v.x1 + 60, floor + 24], [v.x0 - 60, floor + 24]], true, 3).fill(mix(c.leaf2, '#0f2a1c', k.dark ? 0.4 : 0));
  const ROOTS = [[[800, 700], [790, 780], [740, 850], [730, 920]], [[800, 705], [830, 790], [900, 840], [930, 910]], [[798, 710], [730, 760], [640, 790], [580, 860]], [[804, 710], [880, 760], [980, 780], [1050, 850]], [[800, 720], [806, 820], [812, 920]]];
  for (const r of ROOTS) { const p = through(r, false, 8); k.way(p).line(tone(c.bone, -0.5), 13).line(tone(c.bone, -0.12), 9); for (let i = 6; i < p.length; i += 4) k.way([p[i], [p[i][0] + (i % 8 ? 22 : -22), p[i][1] + 15]]).line(alpha(tone(c.bone, -0.12), 0.8), 2.4); }
  // Stem and leaves
  k.shadow(800, floor + 4, 150, 12, 0.4);
  k.tube(STEM, 26, c.leaf, { light: 0.3 });
  const lit = mix(mix(c.leaf2, '#8a8a3a', limp * 1.4), c.leaf, 0.25 + 0.55 * day);
  LEAVES.forEach(([at, e, q], i) => {
    const [x, y] = along(STEM, at), sway = s.calm ? 0 : Math.sin(s.clock * 0.9 + i * 1.7) * 0.02;
    k.at(x, y, e * (-0.32 + limp + sway * e), () => { k.g.scale(e * q, q); const b = blade(270, 72); k.soft(b).solid(lit, [0, -72, 270, 130], { up: 0.24, down: 0.36, edge: 0.6 }); k.way(through([[0, 0], [130, -8], [262, 0]], false, 8)).line(alpha(tone(lit, 0.5), 0.8), 4); for (let j = 1; j < 7; j++) for (const u of [-1, 1]) k.way([[j * 36, -4], [j * 36 + 28, u * (46 - Math.abs(j - 3) * 7) - 4]]).line(alpha(tone(lit, 0.42), 0.55), 2); });
  });
  // The flower on top, larger the better it goes
  const [fx, fy] = [812, 186], f = 0.7 + 0.45 * m.live;
  for (let i = 0; i < 16; i++) k.at(fx, fy, (i / 16) * TAU, () => k.soft([[14 * f, 0], [34 * f, -11 * f], [66 * f, 0], [34 * f, 11 * f]]).solid(i % 2 ? c.gold : tone(c.gold, -0.12), [10, -12, 60, 24], { edge: 0.3 }));
  k.disc(fx, fy, 26 * f).solid('#7a4a24', [fx - 26, fy - 26, 52, 52], {}); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 23 * f * Math.sqrt(i / 26); k.disc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, 2.1).fill('#3a2212'); }
  if (s.show.flow) {
    const rays = Math.round(9 * sun); for (let i = 0; i < rays; i++) { const q = (s.clock * 0.35 + i / 9) % 1, tx = 620 + dice(i) * 380, ty = 260 + dice(i + 4) * 220, x = lerp(385, tx, q), y = lerp(185, ty, q); k.bright(() => { k.way([[x, y], [x - (tx - 385) * 0.06, y - (ty - 185) * 0.06]]).line(alpha('#ffe08a', 0.9 * Math.sin(q * Math.PI)), 5); }); }
    const drops = through([[730, 900], [790, 780], [800, 700], [806, 560], [794, 420], [900, 380], [1040, 330]], false, 10), n = Math.round(clamp(m.out.water / 260) * 12); if (n) k.run(drops, n, s.clock * 0.07, (x, y) => { k.disc(x, y, 6).fill(c.water).disc(x - 1.6, y - 2, 2).fill('#ffffff'); });
    const out = clamp(m.out.oxy / 1.6), inn = clamp(m.out.rate / 20); 
    if (inn > 0.03) k.arrow(1180, 640, -110, -110 * 1.4, c.dust, { w: 3 + 5 * inn, name: '' }); if (inn > 0.03) k.text('carbon dioxide', 1190, 664, { s: 14, w: 650, align: 'left', col: c.ink });
    if (out > 0.02) k.arrow(560, 330, -130, -70, c.red, { w: 3 + 5 * out, name: 'oxygen' });
    if (inn > 0.05) k.run(through([[1010, 340], [860, 420], [815, 520], [812, 690]], false, 8), Math.ceil(5 * inn), s.clock * 0.1, (x, y) => k.at(x, y, 0.4, () => k.way([0, 1, 2, 3, 4, 5].map((i) => [Math.cos((i * TAU) / 6) * 9, Math.sin((i * TAU) / 6) * 9]), true).solid(c.gold, [-9, -9, 18, 18], {})));
  }
  k.text(m.out.rate < 0 ? 'Too little light: it burns more than it makes' : HOLDS[m.limit], 800, 40, { s: 15.5, w: 700, col: m.out.rate < 0 ? c.coral : c.ink });
}

function grains(k, pts, col) { for (const [x, y, a] of pts) k.at(x, y, a, () => { k.disc(0, 0, 21, 12).solid(col, [-21, -12, 42, 24], { up: 0.3, down: 0.36, edge: 0.6 }); k.way([[-10, -3], [10, -3]]).line(alpha(tone(col, -0.5), 0.5), 2).way([[-10, 3], [10, 3]]).line(alpha(tone(col, -0.5), 0.5), 2); }); }
function section(k, m, s) {
  const { c } = k, v = k.view, green = mix(c.leaf, c.leaf2, 0.3), wall = k.dark ? '#a9cf94' : '#5c9150', flesh = k.dark ? '#1f4030' : '#d9efcb', gap = 5 + 24 * (m.v.open / 100), sun = m.v.light / 100, air = k.dark ? '#0f1a1c' : '#eef6f2';
  k.ground(k.dark ? '#141a26' : '#f4f1e6');
  k.rect(v.x0 - 5, 96, v.x1 - v.x0 + 10, 716).fill(air);
  if (sun > 0.02) k.bright(() => { for (let i = 0; i < 11; i++) { const x = -100 + i * 180; k.way([[x, v.y0 - 10], [x + 40, v.y0 - 10], [x + 190, 520], [x + 150, 520]], true).fill(alpha('#ffe08a', (k.dark ? 0.1 : 0.32) * sun)); } });
  const cell = (pts, box, col = flesh) => k.soft(pts, true, 6).solid(col, box, { up: 0.06, down: 0.14, edge: 0 }).line(wall, 7);
  for (let i = -3; i < 13; i++) { // skin above and below
    const x = i * 150; k.rect(x, 104, 146, 62, 16).solid(k.dark ? '#31564a' : '#eef6dc', [x, 104, 146, 62], { up: 0.12, down: 0.14, edge: 0 }).line(wall, 6);
    if (Math.abs(x + 73 - 860) > 100) k.rect(x, 782, 146, 58, 16).solid(k.dark ? '#31564a' : '#eef6dc', [x, 782, 146, 58], { up: 0.12, down: 0.14, edge: 0 }).line(wall, 6);
  }
  k.rect(v.x0 - 5, 92, v.x1 - v.x0 + 10, 14).fill(alpha(k.dark ? '#d9e8b0' : '#e2d89a', 0.9));
  const drift = s.calm ? 0 : s.clock * 0.25;
  for (let i = -4; i < 20; i++) { // upper cells, their grains at the walls
    const x = i * 98 - 14; if (x < v.x0 - 120 || x > v.x1 + 20) continue;
    k.rect(x, 176, 88, 252, 36).solid(flesh, [x, 176, 88, 252], { up: 0.06, down: 0.16, edge: 0 }).line(wall, 6);
    k.disc(x + 44, 300, 20, 74).fill(alpha(k.dark ? '#3a6a80' : '#bfe0ea', 0.5));
    grains(k, Array.from({ length: 12 }, (_, j) => { const q = (((j / 12 + drift * 0.05) % 1) + 1) % 1, a = q * TAU, y = 302 + Math.sin(a) * 100, xx = x + 44 + Math.sign(Math.cos(a)) * Math.min(1, Math.abs(Math.cos(a)) * 2.4) * 27; return [xx, y, Math.abs(Math.sin(a)) > 0.92 ? 0 : 1.57]; }), green);
  }
  const SPONGE = [[180, 520, 74], [330, 640, 80], [120, 690, 62], [500, 520, 78], [560, 690, 70], [700, 590, 66], [1000, 520, 66], [1080, 700, 60], [900, 640, 48], [1530, 640, 74], [1560, 500, 60], [1430, 730, 56], [-60, 580, 80], [-150, 720, 60], [1720, 560, 76], [1700, 730, 60]];
  SPONGE.forEach(([x, y, r], i) => { const p = Array.from({ length: 8 }, (_, j) => [x + Math.cos((j / 8) * TAU) * r * (0.86 + 0.28 * dice(i * 9 + j)), y + Math.sin((j / 8) * TAU) * r * (0.78 + 0.24 * dice(i * 7 + j))]); cell(p, [x - r, y - r, 2 * r, 2 * r]); grains(k, Array.from({ length: 5 }, (_, j) => { const a = (j / 5) * TAU + i + drift * 0.3; return [x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.52, a + 1.57]; }), green); });
  // The vein
  k.disc(1290, 556, 132, 112).solid(k.dark ? '#2e5140' : '#e4f1d4', [1158, 444, 264, 224], { edge: 0 }).line(wall, 6);
  for (let i = 0; i < 9; i++) { const x = 1220 + (i % 3) * 62 + (i > 5 ? 10 : 0), y = 500 + Math.floor(i / 3) * 44, up = i < 6; k.disc(x, y, 23, 19).solid(up ? c.water : c.gold, [x - 23, y - 19, 46, 38], { up: 0.1, down: 0.4 }).line(up ? tone(c.water, -0.4) : tone(c.gold, -0.4), 3.4); k.disc(x, y, 14 * (0.7 + 0.2 * Math.sin(s.clock * 2 + i)), 11).fill(alpha('#ffffff', 0.18)); }
  // The pore with its two guard cells
  for (const e of [-1, 1]) { const x = 860 + e * (gap + 26); k.soft([[x - e * 26, 776], [x + e * 26, 770], [x + e * (48 - gap * 0.4), 812], [x + e * 26, 852], [x - e * 26, 846], [x - e * (10 - gap * 0.5), 811]], true, 8).solid(k.dark ? '#3f7a52' : '#a9d58e', [x - 50, 770, 100, 84], { up: 0.2, down: 0.2, edge: 0 }).line(wall, 6); grains(k, [[x + e * 12, 796, 1], [x + e * 14, 824, -1]], green); }
  if (s.show.flow) {
    const flow = clamp(m.out.rate / 22), wet = clamp(m.out.water / 260);
    const co2 = (x, y) => { k.ball(x - 13, y, 8, c.red, { edge: 0 }); k.ball(x + 13, y, 8, c.red, { edge: 0 }); k.ball(x, y, 9, '#4b5160', { edge: 0 }); }, o2 = (x, y) => { k.ball(x - 6, y, 8, c.red, { edge: 0.2 }); k.ball(x + 6, y, 8, c.red, { edge: 0.2 }); }, h2o = (x, y) => { k.ball(x, y, 7, c.water, { edge: 0 }); };
    for (let i = 0; i < 34; i++) {
      const goals = [[620, 440], [430, 600], [300, 560], [780, 520], [960, 600], [700, 460]], [gx, gy] = goals[i % 6], q = (s.clock * 0.09 + dice(i)) % 1, inn = i % 3 === 0, p = through([[860 + (dice(i + 2) - 0.5) * 300, 990], [860 + (dice(i) - 0.5) * gap, 812], [lerp(860, gx, 0.5) + 30, 740], [gx, gy]], false, 6), [x, y] = along(p, inn ? q : 1 - q);
      if (inn ? i / 34 < flow : i % 3 === 1 ? i / 34 < flow : i / 34 < wet) k.dim(Math.sin(q * Math.PI), () => (inn ? co2 : i % 3 === 1 ? o2 : h2o)(x + Math.sin(s.clock * 2 + i) * 7, y));
    }
    k.text('carbon dioxide in', 640, 884, { s: 13.5, w: 650, align: 'right' });
  }
}

function chloro(k, m, s) {
  const { c } = k, green = mix(c.leaf, c.leaf2, 0.25), lit = m.v.light / 100;
  k.ground(k.dark ? '#13261c' : '#e3f2d7', k.dark ? '#0e1d17' : '#cfe6c2');
  k.shadow(800, 830, 600, 40, 0.3);
  k.disc(800, 450, 700, 360).solid(tone(green, -0.12), [100, 90, 1400, 720], { up: 0.24, down: 0.36, lift: 12 });
  k.disc(800, 450, 680, 342).fill(k.dark ? '#21482f' : '#cbe8b4');
  k.disc(800, 450, 660, 324).solid(k.dark ? '#275a38' : '#b9dea0', [140, 126, 1320, 648], { up: 0.12, down: 0.2, edge: 0.5 });
  k.disc(620, 250, 330, 70, -0.12).fill(alpha('#ffffff', k.dark ? 0.05 : 0.22));
  const STACK = [[320, 480, 6], [560, 420, 9], [430, 650, 5], [720, 640, 7], [800, 300, 6], [1290, 480, 5], [1180, 660, 6]];
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [1, 4], [2, 3], [3, 6], [4, 5], [6, 5]]) { const p = through([[STACK[a][0], STACK[a][1]], [(STACK[a][0] + STACK[b][0]) / 2, (STACK[a][1] + STACK[b][1]) / 2 + 22], [STACK[b][0], STACK[b][1]]], false, 8); k.way(p).line(tone(green, -0.45), 15).line(tone(green, -0.1), 10); }
  STACK.forEach(([x, y, n], i) => { for (let j = n - 1; j >= 0; j--) { const yy = y + (j - n / 2) * 22; k.rod(x - 74, yy, 148, 19, mix(green, c.leaf2, 0.25), { r: 9 }); } if (lit) k.bright(() => k.glow(x, y - n * 8, 150, c.gold, (k.dark ? 0.3 : 0.26) * lit * (0.8 + 0.2 * Math.sin(s.clock * 3 + i)))); });
  // Starch, and the ring that builds sugar
  for (const [x, y, r] of [[980, 250, 44], [600, 740, 38]]) k.disc(x, y, r * (0.7 + 0.5 * m.live), r * 0.7 * (0.7 + 0.5 * m.live)).solid(c.bone, [x - r, y - r, 2 * r, 2 * r], {});
  const X = 1060, Y = 480, R = 104, turn = s.calm ? 0 : s.clock * m.live * 1.1;
  k.arc(X, Y, R, 0, TAU).line(alpha(c.gold, 0.4), 22);
  for (let i = 0; i < 5; i++) { const a = turn + (i / 5) * TAU, q = [a, a + 0.8]; k.arc(X, Y, R, q[0], q[1]).line(c.gold, 13); k.at(X + Math.cos(q[1]) * R, Y + Math.sin(q[1]) * R, q[1] + Math.PI / 2, () => k.way([[-4, -17], [22, 0], [-4, 17]], true).fill(c.gold)); }
  k.text('sugar ring', X, Y, { s: 13.5, w: 700 });
  if (s.show.flow && m.live > 0.02) {
    const p1 = through([[700, 470], [830, 430], [970, 440]], false, 8), p2 = through([[1000, 580], [860, 560], [690, 520]], false, 8);
    k.run(p1, 5, s.clock * 0.25, (x, y) => { k.glow(x, y, 26, c.coral, 0.7); k.ball(x, y, 11, c.coral); }); k.run(p2, 5, s.clock * 0.25, (x, y) => k.ball(x, y, 9, tone(c.dust, 0.1)));
    k.text('charged', 850, 396, { s: 12.5, w: 650, col: c.coral }).text('empty, back again', 850, 598, { s: 12.5, w: 650, col: c.dust });
    k.arrow(1060, 280, 0, 74, c.dust, { w: 5 }); k.text('carbon dioxide', 1060, 262, { s: 13.5, w: 650 }); k.arrow(1168, 540, 120, 60, c.gold, { w: 6 }); k.text('sugar', 1306, 620, { s: 14, w: 700, col: c.gold });
  }
}

/** The membrane: two light catchers, a pump and a mill, with the electrons going from one to the next. */
function membrane(k, m, s) {
  const { c } = k, v = k.view, go = m.live, t = s.clock * (0.4 + 1.6 * go), Y0 = 380, Y1 = 520, lit = m.v.light / 100, water = (x, y) => { k.ball(x - 9, y + 9, 7, '#eef0f4'); k.ball(x + 9, y + 9, 7, '#eef0f4'); k.ball(x, y, 11, c.red); };
  k.ground(k.dark ? '#17301f' : '#e2f3d6');
  k.rect(v.x0 - 5, Y1, v.x1 - v.x0 + 10, 1200).fill(k.dark ? '#14283a' : '#d5e9f6');
  for (let x = Math.floor(v.x0 / 22) * 22; x < v.x1 + 22; x += 22) for (const e of [0, 1]) { const w = Math.sin(s.clock * 2 + x) * 2.4, y = e ? Y1 + w : Y0 - w; k.way([[x - 3, y], [x - 4 + w, 450 + (e ? 4 : -4)]]).line(alpha(c.leaf, 0.7), 2.6).way([[x + 3, y], [x + 5 - w, 450 + (e ? 4 : -4)]]).line(alpha(c.leaf, 0.7), 2.6); k.ball(x, y, 10, mix(c.leaf, c.leaf2, 0.4)); }
  const blob = (x, y, w, h, col, seed = 1) => { const p = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [x + Math.cos(a) * w * (0.9 + 0.2 * dice(seed * 11 + i)), y + Math.sin(a) * h * (0.9 + 0.18 * dice(seed * 7 + i))]; }); k.soft(p).solid(col, [x - w, y - h, 2 * w, 2 * h], { up: 0.32, down: 0.4, edge: 0.6, lift: 6 }); };
  blob(330, 460, 116, 120, c.leaf, 1); blob(640, 456, 72, 104, c.violet, 2); blob(930, 446, 110, 116, tone(c.leaf2, 0.1), 3);
  for (const X of [330, 930]) { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; k.at(X + Math.cos(a) * 62, 450 + Math.sin(a) * 58, a, () => k.rect(-12, -12, 24, 24, 5).solid(tone(c.leaf, 0.35), [-12, -12, 24, 24], { edge: 0.6 })); } k.bright(() => k.glow(X, 450, 90, c.gold, 0.3 + 0.7 * lit * (0.6 + 0.4 * Math.sin(t * 5 + X)))); k.ball(X, 450, 15, c.gold);
    if (lit > 0.02) for (let i = 0; i < 3; i++) { const q = (t * 0.6 + i / 3) % 1, x0 = X - 210 + i * 26, y0 = 60, w = Array.from({ length: 26 }, (_, j) => { const u = clamp(q - 0.22 + j * 0.01, 0, 1); return [lerp(x0, X - 20, u) + Math.sin(j * 1.1) * 8, lerp(y0, 420, u) - Math.sin(j * 1.1) * 4]; }); k.bright(() => k.way(w).line(alpha(i % 2 ? '#ff7a6a' : '#7aa2ff', 0.95 * Math.sin(q * Math.PI) * (0.4 + 0.6 * lit)), 5)); } }
  // Electrons from water to the carrier
  const el = through([[330, 560], [330, 450], [420, 400], [520, 440], [620, 440], [700, 500], [800, 505], [900, 470], [930, 440], [1010, 360], [1080, 300]], false, 8);
  k.way(el).line(alpha(c.blue, 0.4), 4, [9, 8]);
  if (go > 0.01) k.run(el, 9, t * 0.1, (x, y) => { k.glow(x, y, 24, c.blue, 0.8); k.ball(x, y, 9, c.blue); });
  // Water is split below
  for (let i = 0; i < 3; i++) { const q = (t * 0.16 + i / 3) % 1; if (go > 0.01) k.dim(Math.sin(q * Math.PI), () => { if (q < 0.5) water(lerp(110, 310, q * 2), lerp(740, 610, q * 2)); else { const u = (q - 0.5) * 2; k.ball(lerp(320, 210, u) - 8, lerp(620, 850, u), 11, c.red); k.ball(lerp(320, 210, u) + 8, lerp(620, 850, u), 11, c.red); } }); }
  k.text('water', 120, 790, { s: 13.5, w: 650 }).text('oxygen', 210, 890, { s: 13.5, w: 700, col: c.red });
  // Protons crowd inside, and leave through the mill
  for (let i = 0; i < 46; i++) { if (i / 46 > 0.25 + 0.75 * go) break; const x = 420 + dice(i) * 1080 + Math.sin(s.clock * 1.6 + i * 2) * 14, y = 590 + dice(i + 30) * 290 + Math.cos(s.clock * 1.3 + i) * 12; k.ball(x, y, 13, c.coral); if (k.px > 0.35) k.text('+', x, y, { s: 12, w: 700, halo: false, col: '#ffffff' }); }
  if (go > 0.01) { k.run([[640, 330], [640, 600]], 3, t * 0.3, (x, y) => k.ball(x, y, 13, c.coral)); k.arrow(576, 390, 0, 130, c.coral, { w: 4 }); }
  const a = s.calm ? 0.4 : t * 2.4;
  k.rod(1282, 250, 16, 170, c.steel, { lie: false });
  for (let i = 0; i < 9; i++) { const q = Math.sin((i / 9) * TAU + a), z = Math.cos((i / 9) * TAU + a); if (z > -0.3) k.rod(1290 + q * 56 - 12, 386, 24, 130, mix(c.cloth, c.steel, 0.3), { lie: false, r: 10 }); }
  for (const [i, x] of [-52, 0, 52].entries()) blob(1290 + x, 240 + (i === 1 ? -8 : 6), 42, 58, i === 1 ? tone(c.gold, -0.06) : c.gold, i + 5);
  k.arc(1290, 545, 66, Math.PI * 0.15, Math.PI * 0.85).line(c.ink, -2.4); k.way([[1290 - 66, 556], [1290 - 58, 576], [1290 - 46, 562]]).line(c.ink, -2.4);
  if (go > 0.01) { k.run([[1370, 620], [1352, 450], [1360, 330]], 4, t * 0.32, (x, y) => k.ball(x, y, 13, c.coral)); k.run(through([[1360, 220], [1460, 180], [1560, 90]], false, 6), 3, t * 0.16, (x, y) => { k.glow(x, y, 34, c.coral, 0.8); for (let i = 0; i < 3; i++) k.ball(x + 14 + i * 13, y + 4, 8, c.gold); k.ball(x, y, 12, c.coral); }); }
  k.text('ATP, charged', 1500, 60, { s: 13.5, w: 700, col: c.coral }).text('NADPH, charged', 1096, 270, { s: 13.5, w: 700, col: c.blue }).text('inside of the bag', 60, 560, { s: 12.5, align: 'left', col: c.dust });
  if (lit < 0.02) k.text('No light, no work', 800, 700, { s: 16, w: 700, col: c.coral });

}
export const places = { plant, section, chloro, skin: membrane };
