// One family of motion for every window. The times and curves are the tokens of theme.css; only transform and opacity move,
// so nothing is laid out again. What is under way when something new begins goes on from where it stands. Less motion: all
// of these do what they should at once.
import { calm } from './ease.js';

export const TIME = { press: 90, quick: 140, move: 220, scene: 300 };
export const CURVE = { out: 'cubic-bezier(0.22, 1, 0.36, 1)', in: 'cubic-bezier(0.55, 0, 0.9, 0.45)', spring: 'cubic-bezier(0.3, 1.5, 0.5, 1)' };
const on = new WeakMap(); // the one movement that each element is in
const sit = (el) => ({ rect: el.getBoundingClientRect(), opacity: Number(getComputedStyle(el).opacity) });

/** Plays frames once. @returns a promise for when it has ended or was overtaken */
export function play(el, frames, { time = TIME.move, curve = CURVE.out, delay = 0 } = {}) {
  on.get(el)?.cancel();
  if (calm() || !el?.animate) return Promise.resolve();
  const a = el.animate(frames, { duration: time, easing: curve, delay, fill: 'backwards' });
  on.set(el, a);
  return a.finished.then(() => on.get(el) === a && on.delete(el), () => {});
}

/** It comes in, from a little below, or from { x, y } pixels away. */
export const arrive = (el, { x = 0, y = 8, scale = 1, time = TIME.move, delay = 0 } = {}) => {
  const from = on.has(el) ? sit(el).opacity : 0;
  return play(el, [{ opacity: from, transform: `translate(${x}px, ${y}px) scale(${scale})` }, { opacity: 1, transform: 'none' }], { time, delay });
};
/** It goes, faster than it came; then `gone` takes it away, unless it has been called back meanwhile. */
export async function leave(el, gone, { x = 0, y = 6, scale = 1, time = TIME.quick } = {}) {
  const mark = (el.leaving = Symbol('leaving'));
  const from = on.has(el) ? sit(el).opacity : 1;
  await play(el, [{ opacity: from, transform: 'none' }, { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${scale})` }], { time, curve: CURVE.in });
  if (el.leaving !== mark) return false;
  el.leaving = null;
  gone?.();
  return true;
}
/** Calls back what is on its way out. */
export const recall = (el) => (el.leaving = null);

/** One content takes the place of another, as one piece. @param change puts the new one in  @param from where it comes from: { x, y } */
export function swap(el, change, from = { y: 4 }) {
  change();
  return arrive(el, { time: TIME.quick, ...from });
}

/** Whatever `change` does to the children of the box, they slide to their new places instead of jumping there. New ones come in.
 *  @param for_ new element -> the one it stands for: the same thing drawn again is no news and does not come in */
export function glide(box, change, for_ = new Map()) {
  if (calm() || !box.animate) return void change();
  const was = new Map([...box.children].map((el) => [el, el.getBoundingClientRect()]));
  change();
  for (const el of box.children) {
    const old = was.get(el) || was.get(for_.get(el)), at = el.getBoundingClientRect();
    if (!old) arrive(el, { y: -6 });
    else if (Math.abs(old.top - at.top) + Math.abs(old.left - at.left) > 1 && at.top < innerHeight + 200) play(el, [{ transform: `translate(${old.left - at.left}px, ${old.top - at.top}px)` }, { transform: 'none' }]);
  }
}

/** One mark in a group that glides to what is chosen. Call the returned function after every change of choice.
 *  The mark lies under the words (class "marker"), and the box needs a position. @param of finds the chosen element */
export function marker(box, of = () => box.querySelector('[aria-current], [aria-checked="true"], [aria-selected="true"]')) {
  const mark = document.createElement('i');
  mark.className = 'marker';
  mark.setAttribute('aria-hidden', 'true');
  box.prepend(mark);
  box.classList.add('marked');
  let last = null;
  return function move({ time = 180 } = {}) {
    const el = of();
    mark.hidden = !el;
    if (!el) return void (last = null);
    const to = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }, old = last;
    if (!to.w) return;
    last = to;
    Object.assign(mark.style, { width: `${to.w}px`, height: `${to.h}px`, transform: `translate(${to.x}px, ${to.y}px)` });
    if (!old || (old.x === to.x && old.y === to.y && old.w === to.w)) return;
    const a = on.get(mark), at = a && sit(mark).rect, base = a && box.getBoundingClientRect(); // from wherever it is just now
    const from = a ? { x: at.left - base.left + box.scrollLeft, y: at.top - base.top + box.scrollTop, w: at.width } : old;
    play(mark, [{ transform: `translate(${from.x}px, ${from.y}px) scaleX(${from.w / to.w})`, transformOrigin: '0 0' }, { transform: `translate(${to.x}px, ${to.y}px)`, transformOrigin: '0 0' }], { time });
  };
}
