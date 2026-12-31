// A small panel that is as large as what is in it: the task list, the list while he is taught, a card beside the text.
// Whatever changes in it goes through soft(): the panel has its new size at once, its glass grows or shrinks there, what
// stands in it slides, what is new comes in and what is gone fades. All of that is motion.js; here is only what a panel adds.
import { cornersOf, flows, rectOf, stretch, stretched, unstretch, within, MOVE, TIME } from './motion.js';

const SIDES = ['x', 'y', 'w', 'h'];

/** While a panel is on its way in, everything in it is seen somewhere else than where it stands. This measures as if it had arrived. */
function resting(panel, fn) {
  const own = panel.getAnimations?.().filter((a) => a.effect?.target === panel && !a.effect.pseudoElement && a.playState !== 'finished' && (a.transitionProperty || a.animationName)) || [];
  for (const a of own) a.effect.target = null;
  try { return fn(); } finally { for (const a of own) a.effect.target = panel; }
}

/**
 * @param panel its look is drawn by an element of its own, which this puts in: give it with .sheet-glass in the style sheet
 * @param o.rows, o.frame, o.key, o.row as for flows() in motion.js  @param o.scroll the box in it that scrolls when there is too much.
 *   As long as all of it fits, the class "loose" lets it cut nothing off that is still on its way
 * @param o.moves it also goes to other places, and then as a whole. What is in it is seen no further than its glass reaches,
 *   but for what is o.free
 */
export function sheet(panel, { scroll = null, moves = false, free = () => false, ...how }) {
  if (typeof panel.animate !== 'function') return { show() {}, hide() {}, begin() {}, hold() {}, go() {}, soft: (change) => change() };
  const glass = document.createElement('i');
  glass.className = 'sheet-glass rim';
  glass.setAttribute('aria-hidden', 'true');
  panel.prepend(glass);
  panel.dataset.leaving = '';
  const inside = flows(panel, { ...how, rows: () => [...(moves ? [panel] : []), ...how.rows().filter((el) => el && !el.closest('.parting'))], frame: (el) => el === panel || !!how.frame?.(el) }), fits = () => !scroll || scroll.scrollHeight <= scroll.clientHeight + 1;
  let was = null, up = false, fitted = false, round = null, tight, deep = 0;
  const measure = () => (was = rectOf(panel));
  return {
    /** It is there from now on. What is in it stands where it is. */
    show() {
      if (up) return;
      up = true;
      resting(panel, () => (measure(), (round = cornersOf(glass)), inside.go({ still: true })));
    },
    /** It has gone, and what happens to it is not seen. */
    hide() {
      up = false;
      inside.forget();
      unstretch(glass);
      was = null;
    },
    /** Something was moved by hand: from where it is seen now, it goes on. */
    begin() { if (up) resting(panel, () => (inside.begin(), moves && (unstretch(glass), measure()))); },
    /** @param o as for go() in motion.js  @returns what `change` returns */
    soft(change, { by = MOVE, ...o } = {}) {
      if (!up || deep) return change(); // what is changed within a change is one with it
      deep++;
      try {
        return resting(panel, () => {
          this.hold();
          const out = change();
          this.go({ by, ...o });
          return out;
        });
      } finally { deep--; }
    },
    /** The two halves of soft(), for several panels at once. */
    hold() {
      if (!up) return;
      resting(panel, () => inside.hold());
      fitted = fits();
    },
    go({ by = MOVE, ...o } = {}) {
      if (!up) return;
      resting(panel, () => {
        if (scroll) {
          const loose = fitted && fits();
          scroll.classList.toggle('loose', loose);
          clearTimeout(tight);
          if (loose) tight = setTimeout(() => scroll.classList.remove('loose'), by.time + TIME.less);
        }
        const on = stretched(glass), old = was, now = measure(), corners = on?.corners || round;
        round = cornersOf(glass);
        unstretch(glass);
        const off = old && Object.fromEntries(SIDES.map((k) => [k, (moves && 'xy'.includes(k) ? 0 : old[k] - now[k]) + (on?.[k] || 0)]));
        const parts = moves ? [...panel.children].filter((k) => k !== glass && !k.classList.contains('parting') && !free(k)).map((k) => [k, rectOf(k)]) : [];
        inside.go({ by, ...o });
        if (!off || !stretch(glass, now, off, on, { by, corners })) return;
        const layer = panel.querySelector(':scope > .parting');
        if (moves && layer) parts.push([layer, now]);
        for (const [part, rect] of parts) within(part, rect, glass, now, { radius: Math.max(...(round || [0])), only: 'wh' });
      });
    },
  };
}
