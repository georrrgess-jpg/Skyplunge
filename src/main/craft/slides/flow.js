'use strict';
// Boxes and arrows from lines such as "Sensor -> Controller | every second". Boxes stand in columns by how far they are from the
// beginning; what leads back is drawn around the others.
const has = (x) => !!(x && String(x).trim());

/** @returns { nodes: [name], edges: [{ from, to, label }] } */
function read(items) {
  const nodes = [], edges = [], id = (n) => { const i = nodes.findIndex((x) => x.toLowerCase() === n.toLowerCase()); return i >= 0 ? i : nodes.push(n) - 1; };
  for (const { parts } of items) {
    const chain = parts[0].split(/\s*(?:-+>|→|=>)\s*/).filter(has).map((n) => id(n.trim()));
    for (let i = 1; i < chain.length; i++) if (chain[i] !== chain[i - 1]) edges.push({ from: chain[i - 1], to: chain[i], label: i === 1 ? parts[1] || '' : '' });
  }
  return { nodes, edges };
}

/** The column of each box; an edge that would lead in a circle is marked as going back. */
function layers({ nodes, edges }) {
  const state = nodes.map(() => 0), out = (i) => edges.filter((e) => e.from === i);
  const visit = (i) => { state[i] = 1; for (const e of out(i)) if (state[e.to] === 1) e.back = true; else if (!state[e.to]) visit(e.to); state[i] = 2; };
  nodes.forEach((_, i) => { if (!state[i] && !edges.some((e) => e.to === i)) visit(i); });
  nodes.forEach((_, i) => { if (!state[i]) visit(i); });
  const at = nodes.map(() => 0);
  for (let k = 0; k < nodes.length; k++) for (const e of edges) if (!e.back) at[e.to] = Math.max(at[e.to], at[e.from] + 1);
  const cols = [];
  nodes.forEach((_, i) => (cols[at[i]] ||= []).push(i));
  // Each column in the order of what leads to it, so that few lines cross.
  for (let turn = 0; turn < 3; turn++) for (let c = 1; c < cols.length; c++) {
    const mid = (i) => { const from = edges.filter((e) => e.to === i && !e.back).map((e) => cols[at[e.from]].indexOf(e.from) / Math.max(1, cols[at[e.from]].length - 1 || 1)); return from.length ? from.reduce((a, b) => a + b, 0) / from.length : 0.5; };
    cols[c].sort((a, b) => mid(a) - mid(b));
  }
  return { cols, at };
}

function flow(s, d, b, marks) {
  const g = read(d.items.filter((i) => has(i.parts[0]))), { cols, at } = layers(g), n = cols.length, back = g.edges.some((e) => e.back) ? 40 : 0;
  // An arrow that passes a column keeps a row of its own there, so that it does not run behind a box.
  const passes = [];
  for (const e of g.edges) if (!e.back) for (let c = at[e.from] + 1; c < at[e.to]; c++) { const id = `${e.from}>${e.to}>${c}`, near = cols[at[e.from]].indexOf(e.from) / Math.max(1, cols[at[e.from]].length - 1 || 1); passes.push(id); (e.via ||= []).push(id); cols[c].splice(near >= 0.5 && cols[at[e.from]].length > 1 ? cols[c].length : 0, 0, id); }
  const free = 26, slot = (i) => (typeof i === 'string' ? free : null), label = Math.max(0, ...g.edges.filter((e) => !e.back && has(e.label)).map((e) => s.measure([s.para(e.label)], { w: 90, size: 14, font: s.theme.body }).wide * (cols[at[e.from]].length > 1 || cols[at[e.to]].length > 1 ? 2 : 1) + 20)), gapX = Math.min(Math.max(46, Math.min(110, label)), (b.w - n * 92) / Math.max(1, n - 1)), w = Math.min(230, (b.w - gapX * (n - 1)) / n), gapY = 26, room = b.h - back;
  const h = Math.min(cols.every((c) => c.length === 1) ? 132 : 96, ...cols.map((c) => { const boxes = c.filter((i) => slot(i) === null).length; return (room - gapY * (c.length - 1) - free * (c.length - boxes)) / Math.max(1, boxes); })), lit = marks(d, g.nodes);
  const size = Math.min(...g.nodes.map((t) => s.fit([s.para(t)], { w: w - 24, h: h - 14, max: 24, min: 13, font: s.theme.body, b: true }).size)), wide = n * w + (n - 1) * gapX, x0 = b.x + (b.w - wide) * (n > 3 ? 0.5 : 0), box = {};
  cols.forEach((c, k) => { let y = b.y + (room - c.reduce((t, i) => t + (slot(i) ?? h), 0) - (c.length - 1) * gapY) / 2; for (const i of c) { box[i] = { x: x0 + k * (w + gapX), y }; y += (slot(i) ?? h) + gapY; } });
  const shapes = g.nodes.map((t, i) => { const first = !g.edges.some((e) => e.to === i && !e.back), on = lit === i || (lit < 0 && first); return { on, e: { t: 'shape', kind: s.theme.corner ? 'round' : 'rect', ...box[i], w, h, r: s.theme.corner, fill: s.color(on ? 'a1' : 'panel'), line: null, wide: 1, alt: '', role: 'node' } }; });
  for (const e of g.edges) {
    const A = box[e.from], B = box[e.to], from = shapes[e.from].e, to = shapes[e.to].e;
    if (e.back) { // around below
      const y = b.y + b.h - 8, x1 = A.x + w / 2, x2 = B.x + w / 2, left = Math.min(x1, x2), top = Math.min(A.y, B.y) + h;
      s.path(`M${x1 - left} ${A.y + h - top}V${y - top}H${x2 - left}V${B.y + h - top + 2}`, left, top, Math.max(1, Math.abs(x2 - x1)), y - top, { line: 'a2', wide: 2 });
      s.path('M0 8L6 0L12 8', x2 - 6, B.y + h + 1, 12, 8, { line: 'a2', wide: 2 });
      if (has(e.label)) s.text(e.label, { x: left + 10, y: y - 22, w: Math.abs(x2 - x1) - 20, h: 18, size: 14, color: 'soft', align: 'c', role: 'axis' });
      continue;
    }
    const x1 = A.x + w, y1 = A.y + h / 2, x2 = B.x, y2 = B.y + h / 2;
    if (e.via) { // from gap to gap, straight through the free rows
      const ys = e.via.map((i) => box[i].y + free / 2), stops = [[x1, y1]];
      ys.forEach((y, k) => { const mid = box[e.via[k]].x - gapX / 2; stops.push([mid, stops.at(-1)[1]], [mid, y]); });
      const end = x2 - gapX / 2;
      stops.push([end, ys.at(-1)], [end, y2], [x2 - 1, y2]);
      const top = Math.min(...stops.map((p) => p[1])), low = Math.max(...stops.map((p) => p[1]));
      s.path(stops.map(([x, y], k) => `${k ? 'L' : 'M'}${(x - x1).toFixed(1)} ${(y - top).toFixed(1)}`).join(''), x1, top, x2 - x1, Math.max(1, low - top), { line: 'soft', wide: 1.75 });
      s.path('M0 0L9 5L0 10Z', x2 - 9, y2 - 5, 9, 10, { fill: 'soft' });
    } else s.line(x1, y1, x2, y2, { color: 'soft', wide: 1.75, head: true, elbow: Math.abs(y1 - y2) > 1, from, to });
    if (has(e.label)) { const across = Math.abs(y1 - y2) > 1, lx = across ? x1 + gapX / 2 + 4 : x1 + 2, lw = across ? gapX / 2 - 6 : gapX - 12, m = s.measure([s.para(e.label)], { w: lw, size: 14, font: s.theme.body }); s.text(e.label, { x: lx, y: across ? (e.via ? y1 : y2) - m.h - 4 : y1 - m.h - 5, w: lw, h: m.h + 1, size: 14, color: 'soft', align: across ? 'l' : 'c', role: 'axis' }); }
  }
  shapes.forEach(({ e, on }, i) => { s.add(e); s.text(g.nodes[i], { x: box[i].x + 12, y: box[i].y, w: w - 24, h, size, b: true, color: on ? 'on' : 'ink', align: 'c', valign: 'm', role: 'node' }); });
}

module.exports = { flow, read, layers };
