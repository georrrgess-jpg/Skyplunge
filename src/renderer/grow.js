// How the bar changes its size. It has the new one at once, and what one sees gets there by transforms alone: the glass is
// stretched from where it was, and everything that has words in it is cut at the moving edge of the glass, so that nothing
// ever stands on the desktop beside it. The words themselves stand still, or slide with motion.js (island.js says which).
// On the way anywhere it goes on from its place and with its speed.
import { calm } from './ease.js';
import { TIME, cornersOf, stretch, stretched, unstretch, within } from './motion.js';

const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const SHUT_MS = 110; // the words are gone before the glass has closed

/** @param parts { glass, steady: what lies on it and keeps its size, drawer, status, moved: what else is cut at the edge of the glass and may move with it, layer: () => what leaves } */
export function bar({ glass, steady = [], drawer, status, moved = [], layer = () => null }) {
  const works = typeof glass.animate === 'function';
  let was = null, now = null, shutting = null, coming = null; // where the glass and the drawer were seen, where they stand now; how the drawer goes, and comes back
  return {
    /** Before anything is changed: where the glass is seen, and how fast it goes. Nothing of it is on its way until go().
     *  @param o.again the window has another size, so where it stood the last time is no longer true */
    look({ again = false } = {}) {
      if (!works) return;
      const on = stretched(glass);
      unstretch(glass);
      shutting?.place?.cancel();
      const stood = !again && now, r = stood ? stood.glass : rectOf(glass); // not asked again: that would lay the page out once more for every word
      was = { on, corners: on?.corners || stood?.corners || cornersOf(glass), glass: { x: r.x + (on?.x || 0), y: r.y + (on?.y || 0), w: r.w + (on?.w || 0), h: r.h + (on?.h || 0) }, seen: shutting || coming ? Number(getComputedStyle(drawer).opacity) : 1, drawer: shutting?.rect || stood?.drawer || rectOf(drawer) };
    },
    /** After it, and before anything else is set going. @returns whether the glass was on its way already */
    measure() {
      if (works) now = { glass: rectOf(glass), corners: cornersOf(glass), drawer: rectOf(drawer), status: rectOf(status), moved: moved.map((el) => [el, rectOf(el)]) };
      return !!was?.on;
    },
    /** @param o.open whether there is a drawer  @param o.opened whether there was one  @param o.by the spring that everything else goes on */
    go({ open, opened, by }) {
      if (!works || !was) return;
      const { on, corners, glass: old, seen } = was, { glass: at } = now, radius = now.corners?.[3] || 0;
      const cut = (el, rect, only) => within(el, rect, glass, at, { radius, only });
      if (!calm()) stretch(glass, at, Object.fromEntries(['x', 'y', 'w', 'h'].map((k) => [k, old[k] - at[k]])), on, { by, steady, corners });
      if (open) {
        if (shutting) {
          for (const a of [shutting.place, shutting.fade]) a.cancel();
          shutting = null;
          if (seen < 0.99) coming = drawer.animate([{ opacity: seen, offset: 0 }], { duration: 130, easing: 'ease-out' });
        }
        cut(drawer, now.drawer);
      } else {
        if (opened) {
          coming?.cancel();
          shutting = { rect: { ...now.drawer, x: was.drawer.x, y: was.drawer.y }, fade: drawer.animate([{ opacity: seen }, { opacity: 0 }], { duration: calm() ? TIME.less : SHUT_MS, easing: 'ease-out', fill: 'forwards' }) };
        }
        if (shutting) {
          // The words stay where they were read, and go first, cut by the glass that closes over them.
          const mine = shutting, there = { transform: `translate(${mine.rect.x - now.drawer.x}px, ${mine.rect.y - now.drawer.y}px)`, visibility: 'visible' };
          mine.place = drawer.animate([there, there], { duration: by.time });
          mine.place.finished.then(() => shutting === mine && (mine.fade.cancel(), (shutting = null)), () => {}); // shut, it is unseen by itself
          cut(drawer, mine.rect);
        }
      }
      cut(status, now.status, 'w');
      for (const [el, rect] of now.moved) cut(el, rect);
      if (layer()) cut(layer(), rectOf(layer()));
      was = null;
    },
  };
}
