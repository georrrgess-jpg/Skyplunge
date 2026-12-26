// From the city at night into the power station, its turbine and generator, the copper wire and one atom of it.
import { TAU, alpha, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';
import { hills, lattice, sky, tree } from '../scenery.js';

const OHM = 3, MOST = 600;
export function sim(v) {
  const share = clamp((v.use * OHM * 1e6) / (v.kv * 1e3) ** 2, 0, 0.95), lost = (v.use * share) / Math.max(0.05, 1 - share), made = (v.steam / 100) * MOST, over = made + v.wind - v.use - lost, end = clamp(50 + over / 45, 40, 58);
  const at = (t) => {
    const f = 50 + (end - 50) * (1 - Math.exp(-t / 5)), dark = f < 47.5 || f > 52 ? 1 : 0;
    return { v, t, dark, turn: (50 * t + (end - 50) * (t - 5 * (1 - Math.exp(-t / 5)))) / 50, out: { freq: f, end, turns: f * 60, made, lost, share: share * 100, amp: ((v.use + lost) * 1e6) / (Math.sqrt(3) * v.kv * 1e3), coal: made * 0.34, heat: made * 1.45, dark } };
  };
  return { at };
}
export const lives = true;
export const cover = { v: { wind: 80 }, t: 0, frame: { x: 800, y: 470, w: 1500 } };

const TOWERS = [[470, 640, 0.6], [690, 622, 0.72], [910, 618, 0.84], [1130, 640, 0.95]];
const HOUSES = Array.from({ length: 26 }, (_, i) => { const back = i < 13; return { x: 1090 + (i % 13) * 42 + dice(i) * 14 - (back ? 0 : 20), w: 34 + dice(i + 4) * 30, h: (back ? 120 : 60) + dice(i + 7) * (i % 13 > 3 && i % 13 < 9 ? 230 : 90), back, i }; });
function tower(k, x, y, s) {
  const { c } = k, col = k.dark ? '#8c96ac' : '#5c6678', w = 1.7;
  const p = (a, b) => [x + a * s, y - b * s];
  for (const pts of [[p(-34, 0), p(-9, 170), p(-6, 268)], [p(34, 0), p(9, 170), p(6, 268)], [p(-62, 190), p(0, 214), p(62, 190), p(-62, 190)], [p(-48, 236), p(0, 256), p(48, 236), p(-48, 236)]]) k.way(pts).line(col, w * s * 1.5);
  for (let i = 0; i < 6; i++) { const a = 34 - i * 4.3, b = i * 29; k.way([p(-a, b), p(a - 4, b + 29), p(-a + 4, b + 29), p(a, b)]).line(alpha(col, 0.75), s * 1.3); }
  void c;
}
const hang = (i, j) => { const [x, y, s] = TOWERS[i]; return [x + [-62, 0, 62, -48, 48][j] * s, y - [186, 210, 186, 232, 232][j] * s]; };
function city(k, m, s) {
  const { c } = k, day = k.dark ? 0.12 : 0.78, land = k.dark ? '#16301f' : '#8fc07a', floor = 640, on = m.dark ? 0 : clamp(1 - Math.abs(m.out.freq - 50) / 5, 0.35, 1);
  sky(k, floor, { day, sun: k.dark ? [1040, 130, 34] : [1040, 130, 40] });
  hills(k, 560, 200, 1.2, mix(k.dark ? '#26365a' : '#b9d3e2', land, 0.1));
  hills(k, 610, 150, 4.1, mix(k.dark ? '#1f3350' : '#a5cbb0', land, 0.45));
  k.rect(k.view.x0 - 5, 600, k.view.x1 - k.view.x0 + 10, 1200).fill(land);
  k.soft([[380, 640], [700, 690], [980, 760], [1200, 1000], [700, 1000], [480, 760], [300, 700]]).fill(k.dark ? '#1b4468' : '#7fbce0');
  k.soft([[430, 655], [680, 705], [930, 790], [1000, 960], [860, 960], [640, 760]]).fill(alpha('#ffffff', 0.08));
  // The wind farm on the hill
  for (let i = 0; i < 4; i++) {
    const x = 500 + i * 62, y = 512 - (i % 2) * 16, h = 100 + (i % 2) * 14, a = s.calm ? i : s.clock * clamp(m.v.wind / 110, 0, 2.2) + i;
    k.rod(x - 2.4, y - h, 4.8, h, k.dark ? '#c9d0de' : '#ffffff', { edge: 0.3 });
    for (let b = 0; b < 3; b++) k.at(x, y - h, a + (b * TAU) / 3, () => k.way([[0, -2.4], [44, -1], [44, 0.8], [8, 3.6], [0, 2.4]], true).fill(k.dark ? '#e3e7f0' : '#ffffff').line(alpha('#5c6678', 0.6), -0.8));
  }
  // The station from afar
  const cool = (x, y, w) => { k.way([...through([[x - w * 0.5, y], [x - w * 0.33, y - w * 0.75], [x - w * 0.37, y - w * 1.15]], false, 8), ...through([[x + w * 0.37, y - w * 1.15], [x + w * 0.33, y - w * 0.75], [x + w * 0.5, y]], false, 8)], true).solid(k.dark ? '#8e94a8' : '#d8d6d2', [x - w / 2, y - w * 1.15, w, w * 1.15], { up: 0.3, down: 0.4 }); fog(k, x, y - w * 1.13, w * 0.33, (m.out.made / MOST) * 1.1, s); };
  k.shadow(240, 616, 260, 16, 0.4);
  cool(120, 612, 150); cool(262, 616, 160);
  k.box(330, 500, 120, 116, 4, k.dark ? '#59637c' : '#b9bfca').box(330, 538, 178, 78, 4, k.dark ? '#4d5670' : '#a8b0be').rod(460, 372, 22, 170, k.dark ? '#a78f86' : '#d9c5b8');
  for (const y of [386, 426]) k.rect(460, y, 22, 12).fill(c.red);
  for (let i = 0; i < 6; i++) k.rect(342 + i * 27, 560, 15, 20, 2).fill(k.dark ? '#ffd98a' : '#dfeaf2');
  // The line, with what flows along it
  for (let j = 0; j < 5; j++) {
    const pts = [[430, 560]].concat(TOWERS.flatMap((_, i) => { const a = hang(i, j), b = i < 3 ? hang(i + 1, j) : [1250, 560]; return [0, 0.25, 0.5, 0.75].map((q) => [lerp(a[0], b[0], q), lerp(a[1], b[1], q) + 26 * 4 * q * (1 - q) * TOWERS[i][2]]); }));
    k.way(pts).line(alpha(j < 3 && m.out.share > 6 ? mix('#7d869c', c.magma, clamp(m.out.share / 40)) : k.dark ? '#aab3c8' : '#4c5568', 0.85), 1.5);
    if (s.show.flow && !m.dark && j < 3) k.bright(() => k.run(pts, 9, s.clock * 0.09 + j * 0.03, (x, y) => { k.glow(x, y, 15, c.gold, 0.85); k.disc(x, y, 2.6).fill(k.dark ? '#fff1c4' : '#b36b00'); }));
  }
  TOWERS.forEach(([x, y, q]) => tower(k, x, y, q));
  // The city
  k.shadow(1370, 646, 360, 18, 0.4);
  if (k.dark && on) k.bright(() => k.glow(1360, 520, 420, '#ffb95e', 0.17 * on * clamp(m.v.use / 300, 0.4, 1.4)));
  for (const b of HOUSES) {
    const y = 648 - b.h, col = b.back ? (k.dark ? '#2f3a5e' : '#b3bdd0') : k.dark ? '#3b466c' : '#cfd3dd';
    k.rect(b.x, y, b.w, b.h, 2).solid(mix(col, ['#8a5a58', '#5a7a8a', '#80785a'][b.i % 3], 0.24), [b.x, y, b.w, b.h], { up: 0.12, down: 0.2, edge: 0.4 });
    const cols = Math.max(2, Math.floor(b.w / 10)), rows = Math.floor(b.h / 14);
    for (let q = 0; q < cols * rows; q++) { const lit = dice(b.i * 91 + q) < (m.v.use / MOST) * 0.85 + 0.08 && !m.dark; k.rect(b.x + 4 + (q % cols) * ((b.w - 5) / cols), y + 6 + Math.floor(q / cols) * 14, 5, 7).fill(lit ? (k.dark ? alpha('#ffd98a', on) : '#fff0b8') : k.dark ? '#1d2440' : '#76839c'); }
  }
  for (let i = 0; i < 9; i++) tree(k, 1050 + i * 66, 676 + dice(i) * 18, 42 + dice(i + 3) * 16, i);
  if (m.dark) k.text(m.out.freq < 50 ? 'Too slow: the grid switches itself off' : 'Too fast: the grid switches itself off', 1340, 200, { s: 15, w: 700, col: c.coral });
}
function fog(k, x, y, w, much, s) {
  if (much < 0.03) return;
  for (let i = 0; i < 12; i++) { const q = (s.clock * 0.05 + i / 12) % 1, a = Math.sin(q * Math.PI) ** 0.7 * (k.dark ? 0.2 : 0.62) * clamp(much * 1.6); k.disc(x + q * w * 3.4 + Math.sin(i * 2.3) * w * 0.4, y - q * w * (2 + much * 2.4), w * (0.5 + q * 1.3)).fill(alpha(k.dark ? '#c3cae0' : '#ffffff', a)); }
}

const HOT = through([[420, 330], [420, 250], [560, 250], [640, 260], [650, 450]], false, 6), BACK = through([[700, 600], [600, 660], [470, 770], [330, 780], [290, 730]], false, 6), CIRC = through([[540, 630], [540, 720], [900, 860], [1350, 800], [1400, 690]], false, 6);
function plant(k, m, s) {
  const { c } = k, flow = m.v.steam / 100, a = m.turn * TAU * 0.5, ground = 700;
  k.room();
  sky(k, ground, { day: k.dark ? 0.05 : 0.95, stars: 20 });
  k.rect(k.view.x0 - 5, ground, k.view.x1 - k.view.x0 + 10, 1400).fill(k.dark ? '#1c2130' : '#cfc8bb');
  k.rect(k.view.x0 - 5, ground, k.view.x1 - k.view.x0 + 10, 8).fill(k.dark ? '#313a52' : '#a69d8d');
  // The hall, open to the front
  k.rect(520, 330, 660, 370).solid(k.dark ? '#232b42' : '#e6e4df', [520, 330, 660, 370], { up: 0.05, down: 0.1 });
  for (let i = 0; i < 6; i++) k.rect(548 + i * 104, 352, 80, 42, 4).fill(k.dark ? '#34415f' : '#cfe3f0');
  k.way([[504, 332], [850, 286], [1196, 332]]).line(k.dark ? '#5c6785' : '#8d97a8', 12);
  // The cooling tower, cut open
  const shape = [...through([[1290, 700], [1336, 430], [1326, 250]], false, 10), ...through([[1530, 250], [1520, 430], [1566, 700]], false, 10)];
  fog(k, 1428, 262, 92, flow * 1.1, s);
  k.way(shape, true).solid(k.dark ? '#7d8499' : '#d9d6d0', [1290, 250, 276, 450], { up: 0.28, down: 0.4, lift: 8 });
  k.way([[1330, 690], [1356, 470], [1500, 470], [1526, 690]], true).fill(k.dark ? '#1a2133' : '#8d949f');
  for (let i = 0; i < 34; i++) { const q = (s.clock * 0.8 + dice(i)) % 1; k.way([[1366 + dice(i + 3) * 126, 500 + q * 170], [1366 + dice(i + 3) * 126, 512 + q * 170]]).line(alpha(c.water, 0.8 * clamp(flow * 2)), 2.6); }
  k.rect(1322, 676, 212, 26, 3).fill(c.water);
  for (let i = 0; i < 3; i++) k.arrow(1390 + i * 40, 650, 0, -110 * clamp(flow, 0.15), k.dark ? '#d7ddee' : '#5c6678', { w: 3 });
  // Boiler: the fire, walls of pipes, the drum on top
  k.rect(160, 260, 340, 440, 8).solid(c.iron, [160, 260, 340, 440], { lift: 12 });
  k.rect(196, 330, 268, 350, 6).fill(k.dark ? '#2a1712' : '#4a2a20');
  k.within(() => { k.bright(() => { k.glow(330, 700, 330, c.magma, 0.35 + 0.6 * flow); k.glow(330, 690, 170, c.fire, 0.4 + 0.6 * flow); }); for (let i = 0; i < 9; i++) { const x = 220 + i * 28, h = (60 + 190 * flow) * (0.6 + 0.3 * Math.sin(s.clock * 7 + i * 2.1) + 0.2 * Math.sin(s.clock * 13 + i)), w = 30; for (const [col, q] of [[c.magma, 1], [c.fire, 0.66], ['#fff0c0', 0.34]]) k.soft([[x - w * q, 684], [x - w * 0.6 * q, 684 - h * 0.4 * q], [x + Math.sin(s.clock * 5 + i) * 9, 684 - h * q], [x + w * 0.6 * q, 684 - h * 0.4 * q], [x + w * q, 684]]).fill(alpha(col, 0.85)); } });
  for (let i = 0; i < 8; i++) for (const x of [198 + i * 5, 462 - i * 5]) if (i % 2 === 0) k.way([[x, 334], [x, 680]]).line(mix(c.water, c.steel, 0.3), 5);
  k.rod(186, 282, 290, 44, c.steel, { r: 22 });
  k.rect(200, 304, 262, 18, 9).fill(alpha(c.water, 0.85));
  k.rod(96, 150, 40, 550, k.dark ? '#9a857c' : '#d6c2b4'); for (const y of [168, 226]) k.rect(96, y, 40, 22).fill(c.red);
  fog(k, 116, 150, 22, flow * 0.6, s);
  // Pipes with what runs in them
  const pipe = (pts, col, dot, n, speed) => { k.tube(pts, 30, c.steel).way(pts).line(alpha(col, 0.95), 15); k.run(pts, n, s.clock * speed, (x, y) => k.disc(x, y, 4.4).fill(dot)); };
  pipe(CIRC, c.water, '#ffffff', 16, 0.05 + 0.08 * flow);
  pipe(BACK, c.water, '#ffffff', 12, 0.12 * flow);
  pipe(HOT, mix(c.stone, c.magma, 0.55), '#fff0d8', 13, 0.4 * flow);
  k.ball(430, 772, 32, c.steel); k.at(430, 772, a * 0.3, () => { for (let i = 0; i < 4; i++) k.at(0, 0, (i * TAU) / 4, () => k.rect(-3, -22, 6, 20, 3).fill(tone(c.steel, -0.5))); });
  k.at(650, 420, 0, () => { k.rod(-22, -16, 44, 32, c.brass, { r: 5 }); k.rod(-3, -44, 6, 30, c.steel); k.at(0, -46, flow * 3, () => k.disc(0, 0, 18, 6).line(c.red, 5)); });
  // Turbine, shaft and generator on their bench
  k.box(560, 636, 600, 64, 4, k.dark ? '#434d68' : '#aeb4bf').box(570, 600, 60, 76, 4, c.water);
  k.way([[640, 474], [860, 416], [860, 630], [640, 566]], true).solid(mix(c.cloth, c.steel, 0.35), [640, 416, 220, 214], { up: 0.3, down: 0.42, lift: 8 });
  k.way([[656, 492], [844, 444], [844, 600], [656, 550]], true).fill(k.dark ? '#141a2b' : '#3d465c');
  k.within(() => { for (let i = 0; i < 9; i++) { const x = 668 + i * 21, h = lerp(24, 74, i / 8); k.rect(x, 520 - h, 11, h * 2, 2).fill(i % 2 ? tone(c.steel, 0.2) : tone(c.steel, -0.3)); if (i % 2) for (let q = 0; q < 5; q++) { const y = ((q / 5 + a / TAU) % 1) * 2 * h - h; k.rect(x, 520 + y, 11, 3).fill(tone(c.steel, -0.55)); } } });
  k.rod(620, 512, 340, 16, c.steel); k.rod(870, 486, 26, 68, c.brass, { lie: false, r: 4 });
  k.rod(920, 424, 230, 200, mix(c.teal, c.steel, 0.5), { r: 14 }); k.rect(950, 452, 170, 144, 6).fill(k.dark ? '#141a2b' : '#33415a');
  for (const y of [458, 566]) for (let i = 0; i < 12; i++) k.rod(956 + i * 13.6, y, 10, 26, c.copper, { lie: false, edge: 0.2 });
  k.rod(958, 492, 154, 66, c.red, {}); k.within(() => { const y = ((a / TAU) % 1) * 66; k.rect(958, 492 + y - 33, 154, 33).fill(alpha(c.blue, 0.75)); k.rect(958, 492 + y + 33, 154, 33).fill(alpha(c.blue, 0.75)); });
  // Transformer and the way out
  k.box(1196, 592, 60, 108, 4, c.iron); for (let i = 0; i < 5; i++) k.rect(1200 + i * 11, 606, 5, 84, 2).fill(tone(c.iron, -0.35));
  for (let i = 0; i < 3; i++) { k.rod(1204 + i * 18, 560, 9, 32, c.bone); }
  const out = through([[1140, 520], [1180, 520], [1208, 560]], false, 6), far = through([[1226, 560], [1250, 380], [1200, 200], [1260, 90]], false, 8);
  for (const p of [out, far]) { k.way(p).line(c.copper, 5); if (s.show.flow && flow) k.bright(() => k.run(p, 5, s.clock * 0.4, (x, y) => k.glow(x, y, 16, c.gold, 0.9))); }
  if (s.show.flow) k.text('heat', 330, 400, { s: 14, w: 700, col: '#ffd9a0' }).text('motion', 810, 390, { s: 14, w: 700, halo: true }).text('electricity', 1270, 60, { s: 14, w: 700, col: c.gold, align: 'left' });
}

/** The turbine unrolled: rows that stand and rows that go by, and the steam between them. */
function blades(k, m, s) {
  const { c } = k, flow = m.v.steam / 100, v = k.view, shift = m.turn * 640;
  k.ground(k.dark ? '#141a2a' : '#eef2f6', k.dark ? '#1b2133' : '#dfe6ee');
  k.glow(-100, 450, 1300, c.magma, 0.34 * flow);
  const COLS = [200, 420, 640, 860, 1080, 1300, 1520], lean = [0, 1, -1, 1, -1, 1, -1, 1];
  // Streams of steam, bent by each row
  const at = (x) => { let y = 0; for (let i = 0; i < COLS.length; i++) y += lean[i + 1] * 62 * smooth(COLS[i] - 100, COLS[i] + 120, x); return y; };
  for (let i = -3; i < 16; i++) { const pts = []; for (let x = v.x0 - 40; x < v.x1 + 40; x += 40) pts.push([x, i * 80 + at(x)]); k.way(pts).line(alpha(mix(c.magma, c.glass, 0.4), 0.16 + 0.2 * flow), 10); }
  for (let i = 0; i < 170; i++) { const x = v.x0 + (((s.clock * (0.12 + 0.5 * flow) * (0.8 + 0.4 * dice(i)) + dice(i + 5)) % 1) + 1) % 1 * (v.x1 - v.x0), y = -100 + dice(i + 11) * 1100 + at(x); if (flow > 0.01) k.ball(x, y, lerp(6, 5, x / 1600), mix(c.magma, c.glass, smooth(200, 1400, x)), { edge: 0 }); }
  COLS.forEach((x, i) => {
    const moves = i % 2 === 1, gap = 128, col = moves ? mix(c.steel, c.gold, 0.16) : c.steel, w = 78 + i * 7, off = moves ? shift % gap : 0;
    for (let j = -3; j < 12; j++) {
      const y = j * gap + off;
      if (y < v.y0 - 160 || y > v.y1 + 160) continue;
      const q = lean[i + 1];
      k.at(x, y, 0, () => { const p = [[-w * 0.5, -q * 40], [-w * 0.2, -q * 6 - 26], [w * 0.2, q * 14 - 20], [w * 0.52, q * 56], [w * 0.16, q * 30 + 8], [-w * 0.2, 14]]; k.soft(p).solid(col, [-w / 2, -50, w, 100], { up: 0.5, down: 0.35, edge: 0.6 }); });
    }
    if (moves && flow > 0.02) k.arrow(x, 740, 0, 100 * clamp(0.3 + flow), c.gold, { w: 6, name: i === 1 ? 'turns' : '' });
  });
}

/** The generator from its end: a magnet among three pairs of coils, and what each coil gives. */
function gen(k, m, s) {
  const { c, g } = k, a = m.turn * TAU * 0.5, X = 800, Y = 450;
  k.room();
  k.disc(X, Y, 372).solid(mix(c.iron, c.steel, 0.3), [X - 372, Y - 372, 744, 744], { up: 0.3, down: 0.4, lift: 16 });
  for (let i = 0; i < 9; i++) k.disc(X, Y, 366 - i * 9).line(alpha(tone(c.iron, -0.5), 0.2), 1.4);
  k.disc(X, Y, 226).fill(k.dark ? '#0d1220' : '#dfe5ee');
  // The field leans over from the magnet into the ring
  for (const e of [0, Math.PI]) for (let i = -3; i <= 3; i++) if (i) { const w = a + e + i * 0.28; const pts = through([[X + Math.cos(a + e + i * 0.09) * 190, Y + Math.sin(a + e + i * 0.09) * 190], [X + Math.cos(w) * 270, Y + Math.sin(w) * 270], [X + Math.cos(w + i * 0.24) * 330, Y + Math.sin(w + i * 0.24) * 330], [X + Math.cos(a + e + Math.sign(i) * 1.5) * 338, Y + Math.sin(a + e + Math.sign(i) * 1.5) * 338]], false, 10); k.way(pts).line(alpha(e ? c.blue : c.red, 0.55), 3, [9, 8]); }
  const COLS = [c.coral, c.teal, c.violet], names = ['A', 'B', 'C'];
  for (let i = 0; i < 6; i++) {
    const w = (i * Math.PI) / 3, push = Math.cos(a - w) * (i < 3 ? 1 : 1), n = i % 3, x = X + Math.cos(w) * 288, y = Y + Math.sin(w) * 288;
    k.at(x, y, w, () => {
      k.rect(-60, -52, 104, 104, 12).fill(tone(c.iron, -0.5));
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) k.ball(-44 + r * 24, -36 + q * 24, 10.5, mix(c.copper, COLS[n], 0.22), { edge: 0.4 });
      k.bright(() => k.glow(-8, 0, 92, COLS[n], 0.6 * Math.abs(push) * (m.dark ? 0.2 : 1)));
    });
    k.text(names[n], X + Math.cos(w) * 352, Y + Math.sin(w) * 352, { s: 15, w: 700, col: COLS[n] });
  }
  k.at(X, Y, a, () => {
    for (const [e, col] of [[1, c.red], [-1, c.blue]]) { g.beginPath(); g.moveTo(0, -52); g.lineTo(e * 118, -62); g.quadraticCurveTo(e * 140, -112, e * 186, -84); g.quadraticCurveTo(e * 214, 0, e * 186, 84); g.quadraticCurveTo(e * 140, 112, e * 118, 62); g.lineTo(0, 52); g.closePath(); k.solid(col, [e > 0 ? 0 : -200, -90, 200, 180], { up: 0.3, down: 0.3 }); }
    for (const e of [-1, 1]) for (let i = 0; i < 6; i++) k.rod(e * (34 + i * 14) - 6, -70, 12, 140, c.copper, { edge: 0.4, r: 3 });
  });
  k.at(X, Y, a, () => { k.disc(0, 0, 34).solid(c.steel, [-34, -34, 68, 68], {}); });
  k.text('N', X + Math.cos(a) * 160, Y + Math.sin(a) * 160, { s: 20, w: 700, col: '#ffffff', halo: false }).text('S', X - Math.cos(a) * 160, Y - Math.sin(a) * 160, { s: 20, w: 700, col: '#ffffff', halo: false });
  k.arc(X, Y, 246, a + 0.55, a + 0.95).line(c.gold, -4);
  k.at(X + Math.cos(a + 0.95) * 246, Y + Math.sin(a + 0.95) * 246, a + 0.95 + Math.PI / 2, () => k.way([[-k.u(10), -k.u(7)], [k.u(2), 0], [-k.u(10), k.u(7)]]).line(c.gold, -4));
  // What comes out
  k.box(60, 560, 330, 210, 14, k.dark ? '#181e2f' : '#ffffff', { up: 0, down: 0.04 });
  for (let n = 0; n < 3; n++) { const pts = []; for (let i = 0; i <= 70; i++) pts.push([84 + i * 4.05, 665 - 66 * Math.cos(a - (n * Math.PI) / 3 * 1 - (70 - i) * 0.17) * (n === 1 ? -1 : 1)]); k.way(pts).line(COLS[n], -2.4); k.disc(pts[70][0], pts[70][1], k.u(4.5)).fill(COLS[n]); }
}

const sway = (m, s) => (s.calm ? 0.4 : Math.sin(s.clock * 3)) * (m.dark ? 0 : 1);
function wire(k, m, s) {
  const { c } = k, v = k.view, hot = clamp(m.out.share / 30), w = sway(m, s);
  k.ground(mix(k.dark ? '#24150f' : '#fbeee4', c.magma, 0.12 * hot));
  lattice(k, { a: 122, r: 47, col: c.copper, clock: s.calm ? 0 : s.clock * 0.6, jump: 1.6 + 6 * hot, x0: v.x0 - 60, y0: v.y0 - 60, x1: v.x1 + 60, y1: v.y1 + 60, each: (x, y) => { k.ball(x, y, 47, c.copper); if (k.px > 0.3) k.text('+', x, y, { s: 15, w: 700, halo: false, col: k.dark ? '#ffe9d8' : '#5a2a10' }); } });
  for (let i = 0; i < 130; i++) {
    const x = -300 + dice(i) * 2200 + w * 46 + Math.sin(s.clock * (1.4 + dice(i)) + i) * 16, y = -200 + dice(i + 77) * 1300 + Math.cos(s.clock * (1.1 + dice(i + 5)) + i * 2) * 16;
    k.way([[x - w * 34, y], [x, y]]).line(alpha(c.blue, 0.42), 7);
    k.ball(x, y, 11, c.blue, { edge: 0.3 });
  }
  k.arrow(800, 60, 230 * Math.sign(w || 1) * Math.max(0.35, Math.abs(w)), 0, c.gold, { w: 7 });
  k.text('the push, to and fro', 800, 112, { s: 14, w: 650, col: c.gold });
}
function atom(k, m, s) {
  const { c } = k, X = 800, Y = 450, shells = [[2, 96], [8, 168], [18, 256], [1, 390]];
  k.room(k.dark ? '#121524' : '#f5f3f8');
  k.glow(X, Y, 430, c.blue, 0.16);
  k.glow(X, Y, 300, c.blue, 0.24);
  shells.forEach(([n, r], j) => {
    k.disc(X, Y, r).line(alpha(j === 3 ? c.gold : c.blue, 0.4), 2, j === 3 ? [12, 10] : null);
    for (let i = 0; i < n; i++) { const q = (i / n) * TAU + s.clock * (0.7 - j * 0.14) * (j % 2 ? 1 : -1) + j, x = X + Math.cos(q) * r, y = Y + Math.sin(q) * r; if (j === 3) k.glow(x, y, 60, c.gold, 0.6); k.ball(x, y, j === 3 ? 17 : 13, j === 3 ? c.gold : c.blue); }
  });
  const N = 63;
  for (let i = 0; i < N; i++) { const q = i * 2.39996, r = 46 * Math.sqrt((i + 0.5) / N); k.ball(X + Math.cos(q) * r + Math.sin(s.clock * 5 + i) * 0.8, Y + Math.sin(q) * r, 9, i * 29 % 63 < 29 ? c.red : c.stone, { edge: 0.4 }); }
}
export const follow = { atom: { outer: (m) => { const q = (m.clock || 0) * (0.7 - 0.42) * 1 + 3; return [800 + Math.cos(q) * 390, 450 + Math.sin(q) * 390]; } } };
export const places = { city, plant, blades, gen, wire, atom };
