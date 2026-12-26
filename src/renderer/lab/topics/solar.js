// The solar system with its true distances, from Neptune's orbit down to the air of the Earth.
import { TAU, alpha, dice, tone } from '../paint.js';
import { globe } from '../scenery.js';

const AU = 149.6e6, SUN = 1392700; // km
const P = [['Mercury', 0.387, 4879, '#a79d94', 1.1], ['Venus', 0.723, 12104, '#e2c388', 3.4], ['Earth', 1, 12742, '#4d8fd6', 0.4], ['Mars', 1.524, 6779, '#cf6a43', 2.5], ['Jupiter', 5.203, 139820, '#d9ab7e', 0.7], ['Saturn', 9.537, 116460, '#e5cc91', 3.9], ['Uranus', 19.19, 50724, '#9fdbe0', 5.4], ['Neptune', 30.07, 49244, '#5c7fe6', 2.9]];
export function sim(v) {
  const k = v.ball / 100 / SUN, period = (a) => a ** 1.5 / Math.sqrt(v.mass);
  const turn = (i, t) => P[i][4] - (t / period(P[i][1])) * TAU;
  const line = []; for (let a = 0.2; a <= 31; a += 0.5) line.push([a, period(a)]);
  return { at: (t) => ({ v, t, turn: (i) => turn(i, t), sky: Math.sin((v.tilt * Math.PI) / 180), out: { earth: k * 12742 * 1000, away: k * AU, neptune: k * AU * 30.07, star: (k * AU * 268000) / 1000, year: 365.25 / Math.sqrt(v.mass), light: 8.317 } }),
    own: { kepler: () => ({ lines: [{ name: 'Year', pts: line, hue: 'gold' }], dots: P.filter((p, i) => i > 3).map((p) => ({ x: p[1], y: period(p[1]), name: p[0] })), x: [0, 33], say: `Earth: ${(1 / Math.sqrt(v.mass)).toFixed(2)} years` }), wide: () => ({ lines: [], bars: P.map((p, i) => [i + 1, p[2] / 12742]), dots: P.map((p, i) => ({ x: i + 1, y: p[2] / 12742, name: p[0].slice(0, 2) })), x: [0.4, 8.8], y: [0, 13], say: 'Mercury to Neptune' }) } };
}
export const cover = { v: { big: 5200, tilt: 28 }, t: 3, frame: { x: 800, y: 450, w: 1500 } };
const UNIT = { all: 1600 / (1.52e13 / 1.496e11), inner: 1600 / (5.1e11 / 1.496e11) }; // units for one AU
const spot = (id, m, i) => { const a = m.turn(i), r = P[i][1] * UNIT[id]; return [800 + Math.cos(a) * r, 450 + Math.sin(a) * r * m.sky]; };
export const follow = { all: { jup: (m) => spot('all', m, 4), sat: (m) => spot('all', m, 5), nep: (m) => spot('all', m, 7) }, inner: { mer: (m) => spot('inner', m, 0), ven: (m) => spot('inner', m, 1), home: (m) => spot('inner', m, 2), mar: (m) => spot('inner', m, 3) }, moon: { luna: (m) => [800 + Math.cos(m.t * 13.37 * 0.5) * 683, 450 + Math.sin(m.t * 13.37 * 0.5) * 683 * Math.max(0.12, m.sky * 0.55)] } };

function stars(k, n = 170) {
  k.ground('#05070f', '#0b1024');
  for (let i = 0; i < n; i++) k.disc(-600 + dice(i) * 2800, -400 + dice(i + 300) * 1700, k.u(0.5 + dice(i + 9) ** 4 * 1.7)).fill(alpha(['#ffffff', '#ffe2bd', '#c9dcff'][i % 3], 0.22 + 0.6 * dice(i + 3)));
}
function sun(k, r, s) {
  const see = Math.max(r, k.u(3)); // never smaller than can be seen, but told so
  k.glow(800, 450, see * 6 + k.u(26), '#ffcf70', 0.55); k.glow(800, 450, see * 2.2 + k.u(6), '#fff0c0', 0.7);
  k.disc(800, 450, see).fill('#ffd257');
  if (see * k.px > 14) k.within(() => { for (let i = 0; i < 40; i++) k.disc(800 + (dice(i) - 0.5) * 2 * see, 450 + (dice(i + 50) - 0.5) * 2 * see, see * (0.08 + 0.12 * dice(i + 5))).fill(alpha(i % 2 ? '#fff0b8' : '#f29a2e', 0.22 + 0.08 * Math.sin(s.clock + i))); });
}
function planet(k, i, x, y, r) {
  const [name, , , col] = P[i], a = Math.atan2(450 - y, 800 - x);
  if (r * k.px < 0.6) { k.disc(x, y, k.u(1.1)).fill(alpha('#ffffff', 0.5)); return; }
  if (name === 'Saturn') { k.g.save(); k.disc(x, y, r * 2.25, r * 0.72, -0.35).line(alpha('#d8c294', 0.8), r * 0.42); k.g.restore(); }
  if (r * k.px < 3) return void k.disc(x, y, r).fill(col);
  if (name === 'Earth') globe(k, x, y, r, { turn: 0.1, sun: a, air: r * k.px > 12 });
  else {
    k.disc(x, y, r).fill(col);
    k.within(() => {
      if (i === 4 || i === 5) for (let j = 0; j < 9; j++) k.rect(x - r, y - r + (j * 2 * r) / 9, 2 * r, r / 9).fill(alpha(j % 2 ? '#a8683f' : '#fff0d8', i === 4 ? 0.42 : 0.2));
      if (i === 4) k.disc(x + r * 0.35, y + r * 0.34, r * 0.2, r * 0.12).fill('#c2563a');
      if (i === 0 || i === 3) for (let j = 0; j < 12; j++) k.disc(x + (dice(j + i) - 0.5) * 1.7 * r, y + (dice(j + 20) - 0.5) * 1.7 * r, r * 0.13 * (0.5 + dice(j + 3))).fill(alpha(tone(col, -0.4), 0.45));
      if (i === 3) k.disc(x, y - r, r * 0.45, r * 0.18).fill('#fbf3ec');
      const l = k.g.createLinearGradient(x + Math.cos(a) * r, y + Math.sin(a) * r, x - Math.cos(a) * r, y - Math.sin(a) * r); l.addColorStop(0, alpha('#ffffff', 0.25)); l.addColorStop(0.45, alpha('#05070f', 0)); l.addColorStop(0.75, alpha('#05070f', 0.7)); l.addColorStop(1, alpha('#05070f', 0.85)); k.disc(x, y, r + 1).fill(l);
    });
  }
  if (name === 'Saturn') { k.g.save(); k.g.beginPath(); k.g.ellipse(x, y, r * 2.25, r * 0.72, -0.35, 0.05, Math.PI - 0.05); k.line(alpha('#e8d6ac', 0.95), r * 0.42); k.g.restore(); }
}
const sys = (id, list) => (k, m, s) => {
  stars(k);
  const u = UNIT[id], K = u / AU;
  if (s.show.ways) P.forEach((p, i) => { const r = p[1] * u; if (r * k.px > 5 && (id === 'all' || r < 2600)) k.disc(800, 450, r, r * m.sky).line(alpha(p[3], list.includes(i) ? 0.55 : 0.28), -1.3); });
  if (id === 'all' && s.show.ways) for (let i = 0; i < 260; i++) { const a = dice(i) * TAU - m.t * 0.5, r = (2.1 + dice(i + 7) * 1.2) * u; k.disc(800 + Math.cos(a) * r, 450 + Math.sin(a) * r * m.sky, k.u(0.6)).fill(alpha('#c9b89a', 0.5)); }
  // The sun is not enlarged as much, or it would swallow the inner planets
  const sunBig = Math.min(m.v.big, id === 'all' ? 42 : 22), draw = (back) => list.forEach((i) => { const [x, y] = spot(id, m, i); if (y < 450 === back) { const r = (P[i][2] / 2) * K * m.v.big; planet(k, i, x, y, r); if (s.show.names && i > 3 && !['Jupiter', 'Saturn', 'Neptune'].includes(P[i][0])) k.text(P[i][0], x, y - r - k.u(12), { s: 12.5, col: '#dfe5f5', w: 600 }); } });
  draw(true); sun(k, (SUN / 2) * K * sunBig, s); draw(false);
  k.text(m.v.big < 1.5 ? 'True sizes, true distances' : `Planets ${Math.round(m.v.big)} times too large, distances true`, 800, 870, { s: 14, w: 650, col: '#f0e6cf' });
};
const DAY = 3e7; // metres across the picture of the Earth
function moon(k, m, s) {
  stars(k, 130);
  const u = 1600 / 9e5, [x, y] = follow.moon.luna(m), R = 384400 * u, back = y < 450, luna = () => { const r = Math.max(1737 * u, k.u(1.4)); k.ball(x, y, r, '#c4c7d0', { edge: 0 }); };
  if (s.show.ways) { k.disc(800, 450, R, R * Math.max(0.12, m.sky * 0.55)).line(alpha('#c4c7d0', 0.4), -1.3); k.disc(800, 450, 42164 * u, 42164 * u * Math.max(0.12, m.sky * 0.55)).line(alpha('#8fb8ff', 0.55), -1.2, [4, 4]); }
  if (back) luna();
  globe(k, 800, 450, 6371 * u, { turn: m.t * 6, sun: Math.PI });
  if (!back) luna();
  if (s.show.names) k.span(800, 640, 800 + 30 * 12742 * u, 640, 'Thirty Earths side by side', { col: '#dfe5f5', side: 1 });
  for (let i = 0; i < 30; i++) k.disc(800 + (i + 0.5) * 12742 * u, 610, 6000 * u).line(alpha('#8fb8ff', 0.6), -1);

}
function earth(k, m) {
  stars(k, 110);
  const u = 1600 / (DAY / 1000), r = 6371 * u;
  k.glow(800, 450, r * 1.18, '#7db8ff', 0.7);
  globe(k, 800, 450, r, { turn: 0.32 + m.t * 0.5, sun: Math.PI * 1.1 });
  k.disc(800, 450, r + 11 * u).line(alpha('#bfe0ff', 0.9), Math.max(11 * u * 2, k.u(1.2)));
  k.disc(800, 450, r + 400 * u).line(alpha('#ffffff', 0.45), -1.2, [5, 5]);
  const a = -Math.PI / 2 + m.t * 8; k.disc(800 + Math.cos(a) * (r + 400 * u), 450 + Math.sin(a) * (r + 400 * u), k.u(4)).fill('#ffcf6e');
}
follow.earth = { iss: (m) => { const a = -Math.PI / 2 + m.t * 8, r = 6771 * (1600 / 3e4); return [800 + Math.cos(a) * r, 450 + Math.sin(a) * r]; }, air: () => [800 + Math.cos(-0.9) * 340.5, 450 + Math.sin(-0.9) * 340.5] };
export const places = { all: sys('all', [0, 1, 2, 3, 4, 5, 6, 7]), inner: sys('inner', [0, 1, 2, 3]), moon, earth };
