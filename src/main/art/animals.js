'use strict';
// More animals. Those on four legs are built from their proportions, seen from
// the side and walking or standing: one skeleton, with the length of neck and
// leg, the head, horns and coat of each. 100 units high, feet at 0,0.
const C = require('./colour');
const { smooth, oval, f } = require('./pic');

const DARK = '#2a2233';
const plainFill = (s) => s.pic.m.line || s.pic.m.neon || s.pic.m.wash || s.pic.m.flat;

/** A limb, a neck or a tail: a line through points, each with half its width there. [x, y, w] */
function limb(p, { ends = 0.7 } = {}) {
  const left = [], right = [], N = p.length - 1;
  const way = (i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  p.forEach(([x, y, w], i) => {
    const [dx, dy] = way(i);
    left.push(x + dy * w, y - dx * w);
    right.unshift(x - dy * w, y + dx * w);
  });
  const [a, b] = [way(0), way(N)], [first, last] = [p[0], p[N]];
  return smooth([...left, last[0] + b[0] * last[2] * ends, last[1] + b[1] * last[2] * ends, ...right, first[0] - a[0] * first[2] * ends, first[1] - a[1] * first[2] * ends], true);
}

/** Locks of hair all round, each with a soft tip that hangs a little: a mane. */
function locks(x, y, rx, ry, n, long, from = 0) {
  const at = (a, k) => `${f(x + Math.cos(a) * (rx + k))} ${f(y + Math.sin(a) * (ry + k) + Math.max(0, k) * 0.3)}`, step = 6.2832 / n;
  let d = '';
  for (let i = 0; i < n; i++) { const a = (i + from) * step, tip = long * (0.8 + 0.4 * ((i * 0.618) % 1)), lean = Math.cos(a) * step * 0.22; d += `${i ? 'L' : 'M'}${at(a, 0)}Q${at(a + step * 0.12, tip * 0.75)} ${at(a + step * 0.5 + lean, tip)}Q${at(a + step * 0.92, tip * 0.7)} ${at(a + step, 0)}`; }
  return `${d}Z`;
}

/** A fleece: round tufts side by side along an oval. */
function fleece(x, y, rx, ry, n) {
  const p = Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * rx, y + Math.sin((i / n) * 6.2832) * ry]);
  return p.map(([a, b], i) => { const [c, d] = p[(i + 1) % n], r = f(Math.hypot(c - a, d - b) * 0.54); return `${i ? '' : `M${f(a)} ${f(b)}`}A${r} ${r} 0 0 1 ${f(c)} ${f(d)}`; }).join('') + 'Z';
}

/** One light over the whole animal, so that head, neck, body and legs are of one piece. */
function coat(s, c, top) {
  if (plainFill(s)) return {};
  const t = s.pic.tone(c, s.far), l = s.pic.light, x = 34 * s.side;
  return { fill: s.pic.linear([[0, C.lit(t, 0.36, l.light)], [0.38, t], [1, C.shade(t, 0.3, l.dark)]], { x1: x, y1: -top, x2: -x * 0.6, y2: 4, abs: true }) };
}

/** An eye from the side: dark, wet, with the light in it. */
function eye(s, x, y, r, { iris = null, asleep = s.asleep } = {}) {
  if (asleep) return s.curve(DARK, r * 0.5, `M${f(x - r)} ${f(y)}Q${f(x)} ${f(y + r)} ${f(x + r)} ${f(y)}`, { raw: true });
  if (iris) s.oval(iris, x, y, r, r * 1.08, { flat: true, fine: true });
  s.oval(DARK, x + (iris ? r * 0.12 : 0), y, r * (iris ? 0.6 : 1), r * (iris ? 0.78 : 1.12), { raw: true });
  s.oval('#ffffff', x - r * 0.28 * -s.side, y - r * 0.42, r * 0.36, r * 0.36, { raw: true, bare: true });
}
const blushAt = (s, x, y, r) => s.pic.m.line || s.pic.write(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.68)}" fill="${s.pic.radial([[0, '#ff7d8a', 0.42], [1, '#ff7d8a', 0]])}"/>`);
const shadeAt = (s, x, y, rx, ry, k = 0.4) => plainFill(s) || s.pic.write(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${s.pic.radial([[0, s.pic.light.dark, k], [0.6, s.pic.light.dark, k * 0.4], [1, s.pic.light.dark, 0]])}"/>`);

/**
 * An animal on four legs, looking to the right.
 * @param o back: height of the shoulders, long: half the length of the body, deep: of the body, legs: half their width,
 *   neck: [x, y] of the head from the shoulders, thick: of the neck at both ends, head: [length, depth, depth of the muzzle, angle],
 *   ears, horns, tail, feet, marks(s, whole, P), mane, pale: belly and muzzle, stride 0 to 1, sag: of the back
 */
function walker(s, coatColour, o) {
  const c = o.skin || coatColour; // under wool the skin has a colour of its own
  const { back = 62, long: L = 27, deep: D = 25, legs: w = 2.6, neck = [14, -16], thick = [9, 6], head: [hl, hd, md, ha] = [20, 12, 7, 0.35], sag = 1.5 } = o;
  const far = C.shade(c, 0.3), pale = o.pale || C.mix(c, '#fff6ea', 0.66), under = back - D, step = under * 0.24 * (o.stride ?? 0.8), top = back - neck[1] + 14, fill = coat(s, c, top), farFill = coat(s, far, top);
  const hx = L * 0.86 + neck[0], hy = -back + neck[1], cos = Math.cos(ha), sin = Math.sin(ha), P = (u, v) => [hx + u * cos - v * sin, hy + u * sin + v * cos], Q = (...n) => n.reduce((a, v, i) => (i % 2 ? [...a, ...P(n[i - 1], v)] : a), []);
  s.ground(2, 0, L * 1.5, 6);
  const foot = (x, y, dim) => {
    const k = o.feet || 'hoof', col = dim ? C.shade(o.feetColour || '#4a3a40', 0.2) : o.feetColour || '#4a3a40';
    if (k === 'hoof') s.path(col, `M${f(x - w * 1.15)} ${f(y - w * 1.9)}H${f(x + w * 1.05)}L${f(x + w * 1.75)} ${f(y)}H${f(x - w * 1.35)}Z`, { flat: true, fine: true });
    else if (k === 'paw') s.path(dim ? C.shade(o.feetColour || pale, 0.3) : o.feetColour || pale, `M${f(x - w * 1.5)} ${f(y)}C${f(x - w * 1.7)} ${f(y - w * 2)} ${f(x + w)} ${f(y - w * 2.4)} ${f(x + w * 2.3)} ${f(y - w * 0.9)}Q${f(x + w * 2.6)} ${f(y + 0.5)} ${f(x + w * 1.8)} ${f(y + 0.5)}Z`, { fine: true });
    else for (const t of [-0.75, 0, 0.75]) s.path('#f1e6d8', `M${f(x + t * w - w * 0.36)} ${f(y)}q${f(w * 0.36)} ${f(-w * 0.8)} ${f(w * 0.72)} 0Z`, { fine: true });
  };
  const leg = (hind, dir, dim) => {
    const at = hind ? -L * 0.82 : L * 0.72, x = at + (dim ? (hind ? 5 : -4) : 0), to = x + dir * step, lift = dir > 0 && !hind && o.lift ? under * 0.2 : 0, y = -lift, low = under > 14;
    const n = hind
      ? [[x + 1, -back + D * 0.5, D * 0.36], [x + L * 0.05, -under * 0.95, Math.min(D * 0.3, w * 2.5)], [to - (low ? w * 1.5 : 0), -under * 0.45, w * 1.12], [to, y - (low ? 6 : 3), w * 0.92], [to, y - w * 0.8, w]]
      : [[x, -back + D * 0.5, D * 0.27], [x + (lift ? 4 : 0), -under * 0.92, Math.min(D * 0.24, w * 1.9)], [x + (to - x) * 0.5 + (lift ? 7 : 0.8), -under * 0.46 - lift * 0.4, w * 1.08], [to, y - (low ? 6 : 3), w * 0.88], [to, y - w * 0.8, w]];
    s.path(dim ? far : c, limb(n), dim ? farFill : fill);
    if (o.socks) s.path(dim ? C.shade(o.socks, 0.25) : o.socks, limb([[to, y - under * 0.3, w * 1.02], [to, y - (low ? 6 : 3), w * 0.95], [to, y - w * 0.8, w]]), { fine: true, bare: true });
    foot(to, y, dim);
  };
  const tail = (o.tail || TAIL.none), root = [-L * 1.1, -back + D * 0.24];
  if (!tail.over) tail(s, root, c, o, fill);
  leg(true, 1, true);
  leg(false, -1, true);
  leg(true, -0.8, false);
  if (o.behind) o.behind(s, P, c);
  // The ear on the far side and the horns stand behind the head.
  const ear = (dim) => (EAR[o.ears || 'leaf'])(s, dim ? far : c, P, hd, dim, C.mix('#efa9a4', c, 0.25));
  ear(true);
  if (o.horns) o.horns(s, P, hd, true);
  const bodyD = smooth([-L, -back + 2, -L * 0.4, -back + sag, L * 0.35, -back + sag * 0.7, L * 0.85, -back - 1 - (o.hump || 0), L * 1.12, -back + D * 0.36, L, -back + D * 0.85, L * 0.3, -back + D * 1.03, -L * 0.4, -back + D * 0.94, -L * 0.95, -back + D * 0.82, -L * 1.19, -back + D * 0.42], true);
  const mid = o.bend || [neck[0] * 0.42, neck[1] * 0.55];
  const neckD = limb([[L * 0.62, -back + D * 0.44, D * 0.42], [L * 0.8, -back + Math.max(D * 0.08, thick[0] * 0.78), thick[0]], [L * 0.86 + mid[0], -back + mid[1], (thick[0] + thick[1]) / 2], [...P(hl * 0.06, hd * 0.05), thick[1]]]);
  const headD = smooth(Q(-hd * 0.3, -hd * 0.2, hl * 0.12, -hd * 0.52, hl * 0.42, -hd * 0.42, hl * 0.74, -md * 0.52, hl * 0.96, -md * 0.42, hl * 1.03, md * 0.05, hl * 0.92, md * 0.5, hl * 0.6, md * 0.62, hl * 0.3, hd * 0.55, 0, hd * 0.5, -hd * 0.34, hd * 0.2), true);
  const whole = bodyD + neckD + headD;
  if (!o.wool) s.path(c, bodyD, fill);
  // With a pen, body and neck get one outline: both are drawn, then what lies between them is filled again.
  if (s.pic.m.line || s.pic.m.neon) s.path(c, neckD, fill), o.wool || s.path(c, bodyD, { ...fill, bare: true });
  s.path(c, neckD, { ...fill, bare: true });
  leg(false, 1, false);
  o.wool?.(s, L, D, back, coatColour); // over the neck and the tops of the legs
  o.ruff?.(s, P, c);
  s.path(c, headD, fill);
  if (!s.pic.m.line) s.within(whole, () => {
    if (o.belly !== false) s.path(pale, smooth([-L * 1.1, -back + D * 0.86, 0, -back + D * 0.8, L * 0.9, -back + D * 0.78, L * 1.3, -back + D * 1.3, -L * 1.2, -back + D * 1.3], true), { flat: true, bare: true, op: 0.85 });
    if (o.throat) s.path(pale, limb([[L * 1.08, -back + D * 0.5, 4], [L * 0.98 + mid[0], -back + mid[1] + 3, 3.4], [...P(hl * 0.3, hd * 0.7), 3.6]]), { flat: true, bare: true, op: 0.9 });
    o.marks?.(s, P, { L, D, back, hl, hd, md });
    // Shade under the jaw and behind the foreleg sets the parts apart.
    shadeAt(s, ...P(hl * 0.05, hd * 0.95), hd * 0.7, hd * 0.34, 0.26);
    shadeAt(s, L * 0.42, -back + D * 0.8, 7, D * 0.42, 0.15);
    shadeAt(s, -L * 0.42, -back + D * 0.86, 9, D * 0.34, 0.13);
  });
  else o.marks?.(s, P, { L, D, back, hl, hd, md });
  if (o.mane) o.mane(s, P, { L, D, back, neck, mid, hl, hd, thick }, c);
  if (o.muzzle !== false) s.path(o.muzzle || pale, smooth(Q(hl * 0.68, -md * 0.3, hl * 0.95, -md * 0.4, hl * 1.03, md * 0.05, hl * 0.92, md * 0.5, hl * 0.62, md * 0.55), true), { flat: true, bare: true });
  if (o.face) o.face(s, P, { hl, hd, md }, c);
  if (o.snout) o.snout(s, P, { hl, hd, md }, c);
  else {
    const [nx, ny] = P(hl * 0.97, -md * 0.18);
    s.oval(o.nose || C.shade(c, 0.7), nx, ny, o.noseSize || 1.5, (o.noseSize || 1.5) * 0.8, { raw: true });
    const a = P(hl * 0.96, md * 0.22), b = P(hl * 0.78, md * 0.34), m = P(hl * 0.86, md * 0.46);
    s.curve(C.shade(c, 0.6), 0.9, `M${f(a[0])} ${f(a[1])}Q${f(m[0])} ${f(m[1])} ${f(b[0])} ${f(b[1])}`, { raw: !s.pic.m.line });
  }
  blushAt(s, ...P(hl * 0.42, hd * 0.22), hd * 0.3);
  eye(s, ...P(hl * 0.34, -hd * 0.14), o.eye || 2.3, { iris: o.iris });
  ear(false);
  if (o.horns) o.horns(s, P, hd, false);
  if (tail.over) tail(s, root, c, o, fill);
}

const EAR = {
  leaf: (s, c, P, hd, dim, inner) => { const [x, y] = P(dim ? 2.4 : -0.6, -hd * 0.42), t = dim ? 14 : -38; s.turn(t, x, y, () => { s.path(c, `M${f(x - 2.4)} ${f(y + 1)}C${f(x - 5)} ${f(y - 7)} ${f(x - 2)} ${f(y - 12)} ${f(x)} ${f(y - 14)}C${f(x + 3.4)} ${f(y - 10)} ${f(x + 4)} ${f(y - 4)} ${f(x + 2.4)} ${f(y + 1)}Z`, { fine: true }); if (!dim) s.path(inner, `M${f(x - 1)} ${f(y - 1)}C${f(x - 2.4)} ${f(y - 6)} ${f(x - 1)} ${f(y - 9)} ${f(x)} ${f(y - 11)}C${f(x + 1.8)} ${f(y - 8)} ${f(x + 2)} ${f(y - 4)} ${f(x + 1)} ${f(y - 1)}Z`, { flat: true, bare: true }); }); },
  point: (s, c, P, hd, dim, inner) => { const [x, y] = P(dim ? 3 : -0.4, -hd * 0.4); s.path(c, `M${f(x - 3.6)} ${f(y + 1.6)}L${f(x - 2)} ${f(y - 9.6)}Q${f(x + 2.6)} ${f(y - 6)} ${f(x + 4)} ${f(y + 1)}Z`, { fine: true }); if (!dim) s.path(inner, `M${f(x - 1.8)} ${f(y)}L${f(x - 1.2)} ${f(y - 6.4)}Q${f(x + 1.4)} ${f(y - 4)} ${f(x + 2)} ${f(y)}Z`, { flat: true, bare: true }); },
  round: (s, c, P, hd, dim, inner) => { const [x, y] = P(dim ? 2.6 : -1.6, -hd * 0.56); s.oval(c, x, y, 3.7, 3.7, { fine: true }); if (!dim) s.oval(inner, x + 0.2, y + 0.3, 2, 2, { flat: true, bare: true }); },
  flop: (s, c, P, hd, dim) => { if (dim) return; const [x, y] = P(0, -hd * 0.42); s.path(C.shade(c, 0.24), `M${f(x - 2)} ${f(y - 1)}C${f(x + 4)} ${f(y - 1.6)} ${f(x + 4.4)} ${f(y + 7)} ${f(x + 1)} ${f(y + 13)}C${f(x - 3)} ${f(y + 15)} ${f(x - 6)} ${f(y + 9)} ${f(x - 5)} ${f(y + 3)}Z`, { fine: true }); },
  side: (s, c, P, hd, dim, inner) => { if (dim) return; const [x, y] = P(-1.4, -hd * 0.3); s.path(c, `M${f(x + 1)} ${f(y - 1.6)}C${f(x - 6)} ${f(y - 4)} ${f(x - 11)} ${f(y)} ${f(x - 11)} ${f(y + 3)}C${f(x - 7)} ${f(y + 5)} ${f(x - 2)} ${f(y + 4)} ${f(x + 1)} ${f(y + 1.6)}Z`, { fine: true }); s.path(inner, `M${f(x - 1)} ${f(y)}C${f(x - 5)} ${f(y - 1.6)} ${f(x - 8)} ${f(y + 0.6)} ${f(x - 9)} ${f(y + 2.4)}C${f(x - 6)} ${f(y + 3)} ${f(x - 3)} ${f(y + 2)} ${f(x - 1)} ${f(y)}Z`, { flat: true, bare: true }); },
  tiny: (s, c, P, hd, dim) => { const [x, y] = P(dim ? 2.4 : -1, -hd * 0.5); s.oval(c, x, y, 2.4, 2.8, { fine: true }); },
};
const TAIL = {
  none: () => {},
  flag: (s, [x, y], c, o) => s.path(o.pale || '#fff6ea', limb([[x + 4, y, 2.6], [x - 3, y + 3, 3], [x - 5, y + 9, 1.4]]), { fine: true }),
  tuft: (s, [x, y], c, o) => { s.path(c, limb([[x + 5, y, 2], [x - 4, y + 5, 1.6], [x - 6, y + 17, 1.1], [x - 4, y + 25, 1]]), { fine: true }); s.path(o.tuft || C.shade(c, 0.55), limb([[x - 5, y + 23, 1.2], [x - 4, y + 29, 2.8], [x - 5.6, y + 36, 0.7]]), { fine: true }); },
  bushy: (s, [x, y], c, o, fill) => { const n = [[x + 6, y + 1, 3], [x - 7, y + 5, 5], [x - 18, y + 14, 6.6], [x - 30, y + 17, 3.6], [x - 36, y + 15, 0.7]]; s.path(c, limb(n), fill); if (o.tip) s.path(o.tip, limb([[x - 24, y + 16.4, 5.4], [x - 30, y + 17, 3.8], [x - 36, y + 15, 0.7]], { ends: 0.2 }), { bare: true }); },
  thin: (s, [x, y], c, o, fill) => s.path(o.tailColour || c, limb([[x + 6, y + 1, 3], [x - 8, y + 6, 2.6], [x - 19, y + 1, 2.4], [x - 24, y - 12, 2.3], [x - 18, y - 22, 2]]), fill),
  lion: (s, [x, y], c, o, fill) => { s.path(c, limb([[x + 6, y + 1, 2.4], [x - 8, y + 9, 1.8], [x - 19, y + 6, 1.6], [x - 25, y - 6, 1.5]]), fill); s.path(o.tuft, limb([[x - 24, y - 4, 1.6], [x - 27, y - 11, 3.8], [x - 25, y - 18, 0.8]]), { fine: true }); },
  dog: (s, [x, y], c, o, fill) => s.path(c, limb([[x + 6, y + 2, 3.4], [x - 5, y - 3, 3.2], [x - 12, y - 14, 2.6], [x - 11, y - 24, 1.1]]), fill),
  puff: (s, [x, y], c) => s.oval(C.lit(c, 0.3), x - 1, y + 3, 5, 5.4),
  short: (s, [x, y], c, o, fill) => s.path(c, limb([[x + 5, y, 2.2], [x - 4, y + 3, 1.6], [x - 6.5, y + 11, 1.1]]), fill),
};

const antlers = (c, big) => (s, P, hd, far) => {
  const [x, y] = P(far ? 2 : -0.4, -hd * 0.5), k = big ? 1.35 : 1, col = far ? C.shade(c, 0.24) : c, t = (d) => s.pic.group(`transform="translate(${f(x)} ${f(y)}) scale(${f(far ? k * 0.95 : -k)} ${f(k)}) ${far ? '' : 'rotate(-6)'}"`, () => s.curve(col, 1.8 / k ** 0.4, d));
  t('M0 1C-1 -8 9 -9 10 -20C10.4 -25 8 -28 7 -30M2.2 -7.4Q-2 -11 -2.4 -16M9 -14Q15 -16 16 -23M10 -21Q5 -23 3 -28');
};
/** A moose carries wide shovels with fingers along the rim, not branches. */
const shovels = (c) => (s, P, hd, far) => {
  const [x, y] = P(far ? 2 : -0.4, -hd * 0.42), col = far ? C.shade(c, 0.24) : c;
  s.pic.group(`transform="translate(${f(x)} ${f(y)}) scale(${far ? 0.92 : -1} ${far ? 0.94 : 1})"`, () => {
    s.path(col, 'M-1.2 1C1 -3 5 -4 8 -6C9 -10 7.4 -14 5.6 -17.6Q8.6 -16.6 10.6 -13.4C11 -17 10.4 -21 9.4 -24.4Q13 -22 14.6 -17.6C15.8 -21 16.2 -24.4 16 -27.6Q19.4 -24 19.8 -18.6C21.8 -21 23.2 -23.6 24 -26.4Q26 -21.6 24.6 -16.4C27 -17.4 29 -19 30.6 -21Q31 -14.6 26.4 -9.4C21 -3.6 14 -2 8.6 -2.6C5.6 -1.4 2.4 0.8 1 3Z', { fine: true });
    if (!s.pic.m.line) s.curve(C.shade(col, 0.2), 0.9, 'M10 -6Q15 -8 18 -14M13 -5Q20 -7 23 -13', { op: 0.6 });
  });
};
/** The flap of skin under a moose's throat. */
const bell = (s, P, { hl, hd }, c) => { const [x, y] = P(hl * 0.12, hd * 0.52); s.path(C.shade(c, 0.12), limb([[x, y, 2.6], [x - 1, y + 6, 2.2], [x - 0.4, y + 12, 0.6]]), { fine: true }); };
const horn = (c, d, w = 3) => (s, P, hd, far) => { const [x, y] = P(far ? 2.4 : 0, -hd * 0.5); s.pic.group(`transform="translate(${f(x)} ${f(y)})"`, () => { s.path(far ? C.shade(c, 0.25) : c, limb(d.map(([a, b], i) => [a, b, w * (1 - i / d.length) + 0.4])), { fine: true }); }); };
const patches = (c, r, rows) => (s, P, { L, D, back }) => {
  // Laid out by the golden angle: no two alike, and no gaps.
  const put = (x, y, q, k) => { const n = []; for (let i = 0; i < 6; i++) { const a = i * 1.047 + k, e = q * (0.8 + 0.36 * (((k * 7.3 + i * 2.7) % 1))); n.push(x + Math.cos(a) * e, y + Math.sin(a) * e * 0.92); } s.blob(c, n, { flat: true, bare: true, tight: 0.55 }); };
  for (let v = 0, k = 0; v < rows; v++) for (let u = 0; u < 7; u++, k++) put(-L * 1.12 + (u + (v % 2) / 2) * L * 0.37, -back + D * (0.14 + v * 0.3), r, k * 2.4);
  const [hx, hy] = P(0, 0), x0 = L * 0.72, y0 = -back + 2;
  const N = Math.round(Math.hypot(hx - x0, hy - y0) / (r * 1.7));
  for (let i = 0; i < N; i++) for (const e of [-1, 1]) put(x0 + ((hx - x0) * (i + 0.3)) / N + e * r * 0.92, y0 + ((hy - y0) * (i + 0.2 + e * 0.22)) / N, r * (0.86 - 0.3 * (i / N)), i * 1.9 + e);
};
const zebra = (s, P, { L, D, back, hl, hd }) => {
  const c = '#2f2a36';
  for (let i = 0; i < 9; i++) { const x = -L * 1.02 + i * L * 0.25, k = i / 8; s.path(c, `M${f(x - 1.6)} ${f(-back - 3)}Q${f(x + 5 - k * 3)} ${f(-back + D * 0.4)} ${f(x + 1)} ${f(-back + D * (0.84 - 0.06 * (i % 2)))}Q${f(x + 8 - k * 3)} ${f(-back + D * 0.4)} ${f(x + 2.4)} ${f(-back - 3)}Z`, { flat: true, bare: true }); }
  const [hx, hy] = P(0, 0), x0 = L * 0.8, y0 = -back + D * 0.1, a = Math.atan2(hy - y0, hx - x0);
  for (let i = 0; i < 7; i++) { const t = i / 6.4, x = x0 + (hx - x0) * t, y = y0 + (hy - y0) * t, r = 13 - 4 * t, nx = -Math.sin(a) * r, ny = Math.cos(a) * r, w = 1.5 - 0.3 * t; s.path(c, `M${f(x - nx - w)} ${f(y - ny + w)}Q${f(x + 2)} ${f(y - 2)} ${f(x + nx)} ${f(y + ny)}Q${f(x + 2 + w * 2)} ${f(y - 2 - w)} ${f(x - nx + w)} ${f(y - ny - w)}Z`, { flat: true, bare: true }); }
  for (let i = 0; i < 4; i++) { const [a1, b1] = P(hl * (0.3 + i * 0.13), -hd * 0.6), [a2, b2] = P(hl * (0.34 + i * 0.12), hd * 0.04 - i * 0.4); s.curve(c, 1.1, `M${f(a1)} ${f(b1)}L${f(a2)} ${f(b2)}`, { op: 0.9 }); }
};
const spots = (c, r = 1.7) => (s, P, { L, D, back }) => { for (let i = 0; i < 70; i++) { const x = -L * 1.12 + ((i * 0.7549) % 1) * L * 2.5, y = -back - 12 + ((i * 0.5698) % 1) * (D * 0.82 + 12); s.oval(c, x, y, r * (0.7 + (i % 3) * 0.2), r * 0.8, { flat: true, bare: true }); } };
const stripesOn = (c) => (s, P, { L, D, back, hl, hd }) => {
  for (let i = 0; i < 8; i++) { const x = -L + i * L * 0.27; s.path(c, `M${f(x - 1.8)} ${f(-back - 4)}Q${f(x + 4)} ${f(-back + D * 0.26)} ${f(x)} ${f(-back + D * (i % 2 ? 0.62 : 0.5))}Q${f(x + 6.4)} ${f(-back + D * 0.26)} ${f(x + 2)} ${f(-back - 4)}Z`, { flat: true, bare: true }); }
  for (const u of [0.02, 0.14]) { const [x, y] = P(hl * u, -hd * 0.62), [a, b] = P(hl * (u + 0.05), -hd * 0.16); s.curve(c, 1.3, `M${f(x)} ${f(y)}L${f(a)} ${f(b)}`); }
};
const crest = (c, h) => (s, P, { L, back, mid, thick }) => {
  const [x, y] = P(-1, -4), n = [[L * 0.6, -back - 0.5, h * 0.5], [L * 0.8 + mid[0] * 0.4 - thick[0] * 0.75, -back + mid[1] * 0.45, h], [L * 0.86 + mid[0] - thick[1] * 1.05, -back + mid[1] * 1.1, h], [x + 1, y - 0.6, h * 0.8], [...P(4, -8.4), h * 0.4]];
  s.path(c, limb(n), { fine: true });
};
const nostril = (s, P, { hl, md }, c) => { const [x, y] = P(hl * 0.9, -md * 0.22), [a, b] = P(hl * 0.96, md * 0.3), [d, e] = P(hl * 0.6, md * 0.36); s.oval(C.shade(c, 0.6), x, y, 1.3, 1, { flat: true, bare: true }); s.curve(C.shade(c, 0.55), 1, `M${f(a)} ${f(b)}Q${f((a + d) / 2)} ${f((b + e) / 2 + 2)} ${f(d)} ${f(e)}`); };
const whisk = (s, P, { hl, md }) => { for (const v of [-0.1, 0.12, 0.34]) { const [x, y] = P(hl * 0.8, md * v), [a, b] = P(hl * 0.55, md * (v * 2.6 + 0.5)); s.curve('#ffffff', 0.45, `M${f(x)} ${f(y)}L${f(a)} ${f(b)}`, { op: 0.8 }); } };
const lionMane = (c) => (s, P, { hd }) => {
  const [x, y] = P(-3, hd * 0.3);
  s.path(C.shade(c, 0.16), locks(x - 2, y + 2, 13, 14.5, 15, 5));
  s.path(C.lit(c, 0.12), locks(x - 1, y + 1, 10, 11, 13, 4.4, 0.5), { bare: true });
  s.path('#d98a42', locks(x, y, 7, 8, 11, 3.6), { bare: true });
};

// [colour, proportions]. Numbers were set by eye against photographs' proportions, not measured from any one picture.
const FOUR = {
  deer: ['#b97b48', (c) => ({ back: 58, long: 25, deep: 21, legs: 1.75, neck: [12, -21], thick: [7, 4.4], head: [16, 10, 5.4, 0.42], ears: 'leaf', horns: antlers('#8a6a4c'), tail: TAIL.flag, throat: true, pale: '#f8ead6', noseSize: 1.6, nose: '#33262c', lift: true, marks: (s, P, { L, back, D }) => { for (const [x, y] of [[-0.9, 0.2], [-0.6, 0.12], [-0.35, 0.28], [-0.7, 0.42], [-0.1, 0.14], [0.12, 0.3], [-0.24, 0.48]]) s.oval('#fbeedb', x * L, -back + y * D, 1.2, 1, { flat: true, bare: true, op: 0.85 }); } })],
  reindeer: ['#93705a', () => ({ back: 58, long: 26, deep: 23, legs: 2.1, neck: [15, -13], thick: [9, 6], head: [17, 11, 7, 0.36], ears: 'side', horns: antlers('#c9ab84', true), tail: TAIL.flag, throat: true, pale: '#f3e8da', nose: '#d9443f', noseSize: 2.5, socks: '#6a4f41' })],
  moose: ['#6a4c3b', (c) => ({ back: 66, long: 27, deep: 27, legs: 2.3, hump: 4, neck: [14, -9], thick: [10, 7], head: [25, 12, 10.6, 0.5], ears: 'side', horns: shovels('#d3b689'), face: bell, tail: TAIL.short, pale: '#a58a76', socks: '#a58a76', belly: false })],
  giraffe: ['#f0c67c', (c) => ({ back: 53, long: 19, deep: 18, legs: 1.8, neck: [15, -37], bend: [7, -19], thick: [6.4, 3.7], head: [14, 8.4, 5, 0.42], sag: 1, ears: 'side', tail: TAIL.tuft, stride: 0.6, eye: 2, belly: false, pale: '#fbe9c8', marks: patches('#b8733a', 3.5, 3), mane: crest('#a5622f', 1.3), horns: (s, P, hd, far) => { const [x, y] = P(far ? 2.6 : 0.4, -hd * 0.46); s.curve(c, 1.7, `M${f(x)} ${f(y)}L${f(x - 1)} ${f(y - 6)}`); s.oval('#5b3a2c', x - 1.1, y - 6.6, 1.5, 1.4, { fine: true }); } })],
  zebra: ['#fbf8f4', () => ({ back: 62, long: 27, deep: 25, legs: 2.3, neck: [14, -19], thick: [9.4, 6], head: [20, 12, 7.4, 0.5], ears: 'leaf', tail: TAIL.tuft, tuft: '#2f2a36', belly: false, pale: '#fbf8f4', muzzle: '#4a4450', nose: '#1e1a22', marks: zebra, mane: crest('#2f2a36', 2.2) })],
  donkey: ['#9c948f', () => ({ back: 60, long: 26, deep: 24, legs: 2.3, neck: [13, -15], thick: [9, 6.4], head: [21, 12.4, 8, 0.52], ears: 'leaf', tail: TAIL.tuft, pale: '#f0ebe3', mane: crest('#4f474c', 1.8) })],
  goat: ['#f3eee6', () => ({ back: 58, long: 26, deep: 25, legs: 2.1, neck: [12, -16], thick: [8.4, 6], head: [16, 11, 7, 0.4], ears: 'side', horns: horn('#a08a70', [[0, 0], [-3, -8], [-9, -13], [-16, -13]], 2.6), tail: TAIL.short, face: (s, P, { hl, md }, c) => { const [x, y] = P(hl * 0.66, md * 0.5); s.path(C.shade(c, 0.1), limb([[x, y, 1.8], [x - 0.6, y + 6, 1.5], [x - 2, y + 12, 0.4]]), { fine: true }); } })],
  sheep: ['#fbf6ee', () => ({ back: 54, long: 24, deep: 27, legs: 2.3, neck: [13, -3], thick: [8, 6], head: [16, 11.4, 7.6, 0.55], stride: 0.3, ears: 'side', skin: '#574a50', belly: false, muzzle: false, nose: '#2b2429', feetColour: '#2f272b', eye: 2.1, iris: '#e9c46a', wool: (s, L, D, back, c) => {
    s.path(c, fleece(-1, -back + D * 0.46, L * 1.3, D * 0.72, 15), coat(s, c, back + 6));
    if (!s.pic.m.line) for (let i = 0; i < 15; i++) { const a = i * 2.4, r = Math.sqrt((i + 0.6) / 16), x = Math.cos(a) * L * r * 1.08, y = -back + D * 0.46 + Math.sin(a) * D * 0.56 * r; s.curve(C.shade(c, 0.2), 1, `M${f(x - 3.4)} ${f(y)}a3.4 3.4 0 1 1 6 1.6`, { op: 0.45 }); }
  }, face: (s, P, { hd }) => { const [x, y] = P(0.4, -hd * 0.5); s.path('#fbf6ee', fleece(x, y - 0.6, 5, 3.4, 7), { fine: true }); } })],
  camel: ['#d3a366', (c) => ({ back: 58, long: 24, deep: 21, legs: 2, neck: [22, -21], bend: [15, 2], thick: [7.4, 4.4], head: [15, 9.4, 6.6, 0.2], ears: 'tiny', tail: TAIL.tuft, eye: 2.1, behind: (s, P, col) => s.path(col, 'M-19 -52C-17 -66 -11 -80 -4 -80C2 -80 3 -70 7 -68C10 -78 15 -81 19 -76C24 -70 24 -58 26 -50Z', coat(s, col, 90)) })],
  llama: ['#f0e2cc', (c) => ({ back: 50, long: 22, deep: 23, legs: 2.3, neck: [7, -34], bend: [5, -17], thick: [7.6, 5.4], head: [14, 10.6, 6.6, 0.12], ears: 'point', tail: TAIL.puff, stride: 0.4, pale: '#fff8ec' })],
  bull: ['#7c4a34', (c) => ({ back: 64, long: 28, deep: 30, legs: 3, hump: 5, neck: [14, -3], thick: [13, 9], head: [18, 15, 9.6, 0.5], ears: 'side', horns: horn('#efe3cb', [[-1, 0], [5, -3], [9, -9], [7, -15]], 2.5), tail: TAIL.tuft, muzzle: '#e6c3a4', belly: false, noseSize: 1.8 })],
  hippo: ['#9a8fa3', (c) => ({ back: 58, long: 33, deep: 42, legs: 5.4, neck: [12, 10], thick: [18, 15], head: [28, 22, 21, 0.12], sag: -2, feet: 'toes', ears: 'tiny', tail: TAIL.short, stride: 0.5, pale: '#e7c5c4', muzzle: false, eye: 2.5, snout: (s, P, { hl, md }) => { for (const u of [0.86, 0.72]) { const [x, y] = P(hl * u, -md * 0.42); s.oval('#5a4f66', x, y, 1.7, 1.2, { flat: true, bare: true }); } const a = P(hl * 0.98, md * 0.14), b = P(hl * 0.36, md * 0.3), m = P(hl * 0.7, md * 0.44); s.curve('#5a4f66', 1.3, `M${f(a[0])} ${f(a[1])}Q${f(m[0])} ${f(m[1])} ${f(b[0])} ${f(b[1])}`); } })],
  rhino: ['#a3a3ab', (c) => ({ back: 62, long: 33, deep: 37, legs: 5, hump: 4, neck: [15, 8], thick: [16, 12], head: [26, 17, 12, 0.34], feet: 'toes', ears: 'leaf', tail: TAIL.short, stride: 0.5, belly: false, muzzle: false, pale: '#d3d2d8', snout: (s, P, k, col) => { for (const [u, h, w] of [[0.9, 17, 4], [0.64, 8, 3]]) { const [x, y] = P(k.hl * u, -k.md * 0.4); s.path('#e6ddcf', `M${f(x - w)} ${f(y + 1.6)}Q${f(x - 0.6)} ${f(y - h * 0.5)} ${f(x + w * 0.9)} ${f(y - h)}Q${f(x + w * 1.3)} ${f(y - h * 0.4)} ${f(x + w * 0.8)} ${f(y + 2.4)}Z`, { fine: true }); } nostril(s, P, k, col); }, marks: (s, P, { L, D, back }) => { for (const x of [-0.5, 0.52]) s.curve('#6f6e7b', 1.3, `M${f(x * L)} ${f(-back + 2)}Q${f(x * L + 4)} ${f(-back + D * 0.5)} ${f(x * L - 1)} ${f(-back + D * 0.92)}`, { op: 0.55 }); } })],
  boar: ['#6f5648', () => ({ back: 58, long: 29, deep: 32, legs: 2.5, hump: 5, neck: [13, 6], thick: [14, 9], head: [23, 15, 8.4, 0.34], ears: 'point', tail: TAIL.short, pale: '#a58a76', muzzle: '#c79a8c', horns: (s, P, hd, far) => far || void (() => { const [x, y] = P(18, 3.4); s.path('#fbf4e4', limb([[x, y, 1.4], [x + 2, y - 3, 1.1], [x + 1.6, y - 7, 0.3]]), { fine: true }); })() })],
};
// The same animals as those that sit in creatures.js, on their feet.
const FEET = {
  fox: (c) => ({ back: 46, long: 27, deep: 18, legs: 2.1, neck: [12, -10], thick: [8.4, 7], head: [20, 14, 5.4, 0.26], ears: 'point', tail: TAIL.bushy, tip: '#fff7ec', feet: 'paw', feetColour: '#4b2f3a', socks: '#4b2f3a', pale: '#fff7ec', throat: true, iris: '#d99a35', nose: '#33262c', eye: 2.5 }),
  wolf: () => ({ back: 56, long: 29, deep: 23, legs: 2.6, neck: [13, -10], thick: [11, 9], head: [22, 15, 7, 0.26], ears: 'point', tail: TAIL.bushy, feet: 'paw', pale: '#eceff4', throat: true, iris: '#e8b93f', nose: '#262029', eye: 2.4, noseSize: 1.8 }),
  dog: (c) => ({ back: 54, long: 26, deep: 22, legs: 2.8, neck: [11, -14], thick: [9, 8], head: [21, 15, 8.4, 0.2], ears: 'flop', tail: TAIL.dog, feet: 'paw', throat: true, nose: '#33262c', noseSize: 2, eye: 2.6, lift: true }),
  cat: (c) => ({ back: 44, long: 23, deep: 18, legs: 2.3, neck: [10, -11], thick: [8, 7.6], head: [12.4, 17, 9, 0.06], ears: 'point', tail: TAIL.thin, feet: 'paw', iris: C.luma(c) < 0.5 ? '#f3cf4a' : '#8ac26b', eye: 2.8, nose: '#d9707c', noseSize: 1.2, marks: stripesOn(C.shade(c, 0.28)), face: whisk }),
  lion: (c) => ({ back: 56, long: 31, deep: 24, legs: 3.3, neck: [13, -10], thick: [11, 10], head: [21, 18, 10, 0.2], ears: 'round', tail: TAIL.lion, tuft: '#a5552a', feet: 'paw', pale: '#fff0d2', ruff: (s, P) => lionMane('#a5552a')(s, P, { hd: 18 }), iris: '#8a5a22', noseSize: 2, eye: 2.4, face: whisk }),
  tiger: () => ({ back: 54, long: 32, deep: 24, legs: 3.3, neck: [13, -8], thick: [11, 10], head: [20, 18, 10, 0.2], ears: 'round', tail: TAIL.thin, feet: 'paw', pale: '#fff5e6', throat: true, marks: stripesOn('#352733'), iris: '#e6b93d', nose: '#e07c86', noseSize: 1.8, eye: 2.4, face: whisk }),
  leopard: () => ({ back: 50, long: 31, deep: 21, legs: 2.8, neck: [13, -8], thick: [9.4, 8.6], head: [18, 15, 8, 0.22], ears: 'round', tail: TAIL.thin, feet: 'paw', pale: '#fff5e2', throat: true, marks: spots('#5a3b2c'), iris: '#c9a33d', nose: '#8a4a4a', eye: 2.4, face: whisk }),
  bear: (c) => ({ back: 60, long: 31, deep: 34, legs: 4.6, hump: 3, neck: [13, -1], thick: [14, 12], head: [23, 19, 9.6, 0.26], ears: 'round', tail: TAIL.puff, feet: 'paw', feetColour: C.shade(c, 0.3), pale: C.mix(c, '#ffe9cc', 0.55), belly: false, noseSize: 2.2, eye: 2.3 }),
  cow: () => ({ back: 63, long: 30, deep: 30, legs: 2.8, neck: [13, -6], thick: [11, 8.4], head: [20, 14, 9.6, 0.44], ears: 'side', horns: horn('#e8dcc4', [[0, 0], [1, -5], [4, -9]], 1.8), tail: TAIL.tuft, tuft: '#4a3b42', pale: '#fbf7f2', muzzle: '#f2b3b0', marks: (s, P, { L, D, back, hl, hd }) => { s.blob('#4a3b42', [-L * 1.2, -back - 4, -L * 0.5, -back - 4, -L * 0.42, -back + D * 0.5, -L * 0.9, -back + D * 0.66], { flat: true, bare: true }); s.blob('#4a3b42', [L * 0.1, -back - 4, L * 0.62, -back - 4, L * 0.66, -back + D * 0.36, L * 0.24, -back + D * 0.5], { flat: true, bare: true }); s.blob('#4a3b42', [...P(-4, -hd), ...P(hl * 0.5, -hd * 0.7), ...P(hl * 0.46, hd * 0.2), ...P(hl * 0.1, hd * 0.4)], { flat: true, bare: true }); } }),
  pig: () => ({ back: 54, long: 29, deep: 33, legs: 3, neck: [11, 6], thick: [14, 12], head: [19, 18, 10.6, 0.14], ears: 'point', tail: Object.assign((s, [x, y], c) => s.curve(C.shade(c, 0.12), 2.2, `M${f(x + 2)} ${f(y + 5)}c-6 -2 -9 3 -5.4 4.6c3 1 4.6 -4 0 -6.6c-3 -1.6 -6 0 -7 2`), {}), feetColour: '#c9707f', belly: false, muzzle: false, snout: (s, P, { hl, md }) => { const [x, y] = P(hl * 0.98, 0); s.oval('#ee8d9b', x, y, 2.8, 5.2, {}); for (const v of [-1.7, 1.7]) s.oval('#a94a5c', x + 0.7, y + v, 0.8, 1.1, { flat: true, bare: true }); const a = P(hl * 0.86, md * 0.52), b = P(hl * 0.56, md * 0.5); s.curve('#a94a5c', 1, `M${f(a[0])} ${f(a[1])}Q${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2 + 2.6)} ${f(b[0])} ${f(b[1])}`); } }),
};

const walking = (name, base) => (s, c, o = {}) => walker(s, c || base, { ...FEET[name](c || base), ...o });
const fourLegs = Object.fromEntries(Object.entries(FOUR).map(([k, [base, make]]) => [k, (s, c = base) => walker(s, c, { stride: s.stride, ...make(c) })]));

module.exports = { fourLegs, FEET: new Set(Object.keys(FEET)), walking, walker, limb, locks, coat, eye, blushAt, shadeAt, TAIL };
