// Money that grows: a column for each year, and the coins that one year brings.
import { alpha, clamp, dice, lerp, mix, tone } from '../paint.js';
import { hills, sky, tree } from '../scenery.js';

const memo = new Map();
function grow(v) {
  const key = Object.values(v).join(' ');
  if (memo.has(key)) return memo.get(key);
  const list = [{ total: v.start, paid: v.start, simple: v.start, first: 0, second: 0 }], q = (v.rate - v.costs) / 100, step = (1 + q) ** (1 / 12) - 1;
  let total = v.start, paid = v.start, plain = v.start, idle = 0;
  for (let y = 1; y <= 50; y++) {
    const before = total, own = paid;
    for (let i = 0; i < 12; i++) { total = total * (1 + step) + v.month; idle += (paid * q) / 12; paid += v.month; }
    plain = paid + idle;
    const gain = total - before - v.month * 12, first = own * q + v.month * 12 * q * 0.46;
    list.push({ total, paid, simple: plain, first, second: Math.max(0, gain - first), before });
  }
  const got = { list, q, twice: q > 0 ? Math.log(2) / Math.log(1 + q) : 999 };
  if (memo.size > 60) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const g = grow(v);
  return { at: (t) => { const i = Math.min(49, Math.floor(t)), f = t - i, a = g.list[i], b = g.list[i + 1], of = (k) => lerp(a[k], b[k], f), total = of('total'), paid = of('paid'); return { v, t, g, i: Math.min(50, Math.round(t)), out: { total, paid, grown: total - paid, simple: of('simple'), worth: total / (1 + v.prices / 100) ** t, share: total > 0 ? ((total - paid) / total) * 100 : 0, twice: Math.min(999, g.twice), end: g.list[50].total } }; } };
}
export const cover = { v: { rate: 7 }, t: 42, frame: { x: 800, y: 450, w: 1500 } };
const X0 = 200, W = 25.6, FLOOR = 760, sizeOf = (m) => 610 / Math.max(m.g.list[50].total, m.g.list[50].paid * 1.35, 1), xAt = (y) => X0 + y * W;
export const follow = { years: { own: (m) => { const y = Math.max(3, Math.round(m.i * 0.6)); return [xAt(y) + W * 0.4, FLOOR - (m.g.list[y].paid * sizeOf(m)) / 2]; }, more: (m) => { const y = Math.max(4, m.i - 1), a = m.g.list[y]; return [xAt(y) + W * 0.4, FLOOR - ((a.paid + a.total) / 2) * sizeOf(m)]; }, now: (m) => [xAt(m.i) + W * 0.4, FLOOR - m.out.total * sizeOf(m)] } };
export const money = (n) => Math.round(n).toLocaleString('en');

function years(k, m, s) {
  const { c } = k, px = sizeOf(m), day = k.dark ? 0.05 : 1;
  sky(k, FLOOR, { day, sun: [1450, 120, 36], stars: 40 });
  hills(k, 700, 150, 2.3, mix('#1e2a4a', '#c6dccf', day)); hills(k, 750, 90, 5, mix('#1a2f38', '#a9cfa5', day));
  k.rect(k.view.x0 - 5, FLOOR, k.view.x1 - k.view.x0 + 10, 900).fill(k.dark ? '#16261f' : '#8fbf82');
  // A tree beside it that grows by the same rule
  tree(k, 110, FLOOR + 20, 40 + 190 * clamp(m.out.total / Math.max(1, m.g.list[50].total)), 3);
  const real = s.show.real, col = (y, a, last) => {
    const x = xAt(y), wide = W * 0.8, cut = real ? 1 / (1 + m.v.prices / 100) ** y : 1, own = Math.min(a.paid, a.total) * px * cut, all = a.total * px * cut, now = y === m.i, dim = y <= m.t + 0.01 ? 1 : 0.13;
    k.dim(dim, () => {
      if (all - own > 0.4) k.rod(x, FLOOR - all, wide, all - own, now ? tone(c.green, 0.12) : c.green, { lie: false, r: 4, edge: 0.3 });
      if (own > 0.4) k.rod(x, FLOOR - own, wide, own, c.gold, { lie: false, r: all - own > 1 ? 0 : 4, edge: 0.3 });
      if (own > all + 1) k.rect(x, FLOOR - a.paid * px * cut, wide, (a.paid - a.total) * px * cut, 3).line(c.red, -1.4, [3, 3]);
      if (real && last) k.rect(x, FLOOR - a.total * px, wide, a.total * px, 4).line(alpha(c.ink, 0.4), -1.2, [3, 3]);
      if (k.px * wide > 13) { const rows = Math.floor(all / 13); for (let r = 1; r < rows; r++) k.way([[x + 1, FLOOR - r * 13], [x + wide - 1, FLOOR - r * 13]]).line(alpha(r * 13 > own ? tone(c.green, -0.6) : tone(c.gold, -0.6), 0.32), 1.2); }
    });
  };
  m.g.list.forEach((a, y) => col(y, a, y === m.i));
  k.way(m.g.list.map((a, y) => [xAt(y) + W * 0.4, FLOOR - a.simple * px])).line(k.dark ? '#a9c8ff' : '#1f57b8', -2, [7, 6]);
  const q = m.g.list[50], ly = FLOOR - q.simple * px; if (m.g.q > 0.002) k.text('without interest on interest', xAt(50) + 4, ly - 16, { s: 12, col: c.blue, align: 'right' });
  for (let y = 0; y <= 50; y += 10) k.text(y === 50 ? '50 years' : y ? String(y) : 'start', xAt(y) + W * 0.4, FLOOR + 26, { s: 12.5, w: 650, col: k.dark ? '#dfe8df' : '#1f3a24' });
  const x = xAt(m.i) + W * 0.4, y = FLOOR - m.out.total * px * (real ? 1 / (1 + m.v.prices / 100) ** m.t : 1); k.disc(x, y, k.u(5)).fill(c.ink);
  k.text(money(real ? m.out.worth : m.out.total), clamp(x, 280, 1400), y - 24, { s: 18, w: 700 });
}
function coins(k, x, y, n, col, seed, wide = 330) { // a heap of coins in piles
  const per = 9, piles = Math.ceil(n / per);
  for (let p = 0; p < piles; p++) { const row = Math.floor(p / 6), X = x + ((p % 6) - (Math.min(piles, 6) - 1) / 2) * (wide / 6) + (row % 2) * 16, Y = y + row * 30; k.shadow(X, Y + 8, 34, 9, 0.3); for (let i = 0; i < Math.min(per, n - p * per); i++) { const dx = (dice(seed + p * 11 + i) - 0.5) * 6, yy = Y - i * 13; k.disc(X + dx, yy + 9, 27, 11).fill(tone(col, -0.4)); k.disc(X + dx, yy, 27, 11).solid(col, [X - 27, yy - 11, 54, 22], { up: 0.4, down: 0.12, edge: 0.6 }); k.disc(X + dx, yy, 19, 7).line(alpha(tone(col, -0.5), 0.5), 1.6); } }
}
function year(k, m) {
  const { c } = k, a = m.g.list[Math.max(1, m.i)], one = Math.max(1, a.before / 72);
  k.room(k.dark ? '#141a1c' : '#f4f5ee');
  k.rect(k.view.x0 - 5, 610, k.view.x1 - k.view.x0 + 10, 1000).fill(k.dark ? '#1f2a28' : '#dfe6d6');
  const n1 = Math.min(120, Math.round(a.first / one)), n2 = Math.min(120, Math.round(a.second / one)), n0 = Math.min(100, Math.round(a.before / one));
  const heap = (x, n, col, seed, wide, q) => k.at(x, 600, 0, () => coins(k, 0, 0, n, col, seed, wide), q);
  heap(330, n0, mix(c.gold, c.stone, 0.42), 1, 420, 1.45);
  k.arrow(645, 480, 120, 0, c.dust, { w: 6 });
  heap(850, Math.max(a.first > 0 ? 1 : 0, n1), c.green, 40, 260, 1.9); heap(1140, Math.max(a.second > one * 0.02 ? 1 : 0, n2), c.gold, 90, 260, 1.9);
  k.text(`Year ${Math.max(1, m.i)}`, 800, 90, { s: 22, w: 700 });
  k.text(`there were ${money(a.before)}`, 330, 340, { s: 15, w: 650 }).text(`your money earned ${money(a.first)}`, 850, 672, { s: 15, w: 650, col: c.green }).text(`earlier interest earned ${money(a.second)}`, 1140, 410, { s: 15, w: 650, col: c.gold });
}
export const places = { years, year };
