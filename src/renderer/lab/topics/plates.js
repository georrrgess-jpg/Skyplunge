// The Earth cut open; a plate that is born at a ridge and dives under a coast; and the place where the two catch.
import { TAU, alpha, along, clamp, dice, lerp, mix, smooth, through, tone } from '../paint.js';
import { hills, tree } from '../scenery.js';

const deepAt = (age) => 2.5 + 3.85 * (1 - Math.exp(-age / 62)) ** 0.62; // km, for sea floor of so many million years
export function sim(v) {
  const moment = 3.3e10 * v.long * 1e3 * Math.min(v.long * 0.6, 130) * 1e3 * v.hold, mag = (Math.log10(moment) - 9.05) / 1.5, every = (v.hold * 100) / v.speed, energy = 10 ** (1.5 * mag + 4.8) / 6.3e13;
  return { at: (t) => { const way = v.speed * 10 * t; return { v, t, way, out: { ocean: way * 2, deep: deepAt(t), slab: Math.min(660, 60 + way * 0.62), mag, every, energy } }; },
    own: { depth: (m) => { const pts = []; for (let i = 0; i <= 60; i++) { const x = (Math.max(300, m.way) * i) / 60; pts.push([x, -deepAt(x / (v.speed * 10))]); } return { lines: [{ name: 'Sea floor', pts, hue: 'blue' }], y: [-7, 0], x: [0, Math.max(300, m.way)], say: 'Colder rock is heavier and sinks' }; } } };
}
export const lives = true;
export const cover = { t: 40, frame: { x: 800, y: 450, w: 1500 } };

function globe(k, m, s) {
  const { c } = k, X = 800, Y = 450, R = 352;
  k.room(k.dark ? '#0a0d18' : '#eef1f6');
  k.glow(X, Y, R * 1.25, '#7db8ff', 0.4);
  k.disc(X, Y, R).fill('#2e74bd');
  // Rings, from the crust inward, true to scale
  const rings = [[6371, '#8a6a52'], [6340, '#a34a2c'], [5700, '#c25a2e'], [4900, '#d8702f'], [3900, '#e8893a'], [3480, '#ffb23e'], [2400, '#ffcb5c'], [1220, '#fff0b4']], u = R / 6371;
  k.disc(X, Y, R).fill('#2e74bd');
  for (const [r, col] of rings) k.disc(X, Y, r * u).fill(k.dark ? tone(col, -0.06) : col);
  k.disc(X, Y, 1220 * u).solid('#ffe9a0', [X - 70, Y - 70, 140, 140], { up: 0.5, down: 0.1 });
  k.bright(() => { k.glow(X, Y, 3480 * u, '#fff0b0', 0.4); k.glow(X, Y, 1500 * u, '#ffffff', 0.35); });
  // Rock that rises and sinks, very slowly
  const turn = s.calm ? 0.2 : s.clock * 0.05;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5, p = through([[a - 0.2, 6100], [a + 0.06, 6000], [a + 0.24, 4900], [a + 0.1, 3700], [a - 0.2, 3650], [a - 0.34, 4800]].map(([w, r]) => [X + Math.cos(w) * r * u, Y + Math.sin(w) * r * u]), true, 8); k.way(p, true).line(alpha('#fff0d0', 0.18), 7); if (s.show.flow) k.run(p, 5, (i % 2 ? 1 : -1) * turn, (x, y) => { const hot = clamp(1 - (Math.hypot(x - X, y - Y) / u - 3600) / 2600); k.disc(x, y, 5).fill(mix('#7a2f1e', '#fff0b0', hot)); }); }
  for (let i = 0; i < 9; i++) { const p = through([[0, 0.5], [0.22, 0.62], [0.44, 0.5], [0.22, 0.4]].map(([w, q]) => [X + Math.cos(w + i * 0.7) * lerp(1300, 3400, q) * u, Y + Math.sin(w + i * 0.7) * lerp(1300, 3400, q) * u]), true, 6); k.run(p, 3, s.clock * 0.18, (x, y) => k.disc(x, y, 3.4).fill(alpha('#ffffff', 0.7))); }
  // The shell of land and sea, with the plates drifting on it
  const drift = m.way / 6371;
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + i * 0.7 + (i % 2 ? drift : -drift) * 0.35, w = 0.16 + 0.18 * dice(i + 2); k.arc(X, Y, R + 3, a - w, a + w).line('#4e8a46', 9); k.arc(X, Y, R + 7, a - w * 0.7, a + w * 0.7).line('#7fb46a', 4); }
  k.disc(X, Y, R + 1).line(alpha('#0a1a30', 0.5), -1.4);
  k.text('6,371 km to the middle', X, Y + 40, { s: 12.5, w: 650, halo: false, col: '#5a3208' });
}

const SEA = 210, RIDGE = 430, TRENCH = 1040;
/** The top of the sea floor: high at the ridge, lower with age, then down under the coast. */
const top = (x) => { const d = Math.abs(x - RIDGE), base = 262 + 128 * (1 - Math.exp(-d / 330)) + (d < 26 ? (26 - d) * 0.5 : 0); return base; };
const SLAB = through([[TRENCH - 60, top(TRENCH - 60)], [TRENCH, top(TRENCH) + 14], [1110, 446], [1190, 560], [1262, 700], [1330, 880], [1390, 1060]], false, 10);
function edge(k, m, s) {
  const { c, g } = k, v = k.view, day = k.dark ? 0.1 : 1, warm = s.show.warm, go = s.calm ? 0 : s.clock * m.v.speed * 3.4, deep = Math.max(960, v.y1 + 10);
  k.ground(mix('#101a36', '#bfe0f4', day), mix('#2a3a60', '#f4ecdc', day));
  // Hot rock below everything
  const l = g.createLinearGradient(0, 330, 0, 900); l.addColorStop(0, '#b4502c'); l.addColorStop(0.5, '#d0642c'); l.addColorStop(1, '#e88a3a'); k.rect(v.x0 - 5, 300, v.x1 - v.x0 + 10, deep).fill(l);
  for (let i = 0; i < 70; i++) { const x = -300 + dice(i) * 2200, y = 460 + dice(i + 60) * 560; k.disc(x, y, 26 + dice(i + 4) * 60, 6 + dice(i + 3) * 9, -0.1).fill(alpha(i % 2 ? '#ffb25a' : '#8e3420', 0.14)); }
  k.bright(() => { for (let i = 0; i < 4; i++) k.glow(RIDGE, 380 + i * 120, 120 + i * 40, c.fire, 0.42); });
  // The sea
  const bed = []; for (let x = 1150; x > v.x0 - 20; x -= 14) bed.push([x, top(x) + 6]);
  k.way([[v.x0 - 5, SEA], [1150, SEA], ...bed], true).fill(k.dark ? '#1a5488' : '#5fb0e0');
  k.way([[v.x0 - 5, SEA], [1120, SEA]]).line(alpha('#ffffff', 0.7), 4);
  for (let i = 0; i < 12; i++) k.way([[-200 + i * 120 + Math.sin(s.clock + i) * 14, SEA + 16 + (i % 3) * 13], [-150 + i * 120 + Math.sin(s.clock + i) * 14, SEA + 16 + (i % 3) * 13]]).line(alpha('#ffffff', 0.25), 3);
  // The sea-going plate: thin at the ridge, thicker with age; stripes run away from the ridge on both sides
  const thick = (x) => 16 + 74 * (1 - Math.exp(-Math.abs(x - RIDGE) / 260)), plate = (from, to) => { const a = [], b = []; for (let x = from; x <= to; x += 14) { a.push([x, top(x)]); b.push([x, top(x) + thick(x)]); } return [a, b]; };
  for (const [from, to] of [[v.x0 - 20, RIDGE - 4], [RIDGE + 4, TRENCH - 40]]) {
    const [a, b] = plate(from, to); if (a.length < 2) continue;
    k.way([...a, ...b.reverse()], true).solid('#6a5a58', [from, 250, to - from, 240], { up: 0.12, down: 0.3 });
    k.within(() => { for (let i = 0; i < 60; i++) { const d = ((i * 46 + go) % 2760), x = from < RIDGE - 10 && to < RIDGE ? RIDGE - d : RIDGE + d; k.rect(x - 11.5, 200, 23, 500).fill(alpha(i % 2 ? '#c9a48c' : '#352c34', 0.34)); } });
    k.way(a).line('#b89f8c', 7);
  }
  // Continent over the trench, then the diving plate in front of the hot rock
  const slab = SLAB.slice(0, Math.max(8, Math.round(SLAB.length * clamp(0.34 + m.out.slab / 800)))), body = [];
  k.way([[TRENCH + 4, 400], [1110, 300], [1150, 236], [1180, 206], [1220, 190], [v.x1 + 40, 200], [v.x1 + 40, 470], [1300, 480], [1180, 500], [1120, 440]], true).solid('#9a8062', [1040, 190, 700, 300], { up: 0.16, down: 0.3 });
  k.within(() => { for (let i = 0; i < 9; i++) k.way(through([[1040, 330 + i * 26], [1200, 236 + i * 32], [1420, 250 + i * 32], [1800, 240 + i * 32]], false, 6)).line(alpha('#5a4434', 0.3), 3); });
  k.way(through([[1126, 262], [1150, 236], [1180, 206], [1260, 194], [1400, 198], [v.x1 + 40, 196]], false, 8)).line(mix(c.leaf2, c.leaf, 0.5), 11);
  slab.forEach(([x, y], i) => { const [x2, y2] = slab[Math.min(slab.length - 1, i + 1)] , [x1, y1] = slab[Math.max(0, i - 1)], a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2; body.push([x + Math.cos(a) * 82, y + Math.sin(a) * 82]); });
  k.way([...slab, ...body.reverse()], true).solid('#5f5254', [1000, 380, 400, 500], { up: 0.12, down: 0.26 });
  k.within(() => { for (let i = 0; i < 30; i++) { const q = ((i / 30 + go / 1400) % 1), [x, y, a] = along(SLAB, q); k.at(x, y, a, () => k.rect(-10, -20, 20, 140).fill(alpha(i % 2 ? '#c9a48c' : '#2a2228', 0.32))); } });
  k.way(slab).line('#b89f8c', 7);
  // Water carried down makes the rock above melt
  const vents = [[1215, 192], [1330, 196]];
  for (const [x, y] of vents) {
    const melt = through([[x + 34, 560], [x - 14, 470], [x + 12, 370], [x, y - 60]], false, 8);
    k.way(melt).line('#7a2616', 19).line(c.magma, 12); k.bright(() => k.run(melt, 7, s.clock * 0.12, (a, b) => k.glow(a, b, 22, c.fire, 0.9)));
    k.soft([[x + 34, 520], [x + 74, 560], [x + 34, 600], [x - 20, 566]]).fill(c.magma);
    k.way([[x - 92, y + 6], [x - 20, y - 84], [x + 20, y - 84], [x + 92, y + 6]], true).solid('#7c6a62', [x - 92, y - 84, 184, 92], { up: 0.2, down: 0.4 }); k.way([[x - 40, y - 60], [x - 20, y - 84], [x + 20, y - 84], [x + 40, y - 60], [x + 18, y - 68], [x, y - 56], [x - 18, y - 68]], true).fill('#eef2f6'); k.disc(x, y - 84, 20, 5).fill(c.magma);
    for (let i = 0; i < 9; i++) { const q = (s.clock * 0.07 + i / 9 + x) % 1; k.disc(x + q * 90 + Math.sin(i * 2) * 9, y - 92 - q * 130, 13 + q * 32).fill(alpha(k.dark ? '#98a0b4' : '#8f929c', 0.4 * Math.sin(q * Math.PI))); }
  }
  for (let i = 0; i < 9; i++) tree(k, 1420 + i * 44, 205 + dice(i) * 8, 32 + dice(i + 2) * 12, i);
  k.bright(() => { k.glow(RIDGE, 270, 84, c.magma, 0.9); k.way([[RIDGE, 268], [RIDGE - 9, 380], [RIDGE + 9, 380]], true).fill(c.fire); });
  if (warm) { const h = g.createLinearGradient(0, 260, 0, 900); h.addColorStop(0, alpha('#2f7fe0', 0.5)); h.addColorStop(0.3, alpha('#e8c040', 0.35)); h.addColorStop(1, alpha('#ff3a1a', 0.5)); k.way([[v.x1 + 20, 210], ...bed, [v.x0 - 5, deep], [v.x1 + 20, deep]], true).fill(h); k.way([...slab, ...body], true).fill(alpha('#2f7fe0', 0.55)); for (const [y, t] of [[330, '300 °C'], [470, '1,000 °C'], [700, '1,400 °C'], [860, '1,500 °C']]) k.text(t, 90, y, { s: 12.5, w: 650, col: '#ffffff', align: 'left' }); }
  if (s.show.flow) { k.arrow(330, 440, -150, 6, k.dark ? '#ffffff' : c.ink, { w: 5 }); k.arrow(540, 440, 150, 14, k.dark ? '#ffffff' : c.ink, { w: 5, name: `${m.v.speed} cm a year` }); k.arrow(1262, 726, 44, 104, '#ffffff', { w: 5 }); k.arrow(RIDGE, 640, 0, -130, c.fire, { w: 5 }); k.arrow(1560, 330, -110, 0, k.dark ? '#ffffff' : c.ink, { w: 4 }); }
}

/** The place where they catch: bent more and more, then it gives way. Years pass here by themselves. */
const quake = (m) => { const q = ((m.clock || 0) * 0.16 * clamp(40 / Math.sqrt(m.out.every + 20), 0.5, 4) * 0.4) % 1; return { q, bend: q < 0.93 ? q / 0.93 : 1 - smooth(0.93, 0.955, q), shake: q > 0.93 ? (1 - q) / 0.07 : 0 }; };
function fault(k, m, s) {
  const { c } = k, v = k.view, { bend, shake, q } = quake(m), D = 30 + 30 * clamp(m.v.hold / 14), pull = bend * D, jolt = s.calm ? 0 : shake * Math.sin(s.clock * 70) * (3 + clamp((m.out.mag - 6) / 3) * 9), day = k.dark ? 0.1 : 1, line = (x) => 330 + (x - 420) * 0.36;
  k.ground(mix('#101a36', '#bfe0f4', day), mix('#2a3a60', '#f4ecdc', day));
  k.at(jolt, jolt * 0.5, 0, () => {
    // The upper block is bent where it is stuck
    const up = (x) => (x < 420 ? 330 : lerp(330, 232, smooth(420, 1150, x)) - Math.exp(-(((x - 950) / 210) ** 2)) * pull * 0.9 + Math.exp(-(((x - 520) / 140) ** 2)) * pull * 0.8);
    const sea = 232, wave = shake * 40; 
    hills(k, 236, 120, 3, mix('#33425e', '#a9c3a4', day));
    k.way([[v.x0 - 20, sea], ...Array.from({ length: 30 }, (_, i) => { const x = lerp(v.x0 - 20, 1090, i / 29); return [x, sea - wave * Math.exp(-(((x - 560 + (1 - shake) * 900) / 120) ** 2)) + Math.sin(x / 40 + s.clock * 2) * 2]; }), [1090, 470], [v.x0 - 20, 470]], true).fill(k.dark ? '#1a5488' : '#5fb0e0');
    k.way([[v.x0 - 20, line(v.x0 - 20)], [v.x1 + 30, line(v.x1 + 30)], [v.x1 + 30, v.y1 + 30], [v.x0 - 20, v.y1 + 30]], true).solid('#6a5a58', [0, 300, 1600, 600], { up: 0.08, down: 0.24 });
    k.within(() => { for (let i = -6; i < 30; i++) { const x = i * 92 + ((m.clock || 0) * 9 % 92); k.way([[x, line(x)], [x - 190, line(x) + 520]]).line(alpha(i % 2 ? '#c9a48c' : '#2a2228', 0.3), 22); } });
    const top0 = [], low = []; for (let x = 330; x <= v.x1 + 30; x += 14) { const hold = Math.exp(-(((x - 800) / 260) ** 2)); top0.push([x + pull * hold * 0.7, Math.min(up(x), line(x) - 2)]); low.push([x + pull * hold, line(x)]); }
    k.way([...top0, ...low.reverse()], true).solid('#a4886a', [330, 200, 1300, 600], { up: 0.14, down: 0.3 });
    k.within(() => { for (let j = 1; j < 12; j++) k.way(Array.from({ length: 60 }, (_, i) => { const x = 330 + i * 24, hold = Math.exp(-(((x - 800) / 260) ** 2)); return [x + pull * hold * (0.7 + j * 0.03), up(x) + j * 34 + hold * pull * 0.3]; })).line(alpha('#5a4434', 0.34), 4); });
    const land = top0.filter(([x]) => x > 1075); if (land.length > 1) k.way(land).line(mix(c.leaf2, c.leaf, 0.5), 12);
    for (let i = 0; i < 6; i++) { const x = 1210 + i * 66; if (i % 3 !== 2) tree(k, x, up(x) + 2, 54, i); else { k.box(x - 26, up(x) - 40, 52, 42, 3, '#e8dcc6').way([[x - 34, up(x) - 38], [x, up(x) - 68], [x + 34, up(x) - 38]], true).solid(c.coral, [x - 34, up(x) - 68, 68, 30], {}); k.rect(x - 8, up(x) - 24, 16, 26).fill('#6a4a34'); } }
    // The stuck face
    const hot = bend; for (let i = 0; i < 26; i++) { const x = 620 + i * 15; k.way([[x, line(x) - 9], [x + 9, line(x) + 8]]).line(mix(c.bone, c.red, hot), 5); }
    if (!shake) k.bright(() => k.glow(800, line(800), 210 * hot + 20, c.magma, 0.5 * hot)); else for (let i = 0; i < 5; i++) { const r = ((1 - shake) * 900 + i * 90) % 1000; k.arc(800, line(800), r + 30, 0, TAU).line(alpha(c.red, 0.7 * (1 - r / 1000)), 6); }
  });
  k.arrow(250, 560, 170, 61, '#ffffff', { w: 6, name: `${m.v.speed} cm a year` });
  const years = Math.round(q * m.out.every);
  k.text(shake ? `Strength ${m.out.mag.toFixed(1)}` : `${years} ${years === 1 ? 'year' : 'years'} without a quake`, 800, 60, { s: shake ? 22 : 16, w: 700, col: shake ? c.red : c.ink });
}
export const follow = { fault: { lock: (m) => [800 + quake(m).bend * 30, 470] } };
export const places = { globe, edge, fault };
