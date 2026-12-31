// A small panel that is as large as what is in it: the task list, the list while he is taught, a card beside the text.
// Whatever changes in it goes through soft(): the panel has its new size at once, its glass grows or shrinks there, what
// stands in it slides, what is new comes in and what is gone fades. All of that is motion.js; here is only what a panel adds.
import { flows, stretch, stretched, unstretch, MOVE, TIME } from './motion.js';

const rectOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const SIDES = ['x', 'y', 'w', 'h'];

/** While a panel is on its way in, everything in it is seen somewhere else than where it stands. This measures as if it had arrived. */
function resting(panel, fn) {
  const own = panel.getAnimations?.().filter((a) => a.effect?.target === panel && !a.effect.pseudoElement && a.playState !== 'finished') || [];
  for (const a of own) a.effect.target = null;
  try { return fn(); } finally { for (const a of own) a.effect.target = panel; }
}

/**
 * @param panel its look is drawn by an element of its own, which this puts in: give it with .sheet-glass in the style sheet
 * @param o.rows, o.frame, o.key, o.row as for flows() in motion.js  @param o.scroll the box in it that scrolls when there is too much.
 *   As long as all of it fits, the class "loose" lets it cut nothing off that is still on its way
 */
export function sheet(panel, { scroll = null, ...how }) {
  const works = typeof panel.animate === 'function', glass = document.createElement('i');
  glass.className = 'sheet-glass rim';
  glass.setAttribute('aria-hidden', 'true');
  panel.prepend(glass);
  panel.dataset.leaving = '';
  const inside = flows(panel, { ...how, rows: () => how.rows().filter((el) => el && !el.closest('.parting')) }), fits = () => !scroll || scroll.scrollHeight <= scroll.clientHeight + 1;
  let was = null, up = false, tight, deep = 0;
  const measure = () => (was = rectOf(panel));
  return {
    /** It is there from now on. What is in it stands where it is. */
    show() {
      up = true;
      if (works) resting(panel, () => (measure(), inside.go({ still: true })));
    },
    /** It has gone, and what happens to it is not seen. */
    hide() {
      up = false;
      inside.forget();
      unstretch(glass);
      was = null;
    },
    /** Something was moved by hand: from where it is seen now, it goes on. */
    begin() { if (works && up) resting(panel, () => inside.begin()); },
    /** @param o as for go() in motion.js  @returns what `change` returns */
    soft(change, { by = MOVE, ...o } = {}) {
      if (!works || !up || deep) return change(); // what is changed within a change is one with it
      deep++;
      try {
        return resting(panel, () => {
          inside.hold();
          const fitted = fits(), out = change();
          if (scroll) {
            const loose = fitted && fits();
            scroll.classList.toggle('loose', loose);
            clearTimeout(tight);
            if (loose) tight = setTimeout(() => scroll.classList.remove('loose'), by.time + TIME.less);
          }
          const on = stretched(glass), old = was, now = measure();
          unstretch(glass);
          if (old) stretch(glass, now, Object.fromEntries(SIDES.map((k) => [k, old[k] - now[k] + (on?.[k] || 0)])), on, { by });
          inside.go({ by, ...o });
          return out;
        });
      } finally { deep--; }
    },
  };
}
