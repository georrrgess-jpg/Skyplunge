'use strict';
// What the large places share: people, trees, clouds, pipes and smooth lines.
const { oval } = require('./paint');
const n = (v) => Number(v.toFixed(1));
const many = (count, fn) => Array.from({ length: count }, (_, i) => fn(i, count));
const one = (p) => Object.assign(p, { oneway: true });
const W = 900, H = 430, L = -W / 2, T = -H / 2, R = W / 2, B = H / 2;
const all = `M${L} ${T}H${R}V${B}H${L}Z`;
/** A line of points as a soft curve through all of them. */
const soft = (P) => P.slice(1).reduce((d, q, i) => { const a = P[i - 1] || P[i], b = P[i], e = P[i + 2] || q; return `${d}C${n(b[0] + (q[0] - a[0]) / 6)} ${n(b[1] + (q[1] - a[1]) / 6)} ${n(q[0] - (e[0] - b[0]) / 6)} ${n(q[1] - (e[1] - b[1]) / 6)} ${q[0]} ${q[1]}`; }, `M${P[0].join(' ')}`);
/** A round pipe or vessel: shade below, colour, light above. */
const tube = (p, d, c, w) => p.l(d, 'ink', w + 3, 0.16).l(d, c, w).l(d, '#ffffff', w * 0.3, 0.3);
const other = (name) => ({ ...require('./figures-body'), ...require('./figures-nature') })[name][2];
/** A person, six and a half heads tall, feet at 0 0. */
function person(p, x, y, k, { skin = 'skin', hair = '#4a3428', top = 'blue', legs = 'navy', dress = false, back = false } = {}) {
  p.under(x, y, 30 * k, 6 * k, 0.32).g(x, y, k, 0, () => {
    p.f('M-13 -62L-11 -3H-1L1 -52L3 -3H13L14 -62Z', legs).q('M-13 -4H0V1H-15C-16 -2 -15 -4 -13 -4ZM2 -4H14C16 -4 17 -2 16 1H2Z', 'ink');
    if (dress) p.f('M-13 -100C-16 -76 -22 -50 -24 -36H24C22 -50 16 -76 13 -100Z', top);
    p.f('M-19 -100C-25 -92 -27 -72 -27 -56C-27 -52 -21 -52 -20 -56L-15 -84ZM19 -100C25 -92 27 -72 27 -56C27 -52 21 -52 20 -56L15 -84Z', top).c(-24, -52, 4.4, skin).c(24, -52, 4.4, skin);
    p.f('M-19 -101C-14 -106 14 -106 19 -101C18 -84 16 -74 16 -58H-16C-16 -74 -18 -84 -19 -101Z', top).q('M-6 -110H6V-101C3 -98 -3 -98 -6 -101Z', skin).d('M-6 -106C-3 -101 3 -101 6 -106V-102C3 -99 -3 -99 -6 -102Z', 0.16);
    p.e(0, -120, 11.5, 14, skin).q('M-12.5 -118C-15 -138 -4 -139 0 -138C8 -139 15 -134 12.5 -118C11 -126 6 -129 0 -129C-6 -129 -11 -126 -12.5 -118Z', hair);
    if (back) p.e(0, -122, 12.5, 14, hair);
  });
}
const tree = (p, x, y, k, c = 'moss') => p.under(x, y, 26 * k, 6 * k, 0.25).g(x, y, k, 0, () => p.f('M-4 0L-2 -40H3L5 0Z', 'bark').b(-12, -44, 18, c, 0.3).b(13, -46, 17, c, 0.3).b(0, -64, 22, c, 0.36));
const cloud = (p, x, y, k, o = 0.95) => p.g(x, y, k, 0, () => p.n('M-46 16A20 20 0 0 1 -38 -20A28 28 0 0 1 14 -32A24 24 0 0 1 48 -4A14 14 0 0 1 44 16Z', [['#ffffff', o], ['#dfe9f5', o]]));
const water = (p, y, deep, stops = ['#5cbcec', '#1f6fb5']) => p.n(`M${L} ${y}H${R}V${deep}H${L}Z`, stops);

/** Clouds, steam and smoke: round heads [x, y, r] in one white, their shade below them, no single balls. */
function puffs(p, heads, { light = '#ffffff', shade = '#c6d3e6', o } = {}) {
  p.f(heads.map(([x, y, r]) => oval(n(x + r * 0.06), n(y + r * 0.16), r, r)).join(''), shade, 0);
  p.els.at(-1).o = o;
  p.q(heads.map(([x, y, r]) => oval(x, n(y - r * 0.04), n(r * 0.92), n(r * 0.92))).join(''), light, o);
  return p.q(heads.filter((q, i) => i % 2 === 0).map(([x, y, r]) => oval(n(x + r * 0.2), n(y + r * 0.34), n(r * 0.5), n(r * 0.36))).join(''), shade, 0.35);
}

module.exports = { puffs, person, tree, cloud, water, tube, soft, many, one, other, n, W, H, L, T, R, B, all };
