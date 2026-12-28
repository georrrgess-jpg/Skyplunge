'use strict';
// Ready models of things that people have made: jet engine, bicycle, microscope, watch movement, lock and electric motor. Written in the lines of ../parse.js, see ../models.js.
const { f, round, many, pts, mix, join } = require('./kit');

const deg = (a) => (a * 180) / Math.PI;

// ---- Jet engine: air comes in at the left, x runs to the back ----
/** Blades on a wheel around x: each as a copy at a place of its own */
const blades = (n, x, r) => ({ places: many(n, (i) => { const a = (i / n) * 360; return [x, f(Math.cos((a * Math.PI) / 180) * r), f(Math.sin((a * Math.PI) / 180) * r), a, 0, 0]; }) });
const stage = (name, n, x, from, to, wide, lean, colour, note, more) => [`${name}: slab ${f(-wide)} ${f(-(to - from) / 2)}, ${f(wide)} ${f(-(to - from) / 2)}, ${f(wide * 0.8)} ${f((to - from) / 2)}, ${f(-wide * 0.8)} ${f((to - from) / 2)} thick 0.03 ${colour} metal${note ? ` - ${note}` : ''}`, { twist: lean, ...blades(n, x, (from + to) / 2), whole: true, ...more }];
const jet = {
  say: ['jet engine', 'turbofan', 'jet turbine', 'turbine engine', 'plane engine', 'aeroplane engine', 'airplane engine', 'aircraft engine', 'inside of a jet engine', 'turbojet'],
  make: () => ({ title: 'A jet engine', tilt: 0.16, turn: -0.62, open: true, cut: 'z', stands: false, about: 'Suck, squeeze, bang, blow, all at the same time. Four fifths of the push come from the big fan in front.', rows: [
    ['Casing: turned 1.62 3.05, 1.86 3.02, 2.05 2.6, 2.1 1.4, 1.98 0, 1.72 -1.4, 1.66 -1.4, 1.9 0, 1.98 1.4, 1.93 2.4, 1.72 2.7, 1.6 2.9 turned 0 0 90 #e7ebf2 shiny - It leads the air in and holds everything', { burst: [0, 0, -3.4], whole: false }],
    ['(Stripe): turned 2.112 1.6, 2.112 1.35, 2.09 1.35, 2.09 1.6 turned 0 0 90 #2f6fd6 shiny', { burst: [0, 0, -3.4] }],
    ['(Lip): turned 1.6 2.95, 1.7 3.1, 1.84 3.06, 1.8 2.98, 1.7 3.02 turned 0 0 90 silver metal', { burst: [0, 0, -3.4] }],
    ['Core casing: turned 0.92 1.55, 1.02 1.2, 1.02 0, 1.05 -0.9, 0.98 -2, 0.72 -2.85, 0.67 -2.85, 0.92 -2, 0.98 -0.9, 0.95 0, 0.95 1.2 turned 0 0 90 #8f98a8 metal - Only a fifth of the air goes through here, and it is squeezed forty times', { burst: [0, 0, -2] }],
    stage('Fan', 22, -2.15, 0.42, 1.6, 0.24, 34, '#c9d2de', 'Two metres wide. It throws most of the air straight out to the back', { burst: [-2.6, 0, 0], spin: { axis: 'x', secs: 3.2 } }),
    ['(Fan hub): tube 0.45 0.5 at -2.15 0 0 turned 0 0 90 #6d7686 metal', { whole: true, spin: { axis: 'y', secs: 3.2 }, burst: [-2.6, 0, 0] }], ['Spinner: turned 0.45 0, 0.42 0.25, 0.25 0.62, 0 0.82 at -2.4 0 0 turned 0 0 90 #dfe4ec shiny - Its nose keeps ice and birds away from the core', { whole: true, burst: [-3.5, 0, 0] }],
    ...many(6, (i, t) => stage(i ? `(Compressor ${i})` : 'Compressor', 26 + i * 2, f(-1.2 + i * 0.3), f(0.48 + t * 0.12), f(0.9 - t * 0.04), 0.075, -30, '#9db4d8', i ? '' : 'Wheel after wheel of blades. Each one squeezes the air a little more', { burst: [-1.1 + i * 0.12, 0, 0], spin: { axis: 'x', secs: 2.2 } })),
    ['(Drum): turned 0.44 1.35, 0.62 -0.4, 0.62 -0.5, 0 -0.5, 0 1.35 turned 0 0 90 #56607a metal', { whole: true, burst: [-0.75, 0, 0], spin: { axis: 'y', secs: 2.2 } }],
    ['Combustion chamber: ring 0.72 0.2 at 0.92 0 0 turned 0 0 90 #ff7a1f lava - Fuel burns here at 1,500 degrees or more, hotter than the metal could stand without cooling', { whole: true, squash: [1, 1.7, 1], burst: [0.4, 0, 0] }],
    ['(Fuel nozzles): tube 0.035 0.35 at 0.62 0.86 0 x10 around x amber metal', { whole: true, burst: [0.4, 0, 0] }],
    ...many(4, (i, t) => stage(i ? `(Turbine ${i})` : 'Turbine', 30, f(1.42 + i * 0.27), 0.46, f(0.9 - t * 0.08), 0.085, 38, '#e0a064', i ? '' : 'The hot gas turns it, and it turns the compressor and the fan through the shaft', { burst: [1.3 + i * 0.12, 0, 0], spin: { axis: 'x', secs: 2.2 } })),
    ['(Turbine hub): turned 0.46 -1.25, 0.46 -2.4, 0 -2.4, 0 -1.25 turned 0 0 90 #6b5f58 metal', { whole: true, burst: [1.45, 0, 0], spin: { axis: 'y', secs: 2.2 } }],
    ['Shaft: tube 0.13 4.6 at 0 0 0 turned 0 0 90 #cfd6e2 metal - It joins the turbine at the back to the fan in front', { whole: true, burst: [0, 0, 0], spin: { axis: 'y', secs: 3.2 } }],
    ['Exhaust cone: turned 0.46 -2.42, 0.36 -2.9, 0.12 -3.5, 0 -3.6 turned 0 0 90 #4e4a4c metal - The gas leaves around it, faster than sound', { whole: true, burst: [2.5, 0, 0] }],
    ...round(5, 1.32, (y, z, i) => [`${i ? `(Cold air ${i})` : 'Cold air'}: path 0.016 -3.9 ${f(y * 0.8)} ${f(z * 0.8)}, -2.6 ${f(y * 1.06)} ${f(z * 1.06)}, 0 ${f(y * 1.13)} ${f(z * 1.13)}, 2.4 ${y} ${z}, 3.9 ${f(y * 0.98)} ${f(z * 0.98)} #7fc4ff glow${i ? '' : ' - It goes around the core, and is what makes a new engine quiet'}`, { flow: 1.5 + i * 0.13, bead: 0.045, whole: true, stays: true }], 0.6),
    ...round(3, 0.72, (y, z, i) => [`(Hot gas ${i}): path 0.016 1.2 ${y} ${z}, 2.4 ${f(y * 0.95)} ${f(z * 0.95)}, 4 ${f(y * 0.7)} ${f(z * 0.7)} #ff9a3c glow`, { flow: 0.8 + i * 0.1, bead: 0.05, whole: true, stays: true }], 0.9),
  ] }),
};

// ---- Bicycle: the front wheel at the right; a unit is ten centimetres ----
const [HUB, BB, HEAD, SEAT_TOP, FRONT] = [[-4.4, 3.4], [0, 2.75], [3.55, 7.55], [-1.35, 7.5], [5.55, 3.4]];
const tubeOf = (r, a, b, z1 = 0, z2 = z1) => `limb ${f(a[0])} ${f(a[1])} ${f(z1)} ${r}, ${f(b[0])} ${f(b[1])} ${f(z2)} ${r}`;
const FRAME = '#1f7a8c shiny';
const wheel = (at, name, note, burst) => [
  [`${name}: ring 3.28 0.14 at ${at[0]} ${at[1]} 0 turned 90 0 0 #17181c rough - ${note}`, { burst }], [`(${name} rim): ring 3.1 0.075 at ${at[0]} ${at[1]} 0 turned 90 0 0 silver metal`, { burst }],
  [`(${name} spokes): limb 0 0.18 0.2 0.014, 0.35 3.08 0 0.014 at ${at[0]} ${at[1]} 0 silver metal`, { join: many(31, (i) => { const a = ((i + 1) / 32) * 2 * Math.PI, s = i % 2 ? 1 : -1, l = i % 4 < 2 ? 0.12 : -0.12; return { shape: 'limb', points: [[f(Math.sin(a - l) * 0.18), f(Math.cos(a - l) * 0.18), 0.2 * s, 0.014], [f(Math.sin(a + l) * 3.09), f(Math.cos(a + l) * 3.09), 0, 0.014]] }; }), burst, spin: { axis: 'z', secs: -7 } }],
  [`(${name} hub): tube 0.17 0.62 at ${at[0]} ${at[1]} 0 turned 90 0 0 silver metal`, { burst }],
];
const CHAIN = (() => { const out = [], a = [0, 2.75, 0.95], b = [-4.4, 3.4, 0.36]; for (let i = 0; i <= 14; i++) { const t = -0.5 * Math.PI + 0.13 + (i / 14) * (Math.PI + 0.12); out.push([f(a[0] + Math.cos(t) * a[2]), f(a[1] + Math.sin(t) * a[2]), 0.5]); } for (let i = 0; i <= 10; i++) { const t = 0.5 * Math.PI + 0.25 + (i / 10) * (Math.PI - 0.12); out.push([f(b[0] + Math.cos(t) * b[2]), f(b[1] + Math.sin(t) * b[2]), 0.5]); } out.push(out[0]); return out; })();
const crank = (s) => join(`tube 0.09 0.9 at ${0.2 * s} ${-1.75 * s} ${1.12 * s} turned 90 0 0 silver`);
const bicycle = {
  say: ['bicycle', 'bike', 'bicycles', 'push bike', 'road bike', 'city bike', 'pushbike'],
  make: () => ({ title: 'A bicycle', tilt: 0.1, turn: -0.35, cut: 'z', stands: true, about: 'The most frugal way to get around that anybody has invented. On it you go four times as far as on foot, with the same effort.', rows: [
    [`Frame: ${tubeOf(0.17, SEAT_TOP, [3.4, 7.35])} ${FRAME} - Two triangles, because a triangle cannot be pushed out of shape`, { ...join(`${tubeOf(0.2, BB, [3.72, 6.95])}`, tubeOf(0.17, BB, [-1.45, 7.85]), tubeOf(0.24, [3.36, 7.95], [3.78, 6.75]), ...[1, -1].flatMap((s) => [tubeOf(0.1, [-0.2, 2.78], HUB, 0.2 * s, 0.42 * s), tubeOf(0.085, [-1.28, 7.1], HUB, 0.14 * s, 0.42 * s)]), 'tube 0.3 0.75 at 0 2.75 0 turned 90 0 0'), burst: [0, 0, 0] }],
    [`Fork: limb 3.8 6.72 0 0.15, 3.95 6.35 0 0.15 #dfe4ea shiny - It steers, and its bend forward keeps the wheel straight by itself`, { ...join(...[1, -1].map((s) => `limb 3.92 6.42 ${0.05 * s} 0.12, 4.02 6.1 ${0.3 * s} 0.13, 4.7 4.55 ${0.33 * s} 0.11, 5.55 3.4 ${0.34 * s} 0.08`)), burst: [1, 0.2, 0] }],
    ...wheel(FRONT, 'Front wheel', 'The hub hangs from the spokes above it, and does not stand on those below', [2.9, 0, 0]), ...wheel(HUB, 'Back wheel', 'Your legs drive this one', [-2.7, 0, 0]),
    ['Handlebar: limb 3.1 8.45 0 0.12, 3.35 8.62 0 0.12 #22252b shiny - Wide, so that steering is light', { ...join('limb 3.36 7.9 0 0.12, 3.18 8.4 0 0.12', ...[1, -1].map((s) => `limb 3.35 8.62 0 0.11, 3.3 8.64 ${0.9 * s} 0.11, 2.75 8.72 ${1.75 * s} 0.1, 2.05 8.7 ${2.3 * s} 0.1`)), burst: [0.6, 1.9, 0] }],
    ['(Grips): limb 2.75 8.72 1.75 0.15, 2.05 8.7 2.3 0.15 mirror z #7a4a2c cloth', { burst: [0.6, 1.9, 0] }],
    ['Saddle: blob -2.5 9.15 0.3 0.36, -2.5 9.15 -0.3 0.36, -2.15 9.18 0 0.38, -1.6 9.18 0 0.24, -1 9.15 0 0.18 #7a4a2c cloth - Set it so that your leg is almost straight at the lowest point', { burst: [-0.3, 2.1, 0] }],
    ['(Seat post): limb -1.4 7.6 0 0.13, -1.68 9 0 0.13 silver metal', { burst: [-0.2, 1.2, 0] }],
    ['Chainring: gear 0.98 0.09 38 at 0 2.75 0.5 turned 90 0 0 silver metal - One turn of it turns the back wheel almost three times', { spin: { axis: 'y', secs: 5 }, burst: [0, -0.4, 2] }],
    ['Pedals: box 0.95 0.16 0.62 at 0 2.75 0 #22252b matt - Where your strength goes in', { places: [[0.28, 1.05, 1.42, 0, 0, 0], [-0.28, 4.45, -1.42, 0, 0, 0]], at: [0, 0, 0], burst: [0, -1, 1.2] }],
    ['(Cranks): limb 0 2.75 0.72 0.12, 0.28 1.05 0.98 0.1 silver metal', { ...join('limb 0 2.75 -0.72 0.12, -0.28 4.45 -0.98 0.1', 'tube 0.1 1.7 at 0 2.75 0 turned 90 0 0'), burst: [0, -1, 1.2] }],
    [`Chain: path 0.05 ${pts(CHAIN)} #4a4f58 metal - It passes on nearly all of your strength. Hardly any machine wastes less`, { sharp: true, flow: 3, burst: [0, -0.6, 3] }],
    ['(Sprocket): gear 0.4 0.12 16 at -4.4 3.4 0.5 turned 90 0 0 silver metal', { spin: { axis: 'y', secs: 2 }, burst: [-2.7, 0, 0.8] }],
    ['Brakes: box 0.42 0.2 0.12 at 4.18 6.55 0.27 mirror z #22252b matt - They pinch the rim', { bevel: 0.04, ...join('limb 0 0.02 0 0.05, -0.02 0.42 -0.2 0.05, -0.12 0.6 -0.27 0.05'), burst: [1.4, 1.4, 0] }],
    ['Lamp: turned 0 -0.18, 0.2 -0.1, 0.27 0.15, 0 0.15 at 4.2 7.75 0 turned 0 0 -90 #dfe4ea shiny - See and be seen', { burst: [1.8, 1.2, 0] }], ['(Light): disc 0.23 0.04 at 4.37 7.75 0 turned 0 0 90 #fff2c4 glow', { burst: [1.8, 1.2, 0] }], ['(Lamp arm): limb 3.62 7.6 0 0.05, 4.1 7.68 0 0.05 #22252b matt', { burst: [1.8, 1.2, 0] }],
  ] }),
};

// ---- Microscope ----
const TIP = 24, lean = (x, y) => { const a = (TIP * Math.PI) / 180; return [f(0.55 + (x - 0.55) * Math.cos(a) + (y - 4.4) * Math.sin(a) * -1), f(4.4 + (x - 0.55) * Math.sin(a) + (y - 4.4) * Math.cos(a))]; };
const objective = (i, long, colour) => { const a = -0.55 + i * 0.55; return { turn: [0, 0, f(deg(a))], at: [f(0.55 + Math.sin(a) * (0.42 + long / 2)), f(4.02 - Math.cos(a) * (0.42 + long / 2)), i === 1 ? 0 : 0.05], colour }; };
const microscope = {
  say: ['microscope', 'microscopes', 'light microscope', 'a microscope', 'optical microscope'],
  make: () => ({ title: 'A microscope', tilt: 0.12, turn: 0.55, cut: 'z', stands: true, about: 'Two lenses, one after the other: the lower one makes the picture large, and the upper one makes that larger still.', rows: [
    ['Base: slab -1.9 -1.25, 1.75 -1.25, 1.95 -0.9, 1.95 0.9, 1.75 1.25, -1.9 1.25 at 0 0.3 0 turned -90 0 0 thick 0.55 #e8ebf0 shiny - Heavy, so that nothing shakes', { bevel: 0.12, burst: [0, -1, 0] }],
    ['Arm: slab -1.75 0.4, -0.7 0.4, -0.95 1.2, -1.02 2.4, -0.7 3.5, 0.35 4.1, 0.35 4.75, -0.7 4.75, -1.6 3.9, -1.92 2.6, -1.9 1.2 at 0 0.1 0 thick 0.95 #e8ebf0 shiny - Carry it by this', { bevel: 0.16, burst: [-1.6, 0.2, 0] }],
    ['Stage: box 2.5 0.16 2.1 at 0.35 2.5 0 #23262d matt - The table for what you look at', { burst: [0.4, -0.1, 0] }], ['(Stage hole): tube 0.3 0.6 at 0.55 2.5 0 cut from stage'], ['(Stage arm): box 1 0.35 0.7 at -0.8 2.3 0 #23262d matt', { burst: [0.4, -0.1, 0] }], ['(Clips): box 0.75 0.03 0.12 at 0.85 2.62 0.62 silver metal', { burst: [0.4, 0.1, 0] }], ['(Clip 2): box 0.75 0.03 0.12 at 0.85 2.62 -0.62 silver metal', { burst: [0.4, 0.1, 0] }],
    ['Slide: box 0.75 0.04 1.9 at 0.55 2.61 0 #d8f1ff glass - A thin slice between two pieces of glass', { bevel: 0.005, whole: true, burst: [1.9, 0.35, 0] }], ['(Sample): disc 0.2 0.02 at 0.55 2.64 0 #ff6fa5 shiny', { whole: true, burst: [1.9, 0.35, 0] }],
    ['Condenser: turned 0.42 0, 0.42 0.25, 0.3 0.5, 0.2 0.5, 0.2 0.05 at 0.55 1.78 0 #3a3f49 metal - It gathers the light on the sample', { burst: [1.5, -0.35, 0] }],
    ['Lamp: tube 0.52 0.3 at 0.55 0.72 0 #23262d matt - The light comes from below and shines through the sample', { burst: [1.2, -0.9, 0] }], ['(Bulb): dome 0.38 at 0.55 0.86 0 #fff1c2 glow', { squash: [1, 0.5, 1], burst: [1.2, -0.9, 0] }],
    ['Light path: tube 0.09 4.3 at 0.55 2.9 0 #ffe9a8 glow - Up from the lamp, through the sample and both lenses', { air: true, soft: 0.4, stays: true, whole: true }],
    ['Turret: turned 0.62 0, 0.6 0.22, 0.42 0.4, 0 0.4 at 0.55 3.86 0 silver metal - Turn it to choose how much larger', { burst: [0.9, 0.35, 0] }],
    ...[['Objective', 0.72, '#ffd23f', 'The lens close to the sample: 4, 10 or 40 times'], ['(Objective 2)', 0.92, '#4d8fe0', ''], ['(Objective 3)', 0.6, '#e5484d', '']].flatMap(([n, l, c, note], i) => { const o = objective([1, 2, 0][i], l, c), burst = [1.1 + (i === 1) * 0.5 - (i === 2) * 1.3, -0.35, 0.5]; return [[`${n}: turned 0.2 ${f(-l / 2)}, 0.24 ${f(-l / 2 + 0.18)}, 0.24 ${f(l / 2)}, 0 ${f(l / 2)}, 0 ${f(-l / 2)} silver metal${note ? ` - ${note}` : ''}`, { at: o.at, turn: o.turn, burst }], [`(${n.replace(/[()]/g, '')} band): turned 0.246 -0.05, 0.246 0.05, 0.2 0.05, 0.2 -0.05 ${c} shiny`, { at: o.at, turn: o.turn, burst }]]; }),
    ['Head: slab -0.55 4.25, 1.2 4.25, 1.05 5.1, 0.5 5.35, -0.4 5.1 at 0 0 0 thick 1 #e8ebf0 shiny - A prism in it bends the light towards your eye', { bevel: 0.14, burst: [0, 1.1, 0] }],
    [`Eyepiece: tube 0.36 1.75 at ${lean(0.55, 5.95).join(' ')} 0 turned 0 0 ${TIP} #23262d matt - The second lens, ten times, right at your eye`, { burst: [-0.6, 1.9, 0] }], [`(Eyecup): turned 0.36 -0.1, 0.44 0.05, 0.44 0.2, 0.3 0.2, 0.3 -0.1 at ${lean(0.55, 6.9).join(' ')} 0 turned 0 0 ${TIP} #111317 rough`, { burst: [-0.6, 1.9, 0] }], [`(Lens): disc 0.29 0.05 at ${lean(0.55, 6.95).join(' ')} 0 turned 0 0 ${TIP} #9fd3ff glass`, { burst: [-0.6, 1.9, 0] }],
    ['Focus wheel: gear 0.5 0.26 40 at -1.35 1.55 0.62 turned 90 0 0 #23262d matt - The large wheel moves the table quickly, the small one by hairs', { burst: [-0.7, -0.2, 1.4] }], ['(Fine wheel): gear 0.3 0.24 30 at -1.35 1.55 0.88 turned 90 0 0 silver metal', { burst: [-0.7, -0.2, 1.9] }], ['(Focus wheel back): gear 0.5 0.26 40 at -1.35 1.55 -0.62 turned 90 0 0 #23262d matt', { burst: [-0.7, -0.2, -1.4] }],
  ] }),
};

// ---- The movement of a wound watch, seen from its back ----
const spiral = (r1, r2, n, y) => many(n * 10 + 1, (i, t) => [f(Math.cos(t * n * 6.2832) * mix(r1, r2, t)), y, f(Math.sin(t * n * 6.2832) * mix(r1, r2, t))]);
const cog = (name, r, teeth, x, z, y, secs, note, colour = 'brass') => [[`${name}: gear ${r} 0.07 ${teeth} at ${x} ${y} ${z} ${colour} metal${note ? ` - ${note}` : ''}`, { spin: { axis: 'y', secs }, whole: true, burst: [f(x * 0.15), f(1 + y), f(z * 0.15)] }], [`(${name.replace(/[()]/g, '')} pin): tube 0.05 0.62 at ${x} ${f(y - 0.08)} ${z} steel`, { burst: [f(x * 0.15), f(1 + y), f(z * 0.15)] }], [`(${name.replace(/[()]/g, '')} jewel): turned 0.06 0, 0.13 0, 0.13 0.06, 0.06 0.06 at ${x} 0.02 ${z} #e0264a shiny`, { burst: [0, 0, 0] }]];
const watch = {
  say: ['watch movement', 'watch', 'wristwatch', 'mechanical watch', 'clockwork', 'watch mechanism', 'inside of a watch', 'wind up watch', 'wind up watch movement', 'watch inside', 'automatic watch', 'clock mechanism'],
  make: () => ({ title: 'The movement of a watch', tilt: 0.72, turn: 0.3, still: true, cut: 'z', stands: true, about: 'A spring wants to run down all at once. Everything else in here is there to let it do so only one tick at a time.', rows: [
    ['Main plate: tube 3 0.24 at 0 -0.12 0 #b9c0cc metal - It carries every wheel', { bevel: 0.05, stays: true, polish: 0.36 }], ['(Edge): turned 3 -0.1, 3.12 -0.1, 3.12 0.06, 3 0.06 at 0 -0.12 0 brass', { stays: true }],
    ['Barrel: turned 0 0, 0.98 0, 0.98 0.42, 0.9 0.42, 0.9 0.07, 0 0.07 at -1.45 0.05 -1.05 brass - The box of the mainspring. Winding turns it tight', { burst: [-0.35, 1, -0.3], spin: { axis: 'y', secs: 60 } }], ['(Barrel teeth): gear 1.08 0.09 64 at -1.45 0.1 -1.05 brass', { burst: [-0.35, 1, -0.3], spin: { axis: 'y', secs: 60 } }],
    [`Mainspring: strip 0.28 0.018 ${pts(spiral(0.14, 0.86, 7, 0.29))} at -1.45 0 -1.05 #5f8fe0 metal - Two arm lengths of steel ribbon. All the strength of the watch is in here`, { burst: [-0.35, 2.2, -0.3] }], ['(Arbor): tube 0.13 0.55 at -1.45 0.25 -1.05 steel', { burst: [-0.35, 2.2, -0.3] }],
    ...cog('Centre wheel', 0.78, 60, 0.02, -0.55, 0.34, -40, 'It turns once an hour and carries the minute hand'), ...cog('Third wheel', 0.6, 52, 1.12, -1.32, 0.2, 14, 'It makes slow and strong into fast and light'), ...cog('Fourth wheel', 0.56, 52, 1.72, -0.28, 0.36, -7.5, 'Once a minute. The second hand sits on it'),
    ['Escape wheel: star 0.44 0.07 15 at 1.42 0.2 0.82 steel - It wants to turn, and is let go by one tooth at each tick', { tick: [24, 0.5], whole: true, burst: [0.2, 1.3, 0.2] }], ['(Escape pin): tube 0.05 0.5 at 1.42 0.12 0.82 steel', { whole: true, burst: [0.2, 1.3, 0.2] }],
    ['Pallet fork: limb -0.36 0 -0.2 0.05, 0 0 0 0.09, 0.34 0 -0.22 0.05 at 0.82 0.22 1.12 #dfe6f0 metal - The tick and the tock: it stops the wheel, lets it go, and passes a push on to the balance', { ...join('limb 0 0 0 0.07, -0.42 0 0.2 0.05, -0.62 0 0.3 0.06'), swing: ['y', 9, 1], whole: true, burst: [0.1, 1.7, 0.4] }], ['(Pallet stones): box 0.09 0.09 0.16 at 1.15 0.22 0.92 #e0264a shiny', { whole: true, burst: [0.1, 1.7, 0.4] }],
    ['Balance wheel: ring 0.92 0.075 at -0.52 0.52 1.35 #e2b04a metal - The heart of it. It swings to and fro five to eight times a second, always at the same pace', { ...join('box 1.8 0.07 0.14', 'box 0.14 0.07 1.8', 'tube 0.12 0.16'), swing: ['y', 130, 2], whole: true, burst: [-0.2, 2.3, 0.5] }], ['(Balance screws): ball 0.07 at 0.99 0 0 x14 around y brass', { at: [-0.52, 0.52, 1.35], places: round(14, 0.99, (x, z) => [x, 0, z]), swing: ['y', 130, 2], whole: true, burst: [-0.2, 2.3, 0.5] }],
    [`Hairspring: path 0.012 ${pts(spiral(0.1, 0.52, 8, 0))} at -0.52 0.68 1.35 #6aa2ff metal - Finer than a hair. It pulls the balance back each time`, { swing: ['y', 40, 2], whole: true, burst: [-0.2, 3.1, 0.6] }],
    ['Balance bridge: slab -2.68 -1.3, -2.62 -1.85, -2.05 -1.9, -1.45 -1.55, -0.75 -1.6, -0.24 -1.42, -0.3 -1.14, -0.8 -1.08, -1.5 -1.2, -2.1 -1.06 at 0 0.98 0 turned -90 0 0 thick 0.13 #c4cad6 metal - It holds the balance from above', { smooth: true, bevel: 0.035, whole: true, burst: [-0.8, 3.6, 0.8] }], ['(Bridge foot): tube 0.22 0.85 at -2.35 0.42 1.5 #c4cad6 metal', { whole: true, burst: [-0.8, 3.6, 0.8] }], ['(Bridge jewel): turned 0.05 0, 0.12 0, 0.12 0.08, 0.05 0.08 at -0.52 1.09 1.35 #e0264a shiny', { whole: true, burst: [-0.8, 3.6, 0.8] }],
    ['Crown: gear 0.34 0.36 26 at 3.7 -0.02 -0.95 turned 0 0 90 gold metal - Turn it to wind the watch, pull it to set the hands', { whole: true, burst: [1.3, 0, 0] }], ['(Winding stem): tube 0.06 2.6 at 2.45 -0.02 -0.95 turned 0 0 90 steel', { whole: true, burst: [0.7, 0, 0] }],
    ['(Screws): tube 0.12 0.06 at 0 0 0 #4f7fd0 metal', { places: [[2.4, 0.03, 1.3], [-2.5, 0.03, 0.3], [0.3, 0.03, 2.6], [0.1, 0.03, -2.6], [2.35, 0.03, -1.9], [-2.35, 0.86, 1.5]], stays: true }],
  ] }),
};

// ---- Pin tumbler lock: the key goes in along x ----
const PIN = [0.36, 0.62, 0.3, 0.52, 0.42], pinAt = (i) => f(-1.25 + i * 0.62);
const KEY = (() => { const top = []; PIN.forEach((d, i) => { const x = pinAt(i), y = f(-0.14 - (d - 0.3)); top.push([f(x - 0.2), f(y + 0.17)], [f(x - 0.06), y], [f(x + 0.06), y], [f(x + 0.2), f(y + 0.17)]); }); return [[-1.95, -0.55], [-1.75, -0.28], ...top, [2.1, 0.05], [2.1, -0.78], [-1.7, -0.78]]; })();
const lock = {
  say: ['lock', 'door lock', 'pin tumbler lock', 'cylinder lock', 'lock and key', 'key and lock', 'inside of a lock', 'yale lock', 'padlock', 'lock with a key'],
  make: () => ({ title: 'A cylinder lock', tilt: 0.2, turn: -0.5, open: true, cut: 'z', stands: false, about: 'Each pin is cut in two at a different height. Only the right key lifts all the cuts to the same line, and then it turns.', rows: [
    ['Housing: slab -1.85 -1.12, 1.85 -1.12, 1.85 2.05, -1.85 2.05 at 0 0 0 thick 1.9 brass - It stays still in the door', { bevel: 0.1, burst: [0, 0, -2.4] }], ['(Bore): tube 0.92 5 at 0 0 0 turned 0 0 90 cut from housing'], ['(Pin holes): tube 0.17 2.4 x5 along 0.62 0 0 at -1.25 1.1 0 cut from housing'],
    ['Plug: tube 0.9 3.9 at 0.05 0 0 turned 0 0 90 #d6b45c metal - The part that turns, with the bolt behind it', { bevel: 0.05, burst: [0, -0.2, -1.1] }], ['(Keyway): box 5 1.1 0.24 at 0 -0.42 0 cut from plug'], ['(Plug holes): tube 0.17 1.4 x5 along 0.62 0 0 at -1.25 0.5 0 cut from plug'],
    ...PIN.flatMap((d, i) => { const x = pinAt(i), low = f(-0.14 - (d - 0.3)), high = f(0.9 - low); return [[`${i ? `(Key pin ${i})` : 'Key pin'}: turned 0 0, 0.05 0.02, 0.15 0.14, 0.15 ${high}, 0 ${high} at ${x} ${low} 0 #e5484d metal${i ? '' : ' - The lower half. Each has its own length, to fit one notch of the key'}`, { whole: true, burst: [0, 0.75, 0.6] }], [`${i ? `(Driver pin ${i})` : 'Driver pin'}: tube 0.15 0.5 at ${x} 1.16 0 #7fb0ff metal${i ? '' : ' - The upper half. Without the key it sticks down into the plug and blocks it'}`, { bevel: 0.03, whole: true, burst: [0, 1.4, 0.6] }], [`${i ? `(Spring ${i})` : 'Spring'}: helix 0.11 0.5 6 0.022 at ${x} 1.67 0 steel${i ? '' : ' - It pushes the pins down'}`, { whole: true, burst: [0, 2.1, 0.6] }]]; }),
    [`Key: slab ${pts(KEY)} at 0 0 0 thick 0.17 silver metal - Its notches are the secret`, { bevel: 0.02, whole: true, ...join('tube 0.95 0.18 at 2.85 -0.36 0 turned 90 0 0'), burst: [2.5, -0.3, 0.6] }], ['(Key hole): tube 0.24 1 at 3.25 -0.36 0 turned 90 0 0 cut from key'],
    ['Shear line: box 3.7 0.02 1.9 at 0 0.905 0 #7dffb0 glass - All the cuts lie on it now, so the plug can turn', { whole: true, soft: 0.42, stays: true }],
    ['Cam: slab -0.35 -0.35, 0.35 -0.35, 0.28 1.15, -0.28 1.15 at -2.15 0 0 turned 0 90 0 thick 0.25 #8f98a8 metal - It pulls back the bolt', { bevel: 0.05, whole: true, burst: [-1.5, 0, 0] }],
  ] }),
};

// ---- Electric motor ----
const motor = {
  say: ['electric motor', 'electromotor', 'dc motor', 'e motor', 'inside of an electric motor', 'electrical motor'],
  make: () => ({ title: 'An electric motor', tilt: 0.2, turn: -0.65, open: true, cut: 'z', about: 'A current makes the coils into magnets. They are pushed round, and just as they get there the current is turned about.', rows: [
    ['Case: pipe 1.75 3.6 1.6 turned 0 0 90 #3f5f8f metal - It holds the magnets still', { burst: [0, 0, -2.6] }], ['(Front plate): pipe 1.72 0.16 0.24 at 1.85 0 0 turned 0 0 90 #3f5f8f metal', { burst: [2.6, 0, 0] }], ['(Back plate): pipe 1.72 0.16 0.24 at -1.85 0 0 turned 0 0 90 #3f5f8f metal', { burst: [-3.2, 0, 0] }],
    ['Magnet: turned 1.3 -1.3, 1.58 -1.3, 1.58 1.3, 1.3 1.3, 1.3 -1.3 turned 0 0 90 #e5484d shiny - North on one side, south on the other', { arc: 130, phase: 25, burst: [0, 1.7, 0] }], ['(Magnet 2): turned 1.3 -1.3, 1.58 -1.3, 1.58 1.3, 1.3 1.3, 1.3 -1.3 turned 0 0 90 #4d8fe0 shiny', { arc: 130, phase: 205, whole: true, burst: [0, -1.7, 0] }],
    ['Rotor: tube 0.42 2.2 turned 0 0 90 #5d6470 metal - Thin sheets of iron. They carry the magnetism of the coils', { whole: true, spin: { axis: 'y', secs: 6 }, ...join(...[0, 120, 240].map((a) => { const s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180); return `box 0.34 2.2 0.9 at ${f(s * 0.7)} 0 ${f(c * 0.7)} turned 0 ${a} 0`; }), ...[0, 120, 240].map((a) => `box 1.15 2.2 0.2 at ${f(Math.sin((a * Math.PI) / 180) * 1.12)} 0 ${f(Math.cos((a * Math.PI) / 180) * 1.12)} turned 0 ${a} 0`)), burst: [0, 0, 0] }],
    ['Coils: box 0.62 2.5 0.16 turned 0 0 90 copper - Hundreds of turns of copper wire', { whole: true, spin: { axis: 'y', secs: 6 }, bevel: 0.05, ...join(...[0, 120, 240].flatMap((a) => [0.5, 0.66, 0.82].map((q) => `box ${f(0.56 + (q - 0.5) * 0.5)} 2.52 0.12 at ${f(Math.sin((a * Math.PI) / 180) * q)} 0 ${f(Math.cos((a * Math.PI) / 180) * q)} turned 0 ${a} 0`))), burst: [0, 0, 1.9] }],
    ['Commutator: tube 0.3 0.5 at -1.42 0 0 turned 0 0 90 copper - It turns the current about, three times in each round', { whole: true, spin: { axis: 'y', secs: 6 }, burst: [-1, 0, 0] }],
    ['Brushes: box 0.3 0.42 0.2 at -1.42 0.52 0 mirror y #2a2d33 matt - Carbon that slides on it and brings the current in', { whole: true, burst: [-1.6, 0.8, 0] }], ['Wires: path 0.07 -1.42 0.7 0, -1.5 1.25 0.1, -2.1 1.2 0.4, -3.2 0.9 0.6 #e5484d shiny - From the battery', { whole: true, flow: 1.6, burst: [-1.6, 0.8, 0] }], ['(Wire 2): path 0.07 -1.42 -0.7 0, -1.5 -1.25 0.1, -2.1 -1.2 0.4, -3.2 -0.9 0.6 #30343c shiny', { whole: true, flow: 1.6, burst: [-1.6, -0.8, 0] }],
    ['Shaft: tube 0.14 5.6 at 0.45 0 0 turned 0 0 90 silver metal - What it drives sits here', { whole: true, spin: { axis: 'y', secs: 6 }, burst: [0.6, 0, 0] }], ['Bearing: pipe 0.34 0.26 0.15 at 1.95 0 0 turned 0 0 90 #dfe4ea metal - Small balls let it turn with hardly any rubbing', { whole: true, burst: [3.3, 0, 0] }],
  ] }),
};

module.exports = { 'jet engine': jet, bicycle, microscope, 'watch movement': watch, lock, 'electric motor': motor };
