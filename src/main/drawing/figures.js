'use strict';
// Pictures of the things whose parts are asked for most, so that a label points at the
// real place, and a room seen from above. Everything else gets its icon, large.
const { rect, path, circle, icon } = require('./page');

const KNOWN = [
  ['flower', /\b(?:flowers?|blossoms?|rose|tulip)\b/i], ['heart', /\bhearts?\b/i], ['leaf', /\b(?:leaf|leaves|photosynthesis)\b/i], ['eye', /\beyes?\b/i],
  ['cell', /\bcells?\b/i], ['plant', /\b(?:plants?|tree)\b/i], ['volcano', /\bvolcano(?:es)?\b/i], ['house', /\b(?:house|home)\b(?!\s+office)/i], ['tooth', /\b(?:tooth|teeth)\b/i], ['atom', /\batoms?\b/i],
];
const PLAN = /\b(?:floor ?plan|layout|room|office|kitchen|bedroom|bathroom|living room|garden|apartment|flat|garage|stage|classroom|studio|workshop|seating|desk setup)\b/i;

const nameOf = (title) => KNOWN.find(([, re]) => re.test(title || ''))?.[0] || null;
const isPlan = (title, spots) => PLAN.test(title || '') && spots.length > 2;

/** @returns the shapes of a thing, around 0 0 and about 230 wide and high; percent of a label are percent of that square */
function figure(t, name) {
  const fill = (c, k = 2.6) => ({ fill: t.tint(c, k), stroke: t.colour(c), sw: 2.4 }), line = (c, sw = 2.4) => ({ stroke: t.colour(c), sw });
  const G = 'green', P = 'pink', R = 'red', Y = 'gold', B = 'blue', V = 'violet', O = 'coral';
  const petal = (a) => {
    const p = (r, d) => [Math.sin(((a + d) * Math.PI) / 180) * r, -52 - Math.cos(((a + d) * Math.PI) / 180) * r].map((v) => v.toFixed(1)).join(' ');
    return path(`M${p(12, 0)}C${p(44, -44)} ${p(70, -26)} ${p(62, 0)}C${p(70, 26)} ${p(44, 44)} ${p(12, 0)}Z`, fill(P, 2.6));
  };
  const draw = {
    flower: () => [
      path('M0 0C2 40 -2 75 0 114', line(G, 7)), path('M0 74C20 40 58 44 74 62C58 88 22 92 0 74Z', fill(G)), path('M4 73C26 64 46 62 66 63', line(G, 1.6)), path('M0 92C-18 66 -48 68 -62 84C-46 104 -18 106 0 92Z', fill(G)),
      path('M-20 2C-14 14 14 14 20 2L9 -24H-9Z', fill(G)), ...[-126, 126, -76, 76, -26, 26].map(petal), circle(0, -52, 17, fill(Y, 3)),
      ...[-34, -12, 12, 34].flatMap((a) => [path(`M0 -52L${a} ${-78 + Math.abs(a) * 0.3}`, line(Y, 1.8)), circle(a, -80 + Math.abs(a) * 0.3, 4, { fill: t.colour(Y) })]), circle(0, -52, 7, { fill: t.colour(G) }),
    ],
    heart: () => [
      path('M24 -66C24 -98 -4 -112 -22 -98C-34 -89 -34 -74 -32 -58', line(R, 15)), path('M-48 -104V-56', line(B, 15)), path('M-18 -62C-14 -86 14 -84 44 -96', line(B, 12)),
      path('M-8 104C-46 88 -84 48 -86 2C-87 -34 -62 -58 -36 -58C-20 -58 -8 -52 0 -42Z', fill(B, 2.2)), path('M-8 104C44 88 86 48 84 -2C83 -36 60 -56 36 -56C18 -56 6 -50 0 -42Z', fill(R, 2.2)),
      path('M0 -42C4 6 -2 60 -8 104', line(V, 5)), path('M-80 -10C-56 -22 -28 -20 -2 -8', { ...line(B, 3), dash: '9 6' }), path('M2 -8C30 -22 58 -20 80 -10', { ...line(R, 3), dash: '9 6' }),
    ],
    leaf: () => [
      path('M0 104C-84 60 -92 -34 0 -108C92 -34 84 60 0 104Z', fill(G, 2.4)), path('M0 116V-96', line(G, 4)),
      ...[[-52, 26], [-24, 44], [8, 55], [40, 50], [66, 32]].flatMap(([y, w]) => [1, -1].map((s) => path(`M0 ${y + 14}C${s * w * 0.4} ${y + 6} ${s * w * 0.75} ${y - 6} ${s * w} ${y - 18}`, line(G, 1.9)))),
      ...[[-30, -44], [26, -32], [-38, 8], [34, 16], [-20, 48], [22, 56]].map(([x, y]) => rect(x - 8, y - 4.500, 16, 9, 4.5, { fill: t.colour(G) })),
    ],
    eye: () => [
      circle(0, 0, 100, { fill: t.tint(B, 0.6), stroke: t.colour(R), sw: 3 }), circle(0, 0, 91, { fill: 'none', stroke: t.colour(Y), sw: 4 }), path('M-86 -46C-120 -28 -120 28 -86 46C-76 20 -76 -20 -86 -46Z', fill(B, 2.4)),
      path('M-80 -48C-70 -34 -68 -28 -67 -20M-80 48C-70 34 -68 28 -67 20', line(O, 9)), path('M-66 -30C-42 -18 -42 18 -66 30C-78 14 -78 -14 -66 -30Z', fill(V, 2)), path('M96 14C104 18 112 22 116 30M92 30C100 34 106 38 108 46', line(Y, 8)), path('M84 -34C94 -12 94 8 88 28', line(O, 7)),
    ],
    cell: () => [
      path('M-4 -108C52 -114 106 -78 108 -20C112 40 78 102 14 106C-46 112 -104 76 -108 18C-112 -46 -66 -104 -4 -108Z', fill(B, 1.4)), circle(12, -6, 42, fill(V, 2.2)), circle(20, -12, 14, { fill: t.colour(V) }),
      path('M-34 -40C-52 -20 -52 14 -34 32M-46 -46C-68 -22 -68 18 -46 42', line(P, 4)), ...[[-62, -66, 24], [60, 60, -30], [-54, 72, 12]].flatMap(([x, y, a]) => { const c = Math.cos((a * Math.PI) / 180) * 17, s = Math.sin((a * Math.PI) / 180) * 17; return [path(`M${x - c} ${y - s}L${x + c} ${y + s}`, line(O, 22)), path(`M${x - c} ${y - s}l${(c * 0.5).toFixed(1)} ${(s * 0.5 - 6).toFixed(1)}l${(c * 0.5).toFixed(1)} ${(s * 0.5 + 10).toFixed(1)}l${(c * 0.5).toFixed(1)} ${(s * 0.5 - 8).toFixed(1)}`, { stroke: t.paper, sw: 2.4 })]; }),
      circle(68, -46, 14, fill(G, 2.4)), circle(8, 76, 10, fill(G, 2.4)), ...[[-84, -6], [-20, -78], [40, -84], [86, 14], [-10, 58], [34, 84], [-84, 34]].map(([x, y]) => circle(x, y, 3, { fill: t.colour(B) })),
    ],
    plant: () => [
      path('M0 58C-4 82 -26 88 -44 110M0 58C2 82 24 90 42 112M0 58V114', line(Y, 5)), path('M-104 58H104', line(Y, 3)), path('M0 58C4 10 -4 -30 0 -74', line(G, 7)), path('M0 24C24 -14 66 -14 86 4C66 36 26 44 0 24Z', fill(G)), path('M0 0C-24 -36 -64 -38 -84 -20C-64 12 -26 20 0 0Z', fill(G)),
      ...[0, 60, 120, 180, 240, 300].map((a) => circle(Math.sin((a * Math.PI) / 180) * 19, -86 - Math.cos((a * Math.PI) / 180) * 19, 12, fill(P, 2.8))), circle(0, -86, 11, { fill: t.colour(Y) }),
    ],
    volcano: () => [
      path('M-114 104L-34 -40H34L114 104Z', fill(V, 1.6)), path('M-52 104C-40 72 40 72 52 104Z', { fill: t.colour(R) }), path('M0 82V-40', line(O, 15)), path('M4 26C30 14 48 20 70 26', line(O, 6)), path('M-34 -40C-18 -32 18 -32 34 -40C40 -14 50 6 56 18L30 -4L20 24L2 -10L-22 18L-26 -10Z', { fill: t.colour(O) }),
      path('M-14 -54C-40 -58 -48 -84 -26 -92C-24 -112 14 -116 22 -98C48 -98 50 -62 18 -54Z', { fill: t.grey, o: 0.55 }),
    ],
    house: () => [
      path('M-84 -22V104H84V-22', fill(O, 1.4)), path('M-108 -14L0 -104L108 -14Z', fill(R, 2.6)), rect(48, -96, 20, 44, 3, fill(R, 2.6)), rect(-18, 40, 36, 64, 4, fill(V, 2.4)), circle(9, 74, 2.6, { fill: t.colour(V) }), rect(-66, 10, 34, 34, 4, fill(B, 2.4)), rect(32, 10, 34, 34, 4, fill(B, 2.4)), path('M-49 10V44M-66 27H-32M49 10V44M32 27H66', line(B, 2)), path('M-114 104H114', line(G, 5)),
    ],
    tooth: () => [
      path('M-62 -30C-70 -92 -26 -104 0 -88C26 -104 70 -92 62 -30C58 -8 50 0 48 26C44 64 38 106 26 106C10 106 14 46 0 46C-14 46 -10 106 -26 106C-38 106 -44 64 -48 26C-50 0 -58 -8 -62 -30Z', fill(B, 1)), path('M-42 -34C-46 -72 -20 -78 0 -66C20 -78 46 -72 42 -34C38 -10 34 4 32 26C16 34 -16 34 -32 26C-34 4 -38 -10 -42 -34Z', fill(Y, 2)), path('M-20 -30C-22 -50 -8 -52 0 -44C8 -52 22 -50 20 -30C18 -10 22 40 26 82C12 60 12 20 0 20C-12 20 -12 60 -26 82C-22 40 -18 -10 -20 -30Z', { fill: t.colour(R) }),
      path('M-112 6C-92 -4 -72 -2 -56 6M56 6C72 -2 92 -4 112 6', line(P, 9)),
    ],
    atom: () => [
      ...[0, 60, 120].map((a) => { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), pts = Array.from({ length: 49 }, (_, i) => { const u = (i / 48) * 2 * Math.PI, x = 104 * Math.cos(u), y = 38 * Math.sin(u); return `${(x * c - y * s).toFixed(1)} ${(x * s + y * c).toFixed(1)}`; }); return path(`M${pts.join('L')}`, line(B, 2.2)); }),
      ...[[-9, -6, R], [9, -7, B], [0, 9, R], [-13, 9, B], [13, 8, R], [1, -16, B]].map(([x, y, c]) => circle(x, y, 10.5, { fill: t.chip(c), stroke: t.paper, sw: 1.5 })), ...[[104, 0], [-52, -90], [-52, 90]].map(([x, y]) => circle(x, y, 7.5, { fill: t.chip(Y), stroke: t.paper, sw: 2 })),
    ],
  }[name];
  return draw ? [circle(0, 0, 115, { fill: t.tint({ flower: P, leaf: G, plant: G, heart: R }[name] || B, 0.5) }), ...draw()] : null;
}

/** A thing that has no picture of its own: its icon, so large that places on it are places on the thing. */
const large = (t, sign) => [circle(0, 0, 115, { fill: t.tint(0, 0.8) }), circle(0, 0, 97, { fill: t.tint(0, 1.5) }), ...(sign ? [icon(sign, 0, 0, 150, t.word(0), { sw: 1.15 })] : [])];

// Where the parts of these pictures are; whoever writes the labels has not seen them. The first that fits.
const PARTS = {
  flower: [[/petal/, 43, -63], [/anther|pollen/, 34, -70], [/stamen/, -34, -70], [/filament/, -22, -65], [/ovary|ovule/, 0, -14], [/pistil|stigma|carpel|style/, 0, -52], [/sepal|receptacle|calyx/, -13, 4], [/stem|stalk/, 0, 32], [/lea(?:f|ves)/, 40, 66]],
  heart: [[/right atri/, -46, -34], [/left atri/, 44, -34], [/right ventri/, -42, 36], [/left ventri/, 42, 36], [/septum/, -1, 30], [/aorta/, 10, -93], [/vena cava/, -48, -88], [/pulmonary/, 30, -91], [/tricuspid/, -42, -18], [/mitral|bicuspid/, 42, -20]],
  leaf: [[/chloroplast|chlorophyll/, 26, -32], [/midrib/, 0, -10], [/vein|xylem|phloem/, -30, 7], [/stoma/, 40, 36], [/stem|petiole|stalk/, 0, 112], [/tip|apex/, 0, -104]],
  eye: [[/cornea/, -110, 0], [/pupil/, -80, 0], [/lens/, -60, 6], [/iris/, -71, -36], [/macula|fovea/, 88, -4], [/retina/, 58, -70], [/optic nerve/, 108, 24], [/vitreous/, 10, 10], [/sclera/, -40, -92]],
  cell: [[/nucleolus/, 20, -12], [/nucleus/, -12, 14], [/mitochondri/, -62, -66], [/reticulum|\ber\b/, -62, -2], [/ribosome/, 40, -84], [/vacuole/, 68, -46], [/lysosome|vesicle/, 8, 76], [/membrane/, -108, 18], [/cytoplasm/, -22, 78]],
  plant: [[/flower|bloom/, 0, -86], [/root/, -17, 85], [/lea(?:f|ves)/, 46, 8], [/stem|trunk|stalk/, 0, -30], [/soil|ground/, 80, 58]],
  volcano: [[/chamber|magma/, 0, 92], [/ash|cloud|smoke|gas/, 0, -84], [/crater/, 0, -36], [/secondary|side|parasitic/, 70, 26], [/vent|conduit|pipe/, 0, 34], [/lava/, 44, 2], [/cone|slope|layer|flank/, -70, 60]],
  house: [[/roof/, -26, -52], [/chimney/, 58, -78], [/door/, 0, 60], [/window/, -49, 27], [/wall/, 60, 76], [/foundation/, -60, 104]],
  tooth: [[/enamel/, 0, -78], [/dentin/, 0, -56], [/root canal/, 24, 50], [/pulp/, 0, -34], [/gum|gingiva/, -90, 0], [/root/, -36, 62]],
  atom: [[/electron/, 104, 0], [/orbit|shell/, 52, 90], [/proton/, 13, 8], [/neutron/, 1, -16], [/nucle/, -13, 9]],
};
/** @returns the place of a part on the picture, in percent, or null */
function placeOf(name, label) {
  const p = PARTS[name]?.find(([re]) => re.test(String(label).toLowerCase()));
  return p ? [((p[1] + 115) / 230) * 100, ((p[2] + 115) / 230) * 100] : null;
}

module.exports = { figure, large, nameOf, isPlan, placeOf };
