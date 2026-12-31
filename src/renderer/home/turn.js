// How one page takes the place of another in Bob's window: the old one leaves while the new one comes from where it lies,
// the sign of a card that was pressed goes to the head of its page, and the sheet grows or shrinks with the list beside it.
// All of it is only drawn: the new page is there and takes clicks and keys from the first moment.
import { SCENE, arrive, cornersOf, flows, held, part, shared, stretch, stretched, within } from '../motion.js';
import { calm } from '../ease.js';

const MOST = 6000; // a page with more in it than this is not worth a copy that lives for a tenth of a second

/** The signs of a page and of the card that leads to it: which of the two stands on the page one leaves, and which on the next. */
const headSign = (page) => page?.querySelector('.page-head > .emblem');
const cardSign = (page, name) => page?.querySelector(`.k-tool[data-area="${CSS.escape(name)}"] .mark`);
const signs = (from, to, old, next) => (cardSign(old, to) && headSign(next) ? [cardSign(old, to), () => headSign(next)] : headSign(old) && cardSign(next, from) ? [headSign(old), () => cardSign(next, from)] : null);

/**
 * Call it before anything of the old page is touched. @returns go(), to be called when the new one is in its place
 * @param old what is shown now, or null  @param next what will be  @param from,to their names
 * @param o.pair [what goes along, () => what it becomes], if it is not the sign of a page
 * @param o.secret the words of the old one must be gone at once: only its ground and its head fade
 */
export function turn({ old, next, from, to, secret = false, pair = from === to ? null : signs(from, to, old, next) }) {
  if (!old?.isConnected || !old.getClientRects().length || old.getElementsByTagName('*').length > MOST) return ({ x = 0, y = 0 } = {}) => void arrive(next, { x, y });
  const sign = pair && held(pair[0]);
  if (sign) pair[0].style.visibility = 'hidden'; // in the copy of the page it would be seen twice
  const was = held(old);
  if (sign) pair[0].style.visibility = '';
  if (secret) was?.copy?.node.classList.add('veiled');
  return ({ x = 0, y = 0 } = {}) => {
    part(was, { x: x * -0.7, y: y * -0.7, time: 110 });
    if (sign && pair[1]()) shared(sign, pair[1](), { grows: true });
    arrive(next, { x, y, delay: 30 });
  };
}

/** The list at the side becomes narrow or wide again, and the sheet beside it goes along. @param room the page  @param side the list */
export function rails(room, side) {
  const body = document.body;
  const inside = '#side > *, #side .me > *, #side :is(#seek, #nav button, #pins button) > *, #nav > :not(.marker), #pins > *, #live > *, #strip > *';
  const list = flows(body, { typed: false, many: 80, rows: () => [...document.querySelectorAll(inside)].filter((el) => el.offsetWidth > 1 || el.tagName === 'svg') });
  let turns = 0;
  /** Does `change`, which may give the list another width, and shows it as one movement. */
  return function slide(change) {
    if (calm() || !room.getClientRects().length || innerWidth <= 390) return change();
    const wide = body.classList.contains('rail'), on = stretched(body, '::before'), was = room.getBoundingClientRect();
    list.begin();
    const out = change();
    if (wide === body.classList.contains('rail')) return list.forget(), out;
    const now = room.getBoundingClientRect(), corners = cornersOf(room), mine = ++turns;
    list.go({ by: SCENE });
    if (!now.width || (Math.abs(was.left - now.left) < 1 && !on)) return out;
    body.classList.add('sliding'); // from now on the ground of the sheet is drawn by the body, so that it can be stretched while the words stand still
    const to = { x: now.left, y: now.top, w: now.width, h: now.height }, off = Object.fromEntries(Object.entries({ x: was.left - now.left, y: was.top - now.top, w: was.width - now.width, h: was.height - now.height }).map(([k, d]) => [k, d + (on?.[k] || 0)]));
    const a = stretch(body, to, off, on, { pseudo: '::before', by: SCENE });
    within(room, to, body, to, { pseudo: '::before', radius: corners?.[0] || 0 });
    // The list is as wide as it will be, and is seen as far as the sheet has made room.
    if (off.x < 0) side.animate([{ clipPath: `inset(0 ${-off.x}px 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], { duration: SCENE.time, easing: SCENE.curve });
    const end = () => mine === turns && body.classList.remove('sliding');
    if (!a) return end(), out;
    a.finished.then(end, end);
    setTimeout(end, SCENE.time + 200); // a hidden window stops its clock for pictures
    return out;
  };
}
