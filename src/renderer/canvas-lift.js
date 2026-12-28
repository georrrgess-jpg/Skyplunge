// The picture as it is on Bob's board, where it can also be rearranged: without its title when there is little room, and with
// a part of it brought forward. The board also has a camera: it moves on from one scene to the next and leans towards what is
// spoken of, and what lies far behind moves less than what is near. From level to level it is in canvas-camera.js.
// Not in canvas-scene.js, as that goes along in every board that is saved as a page.
import { SceneView, EASE, MOVE_MS } from './canvas-scene.js';

const el = (name) => document.createElementNS('http://www.w3.org/2000/svg', name);
const PAN_MS = 640, PAN = 84, FAR = 0.35; // how much of a movement what lies behind takes part in
const BEHIND = /^(?:back|decor)/, OWN = /^(?:n:|e:|figure|sheet)/;
const LEAN = 1.045; // more would push the edges of the picture off the paper
const sceneOf = (items) => { for (const id of items) { const m = /^(?:title|number):(\d+)/.exec(id); if (m) return Number(m[1]); } return -1; };

export class BoardView extends SceneView {
  constructor() {
    super();
    this.cut = 0; // so much of the top is left out
    this.up = null; // { ids, k, plate } what was brought forward
    this.pan = 0; // the way the camera goes to the next scene: 1 on, -1 back, 0 when it stays with the same picture
    this.eye = { x: 0, y: 0, k: 1 };
    this.models = []; // small holograms, see canvas-holo.js
  }

  /** Where a hologram belongs its drawing stands first, and stays when this PC cannot show one. */
  shape(e) {
    const g = super.shape(e);
    if (e.holo) import('./canvas-holo.js').then(({ hang }) => {
      if (!g.isConnected) return;
      const m = hang(g, e.holo, this.calm);
      this.models = [...this.models.filter((x) => x.g.isConnected), m].filter(Boolean);
      m?.light(this.lit);
    }).catch((x) => console.warn('No small hologram here:', x.message));
    return g;
  }

  show(scene, o = {}) {
    this.calm = !!o.calm;
    const next = scene.items.map((it) => it.id), had = [...this.items.keys()], stays = new Set(next);
    const other = had.length && !o.calm && !o.live && !o.growing && !had.some((id) => OWN.test(id) && stays.has(id));
    this.pan = other ? (sceneOf(next) < sceneOf(had) ? -1 : 1) : 0;
    if (!o.live) (this.held = false), clearTimeout(this.rests), (this.reads = null), this.look(null, { calm: o.calm });
    super.show(scene, o);
    if (!this.pan) return;
    this.root.animate([{ translate: `${this.pan * PAN}px 0` }, { translate: '0 0' }], { duration: PAN_MS, easing: EASE });
    for (const [id, it] of this.items) if (BEHIND.test(id)) it.g.animate([{ translate: `${-this.pan * PAN * (1 - FAR)}px 0` }, { translate: '0 0' }], { duration: PAN_MS, easing: EASE });
  }
  /** The camera moves on, so what was there goes out of the picture the same way, and what lies behind it more slowly. */
  leave(it) {
    if (!this.pan) return super.leave(it);
    const start = -this.pan * PAN, far = BEHIND.test(it.spec.id), end = start - this.pan * PAN * (far ? -FAR : 1.15);
    it.inner.style.transform = '';
    return it.inner.animate([{ transform: `translate(${start}px, 0)`, opacity: 1 }, { opacity: 0, offset: far ? 0.9 : 0.42 }, { transform: `translate(${end}px, 0)`, opacity: 0 }], { duration: PAN_MS, easing: EASE, fill: 'forwards' });
  }

  /** The paper grows to its new size in a moment; what the camera does is meant for that size already. */
  zoomTo(to, need, now) { this.goal = to; super.zoomTo(to, need, now); }

  /** Moves the camera. @param to { x, y, k }: the point of the paper it looks at, and how close; none for all of the paper */
  look(to, { calm = false, ms = 1100 } = {}) {
    if (!this.box) return;
    // Leaning in, the point stays where it is, and nothing that can be read goes off the paper: there it leans in less, or
    // moves over. Going closer, the point comes to the middle.
    const { w: W, h: H } = this.goal || this.box, all = to && to.k <= LEAN ? this.readable() : null, room = all && Math.min(W / all.w, (H - (this.cut || 0)) / all.h);
    const k = Math.max(1, Math.min(to?.k || 1, room || 9)), over = Math.max(0, Math.min(1, (k - LEAN) * 1.6)), on = (at, long) => (to ? at * (1 - k) + (long / 2 - at) * over : 0), within = (v, from, long, low, high) => Math.min(Math.max(v, low - from * k), high - (from + long) * k);
    const x = all ? within(on(to.x, W), all.x, all.w, 0, W) : on(to?.x, W), y = all ? within(on(to.y, H), all.y, all.h, this.cut || 0, H) : on(to?.y, H);
    if (Math.abs(this.eye.k - k) + Math.abs(this.eye.x - x) + Math.abs(this.eye.y - y) < 0.01) return;
    this.eye = { x, y, k };
    const how = calm ? 'none' : `${ms}ms cubic-bezier(0.33, 0, 0.2, 1)`;
    this.root.style.transition = calm ? 'none' : `transform ${how}`;
    this.root.style.transform = k === 1 ? '' : `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${k})`;
    const kb = 1 + (k - 1) * FAR;
    for (const [id, it] of this.items) if (BEHIND.test(id) && !this.up) {
      it.g.style.transition = calm ? 'none' : `scale ${how}, translate ${how}`;
      Object.assign(it.g.style, k === 1 ? { scale: '', translate: '' } : { scale: String(kb / k), translate: `${((x * FAR - x) / k).toFixed(2)}px ${((y * FAR - y) / k).toFixed(2)}px` });
    }
  }
  /** What has to stay on the paper: all but the scenery, and the room it has there now if it reaches over the edge. */
  readable() {
    if (this.reads?.of !== this.items || this.reads.n !== this.items.size) {
      const b = this.boxOf([...this.items.keys()].filter((id) => !BEHIND.test(id))), { w: W, h: H } = this.goal || this.box, top = this.cut || 0;
      if (!b) return null;
      const x = Math.max(0, b.x - 5), y = Math.max(top, b.y - 5);
      this.reads = { of: this.items, n: this.items.size, box: { x, y, w: Math.max(1, Math.min(W, b.x + b.w + 5) - x), h: Math.max(1, Math.min(H, b.y + b.h + 5) - y) } };
    }
    return this.reads.box;
  }
  /** Where some items are on the paper, together. @returns { x, y, w, h } or null */
  boxOf(ids) {
    const all = ids.map((id) => this.items.get(id)).filter(Boolean).map((it) => {
      const b = it.inner.getBBox(), { x = 0, y = 0, k = 1 } = it.spec;
      return [x + b.x * k, y + b.y * k, x + (b.x + b.width) * k, y + (b.y + b.height) * k];
    }).filter((b) => b[2] > b[0] || b[3] > b[1]);
    if (!all.length) return null;
    const x = Math.min(...all.map((b) => b[0])), y = Math.min(...all.map((b) => b[1]));
    return { x, y, w: Math.max(...all.map((b) => b[2])) - x, h: Math.max(...all.map((b) => b[3])) - y };
  }
  /** It leans a little towards what is spoken of, and back when nothing is. */
  light(ids = [], calm = false) {
    super.light(ids, calm);
    this.models.forEach((m) => m.light(ids));
    if (calm || this.up || this.held) return;
    const b = this.lit.length ? this.boxOf(this.lit) : null;
    clearTimeout(this.rests);
    // Between two words nothing is lit for a moment: it does not swing back for that.
    if (b) this.look({ x: b.x + b.w / 2, y: b.y + b.h / 2, k: LEAN });
    else this.rests = setTimeout(() => this.held || this.up || this.look(null), 1500);
  }
  /** They want to go in there, and it takes a moment until that is drawn: the camera goes ahead. */
  approach(ids, calm = false) {
    const b = this.boxOf(ids);
    if (calm || !b || this.up) return;
    this.held = true;
    this.look({ x: b.x + b.w / 2, y: b.y + b.h / 2, k: Math.max(1.12, Math.min(1.5, (this.box.w * 0.5) / Math.max(60, b.w))) }, { ms: 2600 });
  }

  /** What they brought forward stays there from scene to scene. */
  drew() {
    if (this.up) this.lift(this.up.ids, this.up.k, true);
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
    this.look(null, { calm });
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
}
