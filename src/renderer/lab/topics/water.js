// The water cycle: a coast with mountains, the skin of the sea, the inside of a cloud, and the ground.
import { TAU, alpha, along, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';
import { cloud, flake, h2o, hills, sky, tree } from '../scenery.js';

// --- the air on its way over the mountains, as weather services reckon it ---
const most = (T) => 6.112 * Math.exp((17.62 * T) / (243.12 + T)); // hPa of vapour, when it is full (Magnus)
const mixed = (e, p) => (622 * e) / Math.max(1, p - e); // g of water for a kg of air
const press = (z) => 1013.25 * (1 - 2.25577e-5 * z) ** 5.25588;
function rises(warm, damp, high) {
  const e = (most(warm) * damp) / 100, l = Math.log(e / 6.112), dew = (243.12 * l) / (17.62 - l), base = Math.max(0, 125 * (warm - dew)), w0 = mixed(e, 1013.25);
  // Dry air cools by 9.8 degrees for a kilometre, air in which water settles by less
  const at = (top) => { let T = warm, z = 0, snow = warm <= 0 ? 0 : null; const n = 60, d = Math.max(top, 1) / n; for (let i = 0; i < n; i++) { const w = mixed(most(T), press(z)) / 1000, K = T + 273.15, wet = z >= base, rate = wet ? (9.81 * (1 + (2.501e6 * w) / (287 * K))) / (1005 + (2.501e6 ** 2 * w * 0.622) / (287 * K * K)) : 0.0098; T -= rate * d; z += d; if (snow === null && T <= 0) snow = z; } return { T, snow }; };
  const peak = high > 0 ? at(high).T : warm, left = high > base ? Math.min(w0, mixed(most(peak), press(high))) : w0, behind = peak + 0.0098 * high, back = (left * 1013.25) / (622 + left);
  return { e, base, w0, peak, rain: Math.max(0, w0 - left), snow: at(9000).snow ?? 9000, behind, dry: Math.min(100, (100 * back) / most(behind)) };
}
export function sim(v) {
  const a = rises(v.warm, v.damp, v.high), gas = 216.7 / (v.warm + 273.15);
  const out = { rise: 0.26 * (1 + 0.54 * v.wind) * (most(v.warm) - a.e), holds: gas * a.e, full: gas * most(v.warm), base: a.base, rain: a.rain, snow: a.snow, behind: a.behind, dry: a.dry, run: 62 - 0.44 * v.wood };
  return { at: (t) => ({ v, t, air: a, out }) };
}
export const lives = true;
export const when = (t) => (t < 9 ? `Day ${Math.floor(t) + 1}, in the air` : t < 10.5 ? 'Falls as rain' : t < 24 ? `Day ${Math.floor(t) + 1}, on its way back` : 'In the sea again');

const SEA = 640, SHORE = 560, PEAK = 1040, Z = 0.145; // units for a metre of height
const shape = (x) => (x < PEAK ? smooth(600, PEAK + 60, x) ** 1.25 / smooth(600, PEAK + 60, PEAK) ** 1.25 : 1 - smooth(PEAK - 30, 1330, x) ** 0.92 / 1);
const top = (x, high) => { const q = Math.max(0, shape(x)); return SEA - 12 * smooth(SHORE - 10, SHORE + 70, x) - high * Z * q - high * Z * 0.055 * (Math.sin(x / 19) + Math.sin(x / 8.3) * 0.5) * q * (1 - q * 0.6); };
const peakAt = (m) => [PEAK, top(PEAK, m.v.high)];
const baseY = (m) => clamp(SEA - m.out.base * Z, 150, SEA - 14);
const under = (m) => clamp(lerp(Math.min(baseY(m), SEA - 90), peakAt(m)[1], 0.46), 200, SEA - 120); // where the floor of the clouds stands in the picture: a good way up, or one would see no rain
export const cover = { v: { high: 2800 }, t: 4, frame: { x: 830, y: 450, w: 1360 } };
export const drags = { land: [{ var: 'high', dir: 'y', name: 'Height of the mountains', at: (m) => { const p = peakAt(m); return [p[0], p[1] - 6]; }, to: (x, y) => (SEA - y) / Z }] };
export const follow = { land: { cloud: (m) => [760, under(m) - 44], fall: (m) => [690, (under(m) + top(690, m.v.high)) / 2 + 4], river: (m) => [705, top(705, m.v.high) + 8] } };

const riverOf = (m) => { const y = (x, d = 0) => top(x, m.v.high) + d, from = SEA - m.out.snow * Z; return through([[985, y(985, 26)], [930, y(930, 34)], [890, y(890, 30)], [820, y(820, 26)], [760, y(760, 20)], [700, y(700, 14)], [640, y(640, 10)], [590, SEA], [SHORE - 30, SEA + 4]].filter(([, q]) => q > from + 16 || from < 0 || q > SEA - 40), false, 8); };
function drop(k, x, y, r, col = k.c.water) { k.g.beginPath(); k.g.moveTo(x, y - r * 1.7); k.g.bezierCurveTo(x + r * 0.5, y - r * 0.7, x + r, y - r * 0.3, x + r, y + r * 0.12); k.g.arc(x, y + r * 0.12, r, 0, Math.PI); k.g.bezierCurveTo(x - r, y - r * 0.3, x - r * 0.5, y - r * 0.7, x, y - r * 1.7); return k.solid(col, [x - r, y - r * 1.7, 2 * r, 2.8 * r], { up: 0.5, down: 0.2, edge: 0.5 }); }

function land(k, m, s) {
  const { c, g } = k, v = k.view, day = k.dark ? 0.06 : 1, H = m.v.high, heavy = clamp(m.out.rain / 7), Y = under(m), wet = m.out.rain > 0.15, snowY = SEA - m.out.snow * Z, cold = m.out.snow < H * 1.02 && H > 150, blow = clamp(m.v.wind / 12);
  sky(k, SEA, { day, sun: [250, 130, 44], stars: 50 });
  hills(k, SEA + 10, 130, 1.4, mix('#1c2848', '#c4dbe6', day)); hills(k, SEA + 14, 74, 4.2, mix('#1a2c3e', '#b2d2c4', day));
  // The air, over the mountains and down again
  const air = Array.from({ length: 4 }, (_, i) => through([[v.x0 - 60, 560 - i * 60], [300, 556 - i * 60], [600, Math.min(560, top(600, H) - 60) - i * 50], [860, top(860, H) - 80 - i * 42], [PEAK, top(PEAK, H) - 64 - i * 34], [1220, top(1220, H) - 74 - i * 44], [1420, 566 - i * 58], [v.x1 + 80, 572 - i * 58]], false, 12));
  if (s.show.wind && blow > 0) for (const [i, p] of air.entries()) k.run(p, 7, (s.clock * (0.02 + 0.05 * blow)) + i * 0.09, (x, y, d, q) => { const f = Math.sin(q * Math.PI) * (0.35 + 0.5 * blow); k.at(x, y, d, () => { k.way([[-34 - 40 * blow, 0], [0, 0]]).line(alpha(q > 0.62 ? (k.dark ? '#ffcf9a' : '#e08a3a') : k.dark ? '#dbe8ff' : '#5e86b4', f), 3.2); k.way([[-9, -6], [0, 0], [-9, 6]]).line(alpha(q > 0.62 ? (k.dark ? '#ffcf9a' : '#e08a3a') : k.dark ? '#dbe8ff' : '#5e86b4', f), 3.2); }); });
  // The mountains: light from the left, shade on the right, snow above the line
  const line = []; for (let x = SHORE - 24; x <= Math.max(1620, v.x1 + 30); x += 7) line.push([x, top(x, H)]);
  const body = () => k.way([...line, [line.at(-1)[0], v.y1 + 40], [SHORE - 24, v.y1 + 40]], true);
  const dry = clamp((45 - m.out.dry) / 30), green = mix(c.leaf, c.leaf2, 0.35), pale = mix(c.leaf, k.dark ? '#8a7a4a' : '#d8c07a', 0.2 + 0.75 * dry), l = g.createLinearGradient(700, 0, 1380, 0);
  l.addColorStop(0, green); l.addColorStop(0.42, tone(green, -0.08)); l.addColorStop(0.56, tone(pale, -0.12)); l.addColorStop(0.85, pale); l.addColorStop(1, tone(pale, 0.05)); body().fill(l);
  body().within(() => {
    const p = peakAt(m), rock = g.createLinearGradient(0, SEA - 3300 * Z, 0, SEA - 900 * Z); rock.addColorStop(0, alpha(c.stone, 0.95)); rock.addColorStop(0.55, alpha(c.stone, 0.72)); rock.addColorStop(1, alpha(c.stone, 0)); g.fillStyle = rock; g.fillRect(560, 60, 840, SEA - 60);
    k.way([[p[0], p[1] - 20], [p[0] + 26, lerp(p[1], SEA, 0.2)], [p[0] - 8, lerp(p[1], SEA, 0.42)], [p[0] + 46, lerp(p[1], SEA, 0.68)], [p[0] + 20, SEA + 20], [1420, SEA + 20], [1420, p[1] - 20]], true).fill(alpha(c.shade, k.dark ? 0.36 : 0.17));
    for (const [x, w, f] of [[930, 60, 0.32], [845, 54, 0.5], [1150, 60, 0.34], [1230, 50, 0.6]]) { const y = top(x, H); k.way([[x, y - 4], [x + w * 0.3, lerp(y, SEA, f)], [x - w * 0.1, lerp(y, SEA, f + 0.2)], [x + w * 0.5, SEA + 10], [x + w * 1.7, SEA + 10], [x + w, lerp(y, SEA, 0.5)]], true).fill(alpha(c.shade, k.dark ? 0.2 : 0.09)); }
    if (cold) { const edge = Array.from({ length: 80 }, (_, i) => [700 + i * 9, snowY + 14 * Math.sin(i * 1.7) + 9 * Math.sin(i * 0.61) + (i % 2 ? 15 : -4)]); k.way([[690, 40], ...edge, [1430, 40]], true).fill(k.dark ? '#dfe8f6' : '#fbfdff'); k.way([[p[0], p[1] - 20], [p[0] + 26, lerp(p[1], SEA, 0.2)], [p[0] - 8, lerp(p[1], SEA, 0.42)], [p[0] + 46, SEA], [1420, SEA], [1420, p[1] - 20]], true).within(() => { k.way([[690, 40], ...edge, [1430, 40]], true).fill(alpha('#6f8fc2', 0.34)); }); }
  });
  k.way(line).line(alpha(tone(c.leaf2, -0.3), 0.4), -1.2);
  // The cut in front: soil, water in the ground, rock
  const cut = SEA + 16, floor = Math.max(960, v.y1 + 20), bed = through([[SHORE + 6, cut - 6], [500, 716], [380, 790], [180, 838], [-100, 858], [Math.min(-240, v.x0 - 60), 862]], false, 10), tableY = 742 - 26 * heavy, right = Math.max(1620, v.x1 + 30);
  k.way([[SHORE, cut], ...bed.slice(1), [bed.at(-1)[0], floor], [right, floor], [right, cut]], true).solid(c.soil, [500, cut, 1100, 260], { up: 0.12, down: 0.32, edge: 0 });
  k.within(() => {
    const flow = through([[right, tableY + 8], [1300, tableY + 6], [1000, tableY - 8], [760, tableY + 2], [600, cut + 60], [500, 748], [400, 800], [280, 842]], false, 8);
    k.way([...flow, [640, 868], [900, 868], [right, 862]], true).fill(alpha(k.dark ? '#2f7fc0' : '#4aa3e0', 0.5));
    for (let i = 0; i < 260; i++) { const x = -260 + dice(i) * 2200, y = cut + 14 + dice(i + 300) * 280, r = 5 + dice(i + 90) * 11; k.disc(x, y, r, r * 0.7, dice(i + 7)).fill(alpha(y > 860 ? c.rock : tone(c.soil, i % 2 ? 0.2 : -0.25), 0.55)); }
    k.way([[bed.at(-1)[0], 876], [600, 882], [1000, 872], [right, 880], [right, floor], [bed.at(-1)[0], floor]], true).solid(c.rock, [0, 870, 1600, 90], { up: 0.05, down: 0.3, edge: 0 });
    k.run(through([[1560, tableY + 46], [1200, tableY + 50], [860, tableY + 40], [600, 742], [452, 778]], false, 8), 11, -0 + s.clock * 0.012, (x, y, d, q) => k.dim(Math.sin(q * Math.PI), () => { k.at(x, y, d, () => k.way([[-22, 0], [0, 0]]).line(alpha('#e6f5ff', 0.85), 3).way([[-8, -5], [0, 0], [-8, 5]]).line(alpha('#e6f5ff', 0.85), 3)); }));
  });
  k.way([[SHORE + 4, cut], [right, cut]]).line(mix(c.leaf2, pale, 0.3), 9);
  // The sea
  const wave = (x) => SEA + Math.sin(x / 44 + s.clock * 1.3) * (1.5 + 3 * blow), w0 = Math.min(v.x0 - 20, -40), water = []; for (let x = w0; x <= SHORE - 8; x += 12) water.push([x, wave(x)]);
  k.way([...water, ...bed.map(([x, y]) => [x, y + 1])], true).solid(c.water, [0, SEA, 560, 220], { up: 0.2, down: 0.42, edge: 0 });
  k.way(water).line(alpha('#ffffff', 0.75), 3.4);
  k.within(() => { k.way([...water, ...bed], true); k.within(() => { for (let i = 0; i < 5; i++) k.way([[60 + i * 86, SEA], [100 + i * 86, SEA], [60 + i * 60, 850], [0 + i * 60, 850]], true).fill(alpha('#ffffff', k.dark ? 0.03 : 0.08)); }); });
  k.at(86, wave(86) + 3, Math.sin(s.clock * 1.2) * 0.03, () => { k.way([[-34, -8], [34, -8], [23, 9], [-24, 9]], true).solid('#b2553a', [-34, -8, 68, 17], {}); k.rod(-2, -76, 4, 68, c.wood, { lie: false, edge: 0 }); k.way([[5, -76], [36, -14], [5, -14]], true).solid('#f6f1e4', [5, -76, 32, 62], { down: 0.16 }); k.way([[-5, -66], [-25, -14], [-5, -14]], true).solid('#e9e0cc', [-25, -66, 20, 52], { down: 0.16 }); });
  // Vapour: nobody sees it, so it is only hinted at
  const up = clamp(m.out.rise / 9);
  for (let i = 0; i < 26; i++) { if (i / 26 > 0.12 + up) break; const q = (s.clock * 0.07 + dice(i)) % 1, x = 170 + dice(i + 40) * 350 + q * q * 130, y = SEA - 10 - q * Math.max(60, SEA - Y - 60); k.dim(Math.sin(q * Math.PI) * 0.8, () => k.disc(x + Math.sin(q * 9 + i) * 7, y, 5.4).fill(alpha(k.dark ? '#9fd4ff' : '#3b8fd0', 0.55)).line(alpha('#ffffff', 0.7), -1)); }
  for (let i = 0; i < 3; i++) if (up > 0.03) { const x = 300 + i * 82, q = Math.sin(s.clock * 1.4 + i) * 6; k.dim(0.3 + 0.6 * up, () => k.arrow(x, SEA - 26 + q, 14, -54 - 30 * up, k.dark ? '#9fd4ff' : '#2f86c8', { w: 4.5 })); }
  // Trees, and what they give back
  const n = Math.round((m.v.wood / 100) * 26);
  for (let i = 0; i < n; i++) { const right0 = i % 4 === 3, x = right0 ? 1350 + dice(i * 3) * 230 : 604 + dice(i * 7 + 1) * 300, y = top(x, H) + 8 + dice(i) * 16; if (SEA - y > 1500 * Z || (right0 && dry > 0.5 && i % 8 !== 3)) continue; tree(k, x, y, 30 + dice(i + 5) * 14, i); if (!right0 && i % 4 === 0) { const q = (s.clock * 0.13 + dice(i)) % 1; k.dim(Math.sin(q * Math.PI) * 0.8, () => k.disc(x + Math.sin(q * 8) * 5, y - 44 - q * 60, 4.4).fill(alpha(k.dark ? '#9fd4ff' : '#3b8fd0', 0.7))); } }
  if (dry > 0.25) for (const [x, q] of [[1380, 1], [1500, 0.8]]) { const y = top(x, H) + 10; k.dim((dry - 0.25) * 2, () => { k.rod(x - 5 * q, y - 46 * q, 10 * q, 48 * q, '#5f8f4e', { lie: false, r: 5 }); for (const e of [-1, 1]) k.tube([[x, y - (20 + 6 * e) * q], [x + e * 14 * q, y - (20 + 6 * e) * q], [x + e * 14 * q, y - (36 + 6 * e) * q]], 7 * q, '#5f8f4e'); }); }
  // The river, wider and wider
  const r = riverOf(m), wide = 0.35 + 0.65 * heavy;
  if (wet) { for (let i = 0; i < r.length - 1; i += 4) k.way(r.slice(i, i + 5)).line(tone(c.water, -0.25), (3 + 9 * (i / r.length)) * wide + 2); for (let i = 0; i < r.length - 1; i += 4) k.way(r.slice(i, i + 5)).line(tone(c.water, 0.12), (3 + 9 * (i / r.length)) * wide); k.run(r, 7, s.clock * 0.05, (x, y, d) => k.at(x, y, d, () => k.way([[-7, 0], [7, 0]]).line(alpha('#ffffff', 0.75), 2))); }
  // Rain and snow, then the clouds over it
  if (wet) for (let i = 0; i < 90; i++) { if (i / 90 > 0.14 + heavy) break; const x = 590 + dice(i) * 380, y1 = top(x, H), q = (s.clock * 0.85 + dice(i + 50)) % 1, y = lerp(Y - 8, y1, q), white = SEA - y > m.out.snow * Z; if (y1 - Y < 10) continue; if (white) k.disc(x - 24 * q + Math.sin(q * 12 + i) * 3, y, 3.4).fill('#ffffff'); else k.way([[x - 24 * q, y], [x - 24 * q - 4, y + 15]]).line(alpha(k.dark ? '#8cc6f4' : '#3f8fd2', 0.8), 2.4); }
  const drift = s.calm ? 0 : Math.sin(s.clock * 0.2) * 8;
  if (m.out.base < 60) k.dim(0.85, () => { for (let i = 0; i < 5; i++) cloud(k, 60 + i * 130 + drift * (i % 2 ? 1 : -1), SEA + 4, 250, 0.1, i + 3); });
  if (wet) { cloud(k, 640 + drift, Y + 2, 230, heavy * 0.7, 2); cloud(k, 930 - drift, Y - 12, 250, 0.15 + heavy * 0.75, 5); cloud(k, 784 + drift * 0.5, Y + 8, 350, 0.2 + heavy * 0.8, 9); }
  else if (m.out.base < 2600) { cloud(k, 700 + drift * 2, Math.max(180, baseY(m)), 150, 0, 2); cloud(k, 930 - drift, Math.max(160, baseY(m) - 30), 110, 0, 7); }
  // One drop, all the way round
  const low = r.filter(([q]) => q <= 770), sky0 = through([[330, SEA], [350, SEA - 60], [400, Y + 60], [500, Y - 6], [620, Y - 34], [790, Y - 40]], false, 8), t = m.t, [x, y] = !wet || t < 9 ? along(sky0, (wet ? t / 9 : Math.min(1, t / 9))) : t < 10.5 ? [lerp(790, 766, (t - 9) / 1.5), lerp(Y - 40, top(766, H) + 22, (t - 9) / 1.5)] : t < 24 ? along(low, (t - 10.5) / 13.5) : [lerp(SHORE - 30, 330, t - 24), SEA + 4];
  k.bright(() => k.glow(x, y, 46, '#ffd76a', 0.8)); k.disc(x, y, 17).fill(alpha('#ffffff', 0.92)); drop(k, x, y + 2, 8.5, c.blue);
  if (s.show.temps) { const say = (a, b, w, col) => k.text(w, a, b, { s: 15, w: 700, col }), d = (T) => `${Math.round(T)} °C`; say(470, SEA - 34, d(m.v.warm), c.coral); if (H > 200) say(PEAK + 66, top(PEAK, H) - 26, d(m.air.peak), c.blue); say(1500, SEA - 96, d(m.out.behind), c.coral); }
  if (!wet) k.text(H < m.out.base ? 'The air does not rise high enough: no rain' : 'Hardly any rain', 880, 330, { s: 15, w: 650 });
}

/** Molecules at the edge between water and air. */
function skin(k, m, s) {
  const { c, g } = k, v = k.view, hot = 0.5 + 0.5 * clamp((m.v.warm + 5) / 40), go = s.calm ? 0 : s.clock, blow = m.v.wind * 6, y0 = (x) => 470 + Math.sin(x / 130 + go * 0.6) * 9;
  k.ground(k.dark ? '#142036' : '#eaf4fb', k.dark ? '#18304c' : '#d5e9f7');
  k.bright(() => k.glow(1350, -40, 620, '#ffd98a', k.dark ? 0.25 : 0.6));
  const edge = []; for (let x = v.x0 - 20; x <= v.x1 + 20; x += 20) edge.push([x, y0(x) - 26]);
  k.way([...edge, [v.x1 + 20, v.y1 + 20], [v.x0 - 20, v.y1 + 20]], true); const l = g.createLinearGradient(0, 440, 0, 900); l.addColorStop(0, k.dark ? '#24608f' : '#9bd0ef'); l.addColorStop(1, k.dark ? '#123a62' : '#5ea9d9'); g.fillStyle = l; g.fill();
  const step = 78;
  for (let j = 0; j < 8; j++) for (let i = Math.floor(v.x0 / step) - 1; i * step < v.x1 + step; i++) {
    const n = i * 13 + j * 71, x = (i + (j % 2) / 2 + (dice(n + 5) - 0.5) * 0.42) * step + Math.sin(go * (1.6 + dice(n)) * hot + n) * 13 * hot, y = y0(x) + 14 + j * 66 + (dice(n + 6) - 0.5) * 30 + Math.cos(go * (1.9 + dice(n + 1)) * hot + n) * 10 * hot; if (y > v.y1 + 40) continue;
    h2o(k, x, y, 21, dice(n + 4) * TAU + Math.sin(go * 1.4 * hot + n) * 0.8);
  }
  const fly = Math.round(3 + 25 * clamp(m.out.holds / 32));
  for (let i = 0; i < fly; i++) { const w = v.x1 - v.x0 + 200, x = v.x0 - 100 + ((dice(i) * w + go * (40 + blow + dice(i + 3) * 60)) % w), y = 40 + dice(i + 9) * 350 + Math.sin(go * 1.1 + i) * 26; h2o(k, x, y, 19, i + go * (1 + dice(i))); }
  // The one that leaves, and the one that falls back when the air is full
  const q = s.calm ? 0.55 : (go * 0.28) % 1, [x, y] = along([[900, 500], [940, 400], [1010, 260], [1150, 70]], q);
  k.dim(1 - smooth(0.85, 1, q), () => { k.bright(() => k.glow(x, y, 90, c.gold, 0.7)); h2o(k, x, y, 23, q * 9); }); k.dim(0.8, () => k.arrow(1040, 440, 92, -190, c.gold, { w: 5 }));
  if (m.v.damp > 40) { const p = s.calm ? 0.45 : (go * 0.24 * (m.v.damp / 100) + 0.4) % 1, [a, b] = along([[260, 60], [330, 240], [380, 400], [420, 500]], p); k.dim((1 - smooth(0.85, 1, p)) * smooth(0, 0.15, p), () => { k.glow(a, b, 80, c.blue, 0.5); h2o(k, a, b, 23, -p * 7); }); k.dim(m.v.damp / 100, () => k.arrow(220, 190, 76, 210, c.blue, { w: 5 })); }
  k.text('air', v.x0 > 0 ? v.x0 + 60 : 60, 80, { s: 14, w: 650, col: c.dust }).text('water', v.x0 > 0 ? v.x0 + 60 : 60, 560, { s: 14, w: 650, col: '#ffffff' });
}

function drops(k, m, s) {
  const { c } = k, v = k.view, go = s.calm ? 0 : s.clock, icy = m.air.peak < -4, thick = clamp(m.out.rain / 7);
  k.ground(k.dark ? '#26324c' : '#eef3f9', k.dark ? '#3a4867' : '#cfdceb');
  for (let i = 0; i < 12; i++) k.glow(-100 + dice(i) * 1800, dice(i + 4) * 900, 260, k.dark ? '#7488b0' : '#ffffff', 0.35);
  const bead = (x, y, r, seed) => { k.disc(x, y, r).fill(alpha(k.dark ? '#5fb2ea' : '#6fbdec', 0.66)); k.disc(x, y, r).line(alpha(k.dark ? '#d6efff' : '#2f7fb8', 0.7), 2.4); k.disc(x - r * 0.34, y - r * 0.38, r * 0.26, r * 0.17, -0.6).fill(alpha('#ffffff', 0.85)); k.arc(x, y, r * 0.78, 0.3, 1.3).line(alpha('#ffffff', 0.35), r * 0.08); if (r > 14) { const a = Math.max(4, r * 0.17); k.at(x + r * 0.08, y + r * 0.1, seed, () => k.box(-a, -a, 2 * a, 2 * a, a * 0.3, seed % 2 < 1 ? '#eee6d6' : '#8a7460')); } };
  const n = Math.round(26 + 40 * thick), big = 118 + 14 * Math.sin(go * 0.8), X = 1010, Y = 480;
  for (let i = 0; i < n; i++) {
    const h = v.y1 - v.y0 + 160, x = v.x0 + dice(i) * (v.x1 - v.x0) + Math.sin(go * 0.6 + i) * 9, y = v.y0 - 80 + ((dice(i + 50) * h + (s.calm ? 0 : (300 - 0) * 0) - go * 46 + h * 90) % h), r = 9 + dice(i + 7) * 20, d = Math.hypot(x - X, y - Y);
    if (d < big + r + 4) { if (d < big * 0.7) continue; k.dim(clamp((d - big * 0.7) / 40), () => bead(x, y, r, i)); continue; }
    icy && i % 3 === 0 ? flake(k, x, y, r * 1.7, go * 0.3 + i, k.dark ? '#f0f7ff' : '#4d86b8') : bead(x, y, r, i);
  }
  bead(540, 420, 66 + 6 * Math.sin(go * 0.9), 0.4);
  k.arrow(540, 262, 0, 62, c.dust, { w: 4 }); k.arrow(400, 470, 60, -22, c.dust, { w: 4 });
  for (let i = 0; i < 5; i++) { const x = X - 70 + i * 35; k.way([[x, Y - big - 40 - dice(i) * 60], [x, Y - big - 14]]).line(alpha(k.dark ? '#ffffff' : '#3b6f9a', 0.4), 4); }
  // Falling, it is no tear: the air presses it flat below
  const p = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * TAU, w = big * 1.06, h = Math.sin(a) > 0 ? big * 0.72 : big * 0.96; return [X + Math.cos(a) * w, Y + Math.sin(a) * h]; });
  k.way(p, true).solid(k.dark ? '#4aa3e0' : '#5cb2ea', [X - big, Y - big, big * 2, big * 2], { up: 0.42, down: 0.3, edge: 0.5, lift: 8 }); k.disc(X - big * 0.4, Y - big * 0.42, big * 0.26, big * 0.14, -0.5).fill(alpha('#ffffff', 0.75)); k.arc(X, Y - big * 0.1, big * 0.78, 0.4, 1.5).line(alpha('#ffffff', 0.3), 8);
  k.arrow(X, Y + big * 0.8, 0, 120, k.dark ? '#ffffff' : c.ink, { w: 5 });
  k.text(m.out.rain < 0.15 ? 'Too little water: these drops only float' : icy ? `${Math.round(m.air.peak)} °C at the top: ice and drops side by side` : 'A million of the small ones make one of these', 800, 70, { s: 15, w: 650 });
}

function soil(k, m, s) {
  const { c } = k, v = k.view, go = s.calm ? 0 : s.clock, wet = clamp(m.out.rain / 6), L = 640 - 110 * wet;
  k.ground(tone(c.soil, -0.36), tone(c.soil, -0.5));
  k.rect(v.x0 - 5, L, v.x1 - v.x0 + 10, v.y1 - L + 20).fill(k.dark ? '#1f5f97' : '#4c9fd8');
  k.way([[v.x0 - 5, L], [v.x1 + 5, L]]).line(alpha('#dff2ff', 0.8), 3);
  const stones = [];
  for (let j = 0; j < 9; j++) for (let i = -3; i < 18; i++) { const n = i * 17 + j * 53, r = 44 + dice(n) * 22; stones.push([(i + (j % 2) / 2) * 118 + (dice(n + 1) - 0.5) * 26, 130 + j * 104 + (dice(n + 2) - 0.5) * 20, r, n]); }
  for (const [x, y, r, n] of stones) {
    if (x < v.x0 - 80 || x > v.x1 + 80 || y > v.y1 + 80) continue;
    const pts = Array.from({ length: 8 }, (_, q) => { const a = (q / 8) * TAU + dice(n) * 2; return [x + Math.cos(a) * r * (0.88 + 0.24 * dice(n * 3 + q)), y + Math.sin(a) * r * (0.82 + 0.2 * dice(n * 5 + q))]; }), col = mix(mix(c.stone, c.wood, dice(n + 8)), c.soil, 0.25);
    if (y < L && wet > 0.02) k.soft(pts).line(alpha(k.dark ? '#5fb2ea' : '#7cc6f2', 0.25 + 0.5 * wet), 11); // a skin of water on each grain
    k.soft(pts).solid(col, [x - r, y - r, 2 * r, 2 * r], { up: 0.3, down: 0.36, edge: 0.5 });
  }
  // Water that seeps down, and below the line creeps to the side
  for (let i = 0; i < 16; i++) { if (i / 16 > wet + 0.05) break; const x0 = 90 + dice(i + 2) * 1460, q = (go * 0.06 + dice(i)) % 1, y = lerp(70, L, q); k.dim(Math.sin(q * Math.PI), () => drop(k, x0 + Math.sin(y / 52 + i) * 34, y, 13, k.dark ? '#69bdf2' : '#4fa9e4')); }
  for (let i = 0; i < 9; i++) { const q = (go * 0.03 + i / 9) % 1, x = lerp(v.x1 + 40, v.x0 - 40, q), y = L + 60 + (i % 3) * 96 + Math.sin(x / 70) * 16; k.arrow(x, y, -70, 0, '#e6f5ff', { w: 4 }); }
  // Grass and a root that drinks
  k.rect(v.x0 - 5, 40, v.x1 - v.x0 + 10, 26).fill(tone(c.soil, -0.2)); k.rect(v.x0 - 5, v.y0 - 10, v.x1 - v.x0 + 10, 52 - v.y0).fill(k.dark ? '#1a2a44' : '#d9ecf8');
  for (let x = Math.floor(v.x0 / 13) * 13; x < v.x1 + 13; x += 13) k.way([[x, 48], [x + Math.sin(go + x) * 3 + (dice(x) - 0.5) * 16, 48 - 18 - dice(x + 3) * 26]]).line(mix(c.leaf, c.leaf2, dice(x + 1)), 4.4);
  const roots = [[[460, 44], [450, 130], [420, 260], [340, 380], [300, 500]], [[430, 230], [520, 320], [560, 440], [548, 560]], [[446, 150], [330, 230], [230, 300], [150, 330]], [[520, 320], [640, 372], [720, 380]]], drinks = m.v.wood / 100;
  roots.forEach((p, i) => { const w = through(p, false, 10); for (let j = 2; j < w.length - 1; j += 2) { const [x, y] = w[j], a = Math.atan2(w[j + 1][1] - y, w[j + 1][0] - x), e = j % 4 ? 1 : -1; k.way([[x, y], [x + Math.cos(a + e * 1.35) * 32, y + Math.sin(a + e * 1.35) * 32]]).line(alpha(c.bone, 0.75), 2.4); } k.tube(w, i ? 17 : 26, tone(c.bone, -0.1)); if (drinks > 0.02) k.run([...w].reverse(), 4, go * 0.12 * drinks + i * 0.2, (x, y) => k.disc(x, y, i ? 4.6 : 6).fill(k.dark ? '#69bdf2' : '#2f8fd4')); });
}
export const places = { land, skin, drops, soil };
