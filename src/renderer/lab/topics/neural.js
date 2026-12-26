// A true little neural network that learns to tell circles from triangles, with every dial to be seen; and one neuron of it.
import { alpha, clamp, dice, lerp, mix, tone } from '../paint.js';

const SPAN = 600, EVERY = 6, memo = new Map(), N = 120;
const maker = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const RULE = [(x, y) => x + 0.6 * y > 0, (x, y) => x * y > 0, (x, y) => x * x + y * y < 0.42];
function points(rnd, task, n) { const out = []; while (out.length < n) { const x = rnd() * 2 - 1, y = rnd() * 2 - 1, d = task === 0 ? Math.abs(x + 0.6 * y) : task === 1 ? Math.min(Math.abs(x), Math.abs(y)) : Math.abs(Math.hypot(x, y) - 0.65); if (d > 0.05) out.push([x, y, RULE[task](x, y) ? 1 : 0]); } return out; }
const guess = (w, H, x, y, hs) => { let z = w[4 * H]; for (let j = 0; j < H; j++) { const h = Math.tanh(w[j * 3] * x + w[j * 3 + 1] * y + w[j * 3 + 2]); if (hs) hs[j] = h; z += w[3 * H + j] * h; } return 1 / (1 + Math.exp(-z)); };
function learn(v) {
  const key = Object.values(v).join(' ');
  if (memo.has(key)) return memo.get(key);
  const H = Math.round(v.cells), rnd = maker(97), seen = points(rnd, v.task, N), fresh = points(rnd, v.task, 200), wrong = maker(5), start = maker(Math.round(v.seed) * 31 + 7), w = Float64Array.from({ length: 4 * H + 1 }, () => (start() * 2 - 1) * 1.1), speed = new Float64Array(w.length), hs = new Float64Array(H), snaps = [];
  for (const p of [...seen, ...fresh]) if (wrong() * 100 < v.noise) p[2] = 1 - p[2];
  const test = (list) => { let e = 0, ok = 0; for (const [x, y, c] of list) { const p = guess(w, H, x, y); e += (p - c) ** 2; ok += p > 0.5 === !!c ? 1 : 0; } return [e / list.length, (ok / list.length) * 100]; };
  for (let r = 0; r <= SPAN; r++) {
    if (r % EVERY === 0) snaps.push({ w: Float64Array.from(w), a: test(seen), b: test(fresh) });
    const g = new Float64Array(w.length);
    for (const [x, y, c] of seen) { const d = guess(w, H, x, y, hs) - c; g[4 * H] += d; for (let j = 0; j < H; j++) { const o = w[3 * H + j], b = d * o * (1 - hs[j] ** 2); g[3 * H + j] += d * hs[j]; g[j * 3] += b * x; g[j * 3 + 1] += b * y; g[j * 3 + 2] += b; } }
    for (let i = 0; i < w.length; i++) { speed[i] = 0.9 * speed[i] - (v.step * g[i]) / N; w[i] = clamp(w[i] + speed[i], -40, 40); }
  }
  const got = { H, seen, snaps, end: snaps.at(-1).b[1] };
  if (memo.size > 30) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const L = learn(v);
  return { at: (t) => { const x = clamp(t, 0, SPAN) / EVERY, i = Math.min(L.snaps.length - 2, Math.floor(x)), f = x - i, a = L.snaps[i], b = L.snaps[i + 1], w = a.w.map((n, k) => lerp(n, b.w[k], f)), of = (q, k) => lerp(a[q][k], b[q][k], f); return { v, t, L, H: L.H, w, out: { err: of('a', 0), fresh: of('b', 0), right: of('a', 1), new: of('b', 1), dials: 4 * L.H + 1, end: L.end, rounds: t } }; } };
}
export const cover = { v: { task: 2, cells: 6 }, t: 600, frame: { x: 800, y: 450, w: 1560 } };
const cellAt = (m, j) => [540, 450 + (j - (m.H - 1) / 2) * Math.min(150, 720 / m.H)], big = (m) => Math.min(52, 330 / m.H);
export const follow = { net: { mid: (m) => cellAt(m, 0), lines: (m) => { const [x, y] = cellAt(m, 0); return [(190 + x) / 2, (330 + y) / 2]; } } };
const FOR = (k) => (k.dark ? '#f0a03c' : '#e08a1e'), NOT = (k) => (k.dark ? '#5f8df0' : '#3a6cd8');
const small = typeof document === 'undefined' ? null : document.createElement('canvas');
/** A square coloured by fn(x, y) from -1 to 1, reckoned coarsely and drawn smoothly. */
function field(k, x, y, size, n, fn) {
  small.width = small.height = n;
  const sg = small.getContext('2d'), img = sg.createImageData(n, n), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), a = rgb(FOR(k)), b = rgb(NOT(k)), mid = rgb(k.dark ? '#1a1e2e' : '#f7f4ee');
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = clamp(fn(((i + 0.5) / n) * 2 - 1, 1 - ((j + 0.5) / n) * 2), -1, 1), c = q > 0 ? a : b, t = Math.abs(q) * 0.82, o = (j * n + i) * 4; for (let z = 0; z < 3; z++) img.data[o + z] = mid[z] + (c[z] - mid[z]) * t; img.data[o + 3] = 255; }
  sg.putImageData(img, 0, 0);
  k.g.imageSmoothingEnabled = true; k.g.imageSmoothingQuality = 'high';
  k.g.drawImage(small, x, y, size, size);
}
const mark = (k, x, y, r, kind) => (kind ? k.disc(x, y, r).fill(tone(FOR(k), 0.35)).line('#2a1a06', -1.4) : k.way([[x, y - r * 1.15], [x + r * 1.05, y + r * 0.75], [x - r * 1.05, y + r * 0.75]], true).fill(tone(NOT(k), 0.42)).line('#0c1a3a', -1.4));

function net(k, m, s) {
  const { c } = k, { H, w } = m, R = big(m), OUT = [830, 450], IN = [[190, 350], [190, 550]], F = [1000, 150, 540];
  k.room(k.dark ? '#13131f' : '#f5f4f8');
  // Lines: thickness is what they count, dashes are against
  const wire = (a, b, q, i) => { const t = clamp(Math.abs(q) / 5); k.g.beginPath(); k.g.moveTo(...a); k.g.bezierCurveTo(lerp(a[0], b[0], 0.45), a[1], lerp(a[0], b[0], 0.55), b[1], ...b); k.line(alpha(q > 0 ? FOR(k) : NOT(k), 0.3 + 0.65 * t), 1.6 + 11 * t, q > 0 ? null : [14, 12]);
    if (m.t < 600 && m.t > 0 && !s.calm) { const u = 1 - ((s.clock * 0.8 + dice(i)) % 1), x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u * u * (3 - 2 * u)); k.disc(x, y, 4).fill(c.pink); }
    if (s.show.dials) k.text(q.toFixed(1), lerp(a[0], b[0], 0.34), lerp(a[1], b[1], 0.27), { s: 11.5, w: 650 }); };
  for (let j = 0; j < H; j++) { const p = cellAt(m, j); wire([IN[0][0] + 30, IN[0][1]], [p[0] - R, p[1]], w[j * 3], j * 3); wire([IN[1][0] + 30, IN[1][1]], [p[0] - R, p[1]], w[j * 3 + 1], j * 3 + 1); wire([p[0] + R, p[1]], [OUT[0] - 40, OUT[1]], w[3 * H + j], j * 3 + 2); }
  k.way([[OUT[0] + 40, OUT[1]], [F[0] - 8, OUT[1]]]).line(alpha(c.ink, 0.4), 5);
  IN.forEach(([x, y], i) => { k.ball(x, y, 40, mix(c.violet, c.steel, 0.3)); i ? k.arrow(x, y + 17, 0, -34, '#ffffff', { w: 3 }) : k.arrow(x - 17, y, 34, 0, '#ffffff', { w: 3 }); k.text(i ? 'how far up' : 'how far right', x - 10, y + 62, { s: 13.5, w: 650 }); });
  for (let j = 0; j < H; j++) { const [x, y] = cellAt(m, j); k.shadow(x, y + R + 6, R, 8, 0.4); k.rect(x - R, y - R, R * 2, R * 2, 12).fill(c.steel); k.g.save(); k.g.beginPath(); k.g.roundRect(x - R + 3, y - R + 3, R * 2 - 6, R * 2 - 6, 9); k.g.clip(); const sign = Math.sign(w[3 * H + j]) || 1; field(k, x - R, y - R, R * 2, 20, (a, b) => Math.tanh(w[j * 3] * a + w[j * 3 + 1] * b + w[j * 3 + 2]) * sign); k.g.restore(); k.rect(x - R, y - R, R * 2, R * 2, 12).line(alpha(c.ink, 0.55), -1.6); }
  k.ball(OUT[0], OUT[1], 42, mix(c.gold, c.steel, 0.3)); k.text('says', OUT[0], OUT[1], { s: 14, w: 700, halo: false, col: '#1c1408' });
  // The whole field with the examples
  k.rect(F[0] - 8, F[1] - 8, F[2] + 16, F[2] + 16, 18).solid(c.steel, [F[0], F[1], F[2], F[2]], { lift: 12 });
  k.g.save(); k.g.beginPath(); k.g.roundRect(F[0], F[1], F[2], F[2], 12); k.g.clip(); field(k, F[0], F[1], F[2], 56, (x, y) => guess(w, H, x, y) * 2 - 1); k.g.restore();
  const X = (x) => F[0] + ((x + 1) / 2) * F[2], Y = (y) => F[1] + ((1 - y) / 2) * F[2];
  for (const [x, y, kind] of m.L.seen) { const bad = guess(w, H, x, y) > 0.5 !== !!kind; mark(k, X(x), Y(y), 9.5, kind); if (bad) k.disc(X(x), Y(y), 17).line(c.red, -2.2); }
  k.text(`${Math.round(m.out.new)} % right on new ones`, F[0] + F[2] / 2, F[1] + F[2] + 42, { s: 17, w: 700, col: m.out.new > 94 ? c.green : c.ink });
  k.text('ringed in red: still wrong', F[0] + F[2] / 2, F[1] + F[2] + 82, { s: 12.5, col: c.dust });
}
function cell(k, m, s) {
  const { c } = k, w = m.w, i = Math.floor((s.calm ? 0 : s.clock * 0.35) % N), [x, y, kind] = m.L.seen[i], sum = w[0] * x + w[1] * y + w[2], out = Math.tanh(sum), IN = [[220, 260, x, w[0], 'how far right'], [220, 450, y, w[1], 'how far up'], [220, 640, 1, w[2], 'always one']];
  k.room(k.dark ? '#13131f' : '#f5f4f8');
  for (const [a, b, n, q, name] of IN) { k.way([[a + 60, b], [560, 450]]).line(alpha(q > 0 ? FOR(k) : NOT(k), 0.85), 3 + 15 * clamp(Math.abs(q) / 5), q > 0 ? null : [18, 15]); k.ball(a, b, 56, mix(c.violet, c.steel, 0.3)); k.text(n.toFixed(2), a, b, { s: 17, w: 700, halo: false, col: '#ffffff' }); k.text(name, a, b + 80, { s: 13, col: c.dust }); k.text(`× ${q.toFixed(2)}`, lerp(a, 560, 0.52), lerp(b, 450, 0.52) - 28, { s: 15, w: 700, col: q > 0 ? FOR(k) : NOT(k) }); }
  k.ball(640, 450, 92, c.steel); k.text(sum.toFixed(2), 640, 450, { s: 21, w: 700, halo: false, col: '#14161d' });
  k.arrow(745, 450, 110, 0, c.ink, { w: 5 });
  k.box(880, 300, 320, 300, 18, k.dark ? '#1c2032' : '#ffffff', { up: 0, down: 0.03, lift: 8 }); k.way([[896, 450], [1184, 450]]).line(alpha(c.ink, 0.3), -1.2).way([[1040, 316], [1040, 584]]).line(alpha(c.ink, 0.3), -1.2);
  k.way(Array.from({ length: 61 }, (_, q) => { const z = (q / 60) * 8 - 4; return [1040 + z * 35, 450 - Math.tanh(z) * 116]; })).line(c.gold, -3.4);
  const px = 1040 + clamp(sum, -4, 4) * 35, py = 450 - out * 116; k.way([[px, 450], [px, py]]).line(c.coral, -2, [4, 4]); k.disc(px, py, k.u(7)).fill(c.coral);
  k.arrow(1215, 450, 90, 0, c.ink, { w: 5 }); k.ball(1390, 450, 66, out > 0 ? FOR(k) : NOT(k)); k.text(out.toFixed(2), 1390, 450, { s: 19, w: 700, halo: false, col: '#14161d' });
  mark(k, 220, 110, 24, kind); k.text(`example ${i + 1}`, 270, 112, { s: 14, w: 650, align: 'left' });
}
export const places = { net, cell };
