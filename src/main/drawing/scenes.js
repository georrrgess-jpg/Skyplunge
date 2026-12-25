'use strict';
// Kinds of diagrams that an explanation sets for its whole stage: steps up a stair or along
// a road, dates on a string of pictures, two things face to face, one figure as large as a wall.
// Which form it is depends on the words and the world, so two explanations rarely look alike.
const { entries, body, item, pair, list, keyOf } = require('./parse');
const { events } = require('./flows');
const { readFigure } = require('./charts');
const { chance } = require('./worlds');
const { drawPic, guessPic, heartOf } = require('./pics');
const { face, plate, well, numeral, connector, pictureOf, look } = require('./plates');
const { arrange, W, H, TOP, EDGE, LOW } = require('./stage');
const { route, sheen, rect, path, circle, text, words, wrap, widthOf } = require('./page');

const { FORMS } = require('./forms');
const { RULERS } = require('./ruler');
const { plot } = require('./plot');

const L = EDGE, R = W - EDGE, wide = R - L, B = H - LOW, high = B - TOP, n1 = (v) => Number(v.toFixed(1));
const small = (scene, i, hue, x, y, k = 0.72) => ({ t: 'g', x: n1(x), y: n1(y), k, els: numeral(scene, i, hue) });
/** The words of a thing: its name, and what is said about it. */
const said = (e, max, big = 18) => {
  const title = wrap(e.label, { max, grow: max + 12, size: big, weight: 700, lines: 3 }), sub = e.sub ? wrap(e.sub, { max, size: 14.5, weight: 520, lines: 5 }) : null;
  return { title, sub, h: title.h + (sub ? sub.h + 5 : 0), w: Math.max(title.w, sub?.w || 0) };
};
const write = (t, m, x, y, set = {}) => [...words(m.title, x, y + m.title.h / 2, { fill: t.ink, ...set }), ...(m.sub ? words(m.sub, x, y + m.title.h + 5 + m.sub.h / 2, { fill: t.soft, ...set }) : [])];
const cut = (m) => [m.title, m.sub].some((b) => b && /…$/.test(b.lines.at(-1)));

/** Tall cards side by side, each with its picture. */
function row(scene, all, { count = true, label, joined = true } = {}) {
  const t = scene.theme, n = all.length, gap = n > 4 ? 26 : 38, w = Math.min(270, (wide - gap * (n - 1)) / n), split = Math.min(210, w * 0.94), pic = Math.min(178, w * 0.8), m = all.map((e) => said(e, w - 28, n > 4 ? 16.5 : 19));
  const over = label ? 30 : 0, h = Math.max(split + 40 + over + Math.max(...m.map((q) => q.h)) + 8, Math.min(high * 0.86, w * 1.5));
  if (h > high || m.some(cut)) return false;
  const x0 = W / 2 - (n * w + (n - 1) * gap) / 2, y0 = TOP + (high - h) / 2;
  all.forEach((e, i) => {
    const x = x0 + i * (w + gap), cx = w / 2, room = h - split - over, top = split + over + Math.max(14, (room - m[i].h) / 2 - 4);
    if (joined && i + 1 < n) scene.item(`e:${i}`, { x: x + w, y: y0 + split / 2, enter: 'draw' }, connector(scene, [[3, 0], [gap - 3, 0]], e.hue)), scene.moves(`e:${i}`, `M0 0H${gap}`, { from: `s:${i}`, to: `s:${i + 1}`, at: i });
    scene.item(`s:${i}`, { x, y: y0, enter: 'pop' }, [...plate(scene, 0, 0, w, h, e.hue, { split }), drawPic(scene, e.pic, cx, split / 2 + 2, pic, { hue: t.colour(e.hue) }), ...(count ? [small(scene, i + 1, e.hue, 10, 8)] : []), ...(label && e.when ? [text(e.when, cx, split + 22, Math.min(22, (22 * (w - 24)) / widthOf(e.when, 22, 720)), { b: 720, fill: t.mix(t.word(e.hue), t.ink, 0.25) })] : []), ...write(t, m[i], cx, top)]);
  });
  return true;
}

/** Up a stair: every step stands higher than the one before. */
function stairs(scene, all) {
  const t = scene.theme, n = all.length, w = Math.min(290, wide / n), m = all.map((e) => said(e, w - 26, n > 4 ? 16.5 : n > 3 ? 18 : 21)), low = Math.max(...m.map((q) => q.h)) + (n > 3 ? 36 : 56), pic = Math.min(150, w * 0.68), up = Math.min(70, (high - low - pic - 6) / (n - 1));
  if (up < 24 || m.some(cut)) return false;
  const x0 = W / 2 - (n * w) / 2, base = B + 4;
  all.forEach((e, i) => {
    const h = low + up * i, y = base - h, c = t.colour(e.hue);
    scene.item(`s:${i}`, { x: x0 + i * w, y, enter: 'up' }, [
      path(`M3 ${h}V12Q3 0 15 0H${n1(w - 15)}Q${n1(w - 3)} 0 ${n1(w - 3)} 12V${h}Z`, { fill: t.raised, stroke: t.mix(t.line, c, 0.5), sw: 1.4 }), path(`M3 14V12Q3 0 15 0H${n1(w - 15)}Q${n1(w - 3)} 0 ${n1(w - 3)} 12V14Z`, { fill: sheen(scene, e.hue) }), ...write(t, m[i], w / 2, 28),
    ]);
    scene.item(`d:${i}`, { x: x0 + (i + 0.5) * w, y: y - pic / 2 + 2, enter: 'pop' }, [drawPic(scene, e.pic, 0, 0, pic, { hue: c }), small(scene, i + 1, e.hue, -w / 2 + 24, pic / 2 - 20)]);
    if (i + 1 < n) scene.moves(`d:${i}`, `M0 ${n1(pic / 2 - 8)}Q${n1(w / 2)} ${n1(-pic * 0.75)} ${n1(w)} ${n1(pic / 2 - 8 - up)}`, { from: `s:${i}`, to: `s:${i + 1}`, at: i });
  });
  return true;
}

/** Along a winding road, the words by turns above and below it. */
function road(scene, all, { label } = {}) {
  const t = scene.theme, n = all.length, step = (wide - 40) / n, max = Math.min(230, step * 1.62), r = Math.min(47, step * 0.42), m = all.map((e) => said(e, max, 17)), over = label ? 27 : 0;
  const tall = (k) => Math.max(0, ...m.filter((q, i) => i % 2 === k).map((q) => q.h)), wave = Math.min(34, (high - (r + 10 + over) * 2 - tall(0) - tall(1)) / 2);
  if (wave < 12 || m.some(cut)) return false;
  // Odd ones stand high and speak upwards, even ones low and speak downwards.
  const free = high - (wave * 2 + (r + 10 + over) * 2 + tall(0) + tall(1)), mid = TOP + free / 2 + tall(1) + over + 10 + r + wave, P = all.map((e, i) => [L + 20 + step * (i + 0.5), mid + (i % 2 ? -wave : wave)]);
  const way = P.slice(1).reduce((d, [x, y], i) => `${d}C${n1(P[i][0] + step / 2)} ${n1(P[i][1])} ${n1(x - step / 2)} ${n1(y)} ${n1(x)} ${n1(y)}`, `M${n1(-20)} ${n1(mid)}C${n1(L)} ${n1(mid)} ${n1(P[0][0] - step / 2)} ${n1(P[0][1])} ${n1(P[0][0])} ${n1(P[0][1])}`), last = P.at(-1), whole = `${way}C${n1(last[0] + step / 2)} ${n1(last[1])} ${n1(W - 30)} ${n1(mid)} ${W + 20} ${n1(mid)}`;
  scene.item('axis', { enter: 'draw' }, [path(whole, { stroke: t.mix(t.paper, t.ink, t.dark ? 0.2 : 0.16), sw: 34 }), path(whole, { stroke: t.mix(t.paper, t.ink, t.dark ? 0.32 : 0.28), sw: 28 }), path(whole, { stroke: t.mix(t.paper, t.colour('gold'), 0.75), sw: 2.6, dash: '12 12' })]);
  all.forEach((e, i) => {
    const [x, y] = P[i], above = i % 2 === 1, tx = Math.max(L - 14 + m[i].w / 2, Math.min(R + 14 - m[i].w / 2, x)) - x, top = above ? -r - 10 - m[i].h - over : r + 10;
    scene.item(`d:${i}`, { x, y, enter: 'pop' }, [circle(0, 0, r + 5, { fill: t.paper }), ...well(scene, e.hue, r), drawPic(scene, e.pic, 0, 0, r * 1.5, { hue: t.colour(e.hue) }), ...(label ? [] : [small(scene, i + 1, e.hue, -r * 0.8, above ? r * 0.78 : -r * 0.78, 0.66)])]);
    scene.item(`t:${i}`, { x: x + tx, y }, [...(label && e.when ? [text(e.when, 0, top + 11, 20, { b: 720, fill: t.word(e.hue) })] : []), ...write(t, m[i], 0, top + over)]);
    if (i + 1 < n) scene.moves(`d:${i}`, `M0 0C${n1(step / 2)} 0 ${n1(step / 2)} ${n1(P[i + 1][1] - y)} ${n1(step)} ${n1(P[i + 1][1] - y)}`, { from: `d:${i}`, to: `d:${i + 1}`, at: i });
  });
  return true;
}

/** Pictures on a string, one for each date. */
function line(scene, all) {
  const t = scene.theme, n = all.length, gap = 22, w = Math.min(238, (wide - gap * (n - 1)) / n), split = Math.min(150, w * 0.74), m = all.map((e) => said(e, w - 26, n > 4 ? 16 : 18)), h = split + 36 + Math.max(...m.map((q) => q.h)) + 22;
  if (h > high - 58 || m.some(cut)) return false;
  const x0 = W / 2 - (n * w + (n - 1) * gap) / 2, y0 = TOP + 22 + (high - 58 - h) / 3, sag = (x) => y0 + 26 * Math.sin((x / W) * Math.PI * 2 + 0.4);
  const cord = `M-20 ${n1(sag(-20))}${Array.from({ length: 25 }, (_, i) => `L${i * 40 + 20} ${n1(sag(i * 40 + 20))}`).join('')}`;
  scene.item('axis', { enter: 'draw' }, [path(cord, { stroke: t.edge, sw: 2.6 })]);
  all.forEach((e, i) => {
    const x = x0 + i * (w + gap) + w / 2, y = sag(x);
    scene.item(`s:${i}`, { x, y, enter: 'pop' }, [...plate(scene, -w / 2, 14, w, h, e.hue, { split }), drawPic(scene, e.pic, 0, 14 + split / 2, split * 0.84, { hue: t.colour(e.hue) }), rect(-5, -8, 10, 32, 3, { fill: t.colour(e.hue), stroke: t.paper, sw: 1.4 }), ...(e.when ? [text(e.when, 0, 14 + split + 21, Math.min(23, (23 * (w - 22)) / widthOf(e.when, 23, 720)), { b: 720, fill: t.mix(t.word(e.hue), t.ink, 0.25) })] : []), ...write(t, m[i], 0, 14 + split + 40)]);
    if (i + 1 < n) scene.moves(`s:${i}`, `M0 0L${n1(w + gap)} ${n1(sag(x + w + gap) - y)}`, { from: `s:${i}`, to: `s:${i + 1}`, at: i });
  });
  return true;
}

/** One word out of a whole sentence proves little about what it shows. */
const brief = (s) => !!s && s.split(/\s+/).length < 5;
/** What is called blue is shown in blue. */
const named = (s) => /^(?:red|blue|green|gold|teal|violet|pink|coral)$/.exec(String(s || '').toLowerCase())?.[0];
const dress = (scene, all, topic) => {
  const world = scene.theme.world;
  all.forEach((e, i) => {
    e.hue = e.color ?? named(e.label) ?? i % 8;
    e.pic = pictureOf(e.label, e.icon, world);
    // What is said about it, or what it all is about, may show more than a plain solid.
    if (/^solid/.test(e.pic)) e.pic = (brief(e.sub) && guessPic(e.sub, world)) || (topic && guessPic(topic, world)) || e.pic;
  });
};
/** The first form, in an order of their own for each explanation, that has room for all the words. */
const first = (forms, seed, ...args) => {
  const rnd = chance(seed), order = forms.map((f) => [rnd(), f]).sort((a, b) => a[0] - b[0]);
  return order.some(([, f]) => f(...args));
};

function steps(scene, lines, { seed }) {
  const { list: all } = entries(lines);
  if (all.length < 2 || all.length > 7) return false;
  dress(scene, all);
  return first(all.length > 5 ? [road] : all.length < 3 ? [row] : [row, stairs, road], seed, scene, all) || road(scene, all) || row(scene, all);
}

/** Things that nothing joins, side by side. */
function plain(scene, lines) {
  const { list: all } = entries(lines);
  if (all.length < 2 || all.length > 6) return false;
  dress(scene, all);
  return row(scene, all, { count: false, joined: false });
}

function timeline(scene, lines, { seed }) {
  const all = events(body(lines).rows);
  if (all.length < 2 || all.length > 7) return false;
  dress(scene, all);
  return first(all.length > 5 ? [road] : [road, line], seed, scene, all, { label: true }) || road(scene, all, { label: true }) || line(scene, all);
}

/** What comes round again: a ring with the thing itself in the middle. */
function cycle(scene, lines, { seed, topic = '', of = '' }) {
  const { list: all } = entries(lines), t = scene.theme;
  if (all.length > 2 && keyOf(all[0].label) === keyOf(all.at(-1).label)) all.pop();
  const n = all.length;
  if (n < 3 || n > 6) return false;
  dress(scene, all);
  const nodes = all.map((e, i) => ({ ...e, id: String(i) })), edges = nodes.map((q, i) => ({ id: `${i}`, a: q.id, b: String((i + 1) % n) })), at = arrange(t, nodes, edges, seed);
  if (at.name !== 'ring') return false;
  const box = nodes.reduce((b, q) => { const p = at.nodes.get(q.id); return [Math.min(b[0], p.x - q.m.w / 2), Math.min(b[1], p.y - q.m.h / 2), Math.max(b[2], p.x + q.m.w / 2), Math.max(b[3], p.y + q.m.h / 2)]; }, [0, 0, 0, 0]);
  const k = Math.min(1.35, (wide + 10) / (box[2] - box[0]), (high + 6) / (box[3] - box[1])), dx = W / 2 - ((box[0] + box[2]) / 2) * k, dy = TOP + high / 2 - ((box[1] + box[3]) / 2) * k;
  if (k < 0.72) return false;
  const put = (id, x, y, set, els) => { scene.item(id, { ...set, x: dx + x * k, y: dy + y * k }, els).k = n1(k * 1000) / 1000; };
  const r = at.middle, core = heartOf([topic, of], nodes.map((q) => q.pic), t.world);
  if (core && r) put('decor:middle', 0, 0, { enter: 'pop' }, [...well(scene, n % 8, r * 0.66), drawPic(scene, core, 0, 0, r)]);
  nodes.forEach((q, i) => {
    const l = at.edges.get(`${i}`);
    put(`e:${i}`, 0, 0, { enter: 'draw' }, connector(scene, l.points, q.hue)), scene.moves(`e:${i}`, route(l.points, 16), { from: `s:${i}`, to: `s:${(i + 1) % n}`, at: i });
  });
  for (const q of nodes) put(`s:${q.id}`, at.nodes.get(q.id).x, at.nodes.get(q.id).y, { enter: 'pop' }, face(scene, q));
  return true;
}

/** One or two figures that everything turns on, as large as they deserve, with what they are about. */
function kpi(scene, lines, { of = '' }) {
  const all = body(lines).rows.map((r) => readFigure(r.text)), t = scene.theme, n = all.length;
  if (!n || n > 2 || all.some((f) => !f?.value || f.trend.length > 1)) return false;
  dress(scene, all, of);
  const w = (wide - 30 * (n - 1)) / n, h = Math.min(high, n > 1 ? 360 : 330), y = TOP + (high - h) / 2;
  all.forEach((f, i) => {
    const across = n > 1 ? 0 : 330, split = n > 1 ? 150 : 0, left = across ? across + 40 : w / 2, a = across ? 'start' : 'middle', max = w - across - (across ? 80 : 50), size = Math.min(across ? 112 : 78, (max / widthOf(f.value, 100, 720)) * 100);
    const label = wrap(f.label, { max, size: across ? 25 : 21, weight: 680, lines: 2 }), sub = [f.delta, f.sub].filter(Boolean).join(', '), more = sub ? wrap(sub, { max, size: 16.5, weight: 520, lines: 2 }) : null, tall = size + label.h + (more ? more.h + 6 : 0), top = split + (h - split - tall) / 2;
    scene.item(`k:${f.label}`, { x: L + i * (w + 30), y, enter: 'pop' }, [...plate(scene, 0, 0, w, h, f.hue, { across, split }), drawPic(scene, f.pic, across ? across / 2 : w / 2, across ? h / 2 : split / 2, across ? 240 : 128, { hue: t.colour(f.hue) }), text(f.value, left, top + size * 0.46, size, { a, b: 720, fill: t.mix(t.word(f.hue), t.ink, 0.2) }), ...words(label, left, top + size + label.h / 2, { a, fill: t.ink }), ...(more ? words(more, left, top + size + label.h + 6 + more.h / 2, { a, fill: t.soft }) : [])]);
  });
  return true;
}

/** Two things face to face: what is compared stands between them. */
function versus(scene, lines) {
  const t = scene.theme, grid = body(lines, { keep: true }).rows.map(({ text: r }, i) => {
    if (!i) r = r.replace(/^\s*:\s*(?=[^\s:-])/, ''); // ": Blue, Red" has nothing over the first column
    if (r.includes('|')) return r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const [name, rest] = pair(r);
    return rest !== null ? [name, ...list(rest)] : list(r);
  }).filter((r) => !r.every((c) => /^:?-*:?$/.test(c)));
  if (grid.length < 2 || grid.length > 7) return false;
  if (grid[0].length === 2 && grid.slice(1).every((r) => r.length === 3)) grid[0].unshift('');
  if (grid.some((r) => r.length !== 3) || grid.slice(1).some((r) => /^(?:yes|no|x|✓|✗|-)?$/i.test(r[1]) || /^(?:yes|no|x|✓|✗|-)?$/i.test(r[2]))) return false;
  const [head, ...rows] = grid, sides = [head[1], head[2]].map((s, i) => { const it = item(s); return { ...it, hue: it.color ?? named(it.label) ?? i * 2, pic: pictureOf(it.label, it.icon, t.world) }; });
  if (sides.some((s) => !s.label)) return false;
  const half = (wide - 20) / 2, top = 126, mid = Math.min(150, Math.max(...rows.map((r) => widthOf(item(r[0]).label, 14.5, 680))) + 34), max = half - mid / 2 - 40, m = rows.map((r) => ({ name: wrap(item(r[0]).label, { max: mid - 22, size: 14.5, weight: 680, lines: 2 }), of: [1, 2].map((k) => wrap(item(r[k]).label, { max, size: rows.length > 4 ? 16 : 18, weight: 600, lines: 3 })) }));
  const need = m.map((q) => Math.max(q.name.h, ...q.of.map((b) => b.h)) + 20), sum = need.reduce((a, b) => a + b, 0), spare = (high - top - 10 - sum) / rows.length;
  if (spare < 0 || m.some((q) => q.of.some((b) => /…$/.test(b.lines.at(-1))))) return false;
  const more = Math.min(26, spare), h = top + 10 + sum + more * rows.length, y0 = TOP + (high - h) / 2;
  sides.forEach((s, i) => {
    const name = wrap(s.label, { max: half - 170, size: 26, weight: 720, lines: 2 }), px = i ? half - 72 : 72;
    scene.item(`s:${i}`, { x: L + i * (half + 20), y: y0, enter: 'pop' }, [...plate(scene, 0, 0, half, h, s.hue, { split: top }), drawPic(scene, s.pic, px, top / 2, 108, { hue: t.colour(s.hue) }), ...words(name, i ? half - 138 : 138, top / 2, { a: i ? 'end' : 'start', fill: t.ink })]);
  });
  let y = y0 + top + 5;
  m.forEach((q, i) => {
    const rh = need[i] + more, cy = rh / 2;
    scene.item(`r:${i}`, { x: W / 2, y, enter: 'up' }, [...(i ? [path(`M${n1(-half + 14)} 0H${n1(-mid / 2 - 14)}M${n1(mid / 2 + 14)} 0H${n1(half - 14)}`, { stroke: t.line, sw: 1.4 })] : []), rect(-mid / 2, cy - q.name.h / 2 - 8, mid, q.name.h + 16, Math.min(18, q.name.h / 2 + 8), { fill: t.solid }), ...words(q.name, 0, cy, { fill: t.onSolid }), ...words(q.of[0], -mid / 2 - 22, cy, { a: 'end', fill: t.ink }), ...words(q.of[1], mid / 2 + 22, cy, { a: 'start', fill: t.ink })]);
    y += rh;
  });
  scene.item('vs', { x: W / 2, y: y0 + top / 2, enter: 'pop' }, [circle(0, 0, 25, { fill: t.paper }), circle(0, 0, 21, { fill: t.solid }), text('vs', 0, -1, 17, { b: 720, fill: t.onSolid })]);
  return true;
}

/** A few things side by side, each with its picture and what there is to know of it. */
function cards(scene, lines) {
  const t = scene.theme, { about, rows } = body(lines, { meta: ['pick', 'best', 'winner'] });
  const all = rows.map((r) => {
    const [name, rest] = pair(r.text);
    return { ...item(name), things: rest === null ? [] : list(rest, rest.includes(';') ? /;/ : /,/).map((q) => item(q).label) };
  }), n = all.length;
  if (n < 2 || n > 4 || Object.keys(about).length || all.some((e) => !e.things.length || e.things.length > 5 || /^(?:[-+✓✔✗✘]|no\b|yes\b)/i.test(e.things.join('\n')))) return false;
  dress(scene, all);
  all.forEach((e) => (e.pic = /^solid/.test(e.pic) ? e.things.filter(brief).map((q) => guessPic(q, t.world)).find(Boolean) || e.pic : e.pic));
  const gap = 28, w = Math.min(330, (wide - gap * (n - 1)) / n), split = n > 3 ? 140 : 165, size = n > 3 ? 16 : 18;
  const m = all.map((e) => ({ title: wrap(e.label, { max: w - 36, size: n > 3 ? 20 : 23, weight: 720, lines: 2 }), things: e.things.map((q) => wrap(q, { max: w - 66, size, weight: 560, lines: 3 })) }));
  const h = Math.min(high, split + 34 + Math.max(...m.map((q) => q.title.h + q.things.reduce((a, b) => a + b.h + 13, 0))) + 16);
  if (m.some((q) => split + 30 + q.title.h + q.things.reduce((a, b) => a + b.h + 13, 0) > h || cut(q) || q.things.some((b) => /…$/.test(b.lines.at(-1))))) return false;
  const x0 = W / 2 - (n * w + (n - 1) * gap) / 2, y0 = TOP + (high - h) / 2;
  all.forEach((e, i) => {
    let y = split + 24 + m[i].title.h;
    const els = [...plate(scene, 0, 0, w, h, e.hue, { split }), drawPic(scene, e.pic, w / 2, split / 2 + 2, split * 0.86, { hue: t.colour(e.hue) }), ...words(m[i].title, w / 2, split + 16 + m[i].title.h / 2, { fill: t.ink })];
    for (const b of m[i].things) els.push(circle(30, y + 6 + size * 0.62, 4, { fill: t.colour(e.hue) }), ...words(b, 46, y + 6 + b.h / 2, { a: 'start', fill: t.ink })), (y += b.h + 13);
    scene.item(`s:${i}`, { x: x0 + i * (w + gap), y: y0, enter: 'pop' }, els);
  });
  return true;
}

module.exports = { SCENES: { steps, timeline, cycle, kpi, cards, table: versus, ...FORMS, ...RULERS, plot }, plain };
