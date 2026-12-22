'use strict';
// An explanation in scenes. The model writes little:
//
//   | # Outside: cold air still holds heat
//   | Outside air @snow -> Evaporator @wind: heat
//   | say Even cold air holds some heat, and the evaporator soaks it up.
//   | # bar What it costs in a year        a scene can be any other kind of diagram
//   | Gas: $1,400
//
// All scenes without a kind share one picture. It grows from scene to scene: what was
// there stays and moves over, what is new comes in, and what the scene is about is lit.
const { KIND, keyOf, item, strip } = require('./parse');
const { readGraph } = require('./read-graph');
const { guessIcon } = require('./icons');
const { place, chainOf, byDepth, diamond } = require('./graph');
const { bare } = require('./index');
const { makeTheme } = require('./theme');
const { Scene, toSvg } = require('./scene');
const { speakable } = require('../voice');
const { lift, sheen, arrow, route, icon, rect, path, circle, text, words, wrap } = require('./page');

const W = 960, H = 540, TOP = 92, EDGE = 44, MOST = 12, SAY = 420;
const own = new Set(['bar', 'line', 'area', 'stacked', 'pie', 'donut', 'scatter', 'table', 'timeline', 'steps', 'cycle', 'pyramid', 'funnel', 'venn', 'matrix', 'swot', 'progress', 'kpi', 'sankey', 'heat', 'sparks', 'cards', 'decide', 'layers', 'before', 'calc', 'formula', 'code', 'shot', 'parts', 'tree', 'mind', 'sequence', 'gantt', 'info']);

/** "bar What it costs" is a chart, "Parts of the engine" is a title. */
function heading(s) {
  const m = /^([a-z]+)\s+(\S.*)$/.exec(s), kind = m && KIND.get(m[1]);
  return kind && own.has(kind) && !/^(?:of|for|in|by|and|to|the|a|an|is|are)\b/.test(m[2]) ? { kind, title: m[2] } : { kind: null, title: s };
}

class Story {
  constructor(title = '') {
    this.title = strip(title);
    this.scenes = [];
    this.problems = [];
  }

  /** Takes a line of the model's. */
  add(line) {
    const raw = String(line).replace(/\s+$/, ''), t = raw.trim();
    const head = /^#{1,3}\s*(\S.*)$/.exec(t), last = this.scenes.at(-1);
    if (head && !(last?.kind === 'code' && !last.say)) {
      if (this.scenes.length >= MOST) return void (this.full ||= this.problems.push(`only the first ${MOST} scenes are shown`));
      const h = heading(strip(head[1].replace(/^\d{1,2}[.)]\s+/, '')));
      this.scenes.push({ ...h, title: item(h.title).label, lines: [], say: '' });
      return;
    }
    if (this.full) return;
    const said = /^say\b:?\s*(\S.*)$/i.exec(t);
    if (!last) {
      if (!t) return;
      this.scenes.push({ kind: null, title: '', lines: [], say: '' });
    }
    const s = this.scenes.at(-1);
    if (said) s.say = `${s.say} ${strip(said[1])}`.trim().slice(0, SAY);
    else if (t || s.kind === 'code') s.lines.push(raw);
  }

  /** Is everything of a scene there? Only the last one may still be written. */
  ready(i, over) {
    return i < this.scenes.length - (over ? 0 : 1);
  }

  /** What is said, without signs. Where nothing was written it is the title. */
  spoken(i) {
    const s = this.scenes[i];
    return s ? speakable((s.say || s.title).replace(/\*+/g, '')) : '';
  }

  /** All the lines, as the model wrote them. */
  source() {
    return [`explain ${this.title}`, ...this.scenes.flatMap((s) => [`| # ${s.kind ? `${s.kind} ` : ''}${s.title}`, ...s.lines.map((l) => `| ${l}`), ...(s.say ? [`| say ${s.say}`] : [])])].join('\n');
  }

  /** @returns { scene, svg, problems, parts: [{ name, ids }] } what is on the board during scene i */
  frame(i, { dark = false, accent, picture, values, still = false } = {}) {
    const s = this.scenes[i], theme = makeTheme({ dark, accent }), scene = new Scene(theme), problems = [], t = theme;
    let drawn = false;
    if (s.kind) {
      try {
        this.other(scene, s, { picture, values, still, problems });
        drawn = true;
      } catch (e) {
        problems.push(e.message);
      }
    }
    if (!drawn) this.shared(scene, i);
    const body = scene.items.splice(0), hue = i % 8;
    // What it is all about, and what this scene is about.
    const n = this.scenes.length > 1 || i ? i + 1 : 0, big = wrap(s.title || this.title, { max: W - EDGE * 2 - 60, size: 27, weight: 850, lines: 1 }), left = n ? 54 : 0;
    if (n) scene.item('number', { x: EDGE + 19, y: 52, enter: 'pop' }, [circle(0, 0, 19, { fill: sheen(scene, hue, { deep: true }) }), text(n, 0, 0, 19, { b: 850, fill: '#ffffff' })]);
    if (this.title && s.title) scene.item('about', { x: EDGE + left, y: 34 }, words(wrap(this.title, { max: W - EDGE * 2 - 60, size: 13.5, weight: 700, lines: 1 }), 0, 0, { a: 'start', fill: t.soft }));
    scene.item(`title:${i}`, { x: EDGE + left, y: this.title && s.title ? 60 : 52 }, words(big, 0, 0, { a: 'start', fill: t.ink }));
    scene.items.push(...body);
    const page = { w: W, h: H, paper: t.paper, title: s.title || this.title, items: scene.items, fills: scene.fills, ...(scene.motion.length ? { motion: scene.motion, loop: true } : {}) };
    return { scene: page, svg: toSvg(page), problems, parts: this.parts(page, s) };
  }

  /** A scene that is a diagram of another kind, as large as fits. */
  other(scene, s, options) {
    const made = bare(s.kind, scene.theme, s.lines, options), room = { w: W - EDGE * 2, h: H - TOP - 34 }, k = Math.min(1.5, room.w / made.w, room.h / made.h);
    const dx = (W - made.w * k) / 2, dy = TOP + (room.h - made.h * k) / 2;
    for (const it of made.scene.items) {
      it.x = Number((dx + it.x * k).toFixed(2));
      it.y = Number((dy + it.y * k).toFixed(2));
      it.k = Number(((it.k || 1) * k).toFixed(4));
    }
    scene.items.push(...made.scene.items);
    scene.motion.push(...made.scene.motion);
    Object.assign(scene.fills, made.scene.fills);
  }

  /** The picture that all plain scenes share. */
  shared(scene, i) {
    const t = scene.theme, plain = this.scenes.map((s, k) => ({ s, k })).filter(({ s }) => !s.kind);
    const all = readGraph(plain.flatMap(({ s }) => s.lines)), upto = readGraph(plain.filter(({ k }) => k <= i).flatMap(({ s }) => s.lines)), now = readGraph(this.scenes[i].kind ? [] : this.scenes[i].lines);
    const known = new Set(upto.nodes.map((n) => n.id)), lit = new Set(now.nodes.map((n) => n.id)), fresh = new Set(now.edges.map((e) => e.id)), drawn = new Set(upto.edges.map((e) => e.id));
    if (!known.size) return this.words(scene, i);
    all.nodes.forEach((n, k) => {
      n.icon ||= guessIcon(n.label) || null;
      delete n.group;
      n.shape = /\?$/.test(n.label) ? 'choice' : 'box';
      n.hue = n.color ?? k % 8;
      n.m = tile(n);
    });
    all.edges.forEach((e) => e.label && (e.block = wrap(e.label, { max: 130, size: 14.5, weight: 750, lines: 2 })));
    const at = ring(all.nodes, all.edges) || best(all.nodes, all.edges, t), P = (id) => at.nodes.get(id);
    // The camera: everything so far when it can be read from there, else what this scene is about.
    const bounds = (ids) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity], take = (x0, y0, x1, y1) => ((b[0] = Math.min(b[0], x0)), (b[1] = Math.min(b[1], y0)), (b[2] = Math.max(b[2], x1)), (b[3] = Math.max(b[3], y1)));
      for (const n of all.nodes) if (ids.has(n.id)) take(P(n.id).x - n.m.w / 2, P(n.id).y - n.m.h / 2, P(n.id).x + n.m.w / 2, P(n.id).y + n.m.h / 2);
      for (const e of all.edges) if (drawn.has(e.id) && ids.has(e.a) && ids.has(e.b)) {
        const l = at.edges.get(e.id);
        l?.points.forEach(([x, y]) => take(x - 6, y - 6, x + 6, y + 6));
        if (l?.label) take(l.label.x - e.block.w / 2 - 8, l.label.y - 14, l.label.x + e.block.w / 2 + 8, l.label.y + 14);
      }
      return b;
    };
    const room = { w: W - EDGE * 2, h: H - TOP - 40 }, zoom = ([x0, y0, x1, y1]) => Math.min(1.35, room.w / (x1 - x0), room.h / (y1 - y0));
    let view = bounds(known);
    if (zoom(view) < 0.72 && lit.size) {
      const near = bounds(lit);
      if (zoom(near) > zoom(view) * 1.15) view = near;
    }
    const k = Number(zoom(view).toFixed(4)), dx = W / 2 - ((view[0] + view[2]) / 2) * k, dy = TOP + room.h / 2 - ((view[1] + view[3]) / 2) * k;
    // A scene about nothing new looks back at the whole.
    const quiet = (on) => (lit.size && !on ? { dim: 0.36 } : {}), put = (id, x, y, set, els) => Object.assign(scene.item(id, { ...set, x: dx + x * k, y: dy + y * k }, els), { k });
    const inside = (x, y) => dx + x * k > 4 && dx + x * k < W - 4 && dy + y * k > TOP - 22 && dy + y * k < H - 4;
    const depth = byDepth(all.nodes, all.edges);
    for (const e of all.edges) {
      const l = at.edges.get(e.id);
      if (!drawn.has(e.id) || !l || !(inside(P(e.a).x, P(e.a).y) || inside(P(e.b).x, P(e.b).y))) continue;
      const on = fresh.has(e.id) || !lit.size, look = { enter: 'draw' }, hue = all.nodes.find((n) => n.id === e.a).hue;
      Object.assign(put(`e:${e.id}`, 0, 0, look, arrow(l.points, on ? t.colour(hue) : t.edge, { sw: on ? 3.2 : 2, dash: e.dash ? '2 7' : undefined, from: e.both, r: 16 })), quiet(on));
      if (on && !e.plain) scene.moves(`e:${e.id}`, route(l.points, 16), { from: `n:${e.a}`, to: `n:${e.b}`, at: depth.get(e.a) });
      // It lies on its line, so it is paler rather than half clear.
      if (l.label) put(`l:${e.id}`, l.label.x, l.label.y, {}, [rect(-e.block.w / 2 - 8, -e.block.h / 2 - 3, e.block.w + 16, e.block.h + 6, 11, { fill: t.paper }), ...words(e.block, 0, 0, { fill: on ? t.word(hue) : t.mix(t.paper, t.soft, 0.45) })]);
    }
    for (const n of all.nodes) if (known.has(n.id) && inside(P(n.id).x, P(n.id).y)) Object.assign(put(`n:${n.id}`, P(n.id).x, P(n.id).y, { enter: 'pop' }, face(scene, n)), quiet(lit.has(n.id)));
  }

  /** Nothing to draw: the title itself, large. */
  words(scene, i) {
    const t = scene.theme, m = wrap(this.scenes[i].title || this.title, { max: 720, size: 46, weight: 850, lines: 3, lead: 1.2 }), sign = guessIcon(this.scenes[i].title) || guessIcon(this.title);
    if (sign) scene.item('sign', { x: W / 2, y: H / 2 - m.h / 2 - 40, enter: 'pop' }, [rect(-39, -39, 78, 78, 24, { fill: sheen(scene, i % 8) }), icon(sign, 0, 0, 44, '#ffffff', { sw: 1.9 })]);
    scene.item('words', { x: W / 2, y: H / 2 + (sign ? 50 : 20), enter: 'fade' }, words(m, 0, 0, { fill: scene.gradient('big', [t.word(i % 8), t.word((i + 2) % 8)]) }));
  }

  /** What can be pointed at, by the name that stands on it. */
  parts(page, s) {
    const out = new Map();
    for (const it of page.items) {
      if (/^(?:title|number|about|sheet|signs|hint|scale|words|grid|key:|l:\d|knob:)/.test(it.id)) continue;
      const name = it.els.filter((e) => e.t === 'text').map((e) => e.v).join(' ').replace(/\u00ad|-(?= )/g, '').trim(), tail = keyOf(it.id.slice(it.id.indexOf(':') + 1));
      const key = s.kind ? keyOf(name) : it.id.startsWith('n:') ? tail : keyOf(name);
      if (!key || key.length > 60 || !/\p{L}{2}|\p{L}\d?$/u.test(key)) continue;
      if (!out.has(key)) out.set(key, { name: it.id.startsWith('n:') && !s.kind ? this.nameOf(tail) || name : name, ids: [] });
      out.get(key).ids.push(it.id);
    }
    // The bar of "Gas" is as much Gas as the word under it.
    for (const [key, p] of out) for (const it of page.items) if (!p.ids.includes(it.id) && it.id.includes(':') && keyOf(it.id.slice(it.id.indexOf(':') + 1)) === key) p.ids.push(it.id);
    return [...out.values()];
  }

  nameOf(key) {
    for (const s of this.scenes) for (const n of s.kind ? [] : readGraph(s.lines).nodes) if (n.id === key) return n.label;
    return '';
  }
}

// --- the shared picture ---------------------------------------------------------
/** A part is a card with a large picture on it. */
function tile(n) {
  if (n.shape === 'choice') {
    const label = wrap(n.label, { max: 120, size: 16, weight: 800, lines: 4 });
    return { label, w: Math.max(150, label.w * 1.7), h: Math.max(96, label.h * 2.1) };
  }
  const label = wrap(n.label, { max: 150, grow: 190, size: 17, weight: 800, lines: 3 }), sub = n.sub ? wrap(n.sub, { max: 160, size: 13, weight: 600, lines: 3 }) : null;
  const inner = label.h + (sub ? sub.h + 3 : 0);
  return { label, sub, inner, w: Math.max(128, label.w + 34, (sub?.w || 0) + 34), h: inner + (n.icon ? 96 : 40) };
}

function face(scene, n) {
  const t = scene.theme, { m, hue } = n;
  if (n.shape === 'choice') return [path(diamond(m.w, m.h, 12), { fill: t.tint(hue, 1.35), stroke: t.rim(hue), sw: 1.8 }), ...words(m.label, 0, 0, { fill: t.ink })];
  const top = n.icon ? -m.h / 2 + 82 : -m.inner / 2;
  return [
    ...lift(t, -m.w / 2, -m.h / 2, m.w, m.h, 20, 1.15), rect(-m.w / 2, -m.h / 2, m.w, m.h, 20, { fill: t.raised, stroke: t.mix(t.line, t.colour(hue), 0.4), sw: 1.6 }),
    ...(n.icon ? [rect(-29, -m.h / 2 + 15, 58, 58, 18, { fill: sheen(scene, hue) }), icon(n.icon, 0, -m.h / 2 + 44, 33, '#ffffff', { sw: 1.9 })] : [rect(-m.w / 2 + 12, m.h / 2 - 7, m.w - 24, 3.5, 1.7, { fill: t.colour(hue) })]),
    ...words(m.label, 0, top + m.label.h / 2, { fill: t.ink }), ...(m.sub ? words(m.sub, 0, top + m.label.h + 3 + m.sub.h / 2, { fill: t.soft }) : []),
  ];
}

/** Things that lead round to where they began stand in a ring. */
function ring(nodes, edges) {
  const n = nodes.length;
  if (n < 3 || n > 8 || edges.length !== n) return null;
  const next = new Map(edges.map((e) => [e.a, e]));
  if (next.size !== n) return null;
  const order = [nodes[0]];
  while (order.length < n) {
    const to = nodes.find((q) => q.id === next.get(order.at(-1).id)?.b);
    if (!to || order.includes(to)) return null;
    order.push(to);
  }
  if (next.get(order.at(-1).id).b !== nodes[0].id) return null;
  const w = Math.max(...nodes.map((q) => q.m.w)), h = Math.max(...nodes.map((q) => q.m.h)), lw = Math.max(0, ...edges.map((e) => e.block?.w || 0));
  const RX = Math.max(230, (n * (w + 50 + lw * 0.5)) / 6.2), RY = Math.max(140, (n * (h + 40)) / 7), at = new Map(), lines = new Map();
  order.forEach((q, i) => at.set(q.id, { x: RX * Math.sin((i / n) * 2 * Math.PI), y: -RY * Math.cos((i / n) * 2 * Math.PI) }));
  for (const [i, q] of order.entries()) {
    const e = next.get(q.id), pts = Array.from({ length: 41 }, (_, k) => ((i + k / 40) / n) * 2 * Math.PI).map((a) => [RX * Math.sin(a), -RY * Math.cos(a)]);
    const out = (p, node) => Math.abs(p[0] - at.get(node.id).x) > node.m.w / 2 + 9 || Math.abs(p[1] - at.get(node.id).y) > node.m.h / 2 + 9;
    const free = pts.filter((p) => out(p, q) && out(p, order[(i + 1) % n]));
    if (free.length < 5) return null; // no room for a line between them
    const mid = free[Math.floor(free.length / 2)], d = Math.hypot(mid[0] / RX, mid[1] / RY) || 1;
    lines.set(e.id, { points: free, label: e.block ? { x: mid[0] + (mid[0] / RX / d) * (Math.abs(mid[0]) > RX * 0.5 ? e.block.w / 2 + 14 : 0), y: mid[1] + (Math.abs(mid[0]) > RX * 0.5 ? 0 : Math.sign(mid[1]) * 20) } : null });
  }
  return { nodes: at, edges: lines };
}

/** A long chain runs to and fro in rows. */
function fold(nodes, edges) {
  const chain = chainOf(nodes, edges.map((e) => ({ ...e, label: '' })));
  if (!chain) return null;
  const cols = nodes.length > 8 ? 4 : 3, step = Math.max(...nodes.map((n) => n.m.w)) + 56 + Math.max(0, ...edges.map((e) => e.block?.w || 0)), tall = Math.max(...nodes.map((n) => n.m.h)), down = tall + (edges.some((e) => e.block) ? 76 : 54);
  const at = new Map(chain.map((n, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    return [n.id, { x: (r % 2 ? cols - 1 - c : c) * step, y: r * down }];
  }));
  const lines = new Map(edges.map((e) => {
    const a = at.get(e.a), b = at.get(e.b), A = nodes.find((n) => n.id === e.a).m, B = nodes.find((n) => n.id === e.b).m, s = Math.sign(b.x - a.x);
    return [e.id, { points: s ? [[a.x + (s * A.w) / 2, a.y], [b.x - (s * B.w) / 2, b.y]] : [[a.x, a.y + A.h / 2], [b.x, b.y - B.h / 2]], label: e.block ? { x: s ? (a.x + (s * A.w) / 2 + b.x - (s * B.w) / 2) / 2 : a.x, y: (a.y + b.y) / 2 } : null }];
  }));
  return { nodes: at, edges: lines, w: (cols - 1) * step + 190, h: (Math.ceil(nodes.length / cols) - 1) * down + tall };
}

/** Across or down, whichever fills the board better. */
function best(nodes, edges, theme) {
  const row = fold(nodes, edges);
  const all = [true, false].map((right) => place(nodes.map((n) => ({ ...n, group: undefined })), edges, [], theme, right));
  const k = (o) => Math.min((W - EDGE * 2) / o.w, (H - TOP - 40) / o.h);
  const first = k(all[0]) >= k(all[1]) * 0.9 ? all[0] : all[1];
  return row && k(row) > Math.min(1.35, k(first)) * 1.12 ? row : first;
}

/**
 * Which parts are spoken of, and where in the sentence.
 * @returns [{ from, to, ids }] in the order of the words
 */
function mentions(said, parts) {
  const low = said.toLowerCase(), found = [];
  const names = parts.map((p) => ({ p, key: p.name.toLowerCase().replace(/[^\p{L}\p{N}%$.\s-]/gu, ' ').replace(/\s+/g, ' ').trim() })).filter((n) => n.key.length > 1).sort((a, b) => b.key.length - a.key.length);
  const tryAll = (keyFor) => {
    for (const { p, key } of names) {
      if (found.some((f) => f.p === p)) continue;
      const k = keyFor(key);
      if (!k) continue;
      const m = new RegExp(`(?<![\\p{L}\\p{N}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es|'s)?(?![\\p{L}\\p{N}])`, 'u').exec(low);
      if (m && !found.some((f) => m.index < f.to && f.from < m.index + m[0].length)) found.push({ from: m.index, to: m.index + m[0].length, ids: p.ids, p });
    }
  };
  tryAll((k) => k);
  // "the pump" is the heat pump, when it is the only one.
  const last = (k) => k.split(' ').at(-1), many = new Map();
  names.forEach((n) => many.set(last(n.key), (many.get(last(n.key)) || 0) + 1));
  tryAll((k) => (k.includes(' ') && many.get(last(k)) === 1 && last(k).length > 3 ? last(k) : null));
  return found.sort((a, b) => a.from - b.from).map(({ from, to, ids }) => ({ from, to, ids }));
}

module.exports = { Story, mentions, W, H };
