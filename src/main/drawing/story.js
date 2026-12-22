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
const { KIND, keyOf, item, strip, powers } = require('./parse');
const { readGraph } = require('./read-graph');
const { guessIcon } = require('./icons');
const { place, chainOf, byDepth, diamond } = require('./graph');
const { bare } = require('./index');
const { makeTheme } = require('./theme');
const { Scene, toSvg } = require('./scene');
const { cover } = require('./spots');
const { sums, sheet } = require('./sums');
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
    this.title = powers(strip(title));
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

  /** A scene of nothing but equations is set as mathematics, under the last lines of the scenes before it. */
  sums(i) {
    const s = this.scenes[i], own = !s.kind && sums(s.lines);
    if (!own) return null;
    const before = [];
    for (let k = i - 1; k >= 0 && !this.scenes[k].kind && (sums(this.scenes[k].lines) || !this.scenes[k].lines.length); k--) before.unshift(...(sums(this.scenes[k].lines) || []));
    return { own, before: before.filter((l) => !own.includes(l)).slice(-Math.max(1, 5 - own.length)) };
  }

  /** @returns { scene, svg, problems, parts: [{ name, ids }] } what is on the board during scene i */
  frame(i, { dark = false, accent, picture, values, still = false } = {}) {
    const s = this.scenes[i], theme = makeTheme({ dark, accent }), scene = new Scene(theme), problems = [], t = theme;
    let drawn = false;
    const maths = this.sums(i);
    if (maths) (sheet(scene, maths, { w: W, h: H, top: TOP }), (drawn = true));
    if (s.kind) {
      try {
        this.other(scene, s, { picture, values, still, problems, of: `${s.title} ${this.title}` });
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
    const t = scene.theme, plain = this.scenes.map((s, k) => ({ s, k })).filter(({ s }) => !s.kind && !sums(s.lines));
    const all = readGraph(plain.flatMap(({ s }) => s.lines)), upto = readGraph(plain.filter(({ k }) => k <= i).flatMap(({ s }) => s.lines)), now = readGraph(this.scenes[i].kind ? [] : this.scenes[i].lines);
    const known = new Set(upto.nodes.map((n) => n.id)), lit = new Set(now.nodes.map((n) => n.id)), fresh = new Set(now.edges.map((e) => e.id)), drawn = new Set(upto.edges.map((e) => e.id));
    if (!known.size) return this.words(scene, i);
    all.nodes.forEach((n) => (n.icon ||= guessIcon(n.label) || null));
    const signed = all.nodes.some((n) => n.icon);
    all.nodes.forEach((n, k) => {
      // Between pictures a part without one shows its first letter.
      if (!n.icon && signed) n.letter = (/\p{L}|\d/u.exec(n.label) || [''])[0].toUpperCase();
      delete n.group;
      n.shape = /\?$/.test(n.label) ? 'choice' : 'box';
      n.hue = n.color ?? k % 8;
      n.m = tile(n);
    });
    label(all.edges, 130, 56);
    const at = ring(all.nodes, all.edges) || loop(all.nodes, all.edges) || best(all.nodes, all.edges, t), P = (id) => at.nodes.get(id);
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
    if (zoom(view) < 0.8 && lit.size) {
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
      if (!drawn.has(e.id) || !l || !(inside(P(e.a).x, P(e.a).y) && inside(P(e.b).x, P(e.b).y))) continue; // a line to something out of sight is only a stump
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
    const out = new Map(), put = (name, id) => {
      const key = keyOf(name);
      if (!key || key.length > 60 || !/\p{L}{2}|\p{L}\d?$|^(?:1[5-9]|20)\d\d$/u.test(key)) return;
      if (!out.has(key)) out.set(key, { name, ids: [] });
      if (!out.get(key).ids.includes(id)) out.get(key).ids.push(id);
    };
    for (const it of page.items) {
      if (/^(?:title|number|about|sheet|signs|hint|scale|words|grid|l:\d|knob:)/.test(it.id)) continue;
      const tail = keyOf(it.id.slice(it.id.indexOf(':') + 1)), said = it.els.filter((e) => e.t === 'text'), tidy = (list) => list.map((e) => e.v).join(' ').replace(/\u00ad|-(?= )/g, '').trim();
      if (!s.kind) put(it.id.startsWith('n:') ? this.nameOf(tail) || tidy(said) : tidy(said), it.id);
      // "Intake" in bold is the name, "piston goes down" under it is not.
      else for (let i = 0; i < said.length; ) {
        const from = i, like = (e) => e.s === said[from].s && e.b === said[from].b && (e.x === said[from].x || it.id[0] === 'l');
        while (i < said.length && like(said[i])) i++;
        if ((said[from].b || 0) >= 700) put(tidy(said.slice(from, i)), it.id);
      }
    }
    // The bar of "Gas" is as much Gas as the word under it, and the mark over "Bake" as much Bake.
    for (const [key, p] of out) for (const it of page.items) {
      const [kind, ...rest] = it.id.split(':'), mark = /^[std]$/.test(kind) && /^\d+$/.test(rest[0]) && p.ids.some((id) => id !== it.id && /^[std]:/.test(id) && id.slice(2) === rest[0]);
      if (!p.ids.includes(it.id) && !/^(?:title|knob|h)$/.test(kind) && (mark || rest.some((r) => keyOf(r) === key))) p.ids.push(it.id);
    }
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
  return { label, sub, inner, w: Math.max(128, label.w + 34, (sub?.w || 0) + 34), h: inner + (n.icon || n.letter ? 96 : 40) };
}

function face(scene, n) {
  const t = scene.theme, { m, hue } = n;
  if (n.shape === 'choice') return [path(diamond(m.w, m.h, 12), { fill: t.tint(hue, 1.35), stroke: t.rim(hue), sw: 1.8 }), ...words(m.label, 0, 0, { fill: t.ink })];
  const top = n.icon || n.letter ? -m.h / 2 + 82 : -m.inner / 2;
  return [
    ...lift(t, -m.w / 2, -m.h / 2, m.w, m.h, 20, 1.15), rect(-m.w / 2, -m.h / 2, m.w, m.h, 20, { fill: t.raised, stroke: t.mix(t.line, t.colour(hue), 0.4), sw: 1.6 }),
    ...(n.icon || n.letter ? [rect(-29, -m.h / 2 + 15, 58, 58, 18, { fill: sheen(scene, hue) }), n.icon ? icon(n.icon, 0, -m.h / 2 + 44, 33, '#ffffff', { sw: 1.9 }) : text(n.letter, 0, -m.h / 2 + 44, 30, { b: 850, fill: '#ffffff' })] : [rect(-m.w / 2 + 12, m.h / 2 - 7, m.w - 24, 3.5, 1.7, { fill: t.colour(hue) })]),
    ...words(m.label, 0, top + m.label.h / 2, { fill: t.ink }), ...(m.sub ? words(m.sub, 0, top + m.label.h + 3 + m.sub.h / 2, { fill: t.soft }) : []),
  ];
}

/** Things that lead round to where they began stand in a ring. */
function ring(nodes, edges) {
  const n = nodes.length;
  if (n < 3 || n > 8 || edges.length !== n || (n > 4 && nodes.some((q) => q.m.h > 110))) return null; // five tall cards stand better in two rows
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
    lines.set(e.id, { points: free, label: null });
  }
  // Words stand beside their line, outside or inside, where they cover neither a part nor each other.
  const solid = nodes.map((q) => ({ x: at.get(q.id).x - q.m.w / 2 - 5, y: at.get(q.id).y - q.m.h / 2 - 5, w: q.m.w + 10, h: q.m.h + 10 }));
  for (const e of edges.filter((q) => q.block)) {
    const l = lines.get(e.id), p = l.points, bw = e.block.w + 16, bh = e.block.h + 6;
    const tries = [0.5, 0.42, 0.58, 0.34, 0.66].flatMap((f, i) => {
      const [x, y] = p[Math.round((p.length - 1) * f)], d = Math.hypot(x / RX, y / RY) || 1, nx = x / RX / d, ny = y / RY / d, off = Math.abs(nx) * (bw / 2) + Math.abs(ny) * (bh / 2) + 7;
      return [1, -1].map((s) => ({ x: x + nx * off * s, y: y + ny * off * s, cost: i * 30 + (s < 0 ? 12 : 0) }));
    });
    const box = (o) => ({ x: o.x - bw / 2, y: o.y - bh / 2, w: bw, h: bh });
    const price = (o) => o.cost + solid.reduce((c, q) => c + cover(box(o), q) * 4, 0) + p.reduce((c, [x, y]) => c + cover(box(o), { x: x - 3, y: y - 3, w: 6, h: 6 }) * 2, 0);
    l.label = tries.map((o) => [price(o), o]).sort((a, b) => a[0] - b[0])[0][1];
    solid.push(box(l.label));
  }
  return { nodes: at, edges: lines };
}

/**
 * A round with things beside it, such as what a heat pump takes in and gives off: the round
 * stands as a square in the middle, what belongs to a corner to the left or right of it.
 */
function loop(nodes, edges) {
  const out = new Map(nodes.map((n) => [n.id, edges.filter((e) => e.a === n.id && !e.both)])), byId = new Map(nodes.map((n) => [n.id, n]));
  let round = null;
  const walk = (path) => {
    for (const e of out.get(path.at(-1))) {
      if (e.b === path[0] && path.length > 2 && path.length > (round?.length || 0)) round = path.slice();
      else if (!path.includes(e.b) && path.length < 8) walk([...path, e.b]);
    }
  };
  if (nodes.length > 9 || edges.length > 10) return null;
  nodes.forEach((n) => walk([n.id]));
  if (!round) return null;
  const n = round.length, isRound = (e) => round.includes(e.a) && round[(round.indexOf(e.a) + 1) % n] === e.b, aside = new Map();
  for (const e of edges) {
    if (isRound(e)) continue;
    const from = round.includes(e.a), to = round.includes(e.b);
    if (from === to) return null;
    const corner = from ? e.a : e.b, other = from ? e.b : e.a;
    if (aside.has(corner) || [...aside.values()].some((v) => v.id === other)) return null; // one thing for each corner
    aside.set(corner, { id: other, e, away: from });
  }
  if (nodes.length !== n + aside.size) return null;
  // What was named first stands at the upper left. With three, the last one stands below, in the middle.
  const start = nodes.findIndex((q) => round.includes(q.id)), order = round.map((_, i) => round[(round.indexOf(nodes[start].id) + i) % n]);
  const size = (id) => byId.get(id).m, label = (e) => (e?.block ? e.block.w + 16 : 0), w = Math.max(...order.map((id) => size(id).w)), side = Math.max(0, ...[...aside.values()].map((v) => size(v.id).w));
  const h = Math.max(...nodes.map((q) => q.m.h)), next = (i) => edges.find((e) => isRound(e) && e.a === order[i]);
  const DX = w + Math.max(90, ...edges.filter(isRound).map((e) => label(e) + 64)), DY = h + 78, SX = w / 2 + side / 2 + Math.max(76, ...[...aside.values()].map((v) => label(v.e) + 56));
  // On in the upper row, back in the lower one.
  const top = Math.ceil(n / 2), low = n - top, wide = DX * (top - 1), spot = order.map((_, i) => (i < top ? [i * DX, 0] : [low === 1 ? wide / 2 : wide - ((i - top) * wide) / (low - 1), DY])), at = new Map(order.map((id, i) => [id, { x: spot[i][0], y: spot[i][1] }])), lines = new Map();
  const put = (e, points, x, y) => lines.set(e.id, { points, label: e.block ? { x, y } : null });
  order.forEach((id, i) => {
    const a = at.get(id), to = order[(i + 1) % n], b = at.get(to), A = size(id), B = size(to), s = Math.sign(b.x - a.x);
    if (a.y === b.y) put(next(i), [[a.x + (s * A.w) / 2, a.y], [b.x - (s * B.w) / 2, b.y]], (a.x + (s * A.w) / 2 + b.x - (s * B.w) / 2) / 2, a.y);
    else if (a.x === b.x) put(next(i), [[a.x, a.y + (Math.sign(b.y - a.y) * A.h) / 2], [b.x, b.y - (Math.sign(b.y - a.y) * B.h) / 2]], a.x, (a.y + (Math.sign(b.y - a.y) * (A.h - B.h)) / 2 + b.y) / 2);
    else if (b.y > a.y) put(next(i), [[a.x, a.y + A.h / 2], [a.x, b.y], [b.x + B.w / 2, b.y]], a.x, (a.y + A.h / 2 + b.y) / 2);
    else put(next(i), [[a.x - A.w / 2, a.y], [b.x, a.y], [b.x, b.y + B.h / 2]], b.x, (a.y + b.y + B.h / 2) / 2);
  });
  for (const [corner, v] of aside) {
    const c = at.get(corner), s = c.x < wide / 2 ? -1 : 1, o = { x: c.x + s * SX, y: c.y }, C = size(corner), V = size(v.id), inner = [c.x + (s * C.w) / 2, c.y], outer = [o.x - (s * V.w) / 2, c.y];
    if (c.x > 0 && c.x < wide) return null; // no room beside it
    at.set(v.id, o);
    put(v.e, v.away ? [inner, outer] : [outer, inner], (inner[0] + outer[0]) / 2, c.y);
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

/** Words for the lines, and how long a line must be to carry them. */
function label(edges, max, air) {
  for (const e of edges) if (e.label) (e.block = wrap(e.label, { max, size: 14.5, weight: 750, lines: 3 })), (e.room = e.block.w + air);
}

/** Across or down, whichever fills the board better. Where it would be small, its lines are shorter. */
function best(nodes, edges, theme) {
  const wide = arranged(nodes, edges, theme);
  if (wide.k >= 0.85) return wide.at;
  label(edges, 84, 26);
  const tight = arranged(nodes, edges, theme);
  if (tight.k > wide.k * 1.08) return tight.at;
  label(edges, 130, 56);
  return wide.at;
}

function arranged(nodes, edges, theme) {
  const row = fold(nodes, edges);
  const all = [true, false].map((right) => place(nodes.map((n) => ({ ...n, group: undefined })), edges, [], theme, right));
  const k = (o) => Math.min((W - EDGE * 2) / o.w, (H - TOP - 40) / o.h);
  const first = k(all[0]) >= k(all[1]) * 0.9 ? all[0] : all[1];
  const at = row && k(row) > Math.min(1.35, k(first)) * 1.12 ? row : first;
  return { at, k: k(at) };
}

/**
 * Which parts are spoken of, and where in the sentence.
 * @returns [{ from, to, ids }] in the order of the words
 */
function mentions(said, parts) {
  const low = said.toLowerCase(), found = [];
  const names = parts.map((p) => ({ p, key: p.name.toLowerCase().replace(/[^\p{L}\p{N}%$.\s-]/gu, ' ').replace(/\s+/g, ' ').trim() })).filter((n) => n.key.length > 1 && !/^(?:yes|no|not|and|or|ok)$/.test(n.key)).sort((a, b) => b.key.length - a.key.length);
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
