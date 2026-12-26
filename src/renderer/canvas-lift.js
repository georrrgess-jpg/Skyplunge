// The picture as it is on Bob's board, where it can also be rearranged: without its title when there is little room, and with
// a part of it brought forward. Not in canvas-scene.js, as that goes along in every board that is saved as a page.
import { SceneView, EASE, MOVE_MS } from './canvas-scene.js';

const el = (name) => document.createElementNS('http://www.w3.org/2000/svg', name);

export class BoardView extends SceneView {
  constructor() {
    super();
    this.cut = 0; // so much of the top is left out
    this.up = null; // { ids, k, plate } what was brought forward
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
