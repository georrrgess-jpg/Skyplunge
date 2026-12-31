// The board while it takes another size or shows another picture. Its panel goes there as every panel does (sheet.js). The
// paper keeps to the panel's edges on the way, the picture grows with it and is never squeezed, and one picture fades into
// the next while both fill the same paper.
import { boxOn, cornersOf, MOVE, TIME } from './motion.js';
import { calm } from './ease.js';

const mix = (a, b, q) => a + (b - a) * q, seenAt = (el) => { const { x, y, width: w, height: h } = el.getBoundingClientRect(); return { x, y, w, h }; };
/** What a picture measures by itself, in its own units. */
const sizeOf = (el) => {
  const box = el.viewBox?.baseVal;
  return el.tagName === 'IMG' ? { x: 0, y: 0, w: el.naturalWidth, h: el.naturalHeight } : box?.width ? { x: box.x, y: box.y, w: box.width, h: box.height } : { x: 0, y: 0, w: 0, h: 0 };
};
const fits = (own, w, h) => Math.min(w / own.w, h / own.h), fills = (own, w, h) => Math.max(w / own.w, h / own.h);
const flat = (el) => ({ w: el.clientWidth || parseFloat(getComputedStyle(el).width) || 1, h: el.clientHeight || parseFloat(getComputedStyle(el).height) || 1 });

export class Turn {
  /** @param o { panel, glass, stage, view, pictures() what is on the paper, corners() [[element, 'left bottom' and so on]] what keeps its size in a corner of it } */
  constructor(o) { Object.assign(this, o, { going: [] }); }

  /** Before anything changes: what is seen, wherever it has got to. */
  hold() {
    const stage = seenAt(this.stage), glass = seenAt(this.glass);
    this.was = !stage.w || !glass.w ? null : {
      stage, glass,
      pictures: new Map(this.pictures().map((el) => {
        const r = seenAt(el), own = sizeOf(el), l = flat(el);
        return [el, { own, k: own.w ? fits(own, l.w, l.h) * (r.w / l.w) : 0, x: r.x + r.w / 2 - stage.x, y: r.y + r.h / 2 - stage.y }];
      })),
    };
  }
  stop() {
    this.going.forEach((a) => a.cancel());
    this.going = [];
  }
  /** After it, and after the panel has been set on its way. @param o.pictures whether they go along: a camera may be on its way over them */
  go({ pictures = true } = {}) {
    const { was, stage, glass, panel } = this;
    this.was = null;
    const way = boxOn(glass);
    this.stop();
    if (!was || calm() || !stage.animate) return;
    // Measured as it stands at last: the panel goes there from `off`, and what is in it goes along.
    const at = panel.getBoundingClientRect(), now = { w: stage.offsetWidth, h: stage.offsetHeight }, G = { w: panel.offsetWidth, h: panel.offsetHeight };
    if (!now.w || !now.h || !at.width) return;
    const l1 = stage.offsetLeft + panel.clientLeft, t1 = stage.offsetTop + panel.clientTop, r1 = G.w - l1 - now.w, b1 = G.h - t1 - now.h;
    const l0 = was.stage.x - was.glass.x, t0 = was.stage.y - was.glass.y, r0 = was.glass.w - l0 - was.stage.w, b0 = was.glass.h - t0 - was.stage.h;
    const time = way?.time || MOVE.time, n = Math.ceil(time / 16);
    const steps = Array.from({ length: n + 1 }, (_, i) => {
      const ms = (i / n) * time, q = i === n ? 1 : (way?.at || MOVE.at)(ms), off = way && i < n ? way.off(ms) : { w: 0, h: 0 };
      const x = mix(l0, l1, q), y = mix(t0, t1, q), w = Math.max(1, G.w + off.w - x - mix(r0, r1, q)), h = Math.max(1, G.h + off.h - y - mix(b0, b1, q));
      return { q, x: x - l1, y: y - t1, w, h, sx: w / now.w, sy: h / now.h };
    });
    if (steps.every((s) => Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.w - now.w) + Math.abs(s.h - now.h) < 1)) return;
    const play = (el, frame) => this.going.push(el.animate(steps.map(frame), { duration: time, easing: 'linear', fill: 'backwards' }));
    const round = cornersOf(stage) || [0];
    play(stage, (s) => ({ transformOrigin: '0 0', transform: `translate(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px) scale(${s.sx.toFixed(5)}, ${s.sy.toFixed(5)})`, borderRadius: `${(round[0] / s.sx).toFixed(1)}px / ${(round[0] / s.sy).toFixed(1)}px` }));
    for (const [el, corner] of this.corners()) {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) continue;
      const origin = `${/right/.test(corner) ? `${now.w - el.offsetLeft}px` : `${-el.offsetLeft}px`} ${/bottom/.test(corner) ? `${now.h - el.offsetTop}px` : `${-el.offsetTop}px`}`;
      play(el, (s) => ({ transformOrigin: origin, transform: `scale(${(1 / s.sx).toFixed(5)}, ${(1 / s.sy).toFixed(5)})` }));
    }
    if (!pictures) return;
    const look = getComputedStyle(this.view).transform, m = look === 'none' ? { a: 1, e: 0, f: 0 } : new DOMMatrix(look), box = this.view.firstElementChild;
    for (const el of this.pictures()) {
      const own = sizeOf(el), l = flat(el), cx = (box?.offsetLeft || 0) + l.w / 2, cy = (box?.offsetTop || 0) + l.h / 2;
      if (!own.w || !own.h) continue;
      const rest = fits(own, l.w, l.h), old = was.pictures.get(el), goes = el.dataset.goes !== undefined;
      // Drawn on another paper than before, what was on it stays where it was seen: it goes by a point of the drawing, and not by the middle of the paper.
      const k0 = old?.k || fills(own, was.stage.w, was.stage.h), k1 = goes ? fills(own, now.w, now.h) : rest * m.a;
      const to = goes ? [now.w / 2, now.h / 2] : [m.e + cx * m.a, m.f + cy * m.a], from = old ? [old.x + (own.x + own.w / 2 - old.own.x - old.own.w / 2) * k0, old.y + (own.y + own.h / 2 - old.own.y - old.own.h / 2) * k0] : [was.stage.w / 2, was.stage.h / 2];
      play(el, (s) => {
        const k = mix(k0, k1, s.q) / (rest * m.a), x = (mix(from[0], to[0], s.q) / s.sx - m.e) / m.a - cx, y = (mix(from[1], to[1], s.q) / s.sy - m.f) / m.a - cy;
        return { transformOrigin: '50% 50%', transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(k / s.sx).toFixed(5)}, ${(k / s.sy).toFixed(5)})` };
      });
    }
  }
}

/** One picture fades into the next. The old one stays whole until most of the new one is there, so that no empty paper shines through both.
 *  @param covered something lies over them, so the new one is simply there  @param gone takes an old one away */
export function cross(layers, el, { covered = false, gone }) {
  const old = [...layers.children].filter((o) => o !== el), less = calm(), time = less ? TIME.less : 280;
  layers.append(el);
  for (const o of old) if (o.dataset.goes === undefined) {
    o.dataset.goes = '';
    o.animate?.([{ opacity: getComputedStyle(o).opacity }, { opacity: getComputedStyle(o).opacity, offset: 0.35 }, { opacity: 0 }], { duration: time, fill: 'forwards' });
    setTimeout(() => gone(o), time + 20);
  }
  if (!covered && old.length) el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: time * 0.75, easing: 'ease-out' });
}
