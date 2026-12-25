'use strict';
// Where a click by position really has to go. The model reads its positions off a picture that is smaller than
// the screen, so it is often a few pixels beside a small thing. What it says that it clicks and what Windows
// says is there are put together here, before the mouse goes down.
const { fresh, workIn, missing, barePart } = require('./aim');
const { choose, called } = require('./which');
const { holds, isCloser, plain, PRESSABLE, tidyName, short } = require('./outline');
const { meaning, alike } = require('./looks');

const SMALL = 60; // up to this size a thing is hit in its middle
const NAMED = 48; // so far beside a thing with the very name of the label, it is that one which is meant
const NEAREST = 9; // so far beside the only thing around, when its name does not speak against it
const ALONE = 16; // and there must be nothing else within this
const FIELD = 50004, ITEMS = new Set([50002, 50003, 50004, 50007, 50013, 50015, 50016, 50019, 50024, 50029]);
const isThing = (r) => !!r && (PRESSABLE.has(r.type) || ITEMS.has(r.type));

/** How far a point is from the edge of something; 0 when it is on it. */
const beside = (r, p) => Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.w / 2), Math.max(0, Math.abs(p.y - r.y) - r.h / 2));

const KIND = / (?:button|icon|link|tab|field|box|menu|item|option|check ?box|image|picture|logo)$/;
const bare = (s) => plain(s).replace(/^(?:the|a|an) (?=.)/, '').replace(KIND, '');
const CLOSES = /(?:^|\s)(?:close|dismiss|x)(?:\s|$)|[×✕✖]/i, TAB = /\btabs?\b/i;
/** Whether a label is about the X of something, and not of a tab. */
const wantsOut = (label) => !!label && !TAB.test(label) && (isCloser(label) || (CLOSES.test(plain(label)) && plain(label).split(' ').length <= 6));

/** Whether a thing has the name that the label gives: 2 when it is the same, 1 when one is in the other. */
function named(label, name) {
  const a = bare(label), b = bare(name);
  if (!a || !b) return 0;
  if (a === b || (wantsOut(label) && isCloser(name))) return 2;
  if (meaning(plain(label))?.test(b) || alike(a).includes(b)) return 2;
  const inIt = (x, y) => x.length > 2 && ` ${y} `.includes(` ${x} `);
  return b.length < 60 && (inIt(a, b) || inIt(b, a)) ? 1 : 0;
}

const AGAIN_MS = 8000; // a click that was held back and comes again is meant
const ROW = 220; // so far beside at most, when the label says in which row or part it is
const FILL = /^(?:the|a|an|of|in|on|at|for|to|my|your|this|that|and|with|from|by|row|line|entry|item|section|card|first|second|third|last|next|icon|button|link|box|field|checkbox|tab|menu|option)$/;

/** What a label says besides the name: "Delete Invoice 3" of a Delete button says "Invoice 3". '' when it says no more */
function besides(label, name) {
  const own = new Set(plain(name).split(' ')), left = plain(label).split(' ').filter((w) => !own.has(w));
  while (left.length && FILL.test(left[0])) left.shift();
  while (left.length && FILL.test(left.at(-1))) left.pop();
  return left.some((w) => !FILL.test(w)) ? left.join(' ') : '';
}

/** Among things of one name the one whose row, part or card the label names, when that is another one than `it` and near. Null otherwise. */
async function neighbour(bob, hwnd, it, label, list, p, ratio) {
  const rest = besides(label, it.name);
  if (!rest || list?.spots.filter((r) => r.name === it.name && r.type === it.type && beside(r, p) <= ROW * ratio).length < 2) return null;
  const all = await bob.uia.surroundings?.(hwnd), some = all && called(all, it.name, { exact: true });
  const one = some?.many.length > 1 ? choose(bob, hwnd, some.many, all, { where: rest }) : null;
  return one && beside(one.item, p) <= ROW * ratio ? { ...one.item, mark: one.mark } : null;
}

/** Whether what the picture showed around a point is no longer there. Null when nobody can say. */
async function changedAt(bob, p, ratio) {
  const { shot } = bob.batch || {}, was = shot?.plain || shot?.look, b = shot?.bounds;
  if (!was || !b || !bob.screen?.look) return null;
  const now = await Promise.resolve(bob.screen.look()).catch(() => null), cols = 384, rows = was.length / cols;
  if (!now || now.length !== was.length) return null;
  const at = (v, from, size, n) => Math.floor(((v - from) / size) * n), cx = at(p.x, b.x, b.width, cols), cy = at(p.y, b.y, b.height, rows), wide = Math.ceil((60 * ratio * cols) / b.width), high = Math.ceil((24 * ratio * rows) / b.height);
  let n = 0, all = 0;
  for (let y = Math.max(0, cy - high); y <= Math.min(rows - 1, cy + high); y++) for (let x = Math.max(0, cx - wide); x <= Math.min(cols - 1, cx + wide); x++) all++, (n += Math.abs(was[y * cols + x] - now[y * cols + x]) > 9);
  return n > all * 0.15;
}

/**
 * Goes over a click that was aimed by eye.
 * @param cmd { op, label }  @param p where it would go, in physical pixels  @param anew the last list turned out to be old
 * @returns { x, y, moved, name, window, hit, mark }: where to click, whether that is somewhere else than it was aimed at and what
 *          is there; `hit` is the thing itself; `window` is the one to close when it is a window's own X that is meant
 */
async function aim(bob, cmd, p, anew = false) {
  const { uia, input } = bob, label = tidyName(cmd.label), asIs = { x: p.x, y: p.y, moved: false };
  let misses = false; // it would close the whole window, which is not what the label says
  if (cmd.op === 'click' && !cmd.mods?.length) {
    const window = input.closerAt?.(p.x, p.y);
    if (window && (!label || wantsOut(label))) return { ...asIs, name: 'Close', window };
    misses = !!window;
  }
  const under = await uia.at?.(p.x, p.y);
  const hwnd = windowFor(bob, p), scale = input.windowInfo?.(hwnd)?.scale || 1, { shot } = bob.batch || {};
  const ratio = Math.max(scale, shot?.bounds?.width ? shot.bounds.width / shot.w : 1); // one pixel of the picture may be three of a large screen
  const middle = (r, more) => (r.w <= SMALL * scale && r.h <= SMALL * scale ? { x: r.x, y: r.y, moved: false, hit: r, ...more } : null);
  const seen = async () => {
    const known = fresh(bob);
    return (known && String(known.hwnd) === String(hwnd) && known) || (lasting(bob, hwnd) ? uia.seen : null) || (await uia.outline?.(hwnd, { patience: under ? 260 : 1100 })) || null;
  };
  // On the right thing, or on one that nothing speaks against.
  const on = isThing(under), fit = label ? named(label, under?.name) || named(label, under?.button) : 0;
  if (on && (fit || !label)) {
    const other = fit && under.name && besides(label, under.name) ? await neighbour(bob, hwnd, under, label, await seen(), p, ratio) : null;
    if (other && !holds(other, under)) return (await there(bob, other, other, scale, true)) || asIs;
    return middle(under, { name: under.name }) || { ...asIs, hit: under };
  }
  if (!on && fit) return asIs; // the words of a button
  if (under?.type === FIELD) return { ...asIs, hit: under };

  const out = cmd.op === 'click' && wantsOut(label);
  // A window that has only just opened takes a moment to tell what is in it, and that is no reason to click blindly.
  const list = await seen();
  const around = (list?.spots || []).map((r) => ({ r, far: beside(r, p), fit: label ? named(label, r.name) : 0 })).sort((a, b) => b.fit - a.fit || a.far - b.far);
  const x = out && input.closeSpot?.(hwnd), toX = x ? beside(x, p) : Infinity;
  // Another button with a name of its own only gives way to one that is called just what was said.
  const meant = around.filter((c) => c.far <= NAMED * ratio && c.fit >= (on && tidyName(under.name) ? 2 : 1)).sort((a, b) => b.fit - a.fit || a.far - b.far)[0];
  if (toX <= NAMED * ratio && !(meant && meant.fit === 2 && meant.far <= toX)) return { x: x.x, y: x.y, moved: true, name: 'Close', window: hwnd };
  if (meant && meant.r === list.shutter) return { x: meant.r.x, y: meant.r.y, moved: true, name: 'Close', window: hwnd };
  if (meant) {
    const other = meant.r.name ? await neighbour(bob, hwnd, meant.r, label, list, p, ratio) : null;
    if (other) return (await there(bob, other, other, scale, true)) || asIs;
    const to = await there(bob, meant.r, p, scale);
    if (to) return to;
    // Something lies on top of it. Where that has not the name either, a click would go to the wrong thing.
    if (meant.fit < 2) return asIs;
    const spot = meant.far === 0 || meant.r.name ? await barePart(bob, meant.r) : null;
    if (spot) return { ...spot, moved: true, name: meant.r.name, hit: meant.r };
    const now = await uia.lookAt?.(p.x, p.y, meant.r);
    if (now?.mine) return asIs;
    // It may only have moved since that list was made.
    if (now && Date.now() - list.at > 30 && !anew) return (uia.seen = null), aim(bob, cmd, p, true);
    if (cmd.op === 'click' && now && !named(label, now.name || now.button)) throw missing(`"${short(meant.r.name, 60)}" is covered by "${short(tidyName(now.button || now.name) || 'something else', 60)}", so nothing was clicked; deal with that first`);
    return asIs;
  }
  if (misses) throw Object.assign(new Error(`${cmd.x},${cmd.y} is the window's own X, not "${label}", so it was not clicked; \`close window\` if you mean that, or else aim again`), { missing: true, waited: true });
  if (!(on && !tidyName(under.name)) && label.length > 2 && cmd.op === 'click') {
    // The page has moved since the picture was taken. There is only one thing with that very name, and it is over there now.
    const same = around.filter((c) => c.fit === 2 && !c.r.off), one = same.length === 1 && !same[0].r.frame && plain(same[0].r.name) === bare(label) ? same[0].r : null;
    const changed = (one || on) && (await changedAt(bob, p, ratio));
    const to = one && changed ? await there(bob, one, p, scale) : null;
    if (to) return to;
    // Something else is there now than when the picture was taken. Whoever says it twice means it.
    if (on && changed && !(bob.held?.label === label && Date.now() - bob.held.at < AGAIN_MS)) {
      bob.held = { label, at: Date.now() };
      throw missing(`the page has moved since you looked: "${short(tidyName(under.name), 60)}" is at ${cmd.x},${cmd.y} now and not "${short(label, 60)}", so nothing was clicked`, { waited: true });
    }
  }
  if (on) return middle(under, { name: under.name }) || { ...asIs, hit: under };
  // On nothing at all, right beside a single small thing, or beside one that is much nearer than the next.
  const close = around.filter((c) => c.far <= ALONE * scale && !(under && !on && holds(c.r, under))).sort((a, b) => a.far - b.far);
  const [near, next] = close;
  if (near && near.far > 0 && near.far <= NEAREST * scale && (!next || next.far > Math.max(6 * scale, near.far * 2.5)) && middle(near.r) && (!label || !near.r.name)) return (await there(bob, near.r, p, scale)) || asIs;
  return asIs;
}

const SLIDER = 50015, LINK = 50005;
/** Where something is taken hold of to be dragged: a small thing in its middle and a slider on its line. Anywhere else to the dot, as it may be text that is marked. */
async function hold(bob, p) {
  const { uia, input } = bob, hwnd = windowFor(bob, p), scale = input.windowInfo?.(hwnd)?.scale || 1, under = await uia.at?.(p.x, p.y);
  if (isThing(under) && under.type !== SLIDER) return under.type !== LINK && under.w <= SMALL * scale && under.h <= SMALL * scale ? { x: under.x, y: under.y } : p;
  const list = under?.type === SLIDER ? null : fresh(bob) || (lasting(bob, hwnd) ? uia.seen : null) || (await uia.outline?.(hwnd, { patience: 260 }));
  const near = under?.type === SLIDER ? [under] : (list?.spots || []).filter((r) => r.type === SLIDER && beside(r, p) <= ALONE * scale), [it] = near;
  if (near.length !== 1) return p;
  const into = (v, c, size) => Math.max(c - size / 2 + 2, Math.min(c + size / 2 - 2, v));
  return it.w > it.h ? { x: into(p.x, it.x, it.w), y: it.y } : { x: it.x, y: into(p.y, it.y, it.h) };
}

/** The window that a click there goes to: the one he works in or something on top of it, unless another one lies there. */
function windowFor(bob, p) {
  const { input } = bob, mine = workIn(bob), there = input.windowAt?.(p.x, p.y), same = (a, b) => String(a) === String(b);
  if (!there || same(there, mine)) return mine;
  if (mine && Number(mine) && input.popupsOver?.(mine).some((h) => same(h, there))) return mine;
  return input.listWindows().some((w) => same(w.id, there)) ? there : mine;
}

/** Whether the last list still holds, though it is no longer new: nobody has done anything since. */
const lasting = ({ uia, input }, hwnd) => !!uia.seen && String(uia.seen.hwnd) === String(hwnd) && uia.seen.at > Math.max(input.injectedAt || 0, input.lastUserAt || 0) && Date.now() - uia.seen.at < 6000;

/** The place to click a thing at: its middle, or when it is large the part of it nearest to where it was aimed. Null when something else lies there. */
async function there(bob, r, p, scale, far = beside(r, p) > 0) {
  const pad = (size) => Math.min(size / 2, Math.max(8 * scale, size * 0.2)), into = (v, c, size) => Math.round(Math.max(c - size / 2 + pad(size), Math.min(c + size / 2 - pad(size), v)));
  const spot = { x: r.w <= SMALL * scale ? r.x : into(p.x, r.x, r.w), y: r.h <= SMALL * scale ? r.y : into(p.y, r.y, r.h) };
  const now = await bob.uia.lookAt?.(spot.x, spot.y, r);
  return now && !now.mine ? null : { ...spot, moved: far, name: r.name, hit: r, ...(r.mark ? { mark: r.mark } : {}) };
}

module.exports = { aim, hold, named, wantsOut, beside };
