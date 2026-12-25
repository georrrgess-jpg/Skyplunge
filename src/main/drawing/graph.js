'use strict';
// Flowcharts, state charts and maps of systems.
const { layered, pieces } = require('./layered');
const { choice } = require('./choice');
const { guessPic: guessIcon } = require('./pics');
const { badge, small } = require('./plates');
const { arrow, lift, route, rect, path, text, words, wrap, widthOf } = require('./page');

// "2 ?" is a place somebody is to fill in, no decision.
const ASKED = /^\d+\s*\?$/;
const YES = /^(?:yes|y|true|ok|okay|pass(?:ed)?|approved|success|valid|accepted|ja|oui|si|sí)$/i, NO = /^(?:no|n|false|fail(?:ed|s)?|rejected|declined|error|invalid|denied|nein|non)$/i;

const CODE = /[<>!=]=|\+\+|\+=|\w\(\)|\b[a-z]\w*\s?=\s?\S|\b[a-z]\s?[<>]\s?\d/;

/** How large a box must be for its words, and where they go in it. */
function measure(n, { net, tight }) {
  if (n.shape === 'choice') {
    const { w, h, label } = choice(n.label);
    return { label, w, h, textH: label.h };
  }
  // A box becomes wider than usual before a long word is cut in two.
  const max = tight ? 128 : net ? 140 : 168, grow = tight ? 190 : net ? 220 : 250;
  const label = wrap(n.label, { max, grow, size: 15, weight: n.shape === 'end' ? 680 : 640, lines: 6 });
  const sub = n.sub ? wrap(n.sub, { max: Math.max(max, label.w), grow, size: 12.5, weight: 520, lines: 4 }) : null;
  const w = Math.max(label.w, sub?.w || 0), h = label.h + (sub ? sub.h + 3 : 0);
  const lead = n.icon ? 50 : 0;
  return { label, sub, lead, w: Math.max(net ? 104 : 92, w + lead + (n.shape === 'end' ? 44 : 34)), h: Math.max(n.icon ? 58 : net ? 52 : 44, h + 24), textH: h };
}

/** A diamond with soft corners. */
function diamond(w, h, r = 9) {
  const a = w / 2, b = h / 2, d = Math.hypot(a, b), u = (a / d) * r, v = (b / d) * r;
  const f = (x) => x.toFixed(1);
  return `M${f(-u)} ${f(-b + v)}Q0 ${f(-b)} ${f(u)} ${f(-b + v)}L${f(a - u)} ${f(-v)}Q${f(a)} 0 ${f(a - u)} ${f(v)}L${f(u)} ${f(b - v)}Q0 ${f(b)} ${f(-u)} ${f(b - v)}L${f(-a + u)} ${f(v)}Q${f(-a)} 0 ${f(-a + u)} ${f(-v)}Z`;
}

function drawNode(scene, n, x, y) {
  const t = scene.theme, m = n.m, hue = n.hue, solid = n.shape === 'end';
  const back = n.color !== undefined ? t.deep(hue) : t.solid, ink = solid ? (n.color !== undefined ? '#ffffff' : t.onSolid) : t.ink, els = [];
  if (n.shape === 'choice') els.push(path(diamond(m.w, m.h), { fill: t.tint(hue, 1.35), stroke: t.rim(hue), sw: 1.6 }));
  else els.push(...lift(t, -m.w / 2, -m.h / 2, m.w, m.h, solid ? m.h / 2 : 13), rect(-m.w / 2, -m.h / 2, m.w, m.h, solid ? m.h / 2 : 13, solid ? { fill: back, ...(t.quiet && n.color === undefined && { stroke: t.rim(hue), sw: 1.4 }) } : { fill: t.mix(t.raised, t.colour(hue), t.dark ? 0.08 : 0.035), stroke: t.mix(t.line, t.colour(hue), 0.42), sw: 1.4 }));
  const cx = m.lead ? m.lead / 2 - 1 : 0;
  if (m.lead) {
    if (solid) els.push(small(scene, n.icon, -m.w / 2 + 31, 0, 30, hue));
    else els.push(...badge(scene, n.icon, -m.w / 2 + 30, 0, 42, hue));
  }
  const top = -m.textH / 2;
  els.push(...words(m.label, cx + (m.lead && !solid ? 3 : 0), top + m.label.h / 2, { fill: ink }));
  if (m.sub) els.push(...words(m.sub, cx + (m.lead && !solid ? 3 : 0), top + m.label.h + 3 + m.sub.h / 2, { fill: solid ? ink : t.soft, ...(solid ? { o: 0.85 } : {}) }));
  scene.item(`n:${n.id}`, { x, y, enter: 'pop' }, els);
}

/** The order of drawing follows the lines, so that a diagram grows from its beginning. */
function byDepth(nodes, edges) {
  const depth = new Map(nodes.map((n) => [n.id, 0]));
  for (let i = 0; i < nodes.length; i++) for (const e of edges) if (!e.back && depth.get(e.b) < depth.get(e.a) + 1 && depth.get(e.a) < nodes.length) depth.set(e.b, Math.min(nodes.length, depth.get(e.a) + 1));
  return depth;
}

/** One row after another, for a plain chain of steps that would become a very long line. */
function snake(nodes, edges, cols) {
  const colW = Math.max(...nodes.map((n) => n.m.w)) + 58, rows = Math.ceil(nodes.length / cols);
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(...nodes.slice(r * cols, (r + 1) * cols).map((n) => n.m.h)));
  const at = new Map(), lines = new Map();
  let y = 0;
  const mid = rowH.map((h) => ((y += h + 46), y - 46 - h / 2));
  nodes.forEach((n, i) => {
    const r = Math.floor(i / cols), c = r % 2 ? cols - 1 - (i % cols) : i % cols;
    at.set(n.id, { x: c * colW + colW / 2 - 29, y: mid[r] });
  });
  edges.forEach((e) => {
    const a = at.get(e.a), b = at.get(e.b), A = nodes.find((n) => n.id === e.a).m, B = nodes.find((n) => n.id === e.b).m;
    lines.set(e.id, { points: a.y === b.y ? [[a.x + (Math.sign(b.x - a.x) * A.w) / 2, a.y], [b.x - (Math.sign(b.x - a.x) * B.w) / 2, b.y]] : [[a.x, a.y + A.h / 2], [b.x, b.y - B.h / 2]], label: null });
  });
  return { nodes: at, edges: lines, groups: new Map(), w: cols * colW - 58, h: y - 46 };
}

/** The nodes in the order of the chain they form, or null when they are more than that. */
function chainOf(nodes, edges) {
  if (nodes.length < 5 || edges.length !== nodes.length - 1 || edges.some((e) => e.label)) return null;
  const next = new Map(edges.map((e) => [e.a, e.b])), ends = new Set(edges.map((e) => e.b));
  if (next.size !== edges.length || ends.size !== edges.length) return null;
  const out = [nodes.find((n) => !ends.has(n.id))];
  while (out.length <= nodes.length && out.at(-1) && next.has(out.at(-1).id)) out.push(nodes.find((n) => n.id === next.get(out.at(-1).id)));
  return out.length === nodes.length ? out : null;
}

/** Where in its top edge the name of a group stands, so that no line runs through it. */
function spotFor(g, b, best, w) {
  const cross = [];
  for (const { points } of best.edges.values()) {
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      if (Math.max(p[1], q[1]) < b.y + 8 || Math.min(p[1], q[1]) > b.y + 34) continue;
      if (Math.max(p[0], q[0]) > b.x && Math.min(p[0], q[0]) < b.x + b.w) cross.push([Math.min(p[0], q[0]) - b.x - 8, Math.max(p[0], q[0]) - b.x + 8]);
    }
  }
  const free = (x) => cross.every(([lo, hi]) => x + w < lo || x > hi);
  for (const x of [18, b.w - 18 - w, ...cross.map((c) => c[1]).sort((p, q) => p - q)]) if (x >= 18 && x + w <= b.w - 16 && free(x)) return x;
  return 18;
}

const RATIO = 1.45; // a pleasant shape for the whole
const oddity = (w, h) => Math.abs(Math.log(Math.max(w, 60) / Math.max(h, 60) / RATIO));
/** How much smaller than it is drawn it must become to fit on the board of an ordinary screen: 0 for not at all. */
const lost = (w, h) => Math.max(0, Math.log(Math.max((w + 68) / 1250, (h + 120) / 680)));

function place(nodes, edges, groups, theme, right) {
  // Pieces without a line between them are laid out one by one and then set side by side.
  const V = nodes.map((n) => ({ id: n.id, w: n.m.w, h: n.m.h, group: n.group, pointed: n.shape === 'choice' && !right }));
  const linked = edges.map((e) => ({ a: V.find((v) => v.id === e.a), b: V.find((v) => v.id === e.b) }));
  for (const g of groups) {
    const m = V.filter((v) => v.group === g.id);
    m.slice(1).forEach((v) => linked.push({ a: m[0], b: v }));
  }
  const parts = pieces(V, linked).map((set) => {
    const ids = new Set(set.map((v) => v.id));
    return layered({ nodes: set, edges: edges.filter((e) => ids.has(e.a)).map((e) => ({ id: e.id, a: e.a, b: e.b, ...(e.label ? { label: { w: e.room || Math.min(widthOf(e.label, 13, 640), 150) + 12, h: e.block.h + 8 } } : {}) })), groups: groups.filter((g) => set.some((v) => v.group === g.id)).map((g) => ({ id: g.id, w: widthOf(g.label, 13.5, 680) + 8, h: 24 })), right, gap: right ? 24 : 34 });
  });
  if (parts.length === 1) return parts[0];
  // Rows of pieces, about as wide as the whole should be.
  const area = parts.reduce((s, p) => s + (p.w + 44) * (p.h + 44), 0), limit = Math.max(Math.sqrt(area * RATIO) * 1.1, ...parts.map((p) => p.w));
  const out = { nodes: new Map(), edges: new Map(), groups: new Map(), w: 0, h: 0 };
  let x = 0, y = 0, row = 0;
  for (const p of parts) {
    if (x && x + p.w > limit) (x = 0), (y += row + 44), (row = 0);
    p.nodes.forEach((v, k) => out.nodes.set(k, { x: v.x + x, y: v.y + y }));
    p.groups.forEach((v, k) => out.groups.set(k, { ...v, x: v.x + x, y: v.y + y }));
    p.edges.forEach((v, k) => out.edges.set(k, { points: v.points.map(([a, b]) => [a + x, b + y]), label: v.label && { x: v.label.x + x, y: v.label.y + y } }));
    x += p.w + 44;
    row = Math.max(row, p.h);
    out.w = Math.max(out.w, x - 44);
    out.h = y + row;
  }
  return out;
}

/**
 * @param model { title, source, nodes, edges, groups, right }  @param net a map of a system: icons for everybody, groups in colour
 * @param growing more lines are coming  @param way whether it runs to the right on the board now, if it is there
 */
function graph(scene, model, { net = false, growing = false, way } = {}) {
  const t = scene.theme;
  const { nodes, edges, groups } = model;
  const count = (id, side) => edges.filter((e) => e[side] === id).length;
  const hueOf = new Map(groups.map((g, i) => [g.id, g.color ?? i]));
  // While lines still arrive nobody knows which boxes will be the ends.
  const flows = !net && !growing && edges.length >= 2 && nodes.some((n) => count(n.id, 'a') && count(n.id, 'b'));
  // What runs out in many places is no process with an end, but a thing with parts: none of them is more than the others.
  const spread = nodes.filter((n) => !count(n.id, 'a')).length > 3;
  // Where everything has an arrow leading to it, it starts with the first box.
  const first = nodes.every((n) => count(n.id, 'b')) ? nodes[0] : null;
  // In the steps of a program "Print" is no printer, and a picture beside "i = i + 1" says nothing.
  const coded = nodes.filter((n) => CODE.test(n.label)).length >= 2;
  for (const n of nodes) {
    n.shape ||= !net && ((/\?$/.test(n.label) && !ASKED.test(n.label)) || (count(n.id, 'a') > 1 && edges.filter((e) => e.a === n.id).every((e) => e.label))) ? 'choice' : flows && !spread && (n === first || !count(n.id, 'a') || !count(n.id, 'b')) ? 'end' : 'box';
    // Up to a dozen things are easier to tell apart by a picture; more of them need the room for words.
    if (!n.icon && !coded && n.shape !== 'choice' && (net || nodes.length <= 12)) (n.icon = guessIcon(n.label, t.world) || (n.sub && guessIcon(n.sub, t.world)) || null), (n.guessed = true);
    n.hue = n.color ?? (n.group ? hueOf.get(n.group) : n.shape === 'choice' ? (t.order[0] === 'gold' ? 1 : 'gold') : 0);
  }
  // Pictures for a few of them only, as with the names of people, would leave parcels beside the others.
  if (net && nodes.filter((n) => n.icon).length * 2 >= nodes.length) nodes.forEach((n) => (n.icon ||= 'box'));
  else if (net) nodes.forEach((n) => n.guessed && (n.icon = null));
  const tight = nodes.length > 18;
  nodes.forEach((n) => (n.m = measure(n, { net, tight })));
  edges.forEach((e) => e.label && (e.block = wrap(e.label, { max: 150, size: 13, weight: 640, lines: 2 })));

  // Both directions are tried, and the one that suits the board better wins. While it is being written it keeps its first one.
  const chain = groups.length || growing ? null : chainOf(nodes, edges);
  const ways = model.right !== undefined ? [model.right] : growing ? [way ?? false] : [false, true];
  const options = [];
  if (chain && model.right === undefined) {
    for (let cols = 3; cols <= Math.min(6, nodes.length); cols++) options.push(snake(chain, edges, cols));
  } else for (const right of ways) options.push({ ...place(nodes, edges, groups, t, right), right });
  // Downwards when in doubt, as diamonds look better there, and what is on the board already does not turn around for a trifle.
  const score = (o) => lost(o.w, o.h) * 1.5 + oddity(o.w, o.h) * 0.4 + (o.right ? 0.14 : 0) + (o.crossings || 0) * 0.02 + (way !== undefined && o.right !== undefined && o.right !== way ? 0.45 : 0);
  const best = options.map((o) => [score(o), o]).sort((a, b) => a[0] - b[0])[0][1];

  for (const g of groups) {
    const b = best.groups.get(g.id);
    if (!b) continue;
    const hue = hueOf.get(g.id);
    scene.item(`g:${g.id}`, { x: b.x, y: b.y }, [rect(0, 0, b.w, b.h, 18, { fill: t.tint(hue, t.dark ? 0.38 : 0.42), stroke: t.tint(hue, t.dark ? 1.5 : 2), sw: 1.3 }), text(g.label, spotFor(g, b, best, widthOf(g.label, 13.5, 680)), 21, 13.5, { a: 'start', b: 680, fill: t.word(hue) })]);
  }
  const depth = byDepth(nodes, edges), late = [];
  const things = [...nodes.map((n) => ({ at: depth.get(n.id), n })), ...edges.map((e) => ({ at: Math.min(depth.get(e.a), depth.get(e.b)) + 0.5, e }))].sort((a, b) => a.at - b.at);
  for (const { n, e } of things) {
    if (n) {
      const p = best.nodes.get(n.id);
      late.push(() => drawNode(scene, n, p.x, p.y));
      continue;
    }
    const line = best.edges.get(e.id);
    if (!line) continue;
    late.push(() => {
      scene.item(`e:${e.id}`, { enter: 'draw' }, arrow(line.points, t.edge, { dash: e.dash ? '2 6' : undefined, from: e.both, to: !e.plain }));
      if (!e.plain) scene.moves(`e:${e.id}`, route(line.points), { from: `n:${e.a}`, to: `n:${e.b}`, at: depth.get(e.a) });
      if (!line.label) return;
      const w = e.block.w + 14, h = e.block.h + 5;
      scene.item(`l:${e.id}`, { x: line.label.x, y: line.label.y }, [rect(-w / 2, -h / 2, w, h, h / 2.4, { fill: t.paper }), ...words(e.block, 0, 0, { fill: YES.test(e.label) ? t.good : NO.test(e.label) ? t.bad : t.soft })]);
    });
  }
  late.forEach((f) => f());
  return { title: model.title, sub: model.sub, source: model.source, w: best.w, h: best.h, right: best.right };
}

module.exports = { graph, diamond, place, chainOf, snake, byDepth };
