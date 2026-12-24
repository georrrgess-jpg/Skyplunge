'use strict';
// People, whole: standing, and sitting, riding, holding, playing or running.
// 95 units high, feet at 0,0. A pose says where hips, knees, elbows and hands
// are; everything else follows from that.
const C = require('./colour');
const { smooth, f } = require('./pic');
const { limb } = require('./animals');
const { under } = require('./creatures');

const HAIR = { black: '#2c2530', brown: '#5b3a29', blond: '#e8bd62', blonde: '#e8bd62', red: '#b5502a', ginger: '#cf6a2c', grey: '#aeb0ba', gray: '#aeb0ba', white: '#eeeef2', pink: '#ee86ae', blue: '#4c7fd0', auburn: '#7c3b28', purple: '#8655c7', green: '#4fa35b' };
const mouth = (s, x, y, w, c = '#a03a48') => s.curve(c, w * 0.3, `M${x - w} ${y}Q${x} ${y + w * 0.9} ${x + w} ${y}`, { raw: !s.pic.m.line });
const at = (s, x, y, k, fn, turn = 0) => s.pic.group(`transform="translate(${f(x)} ${f(y)})${turn ? ` rotate(${f(turn)})` : ''} scale(${f(k)})"`, fn);

/** What one can sit on: how large it is beside a person, where its seat is, and how high and wide the two come together. */
const SEAT = { chair: [0.74, -46, 0.92, 0.5], sofa: [0.92, -33, 0.86, 1.46], bench: [1.18, -25, 0.86, 1.3], rock: [0.62, -49, 0.86, 0.72], fence: [0.86, -48, 0.97, 1.8], air: [1, -30, 0.86, 0.5], ground: [1, -5, 0.62, 0.5] };
/** What one can ride: how large, where the saddle, the near foot and the hands are, and how high and wide it all comes. */
const MOUNT = {
  horse: [1.2, [-5, -61], [6, -33], [22, -68], 1.34, 1.5], unicorn: [1.2, [-5, -61], [6, -33], [22, -68], 1.4, 1.5], zebra: [1.24, [-6, -58], [4, -32], [18, -68], 1.32, 1.3], donkey: [1.16, [-6, -57], [4, -30], [18, -66], 1.24, 1.3], camel: [1.36, [-1, -66], [8, -38], [16, -72], 1.5, 1.6],
  bicycle: [0.56, [-20, -89], [3, -17], [47, -95], 1.05, 1.05], motorcycle: [0.74, [-22, -52], [6, -14], [12, -72], 0.96, 1.05],
};
/** What is held up in one hand, by its stem or its string; everything else is carried before the chest with both. */
const STEM = { flower: 0.44, rose: 0.46, tulip: 0.44, sunflower: 0.6, daisy: 0.42, lavender: 0.42, posy: 0.42, icecream: 0.34, candle: 0.3, feather: 0.3, leaf: 0.3 };
/** How high and how wide somebody comes with what they do. */
function extent([how, what] = []) {
  if (how === 'riding' && MOUNT[what]) return MOUNT[what].slice(4);
  if (how === 'sitting') return (SEAT[what] || SEAT.ground).slice(2);
  if (how === 'holding') return { balloon: [1.48, 0.7], umbrella: [1.36, 0.95], kite: [1.4, 1.2] }[what] || [1, 0.56];
  return { playing: [1, 0.74], kicking: [1, 0.9], running: [1, 0.62], dancing: [1, 0.66], jumping: [1.08, 0.66] }[how] || [1, 0.45];
}
const POSES = {
  // [elbow, hand] of the left and the right arm, from the shoulder outwards; then the legs, from hip to knee to foot.
  stand: [[[-5.4, 12], [-4.4, 25]], [[5.4, 12], [4.4, 25]]],
  wave: [[[-7, 11], [0, 21]], [[10, 5], [14.6, -13]]],
  lap: [[[-6, 11], [2.4, 22]], [[6, 11], [-2.4, 22]]],
  carry: [[[-6.4, 12], [1.4, 18]], [[6.4, 12], [-1.4, 18]]],
  up: [[[-5.4, 12], [-4.4, 25]], [[9.6, 8], [13.4, -3]]],
  strum: [[[-9, 13], [3.6, 23]], [[10.4, 12], [18.6, 5]]],
  run: [[[-10, 9], [-15, 19]], [[8.6, 11], [15.4, 3.4]]],
  cheer: [[[-9.6, -4], [-13.6, -19]], [[9.6, -4], [13.6, -19]]],
};
const LEGS = {
  walk: { left: [[-5, -24], [-12, -6], 26], right: [[8, -25], [9.6, -3.4], 0] },
  run: { left: [[-9, -25], [-23, -17], 52], right: [[11, -27], [9.4, -3.4], 0] },
  kick: { left: [[-6, -23], [-9, -3.4], 0], right: [[12, -29], [22, -13], -28] },
  leap: { left: [[-12, -29], [-20, -14], 30], right: [[12, -29], [20, -14], -30] },
};

/**
 * A person, whole.
 * @param o skin, hair ('long' | 'short' | 'bun' | 'curly' | 'bald'), hairColour, top, bottom, dress, hat, wave, child, glasses;
 * does: [how, what], such as ['riding', 'horse'], with draw(name, colour) for the thing; kit for one who plays football
 */
function person(s, top = '#3f7fdc', o = {}) {
  const skin = o.skin || C.SKIN[1], hair = o.hairColour || HAIR.brown, style = o.hair || 'short', deep = C.shade(skin, 0.18, '#8a3b3b'), child = o.child;
  const hy = child ? -76 : -85, hr = child ? 12.5 : 10, shoes = o.kit ? '#26242e' : '#f4f1ec', bottom = o.bottom || '#3f4a6b', sh = hy + hr + 4.4, waist = child ? -38 : -43, k = child ? 0.84 : 1;
  const [how, what] = o.does || [], seat = how === 'sitting' ? SEAT[what] || SEAT.ground : null, mount = how === 'riding' ? MOUNT[what] : null, plain = !how && !o.kit;
  const legs = LEGS[o.kit || how === 'kicking' ? 'kick' : how === 'running' ? 'run' : how === 'walking' ? 'walk' : how === 'jumping' || how === 'dancing' ? 'leap' : ''];
  const pose = POSES[mount ? 'stand' : seat ? 'lap' : how === 'playing' ? 'strum' : how === 'holding' ? (STEM[what] || ['balloon', 'umbrella', 'kite'].includes(what) ? 'up' : 'carry') : legs === LEGS.leap ? 'cheer' : legs && legs !== LEGS.walk ? 'run' : o.wave ? 'wave' : 'stand'];
  const skirt = o.dress && !mount && !legs, trouser = skirt ? skin : bottom;
  // How far the hips go from where they are when one stands.
  const hip = mount ? [mount[1][0] * mount[0], mount[1][1] * mount[0]] : seat ? [0, seat[1] * seat[0]] : null, dx = hip ? hip[0] : 0, dy = hip ? hip[1] - 4 - waist : how === 'jumping' ? -12 : 0;
  const shoe = (x, y, side, turn = 0) => s.turn(turn, x, y, () => {
    s.path(shoes, `M${f(x - 4.4 * side)} ${f(y + 4)}C${f(x - 5.4 * side)} ${f(y - 1.6)} ${f(x)} ${f(y - 3)} ${f(x + 2.6 * side)} ${f(y - 1.4)}C${f(x + 7 * side)} ${f(y - 0.6)} ${f(x + 8 * side)} ${f(y + 4.4)} ${f(x + 5 * side)} ${f(y + 4.4)}Z`, { fine: true });
    s.path(o.kit ? '#e8e8ee' : C.shade(top, 0.1), `M${f(x - 4.6 * side)} ${f(y + 2.8)}L${f(x + 6.8 * side)} ${f(y + 3)}Q${f(x + 6.6 * side)} ${f(y + 4.6)} ${f(x + 5 * side)} ${f(y + 4.6)}L${f(x - 4.4 * side)} ${f(y + 4.2)}Z`, { flat: true, bare: true });
  });
  const leg = (n, side, turn, dim) => {
    const [a, b, c] = n, cloth = dim ? C.shade(trouser, 0.22) : trouser;
    if (o.kit) {
      s.path(skin, limb([[...a, 5], [...b, 4.2], [...c, 3]]));
      s.path('#ffffff', limb([[b[0] * 0.55 + c[0] * 0.45, b[1] * 0.55 + c[1] * 0.45, 3.9], [...c, 3.1]], { ends: 0.2 }), { fine: true });
      s.path('#ffffff', limb([[...a, 6.2], [a[0] * 0.36 + b[0] * 0.64, a[1] * 0.36 + b[1] * 0.64, 6.4]], { ends: 0.1 }));
    } else s.path(cloth, limb([[...a, 5.4], [...b, skirt ? 3.7 : 4.8], [...c, skirt ? 2.9 : 3.9]], { ends: 0.3 }));
    shoe(c[0], c[1], side, turn);
  };

  if (!mount) s.ground(0, 0, seat ? (seat === SEAT.ground ? 30 : 22) : 24, 4.4);
  // What one sits on or rides comes first, except that a leg goes over the back of a horse.
  if (seat && seat !== SEAT.ground) at(s, 0, 0, seat[0], () => o.draw(what));
  if (mount && !/cycle/.test(what)) at(s, 0, 0, mount[0], () => o.draw(what));
  if (mount && /cycle/.test(what)) { leg([[dx + 1, hip[1] - 2], [dx + 13, hip[1] + 13], [mount[2][0] * mount[0] + 3, mount[2][1] * mount[0] - 12]], 1, 0, true); at(s, 0, 0, mount[0], () => o.draw(what)); }

  const upper = (fn) => (hip || dy ? s.pic.group(`transform="translate(${f(dx)} ${f(dy)})${what === 'bicycle' ? ' rotate(7 0 -43)' : ''}"`, fn) : fn());
  if (what === 'umbrella') upper(() => { s.pic.group(`transform="translate(${f(8.8 + 13)} ${f(sh - 6)}) rotate(-9) scale(.74) translate(-6 6)"`, () => o.draw('umbrella')); });
  if (what === 'balloon') upper(() => {
    const [x, y] = [8.8 + 13.4 * k, sh];
    s.curve('#8f8a99', 0.7, `M${f(x)} ${f(y)}C${f(x + 7)} ${f(y - 16)} ${f(x + 1)} ${f(y - 26)} ${f(x + 6)} ${f(y - 41)}`);
    partyBalloon(s, x + 6, y - 58, o.thing || '#e5484d');
  });
  if (what === 'kite') upper(() => { s.curve('#8f8a99', 0.7, `M${f(8.8 + 13.4 * k)} ${f(sh)}Q${f(34)} ${f(sh - 20)} 46 ${f(sh - 44)}`); s.pic.group(`transform="translate(46 ${f(sh - 24)}) scale(.42)"`, () => o.draw('kite')); });
  upper(() => { if (style === 'long') s.path(hair, smooth([0, hy - hr * 1.2, hr * 1.1, hy - hr * 0.5, hr * 1.25, hy + hr * 0.9, hr * 1.15, hy + hr * 2.1, 0, hy + hr * 2.3, -hr * 1.15, hy + hr * 2.1, -hr * 1.25, hy + hr * 0.9, -hr * 1.1, hy - hr * 0.5], true)); });

  // Legs
  const H = waist + 2;
  if (legs) { const go = (l, side) => leg([[4 * side, H + dy], [l[0][0], l[0][1] + dy], [l[1][0], l[1][1] + dy]], how === 'running' || how === 'walking' ? 1 : side, l[2]); go(legs.left, -1); go(legs.right, 1); }
  else if (seat && seat !== SEAT.ground) { const y = hip[1]; for (const side of [-1, 1]) { s.path(trouser, limb([[7.6 * side, y + 3, 5], [7.8 * side, y * 0.5 + 1, 4.2], [7.4 * side, -4, 3.7]], { ends: 0.3 })); shoe(7.4 * side, -3.6, side); s.path(trouser, limb([[4.6 * side, y - 3, 5.2], [7.6 * side, y + 3.4, 5.8]], { ends: 0.9 })); } }
  else if (!mount && !seat) for (const side of [-1, 1]) leg([[4.6 * side, waist + 3], [5.2 * side, waist * 0.5], [5.4 * side, -4]], side, 0);

  const [left, right] = [pose[0], pose[1]].map((n) => n.map(([x, y]) => [x * k, y * k]));
  const arm = (side, [elbow, hand], behind) => {
    const S = [8.4 * side, sh + 3.4], E = [S[0] + elbow[0], S[1] + elbow[1]], N = [S[0] + hand[0], S[1] + hand[1]], bareArm = o.kit || (o.dress && !o.old);
    if (bareArm) { s.path(skin, limb([[...S, 3], [...E, 2.7], [...N, 2.3]])); s.path(top, limb([[...S, 3.9], [(S[0] + E[0]) / 2, (S[1] + E[1]) / 2, 3.9]], { ends: 0.4 })); }
    else s.path(top, limb([[...S, 3.8], [...E, 3.5], [...N, 2.9]], { ends: 0.35 }));
    const l = Math.hypot(N[0] - E[0], N[1] - E[1]) || 1, ux = (N[0] - E[0]) / l, uy = (N[1] - E[1]) / l, X = N[0] + ux * 3, Y = N[1] + uy * 3;
    if (!bareArm) s.path(C.shade(top, 0.14), limb([[N[0] - ux * 1.2, N[1] - uy * 1.2, 3.2], [N[0] + ux * 0.8, N[1] + uy * 0.8, 3.2]], { ends: 0.2 }), { flat: true, bare: true });
    s.path(skin, limb([[X - ux * 1.4, Y - uy * 1.4, 2.5], [X + ux * 1.6, Y + uy * 1.6, 2.9]], { ends: 0.8 }), { fine: true });
    if (pose === POSES.wave && side > 0) for (const a of [-0.62, -0.2, 0.2, 0.62]) s.path(skin, limb([[X, Y, 1.3], [X + Math.sin(a + 0.24) * 6.6, Y - Math.cos(a + 0.24) * 6.6, 0.95]]), { bare: true });
    else if (!behind) s.oval(skin, X - side * 2.2, Y - 1, 1.3, 1.9, { fine: true });
  };
  upper(() => {
    if (!mount) arm(-1, left, true);
    s.path(C.shade(skin, 0.12, '#8a3b3b'), `M-3 ${hy + hr - 2}H3V${sh + 2}Q0 ${sh + 5} -3 ${sh + 2}Z`);
    if (skirt && !seat) s.path(top, `M-5.6 ${sh}Q0 ${sh + 4.4} 5.6 ${sh}C11 ${sh + 1.6} 10 ${waist - 8} 7 ${waist - 2}C11 -33 16 -26 17 -20Q8 -15.6 0 -17.4Q-8 -15.6 -17 -20C-16 -26 -11 -33 -7 ${waist - 2}C-10 ${waist - 8} -11 ${sh + 1.6} -5.6 ${sh}Z`);
    else {
      const shirt = `M-5.6 ${sh}Q0 ${sh + 4.4} 5.6 ${sh}C12 ${sh + 1.4} 10.6 ${sh + 12} 9.4 ${waist + 3}Q0 ${waist + 6.6} -9.4 ${waist + 3}C-10.6 ${sh + 12} -12 ${sh + 1.4} -5.6 ${sh}Z`;
      s.path(top, shirt);
      if (skirt) s.path(top, `M-9 ${waist - 2}C-15 ${waist + 6} -16 ${waist + 12} -15 ${waist + 16}Q0 ${waist + 20} 15 ${waist + 16}C16 ${waist + 12} 15 ${waist + 6} 9 ${waist - 2}Z`);
      else if (!s.pic.m.line && plain) s.within(shirt, () => { s.path(C.shade(top, 0.16), `M-12 ${waist - 0.4}Q0 ${waist + 3.4} 12 ${waist - 0.4}V${waist + 9}H-12Z`, { flat: true, bare: true }); });
      if (o.kit) { s.within(shirt, () => { for (const x of [-6.4, 0, 6.4]) s.path('#ffffff', `M${x - 1.2} ${sh - 2}H${x + 1.2}V${waist + 8}H${x - 1.2}Z`, { flat: true, bare: true, op: 0.92 }); }); }
    }
    // The collar, and the shadow of the chin on it.
    if (!o.kit) s.curve(C.lit(top, 0.34), 1.3, `M-5.4 ${f(sh + 0.6)}Q0 ${f(sh + 5)} 5.4 ${f(sh + 0.6)}`);
    under(s, 0, sh + 1, 8, 4.4, 0.4);
    if (skirt) s.curve(C.shade(top, 0.24), 1.5, `M-7.4 ${waist - 3}Q0 ${waist - 0.6} 7.4 ${waist - 3}`);
    if (o.old && !o.wave && !how) s.curve('#7a4f33', 2.6, `M13.4 0V${waist + 2}C13.4 ${waist - 5} 21 ${waist - 5} 21 ${waist + 1}`);
  });
  // Cross-legged on the ground: the knees to the sides, the feet before them.
  if (seat === SEAT.ground) for (const side of [-1, 1]) { s.path(trouser, limb([[5 * side, -8, 5.4], [15 * side, -10, 5.4], [21 * side, -5.4, 4.8]])); s.path(trouser, limb([[20 * side, -4.8, 4.6], [6 * side, -2.4, 3.8]])); shoe(4 * side, -4.2, -side); }
  if (mount) {
    const foot = [mount[2][0] * mount[0], mount[2][1] * mount[0]], bike = /cycle/.test(what);
    leg([[dx + 1, hip[1] - 1], bike ? [dx + 17, hip[1] + 9] : [dx + 12, hip[1] + 13], foot], 1, bike ? 0 : 10);
  }
  upper(() => {
    if (how === 'playing' && what === 'guitar') s.pic.group(`transform="translate(-2 ${f(sh + 26 * k)}) rotate(28) scale(${f(0.56 * k)}) translate(-1 28)"`, () => o.draw('guitar'));
    if (how === 'holding' && pose === POSES.carry) s.pic.group(`transform="translate(0 ${f(sh + 29 * k)}) scale(${f((what === 'book' ? 0.32 : 0.4) * k)})"`, () => o.draw(what));
    if (STEM[what] && how === 'holding') s.pic.group(`transform="translate(${f(8.4 + 13.6 * k)} ${f(sh + 14)}) scale(${STEM[what]})"`, () => (what === 'posy' ? [[-24, 'daisy'], [22, 'tulip'], [-2, 'rose']].forEach(([a, w]) => s.turn(a, 0, -20, () => o.draw(w))) : o.draw(what)));
    if (mount) {
      // Both hands are where they have to be, however far from the shoulder that is.
      const lean = what === 'bicycle' ? 0.122 : 0, tx = mount[3][0] * mount[0] - dx, ty = mount[3][1] * mount[0] - dy + 43, x = tx * Math.cos(lean) + ty * Math.sin(lean), y = -tx * Math.sin(lean) + ty * Math.cos(lean) - 43;
      for (const side of [-1, 1]) { const S = [8.4 * side, sh + 3.4], d = [x - 2.6 - S[0], y - S[1]]; if (side > 0) arm(1, [[d[0] * 0.42 + 1, d[1] * 0.5 + 6], d]); else if (!/cycle/.test(what)) arm(-1, [[-4, 11], [6, 19]]); }
    } else { if (pose === POSES.carry || pose === POSES.strum) arm(-1, left); arm(1, right); }
    head(s, 0, hy, hr, { skin, hair, style, deep, hat: o.hat, glasses: o.glasses, old: o.old, beard: o.beard, look: mount || o.kit || how === 'running' ? 0.2 : 0 });
  });
  if (mount && !/cycle/.test(what)) s.curve('#5a3a2a', 1.3, `M${f(mount[3][0] * mount[0])} ${f(mount[3][1] * mount[0])}Q${f(mount[3][0] * mount[0] + 12)} ${f(mount[3][1] * mount[0] + 2)} ${f((what === 'camel' ? 44 : 41) * mount[0])} ${f((what === 'camel' ? -72 : -79) * mount[0])}`);
  if (o.kit || how === 'kicking') at(s, 36, 0, 0.2, () => o.draw('ball'));
}

/** One of those on a string, not the kind one flies in. */
function partyBalloon(s, X, Y, c) {
  s.path(C.shade(c, 0.12), `M${f(X - 2.6)} ${f(Y + 19.4)}L${f(X)} ${f(Y + 14)}L${f(X + 2.6)} ${f(Y + 19.4)}Z`, { fine: true });
  s.path(c, smooth([X, Y - 17, X + 11, Y - 12, X + 14, Y - 1, X + 8, Y + 11, X, Y + 16.4, X - 8, Y + 11, X - 14, Y - 1, X - 11, Y - 12], true));
  s.pic.m.line || s.oval('#ffffff', X - 5.6, Y - 8, 2.4, 4, { raw: true, bare: true, op: 0.6 });
}

/** Somebody in costume in the saddle: they sit behind the back of what they ride, with one leg over it. */
function astride(s, what, whole, draw, cloth = '#4a4458') {
  const [k, [x, y], foot] = MOUNT[what], hip = [x * k, y * k];
  at(s, hip[0], hip[1] + 39, 1, () => whole({ __proto__: s, ground() {} }));
  at(s, 0, 0, k, () => draw(what));
  s.path(cloth, limb([[hip[0] + 1, hip[1] - 1, 5.6], [hip[0] + 12, hip[1] + 13, 5], [foot[0] * k, foot[1] * k, 4]], { ends: 0.3 }));
  s.turn(10, foot[0] * k, foot[1] * k, () => s.path('#3b3340', `M${f(foot[0] * k - 4.6)} ${f(foot[1] * k - 2)}H${f(foot[0] * k + 3)}Q${f(foot[0] * k + 10)} ${f(foot[1] * k + 1)} ${f(foot[0] * k + 8)} ${f(foot[1] * k + 4.4)}H${f(foot[0] * k - 4.6)}Z`, { fine: true }));
}

function head(s, x, y, r, { skin, hair, style, deep, hat, glasses, old, beard, look = 0 }) {
  // Who looks to one side has eyes, nose and mouth nearer to it.
  const F = x + look * r;
  const at = (n) => n.map((v, i) => (i % 2 ? y + v * r : x + v * r));
  if (style === 'bun') s.oval(hair, x, y - r * 1.35, r * 0.52);
  if (style === 'curly') s.blob(hair, Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.283, q = i % 2 ? 1.42 : 1.2; return [x + Math.cos(a) * r * q, y - r * 0.18 + Math.sin(a) * r * q * 0.98]; }).flat());
  for (const k of [-1, 1]) s.oval(skin, x + k * r * 0.98, y + r * 0.12, r * 0.2, r * 0.26, { fine: true });
  s.blob(skin, at([0, -1.04, 0.72, -0.76, 0.98, -0.05, 0.78, 0.62, 0.3, 1, 0, 1.06, -0.3, 1, -0.78, 0.62, -0.98, -0.05, -0.72, -0.76]));
  if (!s.pic.m.line && C.luma(skin) > 0.6) for (const k of [-1, 1]) s.pic.write(`<ellipse cx="${f(x + k * r * 0.56)}" cy="${f(y + r * 0.44)}" rx="${f(r * 0.27)}" ry="${f(r * 0.18)}" fill="${s.pic.radial([[0, '#ff6f7d', 0.5], [1, '#ff6f7d', 0]])}"/>`);
  if (style !== 'bald' && style !== 'curly') s.blob(hair, at(style === 'short' ? [-1.04, 0.04, -1.12, -0.62, -0.66, -1.2, 0.1, -1.32, 0.86, -1.04, 1.1, -0.4, 1.02, 0.06, 0.86, -0.4, 0.44, -0.62, -0.16, -0.5, -0.6, -0.62, -0.86, -0.36] : [-1.02, 0.5, -1.14, -0.3, -0.76, -1.08, 0, -1.3, 0.76, -1.08, 1.14, -0.3, 1.02, 0.5, 0.88, -0.1, 0.4, -0.58, 0.02, -0.82, -0.3, -0.52, -0.84, -0.12]));
  if (style === 'curly') s.blob(hair, at([-1.1, -0.1, -1.1, -0.8, -0.5, -1.2, 0.2, -1.25, 0.9, -0.95, 1.14, -0.2, 0.86, -0.44, 0.55, -0.42, 0.28, -0.62, -0.05, -0.46, -0.35, -0.62, -0.66, -0.4, -0.88, -0.42]));
  for (const k of [-1, 1]) {
    s.oval('#2a2233', F + k * r * 0.38, y + r * 0.1, r * 0.125, r * 0.17, { raw: true });
    s.oval('#ffffff', F + k * r * 0.38 - r * 0.04, y + r * 0.03, r * 0.045, undefined, { raw: true, bare: true });
    s.curve(C.shade(hair, 0.2), r * 0.08, `M${f(F + k * r * 0.22)} ${f(y - r * 0.2)}Q${f(F + k * r * 0.4)} ${f(y - r * 0.32)} ${f(F + k * r * 0.58)} ${f(y - r * 0.18)}`);
  }
  s.curve(deep, r * 0.075, `M${f(F - r * 0.02)} ${f(y + r * 0.26)}Q${f(F + r * 0.12)} ${f(y + r * 0.42)} ${f(F - r * 0.04)} ${f(y + r * 0.42)}`);
  if (beard) s.blob(hair, at([-0.98, 0.16, -0.7, 0.5, -0.3, 0.42, 0, 0.5, 0.3, 0.42, 0.7, 0.5, 0.98, 0.16, 0.92, 0.9, 0.5, 1.5, 0, 1.75, -0.5, 1.5, -0.92, 0.9]));
  if (old && !s.pic.m.line) for (const k of [-1, 1]) s.curve(deep, r * 0.05, `M${f(F + k * r * 0.62)} ${f(y + r * 0.02)}L${f(F + k * r * 0.76)} ${f(y - r * 0.06)}M${f(F + k * r * 0.62)} ${f(y + r * 0.16)}L${f(F + k * r * 0.77)} ${f(y + r * 0.18)}`, { op: 0.7 });
  mouth(s, F, y + r * 0.62, r * 0.27);
  if (glasses) for (const k of [-1, 1]) s.pic.write(`<circle cx="${f(F + k * r * 0.4)}" cy="${f(y + r * 0.1)}" r="${f(r * 0.31)}" fill="#ffffff" fill-opacity=".18" stroke="#3b3340" stroke-width="${f(r * 0.075)}"/>`);
  if (hat) {
    const at = (u, v) => `${f(x + r * u)} ${f(y + r * v)}`;
    s.path(hat, `M${at(-0.98, -0.62)}C${at(-1, -1.5)} ${at(-0.72, -2)} ${at(-0.36, -1.94)}Q${at(0, -1.72)} ${at(0.36, -1.94)}C${at(0.72, -2)} ${at(1, -1.5)} ${at(0.98, -0.62)}Z`);
    s.path(C.shade(hat, 0.42), `M${at(-1, -0.62)}Q${at(0, -0.98)} ${at(1, -0.62)}L${at(0.98, -0.94)}Q${at(0, -1.28)} ${at(-0.98, -0.94)}Z`, { flat: true, bare: true });
    s.path(C.shade(hat, 0.1), `M${at(-1.86, -0.84)}Q${at(-1, -0.7)} ${at(0, -0.92)}Q${at(1, -0.7)} ${at(1.86, -0.84)}C${at(1.5, -0.3)} ${at(0.7, -0.46)} ${at(0, -0.5)}C${at(-0.7, -0.46)} ${at(-1.5, -0.3)} ${at(-1.86, -0.84)}Z`);
  }
}

module.exports = { person, partyBalloon, astride, head, HAIR, mouth, SEAT, MOUNT, STEM, extent };
