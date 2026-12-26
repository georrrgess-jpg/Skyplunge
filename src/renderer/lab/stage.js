// The picture one can go into. A topic is a tree of places: each has a picture of its own, 1600 x 900 units, and lies in a
// round window at some part of the place before it. Zooming goes from one into the next without a break, and each is drawn
// anew for the size it has. The words are real buttons over the picture; what moves and shines is on the canvas.
//
//   paint = { sim(v) => { at(t) => m }, places: { id: (kit, m, s) => {} }, follow: { place: { part: (m) => [x, y] } },
//             drags: { place: [{ var, name, dir: 'x' | 'y' | 'turn', at: (m, v) => [x, y], to: (x, y, v, m) => value }] } }
//   s = { v, t, clock: seconds for what only lives, show: { layer: true }, calm, picked }
import { Kit, alpha, clamp, smooth, tone } from './paint.js';

export const W = 1600, H = 900;
const ENTER = 0.36; // of the shorter side: from here on one is in the next place
const flat = (s) => String(s).toLowerCase();

/** The places by name, each with the part it lies in. */
export function treeOf(topic) {
  const all = new Map(topic.places.map((p) => [p.id, { ...p, up: null, at: null, kids: [] }]));
  for (const p of all.values()) for (const part of p.parts || []) {
    const kid = part.inside && all.get(part.inside);
    if (kid && !kid.up && kid !== p && kid.id !== topic.places[0].id) Object.assign(kid, { up: p, at: part }), p.kids.push(kid);
  }
  return { all, root: all.get(topic.places[0].id) };
}
const whereOf = (paint, place, part, m) => paint.follow?.[place.id]?.[part.id]?.(m) || part.at || [W / 2, H / 2];
/** The middle of the round window: at the part itself, or beside it with lines that lead there. */
const glassOf = (paint, place, part, m) => part.glass || whereOf(paint, place, part, m);
/** A place in the units of the first one: { k, x, y }, moving along with the part it lies in. */
function layOf(paint, place, m) {
  if (!place.up) return { k: 1, x: 0, y: 0 };
  const up = layOf(paint, place.up, m), [x, y] = glassOf(paint, place.up, place.at, m), k = (up.k * (place.at.lens || 56)) / (H / 2);
  return { k, x: up.x + up.k * x - (k * W) / 2, y: up.y + up.k * y - (k * H) / 2 };
}

/** Draws a place and all that can be seen in it. @param o { paint, m, s, cam: { x, y, z } in units of the first place, w, h: pixels } */
function drawPlace(kit, place, o) {
  const { paint, m, s, cam, w, h } = o, a = layOf(paint, place, m), px = cam.z * a.k, { g } = kit;
  const sx = w / 2 + (a.x - cam.x) * cam.z, sy = h / 2 + (a.y - cam.y) * cam.z, least = Math.min(w, h);
  const holes = place.kids.map((kid) => {
    const [x, y] = glassOf(paint, place, kid.at, m), r = (kid.at.lens || 56) * px, cx = sx + x * px, cy = sy + y * px, spot = kid.at.glass && whereOf(paint, place, kid.at, m);
    const wide = r * (1 + 2.6 * smooth(0.27 * least, 0.44 * least, r)), far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
    return { kid, r, cx, cy, wide, spot: spot && [sx + spot[0] * px, sy + spot[1] * px], covers: wide >= far, seen: r > 15 && cx + wide > 0 && cy + wide > 0 && cx - wide < w && cy - wide < h };
  });
  const all = holes.find((x) => x.covers);
  if (all) return drawPlace(kit, all.kid, o); // nothing of this one can be seen any more
  const set = () => {
    g.setTransform(kit.dpr * px, 0, 0, kit.dpr * px, kit.dpr * sx, kit.dpr * sy);
    kit.px = px;
    kit.view = { x0: -sx / px, y0: -sy / px, x1: (w - sx) / px, y1: (h - sy) / px };
  };
  set();
  g.save();
  kit.mute = o.cur !== undefined && place.id !== o.cur;
  try {
    paint.places[place.id]?.(kit, m, { ...s, here: place.id === o.cur });
  } catch (e) {
    if (!drawPlace.told) console.error((drawPlace.told = e)); // one thing that cannot be drawn does not take the picture along
  }
  g.restore();
  for (const x of holes.filter((q) => q.seen)) {
    const show = smooth(15, 30, x.r), rim = 1 - smooth(0.3 * least, 0.42 * least, x.r);
    g.save();
    g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0);
    g.globalAlpha *= show;
    if (rim > 0.02 && x.spot) leads(kit, x, rim);
    if (rim > 0.02) {
      g.beginPath();
      g.arc(x.cx, x.cy + 3, x.wide + 2, 0, 7);
      g.fillStyle = alpha(kit.c.shade, 0.35 * rim);
      g.fill();
    }
    g.beginPath();
    g.arc(x.cx, x.cy, x.wide, 0, 7);
    g.clip();
    drawPlace(kit, x.kid, o);
    g.restore();
    if (rim > 0.02) {
      g.save();
      g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0);
      g.globalAlpha *= show * rim;
      for (const [d, c, lw] of [[0, tone(kit.c.brass, kit.dark ? 0.1 : -0.1), 3], [-2.2, alpha('#ffffff', kit.dark ? 0.5 : 0.85), 1]]) {
        g.beginPath();
        g.arc(x.cx, x.cy, Math.max(1, x.wide + d), 0, 7);
        g.strokeStyle = c;
        g.lineWidth = lw;
        g.stroke();
      }
      g.restore();
    }
    set();
  }
}
/** From the place itself to the window beside it: a small ring, and the two lines of a magnifying glass. */
function leads(kit, { cx, cy, wide, spot: [x, y] }, a) {
  const { g, c } = kit, d = Math.hypot(cx - x, cy - y), r = Math.max(7, Math.min(16, wide * 0.18)), turn = Math.atan2(cy - y, cx - x), open = Math.acos(Math.max(-1, Math.min(1, (r - wide) / d)));
  if (d < wide + r) return;
  const col = tone(c.brass, kit.dark ? 0.1 : -0.1);
  g.save();
  g.globalAlpha *= a;
  const [p, q] = [open, -open].map((o) => [[x + Math.cos(turn + o) * r, y + Math.sin(turn + o) * r], [cx + Math.cos(turn + o) * wide, cy + Math.sin(turn + o) * wide]]);
  g.beginPath(); g.moveTo(...p[0]); g.lineTo(...p[1]); g.lineTo(...q[1]); g.lineTo(...q[0]); g.closePath();
  g.fillStyle = alpha(c.brass, 0.1); g.fill();
  g.strokeStyle = alpha(col, 0.75); g.lineWidth = 1.3;
  for (const [from, to] of [p, q]) { g.beginPath(); g.moveTo(...from); g.lineTo(...to); g.stroke(); }
  g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 2; g.strokeStyle = col; g.stroke();
  g.restore();
}
/** One picture that stands still, for a cover or the small map. @param frame { x, y, w }: what of the first place is to be seen */
export function still(topic, paint, canvas, { place = topic.places[0].id, frame = { x: W / 2, y: H / 2, w: W }, m, s = {}, look, w, h, dpr = 1, text = false }) {
  const { all, root } = treeOf(topic), at = all.get(place) || root, kit = new Kit(canvas.getContext('2d'), look), a = layOf(paint, at, m);
  if (m) m.clock ??= 0;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  kit.dpr = dpr;
  if (!text) kit.text = () => kit;
  const z = Math.max(w / frame.w, h / (frame.h || (frame.w * h) / w)) / a.k;
  drawPlace(kit, at.up ? at : root, { paint, m, s: { v: {}, t: 0, clock: 0, show: {}, calm: true, ...s }, cam: { x: a.x + frame.x * a.k, y: a.y + frame.y * a.k, z }, w, h });
}

/** "2 mm": a round length that is about `most` pixels long. @param metres of the width of the place  @returns { px, words } */
const UNITS = [[1e-12, 'pm'], [1e-9, 'nm'], [1e-6, 'µm'], [1e-3, 'mm'], [1e-2, 'cm'], [1, 'm'], [1e3, 'km'], [1e9, 'million km'], [1.495978707e11, 'AU']];
export function ruler(metres, pxWide, most = 110) {
  if (!(metres > 0)) return null;
  const per = metres / pxWide, want = per * most, [unit, name] = UNITS.findLast(([u]) => want >= u * (u === 1e9 ? 1 : 0.999)) || UNITS[0], n = want / unit, ten = 10 ** Math.floor(Math.log10(n)), len = [5, 2, 1].map((q) => q * ten).find((q) => q <= n) || ten;
  return { px: (len * unit) / per, words: `${len >= 1000 ? len.toLocaleString('en') : Number(len.toPrecision(3))} ${name}` };
}

export class Stage {
  /** @param o { topic, paint, look, calm(), onpick(part | null), onplace(place), ondrag(var, value), onmove() } */
  constructor(o) {
    Object.assign(this, o, treeOf(o.topic));
    const el = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
    this.el = el('div', 'lab-stage');
    this.canvas = el('canvas', 'lab-canvas');
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'img');
    this.words = el('div', 'lab-labels');
    this.el.append(this.canvas, this.words);
    this.kit = new Kit(this.canvas.getContext('2d', { alpha: false }), this.look);
    this.cur = this.root;
    this.cam = { x: W / 2, y: H / 2, z: 0.5 }; // in units of the place one is in
    this.show = {};
    this.picked = null;
    this.clock = 0;
    this.inset = { top: 10, right: 8, bottom: 10, left: 8 };
    this.labels = new Map();
    this.times = [];
    this.gaps = []; // how long from one picture to the next, in ms
    this.crisp = 1;
    this.hear();
  }
  dress(look) { this.kit.look(look); this.look = look; this.dirty = true; }

  // --- where one is -------------------------------------------------------------------------------
  lay(place = this.cur) { return layOf(this.paint, place, this.m); }
  get abs() { const a = this.lay(); return { x: a.x + this.cam.x * a.k, y: a.y + this.cam.y * a.k, z: this.cam.z / a.k }; }
  set abs({ x, y, z }) { const a = this.lay(); this.cam = { x: (x - a.x) / a.k, y: (y - a.y) / a.k, z: z * a.k }; }
  /** The camera from which all of a place is seen. */
  fit(place = this.cur) {
    const { inset: i, w, h } = this, a = this.lay(place), [fx, fy, fw, fh] = place.frame || [W / 2, H / 2, W, H], z = Math.max(0.02, Math.min((w - i.left - i.right) / fw, (h - i.top - i.bottom) / fh));
    return { x: a.x + a.k * (fx + (i.right - i.left) / 2 / z), y: a.y + a.k * (fy + (i.bottom - i.top) / 2 / z), z: z / a.k };
  }
  size() {
    const r = this.el.getBoundingClientRect(), dpr = Math.max(0.75, Math.min(2, globalThis.devicePixelRatio || 1) * this.crisp), was = this.w ? this.cam.z / (this.fit().z * this.lay().k) : 0;
    if (!r.width || !r.height || (r.width === this.w && r.height === this.h && dpr === this.kit.dpr)) return;
    Object.assign(this, { w: r.width, h: r.height });
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.kit.dpr = dpr;
    if (!was || Math.abs(was - 1) < 0.02) this.abs = this.fit();
    this.settleIn();
    this.dirty = true;
  }
  /** On a slow PC a little less sharp, so that it still moves smoothly. Only down: going to and fro would be seen. */
  keepUp(ms) {
    if (!(ms > 0 && ms < 400)) return; // the window was hidden, or this is the first
    this.gaps.push(ms);
    if (this.gaps.length < 40) return;
    const usual = this.gaps.sort((a, b) => a - b)[20];
    this.gaps = [];
    if (usual > 34 && this.crisp > 0.5 && this.kit.dpr > 0.75) (this.crisp *= 0.75), this.size();
  }
  /** Whether another place has become the one that one is in. */
  settleIn() {
    const least = Math.min(this.w, this.h);
    let place = this.root, cam = this.abs, went = true;
    while (went) {
      went = false;
      let best = 1.9; // a place is wider than its round window
      const from = place;
      for (const kid of from.kids) {
        const up = layOf(this.paint, from, this.m), [x, y] = glassOf(this.paint, from, kid.at, this.m), r = (kid.at.lens || 56) * up.k * cam.z, off = Math.hypot(up.x + up.k * x - cam.x, up.y + up.k * y - cam.y) * cam.z / r;
        if (r > ENTER * least && off < best) (place = kid), (best = off), (went = true);
      }
    }
    if (place === this.cur) return;
    this.cur = place;
    this.abs = cam;
    if (this.picked && !place.parts?.some((p) => p.id === this.picked.id)) this.pick(null);
    this.onplace?.(place);
    this.dirty = true;
  }
  /** Flies there. @param to a place, or a function that gives { x, y, z } */
  fly(to, { quick = false } = {}) {
    // A spoken navigation request can arrive before the first layout. Computing the
    // scale then would leave a NaN in the animation even after the canvas becomes visible.
    if (!this.w || !this.h) {
      this.pendingView = () => this.fly(to, { quick });
      return;
    }
    const goal = typeof to === 'function' ? to : () => this.fit(to), from = this.abs, end = goal(), far = Math.abs(Math.log(end.z / from.z)), off = Math.hypot(end.x - from.x, end.y - from.y) * Math.min(end.z, from.z);
    if (far < 0.004 && off < 1) return;
    this.flight = this.calm() || quick ? null : { from, goal, start: performance.now(), ms: Math.min(3200, 420 + far * 380 + Math.min(500, off * 0.5)) };
    if (!this.flight) (this.abs = end), this.settleIn();
    this.dirty = true;
  }
  /** @param by how many times closer  @param at { x, y } in pixels that stays where it is */
  zoom(by, at, smoothly = false) {
    if (!this.w || !this.h) {
      this.pendingView = () => this.zoom(by, at, smoothly);
      return;
    }
    at ??= { x: this.w / 2, y: this.h / 2 };
    const c = this.abs, z = clamp(c.z * by, this.fit(this.root).z * 0.7, this.deepest() * 5), dx = at.x - this.w / 2, dy = at.y - this.h / 2;
    const to = { x: c.x + dx / c.z - dx / z, y: c.y + dy / c.z - dy / z, z };
    if (smoothly) return this.fly(() => to);
    this.flight = null;
    this.abs = to;
    this.settleIn();
    this.dirty = true;
  }
  deepest() { return Math.max(...[...this.all.values()].map((p) => this.fit(p).z)); }
  pan(dx, dy) {
    this.flight = null;
    const f = 0.62;
    this.cam.x = this.cur.up ? this.cam.x - dx / this.cam.z : clamp(this.cam.x - dx / this.cam.z, W * (0.5 - f), W * (0.5 + f));
    this.cam.y = this.cur.up ? this.cam.y - dy / this.cam.z : clamp(this.cam.y - dy / this.cam.z, H * (0.5 - f), H * (0.5 + f));
    this.settleIn();
    this.dirty = true;
  }
  enter(id) { const p = this.all.get(id); if (p) this.pick(null), this.fly(p); return !!p; }
  out() { if (this.cur.up && this.cam.z < this.fit().z * this.lay().k * 1.6) { const from = this.cur; this.fly(this.cur.up); return from.up; } this.fly(this.cur); return null; }
  /** Lights up a part and shows it. */
  pick(part, { look = false } = {}) {
    if (this.picked === part) return;
    this.picked = part;
    this.pickedAt = this.clock;
    if (part && look) {
      const p = this.screen(this.where(part));
      if (p[0] < 40 || p[1] < 50 || p[0] > this.w - 40 || p[1] > this.h - 40) this.fly(this.cur);
    }
    this.onpick?.(part);
    this.dirty = true;
  }
  where(part) { return whereOf(this.paint, this.cur, part, this.m); }
  screen([x, y]) { const { cam: c } = this; return [this.w / 2 + (x - c.x) * c.z, this.h / 2 + (y - c.y) * c.z]; }
  unit(px, py) { const { cam: c } = this; return [c.x + (px - this.w / 2) / c.z, c.y + (py - this.h / 2) / c.z]; }

  // --- one frame --------------------------------------------------------------------------------------
  /** @param now { m, v, t, moving: whether something in it goes on by itself }  @returns whether it was drawn */
  frame(now, dt) {
    const { kit } = this;
    if (now.m !== this.m) (this.m = now.m), (this.dirty = true);
    if (!this.w) this.size();
    if (!this.w) return false;
    if (this.pendingView) {
      const change = this.pendingView;
      this.pendingView = null;
      change();
    }
    if (now.moving && !this.calm()) (this.clock += dt), (this.dirty = true);
    if (this.flight) {
      const f = this.flight, q = clamp((performance.now() - f.start) / f.ms), e = q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2, to = f.goal(), a = f.from, z = a.z * (to.z / a.z) ** e;
      const u = Math.abs(Math.log(to.z / a.z)) > 0.02 ? (1 / a.z - 1 / z) / (1 / a.z - 1 / to.z) : e;
      this.abs = { x: a.x + (to.x - a.x) * u, y: a.y + (to.y - a.y) * u, z };
      if (q >= 1) this.flight = null;
      this.settleIn();
      this.dirty = true;
    }
    if (!this.dirty) return false;
    this.dirty = false;
    if (this.m) this.m.clock = this.clock;
    const from = performance.now(), { g } = kit, s = { v: now.v, t: now.t, clock: this.clock, show: this.show, calm: this.calm(), picked: this.picked?.id };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = kit.c.paper;
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    kit.said = [];
    drawPlace(kit, this.root, { paint: this.paint, m: this.m, s, cam: this.abs, w: this.w, h: this.h, cur: this.cur.id });
    g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0);
    kit.px = 1;
    this.light(g);
    this.name(g);
    this.knobs(g, s);
    this.times.push(performance.now() - from);
    if (this.times.length > 120) this.times.shift();
    this.onmove?.();
    return true;
  }
  /** What is picked stands in the light, the rest steps back. */
  light(g) {
    if (!this.picked) return;
    const [x, y] = this.screen(this.where(this.picked)), r = Math.max(24, (this.picked.r || 60) * this.cam.z), k = this.calm() ? 1 : 1 + 0.05 * Math.sin((this.clock - (this.pickedAt || 0)) * 4);
    g.fillStyle = alpha(this.kit.dark ? '#05060b' : '#f4f1ea', 0.5);
    g.beginPath();
    g.rect(0, 0, this.w, this.h);
    g.arc(x, y, r, 0, 7, true);
    g.fill('evenodd');
    g.beginPath();
    g.arc(x, y, r * k, 0, 7);
    g.lineWidth = 2.5;
    g.strokeStyle = this.kit.dark ? '#ffcf6e' : '#a86a00';
    g.stroke();
  }
  /** The names: as many as there is room for, the first ones first, and none over another. */
  name(g) {
    const parts = this.cur.parts || [], text = this.look.text || 1, { w, h, kit } = this, near = this.fit().z * this.lay().k, zoom = this.cam.z / near;
    const round = parts.filter((p) => p.glass).map((p) => { const [x, y] = this.screen(p.glass), r = p.lens * this.cam.z; return { x: x - r, y: y - r, w: 2 * r, h: 2 * r - 30 * text }; }), taken = [...(this.keep || []), ...round, ...kit.said], most = Math.max(3, Math.floor((w * h) / (17000 * text * text))), dim = this.flight ? 0.25 : 1;
    const shown = new Set(), lines = [];
    parts.forEach((part) => {
      if (shown.size >= most || (part.near && zoom < part.near) || (part.show && !this.show[part.show])) return;
      const el = this.labelOf(part), at = this.screen(this.where(part));
      if (at[0] < -10 || at[1] < -10 || at[0] > w + 10 || at[1] > h + 10) return;
      const [lx, ly] = this.screen(part.glass ? [part.glass[0], part.glass[1] + part.lens + 19 / this.cam.z] : part.label || [this.where(part)[0], this.where(part)[1] - 90]);
      if (el.stale !== text || !el.bw) (el.bw = el.offsetWidth), (el.bh = el.offsetHeight), (el.stale = text);
      const bw = el.bw || 80, bh = el.bh || 26, side = part.glass ? 0 : Math.abs(lx - at[0]) < bw * 0.35 ? 0 : lx > at[0] ? 1 : -1;
      const x0 = side === 0 ? lx - bw / 2 : side > 0 ? lx : lx - bw;
      const ways = [[0, 0], [0, -bh - 5], [0, bh + 5], [side * 26 || 60, 0], [0, -2 * bh - 8], [0, 2 * bh + 8], [side * -40 || -60, 0]];
      // Where it stood last it stays, as long as there is room: names do not hop about.
      if (el.way) ways.unshift(ways[el.way]);
      for (const [n, [ox, oy]] of ways.entries()) {
        const b = { x: clamp(x0 + ox, 6, Math.max(6, w - bw - 6)), y: clamp(ly - bh / 2 + oy, 6, Math.max(6, h - bh - 6)), w: bw, h: bh };
        if (Math.abs(b.x - x0) > bw * 0.9 + 60 || taken.some((q) => b.x < q.x + q.w + 5 && b.x + b.w + 5 > q.x && b.y < q.y + q.h + 4 && b.y + b.h + 4 > q.y)) continue;
        const from = [clamp(at[0], b.x + 8, b.x + b.w - 8), at[1] < b.y ? b.y : at[1] > b.y + b.h ? b.y + b.h : b.y + b.h / 2];
        if (from[1] === b.y + b.h / 2) from[0] = at[0] < b.x ? b.x : b.x + b.w;
        if (part !== this.picked && lines.some((l) => crosses(l.from, l.to, from, at))) continue;
        el.way = el.way ? (n ? n - 1 : el.way) : n;
        taken.push(b);
        shown.add(part.id);
        const tf = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px)`;
        if (el.tf !== tf) el.style.transform = el.tf = tf;
        lines.push({ from, to: at, inside: part.glass || at[0] > b.x && at[0] < b.x + b.w && at[1] > b.y && at[1] < b.y + b.h });
        break;
      }
    });
    for (const [id, el] of this.labels) {
      const on = shown.has(id) && el.place === this.cur.id;
      if (el.on !== on) (el.on = on), el.classList.toggle('on', on), (el.tabIndex = on ? 0 : -1);
      el.classList.toggle('picked', this.picked?.id === id);
    }
    this.words.style.opacity = String(dim);
    g.globalAlpha = dim;
    for (const { from, to, inside } of lines) {
      if (inside) continue;
      for (const [c, lw] of [[alpha(kit.c.paper, 0.6), 3], [alpha(kit.c.ink, 0.62), 1.2]]) {
        g.beginPath(); g.moveTo(...from); g.lineTo(...to); g.strokeStyle = c; g.lineWidth = lw; g.stroke();
      }
      g.beginPath(); g.arc(to[0], to[1], 3.2, 0, 7); g.fillStyle = kit.c.ink; g.fill(); g.strokeStyle = alpha(kit.c.paper, 0.8); g.lineWidth = 1.4; g.stroke();
    }
    g.globalAlpha = 1;
  }
  labelOf(part) {
    let el = this.labels.get(part.id);
    if (el && el.place === this.cur.id) return el;
    el?.remove();
    el = document.createElement('button');
    el.className = `lab-label${part.inside ? ' door' : ''}`;
    el.place = this.cur.id;
    const name = document.createElement('b');
    name.textContent = part.name;
    el.append(name);
    if (part.out) el.append((el.num = document.createElement('i')));
    if (part.inside) el.setAttribute('aria-label', `${part.name}, can be entered`);
    el.addEventListener('click', () => (this.picked === part && part.inside ? this.enter(part.inside) : this.pick(this.picked === part ? null : part)));
    el.addEventListener('dblclick', () => part.inside && this.enter(part.inside));
    this.words.append(el);
    this.labels.set(part.id, el);
    return el;
  }
  /** The values beside the names. @param say(out) the words for it */
  values(say) {
    for (const part of this.cur.parts || []) {
      const el = part.out && this.labels.get(part.id), words = el?.num && say(part.out);
      if (words && el.num.textContent !== words) {
        const wider = words.length !== el.num.textContent.length;
        el.num.textContent = words;
        if (wider) el.stale = 0;
      }
    }
  }
  knobs(g, s) {
    this.spots = (this.paint.drags?.[this.cur.id] || []).map((d) => ({ d, p: this.screen(d.at(this.m, s.v)) }));
    const dark = this.kit.dark;
    for (const { d, p: [x, y] } of this.spots) {
      const hot = this.hot === d || this.held?.d === d, r = hot ? 13 : 11;
      g.beginPath(); g.arc(x, y + 1.5, r + 1.5, 0, 7); g.fillStyle = 'rgba(5,6,11,0.35)'; g.fill();
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = dark ? '#ffcf6e' : '#ffb733'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke();
      const turn = d.dir === 'y' ? Math.PI / 2 : 0;
      g.strokeStyle = '#2a1a05'; g.lineWidth = 1.8; g.lineCap = g.lineJoin = 'round';
      for (const q of d.dir === 'turn' ? [Math.PI / 4, -Math.PI / 4] : [turn]) for (const e of [1, -1]) {
        g.save(); g.translate(x, y); g.rotate(q); g.beginPath(); g.moveTo(e * 2.6, -3.2); g.lineTo(e * 6, 0); g.lineTo(e * 2.6, 3.2); if (d.dir !== 'turn' || e === 1) g.stroke(); g.restore();
      }
    }
  }

  // --- the hand -----------------------------------------------------------------------------------------
  hear() {
    const c = this.canvas, touch = new Map(), at = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const knob = (p) => (this.spots || []).find((s) => Math.hypot(s.p[0] - p.x, s.p[1] - p.y) < 24)?.d || null;
    let from = null, moved = false, apart = 0;
    c.addEventListener('pointerdown', (e) => {
      const p = at(e);
      if (e.button > 0) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* it has been let go already */ }
      touch.set(e.pointerId, p);
      from = p;
      moved = false;
      apart = 0;
      const d = touch.size === 1 && knob(p);
      if (d) (this.held = { d }), (this.flight = null), (this.dirty = true);
    });
    c.addEventListener('pointermove', (e) => {
      const p = at(e), was = touch.get(e.pointerId);
      if (!was) {
        const hot = knob(p);
        if (hot !== this.hot) (this.hot = hot), (this.dirty = true);
        c.style.cursor = hot ? 'grab' : this.under(p) ? 'pointer' : 'move';
        return;
      }
      if (from && Math.hypot(p.x - from.x, p.y - from.y) > 4) moved = true;
      if (this.held) {
        const v = this.held.d.to(...this.unit(p.x, p.y), this.v?.() || {}, this.m);
        if (Number.isFinite(v)) this.ondrag?.(this.held.d.var, v);
      } else if (touch.size === 2) {
        const [a, b] = [...touch.values()], now = Math.hypot(a.x - b.x, a.y - b.y);
        if (apart) this.zoom(now / apart, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        apart = now;
      } else if (moved) this.pan(p.x - was.x, p.y - was.y);
      touch.set(e.pointerId, p);
    });
    const up = (e) => {
      const p = touch.get(e.pointerId);
      touch.delete(e.pointerId);
      if (this.held) (this.held = null), (this.dirty = true);
      else if (p && !moved && e.type === 'pointerup') {
        const part = this.under(p);
        if (part && part === this.picked && part.inside) this.enter(part.inside);
        else this.pick(part);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('dblclick', (e) => { const p = at(e), part = this.under(p); part?.inside ? this.enter(part.inside) : this.zoom(1.8, p, true); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0022), at(e));
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const step = 60, does = { ArrowLeft: () => this.pan(step, 0), ArrowRight: () => this.pan(-step, 0), ArrowUp: () => this.pan(0, step), ArrowDown: () => this.pan(0, -step), '+': () => this.zoom(1.35, undefined, true), '=': () => this.zoom(1.35, undefined, true), '-': () => this.zoom(1 / 1.35, undefined, true), 0: () => this.fly(this.root),
        Enter: () => { const part = this.picked?.inside ? this.picked : this.cur.parts?.find((p) => p.inside); part && this.enter(part.inside); }, Backspace: () => this.out() }[e.key];
      if (does) e.preventDefault(), e.stopPropagation(), does();
    });
  }
  /** The part under the hand: the smallest one that is there. */
  under(p) {
    const hits = (this.cur.parts || []).flatMap((part) => (part.glass ? [{ ...part, glass: null, real: part }, { ...part, at0: part.glass, r: part.lens, real: part }] : [part])).map((part) => { const [x, y] = this.screen(part.at0 || this.where(part)), r = Math.max(16, (part.inside ? Math.max(part.lens || 56, part.r || 0) : part.r || 50) * this.cam.z); return { part, r, d: Math.hypot(p.x - x, p.y - y) }; }).filter((q) => q.d <= q.r);
    const best = hits.sort((a, b) => a.r - b.r)[0]?.part;
    return best?.real || best || null;
  }
  find(words) {
    const want = flat(words);
    for (const place of this.all.values()) for (const part of place.parts || []) if (part.id === want || flat(part.name) === want) return { place, part };
    return null;
  }
}
/** Whether two leaders cross. */
function crosses(a, b, c, d) {
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
