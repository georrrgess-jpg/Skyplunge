'use strict';
// How to paint a picture with the user's mouse in a program such as Paint. As a
// painter would: a few colours that fit this very picture, the large areas first,
// each cut in along its border and then filled, then the smaller ones on top of
// them, and in the end the fine lines. Everything is tried on an imagined canvas
// (mouse-path.js), and the areas (mouse-map.js) are chosen so that the time goes
// where the eye looks. Pure arithmetic, no model; meant for a worker.
//
// planPicture(image, box, opts) returns { steps, ms, expected, score, ... }, touchUp(...) further steps.
// A step is one tool, one size and one colour. A step of the bucket has strokes of one point: a click each.
// Areas are cut in by lines that are closed; a brush with a hard edge (`tools.hard`) leaves no fringe beside the filling.
const { goalOf, calmed, crisp, weights, paletteOf, labelled, pieces, Areas, rounded, rgbOf, spaceOf, clamp, HUE } = require('./mouse-map');
const { depths, loops, ring, steady, spines, sweeps, Canvas, length, simplify } = require('./mouse-path');
const { blur } = require('./surface');

/** How long he may take, by the word for it. */
const LADDER = { quick: 60, normal: 180, detailed: 480 };
/** What the mouse needs, in ms: to lift and set down again, for a move of up to `stride` pixels; for a colour that is new, for one used before; to change the tool or its size; for a click with the bucket. */
const PACE = { lift: 110, step: 4.6, stride: 24, colour: 1900, again: 900, tool: 500, size: 450, click: 200 };
const SIZES = [1, 2, 3, 5, 8, 12, 20, 30];
const PEN = 3; // borders are cut in with a brush of about this size
const MOST = 720000; // pixels to plan on
const INK = [43, 36, 48];
const PATIENCE = 2500;
const TRAP = 2; // an area runs on so far under those painted after it, so that no paper shows between them

const secondsOf = (s, least = 15) => (typeof s === 'string' ? LADDER[s] : 0) || clamp(Number(s) || LADDER.normal, least, 900);

/** Where the picture lies in the box, and the size at which it is planned. */
function frameOf(image, box) {
  // A canvas that is nearly of its shape is filled to the edge: a sliver of white looks like a mistake.
  const k = Math.min(box.w / image.width, box.h / image.height), fit = (size, room) => (size * k > room - Math.max(3, room * 0.015) ? Math.floor(room) : Math.floor(size * k)), W = Math.max(8, fit(image.width, box.w)), H = Math.max(8, fit(image.height, box.h)), q = Math.min(1, Math.sqrt(MOST / (W * H)));
  return { x: Math.round(box.x + (box.w - W) / 2), y: Math.round(box.y + (box.h - H) / 2), W, H, q, w: Math.max(8, Math.round(W * q)), h: Math.max(8, Math.round(H * q)) };
}

class Painter {
  constructor(image, box, { seconds, tools = {}, style = 'copy', pace = {}, seed = 7 } = {}) {
    this.seconds = secondsOf(seconds);
    this.style = style;
    this.seed = seed;
    this.pace = { ...PACE, ...pace };
    this.frame = frameOf(image, box);
    this.tools = { fill: true, custom: true, ...tools };
    this.sizes = [...new Set((tools.sizes?.length ? tools.sizes : SIZES).map(Number).filter((s) => s >= 1))].sort((a, b) => a - b);
    const brushes = tools.brushes?.length ? tools.brushes : ['brush'];
    this.brush = tools.hard || (brushes.includes('pencil') ? 'pencil' : brushes[0]);
    this.broad = brushes.find((b) => b !== 'pencil') || this.brush;
    this.pen = this.nearest(PEN);
    // Every other size is another trip to the menu, so a photo gets by with one.
    this.few = [this.pen];
    this.image = image;
  }
  /** The pencil has a hard edge, but not every Paint has a broad one. */
  toolFor(size) { return this.brush === 'pencil' && size > 4.5 ? this.broad : this.brush; }
  nearest(real, sizes = this.sizes) { return sizes.reduce((a, b) => (Math.abs(Math.log(b / real)) < Math.abs(Math.log(a / real)) ? b : a)); }

  /** Its colours, and the areas of them. */
  look() {
    const { w, h } = this.frame, t = this.tools, goal = (this.goal = goalOf(this.image, w, h)), flat = (this.flat = isFlat(goal)), swatches = (t.colours || []).map((c) => (Array.isArray(c) ? { rgb: c } : c)).map((c) => ({ name: c.name || null, rgb: c.rgb, space: spaceOf(...c.rgb) }));
    if (!t.custom) livelier(goal);
    this.weight = weights(goal);
    const up = this.frame.w / this.image.width; // where it is made larger its borders are broad and soft
    this.calm = crisp(flat ? goal : calmed(goal, 4, 0.045), flat ? Math.round(clamp(up * 1.5, 1, 4)) : Math.round(clamp(up, 1, 3)));
    const set = paletteOf(this.calm, this.weight, 40, { fixed: t.custom ? null : swatches.map((s) => s.space), near: flat ? 0.045 : 0.032 });
    this.ink = set.map((c) => {
      const near = swatches.reduce((a, s) => { const d = Math.hypot(s.space[0] - c[0], s.space[1] - c[1], s.space[2] - c[2]); return !a || d < a.d ? { s, d } : a; }, null);
      return near && (near.d < 0.02 || !t.custom) ? { rgb: near.s.rgb, swatch: near.s.name, there: true } : { rgb: rgbOf(c), swatch: null };
    });
    this.set = this.ink.map((c) => spaceOf(...c.rgb));
    this.paper = [...spaceOf(255, 255, 255)];
    this.labels = labelled(this.calm, this.set, { together: flat ? 3e-4 : 8e-4 });
  }

  /** Whether most of it is bare white paper. */
  paperish() { let n = 0; for (const c of this.labels) if (this.set[c][0] > 0.97) n++; return n > this.labels.length * 0.5; }

  offAt(i, c) {
    const { L, A, B } = this.goal, s = c < 0 ? this.paper : this.set[c];
    return this.weight[i] * ((L[i] - s[0]) ** 2 + (A[i] - s[1]) ** 2 + (B[i] - s[2]) ** 2);
  }
  /** A line in pixels of the plan as the mouse will really go: whole pixels of the screen. */
  real(p) {
    const { x, y, q, W, H } = this.frame, out = [];
    for (let i = 0; i < p.length; i += 2) {
      const to = { x: x + clamp(Math.round((p[i] + 0.5) / q - 0.5), 0, W - 1), y: y + clamp(Math.round((p[i + 1] + 0.5) / q - 0.5), 0, H - 1) }, last = out.at(-1);
      if (!last || last.x !== to.x || last.y !== to.y) out.push(to);
    }
    return out;
  }
  back(points) {
    const { x, y, q } = this.frame, out = [];
    for (const p of points) out.push((p.x - x + 0.5) * q - 0.5, (p.y - y + 0.5) * q - 0.5);
    return out;
  }
  time(points) {
    const { lift, step, stride } = this.pace;
    let n = 0;
    for (let i = 1; i < points.length; i++) n += Math.max(1, Math.ceil(Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y) / stride));
    return lift + n * step;
  }

  // ------------------------------------------------------------- the areas ---
  areas(budget) {
    const { q } = this.frame, p = this.pace, thin = this.pen * q;
    const a = new Areas(this.goal, this.weight, this.set, this.labels, { lift: p.lift, px: (p.step / 9) / q, click: p.click, thin });
    a.simplify(budget, (this.floor = 5e-4));
    this.worth = Math.max(a.key || 0, this.floor);
    a.spare(this.worth, p.colour + p.tool + p.again / 2);
    const r = a.result();
    rounded(r, this.calm, this.set, this.flat ? 1 : 2);
    const mass = this.flat ? null : a.masses(r.own, 2500 + this.seconds * 45), group = mass && new Map(mass.map((g, k) => [k, g]));
    const map = this.sorted(pieces(r.id, this.frame.w, this.frame.h), (k) => r.colour[k]);
    for (const x of map.all) x.mass = group?.get(x.from);
    this.trim(map);
    const out = this.sorted(pieces(map.id, this.frame.w, this.frame.h), (k) => map.all[k].c);
    for (const x of out.all) x.mass = map.all[x.from].mass;
    return out;
  }

  /** Splinters go to their neighbours, and every area learns where it is. */
  sorted({ id, colour }, colourOf) {
    const { w, h } = this.frame, n = colour.length, size = new Int32Array(n);
    for (let i = 0; i < id.length; i++) size[id[i]]++;
    for (let i = 0; i < id.length; i++) if (size[id[i]] < 7) { const o = i % w ? id[i - 1] : i >= w ? id[i - w] : id[i + 1]; id[i] = o; }
    const all = Array.from({ length: n }, (_, k) => ({ k, from: colour[k], rim: false, under: [], c: colourOf(colour[k]), n: 0, x0: w, y0: h, x1: -1, y1: -1, edge: 0, near: new Set(), done: false, turn: Infinity }));
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const a = all[id[i]];
      a.n++;
      if (!x || !y || x === w - 1 || y === h - 1) a.rim = true;
      if (x < a.x0) a.x0 = x; if (x > a.x1) a.x1 = x; if (y < a.y0) a.y0 = y; if (y > a.y1) a.y1 = y;
      for (const j of [x < w - 1 ? i + 1 : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && id[j] !== id[i]) { const b = all[id[j]]; a.near.add(b); b.near.add(a); a.edge += 0.85; b.edge += 0.85; }
    }
    return { id, all };
  }

  /** Gives the tips of an area that the brush would not reach, and that are not worth a line of their own, to those beside them. */
  trim({ id, all }) {
    const { w, h, q } = this.frame, r = (this.pen * q) / 2 + 0.5, lost = [];
    for (const a of all) {
      if (a.n < 60 || (2 * a.n) / a.edge < r * 2) continue;
      const x0 = a.x0 - 1, y0 = a.y0 - 1, W = a.x1 - a.x0 + 3, H = a.y1 - a.y0 + 3, own = new Uint8Array(W * H);
      for (let y = a.y0; y <= a.y1; y++) for (let x = a.x0; x <= a.x1; x++) if (id[y * w + x] === a.k) own[(y - y0) * W + x - x0] = 1;
      const d = depths(own, W, H), far = new Uint8Array(W * H).fill(1);
      for (let i = 0; i < d.length; i++) if (d[i] >= r) far[i] = 0;
      const back = depths(far, W, H); // how far it is to where the middle of the brush can be
      for (let s = 0; s < own.length; s++) {
        if (!own[s] || back[s] <= r + 0.3) continue;
        const tip = [s];
        let g = 0;
        own[s] = 0;
        for (let k = 0; k < tip.length; k++) for (const o of [1, -1, W, -W, W + 1, W - 1, 1 - W, -W - 1]) if (own[tip[k] + o] && back[tip[k] + o] > r + 0.3) (own[tip[k] + o] = 0), tip.push(tip[k] + o);
        const at = tip.map((i) => ((i / W | 0) + y0) * w + (i % W) + x0);
        for (const i of at) { let e = Infinity; for (const o of [1, -1, w, -w]) { const b = all[id[i + o]]; if (b && b !== a) e = Math.min(e, this.offAt(i, b.c)); } g += (e < Infinity ? e : this.offAt(i, a.c) + 0.01) - this.offAt(i, a.c); }
        if (g < this.worth * (this.pace.lift + (at.length / this.pen) * 0.6)) lost.push([a, at]);
      }
    }
    for (const [a, at] of lost) for (const i of at) id[i] = -1;
    for (const [, at] of lost) for (let left = at; left.length; ) {
      const to = left.map((i) => { let b = -1, e = Infinity; for (const o of [i % w ? -1 : 0, i % w < w - 1 ? 1 : 0, i >= w ? -w : 0, i < w * h - w ? w : 0]) { const k = id[i + o]; if (o && k >= 0) { const f = this.offAt(i, all[k].c); if (f < e) (e = f), (b = k); } } return b; }), next = [];
      left.forEach((i, k) => (to[k] >= 0 ? (id[i] = to[k]) : next.push(i)));
      if (next.length === left.length) { for (const i of next) id[i] = 0; break; }
      left = next;
    }
  }

  /** Which area when: what lies round another one before it, large before small, and as few changes of colour as can be. */
  order({ id, all }) {
    const { w, h } = this.frame, some = all.filter((a) => a.n), white = this.set.map((c) => Math.hypot(c[0] - this.paper[0], c[1], c[2]) < 0.012), batches = [];
    for (const r of some) if (r.near.size > 1 || !r.rim) within(r);
    // A drawing on white paper has its ground already.
    if (some.reduce((n, a) => n + (white[a.c] ? a.n : 0), 0) > w * h * 0.25) { for (const a of some) if (white[a.c] && !a.under.length) (a.done = true), (a.turn = -1); }
    else this.ground({ id, all }, batches);
    let left = some.filter((a) => !a.done);
    while (left.length) {
      const open = new Set(left), sum = new Map();
      for (const a of left) {
        const t = sum.get(a.c) || sum.set(a.c, { c: a.c, own: [], n: 0, all: 0 }).get(a.c);
        t.all++;
        if (!a.under.some((b) => open.has(b))) (t.n += a.n), t.own.push(a);
      }
      // A colour that can be finished now need not be taken up again. A few that ought to wait may come along: what lies round them will be cut in round them.
      for (const t of sum.values()) if (batches.length && t.all > t.own.length && t.own.length && t.all - t.own.length <= 4) (t.own = left.filter((a) => a.c === t.c)), (t.n = t.own.reduce((n, a) => n + a.n, 0));
      const some = [...sum.values()].filter((t) => t.own.length), done = some.filter((t) => t.own.length === t.all), { c, own } = (batches.length && done.length ? done : some).reduce((p, q) => (q.n > p.n ? q : p), { n: 0, own: left, c: left[0].c });
      for (const a of own) (a.done = true), (a.turn = batches.length);
      batches.push({ c, areas: own, layer: batches.length ? (own.some((a) => a.n > w * h * 0.004) ? 'mass' : 'form') : 'ground' });
      left = left.filter((a) => !a.done);
    }
    return batches;
  }

  /**
   * The first colour goes over everything, and the other large masses follow: whatever is left open later shows
   * what lies round it, and not white paper. In a drawing without soft tones the first is enough.
   */
  ground(map, batches) {
    const { w, h } = this.frame, groups = new Map();
    for (const a of map.all) {
      if (!a.n) continue;
      const g = groups.get(a.mass) || groups.set(a.mass, { n: 0, by: new Map(), own: [] }).get(a.mass);
      g.n += a.n;
      g.own.push(a);
      g.by.set(a.c, (g.by.get(a.c) || 0) + a.n);
    }
    const some = [...groups.values()].sort((p, q) => q.n - p.n).filter((g, i) => !i || g.n > w * h * 0.012), W = w + 2, H = h + 2, rank = new Map(map.all.map((a) => [a.k, 0]));
    some.forEach((g, i) => { g.c = [...g.by].reduce((p, q) => (q[1] > p[1] ? q : p))[0]; for (const a of g.own) rank.set(a.k, i); });
    for (const [i, g] of some.entries()) {
      const own = new Uint8Array(W * H), later = new Uint8Array(W * H);
      for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j++) { const k = rank.get(map.id[j]); if (k === i || !i) own[(y + 1) * W + x + 1] = 1; else if (k > i) later[(y + 1) * W + x + 1] = 1; }
      const whole = { a: { n: g.n, c: g.c, edge: 0 }, own, later, M: under(own, later, W, H), W, H, x0: -1, y0: -1 }, last = batches.at(-1);
      if (last?.c === g.c) last.whole.push(whole);
      else batches.push({ c: g.c, areas: [], whole: [whole], layer: 'ground' });
      for (const a of g.own) if (a.c === g.c) (a.done = true), (a.turn = batches.length - 1);
    }
  }

  /** The area as it is painted: a little under those that come later, and right through those that lie within it. */
  shape(a, map) {
    const { w, h } = this.frame, x0 = Math.max(-1, a.x0 - 3), y0 = Math.max(-1, a.y0 - 3), W = Math.min(w, a.x1 + 3) - x0 + 1, H = Math.min(h, a.y1 + 3) - y0 + 1, own = new Uint8Array(W * H), later = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = x + x0, Y = y + y0;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const b = map.all[map.id[Y * w + X]];
      if (b === a) own[y * W + x] = 1;
      else if (b.turn > a.turn) later[y * W + x] = 1;
    }
    return { a, own, later, M: under(own, later, W, H), W, H, x0, y0 };
  }
  global(s, p) { const q = new Array(p.length); for (let i = 0; i < p.length; i += 2) (q[i] = p[i] + s.x0), (q[i + 1] = p[i + 1] + s.y0); return q; }

  // ------------------------------------------------------------- the lines ---
  /** Puts a line on the imagined canvas. @returns the line, or null when it is too short to be one */
  stroke(p, size, c, batch) {
    const points = this.real(p);
    if (!points.length) return null;
    const it = { points, size, c, ms: this.time(points), p: this.back(points) };
    this.canvas.under(it.p, size * this.frame.q);
    this.canvas.lay(c);
    batch.lines.push(it);
    return it;
  }

  /** What the line under the brush would bring, seen from its area: what comes later may be painted over, the rest may not be spoilt. */
  gain(s) {
    const { canvas } = this, { px, hit, w } = canvas, { c } = s.a;
    let g = 0;
    for (let k = 0; k < canvas.n; k++) {
      const i = hit[k], x = (i % w) - s.x0, y = ((i / w) | 0) - s.y0;
      if (px[i] === c || (x >= 0 && y >= 0 && x < s.W && y < s.H && s.later[y * s.W + x])) continue;
      g += this.offAt(i, px[i]) - this.offAt(i, c);
    }
    return g;
  }
  /** Lines along the middle of a mask, as far as each is worth its time. */
  along(s, mask, d, batch, sizes, shortest) {
    const { q } = this.frame;
    for (const l of spines(mask, d, s.W, s.H, shortest)) {
      const p = this.global(s, simplify(steady(l.pts, false), 0.6, false)), size = this.nearest(Math.max(1, l.wide / q), sizes), points = this.real(p);
      this.canvas.under(this.back(points), size * q);
      if (this.gain(s) > this.worth * this.time(points)) this.stroke(p, size, s.a.c, batch);
    }
  }

  /** What is long and thin is drawn along its middle, as wide as it is. */
  asLine(s, batch) {
    const { a } = s, { q } = this.frame, { canvas } = this, wide = (2 * a.n) / Math.max(1, a.edge), sizes = this.flat ? this.sizes : this.few;
    if (wide > Math.min(14 * q, this.sizes.at(-1) * q) || (a.edge * a.edge) / a.n < 28) return false;
    const d = depths(s.own, s.W, s.H), found = spines(s.own, d, s.W, s.H, 4).map((l) => ({ p: this.global(s, simplify(steady(l.pts, false), 0.6, false)), size: this.nearest(Math.max(1, l.wide / q), sizes) }));
    if (!found.length) return false;
    // Would that be it, or does it have a form of its own?
    let hit = 0, over = 0;
    found.forEach((l, i) => canvas.under(l.p, l.size * q, !i));
    for (let k = 0; k < canvas.n; k++) {
      const i = canvas.hit[k], x = (i % canvas.w) - s.x0, y = ((i / canvas.w) | 0) - s.y0, j = y * s.W + x, inside = x >= 0 && y >= 0 && x < s.W && y < s.H;
      if (inside && s.own[j]) hit++;
      else if (!inside || !s.later[j]) over++;
    }
    if (hit < a.n * 0.78 || over > a.n * 0.25) return false;
    this.along(s, s.own, d, batch, sizes, 4);
    return true;
  }

  /** Cuts an area in along its border. What is left open inside it is noted for later. */
  cutIn(s, batch) {
    const { a, M, W, H } = s, { q, w } = this.frame, { px } = this.canvas, at = (i) => (((i / W) | 0) + s.y0) * w + (i % W) + s.x0;
    let n = 0, there = 0;
    for (let i = 0; i < M.length; i++) if (s.own[i]) n++, (there += px[at(i)] === a.c);
    if (there > n * 0.98) return;
    const line = this.asLine(s, batch), d = (s.d = depths(M, W, H)), r = (this.pen * q) / 2, in_ = line ? Infinity : r + 0.2;
    let deep = 0;
    for (let i = 0; i < d.length; i++) if (d[i] > deep) deep = d[i];
    s.deep = deep;
    if (deep >= in_ + 0.1) {
      for (const l of loops(d, W, H, in_)) {
        const p = this.global(s, ring(l, this.flat ? 0.3 : 0.6));
        if (l.length < 40) { // a small thing on its own has to be worth it like any other
          const points = this.real(p);
          this.canvas.under(this.back(points), r * 2);
          if (this.gain(s) < this.worth * this.time(points)) continue;
        }
        this.stroke(p, this.pen, a.c, batch);
      }
      batch.open.push(s);
    }
    // The tips and tongues that this brush is too broad for.
    const rest = new Uint8Array(M.length);
    n = 0;
    for (let i = 0; i < rest.length; i++) if (s.own[i] && px[at(i)] !== a.c && d[i] <= in_) (rest[i] = 1), n++;
    // The steps of a slanting border are left as they are: dabbing at single dots is no painting.
    if (this.flat && n > 5) for (const l of parts(rest, W)) if (l.length < 40 * q && l.filter((i) => [i - 1, i + 1, i - W, i + W].some((j) => s.own[j] && !rest[j])).length > l.length * 0.8) for (const i of l) (rest[i] = 0), n--;
    if (n > 5) this.along(s, rest, depths(rest, W, H), batch, this.flat ? this.sizes : this.few, 2);
  }
  /** What of an area has no paint yet, of its own mask. */
  open(s, least = 0) {
    const { w } = this.frame, { px } = this.canvas, out = new Uint8Array(s.M.length);
    let n = 0;
    for (let i = 0; i < out.length; i++) if (s.M[i] && s.d[i] > least && px[((i / s.W | 0) + s.y0) * w + (i % s.W) + s.x0] !== s.a.c) (out[i] = 1), n++;
    return { mask: out, n };
  }

  /** Fills what has been cut in, every bit of it for itself: with the bucket where that is quicker, or else to and fro. */
  fillIn(batch) {
    const { q, w } = this.frame, { pace, canvas } = this, r = (this.pen * q) / 2, bits = [];
    let saved = 0;
    for (const s of batch.open) for (const list of parts(this.open(s, r - 0.2).mask, s.W)) {
      const lines = list.length / (this.pen * q * 0.86) + 1, by = (lines / q / pace.stride + Math.sqrt(list.length) / (this.pen * q)) * pace.step;
      const deep = list.reduce((m, i) => Math.max(m, s.d[i]), 0);
      const bit = { s, list, gain: this.tools.fill && deep > r + 1.5 ? by - pace.click : 0 };
      saved += Math.max(0, bit.gain);
      bits.push(bit);
    }
    const bucket = saved > 2 * pace.tool ? bits.filter((b) => b.gain > 0) : [], by = new Map();
    for (const b of bits) if (!bucket.includes(b)) by.has(b.s) ? by.get(b.s).push(b.list) : by.set(b.s, [b.list]);
    for (const [s, lists] of by) this.toAndFro(s, lists.flat(), batch);
    this.connect(batch); // before the bucket comes: a line over an open area would divide it
    for (const { s, list } of bucket) {
      const open = list.filter((i) => canvas.px[(((i / s.W) | 0) + s.y0) * w + (i % s.W) + s.x0] !== s.a.c), at = open.reduce((p, i) => (s.d[i] > s.d[p] ? i : p), open[0]);
      if (open.length < 12) continue;
      const [to] = this.real([(at % s.W) + s.x0, ((at / s.W) | 0) + s.y0]), [X, Y] = this.back([to]).map(Math.round);
      let over = 0;
      if (canvas.px[Y * w + X] === s.a.c) continue;
      canvas.flood(X, Y);
      for (let j = 0; j < canvas.n; j++) { const i = canvas.hit[j], u = (i % w) - s.x0, v = ((i / w) | 0) - s.y0; if (u < 0 || v < 0 || u >= s.W || v >= s.H || !s.M[v * s.W + u]) over++; }
      if (over > 2) { // the border is not closed there
        this.toAndFro(s, list, (batch.late ||= { lines: [] }));
        continue;
      }
      canvas.lay(s.a.c);
      batch.clicks.push({ points: [to], ms: pace.click, p: [X, Y] });
      // An older colour may run through it: what that left open is filled on its own.
      for (const l of parts(this.open(s, r + 1.5).mask, s.W)) if (l.length > 30 && l.length < open.length && list.includes(l[0])) bucket.push({ s, list: l });
    }
  }
  /** Changing the size pays only where there is a lot to cover. */
  widest(s, n) { return n < 260 * (this.pen * this.frame.q) ** 2 ? this.pen : this.sizes.reduce((best, z) => (z * this.frame.q <= Math.min(s.deep * 1.5, 60) ? z : best), this.pen); }
  toAndFro(s, list, batch) {
    const { q, w } = this.frame, { px } = this.canvas, mask = new Uint8Array(s.M.length);
    for (const z of [...new Set([this.widest(s, list.length), this.pen])]) {
      let n = 0;
      mask.fill(0);
      for (const i of list) if (px[((i / s.W | 0) + s.y0) * w + (i % s.W) + s.x0] !== s.a.c) (mask[i] = 1), n++;
      if (n) for (const p of sweeps(s.d, mask, s.W, s.H, z * q)) this.stroke(this.global(s, p), z, s.a.c, batch);
    }
  }

  /** An area that is still to come and will be painted over by hand may be crossed; through a large one the bucket would not get. */
  small(a, batch) { return a.turn > batch.turn && a.n < 150 * (this.pen * this.frame.q) ** 2; }

  /** From one line on to the nearest, and without lifting where the way there has that colour anyway. */
  connect(batch) {
    const { q } = this.frame, { canvas } = this, by = new Map(), out = [];
    for (const l of batch.lines) by.has(l.size) ? by.get(l.size).push(l) : by.set(l.size, [l]);
    for (const [size, own] of [...by].sort((a, b) => b[1].length - a[1].length)) {
      let end = null;
      const rest = own;
      while (rest.length) {
        let best = 0, turn = 0, near = Infinity;
        if (end) for (let i = 0; i < rest.length; i++) {
          const p = rest[i].points, closed = p.length > 4 && p[0].x === p.at(-1).x && p[0].y === p.at(-1).y;
          for (let k = 0; k < p.length; k += closed ? Math.max(1, p.length >> 4) : Math.max(1, p.length - 1)) { const e = Math.abs(p[k].x - end.x) + Math.abs(p[k].y - end.y); if (e < near) (near = e), (best = i), (turn = k); }
        }
        const [l] = rest.splice(best, 1);
        let p = l.points;
        if (turn) p = p[0].x === p.at(-1).x && p[0].y === p.at(-1).y && turn < p.length - 1 ? [...p.slice(turn), ...p.slice(1, turn + 1)] : [...p].reverse();
        const last = out.at(-1), go = end && last?.size === size && near * this.pace.step / this.pace.stride < this.pace.lift * 0.8;
        let joined = false;
        if (go) {
          canvas.under(this.back([end, p[0]]), size * q);
          joined = true;
          for (let k = 0; k < canvas.n && joined; k++) { const i = canvas.hit[k]; joined = canvas.px[i] === batch.c || !!this.now && this.small(this.now.all[this.now.id[i]], batch); }
          if (joined) canvas.lay(batch.c);
        }
        if (joined) (last.points = last.points.concat(p)), (last.ms = this.time(last.points));
        else out.push({ points: p, size, ms: this.time(p) });
        end = p.at(-1);
      }
    }
    batch.lines = out;
  }

  // -------------------------------------------------------------- together ---
  paint(map) {
    const { w, h } = this.frame;
    this.canvas = new Canvas(w, h);
    const batches = this.order(map);
    this.now = map;
    for (const [turn, b] of batches.entries()) {
      Object.assign(b, { turn, lines: [], clicks: [], open: [] });
      for (const s of b.whole || []) this.cutIn(s, b);
      for (const a of b.areas) this.cutIn(this.shape(a, map), b);
      this.fillIn(b);
      b.open = b.areas = null;
    }
    this.now = null;
    this.batches = batches.filter((b) => b.lines.length || b.clicks.length);
    for (const b of this.leftovers(map)) this.batches.push(b);
    return this.steps();
  }

  /** What no broad brush got to: tips, corners, the gaps between. Only where it can be seen. */
  leftovers({ id, all }, worth = this.worth) {
    const { w, h, q } = this.frame, { canvas, pace } = this, { px } = canvas, want = new Int32Array(w * h).fill(-1), found = new Map(), is = (i, c) => px[i] === c || (px[i] < 0 && this.set[c][0] > 0.985); // bare paper is white too
    for (let i = 0; i < want.length; i++) { const c = all[id[i]].c; if (px[i] !== c && this.offAt(i, px[i]) > this.offAt(i, c) + 0.002) want[i] = c; }
    const p = pieces(want, w, h), box = p.colour.map((c) => ({ c, n: 0, gain: 0, x0: w, y0: h, x1: 0, y1: 0, by: 0 }));
    for (let i = 0; i < want.length; i++) if (want[i] >= 0) {
      const b = box[p.id[i]], x = i % w, y = (i / w) | 0;
      b.n++;
      b.gain += this.offAt(i, px[i]) - this.offAt(i, want[i]);
      if ((x && is(i - 1, b.c)) || (x < w - 1 && is(i + 1, b.c)) || (y && is(i - w, b.c)) || (y < h - 1 && is(i + w, b.c))) b.by++;
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
    }
    box.forEach((b, k) => {
      if (b.c < 0 || b.gain < worth * pace.lift) return;
      if (this.flat && b.by > b.n * 0.8 && b.n < 40 * q) return; // the steps of a slanting border, not a thing of its own
      const x0 = b.x0 - 2, y0 = b.y0 - 2, W = b.x1 - b.x0 + 5, H = b.y1 - b.y0 + 5, mask = new Uint8Array(W * H);
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (p.id[y * w + x] === k) mask[(y - y0) * W + x - x0] = 1;
      for (const l of spines(mask, depths(mask, W, H), W, H, 2)) {
        const line = this.global({ x0, y0 }, simplify(steady(l.pts, false), 0.6, false)), size = this.nearest(Math.max(1, l.wide / q)), points = this.real(line);
        canvas.under(this.back(points), size * q);
        let g = 0;
        for (let j = 0; j < canvas.n; j++) { const i = canvas.hit[j]; g += this.offAt(i, px[i]) - this.offAt(i, b.c); }
        if (g < worth * this.time(points)) continue;
        canvas.lay(b.c);
        const own = found.get(b.c) || found.set(b.c, { c: b.c, layer: 'detail', lines: [], clicks: [], gain: 0 }).get(b.c);
        own.lines.push({ points, size, ms: this.time(points) });
        own.gain += g;
      }
    });
    const out = [...found.values()].filter((b) => b.gain > worth * (pace.again + pace.tool + b.lines.reduce((n, l) => n + l.ms, 0)));
    for (const b of out) this.connect(b);
    return out.sort((a, b) => b.gain - a.gain);
  }

  steps() {
    const { pace } = this, out = [], known = new Set();
    let ms = 0, tool = null, size = null, c = null;
    const put = (b, name, lines, z) => {
      if (!lines.length) return;
      if (c !== b.c) (ms += known.has(b.c) || this.ink[b.c].there ? pace.again : pace.colour), known.add((c = b.c));
      if (tool !== name) (ms += tool ? pace.tool : 0), (tool = name);
      if (z && size !== z) (ms += pace.size), (size = z);
      const { rgb, swatch } = this.ink[b.c];
      out.push({ tool: name, size: z, rgb, swatch, strokes: lines.map((l) => l.points), ms: lines.map((l) => Math.round(l.ms)), layer: b.layer });
      for (const l of lines) ms += l.ms;
    };
    for (const b of this.batches) {
      const sizes = [...new Set(b.lines.map((l) => l.size))].sort((x, y) => (y === size) - (x === size) || y - x);
      for (const z of sizes) put(b, this.toolFor(z), b.lines.filter((l) => l.size === z), z);
      put(b, 'fill', b.clicks, null);
      if (b.late) for (const z of new Set(b.late.lines.map((l) => l.size))) put(b, this.toolFor(z), b.late.lines.filter((l) => l.size === z), z);
    }
    return { steps: out, ms: Math.round(ms) };
  }

  /** @param box the whole canvas with its white margins, or else only where the picture lies */
  expected(box) {
    const { w, h, x, y, q } = this.frame, W = box ? Math.round(box.w * q) : w, H = box ? Math.round(box.h * q) : h, u = box ? Math.round((x - box.x) * q) : 0, v = box ? Math.round((y - box.y) * q) : 0, data = new Uint8ClampedArray(W * H * 4).fill(255);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const c = this.canvas.px[j * w + i], o = ((j + v) * W + i + u) * 4;
      if (c < 0 || i + u >= W || j + v >= H) continue;
      const { rgb } = this.ink[c];
      (data[o] = rgb[0]), (data[o + 1] = rgb[1]), (data[o + 2] = rgb[2]);
    }
    return { width: W, height: H, data };
  }

  // ------------------------------------------------------- outlines and lines ---
  /** Another colour in his hand. @returns its number */
  mix(rgb) {
    const there = this.ink.findIndex((c) => c.rgb.join() === rgb.join());
    if (there >= 0) return there;
    this.ink.push({ rgb, swatch: null });
    return this.set.push(spaceOf(...rgb)) - 1;
  }

  /** The borders between areas that differ, drawn with a pen in one sure line each: that is what makes a drawing of coloured areas. */
  outlined({ id, all }, { least = 0.09, most = 220 } = {}) {
    const { w, h, q } = this.frame, { set, canvas } = this, mark = new Uint8Array(w * h), dark = set.map((c) => least < 0.1 && c[0] < 0.3), slight = (a) => a.n < 90 || (2 * a.n) / a.edge < 7 * q; // a line of its own
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, a = all[id[i]];
      for (const j of [i + 1, i + w]) {
        const b = all[id[j]];
        if (b === a || dark[a.c] || dark[b.c] || slight(a) || slight(b)) continue;
        // Cream on white paper needs its line more than anything; a pale shadow on the floor needs none.
        if (Math.hypot(set[a.c][0] - set[b.c][0], set[a.c][1] - set[b.c][1], set[a.c][2] - set[b.c][2]) > least || (least < 0.1 && Math.abs(set[a.c][2] - set[b.c][2]) > 0.03 && Math.max(set[a.c][2], set[b.c][2]) > 0.03)) mark[i] = mark[j] = 1;
      }
    }
    const pen = this.nearest(3), c = this.mix(INK), batch = { c, layer: 'line', lines: [], clicks: [] }, d = depths(mark, w, h);
    for (const l of spines(mark, d, w, h, 9 * q).sort((a, b) => b.pts.length - a.pts.length).slice(0, most)) this.stroke(simplify(steady(l.pts, false, 4), 0.6, false), pen, c, batch);
    if (!batch.lines.length) return;
    this.connect(batch);
    this.batches.push(batch);
    canvas.n = 0;
  }

  /** A drawing in lines alone: the borders of the large forms first, then what lies within them, no line twice. */
  sketch() {
    const { w, h, q } = this.frame, { image, pace } = this, limit = this.seconds * 1000, map = this.areas(limit * 0.45);
    Object.assign(this, { canvas: new Canvas(w, h), batches: [] });
    // What is really dark is laid in as solid black, as with a brush pen: a pupil, a helmet, deep shade.
    const ink = this.mix(INK), solid = { c: ink, turn: 0, layer: 'mass', lines: [], clicks: [], open: [] };
    for (const a of map.all) if (a.n && this.set[a.c][0] < 0.2 && a.n > 40 * q) this.cutIn(this.shape(Object.assign(a, { c: ink, turn: 0 }), map), solid);
    this.fillIn(solid);
    if (solid.lines.length) this.batches.push(solid);
    this.outlined(map, { least: 0.13, most: 400 });
    if (this.batches.at(-1)?.layer !== 'line') this.batches.push({ c: ink, layer: 'line', lines: [], clicks: [] });
    const batch = this.batches.at(-1), { px } = this.canvas, inked = Uint8Array.from(px, (c) => (c < 0 ? 1 : 0)), pen = this.nearest(2);
    let away = depths(inked, w, h), ms = this.steps().ms;
    const { strokes } = require('./replicate').replicate(image, { medium: 'lines', size: 560, detail: 1.2 }), k = w / image.width;
    for (const s of strokes) {
      if (ms > limit * 0.95 || s.pts.length < 8) break;
      const p = s.pts.map((v) => v * k - 0.5);
      let near = 0, look = 0;
      for (let i = 0; i < p.length; i += 2) { const at = clamp(Math.round(p[i + 1]), 0, h - 1) * w + clamp(Math.round(p[i]), 0, w - 1); near += away[at] < 5 * q; look += this.weight[at]; }
      if (near > p.length * 0.2 || length(p) < (look * 2 > p.length * 3.5 ? 14 : 34) * q) continue;
      ms += this.stroke(simplify(steady(p, false), 0.6, false), pen, batch.c, batch)?.ms || 0;
    }
    this.connect(batch);
    this.map = null;
    return this.steps();
  }

  // -------------------------------------------------------------- a second look ---
  /** What is on the canvas now, as numbers of colours; what he has not mixed himself gets a number as well. */
  take(seen, box) {
    const { w, h, x, y, q } = this.frame, kx = seen.width / box.w, ky = seen.height / box.h, { px } = (this.canvas = new Canvas(w, h)), own = this.ink.length, known = new Map();
    this.set.length = own;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const X = clamp(Math.floor((x - box.x + (i + 0.5) / q) * kx), 0, seen.width - 1), Y = clamp(Math.floor((y - box.y + (j + 0.5) / q) * ky), 0, seen.height - 1), o = (Y * seen.width + X) * 4, key = ((seen.data[o] >> 2) << 12) | ((seen.data[o + 1] >> 2) << 6) | (seen.data[o + 2] >> 2);
      let c = known.get(key);
      if (c === undefined) {
        const at = spaceOf(seen.data[o], seen.data[o + 1], seen.data[o + 2]);
        let best = -1, d = Math.hypot(at[0] - this.paper[0], at[1], at[2]);
        for (let k = 0; k < this.set.length; k++) { const s = this.set[k], e = Math.hypot(at[0] - s[0], at[1] - s[1], at[2] - s[2]); if (e < d) (d = e), (best = k); }
        c = d < 0.045 || this.set.length > 3000 ? best : this.set.push(at) - 1;
        known.set(key, c);
      }
      px[j * w + i] = c;
    }
  }

  /** Paints what is still wrong, the worst first, as long as there is time. */
  mend({ id, all }, limit) {
    const { w, h, q } = this.frame, { canvas, pace } = this, { px } = canvas, want = new Int32Array(w * h).fill(-1), by = new Map();
    for (let i = 0; i < want.length; i++) { const { c } = all[id[i]]; if (px[i] !== c && this.offAt(i, px[i]) > this.offAt(i, c) + 0.004) want[i] = c; }
    const p = pieces(want, w, h), some = p.colour.map((c, k) => ({ k, c, n: 0, gain: 0, x0: w, y0: h, x1: 0, y1: 0, edge: 0, stray: 0 }));
    // A colour that belongs right beside this place has only slipped a little; one that does not is a stray line.
    const slipped = (i, x, y) => { for (const r of [1, 2, 3]) for (const [u, v] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (x + u >= 0 && y + v >= 0 && x + u < w && y + v < h && all[id[i + v * w + u]].c === px[i]) return true; return false; };
    for (let i = 0; i < want.length; i++) {
      if (want[i] < 0) continue;
      const a = some[p.id[i]], x = i % w, y = (i / w) | 0;
      a.n++;
      if (px[i] >= 0 && this.offAt(i, px[i]) > this.weight[i] * 0.02 && !slipped(i, x, y)) a.stray++;
      a.gain += this.offAt(i, px[i]) - this.offAt(i, a.c);
      for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, y ? i - w : i, y < h - 1 ? i + w : i]) if (p.id[j] !== a.k) a.edge += 0.85;
      if (x < a.x0) a.x0 = x; if (x > a.x1) a.x1 = x; if (y < a.y0) a.y0 = y; if (y > a.y1) a.y1 = y;
    }
    for (const a of some) {
      if (a.c < 0 || a.n < 9 || ((2 * a.n) / a.edge < 1.7 && a.stray < Math.max(9, a.n * 0.6))) continue; // a hair's breadth beside the line is no fault
      a.ms = pace.lift * 1.5 + (a.edge * pace.step) / 6 / q;
      if (a.gain < this.worth * a.ms) continue;
      const g = by.get(a.c) || by.set(a.c, { c: a.c, own: [], gain: 0, ms: pace.colour }).get(a.c);
      g.own.push(a);
      (g.gain += a.gain), (g.ms += a.ms);
    }
    let ms = 0;
    this.batches = [];
    for (const g of [...by.values()].sort((a, b) => b.gain / b.ms - a.gain / a.ms)) {
      if (ms + g.ms > limit) {
        g.own = g.own.sort((a, b) => b.gain / b.ms - a.gain / a.ms).filter((a) => (g.left ??= limit - ms - pace.colour) > a.ms && ((g.left -= a.ms), true));
        if (!g.own.length) continue;
        g.ms = pace.colour + g.own.reduce((n, a) => n + a.ms, 0);
      }
      const batch = { c: g.c, turn: 0, layer: 'detail', lines: [], clicks: [], open: [] };
      for (const a of g.own) {
        const x0 = a.x0 - 2, y0 = a.y0 - 2, W = a.x1 - a.x0 + 5, H = a.y1 - a.y0 + 5, own = new Uint8Array(W * H);
        for (let y = a.y0; y <= a.y1; y++) for (let x = a.x0; x <= a.x1; x++) if (p.id[y * w + x] === a.k) own[(y - y0) * W + x - x0] = 1;
        this.cutIn({ a, own, M: own, later: new Uint8Array(W * H), W, H, x0, y0 }, batch);
      }
      this.fillIn(batch);
      if (!batch.lines.length && !batch.clicks.length) continue;
      this.batches.push(batch);
      ms += pace.colour + [...batch.lines, ...batch.clicks].reduce((n, l) => n + l.ms, batch.clicks.length ? pace.tool * 2 : 0);
    }
    return ms;
  }
}

/** The pieces of a mask, each as a list of its places. */
function parts(mask, W) {
  const left = Uint8Array.from(mask), out = [];
  for (let s = 0; s < left.length; s++) {
    if (!left[s]) continue;
    const list = [s];
    left[s] = 0;
    for (let k = 0; k < list.length; k++) for (const o of [1, -1, W, -W]) if (left[list[k] + o]) (left[list[k] + o] = 0), list.push(list[k] + o);
    out.push(list);
  }
  return out;
}

/** A mask that runs on a little under what comes later, and right through what lies within it and comes later. */
function under(own, later, W, H) {
  const M = Uint8Array.from(own);
  for (let t = 1; t <= TRAP; t++) {
    const add = [];
    for (let i = W; i < M.length - W; i++) if (!M[i] && later[i] && (M[i - 1] || M[i + 1] || M[i - W] || M[i + W] || (t === 1 && (M[i - W - 1] || M[i - W + 1] || M[i + W - 1] || M[i + W + 1])))) add.push(i);
    for (const i of add) M[i] = 1;
  }
  // Holes that are painted later need no border now.
  const seen = Uint8Array.from(M), stack = [];
  for (let s = 0; s < M.length; s++) {
    if (seen[s]) continue;
    const hole = [s];
    let free = true;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      if (!later[i] || !x || !y || x === W - 1 || y === H - 1) free = false; // or it goes on outside
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j]) (seen[j] = 1), stack.push(j), hole.push(j);
    }
    if (free) for (const i of hole) M[i] = 1;
  }
  return M;
}

/** Notes in every area that lies wholly within this one that it comes later. */
function within(r) {
  const seen = new Set([r]);
  for (const s of r.near) {
    if (seen.has(s)) continue;
    const own = [s];
    let free = true;
    seen.add(s);
    for (let i = 0; i < own.length; i++) {
      if (own[i].rim) free = false;
      for (const o of own[i].near) if (!seen.has(o)) seen.add(o), own.push(o);
    }
    if (free) for (const a of own) a.under.push(r);
  }
}

/** A drawing or a logo has areas that are really of one colour; a photo has none. */
function isFlat({ L, A, B, w, h }) {
  let same = 0, n = 0;
  for (let y = 2; y < h - 6; y += 5) for (let x = 2; x < w - 6; x += 5) {
    const i = y * w + x, j = i + 4 * w + 4;
    n++;
    if (Math.abs(L[i] - L[j]) + Math.abs(A[i] - A[j]) + Math.abs(B[i] - B[j]) < 0.004) same++;
  }
  return same > n * 0.6;
}

/** Where only the program's own colours are to be had, soft ones would all come out grey. */
function livelier({ L, A, B }) {
  for (let i = 0; i < L.length; i++) (L[i] = clamp(L[i] * 1.02, 0, 1)), (A[i] *= 1.45), (B[i] *= 1.45);
}

/** Tells two pictures of one size apart. */
const mark = ({ data }) => { let n = data.length; for (let i = 0; i < data.length; i += 997) n = (Math.imul(n, 31) + data[i]) | 0; return n; };
let last = null; // the picture that is being painted, for the second look at it

/**
 * @param image { width, height, data: RGBA } @param box { x, y, w, h } of the canvas, in pixels of the screen
 * @param opts { seconds: a number or one of LADDER, tools: { sizes, brushes, fill, custom, colours }, style: 'copy' | 'drawing' | 'line', pace, seed }
 * @returns { steps: [{ tool, size, rgb, swatch, strokes: [[{ x, y }]], ms: [], layer }], ms, expected: the whole box as it should look, score, frame, colours }
 */
function planPicture(image, box, opts = {}) {
  const p = new Painter(image, box, opts), limit = p.seconds * 1000, out = (done, of) => {
    last = { p, box, mark: mark(image) };
    return { ...done, expected: p.expected(box), frame: { x: p.frame.x, y: p.frame.y, w: p.frame.W, h: p.frame.H }, colours: done.steps.reduce((n, s) => n.add(s.rgb.join()), new Set()).size, score: score(of, p.expected()) };
  };
  if (p.style === 'line' && !(p.look(), p.flat && p.paperish())) return out(p.sketch(), image);
  if (!p.goal) p.look();
  const { pace } = p;
  let budget = (p.flat ? 1 : 0.78) * Math.max(limit * 0.35, limit - Math.min(p.set.length, 8 + p.seconds / 13) * (pace.colour + pace.tool * 2 + pace.again)), best = null;
  // The guess at how long it takes is put right by what it really came to. Kept is the fullest that is still in time.
  for (let k = 0, low = 0, high = Infinity, was = 0, begun = Date.now(); k < 4; k++) {
    if (best && !best.late && Date.now() - begun > PATIENCE) break; // on a slow PC a good plan now is better than a fuller one later
    const map = p.areas(budget), done = p.paint(map), late = done.ms > limit * 1.03;
    if (!best || (late ? best.late && done.ms < best.done.ms : best.late || done.ms > best.done.ms)) best = { done, late, map, canvas: p.canvas, batches: p.batches, worth: p.worth };
    if (!late && (done.ms > limit * 0.88 || p.worth <= p.floor || done.ms === was)) break;
    if (late) high = budget;
    else low = budget;
    was = done.ms;
    budget = high < Infinity && low ? (low + high) / 2 : budget * clamp((limit * (late ? 0.93 : 0.97)) / done.ms, 0.45, 2.5);
  }
  let { done } = best;
  Object.assign(p, { map: best.map, canvas: best.canvas, batches: best.batches, worth: best.worth });
  if (p.style === 'drawing' && p.flat) p.outlined(p.map), (done = p.steps());
  return out(done, image);
}

/**
 * More steps for where the canvas differs most from the picture.
 * @param seen what is on the whole box now
 * @returns { steps, ms }, without steps when it is as good as it gets
 */
function touchUp(image, seen, box, opts = {}) {
  let p = last && last.mark === mark(image) && ['x', 'y', 'w', 'h'].every((k) => last.box[k] === box[k]) && last.p;
  if (p && !p.map) return { steps: [], ms: 0 }; // a sketch
  const limit = secondsOf(opts.seconds ?? 45, 4) * 1000;
  if (!p) {
    p = new Painter(image, box, { ...opts, seconds: LADDER.normal });
    p.look();
    p.map = p.areas(LADDER.normal * 600);
  }
  p.take(seen, box);
  const used = p.mend(p.map, limit), first = p.batches;
  // It is as it was planned, and there is time: then to what there was no time for.
  if (limit - used > 12000 && p.style !== 'drawing') {
    p.map = p.areas(p.seconds * 600 + limit * 3);
    p.mend(p.map, limit - used);
    p.batches = [...first, ...p.batches];
  }
  return p.steps();
}

// --------------------------------------------------------------- how good ---
/**
 * How near a picture comes to another, as the eye sees it, 0 to 100: its colours from a little
 * way off, and whether the same borders are in the same places, coarse and fine.
 */
function score(image, seen) {
  const k = Math.min(1, 420 / Math.max(image.width, image.height)), w = Math.max(8, Math.round(image.width * k)), h = Math.max(8, Math.round(image.height * k)), a = goalOf(image, w, h), b = goalOf(seen, w, h), n = w * h;
  let far = 0, like = 0;
  const soft = [a, b].map((g) => [g.L, g.A, g.B].map((v) => blur(v, w, h, 1, 2))), t = 1.5 / HUE;
  for (let i = 0; i < n; i++) far += Math.min(0.35, Math.hypot(soft[0][0][i] - soft[1][0][i], t * (soft[0][1][i] - soft[1][1][i]), t * (soft[0][2][i] - soft[1][2][i])));
  for (const r of [1, 3]) {
    const m = [a, b].map((g) => blur(g.L, w, h, r, 2)), own = [a, b].map((g, j) => blur(g.L.map((v, i) => (v - m[j][i]) ** 2), w, h, r, 2)), both = blur(a.L.map((v, i) => (v - m[0][i]) * (b.L[i] - m[1][i])), w, h, r, 2);
    let sum = 0, all = 0;
    for (let i = 0; i < n; i++) { const f = 0.02 + Math.sqrt(Math.max(0, own[0][i])); sum += f * ((2 * both[i] + 6e-4) / (own[0][i] + own[1][i] + 6e-4)); all += f; }
    like += Math.max(0, sum / all) / 2;
  }
  return Math.round(1000 * (0.55 * Math.max(0, 1 - far / n / 0.16) + 0.45 * like)) / 10;
}

module.exports = { planPicture, touchUp, score, Painter, LADDER, PACE };
