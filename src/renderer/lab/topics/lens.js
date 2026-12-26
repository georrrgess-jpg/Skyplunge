// A candle, a lens and a screen on a bench, with the light that goes through; and a wave of light at the face of the glass.
import { alpha, clamp, mix, tone } from '../paint.js';

const AX = 450, LX = 800, CM = 7.4, TALL = 120, HALF = 210; // the axis, the middle of the lens, units in a centimetre, the candle, half the lens
export function sim(v) {
  // The curve is set for glass of 1.52. With another glass the same curve bends more or less.
  const power = v.power * ((v.n - 1) / 0.52), f = Math.abs(power) < 1e-4 ? Infinity : 100 / power, b = f === Infinity ? -v.far : 1 / (1 / f - 1 / v.far), image = clamp(Number.isFinite(b) ? b : 9999, -9999, 9999), size = Math.abs(image / v.far), real = image > 0 && Number.isFinite(b) ? 1 : 0;
  const blur = Math.min(60, Math.abs((v.screen - image) / image) * (HALF * 2) / CM), a1 = 38, a2 = (Math.asin(Math.sin((a1 * Math.PI) / 180) / v.n) * 180) / Math.PI;
  return { at: () => ({ v, f, image, real, a1, a2, sharp: clamp(1 - blur / 6), out: { f: clamp(f, -9999, 9999), image: clamp(image, -999, 999), size: Math.min(size, 99), blur, real, bend: a1 - a2, speed: 299792 / v.n } }) };
}
export const lives = true;
export const drags = { bench: [{ var: 'far', name: 'Distance of the candle', dir: 'x', at: (m) => [LX - m.v.far * CM, AX + 88], to: (x) => (LX - x) / CM }, { var: 'screen', name: 'Distance of the screen', dir: 'x', at: (m) => [LX + m.v.screen * CM, AX + 250], to: (x) => (x - LX) / CM }] };
export const cover = { v: { screen: 36, far: 45 }, frame: { x: 800, y: 440, w: 1150 } };
const ix = (m) => LX + clamp(m.image, -130, 120) * CM;
export const follow = { bench: { candle: (m) => [LX - m.v.far * CM, AX - 40], focus: (m) => [LX + clamp(m.f === Infinity ? 95 : Math.abs(m.f), 0, 100) * CM, AX], image: (m) => [ix(m), AX + (m.image > 0 ? 1 : -1) * Math.min(300, TALL * m.out.size) * 0.5], screen: (m) => [LX + m.v.screen * CM, AX - 150] } };

/** The candle, upright, its foot on the axis; the tip of the flame is at `tall`. */
function candle(k, x, y, tall, s, { ghost = 1, down = false } = {}) {
  const { c } = k, w = tall * 0.2, flick = s.calm ? 0 : Math.sin(s.clock * 9) * 0.03 + Math.sin(s.clock * 23) * 0.02;
  k.dim(ghost, () => k.at(x, y, 0, () => {
    k.g.scale(tall / 120, ((down ? -1 : 1) * tall) / 120);
    k.bright(() => k.glow(0, -92, 120, c.fire, k.dark ? 0.55 : 0.35));
    k.rod(-13, -64, 26, 64, c.bone, { r: 4 });
    k.soft([[-13, -62], [-13, -46], [-9, -38], [-6, -52], [2, -56], [10, -60], [13, -64], [0, -67]]).fill(tone(c.bone, 0.3));
    k.way([[0, -64], [1, -76]]).line('#3a2c26', 2.6);
    for (const [q, col] of [[1, c.magma], [0.74, c.fire], [0.42, '#fff3c8']]) k.soft([[-11 * q, -78], [-9 * q, -90 - 4 * q], [flick * 90, -80 - 40 * q], [9 * q, -90 - 4 * q], [11 * q, -78], [0, -70]]).fill(alpha(col, 0.94));
  }));
  return w;
}
function glassAt(k, m) {
  const { c, g } = k, b = m.v.power * 7.4, edge = b >= 0 ? 7 : 12 - b * 0.9, mid = edge / 2 + (b >= 0 ? b : 0), rim = b >= 0 ? edge / 2 : edge, pinch = b >= 0 ? mid : 5;
  g.beginPath(); g.moveTo(LX - rim, AX - HALF); g.lineTo(LX + rim, AX - HALF); g.quadraticCurveTo(LX + pinch * 2 - rim, AX, LX + rim, AX + HALF); g.lineTo(LX - rim, AX + HALF); g.quadraticCurveTo(LX - pinch * 2 + rim, AX, LX - rim, AX - HALF); g.closePath();
  const thick = clamp((m.v.n - 1) / 1.4), l = g.createLinearGradient(LX - 70, AX - HALF, LX + 70, AX + HALF);
  l.addColorStop(0, alpha(tone(c.glass, 0.6), 0.36 + 0.4 * thick)); l.addColorStop(0.5, alpha(c.glass, 0.1 + 0.45 * thick)); l.addColorStop(1, alpha(tone(c.glass, -0.3), 0.18 + 0.5 * thick));
  g.fillStyle = l; g.fill();
  k.line(alpha(k.dark ? '#d8f0ff' : '#2f6f94', 0.5 + 0.4 * thick), -1.8);
  k.within(() => k.soft([[LX - rim - 2, AX - HALF + 14], [LX - Math.max(8, pinch * 0.62), AX - 90], [LX - Math.max(10, pinch * 0.78), AX + 20], [LX - Math.max(3, pinch * 0.42), AX - 60]]).fill(alpha('#ffffff', 0.5)));
}
function bench(k, m, s) {
  const { c } = k, cx = LX - m.v.far * CM, sx = LX + m.v.screen * CM, tip = AX - TALL, X = LX + m.image * CM, Y = AX + (m.image * TALL) / m.v.far, floor = AX + 270, v = k.view;
  k.room(k.dark ? '#10131d' : '#f4f1ea', 700, 380, 1200);
  k.rect(v.x0 - 5, floor, v.x1 - v.x0 + 10, 900).fill(k.dark ? '#1d1a22' : '#e0d6c6');
  k.rect(60, floor - 22, 1480, 26, 6).solid(c.wood, [60, floor - 22, 1480, 26], { lift: 10 });
  for (let i = -100; i <= 100; i += 10) k.way([[LX + i * CM, floor - 20], [LX + i * CM, floor - (i % 50 ? 12 : 6)]]).line(alpha(tone(c.wood, -0.6), 0.8), 2);
  for (const i of [-100, -50, 50, 100]) k.text(`${Math.abs(i)} cm`, LX + i * CM * 0.985, floor + 24, { s: 11, col: c.dust });
  k.way([[60, AX], [1540, AX]]).line(alpha(c.ink, 0.3), -1.2, [7, 6]);
  // Screen, seen a little from the side, with what falls on it
  k.rod(sx + 4, AX + 160, 8, floor - AX - 180, c.steel, { lie: false }).box(sx - 24, floor - 30, 66, 12, 4, c.iron);
  k.way([[sx - 5, AX - 215], [sx + 32, AX - 236], [sx + 32, AX + 176], [sx - 5, AX + 196]], true).solid(k.dark ? '#c9ccd6' : '#ffffff', [sx - 5, AX - 236, 37, 430], { up: 0.2, down: 0.12, edge: 0.8 });
  k.within(() => {
    const tall = m.real ? (TALL * m.v.screen) / m.v.far : TALL * 0.9, wide = Math.min(260, (m.out.blur * CM) / 2);
    if (m.v.power <= 0 || !m.real) k.glow(sx + 14, AX, 330, c.fire, 0.24);
    else if (m.sharp > 0.55) candle(k, sx + 14, AX, tall, { ...s, calm: true }, { down: true, ghost: 0.35 + 0.65 * m.sharp });
    else { k.at(sx + 14, 0, 0, () => { k.g.scale(0.3, 1); k.glow(0, AX + tall * 0.8, wide + 50, c.fire, 0.75 * clamp(90 / (wide + 50), 0.25, 1)); }); }
  });
  // The light of the tip
  const passes = (y) => ({ y, end: (x) => (m.image === 9999 ? y + (x - LX) * ((AX - tip) / m.v.far / CM) : y + ((Y - y) * (x - LX)) / (X - LX)) });
  if (s.show.bundle) {
    const far = 1560, a = passes(AX - HALF + 8), b = passes(AX + HALF - 8);
    k.way([[cx, tip], [LX, a.y], [LX, b.y]], true).fill(alpha(c.fire, k.dark ? 0.12 : 0.2));
    if (m.real && X < far) { k.way([[LX, a.y], [X, Y], [LX, b.y]], true).fill(alpha(c.fire, k.dark ? 0.14 : 0.22)); k.way([[X, Y], [far, a.end(far)], [far, b.end(far)]], true).fill(alpha(c.fire, k.dark ? 0.07 : 0.12)); }
    else k.way([[LX, a.y], [far, a.end(far)], [far, b.end(far)], [LX, b.y]], true).fill(alpha(c.fire, k.dark ? 0.09 : 0.14));
  }
  glassAt(k, m);
  k.box(LX - 20, floor - 32, 40, 14, 4, c.iron).rod(LX - 5, AX + HALF, 10, floor - AX - HALF - 26, c.steel, { lie: false });
  if (s.show.rays) {
    const hits = [tip, AX, m.f === Infinity || Math.abs(m.v.far - m.f) < 0.6 ? null : AX + ((AX - tip) * m.f) / (m.v.far - m.f)].filter((y) => y !== null && Math.abs(y - AX) < 400), cols = [c.coral, c.teal, c.violet];
    hits.forEach((y, i) => {
      const p = passes(y), far = m.real ? Math.min(1560, Math.max(X + 90, sx)) : 1560, pts = [[cx, tip], [LX, y], [far, p.end(far)]];
      if (Math.abs(y - AX) > HALF) k.way([[LX, AX + Math.sign(y - AX) * HALF], [LX, y]]).line(alpha(c.ink, 0.35), -1.2, [4, 4]);
      if (!m.real && m.v.power) k.way([[LX, y], [Math.max(-100, X), p.end(Math.max(-100, X))]]).line(alpha(cols[i], 0.75), -1.5, [6, 6]);
      k.way(pts).line(cols[i], -2.4);
      k.run(pts, 7, s.calm ? 0.3 : s.clock * 0.13 + i * 0.05, (x, yy) => k.disc(x, yy, k.u(3)).fill(k.dark ? '#ffffff' : tone(cols[i], -0.3)));
    });
  }
  const fpx = Math.abs(m.f) * CM;
  if (fpx < 900) for (const e of [-1, 1]) { k.disc(LX + e * fpx, AX, k.u(5)).fill(c.gold); if (e < 0) k.text('F', LX - fpx, AX + 26, { s: 14, w: 700, col: c.gold }); }
  k.box(cx - 30, floor - 34, 60, 14, 4, c.iron).rod(cx - 5, AX + 6, 10, floor - AX - 34, c.steel, { lie: false }).rect(cx - 24, AX, 48, 8, 3).fill(c.brass);
  candle(k, cx, AX, TALL, s);
  const tall = Math.min(420, TALL * m.out.size);
  if (Math.abs(X) < 1700 && X > -200) candle(k, X, AX, tall, s, { ghost: m.real ? (m.sharp > 0.55 ? 0 : 0.9) : 0.42, down: m.real === 1 });
  k.text(!m.real && m.v.power > 0 && m.v.n > 1.02 ? 'The picture is only seen through the lens' : m.v.power < 0 ? 'The rays spread: the picture looks smaller' : m.sharp > 0.98 ? 'Sharp' : '', m.sharp > 0.98 && m.real ? sx + 14 : 430, m.sharp > 0.98 && m.real ? AX - 262 : 60, { s: 15, w: 700, col: m.sharp > 0.98 ? c.green : c.gold });
}

/** Wave crests come down on the glass aslant. */
function edge(k, m, s) {
  const { c } = k, v = k.view, a = (m.a1 * Math.PI) / 180, b = (m.a2 * Math.PI) / 180, Y = 450, gap = 74, phase = s.calm ? 0.2 : (s.clock * 0.9) % 1, far = 1500;
  k.ground(k.dark ? '#0f1420' : '#f6f7fa');
  k.rect(v.x0 - 5, Y, v.x1 - v.x0 + 10, 1400).fill(mix(k.dark ? '#0f1420' : '#f6f7fa', c.glass, clamp(0.1 + (m.v.n - 1) * 0.34, 0, 0.7)));
  k.way([[v.x0, Y], [v.x1, Y]]).line(k.dark ? '#d8f0ff' : '#3a7ea6', -2.4);
  // Crests: at right angles to the way of the light, a wavelength apart, in both the same number a second
  const W = 330, n = m.v.n;
  k.g.save();
  k.g.beginPath(); // the beam alone
  const nx = Math.cos(a), dx = Math.sin(a), dy = Math.cos(a), hx = W / nx;
  k.way([[800 - hx / 2 - dx / dy * far, Y - far], [800 + hx / 2 - dx / dy * far, Y - far], [800 + hx / 2, Y], [800 + hx / 2 + Math.tan(b) * far, Y + far], [800 - hx / 2 + Math.tan(b) * far, Y + far], [800 - hx / 2, Y]], true);
  k.g.clip();
  k.rect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0).fill(alpha(c.fire, k.dark ? 0.12 : 0.18));
  for (let i = -26; i < 26; i++) {
    // where this crest meets the face
    const along = (i + phase) * (gap / Math.sin(a)), x = 800 + along;
    const col = k.dark ? '#ffd27a' : '#c27c00';
    k.way([[x, Y], [x + nx * 1600, Y - dx * 1600]]).line(alpha(col, 0.95), 6);
    k.way([[x, Y], [x - Math.cos(b) * 1600, Y + Math.sin(b) * 1600]]).line(alpha(col, 0.95), 6);
  }
  k.g.restore();
  k.way([[800, Y - 330], [800, Y + 330]]).line(alpha(c.ink, 0.5), -1.4, [7, 6]);
  k.arrow(800 - dx * 390, Y - dy * 390, dx * 380, dy * 380, c.coral, { w: 5 });
  k.arrow(800, Y, Math.sin(b) * 370, Math.cos(b) * 370, c.coral, { w: 5 });
  k.way([[800, Y], [800 + dx * 340, Y + dy * 340]]).line(alpha(c.coral, 0.5), -1.6, [5, 6]);
  k.arc(800, Y, 150, -Math.PI / 2 - a, -Math.PI / 2).line(c.gold, -2.2); k.arc(800, Y, 150, Math.PI / 2 - b, Math.PI / 2).line(c.gold, -2.2);
  k.text(`${m.a1}°`, 800 - Math.sin(a / 2) * 190, Y - Math.cos(a / 2) * 190, { s: 15, w: 700, col: c.gold }).text(`${m.a2.toFixed(1)}°`, 800 + Math.sin(b / 2) * 196, Y + Math.cos(b / 2) * 196, { s: 15, w: 700, col: c.gold });
  k.text('air', 90, Y - 26, { s: 14, w: 650, align: 'left' }).text(n < 1.02 ? 'as fast as air' : `glass, ${n.toFixed(2)} times slower`, 90, Y + 28, { s: 14, w: 650, align: 'left' });
}
export const places = { bench, edge };
