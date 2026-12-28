'use strict';
// Rooms from the inside: a living room, a bedroom, a kitchen, a bathroom, a study. The furniture is drawn like all his
// things, 100 units high with its feet at 0,0; `interior` sets it up as somebody would who has an eye for it: one large
// piece against the wall, light from one side, a plant, something on the wall, a rug that holds it together.
const C = require('./colour');
const { straight, rect, oval, f } = require('./pic');

const dark = (s) => !!s.pic.light.lamps, plain = (s) => s.pic.m.line || s.pic.m.flat;

const HOME = {
  /** With curtains in the colour that is asked for. */
  window(s, c = '#f3e6d3') {
    const night = dark(s), view = rect(-33, -92, 66, 84);
    s.glow(0, -50, 78, night ? '#8fa7e6' : '#fff6dc', night ? 0.16 : 0.5);
    s.box('#fdfaf4', -38, -97, 76, 94, 2); s.path(night ? '#2a3766' : '#bfe2f3', view, { flat: true, fine: true });
    if (!plain(s)) s.within(view, () => {
      s.path(night ? '#3d4c85' : '#e9f5f3', rect(-34, -46, 68, 40), { flat: true, bare: true, op: 0.6 });
      if (night) { s.oval('#fdf3d0', 15, -74, 6, 6, { raw: true, bare: true, flat: true }); for (const [x, y] of [[-22, -82], [-8, -70], [-26, -60], [26, -58]]) s.oval('#fdf3d0', x, y, 0.8, 0.8, { raw: true, bare: true, flat: true }); } else for (const [x, y, r] of [[-14, -74, 8], [-6, -77, 10], [4, -74, 7]]) s.oval('#ffffff', x, y, r, r * 0.6, { flat: true, bare: true, op: 0.85 });
      s.path(night ? '#26365a' : '#a9cf96', 'M-34 -30Q-14 -42 6 -32T34 -36V-8H-34Z', { flat: true, bare: true }); s.path(night ? '#1f2d4c' : '#7fb56f', 'M-34 -20Q-10 -30 12 -20T34 -22V-8H-34Z', { flat: true, bare: true });
    });
    s.box('#fdfaf4', -1.8, -92, 3.6, 84, 0, { fine: true }); s.box('#fdfaf4', -33, -56, 66, 3.2, 0, { fine: true }); s.box('#ffffff', -42, -9, 84, 5, 1.4);
    s.curve('#8a6a4c', 2.2, 'M-60 -103H60'); for (const x of [-60, 60]) s.oval('#8a6a4c', x, -103, 2.6);
    s.both((side) => {
      const d = 'M-57 -102H-27C-29 -80 -30 -60 -42 -46C-36 -30 -36 -12 -38 4H-58C-60 -30 -59 -70 -57 -102Z';
      s.path(c, d); if (!plain(s)) s.within(d, () => { for (const x of [-52, -45, -38, -32]) s.curve(C.shade(c, 0.22), 1.3, `M${x} -102Q${x - 2} -70 ${x - 4 - side * 0.2} 4`, { op: 0.5 }); });
      s.path(C.shade(c, 0.24), 'M-58 -50Q-50 -43 -40 -46V-42Q-50 -38 -59 -45Z', { fine: true });
    });
  },
  /** The same without curtains, for a kitchen or a bathroom. */
  panes(s, c = '#fdfaf4') {
    const night = dark(s), view = rect(-46, -92, 92, 84);
    s.glow(0, -50, 80, night ? '#8fa7e6' : '#fff6dc', night ? 0.16 : 0.5); s.box(c, -52, -98, 104, 96, 2); s.path(night ? '#2a3766' : '#c6e6f5', view, { flat: true, fine: true });
    if (!plain(s)) s.within(view, () => { s.path(night ? '#26365a' : '#a9cf96', 'M-48 -34Q-20 -48 10 -34T48 -38V-6H-48Z', { flat: true, bare: true }); s.path(night ? '#1f2d4c' : '#86bb75', 'M-48 -22Q-12 -32 16 -20T48 -24V-6H-48Z', { flat: true, bare: true }); });
    for (const x of [-17, 14]) s.box(c, x, -92, 3.4, 84, 0, { fine: true }); s.box('#ffffff', -57, -9, 114, 6, 1.4);
  },
  picture(s, c = '#e08a4a') {
    const view = rect(-29, -92, 58, 78);
    if (!plain(s)) s.box(s.pic.light.dark, -35, -96, 74, 94, 1, { flat: true, bare: true, op: 0.13 });
    s.box('#c79a68', -36, -99, 72, 92, 1.4); s.path('#fbf5e9', view, { flat: true, fine: true });
    s.within(view, () => { s.oval(c, 6, -64, 14, 14, { flat: true, bare: s.pic.medium !== 'colouring' }); s.path(C.mix(c, '#3b4a5c', 0.55), 'M-30 -40Q-14 -58 4 -42T30 -46V-12H-30Z', { flat: true, bare: s.pic.medium !== 'colouring' }); s.path(C.mix(c, '#24303f', 0.8), 'M-30 -26Q-6 -38 12 -26T30 -28V-12H-30Z', { flat: true, bare: s.pic.medium !== 'colouring' }); });
  },
  mirrorglass(s, c = '#c79a68') { s.curve('#8a6a4c', 1.6, 'M-12 -97L0 -108L12 -97'); s.oval('#8a6a4c', 0, -108, 2.4); s.oval(c, 0, -50, 46, 50); s.oval('#dcebf0', 0, -50, 41, 45, { fine: true }); if (!plain(s)) { s.path('#ffffff', 'M-22 -80L-6 -88L-26 -26L-36 -40Z', { flat: true, bare: true, op: 0.55 }); s.path('#ffffff', 'M4 -92L10 -93L-10 -10L-16 -14Z', { flat: true, bare: true, op: 0.45 }); } },
  floorlamp(s, c = '#f4e3c4') {
    s.ground(0, 0, 16, 3); s.glow(0, -80, 62, '#ffdf9a', dark(s) ? 0.95 : 0.4);
    s.curve('#5a4a42', 1.8, 'M0 -2V-72'); s.oval('#5a4a42', 0, -1.6, 12, 2.6); s.path(c, 'M-13 -99H13L21 -70H-21Z', { raw: dark(s) && !plain(s) }); if (!plain(s)) s.path('#fff8e2', 'M-20 -73H20L21 -70H-21Z', { raw: true, bare: true, op: 0.8 });
  },
  pendant(s, c = '#3f5a6b') {
    s.glow(0, -6, 70, '#ffdf9a', dark(s) ? 0.9 : 0.42); s.curve('#4a4553', 1.6, 'M0 -260V-34');
    s.path(c, 'M-5 -36H5C10 -30 32 -26 34 -4H-34C-32 -26 -10 -30 -5 -36Z'); s.oval('#fff2c8', 0, -4, 33, 4.4, { raw: !plain(s), fine: true });
  },
  plant(s, c = '#d9896a') {
    s.ground(0, 0, 22, 4);
    const leaf = (deg, x, y, k, tint) => s.pic.group(`transform="translate(${x} ${y}) rotate(${deg}) scale(${k})"`, () => { const g = C.shade('#4f9a5c', tint), d = 'M0 0C-15 -10 -17 -32 0 -52C17 -32 15 -10 0 0Z'; s.curve(C.shade(g, 0.2), 1.6, 'M0 12V0'); s.path(g, d); s.curve(C.lit(g, 0.35), 1.1, 'M0 -2V-46', { op: 0.8 }); if (!plain(s)) s.path('#ffffff', 'M2 -6C12 -16 12 -30 2 -44Z', { flat: true, bare: true, op: 0.12 }); });
    for (const x of [-7, 0, 7]) s.curve('#4a7a4a', 1.8, `M${x * 0.5} -28Q${x} -44 ${x * 1.6} -56`);
    for (const [deg, x, y, k, tint] of [[-74, -8, -36, 0.62, 0.22], [72, 8, -38, 0.62, 0.18], [-46, -7, -46, 0.78, 0.1], [48, 7, -48, 0.8, 0.14], [-18, -4, -50, 0.92, 0], [20, 4, -52, 0.94, 0.06], [2, 0, -46, 0.86, -0.08]]) leaf(deg, x, y, k, tint);
    s.path(c, 'M-17 -30H17L13 -2Q0 1 -13 -2Z'); s.box(C.lit(c, 0.16), -19, -33, 38, 7, 2);
  },
  bookcase(s, c = '#a9774c') {
    s.ground(0, 0, 36, 4); s.box(c, -34, -100, 68, 98, 1.5); s.path(C.shade(c, 0.42), rect(-30, -96, 60, 90), { fine: true, flat: true });
    const colours = ['#c8553d', '#2f6f73', '#e0b04a', '#46557e', '#e9dcc4', '#8a4f6a', '#6f9a6a'];
    let k = 0;
    for (const [i, top] of [-96, -74, -52, -30].entries()) {
      const foot = top + 20;
      for (let x = -28; x < 22; ) {
        const w = 3.4 + ((k * 7) % 4), h = 12.5 + ((k * 5) % 5), gap = (i * 3 + k) % 9 === 8;
        if (gap) { x += 12; k++; continue; }
        if (x + w > 28) break;
        s.box(colours[(k * 3 + i) % colours.length], x, foot - h, w, h, 0.4, { fine: true }); x += w + 0.4; k++;
      }
      s.box(C.lit(c, 0.1), -31, foot, 62, 2.6, 0, { fine: true });
    }
    s.oval('#d9896a', 21, -56.5, 4.6, 4.4, { fine: true }); s.blob('#5fa56a', [21, -60, 15, -66, 20, -70, 25, -69, 28, -64], { fine: true });
  },
  armchair(s, c = '#d9a05b') {
    s.ground(0, 0, 46, 6); for (const x of [-30, 26]) s.path('#6b4a35', `M${x} -14H${x + 5}L${x + 3.6} 0H${x + 1.4}Z`);
    s.path(C.shade(c, 0.1), 'M-32 -30C-36 -72 -30 -94 0 -94C30 -94 36 -72 32 -30Z'); s.path(c, 'M-24 -34C-26 -66 -22 -84 0 -84C22 -84 26 -66 24 -34Z', { fine: true });
    s.box(C.lit(c, 0.1), -26, -44, 52, 18, 7); s.both(() => s.path(C.shade(c, 0.05), 'M-44 -14C-48 -34 -48 -56 -38 -57C-28 -58 -27 -48 -27 -14Z')); s.box(C.shade(c, 0.12), -34, -28, 68, 17, 5);
    s.turn(-8, 2, -52, () => s.box(C.mix(c, '#fff3e0', 0.72), -13, -66, 27, 24, 6, { fine: true }));
  },
  coffeetable(s, c = '#b98253') {
    s.ground(0, 0, 74, 10); for (const [x, y] of [[-48, 0], [44, 0], [-30, -10], [26, -10]]) s.path(C.shade(c, 0.32), `M${x} -52H${x + 6}L${x + 4} ${y}H${x + 1.4}Z`);
    s.oval(C.shade(c, 0.24), 0, -52, 76, 17); s.oval(c, 0, -57, 76, 17); if (!plain(s)) s.oval('#ffffff', -20, -61, 34, 6, { flat: true, bare: true, op: 0.16 });
    s.box('#46557e', -44, -68, 36, 6, 1); s.box('#e9dcc4', -41, -74, 31, 6, 1); s.path('#f4efe6', 'M16 -78H34L32 -62Q25 -59 18 -62Z'); s.curve('#f4efe6', 2.6, 'M34 -75Q42 -74 40 -68Q38 -65 32 -66');
  },
  bed(s, c = '#7f9bb5') {
    s.ground(0, 0, 84, 8); const wood = '#a9774c', linen = '#fbf6ec';
    s.box(wood, -68, -100, 136, 78, 7); if (!plain(s)) for (const x of [-34, 0, 34]) s.curve(C.shade(wood, 0.25), 1.2, `M${x} -97V-60`, { op: 0.6 });
    s.path(linen, 'M-66 -62H66L74 -40H-74Z'); for (const x of [-58, 4]) { s.box(linen, x, -82, 54, 27, 11); s.box(C.lit(c, 0.42), x + 8, -74, 38, 21, 9, { fine: true }); }
    s.path(c, 'M-72 -52Q-36 -59 0 -54T72 -52L82 -8Q82 -3 76 -3H-76Q-82 -3 -82 -8Z'); s.path(linen, 'M-72 -53Q-36 -60 0 -55T72 -53L75 -40Q38 -45 0 -42T-75 -40Z', { fine: true });
    for (const x of [-50, -22, 14, 46]) s.curve(C.shade(c, 0.2), 1.5, `M${x} -40Q${x * 1.1 + 3} -24 ${f(x * 1.16)} -5`, { op: 0.5 });
    s.path(C.shade(c, 0.36), 'M-79 -22Q-40 -28 0 -24T79 -22L82 -8Q82 -3 76 -3H-76Q-82 -3 -82 -8Z', { op: 0.92 }); if (!plain(s)) for (let x = -72; x < 76; x += 8) s.curve(C.lit(c, 0.35), 1, `M${x} -22L${f(x * 1.03)} -4`, { op: 0.42 });
  },
  nightstand(s, c = '#a9774c') { s.ground(0, 0, 40, 5); for (const x of [-30, 25]) s.path(C.shade(c, 0.25), `M${x} -20H${x + 6}L${x + 5} 0H${x + 1}Z`); s.box(c, -36, -92, 72, 74, 3); s.box(C.lit(c, 0.12), -40, -98, 80, 9, 2); for (const y of [-82, -51]) { s.box(C.lit(c, 0.06), -30, y, 60, 27, 2, { fine: true }); s.oval('#f0c46a', 0, y + 13, 3.4); } },
  fridge(s, c = '#dfe6e6') { s.ground(0, 0, 27, 4); s.box(c, -25, -100, 50, 98, 5); s.curve(C.shade(c, 0.3), 1.2, 'M-25 -62H25'); for (const [y, h] of [[-80, 13], [-56, 22]]) s.box('#8d989e', 16, y, 2.8, h, 1.4, { fine: true }); if (!plain(s)) s.path('#ffffff', 'M-20 -96H-12V-8H-20Z', { flat: true, bare: true, op: 0.4 }); s.box('#f2d377', -14, -52, 12, 12, 0.6, { fine: true }); s.box('#e08a6a', -4, -46, 11, 9, 0.6, { fine: true }); },
  /** Cupboards below with sink and stove, a shelf and a hood above: 100 high, 230 wide. */
  counter(s, c = '#6f8f86') {
    s.ground(0, 0, 120, 4, 0.35); const top = '#e9dcc8', L = -115, W = 230;
    if (!plain(s)) { s.path('#fbf7ee', rect(L, -74, W, 32), { flat: true, bare: true }); for (let y = -74; y < -42; y += 8) for (let x = L + ((y / 8) % 2 ? 7 : 0); x < L + W - 2; x += 14) s.path('#f6efe2', rect(x + 0.5, y + 0.5, Math.min(13, L + W - x - 1), 7, 0.6), { flat: true, bare: true, op: 0.9 }), s.curve('#d9cdb9', 0.4, `M${x} ${y}H${Math.min(L + W, x + 14)}M${x} ${y}V${y + 8}`, { op: 0.8 }); }
    s.box(C.shade(c, 0.45), L + 3, -5, W - 6, 4, 0); s.box(c, L, -38, W, 34, 1);
    for (const x of [-112, -84, -56, 34, 62, 90]) { const w = x === 90 ? 23 : 26; s.box(C.lit(c, 0.09), x, -35.5, w, 28.5, 1.2, { fine: true }); s.box('#d9b25f', x + w / 2 - 4, -33, 8, 1.6, 0.8, { fine: true }); }
    s.box('#e7ebec', -26, -36, 56, 31, 1.6); s.box('#39424c', -20, -27, 44, 18, 1.4, { fine: true }); if (!plain(s)) s.path('#ffb45c', rect(-18, -14, 40, 4), { flat: true, bare: true, op: dark(s) ? 0.7 : 0.35 }); for (const x of [-18, -8, 2, 12, 22]) s.oval('#6b747c', x, -31.6, 1.8, 1.8, { fine: true });
    s.box(top, L - 2, -43, W + 4, 6, 1); s.box('#4b545c', -22, -44.6, 48, 2.4, 0.8, { fine: true });
    s.path('#d9604a', 'M-14 -58H8V-47Q-3 -44 -14 -47Z'); s.box(C.shade('#d9604a', 0.15), -16, -60, 26, 3.4, 1.6, { fine: true }); s.oval('#3b3036', -3, -61.4, 1.8, 1.4); s.curve('#3b3036', 1.5, 'M8 -55H16');
    s.curve('#9aa6ac', 2.6, 'M-72 -43V-56Q-72 -62 -65 -62Q-59 -62 -59 -56'); s.box('#c9d2d5', -84, -44, 30, 2.4, 1, { fine: true });
    s.box('#a9774c', 52, -56, 3, 13, 0); s.box('#a9774c', 58, -59, 3, 16, 0); s.path('#f4efe6', 'M49 -51H66L64 -42.6H51Z'); s.box('#c79a68', 80, -62, 20, 19, 9, { fine: true });
    s.path('#c3ced2', 'M-16 -100H20V-86L32 -76H-28L-16 -86Z'); s.box('#aebbc1', -28, -77, 60, 4, 1, { fine: true });
    for (const [x, w] of [[-112, 74], [42, 72]]) { s.box('#a9774c', x, -78, w, 3, 0.8); s.box('#a9774c', x, -97, w, 3, 0.8); }
    for (const [x, y, col] of [[-106, -78, '#f4efe6'], [-94, -78, '#e0b04a'], [-82, -78, '#f4efe6'], [48, -78, '#c8553d'], [60, -78, '#f4efe6'], [98, -78, '#6f9a6a']]) s.path(col, `M${x} ${y - 9}H${x + 9}L${x + 8} ${y}H${x + 1}Z`, { fine: true });
    for (const x of [-66, -58, -50]) s.oval('#f4efe6', x, -85, 6.4, 6.4, { fine: true }); for (const [x, h, col] of [[76, 13, '#e9dcc4'], [84, 11, '#d9896a'], [-104, 11, '#46557e'], [-99, 13, '#c8553d'], [-94, 10, '#e0b04a']]) s.box(col, x, (x > 0 ? -78 : -97) - h, x > 0 ? 7 : 4, h, 0.8, { fine: true });
    s.oval('#d9896a', 56, -101, 5, 4.4, { fine: true }); s.blob('#5fa56a', [56, -104, 46, -108, 50, -116, 57, -114, 64, -117, 66, -108], { fine: true });
  },
  bathtub(s, c = '#fbfaf6') { s.ground(0, 0, 96, 9); for (const x of [-66, 58]) s.path('#d9b25f', `M${x} -14H${x + 10}Q${x + 14} -4 ${x + 7} 0H${x + 3}Q${x - 4} -4 ${x} -14Z`); s.path(c, 'M-90 -76H90C90 -40 76 -10 52 -10H-52C-76 -10 -90 -40 -90 -76Z'); s.box(C.lit(c, 0.3), -96, -82, 192, 10, 5); s.curve('#d9b25f', 4, 'M70 -82V-104Q70 -112 60 -112H48V-104'); for (const [x, y, r] of [[-60, -86, 10], [-44, -92, 13], [-26, -88, 11], [-10, -90, 9], [8, -87, 10]]) s.oval('#ffffff', x, y, r, r * 0.9, { fine: true, op: 0.92 }); s.path('#e0a08a', 'M-34 -82H-8V-46H-34Z'); if (!plain(s)) s.curve('#ffffff', 2, 'M-34 -56H-8M-34 -52H-8', { op: 0.7 }); },
  basin(s, c = '#a9774c') { s.ground(0, 0, 50, 5); s.box(c, -46, -72, 92, 68, 3); for (const x of [-42, 2]) { s.box(C.lit(c, 0.1), x, -66, 40, 56, 2, { fine: true }); s.oval('#f0c46a', x < 0 ? -7 : 7, -40, 2.4); } s.box('#f3efe8', -50, -78, 100, 7, 2); s.path('#ffffff', 'M-26 -94H26Q24 -78 12 -77H-12Q-24 -78 -26 -94Z'); s.curve('#d9b25f', 3, 'M0 -94V-108Q0 -114 -8 -114V-108'); s.box('#7fb3ac', 34, -92, 9, 14, 2, { fine: true }); },
  fireplace(s, c = '#e9e2d6') { s.ground(0, 0, 62, 5); s.box(c, -56, -92, 112, 90, 1); s.box(C.lit(c, 0.35), -64, -100, 128, 10, 1.6); s.path('#3a2f35', 'M-32 -2V-52Q-32 -66 0 -66T32 -52V-2Z'); s.glow(0, -20, 60, '#ff9a3c', dark(s) ? 0.95 : 0.7); s.path('#ff8a2a', 'M-18 -6C-24 -26 -10 -30 -8 -46C2 -38 2 -30 6 -30C10 -34 9 -40 8 -44C22 -32 22 -14 16 -6Z', { raw: !plain(s) }); s.path('#ffe27a', 'M-9 -6C-12 -18 -3 -20 -1 -30C6 -22 10 -16 7 -6Z', { raw: !plain(s) }); for (const [x, k] of [[-20, 8], [16, -8]]) s.curve('#7a5038', 6, `M${x - 10} -5L${x + 12} ${-5 - k * 0.3}`); },
};

/** The four walls themselves, for scene.js: "room WALL FLOOR Y", "rug X Y W COLOUR", "sunlight X Y W". */
const ITEMS = {
  room(p, i, g) {
    const y = g.y(i.n[0], 72), wall = i.colours[0] || '#efe3d2', floor = i.colours[1] || '#c99a6b', line = p.m.line || p.m.flat, has = (w) => i.words.includes(w);
    p.shape(rect(-20, -20, p.W + 40, y + 20), wall, { flat: true, bare: true });
    if (!line) p.write(`<rect x="-20" y="-20" width="${p.W + 40}" height="${f(y + 20)}" fill="${p.radial([[0, '#ffffff', p.light.lamps ? 0.1 : 0.42], [0.6, '#ffffff', 0.05], [1, p.light.dark, 0.2]], { cx: p.light.side < 0 ? 0.24 : 0.76, cy: 0.4, r: 0.95 })}"/>`);
    if (has('panelled')) for (let x = 0.02 * p.W; x < p.W; x += p.W * 0.123) p.stroke(rect(x, y - 205, p.W * 0.107, 172), C.shade(wall, 0.16), 3);
    if (has('panelled')) p.stroke(`M0 ${f(y - 226)}H${p.W}`, C.shade(wall, 0.16), 6);
    if (has('tiles')) for (let k = 0; k * 62 < y; k++) { p.stroke(`M0 ${f(y - k * 62)}H${p.W}`, C.shade(wall, 0.12), 1.8); for (let x = k % 2 ? 0 : 62; x < p.W; x += 124) p.stroke(`M${f(x)} ${f(y - k * 62)}V${f(y - k * 62 - 62)}`, C.shade(wall, 0.12), 1.8); }
    p.shape(rect(-20, y, p.W + 40, p.H - y + 20), floor, { flat: true, bare: true });
    // Boards run towards the eye; tiles make a chequered floor.
    const cx = p.W / 2, up = y - 460, at = (x, v) => cx + (x - cx) * ((v - up) / (p.H - up));
    for (let x = -p.W * 0.9; x <= p.W * 1.9; x += 118) p.stroke(`M${f(at(x, y))} ${f(y)}L${f(at(x, p.H))} ${p.H}`, C.shade(floor, 0.2), 2.6, { op: line ? 1 : 0.6 });
    if (has('chequered')) for (const v of [0.1, 0.26, 0.5, 0.82]) p.stroke(`M0 ${f(y + (p.H - y) * v)}H${p.W}`, C.shade(floor, 0.2), 2.6, { op: 0.6 });
    else for (let k = 0; k < 13; k++) { const x = -p.W * 0.3 + k * 118 * 1.5, v = y + (p.H - y) * (0.08 + ((k * 0.37) % 0.86)); p.stroke(`M${f(at(x - (x + p.W * 0.9) % 118, v))} ${f(v)}H${f(at(x - (x + p.W * 0.9) % 118 + 118, v))}`, C.shade(floor, 0.2), 2.2, { op: 0.45 }); }
    if (!line) p.write(`<rect x="-20" y="${f(y)}" width="${p.W + 40}" height="${f(p.H - y + 20)}" fill="${p.linear([[0, p.light.dark, 0.26], [0.22, p.light.dark, 0.04], [1, '#ffffff', 0.12]])}"/>`);
    p.shape(rect(-20, y - 24, p.W + 40, 26), C.mix(wall, '#ffffff', 0.62), { flat: true, fine: true });
  },
  rug(p, i, g) {
    const x = g.x(i.n[0], 50), y = g.y(i.n[1], 90), w = g.w(i.n[2], 56) / 2, h = w * 0.2, c = i.colours[0] || '#c8705a', pale = i.colours[1] || C.mix(c, '#fff4e2', 0.7);
    if (i.words.includes('round')) { for (const [k, v] of [[1, c], [0.86, pale], [0.8, c], [0.44, pale], [0.38, c]]) p.shape(oval(x, y, w * k, h * 1.1 * k), v, { flat: true, fine: k < 1, bare: k < 1 && !p.m.line }); return; }
    const quad = (k, v, o) => p.shape(straight([x - w * 0.86 * k, y - h * k, x + w * 0.86 * k, y - h * k, x + w * k, y + h * k, x - w * k, y + h * k]), v, { flat: true, ...o });
    quad(1, c, {}); quad(0.9, pale, { bare: !p.m.line }); quad(0.84, c, { bare: !p.m.line });
    for (let k = -2; k <= 2; k++) p.shape(straight([x + k * w * 0.3 - w * 0.1, y, x + k * w * 0.3, y - h * 0.46, x + k * w * 0.3 + w * 0.1, y, x + k * w * 0.3, y + h * 0.5]), pale, { flat: true, bare: !p.m.line });
  },
  /** What the sun throws through a window onto the floor. */
  sunlight(p, i, g) {
    if (p.m.line || p.m.flat || p.light.lamps) return;
    const x = g.x(i.n[0], 30), y = g.y(i.n[1], 76), w = g.w(i.n[2], 14), lean = p.light.side < 0 ? 1 : -1, id = p.define('sunlit', (n) => `<filter id="${n}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>`);
    p.write(`<g filter="url(#${id})" opacity=".42" fill="#fff3cf">${[0, 1].map((k) => { const a = x + lean * 40 + (k - 1) * w * 0.52, d = 210; return `<path d="M${f(a)} ${f(y)}H${f(a + w * 0.47)}L${f(a + w * 0.58 + lean * d * 0.7)} ${f(y + d)}H${f(a - w * 0.03 + lean * d * 0.7)}Z"/>`; }).join('')}</g>`);
  },
};

// ------------------------------------------------------------ setting it up ---
const ROOMS = [
  [/\b(?:bed ?rooms?|guest rooms?|hotel rooms?)\b/, 'bedroom'], [/\b(?:kitchens?|kitchenettes?)\b/, 'kitchen'], [/\b(?:bath ?rooms?|wash ?rooms?|shower rooms?)\b/, 'bathroom'], [/\b(?:dining ?rooms?|dining areas?|breakfast nooks?)\b/, 'dining'],
  [/\b(?:nurser(?:y|ies)|(?:kids?|child|children|baby|play) ?s? ?(?:bed)?rooms?)\b/, 'nursery'], [/\b(?:home offices?|office rooms?|work ?rooms?|offices?|librar(?:y|ies)|stud(?:y|ies) rooms?|(?:cosy|cozy|small|modern|quiet|old|wooden|my|the|little) study(?! of)|reading (?:room|nook|corner)s?)\b/, 'study'],
  [/\b(?:living ?rooms?|sitting ?rooms?|lounges?|family rooms?|drawing rooms?|loft|apartments?|flat interior|interiors?|cosy rooms?|cozy rooms?|(?:modern|empty|bright|warm|scandinavian|rustic) rooms?)\b/, 'living'],
];
// "An office chair" is a chair: behind the room itself comes nothing, or a word that goes on about it.
const GOES_ON = /^(?:$|(?:with|without|in|at|on|and|for|of|that|full|interiors?|designs?|scene|by|from|during|where|which|has|having|looking|overlooking|style|area|corner|space|after|under|next|or|made|painted|decorated|filled|while|as)\b)/;
const roomIn = (t) => {
  if (/\b(?:doll|escape|chat|waiting|court|class|ball|show|store)\b/.test(t)) return null;
  for (const [re, kind] of ROOMS) { const m = re.exec(t); if (m) return GOES_ON.test(t.slice(m.index + m[0].length).trim()) ? kind : null; }
  return null;
};
// wall, floor, the large piece, what stands out, wood
const LOOKS = {
  warm: ['#f0dfc8', '#c08a5c', '#5f8a7c', '#d9804f', '#a9774c'], sage: ['#d3dcc9', '#c89f72', '#e3b878', '#c8604a', '#9a6e48'], blue: ['#cfdde6', '#c9a27a', '#3f6284', '#e6a94c', '#a97f55'], rose: ['#f1dad2', '#bf9068', '#a85f62', '#e0b04a', '#a9774c'], stone: ['#e6e3dc', '#b8a58d', '#6d7886', '#d08a56', '#8f6f52'], deep: ['#3f5a5e', '#a9764c', '#d9a05b', '#e6cfa6', '#8a5f3f'],
};
const STYLE = [[/\b(?:scandinavian|minimal(?:ist)?|modern|bright|clean|white|japandi)\b/, 'stone'], [/\b(?:rustic|cosy|cozy|warm|country|farmhouse|boho|bohemian|autumn)\b/, 'warm'], [/\b(?:coastal|beach|marine|nautical)\b/, 'blue'], [/\b(?:dark|moody|elegant|luxur(?:y|ious)|victorian|gentleman)\b/, 'deep'], [/\b(?:green|natural|botanical)\b/, 'sage']];
const KNOWN = /\b(?:a|an|the|my|our|with|and|in|on|at|of|for|by|near|to|from|some|very|really|nice|small|large|big|little|tiny|huge|modern|cosy|cozy|bright|warm|rustic|scandinavian|minimal(?:ist)?|clean|white|japandi|country|farmhouse|boho|bohemian|autumn|coastal|beach|nautical|marine|dark|moody|elegant|luxury|luxurious|victorian|natural|botanical|beautiful|pretty|lovely|simple|old|new|style|styled|interior|design|room|house|home|apartment|flat|wooden|wood|floors?|walls?|colou?rs?|picture|drawing|night|evening|sunny|morning|daylight|day|light|plants?|windows?|curtains?|rugs?|carpet|cushions?|pillows?|books?|bookcase|book|shelf|shelves|bookshelf|bookshelves|fireplace|lamps?|sofa|couch|bed|double|tv|television|desk|chairs?|armchairs?|table|coffee|island|fridge|bathtub|tub|bath|mirror|full|lots|double|comfy|comfortable|quiet|looking|out|over|view)\b/g;
// What only a kitchen has here.
const ITS = { kitchen: /\b(?:cupboards?|cabinets?|counters?|worktops?)\b/g };

/**
 * @param subjects finds the things that a sentence names, from compose
 * @param tint other colours, one step for each; @param turn another arrangement: mirrored, then with the window in the middle
 * @returns { script, sure, missed, subject, room: true } or null when no room is meant
 */
function interior(t, { subjects, rnd, ratio = 1.5, tint = 0, turn = 0, read, alive, sizes = {} }) {
  const kind = roomIn(t);
  if (!kind) return null;
  // Without the name of the room: nobody is meant by "a kids room".
  const besides = t.replace(ROOMS.find(([, k]) => k === kind)[0], ' '), { found } = subjects(besides);
  const pick = (...a) => a[Math.floor(rnd() * a.length)], is = (re) => re.test(t), said = STYLE.find(([re]) => re.test(t))?.[1], names = Object.keys(LOOKS), first = said || pick('warm', 'sage', 'blue', 'rose', 'stone'), look = [...LOOKS[names[(names.indexOf(first) + tint) % names.length]]];
  // "Blue walls", "a green sofa", and "in blue" for all of it.
  const colourOf = (re) => { for (const m of t.matchAll(new RegExp(`\\b((?:(?:light|dark|pale|deep) )?[a-z]+) (?:${re})\\b`, 'g'))) if (read(m[1])) return read(m[1]); return null; };
  const all = /\bin (?:(?:shades|tones) of )?((?:(?:light|dark|pale|deep) )?[a-z]+)(?: (?:colou?rs|tones|and [a-z]+))?$/.exec(t), whole = all && read(all[1]);
  if (whole) (look[0] = C.mix(whole, '#fff8ee', 0.72)), (look[2] = whole);
  const [wall0, floor0, main0, pop, wood] = look, wall = colourOf('walls?|wallpaper') || wall0, floor = colourOf('floors?') || floor0;
  const of = (name) => found.find((o) => o.name === name), main = colourOf('sofa|couch|bed|cupboards|cabinets|kitchen|bathroom|bedroom|living ?room') || of('sofa')?.colour || main0;
  const night = is(/\b(?:night|evening|dark outside|moonlight|candle ?light)\b/), left = rnd() < 0.5 !== (turn % 2 === 1), X = (x) => (left ? x : 100 - x), wide = ratio > 1.15, s = [];
  s.push(`light ${night ? 'night' : 'studio'}`);
  const line = (name, x, y, size, colour = '', more = '') => s.push(`${name} ${Math.round(X(x) * 10) / 10} ${y} ${Math.round(size * 10) / 10}${colour ? ` ${colour}` : ''} near${more ? ` ${more}` : ''}`);
  const Y = 74, sun = (x, w) => night || s.push(`sunlight ${X(x)} ${Y + 0.4} ${w}`), rug = (w, y = 88, o = '') => s.push(`rug 50 ${y} ${w} ${colourOf('rug|carpet') || pop}${o}`);
  const curtain = colourOf('curtains?') || C.mix(wall, '#fffaf0', 0.6), extra = [];
  // Taller than wide, there is room for the main piece, the window and one thing beside it.
  const set = {
    living() {
      if (wide && turn % 4 > 1 && !is(/\bfireplace\b/)) {
        // The window in the middle, the sofa under it, shelves and an armchair on the sides.
        s.push(`room ${wall} ${floor} ${Y} panelled`); line('window', 50, 57, 44, curtain); line('bookcase', 8, 77, 62, wood); line('picture', 80, 40, 24, pop); line('picture', 91, 37, 16, main); if (of('tv')) line('tv', 86, 73, 22);
        line('floorlamp', 24, 78, 48); rug(56, 88.5, rnd() < 0.5 ? ' round' : ''); line('sofa', 50, 84, 46, main); line('armchair', 80, 91, 34, C.mix(pop, '#fff0dc', 0.2)); line('plant', 95, 90, 36); line('coffeetable', 46, 96, 18, wood); return;
      }
      s.push(`room ${wall} ${floor} ${Y}${rnd() < 0.4 ? ' panelled' : ''}`); line('window', wide ? 17 : 24, 64, 46, curtain); sun(wide ? 20 : 26, 13);
      const fire = is(/\bfireplace\b/), tv = !!of('tv');
      if (fire) line('fireplace', 82, 76, 40); else if (wide) line('bookcase', 90, 77, 60, wood);
      if (tv) line('tv', fire ? 60 : 78, 73, 24); else if (!fire) { line('picture', wide ? 48 : 66, 40, 24, pop); if (wide) line('picture', 60.5, 37, 16, main); }
      line('floorlamp', wide ? (fire ? 28 : 31) : 90, 78, 50); rug(wide ? 58 : 84); line('sofa', wide ? (fire ? 44 : 53) : 56, 84, wide ? 44 : 38, main);
      if (wide && !fire) line('armchair', 82, 91, 33, C.mix(pop, '#fff0dc', 0.2)); line('plant', wide ? 6.5 : 10, 91, 38); line('coffeetable', wide ? 48 : 50, 96, wide ? 17 : 15, wood);
    },
    bedroom() {
      s.push(`room ${wall} ${floor} ${Y} panelled`); line('window', wide ? 15 : 20, 65, 47, curtain); sun(wide ? 17 : 22, 13);
      if (!wide) line('picture', 66, 32, 20, pop); else { line('picture', 50, 37, 20, pop); line('picture', 62, 37, 20, main); }
      rug(wide ? 74 : 96, 90); line('nightstand', wide ? 29.5 : 16, 80, 18, wood); line('lamp', wide ? 29.5 : 16, 62.4, 15, '#f4e3c4'); line('nightstand', wide ? 82.5 : 92, 80, 18, wood); line('lamp', wide ? 82.5 : 92, 62.4, 15, '#f4e3c4');
      line('bed', 56, 90, wide ? 43 : 37, main); if (wide) line('plant', 94, 90, 40); if (wide) line('plant', 5.5, 92, 27, '#e9dcc4');
    },
    kitchen() {
      s.push(`room ${wall} ${floor} ${Y} chequered`); line('counter', wide ? 40 : 46, 77, wide ? 62 : 50, main); if (wide) line('fridge', 88, 77.4, 58, C.mix(main, '#ffffff', 0.72));
      if (wide) { line('pendant', 38, 34, 32, pop); line('pendant', 62, 34, 32, pop); } else line('pendant', 50, 30, 26, pop);
      rug(wide ? 52 : 76, 92.5); line('table', 50, 97, wide ? 33 : 30, wood); line('bowl', 43, wide ? 75.4 : 77.2, 10); line('vase', 57, wide ? 75.4 : 77.2, 15, '#f4efe6'); if (wide) line('plant', 94, 95, 30);
    },
    dining() {
      s.push(`room ${wall} ${floor} ${Y} panelled`); line('window', 20, 64, 47, curtain); sun(22, 13); line('picture', 66, 41, 25, pop); if (wide) line('picture', 78, 38, 18, main); rug(wide ? 66 : 92, 91);
      line('pendant', 50, 36, 34, main); line('chair', wide ? 28 : 18, 91, 40, main); line('chair', wide ? 72 : 82, 91, 40, main, 'flip'); line('table', 50, 95, wide ? 42 : 36, wood); line('vase', 50, wide ? 67.4 : 71, 18, '#f4efe6'); line('bowl', 39, wide ? 67.4 : 71, 9); line('plant', wide ? 93 : 92, 88, 36);
    },
    bathroom() {
      s.push(`room ${wall} ${floor} ${Y} tiles chequered`); line('panes', 26, 48, 28); sun(28, 14); line('mirrorglass', wide ? 78 : 76, 48, 27); line('basin', wide ? 78 : 78, 80, 26, wood); line('bathtub', wide ? 36 : 34, 88, wide ? 30 : 24, main0 === main ? '#fbfaf6' : main); s.push(`rug ${X(wide ? 62 : 56)} 93.5 ${wide ? 24 : 34} ${pop} round`); line('plant', wide ? 5.5 : 92, wide ? 86 : 96, 32);
    },
    study() {
      s.push(`room ${wall} ${floor} ${Y} panelled`); line('bookcase', 12, 77, 66, wood); if (wide) line('bookcase', 29, 77, 66, wood); line('window', wide ? 78 : 72, 62, 44, curtain); sun(wide ? 72 : 68, 13); if (wide) line('picture', 52, 41, 24, pop);
      rug(wide ? 60 : 88, 91); line('table', wide ? 57 : 60, 90, wide ? 42 : 36, wood); line('laptop', wide ? 56 : 58, wide ? 62.6 : 66, 14); line('lamp', wide ? 70 : 76, wide ? 62.6 : 66, 17, '#f4e3c4'); line('book', wide ? 45 : 44, wide ? 62.6 : 66, 6, pop);
      line('armchair', wide ? 24 : 18, 95, 34, main); line('plant', wide ? 94 : 92, 92, 40);
    },
    nursery() {
      s.push(`room ${wall} ${floor} ${Y}`); s.push(...[[42, 24], [50, 11], [60, 23], [68, 9], [91, 12], [94, 27], [57, 38]].map(([x, y]) => `star ${x} ${y} 5 ${C.mix(pop, '#fff4e0', 0.45)} near`)); line('window', 20, 65, 44, curtain); sun(22, 13); line('picture', wide ? 80 : 74, 44, 22, main); rug(wide ? 50 : 80, 92, ' round');
      line('bed', wide ? 62 : 62, 86, wide ? 35 : 30, main); line('bear', wide ? 30 : 24, 93, 20, '#c99a6b'); line('ball', wide ? 44 : 46, 96, 8, pop); line('chest', wide ? 90 : 90, 90, 19, wood); line('plant', 5.5, 90, 28);
    },
  };
  set[kind]();
  // Whoever is in it stands in front; what is part of the room already has its place.
  const has = new Set(s.map((x) => x.split(' ')[0])), guests = found.filter((o) => !has.has(o.name) && !((o.name === 'table' && kind === 'living') || o.name === 'bed' || (o.name === 'book' && has.has('bookcase')) || o.name === 'flower' || o.name === 'sofa'));
  guests.slice(0, 3).forEach((o, k) => { const who = alive(o.name), size = Math.min(who ? 34 : 26, (sizes[o.name] || 44) * (who ? 0.72 : 0.5)); 
    // On the sofa or the bed when that is what they said, otherwise in front.
    const on = who && k === 0 && new RegExp(`\\b(?:on|in) (?:(?:a|an|the|my|his|her|its) )?(?:[a-z]+ )?(sofa|couch|bed|armchair)\\b`).exec(t), under = on && s.find((x) => x.startsWith(`${{ couch: 'sofa' }[on[1]] || on[1]} `));
    const human = o.name === 'person', [, ux, uy, us] = under ? under.split(' ') : [], [up, big] = { sofa: [0.27, 0.56], bed: [0.36, 0.42], armchair: [0.38, 0.62] }[under?.split(' ')[0]] || [];
    const colour = o.colour ? ` ${o.colour}` : '';
    if (under && human) extra.push(`${o.as || o.name} ${Number(ux) + (left ? 6 : -6)} ${uy} ${Math.round(us * 1.06)}${colour} sitting:air near`);
    else if (under) extra.push(`${o.name} ${Number(ux) + (us > 40 ? (left ? 6 : -6) : 0)} ${Math.round((uy - us * up) * 10) / 10} ${Math.round(us * big)}${colour} near`);
    else extra.push(`${o.name} ${X([wide ? 34 : 36, wide ? 68 : 74, 20][k])} ${97 - k} ${Math.round(size)}${colour} near`);
  });
  // A red table, a yellow lamp: what they gave a colour gets it, whatever the look of the room is.
  for (const o of found) if (o.colour && !guests.includes(o)) { const i = s.findIndex((x) => x.startsWith(`${o.name === 'table' && kind === 'living' ? 'coffeetable' : o.name} `)); if (i > 0 && o.name !== 'plant') s[i] = s[i].replace(/^(\w+(?: [\d.-]+){3})(?: #\w+)?/, `$1 ${o.colour}`); }
  // Whoever sits on something comes right after it, so that the table still stands in front.
  for (const x of extra) { const seat = /sitting:air/.test(x) || s.some((y) => /^(?:sofa|bed|armchair) /.test(y) && Math.abs(y.split(' ')[1] - x.split(' ')[1]) < 7 && Number(x.split(' ')[2]) < Number(y.split(' ')[2]) - 5) ? s.findIndex((y) => /^(?:sofa|bed) /.test(y)) : -1; if (seat > 0) s.splice(seat + 1, 0, x); else s.push(x); }
  const missed = besides.replace(KNOWN, ' ').replace(ITS[kind] || /$^/, ' ').split(/\s+/).filter((w) => w && !read(w) && !found.some((o) => (o.words || [o.as, o.name, `${o.as}s`]).includes(w)) && !/^\d+$/.test(w));
  s.push(`seed ${Math.floor(rnd() * 9000) + 1}`);
  return { script: s.join(' | '), sure: !missed.length, missed, subject: kind, room: true };
}

module.exports = { HOME, ITEMS, interior, roomIn };
