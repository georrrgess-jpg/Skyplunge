// How one page takes the place of another in Bob's window: the old one leaves while the new one comes from where it lies,
// the sign of a card that was pressed goes to the head of its page, and the sheet grows or shrinks with the list beside it.
// All of it is only drawn: the new page is there and takes clicks and keys from the first moment.
import { SCENE, arrive, cornersOf, fadeTo, flows, held, keepStill, lead, part, shared, stateOf, stretch, stretched, within } from '../motion.js';
import { calm } from '../ease.js';

const MOST = 6000; // a page with more in it than this is not worth a copy that lives for a tenth of a second

/** The signs of a page and of the card that leads to it: which of the two stands on the page one leaves, and which on the next. */
const headSign = (page) => page?.querySelector('.page-head > .emblem');
const cardSign = (page, name) => page?.querySelector(`.k-tool[data-area="${CSS.escape(name)}"] .mark`);
const signs = (from, to, old, next) => (cardSign(old, to) && headSign(next) ? [cardSign(old, to), () => headSign(next)] : headSign(old) && cardSign(next, from) ? [headSign(old), () => cardSign(next, from)] : null);

/**
 * Call it before anything of the old page is touched. @returns go({ x, y }), to be called when the new one is in its place: it only
 * reads the page, and returns what sets both going, so that the list at the side can be read in the same moment
 * @param old what is shown now, or null  @param next what will be  @param from,to their names
 * @param o.pair [what goes along, () => what it becomes], if it is not the sign of a page
 * @param o.secret the words of the old one must be gone at once: only its ground and its head fade
 */
export function turn({ old, next, from, to, secret = false, pair = from === to ? null : signs(from, to, old, next) }) {
  if (!old?.isConnected || !old.getClientRects().length || old.getElementsByTagName('*').length > MOST) return ({ x = 0, y = 0 } = {}) => arrive(next, { x, y, later: true });
  const sign = pair && held(pair[0], { over: old });
  if (sign) pair[0].style.visibility = 'hidden'; // in the copy of the page it would be seen twice
  const was = held(old);
  if (sign) pair[0].style.visibility = '';
  if (secret) was?.copy?.node.classList.add('veiled');
  return ({ x = 0, y = 0 } = {}) => {
    const to = sign && pair[1](), all = [part(was, { x: x * -0.7, y: y * -0.7, time: 110, later: true }), to && shared(sign, to, { grows: true, later: true }), arrive(next, { x, y, delay: 30, later: true })];
    return () => { for (const write of all) write?.(); };
  };
}

const SHADE = 80, EDGE = 18; // so far beside the open list its shadow is seen; so far before the edge of the narrow one its signs end, and the names begin
/**
 * The list at the side becomes narrow or wide again, and the sheet beside it goes along; or it opens over the page and shuts.
 * Its rows are moved as a whole, each by its sign; the names are uncovered and covered again by the edge that passes over them.
 * Whoever turns round on the way goes back from where the edge is, as fast as it was. @param room the page  @param side the list
 */
export function rails(room, side) {
  const body = document.body, SIGN = ':scope > :is(svg, canvas, .lamp)';
  const signOf = (el) => (el.classList.contains('ground') ? el : el.querySelector(SIGN) || el), signs = () => [...side.querySelectorAll('button > svg, .me canvas, .lamp')];
  const inside = '#names, #me, #seek, #seek > svg, #nav > button:not(.mine), #pins > button, #live, #live > .lamp, #side .marker, #strip > *';
  const own = (el) => el.id === 'names' || el.classList.contains('more'); // what only the narrow list has; the others go with their names
  const list = flows(body, { typed: false, frame: (el) => !own(el), spot: signOf, rows: () => [...document.querySelectorAll(inside)].filter((el) => el.offsetWidth > 1) });
  const narrow = () => body.classList.contains('rail'), open = () => narrow() && body.dataset.list === 'open';
  let turns = 0, busy = false, edge = null, old = null;
  /** Where the edge over the names is, and how fast it goes; at rest where the list ends. */
  const edgeNow = () => {
    if (edge?.a.playState !== 'running' && edge?.a.playState !== 'paused') return null;
    const [d, v] = SCENE.left(edge.d, edge.v, (Number(edge.a.currentTime) || 0) / 1000);
    return { at: edge.to + d, v };
  };
  /** Cuts something off at the edge, which goes from `at` to `to`. */
  const cut = (el, left, width, { to, d, v }) => {
    const n = Math.ceil(SCENE.time / 16), ends = (t) => `inset(-40px ${(left + width - to - SCENE.left(d, v, t)[0]).toFixed(1)}px -40px 0)`;
    return el.animate(Array.from({ length: n + 1 }, (_, i) => ({ clipPath: ends((i / n) * (SCENE.time / 1000)) })), { duration: SCENE.time });
  };
  /** What the list looked like with its names, without the signs that are there still: it lies under the list and is covered by the edge. */
  function names(copy, shown) {
    const layer = document.createElement('div'), { node, rect } = copy;
    layer.className = 'parting names';
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    node.classList.toggle('drawer', shown.drawer);
    for (const el of node.querySelectorAll('.ground')) el.classList.remove('ground'); // that is stretched in the list itself
    node.querySelectorAll('button > svg, .me canvas, .lamp').forEach((sign, i) => shown.signs[i]?.checkVisibility() && (sign.style.visibility = 'hidden'));
    Object.assign(node.style, { left: `${rect.x}px`, top: `${rect.y}px` });
    layer.append(node);
    return layer;
  }
  /** Does `change`, which may give the list another width, and shows it as one movement. @param also reads what else belongs to it, and returns what sets that going */
  return function slide(change, also) {
    const plain = () => { const out = change(); also?.()?.(); return out; };
    if (busy || calm() || !room.getClientRects().length) return plain();
    const was = { narrow: narrow(), open: open(), room: room.getBoundingClientRect(), side: side.getBoundingClientRect(), signs: signs() }, on = stretched(body, '::before'), at = edgeNow();
    const upper = ['me', 'seek', 'nav'].map((id) => document.getElementById(id)), tops = () => upper.map((el) => el.getBoundingClientRect().top), high = tops(), badge = was.narrow && !was.open && side.checkVisibility() ? [...side.querySelectorAll('.due:not(.parting *)')].map(held) : [];
    const wide = !was.narrow || was.open, copy = wide && side.checkVisibility() ? held(side)?.copy : null;
    const low = [...side.querySelectorAll('#nav > .mine, #pins > button:not(.more)')], unseen = low.filter((el) => !el.checkVisibility({ visibilityProperty: true }));
    busy = true;
    let out;
    try { list.begin(); out = change(); } finally { busy = false; }
    const sheet = narrow() !== was.narrow, full = !narrow() || open();
    if (!sheet && open() === was.open) return list.go(), also?.()?.(), out;
    // Everything is read first, and then written: see motion.js.
    const now = room.getBoundingClientRect(), beside = side.getBoundingClientRect(), corners = sheet && cornersOf(room);
    const from = at?.at ?? was.side.right + (was.open ? SHADE : was.narrow ? -EDGE : 0), to = beside.right + (open() ? SHADE : 0), way = { to, d: from - to, v: at?.v || 0 }, moved = tops().map((y, i) => y - high[i]);
    const back = full && !!old?.isConnected, coming = back ? Number(getComputedStyle(old.firstChild).opacity) : 1; // the names were on their way out
    const gone = copy && !full && names(copy, { drawer: was.open, signs: was.signs }), rows = list.go({ by: SCENE, later: true }), badges = full ? badge.map((b) => part(b, { later: true })) : [], more = also?.();
    const mine = ++turns;
    rows();
    for (const write of badges) write();
    old?.remove();
    edge = null;
    for (const n of side.querySelectorAll(':is(.due, .marker):not(.parting *)')) fadeTo(n, null, { from: back ? coming : 0 }); // at the sign and behind the name they are other ones; behind the name they may still be on their way out
    if (gone) {
      body.append((old = gone));
      const node = gone.firstChild, a = cut(node, was.side.left, was.side.width, way), end = () => gone.remove();
      fadeTo(node, 0, { time: 200 });
      upper.forEach((el, i) => lead(node.querySelector(`#${el.id}`), { y: moved[i] }, { by: SCENE })); // the names stay beside their signs, also for who turns round
      edge = { a, ...way };
      a.finished.then(end, end);
      setTimeout(end, SCENE.time + 200); // a hidden window stops its clock for pictures
    } else if (full && beside.width) {
      edge = { a: cut(side, beside.left, beside.width, way), ...way };
      for (const el of unseen) fadeTo(el, null, { from: back ? coming : 0 }); // who turns round sees them yet
      if (back) for (const el of side.querySelectorAll('button > :not(svg, canvas, .lamp, .nth, .due, .parting *)')) if (!unseen.includes(el.parentElement)) fadeTo(el, null, { from: coming });
      // Their signs come from the narrow list; the words have not been anywhere.
      if (back) for (const row of side.querySelectorAll('#pins > button, #live')) { const on = stateOf(row); if (on) for (const el of row.querySelectorAll(':scope > :not(svg, canvas, .lamp, .nth, .due, .parting)')) keepStill(el, on, { by: SCENE }); }
    }
    if (sheet && now.width && (Math.abs(was.room.left - now.left) >= 1 || on)) {
      body.classList.add('sliding'); // from now on the ground of the sheet is drawn by the body, so that it can be stretched while the words stand still
      const rect = { x: now.left, y: now.top, w: now.width, h: now.height }, off = Object.fromEntries(Object.entries({ x: was.room.left - now.left, y: was.room.top - now.top, w: was.room.width - now.width, h: was.room.height - now.height }).map(([k, d]) => [k, d + (on?.[k] || 0)]));
      const a = stretch(body, rect, off, on, { pseudo: '::before', by: SCENE, rest: corners }), end = () => mine === turns && body.classList.remove('sliding');
      within(room, rect, body, rect, { pseudo: '::before', radius: corners?.[0] || 0 });
      if (!a) end();
      else a.finished.then(end, end), setTimeout(end, SCENE.time + 200);
    }
    more?.();
    return out;
  };
}
