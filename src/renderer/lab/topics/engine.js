// One cylinder of a petrol engine, cut open, and the mixture in it. What burns and how it presses is worked out degree by degree.
import { TAU, alpha, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';

const BORE = 0.086, STROKE = 0.086, ROD = 0.143, AREA = (Math.PI * BORE ** 2) / 4, SWEPT = AREA * STROKE, R = 287, FUEL = 2.8e6, KEPT = 0.72, HOT = 1.3, COLD = 1.35;
/** How far the piston is below the top, 0 to 1. */
const down = (deg) => { const a = (deg * Math.PI) / 180, r = STROKE / 2; return (r + ROD - (r * Math.cos(a) + Math.sqrt(ROD ** 2 - (r * Math.sin(a)) ** 2))) / STROKE; };
const memo = new Map();
function cycle(v) {
  const key = `${v.gas} ${v.squeeze} ${v.spark} ${v.rpm}`;
  if (memo.has(key)) return memo.get(key);
  const clear = SWEPT / (v.squeeze - 1), vol = (d) => clear + SWEPT * down(d), intake = (0.28 + 0.72 * (v.gas / 100)) * 1e5, T0 = 335, mass = (intake * vol(180)) / (R * T0), Q = mass * FUEL * 0.96;
  const p = new Float64Array(721), T = new Float64Array(721), burnt = new Float64Array(721), from = 360 - v.spark, lasts = 46 + v.rpm / 190;
  for (let d = 0; d <= 180; d++) (p[d] = lerp(1.05e5, intake, smooth(0, 30, d))), (T[d] = lerp(700, T0, smooth(0, 70, d)));
  let work = 0, top = 0;
  for (let d = 181; d <= 540; d++) {
    const a = vol(d - 1), b = vol(d), x = (q) => (q <= from ? 0 : 1 - Math.exp(-5 * ((q - from) / lasts) ** 3)), g = d < from ? COLD : HOT;
    burnt[d] = x(d);
    p[d] = Math.max(0.9e5, p[d - 1] * (a / b) ** g + ((g - 1) * Q * KEPT * (x(d) - x(d - 1))) / b);
    T[d] = (p[d] * b) / (mass * R);
    work += ((p[d] + p[d - 1]) / 2) * (b - a);
    top = Math.max(top, p[d]);
  }
  const last = p[540];
  for (let d = 541; d <= 720; d++) (p[d] = lerp(last, 1.08e5, smooth(540, 575, d))), (T[d] = lerp(T[540], 900, smooth(540, 640, d))), (burnt[d] = 1);
  work -= (1.08e5 - intake) * SWEPT;
  // The last of the mixture is squeezed by the flame. Hot enough, and with time for it, it lights by itself.
  const last0 = T0 * (top / intake) ** (1 - 1 / COLD), knock = last0 > 985 + v.rpm / 60 && v.gas > 40;
  const got = { p, T, burnt, vol, work, top, knock, eff: (work / Q) * 100, turn: work / (4 * Math.PI), power: (work * v.rpm) / 120e3 };
  if (memo.size > 80) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const c = cycle(v), of = (list, d) => { const i = Math.min(719, Math.floor(d)); return lerp(list[i], list[i + 1], d - i); };
  const at = (t) => { const d = clamp(t, 0, 720); return { d, v, burnt: of(c.burnt, d), down: down(d), out: { press: of(c.p, d) / 1e5, temp: of(c.T, d) - 273, work: c.work, turn: c.turn, power: c.power, eff: c.eff, knock: Number(c.knock), top: c.top / 1e5 } }; };
  const loop = [];
  for (let d = 0; d <= 720; d += 4) loop.push([c.vol(d) * 1e6, c.p[d] / 1e5]);
  return { at, own: { loop: (m) => ({ lines: [{ name: 'Pressure', pts: loop, hue: 'coral', closed: true, fill: true }], loop: true, dots: [{ x: c.vol(m.d) * 1e6, y: m.out.press }], say: `Area: ${Math.round(c.work)} J`, x: [0, 570] }) } };
}

const CX = 800, CY = 715, r = 92, L = 306, HEAD = 212, HALF = 112;
const pin = (d) => { const a = (d * Math.PI) / 180; return [CX + Math.sin(a) * r, CY - Math.cos(a) * r]; };
const crown = (m) => HEAD + (2 * r) / (m.v.squeeze - 1) + 2 * r * m.down; // the upper face of the piston
const wrist = (m) => CY - L - r + 2 * r * m.down;
export const follow = { whole: { piston: (m) => [CX - 70, wrist(m) + 4], rod: (m) => { const [x, y] = pin(m.d); return [(CX + x) / 2 + 6, (wrist(m) + y) / 2]; }, gas: (m) => [CX + 58, Math.max(HEAD + 12, (HEAD + crown(m)) / 2)] } };
export const cover = { t: 398, v: { spark: 25 }, frame: { x: 800, y: 420, w: 1130 } };
const lift = (d, from, to) => (d > from && d < to ? Math.sin(((d - from) / (to - from)) * Math.PI) : 0);
/** The colour of the gas: cool mixture, fire, smoke. */
function gasOf(k, m) {
  const { c } = k, T = m.out.temp + 273, hot = clamp((T - 700) / 1700);
  return m.d > 360 - m.v.spark && m.d < 660 ? mix(mix(c.stone, c.magma, clamp(hot * 1.6)), c.fire, clamp(hot * 1.5 - 0.6)) : m.d >= 660 ? c.stone : mix(c.glass, c.teal, 0.25 * (m.d / 360));
}

function whole(k, m, s) {
  const { g, c } = k, d = m.d, metal = c.steel, inn = lift(d, -6, 200), out = lift(d, 520, 726), y0 = crown(m), wy = wrist(m), gas = gasOf(k, m), fire = clamp((m.out.temp - 700) / 1500) * (d > 340 && d < 560 ? 1 : 0.2);
  k.room(c.paper, 800, 420, 1050);
  k.shadow(800, 880, 420, 26, 0.5);
  // The block, cut through: iron with channels for the water
  const block = tone(c.iron, k.dark ? 0 : 0.1);
  k.way([[596, 206], [1004, 206], [1004, 520], [1064, 596], [1064, 800], [1010, 868], [590, 868], [536, 800], [536, 596], [596, 520]], true).solid(block, [536, 206, 528, 660], { lift: 14 });
  k.soft([[620, 600], [800, 545], [980, 600], [1020, 715], [975, 815], [800, 842], [625, 815], [580, 715]]).fill(tone(c.lead, k.dark ? -0.55 : -0.1));
  for (const e of [-1, 1]) {
    k.rect(CX + e * 162 - 22, 236, 44, 250, 18).solid(c.water, [CX + e * 162 - 22, 236, 44, 250], { up: 0.15 });
    for (let i = 0; i < 6; i++) { const q = ((s.clock * 0.13 + i / 6) % 1); k.disc(CX + e * 162 + Math.sin(i * 2.4) * 9, 474 - q * 222, 4.4).fill(alpha('#ffffff', 0.5 * Math.sin(q * Math.PI))); }
  }
  // The cylinder: gas, and the polished walls
  k.rect(CX - HALF, HEAD, HALF * 2, 350).fill(tone(c.lead, k.dark ? -0.6 : -0.25));
  k.rect(CX - HALF, HEAD, HALF * 2, y0 - HEAD).fill(tone(gas, k.dark ? -0.12 : 0.12));
  k.within(() => {
    if (fire > 0.05) {
      const grow = clamp((d - (360 - m.v.spark)) / 50), w = lerp(20, 210, grow);
      k.bright(() => { k.glow(CX, HEAD + 6, w * 1.35, c.fire, 0.85 * fire); k.glow(CX, HEAD, w * 0.7, '#fff3cf', 0.8 * fire); });
    }
    const n = 34, speed = 0.4 + Math.sqrt(Math.max(280, m.out.temp + 273)) / 22, room = y0 - HEAD;
    for (let i = 0; i < n; i++) {
      const x = CX + Math.sin(s.clock * speed * (0.5 + dice(i)) + i * 7.3) * (HALF - 9), y = HEAD + (0.5 + 0.48 * Math.sin(s.clock * speed * (0.6 + dice(i + 40)) + i * 3.1)) * room, burnt = dice(i + 80) < m.burnt;
      k.disc(x, y, 3.4).fill(burnt ? alpha(tone(c.fire, k.dark ? 0.55 : -0.35), 0.75) : i % 3 ? alpha(tone(c.water, k.dark ? 0.5 : -0.3), 0.8) : alpha(c.green, 0.95));
    }
  });
  for (const e of [-1, 1]) k.rod(CX + e * (HALF + 7) - 8, HEAD, 16, 352, c.steel, { edge: 0.5 });

  // The head with its two ports
  k.way([[572, 78], [1028, 78], [1028, 212], [572, 212]], true).solid(tone(block, 0.06), [572, 78, 456, 134], {});
  const port = (e) => through([[CX + e * 330, 98], [CX + e * 210, 104], [CX + e * 110, 132], [CX + e * 72, 206]], false, 10);
  for (const [e, col] of [[-1, c.glass], [1, tone(c.magma, -0.1)]]) {
    k.way(port(e)).line(tone(block, -0.5), 74).line(mix(tone(c.lead, k.dark ? -0.5 : 0.1), col, 0.3), 64);
    const on = e < 0 ? inn : out;
    if (on > 0.02) k.run(port(e), 15, (e < 0 ? 1 : -1) * s.clock * 0.42, (x, y, a, q, i) => { const w = (dice(i) - 0.5) * 40; k.disc(x - Math.sin(a) * w, y + Math.cos(a) * w, 4.4).fill(e > 0 ? alpha(tone(c.stone, k.dark ? 0.35 : -0.2), on) : i % 4 ? alpha(tone(c.water, k.dark ? 0.5 : -0.2), on) : alpha(c.green, on)); });
  }
  k.rod(CX + 330, 58, 26, 80, c.steel, {}).rod(CX - 356, 58, 26, 80, c.steel, {});
  // Valves, springs and cams
  for (const [e, open, turn] of [[-1, inn, 97], [1, out, 623]]) {
    const x = CX + e * 72, y = 206 + open * 26;
    k.rod(x - 5, y - 162, 10, 160, c.steel, { edge: 0.5 });
    k.way([[x - 41, y + 8], [x + 41, y + 8], [x + 36, y - 2], [x + 9, y - 18], [x - 9, y - 18], [x - 36, y - 2]], true).solid(e > 0 ? mix(c.steel, c.magma, 0.28) : c.steel, [x - 41, y - 18, 82, 26], { up: 0.4 });
    const top = y - 166, coil = 6;
    for (let i = 0; i < coil; i++) { const q = lerp(top + 10, 76, i / (coil - 1)); k.way([[x - 19, q], [x + 19, q - 4]]).line(tone(c.brass, -0.4), 5).line(c.brass, 3); }
    k.box(x - 23, top, 46, 9, 3, c.steel);
    const a = ((d - turn) / 2) * (Math.PI / 180), cy = 6; // it turns once while the crank turns twice
    k.at(x, cy, a + Math.PI, () => { g.beginPath(); g.arc(0, 0, 25, 0.35, Math.PI - 0.35); g.quadraticCurveTo(-22, -26, -8, -49); g.arc(0, -46, 9, Math.PI, 0); g.quadraticCurveTo(22, -26, 24, 9); g.closePath(); k.solid(c.steel, [-25, -52, 50, 78], { up: 0.36 }); });
    k.ball(x, cy, 8, c.lead);
  }
  // Spark plug
  const lit = d > 360 - m.v.spark - 2 && d < 360 - m.v.spark + 26;
  k.box(CX - 11, 26, 22, 62, 5, c.bone).box(CX - 17, 86, 34, 22, 4, c.steel).rod(CX - 10, 108, 20, 96, c.steel).rod(CX - 3, 200, 6, 17, c.brass, { edge: 0 });
  k.way([[CX + 10, 205], [CX + 10, 225], [CX - 2, 225]]).line(c.iron, 4);
  if (lit) k.bright(() => { k.glow(CX, 221, 90, '#bcd6ff', 1); k.way([[CX, 216], [CX + 3, 219], [CX - 2, 222], [CX + 1, 225]]).line('#ffffff', 2.6); });

  // Crank with its counterweight, rod, piston
  const a = (d * Math.PI) / 180, [px, py] = pin(d);
  k.at(CX, CY, a, () => {
    g.beginPath(); g.arc(0, 0, 124, 0.42, Math.PI - 0.42); g.quadraticCurveTo(-52, 6, -34, -r); g.arc(0, -r, 34, Math.PI, 0); g.quadraticCurveTo(52, 6, 113, 51); g.closePath();
    k.solid(tone(c.iron, k.dark ? 0.2 : 0.3), [-124, -r - 34, 248, r + 160], { up: 0.3, down: 0.35 });
    k.arc(0, 0, 104, 0.6, Math.PI - 0.6).line(alpha('#ffffff', 0.14), 4);
  });
  k.ball(CX, CY, 35, c.steel).disc(CX, CY, 9).fill(tone(c.lead, -0.4));
  const ra = Math.atan2(py - wy, px - CX) - Math.PI / 2;
  k.at(CX, wy, ra, () => { k.way([[-14, 10], [14, 10], [22, L - 26], [-22, L - 26]], true).solid(tone(c.steel, 0.05), [-22, 0, 44, L], { up: 0.42 }); k.way([[-6, 40], [6, 40], [10, L - 60], [-10, L - 60]], true).fill(alpha(tone(c.steel, -0.6), 0.32)); });
  k.disc(px, py, 41).solid(c.steel, [px - 41, py - 41, 82, 82], { up: 0.36 });
  k.ball(px, py, 23, c.brass);
  k.shadow(CX, y0 + 118, HALF - 4, 12, 0.5);
  k.rect(CX - HALF + 2, y0, HALF * 2 - 4, 112, [6, 6, 12, 12]).solid(c.steel, [CX - HALF, y0, HALF * 2, 112], { up: 0.5, down: 0.34, edge: 0.7 });
  k.rod(CX - HALF + 2, y0 + 1, HALF * 2 - 4, 110, c.steel, { lie: false, r: 5, edge: 0.5 });
  for (let i = 0; i < 3; i++) k.rect(CX - HALF, y0 + 14 + i * 15, HALF * 2, 6, 1).fill(tone(c.lead, -0.35)), k.rect(CX - HALF, y0 + 14 + i * 15, HALF * 2, 1.6).fill(alpha('#ffffff', 0.35));
  k.ball(CX, wy, 21, tone(c.steel, -0.1)).disc(CX, wy, 11).fill(tone(c.lead, -0.3));
  if (fire > 0.1) k.bright(() => k.dim(fire * 0.6, () => k.rect(CX - HALF, y0, HALF * 2, 7).fill(c.fire)));
  if (m.out.knock && d > 366 && d < 398) for (const e of [-1, 1]) for (let i = 0; i < 3; i++) k.arc(CX + e * HALF, HEAD + 22, 16 + i * 14 + (d - 366), e > 0 ? -1.1 : Math.PI - 1.1, e > 0 ? 1.1 : Math.PI + 1.1).line(c.red, -2.6);
  if (m.out.knock) k.text('knocks', CX + 190, HEAD - 160, { col: c.red, w: 700, s: 15 });

  if (s.show.forces) {
    const push = clamp(m.out.press / 60, 0, 1.2) * 190, turn = Math.sin(a + 0.2);
    if (push > 8) for (const x of [-62, 0, 62]) k.arrow(CX + x, y0 - Math.min(20, y0 - HEAD), 0, push * 0.8, c.coral, { w: 4.5 });
    if (d > 362 && d < 540 && push > 6) k.arrow(px, py, Math.cos(a) * push * Math.max(0.15, turn), Math.sin(a) * push * Math.max(0.15, turn), c.gold, { w: 5, name: 'turns the crank' });
  }
  const back = 158, a0 = -0.5, a1 = 0.75;
  k.arc(CX, CY, back, a0, a1).line(alpha(c.gold, 0.9), -3);
  k.at(CX + Math.cos(a1) * back, CY + Math.sin(a1) * back, a1 + Math.PI / 2, () => k.way([[-k.u(10), -k.u(6)], [k.u(3), 0], [-k.u(10), k.u(6)]]).line(c.gold, -3));
}

/** The mixture so close that one sees what flies about in it: chains of fuel, oxygen, nitrogen, and what becomes of them. */
function molecule(k, x, y, turn, kind, u) {
  const { c } = k, O = c.red, C = k.dark ? '#59606f' : '#4b5160', Hy = k.dark ? '#eef0f4' : '#dfe3ea', N = c.blue;
  k.at(x, y, turn, () => {
    if (kind === 'fuel') { for (let i = 0; i < 8; i++) { const cx = (i - 3.5) * 13 * u, cy = (i % 2 ? 6 : -6) * u; k.ball(cx, cy + (i % 2 ? 11 : -11) * u, 5 * u, Hy, { edge: 0.2 }); k.ball(cx, cy, 9 * u, C); } k.ball(-59 * u, -4 * u, 5 * u, Hy).ball(59 * u, 4 * u, 5 * u, Hy); }
    else if (kind === 'co2') k.ball(-16 * u, 0, 10 * u, O), k.ball(16 * u, 0, 10 * u, O), k.ball(0, 0, 10 * u, C);
    else if (kind === 'h2o') k.ball(-10 * u, 8 * u, 6 * u, Hy), k.ball(10 * u, 8 * u, 6 * u, Hy), k.ball(0, 0, 11 * u, O);
    else { const col = kind === 'o2' ? O : N; k.ball(-8 * u, 0, 11 * u, col), k.ball(8 * u, 0, 11 * u, col); }
  });
}
const wall = (m) => lerp(300, 720, smooth(0, 1, (crown(m) - HEAD) / (2 * r + 40)));
/** Where a molecule is just now, and how near to the piston. */
function flies(i, m) {
  const t = (m.clock || 0) * Math.sqrt(m.out.temp + 273) / 30, tri = Math.abs((((t * (0.12 + 0.24 * dice(i + 50)) + dice(i + 99)) % 1) + 1) % 1 * 2 - 1);
  return [800 + 1050 * Math.sin(t * (0.22 + 0.3 * dice(i)) + i * 5.1), -80 + tri * (wall(m) + 42), tri, t];
}
follow.mix = { fuel: (m) => flies(17, m), air: (m) => flies(5, m), hits: (m) => [860, wall(m) + 10] };
function inside(k, m, s) {
  const { c } = k, y0 = wall(m), T = m.out.temp + 273, gas = gasOf(k, m), v = k.view;
  k.ground(tone(mix(gas, c.paper, 0.72), k.dark ? -0.3 : 0.1), tone(mix(gas, c.paper, 0.45), k.dark ? -0.15 : 0.1));
  const hot = clamp((T - 900) / 1500);
  if (hot > 0) k.glow(800, 60, 900, c.fire, 0.55 * hot);
  const kinds = (i) => { const q = i % 17; if (q === 0) return dice(i + 2) < m.burnt ? 'co2' : 'fuel'; if (q < 4) return dice(i + 3) < m.burnt ? (q === 1 ? 'co2' : 'h2o') : 'o2'; return 'n2'; };
  for (let i = 0; i < 80; i++) {
    const [x, y, tri, t] = flies(i, m), kind = kinds(i), u = 1.25;
    molecule(k, x, y, t * (dice(i + 7) - 0.5) * 2 + i, kind, u);
    if (tri > 0.985) k.glow(x, y0, 70, hot > 0.2 ? c.fire : c.glass, 0.7);
  }
  // The piston: a wall of metal atoms, which the hits push down
  const a = 58, beat = s.clock * 22, shake = 1 + 4 * hot, from = Math.floor(v.x0 / a) - 1;
  k.rect(v.x0 - 5, y0 + 20, v.x1 - v.x0 + 10, 1400).fill(tone(c.steel, k.dark ? -0.62 : -0.3));
  for (let j = Math.min(8, Math.ceil((v.y1 - y0) / a) + 1); j >= 0; j--) for (let i = from; i * a < v.x1 + a; i++) k.ball((i + (j % 2) / 2) * a + Math.sin(beat + i * 2.1 + j) * shake, y0 + 27 + j * a * 0.86 + Math.cos(beat + i + j * 2.3) * shake, 30, tone(c.steel, -0.09 * j), { edge: 0.4 });
  k.text(m.d < 180 ? 'Fresh mixture streams in' : m.burnt < 0.02 ? 'Squeezed closer and closer' : m.burnt < 0.97 ? 'It burns: fuel and oxygen become water and carbon dioxide' : m.d < 540 ? 'Hot gas pushes the piston down' : 'The burnt gas is driven out', 800, y0 + 130, { s: 15, w: 650 });
}
export const places = { whole, mix: inside };
