// The camera from one level of an explanation to the next. Going into a part, the old picture grows until that part fills
// the board, and the new one comes up out of it; going back up is the same way in reverse. Where the new picture belongs
// beside the old one, as an example does, the camera moves over and the old one stays at the left. A small map in the corner
// says where one is. The pictures it came from are kept here, so nothing has to be sent again for any of this.
const IN_MS = 1150, OVER_MS = 760, KEEP = 14;
export const SIDE = 440; // as wide, in units of the paper, is what stays at the left
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (q) => (q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2);
const make = (tag, className, set = {}) => Object.assign(document.createElement(tag), { className, ...set });

/** The part one goes into, in units of the paper: what was meant, or else the picture in the middle of it all. */
export function targetOf(view, ids = []) {
  const { w: W, h: H } = view.box, meant = ids.length && view.boxOf(ids), most = view.boxOf([...view.items.keys()].filter((id) => /^(?:n:|figure)/.test(id)));
  const b = meant || most || { x: W * 0.3, y: H * 0.3, w: W * 0.4, h: H * 0.4 };
  return { x: b.x, y: b.y, w: Math.max(40, b.w), h: Math.max(30, b.h) };
}
/** Where a point of the paper is in the room it is shown in. */
function layOf(box, cut, room) {
  const k = Math.min(room.w / box.w, room.h / (box.h - cut));
  return { k, x: (room.w - box.w * k) / 2, y: (room.h - (box.h - cut) * k) / 2 - cut * k };
}
/** The way in as steps for both pictures. @param b the part, in pixels { x, y, w, h }  @param room { w, h } */
export function wayIn(b, room, n = 18) {
  const S = clamp(Math.min(room.w / b.w, room.h / b.h) * 0.92, 1.7, 14), mx = room.w / 2, my = room.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2, old = [], fresh = [];
  for (let i = 0; i <= n; i++) {
    // Each moment it is so much closer than the one before, and what one goes into comes to the middle meanwhile.
    const q = soft(i / n), s = S ** q, u = (1 - 1 / s) / (1 - 1 / S), cx = mx + (bx - mx) * u, cy = my + (by - my) * u, at = (x, y) => [mx + (x - cx) * s, my + (y - cy) * s];
    const o = at(0, 0), k = s / S, m = at(bx, by);
    old.push({ transform: `translate(${o[0].toFixed(2)}px, ${o[1].toFixed(2)}px) scale(${s.toFixed(4)})`, opacity: clamp(1 - (q - 0.55) / 0.35, 0, 1), offset: i / n });
    fresh.push({ transform: `translate(${(m[0] - mx * k).toFixed(2)}px, ${(m[1] - my * k).toFixed(2)}px) scale(${k.toFixed(4)})`, opacity: clamp((q - 0.12) / 0.3, 0, 1), borderRadius: `${(30 / k).toFixed(1)}px`, offset: i / n });
  }
  return { old, fresh };
}
const back = (steps) => steps.map((s) => ({ ...s, offset: 1 - s.offset })).reverse();

export class Camera {
  /** @param o { stage, layers, calm(), home() goes back up } */
  constructor({ stage, layers, calm, home }) {
    Object.assign(this, { stage, layers, calm, home });
    this.from = new Map(); // by the level one is in: { up: the level it came from, node, b, box, cut, how }
    this.going = [];
  }
  /** The small map and the pane beside the picture are made when somebody goes somewhere: most boards never need them. */
  make() {
    if (this.map) return;
    const back = (e) => (e.stopPropagation(), this.home());
    this.map = make('button', 'mapped', { type: 'button', hidden: true });
    this.map.addEventListener('click', back);
    this.map.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.pane = make('div', 'beside', { hidden: true });
    this.pane.addEventListener('click', back);
    this.stage.append(this.map);
    this.layers.before(this.pane);
  }

  /** How much wider the paper has to be for what stays beside it. */
  aside(id) { return this.from.get(id)?.how === 'beside' && innerWidth >= 1100 ? SIDE : 0; }

  /**
   * To another picture.
   * @param old { id, view }  @param now { id, view }, both among the layers  @param way { how: 'in' | 'out' | 'beside' | 'up', ids } what the main process knows of it
   * @returns true when it moves there; else they are to be crossfaded
   */
  go(old, now, way) {
    this.stop();
    if (!way || !old?.view.box) return this.clear(), false;
    if (way.how === 'out') return this.up(old, now);
    this.make();
    const b = targetOf(old.view, way.ids), node = old.view.svg.cloneNode(true);
    node.removeAttribute('style');
    // A copied canvas is empty: a hologram keeps the picture it had.
    const seen = old.view.svg.querySelectorAll('canvas');
    node.querySelectorAll('canvas').forEach((c, i) => seen[i].width && c.getContext('2d').drawImage(seen[i], 0, 0));
    node.querySelectorAll('[tabindex]').forEach((n) => (n.removeAttribute('tabindex'), n.removeAttribute('role')));
    this.from.delete(now.id);
    this.from.set(now.id, { up: old.id, node, b, box: old.view.box, cut: old.view.cut, how: way.how, name: way.name || '', title: way.title || '' });
    if (this.from.size > KEEP) this.from.delete(this.from.keys().next().value);
    this.plan = () => (way.how === 'beside' && this.aside(now.id) ? this.over(old, now, b) : way.how === 'up' ? this.away(old, now) : this.into(old, now, b));
    return true;
  }
  /** Once the board has its new size. */
  start() {
    const { plan } = this;
    this.plan = null;
    plan?.();
  }
  get room() { return { w: this.layers.clientWidth || 1, h: this.layers.clientHeight || 1 }; }
  pixels(b, box, cut) { const l = layOf(box, cut, this.room); return { x: l.x + b.x * l.k, y: l.y + b.y * l.k, w: b.w * l.k, h: b.h * l.k }; }

  into(old, now, b) {
    const { old: was, fresh } = wayIn(this.pixels(b, old.view.box, old.view.cut), this.room);
    this.play([[old.view.svg, was], [now.view.svg, fresh, true]], IN_MS, () => old.view.svg.remove());
  }
  up(old, now) {
    const f = this.from.get(old.id);
    if (!f || f.up !== now.id) return this.clear(), false;
    this.plan = () => {
      if (f.how === 'beside') return this.play([[old.view.svg, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(12%)' }]], [now.view.svg, [{ opacity: 0, transform: 'translateX(-8%)' }, { opacity: 1, transform: 'none' }]]], OVER_MS, () => old.view.svg.remove());
      const steps = wayIn(this.pixels(f.b, now.view.box || f.box, now.view.cut), this.room);
      this.play([[now.view.svg, back(steps.old)], [old.view.svg, back(steps.fresh), true]], IN_MS, () => old.view.svg.remove());
    };
    return true;
  }
  /** Simpler: one steps back, and sees less of the detail and more of the whole. */
  away(old, now) {
    const far = [{ transform: 'none', opacity: 1 }, { opacity: 0, offset: 0.55 }, { transform: 'scale(0.5)', opacity: 0 }], near = [{ transform: 'scale(1.9)', opacity: 0 }, { opacity: 0, offset: 0.25 }, { transform: 'none', opacity: 1 }];
    this.play([[old.view.svg, far.map((f) => ({ ...f, transformOrigin: '50% 50%' }))], [now.view.svg, near.map((f) => ({ ...f, transformOrigin: '50% 50%' }))]], IN_MS, () => old.view.svg.remove());
  }
  over(old, now) {
    this.show(now.id);
    old.view.svg.remove(); // it is in the pane now, at the same place of the picture
    const by = this.stage.clientWidth * 0.3;
    this.play([[this.pane, [{ transform: `translateX(${by.toFixed(0)}px)`, opacity: 0.6 }, { transform: 'none', opacity: 1 }]], [now.view.svg, [{ transform: 'translateX(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }]]], OVER_MS, null, EASE);
  }

  play(list, ms, done, easing = 'linear') {
    if (this.calm()) { done?.(); return; }
    const { stage } = this;
    stage.classList.add('moving');
    this.end = () => { this.end = null; stage.classList.remove('moving'); list.forEach(([el]) => el.classList.remove('sheeted')); done?.(); };
    this.going = list.map(([el, steps, sheet]) => {
      el.classList.toggle('sheeted', !!sheet);
      el.style.opacity = '';
      return el.animate(steps, { duration: ms, easing, fill: 'both' });
    });
    const mine = this.end;
    Promise.all(this.going.map((a) => a.finished)).then(() => this.end === mine && (this.end(), this.going.forEach((a) => a.cancel())), () => {});
  }
  /** Something else is to be shown: what moves is there at once. */
  stop() {
    this.end?.();
    this.going.forEach((a) => a.cancel());
    this.going = [];
    this.plan = null;
  }
  clear() { if (this.map) this.map.hidden = this.pane.hidden = true, this.stage.classList.remove('halved'); }

  /** The small map, or what stays beside it. @param small there is no room for it */
  show(id, { small = false } = {}) {
    if (!this.map) return;
    const f = this.from.get(id), side = this.aside(id);
    this.stage.classList.toggle('halved', !!side);
    this.pane.hidden = !side;
    this.map.hidden = !f || !!side || small || f.how === 'up';
    if (!f) return;
    if (side) {
      const { w: W, h: H } = f.box, k = clamp(Math.min((SIDE * 0.94) / f.b.w, (H * 0.8) / f.b.h), 0.55, 1.25), w = SIDE / k, h = H / k;
      this.pane.style.width = `${((SIDE / (W + SIDE)) * 100).toFixed(3)}%`;
      const at = (from, long, room, all) => (room >= all ? (all - room) / 2 : clamp(from + long / 2 - room / 2, 0, all - room));
      this.fill(this.pane, f, `${at(f.b.x, f.b.w, w, W).toFixed(1)} ${at(f.b.y, f.b.h, h, H).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`, 'xMidYMid slice');
      return;
    }
    if (this.map.hidden) return;
    this.fill(this.map, f, `0 ${f.cut} ${f.box.w} ${f.box.h - f.cut}`, 'xMidYMid meet');
    const ring = make('i', ''), pct = (v, all) => `${clamp((v / all) * 100, 1, 99).toFixed(2)}%`;
    Object.assign(ring.style, { left: pct(f.b.x, f.box.w), top: pct(f.b.y - f.cut, f.box.h - f.cut), width: pct(f.b.w, f.box.w), height: pct(f.b.h, f.box.h - f.cut) });
    let deep = 0;
    for (let u = this.from.get(f.up); u && deep < 2; u = this.from.get(u.up)) deep++;
    this.map.dataset.deep = String(deep);
    this.map.append(ring);
  }
  fill(el, f, viewBox, fit) {
    if (el.of !== f.node) (el.of = f.node), el.replaceChildren(f.node);
    else el.querySelector(':scope > :is(i, b)')?.remove();
    f.node.setAttribute('viewBox', viewBox);
    f.node.setAttribute('preserveAspectRatio', fit);
    const words = `Back up${f.title ? ` to “${f.title}”` : ''}`;
    if (el === this.pane) el.append(make('b', '', { textContent: f.title || 'Back' }));
    el.title = words;
    el.setAttribute('aria-label', `${words}${f.name ? `. You are inside ${f.name}` : ''}`);
  }
}
