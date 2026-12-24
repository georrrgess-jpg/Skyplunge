'use strict';
// Vehicles, buildings, food, things of the house, and people in costume.
// Each is 100 units high, feet at 0,0, in the light of the picture.
const C = require('./colour');
const { smooth, oval, f } = require('./pic');
const { limb, coat } = require('./animals');

const DARK = '#2f2a38';
const wheel = (s, x, y, r, c = '#c9ced8') => { s.oval('#2b2833', x, y, r, r); s.oval(c, x, y, r * 0.56, r * 0.56, { fine: true }); s.oval(C.shade(c, 0.4), x, y, r * 0.16, r * 0.16, { flat: true, bare: true }); };
/** Glass: sky at the top, dark below, and one slanting light. */
const pane = (s, d, x, y, w, h, on = false) => { const lamp = on || s.pic.light.lamps; s.path(lamp ? '#ffe2a0' : '#a9d3ea', d, { fine: true, raw: lamp && !s.pic.m.line }); if (!s.pic.m.line && !s.pic.m.flat) s.within(d, () => s.path('#ffffff', `M${f(x + w * 0.1)} ${f(y + h)}L${f(x + w * 0.5)} ${f(y)}H${f(x + w * 0.74)}L${f(x + w * 0.34)} ${f(y + h)}Z`, { flat: true, bare: true, op: 0.45 })); };
const window_ = (s, x, y, w, h) => { pane(s, `M${x} ${y}H${x + w}V${y + h}H${x}Z`, x, y, w, h); };
const shine = (s, d, op = 0.4) => s.pic.m.line || s.pic.m.flat || s.path('#ffffff', d, { flat: true, bare: true, op });
const inside = (s, d, fn) => s.within(d, fn);

const RIDE = {
  airplane(s, c = '#f7f8fb') {
    const accent = '#3f7fdc';
    s.path(C.shade(c, 0.24), 'M-6 -56L-26 -84L-16 -86L18 -58Z');
    s.path(accent, 'M-70 -52L-88 -86L-74 -87L-50 -58Z');
    s.path(C.shade(c, 0.16), 'M-66 -48L-86 -40L-78 -38L-54 -43Z');
    const body = 'M-78 -52C-66 -60 -40 -63 0 -63H40C62 -63 78 -54 82 -47C76 -40 58 -37 36 -37H-10C-40 -38 -64 -44 -78 -52Z';
    s.path(c, body);
    inside(s, body, () => { s.path(accent, 'M-90 -47C-40 -44 30 -44 92 -47V-43C40 -39 -40 -39 -90 -43Z', { flat: true, bare: true }); });
    for (let x = -42; x < 44; x += 9.4) s.box('#4f7fae', x, -56, 4.6, 5.4, 2, { fine: true });
    pane(s, 'M56 -58C64 -57 70 -54 74 -51H58C56 -53 55.6 -56 56 -58Z', 56, -58, 18, 7);
    s.oval('#8c95a6', -2, -27, 10, 5);
    s.path(C.shade(c, 0.1), 'M-8 -44L-40 -12L-26 -12L26 -44Z');
    s.path(accent, 'M-34 -18L-40 -12L-26 -12L-19 -18Z', { flat: true, bare: true });
    s.oval('#8c95a6', 12, -30, 11, 5.4); s.oval('#3b3f4d', 22, -30, 2, 4.6, { flat: true, fine: true });
  },
  helicopter(s, c = '#e5484d') {
    s.path(C.shade(c, 0.1), 'M-20 -56L-76 -62L-78 -56L-20 -40Z');
    s.path(c, 'M-74 -58L-86 -80L-76 -80L-66 -60Z'); s.oval('#cfd6e2', -78, -62, 9, 9, { op: 0.6, fine: true });
    const body = smooth([-30, -58, -6, -70, 20, -70, 42, -58, 48, -42, 36, -28, 6, -24, -22, -30], true);
    s.path(c, body);
    pane(s, 'M14 -67C30 -66 42 -56 45 -44L18 -42Z', 14, -67, 31, 25);
    window_(s, -10, -60, 16, 14);
    s.curve('#4a4a58', 2.6, 'M-4 -26L-8 -12M22 -26L24 -12M-28 -11H38Q46 -11 48 -17');
    s.box('#4a4a58', 2, -80, 5, 11, 1); s.path('#6b7080', limb([[-70, -82, 1.4], [4, -84, 2], [78, -82, 1.4]]), { op: 0.85 });
    s.path('#ffffff', 'M-26 -40H40L36 -35H-24Z', { flat: true, bare: true, op: 0.85 });
  },
  bus(s, c = '#f0b429') {
    s.ground(0, 0, 76, 6);
    s.box(c, -72, -66, 144, 56, 9);
    s.box(C.shade(c, 0.3), -72, -24, 144, 5, 0, { flat: true, bare: true });
    for (let i = 0; i < 5; i++) window_(s, -64 + i * 22, -58, 18, 20);
    pane(s, 'M48 -58H66Q69 -58 69 -54V-38H48Z', 48, -58, 21, 20);
    s.box(C.shade(c, 0.14), 49, -35, 17, 23, 1, { fine: true });
    s.oval('#fff3c4', 70, -18, 2.6, 3.4, { raw: true }); s.oval('#d9443f', -71, -18, 2, 3.4, { raw: true });
    for (const x of [-40, 34]) wheel(s, x, -10, 11);
    shine(s, 'M-66 -64H60Q66 -64 68 -61H-70Q-69 -64 -66 -64Z');
  },
  truck(s, c = '#3f7fdc') {
    s.ground(0, 0, 78, 6);
    s.box('#f1ede6', -74, -72, 92, 58, 3);
    for (let x = -62; x < 14; x += 12) s.curve('#d3ccc0', 1.2, `M${x} -70V-17`, { op: 0.8 });
    const cab = 'M20 -56H44C52 -56 58 -48 62 -38L70 -34Q73 -32 73 -28V-13H20Z';
    s.path(c, cab);
    pane(s, 'M34 -51H44C50 -50 54 -44 56 -37H34Z', 34, -51, 22, 14);
    s.box('#4a4a58', -74, -15, 148, 6, 1);
    s.oval('#fff3c4', 71, -24, 2.4, 3, { raw: true });
    for (const x of [-52, -28, 48]) wheel(s, x, -10, 11);
    s.curve(C.shade(c, 0.4), 1.2, 'M31 -52V-16M35 -31H40');
  },
  tractor(s, c = '#4b9b4f') {
    s.ground(0, 0, 62, 6);
    s.box('#4a4a58', 26, -72, 4.6, 24, 1); s.oval('#dfe3ea', 34, -80, 5, 4, { op: 0.6, bare: true }); s.oval('#dfe3ea', 42, -88, 6.4, 5, { op: 0.45, bare: true });
    s.path(c, 'M0 -46H50Q58 -46 58 -38V-20H-2Z');
    for (const x of [34, 40, 46]) s.curve(C.shade(c, 0.4), 1.4, `M${x} -40V-28`);
    s.path(C.shade(c, 0.1), 'M-34 -46L-30 -84H4L10 -46Z'); pane(s, 'M-26 -78H0L5 -50H-28Z', -28, -78, 33, 28);
    s.box(c, -38, -89, 48, 7, 3);
    wheel(s, -24, -26, 26, '#f0c23a'); for (let i = 0; i < 8; i++) { const a = i * 0.785; s.curve('#a9822a', 1.4, `M${f(-24 + Math.cos(a) * 5)} ${f(-26 + Math.sin(a) * 5)}L${f(-24 + Math.cos(a) * 13)} ${f(-26 + Math.sin(a) * 13)}`); }
    wheel(s, 42, -14, 14, '#f0c23a');
    s.oval('#fff3c4', 57, -36, 2, 3, { raw: true });
  },
  motorcycle(s, c = '#c9343f') {
    s.ground(0, 0, 60, 6);
    for (const x of [-40, 42]) { s.pic.write(`<circle cx="${x}" cy="-22" r="19" fill="none" stroke="#2b2833" stroke-width="6.4"/>`); s.oval('#b9c0cc', x, -22, 5, 5); for (let i = 0; i < 6; i++) { const a = i * 1.047; s.curve('#b9c0cc', 0.9, `M${x} -22L${f(x + Math.cos(a) * 16)} ${f(-22 + Math.sin(a) * 16)}`); } }
    s.curve('#8c95a6', 3.4, 'M42 -22L28 -64M-40 -22L-14 -34'); s.path('#5b6272', smooth([-16, -40, 14, -42, 18, -20, 2, -12, -16, -16], true));
    for (const y of [-34, -29, -24]) s.curve('#c9ced8', 1.4, `M-9 ${y}H12`);
    s.curve('#c9ced8', 4, 'M4 -14C-10 -10 -30 -10 -56 -12');
    s.path(c, smooth([-6, -58, 12, -66, 28, -62, 26, -50, 8, -44, -8, -46], true)); s.path('#3a3340', smooth([-52, -52, -36, -56, -14, -54, -6, -50, -14, -44, -40, -46], true));
    s.path(c, 'M-60 -40C-56 -48 -36 -50 -28 -42L-32 -38C-42 -42 -52 -40 -60 -34Z'); s.path(c, 'M24 -40C34 -48 54 -46 62 -34C52 -38 40 -38 30 -34Z');
    s.curve('#4a4a58', 3, 'M28 -64L20 -74L10 -74'); s.oval('#fff3c4', 32, -62, 5, 5.4, { raw: true }); shine(s, 'M2 -60Q12 -65 22 -61Q12 -61 4 -56Z');
  },
  submarine(s, c = '#f0b429') {
    s.path(C.shade(c, 0.12), 'M-8 -58L-4 -80H22L28 -58Z'); s.curve('#6b7080', 3.4, 'M8 -80V-94H22'); s.oval('#8fd0ea', 23, -94, 2.4, 3, { raw: true });
    s.path(C.shade(c, 0.24), 'M-58 -48L-74 -62V-18L-58 -32Z'); s.path('#8c95a6', smooth([-76, -56, -72, -42, -76, -40, -80, -42], true)); s.path('#8c95a6', smooth([-76, -24, -72, -38, -76, -40, -80, -38], true));
    const d = smooth([-64, -40, -44, -58, 0, -63, 44, -58, 66, -40, 44, -22, 0, -17, -44, -22], true);
    s.path(c, d); inside(s, d, () => s.path(C.shade(c, 0.24), 'M-70 -34C-30 -28 30 -28 70 -34V0H-70Z', { flat: true, bare: true, op: 0.7 }));
    for (const x of [-26, 2, 30]) { s.oval('#7d8494', x, -42, 9, 9); s.oval('#a5dcf0', x, -42, 6, 6, { fine: true }); s.pic.m.line || s.oval('#ffffff', x - 2, -44, 1.8, 1.4, { raw: true, bare: true, op: 0.8 }); }
    for (const [x, y, r] of [[-86, -50, 3], [-92, -62, 4], [-88, -76, 2.6]]) s.oval('#e4f8ff', x, y, r, r, { flat: true, fine: true, op: 0.7 });
  },
  ufo(s, c = '#aab4c8') {
    if (!s.pic.m.line) s.path('#d8ffb0', 'M-26 -44L-50 0H50L26 -44Z', { raw: true, bare: true, op: 0.4 });
    s.path('#bdeef5', 'M-24 -62C-24 -92 24 -92 24 -62Z', { op: 0.85 });
    s.oval('#8fd06a', 0, -68, 8, 10); for (const k of [-3.4, 3.4]) s.oval(DARK, k, -70, 2.2, 3.2, { raw: true });
    s.path(c, smooth([-62, -52, -36, -62, 0, -66, 36, -62, 62, -52, 38, -42, 0, -38, -38, -42], true));
    s.path(C.shade(c, 0.24), smooth([-60, -50, -30, -46, 0, -45, 30, -46, 60, -50, 36, -40, 0, -36, -36, -40], true), { bare: true });
    ['#ff6b6b', '#ffd45a', '#8fe36b', '#6bc7ff', '#d98bff'].forEach((q, i) => { const x = -40 + i * 20, y = -51 + Math.cos((x / 40) * 1.2) * 3.4; s.glow(x, y, 9, q, 0.6); s.oval(q, x, y, 3.2, 3, { raw: true }); });
  },
};

const BUILT = {
  church(s, c = '#f3ead9') {
    const roof = '#7a4a4a';
    s.ground(0, 0, 58, 6);
    s.box(c, -14, -52, 62, 52, 0); s.path(roof, 'M-20 -50L-6 -78H40L54 -50Z');
    for (const x of [8, 26]) pane(s, `M${x} -12V-32Q${x + 5} -42 ${x + 10} -32V-12Z`, x, -38, 10, 26);
    s.box(C.lit(c, 0.2), -46, -80, 32, 80, 0); s.path(roof, 'M-50 -78L-30 -116L-10 -78Z');
    s.curve('#e0b04a', 2, 'M-30 -116V-130M-35 -125H-25'); s.oval('#fbf7ee', -30, -64, 8, 8); s.curve(DARK, 1.2, 'M-30 -64V-69M-30 -64L-26 -62');
    s.path('#6b4630', 'M-39 0V-22Q-30 -36 -21 -22V0Z'); s.curve('#3b2a20', 1, 'M-30 -29V0'); s.oval('#e0b04a', -27, -12, 1, 1, { flat: true, bare: true });
  },
  skyscraper(s, c = '#7d9cc0') {
    s.ground(0, 0, 32, 5);
    for (const [x, y, w, h] of [[-26, -58, 52, 58], [-20, -88, 40, 32], [-12, -104, 24, 18]]) { s.box(c, x, y, w, h, 0); for (let i = x + 3.4; i < x + w - 4; i += 6) for (let j = y + 4; j < Math.min(-6, y + h - 3); j += 7) { const on = s.pic.light.lamps && s.rnd(0, 1) < 0.6; s.box(on ? '#ffd98a' : C.mix(c, '#e8f6ff', 0.55), i, j, 3.4, 4.4, 0, { flat: true, fine: true, raw: on }); } }
    s.curve('#6b7080', 1.8, 'M0 -104V-124'); s.oval('#ff5a5a', 0, -125, 1.5, 1.5, { raw: true }); s.box('#3b4358', -6, -11, 12, 11, 0, { fine: true });
  },
  barn(s, c = '#b8443c') {
    s.ground(0, 0, 60, 6);
    s.path(c, 'M-50 0V-46L-34 -72L0 -88L34 -72L50 -46V0Z');
    for (let x = -42; x <= 42; x += 7) s.curve(C.shade(c, 0.24), 0.9, `M${x} -1V${f(-50 - (42 - Math.abs(x)) * 0.8)}`, { op: 0.6 });
    s.path(C.shade('#6b4a4a', 0.1), 'M-56 -43L-38 -76L0 -94L38 -76L56 -43L49 -42L33 -69L0 -85L-33 -69L-49 -42Z');
    s.box('#fbf6ec', -20, -38, 40, 38, 0, { fine: true }); s.box(C.shade(c, 0.12), -17, -35, 34, 35, 0, { fine: true }); s.curve('#fbf6ec', 2.6, 'M-17 -35L17 0M17 -35L-17 0M0 -35V0');
    s.box('#fbf6ec', -9, -68, 18, 17, 0, { fine: true }); s.box('#4b3330', -6.4, -65.4, 12.8, 11.8, 0, { flat: true, fine: true }); s.path('#e8c25a', 'M-6 -54Q0 -62 6 -54Z', { fine: true });
  },
  pyramid(s, c = '#e3bd78') {
    s.ground(6, 0, 84, 7);
    for (const [x, k] of [[46, 0.55], [0, 1]]) { const h = 92 * k, w = 76 * k, side = s.side < 0; s.path(side ? c : C.shade(c, 0.3), `M${x} ${-h}L${x - w} 0H${x + w * 0.3}Z`); s.path(side ? C.shade(c, 0.32) : c, `M${x} ${-h}L${x + w * 0.3} 0H${x + w}Z`); for (let i = 1; i < 9; i++) { const t = i / 9; s.curve(C.shade(c, 0.42), 0.8, `M${f(x - w * t)} ${f(-h + h * t)}L${f(x + w * 0.3 * t)} ${f(-h + h * t)}L${f(x + w * t)} ${f(-h + h * t)}`, { op: 0.4 }); } }
  },
  eiffeltower(s, c = '#8a6a52') {
    s.ground(0, 0, 40, 5);
    const side = (k) => `M${36 * k} 0C${22 * k} -26 ${12 * k} -46 ${7 * k} -66L${2.4 * k} -112H0V-60C${2 * k} -50 ${5 * k} -40 ${10 * k} -28L${23 * k} 0Z`;
    for (const k of [-1, 1]) s.path(k === s.side ? C.lit(c, 0.18) : C.shade(c, 0.14), side(k));
    s.path(C.lit(c, 0.05), 'M-23 -16Q0 -46 23 -16L25 -21Q0 -54 -25 -21Z');
    for (let i = 0; i < 10; i++) { const y = -58 - i * 5.4, w = 6.8 - i * 0.45; s.curve(C.lit(c, 0.42), 0.7, `M${f(-w)} ${f(y)}L${f(w)} ${f(y - 5.4)}M${f(w)} ${f(y)}L${f(-w)} ${f(y - 5.4)}`, { op: 0.75 }); }
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) s.curve(C.lit(c, 0.42), 0.8, `M${f(k * (33 - i * 6))} ${-3 - i * 9}L${f(k * (17 - i * 3.6))} ${-9 - i * 9}M${f(k * (22 - i * 4))} ${-2 - i * 9}L${f(k * (28 - i * 5.6))} ${-11 - i * 9}`, { op: 0.75 });
    s.box(C.shade(c, 0.1), -20, -35, 40, 4.6, 1); s.box(C.shade(c, 0.1), -10, -64, 20, 4, 1); s.box(C.shade(c, 0.1), -3.6, -114, 7.2, 4, 1); s.curve(c, 1.3, 'M0 -114V-126');
    if (s.pic.light.lamps) for (let i = 0; i < 22; i++) { const y = -4 - i * 5, w = i < 9 ? 26 - i * 2.4 : 6 - (i - 9) * 0.3; for (const k of [-1, 1]) s.oval('#ffe7a0', w * k, y, 0.8, 0.8, { raw: true, bare: true }); }
  },
  igloo(s, c = '#eaf4fb') {
    s.ground(0, 0, 60, 7);
    const dome = 'M-50 0C-50 -72 50 -72 50 0Z';
    s.path(c, dome); inside(s, dome, () => { for (const [y, n, o] of [[-14, 6, 0], [-28, 6, 0.5], [-41, 4, 0], [-51, 3, 0.5]]) { s.curve('#a9c6de', 1.4, `M-52 ${y}Q0 ${y - 7} 52 ${y}`); for (let i = 0; i <= n; i++) s.curve('#a9c6de', 1.4, `M${f(-50 + ((i + o) * 100) / n)} ${y}v14`); } });
    s.path(C.shade(c, 0.1), 'M-22 0V-18C-20 -38 22 -38 24 -18V0Z'); s.path('#41597c', 'M-14 0V-16C-12 -30 15 -30 16 -16V0Z', { fine: true });
  },
  volcano(s, c = '#6e5a5c') {
    s.ground(0, 0, 92, 8); s.glow(0, -76, 64, '#ff8a3c', 0.7);
    if (!s.pic.m.line) for (const [x, y, r, o] of [[0, -92, 13, 0.9], [12, -108, 16, 0.75], [-8, -120, 18, 0.62], [14, -134, 20, 0.45]]) s.oval('#7d7480', x, y, r, r * 0.8, { op: o, bare: true });
    s.path(c, 'M-88 0C-58 -14 -36 -48 -20 -78Q0 -70 20 -78C36 -48 58 -14 88 0Z');
    s.path(C.shade(c, 0.3), s.side < 0 ? 'M4 -72L20 -78C36 -48 58 -14 88 0H34C22 -20 18 -44 4 -72Z' : 'M-4 -72L-20 -78C-36 -48 -58 -14 -88 0H-34C-22 -20 -18 -44 -4 -72Z', { bare: true, flat: true, op: 0.7 });
    s.oval('#ff9b3f', 0, -77, 19, 4.6, { raw: true });
    for (const n of [[[-7, -76, 4], [-11, -58, 3.6], [-6, -40, 3], [-17, -20, 3], [-15, -6, 1]], [[8, -76, 4.4], [15, -56, 3], [11, -42, 2.4], [20, -28, 1]], [[1, -76, 3], [2, -62, 2], [-1, -52, 0.8]]]) { s.path('#f2542d', limb(n), { raw: true, fine: true }); s.path('#ffc04d', limb(n.map(([x, y, w]) => [x, y, w * 0.42])), { raw: true, bare: true }); }
    for (const [x, y, r] of [[-18, -96, 2], [22, -94, 2.6], [-28, -86, 1.6], [30, -84, 1.7], [6, -101, 2.2]]) s.oval('#ffb347', x, y, r, r, { raw: true });
  },
  waterfall(s, c = '#5fb4dc') {
    s.path('#6f7a72', 'M-78 4V-88Q-60 -100 -30 -96L-22 4Z'); s.path('#66716b', 'M78 4V-84Q58 -98 28 -96L22 4Z');
    s.path('#5f9a48', smooth([-82, -84, -56, -102, -26, -98, -22, -90, -50, -88], true)); s.path('#5f9a48', smooth([82, -80, 56, -101, 24, -98, 20, -90, 50, -87], true));
    const d = 'M-28 -95Q0 -100 27 -95C24 -60 28 -30 30 2H-31C-28 -30 -25 -60 -28 -95Z';
    s.path(c, d); inside(s, d, () => { for (let i = 0; i < 17; i++) { const x = -27 + i * 3.4; s.curve(i % 3 ? '#ffffff' : C.shade(c, 0.24), 1.2 + (i % 4) * 0.5, `M${f(x)} ${-94 + (i % 5) * 7}Q${f(x + 1.4)} -50 ${f(x * 1.06)} ${2 - (i % 4) * 9}`, { op: 0.6 }); } });
    for (const [x, y, r] of [[-26, 0, 9], [-12, 4, 10], [4, 2, 11], [18, 4, 10], [30, 0, 8]]) s.oval('#ffffff', x, y, r, r * 0.56, { flat: true, bare: true, op: 0.85 });
    for (const [x, y] of [[-46, 2], [46, 3], [-60, 6]]) s.poly('#7f8580', [x - 11, y, x - 6, y - 12, x + 5, y - 13, x + 12, y]);
  },
};

const FOOD = {
  icecream(s, c = '#f6a5bf') {
    const cone = 'M-19 -46L0 0L19 -46Z';
    s.path('#e0a862', cone); inside(s, cone, () => { for (let i = -6; i < 8; i++) s.curve('#b87c3d', 1, `M${i * 7 - 20} -48l24 52M${i * 7 + 20} -48l-24 52`, { op: 0.7 }); });
    s.oval('#fbeecb', -11, -58, 15, 14); s.oval('#8a5a3c', 11, -58, 15, 14); s.oval(c, 0, -76, 16, 15.4);
    s.path(c, smooth([-15, -72, -10, -64, -4, -68, 1, -62, 7, -68, 13, -64, 16, -73, 0, -80], true), { bare: true });
    shine(s, smooth([-9, -84, -3, -88, 1, -87, -5, -81, -9, -78], true), 0.55);
    s.oval('#d8283f', 3, -94, 5, 5); s.curve('#5f8a3c', 1.2, 'M4 -98Q7 -106 13 -107');
    for (const [x, y, q] of [[-7, -79, '#fbd445'], [6, -82, '#8cc9f2'], [9, -73, '#ffffff'], [-1, -73, '#8cc152']]) s.line(q, 1.6, [x, y, x + 2.4, y + 1.6]);
  },
  burger(s, c = '#e09a4a') {
    s.ground(0, 0, 54, 6);
    s.path(C.shade(c, 0.08), 'M-44 -17H44Q46 0 32 0H-32Q-46 0 -44 -17Z'); s.path('#6b3f2a', smooth([-47, -22, -30, -29, 30, -29, 47, -22, 30, -15, -30, -15], true));
    s.path('#ffc93c', 'M-46 -30H46L34 -23L24 -29L8 -18L-8 -29L-22 -22L-34 -29Z', { fine: true }); s.path('#e5484d', smooth([-42, -35, 0, -39, 42, -35, 36, -29, 0, -28, -36, -29], true), { fine: true });
    s.path('#7fbf4d', smooth([-50, -37, -38, -43, -24, -38, -10, -44, 4, -38, 18, -44, 32, -38, 50, -39, 40, -31, 22, -34, 8, -30, -8, -34, -24, -30, -40, -32], true), { fine: true });
    s.path(c, 'M-46 -42C-46 -86 46 -86 46 -42Q0 -36 -46 -42Z'); for (const [x, y] of [[-24, -60], [-10, -69], [6, -66], [20, -60], [-4, -57], [30, -51], [-33, -50], [10, -76]]) s.turn(x, x, y, () => s.oval('#fdf3dc', x, y, 2.6, 1.6, { fine: true }));
    shine(s, smooth([-34, -56, -18, -72, 2, -75, -14, -66, -28, -52], true), 0.3);
  },
  donut(s, c = '#f28fb1') {
    s.ground(0, 0, 44, 5, 0.3);
    const ring = (a, b) => oval(0, -46, a, a) + `M${-b} -46a${b} ${b} 0 1 0 ${2 * b} 0a${b} ${b} 0 1 0 ${-2 * b} 0Z`;
    s.path('#dca05c', ring(46, 13)); const n = []; for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, r = 40 + (i % 2 ? 2.4 : -2) + (i % 3); n.push(Math.cos(a) * r, -46 + Math.sin(a) * r); }
    s.path(c, `${smooth(n, true)}M-17 -46a17 17 0 1 0 34 0a17 17 0 1 0 -34 0Z`, { fine: true });
    const q = ['#fbd445', '#ffffff', '#8cc9f2', '#8cc152', '#8655c7']; for (let i = 0; i < 30; i++) { const a = i * 2.399, r = 21 + ((i * 0.618) % 1) * 15, x = Math.cos(a) * r, y = -46 + Math.sin(a) * r; s.turn(i * 47, x, y, () => s.line(q[i % 5], 2, [x - 2, y, x + 2, y])); }
    shine(s, smooth([-30, -60, -18, -76, 0, -81, -14, -72, -24, -56], true), 0.45);
  },
  cupcake(s, c = '#f6a5bf') {
    s.ground(0, 0, 32, 5);
    const cup = 'M-27 -40H27L20 0H-20Z'; s.path('#5fb7c4', cup); inside(s, cup, () => { for (let x = -26; x < 30; x += 8) s.path('#fdf6ea', `M${x} -42h4L${f(x * 0.76 + 3)} 2h-3Z`, { flat: true, bare: true }); });
    for (const [y, w, h] of [[-46, 32, 11], [-60, 24, 10.4], [-73, 15, 9]]) s.path(c, smooth([-w, y, -w * 0.6, y - h, w * 0.5, y - h * 1.1, w, y - 1, w * 0.6, y + h * 0.74, -w * 0.6, y + h * 0.8], true));
    s.oval('#d8283f', 0, -87, 6.4, 6.4); s.oval('#ffffff', -2, -89, 1.6, 1.4, { raw: true, bare: true, op: 0.8 }); s.curve('#5f8a3c', 1.2, 'M1 -93Q3 -100 9 -102');
    for (const [x, y, q] of [[-18, -50, '#fbd445'], [4, -50, '#8cc9f2'], [18, -46, '#ffffff'], [-8, -62, '#8cc152'], [10, -64, '#fbd445'], [-4, -75, '#ffffff']]) s.line(q, 2, [x, y, x + 3, y + 2]);
  },
  banana(s, c = '#fbd445') { s.ground(0, 0, 46, 5); s.path(C.shade(c, 0.12), 'M-44 -52C-34 -22 0 -6 42 -20C30 0 -30 6 -44 -52Z'); s.path(c, 'M-40 -62C-38 -34 -4 -14 44 -26C46 -22 46 -18 42 -16C-4 -2 -46 -26 -48 -58Z'); s.path('#6b5230', 'M-49 -58L-50 -70L-42 -72L-39 -60Z', { fine: true }); s.oval('#6b5230', 44, -21, 3.4, 4.6, { fine: true }); s.curve(C.shade(c, 0.2), 1.4, 'M-42 -50C-34 -28 0 -14 38 -22', { op: 0.8 }); shine(s, 'M-36 -50C-28 -34 -6 -24 12 -24C-8 -20 -32 -28 -36 -50Z', 0.5); },
  strawberry(s, c = '#e23d45') {
    s.ground(0, 0, 32, 5);
    const d = smooth([0, -76, 20, -80, 36, -66, 34, -44, 18, -16, 0, -2, -18, -16, -34, -44, -36, -66, -20, -80], true);
    s.path(c, d); for (const [x, y] of [[-22, -60], [-8, -62], [8, -62], [22, -60], [-26, -46], [-13, -47], [0, -48], [13, -47], [26, -46], [-17, -33], [-5, -33], [7, -33], [18, -32], [-9, -20], [3, -19], [0, -9]]) s.oval('#fbdc7a', x, y, 1.5, 2.4, { fine: true, flat: true });
    s.blob('#5fa347', [0, -72, 8, -66, 14, -74, 28, -70, 24, -80, 30, -90, 12, -88, 4, -96, -2, -88, -18, -92, -18, -82, -30, -76, -16, -74, -10, -66], { tight: 0.5 }); s.curve('#4c8a3a', 3, 'M1 -86Q2 -98 9 -102');
    shine(s, smooth([-24, -66, -16, -72, -12, -70, -20, -58, -24, -52], true), 0.4);
  },
  watermelon(s, c = '#ec4a58') { s.ground(0, 0, 58, 5); s.path('#3f8a48', 'M-58 -50A58 50 0 0 0 58 -50Z'); s.path('#eaf6cf', 'M-51 -50A51 43 0 0 0 51 -50Z', { fine: true }); s.path(c, 'M-46 -50A46 38 0 0 0 46 -50Z', { fine: true }); for (const [x, y] of [[-30, -42], [-14, -38], [2, -42], [18, -38], [32, -43], [-20, -28], [-4, -27], [12, -27], [0, -18]]) s.path('#2f2630', `M${x} ${y - 3}Q${x + 2.6} ${y + 1} ${x} ${y + 2.6}Q${x - 2.6} ${y + 1} ${x} ${y - 3}Z`, { raw: true }); },
  cherries(s, c = '#d42a42') { s.ground(0, 0, 40, 5); s.curve('#6b8a3c', 2.6, 'M-18 -34C-14 -60 0 -82 16 -92M20 -30C20 -56 20 -76 16 -92'); s.path('#5fa347', 'M16 -92C30 -104 50 -98 56 -84C40 -78 24 -80 16 -92Z'); s.curve('#3f7a35', 1, 'M18 -91Q36 -90 52 -85'); s.oval(c, -20, -19, 19, 18.4); s.oval(c, 21, -16, 18, 17); for (const [x, y] of [[-26, -26], [15, -23]]) s.oval('#ffffff', x, y, 4, 3, { raw: true, bare: true, op: 0.7 }); },
};

const HOME = {
  teapot(s, c = '#5b9fc9') { s.ground(0, 0, 46, 6); s.curve(C.shade(c, 0.1), 6.4, 'M-34 -50C-58 -56 -60 -22 -32 -18'); s.path(c, 'M30 -26C46 -28 46 -50 62 -60L56 -66C44 -60 40 -46 28 -46Z'); const d = smooth([0, -66, 28, -58, 38, -34, 28, -8, 0, -2, -28, -8, -38, -34, -28, -58], true); s.path(c, d); s.path(C.lit(c, 0.15), smooth([-20, -62, 0, -76, 20, -62, 0, -58], true)); s.oval(C.shade(c, 0.1), 0, -78, 5, 4.6); for (const [x, y] of [[0, -34], [-19, -38], [19, -38]]) for (let i = 0; i < 5; i++) { const a = i * 1.257; s.oval('#fdf6ea', x + Math.cos(a) * 4.2, y + Math.sin(a) * 4.2, 2.8, 2.8, { flat: true, bare: true }); } for (const [x, y] of [[0, -34], [-19, -38], [19, -38]]) s.oval('#f7a928', x, y, 2.2, 2.2, { flat: true, bare: true }); shine(s, smooth([-26, -48, -16, -58, -8, -60, -18, -48, -24, -36], true)); s.curve('#ffffff', 2.4, 'M62 -70q6 -8 0 -16t2 -14', { op: 0.6 }); },
  lamp(s, c = '#f0b95a') { s.ground(0, 0, 26, 5); s.glow(0, -66, 70, '#ffe3a0', 0.65); s.path('#7a6a8c', smooth([-6, -56, 6, -56, 5, -44, 13, -28, 8, -8, 16, -1, -16, -1, -8, -8, -13, -28, -5, -44], true)); s.path(c, 'M-18 -98H18L34 -54H-34Z'); s.path('#fff6d8', 'M-34 -54Q0 -46 34 -54Q0 -60 -34 -54Z', { raw: true, fine: true }); s.pic.m.line || s.path('#fff6d8', 'M-10 -96H8L16 -56H-18Z', { flat: true, bare: true, op: 0.4 }); },
  clock(s, c = '#7a4f37') { s.ground(0, 0, 38, 5); for (const k of [-1, 1]) s.path(C.shade(c, 0.24), limb([[20 * k, -10, 4], [27 * k, 0, 3]]), {}); s.oval(c, 0, -48, 46, 46); s.oval('#fdf8ec', 0, -48, 38, 38, { fine: true }); for (let i = 0; i < 12; i++) { const a = i * 0.5236; s.curve('#4a4553', i % 3 ? 1.4 : 3, `M${f(Math.cos(a) * 33)} ${f(-48 + Math.sin(a) * 33)}L${f(Math.cos(a) * (i % 3 ? 30 : 27))} ${f(-48 + Math.sin(a) * (i % 3 ? 30 : 27))}`); } s.curve('#2f2a38', 3.6, 'M0 -48L-13 -61'); s.curve('#2f2a38', 2.6, 'M0 -48L17 -71'); s.curve('#e5484d', 1.2, 'M-3 -44L10 -24'); s.oval('#e5484d', 0, -48, 3, 3); },
  camera(s, c = '#3f4358') { s.ground(0, 0, 52, 5); s.box(C.shade(c, 0.1), -14, -72, 30, 16, 4); s.box(c, -48, -62, 96, 60, 8); s.box('#b9785a', -48, -46, 96, 30, 0, { fine: true }); s.box('#d9443f', 28, -68, 11, 7, 2); s.oval('#c9ced8', 0, -31, 25, 25); s.oval('#23222f', 0, -31, 20, 20); s.oval('#3d5f9c', 0, -31, 13, 13, { fine: true }); s.oval('#17203a', 0, -31, 6.4, 6.4, { flat: true }); s.oval('#ffffff', -6, -38, 4, 3, { raw: true, bare: true, op: 0.85 }); s.oval('#fbf3c8', 36, -53, 4.6, 3.4, { raw: true }); },
  piano(s, c = '#2f2c3a') { s.ground(0, 0, 66, 6); s.box(c, -58, -86, 116, 84, 3); s.box(C.lit(c, 0.12), -52, -80, 104, 26, 2, { fine: true }); s.box('#fdfaf2', -56, -46, 112, 12, 1); for (let i = 1; i < 16; i++) s.curve('#b8b2a6', 0.8, `M${-56 + i * 7} -46v12`); for (let i = 0; i < 15; i++) if (![2, 6, 9, 13].includes(i)) s.box('#1f1c28', -51.5 + i * 7, -46, 4.4, 7.4, 0.6, { flat: true, fine: true }); s.box(C.shade(c, 0.1), -60, -34, 120, 6, 1); for (const x of [-54, 48]) s.box(c, x, -30, 7, 30, 1); s.path('#fdfaf2', 'M-18 -76H0V-57H-18ZM2 -76H20V-57H2Z', { fine: true }); for (const y of [-72, -68, -64]) s.curve('#4a4553', 0.7, `M-15 ${y}H-3M5 ${y}H17`); s.curve('#e0b04a', 2, 'M-4 -4H-10M4 -4H10'); },
  drum(s, c = '#d9443f') { s.ground(0, 0, 44, 6); s.path(c, 'M-42 -58V-10Q0 8 42 -10V-58Z'); for (let i = 0; i < 6; i++) s.curve('#fdf3dc', 2, `M${-42 + i * 14} ${f(-50 + Math.sin(((i + 0.5) / 6) * 3.14) * 8)}L${-35 + i * 14} ${f(-6 + Math.sin(((i + 0.5) / 6) * 3.14) * 6)}L${-28 + i * 14} ${f(-50 + Math.sin(((i + 1) / 6) * 3.14) * 8)}`); s.path('#e8b93f', 'M-44 -62Q0 -42 44 -62V-55Q0 -34 -44 -55ZM-44 -15Q0 5 44 -15V-8Q0 12 -44 -8Z', { fine: true }); s.oval('#fdf8ec', 0, -62, 43, 13); for (const [a, b] of [[-30, 14], [32, -12]]) { s.curve('#c98d4a', 3, `M${a} -98L${b} -66`); s.oval('#e0b070', b, -66, 3.8, 3.4); } },
  ball(s, c = '#fdfdfb') { s.ground(0, 0, 40, 6); s.oval(c, 0, -46, 45, 45); const d = oval(0, -46, 45, 45), pent = (x, y, r, t) => { const n = []; for (let i = 0; i < 5; i++) { const a = t + i * 1.2566; n.push(x + Math.cos(a) * r, y + Math.sin(a) * r); } return n; }; inside(s, d, () => { s.poly('#2f2c38', pent(0, -46, 14, -1.57), { flat: true }); for (let i = 0; i < 5; i++) { const a = -1.57 + i * 1.2566, x = Math.cos(a), y = Math.sin(a); s.curve('#6b6878', 1.8, `M${f(x * 14)} ${f(-46 + y * 14)}L${f(x * 27)} ${f(-46 + y * 27)}`); s.poly('#2f2c38', pent(x * 40, -46 + y * 40, 13, a + 3.14), { flat: true }); const b = a + 0.628; s.curve('#6b6878', 1.8, `M${f(x * 27 - y * 0)} ${f(-46 + y * 27)}L${f(Math.cos(b) * 34)} ${f(-46 + Math.sin(b) * 34)}L${f(Math.cos(a + 1.2566) * 27)} ${f(-46 + Math.sin(a + 1.2566) * 27)}`); } }); },
  trophy(s, c = '#f0b93a') { s.ground(0, 0, 30, 5); s.curve(C.shade(c, 0.12), 5, 'M-26 -86C-52 -90 -48 -56 -18 -54M26 -86C52 -90 48 -56 18 -54'); s.path(c, 'M-29 -96H29C30 -66 20 -46 6 -42V-26H-6V-42C-20 -46 -30 -66 -29 -96Z'); s.oval(C.lit(c, 0.35), 0, -96, 29, 5, { fine: true }); s.path(C.shade(c, 0.1), 'M-14 -26H14L18 -17H-18Z'); s.box('#6b4430', -24, -18, 48, 18, 2); s.box('#fdf3dc', -11, -13, 22, 8, 1, { fine: true }); const n = []; for (let i = 0; i < 10; i++) { const a = -1.57 + i * 0.6283, r = i % 2 ? 5 : 12; n.push(Math.cos(a) * r, -73 + Math.sin(a) * r); } s.poly('#fff6d8', n, { fine: true }); shine(s, 'M-23 -90C-24 -74 -18 -60 -12 -54C-15 -66 -17 -78 -17 -90Z', 0.5); },
  chest(s, c = '#9a6238') { s.ground(0, 0, 56, 7); s.path(C.shade(c, 0.2), 'M-48 -50C-48 -92 48 -92 48 -50Z'); s.path('#5b3826', 'M-43 -50C-43 -83 43 -83 43 -50Z', { flat: true, fine: true }); s.glow(0, -48, 50, '#ffdf7a', 0.7); for (let i = 0; i < 26; i++) { const x = -38 + ((i * 0.618) % 1) * 76, y = -46 - Math.cos(x / 27) * 14 * ((i * 0.377) % 1); s.oval(i % 4 ? '#f7c63a' : '#ffe58a', x, y, 5, 3.6, { fine: true }); } s.path('#e5484d', 'M-18 -58l6 -5l6 5l-6 8Z', { fine: true }); s.path('#5fc0ea', 'M12 -62l5 -5l6 5l-6 8Z', { fine: true }); s.box(c, -50, -44, 100, 44, 3); for (const y of [-30, -15]) s.curve(C.shade(c, 0.3), 1.2, `M-49 ${y}H49`, { op: 0.7 }); for (const x of [-42, 34]) s.box('#d9a63a', x, -45, 8, 46, 1, { fine: true }); s.box('#d9a63a', -9, -50, 18, 18, 3); s.oval(DARK, 0, -43, 2.8, 2.8, { raw: true }); s.path(DARK, 'M-1.4 -42H1.4L2 -35H-2Z', { raw: true }); },
  sword(s, c = '#cfd8e6') {
    s.turn(38, 0, -58, () => {
      s.path(c, 'M-5.4 -30L-4.6 -112Q-3 -120 0 -126Q3 -120 4.6 -112L5.4 -30Z');
      s.path(C.shade(c, 0.34), 'M0 -30V-126Q3 -120 4.6 -112L5.4 -30Z', { flat: true, bare: true, op: 0.85 });
      s.path(C.lit(c, 0.6), 'M-5.4 -30L-4.6 -112L-3.4 -111L-3.8 -30Z', { flat: true, bare: true });
      s.path(C.shade(c, 0.5), 'M-1.3 -30L-0.7 -98Q0 -101 0.7 -98L1.3 -30Z', { flat: true, bare: true, op: 0.55 });
      s.box('#5b3329', -3.4, -27, 6.8, 25, 2.4);
      for (let y = -23; y < -3; y += 4) s.curve('#d9a441', 1.1, `M-3.2 ${y}L3.2 ${y - 2.6}`);
      s.path('#dba63f', smooth([-24, -27, -25, -33, -20, -34, -10, -31.6, 0, -34, 10, -31.6, 20, -34, 25, -33, 24, -27, 18, -28, 9, -26, 0, -24, -9, -26, -18, -28], true));
      s.oval('#c9393f', 0, -29.4, 2.8, 2.8, { fine: true });
      s.oval('#dba63f', 0, 2, 5.4, 5.4); s.oval('#c9393f', 0, 2, 2.4, 2.4, { fine: true });
    });
  },
  key(s, c = '#e8b740') { s.turn(-32, 0, -50, () => { s.path(c, `${oval(-34, -50, 20, 20)}${'M-26 -50a8 8 0 1 0 -16 0a8 8 0 1 0 16 0Z'}`); s.box(c, -15, -54, 66, 8, 2); s.path(c, 'M34 -47H40V-34H34ZM44 -47H51V-30H44Z', { fine: true }); s.box(C.shade(c, 0.2), -14, -56, 4, 12, 1, { fine: true }); }); },
  candle(s, c = '#f6ecd4') { s.ground(0, 0, 28, 5); s.glow(0, -90, 52, '#ffce6b', 0.8); s.path('#c98d3a', 'M-26 -8Q0 6 26 -8L20 0H-20Z'); s.path(c, 'M-12 -68Q0 -62 12 -68V-6Q0 0 -12 -6Z'); s.path(C.lit(c, 0.3), 'M-12 -68Q0 -74 12 -68Q12 -54 8 -52Q6 -60 2 -62Q-2 -56 -6 -48Q-10 -50 -12 -68Z', { fine: true }); s.curve(DARK, 1.6, 'M0 -69V-76', { raw: true }); s.path('#ff9a3c', 'M0 -104C9 -92 9 -84 0 -74C-9 -84 -8 -90 0 -104Z', { raw: true }); s.path('#fff0b0', 'M0 -92C4 -86 4 -80 0 -75C-4 -80 -4 -86 0 -92Z', { raw: true, bare: true }); },
  kite(s, c = '#e5484d') { s.curve('#8a8494', 1, 'M4 -40C10 -24 -14 -14 4 0'); const q = ['M0 -100L-30 -70H0Z', 'M0 -100L30 -70H0Z', 'M-30 -70L4 -36L0 -70Z', 'M30 -70L4 -36L0 -70Z']; [c, '#fbd445', '#3f7fdc', '#4fa35b'].forEach((k, i) => s.path(k, q[i])); s.curve('#6b4a35', 1.4, 'M0 -100L4 -36M-30 -70H30'); for (const [x, y, k] of [[6, -28, '#fbd445'], [-2, -17, '#e5484d'], [0, -6, '#3f7fdc']]) s.path(k, `M${x} ${y}l-7 -4v8ZM${x} ${y}l7 -4v8Z`, { fine: true }); },
  chair(s, c = '#c98a52') { s.ground(0, 0, 32, 5); for (const x of [-18, 20]) s.box(C.shade(c, 0.3), x, -44, 4.6, 40, 1); s.box(c, -26, -100, 5.6, 100, 2); s.box(c, 14, -100, 5.6, 100, 2); for (const y of [-94, -80, -66]) s.path(C.lit(c, 0.1), `M-22 ${y}Q-3 ${y - 4} 16 ${y}V${y + 8}Q-3 ${y + 4} -22 ${y + 8}Z`, { fine: true }); s.path(C.lit(c, 0.16), 'M-28 -46H24L30 -38H-22Z'); s.box(c, -22, -39, 52, 5, 1, { fine: true }); s.box(c, 24, -36, 5, 36, 1); },
  sofa(s, c = '#5b8fae') { s.ground(0, 0, 78, 6); s.box(C.shade(c, 0.1), -62, -68, 124, 52, 13); for (const x of [-56, 2]) s.box(C.lit(c, 0.08), x, -62, 54, 34, 8, { fine: true }); for (const x of [-56, 2]) s.box(C.lit(c, 0.18), x, -34, 54, 16, 6); for (const x of [-76, 58]) s.box(c, x, -48, 18, 40, 8); s.box(C.shade(c, 0.16), -66, -18, 132, 11, 3); for (const x of [-62, 56]) s.box('#6b4a35', x, -8, 6, 8, 1); s.turn(-12, -44, -40, () => s.box('#f0b45a', -56, -54, 24, 23, 5)); },
  table(s, c = '#b87c4a') { s.ground(0, 0, 62, 6); for (const x of [-46, 38]) s.box(C.shade(c, 0.24), x + 4, -56, 6, 50, 1); for (const x of [-56, 48]) s.path(c, `M${x} -58H${x + 8}L${x + 6} 0H${x + 2}Z`); s.box(C.shade(c, 0.12), -56, -60, 112, 9, 1); s.path(C.lit(c, 0.18), 'M-54 -72H54L66 -61H-66Z'); s.box(c, -66, -62, 132, 5, 1, { fine: true }); },
  laptop(s, c = '#aeb6c4') { s.ground(0, 0, 62, 5); s.box(c, -44, -68, 88, 58, 5); s.box('#2a3350', -40, -64, 80, 49, 2, { fine: true }); if (!s.pic.m.line) { s.glow(0, -40, 40, '#7fb4ff', 0.4); for (const [y, w, k] of [[-56, 34, '#7fd0f0'], [-49, 50, '#c9d6ee'], [-42, 28, '#f0b45a'], [-35, 44, '#c9d6ee'], [-28, 20, '#8cd58a']]) s.box(k, -34, y, w, 3, 1.4, { flat: true, raw: true, bare: true }); } s.path(C.lit(c, 0.2), 'M-46 -10H46L60 -2Q60 0 56 0H-56Q-60 0 -60 -2Z'); s.path(C.shade(c, 0.24), 'M-10 -7H10L12 -4H-12Z', { fine: true }); },
  phone(s, c = '#33363f') { s.ground(0, 0, 26, 4); s.box(c, -25, -100, 50, 99, 8); s.box('#7fb8ea', -21, -94, 42, 86, 4, { fine: true, up: true }); ['#e5484d', '#fbd445', '#4fa35b', '#8655c7', '#f58634', '#23a094', '#ffffff', '#ec7fa9', '#3f5fbc'].forEach((k, i) => s.box(k, -16 + (i % 3) * 12, -76 + Math.floor(i / 3) * 14, 8.6, 8.6, 2.6, { fine: true })); s.box('#ffffff', -10, -13, 20, 1.8, 0.9, { flat: true, bare: true }); s.box('#1d1f26', -7, -97, 14, 3, 1.5, { flat: true, bare: true }); },
  tv(s, c = '#3a3a48') { s.ground(0, 0, 40, 5); s.path(C.shade(c, 0.1), 'M-8 -20H8L12 -2H-12Z'); s.box(c, -26, -4, 52, 4, 2); s.box(c, -62, -90, 124, 74, 4); const d = 'M-57 -85H57V-22H-57Z'; s.path('#7fc0ea', d, { fine: true }); inside(s, d, () => { s.oval('#fff3c4', 32, -68, 8, 8, { flat: true, bare: true }); s.path('#7a8ab4', 'M-60 -20L-30 -60L-6 -34L14 -54L60 -20Z', { flat: true, bare: true }); s.path('#5fa34f', 'M-60 -34Q0 -48 60 -30V-10H-60Z', { flat: true, bare: true }); }); shine(s, 'M-52 -30L-20 -85H-4L-40 -22H-52Z', 0.16); },
  hourglass(s, c = '#a5673f') { s.ground(0, 0, 32, 5); const g = 'M-22 -90C-22 -62 -4 -58 -4 -50C-4 -42 -22 -38 -22 -10H22C22 -38 4 -42 4 -50C4 -58 22 -62 22 -90Z'; s.path('#dff1f8', g, { op: 0.8 }); inside(s, g, () => { s.path('#eec26a', 'M-18 -74Q0 -70 18 -74C14 -60 3 -58 0 -50C-3 -58 -14 -60 -18 -74Z', { flat: true, bare: true }); s.path('#eec26a', 'M-24 -8Q-10 -14 0 -30Q10 -14 24 -8Z', { flat: true, bare: true }); s.curve('#eec26a', 1.4, 'M0 -52V-26'); }); for (const y of [-98, -10]) s.box(c, -28, y, 56, 9, 3); for (const x of [-25, 21]) s.box(C.shade(c, 0.1), x, -90, 4, 80, 1); },
  diamond(s, c = '#7fd4ee') { s.ground(0, 0, 26, 5, 0.3); s.path(c, 'M-28 -92H28L48 -66L0 -4L-48 -66Z'); for (const [k, d] of [[0.5, 'M-28 -92L-18 -66H-48Z'], [0.7, 'M-28 -92H0L-18 -66Z'], [0.3, 'M0 -92H28L18 -66Z'], [0.55, 'M0 -92L18 -66H-18Z'], [0.15, 'M28 -92L48 -66H18Z'], [0.35, 'M-48 -66H-18L0 -4Z'], [0.6, 'M-18 -66H18L0 -4Z']]) s.path(C.lit(c, k, '#ffffff'), d, { flat: true, fine: true }); s.path(C.shade(c, 0.2), 'M18 -66H48L0 -4Z', { flat: true, fine: true }); s.glow(-22, -84, 16, '#ffffff', 0.9); },
  anchor(s, c = '#5b6a80') { s.ground(0, 0, 34, 5, 0.3); s.path(c, `${oval(0, -90, 10, 10)}M5 -90a5 5 0 1 0 -10 0a5 5 0 1 0 10 0Z`); s.box(c, -5, -82, 10, 74, 2); s.box(c, -24, -74, 48, 8, 4); s.path(c, 'M-46 -36C-42 -8 -14 0 0 0C14 0 42 -8 46 -36L52 -24L56 -40L42 -50L32 -34L38 -34C32 -18 14 -12 0 -12C-14 -12 -32 -18 -38 -34L-32 -34L-42 -50L-56 -40L-52 -24Z'); s.curve('#d9b27a', 3, 'M8 -94C30 -100 30 -60 8 -58S-24 -40 -2 -34S26 -14 12 -6', { op: 0.95 }); },
  skull(s, c = '#f3ecdc') {
    const dark = '#352c3a', bone = 'M0 -102C30 -102 43 -82 41 -62C40 -52 36 -48 35 -42C34 -36 27 -36 24 -33C21 -30 21 -26 20 -22C14 -19 -14 -19 -20 -22C-21 -26 -21 -30 -24 -33C-27 -36 -34 -36 -35 -42C-36 -48 -40 -52 -41 -62C-43 -82 -30 -102 0 -102Z';
    s.ground(0, 0, 32, 5);
    s.path(C.shade(c, 0.12), 'M-27 -34C-26 -22 -22 -6 -12 -2C-6 0 6 0 12 -2C22 -6 26 -22 27 -34L20 -24H-20Z'); // the jaw, behind
    s.box(dark, -17, -24, 34, 12, 3, { flat: true, bare: true });
    for (let i = 0; i < 6; i++) { const w = i === 2 || i === 3 ? 5.8 : 5, x = [-15.4, -10.8, -5.9, 0.1, 5.8, 10.4][i]; s.box('#fffaf0', x, -23.4, w - 0.5, 6.4, 1.6, { fine: true }); s.box('#f1e8d6', x, -16.4, w - 0.5, 5.4, 1.6, { fine: true }); }
    s.path(c, bone);
    if (!s.pic.m.line) s.within(bone, () => { s.oval(C.shade(c, 0.22), -37, -56, 7, 13, { flat: true, bare: true, op: 0.45 }); s.oval(C.shade(c, 0.22), 37, -56, 7, 13, { flat: true, bare: true, op: 0.45 }); s.both(() => s.path(C.shade(c, 0.2), 'M8 -30C18 -34 28 -36 34 -42L30 -30L18 -24Z', { flat: true, bare: true, op: 0.4 })); });
    s.both(() => {
      s.path(C.shade(c, 0.26), 'M5 -58C5 -72 14 -76 23 -73C31 -70 31 -56 26 -49C20 -43 8 -46 5 -58Z', { flat: true, bare: true, op: 0.6 });
      s.path(dark, 'M7 -58C7 -69 15 -73 22 -70.4C29 -68 28.6 -56 24.4 -51C19 -46 9 -48 7 -58Z', { flat: true });
    });
    s.path(dark, 'M0 -47C3 -44 6.4 -37 5.4 -34.4C4 -32.4 1.4 -34 0 -36.4C-1.4 -34 -4 -32.4 -5.4 -34.4C-6.4 -37 -3 -44 0 -47Z', { flat: true });
    s.curve(C.shade(c, 0.45), 1.1, 'M14 -98L10 -91L15 -87L11 -81', { op: 0.7 });
  },
  leaf(s, c = '#5fa347') { const d = 'M0 -4C-34 -20 -40 -64 0 -104C40 -64 34 -20 0 -4Z'; s.turn(18, 0, -50, () => { s.path(c, d); inside(s, d, () => { s.path(C.shade(c, 0.16), 'M0 0V-108H60V0Z', { flat: true, bare: true, op: 0.6 }); }); s.curve(C.lit(c, 0.4), 2, 'M0 4V-96'); for (let i = 0; i < 6; i++) { const y = -18 - i * 13, w = 22 - Math.abs(i - 2) * 4; for (const k of [-1, 1]) s.curve(C.lit(c, 0.36), 1.1, `M0 ${y}Q${f(k * w * 0.6)} ${y - 5} ${f(k * w)} ${y - 13}`, { op: 0.8 }); } }); },
  feather(s, c = '#6fb0d8') { s.turn(24, 0, -50, () => { const d = 'M0 2C-20 -14 -24 -60 6 -108C22 -76 22 -28 0 2Z'; s.path(c, d); inside(s, d, () => { for (let i = 0; i < 16; i++) { const y = -4 - i * 6.4; for (const k of [-1, 1]) s.curve(i % 3 ? C.lit(c, 0.34) : C.shade(c, 0.2), 1, `M0 ${y}Q${12 * k} ${y - 5} ${22 * k} ${y - 15}`, { op: 0.65 }); } }); s.curve('#fdf6ea', 1.8, 'M-2 12C-1 -30 2 -70 6 -104'); }); },
};

/** Somebody in costume: a person, and what makes them what they are. */
function costumes(person) {
  const HAND = [13, -39];
  const hat = (s, c, d, band) => { s.path(c, d); if (band) s.path(band, 'M-10.4 -93.6Q0 -90 10.4 -93.6L10 -97.6Q0 -94 -10 -97.6Z', { fine: true }); };
  const cape = (s, c) => s.path(c, 'M-9 -71C-20 -56 -24 -24 -22 -5Q0 2 22 -5C24 -24 20 -56 9 -71Z');
  const crown = (s, c = '#f0b93a') => { s.path(c, 'M-9.6 -92L-11 -105L-5.4 -99L0 -108L5.4 -99L11 -105L9.6 -92Q0 -89 -9.6 -92Z'); for (const [x, k] of [[-5, '#e5484d'], [0, '#3f7fdc'], [5, '#e5484d']]) s.oval(k, x, -94, 1.5, 1.5, { flat: true, fine: true }); };
  const gown = (s, c) => { s.path(c, 'M-8 -44C-15 -30 -24 -14 -27 -2Q0 5 27 -2C24 -14 15 -30 8 -44Z'); for (const x of [-12, 0, 12]) s.curve(C.shade(c, 0.2), 1, `M${x * 0.4} -42Q${x} -22 ${x * 1.4} 0`, { op: 0.6 }); s.path(C.lit(c, 0.4), 'M-26 -6Q-18 -1 -13 -4Q-6 1 0 -3Q6 1 13 -4Q18 -1 26 -6L27 -2Q0 5 -27 -2Z', { fine: true, bare: true }); };
  return {
    king(s, c = '#8a2f4a', o = {}) { cape(s, C.shade(c, 0.12)); person(s, c, { hair: 'short', beard: true, man: true, hairColour: '#8a6a4a', bottom: '#e8dcc8', ...o }); s.path('#fdf8ee', 'M-11 -70Q0 -62 11 -70L12 -64Q0 -56 -12 -64Z', { fine: true }); for (const [x, y] of [[-8, -65], [-3, -62.6], [3, -62.6], [8, -65]]) s.oval(DARK, x, y, 0.8, 1.2, { flat: true, bare: true }); crown(s); s.curve('#e8b740', 2.4, `M${HAND[0]} 0V-58`); s.oval('#e5484d', HAND[0], -61, 4, 4); },
    queen(s, c = '#7a4fb0', o = {}) { cape(s, '#b8364f'); person(s, c, { hair: 'bun', dress: true, ...o }); gown(s, c); crown(s); s.curve('#e8b740', 1.6, 'M-5 -69Q0 -64 5 -69'); s.oval('#5fc0ea', 0, -65.4, 1.8, 2.2, { fine: true }); },
    princess(s, c = '#f08ab4', o = {}) { person(s, c, { hair: 'long', dress: true, hairColour: '#e8bd62', ...o }); gown(s, c); s.path('#f0c64a', 'M-8 -93L-6 -98L-3 -95.4L0 -102L3 -95.4L6 -98L8 -93Q0 -96 -8 -93Z', { fine: true }); s.oval('#5fc0ea', 0, -97, 1.3, 1.5, { flat: true, bare: true }); },
    wizard(s, c = '#4a4fa8', o = {}) { person(s, c, { hair: 'long', beard: true, man: true, hairColour: '#e8e8ee', old: false, ...o }); s.path(c, 'M-10 -68C-18 -44 -24 -18 -26 -1Q0 5 26 -1C24 -18 18 -44 10 -68Q0 -60 -10 -68Z'); s.path('#e8b740', 'M-15 -42Q0 -37 15 -42L16 -38Q0 -33 -16 -38Z', { fine: true }); for (const [x, y] of [[-12, -22], [10, -26], [0, -12], [16, -10], [-17, -8]]) s.poly('#fbe08a', Array.from({ length: 10 }, (_, i) => { const a = -1.57 + i * 0.628, r = i % 2 ? 1.2 : 3; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }).flat(), { flat: true, bare: true }); s.path('#e8e8ee', smooth([-9, -83, -4, -78, 0, -79, 4, -78, 9, -83, 9, -66, 0, -48, -9, -66], true)); hat(s, c, 'M-18 -92Q0 -86 18 -92Q12 -98 9 -98C8 -112 4 -122 -5 -131C-4 -120 -8 -110 -9.6 -98Q-13 -97 -18 -92Z', '#e8b740'); s.curve('#7a5236', 2.6, 'M20 0V-80'); s.glow(20, -86, 16, '#9fe6ff', 0.8); s.oval('#8fdcf7', 20, -86, 5, 5, { raw: true }); },
    witch(s, c = '#5a3f78', o = {}) { person(s, c, { hair: 'long', dress: true, hairColour: '#cf6a2c', ...o }); gown(s, c); hat(s, '#38304a', 'M-20 -91Q0 -84 20 -91Q14 -97 10 -97C9 -108 12 -116 18 -122C8 -124 -6 -116 -10 -97Q-14 -97 -20 -91Z', '#7fbf4d'); s.curve('#8a5a36', 2.6, 'M22 -2L16 -74'); s.path('#d9a94a', 'M18 -14L10 6Q22 12 32 4L26 -14Z', { fine: true }); },
    pirate(s, c = '#f3ece0', o = {}) { person(s, c, { hair: 'long', man: true, beard: true, bottom: '#4a3f52', hairColour: '#3a2a28', ...o }); if (!s.pic.m.line) for (const y of [-62, -56, -50]) s.curve('#c9343f', 2.4, `M-9 ${y}Q0 ${y + 3} 9 ${y}`); s.path('#7a2f3a', 'M-6 -71C-13 -69 -13 -56 -13 -36L-5 -38ZM6 -71C13 -69 13 -56 13 -36L5 -38Z', { fine: true }); s.box('#2f2a38', -10.4, -45, 20.8, 4, 1); s.box('#e8b740', -3, -46, 6, 6, 1, { fine: true }); s.path('#2a2633', 'M-19 -92C-14 -108 14 -108 19 -92Q0 -98 -19 -92Z'); s.oval('#f5f0e6', 0, -98.6, 2.7, 2.4, { fine: true }); s.curve('#f5f0e6', 1.1, 'M-4 -96L4 -94.6M4 -96L-4 -94.6'); s.path('#1f1c28', 'M1.4 -87H7V-83Q4 -81 1.4 -83Z', { raw: true }); s.curve('#1f1c28', 0.8, 'M-9 -90L9 -85', { raw: true }); s.path('#d3dbe6', limb([[15, -40, 1.8], [24, -54, 2], [28, -72, 0.6]]), { fine: true }); s.curve('#e8b740', 2, 'M11 -44Q14 -36 19 -39'); },
    knight(s, c = '#b8c2d2', o = {}) { cape(s, '#c9343f'); person(s, c, { hair: 'short', man: true, bottom: C.shade(c, 0.24), ...o }); for (const k of [-1, 1]) { s.oval(C.lit(c, 0.2), 9.6 * k, -68, 5, 4.6); s.oval(c, 5.4 * k, -22, 4, 4.6, { fine: true }); } s.path(C.lit(c, 0.1), 'M-9 -69Q0 -64 9 -69L10 -48Q0 -41 -10 -48Z', { fine: true }); s.curve(C.shade(c, 0.35), 1, 'M0 -66V-45'); s.path(c, 'M-11.6 -80C-13 -104 13 -104 11.6 -80C11 -74 6 -72 0 -71C-6 -72 -11 -74 -11.6 -80Z'); s.path('#2a2836', 'M-8.6 -87.6H8.6V-84.4H-8.6Z', { raw: true }); for (const y of [-80, -77]) s.curve('#5b6272', 0.9, `M-5 ${y}H5`); s.path('#c9343f', limb([[0, -98, 1.6], [-4, -108, 3.6], [-14, -110, 3], [-20, -102, 0.8]]), { fine: true }); s.path('#3f6fc4', 'M-26 -56Q-16 -60 -8 -56C-8 -40 -10 -32 -17 -26C-24 -32 -26 -40 -26 -56Z'); s.path('#f0c64a', 'M-18.6 -56h3v10h6v3h-6v12h-3v-12h-6v-3h6Z', { flat: true, bare: true }); s.path('#dfe6f0', 'M12 -42L13.6 -86L16 -90L18.4 -86L17 -42Z', { fine: true }); s.box('#e0b04a', 8, -43, 13, 2.8, 1, { fine: true }); s.box('#6b3f34', 13, -41, 3.4, 8, 1, { fine: true }); },
    footballer(s, c = '#d8343c', o = {}) { person(s, c, { hair: 'short', man: true, hairColour: '#3a2a28', ...o, kit: true, draw: () => HOME.ball(s) }); },
    astronaut(s, c = '#f2f4f8') { const g = '#c9d1de'; s.box(C.shade(c, 0.24), -17, -72, 34, 36, 6); for (const k of [-1, 1]) { s.path(c, limb([[6.4 * k, -40, 8], [8 * k, -22, 7], [8 * k, -8, 6.4]])); s.path(g, `M${8 * k - 8} -7H${8 * k + 8}Q${8 * k + 9} 0 ${8 * k + 7} 1H${8 * k - 7}Q${8 * k - 9} 0 ${8 * k - 8} -7Z`); s.path(c, limb(k > 0 ? [[11, -64, 6], [22, -66, 5.6], [27, -82, 5]] : [[-11, -64, 6], [-20, -52, 5.6], [-19, -38, 5]])); s.oval('#e0702f', k > 0 ? 27.6 : -19, k > 0 ? -88 : -34, 5, 5); } s.path(c, smooth([-13, -70, 0, -73, 13, -70, 15, -52, 12, -36, 0, -33, -12, -36, -15, -52], true)); s.box('#5f7fb0', -7, -58, 14, 11, 2, { fine: true }); for (const [x, k] of [[-4, '#e5484d'], [0, '#fbd445'], [4, '#7fe08a']]) s.oval(k, x, -55, 1.4, 1.4, { raw: true }); s.curve('#e0702f', 2.4, 'M-12 -39Q0 -35 12 -39'); s.oval(c, 0, -85, 17, 16.6); const v = smooth([0, -96, 11, -93, 13, -84, 9, -76, 0, -74, -9, -76, -13, -84, -11, -93], true); s.path('#25305a', v, { fine: true }); if (!s.pic.m.line) s.within(v, () => { s.oval('#f0b45a', -5, -77, 14, 7, { flat: true, bare: true, op: 0.5 }); s.path('#ffffff', 'M-10 -86C-9 -92 -4 -94 0 -94C-4 -92 -7 -88 -7 -83Z', { flat: true, bare: true, op: 0.8 }); }); },
    mermaid(s, c = '#2fa89a', o = {}) { const skin = o.skin || C.SKIN[1], tail = limb([[0, -50, 9.6], [1, -36, 10], [7, -20, 7], [18, -9, 4], [31, -12, 2.6]]); s.path(C.lit(c, 0.18), 'M29 -13C34 -26 44 -32 54 -32C52 -22 46 -14 38 -12C46 -8 50 0 50 6C40 6 32 -2 29 -13Z'); person({ __proto__: s, ground() {}, both(fn) { if (!this.legs) this.legs = 1; else s.both(fn); }, }, skin, { hair: 'long', hairColour: '#c9482f', ...o, dress: false }); s.path(c, tail); s.within(tail, () => { for (let y = -56; y < 0; y += 5) for (let x = -12; x < 40; x += 7) s.curve(C.shade(c, 0.26), 0.9, `M${x + (y % 2 ? 0 : 3.5)} ${y}q3.5 5 7 0`, { op: 0.6 }); }); s.path(C.lit(c, 0.3), 'M-10 -52Q0 -44 10 -52L10 -46Q0 -38 -10 -46Z', { fine: true }); for (const k of [-1, 1]) s.path('#a86bd0', smooth([1 * k, -62, 5 * k, -66, 9.4 * k, -62, 7 * k, -57, 3 * k, -57], true), { fine: true }); },
    santa(s, c = '#d3343c', o = {}) { person(s, c, { hair: 'short', man: true, beard: true, hairColour: '#fdfbf6', bottom: c, ...o }); s.path(c, smooth([-10, -70, 0, -72, 10, -70, 16, -52, 15, -38, 0, -33, -15, -38, -16, -52], true)); s.path('#fdfbf6', 'M-15.6 -40Q0 -32 15.6 -40L15 -34Q0 -26 -15 -34Z', { fine: true }); s.box('#2f2a38', -16, -48, 32, 5, 1); s.box('#e8b740', -4, -49.4, 8, 7.8, 1.4, { fine: true }); s.path('#fdfbf6', smooth([-9.6, -84, -5, -79, 0, -80, 5, -79, 9.6, -84, 10, -70, 0, -58, -10, -70], true)); s.oval('#e88a86', 0, -83, 1.8, 1.5, { flat: true, fine: true }); s.path(c, 'M-10 -94C-8 -112 8 -114 20 -96C12 -100 10 -98 10 -93Z'); s.box('#fdfbf6', -12, -97, 24, 6, 3); s.oval('#fdfbf6', 21, -95, 3.6, 3.6); },
  };
}

module.exports = { RIDE, BUILT, FOOD, HOME, costumes };
