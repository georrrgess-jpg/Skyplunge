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

/** While a diagram is being written there is free paper for its next lines, so that they need no larger sheet each time. @param was the sheet so far */
export function paperFor({ w, h }, growing, was) {
  if (!growing) return { w, h };
  const more = (now, next, least) => (next > now ? next + Math.max(least, next * 0.16) : now);
  return { w: more(was?.w || 0, w, w > h ? 110 : 40), h: more(was?.h || 0, h, 100) };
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
  }

  /** @param scene { w, h, items, fills }  @param calm no motion wanted  @param live a handle is being dragged, so everything follows at once  @param room { w, h } of the paper, when more is to come than what is there */
  show(scene, { calm = false, live = false, room = scene } = {}) {
    calm ||= live;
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
    for (const [id, it] of this.items) {
      if (seen.has(id)) continue;
      this.items.delete(id);
      if (calm) it.g.remove();
      else it.inner.animate([{}, { opacity: 0, transform: 'scale(0.9)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then(() => it.g.remove(), () => it.g.remove());
    }
    if (calm) return;
    // One after another, but never so slowly that one has to wait for a large diagram.
    const step = Math.min(first ? 55 : 40, 1100 / Math.max(1, fresh.length));
    fresh.forEach((it, i) => enter(it, i * step));
  }

  paintFills(fills) {
    this.defs.replaceChildren(...Object.entries(fills).map(([name, g]) => {
      const e = el('linearGradient');
      const at = g.user ? { gradientUnits: 'userSpaceOnUse', x1: g.user[0], y1: 0, x2: g.user[1], y2: 0 } : { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2 };
      e.id = this.id + name;
      Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v));
      g.stops.forEach((c, i) => {
        const s = e.appendChild(el('stop'));
        s.setAttribute('offset', i / (g.stops.length - 1));
        s.setAttribute('stop-color', c);
      });
      return e;
    }));
  }

  /** The paper grows or shrinks smoothly to its new size, but what is on it must never lie outside. */
  zoomTo(to, need, now) {
    cancelAnimationFrame(this.frame);
    const put = (w, h) => {
      this.box = { w, h };
      this.svg.setAttribute('viewBox', `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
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
    const same = old.els.length === spec.els.length && spec.els.every((e, i) => e.t === old.els[i].t && (e.t !== 'text' || e.v === old.els[i].v));
    if ((same || (live && old.els.length === spec.els.length && spec.els.every((e, i) => e.t === old.els[i].t))) && spec.els.every((e, i) => live || e.t !== 'path' || likes(e.d, old.els[i].d))) {
      spec.els.forEach((e, i) => {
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

  /** Lights up what is spoken of, and lets the rest step back. @param ids of items, none for all alike */
  light(ids = [], calm = false) {
    // With a line, what it joins stays clear as well.
    const on = new Set(ids.filter((id) => this.items.has(id))), ends = new Set([...on].flatMap((id) => this.links?.get(id) || []));
    if (on.size === this.lit.length && this.lit.every((id) => on.has(id))) return;
    this.lit = [...on];
    for (const [id, it] of this.items) {
      const s = it.inner.style;
      s.transition = calm ? 'none' : 'transform 0.45s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.4s ease, filter 0.4s ease';
      const lit = on.has(id), k = lit && !/^(?:e|f):/.test(id) ? 1.07 : 1, b = k > 1 ? it.inner.getBBox() : null;
      s.transform = b ? `translate(${((b.x + b.width / 2) * (1 - k)).toFixed(2)}px, ${((b.y + b.height / 2) * (1 - k)).toFixed(2)}px) scale(${k})` : 'none';
      const o = !on.size || lit || ends.has(id) || (it.spec.dim ?? 1) < 1 || /^(?:title|number|about)/.test(id) ? 1 : 0.55;
      // Words on a line stand on a piece of paper that hides it. Were that faint too, the line would strike them out.
      const held = it.spec.els.length > 1 && it.spec.els[0].t === 'rect' && id.startsWith('l:');
      s.opacity = held ? 1 : o;
      if (held) it.els.slice(1).forEach((n) => (n.style.opacity = o));
    }
  }

  shape(e) {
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
      Object.assign(s, { fontSize: px(e.s), fontWeight: e.b, ...(e.mono ? { fontFamily: MONO, whiteSpace: 'pre' } : {}) });
      if (node.textContent !== e.v) node.textContent = e.v;
    }
  }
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
