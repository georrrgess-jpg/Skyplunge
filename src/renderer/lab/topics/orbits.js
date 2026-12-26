// Newton's cannon: a shot from a high tower, reckoned step by step under the pull of the globe; and what it is like up there.
import { TAU, alpha, clamp, dice, lerp, tone } from '../paint.js';
import { globe, sky } from '../scenery.js';

const BODIES = [{ gm: 398600, r: 6371, name: 'Earth' }, { gm: 42828, r: 3390, name: 'Mars' }, { gm: 4903, r: 1737, name: 'Moon' }];
const memo = new Map(), CX = 800, CY = 432, R = 232; // the globe in the picture
function fly(v) {
  const key = Object.values(v).join(' ');
  if (memo.has(key)) return memo.get(key);
  const B = BODIES[v.world], gm = v.grav ? B.gm : 0, r0 = B.r + v.high, energy = v.speed ** 2 / 2 - gm / r0, momentum = r0 * v.speed, circ = Math.sqrt(B.gm / r0), esc = circ * Math.SQRT2;
  const e = gm ? Math.sqrt(Math.max(0, 1 + (2 * energy * momentum ** 2) / gm ** 2)) : 0, a = energy < 0 ? -gm / (2 * energy) : Infinity, low = gm ? momentum ** 2 / gm / (1 + e) : r0, period = energy < 0 ? TAU * Math.sqrt(a ** 3 / gm) : Infinity;
  const hits = gm > 0 && low < B.r - 0.5 && energy < 0, state = hits ? 0 : energy < 0 && gm ? 1 : 2;
  // Small steps where the pull is strong, larger ones far away
  let x = 0, y = r0, vx = v.speed, vy = 0, t = 0;
  const pts = [[x, y, vx, vy, t]], long = state === 1 ? period : state === 2 ? (r0 * 9) / Math.max(1, v.speed) : Infinity;
  for (let i = 0; i < 20000; i++) {
    const r = Math.hypot(x, y), dt = Math.min(0.0025 * TAU * Math.sqrt(r ** 3 / B.gm), long - t), acc = (px, py) => { const q = Math.hypot(px, py) ** 3; return [(-gm * px) / q, (-gm * py) / q]; };
    let [ax, ay] = acc(x, y);
    vx += (ax * dt) / 2; vy += (ay * dt) / 2; x += vx * dt; y += vy * dt; [ax, ay] = acc(x, y); vx += (ax * dt) / 2; vy += (ay * dt) / 2; t += dt;
    pts.push([x, y, vx, vy, t]);
    if (Math.hypot(x, y) <= B.r || t >= long - 1e-6) break;
  }
  const got = { B, pts, long: t, hits, state, circ, esc, e, period, far: state === 1 ? a * (1 + e) - B.r : state === 2 ? Infinity : v.high, r0 };
  if (memo.size > 60) memo.clear();
  memo.set(key, got);
  return got;
}
export function sim(v) {
  const f = fly(v), { pts, B } = f;
  const at = (t) => {
    const want = clamp(t) * f.long;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; pts[mid][4] <= want ? (lo = mid) : (hi = mid); }
    const a = pts[lo], b = pts[hi], q = b[4] > a[4] ? (want - a[4]) / (b[4] - a[4]) : 0, [x, y, vx, vy] = [0, 1, 2, 3].map((i) => lerp(a[i], b[i], q)), r = Math.hypot(x, y);
    // The view: near enough to see the way, far enough to have it all in the picture
    const size = f.state === 1 ? Math.max(f.far + B.r, f.r0) : f.r0 * 1.06, scale = f.state === 2 ? (R / B.r) * 0.5 : Math.min(R / B.r, 400 / Math.max(size, 1) * 1.02, R * 2.1 / f.r0);
    return { v, f, t, x, y, vx, vy, r, scale, hours: want / 3600, out: { v: Math.hypot(vx, vy), h: Math.max(0, r - B.r), pull: v.grav ? (B.gm / r ** 2) * 1000 : 0, circ: f.circ, esc: f.esc, far: Math.min(f.far, 1e6), period: Math.min(9999, f.period / 3600), state: f.state, e: f.e } };
  };
  return { at };
}
export const when = (t, v) => { const h = (t * fly(v).long) / 3600; return h < 1 ? `${Math.round(h * 60)} min` : h < 100 ? `${h.toFixed(1)} h` : `${Math.round(h / 24)} days`; };
export const cover = { v: { speed: 8.6, high: 600 }, t: 0.13, frame: { x: 800, y: 470, w: 1150 } };
/** From the reckoning into the picture; long orbits are laid on their side, where there is more room. */
const lay = (m) => m.f.state === 1 && m.f.far > m.f.r0 * 1.4;
const put = (m, x, y) => { const s = lay(m) ? Math.min(R / m.f.B.r, 1250 / (m.f.far + m.f.B.r + m.f.r0)) : m.scale, ox = lay(m) ? 160 + m.f.r0 * s : m.f.state === 2 ? 470 : CX, oy = m.f.state === 2 ? 640 : CY; return lay(m) ? [ox - y * s, oy - x * s, s, ox, oy] : [ox + x * s, oy - y * s, s, ox, oy]; };
const turned = (m, x, y) => (lay(m) ? [-y, -x] : [x, -y]);

function body(k, m, x, y, r) {
  const { world } = m.v, turn = 0.1 + m.hours / 24;
  if (world === 0) return globe(k, x, y, r, { turn, sun: -2.3 });
  const col = world === 1 ? '#c8683f' : '#a9abb5';
  k.glow(x, y, r * 1.2, col, 0.3);
  k.disc(x, y, r).fill(col);
  k.within(() => {
    for (let i = 0; i < 26; i++) { const q = dice(i + 60 * world) * TAU, d = r * Math.sqrt(dice(i + 31)) * 0.95, w = r * (0.03 + 0.1 * dice(i + 13) ** 2); k.disc(x + Math.cos(q) * d, y + Math.sin(q) * d, w, w * 0.9).fill(alpha(tone(col, -0.3), 0.5)); k.disc(x + Math.cos(q) * d + w * 0.16, y + Math.sin(q) * d + w * 0.18, w * 0.8, w * 0.72).fill(alpha(tone(col, 0.14), 0.5)); }
    if (world === 1) { k.disc(x, y - r * 0.98, r * 0.4, r * 0.12).fill('#f5ece4'); k.disc(x + r * 0.1, y + r * 0.2, r * 0.5, r * 0.09, 0.1).fill(alpha('#7a3a22', 0.4)); }
    const l = k.g.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.2, x - r * 0.2, y - r * 0.2, r * 1.35); l.addColorStop(0, alpha('#ffffff', 0.2)); l.addColorStop(0.5, alpha('#05071a', 0)); l.addColorStop(1, alpha('#05071a', 0.85));
    k.disc(x, y, r + 1).fill(l);
  });
}
const craft = (k, x, y, a, s = 1) => k.at(x, y, a, () => { k.box(-30, -9, 20, 18, 2, '#3d63b8').box(10, -9, 20, 18, 2, '#3d63b8'); for (const q of [-23, -17, 16, 23]) k.way([[q, -9], [q, 9]]).line('#9db7ee', 1); k.box(-9, -11, 18, 22, 4, '#e9e4d8'); k.disc(0, -11, 6, 3).fill('#c4a45c'); }, s);
export const follow = { world: { sat: (m) => put(m, m.x, m.y).slice(0, 2), tower: (m) => put(m, 0, m.f.r0).slice(0, 2), body: (m) => put(m, 0, 0).slice(0, 2) } };

function world(k, m, s) {
  const { c } = k, night = '#070a18', [sx, sy, sc, ox, oy] = put(m, m.x, m.y), f = m.f, r = f.B.r * sc;
  k.ground(night, '#0e1330');
  for (let i = 0; i < 150; i++) k.disc(-500 + dice(i) * 2600, -300 + dice(i + 300) * 1500, k.u(0.5 + dice(i + 9) ** 3 * 1.4)).fill(alpha(i % 7 ? '#ffffff' : '#ffd9a8', 0.25 + 0.6 * dice(i + 3)));
  // Equal times: wedges from the centre
  if (s.show.areas && f.state === 1) for (let i = 0; i < 12; i++) {
    const a = (i / 12) * f.long, b = ((i + 1) / 12) * f.long, p = f.pts.filter((q) => q[4] >= a - 1 && q[4] <= b + 1).map((q) => put(m, q[0], q[1]));
    if (p.length > 1) k.way([[ox, oy], ...p], true).fill(alpha(i % 2 ? c.gold : c.violet, 0.34)).line(alpha('#ffffff', 0.35), -1);
  }
  // The whole way faint, what has been flown bright
  const all = f.pts.map((q) => put(m, q[0], q[1])), done = Math.max(1, f.pts.findIndex((q) => q[4] > m.t * f.long));
  k.way(all).line(alpha('#ffffff', 0.4), -1.6, [5, 6]);
  k.bright(() => k.way(m.t >= 1 ? all : [...all.slice(0, done), [sx, sy]]).line(alpha(c.gold, 0.95), -2.8));
  if (f.state !== 2 || !m.v.grav) { const want = Math.min(m.f.r0 * sc, 9999); k.disc(ox, oy, want).line(alpha('#7db8ff', 0.35), -1.2); }
  body(k, m, ox, oy, r);
  // The tower
  const [tx, ty] = put(m, 0, f.r0), [bx, by] = put(m, 0, f.B.r);
  k.way([[bx, by], [tx, ty]]).line('#e9e4d8', Math.max(5, k.u(3))).line('#a59d8c', Math.max(1.6, k.u(1)));
  k.disc(tx, ty, k.u(5)).fill('#e9e4d8');
  if (s.show.arrows && !(f.hits && m.t >= 1)) {
    const [ax, ay] = turned(m, m.vx, m.vy), q = 21, [gx, gy] = turned(m, -m.x / m.r, -m.y / m.r), g = clamp(m.out.pull / 9.8, 0, 1.1) * 110;
    k.arrow(sx, sy, ax * q, ay * q, c.gold, { w: 4, name: `${m.out.v.toFixed(1)} km/s` });
    if (g > 4) k.arrow(sx, sy, gx * Math.max(26, g), gy * Math.max(26, g), c.coral, { w: 4, name: 'pull' });
  }
  if (f.hits && m.t >= 0.999) { k.bright(() => { k.glow(sx, sy, 90, c.magma, 0.9); k.glow(sx, sy, 34, '#fff1c0', 1); }); k.text('it hits the ground', sx + 26, sy - 34, { s: 15, w: 700, col: '#ffb48a', align: 'left' }); }
  else craft(k, sx, sy, Math.atan2(-m.vy, m.vx) + (lay(m) ? Math.PI / 2 : 0), 1.15);
  const say = !m.v.grav ? 'Without gravity it flies straight on' : f.state === 2 ? 'It gets away' : f.hits ? 'It falls back to the ground' : f.e < 0.02 ? 'A circle' : 'An orbit: a long-drawn circle, an ellipse';
  k.text(say, 800, 868, { s: 15, w: 700, col: '#ffffff' });
  k.text(`circle at ${f.circ.toFixed(2)} km/s, away for good at ${f.esc.toFixed(2)} km/s`, 800, 906, { s: 12.5, col: '#c8d2ee' });
}
/** Up there: the ground rolls by below, and an astronaut floats beside the station. */
function sat(k, m, s) {
  const { c } = k, bob = s.calm ? 0 : Math.sin(s.clock * 0.7) * 10, high = clamp(m.out.h / 20000), Rb = lerp(1900, 620, Math.sqrt(high)), top = lerp(640, 720, high), kind = m.v.world;
  sky(k, 1400, { day: 0, stars: 0 });
  k.ground('#04060f', '#0a0f24');
  for (let i = 0; i < 120; i++) k.disc(-500 + dice(i) * 2600, -300 + dice(i + 300) * 1100, k.u(0.5 + dice(i + 9) ** 3 * 1.3)).fill(alpha('#ffffff', 0.3 + 0.6 * dice(i + 3)));
  if (kind === 0) k.glow(800, top + Rb, Rb * 1.12, '#6fb4ff', 0.9);
  k.at(800, top + Rb, 0, () => {
    const col = ['#2e74bd', '#c8683f', '#a9abb5'][kind];
    k.disc(0, 0, Rb).fill(col);
    k.within(() => {
      for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU - s.clock * 0.03, d = Rb * (0.72 + 0.25 * dice(i + 8)); if (Math.sin(a) > 0.1) continue; k.disc(Math.cos(a) * d, Math.sin(a) * d, Rb * (0.05 + 0.06 * dice(i)), Rb * 0.03, a + 1.57).fill(kind ? alpha(tone(col, -0.28), 0.6) : i % 2 ? '#5fa35a' : alpha('#c9b27a', 0.8)); if (!kind) k.disc(Math.cos(a + 0.05) * (d + 20), Math.sin(a + 0.05) * (d + 20), Rb * 0.09, Rb * 0.013, a + 1.57).fill(alpha('#ffffff', 0.8)); }
      const l = k.g.createLinearGradient(-900, -Rb, 900, -Rb + 300); l.addColorStop(0, alpha('#ffffff', 0.14)); l.addColorStop(0.5, alpha('#050818', 0)); l.addColorStop(1, alpha('#050818', 0.8)); k.disc(0, 0, Rb).fill(l);
    });
    if (kind === 0) k.disc(0, 0, Rb + 5).line(alpha('#a9d8ff', 0.7), 5);
  });
  k.at(780, 330 + bob * 0.3, -0.06, () => {
    k.rod(-560, -7, 1120, 14, c.steel);
    for (const e of [-1, 1]) for (const r of [0, 1]) { const x = e > 0 ? 300 + r * 150 : -430 - r * 150; k.box(x, -170, 130, 340, 4, '#2f55a8', { up: 0.24, down: 0.26 }); for (let i = 1; i < 4; i++) k.way([[x + i * 32, -170], [x + i * 32, 170]]).line(alpha('#a9c0f0', 0.6), 1.6); for (let i = 1; i < 9; i++) k.way([[x, -170 + i * 38], [x + 130, -170 + i * 38]]).line(alpha('#a9c0f0', 0.45), 1.2); }
    k.rod(-230, -58, 200, 116, '#e6e2d8', { r: 26 }).rod(-20, -66, 230, 132, '#efece4', { r: 28 }).rod(-46, -36, 40, 72, c.brass);
    k.rod(56, 60, 80, 120, '#dcd7cb', { lie: false, r: 16 });
    for (const x of [30, 90, 150]) k.disc(x, -8, 17).solid('#4f7fb8', [x - 17, -25, 34, 34], {}), k.disc(x, -8, 17).line('#b5ac9e', 4);
    for (let i = 0; i < 5; i++) k.rect(-206 + i * 34, -26, 22, 52, 3).line(alpha('#8d8576', 0.7), 1.6);
  });
  k.at(1080, 560 + bob, 0.28 + (s.calm ? 0 : Math.sin(s.clock * 0.35) * 0.18), () => {
    const suit = '#f3f0e8';
    k.way(through4([[-30, -10], [-160, -60], [-250, -140]])).line('#c9c3b4', 5);
    k.box(-36, -48, 72, 88, 20, tone(suit, -0.14));
    for (const [e, up] of [[-1, -30], [1, 14]]) { k.way([[e * 26, -26], [e * 62, up - 20], [e * 88, up - 48]]).line(tone(suit, -0.3), 26).line(suit, 22); k.ball(e * 90, up - 52, 13, '#cfc8b8'); k.way([[e * 14, 34], [e * 26, 82], [e * 22 + 8, 126]]).line(tone(suit, -0.3), 30).line(suit, 26); k.box(e * 22 - 9, 118, 32, 20, 8, '#cfc8b8'); }
    k.rect(-30, -44, 60, 84, 18).solid(suit, [-30, -44, 60, 84], { up: 0.2, down: 0.2 }); k.box(-14, -14, 28, 20, 3, '#b8c2d4'); k.rect(-9, -9, 8, 5).fill(c.red); k.rect(2, -9, 8, 5).fill(c.blue);
    k.ball(0, -76, 36, suit); k.disc(3, -76, 27, 24).solid('#d79a2e', [-24, -100, 54, 48], { up: 0.55, down: 0.5 }); k.disc(-7, -84, 9, 6, -0.5).fill(alpha('#ffffff', 0.7));
  }, 0.95);
}
const through4 = (p) => { const o = []; for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t; o.push([u * u * p[0][0] + 2 * u * t * p[1][0] + t * t * p[2][0], u * u * p[0][1] + 2 * u * t * p[1][1] + t * t * p[2][1]]); } return o; };
export const places = { world, sat };
