// Ice, water and steam: a glass pot on a flame, and the molecules in each of the three.
import { TAU, alpha, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';
import { h2o } from '../scenery.js';

const ICE = 2.09, WATER = 4.18, STEAM = 2.0, MELT = 334, HOT = 180; // kJ for a kg and degree, kJ for a kg; steam is not made hotter than that
/** What water boils at when so many metres of air are missing: the pressure, and then where vapour is as strong. */
const boilAt = (h) => { const l = Math.log((1013.25 * (1 - 2.25577e-5 * h) ** 5.25588) / 6.112); return (243.12 * l) / (17.62 - l); };
export function sim(v) {
  const boil = 100 + (boilAt(v.high) - boilAt(0)), gone = 2501 - 2.36 * boil; // kJ to let go, a little more when it is cooler
  const steps = [-v.cold * ICE, MELT, boil * WATER, gone, (HOT - boil) * STEAM].map((q) => q * v.mass), ends = steps.reduce((a, q) => [...a, (a.at(-1) || 0) + q], []);
  return { ends, at: (t) => {
    const used = v.power * t * 60, q = Math.min(used, ends[4]), part = (i) => clamp((q - (ends[i - 1] || 0)) / (steps[i] || 1)), [a, b, c, d, e] = [0, 1, 2, 3, 4].map(part);
    const temp = q <= ends[0] && v.cold < 0 ? lerp(v.cold, 0, a) : q <= ends[1] ? 0 : q <= ends[2] ? lerp(0, boil, c) : q <= ends[3] ? boil : lerp(boil, HOT, e);
    const ice = 100 * (1 - b), gas = 100 * d;
    return { v, t, stage: q < ends[0] ? 0 : q < ends[1] ? 1 : q < ends[2] ? 2 : q < ends[3] ? 3 : 4, out: { temp, ice, fluid: Math.max(0, 100 - ice - gas), gas, boil, used, fast: Math.sqrt((8 * 8.314 * (temp + 273.15)) / (Math.PI * 0.018015)) } };
  } };
}
export const lives = true;
export const when = (t) => `${Math.floor(t)} min${t % 1 >= 0.5 ? ' 30 s' : ''}`;
export const cover = { v: { power: 1, mass: 0.6 }, t: 3.4, frame: { x: 800, y: 460, w: 1250 } };

const L = 560, R = 1040, FLOOR = 684, RIM = 300, UP = 118; // the pot; one kg of water stands so high
const levelOf = (m) => FLOOR - Math.max(3, (m.out.fluid / 100) * m.v.mass * UP);
const cubeOf = (m) => { const n = (m.out.ice / 100) * m.v.mass, side = Math.cbrt(n / 0.917) * 262, sink = m.out.fluid > 0.5 ? 0.9 : 0; return { side, x: 780, y: Math.min(FLOOR, sink ? levelOf(m) + side * 0.86 * sink : FLOOR) - side * 0.43 }; };
export const follow = { stove: { solid: (m) => { const q = cubeOf(m); return m.out.ice > 1 ? [q.x - q.side * 0.18, q.y] : [650, FLOOR - 40]; }, wet: (m) => [640, Math.min(FLOOR - 12, (levelOf(m) + FLOOR) / 2)], steam: () => [890, 200] } };

function stove(k, m, s) {
  const { c, g } = k, v = k.view, o = m.out, go = s.calm ? 0.3 : s.clock, P = m.v.power, water = levelOf(m), boiling = m.stage === 3, steaming = m.stage >= 3;
  // A kitchen by a window: the higher up, the thinner the air and the darker its sky
  k.room(k.dark ? '#151a26' : '#f3efe6', 800, 480, 1100);
  k.rect(v.x0 - 5, 850, v.x1 - v.x0 + 10, v.y1 - 840).fill(k.dark ? '#20283a' : '#dcd3c2'); k.way([[v.x0 - 5, 850], [v.x1 + 5, 850]]).line(alpha(c.ink, 0.16), -1.4);
  // The burner
  k.shadow(800, 870, 420, 26, 0.4);
  k.box(520, 836, 560, 34, 10, c.lead); for (const x of [548, 1052]) k.rod(x - 8, 706, 16, 134, c.lead, { lie: false, r: 4 }); k.rod(520, 694, 560, 16, c.iron, { r: 8 }); k.rod(640, 806, 320, 34, c.steel, { r: 12 });
  const flame = 26 + 26 * P;
  k.bright(() => { k.glow(800, 780, 260 + 60 * P, '#ff9a3c', k.dark ? 0.32 : 0.22); for (let i = 0; i < 13; i++) { const x = 660 + i * 23.4, h = (flame + 8 * Math.sin(go * 9 + i * 2.1) + 6 * dice(i)) * (1 - Math.abs(i - 6) * 0.03), w = 10.5; const tongue = (f, col) => { g.beginPath(); g.moveTo(x - w * f, 806); g.quadraticCurveTo(x - w * f * 1.1, 806 - h * 0.45 * f, x + Math.sin(go * 7 + i) * 3, 806 - h * f); g.quadraticCurveTo(x + w * f * 1.1, 806 - h * 0.45 * f, x + w * f, 806); g.closePath(); g.fillStyle = col; g.fill(); }; tongue(1, alpha('#4d9bff', 0.75)); tongue(0.72, alpha('#7fc4ff', 0.85)); tongue(0.4, alpha('#ffffff', 0.9)); } });
  // What stands in the pot
  const inside = () => k.rect(L + 9, RIM - 30, R - L - 18, FLOOR - RIM + 30, 16);
  inside().fill(alpha(k.dark ? '#8fb4d8' : '#ffffff', k.dark ? 0.06 : 0.34));
  if (o.fluid > 0.2) {
    const pts = []; for (let x = L; x <= R; x += 10) pts.push([x, water + (boiling ? Math.sin(x / 21 + go * 9) * 3.4 + Math.sin(x / 9 - go * 13) * 2 : Math.sin(x / 60 + go * 1.2) * 0.9)]);
    inside().within(() => {
      k.way([...pts, [R, FLOOR + 5], [L, FLOOR + 5]], true); const l = g.createLinearGradient(0, water, 0, FLOOR), col = mix(c.water, '#8fcdf0', 0.3); l.addColorStop(0, alpha(tone(col, 0.18), 0.9)); l.addColorStop(1, alpha(tone(col, -0.16), 0.94)); g.fillStyle = l; g.fill();
      k.way(pts).line(alpha('#ffffff', 0.85), 3);
      // Warm water rises in the middle and sinks at the walls
      if (m.stage >= 1 && FLOOR - water > 40) for (const e of [-1, 1]) { const h = FLOOR - water, p = through([[800 + e * 20, FLOOR - 14], [800 + e * 24, water + h * 0.5], [800 + e * 70, water + 16], [800 + e * 190, water + 18], [800 + e * 214, water + h * 0.55], [800 + e * 180, FLOOR - 14], [800 + e * 70, FLOOR - 10]], true, 8); k.run(p, 8, go * (0.04 + 0.05 * P), (x, y, d) => k.at(x, y, d, () => k.way([[-13, 0], [0, 0]]).line(alpha('#ffffff', 0.32), 3).way([[-5, -4], [0, 0], [-5, 4]]).line(alpha('#ffffff', 0.32), 3))); }
      const near = boiling ? 1 : m.stage === 2 ? smooth(0.6, 1, o.temp / o.boil) * 0.35 : 0, n = Math.round(46 * near * clamp(0.4 + P * 0.4));
      for (let i = 0; i < n; i++) { const q = (go * (0.5 + 0.5 * dice(i + 3)) + dice(i)) % 1, x = 620 + dice(i + 20) * 360 + Math.sin(q * 9 + i) * 9, r = (3 + 9 * dice(i + 5)) * (0.45 + 0.75 * q) * (boiling ? 1.25 : 0.55), y = FLOOR - 6 - q * (FLOOR - water - 6); k.disc(x, y, r).fill(alpha('#ffffff', 0.24)); k.disc(x, y, r).line(alpha('#ffffff', 0.85), 2); k.disc(x - r * 0.3, y - r * 0.34, r * 0.22).fill('#ffffff'); }
    });
  }
  // The block of ice, smaller and rounder as it melts
  if (o.ice > 0.6) {
    const { side: d, x, y } = cubeOf(m), melt = 1 - o.ice / 100, a = d * 0.5, w = d * 0.54, tilt = o.fluid > 6 ? Math.sin(go * 0.9) * 0.05 + 0.1 * melt : 0, r = d * (0.09 + 0.2 * melt), wet = m.stage === 1;
    if (o.fluid <= 6) k.shadow(x, FLOOR - 2, d * 0.75, 12, 0.3);
    k.at(x, y, tilt, () => {
      const top = [[-w, -a * 0.74], [-w * 0.62, -a * 1.12], [w * 1.12, -a * 1.12], [w, -a * 0.74]];
      k.soft(top, true, 3).fill(alpha('#f4fbff', 0.95)); k.way([[w, -a * 0.74], [w * 1.16, -a * 1.1], [w * 1.16, a * 0.5], [w, a * 0.86]], true).fill(alpha('#9fcbe8', 0.9));
      k.rect(-w, -a * 0.8, w * 2, a * 1.66, r); const l = g.createLinearGradient(-w, -a, w, a); l.addColorStop(0, alpha('#ffffff', 0.92)); l.addColorStop(0.5, alpha('#cfe8f7', 0.86)); l.addColorStop(1, alpha('#9accea', 0.9)); g.fillStyle = l; g.fill(); k.line(alpha('#ffffff', 0.95), 2.4);
      k.rect(-w, -a * 0.8, w * 2, a * 1.66, r).within(() => { for (let i = 0; i < 5; i++) { const px = (dice(i) - 0.5) * w * 1.6, py = (dice(i + 9) - 0.45) * a * 1.3, u = d * (0.08 + 0.1 * dice(i + 2)); k.way([[px - u, py + u * 0.7], [px, py - u * 0.2], [px + u * 0.8, py - u], [px + u * 0.2, py + u * 0.4]]).line(alpha('#ffffff', 0.7), 2); } for (let i = 0; i < 12; i++) k.disc((dice(i + 30) - 0.5) * w * 1.5, (dice(i + 60) - 0.4) * a * 1.2, 1.6 + 2.6 * dice(i)).fill(alpha('#ffffff', 0.75)); k.rect(-w * 0.86, -a * 0.68, w * 0.24, a * 1.3, 6).fill(alpha('#ffffff', 0.4)); });
    });
    if (wet) for (let i = 0; i < 4; i++) { const q = (go * 0.5 + i / 4) % 1, px = x + (i - 1.5) * d * 0.26, y0 = y + a * 0.4; if (y0 < water - 6) k.dim(1 - q * 0.4, () => k.disc(px, lerp(y0, water, q * q), 3.6, 5).fill(tone(c.water, 0.2))); }
  }
  // Steam: nothing to be seen just above the water, mist higher up
  if (o.gas > 0 && steaming && o.fluid > 0) for (let i = 0; i < 17; i++) { const q = (go * (0.12 + 0.05 * P) + dice(i)) % 1, x = 800 + (dice(i + 11) - 0.5) * 330 * (1 + q * 0.7) + Math.sin(q * 5 + i) * 26, y = lerp(290, -20, q); k.glow(x, y, 60 + q * 130, k.dark ? '#c9d6ea' : '#aebccb', (k.dark ? 0.5 : 0.62) * Math.sin(q * Math.PI) * clamp(0.5 + P * 0.35)); }
  if (steaming) for (let i = 0; i < 26; i++) { const q = (go * 0.34 * (0.6 + dice(i)) + dice(i + 3)) % 1, x = L + 30 + dice(i + 5) * (R - L - 60) + Math.sin(q * 7 + i) * 18, y = lerp(water - 6, 150, q); k.dim(Math.sin(q * Math.PI), () => h2o(k, x, y, 6.5, i + go * 2)); }
  // The glass of the pot, in front of all that
  const wall = k.dark ? '#a9c7e4' : '#7fa6c6';
  k.way([[L, RIM - 26], [L, FLOOR - 22], [L + 22, FLOOR + 6], [R - 22, FLOOR + 6], [R, FLOOR - 22], [R, RIM - 26]]).line(alpha(wall, 0.42), 16).line(alpha('#ffffff', k.dark ? 0.35 : 0.7), 3);
  for (const x of [L, R]) k.disc(x, RIM - 28, 14, 6).fill(alpha(wall, 0.8)); k.way([[L + 26, RIM + 6], [L + 26, FLOOR - 60]]).line(alpha('#ffffff', 0.5), 9); k.way([[R - 30, RIM + 20], [R - 30, FLOOR - 170]]).line(alpha('#ffffff', 0.3), 6);
  for (const e of [-1, 1]) { const x = e < 0 ? L - 8 : R + 8; k.tube(through([[x, 420], [x + e * 54, 416], [x + e * 62, 470], [x + e * 54, 520], [x, 516]], false, 6), 17, c.lead); }
  // The thermometer reaches into it
  const tx = 1000, y0 = 654, y1 = 196, at = (T) => lerp(y0 - 40, y1 + 20, clamp((T + 60) / 240)), hue = o.temp < 0 ? c.blue : mix(c.gold, c.red, clamp(o.temp / 100));
  k.rect(tx - 15, y1, 30, y0 - y1, 15).fill(alpha('#ffffff', k.dark ? 0.86 : 0.96)); k.line(alpha(c.ink, 0.45), 2.4); k.rect(tx - 5, at(o.temp), 10, y0 - at(o.temp), 5).fill(hue); k.ball(tx, y0, 21, hue); for (let T = -50; T <= 175; T += 25) k.way([[tx + 15, at(T)], [tx + (T % 50 ? 9 : 4), at(T)]]).line('#3a4054', 2);
  const label = (T, w, col) => { k.way([[tx - 18, at(T)], [tx - 34, at(T)]]).line(col, 3); k.text(w, tx - 40, at(T), { s: 12.5, w: 650, col, align: 'right' }); }; label(0, 'melts', c.blue); label(o.boil, `boils at ${Math.round(o.boil)}`, c.coral);
  k.text(`${Math.round(o.temp)} °C`, tx, y1 - 24, { s: 20, w: 750, col: hue });
  if (s.show.heat) { const w = ['The heat makes them tremble faster', 'The heat breaks the rings: it stays at 0 °C', 'The heat makes them faster', `The heat tears them loose: it stays at ${Math.round(o.boil)} °C`, 'The heat makes the steam faster'][m.stage]; k.text(w, 800, 60, { s: 16, w: 650 }); }
  if (m.v.high > 50) k.text(`${m.v.high.toLocaleString('en')} m up`, 1500, 890, { s: 13, w: 650, col: c.dust, align: 'right' });
}

/** Rings of six. In the picture they lie flat; in truth they are folded. */
function crystal(k, m, s) {
  const { c } = k, v = k.view, warm = clamp((Math.min(0, m.out.temp) + 60) / 60), melts = m.stage >= 1 ? clamp(1 - m.out.ice / 100) : 0, go = s.calm ? 0 : s.clock, D = 128, jump = (4 + 15 * warm) * (s.calm ? 0.6 : 1);
  k.ground(k.dark ? '#152a40' : '#eaf5fc', k.dark ? '#0f1f33' : '#cfe6f4');
  const at = (x, y, n) => { const loose = melts > 0 && dice(n + 5) < melts ? 1 : 0; return [x + Math.sin(go * (7 + 3 * dice(n)) + n * 2.1) * jump + (loose ? Math.sin(go * 0.7 + n) * 44 : 0), y + Math.cos(go * (6 + 3 * dice(n + 1)) + n) * jump + (loose ? 30 + Math.cos(go * 0.6 + n * 2) * 40 : 0), loose]; };
  const w = D * Math.sqrt(3), spots = [], bonds = [];
  for (let j = -1; j * D * 1.5 < v.y1 + 2 * D; j++) for (let i = -2; i * w < v.x1 + 2 * w; i++) { const x = i * w + (j & 1 ? w / 2 : 0) + 60, y = j * D * 1.5 + 20, n = i * 31 + j * 97 + 500, a = at(x, y, n), b = at(x, y + D, n + 7); spots.push([a, n, 0], [b, n + 7, 1]); bonds.push([a, b]); for (const e of [-1, 1]) { const J = j - 1, X = x + (e * w) / 2, I = Math.round((X - 60 - (J & 1 ? w / 2 : 0)) / w), q = I * 31 + J * 97 + 500; bonds.push([a, at(X, y - D / 2, q + 7)]); } }
  for (const [a, b] of bonds) if (Math.hypot(a[0] - b[0], a[1] - b[1]) < D * 1.45) k.way([a, b]).line(alpha(k.dark ? '#8fd0ff' : '#3f93c8', 0.75), 5, [4, 11]);
  k.glow(800 - 0, 450, 90, '#ffffff', k.dark ? 0.12 : 0.6);
  for (const [[x, y], n, low] of spots) h2o(k, x, y, 30, (low ? Math.PI : 0) + (n % 3) * 0.5 + Math.sin(go * 5 + n) * 0.12 * (1 + warm));
  k.text(m.out.ice < 1 ? 'The ice is gone' : melts > 0 ? 'The rings break, one after another' : `${Math.round(m.out.temp)} °C: they tremble, and keep their place`, 800, 60, { s: 15, w: 650 });
}
function swarm(k, m, s) {
  const v = k.view, T = clamp(m.out.temp / 100), go = s.calm ? 0 : s.clock * (0.7 + 1.1 * T), D = 112, spots = [];
  k.ground(k.dark ? '#174064' : '#bfe0f4', k.dark ? '#102c48' : '#8fc6e8');
  for (let j = -1; j < 10; j++) for (let i = Math.floor(v.x0 / D) - 1; i * D < v.x1 + D; i++) { const n = i * 29 + j * 83 + 900, a = go * (0.35 + 0.5 * dice(n)) + n, r = 15 + 15 * dice(n + 2); spots.push([(i + (j & 1) / 2) * D + Math.cos(a) * r + (dice(n + 6) - 0.5) * 34, j * D * 0.88 + 30 + (dice(n + 8) - 0.5) * 30 + Math.sin(a * 1.17) * r, n, a]); }
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) { const d = Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]); if (d < 104) k.way([spots[i], spots[j]]).line(alpha(k.dark ? '#d5efff' : '#ffffff', 0.85 * (1 - smooth(74, 104, d))), 5, [4, 11]); }
  for (const [x, y, n, a] of spots) h2o(k, x, y, 30, n + a * 0.8);
  k.text(m.out.fluid < 0.5 ? (m.out.gas > 50 ? 'It has all boiled away' : 'Nothing has melted yet') : `${Math.round(m.out.temp)} °C: they hold on, let go, hold on`, 800, 60, { s: 15, w: 650 });
}
function flight(k, m, s) {
  const { c } = k, v = k.view, go = s.calm ? 0.4 : s.clock, n = Math.round(9 + 17 * clamp(m.out.gas / 100)), W = v.x1 - v.x0 + 200, H = v.y1 - v.y0 + 200, wrap = (q, w) => ((q % w) + w) % w;
  k.ground(k.dark ? '#1b2233' : '#f6f3ee', k.dark ? '#121827' : '#e8e4f0');
  for (let i = 0; i < n; i++) {
    const a = dice(i) * TAU, q = 170 + 190 * dice(i + 5), x = v.x0 - 100 + wrap(dice(i + 11) * W + Math.cos(a) * go * q, W), y = v.y0 - 100 + wrap(dice(i + 21) * H + Math.sin(a) * go * q, H);
    for (let j = 6; j > 0; j--) k.disc(x - Math.cos(a) * j * 19, y - Math.sin(a) * j * 19, 20 - j * 2.6).fill(alpha(k.dark ? '#ffcf9a' : '#e8834a', 0.11));
    h2o(k, x, y, 25, a + go * (2 + dice(i + 2) * 2));
  }
  const X = 800, Y = 450; k.glow(X, Y, 110, c.gold, 0.55); h2o(k, X, Y, 34, go * 2.4); k.arrow(X + 40, Y - 18, 150, -66, c.coral, { w: 6 });
  k.text(`${Math.round(m.out.fast)} m/s on average: that is ${Math.round(m.out.fast * 3.6 / 10) * 10} km/h`, 800, 60, { s: 15, w: 650 });
}
export const places = { stove, crystal, swarm, flight };
