// Forces on a slope: a crate that is let go, and its surfaces so close that one sees the peaks.
import { TAU, alpha, clamp, dice, mix, tone } from '../paint.js';

const G = [9.81, 1.62, 3.71], RAD = Math.PI / 180, FOOT = [250, 780], LONG = 1130, WAY = 4.25, PER = 200; // units of a metre
export function sim(v) {
  const a = v.angle * RAD, weight = v.mass * G[v.world], pull = weight * Math.sin(a), press = weight * Math.cos(a), most = v.rough * press, slips = pull > most + 1e-9, hold = slips ? most : pull, acc = slips ? (pull - hold) / v.mass : 0;
  return { at(t) {
    const end = acc > 0 ? Math.sqrt((2 * WAY) / acc) : Infinity, u = Math.min(t, end), way = 0.5 * acc * u * u;
    return { a, way, over: t >= end, out: { pull, hold, press, weight, acc, speed: t >= end ? 0 : acc * u, way, hot: hold * way, slips: Number(slips) } };
  } };
}
const dir = (a) => [Math.cos(a), -Math.sin(a)];
/** The middle of the crate's lower side, on its way down the slope. */
function foot(m) { const [c, s] = dir(m.a), d = LONG - 170 - m.way * PER; return [FOOT[0] + c * d, FOOT[1] + s * d]; }
const middle = (m) => { const [x, y] = foot(m), [c, s] = dir(m.a); return [x + s * 74, y - c * 74]; };
const upper = (m) => { const [c, s] = dir(m.a); return [FOOT[0] + c * LONG, FOOT[1] + s * LONG]; };

export const follow = { slope: { block: middle, touch: foot, top: upper, tilt: (m) => [FOOT[0] + 150 * Math.cos(m.a / 2), FOOT[1] - 150 * Math.sin(m.a / 2)] } };
export const drags = { slope: [{ var: 'angle', dir: 'y', name: 'Steepness', at: upper, to: (x, y) => Math.atan2(FOOT[1] - y, Math.max(1, x - FOOT[0])) / RAD }] };
export const cover = { v: { angle: 31, rough: 0.3 }, t: 0.9, frame: { x: 790, y: 520, w: 1350 }, show: { forces: true } };

function hills(k, far) {
  for (const [y, col, seed, h] of far) {
    const pts = [[-900, 900]];
    for (let x = -900; x <= 2500; x += 85) pts.push([x, y - h * (0.35 + 0.65 * Math.sin(x / 310 + seed) ** 2) - h * 0.3 * dice(x + seed)]);
    pts.push([2500, 900]);
    k.soft(pts, false, 6).fill(col);
  }
}
function sky(k, v) {
  const { c, dark } = k, set = [[dark ? '#16243d' : '#bfdcf2', dark ? '#3b4a66' : '#f6efe2'], [dark ? '#04050a' : '#12141f', dark ? '#12141d' : '#2b2e3c'], [dark ? '#3a2119' : '#e9b98f', dark ? '#6b3f2b' : '#f7dfc2']][v.world];
  k.ground(...set, set[1]);
  if (v.world === 1) for (let i = 0; i < 90; i++) k.disc(dice(i) * 2600 - 500, dice(i + 200) * 560 - 60, k.u(0.6 + dice(i + 9) * 0.9)).fill(alpha('#ffffff', 0.35 + 0.5 * dice(i + 5)));
  if (v.world === 1) k.ball(250, 170, 62, '#4d8fd6'), k.disc(236, 158, 26, 15, 0.5).fill(alpha('#dcefe0', 0.55)), k.disc(268, 190, 18, 10, -0.4).fill(alpha('#ffffff', 0.6));
  else k.glow(300, 170, 260, dark ? '#ffdf9e' : '#fff3c9', dark ? 0.35 : 0.9), k.ball(300, 170, v.world === 2 ? 26 : 40, dark ? '#f3cf8d' : '#ffe9a8', { edge: 0 });
  const g = [[dark ? '#24344e' : '#b7cfdb', dark ? '#1f3c3b' : '#a5c79c', dark ? '#1a2f2b' : '#86b27d'], [dark ? '#2b2d36' : '#6f7280', dark ? '#24262e' : '#8b8d98', dark ? '#1d1f26' : '#a4a5ad'], [dark ? '#5a3225' : '#d99a70', dark ? '#4a281d' : '#c98258', dark ? '#3a1f17' : '#b56f49']][v.world];
  hills(k, [[600, g[0], 1, 130], [690, g[1], 4, 80]]);
  k.rect(-1200, 780, 4400, 900).fill(g[2]);
  k.rect(-1200, 780, 4400, 6).fill(alpha('#ffffff', 0.12));
  return c;
}
function crate(k, m, v) {
  const [x, y] = foot(m), s = 1.05 + 0.3 * Math.cbrt(v.mass / 50);
  k.at(x, y, -m.a, () => {
    k.shadow(0, 2, 92 * s, 10, 0.5);
    const w = 128 * s, h = 116 * s, { c } = k, wood = c.wood;
    k.box(-w / 2, -h, w, h, 5, wood, { lift: 0 });
    for (let i = 1; i < 4; i++) k.way([[-w / 2 + 12, -h + (h * i) / 4], [w / 2 - 12, -h + (h * i) / 4]]).line(alpha(tone(wood, -0.6), 0.5), 1.6);
    if (k.see(w, 60, 120) > 0) for (let i = 0; i < 9; i++) k.way([[-w / 2 + 16 + dice(i) * 60, -h + 9 + (i * h) / 9], [-w / 2 + 50 + dice(i + 4) * 66, -h + 10 + (i * h) / 9]]).line(alpha(tone(wood, -0.5), 0.22), 1.1);
    for (const e of [-1, 1]) k.box(e < 0 ? -w / 2 : w / 2 - 15, -h, 15, h, 3, tone(wood, 0.1), {});
    k.box(-w / 2, -h, w, 14, 3, tone(wood, 0.14), {}).box(-w / 2, -14, w, 14, 3, tone(wood, -0.05), {});
    for (const [a, b] of [[-w / 2 + 8, -h + 7], [w / 2 - 8, -h + 7], [-w / 2 + 8, -7], [w / 2 - 8, -7]]) k.ball(a, b, 2.6, c.iron, { edge: 0 });
    k.text(`${v.mass} kg`, 0, -h / 2, { s: Math.min(15, 18 * k.px * 1.6), col: tone(wood, -0.75), halo: false, w: 700 });
  });
}
function slope(k, m, s) {
  const { v } = s, c = k.c;
  sky(k, v);
  const top = upper(m), [cx, sy] = dir(m.a), deep = 780;
  k.shadow(FOOT[0] + 560, 788, 640, 22, 0.35);
  // The wedge: boards on a frame
  k.way([[FOOT[0] - 10, deep], [top[0], top[1]], [top[0], deep]], true).solid(mix(c.stone, c.wood, 0.35), [FOOT[0], top[1], LONG, deep - top[1]], { up: 0.1, down: 0.34 });
  k.within(() => { for (let i = 1; i < 9; i++) k.way([[FOOT[0] - 60, deep - i * 78], [top[0] + 40, deep - i * 78]]).line(alpha(tone(c.stone, -0.6), 0.2), 2); for (let i = 0; i < 60; i++) k.way([[FOOT[0] + ((i * 131) % 1100), deep - Math.floor(i / 7) * 78], [FOOT[0] + ((i * 131) % 1100), deep - Math.floor(i / 7) * 78 - 78]]).line(alpha(tone(c.stone, -0.6), 0.16), 2); });
  const face = mix(c.glass, mix(c.wood, c.stone, 0.5), clamp(v.rough * 2.2));
  k.at(FOOT[0], FOOT[1], -m.a, () => {
    k.rect(-14, 0, LONG + 14, 20, 4).solid(face, [0, 0, LONG, 20], { up: 0.4, down: 0.2 });
    const n = Math.round(v.rough * 90); // what one sees of the roughness
    for (let i = 0; i < n; i++) k.disc(dice(i) * LONG, 1.5, 3 + dice(i + 7) * 4, 2.4).fill(tone(face, -0.25));
    if (v.rough < 0.08) k.way([[10, 3], [LONG - 10, 3]]).line(alpha('#ffffff', 0.8), 2.4);
  });
  k.box(FOOT[0] - 34, 716, 30, 66, 5, c.iron); // what stops it below
  // The angle
  k.arc(FOOT[0], FOOT[1], 150, -m.a, 0).line(c.gold, -2.4);
  k.way([[FOOT[0], FOOT[1]], [FOOT[0] + 210, FOOT[1]]]).line(alpha(c.gold, 0.7), -1.4, [5, 5]);
  if (m.a > 0.03) k.text(`${v.angle}°`, FOOT[0] + 185 * Math.cos(m.a / 2), FOOT[1] - 185 * Math.sin(m.a / 2), { s: 15, w: 700, col: c.gold });
  crate(k, m, v);
  if (!s.show.forces && !s.show.split) return;
  // The longest arrow stays in the picture, the others keep their proportion to it.
  const o = m.out, [x, y] = middle(m), per = 330 / Math.max(o.weight, 1) * (0.55 + 0.45 * Math.min(1, o.weight / 300)), nx = -Math.sin(m.a), ny = -Math.cos(m.a);
  if (s.show.split) {
    const dx = -cx * o.pull * per, dy = -sy * o.pull * per, px = -nx * o.press * per, py = -ny * o.press * per;
    k.way([[x + dx, y + dy], [x + dx + px, y + dy + py], [x + px, y + py]]).line(alpha(c.ink, 0.5), -1.2, [4, 4]);
    k.arrow(x, y, dx, dy, c.coral, { w: 4, name: `along ${o.pull.toFixed(0)} N` });
    k.arrow(x, y, px, py, c.violet, { w: 4, name: `pressing ${o.press.toFixed(0)} N` });
  }
  k.arrow(x, y, 0, o.weight * per, c.gold, { w: 4.5, name: `weight ${o.weight.toFixed(0)} N` });
  if (!s.show.forces) return;
  k.arrow(x, y, nx * o.press * per, ny * o.press * per, c.teal, { w: 4, name: `surface ${o.press.toFixed(0)} N` });
  const [fx, fy] = foot(m);
  k.arrow(fx, fy - 4, cx * o.hold * per, sy * o.hold * per, c.blue, { w: 4, name: `friction ${o.hold.toFixed(0)} N` });
}

// Two surfaces, a fifth of a millimetre wide. What slides above comes from the right.
const edge = (x, seed, h) => h * (0.55 * Math.sin(x / 47 + seed) + 0.3 * Math.sin(x / 19 + seed * 3.1) + 0.24 * Math.sin(x / 101 + seed * 1.7));
function grain(k, m, s) {
  const { c } = k, { v } = s, rough = 14 + v.rough * 74, shift = -m.way * 5200, under = mix(c.stone, c.steel, 0.25), over = c.wood;
  k.ground(k.dark ? '#0d1017' : '#eef1f4');
  const low = (x) => 505 + edge(x, 1, rough), high = (x) => 440 + edge(x - shift, 5, rough);
  let nearest = 1e9;
  for (let x = -300; x < 1900; x += 9) nearest = Math.min(nearest, low(x) - high(x));
  const sink = nearest + 5; // the upper one lies on the highest peaks and presses them a little flat
  const up = (x) => high(x) + sink, A = [], B = [];
  for (let x = k.view.x0 - 20; x <= k.view.x1 + 20; x += Math.max(4, k.u(3))) A.push([x, low(x)]), B.push([x, Math.min(up(x), low(x) + 3)]);
  k.way([...A, [k.view.x1 + 20, 1700], [k.view.x0 - 20, 1700]], true).solid(under, [0, 380, 1600, 700], { edge: 0.7, up: 0.3 });
  k.way([...B, [k.view.x1 + 20, -900], [k.view.x0 - 20, -900]], true).solid(over, [0, -300, 1600, 860], { edge: 0.7, down: 0.18 });
  // Grain and crystals, so that the two are different stuff
  for (let i = 0; i < 46; i++) { const x = ((((dice(i) * 2600 + shift) % 2600) + 2600) % 2600) - 500, y = 20 + dice(i + 60) * 290; k.way([[x, y], [x + 150 + dice(i + 3) * 190, y + 9]]).line(alpha(tone(over, -0.5), 0.24), 4); }
  const hot = clamp(m.out.hold * m.out.speed / 160);
  for (let i = 0; i < 26; i++) { const x = dice(i + 30) * 2400 - 400, y = 610 + dice(i + 90) * 330, r = 60 + dice(i) * 70; k.way([0, 1, 2, 3, 4, 5].map((q) => [x + Math.cos(q * 1.05 + i) * r * (0.7 + 0.4 * dice(i * 7 + q)), y + Math.sin(q * 1.05 + i) * r * 0.62]), true).line(alpha(tone(under, -0.6), 0.2), 3); }
  // The peaks that meet
  let run = null;
  for (let x = -200; x <= 1800; x += 6) {
    const meet = up(x) > low(x) - 4;
    if (meet && run === null) run = x;
    if (!meet && run !== null) { k.glow((run + x) / 2, low((run + x) / 2), 46 + (x - run), c.magma, 0.35 + 0.5 * hot); k.way([[run, low(run)], [(run + x) / 2, low((run + x) / 2) + 1], [x, low(x)]]).line(c.fire, 6); run = null; }
  }
  if (m.out.slips) k.arrow(980, 170, -240, 0, c.coral, { w: 5, name: 'the block slides' });
  else k.text('at rest', 800, 170, { s: 15, w: 650 });
}

/** One peak on another, a few hundred atoms wide: the upper ones drag the lower ones along until they let go. */
function atoms(k, m, s) {
  const { c } = k, hot = clamp(m.out.hold * m.out.speed / 160), under = mix(c.stone, c.steel, 0.4), over = c.wood, moves = m.out.slips && !m.over, step = moves && !s.calm ? (s.clock * 0.9) % 1 : 0.35, drag = moves ? step ** 1.6 * 62 : 8, beat = s.calm ? 0 : s.clock * 16;
  k.ground(k.dark ? '#0d1017' : '#eef1f4');
  const a = 62, r = 33, snap = moves ? clamp((0.16 - step) / 0.16) : 0;
  k.glow(800, 450, 620, c.magma, 0.1 + 0.3 * hot + 0.25 * snap);
  for (const up of [0, 1]) for (let j = 7; j >= 0; j--) for (let i = -16; i < 17; i++) {
    const wide = 5.2 + j * 1.7 + 0.6 * Math.sin(j * 2.2 + up), y = up ? 450 - (j + 0.5) * a * 0.87 : 450 + (j + 0.5) * a * 0.87, x0 = 800 + (i + (j % 2) * 0.5) * a;
    if (Math.abs(i + (j % 2) * 0.5) > wide || y < k.view.y0 - 50 || y > k.view.y1 + 50) continue;
    const lean = Math.exp(-j / 2.1) * drag * (up ? 0.45 : -1), sh = 1.4 + 7 * hot * Math.exp(-j / 5) + 9 * snap * Math.exp(-j / 1.6);
    k.ball(x0 + (up ? -drag + lean : lean) + Math.sin(beat + i * 2.1 + j * 3.7) * sh, y + Math.cos(beat * 1.13 + i * 1.7 + j) * sh, r, mix(up ? over : under, c.magma, clamp((hot * 0.7 + snap * 0.5) * Math.exp(-j / 2.6))), { edge: 0.3 });
  }
  k.arrow(960, 90, -260, 0, moves ? c.coral : c.dust, { w: 5, name: moves ? 'the block slides' : 'the block pulls, but they hold' });
}
export const places = { slope, grain, atoms };
export const lives = true;
