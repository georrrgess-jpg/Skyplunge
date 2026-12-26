// Draws a diagram from the items that Bob laid out, and moves it into its next
// shape when it changes: what stays glides to its new place, what is new is
// drawn in, what is gone fades. Words are set as text, never as markup.
const NS = 'http://www.w3.org/2000/svg';
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)', SPRING = 'cubic-bezier(0.3, 1.5, 0.5, 1)';
const MOVE_MS = 520;
const el = (name) => document.createElementNS(NS, name);
const MONO = "'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";
const PLAIN = /^(?:none|#[0-9a-f]{3,8}|url\(#[\w-]+\))$/i;
let count = 0;

const MOVERS = 20, LASTS = 24000; // so many at once, for so long: more would keep the processor busy
const turn = (d) => `rotate(${d}deg)`, down = (y) => `translateY(${y}px)`;
const MOVES = {
  spin: () => [{ transform: turn(0) }, { transform: turn(360) }],
  sway: (by) => [{ transform: turn(0) }, { transform: turn(by || 4) }, { transform: turn(0) }, { transform: turn(-by || -4) }, { transform: turn(0) }],
  beat: (by) => [{ transform: 'scale(1)' }, { transform: `scale(${1 + (by || 0.05)})`, offset: 0.2 }, { transform: 'scale(1)', offset: 0.5 }, { transform: `scale(${1 + (by || 0.05)})`, offset: 0.7 }, { transform: 'scale(1)' }],
  rise: (by) => [{ transform: down(0), opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.6 }, { transform: down(by || -8), opacity: 0 }],
  bob: (by) => [{ transform: down(0) }, { transform: down(-by || -4) }, { transform: down(0) }, { transform: down(-by || -4) }, { transform: down(0) }],
  push: (by) => [{ transform: down(0) }, { transform: down(by || 8) }, { transform: down(0) }, { transform: down(by || 8) }, { transform: down(0) }],
  glow: () => [{ opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }],
  flow: () => [{ strokeDashoffset: 72 }, { strokeDashoffset: 0 }],
};

/** While a diagram is being written there is free paper for its next lines, so that they need no larger sheet each time. @param was the sheet so far */
export function paperFor({ w, h }, growing, was) {
  if (!growing) return { w, h };
  const more = (now, next, least) => (next > now ? next + Math.max(least, next * 0.16) : now);
  return { w: more(was?.w || 0, w, w > h ? 110 : 40), h: more(was?.h || 0, h, 100) };
}

/** What stands in the head of the board. A drawing has its title in it: once more right above it would only be noise. */
export function headOf({ kind, title, scene, talks }) {
  const own = !!scene?.items?.some((it) => /^(?:title|about)/.test(it.id));
  return { kind: own, words: own ? (talks ? 'Explanation' : 'Diagram') : title || (kind === 'picture' ? 'Picture' : 'Diagram') };
}

const CLEAR = 0.85; // the size at which the small words of a diagram can still be read without leaning forward
/**
 * How large a picture stands on the board. It leaves room beside it, but a diagram that would be hard to
 * read for that takes as much of the screen as it needs.
 * @param size { w, h } of the picture  @param screen { w, h, free: the width beside the task list, top }  @param around { w, h } what the board adds  @param most how much larger than drawn it may be
 */
export function scaleFor(size, screen, around, { diagram = false, stage = false, grown = 1, most = 1 } = {}) {
  const at = (a, b) => Math.min(most, (Math.min(screen.free - 40, screen.w * a * grown) - around.w) / size.w, (Math.min(screen.h - screen.top - 20, screen.h * b * grown) - around.h) / size.h);
  // Of an explanation every word is to be read from the sofa, so it gets nearly all of a small screen.
  if (stage) return at(0.9, 0.93);
  const k = at(0.62, 0.74);
  return diagram && k < CLEAR ? Math.max(k, Math.min(CLEAR, at(0.94, 0.9))) : k;
}

export class SceneView {
  constructor() {
    this.id = `s${++count}-`;
    this.svg = el('svg');
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.defs = this.svg.appendChild(el('defs'));
    this.root = this.svg.appendChild(el('g'));
    this.items = new Map(); // by id: { g, inner, els, spec }
    this.box = null;
    this.lit = []; // the items that are spoken of
    this.going = []; // what moves by itself
    this.cut = 0; // so much of the top is left out, see crop()
    this.up = null; // { ids, k, plate } what was brought forward
    this.waiting = []; // [letter, item] that come when the words are there
  }

  /** @param scene { w, h, items, fills }  @param calm no motion wanted  @param live a handle is being dragged, so everything follows at once  @param room { w, h } of the paper, when more is to come than what is there  @param cues { id: letter } what comes only when it is spoken of */
  show(scene, { calm = false, live = false, room = scene, cues = null } = {}) {
    calm ||= live;
    if (calm || !cues) this.reach(Infinity, true);
    this.links = new Map((scene.motion || []).map((m) => [m.on, [m.from, m.to]])); // what each line joins
    const first = !this.items.size, { items, fills } = scene;
    this.paintFills(fills || {});
    this.zoomTo(room, scene, calm || first);
    const seen = new Set(), fresh = [];
    let before = null;
    for (const spec of items) {
      seen.add(spec.id);
      let it = this.items.get(spec.id);
      if (it) this.change(it, spec, calm, live);
      else {
        it = this.make(spec);
        this.items.set(spec.id, it);
        fresh.push(it);
      }
      // The order says what lies on top.
      const next = before ? before.nextSibling : this.root.firstChild;
      if (it.g !== next) this.root.insertBefore(it.g, next);
      before = it.g;
    }
    let gone = false;
    for (const [id, it] of this.items) {
      if (seen.has(id)) continue;
      gone = true;
      this.items.delete(id);
      if (calm) it.g.remove();
      else it.inner.animate([{}, { opacity: 0, transform: 'scale(0.9)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(() => it.g.remove(), () => it.g.remove());
    }
    if (this.up) this.lift(this.up.ids, this.up.k, true); // what they brought forward stays there from scene to scene
    this.stir(calm);
    if (calm) return;
    for (let i = fresh.length; cues && i--; ) if (cues[fresh[i].spec.id] > 0) {
      const [it] = fresh.splice(i, 1);
      it.g.style.visibility = 'hidden';
      this.waiting.unshift([cues[it.spec.id], it]);
    }
    // One after another, but never so slowly that one has to wait for a large diagram.
    const step = Math.min(first ? 55 : 40, 1100 / Math.max(1, fresh.length));
    fresh.forEach((it, i) => enter(it, (gone ? 150 : 0) + i * step)); // what was there steps aside first
  }

  paintFills(fills) {
    // What fades out still needs its own for a moment.
    const old = [...this.defs.childNodes].filter((e) => !(e.id.slice(this.id.length) in fills));
    clearTimeout(this.sweep);
    this.sweep = setTimeout(() => old.forEach((e) => e.remove()), 700);
    this.defs.replaceChildren(...old, ...Object.entries(fills).map(([name, g]) => {
      const e = el(g.r ? 'radialGradient' : 'linearGradient');
      const at = g.r ? { cx: g.cx, cy: g.cy, r: g.r } : g.user ? { gradientUnits: 'userSpaceOnUse', x1: g.user[0], y1: 0, x2: g.user[1], y2: 0 } : { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2 };
      e.id = this.id + name;
      Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v));
      g.stops.forEach((c, i) => {
        const s = e.appendChild(el('stop'));
        s.setAttribute('offset', i / (g.stops.length - 1));
        const [colour, solid] = Array.isArray(c) ? c : [c, 1];
        s.setAttribute('stop-color', colour);
        if (solid < 1) s.setAttribute('stop-opacity', solid);
      });
      return e;
    }));
  }

  /** The paper grows or shrinks smoothly to its new size, but what is on it must never lie outside. */
  zoomTo(to, need, now) {
    cancelAnimationFrame(this.frame);
    const put = (w, h) => {
      this.box = { w, h };
      this.svg.setAttribute('viewBox', `0 ${this.cut || 0} ${w.toFixed(1)} ${(h - (this.cut || 0)).toFixed(1)}`);
    };
    if (now || !this.box) return put(to.w, to.h);
    const from = { w: Math.max(this.box.w, need.w), h: Math.max(this.box.h, need.h) };
    put(from.w, from.h);
    if (from.w === to.w && from.h === to.h) return;
    const start = performance.now();
    const tick = (t) => {
      const k = Math.max(0, Math.min(1, (t - start) / MOVE_MS)), e = 1 - (1 - k) ** 4; // the first frame may have begun before `start`
      put(from.w + (to.w - from.w) * e, from.h + (to.h - from.h) * e);
      if (k < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** On a small board the title is in its head: the paper begins below it, and all the rest has more room. */
  crop(top) {
    this.cut = top;
    this.svg.classList.toggle('untitled', top > 0);
    if (this.box) this.svg.setAttribute('viewBox', `0 ${top} ${this.box.w.toFixed(1)} ${(this.box.h - top).toFixed(1)}`);
  }

  /** Brings a part of the picture forward, larger, over all the rest. @param ids of items, none to put it back  @param k how much, 0 for as much as suits it */
  lift(ids, k = 0, calm = false) {
    const all = [...this.items.values()], set = (it, o) => {
      it.g.style.transition = calm ? 'none' : `scale ${MOVE_MS}ms ${EASE}, translate ${MOVE_MS}ms ${EASE}, opacity ${MOVE_MS}ms ease, transform ${MOVE_MS}ms ${EASE}`;
      Object.assign(it.g.style, { scale: '', translate: '', ...o });
    };
    this.up?.plate.remove();
    const mine = ids.map((id) => this.items.get(id)).filter(Boolean);
    all.forEach((it) => mine.includes(it) || set(it));
    this.svg.classList.toggle('lifted', !!mine.length);
    this.up = null;
    if (!mine.length || !this.box) return false;
    const boxes = mine.map((it) => {
      const b = it.inner.getBBox(), { x, y, k: own = 1 } = it.spec;
      return { x0: x + b.x * own, y0: y + b.y * own, x1: x + (b.x + b.width) * own, y1: y + (b.y + b.height) * own };
    });
    const x0 = Math.min(...boxes.map((b) => b.x0)), y0 = Math.min(...boxes.map((b) => b.y0)), w = Math.max(...boxes.map((b) => b.x1)) - x0, h = Math.max(...boxes.map((b) => b.y1)) - y0;
    const W = this.box.w, H = this.box.h - this.cut, most = Math.min((W * 0.94) / w, (H * 0.92) / h), by = Math.max(1.05, Math.min(most, k || Math.max(1.35, Math.min(2.6, (W * 0.5) / w, (H * 0.66) / h))));
    // It grows round its middle, but never over the edge of the paper.
    const put = (from, long, lo, room) => Math.max(lo + 10, Math.min(lo + room - 10 - long * by, from + (long * (1 - by)) / 2)), X = put(x0, w, 0, W), Y = put(y0, h, this.cut, H);
    const plate = el('rect'), pad = 14;
    plate.setAttribute('class', 'plate');
    for (const [a, v] of Object.entries({ x: X - pad, y: Y - pad, width: w * by + pad * 2, height: h * by + pad * 2, rx: 20 })) plate.setAttribute(a, v.toFixed(1));
    this.root.append(plate);
    for (const it of mine) {
      this.root.append(it.g);
      it.g.classList.add('up');
      set(it, { scale: String(by), translate: `${(X - x0 * by).toFixed(2)}px ${(Y - y0 * by).toFixed(2)}px` });
    }
    all.forEach((it) => mine.includes(it) || it.g.classList.remove('up'));
    this.up = { ids, k, plate };
    return true;
  }

  make(spec) {
    const g = el('g'), inner = g.appendChild(el('g'));
    const it = { g, inner, els: spec.els.map((e) => this.shape(e)), spec };
    inner.append(...it.els);
    this.place(it, spec);
    return it;
  }

  place(it, spec) {
    it.g.style.transform = `translate(${spec.x}px, ${spec.y}px) scale(${Number(spec.k) || 1})${spec.turn ? ` rotate(${spec.turn}deg)` : ''}`;
    it.g.style.opacity = spec.dim ?? 1;
    it.g.dataset.id = spec.id;
    if (spec.knob) it.g.dataset.knob = spec.knob.name;
    if (spec.tip) it.g.dataset.tip = spec.tip;
    else delete it.g.dataset.tip;
  }

  change(it, spec, calm, live) {
    const old = it.spec;
    it.spec = spec;
    it.g.style.transition = calm ? 'none' : `transform ${MOVE_MS}ms ${EASE}, opacity ${MOVE_MS}ms ease`;
    this.place(it, spec);
    if (JSON.stringify(old.els) === JSON.stringify(spec.els)) return;
    const same = old.els.length === spec.els.length && spec.els.every((e, i) => e.t === old.els[i].t && (e.t !== 'text' || e.v === old.els[i].v) && (e.t !== 'g' || JSON.stringify(e) === JSON.stringify(old.els[i])));
    if ((same || (live && old.els.length === spec.els.length && spec.els.every((e, i) => e.t === old.els[i].t && e.t !== 'g'))) && spec.els.every((e, i) => live || e.t !== 'path' || likes(e.d, old.els[i].d))) {
      spec.els.forEach((e, i) => {
        if (e.t === 'g') return; // a picture is as it was, or it is made anew
        it.els[i].style.transition = calm ? 'none' : `all ${MOVE_MS}ms ${EASE}`;
        this.set(it.els[i], e);
      });
      return;
    }
    // Another shape altogether: the new one appears where the old one was.
    const was = it.inner;
    it.inner = el('g');
    it.els = spec.els.map((e) => this.shape(e));
    it.inner.append(...it.els);
    it.g.append(it.inner);
    if (calm) return was.remove();
    was.animate([{}, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => was.remove(), () => was.remove());
    it.inner.animate([{ opacity: 0 }, {}], { duration: 320, delay: 60, fill: 'backwards' });
  }

  /** The words have come to this letter: what was waiting for it comes in. @param still without a motion */
  reach(letter, still = false) {
    if (!this.waiting.length) return;
    const now = this.waiting.filter(([at]) => at <= letter);
    if (!now.length) return;
    this.waiting = this.waiting.filter(([at]) => at > letter);
    now.forEach(([, it], i) => {
      it.g.style.visibility = '';
      if (!still) enter(it, Math.min(i * 70, 420));
    });
  }

  /** The picture as it is at one moment of the sentence, forwards and backwards. @param cues { id: letter } what comes later than the beginning */
  seek(letter, cues) {
    this.reach(Infinity, true);
    for (const [id, at] of Object.entries(cues)) {
      const it = this.items.get(id);
      if (!it) continue;
      it.g.style.visibility = at > letter ? 'hidden' : '';
      if (at > letter) this.waiting.push([at, it]); // it comes in as ever when they go on from here
    }
  }

  /** Lights up what is spoken of, and lets the rest step back a little: it can still be read. @param ids of items, none for all alike */
  light(ids = [], calm = false) {
    // With a line, what it joins stays clear as well.
    const on = new Set(ids.filter((id) => this.items.has(id))), ends = new Set([...on].flatMap((id) => this.links?.get(id.replace(/^l:/, 'e:')) || []));
    if (on.size === this.lit.length && this.lit.every((id) => on.has(id))) return;
    this.lit = [...on];
    for (const [id, it] of this.items) {
      const s = it.inner.style;
      s.transition = calm ? 'none' : 'transform 0.45s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.4s ease, filter 0.4s ease';
      const lit = on.has(id), b = lit && !/^(?:e|f):|^figure$/.test(id) ? it.inner.getBBox() : null, k = !b ? 1 : b.width > 240 ? 1.035 : b.height > 110 ? 1.045 : 1.07; // a tall one must not grow into its lines
      s.transform = b ? `translate(${((b.x + b.width / 2) * (1 - k)).toFixed(2)}px, ${((b.y + b.height / 2) * (1 - k)).toFixed(2)}px) scale(${k})` : 'none';
      const o = !on.size || lit || ends.has(id) || (it.spec.dim ?? 1) < 1 || /^(?:title|number|about|back|decor|sheet|axis|figure|note|vs)/.test(id) ? 1 : 0.74;
      // Words on a line stand on a piece of paper that hides it. Were that faint too, the line would strike them out.
      const held = it.spec.els.length > 1 && it.spec.els[0].t === 'rect' && id.startsWith('l:');
      s.opacity = held ? 1 : o;
      if (held) it.els.slice(1).forEach((n) => (n.style.opacity = o));
    }
  }

  /** Wheels turn, a heart beats, steam rises: whatever says so of itself, for as long as someone is likely to look. */
  stir(calm) {
    this.going.forEach((a) => a.cancel());
    this.going = [];
    if (calm) return;
    // What the scene tells goes first; what only lives in the background has the rest.
    const lead = (it) => (/^e:/.test(it.spec.id) ? 0 : 1);
    const all = [...this.items.values()].filter((it) => (it.spec.dim ?? 1) === 1).sort((a, b) => lead(a) - lead(b)).flatMap((it) => [...it.inner.querySelectorAll('[data-move]')]);
    for (const node of all.slice(0, MOVERS)) {
      const m = node.move, frames = MOVES[m.how]?.(Number(m.by) || 0);
      if (!frames) continue;
      const ms = Math.max(200, Number(m.ms) || 2000), pace = ['spin', 'flow', 'rise'].includes(m.how);
      if (m.at) node.style.transformOrigin = `${Number(m.at[0]) || 0}px ${Number(m.at[1]) || 0}px`;
      this.going.push(node.animate(frames, { duration: pace ? ms : ms * 2, delay: 500 + (Number(m.wait) || 0), iterations: Math.ceil(LASTS / (pace ? ms : ms * 2)), easing: pace ? 'linear' : 'ease-in-out' }));
    }
  }

  shape(e) {
    if (e.t === 'g') {
      // Where it stands belongs to the outer one, how it moves to the inner one.
      const g = el('g');
      let to = g;
      g.setAttribute('transform', `translate(${Number(e.x) || 0} ${Number(e.y) || 0}) rotate(${Number(e.turn) || 0}) scale(${Number(e.k) || 1})`);
      if (e.o !== undefined) g.style.opacity = e.o;
      if (e.clip) {
        const cut = g.appendChild(el('clipPath')), id = `${this.id}cut${(this.cuts = (this.cuts || 0) + 1)}`;
        cut.id = id;
        cut.appendChild(el('path')).setAttribute('d', String(e.clip).replace(/[^\w\s.,+-]/g, ''));
        (to = g.appendChild(el('g'))).setAttribute('clip-path', `url(#${id})`);
      }
      if (e.move) (to = to.appendChild(el('g'))), (to.move = e.move), (to.dataset.move = '');
      to.append(...e.els.map((q) => this.shape(q)));
      return g;
    }
    const node = el({ rect: 'rect', circle: 'circle', path: 'path', text: 'text', image: 'image' }[e.t] || 'g');
    this.set(node, e);
    return node;
  }

  /** Sizes and colours go into the style, as only that can glide from one value to the next. */
  set(node, e) {
    const s = node.style, px = (v) => `${Number(v) || 0}px`;
    const paint = (v) => (typeof v !== 'string' || !PLAIN.test(v) ? 'none' : v.startsWith('url') ? `url(#${this.id}${v.slice(5)}` : v);
    if (e.fill !== undefined) s.fill = paint(e.fill);
    if (e.stroke) (s.stroke = paint(e.stroke)), (s.strokeWidth = px(e.sw || 1.5));
    if (e.dash) s.strokeDasharray = String(e.dash).replace(/[^\d .]/g, '');
    s.opacity = e.o ?? '';
    if (e.t === 'rect') Object.assign(s, { x: px(e.x), y: px(e.y), width: px(e.w), height: px(e.h), rx: px(e.r) });
    else if (e.t === 'circle') Object.assign(s, { cx: px(e.x), cy: px(e.y), r: px(e.r) });
    else if (e.t === 'path') {
      node.setAttribute('d', e.d);
      s.d = `path("${String(e.d).replace(/[^\w\s.,+-]/g, '')}")`;
      Object.assign(s, { strokeLinecap: 'round', strokeLinejoin: 'round' });
      if (e.k) s.transform = `translate(${px(e.k[0])}, ${px(e.k[1])}) scale(${Number(e.k[2]) || 1})`;
    } else if (e.t === 'image') {
      for (const [k, v] of Object.entries({ x: e.x, y: e.y, width: e.w, height: e.h })) node.setAttribute(k, v);
      if (e.round) s.clipPath = `inset(0 round ${px(e.round)})`;
      if (/^data:image\/(?:png|webp|jpeg);/.test(e.href)) node.setAttribute('href', e.href);
    } else if (e.t === 'text') {
      for (const [k, v] of Object.entries({ x: e.x, y: e.y, 'text-anchor': e.a })) node.setAttribute(k, v);
      Object.assign(s, { fontSize: px(e.s), fontWeight: e.b, letterSpacing: !e.mono && e.s >= 20 ? '-0.02em' : '', ...(e.mono ? { fontFamily: MONO, whiteSpace: 'pre' } : {}) });
      if (node.textContent !== e.v) node.textContent = e.v;
    }
  }
}

const PICTURE = 230; // lower than this it is a stamp nobody can read
/** What an explanation ends with needs more room than its words: the board grows as far as the screen allows. Where that is too little for both, the picture goes until it is asked for.
 *  @param b { h: the board as it is, lack: what the ending cannot show, picture: how high that is, most: the room there is, words: how high a board with the ending alone is } */
export function endOf({ h, lack, picture, most, words }) {
  const both = h + lack + Math.max(0, PICTURE - picture), alone = both > most + 4;
  return { h: Math.min(most, alone ? words : both), alone };
}

/** Only paths with the same commands can flow into each other. */
const shapeOf = (d) => String(d).replace(/[^A-Za-z]/g, '');
const likes = (a, b) => shapeOf(a) === shapeOf(b);

function enter({ inner, els, spec }, delay) {
  const go = (node, frames, duration, easing = EASE, wait = 0) => node.animate(frames, { duration, delay: delay + wait, easing, fill: 'backwards' });
  if (spec.enter === 'pop') return go(inner, [{ opacity: 0, transform: 'scale(0.7)' }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: 'none' }], 420, SPRING);
  if (spec.enter === 'up') return go(inner, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 620);
  if (spec.enter === 'right') return go(inner, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 620);
  if (spec.enter !== 'draw') return go(inner, [{ opacity: 0 }, { opacity: 1 }], 320, 'ease-out');
  // Lines are drawn from their beginning; what stands at their end follows.
  els.forEach((node, i) => {
    const e = spec.els[i];
    if (e.t !== 'path' || !e.stroke || e.dash || (e.fill && e.fill !== 'none')) return go(node, [{ opacity: 0 }, { opacity: e.o ?? 1 }], 240, 'ease-out', e.t === 'path' ? 260 : 120);
    const long = node.getTotalLength?.() || 1000;
    go(node, [{ strokeDasharray: `${long} ${long}`, strokeDashoffset: long }, { strokeDasharray: `${long} ${long}`, strokeDashoffset: 0 }], Math.min(900, 260 + long * 0.9), 'cubic-bezier(0.4, 0, 0.2, 1)');
  });
}
