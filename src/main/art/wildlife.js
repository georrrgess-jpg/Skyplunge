'use strict';
// Birds, fish, reptiles and the animals of stories. Each is drawn on its own
// lines, 100 units high, feet at 0,0, in the light of the picture.
const C = require('./colour');
const { smooth, oval, f } = require('./pic');
const { limb, coat, eye, blushAt, shadeAt } = require('./animals');

const DARK = '#2a2233';
const inside = (s, d, fn) => s.pic.m.line === '#1c1c22' ? null : s.within(d, fn);
/** Rows of feathers or scales, each a small arc. */
const scales = (s, c, x0, y0, x1, y1, r, op = 0.5) => { for (let y = y0, k = 0; y < y1; y += r * 1.1, k++) for (let x = x0 + (k % 2) * r; x < x1; x += r * 2) s.curve(c, r * 0.17, `M${f(x - r)} ${f(y)}Q${f(x)} ${f(y + r * 1.25)} ${f(x + r)} ${f(y)}`, { op }); };
/** Long feathers side by side: the edge of a wing. */
const fan = (s, c, n, at, len, from, to, w, o) => { for (let i = 0; i < n; i++) { const a = from + ((to - from) * i) / Math.max(1, n - 1), l = Array.isArray(len) ? len[0] + ((len[1] - len[0]) * i) / Math.max(1, n - 1) : len, x = at[0] + (at[2] || 0) * (i / n), y = at[1] + (at[3] || 0) * (i / n); s.path(i % 2 ? c : C.shade(c, 0.1), limb([[x, y, w * 0.8], [x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, w], [x + Math.cos(a) * l, y + Math.sin(a) * l, w * 0.4]]), o); } };

const WILD = {
  flamingo(s, c = '#f58fa8') {
    const deep = C.shade(c, 0.2), fill = coat(s, c, 100);
    s.ground(0, 0, 20, 4);
    s.curve(deep, 1.9, 'M4 -40L6 -22L3 -1M3 -1L10 0');
    s.curve(C.shade(c, 0.06), 2, 'M-2 -40L-3 -21L8 -30');
    s.path(c, limb([[8, -47, 6], [20, -52, 3.6], [23, -64, 2.7], [14, -74, 2.5], [10, -86, 2.6], [17, -94, 3]]), fill);
    s.oval(c, 19, -94, 5.4, 4.8);
    s.path('#fdf0ea', 'M23 -97C29 -97 31 -93 30 -88L24 -90Z', { fine: true });
    s.path('#2f2a36', 'M30.4 -92C31.6 -88 30 -84.6 27.6 -83.6C28 -86 27.4 -88 26.6 -89.6Z', { fine: true });
    const body = smooth([-26, -46, -14, -58, 2, -60, 14, -52, 14, -42, 2, -35, -12, -36], true);
    s.path(c, body, fill);
    fan(s, deep, 5, [-2, -52, -10, 4], [22, 15], 2.7, 3.4, 3.4, { fine: true });
    s.path(C.lit(c, 0.2), smooth([-14, -52, 0, -57, 10, -50, 4, -42, -10, -42], true), { fine: true });
    eye(s, 20, -95, 1.5);
  },
  swan(s, c = '#fdfcfa') {
    const fill = coat(s, c, 90), shade = C.shade(c, 0.16);
    s.curve('#ffffff', 1.4, 'M-56 -6Q0 6 56 -6M-36 1Q4 8 44 1', { op: 0.6 });
    s.path(c, limb([[24, -20, 9], [36, -34, 5.4], [32, -52, 4.2], [24, -66, 4], [27, -80, 4.2], [36, -83, 4.4]]), fill);
    const body = smooth([-48, -34, -30, -22, -10, -30, 12, -32, 32, -24, 34, -10, 14, -3, -14, -3, -36, -10], true);
    s.path(c, body, fill);
    fan(s, C.shade(c, 0.05), 6, [2, -26, -4, 4], [48, 30], 3.55, 3.2, 5, { fine: true });
    s.path(c, smooth([-26, -34, -6, -40, 14, -34, 18, -20, 2, -13, -14, -18], true), { fine: true });
    scales(s, shade, -8, -30, 14, -16, 4);
    s.path('#f08a3c', 'M38 -86L51 -80Q46 -77 38 -79Z', { fine: true });
    s.path('#2f2a36', 'M37 -87.4C41 -88 42 -84 39 -79.4Z', { flat: true, fine: true });
    eye(s, 34, -84, 1.5);
  },
  eagle(s, c = '#6b4a35') {
    const deep = C.shade(c, 0.28), white = '#fdf8ee';
    fan(s, deep, 9, [10, -56, 34, -8], [48, 62], -2.1, -0.55, 4.6, { fine: true });
    s.path(deep, smooth([0, -54, 14, -76, 34, -86, 50, -78, 40, -60, 18, -46], true));
    fan(s, '#fdf8ee', 5, [-30, -36, 0, 4], [26, 26], 2.4, 3.2, 4, { fine: true });
    const body = smooth([-34, -38, -14, -56, 12, -62, 30, -58, 36, -46, 22, -32, -4, -26, -26, -28], true);
    s.path(c, body);
    inside(s, body, () => scales(s, C.lit(c, 0.24), -30, -56, 34, -28, 4));
    fan(s, c, 9, [6, -50, -34, -6], [50, 66], -0.9, -2.7, 5, { fine: true });
    s.path(c, smooth([14, -48, 4, -70, -18, -84, -36, -78, -30, -58, -8, -44], true));
    for (const [x, y] of [[-24, -70], [-14, -64], [-4, -57]]) s.curve(C.lit(c, 0.24), 1.1, `M${x} ${y}q6 4 12 1`, { op: 0.7 });
    s.path(white, smooth([22, -62, 32, -71, 44, -70, 49, -62, 44, -52, 32, -46, 25, -51], true));
    s.path('#f5b32e', 'M46 -66C54 -67 60 -62 58 -54C55 -58 50 -58 46 -57Z', { fine: true });
    s.curve(DARK, 1.2, 'M37 -66L44.6 -63.4', { raw: true });
    eye(s, 41, -61.4, 1.9, { iris: '#f2c230' });
    for (const x of [2, 12]) s.curve('#f5b32e', 2.6, `M${x} -30L${x + 3} -20M${x + 3} -20l-4 4M${x + 3} -20l1 5M${x + 3} -20l5 3`);
  },
  parrot(s, c = '#e5484d') {
    const deep = C.shade(c, 0.22);
    s.ground(0, 0, 22, 4, 0.3);
    s.curve('#7a5236', 4.4, 'M-34 -16Q0 -20 36 -14');
    fan(s, deep, 3, [-4, -22, 3, 1], [26, 34], 1.9, 1.65, 3.4, { fine: true });
    s.path('#3f7fdc', limb([[-1, -24, 2.6], [-6, -6, 3], [-9, 14, 1]]), { fine: true });
    const body = smooth([4, -92, 17, -86, 21, -72, 18, -48, 8, -24, -6, -20, -14, -38, -14, -64, -8, -84], true);
    s.path(c, body);
    s.path('#fbd445', smooth([-14, -62, 0, -66, 6, -54, 0, -42, -12, -42], true), { fine: true, bare: true });
    s.path('#3f7fdc', smooth([-15, -52, 0, -56, 5, -44, -2, -24, -12, -12, -19, -28], true), { fine: true });
    for (const x of [-11, -6, -1]) s.curve('#24508f', 1.1, `M${x} -44Q${x - 1} -30 ${x - 5} -20`, { op: 0.7 });
    s.oval('#fff8ee', 11, -79, 6.6, 6, { flat: true, fine: true });
    s.path('#3b3340', 'M17 -86C27 -86 30 -76 25 -68C24 -72 20 -74 16 -74Z', { fine: true });
    eye(s, 10.6, -80, 2.4);
    for (const x of [0, 8]) s.curve('#5b5364', 2.6, `M${x} -22v7M${x - 3} -14.5h7`);
  },
  peacock(s, c = '#2f7fc4') {
    s.ground(0, 0, 44, 6);
    for (const [r, n, size] of [[76, 15, 5.4], [58, 13, 4.8], [41, 10, 4]]) for (let i = 0; i < n; i++) {
      const a = Math.PI * (1.02 + (0.96 * (i + (n % 2 ? 0 : 0.5))) / (n - (n % 2 ? 1 : 0))), x = Math.cos(a) * r, y = -20 + Math.sin(a) * r;
      s.path(r > 70 ? '#3f9a5e' : r > 50 ? '#4fae6a' : '#5fc07a', limb([[Math.cos(a) * 8, -20 + Math.sin(a) * 8, 1.6], [Math.cos(a) * r * 0.7, -20 + Math.sin(a) * r * 0.7, size * 0.7], [x, y, size], [Math.cos(a) * (r + 4), -20 + Math.sin(a) * (r + 4), size * 0.5]]), { fine: true });
      s.oval('#f0b429', x, y, size * 0.72, size * 0.72, { flat: true, bare: true });
      s.oval('#23a094', x, y, size * 0.5, size * 0.5, { flat: true, bare: true });
      s.oval('#25356e', x, y + size * 0.08, size * 0.28, size * 0.28, { flat: true, fine: true });
    }
    for (const x of [-5, 5]) s.curve('#c98d4a', 2, `M${x} -14L${x} -1M${x - 4} 0L${x} -2L${x + 4} 0`);
    s.path(c, smooth([0, -72, 6, -68, 6, -56, 7, -46, 14, -30, 10, -14, 0, -10, -10, -14, -14, -30, -7, -46, -6, -56, -6, -68], true));
    s.oval(c, 0, -68, 8, 7.6);
    for (const k of [-6, 0, 6]) { s.curve('#25356e', 0.9, `M0 -74L${k} -84`); s.oval('#23a094', k, -85, 1.7, 1.9, { flat: true, fine: true }); }
    s.path('#f5b32e', 'M-2.4 -66.6H2.4L0 -61.6Z', { fine: true });
    for (const k of [-3.7, 3.7]) eye(s, k, -69, 1.7);
  },
  chicken(s, c = '#fbf3e4', { cock } = {}) {
    const red = '#dd3f3f', deep = C.shade(c, 0.2);
    s.ground(0, 0, 30, 5);
    s.curve('#ee9a35', 2.4, 'M-4 -20L-4 -2L-10 0M-4 -2L2 0M8 -20L8 -2L2 0M8 -2L14 0');
    if (cock) fan(s, '#2f6f63', 6, [-22, -44, 0, 4], [36, 26], 3.5, 4.7, 4.2, { fine: true });
    else fan(s, deep, 4, [-22, -44, 0, 4], [18, 16], 3.6, 4.4, 4.4, { fine: true });
    s.path(red, 'M14 -80C10 -88 15 -92 18 -87C18 -94 25 -94 25 -87C28 -91 33 -88 30 -80Z', { fine: true });
    const body = smooth([22, -84, 30, -78, 31, -66, 30, -46, 20, -24, 0, -17, -20, -24, -32, -42, -28, -52, -12, -46, 4, -54, 12, -72, 15, -80], true);
    s.path(c, body);
    if (cock) s.path('#f0b04a', smooth([22, -80, 30, -70, 29, -52, 14, -44, 4, -54, 13, -70], true), { fine: true });
    s.path(deep, smooth([-20, -44, 0, -48, 12, -38, 2, -26, -14, -28], true), { fine: true });
    for (const [x, y] of [[-14, -38], [-8, -33]]) s.curve(C.shade(c, 0.4), 1, `M${x} ${y}Q${x + 8} ${y + 4} ${x + 16} ${y - 2}`, { op: 0.6 });
    s.path('#f3a636', 'M29 -77L39 -73L29 -70Z', { fine: true });
    s.path(red, 'M28 -69C33 -67 33 -60 29 -59C26 -61 26 -66 28 -69Z', { fine: true });
    eye(s, 24.6, -76, 2);
  },
  rooster(s, c = '#c0582f') { WILD.chicken(s, c, { cock: true }); },
  shark(s, c = '#7d93a8') {
    const fill = coat(s, c, 90), pale = '#f2f6f8';
    s.path(C.shade(c, 0.12), 'M-58 -46C-70 -60 -78 -76 -88 -82C-86 -66 -82 -54 -76 -46C-80 -38 -84 -30 -84 -22C-74 -26 -64 -36 -56 -42Z');
    s.path(C.shade(c, 0.06), 'M-6 -64C-4 -80 4 -92 14 -98C14 -84 18 -72 24 -64Z');
    const body = smooth([80, -50, 62, -62, 34, -68, 0, -66, -34, -56, -64, -46, -34, -36, 0, -26, 34, -26, 60, -34, 74, -42], true);
    s.path(c, body, fill);
    inside(s, body, () => { s.path(pale, smooth([84, -44, 52, -42, 10, -38, -40, -42, -70, -44, -40, -14, 40, -14, 84, -30], true), { flat: true, bare: true }); });
    s.path(C.shade(c, 0.2), 'M16 -34C10 -20 0 -8 -12 -2C-10 -14 -6 -26 -2 -34Z');
    s.path(C.shade(c, 0.1), 'M-40 -52C-42 -58 -46 -62 -50 -62C-50 -58 -48 -54 -46 -50Z', { fine: true });
    for (const x of [32, 27, 22, 17]) s.curve(C.shade(c, 0.4), 1.3, `M${x} -54Q${x - 4} -47 ${x} -40`);
    s.path('#7a2f40', 'M72 -42C64 -38 54 -37 46 -40C52 -31 66 -33 72 -42Z', { fine: true });
    if (!s.pic.m.line) for (let i = 0; i < 6; i++) s.path('#ffffff', `M${49 + i * 4} ${f(-39 + Math.abs(i - 2) * 0.1)}h3l-1.4 3.2Z`, { raw: true, bare: true });
    eye(s, 56, -51, 2.6);
  },
  dolphin(s, c = '#6f93b8') {
    const fill = coat(s, c, 100);
    s.path(C.shade(c, 0.14), 'M-52 -30C-62 -30 -72 -24 -80 -16C-70 -16 -64 -14 -60 -8C-56 -14 -50 -20 -46 -26Z');
    s.path(C.shade(c, 0.12), 'M-8 -74C-10 -86 -18 -94 -26 -98C-26 -86 -26 -78 -28 -68Z');
    const body = smooth([70, -46, 60, -50, 52, -62, 34, -74, 8, -78, -20, -70, -40, -50, -54, -24, -34, -34, -12, -44, 14, -46, 38, -42, 54, -43], true);
    s.path(c, body, fill);
    inside(s, body, () => s.path('#f1f6f9', smooth([64, -44, 48, -52, 20, -56, -12, -52, -42, -30, -30, -20, 20, -34, 60, -36], true), { flat: true, bare: true }));
    s.path(C.shade(c, 0.2), 'M18 -50C14 -38 4 -28 -6 -24C-6 -34 -2 -44 4 -52Z');
    s.curve(C.shade(c, 0.5), 1.2, 'M69 -46Q58 -42 50 -48');
    blushAt(s, 43, -53, 5);
    eye(s, 46, -57, 2.5);
    for (const [x, y, r] of [[-58, -4, 2.4], [-46, -2, 1.8], [-66, 0, 1.6]]) s.oval('#dff3fb', x, y, r, r * 1.3, { flat: true, fine: true });
  },
  seal(s, c = '#8f97a6') {
    s.ground(0, 0, 54, 7);
    s.path(C.shade(c, 0.16), 'M-44 -10C-56 -14 -64 -22 -68 -20C-68 -12 -60 -2 -48 -1Z');
    const body = smooth([22, -72, 33, -64, 34, -48, 36, -28, 30, -6, 8, 0, -30, 0, -50, -6, -34, -18, -10, -30, 4, -48, 9, -64], true);
    s.path(c, body, coat(s, c, 74));
    inside(s, body, () => { s.path(C.mix(c, '#ffffff', 0.55), smooth([34, -50, 28, -34, 26, -10, 0, -2, 40, 4, 46, -30], true), { flat: true, bare: true, op: 0.8 }); for (const [x, y] of [[-20, -14], [-10, -20], [-28, -9], [0, -26], [-14, -10]]) s.oval(C.shade(c, 0.25), x, y, 2, 1.4, { flat: true, bare: true, op: 0.5 }); });
    s.path(C.shade(c, 0.12), 'M14 -20C10 -10 0 -2 -10 0C-2 3 16 2 24 -8Z');
    s.oval(C.mix(c, '#ffffff', 0.6), 31, -58, 7, 5.4, { fine: true });
    s.oval(DARK, 34.6, -61, 2.4, 1.8, { raw: true });
    for (const y of [-58, -55.6]) s.curve('#ffffff', 0.5, `M31 ${y}L18 ${y + 3}`, { op: 0.9 });
    eye(s, 24, -64, 3.1);
  },
  seahorse(s, c = '#f0a04b') {
    const fill = coat(s, c, 100), deep = C.shade(c, 0.24);
    s.path(C.lit(c, 0.3), 'M-10 -56C-22 -60 -26 -50 -22 -42C-18 -40 -12 -42 -9 -46Z', { fine: true, op: 0.9 });
    s.path(c, limb([[4, -82, 7], [0, -70, 7], [-1, -54, 10.4], [2, -40, 9], [3, -26, 5.4], [-2, -13, 3.6], [-10, -8, 2.6], [-13, -14, 1.9], [-8, -17, 1.3]]), fill);
    for (let i = 0; i < 9; i++) s.curve(deep, 1, `M${f(-10 + i * 0.7)} ${f(-64 + i * 5)}Q${f(1 + i * 0.3)} ${f(-61 + i * 5)} ${f(9 - i * 0.6)} ${f(-65 + i * 5)}`, { op: 0.6 });
    s.path(c, limb([[8, -86, 5], [18, -82, 2.8], [27, -80, 3]]), fill);
    for (const [x, y] of [[-3, -92], [3, -95], [9, -94]]) s.path(deep, `M${x - 2.6} ${y + 5}L${x - 0.6} ${y - 4}L${x + 2.6} ${y + 4}Z`, { fine: true });
    s.oval(c, 6, -86, 8, 7.4, fill);
    blushAt(s, 9, -81, 3);
    eye(s, 8, -87.4, 2.6);
  },
  jellyfish(s, c = '#c98bea') {
    s.glow(0, -66, 62, c, 0.5);
    for (const [x, k] of [[-24, 1], [-14, -1], [14, 1], [24, -1]]) s.curve(C.lit(c, 0.2), 1.6, `M${x} -58C${x + k * 9} -44 ${x - k * 9} -30 ${x + k * 4} -16S${x - k * 5} -4 ${x} 0`, { op: 0.8 });
    for (const [x, k] of [[-6, 1], [6, -1]]) s.path(C.lit(c, 0.45), limb([[x, -60, 4], [x + k * 6, -46, 4.6], [x - k * 4, -32, 3.6], [x + k * 5, -18, 2.6], [x, -6, 0.8]]), { op: 0.8, fine: true });
    const bell = 'M-36 -58C-38 -88 -18 -100 0 -100C18 -100 38 -88 36 -58C30 -52 26 -60 20 -54C14 -50 10 -58 4 -53C-2 -50 -8 -58 -14 -54C-20 -51 -28 -56 -36 -58Z';
    s.path(c, bell, { op: 0.94 });
    inside(s, bell, () => { s.path('#ffffff', smooth([-26, -66, -20, -86, 0, -94, 14, -90, -4, -84, -14, -72, -18, -62], true), { flat: true, bare: true, op: 0.35 }); for (const x of [-20, -7, 7, 20]) s.curve(C.shade(c, 0.2), 1.1, `M${x * 0.5} -96Q${x * 1.2} -80 ${x * 1.2} -56`, { op: 0.45 }); });
    for (const k of [-9, 9]) eye(s, k, -71, 3.2);
    s.curve(DARK, 1.3, 'M-4 -65Q0 -61.6 4 -65', { raw: true });
    for (const k of [-1, 1]) blushAt(s, 16 * k, -65, 5);
  },
  starfish(s, c = '#f0894a') {
    s.ground(0, 0, 40, 6, 0.3);
    const n = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * 6.283, r = i % 2 ? 23 : 52; n.push(Math.cos(a) * r, -46 + Math.sin(a) * r); }
    s.blob(c, n, { tight: 0.9 });
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i / 5) * 6.283; for (const r of [18, 26, 34, 41]) s.oval(C.lit(c, 0.42), Math.cos(a) * r, -46 + Math.sin(a) * r, 2.6 - r * 0.03, undefined, { flat: true, bare: true }); }
    for (const k of [-7, 7]) eye(s, k, -49, 3.4);
    for (const k of [-1, 1]) blushAt(s, 13 * k, -42, 5);
    s.curve(DARK, 1.4, 'M-4.6 -42Q0 -37.6 4.6 -42', { raw: true });
  },
  snake(s, c = '#6fae4a') {
    const pale = C.mix(c, '#fff3c4', 0.6), deep = C.shade(c, 0.3), fill = coat(s, c, 80);
    s.ground(0, 0, 54, 8);
    const coil = [[[46, -5, 2], [50, -12, 4], [30, -20, 8], [-10, -22, 9], [-36, -14, 9.4], [-34, -7, 9.4], [0, -5, 9.6], [30, -8, 9.4], [38, -18, 9], [22, -30, 8.6], [-8, -32, 8.4], [-20, -40, 8], [-14, -54, 7.4], [-2, -64, 7], [4, -76, 7]]];
    for (const n of coil) { const d = limb(n); s.path(c, d, fill); inside(s, d, () => { for (let i = 0; i < n.length - 1; i++) for (const t of [0, 0.5]) { const x = n[i][0] + (n[i + 1][0] - n[i][0]) * t, y = n[i][1] + (n[i + 1][1] - n[i][1]) * t; s.oval(deep, x, y - n[i][2] * 0.35, 3.6, 2.6, { flat: true, bare: true, op: 0.8 }); } }); }
    // The coil in front is laid over the others once more, so that they lie on each other.
    const front = limb([[-37, -13, 8], [-30, -6, 9.2], [0, -4.6, 9.4], [30, -8, 9.2], [39, -16, 7]]);
    shadeAt(s, 0, -14, 44, 8, 0.5);
    s.path(c, front, fill);
    for (let x = -26; x < 34; x += 10) s.oval(deep, x, -8 + (x * x) / 900 * -1, 3.6, 2.4, { flat: true, bare: true, op: 0.8 });
    s.path(c, smooth([-3, -84, 10, -88, 22, -82, 26, -75, 18, -69, 4, -68, -4, -74], true), fill);
    s.path(pale, smooth([25, -74, 16, -70, 4, -69, 6, -72, 16, -73.4], true), { flat: true, bare: true });
    s.curve('#e0435a', 1.1, 'M26 -75L35 -74L39 -77M35 -74L39 -71', { raw: true });
    blushAt(s, 11, -73.6, 3);
    eye(s, 13, -80, 2.7, { iris: '#f3cf4a' });
  },
  crocodile(s, c = '#6a9450') {
    const pale = '#eee6b8', deep = C.shade(c, 0.26), fill = coat(s, c, 50);
    s.ground(0, 0, 74, 7);
    const leg = (x, k) => { s.path(k, limb([[x, -16, 7], [x - 3, -8, 5], [x + 2, -2.4, 4]]), k === c ? fill : {}); for (const t of [0, 3, 6]) s.path('#f3ead2', `M${x + t} 0l1.2 -3l1.4 3Z`, { fine: true }); };
    leg(-20, deep); leg(26, deep);
    const body = smooth([-92, -8, -70, -14, -46, -24, -14, -33, 20, -33, 34, -30, 44, -34, 52, -33, 58, -26, 78, -23, 88, -22, 90, -17, 80, -15, 56, -13, 30, -9, -14, -7, -50, -8, -74, -7], true);
    s.path(c, body, fill);
    inside(s, body, () => { s.path(pale, smooth([92, -15, 56, -15, 20, -13, -20, -12, -60, -9, -60, 2, 60, 2, 92, -6], true), { flat: true, bare: true }); for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) s.oval(deep, -42 + i * 9 + k * 4, -26 + k * 6 + Math.abs(i - 4) * 0.5, 2.2, 1.5, { flat: true, bare: true, op: 0.6 }); });
    for (let i = 0; i < 13; i++) { const x = -80 + i * 8.4, y = i < 5 ? -11 - i * 3.6 : -31.6 + Math.max(0, i - 11); s.path(deep, `M${x - 4} ${f(y + 2)}L${x - 1} ${f(y - 5)}L${x + 4} ${f(y + 0.6)}Z`, { fine: true }); }
    leg(-30, c); leg(16, c);
    s.curve(C.shade(c, 0.55), 1.2, 'M89 -18Q70 -20 55 -17Q50 -16 47 -20');
    if (!s.pic.m.line) for (let x = 58; x < 88; x += 5) s.path('#ffffff', `M${x} -18.8l1.5 3.4l1.7 -3.4Z`, { raw: true, bare: true });
    s.oval(c, 47, -34, 5, 5);
    s.oval(C.shade(c, 0.5), 86, -21.6, 1.1, 0.9, { flat: true, bare: true });
    eye(s, 48, -34.4, 2.7, { iris: '#f3cf4a' });
  },
  kangaroo(s, c = '#c08a5c') {
    const fill = coat(s, c, 100), pale = C.mix(c, '#fff3e2', 0.66);
    s.ground(-6, 0, 44, 6);
    s.path(c, limb([[-10, -26, 9], [-26, -14, 6.4], [-44, -5, 4], [-62, -4, 2]]), fill);
    s.path(C.shade(c, 0.26), limb([[-4, -20, 8], [-10, -10, 5], [2, -3, 3], [16, -2.4, 2.6]]));
    const body = limb([[-8, -24, 17], [-2, -40, 15], [6, -56, 9.4], [10, -68, 6.4], [13, -78, 5]]);
    s.path(c, body, fill);
    inside(s, body, () => s.path(pale, smooth([18, -64, 16, -50, 14, -36, 10, -18, 24, -14, 30, -50], true), { flat: true, bare: true }));
    s.path(C.shade(c, 0.12), 'M2 -31Q12 -25 17 -34L16 -22Q8 -15 1 -22Z', { fine: true });
    // A young one looks out of the pouch.
    s.oval(C.lit(c, 0.12), 11, -34, 5.4, 5.2); for (const x of [7.6, 13.4]) s.path(C.lit(c, 0.1), `M${x - 1.6} -38L${x} -46L${x + 2.2} -38Z`, { fine: true });
    eye(s, 13, -35, 1.1);
    s.path(c, limb([[-12, -22, 14], [-2, -12, 7], [-12, -5, 4], [4, -2.6, 3], [20, -2.4, 2.8]]), fill);
    s.path(c, limb([[8, -56, 4], [18, -49, 2.8], [25, -52, 2.4]]), fill);
    for (const [x, t] of [[7, -16], [12, 4]]) s.turn(t, x, -86, () => { s.path(c, `M${x - 3} -86C${x - 5} -96 ${x - 2} -102 ${x} -104C${x + 4} -100 ${x + 4} -92 ${x + 3} -86Z`, { fine: true }); s.path('#eab3a4', `M${x - 1.2} -88C${x - 2} -95 ${x - 1} -98 ${x} -100C${x + 2} -96 ${x + 2} -92 ${x + 1.2} -88Z`, { flat: true, bare: true }); });
    s.path(c, smooth([4, -84, 14, -89, 22, -84, 31, -78, 32, -73, 24, -70, 10, -71, 4, -77], true), fill);
    s.oval(DARK, 31, -77, 2, 1.6, { raw: true });
    eye(s, 18.6, -81, 2.4);
  },
  squirrel(s, c = '#c56b35') {
    const fill = coat(s, c, 100), pale = '#fff1dd';
    s.ground(0, 0, 34, 6);
    const tail = limb([[-14, -6, 5], [-30, -14, 9], [-36, -36, 12], [-28, -60, 13], [-24, -80, 12], [-34, -92, 6], [-42, -90, 1.4]]);
    s.path(C.shade(c, 0.08), tail);
    inside(s, tail, () => s.path(C.lit(c, 0.34), limb([[-20, -10, 2], [-34, -28, 4], [-32, -54, 5], [-26, -78, 5], [-36, -90, 2]]), { flat: true, bare: true, op: 0.8 }));
    const body = smooth([4, -58, 15, -50, 20, -30, 14, -6, 0, -1, -16, -4, -20, -20, -12, -42, -6, -54], true);
    s.path(c, body, fill);
    inside(s, body, () => s.path(pale, smooth([10, -56, 14, -40, 16, -18, 10, -4, 24, -8, 28, -40], true), { flat: true, bare: true }));
    s.path(c, limb([[-10, -16, 9], [-2, -6, 5], [8, -2.4, 3], [16, -2, 2.4]]), fill);
    for (const [x, t] of [[-1, -14], [8, 6]]) s.turn(t, x, -76, () => { s.path(c, `M${x - 4} -76L${x} -92L${x + 4} -76Z`, { fine: true }); s.path('#eab39c', `M${x - 2} -77L${x} -86L${x + 2} -77Z`, { flat: true, bare: true }); });
    s.path(c, smooth([-6, -72, 4, -82, 16, -78, 25, -68, 22, -60, 10, -56, -4, -60], true), fill);
    s.path(pale, smooth([24, -66, 20, -60, 10, -57, 8, -62, 16, -66], true), { flat: true, bare: true });
    s.oval(DARK, 24.6, -68, 1.8, 1.5, { raw: true });
    s.oval('#8a5a32', 24, -40, 5, 6.4); s.path('#5b3a26', 'M18.6 -43C19 -49 29 -49 29.4 -43Q24 -40.4 18.6 -43Z', { fine: true });
    s.path(c, limb([[8, -48, 4], [15, -40, 3], [22, -38, 2.4]]), fill);
    blushAt(s, 13, -63, 4);
    eye(s, 12, -70, 3.2);
  },
  hedgehog(s, c = '#7a5c48') {
    const face = '#f0d6b4';
    s.ground(0, 0, 50, 7);
    for (const x of [-22, -6, 14, 26]) s.path(C.shade(face, 0.2), limb([[x, -10, 5], [x + 2, -2.6, 3.4]]), { fine: true });
    s.path(face, smooth([10, -44, 28, -40, 42, -28, 56, -20, 54, -14, 36, -8, 10, -6, 0, -20], true));
    for (const [r, k, n] of [[1, 0, 19], [0.82, 0.1, 16], [0.62, 0.04, 13], [0.4, 0.1, 9]]) {
      const p = []; for (let i = 0; i <= n * 2; i++) { const a = Math.PI * 0.94 + (i / (n * 2)) * Math.PI * (1.02 - k * 0.2), q = i % 2 ? 1.17 : 0.94; p.push(-8 + Math.cos(a) * 40 * r * q, -14 + Math.sin(a) * 46 * r * q); }
      s.poly(r === 1 ? C.shade(c, 0.24) : r > 0.7 ? c : C.lit(c, (1 - r) * 0.4), [...p, 20 * r, -8, -40 * r, -6], { fine: true });
    }
    s.oval(face, 18, -38, 5, 5.6, { fine: true }); s.oval('#e0a58c', 18, -37.6, 2.8, 3.2, { flat: true, bare: true });
    s.oval(DARK, 56, -18, 3, 2.7, { raw: true }); s.oval('#ffffff', 55, -19.2, 0.9, 0.7, { raw: true, bare: true });
    blushAt(s, 36, -17, 5);
    s.curve(DARK, 1.1, 'M50 -12.4Q46 -9 42 -11.6', { raw: true });
    eye(s, 38, -26, 3);
  },
  sloth(s, c = '#a58c72') {
    const deep = C.shade(c, 0.28), pale = '#f0e0c6';
    s.path('#7a5236', 'M-70 -98Q0 -108 70 -96L70 -88Q0 -99 -70 -89Z');
    for (const [x, k] of [[-26, -1], [26, 1]]) { s.path(c, limb([[x * 0.5, -46, 9], [x * 1.1, -64, 7], [x * 1.12, -86, 5.6], [x * 1.02, -99, 4]])); for (const t of [-3, 0, 3]) s.curve('#f1e6d2', 1.6, `M${x * 1.02 + t} -103q${k * 3} 4 ${k * 1} 9`); }
    const body = smooth([0, -58, 18, -50, 24, -28, 16, -8, 0, -3, -16, -8, -24, -28, -18, -50], true);
    s.path(c, body);
    inside(s, body, () => { s.path(C.lit(c, 0.3), smooth([0, -44, 12, -36, 13, -18, 0, -8, -13, -18, -12, -36], true), { flat: true, bare: true, op: 0.7 }); scales(s, deep, -24, -48, 24, -4, 4, 0.35); });
    for (const x of [-12, 12]) s.path(deep, limb([[x, -12, 6], [x * 1.2, -3, 4.4]]), { fine: true });
    s.oval(c, 0, -62, 19, 16.6);
    s.path(pale, smooth([0, -73, 12, -72, 15, -61, 8, -51, 0, -49.6, -8, -51, -15, -61, -12, -72], true), { flat: true, fine: true });
    for (const k of [-1, 1]) s.path(C.shade(c, 0.45), smooth([4 * k, -65, 9 * k, -67, 16 * k, -61, 14 * k, -58, 7 * k, -60], true), { flat: true, bare: true });
    for (const k of [-1, 1]) eye(s, 7.6 * k, -63.4, 2.4);
    s.oval('#4b3631', 0, -58, 2.8, 2, { raw: true });
    s.curve(DARK, 1.1, 'M-6 -55Q0 -50.6 6 -55', { raw: true });
  },
  dragon(s, c = '#4f9e6b', o = {}) {
    const fill = coat(s, c, 104), deep = C.shade(c, 0.26), belly = '#f3e2ae', wing = o.wing || C.mix(c, '#e8703c', 0.72);
    s.ground(-2, 0, 48, 7);
    const wingAt = (dim) => { const w = dim ? C.shade(wing, 0.28) : wing, [dx, dy] = dim ? [12, 3] : [0, 0]; s.pic.group(`transform="translate(${dx} ${dy})"`, () => { s.path(w, 'M-2 -50C-14 -76 -34 -98 -62 -104C-56 -94 -56 -86 -60 -76C-52 -78 -46 -74 -46 -64C-40 -68 -32 -64 -30 -54C-24 -58 -16 -54 -12 -42Z'); for (const d of ['M-3 -48C-16 -72 -34 -90 -60 -76', 'M-4 -47C-18 -64 -32 -74 -46 -64', 'M-6 -45C-14 -54 -22 -58 -30 -54']) s.curve(C.shade(w, 0.28), 1.3, d, { op: 0.8 }); s.curve(deep, 2.6, 'M-4 -48C-16 -76 -36 -96 -62 -104'); }); };
    wingAt(true);
    const tail = limb([[-10, -22, 11], [-28, -12, 8], [-46, -7, 5], [-62, -12, 3], [-66, -24, 1.6]]);
    s.path(c, tail, fill);
    s.path(wing, 'M-66 -22L-76 -30L-66 -40L-58 -31Z', { fine: true });
    s.path(deep, limb([[10, -24, 8], [16, -10, 5], [20, -2.6, 4]]));
    const body = limb([[-10, -22, 15], [2, -34, 15.6], [10, -50, 11], [14, -64, 8], [20, -76, 6.6], [27, -84, 6]]);
    s.path(c, body, fill);
    inside(s, body, () => { s.path(belly, limb([[8, -10, 8], [16, -32, 7], [21, -50, 6], [22, -64, 5], [27, -76, 4]]), { flat: true, bare: true }); for (let i = 0; i < 9; i++) s.curve('#d3b878', 1.1, `M${f(6 + i * 1.8)} ${-12 - i * 7}q8 3.4 16 -1`, { op: 0.8 }); });
    for (const [x, y] of [[-46, -12], [-34, -18.6], [-22, -30], [-12, -42], [-2, -54], [3, -66], [9, -78]]) s.path(wing, `M${x - 4} ${y + 3}L${x - 5} ${y - 7}L${x + 4} ${y - 1}Z`, { fine: true });
    s.path(c, limb([[-10, -20, 12], [-2, -10, 7], [-8, -5, 4.6], [6, -2.6, 3.8]]), fill);
    for (const t of [2, 6, 10]) s.path('#f8efdc', `M${t} 0l1.6 -4l1.8 4Z`, { fine: true });
    s.path(c, limb([[12, -46, 4.4], [22, -40, 3.2], [28, -44, 2.4]]), fill);
    for (const [x, k] of [[24, 0], [30, 1]]) s.path(k ? '#f3e6c8' : '#d9c79e', limb([[x, -92, 2.4], [x - 7, -99, 1.8], [x - 16, -101, 0.4]]), { fine: true });
    s.path(c, smooth([20, -88, 30, -95, 40, -91, 52, -86, 58, -80, 54, -75, 40, -74, 26, -74, 19, -80], true), fill);
    s.path(belly, smooth([56, -76, 44, -74, 32, -74, 36, -77, 48, -78.6], true), { flat: true, bare: true });
    s.oval(C.shade(c, 0.5), 54, -83, 1.2, 1, { flat: true, bare: true });
    s.curve(C.shade(c, 0.5), 1.2, 'M56 -78.6Q46 -76 38 -79');
    blushAt(s, 37, -80, 3.6);
    eye(s, 35.6, -86, 3, { iris: '#f6c93a' });
    wingAt(false);
    if (o.fire !== false && !s.pic.m.line) { s.glow(76, -78, 26, '#ffb347', 0.6); s.path('#f58634', limb([[60, -79, 1.6], [70, -79, 4.4], [80, -82, 4.8], [90, -80, 1]]), { raw: true }); s.path('#ffe07a', limb([[61, -79, 1], [69, -79, 2.4], [77, -80.6, 2.2], [82, -80, 0.6]]), { raw: true, bare: true }); }
  },
  ladybug(s, c = '#e2403c') {
    s.ground(0, 0, 44, 6);
    for (const x of [-22, -4, 14]) s.curve(DARK, 2.6, `M${x} -14l-4 12M${x + 6} -14l4 12`, { raw: true });
    s.path('#2f2a36', smooth([22, -44, 38, -42, 47, -30, 44, -16, 28, -10, 18, -24], true));
    s.curve('#2f2a36', 1.6, 'M38 -42Q42 -54 50 -56M32 -44Q32 -56 38 -62'); s.oval('#2f2a36', 50, -56, 2); s.oval('#2f2a36', 38, -62, 2);
    const shell = 'M-44 -12C-46 -44 -24 -60 0 -60C20 -60 32 -44 32 -12C16 -6 -30 -6 -44 -12Z';
    s.path(c, shell);
    inside(s, shell, () => { for (const [x, y, r] of [[-28, -24, 6], [-10, -46, 6.4], [-6, -20, 6], [14, -36, 5.6], [-30, -42, 4.6], [20, -14, 4.6]]) s.oval('#2f2a36', x, y, r, r * 0.94, { flat: true, bare: true }); s.pic.m.line || s.path('#ffffff', smooth([-30, -40, -16, -54, 2, -56, -12, -50, -22, -40], true), { flat: true, bare: true, op: 0.4 }); });
    s.curve('#2f2a36', 1.6, 'M-2 -60C10 -48 16 -30 14 -9');
    s.oval('#ffffff', 37, -31, 5, 5.4, { raw: true }); eye(s, 38, -30.6, 3);
    s.curve('#ffffff', 1.3, 'M40 -20Q36 -17.4 33 -19.6', { raw: true });
  },
  dragonfly(s, c = '#3f9fc4') {
    for (const [a, l, op] of [[-0.62, 58, 0.75], [-0.2, 52, 0.75], [0.62 + Math.PI, 58, 0.85], [0.2 + Math.PI, 52, 0.85]]) { const x = Math.cos(a) * l, y = Math.sin(a) * l, d = limb([[0, -58, 1.4], [x * 0.4, -58 + y * 0.4, 5], [x * 0.8, -58 + y * 0.8, 7.4], [x, -58 + y, 4.6]]); s.path('#d9f1fa', d, { op, fine: true }); s.curve('#7fb4cc', 0.8, `M0 -58L${f(x)} ${f(-58 + y)}`, { op: 0.8 }); s.oval(DARK, x * 0.94, -58 + y * 0.94 - 3, 2.6, 1.2, { flat: true, bare: true, op: 0.6 }); }
    s.path(c, limb([[0, -52, 4], [1, -36, 2.4], [0, -18, 2.2], [-1, -2, 1.8]]));
    for (let y = -44; y < -4; y += 7) s.curve(C.shade(c, 0.45), 1, `M-2.6 ${y}H3.4`, { op: 0.7 });
    s.oval(C.shade(c, 0.1), 0, -60, 6, 9);
    for (const k of [-1, 1]) { s.oval('#a83f5c', 5 * k, -72, 5, 5.4); s.oval('#ffffff', 5 * k - 1.4, -74, 1.4, 1.4, { raw: true, bare: true }); }
  },
  caterpillar(s, c = '#8cc152') {
    s.ground(0, 0, 60, 6);
    for (let i = 0; i < 6; i++) { const x = -52 + i * 16, y = -13 - Math.max(0, Math.sin(i * 1.25)) * 9; s.curve(C.shade(c, 0.5), 3, `M${x - 3} ${f(y + 8)}V-1M${x + 4} ${f(y + 8)}V-1`); s.oval(i % 2 ? c : C.lit(c, 0.24), x, y, 12.4, 12.4); s.oval('#fbd445', x, y - 4, 2.6, 2.6, { flat: true, bare: true }); }
    s.curve(DARK, 1.6, 'M40 -44Q36 -58 30 -60M50 -44Q54 -58 60 -60', { raw: true }); s.oval('#e5484d', 30, -61, 3); s.oval('#e5484d', 60, -61, 3);
    s.oval(C.lit(c, 0.1), 45, -28, 18, 18);
    for (const x of [39, 52]) eye(s, x, -31, 3.4);
    for (const x of [34, 57]) blushAt(s, x, -23, 4);
    s.curve(DARK, 1.4, 'M41 -21Q46 -16.6 51 -21', { raw: true });
  },
};

module.exports = { WILD, scales, fan };
