// Fractions: two pizzas that are cut differently, bars cut so that they fit, a part of a part, and all fractions in a row.
import { TAU, alpha, dice, lerp, mix, tone } from '../paint.js';

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export function sim(v) {
  const cut = Math.max(1, Math.round(v.cut)), cut2 = Math.max(1, Math.round(v.cut2)), take = Math.min(cut, Math.round(v.take)), take2 = Math.min(cut2, Math.round(v.take2)), same = (cut * cut2) / gcd(cut, cut2);
  const one = (100 * take) / cut, two = (100 * take2) / cut2, out = { one, two, piece: 100 / Math.max(1, v.cut), sum: one + two, times: (one * two) / 100, same, apart: Math.abs(one - two) };
  return { at: (t) => ({ v, t, cut, cut2, take, take2, same, out }) };
}
export const cover = { v: { take: 5, cut: 8, take2: 2, cut2: 3 }, frame: { x: 800, y: 440, w: 1500 } };

/** One number over the other, with a line between them. */
function over(k, a, b, x, y, s, col, align = 0) {
  const w = k.u(s * k.size * 0.36 * Math.max(String(a).length, String(b).length)), h = k.u(s * k.size * 0.62), X = x + align * w;
  k.text(String(a), X, y - h, { s, w: 750, col }); k.way([[X - w * 1.15, y], [X + w * 1.15, y]]).line(tone(col, k.dark ? 0.3 : -0.3), -Math.max(2, s * 0.09)); k.text(String(b), X, y + h * 1.06, { s, w: 750, col });
}
const percent = (n) => `${Number(n.toFixed(1))} %`;

function pizza(k, X, Y, R, cut, take, seed, s) {
  const { c, g } = k, a0 = -Math.PI / 2, one = TAU / cut;
  // A board of wood under it
  k.shadow(X + 8, Y + R * 0.32, R * 1.3, R * 1.02, 0.4);
  k.rect(X - 34, Y + R * 1.02, 68, R * 0.42, 24).solid(tone(c.wood, -0.05), [X - 34, Y + R, 68, R * 0.42], {}); k.disc(X, Y + R * 1.33, 9).fill(alpha(c.shade, 0.5));
  k.disc(X, Y, R * 1.13).solid(c.wood, [X - R * 1.13, Y - R * 1.13, R * 2.26, R * 2.26], { up: 0.2, down: 0.2, edge: 0.5 });
  k.disc(X, Y, R * 1.13).within(() => { for (let i = -5; i < 6; i++) k.way([[X - R * 1.2, Y + i * 41], [X, Y + i * 41 + 9 * Math.sin(i * 2)], [X + R * 1.2, Y + i * 41]]).line(alpha(tone(c.wood, -0.5), 0.22), 3); });
  for (let i = 0; i < cut; i++) {
    const a = a0 + i * one, b = a + one, mid = (a + b) / 2, out = cut > 1 ? 7 : 0, x = X + Math.cos(mid) * out, y = Y + Math.sin(mid) * out, sector = (r) => { g.beginPath(); if (cut > 1) g.moveTo(x, y); g.arc(x, y, r, a, b); g.closePath(); return k; };
    if (i >= take) { sector(R - 6).fill(alpha(c.shade, k.dark ? 0.2 : 0.07)).line(alpha(tone(c.wood, k.dark ? 0.5 : -0.5), 0.7), -1.6, [6, 6]); continue; }
    sector(R).solid('#d99a4e', [X - R, Y - R, 2 * R, 2 * R], { up: 0.3, down: 0.26, edge: 0.6 });
    sector(R).within(() => {
      for (let j = 0; j < 40; j++) { const q = (j / 40) * TAU, r = R * 0.955; k.disc(X + Math.cos(q) * r, Y + Math.sin(q) * r, R * 0.045, R * 0.03, q + 1.57).fill(alpha(j % 3 ? '#f0c27a' : '#a8642a', 0.5)); }
      k.disc(x, y, R * 0.885).fill('#b8361f'); const l = g.createRadialGradient(X - R * 0.3, Y - R * 0.34, R * 0.06, X, Y, R * 0.9); l.addColorStop(0, '#ffe9a4'); l.addColorStop(0.6, '#f6c958'); l.addColorStop(1, '#e79e3a'); k.disc(x, y, R * 0.85).fill(l);
      for (let j = 0; j < 34; j++) { const q = dice(seed + j) * TAU, r = Math.sqrt(dice(seed + j + 40)) * R * 0.8; k.disc(X + Math.cos(q) * r, Y + Math.sin(q) * r, R * (0.03 + 0.05 * dice(j)), R * (0.02 + 0.03 * dice(j + 4)), q).fill(alpha(j % 3 ? '#fff3cc' : '#d9822e', 0.5)); }
      for (let j = 0; j < 13; j++) { const q = j * 2.4 + seed, r = R * Math.sqrt((j + 0.6) / 14) * 0.76, px = X + Math.cos(q) * r, py = Y + Math.sin(q) * r, z = R * 0.1; k.disc(px + 2, py + 4, z).fill(alpha('#7a2410', 0.4)); k.disc(px, py, z).solid('#c2402c', [px - z, py - z, 2 * z, 2 * z], { up: 0.28, down: 0.24, edge: 0.7 }); for (let u = 0; u < 5; u++) k.disc(px + (dice(j * 7 + u) - 0.5) * z * 1.2, py + (dice(j * 5 + u) - 0.5) * z * 1.2, z * 0.11).fill(alpha('#f4b59a', 0.8)); }
      for (let j = 0; j < 8; j++) { const q = j * 2.4 + seed + 1.1, r = R * (0.24 + 0.09 * (j % 6)), px = X + Math.cos(q) * r, py = Y + Math.sin(q) * r; k.at(px, py, q * 2, () => { k.soft([[-17, 0], [0, -9], [19, 0], [0, 9]], true, 6).solid('#4f9a46', [-17, -9, 36, 18], { up: 0.2, down: 0.3, edge: 0.5 }); k.way([[-15, 0], [15, 0]]).line(alpha('#d9f0c4', 0.7), 1.6); }); }
    });
  }
  if (s.show.names) k.text(percent((100 * take) / cut), X, Y - R * 1.13 - 22, { s: 16, w: 700 });
}

function table(k, m, s) {
  const { c } = k, v = k.view, { out: o } = m;
  // A linen cloth
  k.room(k.dark ? '#1d2230' : '#efe9dd', 800, 380, 1100);
  for (let i = Math.floor(v.x0 / 90); i * 90 < v.x1; i++) k.rect(i * 90, v.y0 - 5, 38, v.y1 - v.y0 + 10).fill(alpha(k.dark ? '#8a94b4' : '#c0563c', k.dark ? 0.045 : 0.05)); for (let j = Math.floor(v.y0 / 90); j * 90 < v.y1; j++) k.rect(v.x0 - 5, j * 90, v.x1 - v.x0 + 10, 38).fill(alpha(k.dark ? '#8a94b4' : '#c0563c', k.dark ? 0.045 : 0.05));
  pizza(k, 430, 420, 236, m.cut, m.take, 3, s); pizza(k, 1170, 420, 236, m.cut2, m.take2, 11, s);
  over(k, m.take, m.cut, 210, 760, 34, c.coral); over(k, m.take2, m.cut2, 1390, 760, 34, c.blue);
  const same = o.apart < 1e-9, sign = same ? '=' : o.one > o.two ? '>' : '<';
  k.disc(800, 440, 62).solid(k.dark ? '#2c3446' : '#ffffff', [738, 378, 124, 124], { up: 0.1, down: 0.08, lift: 8, edge: 0.3 }); k.text(sign, 800, 438, { s: 38, w: 750, halo: false, col: same ? c.green : c.ink });
  k.text(same ? 'just as much' : o.one > o.two ? 'more than' : 'less than', 800, 536, { s: 15, w: 650, col: same ? c.green : c.ink });
}

/** A bar of chocolate, cut into n; the first `take` are there. */
function bar(k, x, y, w, h, n, take, col, { ghost = true, off = 0, col2 = null } = {}) {
  const { c } = k, one = w / n, gap = Math.min(5, one * 0.12);
  for (let i = 0; i < n; i++) { const X = x + i * one + gap / 2, has = i < take; if (!has) { if (ghost) k.rect(X, y, one - gap, h, 6).fill(alpha(c.ink, k.dark ? 0.06 : 0.05)).line(alpha(c.ink, 0.24), -1.2, [4, 4]); continue; } const u = col2 && i >= off ? col2 : col; k.box(X, y, one - gap, h, Math.min(8, one * 0.2), u, { up: 0.24, down: 0.22 }); const e = Math.min(13, one * 0.17); if (one - gap - 2 * e > 6) k.rect(X + e, y + e, one - gap - 2 * e, h - 2 * e, 5).solid(tone(u, 0.06), [X, y, one, h], { up: 0.04, down: 0.24, edge: 0.3 }); }
}
function bars(k, m) {
  const { c } = k, X = 330, W = 800, H = 84, { cut, cut2, take, take2, same } = m, a = (take * same) / cut, b = (take2 * same) / cut2;
  k.room(k.dark ? '#161a26' : '#f5f2ea');
  const row = (y, n, has, col, name) => { bar(k, X, y, W, H, n, has, col); over(k, has, n, X - 80, y + H / 2, 19, col); if (name) k.text(name, X + W + 24, y + H / 2, { s: 13.5, w: 600, align: 'left', col: c.dust }); };
  row(90, cut, take, c.coral, 'the first'); row(212, same, a, c.coral, same === cut ? 'fits already' : `each piece cut into ${same / cut}`); row(372, same, b, c.blue, same === cut2 ? 'fits already' : `each piece cut into ${same / cut2}`); row(494, cut2, take2, c.blue, 'the second');
  for (const [q, y0, y1, col] of [[take / cut, 78, 306, c.coral], [take2 / cut2, 360, 590, c.blue]]) k.way([[X + W * q, y0], [X + W * q, y1]]).line(col, -2, [6, 5]);
  // Counted together: what is more than one whole begins a second bar
  const all = a + b, whole = Math.min(same, all), y = 690, w2 = W * 0.98; bar(k, X, y, w2, H, same, whole, c.coral, { off: a, col2: c.blue });
  if (all > same) { const rest = all - same; k.way([[X + w2 + 6, y - 14], [X + w2 + 6, y + H + 14]]).line(c.ink, -2.4); k.at(0, 0, 0, () => bar(k, X, y + H + 14, w2, H * 0.62, same, rest, c.blue)); }
  over(k, all, same, X - 80, y + H / 2, 19, c.ink); k.text(all > same ? 'together more than one whole' : all === same ? 'together exactly one whole' : 'together', X, y - 22, { s: 14, w: 650, align: 'left' });
}
function block(k, m) {
  const { c } = k, S = 640, X = 330, Y = 130, { cut, cut2, take, take2 } = m, w = S / cut, h = S / cut2;
  k.room(k.dark ? '#161a26' : '#f5f2ea'); k.shadow(X + S / 2, Y + S + 16, S * 0.6, 26, 0.35);
  for (let i = 0; i < cut; i++) for (let j = 0; j < cut2; j++) { const a = i < take, b = j < take2, col = a && b ? '#6f4128' : a ? mix(c.coral, c.paper, 0.62) : b ? mix(c.blue, c.paper, 0.62) : mix(c.faint, c.paper, 0.55), x = X + i * w + 3, y = Y + j * h + 3, W = w - 6, H = h - 6, e = Math.min(14, W * 0.16, H * 0.16); k.box(x, y, W, H, Math.min(10, e), col, { up: a && b ? 0.22 : 0.08, down: 0.18 }); if (a && b) k.rect(x + e, y + e, W - 2 * e, H - 2 * e, 5).solid(tone(col, 0.08), [x, y, W, H], { up: 0.1, down: 0.26, edge: 0.3 }); }
  k.way([[X, Y - 26], [X + w * take, Y - 26]]).line(c.coral, 9); k.way([[X - 26, Y], [X - 26, Y + h * take2]]).line(c.blue, 9);
  over(k, take, cut, X + S / 2, Y - 82, 17, c.coral); over(k, take2, cut2, X - 90, Y + S / 2, 17, c.blue);
  const x = 1140, y = 520; over(k, take, cut, x, y, 24, c.coral); k.text('of', x + 74, y, { s: 17, w: 650 }); over(k, take2, cut2, x + 148, y, 24, c.blue); k.text('=', x + 222, y, { s: 22, w: 700 }); over(k, take * take2, cut * cut2, x + 306, y, 28, k.dark ? '#e0a27e' : '#6f4128');
}
function line(k, m) {
  const { c } = k, X = 130, W = 1340, Y = 560, x = (q) => X + q * W, a = m.take / m.cut, b = m.take2 / m.cut2;
  k.room(k.dark ? '#161a26' : '#f5f2ea');
  k.box(X - 50, Y, W + 100, 150, 12, k.dark ? '#a87c4e' : '#e0b67e', { up: 0.2, down: 0.14, lift: 8 }); k.rect(X - 50, Y, W + 100, 150, 12).within(() => { for (let i = 0; i < 9; i++) k.way([[X - 60, Y + 12 + i * 17], [800, Y + 16 + i * 17 + 6 * Math.sin(i * 3)], [X + W + 60, Y + 10 + i * 17]]).line(alpha('#6f4a26', 0.16), 3); });
  for (let n = 1; n <= 12; n++) for (let i = 0; i <= n; i++) { if (n > 1 && gcd(i, n) > 1) continue; const h = lerp(20, 112, (1 / n) ** 0.75), X0 = x(i / n); k.way([[X0, Y + 3], [X0, Y + 3 + h]]).line('#4a3018', n < 3 ? 6 : n < 7 ? 4 : 2.4); if (n <= 4) k.text(n === 1 ? String(i) : `${i}/${n}`, X0 + (n === 1 ? (i ? -18 : 18) : 0), Y + 3 + h + 15, { s: n === 1 ? 17 : 12.5, w: 700, halo: false, col: '#4a3018' }); }
  const flag = (q, n, d, col, high) => { const X0 = x(q); k.way([[X0, Y], [X0, high]]).line(tone(col, k.dark ? 0.2 : -0.1), 6); k.box(X0 - 52, high - 118, 104, 122, 18, col, { up: 0.16, down: 0.2, lift: 8 }); over(k, n, d, X0, high - 57, 20, '#ffffff'); k.ball(X0, Y, 10, col); };
  const close = Math.abs(a - b) * W < 118; flag(b, m.take2, m.cut2, c.blue, close ? 250 : 400); flag(a, m.take, m.cut, c.coral, 420);
  if (Math.abs(a - b) > 1e-9) { const n = m.take + m.take2, d = m.cut + m.cut2, g = gcd(n, d) || 1, X0 = x(n / d); k.way([[X0, Y + 150], [X0, Y + 206]]).line(c.green, 5); k.ball(X0, Y + 4, 8, c.green); k.way([[X0, Y + 8], [X0, Y + 150]]).line(alpha(c.green, 0.8), 4); over(k, n / g, d / g, X0, Y + 268, 18, c.green); } else k.text('Both stand on the same spot', 800, Y + 240, { s: 15, w: 650, col: c.green });
}
export const follow = { line: { mid: (m) => [130 + ((m.take + m.take2) / (m.cut + m.cut2)) * 1340, 740] }, block: { over: (m) => [330 + Math.max(1, m.take) * (320 / m.cut), 130 + Math.max(1, m.take2) * (320 / m.cut2)] } };
export const places = { table, bars, block, line };
