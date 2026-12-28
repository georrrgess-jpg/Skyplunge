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
const { byDepth, diamond } = require('./graph');
const { makeTheme } = require('./theme');
const { Scene, toSvg } = require('./scene');
const { sums, sheet } = require('./sums');
const { speakable } = require('../voice');
const { route, rect, path, circle, words, wrap, lift } = require('./page');
const { arrange, meet, W, H, TOP, EDGE, LOW } = require('./stage');
const { face, measure, connector, lies, numeral, well, at: moved, pictureOf } = require('./plates');
const { within, drawPic, guessPic, heartOf, hash } = require('./pics');
const { worldOf, worldFor, scenery } = require('./worlds');
const { figure, candidates, groundOf, nameOf } = require('./figures');
const { situated, told, panel } = require('./situ');
const { FORMS, listed, talking } = require('./forms');
const { toneOf, stateOf } = require('./states');
// An explanation made of connected steps needs no plots, charts or special forms.
const otherScenes = require('../later').later(() => {
  const { SCENES, plain } = require('./scenes');
  const { RULERS } = require('./ruler');
  const NEW = new Set([...Object.keys(FORMS), ...Object.keys(RULERS), 'plot', 'like', 'effect', 'holo', 'photo']); // those without a plain diagram behind them
  NEW.delete('sequence');
  return { SCENES, plain, NEW };
});

const MOST = 12, SAY = 420;
const own = new Set(['holo', 'photo', 'bar', 'line', 'area', 'stacked', 'pie', 'donut', 'scatter', 'table', 'timeline', 'steps', 'cycle', 'pyramid', 'funnel', 'waterfall', 'venn', 'matrix', 'swot', 'progress', 'kpi', 'sankey', 'heat', 'sparks', 'cards', 'decide', 'layers', 'before', 'calc', 'formula', 'code', 'shot', 'parts', 'tree', 'mind', 'sequence', 'gantt', 'info', 'zoom', 'worked', 'plot', 'cause', 'scale', 'spectrum', 'myth', 'like', 'effect', 'recap']);

/** "bar What it costs" is a chart, "Parts of the engine" is a title. */
function heading(s) {
  const flow = /^(?:flow|chain)\s+(\p{Lu}.*)$/u.exec(s); // what stands for no kind of its own is no part of a title either
  if (flow) return { kind: null, title: flow[1] };
  const m = /^([a-z]+)\s+(\S.*)$/.exec(s), kind = m && KIND.get(m[1]);
  return kind && own.has(kind) && !/^(?:of|for|in|by|and|to|the|a|an|is|are)\b/.test(m[2]) ? { kind, title: m[2] } : { kind: null, title: s };
}

/** "Tea or coffee" with "Tea: ..." and "Coffee: ..." below it: each has what is its own, there is no table of both. */
function faced(s) {
  const names = s.lines.map((l) => /^\s*([^:|]{2,30}):\s*\S/.exec(l)?.[1].trim().toLowerCase());
  return names.length > 1 && names.length < 5 && names.every((n) => n && ` ${s.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${n} `));
}

class Story {
  /** @param title may end in the world it is to be shown in: "How tides work @sea" */
  constructor(title = '') {
    const named = /\s@([a-z]+)\s*$/i.exec(title);
    this.world = named ? worldFor(named[1]) : null;
    this.title = powers(strip(named ? title.slice(0, named.index) : title));
    this.scenes = [];
    this.gist = '';
    this.without = []; // [{ of, text }]
    this.problems = [];
  }

  /** The world it is set in. The first scene decides with the title, so that nothing changes while the rest is written. */
  setting() {
    if (this.world) return this.world;
    const s = this.scenes[0], found = worldOf(this.title, s ? `${s.title} ${s.lines.join(' ')} ${s.say}` : '', 2);
    if (this.scenes.length > 1) this.world = found;
    return found;
  }

  /** Takes a line of the model's. */
  add(line) {
    const raw = String(line).replace(/\s+$/, ''), t = raw.trim();
    const head = /^#{1,3}\s*(\S.*)$/.exec(t), last = this.scenes.at(-1);
    if (head && !(last?.kind === 'code' && !last.say)) {
      if (this.scenes.length >= MOST) return void (this.full ||= this.problems.push(`only the first ${MOST} scenes are shown`));
      const h = heading(strip(head[1].replace(/^\d{1,2}[.)]\s+/, '')));
      this.scenes.push({ ...h, title: item(h.title).label.replace(/^\p{Ll}(?=\p{Ll}{2,}(?:\s|$))/u, (c) => c.toUpperCase()), lines: [], say: '' });
      return;
    }
    // About all of it, wherever it stands: the whole in one sentence, and what becomes of it when a part is missing.
    const inCode = last?.kind === 'code' && !last.say, gist = !inCode && /^gist\b:?\s+(\S.*)$/i.exec(t), without = !inCode && /^without\s+(?:the\s+)?([^:>|]{2,60}?)\s*:\s*(\S.*)$/i.exec(t);
    if (gist) return void (this.gist = powers(strip(gist[1])).slice(0, 220));
    if (without) return void this.without.push({ of: item(without[1]).label, text: powers(strip(without[2])).slice(0, 200) });
    if (this.full) return;
    const said = /^say\b:?\s*(\S.*)$/i.exec(t);
    if (!last) {
      if (!t) return;
      this.scenes.push({ kind: null, title: '', lines: [], say: '' });
    }
    const s = this.scenes.at(-1);
    // A callout at a part of the picture, and a word that is new: beside the picture, never a thing in it.
    // What they may guess before this scene shows it.
    const guess = s.kind !== 'code' && /^guess\b:?\s+(\S.*\?.*\|.*)$/i.exec(t);
    if (guess) return void (s.guess = guess[1].slice(0, 300));
    const extra = /^(note|term)\s+([^:>]{1,60}?)\s*:\s*(\S.*)$/.exec(t);
    if (extra && s.kind !== 'code') return void (s[`${extra[1]}s`] ||= []).push({ of: item(extra[2]).label, text: powers(strip(extra[3])).slice(0, 160) });
    // A question to them, asked when all is told; what stands in it is read in ../explain/ask.js.
    const ask = s.kind !== 'code' && !/->/.test(t) && /^ask\b:?\s+(\S.*\?.*)$/.exec(t), open = s.asks?.at(-1);
    if (ask) return void (s.asks ||= []).push(ask[1].slice(0, 500));
    if (open && !open.includes('|', open.indexOf('?')) && !said && /^(?:[-*•]\s|why\b)/.test(t)) return void (s.asks[s.asks.length - 1] += `\n${t}`.slice(0, 200)); // its answers on lines of their own
    if (said) s.say = `${s.say} ${strip(said[1])}`.trim().slice(0, SAY);
    // The kind on a line of its own, below the title.
    else if (!s.kind && !s.lines.length && /^[a-z]+$/.test(t) && own.has(KIND.get(t))) s.kind = KIND.get(t);
    // "line Price of a weekly shop" below a title is the kind as well, with what the picture shows.
    else if (!s.kind && !s.lines.length && s.title && /^[a-z]+ \p{Lu}[^:>|]*$/u.test(t) && heading(t).kind) s.kind = heading(t).kind;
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
    return [`explain ${this.title}${this.world && this.world !== 'neutral' ? ` @${this.world}` : ''}`, ...(this.gist ? [`| gist ${this.gist}`] : []), ...this.scenes.flatMap((s) => [`| # ${s.kind ? `${s.kind} ` : ''}${s.title}`, ...s.lines.map((l) => `| ${l}`), ...(s.guess ? [`| guess ${s.guess}`] : []), ...(s.notes || []).map((n) => `| note ${n.of}: ${n.text}`), ...(s.terms || []).map((n) => `| term ${n.of}: ${n.text}`), ...(s.asks || []).flatMap((a) => `ask ${a}`.split('\n').map((l) => `| ${l}`)), ...(s.say ? [`| say ${s.say}`] : [])]), ...this.without.map((w) => `| without ${w.of}: ${w.text}`)].join('\n');
  }

  /** A scene of nothing but equations is set as mathematics, under the last lines of the scenes before it. */
  sums(i) {
    const s = this.scenes[i], own = !s.kind && sums(s.lines);
    if (!own) return null;
    const before = [];
    for (let k = i - 1; k >= 0 && !this.scenes[k].kind && (sums(this.scenes[k].lines) || !this.scenes[k].lines.length); k--) before.unshift(...(sums(this.scenes[k].lines) || []));
    return { own, before: [...new Set(before)].filter((l) => !own.includes(l)).slice(-Math.max(1, 5 - own.length)) };
  }

  /** @returns { scene, svg, problems, parts: [{ name, ids }] } what is on the board during scene i */
  frame(i, options) {
    return within(`${this.title} ${this.scenes[i]?.title || ''}`, () => this.framed(i, options));
  }

  framed(i, { dark = false, accent, picture, photos, values, still = false } = {}) {
    const s = this.scenes[i], theme = makeTheme({ dark, accent, world: this.setting() }), scene = new Scene(theme), problems = [], t = theme, seed = hash(this.title);
    let drawn = false;
    const maths = this.sums(i);
    if (maths) (sheet(scene, maths, { w: W, h: H, top: TOP }), (drawn = true));
    // Messages to and fro lie on each other as arrows, so each has a line of its own.
    const kind = s.kind || (!maths && talking(s.lines) && !this.scenes.some((q) => q !== s && !q.kind && q.lines.length) ? 'sequence' : null);
    if (kind) {
      try {
        this.other(scene, { ...s, kind }, { picture, photos, values, still, problems, named: s.title, of: `${s.title} ${this.title}`, seed: seed + i, topic: this.title, before: kind === 'recap' ? this.before(i) : null });
        drawn = true;
      } catch (e) {
        if (e.message) problems.push(e.message);
        scene.items.length = 0;
      }
    }
    if (!drawn) this.shared(scene, i, seed);
    const body = scene.items.splice(0), hue = i % 8;
    // Callouts look for free paper around what is there.
    const noted = s.notes?.length ? require('./notes').callouts(scene, s.notes, this.parts({ items: body }, { ...s, kind }), body, { x0: 18, y0: TOP - 10, x1: W - 18, y1: H - 12, cx: W / 2 }) : [];
    body.push(...scene.items.splice(0));
    scenery(scene, { w: W, h: H, seed, i, over: body });
    // What it is all about, and what this scene is about.
    const n = this.scenes.length > 1 || i ? i + 1 : 0, big = wrap(s.title || this.title, { max: W - EDGE * 2 - 60, size: 26, weight: 720, lines: 1 }), left = n ? 56 : 0, two = this.title && s.title && s.title.toLowerCase() !== this.title.toLowerCase();
    if (n) scene.item('number', { x: EDGE + 19, y: 52, enter: 'pop' }, numeral(scene, n, hue));
    if (two) scene.item('about', { x: EDGE + left, y: 34 }, words(wrap(this.title, { max: W - EDGE * 2 - 60, size: 16.4, weight: 600, lines: 1 }), 0, 0, { a: 'start', fill: t.soft }));
    scene.item(`title:${i}`, { x: EDGE + left, y: two ? 60 : 52 }, words(big, 0, 0, { a: 'start', fill: t.ink }));
    scene.items.push(...body);
    const page = { w: W, h: H, paper: t.paper, title: s.title || this.title, items: scene.items, fills: scene.fills, ...(scene.motion.length ? { motion: scene.motion, loop: true } : {}) };
    return { scene: page, svg: toSvg(page), problems, parts: [...(scene.names || []), ...this.parts(page, { ...s, kind })], notes: noted, pace: scene.pace || null, ...(scene.wants && { wants: scene.wants }) };
  }

  /** The first picture, as soon as there is a title: what it is about, large. Nothing for a title that no picture is known for. */
  cover(o) {
    if (this.scenes.length || !(nameOf(this.title) || guessPic(this.title, this.setting()))) return null;
    this.scenes.push({ kind: null, title: '', lines: [], say: '' });
    const { world } = this;
    try {
      const f = this.frame(0, o), rest = f.scene.items.filter((it) => !/^(?:title:|number$|about$)/.test(it.id));
      if (rest.some((it) => !/^(?:back|decor)/.test(it.id) && it.els.some((e) => e.t === 'text'))) f.scene = { ...f.scene, items: rest }; // large in the middle is enough
      return { ...f, svg: toSvg(f.scene) };
    } finally {
      this.scenes.pop();
      this.world = world;
    }
  }

  /** A scene that is a diagram of another kind: set for the stage where there is a way to, else as large as fits, on a sheet. */
  other(scene, s, options) {
    const { NEW, SCENES } = otherScenes();
    const mark = scene.items.length;
    let done = false;
    try {
      done = (['cycle', 'steps', 'layers'].includes(s.kind) && told(scene, s, [options.topic, s.title])) || (s.kind === 'table' && faced(s) ? SCENES.cards : SCENES[s.kind])?.(scene, s.lines, options);
    } catch (e) {
      if (!NEW.has(s.kind)) throw e;
      options.problems?.push(e.message);
    }
    if (done) return;
    scene.items.splice(mark), scene.ids.clear(), (scene.motion.length = 0), (scene.pace = null);
    if (NEW.has(s.kind)) {
      // Its lines say something else than the form can show: they are shown all the same.
      if (s.lines.length && ((/->|→/.test(s.lines[0]) && s.kind === 'cause') || !listed(scene, s.lines, options))) throw new Error('');
      if (s.lines.length) return;
      throw new Error('');
    }
    const { bare } = require('./index');
    const made = bare(s.kind, scene.theme, s.lines, { ...options, stage: true, ...(/^(?:tree|mind)$/.test(s.kind) && { title: s.title || this.title }) });
    if (made.list) {
      if (listed(scene, made.list, options)) return;
      throw new Error('');
    }
    const sheeted = scene.theme.world !== 'neutral' && s.kind !== 'parts', pad = sheeted ? 20 : 0, room = { w: W - EDGE * 2 - pad * 2, h: H - TOP - LOW + 8 - pad * 2 }, k = Math.min(1.9, room.w / made.w, room.h / made.h);
    const dx = (W - made.w * k) / 2, dy = TOP + pad + (room.h - made.h * k) / 2;
    if (sheeted) {
      const t = scene.theme, w = Math.max(W - EDGE * 2, made.w * k + pad * 2 + 16), h = made.h * k + pad * 2;
      scene.item('sheet', { x: (W - w) / 2, y: dy - pad }, [...lift(t, 0, 0, w, h, 20, 0.8), rect(0, 0, w, h, 20, { fill: t.mix(t.paper, t.raised, 0.6) })]);
    }
    for (const it of made.scene.items) {
      it.x = Number((dx + it.x * k).toFixed(2));
      it.y = Number((dy + it.y * k).toFixed(2));
      it.k = Number(((it.k || 1) * k).toFixed(4));
    }
    scene.items.push(...made.scene.items);
    scene.motion.push(...made.scene.motion);
    Object.assign(scene.fills, made.scene.fills);
  }

  /** What the scenes before this one were about, for a scene that looks back: the title of each, and the first thing that is said in it. */
  before(i) {
    const world = this.setting();
    return this.scenes.slice(0, i).filter((s) => s.title && s.kind !== 'recap').map((s) => {
      const said = speakable(s.say || '').replace(/\*+/g, ''), first = /^.{12,95}?[.!?](?=\s|$)/.exec(said)?.[0] || (said.length < 96 ? said : '');
      const things = s.kind ? s.lines.map((l) => item(l.split(/:\s/)[0])) : readGraph(s.lines).nodes, pic = guessPic(s.title.replace(/\b(?:in|into|inside|outside|out|round|step|first|then|how|what|why)\b/gi, ''), world) || things.map((q) => pictureOf(q.label, q.icon, world)).find((p) => !/^solid/.test(p));
      return { title: s.title, gist: first.replace(/[.]$/, ''), pic };
    });
  }

  /** The plain scenes that speak of the same things as scene i. What has nothing to do with them gets a picture of its own. */
  together(i) {
    const all = this.scenes.map((s, k) => ({ s, k, ids: s.kind || sums(s.lines) ? null : new Set(readGraph(s.lines).nodes.map((n) => n.id)) })).filter((q) => q.ids);
    const some = all.filter((q) => q.k === i), known = new Set(some[0]?.ids);
    if (!known.size) return all.filter((q) => q.k <= i); // it looks back at the whole
    for (let more = true; more; ) {
      more = false;
      for (const q of all) if (!some.includes(q) && [...q.ids].some((id) => known.has(id))) some.push(q), q.ids.forEach((id) => known.add(id)), (more = true);
    }
    return some.sort((a, b) => a.k - b.k);
  }

  /** The picture that plain scenes about the same things share. */
  shared(scene, i, seed) {
    const t = scene.theme, plain = this.together(i);
    const all = readGraph(plain.flatMap(({ s }) => s.lines)), upto = readGraph(plain.filter(({ k }) => k <= i).flatMap(({ s }) => s.lines)), now = readGraph(this.scenes[i].kind ? [] : this.scenes[i].lines);
    const known = new Set(upto.nodes.map((n) => n.id)), lit = new Set(now.nodes.map((n) => n.id)), fresh = new Set(now.edges.map((e) => e.id)), drawn = new Set(upto.edges.map((e) => e.id));
    if (!known.size) return this.words(scene, i, seed);
    all.nodes.forEach((n, k) => {
      delete n.group;
      n.shape = /\?$/.test(n.label) ? 'choice' : 'box';
      n.hue = n.color ?? k % 8;
      n.pic = pictureOf(n.label, n.icon, t.world);
    });
    // Where all this is known as one picture, it is told there.
    const set = { lit, fresh, sub: new Map(upto.nodes.map((n) => [n.id, n.sub])) };
    if (situated(scene, { ...set, titles: [this.title, ...plain.map(({ s }) => s.title)], all, upto }) || (now.edges.length && plain.length > 1 && situated(scene, { ...set, titles: [this.title, this.scenes[i].title], all: now, upto: now }))) return;
    // Things that nothing joins, here or in another scene, stand side by side.
    if (!all.edges.length && plain.length === 1 && otherScenes().plain(scene, this.scenes[i].lines)) return;
    // Where a scene has callouts, paper is kept free for them in all that share the picture.
    const low = plain.some(({ s }) => s.notes?.length) ? 62 : 0, at = arrange(t, all.nodes, all.edges, seed, low), P = (id) => at.nodes.get(id), of = new Map(all.nodes.map((n) => [n.id, n]));
    for (const e of all.edges) {
      const l = at.edges.get(e.id);
      if (!l || l.free) continue;
      const up = Math.abs(l.points[0][1] - l.points.at(-1)[1]) < 1 ? of.get(e.a).m.up : 0;
      l.points = meet(l.points, of.get(e.a).m, of.get(e.b).m);
      if (l.label) l.label = { x: l.label.x, y: l.label.y - up };
    }
    // What was cold may be hot by now: a state is what it was said to be last.
    const lately = new Map(upto.nodes.map((n) => [n.id, n.sub]));
    for (const n of all.nodes) {
      const own = lately.get(n.id);
      if (known.has(n.id) && own !== n.sub && n.m.label && n.shape !== 'choice' && (stateOf(own) || stateOf(n.sub) || !own)) n.now = { ...n, sub: own, m: { ...n.m, ...again(t, { ...n, sub: own }) } };
    }
    // The camera: everything so far when it can be read from there, else what this scene is about.
    const bounds = (ids) => {
      const b = [Infinity, Infinity, -Infinity, -Infinity], take = (x0, y0, x1, y1) => ((b[0] = Math.min(b[0], x0)), (b[1] = Math.min(b[1], y0)), (b[2] = Math.max(b[2], x1)), (b[3] = Math.max(b[3], y1)));
      for (const n of all.nodes) if (ids.has(n.id)) take(P(n.id).x - n.m.w / 2 - 8, P(n.id).y - n.m.h / 2 - 8, P(n.id).x + n.m.w / 2 + 8, P(n.id).y + n.m.h / 2 + 8);
      for (const e of all.edges) if (drawn.has(e.id) && ids.has(e.a) && ids.has(e.b)) {
        const l = at.edges.get(e.id);
        l?.points.forEach(([x, y]) => take(x - 6, y - 6, x + 6, y + 6));
        if (l?.label) take(l.label.x - e.block.w / 2 - 8, l.label.y - 14, l.label.x + e.block.w / 2 + 8, l.label.y + 14);
      }
      return b;
    };
    const keep = this.scenes[i].notes?.length && (at.name === 'columns' || at.rows === 1) ? low : 0, space = { w: W - EDGE * 2 + 16, h: H - TOP - LOW + 8 - keep }, zoom = ([x0, y0, x1, y1]) => Math.min(1.9, space.w / (x1 - x0), space.h / (y1 - y0));
    let view = bounds(known);
    if (zoom(view) < 0.8 && lit.size) {
      const near = bounds(lit);
      if (zoom(near) > zoom(view) * 1.15) view = near;
    }
    const k = Number(zoom(view).toFixed(4)), dx = W / 2 - ((view[0] + view[2]) / 2) * k, dy = TOP - 2 + space.h / 2 - ((view[1] + view[3]) / 2) * k;
    // A scene about nothing new looks back at the whole.
    const quiet = (on) => (lit.size && !on ? { dim: 0.84 } : {}), put = (id, x, y, set, els) => Object.assign(scene.item(id, { ...set, x: dx + x * k, y: dy + y * k }, els), { k });
    const inside = (x, y) => dx + x * k > 4 && dx + x * k < W - 4 && dy + y * k > TOP - 22 && dy + y * k < H - 4;
    const depth = byDepth(all.nodes, all.edges);
    if (at.middle && known.size === all.nodes.length) {
      const r = at.middle, own = heartOf([this.title, this.scenes[i].title], all.nodes.map((n) => n.pic), t.world);
      if (own) put('decor:middle', 0, 0, { enter: 'pop' }, [...well(scene, all.nodes.length % 8, r * 0.66), drawPic(scene, own, 0, 0, r)]);
    }
    for (const e of all.edges) {
      const l = at.edges.get(e.id), gap = l?.label ? { x: l.label.x - e.block.w / 2 - 8, y: l.label.y - e.block.h / 2 - 5, w: e.block.w + 16, h: e.block.h + 10 } : null;
      if (!drawn.has(e.id) || !l || !(inside(P(e.a).x, P(e.a).y) && inside(P(e.b).x, P(e.b).y))) continue; // a line to something out of sight is only a stump
      const on = fresh.has(e.id) || !lit.size, tone = toneOf(e.label), hue = tone.hue || of.get(e.a).hue;
      put(`e:${e.id}`, 0, 0, { enter: 'draw' }, connector(scene, l.points, hue, { on, dash: e.dash, from: e.both, wide: tone.k, gap }));
      if (on && !e.plain) scene.moves(`e:${e.id}`, route(l.points, 16), { from: `n:${e.a}`, to: `n:${e.b}`, at: depth.get(e.a) });
      // Its line leaves room for it, so nothing has to lie between the two. Only a line too short for that goes on below a piece of paper.
      if (l.label) put(`l:${e.id}`, l.label.x, l.label.y, {}, [...(lies(l.points, gap) ? [rect(-e.block.w / 2 - 5, -e.block.h / 2 - 2, e.block.w + 10, e.block.h + 4, 7, { fill: t.paper, o: 0.92 })] : []), ...words(e.block, 0, 0, { fill: on ? t.word(hue) : t.soft })]);
    }
    // What the scene is about has light behind it, once there are other things to tell it from.
    const some = lit.size && lit.size < known.size;
    for (const n of all.nodes) {
      if (!known.has(n.id) || !inside(P(n.id).x, P(n.id).y)) continue;
      const on = lit.has(n.id);
      if (some && on && n.shape !== 'choice') put(`decor:lit:${n.id}`, P(n.id).x, P(n.id).y, {}, light(scene, n));
      Object.assign(put(`n:${n.id}`, P(n.id).x, P(n.id).y, { enter: 'pop' }, n.shape === 'choice' ? asked(t, n) : face(scene, n.now || n)), quiet(on));
    }
  }

  /** Nothing to draw: the thing itself, large, beside its title. */
  words(scene, i, seed) {
    const t = scene.theme, s = this.scenes[i], big = candidates(s.title)[0] || candidates(this.title)[0], sign = guessPic(s.title, t.world) || guessPic(this.title, t.world), side = seed % 2 ? 1 : -1, some = big || sign;
    const m = wrap(s.title || this.title, { max: some ? 440 : 760, size: 46, weight: 720, lines: 4, lead: 1.18 }), x = some ? W / 2 - side * 225 : W / 2, y = TOP + (H - TOP - LOW) / 2;
    // A whole place fills the stage; its title stands above it anyway.
    if (big && groundOf(big) === 'scene') return void panel(scene, big);
    const art = big && figure(scene, big);
    if (art) scene.item('sign', { x: W / 2 + side * 215, y, enter: 'pop' }, [{ t: 'g', x: 0, y: 0, k: Math.min(1.7, 420 / art.w, 392 / art.h), els: art.els }]);
    else if (sign) scene.item('sign', { x: W / 2 + side * 215, y, enter: 'pop' }, [...moved(well(scene, i % 8, 165), 0, 0), drawPic(scene, sign, 0, 0, 250)]);
    scene.item('words', { x, y, enter: 'fade' }, words(m, 0, 0, { fill: scene.gradient('big', [t.word(i % 8), t.word((i + 2) % 8)]) }));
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
      if (/^(?:back|decor|note|title|number|about|sheet|signs?$|hint|scale$|words|grid|l:\d|knob:)/.test(it.id)) continue;
      const tail = keyOf(it.id.slice(it.id.indexOf(':') + 1)), said = it.els.filter((e) => e.t === 'text'), tidy = (list) => list.map((e) => e.v).join(' ').replace(/\u00ad|-(?= )/g, '').trim();
      if (!s.kind) put(it.id.startsWith('n:') ? this.nameOf(tail) || tidy(said) : tidy(said), it.id);
      // "Intake" in bold is the name, "piston goes down" under it is not.
      else for (let i = 0; i < said.length; ) {
        const from = i, like = (e) => e.s === said[from].s && e.b === said[from].b && (e.x === said[from].x || it.id[0] === 'l');
        while (i < said.length && like(said[i])) i++;
        if ((said[from].b || 0) >= 600) put(tidy(said.slice(from, i)), it.id);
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

/** Measured once more with other words under its name, at the size it has. */
const again = (t, n) => {
  const { size, lying, hero, w, h, up } = n.m, m = measure(t, n, { size, lying, hero, max: hero ? 150 : Math.max(90, n.m.label.w) });
  return { ...m, label: n.m.label, w, h, up };
};

/** Light behind a thing. */
function light(scene, { m, hue }) {
  const t = scene.theme, c = t.mix(t.colour(hue), '#ffffff', t.dark ? 0.1 : 0.4), [o, r] = t.dark ? [0.42, 1.6] : [0.5, 1.6];
  if (m.disc) return [circle(m.lying ? -m.w / 2 + m.r : 0, m.lying ? 0 : -m.up, m.r * r, { fill: scene.light(`lit${c.slice(1)}`, [[c, o], [c, o * 0.8], [c, o * 0.32], [c, 0]], { cx: 0.5, cy: 0.5, r: 0.5 }) })];
  return [14, 9, 4].map((by, i) => rect(-m.w / 2 - by, -m.h / 2 - by, m.w + by * 2, m.h + by * 2, 16 + by, { fill: c, o: [0.1, 0.14, 0.3][i] }));
}

/** A question, in its diamond. */
const asked = (t, { m, hue }) => [path(diamond(m.w, m.h, 12), { fill: t.tint(hue, 1.35), stroke: t.rim(hue), sw: 1.8 }), ...words(m.label, 0, 0, { fill: t.ink })];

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

/** A form that is read step by step comes step by step: as each is named, and evenly where nothing is. */
function paced(said, scene, parts, pace, marks) {
  const named = new Map(), out = {}, here = new Set(scene.items.map((it) => it.id));
  for (const m of marks) for (const id of m.ids) named.set(id, Math.min(named.get(id) ?? Infinity, m.from));
  let last = 0;
  pace.forEach((ids, i) => {
    const own = Math.min(...ids.map((id) => named.get(id) ?? Infinity)), even = Math.round((said.length * 0.62 * i) / pace.length);
    last = Math.max(last, i ? Math.min(Number.isFinite(own) ? own : even, Math.round(said.length * 0.66)) : 0);
    if (last > 0) for (const id of ids) if (here.has(id)) out[id] = last;
  });
  for (const it of scene.items) if (it.of) { const v = (out[it.of] || 0) + Math.round(said.length * 0.12); if (v) out[it.id] = v; }
  return Object.keys(out).length ? out : null;
}

const FRAME = /^(?:back|decor|note|title|number|about|sheet|axis|vs|figure|scale|end|is$|grid)/; // what is there from the beginning
/**
 * When each thing of a scene has its entrance: as its name is spoken. What is never named comes with
 * what leads to it, and nothing keeps anyone waiting for the end of the sentence.
 * @param marks from mentions()  @returns { id: letter } of what comes later than the beginning, or null
 */
function cues(said, { scene, parts, pace }, marks) {
  if (pace) return paced(said, scene, parts, pace, marks);
  const at = new Map(), all = scene.items.map((it) => it.id), here = new Set(all), lines = new Map((scene.motion || []).map((m) => [m.on, m]));
  const named = new Set(parts.flatMap((p) => p.ids)), line = (id) => /^[el]:/.test(id) && here.has(`e:${id.slice(2)}`);
  // Something here belongs to nobody, like the numbers of a chart: then it is one picture, and comes as one.
  if (!marks.length || all.some((id) => !FRAME.test(id) && !named.has(id) && !line(id))) return null;
  const least = (id, v) => v !== undefined && at.set(id, Math.min(at.get(id) ?? Infinity, v));
  for (const m of marks) for (const id of m.ids) least(line(id) ? `e:${id.slice(2)}` : id, m.from);
  const boxes = all.filter((id) => id.startsWith('n:'));
  if (boxes.length) {
    const ends = all.filter((id) => id.startsWith('e:')).map((id) => ({ id, from: lines.get(id)?.from, to: lines.get(id)?.to }));
    const told = new Set(at.keys());
    for (const e of ends) if (at.has(e.id)) for (const n of [e.from, e.to]) if (n && !told.has(n)) least(n, at.get(e.id));
    for (let i = 0; i < boxes.length; i++) for (const e of ends) if (e.to && !at.has(e.to) && at.has(e.from)) at.set(e.to, at.get(e.from));
    for (const n of boxes) if (!at.has(n)) at.set(n, 0);
    for (const e of ends) at.set(e.id, Math.max(at.get(e.id) || 0, at.get(e.from) || 0, at.get(e.to) || 0));
    for (const id of all) if (line(id)) at.set(id, at.get(`e:${id.slice(2)}`));
  } else {
    let last = 0;
    for (const p of parts) {
      last = Math.min(...p.ids.map((id) => at.get(id) ?? Infinity), Infinity) === Infinity ? last : Math.min(...p.ids.map((id) => at.get(id) ?? Infinity));
      for (const id of p.ids) if (!at.has(id)) at.set(id, last);
    }
  }
  // A callout comes a moment after the part it is for, and the light behind a thing with the thing.
  for (const it of scene.items) if (it.of) at.set(it.id, (at.get(it.of) || 0) + Math.round(said.length * 0.12));
  for (const id of all) if (id.startsWith('decor:lit:')) at.set(id, at.get(`n:${id.slice(10)}`) || 0);
  // Something is there from the first word on.
  const first = Math.min(...at.values()), late = [...at].filter(([id, v]) => v > first && here.has(id) && (!FRAME.test(id) || /^(?:note|decor:lit)/.test(id))).map(([id, v]) => [id, Math.min(v, Math.round(said.length * 0.66))]);
  return late.length ? Object.fromEntries(late) : null;
}

module.exports = { Story, mentions, cues, W, H };
