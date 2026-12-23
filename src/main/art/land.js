'use strict';
// Sky, light and land: the parts of a scene that everything else stands in.
// All sizes are in units of a thousandth of the picture's height.
const C = require('./colour');
const { smooth, straight, oval, f } = require('./pic');

/** A ridge from the left edge to the right, as x, y, x, y. */
function ridge(p, y, rise, { rough = 1, step = 46, from = -60, to = p.W + 60 } = {}) {
  const waves = [0, 1, 2, 3].map((i) => ({ a: p.between(0.4, 1) / (i + 1) ** (1.5 / rough), l: p.between(0.7, 1.3) * (p.W / (1.1 + i * 1.7)), s: p.between(0, 9) }));
  const total = waves.reduce((s, w) => s + w.a, 0), out = [];
  for (let x = from; x <= to; x += step) out.push(x, y - (rise * (1 + waves.reduce((s, w) => s + w.a * Math.sin((x / w.l) * 6.28 + w.s), 0) / total)) / 2);
  return out;
}
const down = (n, p) => `${smooth(n)}L${f(n.at(-2))} ${p.H + 80}L${f(n[0])} ${p.H + 80}Z`;
/** Height of a ridge at x. */
const over = (n, x) => {
  for (let i = 0; i + 3 < n.length; i += 2) if (n[i + 2] >= x) return n[i + 1] + ((n[i + 3] - n[i + 1]) * (x - n[i])) / (n[i + 2] - n[i] || 1);
  return n.at(-1);
};

function sky(p, { horizon = 640 } = {}) {
  const { light, m, W, H } = p;
  if (m.line || m.neon) {
    if (m.hatch) for (let i = 0; i < 9; i++) p.stroke(smooth([p.between(0, W * 0.7), 40 + i * 30, W * 0.5 + p.between(-80, 80), 44 + i * 30 + p.between(-6, 6), p.between(W * 0.75, W), 40 + i * 30]), '#8a93a8', 1.4, { op: 0.28 });
    return;
  }
  const list = light.sky.map((c, i, a) => [(i / (a.length - 1)) * Math.min(1, horizon / H + 0.04), c]);
  p.write(`<rect x="-20" y="-20" width="${W + 40}" height="${H + 40}" fill="${p.linear(list, { y2: H, abs: true })}"/>`);
  if (m.flat) return;
  // Long soft streaks give a painted sky its depth.
  const streak = p.define('streak', (id) => `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".0016 .011" numOctaves="4" seed="${2 + (W % 7)}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.9 0 0 0 -.86"/></filter>`);
  if (!light.stars || p.time === 'night') p.write(`<g opacity="${p.time === 'day' || p.time === 'winter' ? 0.5 : p.time === 'studio' ? 0.25 : 0.32}"><rect width="${W}" height="${f(horizon)}" filter="url(#${streak})"/></g>`);
}

/** Bright cloud of colour, for space and dreamy nights. */
function nebula(p, colours = ['#7b3fc4', '#d2508f', '#2f7bd0']) {
  if (p.m.line || p.m.neon) return;
  colours.forEach((c, i) => {
    const id = p.define(`neb${c}${i}`, (n) => `<filter id="${n}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${0.0022 + i * 0.0009}" numOctaves="5" seed="${11 + i * 7}"/><feColorMatrix values="0 0 0 0 ${f(parseInt(c.slice(1, 3), 16) / 255)}  0 0 0 0 ${f(parseInt(c.slice(3, 5), 16) / 255)}  0 0 0 0 ${f(parseInt(c.slice(5, 7), 16) / 255)}  2.6 0 0 0 -1.12"/></filter>`);
    p.write(`<rect width="${p.W}" height="${p.H}" filter="url(#${id})" opacity=".7"/>`);
  });
}

function stars(p, n = 120, { below = p.H * 0.66 } = {}) {
  for (let i = 0; i < Math.min(260, n); i++) {
    const x = p.between(0, p.W), y = p.between(0, 1) ** 1.3 * below, big = p.rnd() < 0.07, r = big ? p.between(2.6, 4.2) : p.between(0.8, 2);
    const c = ['#ffffff', '#ffe9c4', '#cfe0ff'][i % 3];
    if (big) {
      p.glow(x, y, r * 7, c, 0.5);
      p.write(`<path d="M${f(x)} ${f(y - r * 4)}Q${f(x)} ${f(y)} ${f(x + r * 4)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + r * 4)}Q${f(x)} ${f(y)} ${f(x - r * 4)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - r * 4)}Z" fill="${p.m.line && !p.m.chalk ? p.m.line : c}"/>`);
    } else p.write(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${p.m.line && !p.m.chalk ? p.m.line : c}" opacity="${f(p.between(0.45, 1))}"/>`);
  }
}

function sun(p, x, y, r, { colour = '#fff4cf', rays = false } = {}) {
  const warm = p.light.warm;
  p.glow(x, y, r * 8, warm, 0.62);
  p.glow(x, y, r * 2.6, '#fffbe6', 0.75);
  const beam = rays && p.define(`beam${x},${y}`, (id) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f(x)}" cy="${f(y)}" r="${f(p.H * 0.9)}">${p.stops([[0, warm, 0.34], [0.5, warm, 0.12], [1, warm, 0]])}</radialGradient>`);
  if (rays && !p.m.line) for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283 + 0.2, w = p.between(0.025, 0.06), l = p.H * 1.5;
    p.write(`<path d="M${f(x)} ${f(y)}L${f(x + Math.cos(a - w) * l)} ${f(y + Math.sin(a - w) * l)}L${f(x + Math.cos(a + w) * l)} ${f(y + Math.sin(a + w) * l)}Z" fill="url(#${beam})" filter="url(#${p.blur(9)})"/>`);
  }
  p.shape(oval(x, y, r), p.m.line || p.m.wash ? '#fbd445' : colour, { raw: true });
  if (p.m.line) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283;
    p.stroke(`M${f(x + Math.cos(a) * r * 1.35)} ${f(y + Math.sin(a) * r * 1.35)}L${f(x + Math.cos(a) * r * (i % 2 ? 1.7 : 1.95))} ${f(y + Math.sin(a) * r * (i % 2 ? 1.7 : 1.95))}`, '#f7a928', 5);
  }
}

function moon(p, x, y, r, { crescent = false } = {}) {
  p.glow(x, y, r * 6, '#cfdcff', 0.5);
  p.glow(x, y, r * 2, '#f4f6ff', 0.55);
  const disc = oval(x, y, r);
  if (crescent) {
    p.shape(`M${f(x + r * 0.35)} ${f(y - r * 0.94)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r * 0.94)} ${f(y + r * 0.35)}A${f(r * 0.86)} ${f(r * 0.86)} 0 0 1 ${f(x + r * 0.35)} ${f(y - r * 0.94)}Z`, '#fbf3d3', { raw: true });
    return;
  }
  p.shape(disc, '#f7f3e3', { raw: true });
  p.within(disc, () => {
    for (const [dx, dy, s] of [[-0.35, -0.25, 0.3], [0.2, -0.45, 0.16], [0.35, 0.1, 0.26], [-0.1, 0.4, 0.2], [-0.55, 0.3, 0.12], [0.05, -0.02, 0.12]]) p.shape(oval(x + dx * r, y + dy * r, s * r, s * r * 0.92), '#d5d1c6', { raw: true, op: 0.75, bare: true });
    if (!p.m.line) p.write(`<path d="${disc}" fill="${p.radial([[0.6, '#5d6aa0', 0], [1, '#5d6aa0', 0.5]], { cx: 0.38, cy: 0.35, r: 0.75 })}"/>`);
  });
}

/** A cloud with a flat base, lit from above. */
function cloud(p, x, y, size, { colour = '#ffffff', far = 0, op = 1 } = {}) {
  const n = 5 + Math.floor(p.rnd() * 3), w = size * 1.9, puffs = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, hill = Math.sin(t * Math.PI) ** 0.8;
    puffs.push([x - w / 2 + t * w + p.between(-0.04, 0.04) * w, y - hill * size * p.between(0.3, 0.46), size * (0.2 + 0.2 * hill) * p.between(0.9, 1.15)]);
  }
  const base = smooth([x - w * 0.56, y - size * 0.05, x - w * 0.45, y - size * 0.2, x, y - size * 0.32, x + w * 0.45, y - size * 0.18, x + w * 0.56, y - size * 0.03, x + w * 0.4, y + size * 0.08, x - w * 0.4, y + size * 0.08], true);
  const d = puffs.map(([a, b, r]) => oval(a, b, r)).join('') + base;
  const l = p.light, mid = l.sky[Math.min(1, l.sky.length - 1)], late = l.sky.length > 3, white = C.mix(C.mix(p.tone(colour, far), l.warm, 0.22), l.sky.at(-1), late ? 0.45 : 0), belly = C.mix(p.tone(colour, far), C.mix(mid, l.dark, late ? 0.12 : 0.3), late ? 0.8 : 0.52);
  p.group(op < 1 ? `opacity="${op}"` : 'class="c"', () => {
    if (p.m.line || p.m.neon || p.m.wash) {
      // One outline around the whole cloud, not around each puff.
      const ink = p.m.line ? (p.m.chalk ? p.m.line : C.mix(p.m.line, p.m.paper, 0.15)) : p.m.neon ? C.lit('#8cc9f2', 0.2) : C.mix(belly, '#ffffff', 0.2);
      p.write(`<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f((p.m.width || 3) * 2)}" stroke-linejoin="round"/><path d="${d}" fill="${p.m.wash ? C.mix(white, '#ffffff', 0.5) : p.m.paper}"/>`);
      return;
    }
    p.write(`<path d="${d}" fill="${p.m.flat ? white : p.linear([[0, C.mix(white, '#ffffff', late ? 0.2 : 0.55)], [0.5, white], [1, belly]], { y1: y - size * 0.85, y2: y + size * 0.08, abs: true })}"/>`);
    if (p.m.flat) return;
    p.within(d, () => puffs.forEach(([a, b, r]) => p.write(`<circle cx="${f(a)}" cy="${f(b)}" r="${f(r)}" fill="${p.radial([[0, C.mix(l.warm, '#ffffff', late ? 0.1 : 0.8), 0.7], [0.6, '#ffffff', 0.08], [1, belly, 0.34]], { cx: l.side < 0 ? 0.36 : 0.64, cy: 0.26, r: 0.8 })}"/>`)));
  });
}

function clouds(p, n = 5, { horizon = 620 } = {}) {
  const list = [];
  for (let i = 0; i < Math.min(16, n); i++) {
    const t = (i + 0.5) / n; // the far ones are lower and smaller
    list.push([((i * 0.618 + p.rnd() * 0.22) % 1) * p.W, horizon * (0.72 - 0.58 * t) + p.between(-18, 18), 62 + 105 * t * p.between(0.8, 1.2), 0.5 * (1 - t)]);
  }
  list.forEach(([x, y, s, far]) => cloud(p, x, y, s, { far, op: p.time === 'night' ? 0.55 : 1 }));
}

/** Rows of hills, paler the further away they are. */
function hills(p, y, colour, { rows = 3, rise = 150, trees = false } = {}) {
  let last = null;
  for (let i = 0; i < rows; i++) {
    const t = rows > 1 ? i / (rows - 1) : 1, at = y + (i * (p.H - y)) / (rows + 0.6), far = 0.72 * (1 - t);
    const n = ridge(p, at, rise * (0.55 + t * 0.45), { rough: 0.7 });
    const d = down(n, p), c = C.shift(colour, t * -0.03 + 0.03);
    land(p, d, c, far, at - rise * 0.5, i === rows - 1 ? p.H : at + 260);
    if (trees) for (let k = 0; k < 9 - i * 2; k++) speck(p, p.between(0, p.W), n, 14 + 26 * t, C.shift(colour, -0.12), far);
    last = n;
  }
  return last;
}
const speck = (p, x, n, s, c, far) => p.shape(smooth([x - s * 0.5, over(n, x) + 2, x - s * 0.55, over(n, x) - s * 0.8, x, over(n, x) - s * 1.5, x + s * 0.55, over(n, x) - s * 0.8, x + s * 0.5, over(n, x) + 2], true), c, { far, bare: true });

/** A stretch of ground: light along its top edge, deeper towards the viewer. */
function land(p, d, colour, far, top, bottom) {
  const c = p.tone(colour, far), l = p.light;
  p.shape(d, colour, { far, up: true, fill: p.m.flat ? null : p.linear([[0, C.lit(c, 0.34, l.light)], [0.12, C.lit(c, 0.12, l.light)], [0.5, c], [1, C.shade(c, 0.3, l.dark)]], { y1: top, y2: bottom, abs: true }) });
}

/** Mountains with a lit and a shaded side to every peak, and snow. */
function mountains(p, y, colour, { rise = 330, peaks = 5, snow = true, far = 0.35 } = {}) {
  for (const row of [0, 1]) {
    const air = row ? far * 0.55 : Math.min(0.85, far + 0.3), top = rise * (row ? 0.86 : 1), n = peaks + (row ? 0 : 2);
    const c = C.shift(colour, row ? -0.02 : 0.04);
    const list = Array.from({ length: n }, (_, i) => ({ x: ((i + 0.5 + p.between(-0.28, 0.28)) / n) * p.W * 1.1 - p.W * 0.05, h: top * (row ? p.between(0.5, 1) : p.between(0.62, 1)) }));
    if (!row) list[Math.floor(n * 0.62)].h = top * 1.12;
    for (const { x, h } of list.sort((a, b) => a.h - b.h)) {
      const w = h * p.between(0.95, 1.25), apex = y - h, left = [], right = [], spine = [];
      for (let k = 0; k <= 7; k++) {
        const t = k / 7, j = k && k < 7 ? 1 : 0;
        left.push([x - w * t ** 1.12 + j * p.between(-0.03, 0.03) * w, apex + (h + 30) * t + j * p.between(-0.025, 0.025) * h]);
        right.push([x + w * t ** 1.08 + j * p.between(-0.03, 0.03) * w, apex + (h + 30) * t + j * p.between(-0.025, 0.025) * h]);
        spine.push([x + w * (0.1 * t + (j ? p.between(-0.075, 0.075) : 0)), apex + (h + 30) * t]);
      }
      const whole = straight([...left].reverse().concat(right.slice(1)).flat());
      const shady = p.light.side < 0 ? right : left;
      p.shape(whole, C.lit(colour, 0.16, p.light.light), { far: air, up: true });
      p.within(whole, () => {
        p.shape(straight(spine.concat([...shady].reverse()).flat()), C.shade(c, 0.34, p.light.dark), { far: air, up: true, bare: true });
        if (snow) {
          const s = 0.3 + 0.12 * p.rnd(), jag = [];
          for (let k = 0; k <= 10; k++) jag.push(x - w * 0.55 + (w * 1.1 * k) / 10, apex + h * (s + (k % 2 ? 0.1 : -0.03) + p.between(-0.03, 0.03)));
          const cap = straight([x - w * 0.6, apex - 20, x + w * 0.6, apex - 20, ...jag.reduce((a, v, i) => (i % 2 ? a : [jag[i], jag[i + 1], ...a]), [])]);
          p.shape(cap, '#ffffff', { far: air * 0.7, flat: true, bare: true });
          p.within(cap, () => p.shape(straight(spine.concat([...shady].reverse()).flat()), C.mix('#a9bfe6', p.light.dark, 0.12), { far: air * 0.8, flat: true, bare: true }));
        }
      });
    }
    // Mist at their feet, so the next row stands clear.
    if (!p.m.line && !p.m.neon && !p.m.flat) p.write(`<rect x="-20" y="${f(y - rise * 0.4)}" width="${p.W + 40}" height="${f(rise * 0.4 + 40)}" fill="${p.linear([[0, p.light.haze, 0], [1, p.light.haze, 0.75]])}"/>`);
  }
}

/** Open water up to the horizon. `under` is where the sun or moon stands, for the light on the waves. */
function sea(p, y, colour, { lightAt = null, to = p.H + 40 } = {}) {
  const l = p.light, c = p.tone(colour), sky = l.sky.length > 3 ? C.mix(l.sky.at(-2), l.sky.at(-1), 0.35) : l.sky.at(-1);
  const d = `M-20 ${f(y)}H${p.W + 20}V${f(to)}H-20Z`;
  p.shape(d, colour, { fill: p.m.flat ? null : p.linear([[0, C.mix(c, sky, 0.8)], [0.3, C.mix(c, sky, 0.42)], [0.75, c], [1, C.shade(c, 0.35, l.dark)]], { y1: y, y2: to, abs: true }), up: true, bare: true });
  p.stroke(`M-20 ${f(y)}H${p.W + 20}`, C.shade(colour, 0.1), 2, { op: 0.5 });
  p.within(d, () => {
    const rows = p.m.line ? 13 : 26;
    for (let i = 0; i < rows; i++) {
      const t = ((i + 0.6) / rows) ** 1.7, at = y + t * (to - y), len = 24 + 190 * t, thick = 1.2 + 6 * t;
      const n = Math.max(3, Math.round((p.W / len) * 0.42));
      for (let k = 0; k < n; k++) {
        const x = p.between(-40, p.W + 40), w = len * p.between(0.5, 1.3);
        const wave = `M${f(x - w / 2)} ${f(at)}Q${f(x - w / 4)} ${f(at - thick * 1.7)} ${f(x)} ${f(at)}Q${f(x + w / 4)} ${f(at + thick * 1.1)} ${f(x + w / 2)} ${f(at)}Q${f(x + w / 4)} ${f(at - thick * 0.4)} ${f(x)} ${f(at + thick * 0.5)}Q${f(x - w / 4)} ${f(at - thick * 0.9)} ${f(x - w / 2)} ${f(at)}Z`;
        if (p.m.line || p.m.neon) p.stroke(`M${f(x - w / 2)} ${f(at)}Q${f(x - w / 4)} ${f(at - thick * 2)} ${f(x)} ${f(at)}T${f(x + w / 2)} ${f(at)}`, '#3f7fdc', 2.4, { op: 0.6 });
        else p.write(`<path d="${wave}" fill="${k % 3 ? C.mix(C.lit(c, 0.35, sky), '#ffffff', 0.25) : C.shade(c, 0.35, l.dark)}" opacity="${f(0.2 + 0.32 * t)}"/>`);
      }
    }
    if (lightAt !== null && !p.m.line && !p.m.neon) {
      for (let i = 0; i < 46; i++) {
        const t = (i / 46) ** 1.5, at = y + 3 + t * (to - y), spread = 12 + 105 * t, w = (16 + 80 * t) * p.between(0.35, 1.1);
        p.write(`<ellipse cx="${f(lightAt + p.between(-1, 1) * spread)}" cy="${f(at)}" rx="${f(w / 2)}" ry="${f(1.2 + 4.2 * t)}" fill="${C.mix(l.warm, '#ffffff', 0.4)}" opacity="${f(p.between(0.4, 0.85) * (1 - t * 0.45))}"/>`);
      }
      p.glow(lightAt, y + 6, 240, l.warm, 0.42);
    }
  });
}

/** A lake or pond lying on the ground. */
function lake(p, x, y, w, colour) {
  const h = w * 0.17, l = p.light, c = C.mix(p.tone(colour), l.sky.at(-1), 0.35);
  const d = smooth([x - w / 2, y, x - w * 0.34, y - h * 0.5, x + w * 0.05, y - h * 0.62, x + w * 0.38, y - h * 0.42, x + w / 2, y + h * 0.05, x + w * 0.3, y + h * 0.55, x - w * 0.08, y + h * 0.62, x - w * 0.4, y + h * 0.42], true);
  p.shape(d, colour, { fill: p.m.flat ? null : p.linear([[0, C.mix(c, '#ffffff', 0.3)], [0.5, c], [1, C.shade(c, 0.3, l.dark)]]), up: true });
  p.within(d, () => {
    for (let i = 0; i < 13; i++) {
      const a = x + p.between(-0.45, 0.45) * w, b = y + p.between(-0.5, 0.5) * h, r = p.between(0.03, 0.12) * w;
      if (p.m.line) p.stroke(`M${f(a - r)} ${f(b)}Q${f(a)} ${f(b - 5)} ${f(a + r)} ${f(b)}`, '#3f7fdc', 2.2, { op: 0.6 });
      else p.write(`<ellipse cx="${f(a)}" cy="${f(b)}" rx="${f(r)}" ry="2.2" fill="#ffffff" opacity="${f(p.between(0.25, 0.6))}"/>`);
    }
  });
}

/** A path or river winding from the viewer to the horizon. */
function road(p, x, y, colour, { bend = 1, width = 330, dashes = false } = {}) {
  const pts = (side) => {
    const out = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, w = (width * (1 - t) ** 1.7 + 7) / 2;
      out.push(p.W / 2 + (x - p.W / 2) * t ** 0.8 + bend * Math.sin(t * 5.2) * 150 * (1 - t) ** 0.8 + side * w, p.H + 30 - (p.H + 30 - y) * (1 - (1 - t) ** 1.55));
    }
    return out;
  };
  const a = pts(-1), b = pts(1), back = b.reduce((o, v, i) => (i % 2 ? o : [b[i], b[i + 1], ...o]), []);
  const d = `${smooth(a)}L${smooth(back).slice(1)}Z`;
  p.shape(d, colour, { fill: p.m.flat ? null : p.linear([[0, C.mix(p.tone(colour, 0.35), p.light.light, 0.3)], [1, C.shade(p.tone(colour), 0.12, p.light.dark)]], { y1: y, y2: p.H, abs: true }), up: true });
  if (dashes) {
    const mid = pts(0);
    for (let i = 0; i < 10; i += 2) p.stroke(`M${f(mid[i])} ${f(mid[i + 1])}L${f(mid[i + 2])} ${f(mid[i + 3])}`, '#fdf3dc', 10 * (1 - i / 12) + 1);
  }
}

/** Blades of grass in tufts, for the front of a picture. */
function grass(p, y, colour, { n = 70, tall = 46, flowers = 0, from = 0, to = p.W } = {}) {
  const list = Array.from({ length: Math.min(160, n) }, () => ({ x: p.between(from, to), at: y + p.rnd() * (p.H - y) })).sort((a, b) => a.at - b.at);
  const petals = ['#f48fb1', '#fbd445', '#ffffff', '#c3a6e8', '#f77f6a', '#8cc9f2'];
  list.forEach(({ x, at }, i) => {
    const near = (at - y) / Math.max(1, p.H - y), s = tall * (0.45 + 0.75 * near), c = C.shift(colour, p.between(-0.1, 0.07));
    for (let k = -2; k <= 2; k++) {
      const lean = k * s * 0.2 + p.between(-5, 5), h = s * p.between(0.65, 1.1), w = 1.6 + 3 * near;
      if (p.m.line) p.stroke(`M${f(x + k * 4)} ${f(at)}Q${f(x + k * 4 + lean * 0.2)} ${f(at - h * 0.6)} ${f(x + k * 4 + lean)} ${f(at - h)}`, c, 2.2, { op: 0.8 });
      else p.write(`<path d="M${f(x + k * 4 - w)} ${f(at)}Q${f(x + k * 4 + lean * 0.2 - w * 0.5)} ${f(at - h * 0.6)} ${f(x + k * 4 + lean)} ${f(at - h)}Q${f(x + k * 4 + lean * 0.2 + w)} ${f(at - h * 0.5)} ${f(x + k * 4 + w)} ${f(at)}Z" fill="${p.tone(k % 2 ? c : C.lit(c, 0.16, p.light.light))}"/>`);
    }
    if (i < flowers) bloom(p, x, at - s * 0.95, 7 + 9 * near, petals[i % petals.length]);
  });
}

/** A small round flower head, seen from the front. */
function bloom(p, x, y, r, colour) {
  let d = '';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + 0.3;
    d += oval(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48);
  }
  p.shape(d, colour, { flat: true, fine: true });
  p.shape(oval(x, y, r * 0.38), '#f7a928', { flat: true, fine: true });
}

/** A skyline: two rows of blocks with lights in their windows. */
function city(p, y, colour, { rise = 330, rows = 2 } = {}) {
  const lamps = p.light.lamps || p.time === 'sunset';
  for (let r = 0; r < rows; r++) {
    const far = r === rows - 1 ? 0.16 : 0.62, c = C.shift(colour, r === rows - 1 ? -0.06 : 0.05), tall = rise * (r === rows - 1 ? 0.72 : 1);
    for (let x = -30 - r * 20; x < p.W + 30; ) {
      const w = p.between(48, 108) * (r === rows - 1 ? 1.1 : 0.85), mid = 1 - Math.abs((x + w / 2) / p.W - 0.5) * 1.1, h = tall * (0.32 + 0.68 * mid * p.between(0.55, 1.05)), top = y - h;
      const kind = p.rnd();
      if (kind < 0.18) p.shape(straight([x + w * 0.44, top + 4, x + w * 0.5, top - h * 0.22, x + w * 0.56, top + 4]), c, { far, bare: true });
      else if (kind < 0.36) p.shape(straight([x, top + 1, x + w * 0.5, top - w * 0.34, x + w, top + 1]), c, { far });
      else if (kind < 0.52) p.shape(`M${f(x + w * 0.18)} ${f(top - 24)}H${f(x + w * 0.82)}V${f(top + 2)}H${f(x + w * 0.18)}Z`, c, { far });
      p.shape(`M${f(x)} ${f(top)}H${f(x + w)}V${f(y + 60)}H${f(x)}Z`, c, { far, up: true });
      if (!p.m.line && !p.m.flat) p.write(`<rect x="${f(p.light.side < 0 ? x + w * 0.62 : x)}" y="${f(top)}" width="${f(w * 0.38)}" height="${f(h + 60)}" fill="${p.light.dark}" opacity=".16"/>`);
      const cols = Math.max(2, Math.round(w / 21)), gap = w / (cols + 0.5);
      for (let i = 0; i < cols; i++) for (let wy = top + 18; wy < y - 6; wy += 25) {
        if (p.rnd() < (p.m.line ? 0.45 : 0.3)) continue;
        const on = lamps && p.rnd() < 0.62;
        p.write(`<rect x="${f(x + gap * (i + 0.42))}" y="${f(wy)}" width="${f(gap * 0.46)}" height="12" rx="1" fill="${p.m.line || p.m.neon ? 'none' : on ? (p.rnd() < 0.8 ? '#ffd98a' : '#ffeec4') : C.mix(p.tone(c, far), lamps ? p.light.dark : '#ffffff', 0.34)}"${p.m.line || p.m.neon ? ` stroke="${p.m.line || '#7fdbe0'}" stroke-width="1.6"` : ` opacity="${on ? f(0.95 - far * 0.5) : 0.8}"`}/>`);
      }
      x += w + p.between(-6, 10);
    }
    if (!p.m.line && !p.m.neon && !p.m.flat) p.write(`<rect x="-20" y="${f(y - tall * 0.5)}" width="${p.W + 40}" height="${f(tall * 0.5 + 50)}" fill="${p.linear([[0, p.light.haze, 0], [1, p.light.haze, r === rows - 1 ? 0.3 : 0.7]])}"/>`);
  }
}

function weather(p, kind, n) {
  if (kind === 'rain') for (let i = 0; i < (n || 170); i++) {
    const x = p.between(-60, p.W), y = p.between(-40, p.H), l = p.between(26, 64);
    p.stroke(`M${f(x + l * 0.28)} ${f(y)}L${f(x)} ${f(y + l)}`, '#dcebfa', p.between(1.4, 3), { op: p.between(0.25, 0.6), raw: true });
  } else if (kind === 'snow') for (let i = 0; i < (n || 190); i++) {
    const r = p.rnd() < 0.12 ? p.between(7, 13) : p.between(1.6, 5);
    p.write(`<circle cx="${f(p.between(0, p.W))}" cy="${f(p.between(0, p.H))}" r="${f(r)}" fill="${p.m.line && !p.m.chalk ? 'none' : '#ffffff'}" opacity="${f(r > 6 ? 0.4 : p.between(0.6, 0.95))}"${p.m.line && !p.m.chalk ? ` stroke="${p.m.line}" stroke-width="1.5"` : ''}/>`);
  } else if (kind === 'fog') for (let i = 0; i < 4; i++) {
    if (p.m.line || p.m.neon) return;
    p.write(`<ellipse cx="${f(p.between(0.2, 0.8) * p.W)}" cy="${f((n || 640) + i * 42)}" rx="${f(p.W * 0.7)}" ry="58" fill="${p.radial([[0, '#ffffff', 0.5], [0.6, '#ffffff', 0.24], [1, '#ffffff', 0]])}"/>`);
  }
}

function rainbow(p, x, y, r) {
  ['#e5484d', '#f58634', '#fbd445', '#4fa35b', '#3f7fdc', '#7a4fd0'].forEach((c, i) => p.stroke(`M${f(x - r + i * 13)} ${f(y)}A${f(r - i * 13)} ${f(r - i * 13)} 0 0 1 ${f(x + r - i * 13)} ${f(y)}`, c, p.m.line ? 3 : 14, { op: p.m.line ? 1 : 0.55, ends: 'butt' }));
}

function aurora(p) {
  if (p.m.line) return;
  ['#54e6ae', '#5fd0ff', '#a978ff'].forEach((c, i) => {
    const n = ridge(p, 250 + i * 55, 150, { rough: 0.8, step: 90 }), up = [];
    for (let k = 0; k < n.length; k += 2) up.unshift(n[k] + 40, n[k + 1] - 230);
    const soft = p.blur(16);
    p.write(`<path d="${smooth(n)}L${smooth(up.reduce((o, v, j) => (j % 2 ? o : o.concat([up[j], up[j + 1]])), [])).slice(1)}Z" fill="${p.linear([[0, c, 0], [0.75, c, 0.42], [1, C.mix(c, '#ffffff', 0.4), 0.62]])}" filter="url(#${soft})"/>`);
  });
}

/** Sunlight from above and drifting bubbles, for pictures under water. */
function depths(p) {
  if (!p.m.line) for (let i = 0; i < 7; i++) {
    const x = p.between(0.05, 0.95) * p.W, w = p.between(40, 120);
    p.write(`<path d="M${f(x)} -20H${f(x + w)}L${f(x + w * 2.1 - 260)} ${p.H}H${f(x - 330)}Z" fill="${p.linear([[0, '#dffcff', 0.34], [1, '#dffcff', 0]])}"/>`);
  }
  for (let i = 0; i < 26; i++) bubble(p, p.between(0, p.W), p.between(60, p.H - 60), p.between(4, 17));
}
function bubble(p, x, y, r) {
  p.write(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#ffffff" fill-opacity=".12" stroke="${p.m.line && !p.m.chalk ? p.m.line : '#e6fbff'}" stroke-opacity=".75" stroke-width="1.8"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.22)}" fill="#ffffff" opacity=".9"/>`);
}

/** Darker corners lead the eye to the middle. */
function vignette(p, strength = 0.34) {
  if (p.m.line || p.m.neon || p.m.flat || p.clear) return;
  p.write(`<rect x="-20" y="-20" width="${p.W + 40}" height="${p.H + 40}" fill="${p.radial([[0.55, p.light.dark, 0], [1, p.light.dark, strength]], { cx: 0.5, cy: 0.46, r: 0.78 })}"/>`);
}

/** Leaves of a branch right before the eye, out of focus: they frame the view and push the rest back. */
function frame(p, side = 1, colour) {
  if (p.m.line || p.m.neon || p.clear) return;
  const c = C.mix(colour || (p.time === 'winter' ? '#5f7f8a' : '#3f7a45'), p.light.dark, p.light.lamps ? 0.5 : 0.28), X = (x) => (side > 0 ? p.W - x : x);
  const leaves = (n, blur, k) => { let d = ''; for (let i = 0; i < n; i++) { const t = i / n, x = -30 + t * 330 * k + p.between(-14, 14), y = 20 + (1 - t) * 210 * k + p.between(-26, 26) - 60 * t, a = p.between(0.2, 1.5), l = p.between(100, 160) * k, w = l * 0.27, ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, nx = -Math.sin(a) * w, ny = Math.cos(a) * w; d += `M${f(X(x))} ${f(y)}Q${f(X((x + ex) / 2 + nx))} ${f((y + ey) / 2 + ny)} ${f(X(ex))} ${f(ey)}Q${f(X((x + ex) / 2 - nx))} ${f((y + ey) / 2 - ny)} ${f(X(x))} ${f(y)}Z`; } p.shape(d, blur > 6 ? c : C.lit(c, 0.18, p.light.light), { flat: true, soft: p.m.flat ? 0 : blur, op: blur > 6 ? 0.8 : 0.94 }); };
  leaves(9, 8, 1.2);
  leaves(11, 3, 0.9);
}

/** Sunbeams through the air, from the side of the sun. */
function shafts(p, x) {
  if (p.m.line || p.m.neon || p.m.flat || p.clear) return;
  const way = x < p.W / 2 ? 1 : -1, id = p.linear([[0, p.light.warm, 0.34], [0.75, p.light.warm, 0.08], [1, p.light.warm, 0]]);
  for (let i = 0; i < 6; i++) { const at = x + way * (i * 120 - 160) + p.between(-30, 30), w = p.between(24, 70); p.write(`<path d="M${f(at)} -20h${f(w)}L${f(at + way * 420 + w * 2.6)} 900h${f(-w * 2.4)}Z" fill="${id}" filter="url(#${p.blur(9)})"/>`); }
}

function waterline(p, y, colour, x, w) {
  if (p.clear) return;
  const c = p.tone(colour), sky = p.light.sky.at(-1), n = [];
  for (let i = 0; i <= 12; i++) n.push(-20 + (i / 12) * (p.W + 40), y + Math.sin(i * 1.9) * 9 + p.between(-4, 4));
  const d = `${smooth(n)}V${p.H + 40}H-20Z`;
  if (p.m.line || p.m.neon) return p.stroke(smooth(n), '#3f7fdc', 3);
  p.write(`<path d="${d}" fill="${p.linear([[0, C.mix(c, sky, 0.18), 0.62], [0.4, c, 0.86], [1, C.shade(c, 0.3, p.light.dark), 0.95]], { y1: y - 10, y2: p.H, abs: true })}"/>`);
  p.stroke(smooth(n), C.mix(c, '#ffffff', 0.55), 3, { op: 0.55, raw: true });
  // Foam where it breaks around the body.
  for (let i = 0; i < 16; i++) { const at = x + (((i * 0.618) % 1) - 0.5) * w, k = Math.round(((at + 20) / (p.W + 40)) * 12) * 2; p.shape(oval(at, (n[k + 1] || y) + p.between(-3, 6), p.between(9, 24), p.between(3, 6)), '#ffffff', { flat: true, bare: true, op: 0.7 }); }
}

module.exports = { waterline, frame, shafts, ridge, over, down, land, sky, nebula, stars, sun, moon, cloud, clouds, hills, mountains, sea, lake, road, grass, bloom, city, weather, rainbow, aurora, depths, bubble, vignette };
