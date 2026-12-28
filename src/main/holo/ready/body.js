'use strict';
// Ready models of the body: skeleton, lungs, brain and tooth. Written in the lines of ../parse.js, see ../models.js.
const { f, many, pts, through, mix, join } = require('./kit');

const BONE = '#e9dfc9 bone', deg = (a) => (a * 180) / Math.PI;

// ---- Skeleton: a unit is ten centimetres, the front is towards us ----
const SPINE = [[15.35, -0.12], [14.4, -0.06], [13.6, -0.4], [12.4, -0.78], [11.4, -0.62], [10.5, -0.22], [9.95, -0.2]]; // height and depth of the back, which is no straight line
const spineAt = (t) => through(SPINE, t);
const vertebrae = (n) => many(n, (i, t) => { const [y, z] = spineAt(t), [y2, z2] = spineAt(Math.min(1, t + 0.02)), [y1, z1] = spineAt(Math.max(0, t - 0.02)); return [0, f(y), f(z), f(-deg(Math.atan2(z1 - z2, y1 - y2)) * -1), 0, 0, f(mix(0.6, 1.16, t))]; });
const RIBS = many(12, (i, t) => {
  const s = mix(0.2, 0.72, t), [y, z] = spineAt(s), w = [0.72, 1.02, 1.24, 1.38, 1.47, 1.53, 1.56, 1.54, 1.48, 1.38, 1.24, 1.05][i], end = [0.8, 0.8, 0.8, 0.79, 0.78, 0.76, 0.73, 0.68, 0.62, 0.55, 0.42, 0.32][i], drop = 0.55 + 0.085 * i, d = w * 0.84, zc = z + d * 0.93;
  return many(9, (k, u) => { const a = mix(0.1, end, u) * Math.PI; return [f(Math.sin(a) * w), f(y - drop * (u * end * 1.25) ** 1.25), f(zc - Math.cos(a) * d), f(mix(0.075, 0.058, u))]; });
});
const JOINT = RIBS.slice(0, 7).map((r, i) => { const [x, y, z] = r.at(-1); return [[x, y, z, 0.055], [f(x * 0.6 + 0.08), f(y + 0.04 + i * 0.035), f(z + 0.07), 0.055], [0.17, f(13.15 - i * 0.235), f(0.52 + i * 0.05), 0.05]]; });
const digit = (from, way, long, r, n = 3) => { const out = []; let p = from; for (let k = 0; k < n; k++) { const l = long * [1, 0.66, 0.46, 0.36][k], q = p.map((v, i) => f(v + way[i] * l)); out.push([[...p, r], [...p.map((v, i) => f(mix(v, q[i], 0.5))), f(r * 0.62)], [...q, f(r * 0.92)]]); p = q.map((v, i) => f(v + way[i] * r * 0.7)); } return out.map((l) => `limb ${pts(l)}`); };
const HAND = [[-0.27, 0.12, 0.38], [-0.1, 0.03, 0.43], [0.06, 0, 0.45], [0.21, -0.04, 0.42], [0.33, -0.1, 0.36]].flatMap(([z, x, l], i) => digit([f(2.72 + x * 0.2), i ? 8.02 : 8.18, f(0.16 - z)], i ? [0.03, -0.995, f(-z * 0.18)] : [-0.08, -0.72, 0.62], f(l * 1.55), i ? 0.062 : 0.07, i ? 4 : 3));
const FOOT = [-0.26, -0.13, 0, 0.12, 0.24].flatMap((x, i) => digit([f(1.0 + x), f(0.36 - i * 0.03), 0.55], [f(x * 0.22), -0.17, 0.97], f(0.66 - i * 0.03), i ? 0.066 : 0.095, i ? 3 : 2));
const PELVIS = many(9, (i, v) => {
  const a = mix(-0.78, 0.6, v) * Math.PI * 0.62; // from the back round to the front
  return many(6, (j, u) => [f(mix(0.62 + 0.92 * Math.cos(a), 0.98, u * 0.9)), f(mix(10.05 + 0.34 * Math.cos(a) - 0.3 * Math.max(0, v - 0.6) * 2, 8.98, u)), f(mix(-0.05 + 0.92 * Math.sin(a), 0.02, u * 0.85))]);
});

const skeleton = {
  say: ['skeleton', 'human skeleton', 'skeletons', 'bones', 'human bones', 'bones of the body', 'human body bones', 'body skeleton'],
  make: () => ({ title: 'The human skeleton', tilt: 0.04, turn: -0.28, stands: true, about: '206 bones. Weight for weight they are stronger than steel, and they are never finished: yours renew themselves all the time.', rows: [
    [`Skull: blob 0 16.62 -0.2 0.82, 0 16.66 0.2 0.74, 0 16.42 -0.42 0.66, 0 16.15 0.3 0.5, 0.36 16.02 0.42 0.24, -0.36 16.02 0.42 0.24, 0 15.82 0.55 0.3 ${BONE} - 22 bones that have grown together, around a kilo and a half of brain`, { burst: [0, 0.9, 0.2] }],
    ['(Eye sockets): ball 0.2 0.18 0.16 at 0.29 16.17 0.78 mirror x #17130f matt', { burst: [0, 0.9, 0.2], whole: true }], ['(Nose): blob 0.05 15.93 0.8 0.075, -0.05 15.93 0.8 0.075, 0 16.05 0.78 0.05 #17130f matt', { burst: [0, 0.9, 0.2] }],
    ['(Cheek): limb 0.32 15.98 0.62 0.09, 0.56 15.98 0.42 0.075, 0.68 16.05 0.02 0.06 mirror x #e9dfc9 bone', { burst: [0, 0.9, 0.2] }],
    ['(Upper teeth): box 0.075 0.13 0.055 #fbf7ee shiny', { bevel: 0.02, places: many(14, (i, t) => { const a = mix(-1.35, 1.35, t); return [f(Math.sin(a) * 0.31), 15.56, f(0.4 + Math.cos(a) * 0.4), 0, f(deg(a)), 0, 1]; }), burst: [0, 0.9, 0.2] }],
    [`Jaw: limb 0.6 16 0.02 0.07, 0.56 15.55 0.06 0.12, 0.45 15.3 0.38 0.12, 0.2 15.16 0.74 0.14, 0 15.14 0.8 0.15 mirror x ${BONE} - The only bone of the head that moves`, { burst: [0, 0.35, 0.9] }],
    ['(Lower teeth): box 0.07 0.13 0.055 #fbf7ee shiny', { bevel: 0.02, places: many(14, (i, t) => { const a = mix(-1.35, 1.35, t); return [f(Math.sin(a) * 0.29), 15.4, f(0.38 + Math.cos(a) * 0.38), 0, f(deg(a)), 0, 1]; }), burst: [0, 0.35, 0.9] }],
    [`Spine: tube 0.235 0.17 ${BONE} - 24 vertebrae and a soft disc between each two`, { bevel: 0.04, ...join(`limb 0 0 -0.22 0.075, 0 -0.06 -0.42 0.05, 0 -0.17 -0.58 0.05 ${BONE}`, `limb -0.42 0 -0.26 0.045, 0 0.02 -0.2 0.07, 0.42 0 -0.26 0.045 ${BONE}`), places: vertebrae(24), burst: [0, 0, -1.5] }],
    ['(Discs): tube 0.21 0.07 #9fb9c9 matt', { bevel: 0.02, places: many(23, (i) => { const a = vertebrae(24)[i], b = vertebrae(24)[i + 1]; return a.map((v, k) => f((v + b[k]) / 2)); }), burst: [0, 0, -1.5] }],
    [`Collarbone: limb 0.2 13.62 0.42 0.1, 0.75 13.75 0.42 0.065, 1.3 13.92 0.05 0.065, 1.72 13.98 -0.2 0.09 mirror x ${BONE} - The strut that holds the arm out. It breaks more often than any other bone`, { burst: [0.3, 1.1, 0.7] }],
    [`Shoulder blade: slab 0.1 0.62, 0.98 0.75, 0.72 0.3, 0.42 -0.75, 0.24 -0.98 at 0.86 13.05 -0.98 turned 8 28 0 thick 0.07 mirror x ${BONE} - It slides over the ribs and hangs only in muscle`, { smooth: false, bevel: 0.03, burst: [0.9, 0.2, -1.4] }],
    [`Ribs: limb ${pts(RIBS[0])} mirror x ${BONE} - Twelve pairs. They rise with each breath`, { ...join(...RIBS.slice(1).map((r) => `limb ${pts(r)}`)), burst: [1.5, 0, 0.1] }],
    [`(Rib cartilage): limb ${pts(JOINT[0])} mirror x #a9bdc6 matt`, { ...join(...JOINT.slice(1).map((r) => `limb ${pts(r)}`)), burst: [0, 0, 1.5] }],
    [`Breastbone: slab -0.24 0.62, 0.24 0.62, 0.17 0.2, 0.2 -0.6, 0.06 -1, -0.06 -1, -0.2 -0.6, -0.17 0.2 at 0 12.72 0.62 turned -14 0 0 thick 0.12 ${BONE} - The shield in front of the heart`, { bevel: 0.04, burst: [0, 0, 1.9] }],
    [`Upper arm bone: limb 1.92 13.72 -0.22 0.24, 2.06 13.45 -0.22 0.13, 2.2 12.2 -0.22 0.1, 2.34 11.1 -0.2 0.12, 2.38 10.85 -0.18 0.19 mirror x ${BONE} - The humerus, the longest bone of the arm`, { burst: [1.5, 0.4, 0] }],
    [`Forearm: limb 2.47 10.62 -0.16 0.13, 2.6 9.6 0.05 0.08, 2.74 8.42 0.16 0.13 mirror x ${BONE} - Radius and ulna. One turns around the other when you turn your hand`, { ...join('limb 2.32 10.72 -0.3 0.15, 2.4 9.7 -0.16 0.085, 2.56 8.42 0.06 0.08'), burst: [1.9, 0, 0.2] }],
    [`Hand: blob 2.62 8.18 0.02 0.13, 2.74 8.2 0.14 0.13, 2.76 8.18 0.28 0.12, 2.68 8.06 0.06 0.12, 2.76 8.06 0.2 0.12 mirror x ${BONE} - 27 bones in each one. A quarter of all you have are in your hands`, { ...join(...HAND), burst: [2.3, -0.7, 0.2] }],
    [`Pelvis: box 0.1 0.1 0.1 mirror x ${BONE} - The bowl that carries what is above`, { grid: PELVIS, skinned: { thick: 0.09 }, ...join(`blob 1 8.86 0.02 0.3, 0.86 8.55 -0.12 0.24, 0.78 8.2 -0.2 0.2 ${BONE}`, `limb 0.98 8.8 0.2 0.17, 0.62 8.62 0.56 0.11, 0.12 8.46 0.72 0.14 ${BONE}`, `limb 0.78 8.05 -0.2 0.17, 0.62 7.86 0.08 0.11, 0.2 8.22 0.6 0.1 ${BONE}`), burst: [0.8, -0.2, 0.1] }],
    [`Sacrum: slab -0.55 0.5, 0.55 0.5, 0.32 -0.2, 0.08 -0.75, -0.08 -0.75, -0.32 -0.2 at 0 9.35 -0.62 turned 16 0 0 thick 0.3 ${BONE} - Five vertebrae that grew into one`, { bevel: 0.1, ...join(`limb 0 -0.7 0.02 0.08, 0 -0.95 0.14 0.05 ${BONE}`), burst: [0, -0.2, -1.4] }],
    [`Thigh bone: limb 1.02 8.86 0.02 0.27, 1.3 8.62 0 0.16, 1.5 8.42 -0.02 0.2, 1.42 7.6 0.04 0.14, 1.2 5.9 0.12 0.125, 1.08 5.2 0.08 0.2, 1.04 4.98 0.06 0.27 mirror x ${BONE} - The femur, the longest and strongest of all`, { wide: 1, burst: [1.4, -0.4, 0] }],
    [`Kneecap: ball 0.2 0.23 0.11 at 1.05 5 0.42 mirror x ${BONE} - A pulley for the thigh muscle`, { burst: [1.5, -0.6, 1.2] }],
    [`Shin bone: limb 1.03 4.6 0.03 0.28, 1.03 4.3 0.08 0.17, 1.01 2.6 0.06 0.11, 0.98 1.05 0 0.11, 0.97 0.76 0 0.17 mirror x ${BONE} - It carries your weight. The thin one beside it only helps`, { ...join('limb 1.3 4.42 -0.1 0.11, 1.28 2.7 -0.06 0.06, 1.18 0.95 -0.04 0.07, 1.18 0.68 -0.03 0.11'), burst: [1.5, -1, 0] }],
    [`Foot: blob 0.98 0.42 0 0.24, 1 0.34 -0.35 0.25, 1 0.44 0.3 0.2, 1.1 0.34 0.5 0.15, 0.9 0.38 0.5 0.15 mirror x ${BONE} - 26 bones that make a spring`, { ...join(...FOOT), burst: [1.5, -1.7, 0.3] }],
  ] }),
};

// ---- Lungs ----
/** The airways: they fork again and again, each time thinner */
function tree(from, way, long, r, deep, seed = 1) {
  const out = [], rnd = (n) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
  const grow = (p, d, l, w, k, n) => {
    const q = p.map((v, i) => v + d[i] * l), m = p.map((v, i) => (v + q[i]) / 2 + (rnd(n + i) - 0.5) * l * 0.16);
    out.push([[...p, w], [...m, w * 0.9], [...q, w * 0.76]].map((x) => x.map(f)));
    if (!k) return;
    for (const s of [-1, 1]) {
      const a = 0.42 + rnd(n * 3 + s) * 0.32, b = rnd(n * 7 + s) * 6.28, side = [Math.cos(b), Math.sin(b), Math.cos(b * 1.7)], dot = side[0] * d[0] + side[1] * d[1] + side[2] * d[2], v = side.map((x, i) => x - dot * d[i]), u = Math.hypot(...v) || 1, e = d.map((x, i) => x * Math.cos(a) + (v[i] / u) * Math.sin(a) * s), h = Math.hypot(...e);
      grow(q, e.map((x) => x / h), l * (0.74 + rnd(n * 5 + s) * 0.14), w * 0.66, k - 1, n * 2 + (s > 0 ? 1 : 0));
    }
  };
  grow(from, way.map((x) => x / Math.hypot(...way)), long, r, deep, 1);
  return out;
}
const airways = (side, k = 1) => [tree([0.62 * side, 0.55, 0], [0.62 * side, 0.78, 0.02], 0.54 * k, 0.15, 4, side + 3), tree([0.62 * side, 0.5, 0], [0.8 * side, -0.25, 0.12], 0.56 * k, 0.15, 4, side + 5), tree([0.7 * side, 0.4, 0], [0.55 * side, -0.85, -0.08], 0.76 * k, 0.17, 4, side + 8)].flat();
const lungs = {
  say: ['lungs', 'lung', 'human lungs', 'pair of lungs', 'respiratory system', 'inside of a lung', 'inside of the lungs', 'breathing'],
  make: () => {
    const left = airways(1), right = airways(-1, 0.86);
    return { title: 'The lungs', tilt: 0.06, breath: 4.4, cut: 'z', about: 'Twenty thousand breaths a day. Spread out, the skin inside them would cover half a tennis court.', rows: [
      ['Windpipe: tube 0.27 2.2 at 0 1.95 0 #e7b9ad flesh - The trachea. Rings of cartilage keep it open', { burst: [0, 1.6, 0] }], ['(Rings): ring 0.275 0.055 x10 along 0 -0.2 0 at 0 2.9 0 #f0dcd0 bone', { burst: [0, 1.6, 0] }], ['Voice box: turned 0.2 -0.35, 0.36 -0.1, 0.44 0.3, 0.3 0.42 at 0 3.35 0 #e0a596 flesh - The larynx. Your voice is made here', { burst: [0, 2.3, 0] }],
      [`Bronchi: limb 0 0.95 0 0.26, 0.3 0.72 0 0.2, 0.68 0.48 0 0.17 mirror x #e7b9ad flesh - The windpipe forks, one branch for each side`, { whole: true, burst: [0, 0.5, 0] }],
      [`Airways: limb ${pts(left[0])} #ffb46b shiny - They fork 23 times, until they are finer than a hair`, { join: left.slice(1).map((l) => ({ shape: 'limb', points: l })), whole: true, burst: [0.7, 0, 0.4] }], [`(Airways right): limb ${pts(right[0])} #ffb46b shiny`, { join: right.slice(1).map((l) => ({ shape: 'limb', points: l })), whole: true, burst: [-0.7, 0, 0.4] }],
      ['Left lung: blob 1.35 1.5 -0.05 0.72, 1.6 0.8 -0.05 0.98, 1.75 -0.1 -0.1 1.1, 1.8 -1 -0.15 1.12, 1.45 -1.35 0.05 0.85, 1.3 0.5 0.2 0.7 #ffc4c0 glass - Shown as if of glass. It has two lobes, to leave room for the heart', { soft: 0.3, whole: true, burst: [2.2, 0, 0] }],
      ['Upper lobe: blob -1.35 1.55 -0.05 0.74, -1.6 0.95 -0.05 0.98, -1.35 0.6 0.25 0.72, -1.9 0.45 -0.35 0.75 #dc8f8c flesh - The right lung has three lobes, and this is the top one', { burst: [-2.2, 1, 0] }],
      ['Middle lobe: blob -1.5 -0.12 0.5 0.68, -1.95 -0.3 0.48 0.62, -1.25 -0.45 0.5 0.55 #d27f80 flesh - The smallest of them', { burst: [-2.6, 0, 0.9] }],
      ['Lower lobe: blob -1.85 -0.45 -0.4 0.92, -1.85 -1.1 -0.2 1.05, -1.5 -1.35 0.1 0.82, -2 -1.2 0.2 0.7 #c66f74 flesh - Most of the air goes here when you breathe deeply', { burst: [-2.2, -0.9, 0] }],
      ['Air sacs: blob 3.35 1.9 0.6 0.2, 3.62 1.98 0.62 0.19, 3.5 2.18 0.55 0.2, 3.3 2.16 0.7 0.18, 3.55 1.8 0.8 0.19, 3.72 2.12 0.8 0.17, 3.42 2.02 0.88 0.2, 3.6 1.62 0.62 0.16 #ff9f98 flesh - Alveoli, much enlarged. 300 million of them pass oxygen on to the blood', { burst: [1, 1, 0.4], ...join('limb 3.45 1.95 0.65 0.07, 3.1 1.6 0.4 0.06, 2.5 1.2 0.1 0.03') }],
      ['Diaphragm: box 0.1 0.1 0.1 #b3524f flesh - The muscle that pulls the air in. It pulls down, and the lungs fill', { grid: many(12, (i, u) => many(48, (j) => { const a = (j / 48) * 2 * Math.PI, q = Math.max(0.002, u), x = Math.cos(a) * 2.95 * q, z = -Math.sin(a) * 1.45 * q; return [f(x), f(-3.1 + 0.95 * Math.sqrt(Math.max(0, 1 - q * q)) + 0.13 * Math.cos(x * 2.1) * (1 - q)), f(z - 0.05)]; })), skinned: { thick: 0.12, around: true }, burst: [0, -1.5, 0], whole: true }],
    ] };
  },
};

// ---- Brain ----
const brain = {
  say: ['brain', 'human brain', 'the brain', 'parts of the brain', 'inside of the brain', 'brain lobes', 'lobes of the brain'],
  make: () => {
    const lobe = (name, colour, note, burst) => [`${name}: ball 1.62 1.5 2.05 at 0.06 0 0 mirror x ${colour} flesh - ${note}`, { folds: { deep: 0.13, fine: 4.6, lobe: name.split(' ')[0].toLowerCase(), side: 1 }, burst, grain: 0.7 }];
    return { title: 'The human brain', tilt: 0.12, turn: -2.1, cut: 'x', about: '86 billion nerve cells on the power of a dim light bulb. The folds are there so that more of it fits.', rows: [
      lobe('Frontal lobe', '#e59a86', 'Planning, deciding, speaking, holding back', [0.35, 0.35, 1.5]), lobe('Parietal lobe', '#e6bd78', 'Touch, and where things are in space', [0.5, 1.4, -0.3]), lobe('Temporal lobe', '#8fc0a0', 'Hearing, words, faces and memory', [1.6, -0.35, 0.2]), lobe('Occipital lobe', '#8aa9dd', 'Sight. It is at the very back', [0.35, 0.2, -1.5]),
      ['Cerebellum: ball 1.12 0.72 0.8 at 0 -1.12 -1.28 #d58a9b flesh - Balance and smooth movement. It holds most of your nerve cells', { folds: { deep: 0.1, rows: 22 }, burst: [0, -0.9, -1.3], grain: 0.7 }],
      ['Brain stem: limb 0 -0.55 -0.35 0.36, 0 -1.05 -0.45 0.42, 0 -1.55 -0.62 0.27, 0 -2.4 -0.82 0.2 #f0cdb0 flesh - Breathing, heartbeat, sleep: all that must never stop', { burst: [0, -1.6, 0] }],
      ['Corpus callosum: limb 0 -0.02 0.95 0.13, 0 0.36 0.82 0.15, 0 0.5 0.1 0.14, 0 0.3 -0.68 0.16, 0 0.05 -0.78 0.13 #fbeedd flesh - 200 million fibres that join the two halves', { wide: 2.2, whole: true, burst: [0, 0.35, 0] }],
      ['Thalamus: ball 0.32 0.28 0.46 at 0.24 0 0 mirror x #c79be0 flesh - The switchboard: nearly all you sense passes here', { whole: true, burst: [0.2, 0, 0] }],
      ['Hippocampus: limb 0.62 -0.5 0.35 0.13, 0.8 -0.55 -0.1 0.12, 0.72 -0.36 -0.5 0.1, 0.45 -0.12 -0.68 0.07 mirror x #ffcf6b flesh - Where new memories are made', { whole: true, burst: [0.6, -0.5, 0] }],
    ] };
  },
};

// ---- Tooth ----
const crown = (k, y, drop = 0) => [[0.62, 0.95, 0.55, 0.46], [-0.62, 0.98, 0.55, 0.46], [0.62, 0.92, -0.55, 0.46], [-0.62, 0.95, -0.55, 0.46], [0, 0.35, 0, 1.02], [0.45, 0.2, 0, 0.72], [-0.45, 0.2, 0, 0.72]].map(([a, b, c, r]) => [f(a * k), f((b - drop) * k + y), f(c * k), f(r * k)]);
const roots = (k, r) => [1, -1].map((s) => `limb ${pts([[0.4 * s, 0.1, 0, r * 1.7], [0.62 * s, -0.8, 0, r * 1.35], [0.74 * s, -1.9, 0, r], [0.62 * s, -2.75 + (1 - k) * 0.5, 0, r * 0.42]])}`);
const tooth = {
  say: ['tooth', 'teeth', 'human tooth', 'molar', 'inside of a tooth', 'a tooth', 'back tooth'],
  make: () => ({ title: 'A tooth', tilt: 0.16, turn: 0.2, open: true, cut: 'z', about: 'A living thing in a very hard coat. What you see of it is less than half.', rows: [
    [`Enamel: blob ${pts(crown(1, 0.55))} #fbfaf4 shiny - The hardest stuff in your body. It cannot grow back`, { burst: [0, 1.7, 0] }],
    [`Dentine: blob ${pts(crown(0.8, 0.52, 0.02))} #f1d99a bone - Softer, and full of tiny tubes. This is where a hole begins to hurt`, { ...join(...roots(1, 0.27)), burst: [0, 0.4, 0] }],
    ['Pulp: blob 0 0.62 0 0.38, 0.28 0.85 0 0.2, -0.28 0.85 0 0.2, 0.24 0.35 0 0.24, -0.24 0.35 0 0.24 #e8646a flesh - The living part, with nerves and blood', { ...join('limb 0.3 0.3 0 0.16, 0.6 -0.8 0 0.12, 0.73 -1.9 0 0.09, 0.63 -2.6 0 0.04', 'limb -0.3 0.3 0 0.16, -0.6 -0.8 0 0.12, -0.73 -1.9 0 0.09, -0.63 -2.6 0 0.04'), whole: true, burst: [0, 0, 1.6] }],
    ['Nerve: path 0.045 0.05 0.85 0.12, 0.42 0.1 0.1, 0.62 -0.9 0.1, 0.74 -1.9 0.08, 0.62 -2.8 0.02, 0.1 -3.35 0, -1 -3.6 0, -2.7 -3.7 0 #ffd23f shiny - The one that tells you about it', { flow: 2.2, whole: true, burst: [0, 0, 2.4] }],
    ['Blood vessels: path 0.045 -0.05 0.85 0.12, -0.42 0.1 0.1, -0.62 -0.9 0.1, -0.74 -1.9 0.08, -0.62 -2.8 0.02, 0.1 -3.5 0, 1.2 -3.7 0, 2.7 -3.75 0 #d8383f shiny - They bring food and take waste away', { flow: 2.6, whole: true, burst: [0, 0, 2.4] }],
    [`Cement: ${roots(1, 0.31)[0]} #d9b97c bone - A thin coat that the fibres hold on to`, { ...join(roots(1, 0.31)[1]), burst: [0, -1.5, 0] }],
    ['Gum: slab -2.9 -0.62, 2.9 -0.62, 2.9 0.12, 1.62 0.3, 1.18 0.02, -1.18 0.02, -1.62 0.3, -2.9 0.12 at 0 0 0 thick 2.5 #e58a8f flesh - It seals the neck of the tooth', { bevel: 0.12, smooth: false, holes: [[0, -0.32, 0.01]].slice(1), burst: [0, 0, -1.8] }],
    ['Jawbone: slab -2.85 -3.95, 2.85 -3.95, 2.85 -0.66, -2.85 -0.66 at 0 0 0 thick 2.3 #dcc6a0 bone - Each root sits in a socket and hangs in short, springy fibres', { bevel: 0.1, burst: [0, -1.2, -1.8] }],
  ] }),
};

module.exports = { skeleton, lungs, brain, tooth };
