// The one motion system: every time, curve and helper that moves something in Bob's windows comes from here. The numbers are
// also the tokens of theme.css (--d-…, --glide, --spring), and test/ui-motion.test.js holds the two together.
//
// Which one to use:
//   flow(box, change)            a list changes: rows slide, new ones open a gap, gone ones fade, what stands below goes along
//   flows(root, { rows })        the same for a place that is drawn again and again: go() after each drawing, nothing to wrap
//   morph(el, change)            a box takes another size: its ground grows or shrinks, its words cross-fade and are never squeezed
//   shared(from, to)             one thing goes from one place to another (a ticked task to Done, a card into the head of its page)
//   swapText(el, words)          words change softly; where only figures differ, only those roll
//   place(box, nodes)            rows in this order, without touching those that are there already
//   renew(box, nodes)            the parts of a row: those that are the same stay, the others fade in
//   scene(container, parts)      something opens: the container first, then the main thing, then the rest, all begun within 160 ms
//   arrive / leave / recall      one thing comes or goes     marker(box)   the mark of what is chosen glides     pop(el)   a tick
//   play(el, frames)             anything else that runs once
//   part(held(old))              what is gone already leaves by itself
//
// arrive, part, shared and go() take { later: true }: then they only read the page, and return what sets it going. Whoever moves
// several things at once asks each of them first and sets them going after: read in between, the page is laid out for each of them.
//
// What all of them keep to:
// - `change` has done its work when the call returns. Focus, clicks and keys count from the first frame; nothing waits.
// - Only transform, opacity and clip-path move, on springs that have 90 % of the way behind them within 0.2 s.
// - Called again on the way, a movement goes on from its place and with its speed. Call as often as you like.
// - What leaves is an inert copy in a layer of its own (class "parting"), so the row itself may be removed at once. Give a
//   box [data-leaving] to say over what that layer lies; else it is what holds the nearest box that cuts off, or the page.
// - A box whose ground should change its size with its rows wears the class "ground" (theme.css): its background is drawn by
//   ::before, which can be stretched while the words stand still. Set --ground and --ground-shade for another look.
// - More than 12 new and gone rows, or somebody typing: the rows cross-fade in place instead of travelling.
// - Less motion: nothing travels, things cross-fade in 100 ms. That is decided here; callers do nothing for it.
// - While things travel, the browser cannot tell well what holds a scrolled page in its place: whatever is put in above them
//   within that third of a second also has to go through flow() or flows(), or the page may shift under the reader.
import { calm } from './ease.js';

// --- springs ---------------------------------------------------------------------------------------
/** A spring as a curve. @param w how fast it is  @param damping below 1 it goes past a little  @param time when it has settled, ms */
export function spring({ w = 22, damping = 0.92, time = 340 } = {}) {
  const pull = damping * w, turn = w * Math.sqrt(1 - damping * damping);
  /** What is left of the way `d`, begun with the speed `v` a second, after `t` seconds, and the speed there: [d, v] */
  const left = (d, v, t) => {
    const fall = Math.exp(-pull * t), c = Math.cos(turn * t), s = Math.sin(turn * t), k = (v + pull * d) / turn;
    return [fall * (d * c + k * s), fall * ((k * turn - pull * d) * c - (d * turn + pull * k) * s)];
  };
  const at = (ms) => (ms >= time ? 1 : 1 - left(1, 0, ms / 1000)[0]);
  const curve = `linear(${Array.from({ length: 25 }, (_, i) => +at((i * time) / 24).toFixed(4)).join(', ')})`;
  return { w, damping, time, left, at, curve };
}
/** Rows, marks, folds, cards / what opens or takes the whole place / only for ticks and coins: it goes past a little */
export const MOVE = spring(), SCENE = spring({ w: 18, damping: 0.9, time: 420 }), POP = spring({ w: 24, damping: 0.65, time: 420 });
export const TIME = { press: 90, quick: 140, move: MOVE.time, scene: SCENE.time, less: 100 };
export const CURVE = { out: MOVE.curve, in: 'cubic-bezier(0.55, 0, 0.9, 0.45)', spring: POP.curve };

const STEP = 1 / 240;
/** For what is drawn by a loop of its own (the cards under the bar): it takes on a new goal with the speed it has.
 *  @param stiff how hard it pulls  @param damp below 1 it goes past a little */
export class Spring {
  constructor(at = 0, { stiff = 260, damp = 0.86, near = 0.3 } = {}) {
    Object.assign(this, { at, to: at, v: 0, stiff, damp, near });
  }
  /** @returns whether it is still on its way */
  step(dt) {
    if (this.at === this.to && !this.v) return false;
    const c = 2 * this.damp * Math.sqrt(this.stiff);
    for (let left = Math.min(dt, 0.2); left > 1e-6; left -= STEP) { // a slow computer shows fewer pictures of it, and not a slower one
      const h = Math.min(left, STEP);
      this.v += (this.stiff * (this.to - this.at) - c * this.v) * h;
      this.at += this.v * h;
    }
    if (Math.abs(this.to - this.at) < this.near && Math.abs(this.v) < this.near * 12) return this.jump(this.to), false;
    return true;
  }
  jump(to) {
    this.at = this.to = to;
    this.v = 0;
  }
}

// --- one thing on its way ----------------------------------------------------------------------------
// Whatever moves is written down here: where it was, where it goes and on which spring. So its place and its speed are
// known at any moment without asking the page, and the next movement goes on from there.
const ways = new WeakMap(), fades = new WeakMap(), others = new WeakMap(); // element -> { a, … }
const stopped = new WeakMap(); // element -> where flows().hold() took it off its way, until it goes on
const AT_REST = { x: 0, y: 0, s: 0 };
const can = (el) => typeof el?.animate === 'function';
const over = (r) => !r || r.a.playState === 'finished' || r.a.playState === 'idle';
const spent = (r) => Math.max(0, (Number(r.a.currentTime) || 0) - r.delay);
const px = (n) => `${+n.toFixed(2)}px`;
const small = (n, by = 0.5) => Math.abs(n) < by;
const steps = (time, draw) => {
  const n = Math.ceil(time / 16);
  return Array.from({ length: n + 1 }, (_, i) => draw(((i / n) * time) / 1000, i === n));
};
const speedOf = (on) => (on ? { x: on.vx, y: on.vy, s: on.vs } : AT_REST);

let onward = false; // what begins now belongs to something that is moving already
/** Everything that is begun in `fn` begins at the same moment, and at once: with the next picture it would stand still for one. */
export function together(goesOn, fn) {
  const was = onward;
  onward ||= goesOn;
  try { return fn(); } finally { onward = was; }
}
function run(el, frames, options, goesOn) {
  const a = el.animate(frames, options), now = document.timeline?.currentTime;
  if ((goesOn || onward) && now != null) a.startTime = now;
  return a;
}
/** For when it has ended or was overtaken. A window that is hidden stops its clock for pictures, so there is a second one. */
const ended = (a, ms) => new Promise((done) => {
  const late = setTimeout(done, ms + 150), end = () => (clearTimeout(late), done());
  a.finished.then(end, end);
});

/** Where something is on its way: how far from its place { x, y, s: scale - 1 }, how fast { vx, vy, vs }, how far it has faded { o }. null at rest */
export function stateOf(el) {
  const w = ways.get(el), f = fades.get(el), p = others.get(el), on = { ...stopped.get(el) };
  if (!over(w)) for (const k of ['x', 'y', 's']) {
    const [d, v] = w.by.left(w.from[k] - w.to[k], w.v[k], spent(w) / 1000);
    on[k] = d + w.to[k];
    on[`v${k}`] = v;
  }
  if (!over(f)) on.o = f.from + (f.to - f.from) * (f.a.effect.getComputedTiming().progress ?? (spent(f) > 0 ? 1 : 0));
  if (!over(p)) {
    const s = getComputedStyle(el), m = s.transform === 'none' ? null : new DOMMatrix(s.transform);
    Object.assign(on, { x: m?.e || 0, y: m?.f || 0, s: (m?.a ?? 1) - 1 });
    on.o ??= Number(s.opacity);
  }
  return Object.keys(on).length ? { ...AT_REST, vx: 0, vy: 0, vs: 0, ...on } : null;
}
function halt(el) {
  for (const all of [ways, fades, others]) all.get(el)?.a.cancel(), all.delete(el);
}
/** What its transform is while it stands still. Take it off its way first. */
const baseOf = (el) => { const t = getComputedStyle(el).transform; return t === 'none' ? '' : t; };
/** Goes from { x, y, s } away from its place to `to`, which is its place unless said otherwise. @param base what its transform is at rest */
function travel(el, from, { v = AT_REST, to = AT_REST, by = MOVE, delay = 0, base = '' } = {}) {
  ways.get(el)?.a.cancel();
  ways.delete(el);
  const near = (k) => (k === 's' ? 0.002 : 0.3), speeds = !small(v.x, 8) || !small(v.y, 8) || !small(v.s, 0.02);
  if (!speeds && ['x', 'y', 's'].every((k) => small(from[k] - to[k], near(k)) && small(to[k], near(k)))) return null;
  const put = (at) => `translate(${px(at.x)}, ${px(at.y)})${at.s ? ` scale(${+(1 + at.s).toFixed(4)})` : ''}${base && ` ${base}`}`;
  const home = to === AT_REST && !base ? 'none' : put(to);
  const at = (t) => Object.fromEntries(['x', 'y', 's'].map((k) => [k, to[k] + by.left(from[k] - to[k], v[k], t)[0]]));
  const frames = speeds ? steps(by.time, (t, last) => ({ transform: last ? home : put(at(t)) })) : [{ transform: put(from) }, { transform: home }];
  const a = run(el, frames, { duration: by.time, delay, easing: speeds ? 'linear' : by.curve, fill: to === AT_REST ? 'backwards' : 'both' }, speeds);
  ways.set(el, { a, by, from: { ...from }, to, v: { ...v }, delay });
  return a;
}
/** Fades from `from` to `to`, or to what it has at rest when `to` is null. */
function fade(el, from, to = null, { time = TIME.quick, delay = 0 } = {}) {
  fades.get(el)?.a.cancel();
  fades.delete(el);
  if (calm()) [time, delay] = [Math.min(time, TIME.less), 0];
  if (to === null && from >= 0.99) return null;
  const a = run(el, [{ opacity: from, offset: 0 }, ...(to === null ? [] : [{ opacity: to, offset: 1 }])], { duration: time, delay, easing: 'ease-out', fill: to === null ? 'backwards' : 'both' });
  fades.set(el, { a, from, to: to ?? 1, delay });
  return a;
}

/** Fades to an opacity, or to the one it has at rest when `to` is null, and does nothing else. @param o.from where it begins, when that is not where it is */
export const fadeTo = (el, to = null, { from = stateOf(el)?.o ?? 1, time } = {}) => void (can(el) && fade(el, from, to, { time }));

/** Takes something along to { x, y } from its place, and leaves it there: a copy that goes with what it stood for. */
export const lead = (el, { x = 0, y = 0 }, { by = MOVE } = {}) => void (can(el) && !calm() && (x || y) && travel(el, AT_REST, { to: { x, y, s: 0 }, by }));

/** Keeps something where it is seen while what it lies in goes on its way: a word that stays while the row under it glides into place. @param on stateOf() of that, just set going */
export const keepStill = (el, on, { by = MOVE } = {}) => void (can(el) && !calm() && on && travel(el, { x: -on.x, y: -on.y, s: 0 }, { v: { x: -on.vx, y: -on.vy, s: 0 }, by }));

/** Plays frames once. @returns a promise for when it has ended or was overtaken. Less motion: only what the frames say of opacity */
export function play(el, frames, { time = TIME.move, curve = CURVE.out, delay = 0 } = {}) {
  if (!can(el)) return Promise.resolve();
  halt(el);
  if (calm()) {
    const [first, last] = Array.isArray(frames) ? [frames[0], frames.at(-1)] : [];
    if (first?.opacity === undefined || Number(first.opacity) === Number(last.opacity)) return Promise.resolve();
    frames = [{ opacity: first.opacity }, { opacity: last.opacity ?? 1 }];
    [time, curve, delay] = [Math.min(time, TIME.less), 'linear', 0];
  }
  const a = el.animate(frames, { duration: time, easing: curve, delay, fill: 'backwards' }), mine = { a, delay };
  others.set(el, mine);
  return ended(a, time + delay).then(() => void (others.get(el) === mine && others.delete(el)));
}

/** It comes in, from a little below, or from { x, y } pixels away; when it was on its way out, from where it is. */
export function arrive(el, { x = 0, y = 8, scale = 1, time = TIME.move, delay = 0, later = false } = {}) {
  if (!can(el)) return later ? () => Promise.resolve() : Promise.resolve();
  const on = stateOf(el), less = calm(), by = time > TIME.move ? SCENE : MOVE;
  halt(el);
  if (on || less) delay = 0;
  const base = less ? '' : baseOf(el), write = () => {
    if (!less) travel(el, on || { x, y, s: scale - 1 }, { v: speedOf(on), by, delay, base });
    const a = fade(el, on?.o ?? 0, null, { time: 160, delay });
    return a ? ended(a, 160 + delay) : Promise.resolve();
  };
  return later ? write : write();
}
/** It goes, faster than it came; then `gone` takes it away, unless it has been called back meanwhile. */
export async function leave(el, gone, { x = 0, y = 6, scale = 1, time = TIME.quick } = {}) {
  const mark = (el.leaving = Symbol('leaving'));
  if (can(el)) {
    const on = stateOf(el), o = on?.o ?? Number(getComputedStyle(el).opacity || 1), less = calm();
    halt(el);
    if (!less) travel(el, on || AT_REST, { v: speedOf(on), to: { x, y, s: scale - 1 }, base: baseOf(el) });
    time = less ? Math.min(time, TIME.less) : time;
    await ended(fade(el, o, 0, { time }), time);
  }
  if (el.leaving !== mark) return false;
  el.leaving = null;
  halt(el); // or it would stay unseen when it is wanted again
  gone?.();
  return true;
}
/** Calls back what is on its way out. Follow it with arrive(), which goes on from where it is. */
export const recall = (el) => (el.leaving = null);

/** For what has to be gone at once, because one can press what lies under it: a copy that nobody can press fades. @param hide takes it away */
export function vanish(el, hide, { y = 4 } = {}) {
  const seen = can(el) && visible(el) ? copyOf(el) : null;
  hide();
  away(seen, { y });
}

/** One content takes the place of another, as one piece. @param change puts the new one in  @param from where it comes from: { x, y } */
export function swap(el, change, from = { y: 4 }) {
  const old = can(el) && el.childNodes?.length && visible(el) ? copyOf(el, { bare: true }) : null;
  change();
  if (old) away(old, { time: 110 });
  return arrive(el, from);
}
/** A tick or a coin comes up, a little too large for a moment. */
export function pop(el, { delay = 0, from = 0.6 } = {}) {
  if (!can(el)) return;
  halt(el);
  if (calm()) delay = 0;
  else travel(el, { x: 0, y: 0, s: from - 1 }, { by: POP, delay });
  fade(el, 0, null, { time: 130, delay });
}
/** Something opens. @param container comes in by itself, or null when it is there already
 *  @param parts in the order of their weight, some may be missing  @param o.y how far below its place each part begins */
export function scene(container, parts = [], { y = 8 } = {}) {
  const all = [container && arrive(container, { y: 10, scale: 0.985, time: TIME.scene, later: true }), ...parts.filter(Boolean).map((el, i) => arrive(el, { y, delay: 40 + Math.min(120, i * 25), later: true }))];
  for (const go of all) go?.();
}

// --- what leaves: a copy that nobody can touch ----------------------------------------------------------
const layers = new WeakMap(); // the box it lies over -> the layer
const cuts = (el) => { const s = getComputedStyle(el); return s.overflowX !== 'visible' || s.overflowY !== 'visible'; };
/** Where it is seen, in its own px: those of a widget that is shown larger are larger, and so are all that it is moved by. */
export const rectOf = (el) => rectIn(el.getBoundingClientRect(), el.currentCSSZoom || 1);
const rectIn = (r, z) => ({ x: r.left / z, y: r.top / z, w: r.width / z, h: r.height / z, z });
const inView = ({ x, y, w, h, z = 1 }, by = 0) => y * z < innerHeight + by && (y + h) * z > -by && x * z < innerWidth + by && (x + w) * z > -by;
const visible = (el) => el.isConnected && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : !!el.offsetParent);
const hostOf = (el) => el.closest('[data-leaving]') || holderOf(el);
function holderOf(el) {
  for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) if (cuts(e)) return e.parentElement;
  return document.body;
}
/** How wide the cells of a table's row are, and how what is in them stands; null for all else, such as a row that a narrow window lays out by itself. */
const colsOf = (el) => (el.localName === 'tr' && el.isConnected && getComputedStyle(el).display === 'table-row' ? [...el.children].map((c) => [rectOf(c).w, getComputedStyle(c).verticalAlign]) : null);
/** What it looks like just now, to be shown while it goes. @param o.rect where it is seen  @param o.bare its words without its ground
 *  @param o.up its parent, when it has been taken out already  @param o.lost what it lay in until then, when that is out of the page as well: its look may go by it
 *  @param o.over what it is shown over, when that is more than its own place: what it lies in will be gone
 *  @param o.display what it was shown as  @param o.cols as colsOf() gave them while it stood there  @param o.at where what it lies in was seen */
function copyOf(el, { rect = rectOf(el), bare = false, up = el.parentElement, lost = [], over = up, display = '', cols = colsOf(el), at = rectOf, opacity = stateOf(el)?.o ?? Number(getComputedStyle(el).opacity || 1) } = {}) {
  if (!can(el) || !up?.isConnected || rect.w < 1 || rect.h < 1 || !inView(rect)) return null;
  const host = hostOf(over), chain = [];
  for (let e = up; e && e !== host; e = e.parentElement) chain.push(e);
  let [x0, y0, x1, y1] = [-1e4, -1e4, 1e4, 1e4];
  for (let e = up; e && e !== document.body; e = e.parentElement) if (cuts(e)) {
    const r = at(e), s = getComputedStyle(e); // what had been scrolled out of sight does not come up now
    if (s.overflowX !== 'visible') [x0, x1] = [Math.max(x0, r.x), Math.min(x1, r.x + r.w)];
    if (s.overflowY !== 'visible') [y0, y1] = [Math.max(y0, r.y), Math.min(y1, r.y + r.h)];
  }
  if (rect.x >= x1 || rect.x + rect.w <= x0 || rect.y >= y1 || rect.y + rect.h <= y0) return null;
  const node = el.cloneNode(true), old = [el, ...el.querySelectorAll('*')], all = [node, ...node.querySelectorAll('*')];
  const there = el.isConnected; // its double stands before it in the page, so an id does no harm, and it keeps the look that goes by it
  all.forEach((n, i) => {
    if (!there) n.removeAttribute('id');
    n.removeAttribute('name'); // two sets of one name would share their choice
    n.removeAttribute('autofocus');
    if (n.tagName === 'SELECT') n.selectedIndex = old[i].selectedIndex; // a copy would show the first choice
    if (n.tagName === 'CANVAS' && old[i].width) try { n.getContext('2d')?.drawImage(old[i], 0, 0); } catch {} // what the graphics card drew may be gone
    if (/^(?:IFRAME|VIDEO|AUDIO|WEBVIEW|OBJECT|EMBED)$/.test(n.tagName)) n.removeAttribute('src');
  });
  for (let i = 1; i < old.length; i++) { // what was on its way in it is seen where it had got to
    const on = stateOf(old[i]);
    if (on) all[i].style.cssText += `;${others.has(old[i]) ? ['translate', 'scale', 'rotate'].map((k) => `${k}:${getComputedStyle(old[i])[k]};`).join('') : ''}transform:${stopped.has(old[i]) ? `translate(${px(on.x)}, ${px(on.y)}) scale(${(1 + on.s).toFixed(4)}) ${baseOf(old[i])}` : getComputedStyle(old[i]).transform}${on.o === undefined ? '' : `;opacity:${on.o.toFixed(3)}`}`;
  }
  node.hidden = false;
  if (cols) { // the row of a table knows nothing of its columns alone
    display = 'grid';
    node.style.gridTemplateColumns = cols.map(([w]) => px(w)).join(' ');
    cols.forEach(([, v], i) => (node.children[i].style.cssText += `;display:block;box-sizing:border-box;width:auto;min-width:0;align-content:${v === 'middle' ? 'center' : 'start'}`));
  }
  if (display) node.style.setProperty('display', display, 'important'); // it may wear by now what hides it
  if (bare) node.classList.remove('ground');
  const cut = [y0 - rect.y, rect.x + rect.w - x1, rect.y + rect.h - y1, x0 - rect.x].map((n) => px(Math.max(0, n)));
  // A hair wider than it was: rounded down by a hundredth, a row that just fitted would put its last word on another line while it goes.
  node.style.cssText += `;position:absolute;inset:auto;margin:0;box-sizing:border-box;width:${px(rect.w + 0.03)};height:${px(rect.h)};min-width:0;min-height:0;max-width:none;max-height:none;translate:none;transform:none;visibility:visible;pointer-events:none;${bare ? 'background:none;box-shadow:none;border-color:transparent;' : ''}${cut.some((n) => n !== '0px') ? `clip-path:inset(${cut.join(' ')});` : ''}`;
  const lay = new Map([[el, rect], ...[...chain, host].map((e) => [e, at(e)])]); // what it lay on, and where that was at this moment
  chain.unshift(...lost);
  const shells = chain.map((e) => e.cloneNode(false)); // as they are now: what it stands in may look otherwise by the time it is shown
  const rooms = chain.map((e) => { // what it stands in may lay it out by how wide it is itself (@container)
    const c = getComputedStyle(e);
    return c.containerType && c.containerType !== 'normal' && e.isConnected ? [e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), e.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)] : null;
  });
  return { node, el, rect, host, chain, shells, rooms, lay, opacity, scrolled: old.map((e, i) => (e.scrollTop ? [all[i], e.scrollTop] : null)).filter(Boolean) };
}
/** The layer over a box. It is there only while something leaves. */
function layerOf(host) {
  let layer = layers.get(host);
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'parting';
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    layers.set(host, layer);
  }
  if (layer.parentElement !== host || layer.nextSibling) host.append(layer);
  return layer;
}
const empty = (layer) => layer.children.length || layer.remove();
let shown = []; // copies of this very moment: when what they lay on turns out to move, they go along
function goesAlong(g) {
  shown.push(g);
  queueMicrotask(() => (shown = shown.filter((x) => x !== g)));
}
/** Finds out for copies that are about to be shown where their layers begin, all in one reading. */
function floors(copies) {
  const all = copies.filter(Boolean), at = new Map(all.map(({ host }) => [host, layerOf(host)]));
  for (const [host, layer] of at) at.set(host, rectOf(layer));
  for (const c of all) c.base = at.get(c.host);
}
/** Shows a copy and lets it fade. @param y how far it goes meanwhile */
function away(copy, { time = 130, y = 0 } = {}) {
  if (!copy) return null;
  const { node, rect, host, chain, shells, rooms } = copy, layer = layerOf(host), base = copy.base || rectOf(layer);
  copy.base = null; // the next time it may begin somewhere else
  Object.assign(node.style, { left: px(rect.x - base.x), top: px(rect.y - base.y) });
  let top = node; // in empty shells of what it stood in, so that it keeps its look
  for (const [i, e] of chain.entries()) {
    let shell = shells[i];
    if (e.localName === 'details') { // out of the copy of a fold that is closed by now nothing would be seen
      shell = document.createElement('div');
      for (const { name, value } of shells[i].attributes) shell.setAttribute(name, value);
    }
    if (!e.isConnected) shell.removeAttribute('id');
    shell.dataset.shell = ''; // nor what ::before and ::after draw
    shell.hidden = false;
    shell.style.cssText += `;overflow:visible!important;clip-path:none!important;${rooms[i] ? `display:block!important;position:absolute!important;inset:0 auto auto 0!important;box-sizing:content-box!important;width:${px(rooms[i][0])}!important;min-width:0!important;max-width:none!important;height:${px(rooms[i][1])}!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;transform:none!important;opacity:1!important;animation:none!important` : 'display:contents!important'}`;
    shell.append(top);
    top = shell;
  }
  layer.append(top);
  for (const [n, to] of copy.scrolled) n.scrollTop = to;
  const less = calm();
  if (less) time = Math.min(time, TIME.less);
  else if (y) travel(node, AT_REST, { to: { x: 0, y, s: 0 } });
  goesAlong({ node, el: copy.el, rect, lay: copy.lay, y });
  ended(fade(node, copy.opacity, 0, { time }), time).then(() => (top.remove(), empty(layer)));
  return top;
}

// --- words -----------------------------------------------------------------------------------------------
const going = new WeakMap(); // element -> takes away at once what is still left of its last words
const wide = new WeakMap(); // element -> how wide it was when flows() last looked: its new room may be narrower by now, and its old words were not cut then
const roomOf = (el) => { const r = rectOf(el); return { ...r, w: Math.max(r.w, wide.get(el) || 0) }; };
const rolls = new WeakMap(); // element -> place in its text -> the figure that is just coming up there
const skeleton = (s) => s.replace(/\d/g, '0');
/** Words change softly: the old ones go up and out while the new ones come. Where only figures differ, those that do roll over.
 *  @param words a string, or a list of nodes and strings  @param o.still puts them there at once, for what is written while one speaks or types
 *  @returns whether they are others than before */
export function swapText(el, words, { still = false } = {}) {
  const nodes = [].concat(words), plain = nodes.every((n) => typeof n === 'string'), text = nodes.map((n) => (typeof n === 'string' ? n : n.textContent)).join('');
  const before = el.textContent, put = () => (plain ? (el.textContent = text) : el.replaceChildren(...nodes));
  if (plain ? before === text : nodes.length === el.childNodes?.length && nodes.every((n, i) => (typeof n === 'string' ? el.childNodes[i].data === n : n.isEqualNode(el.childNodes[i])))) return false;
  if (still || !can(el) || before === text || !before.trim() || !visible(el)) {
    going.get(el)?.();
    put();
    if (!still && can(el) && before !== text && visible(el)) arrive(el, { y: 0 });
    return before !== text;
  }
  if ((stateOf(el)?.o ?? 1) < 0.2) return put(), true; // nobody has seen the ones before, so those that are going go on
  const rolling = new Map([...(rolls.get(el) || [])].map(([i, s]) => [i, stateOf(s)]));
  going.get(el)?.(); // only one set of old ones is ever seen going
  const figures = /\d/.test(text) && skeleton(before) === skeleton(text) && !calm(), old = figures ? null : copyOf(el, { bare: true, rect: roomOf(el), at: roomOf });
  put();
  wide.delete(el);
  if (figures) return roll(el, before, rolling), true;
  const top = away(old, { time: 110, y: -4 });
  going.set(el, () => top?.remove());
  fade(el, 0, null, { time: 160, delay: 30 }); // the old ones have a small start, so that two lines are not read at once
  return true;
}
/** Each figure that is another one comes up from below while the one before it goes. The true one is in the page all the time. */
function roll(el, before, rolling) {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), found = [], room = rectOf(el), all = [];
  for (let at = 0; walk.nextNode();) {
    const n = walk.currentNode;
    for (let i = 0; i < n.data.length; i++, at++) if (n.data[i] !== before[at]) found.push([n, i, before[at], at]);
  }
  const host = hostOf(el), layer = layerOf(host), base = rectOf(layer), lay = new Map();
  for (let e = el; e && e !== host; e = e.parentElement) lay.set(e, rectOf(e));
  lay.set(host, rectOf(host));
  rolls.set(el, new Map());
  for (const [node, i, was, place] of found.slice(0, 6)) {
    const range = document.createRange();
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const r = rectIn(range.getBoundingClientRect(), room.z), look = getComputedStyle(node.parentElement), { h } = r;
    if (!r.w || r.x + r.w > room.x + room.w + 1) continue;
    const box = document.createElement('span'), [a, b] = [was, node.data[i]].map((d) => Object.assign(document.createElement('span'), { textContent: d }));
    box.style.cssText = `position:absolute;left:${px(r.x - base.x)};top:${px(r.y - base.y)};width:${px(r.w)};height:${px(h)};overflow:hidden;font:${look.font};letter-spacing:${look.letterSpacing};line-height:${px(h)};color:${look.color};font-variant-numeric:${look.fontVariantNumeric}`;
    for (const s of [a, b]) s.style.cssText = 'position:absolute;inset:0';
    box.append(a, b);
    layer.append(box);
    const on = rolling.get(place); // it had not quite come up yet
    travel(a, on || AT_REST, { v: speedOf(on), to: { x: 0, y: -h * 0.6, s: 0 } });
    fade(a, on?.o ?? 1, 0, { time: 130 });
    rolls.get(el).set(place, b);
    travel(b, { x: 0, y: h * 0.6, s: 0 });
    fade(b, 0, null, { time: 160 });
    goesAlong({ node: box, el, rect: r, lay, y: 0 });
    all.push({ box, show: cover(range) });
  }
  const end = () => {
    for (const { box, show } of all.splice(0)) box.remove(), show();
    if (going.get(el) === end) going.delete(el), rolls.delete(el);
    empty(layer);
  };
  going.set(el, end);
  setTimeout(() => going.get(el) === end && end(), MOVE.time);
}
/** The figure in the page is not drawn while its double rolls: a highlight takes its colour away (theme.css), without an element for it. */
function cover(range) {
  if (!globalThis.CSS?.highlights) return () => {};
  if (!CSS.highlights.has('rolls')) CSS.highlights.set('rolls', new Highlight());
  CSS.highlights.get('rolls').add(range);
  return () => CSS.highlights.get('rolls').delete(range);
}
/** Puts these nodes into the box, in this order, and does not touch what is in its place already: what is taken out loses the keyboard. */
export function place(box, nodes) {
  if (!can(box)) return box.children.length === nodes.length && nodes.every((n, i) => n === box.children[i]) ? undefined : box.replaceChildren(...nodes);
  for (const o of [...box.childNodes]) if (!nodes.includes(o) && !o.classList?.contains('parting')) o.remove(); // what is still fading there goes by itself
  nodes.forEach((n, i) => box.childNodes[i] === n || box.insertBefore(n, box.childNodes[i] || null));
}
/** The same for the parts of one row, that may have been made anew. A part that is the same as before stays as it is, and keeps the keyboard; one that is another fades in. */
export function renew(box, nodes) {
  if (!can(box) || !box.childNodes.length) return box.replaceChildren(...nodes);
  const old = [...box.childNodes], free = new Set(old), next = nodes.map((n) => { const same = [...free].find((o) => o.isEqualNode(n)); free.delete(same); return same || n; });
  if (next.length === old.length && next.every((n, i) => n === old[i])) return;
  const seen = visible(box), goes = seen ? old.filter((o) => o.nodeType === 1 && !next.includes(o) && visible(o)).map((o) => copyOf(o)) : [];
  place(box, next);
  for (const g of goes) away(g, { time: 110 });
  if (seen) for (const n of next) if (n.nodeType === 1 && !old.includes(n)) fade(n, 0, null, { time: 160 });
}

// --- boxes that change their size ---------------------------------------------------------------------------
const boxes = new WeakMap(), clips = new WeakMap(), gaps = new WeakMap(); // element -> { '': …, '::before': … }: the ground that is stretched / element -> how it is cut
const SIDES = ['x', 'y', 'w', 'h'];
/** How far the ground of a box is from where it belongs, { x, y, w, h }, and how fast, { vx, … }. null at rest */
export function stretched(el, pseudo = '') {
  const r = boxes.get(el)?.[pseudo], on = {};
  if (over(r)) return null;
  for (const k of SIDES) [on[k], on[`v${k}`]] = r.by.left(r.from[k], r.v[k], spent(r) / 1000);
  on.corners = r.corners(r.by.at(spent(r)));
  return on;
}
/** The way its ground takes from now on, for what has to keep to its edges: { time, at(ms): how much of it is done, off(ms): { x, y, w, h } from its place }. null at rest */
export function boxOn(el, pseudo = '') {
  const r = boxes.get(el)?.[pseudo];
  return over(r) ? null : { time: r.by.time, at: r.by.at, off: (ms) => Object.fromEntries(SIDES.map((k) => [k, r.by.left(r.from[k], r.v[k], ms / 1000)[0]])) };
}
/** Takes it off its way. */
export function unstretch(el, pseudo = '') {
  for (const a of boxes.get(el)?.[pseudo]?.all || []) a.cancel();
  if (boxes.has(el)) delete boxes.get(el)[pseudo];
}
/** Its corners in px, from the upper left one on; null when they go by its size, and so by themselves. */
export function cornersOf(el, pseudo = '') {
  const look = getComputedStyle(el, pseudo || null), all = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((k) => look[`border${k}Radius`] || '0');
  return all.some((r) => r.includes('%')) ? null : all.map((r) => parseFloat(r) || 0);
}
/** Draws a box from another place and size into its own by transform, with corners that stay round. Its transform-origin has to be 0 0.
 *  @param size { w, h } it has now  @param off { x, y, w, h } how far it is seen from that  @param speeds as stretched() gives them  @param o.base what its transform is at rest
 *  @param o.steady things in it that keep their own size meanwhile, such as light that falls on it; each from its transform-origin.
 *  @param o.corners as cornersOf() gave them before, when it had others  @param o.rest as it gives them now, when that has been read already
 *  With the class "rim" its bright edge stays as thin as it is */
export function stretch(el, size, off, speeds, { pseudo = '', by = MOVE, base = '', steady = [], corners = speeds?.corners, rest } = {}) {
  unstretch(el, pseudo);
  const v = Object.fromEntries(SIDES.map((k) => [k, speeds?.[`v${k}`] || 0])), goesOn = SIDES.some((k) => !small(v[k], 8));
  if (calm() || !can(el) || !size.w || !size.h || (!goesOn && SIDES.every((k) => small(off[k])))) return null;
  if (rest === undefined) rest = cornersOf(el, pseudo);
  const first = (rest && corners) || rest, round = (part) => rest?.map((r, i) => first[i] + (r - first[i]) * Math.min(1, part));
  const drawn = (part, sx, sy) => (rest?.some((r, i) => r || first[i]) ? { borderRadius: [sx, sy].map((by) => round(part).map((r) => `${(r / by).toFixed(1)}px`).join(' ')).join(' / ') } : {});
  const a = run(el, steps(by.time, (t, last) => {
    if (last) return { transform: base || 'none', ...drawn(1, 1, 1) };
    const [x, y, w, h] = SIDES.map((k) => by.left(off[k], v[k], t)[0]), sx = Math.max(0.01, (size.w + w) / size.w), sy = Math.max(0.01, (size.h + h) / size.h);
    return { transform: `${base && `${base} `}translate(${px(x)}, ${px(y)}) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, ...drawn(by.at(t * 1000), sx, sy) };
  }), { duration: by.time, easing: 'linear', fill: 'backwards', ...(pseudo && { pseudoElement: pseudo }) }, goesOn);
  const all = [a, ...steady.map((s) => run(s, steps(by.time, (t) => {
    const [w, h] = ['w', 'h'].map((k) => by.left(off[k], v[k], t)[0]);
    return { transform: `scale(${(size.w / Math.max(1, size.w + w)).toFixed(4)}, ${(size.h / Math.max(1, size.h + h)).toFixed(4)})` };
  }), { duration: by.time, easing: 'linear', fill: 'backwards' }, goesOn))];
  const thin = !pseudo && el.classList.contains('rim') ? parseFloat(getComputedStyle(el, '::after').paddingTop) || 0 : 0;
  if (thin) all.push(run(el, steps(by.time, (t) => {
    const [w, h] = ['w', 'h'].map((k) => by.left(off[k], v[k], t)[0]);
    return { padding: `${(thin * size.h / Math.max(1, size.h + h)).toFixed(2)}px ${(thin * size.w / Math.max(1, size.w + w)).toFixed(2)}px` };
  }), { duration: by.time, easing: 'linear', fill: 'backwards', pseudoElement: '::after' }, goesOn));
  boxes.set(el, { ...boxes.get(el), [pseudo]: { a, all, by, from: { ...off }, v, corners: round, delay: 0 } });
  return a;
}
/** Shows no more of something new than what has moved out of its way. @param below how far its lower edge is under the upper one of `next`, at rest: 0 or less */
function opened(el, below, next, by) {
  const v = speedOf(next.on).y;
  gaps.set(el, run(el, steps(by.time, (t) => ({ clipPath: `inset(-40px -40px ${px(Math.max(-40, below - by.left(next.off.y, v, t)[0]))} -40px)` })), { duration: by.time, easing: 'linear' }));
}
/** The other way round: what leaves is covered by what moves up from below it, so that no words are read through others. */
function covered(node, bottom, next, by) {
  const v = speedOf(next.on).y;
  run(node, steps(by.time, (t) => ({ clipPath: `inset(-40px -40px ${px(Math.max(-40, bottom - next.y - by.left(next.off.y, v, t)[0]))} -40px)` })), { duration: by.time, easing: 'linear' });
}
/** Cuts something at the moving edges of a box that is being stretched, so that nothing of it is ever seen outside. Call it after stretch().
 *  @param rect where `el` stands once all is still  @param box what is stretched  @param to where that stands once all is still  @param o.only which edges cut: some of 'xywh' for left, top, right, bottom */
export function within(el, rect, box, to, { pseudo = '', radius = 0, only = SIDES } = {}) {
  clips.get(el)?.cancel();
  clips.delete(el);
  if (['running', 'paused'].includes(gaps.get(el)?.playState)) return; // it comes up in a gap, which is never wider than the box
  const r = boxes.get(box)?.[pseudo], own = over(ways.get(el)) ? null : ways.get(el);
  if (over(r) || !can(el)) return;
  const t0 = own ? spent(own) / 1000 : 0, side = (k, n) => (only.includes(k) ? px(n) : '-300px');
  clips.set(el, run(el, steps(r.by.time, (t) => {
    const [x, y, w, h] = SIDES.map((k) => to[k] + r.by.left(r.from[k], r.v[k], t)[0]);
    const [ox, oy] = own ? ['x', 'y'].map((k) => own.to[k] + own.by.left(own.from[k] - own.to[k], own.v[k], t + t0)[0]) : [0, 0];
    return { clipPath: `inset(${side('y', y - rect.y - oy)} ${side('w', rect.x + ox + rect.w - x - w)} ${side('h', rect.y + oy + rect.h - y - h)} ${side('x', x - rect.x - ox)} round ${px(radius)})` };
  }), { duration: r.by.time, easing: 'linear', fill: 'backwards' }, r.a.startTime !== null));
}
/**
 * A box takes another size or place, with other words in it. The words that were there fade, cut off at the moving edge, and
 * the new ones come. With the class "ground" the box itself is stretched, shadow, corners and all; without it the new box
 * is uncovered when it grows, and the old one is cut down to it when it shrinks.
 * @param o.words whether its content is another one; leave it out and it is compared
 */
export function morph(el, change, { words, by = MOVE } = {}) {
  if (!can(el) || !visible(el)) return change();
  const pseudo = el.classList.contains('ground') ? '::before' : '', on = stateOf(el), box = stretched(el, pseudo), text = el.innerHTML;
  const old = rectOf(el), copy = copyOf(el, { bare: !!pseudo });
  if (on) halt(el);
  if (pseudo) unstretch(el, pseudo);
  const place = on ? { x: old.x - on.x, y: old.y - on.y } : old; // without what it was away from its place
  const out = change();
  if (!visible(el)) return away(copy), out;
  const now = rectOf(el), other = words ?? el.innerHTML !== text, less = calm(), r = parseFloat(getComputedStyle(el, pseudo || null).borderTopLeftRadius) || 0;
  const off = { x: place.x - now.x + (on?.x || 0), y: place.y - now.y + (on?.y || 0), s: 0 }, wider = { w: old.w - now.w + (box?.w || 0), h: old.h - now.h + (box?.h || 0) };
  together(!!on || !!box, () => {
    if (!less) travel(el, off, { v: speedOf(on), by });
    const kids = [...el.children].filter((k) => !k.classList.contains('parting'));
    if (pseudo) {
      stretch(el, now, { x: 0, y: 0, ...wider }, box, { pseudo, by });
      if (!less && (wider.w < -0.5 || wider.h < -0.5)) for (const k of kids.slice(0, 40)) within(k, rectOfRest(k, now, off), el, now, { pseudo, radius: Math.max(0, r - 1) });
      if (other) for (const k of kids.slice(0, 40)) fade(k, 0, null, { time: 160, delay: 30 });
    }
    if (other || (!pseudo && (wider.w > 0.5 || wider.h > 0.5))) {
      const top = away(copy, { time: pseudo || !(wider.w > 0.5 || wider.h > 0.5) ? 110 : 180 }), g = copy?.node;
      if (top && !less) {
        travel(g, AT_REST, { to: { x: -off.x, y: -off.y, s: 0 }, by });
        const cut = { x: 0, y: 0, w: wider.w, h: wider.h }, ends = (t) => { const [w, h] = ['w', 'h'].map((k) => Math.max(0, cut[k] - by.left(cut[k], 0, t)[0])); return `inset(0px ${px(w)} ${px(h)} 0px round ${px(r)})`; };
        if (wider.w > 0.5 || wider.h > 0.5) run(g, steps(by.time, (t) => ({ clipPath: ends(t) })), { duration: by.time, easing: 'linear', fill: 'both' });
      }
      if (other && !pseudo) fade(el, 0.35, null, { time: 160 });
    }
    if (!pseudo && !less && (wider.w < -0.5 || wider.h < -0.5)) run(el, steps(by.time, (t) => {
      const [w, h] = ['w', 'h'].map((k) => Math.max(0, -by.left(wider[k], 0, t)[0]));
      return { clipPath: `inset(0px ${px(w)} ${px(h)} 0px round ${px(r)})` };
    }), { duration: by.time, easing: 'linear' });
  });
  return out;
}
/** Where a child stands once its parent is still. `now` was read before the parent was set going, so only the way of the parent counts. */
const rectOfRest = (k, now, off) => { const r = rectOf(k); return { ...r, x: r.x - off.x, y: r.y - off.y }; };

/**
 * The same thing in another place: `to` comes from where `from` was, and what is left of `from` goes along with it and fades.
 * Call it once both places are laid out. @param from an element that is still there, or what held() gave before it was taken away
 * @param o.grows it takes the other size on the way as well: for pictures and signs, never for words
 */
export function shared(from, to, { grows = false, by = SCENE, delay = 0, later = false } = {}) {
  const old = from?.rect ? from : from && visible(from) ? held(from) : null, done = (write) => (later ? () => void write() : void write());
  if (!can(to)) return done(() => {});
  if (!old) return done(arrive(to, { later: true }));
  halt(to);
  const now = rectOf(to), s = grows ? old.rect.w / Math.max(1, now.w) - 1 : 0, less = calm(), far = !inView(old.rect, 100) || !inView(now, 100); // too far to follow with the eye
  const comes = !less && far && arrive(to, { y: 0, later: true });
  const base = baseOf(to), origin = getComputedStyle(to).transformOrigin.split(' ').map(parseFloat); // a size is taken on round its middle
  floors([old.copy]);
  return done(() => {
    if (less) return away(old.copy), fade(to, 0);
    if (far) return away(old.copy), comes();
    const x = old.rect.x - now.x - origin[0] * -s, y = old.rect.y - now.y - origin[1] * -s;
    travel(to, { x, y, s }, { by, delay, base });
    fade(to, 0.2, null, { time: 160, delay });
    if (away(old.copy, { time: 130 })) travel(old.copy.node, AT_REST, { to: { x: now.x - old.rect.x, y: now.y - old.rect.y, s: 0 }, by });
  });
}
/** Remembers where something is and what it looks like, for shared(), before it is taken away. @param o.over what will be taken away with it, all of it */
export const held = (el, { over } = {}) => (can(el) && visible(el) ? { rect: rectOf(el), copy: copyOf(el, over && { over }) } : null);
/** What held() has kept of something that is gone by now leaves by itself: a page that another one takes the place of. */
export function part(old, { x = 0, y = 0, time = 110, later = false } = {}) {
  const write = () => void (away(old?.copy, { time }) && !calm() && (x || y) && travel(old.copy.node, AT_REST, { to: { x, y, s: 0 } }));
  if (!later) return write();
  floors([old?.copy]);
  return write;
}

// --- lists ------------------------------------------------------------------------------------------------------
let typedAt = -1e4;
globalThis.document?.addEventListener?.('input', (e) => e.isTrusted && (typedAt = performance.now()), true);
/** Is somebody writing just now? Then nothing travels under their eyes. */
export const typing = () => performance.now() - typedAt < 600;
let kept = new WeakMap(); // element -> a copy that was made before it was emptied
/** Takes away at once all that is still leaving: for when it is somebody else's from now on. */
export function sweep() {
  kept = new WeakMap();
  for (const layer of document.querySelectorAll?.('.parting') || []) layer.replaceChildren(), layer.remove();
}
/** Call it before something is emptied that will be gone in the next go(): it leaves with what it holds now. */
export function remember(el) {
  const copy = can(el) && visible(el) && copyOf(el);
  if (!copy) return;
  kept.set(el, copy);
  setTimeout(() => kept.get(el) === copy && kept.delete(el), 50);
}
const stills = new WeakMap(); // a box that scrolls -> what keeps its bar from flashing

/**
 * Watches things in a place that is drawn again and again. Call go() when it has been drawn: whatever has moved since the
 * last time slides there, what is new comes in, what is gone fades where it stood. Nobody has to say what has changed.
 * A thing is the same as long as it is the same element, so keep the elements of what stays (or give a `key`).
 * To measure anything in it while it may be moving, call hold() first; go() sets all of it going again.
 * @param root scrolling in it is followed  @param o.rows () => the elements, parents before children. A child moves with its parent, and on its own only by the rest
 * @param o.frame (el) => whether it only carries the others: it never comes or goes itself
 * @param o.spot (el) => what says where it stands, when that is not its own edge: the sign of a row
 * @param o.loose boxes that cut off what is in them, while something else sees to that when it moves (grow.js)
 * @param o.hangs (el) => where it hangs when its size changes: 0 at its left edge, 1 at its right, 0.5 at its middle  @param o.row (el) => whether it is one of many, which cross-fade when more than `many` are new or gone, or while somebody types
 */
export function flows(root, { rows, key = (el) => el, hangs = () => 0, frame = () => false, row = () => true, many = 12, typed = true, once = false, loose = [], spot = (el) => el } = {}) {
  let was = null, caught = null, scrolls = new Map();
  const stays = new Set(); // what close() keeps where it was
  const works = can(root);
  /** Where everything stands once it is still. */
  const measure = () => {
    const now = new Map(), of = new Map(), twice = new Map();
    for (const el of rows()) {
      if (!el || of.has(el) || !visible(el)) continue;
      let id = key(el), up = el.parentElement;
      if (now.has(id)) twice.set(id, (twice.get(id) || 1) + 1), (id = `${id}#${twice.get(id)}`); // two steps with the same words
      while (up && up !== root && !of.has(up)) up = up.parentElement;
      now.set(id, { el, id, up: of.get(up), ...rectOf(spot(el)), display: getComputedStyle(el).display, cols: colsOf(el), parent: el.parentElement, ground: el.classList.contains('ground') });
      of.set(el, id);
      wide.set(el, now.get(id).w);
    }
    scrolls = new Map();
    for (const { parent } of now.values()) for (let e = parent; e && !scrolls.has(e); e = e === root ? null : e.parentElement) scrolls.set(e, [e.scrollLeft, e.scrollTop, rectOf(e)]);
    return now;
  };
  /** Takes them off their way, and writes down place and speed. */
  const grab = (els) => {
    caught = new Map();
    for (const el of els) {
      const on = stateOf(el), box = stretched(el, '::before'), gap = ['running', 'paused'].includes(gaps.get(el)?.playState);
      if (on || box || gap) caught.set(el, { on, box, gap });
      if (on) halt(el), stopped.set(el, on);
      gaps.get(el)?.cancel(); // the gap it came up in is another one now
      if (box) unstretch(el, '::before');
    }
  };
  /** Scrolled by hand, everything stands somewhere else, and that is no news. */
  const scrolled = (s) => {
    const [x, y, rect] = scrolls.get(s) || [], dx = s.scrollLeft - x, dy = s.scrollTop - y;
    if (!was || !(dx || dy)) return;
    for (const r of was.values()) if (r.el !== s && s.contains(r.el)) (r.x -= dx), (r.y -= dy);
    scrolls.set(s, [s.scrollLeft, s.scrollTop, rect]);
  };
  if (works && !once) root.addEventListener('scroll', (e) => scrolled(e.target), { capture: true, passive: true });
  const hold = () => {
    if (!works || caught) return;
    for (const s of scrolls.keys()) scrolled(s), stills.get(s)?.cancel(); // the page may not have told of it yet; and with its bar away everything in it is measured too wide
    grab([...(was?.values() || [])].map((r) => r.el));
    for (const el of stays) halt(el);
    stays.clear();
  };

  /** Boxes that have room for all that is in them: they neither cut off what is still on its way, nor show their bar for a moment. */
  const roomy = () => [...scrolls.keys()].filter((s) => s.scrollHeight <= s.clientHeight + 1 && (loose.includes(s) || ['auto', 'scroll'].includes(getComputedStyle(s).overflowY)));
  const quieten = (boxes, time) => {
    for (const s of boxes) {
      stills.get(s)?.cancel();
      const free = { overflow: loose.includes(s) || s.closest('.ground') ? 'visible' : 'hidden' };
      stills.set(s, s.animate([free, free], { duration: time }));
    }
  };

  /** @param o.still only remembers where things are  @param o.opens what is new comes as a scene, one after the other  @param o.by the spring
   *  @param o.later only reads the page, and returns what sets it all going: two places can be read before either is written */
  function go({ still = false, opens = false, by = MOVE, later = false } = {}) {
    const nothing = later ? () => {} : undefined;
    if (!works) return nothing;
    hold();
    const at = caught, old = was, rooms = scrolls, now = measure(), less = calm();
    was = now;
    caught = null;
    const free = () => { for (const el of at.keys()) stopped.delete(el); };
    if (still || !old) return free(), nothing;
    /** Where it was seen, with all that carried it */
    const seen = (id) => { let { x, y } = old.get(id); for (let i = id; i !== undefined; i = old.get(i)?.up) { const on = at.get(old.get(i)?.el)?.on; x += on?.x || 0; y += on?.y || 0; } return { x, y }; };
    const fresh = [...now.values()].filter((n) => !old.has(n.id) && !frame(n.el) && (n.up === undefined || old.has(n.up) || frame(now.get(n.up).el)));
    const gone = [...old.values()].filter((o) => !now.has(o.id) && !frame(o.el) && (o.up === undefined || now.has(o.up) || frame(old.get(o.up).el)));
    const cross = (typed && typing()) || fresh.length + gone.length > many, moves = [];
    for (const n of now.values()) {
      const o = old.get(n.id), p = o && n.up !== undefined && old.get(n.up), q = p && now.get(n.up);
      if (!o) continue;
      const side = (r, e) => r.x + hangs(e) * r.w, on = at.get(o.el)?.on;
      n.off = { x: side(o, n.el) - side(n, n.el) - (p ? side(p, q.el) - side(q, q.el) : 0) + (on?.x || 0), y: o.y - n.y - (p ? p.y - q.y : 0) + (on?.y || 0), s: on?.s || 0 };
      n.on = on;
      if ((on || !small(n.off.x) || !small(n.off.y)) && (inView(n, 200) || inView(o, 200))) moves.push([n, baseOf(n.el)]);
    }
    const newBase = new Map(fresh.map((n) => [n, baseOf(n.el)]));
    const stood = new Map([...old.values()].map((o) => [o.el, o])), where = (e) => { const o = stood.get(e); return o ? { ...seen(o.id), w: o.w, h: o.h } : rooms.get(e)?.[2] || rectOf(e); };
    const leaving = gone.slice(0, many).map((o) => {
      const rect = { ...seen(o.id), w: o.w, h: o.h }, on = at.get(o.el)?.on, before = kept.get(o.el), up = o.parent?.isConnected ? o.parent : now.get(o.up)?.el;
      const lost = [];
      if (!before && up !== o.parent) for (let e = o.parent; e; e = e.parentElement) lost.push(e);
      return before ? { ...before, rect } : copyOf(o.el, { rect, up, lost, display: o.display, cols: o.cols, at: where, opacity: on?.o ?? 1 });
    });
    free();
    const grounds = [...now.values()].filter((n) => n.ground && old.has(n.id) && inView(n, 200)).map((n) => {
      const o = old.get(n.id), box = at.get(o.el)?.box, off = { x: 0, y: 0, w: o.w - n.w + (box?.w || 0), h: o.h - n.h + (box?.h || 0) };
      return (box || !small(off.w) || !small(off.h)) && [n, off, box, cornersOf(n.el, '::before')];
    }).filter(Boolean);
    const calmed = !less && (moves.length || fresh.length) ? roomy() : [];
    floors(leaving.filter((g) => g && !moves.some(([n]) => n.el.contains(g.host)))); // on something that moves it is measured once that is on its way
    // Everything has been read. From here on it is only written, so that the page is laid out once.
    const write = () => {
      together(at.size > 0, () => {
        for (const [n, base] of moves) {
          const still = cross && row(n.el);
          if (!less && !still) travel(n.el, n.off, { v: speedOf(n.on), by, base });
          if (n.on?.o < 0.99 && !fades.has(n.el)) fade(n.el, n.on.o, null, { time: 130 });
          else if (!less && still) fade(n.el, 0.3, null, { time: 130 });
        }
        for (const [n, off, box, rest] of grounds) stretch(n.el, n, off, box, { pseudo: '::before', by, rest });
      });
      const pushed = moves.filter(([n]) => n.off.y < -4 && !less && !(cross && row(n.el))).map(([n]) => n);
      const under = (n) => {
        const ups = [n.up]; // what it lies in may be what pushes the others: a fold that opens
        while (ups.at(-1) !== undefined) ups.push(now.get(ups.at(-1))?.up);
        return pushed.filter((m) => ups.includes(m.up) && m.y >= n.y + n.h - 1 && m.x < n.x + n.w && m.x + m.w > n.x).sort((a, b) => a.y - b.y)[0];
      };
      for (const n of now.values()) if (at.get(n.el)?.gap && under(n)) opened(n.el, n.y + n.h - under(n).y, under(n), by); // still coming up in one
      fresh.forEach((n, i) => {
        if (!inView(n, 200)) return;
        const next = under(n);
        if (next) opened(n.el, n.y + n.h - next.y, next, by); // it is seen as far as the gap is open
        const box = now.get(n.up), grown = !next && !less && box?.ground && old.has(box.id) && stretched(box.el, '::before')?.h < -4;
        const on = at.get(n.el)?.on, still = less || (cross && row(n.el)), delay = still || on ? 0 : opens ? 40 + Math.min(120, i * 25) : 40;
        if (!still) travel(n.el, { x: 0, y: opens ? 8 : -6, s: 0 }, { delay, base: newBase.get(n) });
        fade(n.el, on?.o ?? 0, null, { time: still ? 130 : 160, delay });
        if (grown) within(n.el, n, box.el, box, { pseudo: '::before', only: 'h' }); // and no lower than the ground it stands on
      });
      leaving.forEach((g) => {
        if (!away(g, { time: typed && typing() ? 70 : 120 }) || // for who types the next letter is sooner
          less || g.node.style.clipPath) return;
        const { x, y, w, h } = g.rect, next = moves.filter(([m]) => m.off.y > 4 && !(cross && row(m.el)) && m.y + m.off.y >= y + h - 1 && m.x < x + w && m.x + m.w > x && !g.lay.has(m.el)).map(([m]) => m).sort((a, b) => a.y - b.y)[0];
        if (next) covered(g.node, y + h, next, by);
      });
      // Words that were changed a moment ago fade where they were: on something that moves they go along with it.
      if (!less) for (const g of shown) {
        const n = [...now.values()].filter((n) => old.has(n.id) && g.lay.has(n.el)).at(-1); // the row it lay on, which may have been moved before the words were
        if (!n || leaving.some((l) => l?.node === g.node)) continue;
        const lay = g.lay.get(n.el), was = seen(n.id), hung = hangs(n.el), wide = hung * old.get(n.id).w;
        const from = { x: was.x + wide - lay.x - hung * lay.w, y: was.y - lay.y, s: 0 }, to = { x: n.x - lay.x + hung * (n.w - lay.w), y: n.y - lay.y, s: 0 };
        const r = root.contains(g.node) && [...now.values()].find((r) => r.el === root), at = r && old.has(r.id) && (g.lay.get(root) || seen(r.id)); // when all of it goes somewhere, they lie on that already
        if (at) for (const k of ['x', 'y']) from[k] -= seen(r.id)[k] - at[k], to[k] -= r[k] - at[k];
        if (['x', 'y'].some((k) => !small(from[k]) || !small(to[k]))) travel(g.node, from, { to: { ...to, y: to.y + g.y }, by });
      }
      quieten(calmed, by.time);
    };
    return later ? Object.assign(write, { goesOn: at.size > 0 }) : write(); // goesOn: something of it was on its way, so whatever belongs to it begins at once as well
  }
  return {
    hold, go,
    /** Instead of go(), for a place that closes as a whole and keeps what it holds until then. Call forget() when it has. */
    close() {
      if (!works || !was) return;
      for (const { el, id, up } of [...was.values()]) { // what is emptied leaves now, with all in it, and does not do so again
        if (kept.has(el)) away(kept.get(el), { time: 110 });
        if (kept.has(el) || (up !== undefined && !was.has(up))) was.delete(id);
      }
      const at = caught || new Map(), now = new Map(), moves = [];
      for (const r of was.values()) if (r.el.isConnected && r.el.getClientRects().length) now.set(r.id, rectOf(r.el));
      for (const [id, n] of now) {
        const o = was.get(id);
        if (o.el === root) continue; // that goes as a whole
        const p = now.get(o.up) && was.get(o.up), q = p && now.get(o.up), on = at.get(o.el)?.on;
        const off = ['x', 'y'].map((k) => o[k] - n[k] - (p ? p[k] - q[k] : 0));
        if (on || off.some((d) => !small(d))) moves.push([o.el, on, { x: off[0] + (on?.x || 0), y: off[1] + (on?.y || 0), s: on?.s || 0 }, off.every((d) => small(d)), baseOf(o.el)]);
      }
      for (const el of at.keys()) stopped.delete(el);
      caught = null;
      for (const [id, n] of now) Object.assign(was.get(id), n); // from there it comes back, if it is opened again
      const less = calm(), calmed = moves.length ? roomy() : [];
      together(at.size > 0, () => {
        for (const [el, on, off, goesOn, base] of moves) {
          if (goesOn && less) continue;
          if (goesOn) travel(el, off, { v: speedOf(on), base });
          else travel(el, off, { to: off, base }), stays.add(el); // it would have moved up, but nothing in it moves any more
          if (on?.o < 0.99) fade(el, on.o, 0, { time: 110 }); // what was only just coming does not come up any more
        }
      });
      quieten(calmed, MOVE.time);
    },
    /** What is there now is what it was. */
    begin() { if (works) grab([...rows()].filter(Boolean)), (was = measure()); },
    /** Whatever is seen next is new. */
    forget() {
      hold();
      for (const el of caught?.keys() || []) stopped.delete(el);
      caught = null;
      was = new Map();
    },
  };
}

/** The nearest box round it that keeps its size whatever is in it: what stands outside of that does not move. */
const scrollerOf = (el) => {
  for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) if (cuts(e) && (e.scrollHeight > e.clientHeight + 1 || ['absolute', 'fixed'].includes(getComputedStyle(e).position))) return e;
  return document.body;
};
/** What stands below a box, beside it or beside what it lies in, up to `stop`. */
function belowOf(box, stop) {
  const under = box.getBoundingClientRect().top, found = [];
  for (let e = box; e && e !== stop && e !== document.body; e = e.parentElement)
    for (let n = e.nextElementSibling; n; n = n.nextElementSibling) if (!n.classList.contains('parting') && n.getBoundingClientRect().bottom > under) found.push(n);
  return found;
}
/**
 * A list, or anything with rows, changes. `change` is done when this returns.
 * @param o.rows () => its rows, when they are not simply its children  @param o.key (el) => what makes it the same row, when `change` draws rows anew
 * @param o.same Map of new row -> the old one it stands for, as another way to say so  @param o.within how far up the page things are moved along; the nearest box that scrolls just now, if not said
 * @returns what `change` returns
 */
export function flow(box, change, { rows = () => [...box.children], key, same = new Map(), within: stop = null, by = MOVE, many } = {}) {
  if (!can(box) || !visible(box)) return change();
  stop ||= scrollerOf(box);
  const holds = [];
  for (let e = box.parentElement; e && e !== stop && e !== document.body; e = e.parentElement) if (e.classList.contains('ground')) holds.unshift(e);
  let mine = new Set();
  const f = flows(stop, {
    once: true, by, many, row: (el) => mine.has(el),
    key: (el) => (key && mine.has(el) ? key(el) ?? el : same.get(el) || el),
    rows: () => ((mine = new Set(rows().filter((el) => !el.classList.contains('parting')))), [...holds, box, ...mine, ...belowOf(box, stop)]),
  });
  f.begin();
  const out = change();
  f.go({ by });
  return out;
}
/** The older name for the same. @param for_ new element -> the one it stands for: the same thing drawn again is no news and does not come in */
export const glide = (box, change, for_ = new Map()) => flow(box, change, { same: for_ });

/** One mark in a group that glides to what is chosen. Call the returned function after every change of choice.
 *  The mark lies under the words (class "marker"), and the box needs a position. @param of finds the chosen element
 *  @param o.pseudo '::after' to draw the mark with that instead of an element: it takes its place from --mark-x, -y, -w and -h of the box, and class "marks" while there is one */
export function marker(box, of = () => box.querySelector('[aria-current], [aria-checked="true"], [aria-selected="true"]'), { pseudo = '' } = {}) {
  const mark = pseudo ? box : document.createElement('i');
  if (!pseudo) {
    mark.className = 'marker';
    mark.setAttribute('aria-hidden', 'true');
    box.prepend(mark);
    box.classList.add('marked');
  }
  let last = null;
  return function move({ time = TIME.move } = {}) {
    const el = of();
    if (pseudo) box.classList.toggle('marks', !!el);
    else mark.hidden = !el;
    if (!el) return void ((last = null), can(mark) && unstretch(mark, pseudo));
    const to = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }, old = last;
    if (!to.w) return;
    last = to;
    const stands = `translate(${to.x}px, ${to.y}px)`;
    if (!pseudo) Object.assign(mark.style, { width: `${to.w}px`, height: `${to.h}px`, transform: stands, transformOrigin: '0 0' });
    else for (const k of SIDES) box.style.setProperty(`--mark-${k}`, `${to[k]}px`);
    if (!old || time <= 1) return unstretch(mark, pseudo); // it is simply there
    if (SIDES.every((k) => old[k] === to[k])) return;
    const on = stretched(mark, pseudo); // from wherever it is just now, and as fast
    stretch(mark, to, Object.fromEntries(SIDES.map((k) => [k, old[k] - to[k] + (on?.[k] || 0)])), on, { pseudo, base: stands });
  };
}
