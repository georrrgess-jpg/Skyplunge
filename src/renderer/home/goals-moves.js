// How things move on the page "Goals". The movements themselves are those of motion.js. The newer ones of them may not be there
// yet: then the ones that are stand in for them, and this is the one place that knows of it.
import * as motion from '../motion.js';
import { calm } from '../ease.js';

const { TIME, arrive, play } = motion;

/** Rows slide to their new places, also when they lie in one another: a child goes only by the rest of its parent's way. */
function slide(box, change, { rows, key }) {
  if (calm() || !box.isConnected) return change();
  const see = () => new Map(rows().map((el) => [key(el), el.getBoundingClientRect()]));
  const was = see(), out = change(), all = rows(), way = new Map(); // element -> how far it has come
  for (const el of all) {
    const old = was.get(key(el)), at = el.getBoundingClientRect(), up = all.find((x) => x !== el && x.contains(el)), by = way.get(up) || { x: 0, y: 0 };
    if (!old) {
      way.set(el, by);
      if (at.top < innerHeight && !(up && !was.has(key(up)))) arrive(el, { y: -6 });
      continue;
    }
    const own = { x: old.left - at.left, y: old.top - at.top }, x = own.x - by.x, y = own.y - by.y;
    way.set(el, own);
    if (Math.abs(x) + Math.abs(y) > 1 && at.top < innerHeight + 200 && at.bottom > -200) play(el, [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }]);
  }
  return out;
}
/** `change` is done when this returns. @param how { rows: () => elements, parents first; key: (el) => what makes it the same one } */
export const flow = (box, change, how) => (motion.flow ? motion.flow(box, change, how) : slide(box, change, how));
/** Words or a number become others. @returns whether they are */
export const swapText = motion.swapText || ((el, text) => el.textContent !== text && (motion.swap(el, () => (el.textContent = text)), true));
/** Something opens: its parts, the one that counts first. */
export const scene = motion.scene || ((_, parts) => parts.filter(Boolean).forEach((el, i) => arrive(el, { delay: Math.min(150, i * 25) })));
/** The same thing in another place. @param from what held() gave before it was taken away */
export const shared = motion.shared || ((_, to) => arrive(to));
export const held = motion.held || (() => null);
/** A tick by their own hand. */
export const pop = motion.pop || ((el) => play(el, [{ transform: 'scale(0.6)' }, { transform: 'none' }], { time: 160, curve: motion.CURVE.spring }));
/** From one place to another, by how much it was away: for the dots on the path. */
export const from = (el, x, y) => (Math.abs(x) + Math.abs(y) > 0.5 ? play(el, [{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { time: TIME.move }) : null); // not by transform, which a diamond would turn with itself
