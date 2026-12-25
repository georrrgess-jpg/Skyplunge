'use strict';
// The shape language of each world: what a picture stands on, what joins two things, and
// the mark in front of a heading. The same picture on a parchment is another thing than on a chip.
const { rect, path, circle, text, words, wrap, sheen, lift, arrow } = require('./page');
const { drawPic, picFor, pictureOf } = require('./pics');
const { LOOK } = require('./worlds');
const { stateOf, gauge, drawGauge } = require('./states');

const n1 = (v) => Number(v.toFixed(1));
const ring = (r, fn, count = 40) => `M${Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2, q = r + fn(a); return `${n1(Math.cos(a) * q)} ${n1(Math.sin(a) * q)}`; }).join('L')}Z`;
const hexagon = (r) => `M${[0, 1, 2, 3, 4, 5].map((k) => `${n1(r * Math.sin((k * Math.PI) / 3))} ${n1(-r * Math.cos((k * Math.PI) / 3))}`).join('L')}Z`;
const look = (t) => LOOK[t.world] || LOOK.neutral;
const field = (scene, hue) => {
  const t = scene.theme, c = t.colour(hue), a = t.mix(t.raised, c, t.dark ? 0.3 : 0.16), b = t.mix(t.raised, c, t.dark ? 0.46 : 0.34);
  return scene.gradient(`field${a.slice(1)}${b.slice(1)}`, [a, b], { x2: 0, y2: 1 });
};

/** What a picture without a card stands on, r wide each way around 0 0. */
function well(scene, hue, r, { shadow = true } = {}) {
  const t = scene.theme, c = t.colour(hue), fill = field(scene, hue), rim = t.mix(t.paper, c, t.dark ? 0.75 : 0.62), under = shadow ? [circle(0, 5, r * 0.98, { fill: t.shade, o: t.dark ? 0.34 : 0.1 })] : [];
  const shape = {
    orb: () => [circle(0, 0, r * 1.2, { fill: scene.light(`halo${c.slice(1)}`, [[c, 0], [c, t.dark ? 0.42 : 0.26], [c, 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) }), circle(0, 0, r, { fill, stroke: rim, sw: 1.6 }), path(`M${n1(-r * 0.86)} ${n1(-r * 0.76)}A${n1(r * 1.15)} ${n1(r * 1.15)} 0 0 1 ${n1(r * 0.62)} ${n1(-r * 0.97)}`, { stroke: rim, sw: 1.6, dash: '1 6' }), circle(r * 0.66, -r * 0.94, 3.4, { fill: rim })],
    bubble: () => [...under, circle(0, 0, r, { fill, stroke: rim, sw: 1.8 }), path(`M${n1(-r * 0.78)} ${n1(-r * 0.2)}A${n1(r * 0.8)} ${n1(r * 0.8)} 0 0 1 ${n1(-r * 0.2)} ${n1(-r * 0.78)}`, { stroke: '#ffffff', sw: 4, o: t.dark ? 0.4 : 0.9 }), circle(r * 0.92, r * 0.66, r * 0.12, { fill, stroke: rim, sw: 1.4 }), circle(r * 1.06, r * 0.36, r * 0.06, { fill: rim })],
    cell: () => [...under, path(ring(r, (a) => Math.sin(a * 5 + 1) * r * 0.035), { fill: t.mix(t.raised, c, t.dark ? 0.5 : 0.42) }), path(ring(r * 0.9, (a) => Math.sin(a * 5 + 1) * r * 0.035), { fill, stroke: rim, sw: 1.4 })],
    leaf: () => [...lift(t, -r, -r, r * 2, r * 2, r * 0.6), path(`M${-r} ${n1(-r * 0.2)}C${-r} ${n1(-r * 0.75)} ${n1(-r * 0.6)} ${-r} ${n1(-r * 0.2)} ${-r}H${r}V${n1(r * 0.2)}C${r} ${n1(r * 0.75)} ${n1(r * 0.6)} ${r} ${n1(r * 0.2)} ${r}H${-r}Z`, { fill, stroke: rim, sw: 1.6 }), path(`M${n1(-r * 0.93)} ${n1(r * 0.93)}L${n1(-r * 0.5)} ${n1(r * 0.5)}`, { stroke: rim, sw: 2.4 })],
    dish: () => [...under, circle(0, 0, r, { fill: t.dark ? t.mix(t.raised, '#ffffff', 0.12) : '#ffffff', stroke: t.mix(t.paper, t.ink, 0.16), sw: 1.4 }), circle(0, 0, r * 0.84, { fill }), circle(0, 0, r * 0.92, { fill: 'none', stroke: rim, sw: 1.6, dash: '2 7' })],
    hexagon: () => [path(hexagon(r * 1.09), { fill: t.shade, o: t.dark ? 0.3 : 0.07, k: [0, 5, 1] }), path(hexagon(r * 1.09), { fill, stroke: rim, sw: 2.2 })],
    round: () => [...lift(t, -r, -r, r * 2, r * 2, r * 0.5), rect(-r, -r, r * 2, r * 2, r * 0.5, { fill })],
    strata: () => [...under, circle(0, 0, r, { fill, stroke: rim, sw: 1.6 })],
    photo: () => [...lift(t, -r, -r, r * 2, r * 2, 8), rect(-r, -r, r * 2, r * 2, 8, { fill: t.dark ? t.raised : '#ffffff' }), rect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8, 5, { fill })],
    jersey: () => [...under, circle(0, 0, r, { fill, stroke: rim, sw: 3 })],
    plaque: () => [...lift(t, -r, -r, r * 2, r * 2, 6), rect(-r, -r, r * 2, r * 2, 6, { fill }), rect(-r * 0.92, -r * 0.92, r * 1.84, r * 1.84, 4, { fill: 'none', stroke: rim, sw: 1.4 })],
    parchment: () => [...under, path(ring(r, (a) => Math.sin(a * 7) * 1.8 + Math.sin(a * 11 + 1) * 1.6), { fill, stroke: rim, sw: 1.8 }), circle(0, 0, r * 0.88, { fill: 'none', stroke: rim, sw: 1, dash: '4 4' })],
    ticket: () => [...under, circle(0, 0, r, { fill, stroke: rim, sw: 1.6 }), circle(0, 0, r * 0.9, { fill: 'none', stroke: rim, sw: 1.4, dash: '1 4' })],
    chip: () => [...[-0.5, 0, 0.5].flatMap((k) => [rect(-r - 6, r * k - 2.5, r * 2 + 12, 5, 2, { fill: rim }), rect(r * k - 2.5, -r - 6, 5, r * 2 + 12, 2, { fill: rim })]), rect(-r, -r, r * 2, r * 2, 9, { fill, stroke: rim, sw: 1.6 })],
    blueprint: () => [rect(-r, -r, r * 2, r * 2, 3, { fill, stroke: rim, sw: 1.6 }), path(`M${-r - 6} ${-r}H${-r + 12}M${-r} ${-r - 6}V${-r + 12}M${r + 6} ${r}H${r - 12}M${r} ${r + 6}V${r - 12}`, { stroke: rim, sw: 2.4 })],
    note: () => [...lift(t, -r, -r, r * 2, r * 2, 4), rect(-r, -r, r * 2, r * 2, 4, { fill, stroke: rim, sw: 1.2 })],
  };
  return (shape[look(t).plate] || shape.round)();
}

const W = (v) => n1(v);
/** The plate of a card, its upper part a field for the picture. @param split how far down the field goes, 0 for none; across: how far to the right it goes instead */
function plate(scene, x, y, w, h, hue, { split = 0, across = 0 } = {}) {
  const t = scene.theme, kind = look(t).plate, c = t.colour(hue), rim = t.mix(t.paper, c, t.dark ? 0.6 : 0.5), edge = t.mix(t.line, c, 0.42), fill = field(scene, hue), els = [], R = { round: 20, strata: 16, photo: 6, jersey: 18, plaque: 4, parchment: 6, ticket: 12, chip: 10, blueprint: 3, note: 4 }[kind] ?? 18;
  const inner = kind === 'photo' || kind === 'parchment' || kind === 'plaque' ? 7 : 0;
  // The field of the picture follows the round corners of its card.
  const top = across ? (d = 0) => `M${W(x + R)} ${W(y + d)}H${W(x + across)}V${W(y + h - d)}H${W(x + R)}Q${W(x + d)} ${W(y + h - d)} ${W(x + d)} ${W(y + h - R)}V${W(y + R)}Q${W(x + d)} ${W(y + d)} ${W(x + R)} ${W(y + d)}Z`
    : (d = 0) => `M${W(x + d)} ${W(y + split)}V${W(y + R)}Q${W(x + d)} ${W(y + d)} ${W(x + R)} ${W(y + d)}H${W(x + w - R)}Q${W(x + w - d)} ${W(y + d)} ${W(x + w - d)} ${W(y + R)}V${W(y + split)}Z`;
  const box = split || across ? [path(top(inner), { fill })] : [];
  if (kind === 'chip') {
    for (let k = y + 22; k < y + h - 12; k += 20) els.push(rect(x - 7, k, w + 14, 6, 2, { fill: rim }));
    els.push(rect(x, y, w, h, R, { fill: t.raised, stroke: rim, sw: 1.8 }), ...box, circle(x + 11, y + 11, 3, { fill: rim }));
  } else if (kind === 'blueprint') {
    els.push(rect(x, y, w, h, R, { fill: t.raised, stroke: rim, sw: 1.6 }), ...box, path(`M${W(x - 7)} ${W(y)}H${W(x + 14)}M${W(x)} ${W(y - 7)}V${W(y + 14)}M${W(x + w + 7)} ${W(y)}H${W(x + w - 14)}M${W(x + w)} ${W(y - 7)}V${W(y + 14)}M${W(x - 7)} ${W(y + h)}H${W(x + 14)}M${W(x)} ${W(y + h + 7)}V${W(y + h - 14)}M${W(x + w + 7)} ${W(y + h)}H${W(x + w - 14)}M${W(x + w)} ${W(y + h + 7)}V${W(y + h - 14)}`, { stroke: rim, sw: 2.4 }));
  } else if (kind === 'parchment') {
    const wave = (a, b, v, s, down) => { const m = Math.max(2, Math.round(Math.abs(b - a) / 24)), st = (b - a) / m; return Array.from({ length: m }, (_, i) => { const o = (i % 2 ? 1 : -1) * s * (1 + (i % 3) * 0.5); return down ? `q${W(o)} ${W(st / 2)} 0 ${W(st)}` : `q${W(st / 2)} ${W(o)} ${W(st)} 0`; }).join(''); };
    const d = `M${W(x)} ${W(y)}${wave(x, x + w, y, 2.6)}${wave(y, y + h, x, 2.6, true)}${wave(x + w, x, y, 2.6)}${wave(y + h, y, x, 2.6, true)}Z`;
    els.push(...lift(t, x, y, w, h, 6), path(d, { fill: t.dark ? t.raised : '#fffaec', stroke: t.mix(t.paper, t.ink, 0.38), sw: 1.5 }), ...box);
  } else if (kind === 'ticket') {
    const q = 7, cy = y + (split || h / 2), cx = x + across;
    const d = across ? `M${W(x + R)} ${W(y)}H${W(cx - q)}A${q} ${q} 0 0 0 ${W(cx + q)} ${W(y)}H${W(x + w - R)}Q${W(x + w)} ${W(y)} ${W(x + w)} ${W(y + R)}V${W(y + h - R)}Q${W(x + w)} ${W(y + h)} ${W(x + w - R)} ${W(y + h)}H${W(cx + q)}A${q} ${q} 0 0 0 ${W(cx - q)} ${W(y + h)}H${W(x + R)}Q${W(x)} ${W(y + h)} ${W(x)} ${W(y + h - R)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}Z`
      : `M${W(x + R)} ${W(y)}H${W(x + w - R)}Q${W(x + w)} ${W(y)} ${W(x + w)} ${W(y + R)}V${W(cy - q)}A${q} ${q} 0 0 0 ${W(x + w)} ${W(cy + q)}V${W(y + h - R)}Q${W(x + w)} ${W(y + h)} ${W(x + w - R)} ${W(y + h)}H${W(x + R)}Q${W(x)} ${W(y + h)} ${W(x)} ${W(y + h - R)}V${W(cy + q)}A${q} ${q} 0 0 0 ${W(x)} ${W(cy - q)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}Z`;
    // The field ends where the holes begin.
    const f = across ? `M${W(x + R)} ${W(y)}H${W(cx - q)}A${q} ${q} 0 0 0 ${W(cx)} ${W(y + q)}V${W(y + h - q)}A${q} ${q} 0 0 0 ${W(cx - q)} ${W(y + h)}H${W(x + R)}Q${W(x)} ${W(y + h)} ${W(x)} ${W(y + h - R)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}Z`
      : `M${W(x + R)} ${W(y)}H${W(x + w - R)}Q${W(x + w)} ${W(y)} ${W(x + w)} ${W(y + R)}V${W(cy - q)}A${q} ${q} 0 0 0 ${W(x + w - q)} ${W(cy)}H${W(x + q)}A${q} ${q} 0 0 0 ${W(x)} ${W(cy - q)}V${W(y + R)}Q${W(x)} ${W(y)} ${W(x + R)} ${W(y)}Z`;
    els.push(...lift(t, x + 2, y + 2, w - 4, h - 4, R), path(d, { fill: t.raised, stroke: rim, sw: 1.5 }), ...(split || across ? [path(f, { fill }), path(across ? `M${W(cx)} ${W(y + 13)}V${W(y + h - 11)}` : `M${W(x + 13)} ${W(cy)}H${W(x + w - 11)}`, { stroke: rim, sw: 1.8, dash: '1 6' })] : []));
  } else if (kind === 'plaque') {
    els.push(...lift(t, x, y, w, h, 4), rect(x, y, w, h, R, { fill: t.raised, stroke: rim, sw: 1.4 }), ...box, rect(x - 6, y - 5, w + 12, 9, 2, { fill: rim }), rect(x - 6, y + h - 4, w + 12, 9, 2, { fill: rim }));
  } else if (kind === 'note') {
    els.push(...lift(t, x, y, w, h, 4), rect(x, y, w, h, R, { fill: t.raised, stroke: edge, sw: 1.3 }), ...box, { ...rect(x + w / 2 - 24, y - 8, 48, 16, 2, { fill: t.mix(t.paper, t.colour('gold'), 0.5), o: 0.9 }) });
  } else if (kind === 'photo') {
    els.push(...lift(t, x, y, w, h, 6), rect(x, y, w, h, R, { fill: t.raised, stroke: edge, sw: 1.2 }), ...box);
  } else if (kind === 'strata') {
    const g = y + h, wav = (up, s) => `M${W(x)} ${W(g - up)}q${W(w / 4)} ${W(-s)} ${W(w / 2)} 0t${W(w / 2)} 0V${W(g - R)}Q${W(x + w)} ${W(g)} ${W(x + w - R)} ${W(g)}H${W(x + R)}Q${W(x)} ${W(g)} ${W(x)} ${W(g - R)}Z`;
    els.push(...lift(t, x, y, w, h, R), rect(x, y, w, h, R, { fill: t.raised, stroke: edge, sw: 1.4 }), ...box, path(wav(18, 5), { fill: t.mix(t.raised, c, 0.32) }), path(wav(R * 0.7, 4), { fill: t.mix(t.raised, c, 0.6) }));
  } else if (kind === 'jersey') {
    els.push(...lift(t, x, y, w, h, R), rect(x, y, w, h, R, { fill: t.raised, stroke: rim, sw: 2.4 }), ...box, ...(split ? [path(`M${W(x)} ${W(y + split)}H${W(x + w)}`, { stroke: t.colour(hue), sw: 5 })] : []));
  } else els.push(...lift(t, x, y, w, h, R, 1.15), rect(x, y, w, h, R, { fill: t.raised, stroke: edge, sw: 1.6 }), ...box);
  return els;
}

const PAD = 15;
/** The words of a thing as they are set. A layout tries many sizes of pictures, but the words are the same in all. */
const settled = new Map();
function written(n, max, hero, big) {
  const key = `${n.label}\n${n.sub}\n${max}\n${hero}\n${big}`;
  if (settled.has(key)) return settled.get(key);
  const state = stateOf(n.sub), label = wrap(n.label, { max: hero ? 220 : max, grow: hero ? 260 : max + 45, size: big, weight: 700, lines: 3 }), sub = state ? gauge(state) : n.sub ? wrap(n.sub, { max: hero ? 230 : max + 12, size: 16.4, weight: 520, lines: 3 }) : null;
  if (settled.size > 600) settled.clear();
  settled.set(key, { state, label, sub });
  return settled.get(key);
}

/**
 * How large a thing is with its picture and its words, and where lines meet it: `up` above its middle.
 * @param n { label, sub, hue, pic }  @param size of the picture  @param lying the words stand beside the picture
 */
function measure(t, n, { size = 84, lying = false, max = 150, hero = false } = {}) {
  const disc = look(t).node === 'disc', big = hero ? 20 : 17.5;
  const { state, label, sub } = written(n, max, hero, big);
  const inner = label.h + (sub ? sub.h + (state ? 6 : 3) : 0), wide = Math.max(label.w, sub?.w || 0), r = size * 0.66;
  const strata = look(t).plate === 'strata' ? 12 : 0;
  const m = { label, sub, state, inner, wide, size, lying, disc, r, hero, up: 0 };
  if (lying) Object.assign(m, disc ? { w: r * 2 + 12 + wide, h: Math.max(r * 2, inner) } : { w: size + 26 + wide + PAD * 2 - 4, h: Math.max(size + 18, inner + 22) + strata * 0.6 });
  else if (disc) (m.w = Math.max(r * 2, wide + 8)), (m.h = r * 2 + 9 + inner), (m.up = m.h / 2 - r);
  else (m.w = Math.max(size + 46, wide + PAD * 2)), (m.h = size + 22 + inner + 20 + strata), (m.field = size + 22);
  return m;
}

/** The shapes of a thing around its middle. */
function face(scene, n) {
  const t = scene.theme, { m, hue } = n, pic = (x, y) => drawPic(scene, n.pic, x, y, m.size * (m.state?.grow || 1), { hue: t.colour(hue) }), els = [];
  const say = (x, y, a = 'middle') => [...words(m.label, x, y + m.label.h / 2, { a, fill: t.ink }), ...(m.state ? drawGauge(t, m.state, hue, x, y + m.label.h + 6 + m.sub.h / 2, a) : m.sub ? words(m.sub, x, y + m.label.h + 3 + m.sub.h / 2, { a, fill: t.soft }) : [])];
  if (m.lying && m.disc) return [...at(well(scene, hue, m.r), -m.w / 2 + m.r, 0), pic(-m.w / 2 + m.r, 0), ...say(-m.w / 2 + m.r * 2 + 12, -m.inner / 2, 'start')];
  if (m.lying) return [...plate(scene, -m.w / 2, -m.h / 2, m.w, m.h, hue, { across: m.size + 20 }), pic(-m.w / 2 + m.size / 2 + 10, 0), ...say(-m.w / 2 + m.size + 20 + PAD - 2, -m.inner / 2, 'start')];
  if (m.disc) return [...at(well(scene, hue, m.r), 0, -m.h / 2 + m.r), pic(0, -m.h / 2 + m.r), ...say(0, -m.h / 2 + m.r * 2 + 9)];
  els.push(...plate(scene, -m.w / 2, -m.h / 2, m.w, m.h, hue, { split: m.field }), pic(0, -m.h / 2 + m.field / 2 + 1), ...say(0, -m.h / 2 + m.field + 9));
  return els;
}
/** Shapes at another place. */
const at = (els, x, y) => (x || y ? [{ t: 'g', x: n1(x), y: n1(y), k: 1, els }] : els);

/** A small picture, by its own name or by one that a writer would use. */
const small = (scene, name, x, y, size, hue = 0) => drawPic(scene, picFor(name) || 'solid0', x, y, size, { hue: scene.theme.colour(hue) });

/** The same on a ground of its own. @param size of the ground */
function badge(scene, name, x, y, size, hue) {
  const t = scene.theme, r = size / 2;
  return [rect(x - r, y - r, size, size, size * 0.3, { fill: field(scene, hue) }), small(scene, name, x, y, size * 0.84, hue)];
}

/** A line between two things, in the manner of the world. @param on it is what the scene is about */
function connector(scene, points, hue, { on = true, dash = false, from = false, r = 16, wide: broad = 1 } = {}) {
  const t = scene.theme, kind = look(t).line, colour = on ? t.colour(hue) : t.mix(t.paper, t.colour(hue), 0.55), sw = (on ? 3.6 : 2.6) * broad, plain = (set = {}) => arrow(points, colour, { sw, from, r, dash: dash ? '2 7' : undefined, ...set });
  if (dash) return plain();
  if (kind === 'orbit') return plain({ dash: '1 8', sw: sw + 1.2 });
  if (kind === 'route') return plain({ dash: '10 7' });
  if (kind === 'crumbs') return plain({ dash: '1 9', sw: sw + 1.6 });
  if (kind === 'dashes') return plain({ dash: '14 7' });
  if (kind === 'circuit') return [...arrow(points, colour, { sw, from, r: 0.1 }), circle(points[0][0], points[0][1], 4.4, { fill: t.paper, stroke: colour, sw: 2.4 })];
  if (kind === 'pipe' || kind === 'vessel') {
    const lines = plain({ sw: (kind === 'vessel' ? 5 : 4) * broad }), wide = { ...lines[0], stroke: t.mix(t.paper, colour, on ? 0.3 : 0.2), sw: (kind === 'vessel' ? 13 : 11) * (broad > 1 ? 1.35 : broad) };
    return [wide, ...lines];
  }
  if (kind === 'bond') return [{ ...plain()[0], stroke: t.mix(t.paper, colour, 0.35), sw: 10 }, ...plain()];
  return plain();
}

/** The number of a scene, on a mark of its world. */
function numeral(scene, i, hue) {
  const t = scene.theme, fill = sheen(scene, hue, { deep: true }), rim = t.mix(t.paper, t.colour(hue), 0.5), kind = look(t).badge;
  const shape = {
    planet: () => [circle(0, 0, 19, { fill }), path('M-19 7C-33 16 -25 19 -8 14M19 -7C33 -16 25 -19 8 -14', { stroke: rim, sw: 3 })],
    drop: () => [path('M0 -25C9 -14 20 -8 20 4A20 20 0 0 1 -20 4C-20 -8 -9 -14 0 -25Z', { fill })],
    cell: () => [path(ring(22, (a) => Math.sin(a * 6) * 1.6), { fill: rim }), circle(0, 0, 18, { fill })],
    peak: () => [path('M-24 18L-8 -13Q0 -28 8 -13L24 18Q0 25 -24 18Z', { fill })],
    leaf: () => [path('M-20 4C-20 -14 -8 -21 21 -21C21 6 12 20 -6 20H-20Z', { fill })],
    cookie: () => [path(ring(20, (a) => Math.sin(a * 9) * 1.5, 72), { fill })],
    record: () => [circle(0, 0, 20.5, { fill }), circle(0, 0, 16.5, { fill: 'none', stroke: rim, sw: 1 })],
    shield: () => [path('M-19 -19Q0 -26 19 -19V3C19 14 9 20 0 24C-9 20 -19 14 -19 3Z', { fill })],
    seal: () => [path(ring(20, (a) => Math.sin(a * 12) * 1.7, 96), { fill }), circle(0, 0, 15.5, { fill: 'none', stroke: rim, sw: 1.2 })],
    wax: () => [path(ring(20, (a) => Math.sin(a * 5) * 1.7 + Math.sin(a * 3 + 1) * 1.4), { fill }), circle(0, 0, 15, { fill: 'none', stroke: rim, sw: 1.2 })],
    coin: () => [circle(0, 0, 20.5, { fill }), circle(0, 0, 16.5, { fill: 'none', stroke: rim, sw: 1.4, dash: '2 4' })],
    square: () => [rect(-19, -19, 38, 38, 9, { fill })],
    nut: () => [path(hexagon(22.5), { fill }), circle(0, 0, 15, { fill: 'none', stroke: rim, sw: 1.2 })],
    hexagon: () => [path(hexagon(22), { fill })],
    disc: () => [circle(0, 0, 19, { fill })],
  };
  return [...(shape[kind] || shape.disc)(), text(i, 0, kind === 'peak' ? 5 : 0, 19, { b: 720, fill: '#ffffff' })];
}

module.exports = { small, well, plate, measure, face, badge, connector, numeral, field, at, look, pictureOf };
