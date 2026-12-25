'use strict';
// How leaves breathe and motors turn, what the Moon does to the sea and the air to the
// light: things of nature and physics that are asked for, with the forces and the flow that
// one can not see drawn in. Made as in figures-nature.js.
const f = (v) => v.toFixed(1), TAU = Math.PI * 2;
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i, n));
const line = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`;
const tip = (p, x, y, deg, c, s = 9) => p.g(x, y, 1, deg, () => p.q(`M${s} 0L${-s} ${-s * 0.8}L${-s * 0.5} 0L${-s} ${s * 0.8}Z`, c));
/** An arrow from here to there. */
const arrow = (p, x0, y0, x1, y1, c, w = 6, s = 11) => { const a = Math.atan2(y1 - y0, x1 - x0); p.l(`M${f(x0)} ${f(y0)}L${f(x1 - Math.cos(a) * s)} ${f(y1 - Math.sin(a) * s)}`, c, w); return tip(p, x1 - Math.cos(a) * s * 0.7, y1 - Math.sin(a) * s * 0.7, (a * 180) / Math.PI, c, s); };
const land = (p, x, y, r, k = 1) => p.g(x, y, r / 100, 0, () => p.q('M-62 -62C-30 -92 16 -84 12 -58C8 -36 -18 -40 -22 -18C-26 2 -54 6 -72 -12C-84 -30 -78 -46 -62 -62ZM14 -2C44 -16 78 -4 78 18C74 50 48 74 30 66C16 58 22 36 10 26C0 18 2 4 14 -2Z', '#5cb85a', k));
const earth = (p, x, y, r) => (p.b(x, y, r, 'blue'), land(p, x, y, r), p.s(`M${x - r * 0.72} ${y - r * 0.3}A${r * 0.8} ${r * 0.8} 0 0 1 ${x - r * 0.1} ${y - r * 0.8}A${r * 0.95} ${r * 0.95} 0 0 0 ${x - r * 0.72} ${y - r * 0.3}Z`, 0.45));
const wave = (x0, x1, y, by, long, turn = 0) => { const n = 60, a = (turn * Math.PI) / 180; return line(many(n + 1, (i) => { const s = ((x1 - x0) * i) / n, v = Math.sin((s / long) * TAU) * by; return [x0 + s * Math.cos(a) - v * Math.sin(a), y + s * Math.sin(a) + v * Math.cos(a)]; })); };
const cloud = (p, x, y, k, c = ['#ffffff', '#d3e2f1']) => p.g(x, y, k, 0, () => p.n('M-44 22C-66 22 -68 -8 -46 -10C-46 -36 -10 -44 4 -24C20 -38 46 -22 42 -2C64 -2 64 22 44 22Z', c), { how: 'bob', ms: 4200, by: 3 });
const pine = (p, x, y, k) => p.g(x, y, k, 0, () => p.R(-3, 0, 6, 12, 1, 'bark').f('M0 -20L15 4H-15Z', 'moss').f('M0 -36L12 -10H-12Z', 'green'));

module.exports = {
  leafsection: [500, 390, (p) => {
    p.r(-236, -150, 472, 288, 10, '#eaf7d2');
    p.n('M-236 -168C-160 -176 -60 -162 20 -170S180 -164 236 -170V-150H-236Z', ['#fff6c9', '#e8d98a']).s('M-230 -165C-160 -172 -60 -158 20 -166S180 -160 230 -166V-162C120 -158 -100 -158 -230 -160Z', 0.8);
    many(10, (i) => p.r(-234 + i * 47, -150, 44, 30, 9, '#d9efae').c(-212 + i * 47, -135, 5, '#8a63e0', 0.6));
    // Tall cells below the light, each full of green grains.
    many(11, (i) => { const x = -233 + i * 42.6; if (i > 9) p.r(x, -116, 38, 96, 15, '#9ed46c'); else p.r(x, -116, 39, 98, 16, '#9ed46c'); many(8, (k) => p.e(x + 10 + (k % 2) * 19, -100 + Math.floor(k / 2) * 21 + (k % 2) * 6, 7.4, 5.2, '#2f8a48')); });
    // Round ones further down, with air between them.
    [[-206, 16, 27], [-152, 34, 29], [-196, 72, 26], [-104, 6, 24], [-124, 84, 25], [100, 10, 27], [152, 30, 28], [208, 10, 25], [206, 70, 27], [128, 80, 25], [-62, 92, 18]].forEach(([x, y, r]) => { p.b(x, y, r, '#b5e085', 0.3).o(x, y, r, '#74b54c', 3); many(5, (k) => p.e(x + Math.cos((k / 5) * TAU + x) * r * 0.62, y + Math.sin((k / 5) * TAU + x) * r * 0.62, 6.6, 4.8, '#2f8a48')); });
    // The vein: water comes up in one half, sugar leaves in the other.
    p.b(14, 26, 54, '#d6ecb0', 0.3).o(14, 26, 54, '#74b54c', 4).q('M-32 20A46 46 0 0 1 60 20Z', '#8fc6ee').q('M-32 32A46 46 0 0 0 60 32Z', '#f4b06a'); [[-10, 4, 8], [10, -4, 10], [32, 4, 8], [-2, 12, 4], [24, 13, 5]].forEach(([x, y, r]) => p.c(x, y, r, '#e4f4ff').o(x, y, r, 'blue', 2.6)); [[-8, 44, 6], [8, 52, 7], [26, 46, 6], [40, 40, 4], [10, 40, 4]].forEach(([x, y, r]) => p.c(x, y, r, '#fff0dc').o(x, y, r, '#d97a24', 2.4));
    many(10, (i) => { const x = -234 + i * 47; if (i === 7 || i === 2) return; p.r(x, 112, 44, 26, 9, '#d9efae').c(x + 22, 125, 4.6, '#8a63e0', 0.6); });
    [-117, 118].forEach((x) => p.f(`M${x - 28} 108C${x - 8} 104 ${x - 4} 118 ${x - 8} 142C${x - 26} 146 ${x - 36} 122 ${x - 28} 108ZM${x + 28} 108C${x + 8} 104 ${x + 4} 118 ${x + 8} 142C${x + 26} 146 ${x + 36} 122 ${x + 28} 108Z`, '#4fae5a').c(x - 20, 124, 4.6, '#d6f3b4').c(x + 20, 124, 4.6, '#d6f3b4'));
    p.g(0, 0, 1, 0, () => [-180, -60, 60, 180].forEach((x) => arrow(p, x - 12, -194, x, -124, 'amber', 5, 9)), { how: 'glow', ms: 1400 });
    p.g(0, 0, 1, 0, () => arrow(p, -117, 190, -117, 98, 'ink', 6), { how: 'rise', ms: 2100, by: -14 }); p.g(0, 0, 1, 0, () => { arrow(p, 110, 96, 110, 186, 'red', 6); arrow(p, 128, 96, 128, 174, 'blue', 5, 9); }, { how: 'rise', ms: 2100, by: 14, wait: 500 });
  }, { 'cuticle|wax': [60, -164], 'upper epiderm': [-140, -138], 'palisade': [-170, -66], 'spong': [152, 32], 'chloroplast': [-138, -74], 'xylem': [10, -4], 'phloem': [8, 52], 'vein|bundle': [-38, 20], 'lower epiderm': [-20, 126], 'epiderm': [-140, -138], 'guard': [-140, 124], 'stoma|pore': [-117, 126], 'air space|air|gap': [-160, 100], 'carbon|co2|co₂': [-117, 176], 'oxygen|o2|o₂': [110, 172], 'water': [128, 160], 'light|sun': [60, -184] }],

  circuit: [480, 340, (p) => {
    const way = 'M-190 -30V-112H190V112H-190V30';
    p.r(-228, -150, 456, 300, 26, '#eef2f9').l(way, '#2a1650', 15, 0.12).l(way, '#c9713a', 9).l(way, '#ffd9b3', 2.6, 0.8);
    p.g(0, 0, 1, 0, () => p.l('M-190 30V112H190V-112H-190V-30', '#fff3cf', 7, 0.95, '1 23'), { how: 'flow', ms: 1500 });
    // The battery: what pushes.
    p.tube(-218, -54, 56, 112, 9, '#38405c').tube(-218, -54, 56, 40, 9, 'orange').r(-203, -66, 26, 14, 4, 'steel').l('M-199 -34H-181M-190 -43V-25M-199 36H-181', 'white', 4.6);
    // The lamp: what it is for.
    p.glow(0, -128, 74, 'yellow', 0.7).c(0, -112, 30, '#fff6cc').o(0, -112, 30, '#d9a21f', 4).l('M-18 -104C-12 -122 -6 -122 -4 -108S4 -122 6 -108S14 -122 18 -104', 'orange', 4).r(-14, -86, 28, 14, 4, 'iron');
    p.g(0, -112, 1, 0, () => many(7, (i) => { const a = Math.PI + (i / 6) * Math.PI; p.l(`M${f(Math.cos(a) * 40)} ${f(Math.sin(a) * 40)}L${f(Math.cos(a) * 52)} ${f(Math.sin(a) * 52)}`, 'amber', 4.4); }), { how: 'glow', ms: 1300 });
    // What slows it down, and the gate that opens it.
    p.tube(156, -36, 68, 72, 16, '#e8d3a4', { lying: true }); p.R(156, -22, 68, 9, 0, 'red').R(156, -5, 68, 9, 0, 'violet').R(156, 12, 68, 9, 0, 'amber');
    p.R(-34, 104, 68, 16, 0, '#eef2f9').c(-34, 112, 9, 'iron').c(34, 112, 9, 'iron').g(-34, 112, 1, 0, () => p.l('M0 0L66 -4', 'iron', 8).l('M4 -2L62 -5', 'white', 2, 0.6), { how: 'sway', ms: 2600, by: 1.4, at: [0, 0] });
    arrow(p, 78, -132, 128, -132, 'blue', 5, 9); arrow(p, -78, 132, -128, 132, 'blue', 5, 9);
  }, { 'battery|cell|source|voltage|power': [-190, 14], 'bulb|lamp|light': [0, -112], 'resist': [190, 0], 'switch': [2, 110], 'wire|cable|conductor': [96, 112], 'electron|charge': [-120, -112], 'current|flow': [104, -132], 'plus|positive': [-190, -36], 'minus|negative': [-190, 38] }],

  motor: [500, 360, (p) => {
    // Two poles, a coil between them, and the ring that turns the current over.
    p.f('M-232 -110H-92C-122 -76 -122 34 -92 68H-232Z', 'red').f('M232 -110H92C122 -76 122 34 92 68H232Z', 'blue').s('M-226 -104H-108L-116 -92H-226ZM226 -104H110L116 -92H226Z', 0.35);
    p.l('M-196 -4V-40L-168 -4V-40', 'white', 8).l('M192 -34C180 -46 162 -38 168 -26C174 -16 194 -20 192 -8C190 4 170 4 164 -6', 'white', 8);
    p.g(0, 0, 1, 0, () => [-56, -20, 16].forEach((y) => p.l(`M-86 ${y}H86`, 'sky', 3.6, 0.9, '12 12')), { how: 'flow', ms: 1800 });
    p.tube(-8, -168, 16, 270, 5, 'steel');
    p.g(0, -20, 1, 0, () => { p.l('M-14 96V62H-62V-62H62V62H14V96', '#7a3a10', 20, 0.3).l('M-14 96V62H-62V-62H62V62H14V96', 'orange', 16).l('M-14 96V62H-62V-62H62V62H14V96', '#ffd9b3', 4, 0.8); });
    arrow(p, -62, 12, -62, -52, 'white', 5, 10); arrow(p, 62, -52, 62, 12, 'white', 5, 10);
    p.f('M-30 74H-4V112H-30ZM30 74H4V112H30Z', 'gold').r(-56, 84, 24, 18, 4, 'ink').r(32, 84, 24, 18, 4, 'ink');
    p.l('M-56 93H-110V150H-46M56 93H110V150H46', 'iron', 6).tube(-46, 130, 92, 40, 8, '#4fae5a', { lying: true }).r(-55, 142, 9, 16, 3, 'steel').l('M-34 150H-20M-27 143V157M20 150H34', 'white', 4);
    p.g(0, -150, 1, 0, () => { p.l('M-46 4C-40 -20 34 -24 46 -4', 'teal', 7); tip(p, 47, 2, 66, 'teal', 11); }, { how: 'sway', ms: 1500, by: 6 });
    // Up on the left and down on the right the current is pushed apart: one side away from us (a cross), the other towards us (a point).
    p.g(0, 0, 1, 0, () => { p.b(-62, 40, 17, 'green').l('M-69 33L-55 47M-55 33L-69 47', 'white', 4).b(62, 40, 17, 'green').c(62, 40, 5.4, 'white'); }, { how: 'glow', ms: 1100 });
  }, { 'north': [-206, -62], 'south': [206, -62], 'field': [-40, -20], 'magnet|stator': [-206, 40], 'coil|winding|rotor|armature|loop': [40, -62], 'commutator|ring': [17, 100], 'brush': [44, 93], 'shaft|axle': [0, -120], 'battery|source|current': [-24, 160], 'force|push': [62, 40], 'turn|rotat|spin': [46, -152], wire: [-110, 124] }],

  prism: [520, 330, (p) => {
    const c = ['#e5484d', '#f0803c', '#f5c33f', '#4fae5a', '#3f86e0', '#4b4fc4', '#8a4fd0'], g = [-6, 8];
    p.f('M-10 -140L110 96H-130Z', '#cfe6f7').q('M-10 -140L110 96H84L-14 -100Z', '#8fb9da', 0.6);
    // White light comes in, is bent, and leaves as a fan.
    p.l('M-256 62L-62 6', '#ffffff', 15).l('M-256 62L-62 6', '#c9ced9', 15, 0.45).l('M-254 61L-64 6', '#ffffff', 6);
    c.forEach((k, i) => { const y0 = -22 + i * 5, y1 = -92 + i * 30; p.f(`M-62 4L${42 + i * 2.4} ${y0}V${y0 + 5.4}L-62 7Z`, k, { fill: k, o: 0.8 }).q(`M${42 + i * 2.4} ${y0}L256 ${y1}V${y1 + 30.6}L${44.4 + i * 2.4} ${y0 + 5.4}Z`, k, 0.92); });
    p.l('M-10 -140L110 96H-130Z', '#7fa6c6', 5).s('M-20 -106L-104 72H-90L-14 -84Z', 0.65);
    p.g(g[0], g[1], 1, 0, () => p.l('M-168 26L-120 12', 'amber', 5, 0.9, '12 12'), { how: 'flow', ms: 1500 }); tip(p, -120, 23, -16, 'amber', 10);
  }, { 'white|sunlight|light in|incoming': [-190, 43], 'prism|glass': [-60, 74], 'bend|refract': [-62, 6], 'red|long': [222, -66], 'violet|purple|short': [222, 104], 'green|yellow': [210, 8], 'blue': [214, 44], 'spectrum|rainbow|colou?r': [170, 10] }],

  nuclear: [620, 380, (p) => {
    p.n('M-300 128H300V176H-300Z', ['#8bbf6a', '#5d8a4b']).n('M120 128H300V150H120Z', ['sky', 'blue']);
    // The strong shell with the hot heart in it.
    p.f('M-286 132V-60C-286 -146 -96 -146 -96 -60V132Z', '#c9d0dd').f('M-272 122V-58C-272 -128 -110 -128 -110 -58V122Z', '#eef2f9');
    p.r(-250, -14, 72, 122, 24, 'iron').r(-242, -4, 56, 104, 18, 'sky'); p.glow(-214, 56, 52, 'orange', 0.7); many(5, (i) => p.R(-236 + i * 10, 34, 6, 46, 2, 'orange')); many(4, (i) => p.R(-231 + i * 10, -66, 4, 84, 2, 'ink')); p.r(-238, -72, 48, 9, 3, 'ink');
    p.r(-164, -62, 40, 158, 18, 'steel').n('M-158 30H-130V78C-130 92 -158 92 -158 78Z', ['sky', 'blue']);
    const hot = 'M-186 8H-144V62', back = 'M-144 62H-150V84H-186';
    p.l(hot, 'red', 9).l(back, 'blue', 9);
    // Steam turns the wheels, the wheels turn the generator.
    p.l('M-144 -56V-92H-20V-34', '#c3ccda', 12).l('M-144 -56V-92H-20V-34', '#ffffff', 4, 0.9);
    p.f('M-34 -34L54 -62V50L-34 22Z', 'steel'); p.tube(-52, -11, 180, 11, 3, 'iron', { lying: true });
    p.g(0, 0, 1, 0, () => many(5, (i) => p.R(-24 + i * 16, -28 - i * 5, 6, 46 + i * 10, 2, 'blue')), { how: 'glow', ms: 700 });
    p.r(84, -40, 62, 70, 9, 'orange').f('M118 -30L100 0H114L108 22L130 -10H116L124 -30Z', 'yellow').l('M146 -26H176V-70', 'iron', 5).l('M164 -70H188M168 -60H184M176 -70V-86', 'iron', 4.4);
    // Below, it is cooled to water again and goes round.
    p.r(-30, 60, 104, 40, 8, 'steel').l('M54 50V62', '#c3ccda', 14).l('M-30 88H-88V102H-144V90', 'blue', 9).l('M-22 72H52C64 72 64 88 52 88H-12', 'teal', 6).l('M52 72H196M52 88H196', 'teal', 6);
    p.f('M186 128C208 60 206 0 196 -52H284C274 0 272 60 294 128Z', '#dfe3ea').E(240, -52, 44, 9, '#a9b2c2').q('M192 104H288L294 128H186Z', '#58b7d8', 0.6); p.g(240, -96, 1, 0, () => { cloud(p, 0, 0, 0.8, ['#ffffff', '#dfe8f2']); cloud(p, 14, -44, 0.6, ['#ffffff', '#dfe8f2']); }, { how: 'sway', ms: 3600, by: 2 });
    p.g(0, 0, 1, 0, () => p.l('M-130 -92H-36', '#7d8aa0', 4, 0.9, '12 12').l('M-40 88H-88', 'white', 3.6, 0.9, '12 12'), { how: 'flow', ms: 1500 });
  }, { 'control rod|rod': [-216, -44], 'reactor|core|fission|uranium|fuel': [-214, 58], 'containment|shell|dome': [-190, -114], 'steam gen|heat exchang|boiler': [-144, -30], 'steam': [-80, -92], 'turbine': [10, -10], 'generator': [116, 14], 'condenser': [22, 94], 'cooling tower|tower': [240, 30], 'grid|power line|electric': [176, -66], 'pump|cooling|water': [-88, 96] }],

  tides: [600, 340, (p) => {
    p.r(-296, -164, 592, 328, 24, '#1c2547'); many(26, (i) => p.c(-280 + ((i * 97) % 560), -150 + ((i * 61) % 300), 1.2 + (i % 3) * 0.5, 'white', 0.6));
    // The sea is drawn out towards the Moon, and on the far side it stays behind.
    p.e(-96, 0, 164, 104, '#58b7ee').o(-96, 0, 96, '#ffffff', 2.4, 0.5); earth(p, -96, 0, 92);
    p.g(0, 0, 1, 0, () => { arrow(p, 80, 0, 132, 0, 'amber', 8, 13); arrow(p, 62, -54, 108, -40, 'amber', 5, 10); arrow(p, 62, 54, 108, 40, 'amber', 5, 10); }, { how: 'push', ms: 1500, by: 1 });
    arrow(p, -272, 0, -286, 0, 'amber', 4, 8);
    p.b(222, 0, 42, '#d5d9e2'); [[206, -14, 9], [236, 10, 7], [216, 20, 5], [238, -18, 5]].forEach(([x, y, r]) => p.c(x, y, r, '#a8aebc', 0.8));
    p.g(-96, 0, 1, 0, () => { p.l('M-22 -122C-4 -128 14 -126 30 -118', 'white', 4); tip(p, 34, -115, 28, 'white', 9); }, { how: 'sway', ms: 1900, by: 5 }).l('M-96 -92V-104M-96 92V104', 'white', 4);
  }, { 'near|facing|towards': [54, 0], 'far|opposite|other side|inertia': [-248, 0], 'high tide|high water|bulge': [50, 10], 'low tide|low water': [-96, -99], 'gravity|pull|attract': [100, 0], 'moon': [222, 0], 'earth|rotation|turn': [-96, 40], 'ocean|sea|water': [36, 44] }],

  seasons: [680, 380, (p) => {
    p.r(-336, -184, 672, 368, 24, '#1c2547'); many(30, (i) => p.c(-320 + ((i * 113) % 640), -172 + ((i * 67) % 340), 1.2 + (i % 3) * 0.5, 'white', 0.55));
    p.l('M-240 0a240 118 0 1 0 480 0a240 118 0 1 0 -480 0', '#8ea3d8', 3, 0.7, '3 9'); p.glow(0, 0, 110, 'amber', 0.7).b(0, 0, 46, 'yellow');
    // The axis always leans the same way: so the north has the sun on one side, and lacks it on the other.
    [[-240, 0, 0], [0, 118, -90], [240, 0, 180], [0, -118, 90]].forEach(([x, y, a], i) => { const r = i % 2 ? 38 : 48; p.g(x, y, 1, 0, () => { earth(p, 0, 0, r); p.g(0, 0, 1, a, () => p.d(`M0 ${-r}A${r} ${r} 0 0 0 0 ${r}Z`, 0.55)); p.g(0, 0, 1, 23, () => p.l(`M0 ${-r - 20}V${-r + 1}M0 ${r - 1}V${r + 16}`, 'red', 5).l(`M${-r + 1} 0C${-r * 0.5} ${r * 0.24} ${r * 0.5} ${r * 0.24} ${r - 1} 0`, 'white', 2.6, 0.85)); }); });
    p.g(0, 0, 1, 0, () => { [-26, 0, 26].forEach((y) => { arrow(p, -62, y * 0.7, -176, y, 'amber', 4.4, 9); arrow(p, 62, y * 0.7, 176, y, 'amber', 4.4, 9); }); }, { how: 'glow', ms: 1500 });
    tip(p, -150, 92, 28, '#8ea3d8', 11); tip(p, 150, -92, 208, '#8ea3d8', 11); tip(p, 150, 92, -28, '#8ea3d8', 11); tip(p, -150, -92, 152, '#8ea3d8', 11);
  }, { 'summer|june': [-240, -20], 'winter|december': [240, -20], 'spring|march': [0, -118], 'autumn|fall|september': [0, 118], 'axis|tilt|lean': [-217, -56], 'orbit|year|path': [170, 83], 'sun|star': [0, 0], 'equator': [240, 14], 'ray|light': [120, 0] }],

  greenhouse: [580, 390, (p) => {
    p.n('M-284 -190H284V120H-284Z', ['#28356b', '#5b8fd4', '#c9e8fa']).n('M-284 104C-160 74 -60 96 40 84S220 70 284 92V190H-284Z', ['#7cc36a', '#4a8a48']).n('M60 92C120 78 220 74 284 92V190H110C90 150 70 120 60 92Z', ['#58b7ee', '#2f6fc4']);
    // The blanket of gas that lets light in and holds warmth back.
    p.n('M-284 -72C-150 -112 150 -112 284 -72V-22C150 -62 -150 -62 -284 -22Z', [['#ffd9a0', 0.75], ['#ffb26b', 0.4]]);
    const co2 = (x, y, k) => p.g(x, y, k, 0, () => p.b(-13, 0, 8, 'red').b(13, 0, 8, 'red').b(0, 0, 9, 'ink')); [[-236, -52, 0.9], [-176, -74, 0.8], [-52, -84, 0.9], [18, -76, 0.8], [98, -84, 0.9], [170, -66, 0.9], [240, -54, 0.8], [-110, -66, 0.75]].forEach((q) => co2(...q));
    p.glow(-236, -150, 74, 'yellow', 0.8).b(-236, -150, 30, 'yellow');
    p.g(0, 0, 1, 0, () => { arrow(p, -206, -122, -100, 78, 'yellow', 9, 14); arrow(p, -190, -136, -22, 74, 'yellow', 9, 14); }, { how: 'glow', ms: 1700 });
    // Warm ground sends heat up: a little gets out, most of it comes back.
    const heat = (x0, y0, long, deg) => { p.l(wave(x0, x0 + long, y0, 6, 26, deg), 'red', 5.6); const a = (deg * Math.PI) / 180; tip(p, x0 + Math.cos(a) * (long + 8), y0 + Math.sin(a) * (long + 8), deg, 'red', 12); };
    p.g(0, 0, 1, 0, () => heat(44, 70, 236, -76), { how: 'rise', ms: 2600, by: -10 }); p.g(0, 0, 1, 0, () => { heat(136, 66, 118, -80); heat(178, -44, 104, 80); }, { how: 'glow', ms: 1500 }); p.g(0, 0, 1, 0, () => heat(232, -36, 98, 84), { how: 'rise', ms: 2300, by: 12, wait: 500 });
    pine(p, -214, 104, 1.2); pine(p, -186, 110, 0.9); p.r(-150, 118, 66, 44, 3, 'brick').r(-138, 82, 12, 38, 2, 'brick').r(-112, 90, 12, 30, 2, 'brick'); p.g(-130, 66, 0.5, 0, () => cloud(p, 0, 0, 1, ['#d5d9e2', '#a4acbb']), { how: 'bob', ms: 2600, by: 6 });
  }, { 'sun|short.?wave|incoming': [-160, -36], 'escap|space|leave|out': [96, -140], 'greenhouse gas|gases|co2|co₂|carbon|methane|blanket|atmosphere': [-52, -84], 'trapped|return|back|re.?radiat|held|reflect': [186, 0], 'infrared|heat|radiat|warm': [146, 10], 'surface|ground|earth|land|absorb': [-60, 130], 'factor|emission|burn|fossil': [-116, 140], 'ocean|sea': [200, 130] }],

  atmosphere: [420, 460, (p) => {
    const band = [[-226, -150, '#141b3c', '#1d2a5a'], [-150, -62, '#1d2a5a', '#2c4a8c'], [-62, 18, '#2c4a8c', '#4a7cc4'], [18, 108, '#4a7cc4', '#79b4e6'], [108, 226, '#79b4e6', '#d3edfb']];
    band.forEach(([y0, y1, a, b]) => p.n(`M-206 ${y0}H206V${y1}H-206Z`, [a, b])); [-150, -62, 18, 108].forEach((y) => p.l(`M-206 ${y}H206`, 'white', 2.4, 0.55, '3 9'));
    many(24, (i) => p.c(-196 + ((i * 83) % 392), -218 + ((i * 37) % 130), 1.2 + (i % 3) * 0.5, 'white', 0.75));
    p.g(70, -188, 0.62, -14, () => p.use('satellite', 0, 0, 1));
    p.g(0, 0, 1, 0, () => { p.l('M-190 -96C-140 -132 -100 -72 -46 -104S30 -124 70 -98', '#5fe0a0', 17, 0.4).l('M-190 -106C-140 -142 -100 -82 -46 -114S30 -134 70 -108', '#b79bf5', 9, 0.4); }, { how: 'glow', ms: 2300 });
    p.l('M176 -52L116 -16', 'amber', 5, 0.7).l('M168 -40L128 -16M158 -50L118 -28', 'amber', 3, 0.5).b(110, -12, 9, 'orange');
    p.l('M-206 76H206', '#c9b6f6', 13, 0.45); p.g(-76, 50, 1, 0, () => p.f('M-22 -10C-22 -40 22 -40 22 -10C22 4 8 12 5 22H-5C-8 12 -22 4 -22 -10Z', 'white').r(-6, 26, 12, 9, 2, 'brick').l('M-5 22L-5 27M5 22L5 27', 'ink', 2), { how: 'bob', ms: 2600, by: 6 });
    p.g(84, 134, 0.6, 0, () => p.use('plane', 0, 0, 1)); cloud(p, -120, 146, 0.72); cloud(p, 150, 166, 0.6); cloud(p, 20, 160, 0.5);
    p.f('M-206 226V206L-150 172L-104 204L-52 156L10 208L60 188L118 212L206 200V226Z', '#6f7f8f').f('M-70 173L-52 156L-32 173L-46 178L-54 172L-62 179Z', 'white').n('M-206 212C-100 200 60 220 206 208V226H-206Z', ['#6cbf5c', '#3f8a48']);
  }, { 'troposphere|weather': [-160, 190], 'stratosphere': [150, 36], 'ozone': [30, 76], 'mesosphere': [20, -30], 'thermosphere': [160, -90], 'exosphere|space': [-120, -186], 'aurora|northern light': [-60, -104], 'meteor|shooting': [110, -12], 'satellite|station': [70, -188], 'balloon': [-76, 36], 'plane|aircraft|jet': [84, 134], 'cloud': [-120, 150], 'ground|surface|everest|mountain': [-52, 176] }],

  matter: [640, 300, (p) => {
    const jar = (x, fn) => p.g(x, 0, 1, 0, () => { p.r(-88, -112, 176, 220, 24, '#e3f1fb', { o: 0.9 }); fn(); p.l('M-88 -90V84C-88 100 -80 108 -64 108H64C80 108 88 100 88 84V-90', '#8fb0cc', 5).tube(-94, -122, 188, 18, 8, 'steel', { lying: true }).s('M-74 -86H-62V66C-70 62 -74 56 -74 46Z', 0.75); });
    jar(-212, () => p.g(0, 0, 1, 0, () => many(20, (i) => p.b(-52 + (i % 5) * 26, 90 - Math.floor(i / 5) * 26, 13, 'blue')), { how: 'sway', ms: 260, by: 0.5, at: [0, 60] }));
    jar(0, () => { p.q('M-82 -8C-50 -18 -20 0 10 -8S60 -16 82 -8V84C82 96 76 102 64 102H-64C-76 102 -82 96 -82 84Z', '#8fd0ee', 0.55); const at = [[-62, 84], [-34, 88], [-6, 82], [24, 88], [54, 84], [-50, 56], [-20, 58], [10, 54], [40, 58], [66, 50], [-66, 28], [-36, 28], [-4, 26], [28, 30]]; p.g(0, 0, 1, 0, () => at.slice(0, 7).forEach(([x, y]) => p.b(x, y, 13, 'teal')), { how: 'bob', ms: 1500, by: 4 }).g(0, 0, 1, 0, () => at.slice(7).forEach(([x, y]) => p.b(x, y, 13, 'teal')), { how: 'bob', ms: 1200, by: -5 }); });
    jar(212, () => { const at = [[-50, 70, 20, -14], [30, 84, -18, -12], [58, 14, -14, 18], [-20, 10, 18, 12], [-58, -46, 20, 8], [18, -58, 12, 18], [62, -76, -18, 10]]; at.forEach(([x, y, a, b]) => p.l(`M${x} ${y}l${-a * 1.6} ${-b * 1.6}`, 'orange', 4, 0.4)); p.g(0, 0, 1, 0, () => at.slice(0, 4).forEach(([x, y]) => p.b(x, y, 13, 'orange')), { how: 'bob', ms: 620, by: 13 }).g(0, 0, 1, 0, () => at.slice(4).forEach(([x, y]) => p.b(x, y, 13, 'orange')), { how: 'push', ms: 540, by: 12 }); });
    p.g(0, 0, 1, 0, () => { arrow(p, -122, -28, -90, -28, 'red', 7, 11); arrow(p, 90, -28, 122, -28, 'red', 7, 11); }, { how: 'glow', ms: 1300 }); arrow(p, -90, 30, -122, 30, 'blue', 7, 11); arrow(p, 122, 30, 90, 30, 'blue', 7, 11);
  }, { 'solid|ice': [-212, 52], 'liquid|water': [0, 56], 'gas|steam|vapou?r': [212, -10], 'melt': [-106, -28], 'freez': [-106, 30], 'boil|evaporat': [106, -28], 'condens': [106, 30] }, 'wide'],
};
