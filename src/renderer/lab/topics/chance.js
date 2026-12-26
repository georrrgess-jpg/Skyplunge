// A board with pegs, balls that go left or right by chance, and the heaps they make; and the ways that lead to each box.
import { alpha, clamp, lerp, mix, tone } from '../paint.js';

const memo = new Map();
const maker = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
function drop(v) {
  const key = Object.values(v).join(' ');
  if (memo.has(key)) return memo.get(key);
  const rnd = maker(Math.round(v.luck) * 7919 + 13), p = v.lean / 100, n = Math.round(v.rows), falls = [];
  for (let b = 0; b < v.balls; b++) { let way = 0, right = 0; for (let r = 0; r < n; r++) if (rnd() < p) (way |= 1 << r), right++; falls.push({ way, right }); }
  const chance = Array.from({ length: n + 1 }, (_, k) => choose(n, k) * p ** k * (1 - p) ** (n - k));
  const got = { falls, chance, n };
  if (memo.size > 40) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const f = drop(v), { n, falls, chance } = f, total = falls.length, sigma = Math.sqrt(n * (v.lean / 100) * (1 - v.lean / 100)), mean0 = (n * v.lean) / 100;
  const share = []; { let r = 0; const step = Math.max(1, Math.floor(total / 120)); falls.forEach((b, i) => { r += b.right; if (i % step === 0 || i === total - 1) share.push([i + 1, (r / ((i + 1) * n)) * 100]); }); }
  const at = (t) => {
    const done = Math.min(total, Math.floor((clamp(t / 100) * total) + 1e-6)), heaps = new Array(n + 1).fill(0);
    let sum = 0; for (let i = 0; i < done; i++) heaps[falls[i].right]++, (sum += falls[i].right);
    const off = done ? (heaps.reduce((a, h, k) => a + Math.abs(h - chance[k] * done), 0) / done / 2) * 100 : 0, near = done ? (heaps.reduce((a, h, k) => a + (Math.abs(k - mean0) <= sigma ? h : 0), 0) / done) * 100 : 0;
    return { v, t, f, n, done, heaps, out: { done, right: done ? (sum / done / n) * 100 : 0, off, mean: done ? sum / done : 0, wide: sigma, near, ways: choose(n, Math.floor(n / 2)), edge: heaps[0] + heaps[n] } };
  };
  return { at, own: { boxes: (m) => { const top = Math.max(1, ...m.heaps, ...chance.map((c) => c * total)); return { lines: [{ name: '', pts: chance.map((c, k) => [k, c * m.done]), hue: 'gold' }], bars: m.heaps.map((h, k) => [k, h]), x: [-0.6, n + 0.6], y: [0, top * 1.05], say: `${m.done} balls` }; }, share: (m) => ({ lines: [{ name: 'So far', pts: share.length > 1 ? share : [[0, share[0]?.[1] ?? 50], [1, share[0]?.[1] ?? 50]], hue: 'blue' }], dots: [{ x: Math.max(1, m.done), y: m.done ? m.out.right : v.lean }], x: [1, Math.max(2, total)], y: [Math.max(0, v.lean - 35), Math.min(100, v.lean + 35)], say: '' }) } };
}
export const cover = { v: { balls: 1200 }, t: 100, frame: { x: 800, y: 460, w: 1300 } };
const FLOOR = 850, TOP = 110, gapOf = (n) => Math.min(88, 1000 / (n + 1)), rowOf = (n) => Math.min(44, 400 / n), boxX = (n, k) => 800 + (k - n / 2) * gapOf(n), pegs = (n) => TOP + 40 + n * rowOf(n);
export const follow = { board: { edge: (m) => [boxX(m.n, 0), FLOOR - 18], heap: (m) => { const k = Math.round((m.n * m.v.lean) / 100); return [boxX(m.n, k), FLOOR - 60]; }, pegs: (m) => [800, TOP + 40 + Math.floor(m.n / 2) * rowOf(m.n)] } };

function board(k, m, s) {
  const { c } = k, n = m.n, g = gapOf(n), h = rowOf(n), low = pegs(n), room = FLOOR - low - 24, most = Math.max(...m.f.chance) * m.v.balls * 1.18, high = Math.max(most, ...m.heaps), wide = (n + 1) * g + 70;
  k.room(k.dark ? '#12141f' : '#f2f1ee');
  k.rect(800 - wide / 2, 54, wide, FLOOR - 20, 26).solid(k.dark ? '#3a3f5a' : '#d8c3a0', [800 - wide / 2, 54, wide, 830], { up: 0.2, down: 0.3, lift: 16 });
  k.rect(800 - wide / 2 + 18, 74, wide - 36, FLOOR - 62, 14).fill(k.dark ? '#161a2a' : '#fbf6ec');
  k.way([[740, 74], [860, 74], [815, 122], [785, 122]], true).fill(alpha(c.steel, 0.5));
  for (let r = 0; r < n; r++) for (let q = 0; q <= r; q++) { const x = 800 + (q - r / 2) * g, y = TOP + 40 + r * h; k.ball(x, y, 6.5, c.brass, { edge: 0.4 }); }
  for (let q = 0; q <= n + 1; q++) { const x = 800 + (q - (n + 1) / 2) * g; k.rod(x - 2, low - 4, 4, FLOOR - low + 4, c.steel, { lie: false, edge: 0 }); }
  // The heaps: balls as long as they can be drawn, then columns
  const r = Math.min(g * 0.42, 11), across = Math.max(1, Math.floor((g - 8) / (2 * r))), tall = Math.floor(room / (r * 1.84)), fits = high <= across * tall;
  m.heaps.forEach((count, q) => {
    const x = boxX(n, q);
    if (fits) for (let i = 0; i < count; i++) k.ball(x + ((i % across) - (across - 1) / 2) * 2 * r, FLOOR - r - Math.floor(i / across) * r * 1.84, r, c.blue, { edge: 0.35 });
    else if (count) { const H = (count / high) * room; k.rect(x - g / 2 + 3, FLOOR - H, g - 6, H, 3).solid(c.blue, [x - g / 2, FLOOR - H, g, H], {}); for (let i = 0; i < Math.min(9, H / 9); i++) k.disc(x - g / 2 + 10 + ((i * 17) % Math.max(8, g - 18)), FLOOR - H + 8 + ((i * 23) % Math.max(6, H - 8)), 3).fill(alpha('#ffffff', 0.25)); }
    if (g > 40) k.text(String(count), x, FLOOR + 22, { s: 12, w: 650, col: c.dust });
  });
  if (s.show.curve && m.done) { const y = (p) => FLOOR - (fits ? ((p * m.done) / across) * r * 1.84 : ((p * m.done) / high) * room); k.soft(m.f.chance.map((p, q) => [boxX(n, q), y(p)]), false, 10).line(alpha(k.dark ? '#161a2a' : '#fbf6ec', 0.8), -6).line(c.gold, -3); }
  // Those that are falling just now
  if (m.t < 100) for (let i = 0; i < 7; i++) {
    const b = m.f.falls[m.done + i], q = clamp(((s.clock * 1.1 + i / 7) % 1), 0, 1), at = q * (n + 1); if (!b) continue;
    let x = 0; const row = Math.floor(at); for (let r0 = 0; r0 < Math.min(row, n); r0++) x += (b.way >> r0) & 1 ? 0.5 : -0.5;
    const next = row < n ? ((b.way >> row) & 1 ? 0.5 : -0.5) : 0, f = at - row; k.ball(800 + (x + next * f) * g, TOP + 16 + (row + f) * h - Math.sin(f * Math.PI) * 7, 9, c.coral);
  }
}
function peg(k, m, s) {
  const { c } = k, p = m.v.lean / 100, n = 6, G = 150, H = 104, at = (r, q) => [800 + (q - r / 2) * G, 150 + r * H], ball = m.f.falls[Math.floor((s.clock * 0.3) % m.f.falls.length)] || m.f.falls[0];
  k.room(k.dark ? '#12141f' : '#f4f3ef');
  for (let r = 0; r < n; r++) for (let q = 0; q <= r; q++) for (const e of [0, 1]) { const a = at(r, q), b = at(r + 1, q + e), w = (e ? p : 1 - p) * 12 + 1; k.way([a, b]).line(alpha(e ? c.coral : c.teal, 0.42), w); }
  // One ball on its way
  const pts = [at(0, 0)]; let q0 = 0; for (let r = 0; r < n; r++) (q0 += (ball.way >> r) & 1), pts.push(at(r + 1, q0));
  k.way(pts).line(c.gold, -4);
  for (let r = 0; r <= n; r++) for (let q = 0; q <= r; q++) { const [x, y] = at(r, q), w = choose(r, q); k.ball(x, y, 31, mix(tone(c.steel, -0.2), c.gold, clamp(w / 20))); k.text(String(w), x, y, { s: 15, w: 700, halo: false, col: '#14161d' }); }
  const f = s.calm ? 1 : clamp(((s.clock * 0.3) % 1) * 1.25), i = Math.min(n - 1, Math.floor(f * n)), u = f * n - i; k.ball(lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u) - Math.sin(u * Math.PI) * 26 - 30, 15, c.coral);
  k.text(`left ${100 - m.v.lean} %`, 560, 180, { s: 15, w: 700, col: c.teal }).text(`right ${m.v.lean} %`, 1040, 240, { s: 15, w: 700, col: c.coral });
  k.text('ways that lead here', 800, 860, { s: 14, w: 650, col: c.dust });
}
export const places = { board, peg };
