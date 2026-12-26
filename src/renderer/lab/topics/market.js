// Buyers on the left, growers on the right, and between them the price that moves until both are equally many.
import { alpha, clamp, dice, mix } from '../paint.js';
import { sky } from '../scenery.js';

const N = 32, FLOOR = 770, PER = 86; // units for one coin of the price
const would = (v, i) => (v.purse / 100) * (5.3 - i * 0.165), costs = (v, i) => (v.toil / 100) * (0.7 + i * 0.108) + v.tax;
export function sim(v) {
  const count = (fn) => { let n = 0; for (let i = 0; i < N; i++) if (fn(i)) n++; return n; }, D = (p) => clamp((5.3 - (p * 100) / v.purse) / 0.165 + 0.5, 0, N), S = (p) => clamp((((p - v.tax) * 100) / v.toil - 0.7) / 0.108 + 0.5, 0, N);
  const way = [Math.min(1.2, v.cap)];
  for (let i = 1; i <= 200; i++) { const p = way[i - 1]; way.push(clamp(p + (D(p) - S(p)) * 0.0042, 0.1, v.cap)); }
  const at = (t) => {
    const x = clamp(t / 20) * 200, i = Math.min(199, Math.floor(x)), price = way[i] + (way[i + 1] - way[i]) * (x - i), want = count((j) => would(v, j) >= price - 0.02), offer = count((j) => costs(v, j) <= price + 0.02), sold = Math.min(want, offer);
    let glad = 0, gain = 0;
    for (let j = 0; j < sold; j++) (glad += would(v, j) - price), (gain += price - costs(v, j));
    return { v, t, price, want, offer, sold, out: { price, want, offer, sold, short: want - sold, left: offer - sold, take: sold * v.tax, glad, gain } };
  };
  return { at, own: { cross: (m) => { const a = [], b = []; for (let p = 0; p <= 7; p += 0.1) a.push([p, D(p)]), b.push([p, S(p)]); return { lines: [{ name: 'Buyers', pts: a, hue: 'blue' }, { name: 'Growers', pts: b, hue: 'coral' }], at: m.price, x: [0, 7], y: [0, N], say: 'They meet at one price' }; } } };
}
export const cover = { t: 20, v: { purse: 110 }, frame: { x: 800, y: 480, w: 1500 } };
const Y = (p) => FLOOR - p * PER, W = 21.5, xB = (i) => 740 - i * W, xG = (i) => 860 + i * W;
export const follow = { square: { price: (m) => [800, Y(m.price)], buyers: (m) => [xB(5), (Y(would(m.v, 5)) + FLOOR) / 2], growers: (m) => [xG(9), (Y(costs(m.v, 9)) + FLOOR) / 2] } };
export const drags = { square: [{ var: 'cap', name: 'Highest price allowed', dir: 'y', at: (m) => [1572, Y(Math.min(m.v.cap, 7.4))], to: (x, y) => (FLOOR - y) / PER }] };

const COATS = ['#5a78c8', '#c8605a', '#4f9a78', '#a0689c', '#c8964a', '#5a8a9c'];
function person(k, x, y, i, { glad = 0, dim = 1, hat = false, scale = 1 } = {}) {
  k.dim(dim, () => k.at(x, y, 0, () => {
    const coat = COATS[i % 6], skin = ['#f0c4a0', '#c98d64', '#8a5a40', '#e8b48e'][Math.floor(dice(i) * 4)];
    k.soft([[-8, 0], [-8.5, -16], [-5, -23], [5, -23], [8.5, -16], [8, 0]]).solid(coat, [-9, -23, 18, 23], { edge: 0.3 });
    k.ball(0, -29.5, 7, skin, { edge: 0.2 });
    if (hat) k.disc(0, -33.5, 10, 3).fill('#d8b46a').disc(0, -36, 5.4, 3.6).fill('#e2c078'); else k.arc(0, -30.5, 7, Math.PI * 1.02, Math.PI * 1.98).fill(['#3a2a22', '#6a4630', '#1f1a1c', '#a8784a'][i % 4]);
    if (k.px * scale > 1) { k.disc(-2.4, -29, 0.9).fill('#1c1c24').disc(2.4, -29, 0.9).fill('#1c1c24'); k.arc(0, glad ? -28.4 : -24.6, 2.6, glad ? 0.3 : Math.PI + 0.5, glad ? Math.PI - 0.3 : -0.5).line('#1c1c24', 0.9); }
  }, scale));
}
const apple = (k, x, y, r) => { k.ball(x, y, r, '#d8434f', { edge: 0.4 }); k.way([[x, y - r * 0.8], [x + r * 0.2, y - r * 1.4]]).line('#5a3a22', r * 0.2); k.disc(x + r * 0.5, y - r * 1.2, r * 0.45, r * 0.2, -0.5).fill('#5fa35a'); };
function square(k, m, s) {
  const { c } = k, day = k.dark ? 0.06 : 1, P = Y(m.price), v = m.v;
  sky(k, FLOOR, { day, stars: 40 });
  // Houses round the square
  for (let i = 0; i < 15; i++) { const w = 90 + dice(i) * 50, x = -60 + i * 118, h = 150 + dice(i + 5) * 130, col = mix(['#d8a888', '#c8b088', '#a8b8b0', '#d0988c'][i % 4], k.dark ? '#141a30' : '#ffffff', k.dark ? 0.72 : 0.45); k.rect(x, FLOOR - h, w, h).fill(col); k.way([[x - 8, FLOOR - h], [x + w / 2, FLOOR - h - 50], [x + w + 8, FLOOR - h]], true).fill(mix('#b05a48', k.dark ? '#141a30' : '#ffffff', k.dark ? 0.66 : 0.42)); for (let q = 0; q < 6; q++) k.rect(x + 14 + (q % 3) * (w / 3.4), FLOOR - h + 24 + Math.floor(q / 3) * 52, 13, 20).fill(k.dark ? (dice(i * 7 + q) > 0.5 ? '#e8b860' : '#1d2440') : '#8fa3b8'); }
  k.rect(k.view.x0 - 5, FLOOR, k.view.x1 - k.view.x0 + 10, 900).fill(k.dark ? '#2b2a34' : '#cfc4b4');
  for (let i = 0; i < 60; i++) k.disc(-200 + dice(i) * 2000, FLOOR + 14 + dice(i + 3) * 150, 26, 7).fill(alpha(k.dark ? '#ffffff' : '#6a5a4a', 0.045));
  // The columns, and who stands on them
  for (let i = N - 1; i >= 0; i--) {
    const w = would(v, i), g = costs(v, i), buys = w >= m.price - 0.02, sells = g <= m.price + 0.02, gets = i < m.sold;
    const col = (x, h, base, on) => { if (h <= 0) return; k.rect(x - W / 2 + 1, FLOOR - h, W - 2, h, [4, 4, 0, 0]).solid(on ? base : mix(base, k.dark ? '#222738' : '#dfdbd4', 0.66), [x - W / 2, FLOOR - h, W, h], { up: 0.12, down: 0.24, edge: 0.4 }); };
    col(xB(i), Math.max(0, w) * PER, c.blue, buys); col(xG(i), g * PER, c.coral, sells);
    if (s.show.gain && gets) { k.rect(xB(i) - W / 2 + 1, Y(w), W - 2, Math.max(0, P - Y(w))).fill(alpha(c.green, 0.9)); k.rect(xG(i) - W / 2 + 1, P, W - 2, Math.max(0, Y(g) - P)).fill(alpha(c.gold, 0.92)); }
    if (v.tax > 0 && sells) k.rect(xG(i) - W / 2 + 1, Y(g), W - 2, v.tax * PER, 3).fill(alpha(c.violet, 0.75));
    person(k, xB(i), Math.min(FLOOR, Y(Math.max(0, w))), i, { glad: gets ? 1 : 0, dim: buys ? 1 : 0.34 }); person(k, xG(i), Y(g), i + 40, { glad: i < m.sold ? 1 : 0, dim: sells ? 1 : 0.34, hat: true });
    if (gets) apple(k, xB(i) + 6, Y(Math.max(0, w)) - 9, 5);
    else if (sells) apple(k, xG(i) - 6, Y(g) - 9, 5);
    if (buys && !gets) k.text('?', xB(i), Y(w) - 50, { s: 14, w: 700, col: c.coral });
  }
  // The price: a line across it all
  k.way([[40, P], [1560, P]]).line(alpha(c.paper, 0.7), -6).line(c.gold, -3);
  k.rod(794, 250, 12, FLOOR - 250, c.steel, { lie: false }); k.box(738, P - 26, 124, 52, 9, c.gold, { lift: 6 }); k.text(m.price.toFixed(2), 800, P, { s: 19, w: 700, halo: false, col: '#2a1c04' });
  if (v.cap < 6.95) { const C = Y(v.cap); k.way([[40, C - 3], [1560, C - 3]]).line(c.red, -2, [10, 6]); k.text('no higher is allowed', 1540, C - 20, { s: 13, w: 650, col: c.red, align: 'right' }); }
  const say = Math.abs(m.want - m.offer) < 2 ? `${m.sold} kilos change hands, and it stays that way` : m.want > m.offer ? `${m.want - m.sold} go home without apples: the price ${m.price >= v.cap - 0.02 ? 'may not rise' : 'rises'}` : `${m.offer - m.sold} are left with their apples: the price falls`;
  k.text(say, 800, 822, { s: 16, w: 700, col: Math.abs(m.want - m.offer) < 2 ? c.green : c.ink });
}
function deal(k, m, s) {
  const { c } = k, i = Math.max(0, Math.floor(m.sold / 3)), w = would(m.v, i), g = costs(m.v, i), y = (p) => 780 - p * 96, X = [430, 1170], bob = s.calm ? 0 : Math.sin(s.clock * 1.4) * 8;
  k.room(k.dark ? '#171622' : '#f8f3ec');
  k.rect(k.view.x0 - 5, 780, k.view.x1 - k.view.x0 + 10, 900).fill(k.dark ? '#262532' : '#d9cebf');
  const col = (x, a, b, h, r = 0) => k.rod(x - 120, y(b), 240, Math.max(0, y(a) - y(b)), h, { lie: false, r });
  if (m.sold) { col(X[0], 0, m.price, mix(c.blue, c.steel, 0.2)); col(X[0], m.price, w, c.green, 6); col(X[1], 0, g, c.coral); col(X[1], g, m.price, c.gold, 6); }
  k.at(X[0], y(w), 0, () => person(k, 0, 0, i, { glad: 1, scale: 5 })); k.at(X[1], y(Math.max(g, m.price)), 0, () => person(k, 0, 0, i + 40, { glad: 1, hat: true, scale: 5 }));
  k.way([[180, y(m.price)], [1420, y(m.price)]]).line(c.gold, -3);
  k.text(`price ${m.price.toFixed(2)}`, 800, y(m.price) - 26, { s: 17, w: 700, col: c.gold });
  for (let q = 0; q < 5; q++) apple(k, 740 + q * 30, 740 - (q % 2) * 26 + bob * 0.4, 21);
  k.arrow(900, 640, -190, 0, c.red, { w: 5 }); k.text('a kilo of apples', 800, 676, { s: 14, w: 650 });
  if (m.sold) { k.text(`worth ${w.toFixed(2)} to her`, X[0] + 136, y(w) + 20, { s: 15, w: 650, align: 'left' }).text(`gains ${(w - m.price).toFixed(2)}`, X[0], (y(w) + y(m.price)) / 2, { s: 16, w: 700, halo: false, col: '#0d2a14' }).text(`costs him ${g.toFixed(2)}`, X[1] + 136, y(g) + 20, { s: 15, w: 650, align: 'left' }).text(`gains ${(m.price - g).toFixed(2)}`, X[1], (y(g) + y(m.price)) / 2, { s: 16, w: 700, halo: false, col: '#2a1c04' }); }
  else k.text('At this price nothing is sold', 800, 300, { s: 18, w: 700, col: c.coral });
}
export const places = { square, deal };
