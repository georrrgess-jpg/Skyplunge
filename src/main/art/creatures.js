'use strict';
// Animals, each built the way a book illustrator would: a few clean volumes,
// a clear outline and a face with life in it. 100 units high, feet at 0,0.
const C = require('./colour');
const { fourLegs, FEET, walking, locks, limb } = require('./animals');
const { WILD } = require('./wildlife');
const { smooth, oval, f } = require('./pic');

const DARK = '#2a2233';

/** Eyes with a light in them. The same point of light in both, so they look the same way. */
function eyes(s, x, y, r, { iris = null, tall = 1.15, lid = null, slit = false } = {}) {
  if (s.asleep) return void [-1, 1].forEach((k) => s.curve(DARK, r * 0.36, `M${f(x * k - r)} ${f(y + r * 0.1)}Q${f(x * k)} ${f(y + r * 1.15)} ${f(x * k + r)} ${f(y + r * 0.1)}`, { raw: true }));
  for (const side of [-1, 1]) {
    const cx = x * side;
    if (iris) {
      s.oval(iris, cx, y, r, r * tall, { flat: true, fine: true });
      if (!s.pic.m.line) s.path(iris, oval(cx, y + r * 0.35, r * 0.72, r * tall * 0.5), { fill: C.mix(iris, '#ffffff', 0.35), op: 0.7, bare: true });
      s.oval(DARK, cx, y, slit ? r * 0.36 : r * 0.62, slit ? r * tall * 0.86 : r * 0.66 * tall, { raw: true });
    } else s.oval(DARK, cx, y, r, r * tall, { raw: true });
    s.oval('#ffffff', cx - r * 0.32, y - r * 0.42 * tall, r * 0.34, r * 0.36, { raw: true, bare: true });
    s.oval('#ffffff', cx + r * 0.34, y + r * 0.42 * tall, r * 0.15, undefined, { raw: true, bare: true, op: 0.85 });
    if (lid) s.curve(lid, r * 0.42, `M${f(cx - r * 1.12)} ${f(y - r * 0.3)}Q${f(cx)} ${f(y - r * tall * 1.5)} ${f(cx + r * 1.12)} ${f(y - r * 0.3)}`);
  }
}
const blush = (s, x, y, r) => s.pic.m.line || [-1, 1].forEach((side) => s.pic.write(`<ellipse cx="${f(x * side)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.68)}" fill="${s.pic.radial([[0, '#ff7d8a', 0.55], [1, '#ff7d8a', 0]])}"/>`));
/** Shade where one part hangs over another. */
const under = (s, x, y, rx, ry, strength = 0.35) => s.pic.m.line || s.pic.m.flat || s.pic.m.neon || s.pic.write(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${s.pic.radial([[0, s.pic.light.dark, strength], [0.6, s.pic.light.dark, strength * 0.4], [1, s.pic.light.dark, 0]])}"/>`);
const smile = (s, x, y, w, c = DARK) => s.curve(c, 1.1, `M${f(x - w)} ${f(y)}Q${f(x - w * 0.5)} ${f(y + w * 0.85)} ${f(x)} ${f(y)}Q${f(x + w * 0.5)} ${f(y + w * 0.85)} ${f(x + w)} ${f(y)}`, { raw: true });

const EARS = {
  cat: (s, c, inner) => s.both(() => {
    s.path(c, 'M-24 -73C-26 -86 -26 -95 -23 -99C-17 -97 -9 -91 -4 -85Z');
    s.path(inner, 'M-20.5 -80C-22 -88 -21.8 -92 -21 -94.5C-17 -92.5 -13 -89 -10 -85.5Z', { flat: true, fine: true });
  }),
  fox: (s, c, inner) => s.both(() => {
    s.path(c, 'M-24 -72C-28 -88 -28 -100 -25 -106C-17 -101 -8 -92 -3 -84Z');
    s.path(C.shade(c, 0.75), 'M-27 -98C-27 -103 -26 -105 -25 -106C-21.5 -104 -18.5 -101.4 -16 -98.8C-20 -97 -24 -96.6 -27 -98Z', { flat: true, bare: true });
    s.path(inner, 'M-21 -80C-23 -90 -22 -94 -21 -96C-17 -93 -13 -89 -10 -85Z', { flat: true, fine: true });
  }),
  dog: (s, c) => s.both(() => s.path(C.shade(c, 0.3), 'M-13 -87C-22 -92 -31 -86 -33 -74C-34.5 -64 -33 -55 -28 -53C-22 -52 -20 -62 -20 -70C-20 -77 -17 -82 -13 -87Z')),
  round: (s, c, inner) => s.both(() => {
    s.oval(c, -18.5, -86, 9, 9);
    s.oval(inner, -18, -85, 5, 5, { flat: true, fine: true });
  }),
  small: (s, c, inner) => s.both(() => {
    s.path(c, 'M-25 -80C-36 -86 -40 -80 -38 -75C-34 -69 -27 -70 -22 -73Z');
    s.path(inner, 'M-27 -78C-33 -81 -36 -79 -35 -76C-32 -73 -28 -73 -25 -74Z', { flat: true, fine: true });
  }),
  rabbit: (s, c, inner) => s.both((side) => s.turn(side > 0 ? 0 : 8, -9, -82, () => {
    s.path(c, 'M-15 -80C-24 -100 -25 -124 -17 -130C-8 -134 -3 -110 -3 -84Z');
    s.path(inner, 'M-13 -86C-18 -101 -19 -118 -15.5 -122C-10.5 -124 -7.5 -106 -7 -88Z', { flat: true, fine: true });
  })),
  big: (s, c, inner) => s.both(() => {
    s.oval(c, -22, -84, 14, 14);
    s.oval(inner, -21, -83, 9, 9, { flat: true, fine: true });
  }),
};

const TAILS = {
  cat: (s, c) => s.curve(c, 8, 'M20 -6C40 -2 46 -16 38 -28C33 -36 37 -44 43 -44', { ends: 'round' }),
  fox: (s, c, tip) => {
    s.path(c, 'M14 -4C34 4 56 -8 52 -30C50 -44 40 -52 36 -58C36 -44 26 -34 16 -20Z');
    s.path(tip, 'M51 -38C49 -46 40 -52 36 -58C35.6 -50 32 -43.5 28 -38C36 -34 44 -34 51 -38Z', { bare: true });
  },
  dog: (s, c) => s.path(c, 'M16 -8C28 -10 38 -22 38 -36C38 -41 32 -42 31 -36C29 -26 22 -20 14 -18Z'),
  puff: (s, c) => s.oval(C.lit(c, 0.35), 22, -9, 8.5, 8.5),
  lion: (s, c, tip) => {
    s.curve(c, 4.5, 'M20 -5C40 -2 46 -18 40 -34');
    s.oval(tip, 40, -38, 6, 8);
  },
  none: () => {},
};

/**
 * An animal sitting and facing you.
 * @param o ears, tail, muzzle, belly, nose, iris, marks(s) on the body, face(s) on the head, whiskers, long (snout), wide
 */
function sitting(s, colour, o = {}) {
  const pale = o.pale || C.mix(colour, '#fff6ea', 0.72), inner = o.inner || C.mix('#f3a3a5', colour, 0.25), deep = C.shade(colour, 0.22);
  s.ground(4, 0, 42, 8);
  TAILS[o.tail || 'none'](s, o.tailColour || colour, o.tip || pale);
  // Body: a pear, with its weight at the bottom.
  const body = smooth([0, -58, 13, -52, 20, -36, 26, -18, 25, -4, 13, 0, -13, 0, -25, -4, -26, -18, -20, -36, -13, -52], true);
  s.path(colour, body);
  s.within(body, () => {
    if (o.belly !== false) s.path(pale, smooth([0, -52, 9, -46, 12, -28, 10, -8, 0, -2, -10, -8, -12, -28, -9, -46], true), { bare: true });
    o.marks?.(s);
    under(s, 0, -48, 30, 13, 0.5);
  });
  // Haunches and front legs
  s.both(() => {
    s.path(o.legs || colour, 'M-15 -20C-27 -20 -31 -8 -28 -2C-25 1 -15 1 -11 0C-9 -8 -10 -16 -15 -20Z');
    s.path(o.feet || pale, 'M-27 -3.2C-27 -7 -20 -8 -16 -6.4C-13 -5 -12.4 -1 -14 0.4C-18 1.6 -26.4 1.2 -27 -3.2Z', { fine: true });
  });
  s.both(() => {
    s.path(o.legs || colour, 'M-10.5 -33C-12 -20 -11.6 -8 -11 -1C-8 1.4 -3 1.2 -1.4 -1C-0.6 -12 -1 -24 -3 -33Z', { bare: s.pic.m.line });
    s.path(o.feet || pale, 'M-11.6 -3.4C-11.4 -7.4 -8.4 -8.6 -6 -8.4C-3 -8.2 -1.2 -6 -1 -3C-1 0.8 -3.4 1.6 -6.2 1.6C-9.4 1.6 -11.8 0.6 -11.6 -3.4Z', { fine: true });
    s.line(deep, 0.8, [-7.8, -0.4, -7.6, -3.2], { raw: false, op: 0.7 });
    s.line(deep, 0.8, [-4.6, -0.4, -4.6, -3.2], { op: 0.7 });
  });
  head(s, colour, o, pale, inner);
}

/** The same animal curled up on the ground, asleep or only resting: s.asleep closes the eyes. */
function curled(s, colour, o = {}) {
  const pale = o.pale || C.mix(colour, '#fff6ea', 0.72), inner = o.inner || C.mix('#f3a3a5', colour, 0.25), deep = C.shade(colour, 0.3);
  s.ground(4, 0, 58, 8);
  const back = smooth([-40, -10, -34, -30, -10, -46, 20, -48, 44, -36, 55, -16, 48, -2, 20, 1, -20, 1, -38, 0], true);
  s.path(colour, back);
  s.within(back, () => {
    // The marks of the body lie across the back now.
    if (o.marks) s.pic.group('transform="translate(14 20) rotate(90 0 -30) scale(1.12)"', () => o.marks(s));
    under(s, -20, -24, 34, 24, 0.5);
  });
  s.curve(deep, 1.2, 'M20 -2C10 -14 16 -32 32 -32C42 -31 48 -24 49 -14', { op: 0.7 });
  const tail = o.tail === 'lion' || o.tail === 'dog' ? 7 : o.tail === 'fox' ? 15 : o.tail === 'cat' ? 9 : 0;
  s.path(o.feet || pale, 'M-50 -3C-50 -9 -42 -11 -34 -10C-26 -9 -22 -5 -24 0C-32 2 -48 2 -50 -3Z', { fine: true });
  s.pic.group('transform="translate(-24 28) scale(.76) rotate(-9 0 -69)"', () => head(s, colour, o, pale, inner));
  if (tail) {
    s.curve(o.tailColour || colour, tail, 'M50 -10C46 4 20 2 4 -1.5', { ends: 'round' });
    if (o.tail === 'fox' || o.tail === 'lion') s.oval(o.tip || pale, 2, -2.6, tail * 0.74, tail * 0.5, { bare: true });
  } else if (o.tail === 'puff') s.oval(C.lit(colour, 0.35), 52, -14, 8.5, 8.5);
  // On a rim of white, so that it can be read on any screen as well.
  if (s.asleep) for (const [x, y, r] of [[4, -62, 4.6], [16, -76, 6.4]]) {
    const z = `M${x - r} ${y - r}H${x + r}L${x - r} ${y + r}H${x + r}`;
    if (s.pic.clear && !s.pic.m.line) s.curve('#ffffff', 4, z, { raw: true });
    s.curve(s.pic.time === 'night' ? '#e8ecff' : C.mix(s.pic.light.dark, '#ffffff', 0.25), 1.6, z, { raw: true, op: 0.85 });
  }
}

/** On its four feet, seen from the side, with its face turned to you: a pet that has just heard its name. */
function standing(s, colour, o = {}) {
  const pale = o.pale || C.mix(colour, '#fff6ea', 0.72), inner = o.inner || C.mix('#f3a3a5', colour, 0.25), far = C.shade(colour, 0.26);
  s.ground(0, 0, 46, 7);
  const leg = (x, to, hind, dim) => {
    s.path(dim ? far : colour, limb(hind ? [[x, -34, 9.4], [x + 3, -22, 6.6], [to - 3, -13, 4.1], [to, -3.4, 4]] : [[x, -34, 7], [x + 0.6, -20, 5], [to, -10, 4.2], [to, -3.4, 4.1]]), { bare: s.pic.m.line && !dim });
    s.path(dim ? C.shade(o.feet || pale, 0.24) : o.feet || pale, `M${to - 5} 0C${to - 5.6} -6.6 ${to - 1} -8 ${to + 3} -7C${to + 7.6} -6 ${to + 8} 0.4 ${to + 5} 0.8Q${to} 1.4 ${to - 5} 0Z`, { fine: true });
    if (!dim) for (const k of [1.6, 4.6]) s.curve(C.shade(colour, 0.3), 0.7, `M${to + k} 0.2v-2.6`, { op: 0.7 });
  };
  if (o.tail === 'dog') s.path(colour, limb([[-26, -42, 4.6], [-37, -50, 4.6], [-43, -62, 3.9], [-39, -73, 2.6]]));
  else s.path(colour, limb([[-26, -42, 3.8], [-39, -46, 3.6], [-47, -58, 3.5], [-43, -71, 3.4], [-36, -76, 3]]));
  leg(-15, -14, true, true);
  leg(13, 11, false, true);
  const body = smooth([-31, -40, -22, -51, -4, -50, 12, -52, 26, -50, 31, -36, 25, -22, 10, -17, -8, -19, -24, -20, -33, -28], true);
  s.path(colour, body);
  leg(-22, -26, true, false);
  leg(20, 21, false, false);
  s.within(body, () => {
    s.path(pale, smooth([12, -40, 24, -46, 34, -38, 31, -18, 20, -14, 6, -15, -10, -17, 8, -23], true), { flat: true, bare: true });
    if (o.marks) s.pic.group('transform="translate(-34 8) rotate(82 0 -30) scale(1.05 .9)"', () => o.marks(s));
    under(s, 22, -44, 24, 14, 0.5);
  });
  s.pic.group('transform="translate(22 -4) scale(.94) rotate(4 0 -69)"', () => head(s, colour, o, pale, inner));
}

function head(s, colour, o, pale, inner) {
  o.behind?.(s); // a mane
  EARS[o.ears || 'round'](s, o.earColour || colour, inner);
  const w = o.wide || 1;
  const round = smooth([0, -90, 14 * w, -87, 24 * w, -76, 25.5 * w, -65, 18 * w, -53, 7, -48.5, -7, -48.5, -18 * w, -53, -25.5 * w, -65, -24 * w, -76, -14 * w, -87], true);
  s.path(colour, round);
  s.within(round, () => o.face?.(s));
  blush(s, 16, -60, 6);
  eyes(s, o.eyesAt || 10.5, o.eyesY || -69, o.eye || 4.3, { iris: o.iris, slit: o.slit, tall: 1.2 });
  // Muzzle, nose and mouth
  const my = o.long ? -58 : -59;
  if (o.muzzle !== false) s.path(o.muzzle || pale, smooth(o.long ? [0, -66, 8, -63, 11, -56, 7, -50.5, 0, -49.5, -7, -50.5, -11, -56, -8, -63] : [0, -62.5, 6, -62, 10, -57.5, 7.5, -53, 0, -52.4, -7.5, -53, -10, -57.5, -6, -62], true), { bare: true });
  const nose = o.nose || '#4b2f38';
  if (o.snout) {
    s.oval(o.snout, 0, -58, 9.5, 6.8);
    for (const x of [-3.2, 3.2]) s.oval(C.shade(o.snout, 0.5), x, -58, 1.5, 2.2, { flat: true, bare: true });
    smile(s, 0, -50.6, 4);
    return;
  }
  const n = o.noseSize || 1;
  s.path(nose, `M${f(-3.6 * n)} ${my - 3}Q0 ${f(my - 3 - 2.4 * n)} ${f(3.6 * n)} ${my - 3}Q${f(3 * n)} ${f(my - 3 + 2.6 * n)} 0 ${f(my - 3 + 3.6 * n)}Q${f(-3 * n)} ${f(my - 3 + 2.6 * n)} ${f(-3.6 * n)} ${my - 3}Z`, { raw: true });
  s.oval('#ffffff', -1.1 * n, my - 3.4, 1 * n, 0.6 * n, { raw: true, bare: true, op: 0.7 });
  s.curve(DARK, 0.9, `M0 ${f(my + 0.4 * n)}V${my + 2.6}`, { raw: true });
  smile(s, 0, my + 2.4, 4.6);
  if (o.tongue) s.path('#f0788c', `M-2.6 ${my + 4.2}Q0 ${my + 5.2} 2.6 ${my + 4.2}Q3 ${my + 10} 0 ${my + 10.4}Q-3 ${my + 10} -2.6 ${my + 4.2}Z`, { flat: true, fine: true });
  if (o.whiskers) s.both(() => [[-13, -58, -31, -61], [-13, -56, -32, -55.4], [-13, -54, -30, -49.6]].forEach((q) => s.line(C.mix(colour, '#ffffff', 0.7), 0.6, [q[0], q[1], (q[0] + q[2]) / 2, (q[1] + q[3]) / 2 - 1.6, q[2], q[3]], { op: 0.9 })));
}

const stripes = (c) => (s) => {
  for (const [y, w] of [[-44, 9], [-34, 11], [-24, 11], [-14, 10]]) s.both(() => s.path(c, `M-28 ${y - 3}Q${-28 + w * 0.6} ${y - 1} ${-28 + w} ${y + 3}Q${-28 + w * 0.5} ${y + 4} -28 ${y + 3}Z`, { bare: true }));
};
const brow = (c) => (s) => {
  for (const x of [-5.5, 0, 5.5]) s.path(c, `M${x - 1.7} -92Q${x} -84 ${x * 0.7} -77Q${x + 2.2} -84 ${x + 1.7} -92Z`, { bare: true });
  s.both(() => [[-72, 7], [-65, 7], [-58, 5]].forEach(([y, w]) => s.path(c, `M-27 ${y - 1.8}Q${-27 + w * 0.7} ${y - 1} ${-27 + w} ${y + 1}Q${-27 + w * 0.5} ${y + 2.4} -27 ${y + 2}Z`, { bare: true })));
};

const spots = (s) => { for (const [x, y] of [[-20, -38], [-13, -28], [-22, -22], [-16, -14], [20, -38], [13, -28], [22, -22], [16, -14], [-8, -42], [8, -42]]) { s.oval('#5b3a2c', x, y, 2.6, 2.1, { flat: true, bare: true }); s.oval('#c98a45', x, y, 1.1, 0.9, { flat: true, bare: true }); } };
const PETS = {
  cat: [ '#f2a154', (c) => ({ ears: 'cat', tail: 'cat', iris: C.luma(c) < 0.5 ? '#f3cf4a' : '#8ac26b', slit: true, whiskers: true, nose: '#d9707c', marks: stripes(C.shade(c, 0.28)), face: brow(C.shade(c, 0.28)), eye: 5 }) ],
  dog: [ '#d29a5e', (c) => ({ ears: 'dog', tail: 'dog', long: true, tongue: true, noseSize: 1.35, face: (s) => s.path(C.mix(c, '#fffaf0', 0.8), smooth([0, -92, 4, -86, 3.4, -74, 7, -62, 0, -56, -7, -62, -3.4, -74, -4, -86], true), { bare: true }) }) ],
  fox: [ '#ee7f3a', (c) => ({ ears: 'fox', tail: 'fox', pale: '#fff7ec', legs: c, feet: '#4b2f3a', inner: '#4b3440', long: true, iris: '#d99a35', face: (s) => s.both(() => s.path('#fff7ec', 'M-28 -66C-20 -68 -12 -66 -8 -62C-4 -58 0 -54 0 -46L-26 -46Z', { bare: true })), wide: 1.04 }) ],
  rabbit: [ '#cbb7a5', () => ({ ears: 'rabbit', tail: 'puff', nose: '#e58a98', eye: 4.8, face: null, whiskers: true, noseSize: 0.8 }) ],
  bear: [ '#9a6741', (c) => ({ ears: 'round', noseSize: 1.5, long: true, pale: C.mix(c, '#ffe9cc', 0.6), wide: 1.04 }) ],
  panda: [ '#fbf8f2', () => ({ ears: 'round', earColour: '#34303c', inner: '#4a4553', legs: '#34303c', feet: '#34303c', noseSize: 1.2, pale: '#ffffff', wide: 1.08, belly: false, marks: (s) => s.path('#34303c', smooth([-30, -58, 0, -54, 30, -58, 30, -38, 0, -34, -30, -38], true), { bare: true }), face: (s) => s.both(() => s.turn(-24, -11, -68, () => s.oval('#34303c', -11, -68, 6.6, 8.6, { bare: true }))), eye: 3.6 }) ],
  koala: [ '#a3a9b5', () => ({ ears: 'big', inner: '#f0dfe0', nose: '#3a3542', noseSize: 2.2, pale: '#eceaf0', wide: 1.04 }) ],
  lion: [ '#eab35a', (c) => ({ ears: 'round', tail: 'lion', tip: '#a5552a', noseSize: 1.3, pale: '#fff0d2', behind: (s) => {
    s.path('#8f4522', locks(0, -66, 38, 39, 17, 11));
    s.path('#b9622f', locks(0, -67, 33, 33, 15, 9, 0.5), { bare: true });
    s.path('#d98a42', locks(0, -68, 28, 27, 13, 8), { bare: true });
  }, iris: '#8a5a22', face: (s) => s.path(C.lit(c, 0.3), smooth([0, -90, 6, -80, 5, -64, 0, -58, -5, -64, -6, -80], true), { bare: true }) }) ],
  tiger: [ '#f08a35', (c) => ({ ears: 'round', tail: 'cat', pale: '#fff5e6', whiskers: true, nose: '#e07c86', noseSize: 1.3, marks: stripes('#352733'), iris: '#e6b93d', face: (s) => { s.both(() => s.path('#fff5e6', smooth([-27, -64, -16, -64, -8, -58, -6, -46, -26, -48], true), { bare: true })); brow('#352733')(s); } }) ],
  mouse: [ '#b9b4bd', () => ({ ears: 'big', tail: 'cat', tailColour: '#e7a6ab', nose: '#e58a98', whiskers: true, noseSize: 0.9 }) ],
  pig: [ '#f4abb4', (c) => ({ ears: 'cat', snout: '#ee8d9b', muzzle: false, pale: C.lit(c, 0.3), inner: '#e8808f' }) ],
  cow: [ '#fbf7f2', () => ({ ears: 'small', snout: '#f2b3b0', muzzle: false, marks: (s) => { s.blob('#4a3b42', [-28, -40, -12, -44, -10, -28, -24, -20]); s.blob('#4a3b42', [12, -26, 28, -30, 28, -6, 14, -8]); }, face: (s) => s.blob('#4a3b42', [4, -94, 28, -90, 28, -62, 14, -60, 7, -72], { bare: true }), behind: (s) => s.both(() => s.path('#ead9b8', 'M-9 -86C-16 -88 -20 -94 -18 -100C-13 -98 -6 -94 -4 -88Z')) }) ],
  wolf: [ '#7f8797', () => ({ ears: 'fox', tail: 'fox', pale: '#eceff4', iris: '#e8b93f', long: true, feet: '#dfe3ea', face: (s) => s.both(() => s.path('#eceff4', 'M-28 -64C-20 -66 -12 -65 -8 -62C-4 -58 0 -54 0 -46L-26 -46Z', { bare: true })) }) ],
  monkey: [ '#8d5d42', () => ({ ears: 'small', inner: '#f2cba5', tail: 'cat', pale: '#f2cba5', noseSize: 0.8, face: (s) => { s.both(() => s.oval('#f2cba5', -9, -69, 11, 12, { bare: true })); s.oval('#f2cba5', 0, -56, 15, 10, { bare: true }); } }) ],
  raccoon: [ '#9a9aa6', () => ({ ears: 'fox', tail: 'fox', tip: '#4b4654', pale: '#f0eef2', long: true, noseSize: 1.1, inner: '#4b4654', feet: '#4b4654', face: (s) => { s.both(() => s.path('#f0eef2', smooth([-26, -76, -14, -84, -4, -78, -6, -74, -20, -70], true), { bare: true })); s.both(() => s.path('#3f3a48', smooth([-29, -66, -18, -78, -6, -72, -6, -62, -16, -58], true), { bare: true, flat: true })); } }) ],
  redpanda: [ '#c8592e', () => ({ ears: 'round', earColour: '#fff3e6', inner: '#7a3b26', tail: 'fox', pale: '#fff3e6', legs: '#4a2a2c', feet: '#4a2a2c', belly: false, long: true, face: (s) => { s.both(() => s.oval('#fff3e6', -11, -80, 5, 4, { bare: true })); s.both(() => s.path('#fff3e6', smooth([-28, -66, -18, -62, -8, -60, -8, -50, -22, -50], true), { bare: true })); } }) ],
  leopard: [ '#eebb66', (c) => ({ ears: 'round', tail: 'cat', pale: '#fff5e2', whiskers: true, nose: '#c9737c', noseSize: 1.3, iris: '#9aae4a', marks: spots, face: (s) => { for (const [x, y] of [[-10, -89], [0, -92], [10, -89], [-5, -84], [5, -84], [-23, -76], [23, -76]]) s.oval('#5b3a2c', x, y, 2, 1.6, { flat: true, bare: true }); } }) ],
  polarbear: [ '#f7f5ee', () => ({ ears: 'round', noseSize: 1.6, long: true, pale: '#ffffff', wide: 1.06, inner: '#d9d4cc' }) ],
  hamster: [ '#e8a85e', () => ({ ears: 'round', inner: '#f2b8a8', nose: '#e58a98', whiskers: true, noseSize: 0.8, eye: 5, wide: 1.12, pale: '#fffaf0', face: (s) => s.path('#fffaf0', smooth([0, -90, 5, -78, 24, -58, 14, -46, -14, -46, -24, -58, -5, -78], true), { bare: true }) }) ],
  otter: [ '#7d5a42', (c) => ({ ears: 'small', tail: 'cat', pale: '#e9d3b4', whiskers: true, noseSize: 1.5, face: (s) => s.path('#e9d3b4', smooth([-26, -60, -10, -66, 0, -64, 10, -66, 26, -60, 16, -46, -16, -46], true), { bare: true }) }) ],
  skunk: [ '#38343f', () => ({ ears: 'small', tail: 'fox', tip: '#fbf9f6', inner: '#6b5560', pale: '#4b4654', nose: '#d9707c', face: (s) => s.path('#fbf9f6', smooth([0, -96, 4, -88, 3, -72, 0, -64, -3, -72, -4, -88], true), { bare: true }) }) ],
};

const drawn = {
  owl(s, c = '#9b6b48') {
    const pale = C.mix(c, '#fff1dc', 0.7), deep = C.shade(c, 0.3);
    s.ground(0, 0, 30, 6);
    s.both(() => s.path(deep, 'M-14 -88C-22 -92 -26 -98 -27 -104C-19 -102 -10 -98 -5 -92Z'));
    const body = smooth([0, -97, 18, -93, 28, -78, 31, -50, 27, -22, 14, -4, 0, -1, -14, -4, -27, -22, -31, -50, -28, -78, -18, -93], true);
    s.path(c, body);
    s.within(body, () => {
      s.path(pale, smooth([0, -60, 17, -54, 20, -30, 11, -8, 0, -4, -11, -8, -20, -30, -17, -54], true), { bare: true });
      for (let r = 0; r < 5; r++) for (let i = -2 + (r % 2) / 2; i <= 2; i++) s.curve(deep, 1.5, `M${f(i * 8 - 3)} ${-48 + r * 9}q3 4.4 6 0`, { op: 0.75 });
    });
    s.both(() => s.path(deep, 'M-29 -66C-38 -48 -36 -24 -24 -10C-20 -22 -19 -48 -24 -64Z'));
    s.both(() => s.oval(pale, -11.5, -76, 13.5, 13.5));
    s.path('#f3a636', 'M-4 -72Q0 -76 4 -72Q3 -63 0 -60Q-3 -63 -4 -72Z');
    eyes(s, 11.5, -76, 8, { iris: '#f6bd3d', tall: 1 });
    s.both(() => [-14, -9.5, -5].forEach((x) => s.path('#f3a636', `M${x - 2} -3Q${x} -6 ${x + 2} -3V2Q${x} 4.4 ${x - 2} 2Z`, { fine: true })));
  },
  penguin(s, c = '#2f3550') {
    s.ground(0, 0, 30, 6);
    s.both(() => s.path('#f59f36', 'M-20 -2C-22 -8 -14 -10 -8 -8C-4 -6 -3 0 -6 2C-12 4 -19 3 -20 -2Z'));
    s.both((side) => s.turn(side > 0 ? 10 : 24, -22, -60, () => s.path(C.shade(c, 0.12), 'M-22 -64C-32 -54 -38 -34 -34 -20C-28 -24 -20 -36 -18 -52Z')));
    const body = smooth([0, -99, 15, -95, 22, -80, 27, -55, 28, -28, 20, -8, 0, -3, -20, -8, -28, -28, -27, -55, -22, -80, -15, -95], true);
    s.path(c, body);
    s.within(body, () => {
      s.path('#fdfaf4', smooth([0, -62, 16, -58, 21, -34, 15, -8, 0, 0, -15, -8, -21, -34, -16, -58], true), { bare: true });
      s.both(() => s.oval('#fdfaf4', -8.5, -75, 10.5, 13.5, { bare: true }));
    });
    blush(s, 14, -68, 5);
    eyes(s, 8.5, -78, 3.6);
    s.path('#f59f36', 'M-6 -71Q0 -76.5 6 -71Q3 -65.5 0 -65Q-3 -65.5 -6 -71Z', { fine: true });
  },
  bird(s, c = '#4f9be0', { flying } = {}) {
    const belly = C.mix(c, '#fff3df', 0.78), wing = C.shade(c, 0.24);
    if (flying) {
      s.path(C.shade(wing, 0.2), 'M-2 -52C4 -74 22 -96 44 -104C42 -84 34 -62 18 -46Z');
      s.path(wing, 'M-34 -44C-52 -44 -66 -36 -74 -28C-64 -27 -68 -20 -70 -15C-56 -18 -42 -26 -30 -32Z');
      const body = smooth([-38, -40, -16, -54, 12, -60, 26, -66, 40, -66, 48, -56, 44, -44, 28, -34, 4, -28, -20, -30], true);
      s.path(c, body);
      s.within(body, () => s.path(belly, smooth([48, -48, 30, -42, 4, -40, -30, -36, -20, -20, 20, -20, 46, -34], true), { bare: true }));
      s.path(wing, 'M14 -54C4 -76 -18 -98 -44 -104C-46 -92 -42 -84 -36 -78C-38 -78 -40 -76 -40 -74C-36 -66 -30 -60 -24 -58C-26 -56 -26 -54 -25 -52C-16 -44 0 -42 10 -46Z');
      for (const d of ['M-36 -78Q-20 -74 -6 -60', 'M-24 -58Q-12 -58 0 -52']) s.curve(C.shade(wing, 0.3), 1.3, d, { op: 0.7 });
      s.path('#f6a83a', 'M46 -61L62 -55L46 -51Q43 -56 46 -61Z');
      s.oval('#2a2233', 36, -58, 3.4, 3.9, { raw: true });
      s.oval('#ffffff', 34.8, -59.6, 1.2, 1.2, { raw: true, bare: true });
      return;
    }
    s.ground(0, 0, 26, 5, 0.3);
    s.curve('#a4643a', 2, 'M-4 -20L-6 -1M-12 1L-6 -1L-2 2M9 -20L8 -1M2 1L8 -1L13 2');
    s.path(wing, 'M-30 -40C-48 -36 -62 -26 -68 -18C-56 -18 -42 -20 -28 -28Z');
    const body = smooth([20, -90, 34, -84, 38, -70, 32, -50, 18, -28, 0, -18, -18, -20, -32, -32, -32, -42, -16, -52, -4, -68, 6, -86], true);
    s.path(c, body);
    s.within(body, () => s.path(belly, smooth([38, -66, 30, -48, 14, -20, -14, -14, -20, -26, 0, -36, 14, -52, 22, -68], true), { bare: true }));
    s.path(wing, 'M4 -58C-10 -60 -30 -46 -46 -30C-30 -22 -6 -22 6 -38C10 -46 10 -54 4 -58Z');
    for (const [a, b] of [[-34, -31], [-24, -28], [-14, -27]]) s.curve(C.shade(wing, 0.3), 1.3, `M${a} ${b}Q${a + 12} ${b - 4} ${a + 24} ${b - 13}`, { op: 0.7 });
    s.path('#f6a83a', 'M36 -76L52 -70L36 -66Q33 -71 36 -76Z');
    s.oval('#2a2233', 25, -74, 4, 4.6, { raw: true });
    s.oval('#ffffff', 23.6, -76, 1.4, 1.4, { raw: true, bare: true });
    s.pic.m.line || s.pic.write(`<ellipse cx="27" cy="-63" rx="5" ry="3.4" fill="${s.pic.radial([[0, '#ff7d8a', 0.6], [1, '#ff7d8a', 0]])}"/>`);
  },
  duck(s, c = '#fbd13f', { swimming } = {}) {
    if (swimming) {
      // Lower in the water, with rings around it instead of legs.
      s.curve('#ffffff', 1.6, 'M-62 -8Q0 6 66 -8M-44 1Q2 10 50 1', { op: 0.7 });
      return void s.pic.group('transform="translate(0 9)"', () => CREATURES.duck({ __proto__: s, ground() {}, curve() {} }, c));
    }
    s.ground(0, 0, 40, 7);
    s.curve('#f28c28', 3, 'M-6 -16L-6 -2L-13 0M-6 -2L1 0M12 -16L12 -2L5 0M12 -2L19 0');
    const body = 'M-46 -40C-40 -34 -30 -34 -22 -38C-8 -44 6 -46 10 -56C-2 -68 4 -96 24 -97C44 -98 52 -76 42 -62C48 -44 44 -14 10 -12C-22 -10 -44 -18 -46 -40Z';
    s.path(c, body);
    s.path(C.shade(c, 0.12, '#c4701c'), 'M-30 -34C-14 -44 10 -42 18 -34C14 -20 -2 -16 -14 -20C-22 -22 -27 -27 -30 -34Z');
    s.path('#f28c28', 'M42 -80Q54 -84 60 -78Q60 -72 50 -70Q42 -69 40 -73Z');
    s.oval('#2a2233', 29, -81, 3.8, 4.4, { raw: true });
    s.oval('#ffffff', 27.8, -83, 1.3, 1.3, { raw: true, bare: true });
    s.pic.write(`<ellipse cx="30" cy="-71" rx="5" ry="3.4" fill="${s.pic.radial([[0, '#ff7d5a', 0.6], [1, '#ff7d5a', 0]])}"/>`);
  },
  fish(s, c = '#ff8a3d') {
    const fin = C.shade(c, 0.2), pale = C.mix(c, '#fff6df', 0.7);
    s.path(fin, 'M-38 -50C-54 -68 -66 -78 -74 -76C-70 -62 -66 -56 -64 -50C-66 -44 -70 -36 -74 -24C-66 -22 -54 -32 -38 -50Z');
    s.path(fin, 'M-16 -72C-8 -92 12 -96 26 -88C22 -82 20 -76 20 -70Z');
    s.path(fin, 'M-8 -28C-10 -14 -2 -6 10 -6C10 -14 10 -22 12 -28Z');
    const body = smooth([54, -50, 46, -64, 26, -75, 0, -76, -26, -66, -44, -50, -26, -34, 0, -24, 26, -25, 46, -36], true);
    s.path(c, body);
    s.within(body, () => {
      s.path(pale, smooth([56, -44, 30, -36, 0, -34, -40, -48, -30, -20, 10, -16, 50, -26], true), { bare: true });
      for (const x of [-14, 16]) s.path('#fffaf0', `M${x - 5} -82Q${x + 8} -50 ${x - 5} -18H${x + 6}Q${x + 18} -50 ${x + 6} -82Z`, { bare: true });
    });
    s.path(fin, 'M2 -48C-10 -46 -18 -36 -18 -28C-8 -28 4 -34 8 -42Z');
    s.oval('#ffffff', 36, -56, 7.4, 7.8, { raw: true });
    s.oval('#2a2233', 38, -55.4, 4.6, 5, { raw: true });
    s.oval('#ffffff', 36.4, -57.6, 1.6, 1.6, { raw: true, bare: true });
    s.curve(C.shade(c, 0.6), 1.4, 'M52 -44Q46 -38 40 -41');
  },
  whale(s, c = '#4a86c5') {
    const belly = '#eaf4fb';
    s.path(C.shade(c, 0.12), 'M-66 -46C-74 -58 -84 -78 -100 -84C-90 -88 -76 -84 -70 -76C-66 -86 -56 -96 -44 -98C-48 -84 -52 -66 -52 -46Z');
    const body = smooth([78, -44, 70, -66, 46, -78, 12, -78, -20, -66, -46, -52, -64, -48, -58, -34, -30, -14, 10, -4, 46, -6, 70, -20], true);
    s.path(c, body);
    s.within(body, () => {
      s.path(belly, smooth([84, -34, 50, -32, 10, -26, -30, -26, -60, -40, -40, 6, 30, 10, 80, -4], true), { bare: true });
      for (let i = 0; i < 6; i++) s.curve('#a9c6dd', 1.5, `M${66 - i * 13} ${-29 + i * 0.6}Q${62 - i * 14} -14 ${48 - i * 15} -2`, { op: 0.8 });
      s.pic.m.line || s.pic.write(`<ellipse cx="16" cy="-70" rx="46" ry="9" fill="${s.pic.radial([[0, '#ffffff', 0.35], [1, '#ffffff', 0]])}"/>`);
    });
    s.path(C.shade(c, 0.2), 'M10 -24C0 -10 -10 4 -24 8C-22 -6 -14 -22 -4 -30Z');
    s.curve(C.shade(c, 0.6), 1.5, 'M76 -36Q62 -28 48 -35');
    s.oval('#2a2233', 50, -46, 3.6, 4.2, { raw: true });
    s.oval('#ffffff', 48.8, -47.8, 1.2, 1.2, { raw: true, bare: true });
    s.curve('#bfe6fb', 3.4, 'M20 -79C20 -92 14 -100 4 -98M20 -79C20 -94 28 -104 38 -99', { op: 0.95 });
    for (const [x, y] of [[2, -92], [42, -92], [20, -106], [10, -108], [31, -109]]) s.oval('#bfe6fb', x, y, 2.4, 3.2, { flat: true, fine: true });
  },
  butterfly(s, c = '#f58634') {
    const edge = C.shade(c, 0.72), inner = C.lit(c, 0.4), dot = '#fdf3dc';
    s.both(() => {
      s.path(edge, 'M-2 -52C-14 -86 -48 -102 -62 -92C-70 -80 -54 -50 -2 -46Z');
      s.path(c, 'M-5 -54C-17 -80 -44 -93 -56 -86C-61 -77 -48 -55 -5 -50Z', { fine: true });
      s.path(inner, 'M-10 -56C-19 -72 -34 -80 -42 -77C-45 -70 -34 -59 -10 -54Z', { bare: true });
      s.path(edge, 'M-2 -47C-34 -48 -52 -36 -46 -18C-40 -4 -14 -10 -2 -42Z');
      s.path(c, 'M-5 -44C-32 -44 -46 -34 -41 -20C-35 -10 -15 -16 -5 -40Z', { fine: true });
      s.oval(inner, -28, -28, 7, 6, { bare: true });
      for (const [x, y, r] of [[-60, -86, 1.8], [-52, -92.5, 1.6], [-61, -77, 1.7], [-44, -14.4, 1.6], [-37, -9.8, 1.6], [-46.4, -23, 1.6]]) s.oval(dot, x, y, r, r, { flat: true, bare: true });
    });
    s.path('#3b2b3a', 'M0 -66C4 -66 4 -56 3 -48C3 -36 2 -24 0 -20C-2 -24 -3 -36 -3 -48C-4 -56 -4 -66 0 -66Z');
    s.both(() => { s.curve('#3b2b3a', 1.1, 'M-1 -65C-4 -78 -10 -84 -16 -84'); s.oval('#3b2b3a', -16, -84, 1.7); });
  },
  bee(s, c = '#fbc531') {
    s.both(() => s.turn(-18, 0, -62, () => s.path('#e3f4fd', 'M-4 -62C-22 -90 -46 -92 -48 -78C-48 -64 -24 -58 -4 -58Z', { op: 0.8 })));
    const body = oval(0, -42, 30, 24);
    s.path(c, body);
    s.within(body, () => [[-26, 9], [-7, 9], [12, 9]].forEach(([x, w]) => s.path('#3b2b3a', `M${x} -70Q${x - 6} -42 ${x} -14H${x + w}Q${x + w - 6} -42 ${x + w} -70Z`, { bare: true })));
    s.oval(C.lit(c, 0.2), 30, -46, 15, 15);
    s.oval('#2a2233', 35, -49, 3.2, 3.8, { raw: true });
    s.oval('#ffffff', 34, -50.6, 1.1, 1.1, { raw: true, bare: true });
    s.curve('#2a2233', 1.1, 'M34 -40Q38 -37 41 -41', { raw: true });
    s.curve('#3b2b3a', 1.4, 'M28 -60Q30 -72 38 -74M36 -58Q42 -68 48 -66');
    s.path('#3b2b3a', 'M-29 -46L-40 -42L-29 -38Z');
  },
  /** Standing, seen from the side, one foreleg lifted a little. */
  horse(s, c = '#a8683c', o = {}) {
    const dark = C.shade(c, 0.34), mane = o.mane || C.shade(c, 0.62, '#2a1a1c'), hoof = '#3a2f36';
    s.ground(-2, 0, 44, 6);
    const leg = (col, d, x, y) => { s.path(col, d); s.path(hoof, `M${x - 4.4} ${y}L${x - 3.2} ${y - 6}H${x + 3}L${x + 5} ${y}Z`, { flat: true }); };
    // The legs on the far side first, darker.
    leg(dark, 'M-20 -44C-24 -34 -24 -26 -27 -20C-26 -14 -24 -8 -23 -3H-17C-18 -10 -19 -16 -19 -20C-15 -28 -12 -36 -10 -42Z', -20, 0);
    leg(dark, 'M14 -42C20 -34 26 -30 31 -27C31 -20 28 -14 26 -8L31 -6C35 -14 38 -22 37 -30C32 -36 27 -40 24 -46Z', 28, -3);
    for (const [w, d] of [[11, 'M-37 -56C-50 -54 -54 -38 -50 -20'], [8, 'M-37 -56C-46 -50 -48 -36 -45 -14'], [5, 'M-38 -57C-56 -56 -60 -40 -57 -26']]) s.curve(d.endsWith('14') ? C.lit(mane, 0.12) : mane, w, d);
    s.path(c, 'M34 -99C30 -98 26 -94 23 -87C18 -76 14 -69 6 -65.5C-4 -62 -12 -63.5 -20 -66C-32 -68 -40 -61 -40 -50C-40 -44 -38 -39 -36 -35C-37 -28 -39 -24 -38 -20C-36 -14 -35 -8 -35 -3H-28C-28 -10 -30 -16 -30 -20C-26 -26 -21 -31 -17 -34C-6 -29 6 -29 13 -31C13 -22 13 -12 12 -3H19C21 -12 22 -22 22 -32C28 -38 30 -46 31 -54C32 -62 35 -68 39 -72C43 -72 48 -69 53 -69C57 -69.6 59 -73 58.4 -77C56 -84 50 -90 46 -95C43 -98.6 38 -100 34 -99Z');
    for (const x of [-31.6, 15.6]) s.path(hoof, `M${x - 4.6} 0L${x - 3.4} -6H${x + 3.2}L${x + 5} 0Z`, { flat: true });
    s.path(C.lit(c, 0.3), 'M59 -76C58 -80 55 -83 52 -84C49 -80 48 -74 50 -69.4C54 -68 60 -70 59 -76Z', { flat: true, fine: true });
    s.path(c, 'M31 -97C29 -104 31 -109 34.6 -112C38 -108 39.6 -103 39 -98Z'); s.path('#e8a9a0', 'M33.4 -99C32.6 -103 33.4 -106 34.8 -108C36.6 -105 37.2 -102 36.8 -99Z', { flat: true, bare: true });
    if (o.horn) { s.path('#ffd766', 'M41 -97L55 -121L46.6 -94Z'); for (const [a, b] of [[44, 46.8], [47, 49]]) s.curve('#e0a93a', 1, `M${a} ${-97 - (a - 41) * 1.6}L${b} ${-93.6 - (b - 46.6) * 3.2}`); }
    s.path(mane, 'M36 -103C27 -106 18 -96 14 -84C10 -74 5 -69 2 -65C6 -55 12 -50 14 -46C16 -54 19 -58 21 -64C22 -58 24 -56 25 -53C27 -62 28 -70 28 -78C30 -84 33 -92 38 -96Z');
    s.path(C.lit(mane, 0.2), 'M34 -102C38 -100 43 -95 43 -88C39 -91 35 -94 32 -97Z');
    for (const d of ['M27 -96C20 -90 17 -80 11 -70', 'M28 -90C24 -82 22 -74 18 -64']) s.curve(C.lit(mane, 0.28), 1.2, d, { op: 0.7 });
    if (!o.horn) s.path('#fbf4ea', 'M45 -92C48 -89 51 -85 53 -81C50 -82 46 -86 44 -90Z', { flat: true, bare: true });
    s.oval('#221a24', 42.6, -86.6, 2.7, 3.1, { raw: true }); s.oval('#ffffff', 43.4, -87.8, 1, 1, { raw: true, bare: true });
    s.oval(C.shade(c, 0.55), 56, -75.4, 1.1, 1.5, { flat: true, bare: true }); s.curve(C.shade(c, 0.5), 1.1, 'M57 -71Q53 -70.6 50.4 -72.6');
    s.pic.m.line || s.pic.write(`<ellipse cx="45" cy="-78" rx="5" ry="3.6" fill="${s.pic.radial([[0, '#ff7d8a', 0.5], [1, '#ff7d8a', 0]])}"/>`);
  },
  unicorn(s, c = '#fbf6ff') { CREATURES.horse(s, c, { horn: true, mane: '#d98be0' }); },
  elephant(s, c = '#9aa3b8') {
    const deep = C.shade(c, 0.2), ear = C.mix(c, '#f0a9b0', 0.42);
    s.ground(0, 0, 42, 8);
    s.both(() => s.path(c, 'M-26 -38C-28 -20 -28 -8 -27 -1C-22 1.6 -12 1.6 -8 -1C-7 -14 -8 -28 -10 -38Z'));
    s.both(() => [-24, -18.6, -13].forEach((x) => s.path('#f3ebe2', `M${x - 2.4} -0.6Q${x} -6 ${x + 2.4} -0.6Z`, { fine: true })));
    s.oval(c, 0, -40, 31, 24);
    under(s, 0, -44, 32, 16, 0.4);
    s.both(() => {
      s.path(c, 'M-16 -88C-34 -102 -58 -92 -58 -70C-58 -50 -40 -42 -20 -52Z');
      s.path(ear, 'M-22 -84C-36 -94 -51 -86 -51 -70C-51 -56 -38 -50 -24 -57Z', { bare: true });
    });
    s.path(c, smooth([0, -98, 17, -94, 26, -78, 24, -62, 12, -54, -12, -54, -24, -62, -26, -78, -17, -94], true));
    s.path('#fdf6ea', 'M-13 -58C-16 -50 -15 -42 -20 -38C-24 -44 -22 -54 -19 -60Z', { fine: true });
    s.path('#fdf6ea', 'M13 -58C16 -50 15 -42 20 -38C24 -44 22 -54 19 -60Z', { fine: true });
    s.path(c, 'M-10 -70C-11 -52 -10 -34 -6 -24C-2 -14 10 -12 16 -20C19 -26 14 -31 11 -27C8 -22 5 -26 5 -34C5 -46 9 -58 10 -70Z');
    for (const y of [-56, -49, -42, -35]) s.curve(deep, 1.1, `M${f(-8 + (y + 56) * 0.06)} ${y}Q-1 ${y + 3} ${f(6 - (y + 56) * 0.06)} ${y - 1}`, { op: 0.8 });
    blush(s, 19, -66, 6);
    eyes(s, 13.5, -75, 3.8);
  },
  turtle(s, c = '#6fae52') {
    const shell = '#8a6a3c';
    s.ground(0, 0, 54, 8);
    for (const x of [-30, 20]) s.path(c, `M${x - 9} -20C${x - 11} -8 ${x - 10} -2 ${x - 8} 0C${x - 2} 2 ${x + 6} 2 ${x + 9} 0C${x + 11} -8 ${x + 9} -16 ${x + 8} -22Z`);
    s.path(c, 'M-42 -20C-52 -18 -58 -12 -60 -8C-52 -6 -44 -8 -38 -12Z');
    s.path(c, 'M34 -26C46 -30 48 -46 54 -54C62 -62 78 -56 78 -42C78 -28 62 -18 40 -14Z');
    const dome = 'M-48 -18C-46 -52 -22 -70 0 -70C24 -70 44 -50 46 -18C28 -10 -30 -10 -48 -18Z';
    s.path(shell, dome);
    s.within(dome, () => {
      const pale = C.lit(shell, 0.45);
      for (const [x, y, r] of [[0, -48, 15], [-26, -36, 12], [26, -36, 12], [-13, -23, 11], [13, -23, 11], [-40, -20, 9], [40, -20, 9]]) s.poly(pale, [0, 1, 2, 3, 4, 5].flatMap((i) => [x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r * 0.86]), { fine: true });
    });
    s.path(C.shade(shell, 0.2), 'M-50 -19C-30 -10 28 -10 48 -19C50 -14 46 -10 40 -8C20 -3 -24 -3 -42 -8C-48 -10 -52 -14 -50 -19Z');
    s.oval('#2a2233', 66, -46, 3.4, 4, { raw: true });
    s.oval('#ffffff', 64.8, -47.6, 1.2, 1.2, { raw: true, bare: true });
    s.curve('#2a2233', 1.2, 'M74 -37Q68 -31 61 -35', { raw: true });
  },
  octopus(s, c = '#e8718d') {
    const pale = C.lit(c, 0.4), deep = C.shade(c, 0.18);
    s.ground(0, 0, 44, 7, 0.3);
    [[-40, 0, -26, -16], [40, 0, 26, -16]].forEach(([x, y, cx, cy]) => s.curve(deep, 11, `M${cx * 0.5} -40Q${cx * 1.5} ${cy - 8} ${cx * 1.3} ${cy + 6}T${x * 1.12} ${y - 14}`));
    [[-26, 1], [-9, 1], [9, -1], [26, -1]].forEach(([x, k]) => {
      s.curve(c, 11.5, `M${x * 0.7} -42Q${x * 1.15 + k * 5} -22 ${x * 1.05} -11T${x + k * 9} -5`);
      if (!s.pic.m.line) for (const t of [0, 1, 2]) s.oval(pale, x * 1.06 + k * 1.6, -26 + t * 8, 2, 2, { flat: true, bare: true });
    });
    s.path(c, smooth([0, -100, 22, -94, 34, -74, 32, -52, 22, -38, 0, -34, -22, -38, -32, -52, -34, -74, -22, -94], true));
    s.pic.m.line || s.pic.write(`<ellipse cx="-12" cy="-84" rx="9" ry="6" fill="#ffffff" opacity=".35" transform="rotate(-30 -12 -84)"/>`);
    blush(s, 20, -52, 7);
    eyes(s, 12.5, -61, 6.2);
    s.curve('#2a2233', 1.5, 'M-5 -50Q0 -45 5 -50', { raw: true });
  },
  dinosaur(s, c = '#67b26b') {
    const belly = '#f6eccb', spike = '#f2a154', far = C.shade(c, 0.24), claw = '#fdf6e3';
    s.ground(0, 0, 50, 8);
    const spine = [[-84, -47, 0.8], [-66, -33, 6], [-42, -31, 13], [-14, -44, 23], [4, -62, 19], [12, -80, 14]], body = limb(spine);
    // The plates stand along the back, small at both ends.
    [[-70, -40, 4, -58], [-58, -42, 6, -50], [-45, -48, 8, -44], [-33, -58, 9.4, -46], [-23, -69, 9.4, -58], [-15, -81, 8, -70], [-8, -92, 6.4, -72]].forEach(([x, y, r, a]) => s.turn(a + 58, x, y, () => s.path(spike, `M${f(x - r * 1.1)} ${f(y + r * 0.9)}Q${f(x - r)} ${f(y - r)} ${f(x - r * 0.1)} ${f(y - r * 1.5)}Q${f(x + r * 0.7)} ${f(y - r * 0.3)} ${f(x + r)} ${f(y + r * 0.9)}Z`, { fine: true })));
    const leg = (x, col) => {
      s.path(col, limb([[x - 6, -36, 15.4], [x + 3, -20, 9.4], [x - 2, -10, 6.2], [x, -4, 6]]));
      s.path(col, `M${x - 8} 0C${x - 9} -8 ${x} -11 ${x + 8} -8C${x + 15} -6 ${x + 17} 0.6 ${x + 13} 1Q${x} 1.8 ${x - 8} 0Z`);
      for (const k of [3, 8, 12.6]) s.path(claw, `M${x + k - 1.8} 1Q${x + k - 1} -3.4 ${x + k + 0.8} -3Q${x + k + 2.6} -1 ${x + k + 2.2} 1Z`, { flat: true, fine: true });
    };
    leg(12, far);
    s.path(far, limb([[18, -58, 4.6], [29, -52, 3.4], [33, -58, 2.6]]), { fine: true });
    s.path(c, body);
    s.within(body, () => {
      s.path(belly, limb([[-30, -14, 4], [-2, -26, 11], [18, -52, 9], [24, -76, 7]]), { bare: true });
      for (const [x, y] of [[4, -20], [10, -29], [15, -38], [18, -47], [21, -56], [23, -65]]) s.curve('#dcc994', 1.1, `M${x - 9} ${y - 4}Q${x} ${y + 2} ${x + 9} ${y + 1}`);
      for (const [x, y, r] of [[-48, -36, 3.4], [-34, -44, 4.4], [-22, -52, 3.4], [-26, -34, 3], [-8, -66, 3.6], [-3, -78, 2.6]]) s.oval(C.shade(c, 0.16), x, y, r, r * 0.8, { flat: true, bare: true });
    });
    leg(-6, c);
    // Head: a heavy jaw that smiles, with a few teeth.
    const skull = smooth([-4, -92, 2, -108, 16, -113, 30, -107, 42, -101, 53, -95, 55, -84, 46, -78, 30, -76, 12, -73, 0, -78], true);
    s.path(C.shade(c, 0.07), smooth([4, -82, 20, -80, 38, -80, 48, -80, 46, -71, 32, -66, 14, -65, 4, -72], true));
    s.path(c, skull);
    s.path('#5d2b3a', 'M17 -80Q36 -76 52 -83Q48 -73 33 -72Q22 -72 17 -80Z', { flat: true, fine: true });
    s.path('#f0788c', 'M26 -74.6Q34 -78 42 -75.2Q36 -72 30 -72.4Z', { flat: true, bare: true });
    for (const [x, y] of [[24, -78.8], [30, -78.2], [36, -78.4], [42, -79.4], [47, -81]]) s.path('#ffffff', `M${x - 2.2} ${y - 0.2}L${x} ${y + 3.6}L${x + 2.2} ${y - 0.4}Z`, { flat: true, fine: true });
    s.curve(C.shade(c, 0.5), 1.2, 'M52 -83Q56 -85 55 -88');
    s.oval(C.shade(c, 0.55), 49.4, -93, 1.4, 1.1, { flat: true, bare: true });
    s.path(C.shade(c, 0.14), 'M12 -101Q20 -109 29 -102Q21 -105 12 -101Z', { flat: true, bare: true });
    if (s.asleep) s.curve('#2a2233', 1.6, 'M16 -94Q21 -90 26 -94', { raw: true });
    else { s.oval('#2a2233', 21, -95, 4.4, 5.2, { raw: true }); s.oval('#ffffff', 19.6, -97.2, 1.6, 1.7, { raw: true, bare: true }); s.oval('#ffffff', 22.6, -92.6, 0.7, 0.7, { raw: true, bare: true, op: 0.8 }); }
    s.pic.m.line || s.pic.write(`<ellipse cx="15" cy="-85" rx="5.4" ry="3.8" fill="${s.pic.radial([[0, '#ff7d8a', 0.5], [1, '#ff7d8a', 0]])}"/>`);
    s.path(c, limb([[10, -56, 5.4], [21, -46, 4], [27, -52, 3]]));
    for (const [x, y] of [[26, -55.6], [29.4, -53.4]]) s.path(claw, `M${x - 1} ${y + 1}L${x + 1.6} ${y - 3}L${x + 1.4} ${y + 1.4}Z`, { flat: true, fine: true });
  },
  frog(s, c = '#6cb84a') {
    const pale = C.mix(c, '#fffbd8', 0.72), deep = C.shade(c, 0.2);
    s.ground(0, 0, 54, 8);
    // Folded hind legs, then the body, then the arms in front of it.
    s.both(() => {
      s.path(deep, 'M-20 -40C-44 -46 -62 -28 -56 -8C-54 -2 -40 0 -26 -2Z');
      s.path(c, 'M-62 0C-62 -6 -54 -7 -48 -6C-40 -8 -30 -8 -26 -2C-28 2 -58 3 -62 0Z');
    });
    const body = smooth([0, -72, 24, -66, 36, -44, 34, -16, 18, -3, 0, -1, -18, -3, -34, -16, -36, -44, -24, -66], true);
    s.path(c, body);
    s.within(body, () => s.path(pale, smooth([0, -46, 20, -40, 23, -18, 10, 0, -10, 0, -23, -18, -20, -40], true), { bare: true }));
    s.both(() => {
      s.curve(c, 9, 'M-24 -34C-32 -24 -28 -12 -21 -5');
      for (const x of [-29, -22, -15]) s.oval(c, x, -2, 3.6, 3, { fine: true });
      s.oval(c, -19, -77, 14, 14);
    });
    const face = smooth([0, -84, 22, -82, 41, -66, 36, -50, 16, -42, 0, -40, -16, -42, -36, -50, -41, -66, -22, -82], true);
    s.path(c, face);
    s.within(face, () => { s.path(pale, 'M-44 -58Q0 -44 44 -58V-34H-44Z', { bare: true }); s.both(() => [[-6, -78, 3], [-13, -73, 2]].forEach(([x, y, r]) => s.oval(deep, x, y, r, r * 0.8, { flat: true, bare: true, op: 0.6 }))); });
    blush(s, 28, -58, 6);
    if (!s.asleep) s.both(() => s.oval('#fffdf0', -19, -79, 9.6, 10, { raw: true }));
    eyes(s, 19, -79, 6.6, { tall: 1.1 });
    s.curve(C.shade(c, 0.62), 1.8, 'M-31 -61Q0 -44 31 -61', { raw: !s.pic.m.line });
    for (const x of [-3.4, 3.4]) s.oval(C.shade(c, 0.6), x, -66, 1.1, 1.4, { flat: true, bare: true });
  },
  spider(s, c = '#4a4258') {
    const deep = C.shade(c, 0.3);
    s.ground(0, 0, 58, 6, 0.35);
    s.both(() => { for (const [a, b, x] of [[-86, -66, -70], [-74, -76, -56], [-62, -70, -38], [-48, -52, -22]]) s.curve(deep, 4, `M-14 -44C-24 ${a} ${x * 0.86} ${b - 14} ${x} -1`); });
    s.oval(c, 0, -62, 30, 28);
    if (!s.pic.m.line) for (const [x, y, r] of [[-12, -78, 4], [2, -83, 3.4], [14, -76, 3.8]]) s.oval(C.lit(c, 0.28), x, y, r, r * 0.8, { flat: true, bare: true });
    s.oval(c, 0, -37, 24, 21);
    blush(s, 15, -30, 4.6);
    for (const [x, y, r] of [[-9, -40, 7.4], [9, -40, 7.4], [-19, -49, 3.4], [19, -49, 3.4]]) {
      s.oval('#ffffff', x, y, r, r * 1.06, { raw: true });
      s.oval(DARK, x + r * 0.1, y + r * 0.16, r * 0.56, r * 0.62, { raw: true });
      s.oval('#ffffff', x - r * 0.16, y - r * 0.2, r * 0.2, r * 0.2, { raw: true, bare: true });
    }
    s.curve('#ffffff', 1.5, 'M-7 -25Q0 -19.5 7 -25', { raw: !s.pic.m.line });
    for (const x of [-3.4, 3.4]) s.path('#ffffff', `M${x - 1.5} -22.8H${x + 1.5}L${x} -18.6Z`, { raw: true, fine: true });
  },
  bat(s, c = '#5a4a72') {
    const deep = C.shade(c, 0.28);
    s.both(() => {
      s.path(deep, 'M-10 -60C-24 -84 -46 -92 -72 -86C-66 -78 -64 -68 -66 -56C-58 -62 -50 -60 -44 -50C-38 -58 -30 -56 -26 -44C-20 -50 -14 -48 -10 -40Z');
      for (const d of ['M-12 -58C-28 -74 -46 -72 -66 -56', 'M-12 -56C-26 -66 -36 -62 -44 -50']) s.curve(C.lit(deep, 0.25), 1.2, d, { op: 0.7 });
      s.path(c, 'M-15 -74C-19 -86 -18 -94 -14 -98C-8 -94 -4 -88 -3 -80Z');
    });
    s.oval(c, 0, -46, 15, 19);
    s.oval(C.lit(c, 0.25), 0, -42, 9, 12, { bare: true, flat: true });
    s.oval(c, 0, -69, 19, 16);
    blush(s, 12, -63, 4.4);
    if (!s.asleep) for (const x of [-7.4, 7.4]) s.oval('#fff6c8', x, -71, 5, 5.4, { raw: true });
    eyes(s, 7.4, -71, 3.2);
    s.curve('#2a2233', 1.2, 'M-5 -61Q0 -57.4 5 -61', { raw: true });
    for (const x of [-2.6, 2.6]) s.path('#ffffff', `M${x - 1.1} -59.8H${x + 1.1}L${x} -56.4Z`, { raw: true, fine: true });
  },
  snail(s, c = '#e09a63') {
    s.ground(0, 0, 50, 6);
    s.path('#f0d3a6', 'M-54 0C-40 -8 -20 -12 10 -14C26 -16 28 -36 36 -46C44 -54 58 -48 56 -34C54 -14 46 0 30 1Z');
    s.curve('#f0d3a6', 2.6, 'M42 -48L38 -64M50 -48L54 -64');
    for (const x of [38, 54]) s.oval('#2a2233', x, -66, 2.8, 2.8, { raw: true });
    s.oval(c, -6, -40, 32, 32);
    s.curve(C.shade(c, 0.35), 4, 'M-6 -40C-2 -46 6 -40 2 -32C-4 -22 -20 -28 -20 -42C-20 -60 2 -64 12 -52C20 -40 14 -20 0 -16');
    s.curve('#2a2233', 1.3, 'M53 -34Q48 -29 43 -32', { raw: true });
  },
};
// Seen from the side, moving
const crab = (s, c = '#e8543f') => {
  s.ground(0, 0, 46, 6);
  s.both(() => { for (const [x, y] of [[-46, 0], [-40, 0], [-32, 1]]) s.curve(C.shade(c, 0.12), 4, `M-20 -22Q${x + 2} -34 ${x} ${y - 1}`); s.curve(c, 6, 'M-26 -34Q-44 -44 -40 -58'); s.path(c, 'M-42 -56C-56 -62 -56 -82 -42 -88C-44 -80 -40 -76 -37 -74C-34 -78 -34 -84 -30 -88C-22 -78 -26 -62 -36 -56Z'); });
  s.path(c, smooth([0, -48, 24, -44, 36, -30, 26, -14, 0, -9, -26, -14, -36, -30, -24, -44], true));
  s.both(() => { s.curve(c, 3, 'M-9 -44V-56'); });
  eyes(s, 9, -60, 5, { tall: 1.05 });
  blush(s, 20, -28, 5);
  s.curve('#2a2233', 1.4, 'M-6 -25Q0 -19 6 -25', { raw: true });
};
drawn.crab = crab;

const CREATURES = { ...Object.fromEntries(Object.entries(PETS).map(([k, [base, make]]) => [k, (s, c = base, o = {}) => {
  // On its feet, seen from the side: the same animal, another picture.
  if (o.walking && (k === 'dog' || k === 'cat')) return standing(s, c, make(c));
  if (o.walking && FEET.has(k)) return walking(k, c)(s, c);
  (o.lying || s.asleep ? curled : sitting)(s, c, make(c));
}])), ...drawn, ...fourLegs, ...WILD };

// Who can be shown asleep, or lying down; the others only stand, sit or swim as they are drawn.
const CURL = new Set(Object.keys(PETS)), SLEEP = new Set([...CURL, 'owl', 'penguin', 'elephant', 'octopus', 'frog', 'bat']);

module.exports = { CREATURES, FEET, CURL, SLEEP, eyes, blush, under, smile, sitting };
