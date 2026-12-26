// Three strings with bridges, the ladder of their overtones, one string with all that it does, and two tones that beat.
import { TAU, alpha, clamp, lerp, mix, tone } from '../paint.js';

const PURE = [[1, 1], [16, 15], [9, 8], [6, 5], [5, 4], [4, 3], [3, 2], [8, 5], [5, 3], [2, 1]], loud = (n) => 0.82 ** (n - 1);
const up = (steps) => 2 ** (steps / 12), steps = (r) => 12 * Math.log2(r);
/** How rough two pure tones are together (after Plomp and Levelt, as Sethares writes it). */
const clash = (f1, a1, f2, a2) => { const lo = Math.min(f1, f2), d = Math.abs(f1 - f2), s = 0.24 / (0.021 * lo + 19); return Math.min(a1, a2) * (Math.exp(-3.5 * s * d) - Math.exp(-5.75 * s * d)); };
function rough(tones, n) {
  let sum = 0;
  for (let i = 0; i < tones.length; i++) for (let j = i + 1; j < tones.length; j++) for (let a = 1; a <= n; a++) for (let b = 1; b <= n; b++) sum += clash(tones[i] * a, loud(a), tones[j] * b, loud(b));
  return sum;
}
export function sim(v) {
  const f = [v.low, v.low * up(v.mid), v.low * up(v.top)], n = Math.round(v.rich), all = f.flatMap((x, i) => Array.from({ length: n }, (_, k) => ({ i, k: k + 1, f: x * (k + 1), a: loud(k + 1) }))).sort((p, q) => p.f - q.f);
  let meet = 0, near = null;
  for (let i = 1; i < all.length; i++) { const a = all[i - 1], b = all[i], d = b.f - a.f; if (a.i === b.i) continue; if (d / a.f < 0.004) meet++; if (d > 0.05 && (!near || d < near.d)) near = { d, a, b }; }
  near ||= { d: 0, a: all[0], b: all[1] || all[0] };
  const R = clamp(rough(f, n) * 0.62 - 0.38, 0, 1) * 100, pair = clamp(rough([f[0], f[1]], n) * 1.4, 0, 1) * 100;
  return { at: (t) => ({ v, t, f, n, all, near, out: { f2: f[1], f3: f[2], rough: R, pair, beat: near.d, meet, sum: f.reduce((s, x, i) => s + Math.sin(TAU * x * t * 1e-3 + i * 0) * 1, 0) / 3 } }) };
}
/** What one hears: every tone with its strength, for the button "Listen". */
export const voice = (m) => m.all.map((x) => [x.f, x.a / 9]);
export const cover = { v: { mid: 3.86, top: 7.02 }, t: 3, frame: { x: 800, y: 450, w: 1500 } };

const X0 = 210, X1 = 1290, Y = [190, 300, 410], len = (m, i) => (X1 - X0) * (m.f[0] / m.f[i]), hues = (c) => [c.coral, c.teal, c.violet], snap = (s) => { const p = PURE.map(([a, b]) => steps(a / b)).find((q) => Math.abs(q - s) < 0.09); return p === undefined ? s : p; };
const drag = (id, i) => ({ var: id, name: i === 1 ? 'Middle string' : 'Upper string', dir: 'x', at: (m) => [X0 + len(m, i), Y[i]], to: (x) => snap(steps((X1 - X0) / clamp(x - X0, (X1 - X0) / 2, X1 - X0))) });
export const drags = { harp: [drag('mid', 1), drag('top', 2)] };
const LO = 100, HI = 3600, fx = (f) => 280 + (Math.log(f / LO) / Math.log(HI / LO)) * 1180;
export const follow = { harp: { bridge: (m) => [X0 + len(m, 1), Y[1]], close: (m) => [fx(m.near.a.f), 610 + m.near.a.i * 46] } };

function harp(k, m, s) {
  const { c } = k, H = hues(c), names = ['Lowest', 'Middle', 'Upper'];
  k.room(k.dark ? '#141019' : '#f7f2ee', 800, 300, 1100);
  // The box of wood that makes it loud
  k.rect(130, 110, 1250, 380, 46).solid(k.dark ? '#7a4a2c' : '#c98d55', [130, 110, 1250, 380], { up: 0.2, down: 0.36, lift: 16 });
  k.within(() => { for (let i = 0; i < 26; i++) k.soft([[100, 116 + i * 15], [500, 122 + i * 15 + Math.sin(i) * 7], [900, 112 + i * 15 + Math.cos(i * 2) * 8], [1400, 120 + i * 15]], false).line(alpha(k.dark ? '#2a140a' : '#7a4a22', 0.16), 3); });
  k.disc(1000, 300, 118).fill(k.dark ? '#1a0e0a' : '#5a3420').line(alpha(c.gold, 0.6), 7); k.disc(1000, 300, 132).line(alpha('#2a140a', 0.5), 3);
  for (const x of [X0, X1]) k.box(x - 10, 140, 20, 320, 5, x === X0 ? c.bone : tone(c.wood, -0.4));
  [0, 1, 2].forEach((i) => {
    const L = len(m, i), y = Y[i], ph = (s.calm ? 0.25 : s.clock * 7 * (m.f[i] / 220)), sw = Math.sin(ph) * 15;
    if (s.show.names && i) PURE.forEach(([a, b]) => { const x = X0 + ((X1 - X0) * b) / a, on = Math.abs(x - X0 - L) < 5; k.way([[x, y + 17], [x, y + 30]]).line(on ? c.gold : alpha('#f7ead8', 0.75), -1.6); if (b !== 15 && b !== 8 && !(a === 8)) k.text(`${a}:${b}`, x + (b === 5 ? 15 : b === 4 ? -13 : 0), y + 45, { s: 11.5, w: on ? 700 : 550, col: on ? c.gold : c.ink }); });
    k.way([[X0 + L, y], [X1, y]]).line(alpha('#efe6d6', 0.35), 3);
    const pts = (sign) => Array.from({ length: 41 }, (_, q) => [X0 + (L * q) / 40, y + sign * sw * Math.sin((Math.PI * q) / 40) + sign * Math.sin(ph * 2) * 4 * Math.sin((TAU * q) / 40)]);
    k.way([...pts(1), ...pts(-1).reverse()], true).fill(alpha(H[i], 0.24));
    k.way(pts(1)).line(tone(H[i], -0.4), 7 - i).line(tone(H[i], 0.25), 4.6 - i * 0.6);
    if (i) k.way([[X0 + L - 13, y + 17], [X0 + L, y - 8], [X0 + L + 13, y + 17]], true).solid(c.bone, [X0 + L - 13, y - 8, 26, 25], {});
    k.text(`${m.f[i].toFixed(0)} Hz`, X0 - 24, y, { s: 13, w: 700, col: H[i], align: 'right' });
  });
  // The ladder of overtones
  const y0 = 610;
  k.rect(262, 556, 1220, 190, 14).fill(alpha(k.dark ? '#ffffff' : '#2a2036', 0.045));
  for (let i = 1; i < m.all.length; i++) { const a = m.all[i - 1], b = m.all[i]; if (a.i === b.i) continue; const d = b.f - a.f, one = d / a.f < 0.004, r = clash(a.f, 1, b.f, 1) * 5.4; if (one) k.bright(() => k.glow(fx(a.f), y0 + 46, 74, c.gold, 0.8 * a.a + 0.12)); else if (r > 0.2) k.rect(fx(a.f), 562, Math.max(3, fx(b.f) - fx(a.f)), 178, 3).fill(alpha(c.red, clamp(r * 0.62 * Math.min(a.a, b.a)))); }
  for (const x of m.all) { const X = fx(x.f), y = y0 + x.i * 46; k.rod(X - 4, y - 20 * x.a - 3, 8, 40 * x.a + 6, H[x.i], { lie: false, r: 4, edge: 0.3 }); if (x.k < 5) k.text(String(x.k), X + 11, y - 12, { s: 10.5, col: H[x.i], align: 'left', halo: false }); }
  names.forEach((n, i) => k.text(n, 276, y0 + i * 46, { s: 12, w: 650, col: H[i], align: 'left' }));
  k.text('Overtones, from low to high', 800, 770, { s: 12.5, col: c.dust });
  const R = m.out.rough, near = PURE.find(([a, b]) => Math.abs(steps(a / b) - m.v.mid) < 0.05), near2 = PURE.find(([a, b]) => Math.abs(steps(a / b) - m.v.top) < 0.05), name = near && near2 && near2[0] === 3 ? { 5: 'Major chord, 4 : 5 : 6', 6: 'Minor chord, 10 : 12 : 15', 4: 'A chord that wants to go on, 6 : 8 : 9' }[near[0]] : '';
  k.text(`${name ? `${name}. ` : ''}${R < 15 ? 'Smooth' : R < 35 ? 'A little rough' : R < 62 ? 'Rough' : 'Very rough'}`, 800, 526, { s: 16, w: 700, col: R < 15 ? c.green : R < 35 ? c.gold : c.coral });
}
function string(k, m, s) {
  const { c } = k, a = 200, b = 1400, cols = [c.coral, c.gold, c.green, c.teal, c.blue, c.violet, c.pink, c.red], n = Math.min(m.n, 5);
  k.room(k.dark ? '#141019' : '#f7f2ee');
  const wave = (h, x, off = 0) => Math.sin(Math.PI * h * x) * Math.cos((s.calm ? 0.4 : s.clock * 3) * h + off);
  for (let h = 1; h <= n; h++) {
    const y = 130 + (h - 1) * 128, A = 46 * loud(h) + 6, pts = (g) => Array.from({ length: 81 }, (_, i) => [lerp(a, b, i / 80), y + g * A * Math.sin((Math.PI * h * i) / 80)]);
    k.way([...pts(1), ...pts(-1).reverse()], true).fill(alpha(cols[h - 1], 0.14));
    k.way(Array.from({ length: 81 }, (_, i) => [lerp(a, b, i / 80), y - A * wave(h, i / 80)])).line(tone(cols[h - 1], -0.3), 8).line(cols[h - 1], 5.4);
    for (let q = 0; q <= h; q++) k.ball(lerp(a, b, q / h), y, q % h ? 9 : 13, q % h ? c.bone : c.steel);
    k.text(h === 1 ? 'whole' : ['', '', 'halves', 'thirds', 'quarters', 'fifths'][h], a - 34, y, { s: 14, w: 650, align: 'right', col: cols[h - 1] });
    k.text(`${(m.f[0] * h).toFixed(0)} Hz`, b + 34, y, { s: 14, w: 650, align: 'left', col: cols[h - 1] });
  }
  const y = 130 + n * 128 + 40;
  k.way(Array.from({ length: 161 }, (_, i) => { let q = 0; for (let h = 1; h <= m.n; h++) q += wave(h, i / 160) * loud(h) * (h % 2 ? 1 : 0.8); return [lerp(a, b, i / 160), y - q * 34]; })).line(tone(c.bone, -0.5), 10).line(c.bone, 7);
  for (const x of [a, b]) k.ball(x, y, 13, c.steel);
  k.text('all at once', a - 34, y, { s: 14, w: 700, align: 'right' });
}
function beats(k, m, s) {
  const { c } = k, H = hues(c), { a, b } = m.near, ratio = clamp((b.f - a.f) / a.f, 0, 0.5), N = 22, shift = s.calm ? 0 : s.clock * 0.35, v = k.view, X = (i) => lerp(v.x0 - 10, v.x1 + 10, i / 400), ph = (x) => (x / 1600) * N * TAU - shift * TAU;
  k.room(k.dark ? '#121320' : '#f5f4f9');
  const line = (y, fn, col, w) => k.way(Array.from({ length: 401 }, (_, i) => [X(i), y - fn(ph(X(i) - 800))])).line(col, w);
  line(180, (p) => Math.sin(p) * 46, H[a.i], 6); line(300, (p) => Math.sin(p * (1 + ratio)) * 46, H[b.i], 6);
  const env = (p) => Math.abs(Math.cos((p * ratio) / 2)) * 92;
  k.way([...Array.from({ length: 401 }, (_, i) => [X(i), 640 - env(ph(X(i) - 800))]), ...Array.from({ length: 401 }, (_, i) => [X(400 - i), 640 + env(ph(X(400 - i) - 800))])], true).fill(alpha(c.gold, 0.2));
  line(640, (p) => (Math.sin(p) + Math.sin(p * (1 + ratio))) * 46, mix(c.gold, c.ink, 0.15), 6);
  k.text(`${a.f.toFixed(1)} Hz`, 60, 100, { s: 15, w: 700, col: H[a.i], align: 'left' }).text(`${b.f.toFixed(1)} Hz`, 60, 384, { s: 15, w: 700, col: H[b.i], align: 'left' });
  k.text(m.near.d < 0.1 ? 'They have met: no beat any more' : m.near.d < 18 ? `Louder and quieter, ${m.near.d.toFixed(1)} times a second` : `${m.near.d.toFixed(0)} beats a second: too fast to follow, it only sounds rough`, 800, 800, { s: 16, w: 700, col: c.gold });
}
export const places = { harp, string, beats };
