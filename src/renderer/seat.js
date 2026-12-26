// Where a panel of Bob's stands on the screen and how large it is: the board and the hologram. As long as nobody has
// said or shown anything else it finds its own place; from then on it keeps the one it was given, whatever comes next on
// it, on any screen. It never leaves the screen. Only arithmetic: the pages draw it, ./hand.js follows the mouse.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const GAP = 8, SIDE = 28, NEAR = 48; // the least room to the edge, that of a place given in words, and what counts as standing at the edge
const STEP = [0.09, 0.1]; // "a little to the left", as a part of the screen

export class Seat {
  /**
   * @param own { space() => { w, h, top }, auto() => { x, y, w, h }, high(w) => how high it is at that width, wide(h) => the other way round,
   *   aspect() => of what is on it, free: [lo, hi] how much lower and higher than that it may be made by hand, least }
   */
  constructor(own) {
    this.own = own;
    this.at = null; // { w: part of the screen, tall, aspect, x, y: its middle as parts of the screen, h: 'left' | 'right' | '', v, gx, gy }
  }

  /** Width and height for a wish, as far as the screen allows. */
  size(w, tall = 0, { most = Infinity, high = Infinity } = {}) {
    const { own } = this, { w: W, h: H, top } = own.space(), [lo, hi] = own.free?.() || [0, 0];
    const room = Math.min(H - Math.min(top, 60) - GAP, high), wide = Math.min(W - GAP * 2, most);
    w = clamp(w, Math.min(own.least, wide), wide);
    tall = clamp(tall, lo, hi);
    if (own.high(w) + tall > room) w = clamp(own.wide(room - Math.min(tall, 0)), Math.min(own.least, wide), wide);
    return { w: Math.round(w), h: Math.round(Math.min(room, own.high(w) + tall)) };
  }

  inside(x, y, w, h) {
    const { w: W, h: H } = this.own.space();
    return { x: Math.round(clamp(x, GAP, W - w - GAP)), y: Math.round(clamp(y, Math.min(GAP, H - h), H - h - GAP)), w, h };
  }

  /** Where it is to be now. */
  rect() {
    const { at, own } = this;
    if (!at) return own.auto();
    const { w: W, h: H } = own.space(), now = own.aspect?.() || 1;
    // Another picture has another shape: it gets as much paper, not the same width.
    const { w, h } = this.size(at.w * W * Math.sqrt(clamp(now / (at.aspect || now), 0.3, 3)), at.tall);
    const x = at.h === 'left' ? at.gx : at.h === 'right' ? W - w - at.gx : at.x * W - w / 2;
    const y = at.v === 'top' ? at.gy : at.v === 'bottom' ? H - h - at.gy : at.y * H - h / 2;
    return this.inside(x, y, w, h);
  }

  /** It stands there from now on. */
  take({ x, y, w, h }) {
    const { w: W, h: H, top = 0 } = this.own.space(), right = W - x - w, low = H - y - h, side = Math.min(x, right) <= NEAR && Math.abs(x - right) > 4, end = (y <= Math.max(NEAR, top + 4) || low <= NEAR) && Math.abs(y - low) > 4;
    this.at = {
      w: w / W, tall: Math.round(h - this.own.high(w)), aspect: this.own.aspect?.() || 1, x: (x + w / 2) / W, y: (y + h / 2) / H,
      h: !side ? '' : x < right ? 'left' : 'right', v: !end ? '' : y < low ? 'top' : 'bottom', gx: Math.max(GAP, Math.min(x, right)), gy: Math.max(GAP, Math.min(y, low)),
    };
    return this.rect();
  }

  /** Made larger or smaller from one of its edges or corners. @param from as it was  @param side [-1 | 0 | 1, -1 | 0 | 1] which edge is held */
  pull(from, [sx, sy], dx, dy) {
    const { own } = this, { w: W, h: H } = own.space(), free = !!own.free?.();
    const most = sx > 0 ? W - GAP - from.x : sx < 0 ? from.x + from.w - GAP : W, high = sy > 0 ? H - GAP - from.y : sy < 0 ? from.y + from.h - GAP : H;
    let w = from.w + sx * dx, tall = from.h - own.high(from.w);
    const h = from.h + sy * dy;
    if (free) tall = sy ? h - own.high(clamp(w, own.least, most)) : tall;
    else if (sy) w = sx ? Math.max(w, own.wide(h)) : own.wide(h);
    const to = this.size(w, tall, { most, high });
    const x = sx < 0 ? from.x + from.w - to.w : sx ? from.x : from.x + (from.w - to.w) / 2, y = sy < 0 ? from.y + from.h - to.h : from.y;
    return this.take(this.inside(x, y, to.w, to.h));
  }

  /**
   * What was said to it. @param now where it is  @param wish any of
   *   place 'top right', 'left', 'center'; by [x, y] steps, px [x, y] pixels; k times as large; share of the width of the screen; usual or full size;
   *   box { x, y, w, h } to stand in as large as it goes, `hug` to an edge of that; corner { x, y } for its own top left; as something it was before
   */
  tell(now, wish) {
    const { own } = this, { w: W, h: H, top } = own.space();
    if (wish.as !== undefined) return (this.at = wish.as && { ...wish.as }), this.rect();
    if (wish.reset) return (this.at = null), this.rect();
    if (!this.at) this.take(now);
    if (wish.box) {
      const b = wish.box, { w, h } = this.size(Math.min(b.w, own.wide(b.h)), 0, { most: b.w, high: b.h }), { hug = '' } = wish;
      const x = /left/.test(hug) ? b.x : /right/.test(hug) ? b.x + b.w - w : b.x + (b.w - w) / 2, y = /top/.test(hug) ? b.y : /bottom/.test(hug) ? b.y + b.h - h : b.y + (b.h - h) / 2;
      return this.take(this.inside(x, y, w, h));
    }
    const { at } = this;
    if (wish.usual) at.w = own.auto().w / W, (at.tall = 0), (at.aspect = own.aspect?.() || 1);
    if (wish.full) at.w = 1, (at.tall = 0);
    if (wish.share) at.w = wish.share, (at.tall = 0);
    if (wish.k) at.w *= wish.k, (at.tall = Math.round(at.tall * wish.k)), (at.w = Math.min(at.w, 1));
    let r = this.rect();
    if (wish.place !== undefined) {
      const v = /top/.test(wish.place) ? 'top' : /bottom/.test(wish.place) ? 'bottom' : '', h = /left/.test(wish.place) ? 'left' : /right/.test(wish.place) ? 'right' : '';
      const free = H - top - r.h - 14;
      r = this.inside(h === 'left' ? SIDE : h === 'right' ? W - r.w - SIDE : (W - r.w) / 2, v === 'top' ? top : v === 'bottom' ? H - r.h - 14 : top + free * 0.42, r.w, r.h);
    }
    if (wish.by) r = this.inside(r.x + wish.by[0] * W * STEP[0], r.y + wish.by[1] * H * STEP[1], r.w, r.h);
    if (wish.px) r = this.inside(r.x + wish.px[0], r.y + wish.px[1], r.w, r.h);
    if (wish.corner) r = this.inside(wish.corner.x ?? r.x, wish.corner.y ?? r.y, r.w, r.h);
    return this.take(r);
  }
}
