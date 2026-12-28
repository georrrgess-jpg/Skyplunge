'use strict';
// A raindrop as a ray of sunlight goes through it: in at the top, bent, thrown back at the far side, bent again and out at
// the bottom, each colour at an angle of its own. The ways are reckoned by the law of refraction and not drawn by hand; only
// the fan of the colours is opened wider than it is, as two degrees could not be seen. Made as in figures-nature.js.
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, n)), f = (v) => v.toFixed(1), at = (q) => q.map(f).join(' ');
const C = [150, -58], R = 122, N = 1.333, IN = 0.8;
const HUES = ['#e5484d', '#f0803c', '#f5c33f', '#4fae5a', '#3f86e0', '#4b4fc4', '#8a4fd0'];
/** One colour through the drop. @param n how strongly it is bent */
function through(n = N) {
  const i = Math.asin(IN), r = Math.asin(IN / n), chord = 2 * R * Math.cos(r), go = ([x, y], a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];
  const a = [C[0] - R * Math.cos(i), C[1] - R * IN], b = go(a, i - r, chord), c = go(b, i - r + Math.PI - 2 * r, chord);
  return [a, b, c];
}
const [A, B, D] = through(), OUT = (k) => { const a = Math.PI - (44 - k * 3.4) * (Math.PI / 180), d = 226 - Math.abs(k - 3) * 2; return [D[0] + Math.cos(a) * d, D[1] + Math.sin(a) * d]; };
const EYE = [-228, 150], SUN = [-330, -150];

// The drop as a whole stands for the place where the light turns round in it: so a story that says only "sunlight, raindrop,
// colours" still goes the way that the light goes.
const START = [SUN[0] + 10, SUN[1] + 6], IN_AT = [[SUN[0] + 60, A[1]], A];
const WAYS = [[START, ...IN_AT, B], [B, D, OUT(3.5)], [START, ...IN_AT], [A, B], [B, D], [D, OUT(3.5)], [B, D, OUT(3.5), EYE], [D, OUT(3.5), EYE], [OUT(3.5), EYE]].map((w) => Object.assign(w, { oneway: true }));

module.exports = {
  raindrop: [780, 420, (p) => {
    p.n('M-390 -186Q-390 -210 -366 -210H366Q390 -210 390 -186V186Q390 210 366 210H-366Q-390 210 -390 186Z', ['#8fb4dc', '#dcebf7']);
    p.glow(...SUN, 190, '#fff1b8', 0.95); p.b(...SUN, 34, 'amber');
    // Rain behind it, thin and far away.
    many(26, (i) => { const x = -370 + ((i * 137) % 740), y = -150 + ((i * 83) % 320); p.l(`M${x} ${y}l-3 22`, '#ffffff', 2.4, 0.42); });
    p.l(`M${SUN[0] + 40} ${f(A[1])}L${at(A)}`, '#ffffff', 13, 0.55).l(`M${SUN[0] + 40} ${f(A[1])}L${at(A)}`, '#fffdf2', 6);
    p.e(C[0], C[1], R + 5, R + 5, '#ffffff', 0.4).glow(C[0] - 20, C[1] - 20, R * 1.25, '#ffffff', 0.7);
    p.g(0, 0, 1, 0, () => p.c(C[0], C[1], R, '#9fd0ee', 0.72));
    p.o(C[0], C[1], R - 2, '#ffffff', 4, 0.8).o(C[0], C[1], R, '#4f8fbf', 2, 0.7);
    // Inside, the colours are apart by a hair only.
    HUES.forEach((c, k) => { const [a, b, d] = through(N + (k - 3) * 0.006), e = OUT(k); p.l(`M${at(a)}L${at(b)}L${at(d)}`, c, 3.2, 0.85); p.f(`M${at(D)}L${at(e)}L${at(OUT(k + 1))}Z`, c, { fill: c, o: 0.86 }); });
    p.l(`M${f(C[0] - R * 0.72)} ${f(C[1] - R * 0.44)}A${R * 0.86} ${R * 0.86} 0 0 1 ${f(C[0] - R * 0.3)} ${f(C[1] - R * 0.8)}`, '#ffffff', 8, 0.8);
    [A, B, D].forEach((q) => p.c(...q, 6, '#ffffff').o(...q, 6, '#2c6ca8', 2));
    p.g(0, 0, 1, 0, () => p.l(`M${SUN[0] + 60} ${f(A[1])}L${at(A)}`, 'amber', 4, 0.9, '10 14'), { how: 'flow', ms: 1500 });
    // Whoever stands there with the sun behind them sees it.
    p.g(EYE[0] - 46, EYE[1] + 6, 1, 0, () => { p.f('M-38 0Q0 -34 38 0Q0 34 -38 0Z', 'white').c(6, 0, 15, '#3f86e0').c(6, 0, 7, '#14202e').c(10, -5, 3.4, '#ffffff').l('M-38 0Q0 -34 38 0', '#5b4636', 4); });
  }, { 'red|longest': OUT(0.5), 'violet|purple|shortest|blue': OUT(6.2), 'eye|you\\b|observer|viewer|see': [EYE[0] - 46, EYE[1] + 6], 'sun|white|light in|incoming|light': [SUN[0] + 10, SUN[1] + 6], 'back|far side|bounce|reflect|mirror|throw': B, 'bend|refract|enter|goes in|front': A, 'exit|leaves|comes out|out\\b': D, 'rain ?drop|drop|water': B, 'colou?r|spectrum|rainbow|fan|bow': OUT(3.5) }, null, WAYS],
};
