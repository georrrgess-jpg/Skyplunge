'use strict';
// The air behind an explanation: light that falls in from the upper left, and far away, soft
// and pale, the place its topic belongs to. Never a sign, never a pattern: what stands in
// front must be the only thing that has edges. a, b and c are quiet colours of the world.
const { oval } = require('./paint');

const n = (v) => v.toFixed(1);
/** So far it goes on beyond the paper on both sides: a low or a wide board shows a little more than the paper. */
const ON = 320;
/** Rolling ground from side to side, high at `y`, with waves of `by`. */
const rolling = (y, by, W, H, r, count = 3) => {
  const step = (W + 80) / count;
  const from = n(y + by * r());
  let d = `M${-ON} ${from}H-40`;
  for (let k = 0; k < count; k++) d += `c${n(step * 0.34)} ${n(-by * (0.5 + r()))} ${n(step * 0.66)} ${n(by * (0.4 + r()))} ${n(step)} ${n(by * (r() - 0.5) * 0.7)}`;
  return `${d}H${W + ON}V${H}H${-ON}Z`;
};
/** Far mountains with one slope in the light. */
const ridge = (y, high, W, H, r, count) => {
  const step = (W + 120) / count, P = [[-60, y]];
  for (let k = 0; k < count; k++) P.push([-60 + step * (k + 0.38 + r() * 0.24), y - high * (0.45 + r() * 0.55)], [-60 + step * (k + 1), y - high * r() * 0.22]);
  return { d: `M${-ON} ${n(y)}L${P.map((q) => q.map(n).join(' ')).join('L')}H${W + ON}V${H}H${-ON}Z`, peaks: P.filter((_, k) => k % 2).map(([x, v], k) => [x, v, P[k * 2 + 2]]) };
};
/** Fades downwards into the paper. */
const mist = (p, d, c, o = 1, to = 0) => p.n(d, [[c, o], [c, to]]);
const blur = (p, x, y, r, c, o) => p.glow(x, y, r, c, o);

const BACK = {
  neutral(p, { W, H, t }) {
    const o = t.dark ? 0.16 : 0.09;
    blur(p, 60, 10, 420, t.colour(0), o); blur(p, W, H, 440, t.colour(1), o);
  },
  space(p, { W, H, a, b, c, r, t }) {
    const [x, y, z] = [t.colour(0), t.colour(1), t.colour(4)];
    blur(p, W * 0.86, 60, 360, x, 0.22); blur(p, W * 0.1, H * 0.86, 330, y, 0.16); blur(p, W * 0.5, H * 0.3, 260, z, 0.06);
    for (let k = 0; k < 90; k++) { const far = r(); p.c(r() * W, r() * H, 0.5 + far * far * 1.2, '#ffffff', Number((0.16 + far * far * 0.5).toFixed(2))); }
    const u = W * (0.7 + r() * 0.2);
    p.glow(u, H + 372, 452, y, 0.5).c(u, H + 372, 400, t.mix(t.paper, y, 0.16)).n(oval(u, H + 372, 400, 400), [[t.mix(t.paper, y, 0.34), 1], [t.paper, 1]]);
  },
  sea(p, { W, H, a, b, c, r, t }) {
    const sea = t.colour('blue'), o = t.dark ? 0.2 : 0.13;
    [[80, 60, 0.13], [250, 90, 0.1], [470, 60, 0.08], [690, 70, 0.06]].forEach(([x, w, k]) => mist(p, `M${x - 60} -10H${x + w - 60}L${x + w + 190} ${H - 90}H${x + 60}Z`, '#ffffff', t.dark ? k * 0.7 : k * 5));
    mist(p, `M${-ON} 0H${W + ON}V${H}H${-ON}Z`, sea, 0, o * 1.5);
    p.q(rolling(H - 62, 26, W, H, r), a, 0.55).q(rolling(H - 34, 20, W, H, r), a).q(rolling(H - 13, 10, W, H, r), b);
    for (let k = 0; k < 8; k++) blur(p, r() * W, 130 + r() * (H - 200), 6 + r() * 15, t.dark ? sea : '#ffffff', t.dark ? 0.22 : 0.7);
  },
  body(p, { W, H, a, b, c, r, t }) {
    const red = t.colour(0), warm = t.colour(3), o = t.dark ? 0.24 : 0.17;
    blur(p, W * 0.93, 40, 300, warm, o); blur(p, 40, H, 320, red, o); blur(p, W * 0.72, H + 40, 260, t.colour(5), o * 0.8);
    // Blood cells far out of focus.
    for (let k = 0; k < 9; k++) { const x = r() * W, y = k < 5 ? H - 10 - r() * 70 : r() * 130, s = 16 + r() * 30; p.g(x, y, 1, r() * 180, () => p.n(oval(0, 0, s, s * 0.62), [[red, o * 0.5], [red, o * 0.16]]).n(oval(0, 0, s * 0.46, s * 0.22), [[red, o * 0.5], [red, 0]])); }
  },
  earth(p, { W, H, a, b, c, r, t }) {
    const far = ridge(H - 18, 150, W, H, r, 4), near = ridge(H + 4, 100, W, H, r, 5), sky = t.colour('blue');
    mist(p, `M${-ON} 0H${W + ON}V${H * 0.62}H${-ON}Z`, sky, t.dark ? 0.16 : 0.12);
    p.n(far.d, [[t.mix(t.paper, a, 0.75), 1], [t.paper, 1]]);
    for (const [x, y, e] of far.peaks) mist(p, `M${n(x)} ${n(y)}L${n(e[0])} ${n(e[1])}V${H}L${n(x - 20)} ${H}Z`, t.shade, t.dark ? 0.2 : 0.045);
    p.n(near.d, [a, t.mix(t.paper, a, 0.35)]);
    for (const [x, y, e] of near.peaks) mist(p, `M${n(x)} ${n(y)}L${n(e[0])} ${n(e[1])}V${H}L${n(x - 14)} ${H}Z`, t.shade, t.dark ? 0.22 : 0.05);
  },
  nature(p, { W, H, a, b, c, r, t }) {
    const sun = t.colour('gold'), green = t.colour('green');
    blur(p, 90, 20, 380, sun, t.dark ? 0.16 : 0.26); blur(p, W, 90, 260, green, 0.12);
    p.n(rolling(H - 96, 46, W, H, r), [[t.mix(t.paper, a, 0.7), 1], [t.paper, 1]]).n(rolling(H - 58, 34, W, H, r), [a, t.mix(t.paper, a, 0.4)]).n(rolling(H - 24, 22, W, H, r), [b, t.mix(t.paper, a, 0.7)]);
    // Leaves close to the eye, out of focus.
    [[W + 26, -20, 224, 1.7], [W - 40, -34, 196, 1.3], [W + 30, 80, 256, 1.2]].forEach(([x, y, turn, k]) => p.g(x, y, k, turn + r() * 12, () => p.n('M0 0C-30 -24 -30 -66 0 -100C30 -66 30 -24 0 0Z', [[green, 0.05], [green, t.dark ? 0.26 : 0.17]])));
  },
  food(p, { W, H, a, b, c, r, t }) {
    const warm = t.colour(0), y = H - 58;
    blur(p, 60, 0, 380, t.colour('gold'), t.dark ? 0.14 : 0.24);
    for (let k = 0; k < 7; k++) blur(p, W * (0.3 + r() * 0.75), 20 + r() * 190, 26 + r() * 40, k % 2 ? warm : t.colour('gold'), t.dark ? 0.12 : 0.13);
    // A table top.
    p.n(`M${-ON} ${y}H${W + ON}V${H}H${-ON}Z`, [a, t.mix(t.paper, a, 0.55)]).R(-ON, y, W + 2 * ON, 2, 0, t.dark ? t.mix(t.paper, '#ffffff', 0.16) : '#ffffff', 0.8);
    for (let k = 0; k < 4; k++) p.l(`M${n(-20 + r() * 80)} ${n(y + 12 + k * 12)}C${n(W * 0.3)} ${n(y + 6 + k * 13)} ${n(W * 0.6)} ${n(y + 18 + k * 11)} ${W + 10} ${n(y + 10 + k * 12)}`, b, 1.2, 0.5);
  },
  music(p, { W, H, a, b, c, r, t }) {
    const o = t.dark ? 0.2 : 0.13;
    [[180, 0, 26], [520, 1, -8], [820, 2, -30]].forEach(([x, hue, lean], k) => mist(p, `M${x - 14} -10H${x + 14}L${x + lean * 9 + 150} ${H}H${x + lean * 9 - 150}Z`, t.colour(hue), o));
    p.n(oval(W / 2, H + 26, W * 0.62, 92), [[t.colour(0), o], [t.colour(0), 0]]);
  },
  sport(p, { W, H, a, b, r, t }) {
    const y = H - 70, green = t.colour('green');
    blur(p, 80, -20, 340, '#ffffff', t.dark ? 0.08 : 0.8); blur(p, W - 80, -20, 340, '#ffffff', t.dark ? 0.08 : 0.8);
    p.n(`M${-ON} ${y}H${W + ON}V${H}H${-ON}Z`, [[green, t.dark ? 0.26 : 0.2], [green, 0.08]]);
    for (let k = 0; k < 6; k++) p.q(`M${W / 2 + (k * 2 - 6) * 70} ${y}h70L${W / 2 + (k * 2 - 5) * 150} ${H}h-150Z`, green, 0.05);
    p.l(`M${-ON} ${y}H${W + ON}`, t.dark ? t.mix(t.paper, '#ffffff', 0.2) : '#ffffff', 2);
  },
  law(p, { W, H, a, b, c, t }) {
    // A hall of columns in the light.
    for (const [x, w, o] of [[-26, 92, 1], [104, 56, 0.55], [W - 66, 92, 1], [W - 160, 56, 0.55]]) {
      p.n(`M${x} 0H${x + w}V${H - 26}H${x}Z`, [[t.raised, 0.9 * o], [t.mix(t.paper, t.shade, 0.07), 0.9 * o]], { across: true });
      for (let k = 1; k < 5; k++) p.n(`M${n(x + (w * k) / 5 - 2)} 0h4V${H - 40}h-4Z`, [[t.shade, 0], [t.shade, 0.05 * o]]);
      p.R(x - 8, H - 42, w + 16, 16, 3, t.mix(t.paper, t.shade, t.dark ? 0.3 : 0.06), o);
    }
    p.n(`M${-ON} ${H - 26}H${W + ON}V${H}H${-ON}Z`, [a, t.paper]);
  },
  history(p, { W, H, a, b, c, r, t }) {
    const ink = t.shade, brown = t.colour('coral');
    blur(p, W * 0.42, H * 0.4, 560, '#ffffff', t.dark ? 0.05 : 0.5);
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) blur(p, x, y, 330, brown, t.dark ? 0.14 : 0.16);
    // A town of another age on the horizon.
    let d = `M${-ON} ${H}V${H - 34}`, x = -ON;
    while (x < W + ON) { const w = 26 + r() * 44, h = 24 + r() * 34, kind = r(); d += kind > 0.82 ? `V${n(H - h - 30)}l${n(w * 0.3)} -34l${n(w * 0.3)} 34V${n(H - h)}h${n(w * 0.4)}` : kind > 0.5 ? `V${n(H - h)}l${n(w / 2)} ${n(-w * 0.34)}l${n(w / 2)} ${n(w * 0.34)}` : `V${n(H - h)}h${n(w)}`; x += w; }
    p.n(`${d}V${H}Z`, [[t.mix(t.paper, a, 0.95), 1], [t.mix(t.paper, a, 0.35), 1]]);
  },
  money(p, { W, H, a, b, c, r, t }) {
    blur(p, 80, 0, 360, t.colour('gold'), t.dark ? 0.12 : 0.18); blur(p, W, H, 380, t.colour(0), t.dark ? 0.18 : 0.12);
    // A city by the water, in the haze.
    [[120, 0.5], [84, 1]].forEach(([high, o], row) => { for (let x = -ON - row * 24; x < W + ON; ) { const w = 34 + r() * 40, h = high * (0.35 + r() * 0.65); p.n(`M${n(x)} ${n(H - h)}h${n(w)}V${H}h${n(-w)}Z`, [[row ? a : t.mix(t.paper, a, 0.55), 1], [t.mix(t.paper, a, 0.2), 1]]); x += w + 3 + r() * 16; } });
  },
  tech(p, { W, H, a, b, c, r, t }) {
    const x = t.colour(0), y = t.colour(1), o = t.dark ? 0.24 : 0.16;
    blur(p, 40, 30, 380, x, o); blur(p, W, H, 420, y, o); blur(p, W * 0.94, 0, 220, t.colour(2), o * 0.7);
    // A floor that runs away to the horizon.
    const h = H - 74;
    for (let k = 0; k < 17; k++) { const u = (k - 8) / 8; p.n(`M${n(W / 2 + u * 640 - 0.6)} ${h}h1.2L${n(W / 2 + u * 1500 + 1.6)} ${H}h-3.2Z`, [[x, 0], [x, 0.2]]); }
    [0.12, 0.3, 0.56, 0.9].forEach((k) => p.R(-ON, h + k * 74, W + 2 * ON, 0.8 + k, 0, x, Number((0.04 + k * (t.dark ? 0.07 : 0.12)).toFixed(2))));
  },
  machines(p, { W, H, a, b, r, t }) {
    const x = t.colour(0), y = H - 66;
    blur(p, 60, 0, 460, '#ffffff', t.dark ? 0.1 : 0.9); blur(p, W, H * 0.5, 320, x, t.dark ? 0.22 : 0.1);
    p.n(`M${-ON} ${y}H${W + ON}V${H}H${-ON}Z`, [[t.mix(t.paper, t.shade, t.dark ? 0.24 : 0.05), 1], [t.mix(t.paper, x, 0.1), 1]]).R(-ON, y, W + 2 * ON, 1.6, 0, t.dark ? t.mix(t.paper, '#ffffff', 0.2) : '#ffffff', 0.9);
  },
  science(p, { W, H, a, b, c, r, t }) {
    const o = t.dark ? 0.26 : 0.15;
    blur(p, 70, 20, 360, t.colour(0), o); blur(p, W - 30, H - 20, 380, t.colour(1), o); blur(p, W - 60, 10, 200, t.colour(2), o * 0.7);
    for (let k = 0; k < 9; k++) { const x = r() * W, y = k < 5 ? H - r() * 90 : r() * 110, s = 8 + r() * 30; p.n(oval(x, y, s), [[t.colour(k % 3), o * 0.75], [t.colour(k % 3), o * 0.12]]); }
  },
  maths(p, { W, H, a, t }) {
    let d = '';
    for (let x = 24; x < W; x += 24) d += `M${x} 0V${H}`;
    for (let y = 24; y < H; y += 24) d += `M0 ${y}H${W}`;
    p.l(d, t.mix(t.paper, a, 0.4), 1);
    blur(p, W * 0.45, H * 0.45, 640, t.paper, 0.9); blur(p, 40, 0, 300, t.colour(0), 0.08); blur(p, W, H, 320, t.colour(2), 0.1);
  },
};

module.exports = { BACK };
