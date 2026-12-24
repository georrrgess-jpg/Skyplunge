'use strict';
// Trees, buildings, vehicles and other things to put into a scene. 100 units
// high unless they are naturally flat, standing at 0,0.
const C = require('./colour');
const { smooth, straight, oval, rect, f } = require('./pic');
const { eyes, blush, under } = require('./creatures');

/** Foliage: one mass, then lighter clumps on the side the light comes from. */
function leaves(s, c, clumps, { fruit, leafy = 1 } = {}) {
  const side = s.side, edge = (x, y, r, n = 16, jag = 0.055) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, k = r * (1 + (i % 2 ? jag : -jag) * leafy + s.rnd(-0.05, 0.05));
      pts.push(x + Math.cos(a) * k, y + Math.sin(a) * k * 0.92);
    }
    return pts;
  };
  const plain = s.pic.m.line || s.pic.m.neon;
  if (plain) {
    const d = clumps.map(([x, y, r]) => smooth(edge(x, y, r), true)).join('');
    s.pic.write(`<path d="${d}" fill="none" stroke="${s.pic.m.neon ? C.lit(c, 0.2) : s.pic.m.chalk ? C.mix(s.pic.m.line, c, 0.45) : s.pic.m.line}" stroke-width="${f((s.pic.m.width * 2) / s.k)}" stroke-linejoin="round"/><path d="${d}" fill="${s.pic.m.chalk ? C.mix(s.pic.m.paper, c, 0.34) : s.pic.m.paper}"/>`);
    if (s.pic.m.hatch) s.pic.write(`<path d="${d}" fill="${s.pic.hatch(C.mix(s.pic.m.line, c, 0.4), 0.6, s.k)}"/>`);
  } else {
    clumps.forEach(([x, y, r]) => s.blob(C.shade(c, 0.3), edge(x - side * r * 0.12, y + r * 0.14, r * 1.02), { flat: true, bare: true }));
    clumps.forEach(([x, y, r]) => s.blob(c, edge(x + side * r * 0.04, y - r * 0.05, r * 0.9)));
    clumps.forEach(([x, y, r]) => s.blob(C.lit(c, 0.32, '#f6f29a'), edge(x + side * r * 0.26, y - r * 0.32, r * 0.5, 12, 0.09), { flat: true, bare: true, op: 0.5 }));
    clumps.forEach(([x, y, r]) => { for (let i = 0; i < 5; i++) { const a = s.rnd(0, 6.28), q = r * s.rnd(0.3, 0.9); s.path(i % 2 ? C.lit(c, 0.45, '#f6f29a') : C.shade(c, 0.4), oval(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9, r * 0.09, r * 0.055), { flat: true, bare: true, op: 0.7 }); } });
  }
  if (fruit) clumps.forEach(([x, y, r], i) => { for (let k = 0; k < 2; k++) s.oval(fruit, x + s.rnd(-0.6, 0.6) * r, y + s.rnd(-0.4, 0.7) * r, 2.6, 2.6, { fine: true }); });
}
const trunk = (s, c, w = 5, top = -46) => {
  s.path(c, `M${-w * 1.25} 0C${-w * 0.6} -10 ${-w * 0.62} -24 ${-w * 0.5} ${top}H${w * 0.5}C${w * 0.6} -24 ${w * 0.6} -10 ${w * 1.4} 0Q0 2.4 ${-w * 1.25} 0Z`);
  s.curve(C.shade(c, 0.3), 0.8, `M${-w * 0.1} -6Q${w * 0.1} -20 0 ${top * 0.8}`, { op: 0.6 });
};

const TREES = {
  tree(s, c = '#5da24c', { fruit } = {}) {
    s.ground(3, 0, 27, 5);
    trunk(s, '#8b5a3c');
    s.curve('#8b5a3c', 2.6, 'M0 -34Q-8 -42 -13 -48M1 -38Q9 -44 13 -52');
    leaves(s, c, [[-17, -52, 14], [17, -54, 14.5], [0, -50, 13], [-11, -68, 15.5], [12, -70, 15], [1, -82, 14.5]], { fruit });
  },
  oak(s, c = '#6f9a3e') { TREES.tree(s, c); },
  blossom(s, c = '#f7a9c4') {
    s.ground(3, 0, 27, 5);
    trunk(s, '#6d4a45', 4.4);
    s.curve('#6d4a45', 2.4, 'M0 -30Q-12 -40 -20 -50M1 -36Q12 -44 20 -56');
    leaves(s, c, [[-22, -56, 12], [21, -60, 12.5], [-3, -58, 12], [-12, -72, 13.5], [11, -75, 13], [0, -86, 11]], { leafy: 1.4 });
    if (!s.pic.m.line) for (let i = 0; i < 9; i++) s.oval(C.lit(c, 0.3), s.rnd(-30, 34), s.rnd(-34, 0), 1.2, 0.8, { flat: true, bare: true });
  },
  autumn(s, c = '#e58a35') { TREES.tree(s, c); },
  pine(s, c = '#3a7a54') {
    s.ground(2, 0, 21, 4);
    s.path('#7a5038', 'M-3 0L-2.2 -20H2.2L3 0Z');
    for (const [y, w, h] of [[-12, 23, 30], [-31, 19, 28], [-50, 15, 26], [-68, 10.5, 31]]) {
      const n = [0, y - h], k = 5;
      for (let i = 1; i <= k; i++) n.push(w * (i / k), y - h * (1 - i / k) + 2, w * (i / k) - w * 0.13, y - h * (1 - i / k) - 0.4);
      const right = [];
      for (let i = 0; i < n.length; i += 2) right.push([n[i], n[i + 1]]);
      const pts = [...right, [w * 0.45, y + 2.6], [0, y - 0.6], [-w * 0.45, y + 2.6], ...right.slice(1).reverse().map(([a, b]) => [-a, b])];
      const d = straight(pts.flat());
      s.path(c, d);
      if (s.pic.m.line || s.pic.m.flat || s.pic.m.neon) continue;
      s.within(d, () => {
        s.path(C.shade(c, 0.4), `M${s.side < 0 ? 0 : -w * 1.2} ${y - h - 2}H${s.side < 0 ? w * 1.2 : 0}V${y + 5}H${s.side < 0 ? 0 : -w * 1.2}Z`, { flat: true, bare: true, op: 0.42 });
        s.path(C.shade(c, 0.5), oval(0, y - h * 1.02, w * 0.7, h * 0.28), { flat: true, bare: true, op: 0.35 });
      });
    }
  },
  fir(s, c) { TREES.pine(s, c); },
  snowpine(s, c = '#4c7d73') {
    TREES.pine(s, c);
    for (const [y, w, h] of [[-12, 23, 30], [-31, 19, 28], [-50, 15, 26], [-68, 10.5, 31]]) s.path('#ffffff', smooth([0, y - h, w * 0.4, y - h * 0.52, w * 0.78, y - h * 0.12, w * 0.4, y - h * 0.3, w * 0.12, y - h * 0.16, -w * 0.2, y - h * 0.34, -w * 0.72, y - h * 0.12, -w * 0.42, y - h * 0.52], true), { bare: true });
  },
  christmastree(s, c = '#2f7a4d') {
    TREES.pine(s, c);
    const cols = ['#e5484d', '#fbd445', '#5aa9ee', '#f48fb1', '#ffffff'];
    [[-11, -15], [2, -18], [13, -14], [-7, -32], [8, -34], [-1, -44], [-6, -54], [6, -56], [0, -70], [3.4, -82]].forEach(([x, y], i) => { s.glow(x, y, 6, cols[i % 5], 0.45); s.oval(cols[i % 5], x, y, 2, 2, { fine: true }); });
    s.glow(0, -101, 16, '#ffe27a', 0.8);
    star(s, 0, -101, 6.4, '#ffd23f');
  },
  palm(s, c = '#4c9f56') {
    s.ground(4, 0, 22, 4);
    const d = 'M-4 0C-2 -26 2 -50 12 -72L17 -70C9 -48 5 -24 5 0Z';
    s.path('#a87c4f', d);
    s.within(d, () => { for (let y = -4; y > -72; y -= 6) s.curve('#7a5636', 1, `M-8 ${y}Q4 ${y - 3} 20 ${y + 1}`); });
    for (const [a, l] of [[-168, 40], [-140, 42], [-100, 32], [-62, 34], [-28, 42], [2, 38], [28, 30], [158, 34]]) s.turn(a, 14, -73, () => {
      s.path(a < -90 || a > 90 ? C.shade(c, 0.14) : c, `M14 -73Q${14 + l * 0.5} ${-73 - l * 0.34 * (Math.abs(a) > 90 ? -1 : 1)} ${14 + l} -73Q${14 + l * 0.55} ${-73 - l * 0.06 * (Math.abs(a) > 90 ? -1 : 1)} 14 -73Z`);
      s.curve(C.lit(c, 0.35), 0.7, `M15 -73Q${14 + l * 0.5} ${-73 - l * 0.2 * (Math.abs(a) > 90 ? -1 : 1)} ${14 + l * 0.96} -73`, { op: 0.8 });
    });
    for (const [x, y] of [[10, -69], [17, -67], [13, -65]]) s.oval('#8b5a3c', x, y, 3.2);
  },
  birch(s, c = '#a6c252') {
    s.ground(2, 0, 20, 4);
    trunk(s, '#f1ede4', 3.4, -70);
    for (const [y, x] of [[-10, -1], [-20, 1], [-31, -0.6], [-43, 0.8]]) s.curve('#4b4650', 1.2, `M${x - 1.6} ${y}H${x + 1.6}`);
    leaves(s, c, [[-11, -58, 10], [11, -62, 10], [0, -66, 11], [-7, -78, 10], [7, -80, 10], [0, -90, 9]], { leafy: 1.5 });
  },
  bush(s, c = '#5da24c') {
    s.ground(0, 0, 62, 9);
    leaves(s, c, [[-34, -24, 24], [34, -24, 25], [-12, -38, 29], [16, -40, 27], [0, -22, 26]], {});
  },
  cactus(s, c = '#4fa36b') {
    s.ground(0, 0, 24, 5);
    // Arms and trunk are of one kind: ribs that follow the form, light from one side, and thorns.
    const limbs = [['M-3 -30H-15Q-21 -30 -21 -37V-60', 13], ['M3 -21H15Q23 -21 23 -30V-49', 12.4], ['M0 -8V-88', 20]], light = s.side || 1;
    for (const [d, w] of limbs) {
      s.curve(C.shade(c, 0.4), w + 1.4, d, { ends: 'round' });
      s.curve(c, w, d, { ends: 'round' });
      if (s.pic.m.line) continue;
      s.pic.group(`transform="translate(${f(w * 0.24 * -light)} 0)"`, () => s.curve(C.shade(c, 0.24), w * 0.42, d, { ends: 'round', op: 0.75 }));
      s.pic.group(`transform="translate(${f(w * 0.28 * light)} 0)"`, () => s.curve(C.lit(c, 0.35), w * 0.16, d, { ends: 'round', op: 0.8 }));
      s.curve(C.shade(c, 0.34), 0.8, d, { op: 0.7 });
    }
    for (const [x, y] of [[-5, -16], [4, -24], [-4, -40], [5, -50], [-5, -62], [4, -72], [-3, -84], [-21, -44], [-21, -55], [23, -36], [23, -46]]) s.curve('#fdf6df', 0.8, `M${x} ${y}l-2 -2M${x} ${y}l2 -2M${x} ${y}v-2.8`, { op: 0.9 });
    s.path('#f48fb1', smooth([-21, -73, -17, -70, -18, -66, -24, -66, -25, -70], true), { fine: true });
    s.path('#f48fb1', smooth([0, -108, 5, -104, 9, -100, 4, -96, -4, -96, -9, -100, -5, -104], true));
  },
};

function star(s, x, y, r, c, o) {
  const n = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.571, q = i % 2 ? r * 0.46 : r; n.push(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  s.poly(c, n, o);
}

const FLOWERS = {
  flower(s, c = '#f48fb1') {
    s.curve('#4f8f46', 3, 'M0 0Q-3 -30 0 -66');
    s.path('#5da24c', 'M-1 -22C-14 -24 -22 -34 -24 -44C-12 -42 -3 -36 -1 -22Z');
    s.path('#5da24c', 'M0 -14C12 -16 20 -24 23 -33C11 -32 2 -26 0 -14Z');
    for (let i = 0; i < 8; i++) s.turn(i * 45, 0, -76, () => s.path(i % 2 ? c : C.lit(c, 0.2), smooth([0, -78, 6.5, -88, 5.5, -99, 0, -103, -5.5, -99, -6.5, -88], true)));
    s.oval('#f7b52c', 0, -76, 8.4);
    if (!s.pic.m.line) for (let i = 0; i < 9; i++) s.oval('#c9761b', Math.cos(i * 2.4) * i * 0.75, -76 + Math.sin(i * 2.4) * i * 0.75, 0.8, 0.8, { flat: true, bare: true });
  },
  daisy(s) { FLOWERS.flower(s, '#ffffff'); },
  sunflower(s, c = '#fbbf24') {
    s.curve('#4f8f46', 4, 'M0 0Q3 -34 0 -62');
    s.path('#5da24c', 'M1 -24C-16 -20 -26 -32 -30 -44C-14 -44 -2 -38 1 -24Z');
    s.path('#5da24c', 'M1 -14C16 -12 26 -22 30 -32C16 -34 4 -28 1 -14Z');
    // In a field most are small: there a ring of petals is one shape, and seeds too fine to see are left out.
    const small = s.k < 1.5, spin = (a, x, y) => `${f(x * Math.cos(a) - y * Math.sin(a))} ${f(-76 + x * Math.sin(a) + y * Math.cos(a))}`;
    for (const [n, r, k] of [[16, 1.12, 0], [16, 1, 11]]) {
      const col = k ? c : C.shade(c, 0.22, '#b5501b'), petals = Array.from({ length: n }, (_, i) => { const a = ((i * (360 / n) + k) * Math.PI) / 180; return `M${spin(a, -4, -10)}Q${spin(a, -5.4, -22 * r)} ${spin(a, 0, -27 * r)}Q${spin(a, 5.4, -22 * r)} ${spin(a, 4, -10)}Z`; });
      if (small && !s.pic.m.line) s.path(col, petals.join(''), { fine: true });
      else petals.forEach((d) => s.path(col, d, { fine: true }));
    }
    s.oval('#6b4326', 0, -76, 12.6);
    if (!s.pic.m.line && s.k > 0.5) for (const odd of [0, 1]) s.path(odd ? '#3f2616' : '#a0682f', Array.from({ length: 30 }, (_, q) => { const i = q * 2 + odd; return oval(Math.cos(i * 2.4) * Math.sqrt(i) * 1.45, -76 + Math.sin(i * 2.4) * Math.sqrt(i) * 1.45, 0.7, 0.7); }).join(''), { flat: true, bare: true });
  },
  tulip(s, c = '#e8445a') {
    s.curve('#4f8f46', 3.2, 'M0 0Q2 -34 0 -64');
    s.path('#5da24c', 'M0 0C-14 -14 -18 -40 -14 -56C-4 -42 1 -20 0 0Z');
    s.path('#6db35a', 'M0 0C12 -12 17 -30 16 -44C6 -34 0 -18 0 0Z');
    s.path(C.shade(c, 0.18), 'M-13 -78C-8 -92 -2 -98 0 -102C3 -98 8 -92 13 -78C10 -64 -10 -64 -13 -78Z');
    s.path(c, 'M-15 -98C-19 -80 -17 -62 0 -61C-2 -76 -6 -88 -15 -98Z');
    s.path(C.lit(c, 0.14), 'M15 -98C19 -80 17 -62 0 -61C2 -76 6 -88 15 -98Z');
  },
  lavender(s, c = '#8f6fd0') {
    for (const x of [-12, 0, 12]) {
      const top = x ? -84 : -98, lean = x * 0.9;
      s.curve('#6f9a5a', 2, `M${x * 0.3} 0Q${x * 0.5} -30 ${x + lean} ${top + 6}`);
      for (let i = 0; i < 7; i++) s.oval(i % 2 ? c : C.lit(c, 0.22), x + lean * (1 - i * 0.07) + (i % 2 ? 2 : -2), top + i * 6.4, 4.6 + i * 0.35, 4.2, { fine: true });
    }
    s.both(() => s.path('#6f9a5a', 'M0 0C-8 -8 -14 -20 -15 -32C-7 -24 -1 -12 0 0Z', { fine: true }));
  },
  rose(s, c = '#d9304c') {
    s.curve('#4f8f46', 3.2, 'M0 0Q-4 -32 0 -62');
    s.path('#4f8f46', 'M-2 -30C-14 -28 -22 -36 -26 -46C-14 -48 -4 -42 -2 -30Z');
    s.path('#5da24c', 'M-2 -18C10 -18 18 -26 22 -36C10 -36 0 -30 -2 -18Z');
    for (const x of [-9, 9, 0]) s.path('#4f8f46', `M${x * 0.3} -60Q${x} -58 ${x * 1.7} -66Q${x * 0.8} -67 ${x * 0.3} -60Z`);
    // Petals from the outside in, each a little lighter and turned a little further round the heart.
    const petal = (k, w, d) => s.path(k, d, w ? { fine: true } : {});
    for (const [k, x] of [[-1, -15], [1, 15]]) petal(C.shade(c, 0.2), 0, `M${x * 0.1} -60C${x * 1.2} -60 ${x * 1.75} -76 ${x * 1.5} -92C${x * 1.1} -100 ${x * 0.5} -96 ${k * 2} -88Z`);
    petal(C.shade(c, 0.24), 1, 'M-15 -92C-17 -70 -8 -62 0 -62C8 -62 17 -70 15 -92Z');
    petal(C.shade(c, 0.1), 0, 'M-13 -92C-10 -106 10 -106 13 -92C10 -78 -10 -78 -13 -92Z');
    petal(C.shade(c, 0.42), 1, 'M-9 -94C-6 -100 6 -100 9 -94C6 -88 -6 -88 -9 -94Z');
    petal(C.lit(c, 0.08), 1, 'M-7 -95C-4 -99 5 -99 6 -94C5 -89 -6 -88 -7 -95Z');
    s.curve(C.shade(c, 0.45), 1.1, 'M-3 -95C-1 -98 4 -96 2 -93C0 -91 -3 -92 -2 -94');
    petal(c, 0, 'M-15 -92C-21 -76 -13 -60 0 -60C8 -60 13 -66 14 -73C4 -76 -10 -82 -15 -92Z');
    petal(C.lit(c, 0.1), 0, 'M15 -92C22 -78 14 -60 0 -60C-7 -61 -11 -65 -12 -70C0 -72 11 -80 15 -92Z');
    petal(C.lit(c, 0.2), 1, 'M15 -92C11 -80 0 -72 -12 -70C-2 -76 9 -84 15 -92Z');
    petal(C.lit(c, 0.14), 1, 'M-15 -92C-10 -82 -4 -79 2 -77C-7 -78 -14 -83 -15 -92Z');
  },
  mushroom(s, c = '#e2483d') {
    s.ground(0, 0, 40, 7);
    s.path('#fbf1df', 'M-14 -48C-10 -30 -14 -14 -20 -3C-12 3 12 3 20 -3C14 -14 10 -30 14 -48Z');
    s.path('#ead9bd', 'M-26 -48Q0 -36 26 -48Q12 -56 0 -56Q-12 -56 -26 -48Z');
    const cap = 'M-46 -50C-48 -80 -22 -100 0 -100C22 -100 48 -80 46 -50C34 -44 14 -52 0 -52C-14 -52 -34 -44 -46 -50Z';
    s.path(c, cap);
    s.within(cap, () => [[-20, -78, 8], [8, -86, 9], [28, -66, 7], [-36, -60, 5], [0, -64, 5.5]].forEach(([x, y, r]) => s.oval('#fffaf0', x, y, r, r * 0.86, { bare: true })));
  },
};

/** A window that glows when it is dark outside. */
function pane(s, x, y, w, h, { round = false, frame = '#ffffff' } = {}) {
  const on = s.pic.light.lamps, d = round ? oval(x + w / 2, y + h / 2, w / 2) : rect(x, y, w, h, 0.6);
  if (on) s.glow(x + w / 2, y + h / 2, w * 1.9, '#ffc65a', 0.6);
  if (s.pic.m.line) s.path('#bcdcee', d, { fine: true });
  else s.path('#8fc0e0', d, { fill: on ? s.pic.linear([[0, '#fff0b8'], [1, '#ffb648']]) : s.pic.linear([[0, '#cfeaf8'], [1, '#7fb2d6']], { x2: 0.7 }) });
  s.curve(frame, 1.3, `M${x + w / 2} ${y}V${y + h}M${x} ${y + h / 2}H${x + w}`);
  s.curve(frame, 1.6, d);
}
const bricks = (s, d, c, x, y, w, h) => s.pic.m.flat || s.pic.m.neon || s.within(d, () => { for (let r = 0; r < h / 5; r++) for (let i = 0; i < w / 14; i++) if (s.rnd(0, 1) < 0.36) s.box(s.rnd(0, 1) < 0.5 ? C.shade(c, 0.13) : C.lit(c, 0.2), x + i * 14 + (r % 2) * 7, y + r * 5, 9, 2.6, 0.5, { flat: true, bare: true, op: 0.6 }); });
const smoke = (s, x, y) => s.pic.m.line || [[0, 0, 3.4, 0.6], [4, -8, 4.8, 0.45], [2, -18, 6.4, 0.3], [9, -29, 8.4, 0.18]].forEach(([a, b, r, o]) => s.pic.write(`<circle cx="${f(x + a)}" cy="${f(y + b)}" r="${f(r)}" fill="${s.pic.tone('#ffffff')}" opacity="${o}"/>`));

const THINGS = {
  /** A cottage seen from a corner, so it has a front, a side and a roof with depth. */
  house(s, c = '#f4e3c4', { roof = '#c8553d' } = {}) {
    s.ground(4, 0, 74, 9);
    const side = 'M8 -48H62V0H8Z', front = 'M-44 -48L-18 -84L8 -48V0H-44Z';
    s.path('#a8765a', 'M34 -86H44V-62H34Z');
    s.path('#8f5f47', 'M32.4 -89H45.6V-85H32.4Z');
    smoke(s, 40, -93);
    s.path(C.shade(c, 0.16), side, { up: true });
    s.path(c, front, { up: true });
    bricks(s, front, c, -44, -48, 52, 48);
    bricks(s, side, C.shade(c, 0.16), 8, -48, 54, 48);
    const over = 'M-18 -89L45 -89L70 -46H12Z';
    s.path(roof, over);
    s.within(over, () => { for (let r = 0; r < 6; r++) for (let i = 0; i < 13; i++) s.curve(C.shade(roof, 0.28), 0.9, `M${-12 + i * 6.4 + r * 3.7} ${-83 + r * 7}q3.2 4 6.4 0`, { op: 0.65 }); });
    s.path(C.shade(roof, 0.25), 'M-18 -91.5L15 -46L10 -43.6L-18 -83L-46 -43.6L-51 -46Z');
    s.path('#7b4a34', 'M-26 0V-25Q-26 -33 -18 -33Q-10 -33 -10 -25V0Z');
    s.oval('#fbd445', -13, -13, 1.3, 1.3, { flat: true, fine: true });
    pane(s, -23, -62, 10, 10, { round: true });
    pane(s, -40, -32, 10, 14);
    pane(s, 20, -36, 13, 15);
    pane(s, 42, -36, 13, 15);
    s.path('#d8cdbb', 'M-30 0H-6L-3 4H-33Z', { fine: true });
    leaves(s, '#5da24c', [[27, -4, 6], [35, -5, 7], [44, -4, 6.5], [53, -4, 6]], {});
  },
  cabin(s, c = '#a86f45') {
    THINGS.house(s, c, { roof: '#5b4a4a' });
  },
  castle(s, c = '#c9c3d6') {
    s.ground(0, 0, 66, 9);
    const roof = '#6a5bb0', tower = (x, w, h, cap) => {
      s.box(c, x - w / 2, -h, w, h, 0);
      s.box(C.lit(c, 0.15), x - w / 2 - 1.6, -h - 3, w + 3.2, 5, 0);
      for (let i = 0; i < 4; i++) s.box(C.lit(c, 0.15), x - w / 2 - 1.6 + i * ((w + 3.2) / 3.5), -h - 7, (w + 3.2) / 7, 4.6, 0, { fine: true });
      if (cap) { s.poly(roof, [x - w / 2 - 2.4, -h - 5, x, -h - 5 - w * 1.5, x + w / 2 + 2.4, -h - 5]); s.curve('#7b6a5a', 0.9, `M${x} ${-h - 5 - w * 1.5}v-10`); s.path('#e5484d', `M${x} ${-h - 15 - w * 1.5}l9 2.6l-9 3Z`, { fine: true }); }
      pane(s, x - 2.6, -h * 0.76, 5.2, 9);
    };
    tower(-28, 16, 66, true); tower(28, 16, 66, true); tower(0, 22, 82, true);
    s.box(c, -44, -36, 88, 36, 0, { up: true });
    for (let i = 0; i < 10; i++) s.box(C.lit(c, 0.15), -45 + i * 9.4, -41, 5.6, 6, 0, { fine: true });
    bricks(s, 'M-44 -36H44V0H-44Z', c, -44, -36, 88, 36);
    tower(-46, 15, 50, true); tower(46, 15, 50, true);
    s.path('#5a3a2c', 'M-10 0V-18Q-10 -28 0 -28Q10 -28 10 -18V0Z');
    for (const x of [-5, 0, 5]) s.curve('#3d261c', 1, `M${x} 0V-26`);
  },
  lighthouse(s, c = '#e5484d') {
    s.ground(0, 0, 30, 6);
    s.path('#8f8a86', smooth([-34, 3, -26, -8, -8, -11, 14, -10, 29, -5, 36, 3, 0, 8], true));
    if (s.pic.light.lamps || s.pic.time === 'sunset') { s.pic.m.line || s.pic.write(`<path d="M0 -87L-190 -118V-52Z" fill="${s.pic.linear([[0, '#ffe9a0', 0], [1, '#ffe9a0', 0.7]], { x1: 0, y1: 0, x2: 1, y2: 0 })}"/>`); s.glow(0, -87, 32, '#ffe9a0', 0.9); }
    const body = 'M-12 -8L-7.5 -78H7.5L12 -8Q0 -4 -12 -8Z';
    s.path('#fbf6ec', body);
    s.within(body, () => [[-70, -58], [-46, -34], [-22, -6]].forEach(([a, b]) => s.path(c, `M-20 ${a}Q0 ${a + 4} 20 ${a}V${b}Q0 ${b + 4} -20 ${b}Z`, { bare: true })));
    s.box('#3f4458', -10, -81, 20, 3.4, 1);
    s.box('#ffe9a0', -5.6, -93, 11.2, 12, 1, s.pic.m.line ? {} : { raw: true });
    s.curve('#3f4458', 0.9, 'M-5.6 -81V-93M0 -81V-93M5.6 -81V-93');
    s.path(c, 'M-8 -92.6Q0 -104 8 -92.6Z');
    s.box('#5a3a2c', -3, -19, 6, 12, 2.6);
  },
  windmill(s, c = '#f2e6d0') {
    s.ground(0, 0, 32, 6);
    s.path(c, 'M-16 0L-9 -62H9L16 0Z');
    s.path('#b5532a', 'M-11 -61Q0 -80 11 -61Z');
    s.box('#7b4a34', -4.4, -16, 8.8, 16, 4);
    pane(s, -3.4, -44, 6.8, 8);
    for (const a of [20, 110, 200, 290]) s.turn(a, 0, -66, () => { s.curve('#7a5038', 1.6, 'M0 -66V-106'); s.path('#fdf8ec', 'M1 -72H10V-104H1Z', { fine: true, op: 0.94 }); for (let y = -76; y > -104; y -= 6) s.curve('#b79f82', 0.6, `M1 ${y}H10`); });
    s.oval('#5b3826', 0, -66, 2.6);
  },
  boat(s, c = '#d5553f') {
    s.curve('#7a5038', 2.4, 'M0 -14V-100');
    s.path('#fffaf0', 'M-3 -96C-28 -70 -38 -44 -40 -24Q-20 -20 -3 -22Z');
    s.path(C.mix('#fffaf0', c, 0.18), 'M4 -88C20 -66 28 -46 30 -26Q16 -22 4 -23Z');
    s.path(c, 'M-2 -104L16 -99L-1 -95Z', { fine: true });
    const hull = 'M-48 -18Q0 -12 50 -20C46 -4 36 4 24 5H-26C-38 4 -45 -6 -48 -18Z';
    s.path(c, hull);
    s.within(hull, () => { s.path('#fffaf0', 'M-60 -22Q0 -14 60 -24V-15Q0 -6 -60 -13Z', { bare: true }); under(s, 0, 5, 50, 9, 0.45); });
    if (!s.pic.m.line) s.pic.write(`<path d="M-54 5Q-30 1 0 5T56 4Q30 11 0 9T-54 5Z" fill="#ffffff" opacity=".6"/>`);
  },
  ship(s, c) { THINGS.boat(s, c); },
  car(s, c = '#e5484d') {
    s.ground(0, 0, 84, 9, 0.55);
    s.path(c, 'M-78 -14C-82 -30 -76 -38 -58 -42C-46 -45 -42 -46 -34 -54C-26 -64 -16 -68 4 -68C26 -68 36 -58 46 -44C64 -42 78 -38 80 -26C81 -18 79 -12 74 -11H-72Q-77 -11 -78 -14Z');
    s.path('#bfe2f4', 'M-32 -44C-26 -56 -18 -61 -4 -61V-44Z', { fine: true });
    s.path('#a5d3ec', 'M2 -61C18 -61 28 -55 36 -44H2Z', { fine: true });
    s.curve(C.shade(c, 0.35), 1.1, 'M-1 -44V-16M-34 -42Q-36 -28 -30 -16H36Q42 -30 38 -42', { op: 0.7 });
    s.path('#ffffff', 'M-74 -40Q-20 -50 40 -41Q0 -44 -74 -36Z', { bare: true, flat: true, op: 0.35 });
    s.oval('#ffe9a0', 74, -30, 4.6, 4.6);
    s.oval('#ff9b7a', -76, -30, 3, 4.4);
    s.box('#e9edf3', -84, -16, 166, 5, 2.4, { fine: true });
    for (const x of [-44, 46]) { s.oval('#2b2a35', x, -12, 14.5); s.oval('#c9ced9', x, -12, 7.4); s.oval('#70778a', x, -12, 2.6, undefined, { fine: true }); }
  },
  train(s, c = '#3f7fdc') {
    s.curve('#6b5a55', 2.2, 'M-100 0H100');
    const gold = '#f0b429';
    s.box(c, -68, -40, 86, 28, 13); s.box(C.shade(c, 0.12), 12, -74, 40, 62, 3); s.box('#e5484d', 8, -80, 48, 8, 3);
    pane(s, 20, -66, 22, 18);
    s.path('#2f3550', 'M-58 -38V-60H-62L-54 -76H-40L-46 -60V-38Z'); s.oval(gold, -26, -42, 7, 6); s.oval(gold, -6, -42, 6, 6);
    smoke(s, -48, -84);
    s.path('#2f3550', 'M-70 -14L-84 -2H-62V-14Z'); s.box('#2f3550', -72, -16, 126, 6, 2);
    s.oval('#ffe9a0', -69, -29, 5);
    for (const [x, r] of [[-52, 9], [-30, 9], [-8, 9], [32, 14]]) { s.oval('#2b2a35', x, -r, r); s.oval('#e5484d', x, -r, r * 0.62); s.oval(gold, x, -r, r * 0.22, undefined, { fine: true }); }
    s.curve(gold, 2, 'M-52 -9H-8');
  },
  rocket(s, c = '#e5484d') {
    s.glow(0, 6, 46, '#ffb648', 0.8);
    s.path('#ff8a2a', 'M-12 -14C-14 6 -5 18 0 34C5 18 14 6 12 -14Z', { raw: !s.pic.m.line, flat: true });
    s.path('#ffe27a', 'M-7 -14C-8 2 -2 8 0 18C2 8 8 2 7 -14Z', { raw: !s.pic.m.line, flat: true });
    s.path(c, 'M-15 -44C-30 -36 -34 -20 -32 -4L-14 -16Z'); s.path(c, 'M15 -44C30 -36 34 -20 32 -4L14 -16Z');
    const body = 'M0 -104C16 -88 21 -64 18 -38C17 -26 14 -18 12 -13H-12C-14 -18 -17 -26 -18 -38C-21 -64 -16 -88 0 -104Z';
    s.path('#f4f5fa', body);
    s.within(body, () => { s.path(c, 'M-30 -110H30V-80Q0 -88 -30 -80Z', { bare: true }); s.path(c, 'M-30 -24Q0 -19 30 -24V0H-30Z', { bare: true }); });
    s.oval('#3f4a7c', 0, -60, 9.6); s.oval('#8fd3f5', 0, -60, 6.8);
    s.pic.m.line || s.path('#ffffff', oval(-2.4, -62.6, 2.4, 1.6), { raw: true, op: 0.8 });
    s.path(C.shade(c, 0.12), 'M-3.4 -38H3.4L5 -4H-5Z');
  },
  balloon(s, c = '#e5484d') {
    const stripe = '#fff1d2', d = 'M0 -104C32 -104 42 -78 36 -58C30 -42 14 -34 9 -25H-9C-14 -34 -30 -42 -36 -58C-42 -78 -32 -104 0 -104Z';
    s.path(c, d);
    s.within(d, () => {
      s.path(stripe, 'M-22 -106C-38 -84 -30 -50 -7 -22H-3C-22 -52 -22 -84 -10 -106Z', { bare: true }); s.path(stripe, 'M22 -106C38 -84 30 -50 7 -22H3C22 -52 22 -84 10 -106Z', { bare: true });
      s.path(C.mix(c, '#f7a928', 0.65), 'M-5 -106C-13 -80 -11 -50 -2 -22H2C11 -50 13 -80 5 -106Z', { bare: true });
      if (!s.pic.m.line) s.pic.write(`<path d="${d}" fill="${s.pic.radial([[0, '#ffffff', 0.34], [0.5, '#ffffff', 0], [1, s.pic.light.dark, 0.34]], { cx: s.side < 0 ? 0.32 : 0.68, cy: 0.28, r: 0.8 })}"/>`);
    });
    s.curve('#8b6a4a', 0.9, 'M-8 -25L-6 -10M8 -25L6 -10M0 -25V-10');
    s.box('#b07a45', -7.4, -11, 14.8, 11, 2);
    s.curve('#8b5a34', 0.8, 'M-7 -7H7M-7 -3.6H7');
  },
  tent(s, c = '#f0803c') {
    s.ground(0, 0, 70, 8);
    if (s.pic.light.lamps) s.glow(-6, -20, 80, '#ffb648', 0.7);
    s.path(C.shade(c, 0.2), 'M0 -66L66 -8L22 0Z'); s.path(c, 'M0 -66L22 0H-52Z');
    s.path(s.pic.light.lamps ? '#ffd98a' : '#6b3a22', 'M-6 -44L8 0H-28Z', { raw: s.pic.light.lamps && !s.pic.m.line });
    s.curve(C.shade(c, 0.4), 1, 'M0 -66L-64 2M0 -66L76 -2');
  },
  campfire(s) {
    s.glow(0, -30, 120, '#ff9b3d', 0.7);
    for (const [a, x] of [[-14, -20], [14, 20]]) s.turn(a, 0, -4, () => { s.box('#7a4a30', -34, -10, 68, 10, 5); s.oval('#d9a873', x > 0 ? 32 : -32, -5, 3.4, 5); });
    const raw = { raw: !s.pic.m.line, flat: true };
    s.path('#ff7a2a', 'M0 -92C14 -68 30 -52 25 -28C22 -10 10 -6 0 -6C-12 -6 -24 -12 -25 -30C-25 -46 -14 -52 -12 -66C-4 -62 -2 -74 0 -92Z', raw);
    s.path('#ffb52e', 'M2 -66C10 -50 18 -42 15 -26C13 -12 6 -8 0 -8C-8 -8 -15 -14 -15 -26C-15 -36 -7 -42 -5 -50C1 -46 1 -56 2 -66Z', raw);
    s.path('#fff0a8', 'M1 -42C6 -32 9 -28 8 -20C7 -12 3 -10 0 -10C-4 -10 -8 -14 -8 -21C-7 -28 -1 -32 1 -42Z', raw);
    for (const [x, y] of [[-18, -84], [20, -96], [8, -112], [-8, -106]]) s.oval('#ffc65a', x, y, 1.6, 1.6, raw);
  },
  planet(s, c = '#e8a15f') {
    const ring = (front) => s.turn(-16, 0, -50, () => { const id = front ? 'M-84 -50A84 20 0 0 0 84 -50L66 -50A66 12 0 0 1 -66 -50Z' : 'M-84 -50A84 20 0 0 1 84 -50L66 -50A66 12 0 0 0 -66 -50Z'; s.path('#f3dcae', id, { flat: true, op: front ? 1 : 0.75 }); });
    ring(false);
    const d = oval(0, -50, 44);
    s.path(c, d);
    s.within(d, () => { s.turn(-16, 0, -50, () => [[-82, 7, 0.16], [-66, 10, -0.2], [-46, 7, 0.22], [-30, 9, -0.18]].forEach(([y, h, k]) => s.path(k > 0 ? C.lit(c, k * 2) : C.shade(c, -k), `M-50 ${y}Q-20 ${y - 3} 0 ${y + 1}T50 ${y}V${y + h}Q20 ${y + h + 3} 0 ${y + h}T-50 ${y + h}Z`, { bare: true, flat: true, op: 0.7 }))); if (!s.pic.m.line) s.pic.write(`<path d="${d}" fill="${s.pic.radial([[0.5, '#05040f', 0], [1, '#05040f', 0.7]], { cx: 0.32, cy: 0.3, r: 0.85 })}"/>`); });
    ring(true);
  },
  earth(s) {
    s.glow(0, -50, 90, '#6fc3ff', 0.5);
    const d = oval(0, -50, 48);
    s.path('#2f7fd0', d);
    s.within(d, () => { [[-40, -84, -18, -92, -4, -82, -16, -66, -14, -54, -28, -50, -40, -62], [-20, -44, -6, -40, -4, -26, -12, -10, -20, -22], [10, -86, 34, -84, 48, -66, 40, -48, 26, -52, 18, -36, 8, -48, 14, -66]].forEach((n) => s.blob('#5fae5b', n, { bare: s.pic.m.line ? false : true })); if (!s.pic.m.line) { for (const [x, y, w] of [[-18, -72, 26], [20, -58, 22], [-6, -34, 30], [26, -26, 18]]) s.pic.write(`<path d="M${x - w} ${y}Q${x} ${y - 9} ${x + w} ${y - 1}Q${x} ${y + 3} ${x - w} ${y}Z" fill="#ffffff" opacity=".7"/>`); s.pic.write(`<path d="${d}" fill="${s.pic.radial([[0.45, '#04061a', 0], [1, '#04061a', 0.75]], { cx: 0.32, cy: 0.3, r: 0.86 })}"/>`); } });
  },
  heart(s, c = '#ec4561') {
    s.path(c, 'M0 0C-30 -22 -54 -44 -52 -70C-50 -94 -20 -104 0 -78C20 -104 50 -94 52 -70C54 -44 30 -22 0 0Z');
    s.pic.m.line || s.path('#ffffff', smooth([-38, -78, -30, -88, -20, -88, -26, -80, -34, -68], true), { raw: true, op: 0.55, bare: true });
  },
  star(s, c = '#ffc93c') { star(s, 0, -50, 54, c); s.pic.m.line || s.path('#ffffff', smooth([-10, -76, -4, -84, 0, -78, -6, -66], true), { raw: true, op: 0.6, bare: true }); },
  crown(s, c = '#f5b82e') {
    s.path(c, 'M-52 -12L-60 -72L-30 -44L0 -92L30 -44L60 -72L52 -12Q0 -2 -52 -12Z');
    s.path(C.shade(c, 0.14, '#a5501b'), 'M-52 -12Q0 -2 52 -12L50 2Q0 12 -50 2Z');
    [[-60, -74], [0, -95], [60, -74]].forEach(([x, y]) => s.oval('#ec4561', x, y, 6)); [[-28, -22, '#3f9be0'], [0, -20, '#ec4561'], [28, -22, '#3f9be0']].forEach(([x, y, q]) => s.oval(q, x, y, 5.4, 6.6));
  },
  cup(s, c = '#e8718d') {
    s.ground(0, 0, 50, 8);
    s.oval('#f4efe6', 0, -3, 50, 7.4);
    s.curve(c, 6, 'M30 -48C52 -52 52 -20 26 -20');
    s.path(c, 'M-34 -58C-34 -28 -24 -5 0 -5C24 -5 34 -28 34 -58Z');
    s.oval(C.lit(c, 0.35), 0, -58, 34, 8.6); s.oval('#5b3826', 0, -57, 29, 6.4, { flat: true });
    s.pic.m.line || [[-10, 0], [2, -4], [14, 0]].forEach(([x, y]) => s.curve('#ffffff', 3, `M${x} ${-70 + y}q-7 -9 0 -18t0 -18`, { op: 0.5 }));
    s.path('#ffffff', 'M-26 -44C-26 -28 -20 -16 -12 -12C-18 -22 -20 -32 -20 -44Z', { raw: true, bare: true, op: 0.3 });
  },
  vase(s, c = '#5b8fc9') {
    s.ground(0, 0, 30, 6);
    const put = (deg, x, y, size, fn) => s.pic.group(`transform="translate(${x} ${y}) rotate(${deg}) scale(${size})"`, fn);
    for (const [deg, x, k, name, colour] of [[-34, -5, 0.56, 'rose', '#f2a03d'], [33, 5, 0.56, 'rose', '#b86fd0'], [-17, -4, 0.66, 'tulip', '#f27f9b'], [18, 4, 0.66, 'daisy'], [-49, -6, 0.44, 'daisy'], [50, 6, 0.44, 'tulip', '#fbbf24'], [1, 0, 0.72, 'rose', '#e5484d']]) put(deg, x, -40, k, () => (FLOWERS[name] || FLOWERS.flower)(s, ...(colour ? [colour] : [])));
    s.path(c, 'M-13 -48C-13 -40 -24 -34 -24 -19C-24 -6 -16 0 -10 0H10C16 0 24 -6 24 -19C24 -34 13 -40 13 -48Z');
    s.path(C.lit(c, 0.5), 'M-23.6 -23Q0 -14 23.6 -23V-16Q0 -7 -23.6 -16Z', { flat: true, fine: true });
    s.oval(C.lit(c, 0.25), 0, -48, 14, 3.4); s.oval(C.shade(c, 0.45), 0, -47.6, 11.4, 2.2, { flat: true, bare: true });
    s.path('#ffffff', 'M-18 -26C-19 -20 -18 -12 -14 -8C-16 -14 -16 -20 -14 -28Z', { raw: true, bare: true, op: 0.4 });
  },
  bowl(s, c = '#f1ede4') {
    s.ground(0, 0, 44, 7);
    s.blob('#8f5fb8', [-44, -48, -34, -60, -24, -50, -30, -36, -42, -36]);
    for (const [x, y] of [[36, -46], [44, -52], [30, -54], [38, -60], [46, -42], [30, -42], [24, -48]]) s.oval('#7b4fa8', x, y, 6.6);
    s.path('#f7cf3f', 'M-30 -52C-26 -78 6 -92 34 -78L37 -83L40 -76C38 -70 34 -70 30 -70C8 -74 -12 -62 -18 -44Z');
    s.path(C.shade('#f7cf3f', 0.14, '#c98a1f'), 'M-20 -44C-12 -64 10 -72 33 -68C14 -64 0 -54 -6 -42Z');
    s.oval('#f2913a', -20, -46, 16); s.oval('#e5484d', 11, -48, 17, 16);
    s.curve('#7a5038', 2, 'M11 -61Q11 -67 15 -70'); s.path('#6db35a', 'M12 -64C16 -72 24 -72 28 -70C25 -63 18 -61 12 -64Z');
    for (const [x, y] of [[5, -54], [-26, -52]]) s.oval('#ffffff', x, y, 3.4, 2.4, { raw: true, bare: true, op: 0.55 });
    s.path(c, 'M-52 -40C-50 -16 -30 -3 -16 -3H16C30 -3 50 -16 52 -40Q0 -30 -52 -40Z'); s.box(C.shade(c, 0.12), -16, -4, 32, 4, 1.4);
    s.path('#5b8fc9', 'M-50.4 -31Q0 -20 50.4 -31L49 -26Q0 -15 -49 -26Z', { flat: true, fine: true });
  },
  cake(s, c = '#f6b0c3') {
    s.ground(0, 0, 60, 8);
    s.oval('#eef1f6', 0, -3, 58, 8);
    s.path('#f3d6a4', 'M-44 -38V-10Q0 2 44 -10V-38Z', { up: true }); s.path('#e9718c', 'M-44 -26Q0 -14 44 -26V-20Q0 -8 -44 -20Z', { flat: true, fine: true });
    s.path(c, 'M-46 -44C-46 -30 -40 -26 -36 -32C-32 -22 -24 -20 -21 -28C-16 -16 -6 -16 -3 -25C2 -14 12 -16 15 -26C20 -18 28 -21 30 -30C36 -24 46 -30 46 -44Z'); s.oval(C.lit(c, 0.35), 0, -44, 46, 9.6);
    for (const [x, q] of [[-22, '#5aa9ee'], [0, '#fbd445'], [22, '#7ecb8a']]) { s.box(q, x - 2.2, -68, 4.4, 23, 1.4); s.glow(x, -76, 16, '#ffd98a', 0.7); s.path('#ffb52e', `M${x} -84Q${x + 5} -74 ${x} -70Q${x - 5} -74 ${x} -84Z`, { raw: !s.pic.m.line, flat: true }); }
    for (const x of [-34, -11, 11, 34]) { s.oval('#e5484d', x, -47, 4.6, 4.8); }
  },
  pumpkin(s, c = '#ee8a2c') {
    s.ground(0, 0, 46, 8);
    s.path('#5d7a3a', 'M-4 -72C-6 -84 0 -92 9 -94L12 -88C6 -86 5 -80 6 -72Z');
    for (const [x, w] of [[-28, 22], [28, 22], [-15, 22], [15, 22], [0, 20]]) s.oval(x ? c : C.lit(c, 0.12), x, -37, w, 37);
    if (s.pic.light.lamps) { const r = { raw: true, flat: true }; s.glow(0, -34, 60, '#ffce4a', 0.6); s.path('#ffe27a', 'M-26 -42L-14 -54L-8 -40Z', r); s.path('#ffe27a', 'M26 -42L14 -54L8 -40Z', r); s.path('#ffe27a', 'M-30 -28Q0 -16 30 -28L22 -15L14 -21L7 -11L0 -18L-7 -11L-14 -21L-22 -15Z', r); }
  },
  snowman(s) {
    s.ground(0, 0, 36, 6);
    s.oval('#ffffff', 0, -24, 28, 25); s.oval('#ffffff', 0, -56, 20, 18); s.oval('#ffffff', 0, -80, 14.5, 14);
    s.curve('#7a5038', 2, 'M-17 -58L-38 -72M-31 -67L-34 -77M17 -58L38 -70M31 -66L37 -60');
    s.path('#e5484d', 'M-15 -70Q0 -62 15 -70L14 -64Q0 -57 -14 -64Z'); s.path('#e5484d', 'M8 -65L16 -48L9 -46L3 -62Z');
    s.box('#33323f', -17, -93, 34, 3.6, 1.6); s.box('#33323f', -10.5, -108, 21, 16, 1.5); s.box('#e5484d', -10.5, -97, 21, 4, 0);
    for (const x of [-5, 5]) s.oval('#2a2233', x, -83, 1.7, 2, { raw: true });
    s.path('#f58634', 'M0 -80L15 -76.6L0 -76Z'); [[-6, -73.6], [-3, -72], [0, -71.4], [3, -72]].forEach(([x, y]) => s.oval('#2a2233', x, y, 0.8, 0.8, { raw: true })); for (const y of [-60, -52, -30]) s.oval('#2a2233', 0, y, 1.7, 1.7, { raw: true });
  },
  gift(s, c = '#e5484d') {
    s.ground(0, 0, 44, 7);
    const r = '#fbd445';
    s.box(c, -34, -56, 68, 56, 3, { up: true }); s.box(C.lit(c, 0.12), -38, -68, 76, 16, 3); s.box(r, -6, -68, 12, 68, 0, { fine: true });
    s.path(r, 'M0 -68C-14 -96 -40 -90 -32 -74C-26 -66 -10 -66 0 -68Z'); s.path(r, 'M0 -68C14 -96 40 -90 32 -74C26 -66 10 -66 0 -68Z'); s.oval(C.shade(r, 0.15), 0, -70, 5.4);
  },
  apple(s, c = '#e5484d') {
    s.ground(0, 0, 32, 6);
    s.curve('#7a5038', 3.4, 'M1 -72Q1 -86 9 -93'); s.path('#6db35a', 'M4 -80C10 -96 26 -96 34 -92C30 -78 16 -72 4 -80Z');
    s.path(c, 'M0 -72C-16 -84 -42 -76 -40 -44C-38 -16 -22 0 -10 0C-4 0 -3 -3 0 -3C3 -3 4 0 10 0C22 0 38 -16 40 -44C42 -76 16 -84 0 -72Z');
    s.path('#ffffff', smooth([-28, -56, -22, -66, -14, -66, -20, -56, -26, -44], true), { raw: true, bare: true, op: 0.45 });
  },
  robot(s, c = '#8fb4d9') {
    s.ground(0, 0, 32, 6);
    const metal = '#5b6b86', on = '#6ff2e2';
    for (const x of [-12, 12]) { s.box(metal, x - 4, -20, 8, 16, 2); s.path(C.shade(c, 0.2), `M${x - 9} 0Q${x - 9} -8 ${x} -8Q${x + 9} -8 ${x + 9} 0Z`); }
    s.both(() => { s.curve(metal, 5, 'M-24 -48Q-38 -44 -36 -30'); s.path(c, 'M-41 -30C-43 -22 -40 -17 -36 -19C-31 -17 -30 -24 -31 -30Z'); });
    s.box(c, -24, -56, 48, 38, 9); s.box(C.shade(c, 0.45), -14, -48, 28, 20, 4, { fine: true });
    s.oval('#ff6b81', -7, -38, 3.2, 3.2, { raw: true }); s.oval('#fbd445', 1, -38, 3.2, 3.2, { raw: true }); s.oval(on, 9, -38, 3.2, 3.2, { raw: true });
    s.box(metal, -5, -62, 10, 8, 1); s.box(c, -28, -96, 56, 36, 12); s.box('#26304a', -22, -90, 44, 24, 8, { raw: true });
    for (const x of [-10, 10]) { s.glow(x, -79, 10, on, 0.7); s.oval(on, x, -79, 4.4, 5, { raw: true }); } s.curve(on, 1.8, 'M-5 -71Q0 -67.6 5 -71', { raw: true });
    s.curve(metal, 2.4, 'M0 -96V-106'); s.glow(0, -108, 12, '#ff6b81', 0.6); s.oval('#ff6b81', 0, -108, 3.6);
    s.both(() => s.box(metal, -33, -84, 5, 12, 2));
  },
  umbrella(s, c = '#e5484d') {
    s.curve('#6b4a3a', 2.8, 'M0 -92V-12C0 0 14 0 14 -10');
    const d = 'M-54 -44C-52 -80 -24 -96 0 -96C24 -96 52 -80 54 -44C46 -52 38 -52 32 -44C26 -52 18 -52 11 -44C6 -51 -6 -51 -11 -44C-18 -52 -26 -52 -32 -44C-38 -52 -46 -52 -54 -44Z';
    s.path(c, d); s.within(d, () => { s.path(C.lit(c, 0.55), 'M-11 -40C-14 -70 -6 -92 0 -98C6 -92 14 -70 11 -40Z', { bare: true }); }); s.curve(C.shade(c, 0.3), 1, 'M0 -96C-20 -84 -30 -64 -32 -44M0 -96C20 -84 30 -64 32 -44', { op: 0.7 });
  },
  bridge(s, c = '#c8553d') {
    s.curve(c, 3.4, 'M-120 -26Q-94 -34 -62 -92Q0 6 62 -92Q94 -34 120 -26'); for (let x = -114; x <= 114; x += 9) { const a = Math.abs(x); s.curve(c, 0.9, `M${x} -20V${f(a > 62 ? -26 - ((120 - a) / 58) ** 2.1 * 66 : -43 - (a / 62) ** 2 * 49)}`); }
    s.box(C.shade(c, 0.1), -124, -23, 248, 6, 0); for (const x of [-62, 62]) { s.box(c, x - 5, -98, 10, 104, 1); s.box(C.shade(c, 0.2), x - 8, 0, 16, 10, 2); }
  },
  bench(s, c = '#a5673f') {
    s.ground(0, 0, 56, 6);
    for (const x of [-40, 40]) s.curve('#4a4553', 3.4, `M${x} 0V-28L${x} -58`); for (const y of [-58, -48, -38]) s.box(c, -50, y, 100, 7, 2); s.box(C.lit(c, 0.15), -52, -27, 104, 6, 2); s.box(c, -52, -20, 104, 5, 2);
  },
  lantern(s, c = '#4a4553') {
    s.ground(0, 0, 14, 3);
    s.glow(0, -88, 70, '#ffd27a', s.pic.light.lamps ? 0.95 : 0.25); s.box(c, -1.8, -76, 3.6, 76, 0); s.path(c, 'M-7 0Q-6 -8 0 -9Q6 -8 7 0Z'); s.path('#ffe9a0', 'M-6 -94L-4.4 -78H4.4L6 -94Z', { raw: !s.pic.m.line }); s.path(c, 'M-8 -94Q0 -106 8 -94Z');
  },
  rock(s, c = '#9a958f') { s.ground(0, 0, 58, 8); s.poly(c, [-50, 0, -44, -26, -24, -44, 4, -48, 30, -36, 46, -16, 52, 0]); s.poly(C.lit(c, 0.25), [-44, -26, -24, -44, 4, -48, -6, -28, -28, -18], { bare: true, op: 0.8 }); s.poly(C.shade(c, 0.25), [4, -48, 30, -36, 46, -16, 52, 0, 16, 0, 10, -22], { bare: true, op: 0.7 }); },
  fence(s, c = '#fbf6ec') { for (const y of [-42, -20]) s.box(C.shade(c, 0.1), -110, y, 220, 6, 1); for (let x = -104; x <= 104; x += 16) s.path(c, `M${x - 5} 0V-50L${x} -58L${x + 5} -50V0Z`); },
  ghost(s, c = '#f5f3ff') { s.glow(0, -50, 80, '#cfc2f0', 0.5); s.path(c, 'M-32 0C-38 -40 -36 -100 0 -100C36 -100 38 -40 32 0C26 -10 20 -10 14 0C8 -10 4 -10 0 0C-4 -10 -10 -10 -16 0C-20 -10 -26 -10 -32 0Z'); blush(s, 18, -56, 7); eyes(s, 11, -66, 5.4); s.oval('#2a2233', 0, -52, 3.6, 5, { raw: true }); },
  /** From the side. Everything on it is a tube, a wheel or a wire. */
  bicycle(s, c = '#e5484d') {
    const dark = '#33303a', tube = (d, w = 4.6, col = c) => s.curve(col, w, d);
    s.ground(0, 0, 88, 6);
    for (const x of [-52, 52]) {
      s.curve(dark, 5, oval(x, -34, 31.5, 31.5));
      s.curve('#c9ccd6', 1.8, oval(x, -34, 27.6, 27.6));
      for (let i = 0; i < 12; i++) { const a = i * 0.5236; s.curve('#a9adba', 0.7, `M${f(x + Math.cos(a) * 3)} ${f(-34 + Math.sin(a) * 3)}L${f(x + Math.cos(a + 0.16) * 27)} ${f(-34 + Math.sin(a + 0.16) * 27)}`); }
      s.oval('#8d92a0', x, -34, 3.4);
    }
    tube('M-52 -34L-8 -32M-52 -34L-20 -78', 3.4);
    tube('M-8 -32L-22 -84M-20 -76L34 -80M-8 -32L37 -72');
    tube('M33 -86L39 -66Q42 -52 52 -34', 4.4);
    s.curve(dark, 3.6, 'M33 -86L31 -96Q34 -102 44 -101Q54 -100 52 -92');
    s.path('#4b3a34', 'M-38 -92Q-24 -96 -8 -90Q-16 -85 -24 -84Q-36 -84 -38 -92Z');
    s.curve('#8d92a0', 1.4, 'M-52 -37.4L-8 -40M-52 -30.6L-8 -24');
    s.curve(dark, 2.4, 'M-14 -46L-2 -18'); s.oval('#8d92a0', -8, -32, 7.6); s.oval(c, -8, -32, 3);
    for (const [x, y] of [[-14, -47], [-2, -17]]) s.box(dark, x - 6, y - 1.6, 12, 3.4, 1.4);
  },
  /** Seen from above, one slice pulled out a little. */
  pizza(s, c = '#e2503c') {
    const slice = (a, b, R) => `M0 0L${f(Math.cos(a) * R)} ${f(Math.sin(a) * R)}A${R} ${R} 0 ${b - a > 3.1416 ? 1 : 0} 1 ${f(Math.cos(b) * R)} ${f(Math.sin(b) * R)}Z`;
    const part = (a, b, tops) => {
      s.path('#d9964a', slice(a, b, 49)); s.path(c, slice(a, b, 43), { fine: true, bare: true }); s.path('#fbd56a', slice(a, b, 41), { fine: true });
      s.within(slice(a, b, 41), () => {
        if (!s.pic.m.line) for (let i = 0; i < 26; i++) { const q = s.rnd(a, b), r = s.rnd(6, 40); s.oval(i % 3 ? '#fff0b8' : '#f0a63e', Math.cos(q) * r, Math.sin(q) * r, s.rnd(1.6, 4), s.rnd(1.2, 3), { flat: true, bare: true, op: 0.6 }); }
        for (const [q, r, kind] of tops) {
          const x = Math.cos(q) * r, y = Math.sin(q) * r;
          if (kind === 1) { s.oval('#c43b31', x, y, 7.6, 7.6); for (const [dx, dy] of [[-2.6, -2], [2.4, 1.4], [-1, 3.2]]) s.oval('#e8776a', x + dx, y + dy, 1.1, 1.1, { flat: true, bare: true }); }
          else if (kind === 2) s.turn(q * 57, x, y, () => { s.path('#3f8f46', `M${f(x - 7)} ${f(y)}Q${f(x)} ${f(y - 6)} ${f(x + 7)} ${f(y)}Q${f(x)} ${f(y + 6)} ${f(x - 7)} ${f(y)}Z`); s.curve('#2d6b36', 0.8, `M${f(x - 5)} ${f(y)}H${f(x + 5)}`); });
          else { s.oval('#37313d', x, y, 3.8); s.oval('#fbd56a', x, y, 1.6, 1.6, { flat: true, bare: true }); }
        }
      });
      s.curve('#f0b765', 2, `M${f(Math.cos(a + 0.04) * 46.4)} ${f(Math.sin(a + 0.04) * 46.4)}A46.4 46.4 0 ${b - a > 3.1416 ? 1 : 0} 1 ${f(Math.cos(b - 0.04) * 46.4)} ${f(Math.sin(b - 0.04) * 46.4)}`, { op: 0.7 });
    };
    s.ground(0, -2, 56, 10);
    s.pic.group('transform="translate(0 -50)"', () => {
      part(0.1, 5.6, [[0.55, 28, 1], [1.35, 19, 2], [1.75, 33, 1], [2.35, 16, 1], [2.75, 33, 3], [3.2, 28, 2], [3.75, 31, 1], [4.3, 17, 3], [4.65, 32, 2], [5.2, 26, 1], [1.05, 35, 3], [0.9, 11, 3], [2.25, 34, 2]]);
      s.pic.group('transform="translate(11 -4)"', () => part(5.62, 6.36, [[5.98, 30, 1], [6.02, 16, 2]]));
    });
  },
  /** A bough that reaches in from the trunk: something to sit on. Its upper edge is at 0. */
  branch(s, c = '#7a5236') {
    const leaf = s.pic.time === 'winter' ? '#dfeaf2' : '#5a9a45';
    const alone = s.pic.clear; // a bough on its own, without a tree at the edge of a picture
    if (!alone) s.path(c, 'M116 170C114 60 120 -60 116 -150H178V170Z');
    s.path(c, alone ? 'M112 -6C80 2 20 -2 -60 0C-92 1 -112 -6 -126 -12C-112 6 -80 12 -40 11C20 12 80 18 114 16Q119 5 112 -6Z' : 'M124 -22C80 2 20 -2 -60 0C-92 1 -112 -6 -126 -12C-112 6 -80 12 -40 11C20 12 80 18 126 26Z');
    if (alone) s.oval(C.lit(c, 0.35), 113, 5, 3.6, 11);
    s.path(c, 'M-60 2C-78 -6 -86 -20 -88 -34C-80 -24 -66 -12 -48 0Z');
    for (const d of alone ? ['M104 6C70 8 10 5 -40 6'] : ['M118 6C70 10 10 6 -40 6', 'M126 -120C122 -60 126 0 124 70', 'M140 -140C136 -70 142 10 138 80']) s.curve(C.shade(c, 0.25), 1.6, d, { op: 0.6 });
    leaves(s, leaf, [[-120, -14, 26], [-96, -34, 20], [-104, 8, 18], [-68, 14, 14]]);
    if (!alone) leaves(s, leaf, [[92, -132, 34], [124, -142, 40], [64, -138, 24], [160, -120, 34]]);
  },
  /** The top of a house, wide enough for two cats. Its ridge is at 0. */
  roof(s, c = '#b5553f') {
    s.box('#8a5a4a', 62, -44, 20, 60, 1); s.box('#6f463b', 58, -50, 28, 9, 2);
    const top = 'M-96 0H96L134 110H-134Z';
    s.path(c, top);
    s.within(top, () => { for (let r = 0; r < 8; r++) for (let i = 0; i < 22; i++) s.curve(C.shade(c, 0.3), 1.4, `M${-140 + i * 13 + (r % 2) * 6.5} ${8 + r * 14}q6.5 9 13 0`, { op: 0.7 }); });
    s.box(C.shade(c, 0.2), -100, -3, 200, 8, 4);
  },
  /** Crooked, with light in the windows and nobody at home. */
  hauntedhouse(s, c = '#6a5c86') {
    const roof = C.shade(c, 0.5), glow = '#ffd257', deep = C.shade(c, 0.25);
    s.ground(0, 0, 58, 7);
    s.poly(deep, [14, 0, 16, -44, 48, -46, 46, 0]); s.poly(roof, [8, -42, 30, -66, 56, -44]);
    s.poly(c, [-36, 0, -32, -58, 18, -60, 20, 0]); s.poly(roof, [-44, -55, -12, -84, 26, -58]);
    s.poly(c, [-20, -66, -22, -96, 0, -98, 2, -68]); s.path(roof, 'M-29 -93Q-14 -104 -13 -128Q-8 -106 9 -96Z');
    s.poly(roof, [34, -60, 35, -76, 42, -76, 42, -56]);
    const pane = (x, y, w, h) => { s.glow(x, y - h / 2, w * 1.9, glow, 0.6); const d = `M${x - w / 2} ${y}V${y - h * 0.62}Q${x} ${y - h * 1.2} ${x + w / 2} ${y - h * 0.62}V${y}Z`; s.path(glow, d, { raw: true }); s.curve(roof, 1.4, `M${x} ${y}V${y - h * 0.88}M${x - w / 2} ${y - h * 0.4}H${x + w / 2}`); };
    pane(-10, -76, 9, 15); pane(-21, -34, 11, 17); pane(7, -34, 11, 17); pane(32, -18, 10, 15);
    s.path('#2f2740', 'M-14 0V-17Q-7 -27 0 -17V0Z'); s.oval(glow, -2.4, -9, 1, 1, { flat: true });
    for (const d of ['M-34 -40L-24 -42', 'M8 -50L18 -51', 'M-33 -12L-26 -13', 'M22 -34L28 -35']) s.curve(deep, 1.4, d);
    for (const x of [-52, -45]) s.box('#4b4360', x, -20, 3, 20); s.box('#4b4360', -58, -15, 20, 2.6);
  },
  guitar(s, c = '#d98a3d') { s.turn(24, 0, -30, () => { s.box('#5b3826', -3.6, -98, 7.2, 60, 0); s.path('#4a2c1c', 'M-6 -112H6L4.6 -97H-4.6Z'); s.path(c, 'M0 -56C16 -60 24 -50 19 -40C15 -34 20 -30 25 -22C32 -6 18 6 0 6C-18 6 -32 -6 -25 -22C-20 -30 -15 -34 -19 -40C-24 -50 -16 -60 0 -56Z'); s.oval('#3b2318', 0, -30, 7.4); s.box('#5b3826', -9, -9, 18, 3.4, 1); s.curve('#f4efe6', 0.5, 'M-1.8 -97V-8M0 -97V-8M1.8 -97V-8'); }); },
  book(s, c = '#3f7fdc') { s.ground(0, 0, 60, 6); s.path(c, 'M-60 -10L-54 -62Q-24 -66 0 -54Q24 -66 54 -62L60 -10Q26 -16 0 -4Q-26 -16 -60 -10Z'); s.path('#fffaf0', 'M-53 -15L-49 -62Q-22 -70 0 -56V-9Q-24 -20 -53 -15Z'); s.path('#fdf3dc', 'M53 -15L49 -62Q22 -70 0 -56V-9Q24 -20 53 -15Z'); for (let i = 0; i < 5; i++) s.curve('#b9ac98', 1.1, `M${-43 + i * 0.4} ${-54 + i * 7.4}Q-22 ${-60 + i * 7.6} -7 ${-50 + i * 7.6}M${43 - i * 0.4} ${-54 + i * 7.4}Q22 ${-60 + i * 7.6} 7 ${-50 + i * 7.6}`); },
};

// ---------------------------------------------------------------- people ---
const HAIR = { black: '#2c2530', brown: '#5b3a29', blond: '#e8bd62', blonde: '#e8bd62', red: '#b5502a', ginger: '#cf6a2c', grey: '#aeb0ba', gray: '#aeb0ba', white: '#eeeef2', pink: '#ee86ae', blue: '#4c7fd0', auburn: '#7c3b28', purple: '#8655c7', green: '#4fa35b' };
const mouth = (s, x, y, w, c = '#a03a48') => s.curve(c, w * 0.3, `M${x - w} ${y}Q${x} ${y + w * 0.9} ${x + w} ${y}`, { raw: !s.pic.m.line });

/**
 * A person, whole. @param o skin, hair ('long' | 'short' | 'bun' | 'curly' | 'bald'), hairColour, top, bottom, dress, hat, wave, child, glasses
 */
function person(s, top = '#3f7fdc', o = {}) {
  const skin = o.skin || C.SKIN[1], hair = o.hairColour || HAIR.brown, style = o.hair || 'short', deep = C.shade(skin, 0.18, '#8a3b3b'), child = o.child;
  const hy = child ? -76 : -85, hr = child ? 12.5 : 10, shoes = '#3b3340', bottom = o.bottom || '#3f4a6b';
  s.ground(0, 0, 24, 4.4);
  if (style === 'long') s.path(hair, smooth([0, hy - hr * 1.2, hr * 1.1, hy - hr * 0.5, hr * 1.25, hy + hr * 0.9, hr * 1.15, hy + hr * 2.1, 0, hy + hr * 2.3, -hr * 1.15, hy + hr * 2.1, -hr * 1.25, hy + hr * 0.9, -hr * 1.1, hy - hr * 0.5], true));
  const sh = hy + hr + 4.4, waist = child ? -38 : -43;
  s.both(() => {
    if (o.dress) s.path(skin, `M-7.4 -24C-7.8 -14 -7 -8 -6.6 -3H-2.6C-2.4 -9 -2 -16 -2.2 -24Z`);
    else s.path(bottom, `M-9.4 ${waist}C-10 -26 -9.4 -12 -8.4 -2.6H-2.4C-1.8 -14 -1 -24 0.4 ${waist + 6}Z`);
    s.path(shoes, 'M-10.8 0.6C-11.4 -3.6 -8 -4.6 -4.6 -4.2C-2 -4 -1.6 -1 -2 0.8Q-6 1.6 -10.8 0.6Z');
  });
  const arm = (side, up) => s.pic.group(side > 0 ? 'class="r"' : 'transform="scale(-1 1)"', () => {
    const d = up ? `M8.6 ${sh + 2}Q18 ${sh + 6} 21 ${sh - 14}` : `M9 ${sh + 2.4}Q15.6 ${sh + 12} 13.4 ${waist + 1}`;
    s.curve(top, 6.2, d);
    s.oval(skin, up ? 21.4 : 13, up ? sh - 18 : waist + 4, 3.5, 3.9);
  });
  arm(-1, false);
  s.path(C.shade(skin, 0.12, '#8a3b3b'), `M-3 ${hy + hr - 2}H3V${sh + 2}Q0 ${sh + 5} -3 ${sh + 2}Z`);
  if (o.dress) s.path(top, `M-6 ${sh}Q0 ${sh + 4} 6 ${sh}C11 ${sh + 2} 10 ${waist - 6} 8 ${waist}C12 -34 17 -26 18 -21Q0 -14 -18 -21C-17 -26 -12 -34 -8 ${waist}C-10 ${waist - 6} -11 ${sh + 2} -6 ${sh}Z`);
  else s.path(top, `M-5.6 ${sh}Q0 ${sh + 4.4} 5.6 ${sh}C12.4 ${sh + 1.4} 11.6 ${sh + 12} 10.2 ${waist + 3}Q0 ${waist + 6.6} -10.2 ${waist + 3}C-11.6 ${sh + 12} -12.4 ${sh + 1.4} -5.6 ${sh}Z`);
  if (o.old && !o.wave) s.curve('#7a4f33', 2.6, `M13.4 0V${waist + 2}C13.4 ${waist - 5} 21 ${waist - 5} 21 ${waist + 1}`);
  arm(1, o.wave);
  head(s, 0, hy, hr, { skin, hair, style, deep, hat: o.hat, glasses: o.glasses, old: o.old, beard: o.beard });
}

function head(s, x, y, r, { skin, hair, style, deep, hat, glasses, old, beard }) {
  const at = (n) => n.map((v, i) => (i % 2 ? y + v * r : x + v * r));
  if (style === 'bun') s.oval(hair, x, y - r * 1.35, r * 0.52);
  if (style === 'curly') s.blob(hair, Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * 6.283, q = i % 2 ? 1.42 : 1.2; return [x + Math.cos(a) * r * q, y - r * 0.18 + Math.sin(a) * r * q * 0.98]; }).flat());
  for (const k of [-1, 1]) s.oval(skin, x + k * r * 0.98, y + r * 0.12, r * 0.2, r * 0.26, { fine: true });
  s.blob(skin, at([0, -1.04, 0.72, -0.76, 0.98, -0.05, 0.78, 0.62, 0.3, 1, 0, 1.06, -0.3, 1, -0.78, 0.62, -0.98, -0.05, -0.72, -0.76]));
  if (!s.pic.m.line && C.luma(skin) > 0.6) for (const k of [-1, 1]) s.pic.write(`<ellipse cx="${f(x + k * r * 0.56)}" cy="${f(y + r * 0.44)}" rx="${f(r * 0.27)}" ry="${f(r * 0.18)}" fill="${s.pic.radial([[0, '#ff6f7d', 0.5], [1, '#ff6f7d', 0]])}"/>`);
  if (style !== 'bald' && style !== 'curly') s.blob(hair, at(style === 'short' ? [-1.04, 0.04, -1.12, -0.62, -0.66, -1.2, 0.1, -1.32, 0.86, -1.04, 1.1, -0.4, 1.02, 0.06, 0.86, -0.4, 0.44, -0.62, -0.16, -0.5, -0.6, -0.62, -0.86, -0.36] : [-1.02, 0.5, -1.14, -0.3, -0.76, -1.08, 0, -1.3, 0.76, -1.08, 1.14, -0.3, 1.02, 0.5, 0.88, -0.1, 0.4, -0.58, 0.02, -0.82, -0.3, -0.52, -0.84, -0.12]));
  if (style === 'curly') s.blob(hair, at([-1.1, -0.1, -1.1, -0.8, -0.5, -1.2, 0.2, -1.25, 0.9, -0.95, 1.14, -0.2, 0.86, -0.44, 0.55, -0.42, 0.28, -0.62, -0.05, -0.46, -0.35, -0.62, -0.66, -0.4, -0.88, -0.42]));
  for (const k of [-1, 1]) {
    s.oval('#2a2233', x + k * r * 0.38, y + r * 0.1, r * 0.125, r * 0.17, { raw: true });
    s.oval('#ffffff', x + k * r * 0.38 - r * 0.04, y + r * 0.03, r * 0.045, undefined, { raw: true, bare: true });
    s.curve(C.shade(hair, 0.2), r * 0.08, `M${f(x + k * r * 0.22)} ${f(y - r * 0.2)}Q${f(x + k * r * 0.4)} ${f(y - r * 0.32)} ${f(x + k * r * 0.58)} ${f(y - r * 0.18)}`);
  }
  s.curve(deep, r * 0.075, `M${f(x - r * 0.02)} ${f(y + r * 0.26)}Q${f(x + r * 0.12)} ${f(y + r * 0.42)} ${f(x - r * 0.04)} ${f(y + r * 0.42)}`);
  if (beard) s.blob(hair, at([-0.98, 0.16, -0.7, 0.5, -0.3, 0.42, 0, 0.5, 0.3, 0.42, 0.7, 0.5, 0.98, 0.16, 0.92, 0.9, 0.5, 1.5, 0, 1.75, -0.5, 1.5, -0.92, 0.9]));
  if (old && !s.pic.m.line) for (const k of [-1, 1]) s.curve(deep, r * 0.05, `M${f(x + k * r * 0.62)} ${f(y + r * 0.02)}L${f(x + k * r * 0.76)} ${f(y - r * 0.06)}M${f(x + k * r * 0.62)} ${f(y + r * 0.16)}L${f(x + k * r * 0.77)} ${f(y + r * 0.18)}`, { op: 0.7 });
  mouth(s, x, y + r * 0.62, r * 0.27);
  if (glasses) for (const k of [-1, 1]) s.pic.write(`<circle cx="${f(x + k * r * 0.4)}" cy="${f(y + r * 0.1)}" r="${f(r * 0.31)}" fill="#ffffff" fill-opacity=".18" stroke="#3b3340" stroke-width="${f(r * 0.075)}"/>`);
  if (hat) {
    s.path(hat, `M${f(x - r * 0.95)} ${f(y - r * 0.6)}C${f(x - r)} ${f(y - r * 1.7)} ${f(x + r)} ${f(y - r * 1.7)} ${f(x + r * 0.95)} ${f(y - r * 0.6)}Z`);
    s.path(C.shade(hat, 0.15), `M${f(x - r * 1.5)} ${f(y - r * 0.52)}Q${f(x)} ${f(y - r * 0.98)} ${f(x + r * 1.5)} ${f(y - r * 0.52)}Q${f(x)} ${f(y - r * 0.44)} ${f(x - r * 1.5)} ${f(y - r * 0.52)}Z`);
  }
}

/** Head and shoulders, close up. */
function portrait(s, top = '#3f7fdc', o = {}) {
  const skin = o.skin || C.SKIN[1], hair = o.hairColour || HAIR.brown, style = o.hair || 'long', deep = C.shade(skin, 0.24, '#8a3b3b'), lip = C.mix(skin, '#c8304c', o.man ? 0.24 : 0.55);
  const eye = o.eyes || '#5b8fb0';
  if (style === 'long') s.blob(hair, [0, -101, 20, -97, 31, -80, 33, -56, 36, -34, 32, -12, 18, -6, -18, -6, -32, -12, -36, -34, -33, -56, -31, -80, -20, -97]);
  if (style === 'curly') s.blob(hair, Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * 6.283, q = i % 2 ? 37 : 32; return [Math.cos(a) * q, -66 + Math.sin(a) * q]; }).flat());
  if (style === 'bun') s.oval(hair, 0, -104, 12, 11);
  const body = 'M-46 6C-46 -12 -34 -20 -14 -24H14C34 -20 46 -12 46 6Z';
  s.path(top, body);
  s.path(C.shade(skin, 0.14, '#8a3b3b'), 'M-9.6 -42V-25C-9.6 -16 9.6 -16 9.6 -25V-42Z');
  under(s, 0, -36, 13, 9, 0.45);
  s.curve(C.shade(top, 0.25), 1.6, 'M-14 -24Q0 -8 14 -24');
  for (const k of [-1, 1]) s.path(skin, `M${22.5 * k} -66C${29 * k} -70 ${29.5 * k} -56 ${23 * k} -53Z`);
  s.blob(skin, [0, -95, 16, -91, 23, -76, 22.6, -60, 17, -44, 7, -35, 0, -33.4, -7, -35, -17, -44, -22.6, -60, -23, -76, -16, -91]);
  const face = smooth([0, -95, 16, -91, 23, -76, 22.6, -60, 17, -44, 7, -35, 0, -33.4, -7, -35, -17, -44, -22.6, -60, -23, -76, -16, -91], true);
  if (!s.pic.m.line) s.within(face, () => { s.pic.write(`<path d="M${s.side < 0 ? 6 : -6} -96C${s.side < 0 ? 12 : -12} -70 ${s.side < 0 ? 12 : -12} -50 ${s.side < 0 ? 4 : -4} -30H${s.side < 0 ? 30 : -30}V-96Z" fill="${deep}" opacity=".2" filter="url(#${s.pic.blur(3)})"/>`); under(s, 0, -92, 26, 14, 0.36); });
  if (C.luma(skin) > 0.62) blush(s, 13, -53, 6);
  for (const k of [-1, 1]) {
    const x = 9.6 * k, lens = `M${x - 5.8} -64.6Q${x} -71.6 ${x + 5.8} -64.6Q${x} -60 ${x - 5.8} -64.6Z`;
    s.path('#ffffff', lens, { raw: true, bare: s.pic.m.line ? false : true, fine: true });
    s.within(lens, () => { s.oval(eye, x, -65.4, 3.4, 3.6, { flat: true, bare: true }); s.oval('#231c2b', x, -65.4, 1.75, 1.85, { raw: true }); s.oval('#ffffff', x - 1.1, -66.9, 0.95, 0.95, { raw: true, bare: true }); });
    s.curve('#3a2a30', 1.25, `M${x - 6.2} -64.4Q${x} -72 ${x + 6.2} -64.6`, { raw: !s.pic.m.line });
    s.curve(C.shade(hair, 0.25), 1.9, `M${x - 6.4 * k} -74.4Q${x + 1 * k} -78.4 ${x + 7 * k} -74`);
  }
  if (o.old) {
    for (const d of ['M-11 -84.6Q0 -87 11 -84.6', 'M-9 -81Q0 -83 9 -81']) s.curve(deep, 0.8, d, { op: 0.55 });
    for (const k of [-1, 1]) s.curve(deep, 0.75, `M${16.6 * k} -65.6L${20.4 * k} -67.6M${16.8 * k} -63.6L${20.8 * k} -63.4M${15 * k} -59.2Q${10 * k} -56.8 ${5.4 * k} -58.6M${7.4 * k} -54Q${12 * k} -50 ${12 * k} -44`, { op: 0.6 });
  }
  if (o.beard) {
    const beard = smooth([-23.4, -62, -17, -51, -8, -49.4, 0, -50.8, 8, -49.4, 17, -51, 23.4, -62, 23, -42, 14, -25, 0, -17, -14, -25, -23, -42], true);
    s.path(hair, beard);
    s.within(beard, () => { for (const x of [-18, -12, -6, 0, 6, 12, 18]) s.curve(x % 4 ? C.shade(hair, 0.16) : C.lit(hair, 0.3), 1, `M${x} -52Q${f(x * 1.12)} -38 ${f(x * 0.5)} -20`, { op: 0.55 }); });
  }
  s.curve(deep, 1.1, 'M2.6 -58.6Q5 -52.6 0.4 -51.4Q-2.4 -51 -3.4 -52.4', { op: 0.9 });
  s.path(lip, 'M-8 -46.4Q-3 -47 0 -45.8Q3 -47 8 -46.4Q3.6 -43 0 -43Q-3.6 -43 -8 -46.4Z', { flat: true, fine: true });
  s.path(C.lit(lip, 0.18), 'M-7.4 -45.8Q-3.4 -43.4 0 -43.4Q3.4 -43.4 7.4 -45.8Q4.6 -39.4 0 -39.4Q-4.6 -39.4 -7.4 -45.8Z', { flat: true, fine: true });
  s.curve(deep, 0.8, 'M-9 -47.4Q-9.4 -46.4 -8 -45.8M9 -47.4Q9.4 -46.4 8 -45.8', { op: 0.7 });
  if (style !== 'bald') {
    const fringe = style === 'short' ? 'M-25 -62C-30 -84 -22 -104 2 -104C24 -104 31 -86 25 -62C24 -72 20 -80 12 -84C0 -80 -12 -80 -18 -82C-22 -76 -24 -70 -25 -62Z' : 'M-25 -54C-31 -80 -22 -101 0 -101C22 -101 31 -80 25 -54C24 -70 16 -82 3 -90C-6 -82 -22 -74 -25 -54Z';
    s.path(hair, fringe);
    s.within(fringe, () => { for (const [a, b] of [[-20, 1], [-12, 1], [4, -1], [13, -1], [21, -1]]) s.curve(C.lit(hair, 0.28), 1, `M${a * 0.3} -100Q${a} -90 ${a * 1.2} -62`, { op: 0.5 }); });
  }
  if (o.glasses) for (const k of [-1, 1]) s.pic.write(`<rect x="${f(9.6 * k - 8)}" y="-72.4" width="16" height="14.4" rx="6.6" fill="#ffffff" fill-opacity=".14" stroke="#3b3340" stroke-width="1.5"/>`);
  if (o.hat) { s.path(o.hat, 'M-25 -82C-26 -116 26 -116 25 -82Z'); s.path(C.shade(o.hat, 0.16), 'M-42 -80Q0 -96 42 -80Q0 -72 -42 -80Z'); }
}

const { RIDE, BUILT, FOOD, HOME, costumes } = require('./objects');
const ALL = { ...RIDE, ...BUILT, ...FOOD, ...HOME, ...costumes(person), ...TREES, ...FLOWERS, ...THINGS, person, portrait };

module.exports = { THINGS: ALL, HAIR, star, leaves, TREES, FLOWERS };
