'use strict';
// Ready model: a car. Its sheet metal is one surface that runs around it, so that doors, fenders, lamps and grille
// are pieces of the same curve and meet at real gaps. Written in the lines of ../parse.js, see ../models.js.
const { f, many, mix, join } = require('./kit');

// x to the driver's left, y up from the road, z to the front. One unit is about 80 centimeters.
const FRONT = 1.78, BACK = -1.72, HUB = 0.44, ARCH = 0.515, SILL = 0.2, DOWN = 0.8; // the axles, the middle of a wheel, its arch, the lower edge, and how far the road lies under the middle
const NOSE = 2.3, TAIL = -2.24; // where the corners begin
const BONNET = '#a81420', TRIM = '#14161a', DARK = '#0c0e12';

/** A smooth line through a table of [x, y] */
function along(table, x) {
  const n = table.length, k = Math.max(0, Math.min(n - 2, table.findIndex((q, i) => i === n - 1 || x < table[i + 1][0]))), [x0, y0] = table[k], [x1, y1] = table[k + 1];
  const slope = (i) => (i <= 0 || i >= n - 1 ? 0 : (table[i + 1][1] - table[i - 1][1]) / (table[i + 1][0] - table[i - 1][0]));
  const u = Math.min(1, Math.max(0, (x - x0) / (x1 - x0))), d = x1 - x0, ends = (i, a, b) => (i === 0 || i === n - 1 ? (b - a) / d : slope(i));
  return y0 * (2 * u ** 3 - 3 * u * u + 1) + ends(k, y0, y1) * d * (u ** 3 - 2 * u * u + u) + y1 * (3 * u * u - 2 * u ** 3) + ends(k + 1, y0, y1) * d * (u ** 3 - u * u);
}
const near = (z, at, wide) => Math.exp(-(((z - at) / wide) ** 2));
const shoulder = (z) => along([[-3, 1.2], [-2.24, 1.245], [-1.3, 1.225], [0, 1.165], [0.95, 1.115], [1.78, 1.05], [2.3, 0.97], [2.75, 0.86], [3, 0.8]], z);
const wide = (z) => along([[-3, 1.08], [-2.24, 1.115], [-1.2, 1.15], [0.2, 1.15], [1.3, 1.145], [2.3, 1.1], [3, 1.06]], z) + 0.035 * near(z, BACK, 0.6) + 0.025 * near(z, FRONT, 0.6);
// How far out the side stands, from the lower edge (0) to the shoulder (1): tucked in below, a waist, a line, and rounded over at the top
const SIDE = [[0, 0.905], [0.05, 0.945], [0.16, 0.965], [0.34, 0.968], [0.52, 0.985], [0.64, 1], [0.7, 0.997], [0.8, 0.985], [0.89, 0.962], [0.95, 0.93], [0.985, 0.895], [1, 0.86]];
const LINES = [0, 0.05, 0.11, 0.18, 0.27, 0.36, 0.45, 0.54, 0.6, 0.64, 0.68, 0.74, 0.81, 0.87, 0.92, 0.955, 0.98, 1];
const front = (h) => along([[0, 2.86], [0.1, 2.93], [0.3, 2.945], [0.5, 2.93], [0.62, 2.945], [0.8, 2.9], [0.93, 2.8], [1, 2.7]], h), rear = (h) => -along([[0, 2.72], [0.2, 2.84], [0.42, 2.88], [0.62, 2.85], [0.8, 2.85], [0.93, 2.87], [1, 2.8]], h);
const bow = (s, n = 2.7) => Math.max(0, 1 - Math.abs(s) ** n) ** (1 / n);

/** A place on the side of the car: along it, and up from the lower edge */
const flank = (z, h, out = 0) => [f(wide(z) * along(SIDE, h) + out), f(mix(SILL, shoulder(z), h) - DOWN), f(z)];
/** A place on its nose (or tail), s from one corner (-1) to the other (1) */
function end(tail, s, h, out = 0) {
  const from = tail ? TAIL : NOSE, z = mix(from, tail ? rear(h) : front(h), bow(s)), y = mix(SILL + (tail ? 0.08 : 0.02) * bow(s), shoulder(z), h);
  return [f((wide(from) * along(SIDE, h) + out * 0.7) * s), f(y - DOWN), f(z + (tail ? -1 : 1) * out * bow(s))];
}
/** Steps that lie closer together towards the corners */
const across = (n, from = -1, to = 1) => many(n, (i, u) => Math.sin(mix(Math.asin(from), Math.asin(to), u)));
/** A piece of the nose or tail that lies on it: a lamp, a grille */
const patch = (tail, [s0, s1], [h0, h1], out, n = 17, m = 6) => across(n, tail ? s1 : s0, tail ? s0 : s1).map((s) => many(m, (j, t) => end(tail, s, mix(h1, h0, t), out)));
/** A piece of the side between two places along the car, with the arch of a wheel left out of it */
function side(z0, z1, h0 = 0, h1 = 1, out = 0) {
  const at = [z0, z1];
  for (const hub of [FRONT, BACK]) for (let i = 0; i <= 24; i++) { const a = hub - Math.cos((i / 24) * Math.PI) * ARCH; if (a > Math.min(z0, z1) + 0.001 && a < Math.max(z0, z1) - 0.001) at.push(a); if (i % 24 === 0) for (const e of [-0.003, 0.003]) if (a + e > Math.min(z0, z1) && a + e < Math.max(z0, z1)) at.push(a + e); }
  for (let z = Math.min(z0, z1); z < Math.max(z0, z1); z += 0.09) if (![FRONT, BACK].some((hub) => Math.abs(z - hub) < ARCH + 0.02)) at.push(z);
  return [...new Set(at)].sort((a, b) => a - b).filter((z, i, all) => !i || z - all[i - 1] > 0.0015).map((z) => {
    const hub = [FRONT, BACK].find((q) => Math.abs(z - q) < ARCH), low = hub === undefined ? h0 : Math.max(h0, (HUB + Math.sqrt(ARCH ** 2 - (z - hub) ** 2) - SILL) / (shoulder(z) - SILL));
    return LINES.filter((h) => h >= h0 && h <= h1).map((h) => flank(z, mix(low, h1, (h - h0) / (h1 - h0)), out)).reverse();
  });
}
/** The hood and the lid of the trunk: from a line across the car to the edge of the nose or tail */
function lid(tail, z0, curve, inset) {
  const from = tail ? TAIL : NOSE, edge = tail ? rear(1) : front(1);
  return many(27, (i, u) => across(33).map((s) => {
    const start = z0 + (tail ? -1 : 1) * curve * (1 - s * s), far = mix(from, edge, bow(s)) - (tail ? -1 : 1) * 0.012, z = mix(start, far, u), w = wide(tail ? Math.max(z, from) : Math.min(z, from)) * SIDE.at(-1)[1] - inset;
    const crown = (tail ? 0.075 : 0.1) * (1 - s * s) * (1 - u ** 5), ridge = tail ? 0 : 0.022 * Math.min(1, Math.max(0, (0.62 - Math.abs(s)) / 0.12)) * (1 - u ** 3);
    return [f(w * s), f(shoulder(z) + crown + ridge - DOWN), f(z)];
  }));
}

// The cabin: its side leans in from the shoulder to the roof
const FOOT = [0.98, -2.0], HEAD = [0.13, -1.12]; // from the windshield to the rear window, below and above
const roofline = (z) => 1.655 - 0.075 * ((z + 0.4) / 0.72) ** 2;
/** A place on the side of the cabin: p from the windshield (0) to the rear window (1), v from the shoulder to the roof */
function pane(p, v, out = 0) {
  const zb = mix(...FOOT, p), zt = mix(...HEAD, p), z = mix(zb, zt, v), low = wide(zb) * SIDE.at(-1)[1] - 0.015, high = 0.735 - 0.05 * ((p - 0.45) * 2) ** 2;
  return [f(mix(low, high, v) + 0.05 * Math.sin(Math.PI * v) + out), f(mix(shoulder(zb) - 0.01, roofline(zt), v) - DOWN + (out > 0 ? out * 0.4 : 0)), f(z)];
}
const window_ = (p0, p1, v0 = 0.03, v1 = 0.965, out = 0) => many(13, (i, u) => many(9, (j, t) => pane(mix(p0, p1, u), mix(v1, v0, t), out)));
/** The windshield (or rear window), and what lies on it. s across, v upwards */
function screen(tail, s, v, out = 0) {
  const p = tail ? 1 : 0, low = pane(p, 0), high = pane(p, 1), k = tail ? -1 : 1, c = 1 - s * s;
  return [f(mix(low[0], high[0], v) * s + 0.03 * Math.sin(Math.PI * v) * s), f(mix(low[1] + (tail ? 0.05 : 0.07) * c, high[1] + 0.085 * c, v) + 0.035 * Math.sin(Math.PI * v) + out), f(mix(low[2] + k * (tail ? 0.16 : 0.3) * c, high[2] + k * 0.1 * c, v) + k * out)];
}
const glassAt = (tail, s0, s1, v0, v1, out = 0) => many(17, (i, u) => many(11, (j, t) => screen(tail, mix(s0, s1, u) * (tail ? -1 : 1), mix(v1, v0, t), out)));
const roof = many(25, (i, u) => across(25).map((s) => { const a = screen(false, s, 1), b = screen(true, s, 1), z = mix(a[2], b[2], u); return [f(pane(u, 1)[0] * s), f(roofline(z) + 0.085 * (1 - s * s) + 0.008 - DOWN), z]; }).reverse());

// A seat from the side: what one sits on, what one leans against, and two bolsters that hold on to him
const cushion = 'slab -0.3 -0.03, 0.02 -0.08, 0.26 -0.05, 0.3 0.05, 0.22 0.11, -0.05 0.06, -0.3 0.07 turned 0 -90 0 smooth', rest = '-0.3 0, -0.17 0.03, -0.24 0.3, -0.29 0.62, -0.36 0.69, -0.43 0.64, -0.41 0.3';
const seat = (w, heads) => { const j = join(...[-1, 1].map((s) => `slab -0.32 0, -0.09 0.03, -0.16 0.28, -0.29 0.52, -0.43 0.5, -0.41 0.25 at 0 0 ${f(s * (w / 2 - 0.05))} thick 0.1 smooth bevel 0.03`), `slab ${rest} thick ${w} smooth bevel 0.03`, ...heads.flatMap((x) => [`slab -0.33 0.74, -0.32 0.86, -0.36 0.93, -0.42 0.9, -0.42 0.76 at 0 0 ${x} thick 0.26 smooth bevel 0.03`, `tube 0.012 0.16 at -0.37 0.7 ${f(x + 0.06)}`, `tube 0.012 0.16 at -0.37 0.7 ${f(x - 0.06)}`])); return { bevel: 0.04, ...j }; };

const skin = (name, color, note, grid, more = {}) => [`${name}: box 0.1 0.1 0.1 ${color}${more.pair ? ' mirror x' : ''}${note ? ` - ${note}` : ''}`, { grid, skinned: { thick: more.thick ?? 0.03 }, ...Object.fromEntries(Object.entries(more).filter(([k]) => !['pair', 'thick'].includes(k))) }];
const PAINT = `${BONNET} shiny`, OUT = { top: [0, 1.35, 0], hood: [0, 1.6, 0.5], trunk: [0, 1.05, -0.75], nose: [0, 0.1, 1.5], tail: [0, 0.1, -1.5], door: [1.35, 0.25, 0], front: [1.1, 0.25, 0.55], back: [1.1, 0.25, -0.55], wheel: [0.75, -0.25, 0], under: [0, -0.75, 0], engine: [0, 0.62, 0.05] };
const WHEELS = [[1, FRONT], [-1, FRONT], [1, BACK], [-1, BACK]], at = (x, y, z) => `${f(x)} ${f(y - DOWN)} ${f(z)}`;
const wheel = ([x, z], i) => {
  const out = { burst: [x * OUT.wheel[0], OUT.wheel[1], 0], whole: true };
  return [
    [`${i ? `(Tire ${i})` : 'Tires'}: turned 0.315 -0.13, 0.4 -0.15, 0.432 -0.125, 0.44 -0.09, 0.44 -0.052, 0.43 -0.048, 0.43 -0.04, 0.44 -0.036, 0.44 0.036, 0.43 0.04, 0.43 0.048, 0.44 0.052, 0.44 0.09, 0.432 0.125, 0.4 0.15, 0.315 0.13 at ${at(x * 0.955, HUB, z)} turned 0 0 ${-90 * x} #16171a matt${i ? '' : ' - Each touches the road with a patch no larger than a hand'}`, out],
    [`(Rim ${i}): turned 0.3 -0.13, 0.325 -0.135, 0.325 0.135, 0.312 0.145, 0.3 0.138, 0.285 0.06, 0.28 -0.12 at ${at(x * 0.955, HUB, z)} turned 0 0 ${-90 * x} #c9ced6 metal`, out],
    [`(Spokes ${i}): slab -0.05 0, 0.05 0, 0.032 0.12, 0.05 0.292, 0.022 0.292, 0 0.16, -0.022 0.292, -0.05 0.292, -0.032 0.12 at ${at(x * 1.04, HUB, z)} turned 0 90 0 thick 0.045 #d5dae1 metal x5 around z spins z ${1.8 * x}s`, { ...out, flatfan: true, bevel: 0.012, whole: true }],
    [`(Hub ${i}): turned 0 0, 0 0.05, 0.05 0.05, 0.062 0.035, 0.066 0 at ${at(x * 1.045, HUB, z)} turned 0 0 ${-90 * x} ${TRIM} shiny`, out],
    [`${i ? `(Disc ${i})` : 'Brakes'}: turned 0.09 -0.016, 0.225 -0.016, 0.225 0.016, 0.09 0.016, 0.09 -0.016 at ${at(x * 0.95, HUB, z)} turned 0 0 90 #8d949e metal${i ? '' : ' - Clamps squeeze a disc of steel. Hard braking makes it glow'}`, { ...out, burst: [x * 0.3, OUT.wheel[1], 0] }],
    [`(Caliper ${i}): box 0.1 0.12 0.2 at ${at(x * 0.95, HUB + 0.03, z - 0.17)} #d9a514 shiny`, { ...out, bevel: 0.025, burst: [x * 0.3, OUT.wheel[1], 0] }],
  ];
};

const car = {
  say: ['car', 'sports car', 'automobile', 'sedan'],
  make: () => ({ title: 'A car', tilt: 0.2, turn: 0.72, spin: 28, cut: 'x', about: 'Take it apart to see what drives it, or cut it open and look inside.', rows: [
    skin('Body', PAINT, 'It crumples on purpose, to soften a crash', side(0.86, NOSE), { pair: true, burst: OUT.front }), skin('(Quarter)', PAINT, '', side(TAIL, -1.2), { pair: true, burst: OUT.back }),
    skin('(Nose)', PAINT, '', patch(false, [-1, 1], [0, 1], 0, 49, 21), { burst: OUT.nose }), skin('(Tail)', PAINT, '', patch(true, [-1, 1], [0, 1], 0, 49, 21), { burst: OUT.tail }),
    skin('Doors', PAINT, 'A beam of hard steel runs through each of them', side(-0.335, 0.845), { pair: true, burst: OUT.door }), skin('(Rear doors)', PAINT, '', side(-1.187, -0.35), { pair: true, burst: OUT.door }),
    skin('Hood', PAINT, 'It gives way when somebody is hit by it', lid(false, 0.98, 0.3, 0.012), { burst: OUT.hood }), skin('(Trunk lid)', PAINT, '', lid(true, FOOT[1], 0.16, 0.012), { burst: OUT.trunk }),
    skin('(Roof)', PAINT, '', roof, { burst: OUT.top }), skin('(Front pillars)', PAINT, '', window_(-0.004, 0.05, 0, 1), { pair: true, burst: OUT.top }), skin('(Rear pillars)', PAINT, '', window_(0.875, 1.004, 0, 1), { pair: true, burst: OUT.top }),
    skin('Windshield', '#24313d glass', 'Two panes with a film between them. It cracks, and stays in one piece', glassAt(false, -0.97, 0.97, 0.02, 0.985), { soft: 0.5, thick: 0.02, whole: true, burst: OUT.top }), skin('(Rear window)', '#1b252f glass', '', glassAt(true, -0.96, 0.96, 0.03, 0.98), { soft: 0.6, thick: 0.02, whole: true, burst: OUT.top }),
    skin('(Side windows)', '#1b252f glass', '', window_(0.055, 0.435), { pair: true, soft: 0.55, thick: 0.02, burst: OUT.top }), skin('(Rear side windows)', '#1b252f glass', '', window_(0.47, 0.87), { pair: true, soft: 0.6, thick: 0.02, burst: OUT.top }), skin('(Middle pillars)', `${DARK} shiny`, '', window_(0.432, 0.473, 0, 1, 0.004), { pair: true, burst: OUT.top }),
    [`(Trim): path 0.012 ${many(15, (i, u) => pane(mix(0.03, 0.9, u), 0.012, 0.012).join(' ')).join(', ')} mirror x silver metal`, { burst: OUT.top }],
    // What sits on the nose and the tail
    skin('Grille', `${DARK} matt`, 'Air comes in here, and cools the radiator behind it', patch(false, [-0.62, 0.62], [0.14, 0.45], 0.006), { burst: OUT.nose }), ...many(5, (i) => skin(`(Slat ${i})`, '#3a3f47 metal', '', patch(false, [-0.61, 0.61], [0.185 + i * 0.055, 0.197 + i * 0.055], 0.016, 17, 2), { thick: 0.014, burst: OUT.nose })),
    skin('(Side intake)', `${DARK} matt`, '', patch(false, [0.7, 0.9], [0.14, 0.42], 0.006, 9), { pair: true, burst: OUT.nose }), skin('(Lip)', `${TRIM} matt`, '', patch(false, [-0.995, 0.995], [-0.03, 0.07], 0.012, 41, 4), { burst: OUT.nose }), skin('(Diffuser)', `${TRIM} matt`, '', patch(true, [-0.86, 0.86], [-0.02, 0.21], 0.008, 33, 5), { burst: OUT.tail }), skin('(Skirt)', `${TRIM} matt`, '', side(BACK + ARCH + 0.01, FRONT - ARCH - 0.01, 0, 0.05, 0.008), { pair: true, burst: OUT.under }),
    skin('(Lamp housing)', `${DARK} shiny`, '', patch(false, [0.6, 0.985], [0.7, 0.9], 0.004, 15), { pair: true, burst: OUT.nose }), skin('Headlights', '#f4f8ff glow', 'Let you see, and be seen', patch(false, [0.63, 0.975], [0.845, 0.875], 0.012, 15, 3), { pair: true, thick: 0.02, burst: OUT.nose }), skin('(Beams)', '#e6efff glow', '', patch(false, [0.66, 0.78], [0.745, 0.815], 0.012, 7, 4), { pair: true, thick: 0.02, burst: OUT.nose }), skin('(Beams 2)', '#e6efff glow', '', patch(false, [0.81, 0.91], [0.745, 0.815], 0.012, 7, 4), { pair: true, thick: 0.02, burst: OUT.nose }),
    skin('(Lamp band)', `${DARK} shiny`, '', patch(true, [-0.985, 0.985], [0.66, 0.82], 0.005, 41), { burst: OUT.tail }), skin('Tail lights', '#ff2222 glow', 'Brighter when it brakes, so that the one behind brakes too', patch(true, [-0.975, 0.975], [0.755, 0.79], 0.014, 41, 3), { thick: 0.02, burst: OUT.tail }), skin('(Stop light)', '#d01818 glow', '', patch(true, [0.72, 0.965], [0.69, 0.735], 0.014, 9, 3), { pair: true, thick: 0.02, burst: OUT.tail }),
    [`(Badge): disc 0.055 0.02 at ${at(0, 0.81, 2.93)} turned 90 0 0 silver metal`, { burst: OUT.nose }], [`(Plate): box 0.5 0.13 0.02 at ${at(0, 0.62, -2.885)} #eef0f2 shiny`, { bevel: 0.01, burst: OUT.tail }], [`(Tailpipes): pipe 0.055 0.2 0.044 at ${at(0.62, 0.3, -2.76)} turned 90 0 0 silver metal mirror x`, { burst: OUT.tail }],
    [`(Handles): box 0.03 0.035 0.24 at ${at(1.14, 0.965, -0.18)} silver metal mirror x`, { bevel: 0.012, burst: OUT.door }], [`(Rear handles): box 0.03 0.035 0.24 at ${at(1.15, 0.985, -0.98)} silver metal mirror x`, { bevel: 0.012, burst: OUT.door }],
    [`(Mirrors): ball 0.13 0.085 0.085 at ${at(1.17, 1.245, 0.72)} ${PAINT} mirror x`, { ...join(`limb -0.17 -0.09 0.03 0.022, -0.05 -0.04 0 0.028 ${PAINT}`), burst: OUT.door }], [`(Mirror glass): disc 0.075 0.01 at ${at(1.175, 1.245, 0.638)} turned 90 0 0 silver metal mirror x`, { squash: [1.35, 1, 0.8], burst: OUT.door }],
    [`(Wipers): path 0.011 ${screen(false, 0.62, 0.05, 0.02).join(' ')}, ${screen(false, 0.2, 0.09, 0.022).join(' ')}, ${screen(false, -0.05, 0.13, 0.022).join(' ')} ${DARK}`, { ...join(`path 0.011 ${screen(false, -0.08, 0.05, 0.02).join(' ')}, ${screen(false, -0.45, 0.09, 0.022).join(' ')}, ${screen(false, -0.7, 0.13, 0.022).join(' ')}`), burst: OUT.top }], [`(Fin): slab 0 0, 0.17 0, 0.03 0.075 at ${at(0, 1.7, -0.98)} turned 0 -90 0 thick 0.03 ${PAINT}`, { burst: OUT.top }],
    // Inside
    [`(Floor): box 1.9 0.05 2.25 at ${at(0, 0.235, 0.03)} #1c1f24 matt`, { whole: true, stays: true }], [`(Firewall): box 1.85 0.62 0.05 at ${at(0, 0.6, 1.14)} #1c1f24 matt`, { whole: true }], [`(Parcel shelf): box 1.7 0.05 0.62 at ${at(0, 1.13, -1.72)} #1c1f24 matt`, { whole: true, bevel: 0.02 }], [`(Trunk floor): box 1.3 0.05 1.0 at ${at(0, 0.5, -2.05)} #1c1f24 matt`, { whole: true }],
    [`(Wheel wells): box 0.1 0.1 0.1 #101216 matt`, { grid: many(19, (i, u) => [0.19, -0.2].map((x) => [x, f(Math.sin(u * Math.PI) * (ARCH + 0.02)), f(Math.cos(u * Math.PI) * (ARCH + 0.02))])), skinned: { thick: 0.02 }, places: WHEELS.map(([x, z]) => [f(x * 0.86), f(HUB - DOWN), z]), whole: true }],
    [`Seats: ${cushion} at ${at(0.42, 0.52, 0.02)} thick 0.5 #b98253 matt mirror x - They hold you, and the belt holds you to them`, { ...seat(0.5, [0]), whole: true, burst: [0, 0.35, 0] }], [`(Rear seats): ${cushion} at ${at(0, 0.55, -0.85)} thick 1.6 #b98253 matt`, { ...seat(1.6, [-0.5, 0.5]), whole: true, burst: [0, 0.35, 0] }],
    [`(Steering wheel): ring 0.18 0.022 at ${at(0.42, 1.0, 0.47)} turned -65 0 0 ${TRIM} matt`, { ...join('box 0.33 0.02 0.05', 'box 0.05 0.02 0.17 at 0 0 0.09', 'tube 0.055 0.04'), whole: true, burst: [0, 0.35, 0] }], [`(Dashboard): box 1.72 0.24 0.36 at ${at(0, 0.99, 0.82)} #22262c matt`, { bevel: 0.08, ...join('box 0.24 0.3 1.1 at 0 -0.36 -0.62'), whole: true, burst: [0, 0.35, 0] }], [`(Screen): box 0.4 0.18 0.02 at ${at(0, 1.14, 0.62)} turned -12 0 0 #39a0ff glow`, { whole: true, bevel: 0.008, burst: [0, 0.35, 0] }],
    // What drives it
    [`Engine: box 0.5 0.34 0.72 at ${at(0, 0.52, 1.72)} #8f969f metal - Turns fuel into motion`, { bevel: 0.03, ...join('box 0.2 0.16 0.68 at 0.17 0.22 0 turned 0 0 -28', 'box 0.2 0.16 0.68 at -0.17 0.22 0 turned 0 0 28', 'tube 0.13 0.05 at 0 -0.05 0.39 turned 90 0 0', 'tube 0.07 0.05 at 0.17 0.12 0.39 turned 90 0 0', 'tube 0.07 0.05 at -0.17 0.12 0.39 turned 90 0 0', 'box 0.36 0.08 0.6 at 0 -0.2 0'), whole: true, burst: OUT.engine }], [`(Covers): box 0.17 0.06 0.64 at ${at(0.225, 0.82, 1.72)} turned 0 0 -28 #c02230 shiny mirror x`, { bevel: 0.02, whole: true, burst: OUT.engine }], [`(Intake): tube 0.045 0.3 x4 along 0 0 0.16 at ${at(0, 0.83, 1.48)} turned 0 0 90 silver metal`, { whole: true, burst: OUT.engine }],
    [`Radiator: box 1.25 0.46 0.06 at ${at(0, 0.56, 2.5)} #59606a metal - Gives the heat of the engine to the wind`, { ...join(...many(9, (i) => `box 1.2 0.012 0.075 at 0 ${f(-0.19 + i * 0.0475)} 0`)), whole: true, burst: [0, -0.4, 0.9] }],
    [`Gearbox: turned 0 -0.36, 0.1 -0.36, 0.12 -0.1, 0.17 0.02, 0.24 0.22, 0.24 0.3, 0 0.3 at ${at(0, 0.47, 1.05)} turned 90 0 0 #a4abb4 metal - Few turns with much force, or many with little`, { whole: true, burst: OUT.under }], [`Drive shaft: tube 0.04 2.1 at ${at(0, 0.42, -0.37)} turned 90 0 0 #c3c9d1 metal - Takes the turning to the rear`, { spin: { axis: 'y', secs: 1 }, whole: true, burst: OUT.under }], [`(Differential): ball 0.15 at ${at(0, 0.44, BACK)} #a4abb4 metal`, { ...join('tube 0.035 1.7 turned 0 0 90', 'tube 0.09 0.24 at 0 0 0.12 turned 90 0 0'), whole: true, burst: OUT.under }],
    [`(Exhaust): path 0.035 ${at(0.24, 0.45, 1.5)}, ${at(0.3, 0.27, 1.1)}, ${at(0.3, 0.27, -1.1)}, ${at(0.45, 0.3, -1.5)}, ${at(0.62, 0.3, -2.2)}, ${at(0.62, 0.3, -2.7)} silver metal mirror x`, { ...join('capsule 0.11 0.34 at 0.5 -0.5 -2.32 turned 90 0 0'), whole: true, burst: OUT.under }], [`Fuel tank: box 1.1 0.2 0.42 at ${at(0, 0.36, -1.02)} #2f343b shiny - Holds about 13 gallons`, { bevel: 0.05, whole: true, burst: OUT.under }],
    [`Springs: helix 0.075 0.36 6 0.016 #e0e4ea metal - They keep the wheels on the road when it is rough`, { ...join('tube 0.03 0.5'), places: WHEELS.map(([x, z]) => [f(x * 0.6), f(0.66 - DOWN), z, 0, 0, x * 8]), whole: true, burst: OUT.under }],
    ...WHEELS.flatMap(wheel),
  ] }),
};

module.exports = { car };
