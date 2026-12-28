'use strict';
// What a scene tells, shown where it happens: when the things it speaks of are parts of a
// picture that is known (the pump in the heat pump, the ribosome in the cell), the arrows run
// inside that picture instead of between signs of the parts. The model writes the same lines
// as ever. Names, words on the ways and what is not in the picture find their own free place.
const { figure, placeOf, candidates, routesOf, groundOf, softOf, FIGURES } = require('./figures');
const { path, rect, circle, text, words, wrap, lift, route, arrow } = require('./page');
const { drawPic, pictureOf } = require('./pics');
const { stream, halo } = require('./plates');
const { stateOf, gauge, drawGauge, toneOf } = require('./states');
const { body, item, pair } = require('./parse');
const { W, H, TOP, EDGE, LOW } = require('./stage');

const n1 = (v) => Number(v.toFixed(1)), B = H - LOW, AREA = { x0: 16, y0: TOP - 14, x1: W - 16, y1: H - 12 };
const SPOT = 8;
// By day these are bright. On dark paper the sun goes down over a landscape. The others have a dark ground of
// their own then, on which the things keep their full colours.
const NIGHT = new Set(['starlife', 'neuralnet', 'tides', 'gps', 'circulation', 'protein', 'immune', 'microwave', 'lock', 'chessboard']);

/** The picture in which most of these things have a place of their own. @returns { name, at: Map(id => [x, y] in the picture) } or null */
function settingFor(titles, nodes) {
  if (nodes.length < 2 || nodes.length > 10 || nodes.some((n) => /\?$/.test(n.label))) return null;
  let best = null;
  for (const name of new Set(titles.flatMap(candidates))) {
    if (name === 'chessboard' && titles.some((q) => /\b(?:fork|pin|skewer|attack|mate|sacrifice|promotion|gambit)\w*/i.test(q))) continue; // the board shows an opening, and in none of these things stand as they do there
    const at = new Map(), [w, h] = FIGURES[name], taken = [];
    for (const n of nodes) {
      const p = placeOf(name, n.label, true), q = p && [(p[0] / 100 - 0.5) * w, (p[1] / 100 - 0.5) * h];
      if (!q || taken.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 16)) continue;
      taken.push(q), at.set(n.id, q);
    }
    const out = nodes.length - at.size, sure = at.size / nodes.length;
    if (at.size < 2 || out > 2 || sure < 0.6) continue;
    const good = sure + (groundOf(name) === 'scene' ? 0.12 : 0); // one that was made to be a scene fills the stage better
    if (!best || good > best.good) best = { name, at, good };
  }
  return best;
}

const meets = (a, b, by = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + by) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + by);
const box = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });
const outside = (b) => Math.max(0, AREA.x0 - b.x) + Math.max(0, b.x + b.w - AREA.x1) + Math.max(0, AREA.y0 - b.y) + Math.max(0, b.y + b.h - AREA.y1);
const crosses = ([a, b], [c, d]) => { const s = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return s(a, b, c) !== s(a, b, d) && s(c, d, a) !== s(c, d, b); };

/** A way between two places: the one that the picture knows, else a bow. */
function way(name, a, b, k, at) {
  for (const p of routesOf(name)) {
    const near = (q, r) => Math.hypot(q[0] - r[0], q[1] - r[1]) < 46, ends = [p[0], p.at(-1)];
    const pts = near(ends[0], a) && near(ends[1], b) ? p : near(ends[1], a) && near(ends[0], b) && !p.oneway ? [...p].reverse() : null;
    if (pts) return (name !== 'raindrop' && (groundOf(name) || softOf(name)) ? smooth(pts) : pts).map(at); // light knows no curves
  }
  const [p, q] = [at(a), at(b)], dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1, bow = Math.min(54, d * 0.2), s = dx < 0 ? -1 : 1, c = [(p[0] + q[0]) / 2 + (dy / d) * bow * s, (p[1] + q[1]) / 2 - (dx / d) * bow * s];
  return Array.from({ length: 15 }, (_, i) => { const u = i / 14; return [0, 1].map((j) => (1 - u) ** 2 * p[j] + 2 * u * (1 - u) * c[j] + u * u * q[j]); });
}
/** A curve through all the points. */
function smooth(P) {
  const out = [P[0]];
  P.slice(1).forEach((q, i) => { const a = P[i - 1] || P[i], b = P[i], e = P[i + 2] || q; for (let k = 1; k <= 8; k++) { const u = k / 8; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (q[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * q[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * q[j] + e[j]) * u ** 3))); } });
  return out;
}
/** Dense points along a line, and the same line without what lies under the marks at its ends. */
const dense = (pts) => pts.slice(1).flatMap((b, i) => { const a = pts[i], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); return Array.from({ length: m }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / m, a[1] + ((b[1] - a[1]) * (k + 1)) / m]); });
function trimmed(pts, from, to) {
  const all = [pts[0], ...dense(pts)], a = all.findIndex((p) => Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) >= from), z = all.length - 1 - [...all].reverse().findIndex((p) => Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]) >= to);
  return a < 0 || z - a < 2 ? all : all.slice(a, z + 1);
}

/** The best free place for each label, one after the other and then again with all the others in their places. */
function settle(labels, still) {
  const cost = (l, c) => {
    const b = box(c.x, c.y, l.w, l.h);
    let sum = c.cost + outside(b) * 60;
    for (const s of still.boxes) if (s.of !== l.id) sum += meets(b, s, 4) * (s.k || 0.6);
    for (const w of still.ways) for (const p of w.points) if (p[0] > b.x - 4 && p[0] < b.x + b.w + 4 && p[1] > b.y - 4 && p[1] < b.y + b.h + 4) sum += w.id === l.way ? 3 : 16;
    const line = l.spot && lead(l, c);
    for (const o of labels) if (o !== l && o.at) {
      sum += meets(b, box(o.at.x, o.at.y, o.w, o.h), 8) * 3;
      const other = o.spot && lead(o, o.at);
      if (line && other && crosses(line, other)) sum += 260;
      if (other && through(other, b)) sum += 160;
      if (line && through(line, box(o.at.x, o.at.y, o.w, o.h))) sum += 160;
    }
    if (line) for (const s of still.boxes) if (s.of && s.of !== l.id && through(line, s)) sum += 90;
    if (line) for (const w of still.ways) for (let i = 3; i < w.points.length; i += 3) if (crosses(line, [w.points[i - 3], w.points[i]])) sum += 26;
    return sum;
  };
  for (let round = 0; round < 3; round++) for (const l of labels) {
    let best = null;
    for (const c of l.places) { const v = c.cost > (best?.v ?? Infinity) ? Infinity : cost(l, c); if (!best || v < best.v) best = { v, c }; }
    l.at = best.c;
  }
}
const rounded = (w, h, r) => `M${n1(-w / 2 + r)} ${n1(-h / 2)}h${n1(w - 2 * r)}q${n1(r)} 0 ${n1(r)} ${n1(r)}v${n1(h - 2 * r)}q0 ${n1(r)} ${n1(-r)} ${n1(r)}h${n1(2 * r - w)}q${n1(-r)} 0 ${n1(-r)} ${n1(-r)}v${n1(2 * r - h)}q0 ${n1(-r)} ${n1(r)} ${n1(-r)}Z`;
/** From the edge of a label to its place. */
function lead(l, c) {
  const [sx, sy] = l.spot, x = Math.max(c.x - l.w / 2 + 14, Math.min(c.x + l.w / 2 - 14, sx)), y = Math.max(c.y - l.h / 2, Math.min(c.y + l.h / 2, sy)), a = [Math.abs(sx - c.x) > l.w / 2 ? (sx > c.x ? c.x + l.w / 2 : c.x - l.w / 2) : x, y], d = Math.hypot(sx - a[0], sy - a[1]) || 1, stop = Math.max(0, d - SPOT);
  return [a, [a[0] + ((sx - a[0]) / d) * stop, a[1] + ((sy - a[1]) / d) * stop]];
}
const through = ([a, b], q) => Array.from({ length: 9 }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / 9, a[1] + ((b[1] - a[1]) * (i + 0.5)) / 9]).some(([x, y]) => x > q.x && x < q.x + q.w && y > q.y && y < q.y + q.h);

const DIRS = Array.from({ length: 20 }, (_, i) => (i / 20) * Math.PI * 2);
/** Around its place, near first. */
const rings = ([x, y], w, h, [cx, cy]) => [18, 36, 58, 86, 120, 170, 230].flatMap((r) => DIRS.map((a) => {
  const dx = Math.cos(a), dy = Math.sin(a), out = Math.min(w / 2 / (Math.abs(dx) || 1e-6), h / 2 / (Math.abs(dy) || 1e-6));
  // Names stand rather away from the middle, where the most is to be seen.
  const inward = Math.max(0, -((x - cx) * dx + (y - cy) * dy) / (Math.hypot(x - cx, y - cy) || 1));
  return { x: x + dx * (r + out), y: y + dy * (r + out), cost: r * 0.42 + inward * 26 + (Math.abs(dy) > 0.95 ? 0 : 4) };
}));
/** Beside a way, near its middle. */
const beside = (pts, w, h) => [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74].flatMap((f, i) => {
  const j = Math.max(1, Math.min(pts.length - 2, Math.round((pts.length - 1) * f))), [x, y] = pts[j], dx = pts[j + 1][0] - pts[j - 1][0], dy = pts[j + 1][1] - pts[j - 1][1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, off = Math.abs(nx) * (w / 2) + Math.abs(ny) * (h / 2);
  return [8, 22].flatMap((air, r) => [-1, 1].map((s) => ({ x: x + nx * (off + air) * s, y: y + ny * (off + air) * s, cost: i * 7 + r * 12 + (ny * s > 0 ? 5 : 0) })));
});

/** The picture itself, as large as the stage has room, on a ground of its own where it has one. @returns how to find a place in it */
function panel(scene, name) {
  const t = scene.theme, whole = !!groundOf(name), [fw, fh] = FIGURES[name], room = whole ? { w: W - 2 * EDGE + 34, h: B - TOP + 12 } : { w: W - 2 * EDGE - 150, h: B - TOP - 26 }, k = Math.min(1.9, room.w / fw, room.h / fh), cx = W / 2, cy = TOP + (B - TOP) / 2 + (whole ? 3 : 0), art = figure(scene, name);
  if (!whole) scene.item('decor:air', { x: cx, y: cy }, [halo(scene, 0, 0, Math.max(fw, fh) * k * 0.62, '#ffffff', t.dark ? 0.1 : 0.6)]);
  scene.item('figure', { x: cx, y: cy, enter: 'fade' }, [...(whole ? lift(t, (-fw * k) / 2, (-fh * k) / 2, fw * k, fh * k, 22, 0.8) : []), { t: 'g', x: 0, y: 0, k: Number(k.toFixed(4)), els: whole && t.dark && !NIGHT.has(name) ? [...art.els, rect(-fw / 2, -fh / 2, fw, fh, 0, { fill: '#0b0e2c', o: 0.27 })] : art.els, ...(whole ? { clip: rounded(fw, fh, 22 / k) } : {}) }]);
  return { k, cx, cy, at: ([x, y]) => [cx + x * k, cy + y * k] };
}

/**
 * @param all, upto { nodes, edges } of all scenes and of those so far  @param lit, fresh the ids of what this scene is about
 * @param sub what each thing is said to be by now  @returns false where there is no such picture
 */
function situated(scene, { titles, all, upto, lit, fresh, sub }) {
  const t = scene.theme, set = settingFor(titles, all.nodes);
  if (!set) return false;
  all.nodes.forEach((n, i) => ((n.hue = n.color ?? i % 8), (n.pic = pictureOf(n.label, n.icon, t.world))));
  const { k, cx, cy, at } = panel(scene, set.name);

  const known = upto.nodes.map((n) => ({ ...all.nodes.find((q) => q.id === n.id), sub: sub.get(n.id) })), spots = new Map(), insets = [], still = { boxes: [], ways: [] }, labels = [];
  // What the picture does not show stands beside it as a picture of its own.
  for (const n of all.nodes) {
    const p = set.at.get(n.id);
    if (p) { spots.set(n.id, at(p)); continue; }
    const kin = all.edges.filter((e) => e.a === n.id || e.b === n.id).map((e) => set.at.get(e.a === n.id ? e.b : e.a)).filter(Boolean).map(at)[0] || [cx, cy], r = 33, seats = [AREA.x0 + r + 26, AREA.x1 - r - 26].flatMap((x) => [0.12, 0.36, 0.6, 0.84].map((v) => [x, TOP + 10 + r + v * (B - TOP - 2 * r - 30)]));
    // The way to it is not to run past another place, as if it came from there.
    const others = [...set.at.values()].map(at).filter((q) => Math.hypot(q[0] - kin[0], q[1] - kin[1]) > 1);
    const price = (s) => Math.hypot(s[0] - kin[0], s[1] - kin[1]) + ([...set.at.values()].map(at).some((q) => Math.hypot(q[0] - s[0], q[1] - s[1]) < r + 34) ? 400 : [...set.at.values()].map(at).some((q) => Math.hypot(q[0] - s[0], q[1] - s[1]) < r + 90) ? 190 : 0) + (insets.some((q) => Math.hypot(q.p[0] - s[0], q.p[1] - s[1]) < r * 2 + 40) ? 900 : 0)
      + 220 * others.filter((q) => { const u = Math.max(0, Math.min(1, ((q[0] - kin[0]) * (s[0] - kin[0]) + (q[1] - kin[1]) * (s[1] - kin[1])) / ((s[0] - kin[0]) ** 2 + (s[1] - kin[1]) ** 2 || 1))); return Math.hypot(kin[0] + (s[0] - kin[0]) * u - q[0], kin[1] + (s[1] - kin[1]) * u - q[1]) < 40; }).length;
    const seat = seats.sort((a, b) => price(a) - price(b))[0];
    insets.push({ id: n.id, p: seat, r }), spots.set(n.id, seat);
  }
  const reachOf = (id) => insets.find((q) => q.id === id)?.r || (all.nodes[0].nr ? 12 : SPOT);
  for (const [id, p] of spots) if (known.some((n) => n.id === id)) still.boxes.push({ ...box(...p, reachOf(id) * 2 + 6, reachOf(id) * 2 + 6), of: id, k: 1.4 }, ...(reachOf(id) < 20 ? [{ ...box(...p, 62, 54), k: 0.02 }] : []));

  const ways = [];
  for (const e of upto.edges) {
    const a = spots.get(e.a), b = spots.get(e.b), raw = (id) => set.at.get(id) || [(spots.get(id)[0] - cx) / k, (spots.get(id)[1] - cy) / k];
    if (!a || !b) continue;
    const pts = trimmed(way(set.name, raw(e.a), raw(e.b), k, at), reachOf(e.a) + 5, reachOf(e.b) + 6), tone = toneOf(e.label), n = all.nodes.find((q) => q.id === e.a), on = fresh.has(e.id) || !lit.size;
    ways.push({ e, pts, on, hue: tone.hue ?? n.hue, wide: tone.k }), still.ways.push({ id: e.id, points: pts });
  }
  const pads = { w: 26, h: 14 };
  for (const n of known) {
    const p = spots.get(n.id), m = wrap(n.label, { max: 156, grow: 200, size: 18, weight: 700, lines: 2 }), state = stateOf(n.sub), s = state ? gauge(state) : n.sub ? wrap(n.sub, { max: 178, size: 17.4, weight: 520, lines: 2 }) : null, w = Math.max(m.w, s?.w || 0) + pads.w, h = m.h + (s ? s.h + 3 : 0) + pads.h, inset = insets.find((q) => q.id === n.id);
    const places = inset ? [1, -1].map((d) => ({ x: p[0], y: p[1] + d * (inset.r + h / 2 + 4), cost: d > 0 ? 0 : 20 })).map((c) => ({ ...c, x: Math.max(AREA.x0 + w / 2, Math.min(AREA.x1 - w / 2, c.x)) })) : rings(p, w, h, [cx, cy]);
    labels.push({ id: n.id, n, m, s, state, w, h, spot: inset ? null : p, places });
  }
  for (const w of ways) {
    if (!w.e.label || !w.on) continue; // what was told before keeps its way, and its words make room for what is told now
    const m = wrap(w.e.label, { max: 138, grow: 168, size: 17.4, weight: 640, lines: 2 });
    labels.push({ id: `l:${w.e.id}`, way: w.e.id, m, w: m.w + 16, h: m.h + 6, places: beside(w.pts, m.w + 16, m.h + 6), on: w.on, hue: w.hue });
  }
  settle(labels, still);

  for (const w of ways) {
    const c = w.on ? t.colour(w.hue) : t.mix(t.colour(w.hue), t.paper, 0.35), kw = Math.max(0.8, Math.min(1.5, w.wide)), line = arrow(w.pts, c, { sw: 3 * kw, from: w.e.both, r: 14, off: 0, size: 13 + 3 * kw });
    // On a picture a line needs a rim of paper to be seen everywhere.
    scene.item(`e:${w.e.id}`, { enter: 'draw' }, w.e.dash || !w.on ? [{ ...line[0], stroke: t.paper, sw: 6, o: 0.75 }, { ...line[0], sw: 2.8 * kw, ...(w.e.dash ? { dash: '2 8' } : {}) }, ...line.slice(1)]
      : [{ ...line[0], stroke: t.paper, sw: 13 * kw, o: 0.9 }, { ...line[0], stroke: t.mix(t.paper, c, 0.42), sw: 9 * kw }, ...stream(line[0].d, c, 5.6 * kw), ...line.slice(1).map((q) => ({ ...q, stroke: t.paper, sw: 2.4 })), ...line.slice(1)]);
    if (!w.e.plain) scene.moves(`e:${w.e.id}`, route(w.pts, 14), { from: `n:${w.e.a}`, to: `n:${w.e.b}`, at: 0 }), (scene.motion.at(-1).quiet = true);
  }
  for (const l of labels) {
    const { x, y } = l.at;
    if (l.way) {
      const w = l.on ? 1 : 0.75;
      scene.item(l.id, { x, y }, [rect(-l.w / 2, -l.h / 2, l.w, l.h, 9, { fill: t.paper, o: 0.88 }), ...words(l.m, 0, 0, { fill: w === 1 ? t.word(l.hue) : t.soft })]);
      continue;
    }
    const on = lit.has(l.id) || !lit.size, inset = insets.find((q) => q.id === l.id), hue = l.n.hue, c = t.colour(hue), p = spots.get(l.id), els = [], top = -l.h / 2 + pads.h / 2;
    const rel = ([u, v]) => `${n1(u - x)} ${n1(v - y)}`;
    if (on && lit.size && !inset) scene.item(`decor:lit:${l.id}`, { x: p[0], y: p[1] }, [halo(scene, 0, 0, 40, t.mix(c, '#ffffff', 0.55), 0.85)]);
    if (inset) els.push(circle(p[0] - x, p[1] - y + 3, inset.r + 2, { fill: t.shade, o: 0.12 }), circle(p[0] - x, p[1] - y, inset.r, { fill: t.raised, stroke: t.mix(t.paper, c, 0.6), sw: 2 }), drawPic(scene, l.n.pic, p[0] - x, p[1] - y, inset.r * 1.5, { hue: c }));
    else { const [a, b] = lead(l, l.at); els.push(path(`M${rel(a)}L${rel(b)}`, { stroke: t.paper, sw: 5 }), path(`M${rel(a)}L${rel(b)}`, { stroke: t.ink, sw: 1.7 }), circle(p[0] - x, p[1] - y, SPOT, { fill: t.paper }), ...(l.n.nr ? [circle(p[0] - x, p[1] - y, 12, { fill: t.chip(hue), stroke: t.paper, sw: 2 }), text(String(l.n.nr), p[0] - x, p[1] - y, 15, { b: 750, fill: '#ffffff' })] : [circle(p[0] - x, p[1] - y, SPOT - 2.6, { fill: t.chip(hue) })])); }
    els.push(...lift(t, -l.w / 2, -l.h / 2, l.w, l.h, 11), rect(-l.w / 2, -l.h / 2, l.w, l.h, 11, { fill: t.raised }), ...words(l.m, 0, top + l.m.h / 2, { fill: t.ink }), ...(l.state ? drawGauge(t, l.state, hue, 0, top + l.m.h + 3 + l.s.h / 2) : l.s ? words(l.s, 0, top + l.m.h + 3 + l.s.h / 2, { fill: t.soft }) : []));
    Object.assign(scene.item(`n:${l.id}`, { x, y, enter: 'pop' }, els), on ? {} : { dim: 0.84 });
  }
  return true;
}

/** Steps, rounds and layers whose every station has its place in one picture go through that picture. */
function told(scene, s, titles) {
  const nodes = body(s.lines).rows.map(({ text: l }) => { const [a, b] = pair(l.replace(/^\(?\d{1,2}[.)]\s+/, '')); return { ...item(a), ...(b ? { sub: item(b).label } : {}) }; }).filter((q) => q.label).map((q, i) => ({ ...q, id: `${i}`, nr: s.kind === 'steps' ? i + 1 : 0 }));
  const set = settingFor(titles, nodes);
  if (!set || set.at.size < nodes.length || nodes.length < 3 || nodes.length > 6) return false;
  const edges = nodes.map((n, i) => ({ id: `${i}`, a: n.id, b: nodes[(i + 1) % nodes.length].id })).slice(0, s.kind === 'cycle' ? nodes.length : s.kind === 'steps' ? -1 : 0), all = { nodes, edges };
  return situated(scene, { titles, all, upto: all, lit: new Set(), fresh: new Set(), sub: new Map(nodes.map((n) => [n.id, n.sub])) });
}

module.exports = { situated, told, panel, settingFor };
