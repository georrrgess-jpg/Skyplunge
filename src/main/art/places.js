'use strict';
// Places and things that a plain ground cannot carry: a street one looks along, rails from edge to edge, a bridge over
// water; and the train, the book and the sea turtle that belong with them. `ITEMS` are words of the scene language,
// `THINGS` are drawn like all his things, 100 units high with their feet at 0,0.
const C = require('./colour');
const { straight, rect, f } = require('./pic');

const dark = (s) => !!s.pic.light.lamps, plain = (s) => s.pic.m.line || s.pic.m.flat;

const THINGS = {
  /** An engine with its tender and two carriages, facing left: 300 wide. */
  train(s, c = '#2f7a6d') {
    const gold = '#f0b84a', iron = '#33333f', red = '#c9443c', cream = '#f6ead2', glass = dark(s) ? '#ffdf94' : '#cfe8f2', lit = { raw: dark(s) && !plain(s), fine: true };
    s.ground(0, 2, 156, 6); s.curve('#6b5a55', 2.4, 'M-162 1.4H162');
    // Smoke that trails behind, as it does when a train moves.
    for (const [x, y, r] of [[-28, -108, 11], [-46, -110, 14], [-68, -108, 15], [-90, -101, 12], [-106, -92, 7.5]]) s.oval('#f3f1ee', x, y, r, r * 0.8, { bare: !s.pic.m.line, op: 0.9 });
    const wheel = (x, r, rim = red) => { s.oval(iron, x, -r, r); s.oval(rim, x, -r, r * 0.74, undefined, { fine: true }); for (const a of [0, 1.05, 2.1]) s.curve(iron, r * 0.13, `M${f(x - Math.cos(a) * r * 0.66)} ${f(-r - Math.sin(a) * r * 0.66)}L${f(x + Math.cos(a) * r * 0.66)} ${f(-r + Math.sin(a) * r * 0.66)}`); s.oval(gold, x, -r, r * 0.24, undefined, { fine: true }); };
    // The carriages first, then the tender, then the engine: each stands a little before the one behind it.
    for (const x of [92, 24]) {
      s.box(iron, x - 6, -19, 76, 5, 1); s.box(c, x, -66, 64, 48, 5); s.box(cream, x + 2.5, -61, 59, 22, 2, { fine: true });
      for (const k of [6, 24.4, 42.8]) s.box(glass, x + k, -58, 15, 16, 2, lit);
      s.box(gold, x + 2, -34, 60, 1.8, 0, { bare: true }); s.path(C.shade(c, 0.35), `M${x - 3} -65Q${x - 2} -76 ${x + 12} -76H${x + 52}Q${x + 66} -76 ${x + 67} -65Z`);
      for (const k of [13, 51]) wheel(x + k, 8, '#8d8fa0');
    }
    s.box(iron, -30, -19, 52, 5, 1); s.path(C.shade(c, 0.12), 'M-22 -50H18V-18H-22Z'); s.blob('#2d2c36', [-21, -49, -14, -59, -4, -57, 4, -61, 13, -56, 17, -49], { fine: true }); s.box(gold, -20, -45, 36, 1.8, 0, { bare: true }); for (const x of [-12, 8]) wheel(x, 8, '#8d8fa0');
    s.path(iron, 'M-146 -20L-162 -1H-138V-20Z'); s.box(red, -148, -26, 122, 8, 1.5);
    s.box(c, -128, -62, 76, 37, 9); s.box(iron, -144, -65, 21, 42, 7); s.oval(C.lit(iron, 0.14), -143, -44, 4, 17, { fine: true });
    for (const x of [-116, -92, -72]) s.box(gold, x, -62.5, 3.2, 38, 0, { fine: true });
    if (!plain(s)) s.box('#ffffff', -120, -57, 64, 5, 2.5, { flat: true, bare: true, op: 0.22 });
    s.path(iron, 'M-139 -63V-78H-143L-139 -91H-125L-121 -78H-126V-63Z'); s.box(gold, -141, -92, 18, 3, 1, { fine: true });
    s.path(gold, 'M-105 -62V-68Q-105 -77 -97 -77T-89 -68V-62Z'); s.oval(C.lit(gold, 0.3), -97, -77, 3, 3, { fine: true });
    s.box(c, -58, -84, 34, 58, 3); s.box(glass, -52, -77, 22, 20, 2.4, lit); s.path(C.shade(c, 0.4), 'M-64 -83Q-62 -92 -50 -92H-24Q-18 -92 -17 -83Z'); s.box(gold, -53, -49, 24, 9, 1.4, { fine: true });
    s.oval('#fff0b5', -148, -57, 5, 5.6, { raw: !plain(s) }); if (!plain(s)) s.glow(-152, -57, 26, '#ffe9a0', dark(s) ? 0.95 : 0.35);
    for (const [x, r] of [[-131, 8.5], [-104, 14], [-74, 14], [-44, 14]]) wheel(x, r); s.curve(gold, 3, 'M-108 -11H-42'); s.curve('#c9cad6', 2.6, 'M-130 -24L-104 -13');
  },
  /** Open, a little from above, with a picture on one page: 150 wide. */
  book(s, c = '#3f6fb5') {
    const paper = '#fffaf0', edge = '#e6dac2', ink = '#b3a68f', bare = { bare: true, flat: true };
    s.ground(0, 0, 78, 8);
    s.path(c, 'M-76 -6L-68 -62Q-66 -66 -62 -66H62Q66 -66 68 -62L76 -6Q77 0 70 0H-70Q-77 0 -76 -6Z');
    s.both(() => { s.path(edge, 'M0 -8Q-30 -18 -70 -7L-68 -13Q-30 -24 0 -14Z', { fine: true }); for (const k of [0, 2, 4]) s.curve(C.shade(edge, 0.18), 0.6, `M-1 ${-9 - k}Q-30 ${-19 - k} -69 ${-8.4 - k}`, { op: 0.7 }); s.path(paper, 'M0 -14Q-30 -24 -68 -13L-61 -68Q-28 -78 0 -66Z'); });
    if (!plain(s)) for (const [x, k] of [[-1, -15], [1, 15]]) s.path(C.shade(edge, 0.2), `M${x} -15L${x} -66Q${k * 0.6} -68.6 ${k} -69.6L${k * 1.1} -19Q${k * 0.6} -18 ${x} -15Z`, { ...bare, op: 0.22 });
    // The left page: a small picture and a few lines. The right one: a heading and text.
    const page = 'M-55 -66Q-34 -72 -12 -67L-12.6 -44Q-36 -49 -57.6 -43Z';
    s.path('#bfe0ee', page, { fine: true, flat: true }); s.within(page, () => { s.oval('#ffd46b', -24, -60, 5, 5, bare); s.path('#8fbf8a', 'M-60 -50Q-46 -62 -34 -52T-8 -54V-38H-60Z', bare); s.path('#5f9f74', 'M-60 -46Q-40 -54 -26 -47T-8 -48V-38H-60Z', bare); });
    for (let i = 0; i < 4; i++) s.curve(ink, 1.5, `M${f(-58.6 - i * 0.8)} ${f(-37 + i * 6)}Q-34 ${f(-43.4 + i * 6)} ${i === 3 ? -34 : -11} ${f((i === 3 ? -42.6 : -38.4) + i * 6)}`, { op: 0.85 });
    s.curve(C.shade(c, 0.1), 2.6, 'M13 -61Q28 -65.6 42 -64.6'); for (let i = 0; i < 6; i++) s.curve(ink, 1.5, `M12.6 ${f(-53 + i * 6)}Q36 ${f(-59 + i * 6)} ${f((i === 5 ? 40 : 57.6) + i * 0.8)} ${f((i === 5 ? -56.8 : -53.4) + i * 6)}`, { op: 0.85 });
    s.path('#d9483f', 'M-2 -66.4H2V-14L3.6 8L0 4L-3.4 8L-2 -14Z', { fine: true });
  },
  /** Swimming, with wings for arms. */
  seaturtle(s, c = '#7fae62') {
    const shell = '#9a6d3b', pale = '#d9b473', skin = C.shade(c, 0.12), plate = (pts) => s.poly(C.mix(shell, pale, 0.42), pts, { fine: true });
    const spots = (list) => { for (const [x, y, r] of list) s.oval(C.shade(c, 0.34), x, y, r, r * 0.8, { fine: true, bare: true, op: 0.75 }); };
    // What is on the far side: one arm up, one leg.
    s.path(skin, 'M22 -66C26 -84 20 -98 2 -108C-2 -94 -4 -80 4 -64Z'); spots([[12, -88, 3], [16, -78, 2.6], [6, -98, 2]]);
    s.path(skin, 'M-46 -52C-58 -62 -72 -64 -82 -58C-76 -50 -62 -44 -48 -44Z');
    s.path(c, 'M34 -66C46 -78 60 -82 72 -78C84 -74 90 -64 88 -56C86 -48 74 -46 64 -48C54 -48 44 -44 36 -44Z');
    s.path('#f3e6bd', 'M-46 -36C-20 -22 24 -24 44 -44C36 -26 10 -16 -10 -18C-28 -20 -40 -26 -46 -36Z');
    const dome = 'M-62 -40C-52 -66 -26 -84 4 -82C28 -80 44 -66 46 -48C28 -32 -30 -24 -62 -40Z';
    s.path(shell, dome);
    s.within(dome, () => {
      plate([-6, -80, 14, -78, 20, -62, 4, -52, -12, -58, -16, -72]); plate([-20, -74, -16, -57, -30, -46, -46, -50, -44, -62]); plate([24, -76, 24, -62, 36, -52, 48, -54, 44, -72]);
      plate([-10, -54, 4, -47, 2, -33, -14, -30, -26, -36, -26, -43]); plate([9, -48, 21, -58, 32, -49, 28, -38, 8, -34]); plate([-32, -42, -31, -34, -46, -36, -58, -43, -46, -46]);
    });
    if (!plain(s)) s.path('#ffffff', 'M-40 -62C-28 -74 -8 -80 8 -78C-8 -74 -26 -68 -38 -58Z', { bare: true, flat: true, op: 0.28 });
    s.path(C.shade(shell, 0.24), 'M-62 -40C-30 -24 28 -32 46 -48C48 -42 44 -36 36 -33C8 -22 -34 -22 -58 -34Z');
    // The near arm sweeps down and back, the near leg steers.
    s.path(c, 'M30 -40C34 -22 26 -4 4 6C-2 8 -6 4 -3 0C6 -10 8 -22 10 -34Z'); spots([[20, -26, 3.4], [16, -14, 2.8], [25, -34, 2.6], [8, -4, 2.2]]);
    s.path(c, 'M-44 -34C-50 -24 -60 -16 -72 -14C-74 -22 -66 -32 -54 -38Z'); spots([[-58, -26, 2.6], [-64, -20, 2]]); spots([[48, -58, 2.6], [56, -68, 3], [66, -72, 2.4], [46, -66, 2]]);
    s.oval('#26222f', 73, -64, 4.4, 5, { raw: true }); s.oval('#ffffff', 74.6, -66, 1.7, 1.7, { raw: true, bare: true }); s.curve('#4a5a35', 1.4, 'M88 -57Q80 -51 70 -54', { raw: !plain(s) }); s.oval('#f0a28a', 64, -56, 3.4, 2.2, { bare: true, flat: true, op: 0.6 });
  },
  /** One arch of stone: 250 wide. The water stands at 0. */
  stonebridge(s, c = '#b9ab98') {
    const body = 'M-160 6V-33L-150 -34Q-70 -44 -40 -58Q0 -72 40 -58Q70 -44 150 -34L160 -33V6H60C56 -30 30 -44 0 -44C-30 -44 -56 -30 -60 6Z';
    s.path(C.shade(c, 0.45), 'M-60 6C-56 -30 -30 -44 0 -44C30 -44 56 -30 60 6H50C46 -24 26 -36 0 -36C-26 -36 -46 -24 -50 6Z'); s.path(c, body);
    if (!plain(s)) s.within(body, () => { for (let y = 0; y < 9; y++) for (let x = 0; x < 20; x++) { const at = -152 + x * 16 + (y % 2) * 8; if ((x * 7 + y * 5) % 3) s.box((x + y) % 4 ? C.lit(c, 0.16) : C.shade(c, 0.13), at, 2 - y * 8.6 - 8, 14, 7, 2, { bare: true, flat: true, op: 0.55 }); } });
    for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14), x = -Math.cos(a) * 60, y = 6 - Math.sin(a) * 50; s.pic.group(`transform="translate(${f(x)} ${f(y)}) rotate(${f(-90 + (a * 180) / Math.PI)})"`, () => s.box(i % 2 ? C.lit(c, 0.22) : C.lit(c, 0.08), -6, -9, 12, 10, 1, { fine: true })); }
    s.path(C.lit(c, 0.24), 'M-160 -32Q-70 -43 -40 -56.6Q0 -70 40 -56.6Q70 -43 160 -32V-40.5Q72 -52 44 -66Q0 -82 -44 -66Q-72 -52 -160 -40.5Z');
    for (const [x, y] of [[-116, -40], [-62, -54], [62, -54], [116, -40]]) { s.box(c, x - 5, y - 11, 10, 14, 1); s.box(C.lit(c, 0.3), x - 6.6, y - 14, 13.2, 4, 1, { fine: true }); }
    s.blob('#6f9f62', [-60, 4, -66, -10, -76, -6, -84, -12, -92, 0, -90, 7], { op: 0.9 }); s.blob('#5f8f57', [60, 5, 68, -8, 78, -4, 86, -13, 98, 2, 94, 8], { op: 0.9 });
  },
};

const FRONTS = ['#d98a6a', '#e7c98f', '#8fb3a8', '#c9a0a0', '#9fb2cf', '#e0b0a0', '#b7c49a'];
const SHOPS = ['#c8503f', '#2f7a6d', '#e0a53f', '#46608f', '#8a4f7a'];

const ITEMS = {
  /** "street Y": a street one looks along, houses with shops on both sides. In the rain the road shines. */
  street(p, i, g) {
    const hy = g.y(i.n[0], 58), cx = p.W * 0.5, wet = i.words.includes('wet'), night = !!p.light.lamps, line = p.m.line || p.m.flat, seed = i.n[1] || 0;
    const S = (p.H - hy) * 1.02, half = p.W * 0.62, at = (side, z, h) => [cx + (side * half) / z, hy + (S * (1 - h)) / z * (h > 1 ? 1 : 1) - 0];
    // h is measured from the ground: 0 the pavement, 1 the height of the eye, 5 the roof.
    const quad = (side, z0, z1, h0, h1, c, o = {}) => p.shape(straight([...at(side, z0, h0), ...at(side, z1, h0), ...at(side, z1, h1), ...at(side, z0, h1)]), c, { flat: true, ...o });
    p.shape(rect(-20, hy - 1, p.W + 40, p.H - hy + 30), wet ? '#6f7385' : '#a6a3ab', { flat: true, bare: true });
    if (!line) p.write(`<rect x="-20" y="${f(hy)}" width="${p.W + 40}" height="${f(p.H - hy + 30)}" fill="${p.linear([[0, p.light.dark, 0.3], [0.4, p.light.dark, 0.05], [1, wet ? '#20263a' : '#ffffff', wet ? 0.2 : 0.1]])}"/>`);
    // Pavements, with a kerb.
    for (const side of [-1, 1]) {
      const kerb = 0.62;
      p.shape(straight([cx + side * half * 3, p.H * 1.6, cx + (side * half) / 9, hy + S / 9, cx + (side * half * kerb) / 9, hy + S / 9, cx + side * half * kerb * 1.6, hy + S * 1.6]), wet ? '#9a9cab' : '#d3ccc4', { flat: true, bare: !p.m.line });
      p.stroke(`M${f(cx + side * half * kerb * 1.6)} ${f(hy + S * 1.6)}L${f(cx + (side * half * kerb) / 9)} ${f(hy + S / 9)}`, wet ? '#c3c6d3' : '#f1ece4', 7, { flat: true });
    }
    for (const z of [0.92, 1.25, 1.8, 2.8, 4.6]) { const y0 = hy + S / z, y1 = hy + S / (z * 1.18), w = 13 / z; p.shape(straight([cx - w, y0, cx + w, y0, cx + w / 1.18, y1, cx - w / 1.18, y1]), '#f4efe2', { flat: true, bare: true, op: 0.85 }); }
    // Houses, the far ones first.
    const stops = [0.72, 1.12, 1.62, 2.3, 3.3, 4.9, 8.4];
    for (let k = stops.length - 2; k >= 0; k--) for (const side of [-1, 1]) {
      const z0 = stops[k], z1 = stops[k + 1], n = k + (side > 0 ? 3 : 0) + seed, far = Math.min(0.55, k * 0.11), c = FRONTS[n % FRONTS.length], roof = [4.6, 5.4, 4.2, 5, 4.4][n % 5], o = { far, bare: !p.m.line }, shop = SHOPS[(n * 2) % SHOPS.length];
      quad(side, z0, z1, 0, roof, c, { far });
      if (!line) quad(side, z0, z1, 0, roof, side === (p.light.side < 0 ? 1 : -1) ? '#ffffff' : p.light.dark, { ...o, op: side === (p.light.side < 0 ? 1 : -1) ? 0.1 : 0.2 });
      quad(side, z0 * 0.99, z1 * 1.01, roof, roof + 0.22, C.lit(c, 0.42), { far, fine: true });
      const inv = (t) => 1 / (1 / z0 + (1 / z1 - 1 / z0) * t), glow = (a) => night || (wet && a % 3) ? '#ffd98a' : '#dcecf3';
      for (const floor of roof > 4.9 ? [1.75, 2.85, 3.95] : [1.75, 2.85]) for (let w = 0; w < 3; w++) { const a = inv(0.1 + w * 0.3), b = inv(0.3 + w * 0.3); quad(side, inv(0.075 + w * 0.3), inv(0.325 + w * 0.3), floor - 0.07, floor + 0.77, C.lit(c, 0.5), o); quad(side, a, b, floor, floor + 0.7, glow(n + w + Math.round(floor)), { far: far * 0.7, raw: (night || wet) && !line, bare: !p.m.line }); if (!line) quad(side, a, b, floor + 0.33, floor + 0.37, C.lit(c, 0.5), o); }
      // The shop below: a window, a door, a striped awning.
      quad(side, inv(0.06), inv(0.62), 0.16, 1.05, '#3a3a47', o); quad(side, inv(0.09), inv(0.59), 0.24, 1, night || wet ? '#ffcf7a' : '#cfe4ea', { far: far * 0.6, raw: (night || wet) && !line, bare: true }); quad(side, inv(0.7), inv(0.9), 0, 1.05, C.shade(shop, 0.25), o); quad(side, inv(0.73), inv(0.87), 0.45, 0.95, night || wet ? '#ffcf7a' : '#cfe4ea', { ...o, raw: (night || wet) && !line });
      for (let w = 0; w < 6; w++) { const [a, b] = [inv(0.04 + w * 0.1), inv(0.04 + (w + 1) * 0.1)], lean = (z) => cx + (side * half * 0.86) / z; const [x0, y0] = at(side, a, 1.4), [x1, y1] = at(side, b, 1.4), low = (z) => hy + (S * (1 - 1.12)) / z; p.shape(straight([x0, y0, x1, y1, lean(b), low(b), lean(a), low(a)]), w % 2 ? '#fbf4e6' : shop, { far, flat: true, bare: !p.m.line }); }
    }
    // What the windows leave on the wet road.
    if (wet && !line) {
      const id = p.define('wetroad', (n) => `<filter id="${n}" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="9 4"/></filter>`);
      p.write(`<g filter="url(#${id})">${[[-0.5, 1.02, 46, '#ffcf7a'], [0.5, 1.1, 40, '#ffcf7a'], [-0.32, 1.5, 24, '#ffd98a'], [0.34, 1.6, 22, '#ffb27a'], [-0.18, 2.3, 14, '#ffd98a'], [0.12, 2.2, 16, '#cfe0ff'], [0.02, 1.3, 26, '#cfe0ff']].map(([x, z, w, c]) => `<ellipse cx="${f(cx + x * p.W)}" cy="${f(hy + S / z)}" rx="${w}" ry="${f(S * 0.2)}" fill="${c}" opacity=".3"/>`).join('')}</g>`);
      for (let k = 0; k < 9; k++) { const y = hy + S * (0.36 + 0.08 * k), x = cx + (k % 2 ? 1 : -1) * p.W * (0.05 + 0.028 * k); p.stroke(`M${f(x)} ${f(y)}h${f(40 + k * 14)}`, '#ffffff', 2, { op: 0.32 }); }
    }
  },
  /** "rails Y": from edge to edge, with stones and sleepers. */
  rails(p, i, g) {
    const y = g.y(i.n[0], 90), line = p.m.line;
    p.shape(straight([-20, y - 14, p.W + 20, y - 14, p.W + 20, y + 40, -20, y + 40]), '#a89c93', { flat: true, bare: !line });
    if (!line) for (let k = 0; k < 90; k++) p.shape(rect(p.between(-10, p.W), y + p.between(-12, 34), p.between(7, 15), p.between(4, 8), 2), k % 2 ? '#c2b7ad' : '#8b8079', { flat: true, bare: true, op: 0.7 });
    for (let x = -10; x < p.W + 20; x += 46) p.shape(straight([x + 5, y - 7, x + 27, y - 7, x + 23, y + 24, x - 3, y + 24]), '#7a5a45', { flat: true });
    p.stroke(`M-20 ${f(y - 3)}H${p.W + 20}`, '#6d6d7a', 5); p.stroke(`M-20 ${f(y + 15)}H${p.W + 20}`, '#8c8c9a', 7); if (!line) p.stroke(`M-20 ${f(y + 13)}H${p.W + 20}`, '#e6e8f0', 1.8, { op: 0.8 });
  },
};

module.exports = { THINGS, ITEMS };
