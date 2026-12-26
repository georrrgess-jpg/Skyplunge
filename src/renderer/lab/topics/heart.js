// The heart from the front, cut open; the threads in its muscle; and a capillary. The left half is reckoned as a pump that
// gets stiff and soft again, with a stretchy pipe and a resistance behind it.
import { TAU, alpha, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';

const N = 240, memo = new Map();
function beat(v) {
  const key = Object.values(v).join(' ');
  if (memo.has(key)) return memo.get(key);
  const T = 60 / v.rate, peak = 0.29 * Math.sqrt(T), rest = peak * 0.62, E1 = (2.9 * v.force) / 100, E0 = 0.064, V0 = 6, R = (1.06 * v.narrow) / 100, C = 1.36 / (v.stiff / 100), dt = 0.001, steps = Math.round(T / dt);
  const act = (t) => (t < peak ? (1 - Math.cos((Math.PI * t) / peak)) / 2 : t < peak + rest ? (1 + Math.cos((Math.PI * (t - peak)) / rest)) / 2 : 0);
  let V = 120, P = 85, out = [];
  for (let n = 0; n < 14; n++) {
    out = [];
    for (let i = 0; i < steps; i++) {
      const t = i * dt, a = act(t), p = (E0 + (E1 - E0) * a) * (V - V0), atrium = 8.1 * (100 / v.narrow) ** 0.45 + 6 * Math.exp(-(((t - T + 0.07) / 0.045) ** 2)), qi = Math.max(0, (atrium - p) / 0.021), qo = Math.max(0, (p - P) / 0.022);
      V += (qi - qo) * dt;
      P += ((qo - P / R) / C) * dt;
      out.push([p, P, V, a, qi, qo]);
    }
  }
  const list = Array.from({ length: N + 1 }, (_, i) => out[Math.min(steps - 1, Math.round((i / N) * steps)) % steps]), vs = out.map((x) => x[2]), ps = out.map((x) => x[1]), most = Math.max(...vs), stroke = most - Math.min(...vs);
  let gone = 0, came = 0;
  const sums = list.map((x) => [(gone += x[5]), (came += x[4])]);
  const got = { list, sums: sums.map(([a, b]) => [a / (gone || 1), b / (came || 1)]), stroke, share: (stroke / most) * 100, flow: (stroke * v.rate) / 1000, high: Math.max(...ps), low: Math.min(...ps) };
  if (memo.size > 60) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const b = beat(v);
  return { at(t) {
    const x = clamp(t) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i, q = b.list[i].map((n, k) => lerp(n, b.list[i + 1][k], f)), s = b.sums[i].map((n, k) => lerp(n, b.sums[i + 1][k], f));
    return { t, act: q[3], fills: clamp(q[4] / 400), pumps: clamp(q[5] / 400), gone: s[0], came: s[1], v, out: { lv: q[0], ao: q[1], vol: q[2], stroke: b.stroke, flow: b.flow, high: b.high, low: b.low, share: b.share } };
  } };
}
export const pace = (v) => (v.rate / 60) * 0.5;
export const when = (t, v) => `${((t * 60) / v.rate).toFixed(2)} s`;
export const cover = { t: 0.17, frame: { x: 800, y: 480, w: 1330 } };

const CAVES = {
  lv: [[905, 482], [1000, 520], [1018, 640], [945, 762], [868, 806], [838, 700], [850, 565]], rv: [[640, 505], [765, 540], [796, 655], [812, 782], [722, 742], [628, 648], [596, 566]],
  ra: [[560, 352], [660, 340], [702, 416], [672, 482], [582, 492], [526, 430]], la: [[895, 350], [1010, 338], [1062, 396], [1022, 450], [915, 450], [868, 402]],
};
const BODY = [[498, 430], [540, 318], [676, 292], [800, 322], [930, 290], [1078, 318], [1112, 430], [1096, 610], [1012, 766], [864, 880], [742, 836], [592, 710], [518, 570]];
const AORTA = through([[884, 560], [868, 460], [842, 330], [872, 190], [980, 140], [1082, 190], [1110, 320]]), LUNG = through([[742, 600], [744, 480], [762, 370], [800, 262], [742, 215], [630, 210], [520, 232]]), LUNG2 = through([[762, 370], [812, 262], [900, 236], [1010, 262]]);
const UPPER = through([[606, 40], [604, 200], [606, 380]]), LOWER = through([[600, 960], [592, 800], [560, 640], [580, 470]]), VEINS = [through([[1330, 350], [1190, 348], [1030, 380]]), through([[1330, 432], [1190, 428], [1030, 410]])];
const IN_R = through([[606, 40], [606, 250], [612, 400], [664, 490], [700, 600], [745, 700]]), OUT_R = through([[745, 700], [744, 520], [762, 370], [800, 262], [742, 215], [630, 210], [520, 232]]), IN_L = through([[1330, 350], [1190, 348], [990, 395], [945, 470], [930, 600], [905, 720]]), OUT_L = through([[905, 720], [884, 560], [868, 460], [842, 330], [872, 190], [980, 140], [1082, 190], [1110, 320]]);
const sized = (pts, s, up = 0) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s + up]); };
/** Two flaps between a and b. @param open 0 to 1  @param to the way they open */
function flaps(k, a, b, open, to) {
  const { c } = k, len = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.54, turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (const [p, s] of [[a, 1], [b, -1]]) {
    const w = (s > 0 ? turn : turn + Math.PI) + s * to * lerp(0.22, 1.35, open), e = [p[0] + Math.cos(w) * len, p[1] + Math.sin(w) * len], m = [p[0] + Math.cos(w - s * to * 0.3) * len * 0.55, p[1] + Math.sin(w - s * to * 0.3) * len * 0.55];
    const q = through([p, m, e], false, 6);
    k.way(q).line(tone(c.bone, -0.4), 9).line(c.bone, 6);
  }
}
function heart(k, m, s) {
  const { c } = k, big = Math.cbrt(m.out.vol / 118), blue = mix(c.vein, c.deep, 0.15), red = c.blood, wall = c.flesh, pulse = 1 + 0.07 * clamp((m.out.ao - m.out.low) / 50);
  k.room(mix(c.paper, c.flesh, k.dark ? 0.05 : 0.04), 800, 430, 1050);
  k.shadow(810, 890, 380, 24, 0.3);
  // The large vessels behind
  k.tube(UPPER, 74, blue).tube(LOWER, 72, blue);
  for (const w of VEINS) k.tube(w, 44, red);
  k.tube(AORTA.slice(-22), 72 * pulse, tone(red, -0.1));
  // The muscle
  const body = sized(BODY, 0.985 + 0.025 * big);
  k.soft(body).solid(wall, [498, 290, 610, 590], { up: 0.3, down: 0.36, lift: 16, edge: 0.6 });
  k.within(() => {
    for (let i = 0; i < 15; i++) { const y = 330 + i * 42; k.way(through([[470, y + 40], [640, y + 86], [830, y + 70], [1010, y - 10], [1150, y - 90]], false, 8)).line(alpha(tone(wall, -0.5), 0.14), 5); }
    k.glow(640, 350, 330, '#ffd9cc', 0.22);
    k.soft([[1000, 420], [1090, 380], [1120, 470], [1060, 560], [1010, 520]]).fill(alpha(c.gold, 0.16));
  });
  // Chambers
  const cave = (pts, scale, col, up) => { const q = sized(pts, scale, up); k.soft(sized(pts, scale + 0.045, up)).fill(tone(wall, -0.36)); k.soft(q).solid(col, [q[0][0] - 120, q[1][1], 260, 300], { up: 0.12, down: 0.38, edge: 0.7 }); };
  cave(CAVES.ra, 1.03 - 0.06 * m.fills, blue, 0);
  cave(CAVES.la, 1.03 - 0.06 * m.fills, red, 0);
  cave(CAVES.rv, 0.93 * big + 0.05, blue, -4 * m.act);
  cave(CAVES.lv, big * 0.99, red, -6 * m.act);
  // Doors between them, then the ways out in front
  k.soft([[640, 462], [700, 470], [706, 530], [655, 520]]).fill(tone(blue, -0.14));
  k.soft([[905, 436], [990, 438], [985, 512], [910, 508]]).fill(tone(red, -0.14));
  k.tube(AORTA.slice(8, -18), 74 * pulse, red);
  k.tube(LUNG2, 58, blue).tube(LUNG.slice(8), 68, blue);
  for (let i = 0; i < 3; i++) k.tube(through([[908 + i * 44, 122 - (i % 2) * 6], [902 + i * 52, 70], [896 + i * 60, 10]], false, 6), 26, red);
  // Blood cells: they move only while something flows
  const cell = (col) => (x, y, d) => k.at(x, y, d + 0.6, () => { k.disc(0, 0, 10, 7).fill(tone(col, 0.22)).disc(0, 0, 4.4, 2.8).fill(tone(col, -0.2)); });
  const beats = Math.floor((m.clock || 0) * 0.001), inn = (m.came + beats) / 6, out = (m.gone + beats) / 6, spread = (fn, pts, col) => k.run(pts, 18, fn, (x, y, d, q, i) => cell(col)(x + (dice(i) - 0.5) * 30, y + (dice(i + 9) - 0.5) * 30, d));
  spread(inn, IN_R, tone(blue, 0.12)); spread(out, OUT_R, tone(blue, 0.12)); spread(inn, IN_L, red); spread(out, OUT_L, red);
  flaps(k, [636, 494], [716, 512], m.fills > 0.02 ? 0.35 + 0.65 * m.fills : 0, 1);
  flaps(k, [900, 470], [992, 482], m.fills > 0.02 ? 0.35 + 0.65 * m.fills : 0, 1);
  flaps(k, [712, 470], [776, 476], m.pumps > 0.02 ? 0.4 + 0.6 * m.pumps : 0, -1);
  flaps(k, [834, 440], [902, 448], m.pumps > 0.02 ? 0.4 + 0.6 * m.pumps : 0, -1);
  if (m.act > 0.05) for (const [x, y, dx, dy] of [[1112, 560, -34, 6], [1010, 800, -22, -26], [560, 690, 28, -14]]) k.arrow(x - dx * 0.4, y - dy * 0.4, dx * (0.6 + m.act), dy * (0.6 + m.act), k.dark ? c.bone : c.blood, { w: 4 });
  if (s.show.names) {
    k.text('from the body', 606, -4, { s: 13, col: c.blue }).text('to the lungs', 440, 262, { s: 13, col: c.blue }).text('from the lungs', 1340, 310, { s: 13, col: c.red }).text('to the body', 1190, 236, { s: 13, col: c.red });
  }
}

/** One unit of the muscle: thin threads slide in between the thick ones. */
function muscle(k, m, s) {
  const { c } = k, short = 0.05 + 0.2 * m.act * clamp(m.v.force / 100, 0.4, 1.25), half = 560 * (1 - short), v = k.view;
  k.ground(tone(mix(c.flesh, c.paper, 0.72), k.dark ? -0.25 : 0.2), tone(mix(c.flesh, c.paper, 0.6), k.dark ? -0.35 : 0.1));
  for (let n = -2; n <= 2; n++) {
    const cx = 800 + n * half * 2;
    if (cx + half < v.x0 - 50 || cx - half > v.x1 + 50) continue;
    for (let j = -1; j < 6; j++) {
      const y = j * 200 - 50 + 100, yt = y + 100;
      for (const e of [-1, 1]) { // the thin ones hang on the end plates
        const x0 = cx + e * half;
        for (let i = 0; i < 27; i++) { const x = x0 - e * (8 + i * 15); k.ball(x, yt + Math.sin(i * 0.9) * 7, 9, c.teal, { edge: 0 }); k.ball(x, yt - Math.sin(i * 0.9) * 7, 9, tone(c.teal, 0.12), { edge: 0 }); }
      }
      k.rod(cx - 330, y - 14, 660, 28, c.violet, { r: 14 });
      for (let i = 0; i < 20; i++) {
        const e = i < 10 ? -1 : 1, x = cx + e * (52 + (i % 10) * 29), up = i % 2 ? 1 : -1, grab = m.act > 0.04 ? 0.5 + 0.5 * Math.sin(m.t * TAU * 6 + i * 1.7) : 0, tip = e * lerp(20, -16, grab), high = m.act > 0.04 ? 62 : 44;
        k.way([[x, y + up * 12], [x + tip, y + up * high]]).line(tone(c.violet, -0.25), 9).line(tone(c.violet, 0.1), 6);
        k.ball(x + tip, y + up * (high + 6), 12, m.act > 0.04 && grab > 0.45 ? c.gold : tone(c.violet, 0.2));
      }
    }
    for (const e of [-1, 1]) { const x = cx + e * half, z = []; for (let y = v.y0 - 40; y < v.y1 + 60; y += 24) z.push([x + ((y / 24) & 1 ? 9 : -9), y]); k.way(z).line(tone(c.bone, -0.45), 17).line(c.bone, 11); }
  }
  if (m.act > 0.05) for (const e of [-1, 1]) k.arrow(800 + e * (half + 110), 450, -e * 90, 0, c.gold, { w: 6 });
  k.span(800 - half, 868, 800 + half, 868, `${(2.2 * (1 - short) / 0.95).toFixed(2)} µm`, { col: c.ink });
}

const DISC = (k, x, y, col, squeeze, turn = 0) => k.at(x, y, turn, () => {
  const w = 92, h = 100 - squeeze * 16, pts = [[-w * 0.7, -h * 0.72], [w * 0.3, -h * 0.86], [w, 0], [w * 0.3, h * 0.86], [-w * 0.7, h * 0.72], [-w * 0.42, 0]];
  k.soft(pts).solid(col, [-w, -h, w * 2, h * 2], { up: 0.32, down: 0.42, edge: 0.6 });
  k.soft(pts.map(([a, b]) => [a * 0.52 + 8, b * 0.5])).fill(alpha(tone(col, -0.5), 0.36));
  k.soft([[-w * 0.4, -h * 0.62], [w * 0.2, -h * 0.72], [w * 0.55, -h * 0.4], [w * 0.1, -h * 0.55]]).fill(alpha('#ffffff', 0.16));
});
const passes = (m, i) => ((((m.clock || 0) * 0.035 * (m.out.flow / 5) + i / 6) % 1) + 1) % 1;
function fine(k, m, s) {
  const { c } = k, v = k.view, tissue = mix(c.skin, c.paper, k.dark ? 0.62 : 0.4), red = c.blood, dark = mix(c.vein, c.blood, 0.4);
  k.ground(tissue, tone(tissue, -0.12));
  for (let i = 0; i < 26; i++) for (const e of [-1, 1]) { // cells of the body, wall to wall
    const x = -520 + (i % 13) * 215 + (i > 12 ? 100 : 0), y = 450 + e * (i > 12 ? 520 : 330), col = mix(c.skin, c.flesh, 0.3 + 0.3 * dice(i + e));
    k.soft([0, 1, 2, 3, 4, 5].map((q) => [x + Math.cos(q * 1.047) * 104 * (0.92 + 0.14 * dice(i * 9 + q)), y + Math.sin(q * 1.047) * 92 * (0.94 + 0.12 * dice(i * 5 + q))])).solid(tone(col, k.dark ? -0.25 : 0.1), [x - 100, y - 90, 200, 180], { up: 0.2, down: 0.2, edge: 0.35 });
    k.ball(x + 14, y + e * 10, 28, mix(c.violet, col, 0.35), { edge: 0.3 });
    for (let q = 0; q < 3; q++) k.disc(x - 46 + q * 38, y - e * 46 + (q % 2) * 12, 17, 9, q).fill(alpha(c.coral, 0.7));
  }
  k.rect(v.x0 - 10, 292, v.x1 - v.x0 + 20, 316).fill(k.dark ? '#46222b' : '#f6d3cd');
  const g = k.g, l = g.createLinearGradient(0, 300, 0, 600);
  l.addColorStop(0, alpha('#000000', 0.22)); l.addColorStop(0.25, alpha('#000000', 0)); l.addColorStop(0.75, alpha('#000000', 0)); l.addColorStop(1, alpha('#000000', 0.26));
  k.rect(v.x0 - 10, 300, v.x1 - v.x0 + 20, 300).fill(l);
  for (const y of [288, 612]) for (let i = -3; i < 8; i++) { const x = i * 330 + (y > 400 ? 160 : 0); k.soft([[x, y - 13], [x + 160, y - (y > 400 ? 12 : 30)], [x + 318, y - 13], [x + 318, y + 13], [x + 160, y + (y > 400 ? 30 : 12)], [x, y + 13]]).solid(tone(c.skin, -0.05), [x, y - 30, 318, 60], { edge: 0.5 }); k.disc(x + 160, y + (y > 400 ? 8 : -8), 34, 10).fill(alpha(c.violet, 0.6)); }
  for (let i = 0; i < 6; i++) { const q = passes(m, i), x = -330 + q * 2260; DISC(k, x, 450 + Math.sin(i * 2 + s.clock * 0.6) * 5, mix(red, dark, smooth(500, 1300, x)), 0.5 + 0.5 * Math.sin(x / 130)); }
  // Oxygen out, carbon dioxide in
  for (let i = 0; i < 70; i++) {
    const q = (((s.clock * (0.08 + 0.05 * dice(i)) + dice(i + 5)) % 1) + 1) % 1, e = i % 2 ? 1 : -1, x = 150 + dice(i + 20) * 1450 + Math.sin(s.clock * 1.4 + i) * 12, y = 450 + e * lerp(70, 330 + 90 * dice(i + 3), q), a = Math.sin(q * Math.PI);
    k.dim(a, () => { k.ball(x - 6, y, 8, c.red, { edge: 0.2 }); k.ball(x + 6, y, 8, c.red, { edge: 0.2 }); });
    if (i % 3 === 0) k.dim(a, () => { const y2 = 450 + e * lerp(400, 90, q), x2 = x + 140; k.ball(x2 - 13, y2, 7, c.red, { edge: 0 }); k.ball(x2 + 13, y2, 7, c.red, { edge: 0 }); k.ball(x2, y2, 8, '#4b5160', { edge: 0 }); });
  }
  k.arrow(1270, 450, 130, 0, k.dark ? '#ffffff' : c.ink, { w: 5 });
}
export const follow = { fine: { red: (m) => { let best = -999; for (let i = 0; i < 6; i++) { const x = -330 + passes(m, i) * 2260; if (Math.abs(x - 520) < Math.abs(best - 520)) best = x; } return [best, 450]; } }, muscle: { end: (m) => [800 - 560 * (1 - 0.05 - 0.2 * m.act * clamp(m.v.force / 100, 0.4, 1.25)), 600] } };
export const places = { heart, muscle, fine };
