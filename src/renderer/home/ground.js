// Things that open, close, come and go on a page, together with the ground they stand on: a card grows with what is in it,
// and what stands below goes along. motion.js moves the rows; this lends their cards a ground that can be stretched for as
// long as it takes, so that no page has to draw its cards in another way for it.
import { MOVE, flow as move, morph } from '../motion.js';

const lent = new WeakMap(); // element -> takes it back
/** Draws the look of a box in its ::before until it stands still again. flow() does so for the boxes round it; one that only comes with the change says so itself. */
export function lend(el) {
  if (lent.has(el)) return lent.get(el)();
  if (el.classList.contains('ground') || getComputedStyle(el, '::before').content !== 'none') return;
  const s = getComputedStyle(el), { background, boxShadow } = s;
  if ((s.backgroundImage === 'none' && boxShadow === 'none') || !/^(?:static|relative)$/.test(s.position) || s.overflowY !== 'visible') return;
  const look = { '--ground': background, '--ground-shade': boxShadow, background: 'none', 'box-shadow': 'none' };
  const own = Object.keys(look).map((k) => [k, el.style.getPropertyValue(k)]);
  for (const [k, v] of Object.entries(look)) el.style.setProperty(k, v);
  el.classList.add('ground');
  let timer;
  const back = () => {
    lent.delete(el);
    el.classList.remove('ground');
    for (const [k, v] of own) v ? el.style.setProperty(k, v) : el.style.removeProperty(k);
    if (!el.getAttribute('style')) el.removeAttribute('style');
  };
  const again = () => (clearTimeout(timer), (timer = setTimeout(back, MOVE.time + 60)));
  lent.set(el, again);
  again();
}
const seen = (el) => el?.isConnected && typeof el.animate === 'function' && el.getClientRects().length > 0;

/** As flow() of motion.js: `change` is done when this returns. The cards round it grow and shrink with it. */
export function flow(box, change, options) {
  if (!seen(box)) return change();
  for (let e = box; e && e !== document.body && e.id !== 'page'; e = e.parentElement) lend(e);
  return move(box, change, options);
}
/** As ui.list needs it. @param for_ new element -> the one it stands for */
export const glide = (box, change, for_ = new Map()) => flow(box, change, { same: for_ });
/** A box that says something else, and has another size for it. */
export const reshape = (box, change) => {
  if (seen(box)) lend(box);
  return morph(box, change);
};

/** Every fold of the window opens and closes in this one way. What it holds leaves first in sight only: it is closed when this returns. */
export const turn = (fold) => flow(fold, () => (fold.open = !fold.open), { rows: () => [...fold.children] });
globalThis.document?.addEventListener?.('click', (e) => {
  const head = e.target.closest?.('summary'), fold = head?.parentElement;
  if (e.defaultPrevented || !fold || fold.localName !== 'details' || !head.closest('#page, dialog')) return;
  if (head.contains(e.target.closest('a, button, input, select, textarea, label'))) return; // it does something of its own
  e.preventDefault();
  turn(fold);
});
