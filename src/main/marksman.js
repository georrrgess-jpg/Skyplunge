'use strict';
// Where a click by position really has to go. The model reads its positions off a picture that is smaller than
// the screen, so it is often a few pixels beside a small thing. What it says that it clicks and what Windows
// says is there are put together here, before the mouse goes down.
const { fresh, workIn } = require('./aim');
const { holds, isCloser, plain, PRESSABLE, tidyName } = require('./outline');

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
  const inIt = (x, y) => x.length > 2 && ` ${y} `.includes(` ${x} `);
  return b.length < 60 && (inIt(a, b) || inIt(b, a)) ? 1 : 0;
}

/**
 * Goes over a click that was aimed by eye.
 * @param cmd { op, label }  @param p where it would go, in physical pixels
 * @returns { x, y, moved, name, window }: where to click, whether that is somewhere else than it was aimed at and what
 *          is there; `window` is the one to close when it is a window's own X that is meant
 */
async function aim(bob, cmd, p) {
  const { uia, input } = bob, label = tidyName(cmd.label), asIs = { x: p.x, y: p.y, moved: false };
  let misses = false; // it would close the whole window, which is not what the label says
  if (cmd.op === 'click' && !cmd.mods?.length) {
    const window = input.closerAt?.(p.x, p.y);
    if (window && (!label || wantsOut(label))) return { ...asIs, name: 'Close', window };
    misses = !!window;
  }
  const under = await uia.at?.(p.x, p.y);
  const hwnd = windowFor(bob, p), scale = input.windowInfo?.(hwnd)?.scale || 1;
  const middle = (r, more) => (r.w <= SMALL * scale && r.h <= SMALL * scale ? { x: r.x, y: r.y, moved: false, ...more } : null);
  // On the right thing, or on one that nothing speaks against.
  const on = isThing(under), fit = label ? named(label, under?.name) || named(label, under?.button) : 0;
  if (on && (fit || !label)) return middle(under, { name: under.name }) || asIs;
  if (!on && fit) return asIs; // the words of a button
  if (under?.type === FIELD) return asIs;

  const out = cmd.op === 'click' && wantsOut(label);
  // A window that has only just opened takes a moment to tell what is in it, and that is no reason to click blindly.
  const known = fresh(bob);
  const list = (known && String(known.hwnd) === String(hwnd) && known) || (lasting(bob, hwnd) ? uia.seen : null) || (await uia.outline?.(hwnd, { patience: under ? 260 : 1100 })) || null;
  const around = (list?.spots || []).map((r) => ({ r, far: beside(r, p), fit: label ? named(label, r.name) : 0 })).sort((a, b) => b.fit - a.fit || a.far - b.far);
  const x = out && input.closeSpot?.(hwnd), toX = x ? beside(x, p) : Infinity;
  // Another button with a name of its own only gives way to one that is called just what was said.
  const meant = around.filter((c) => c.far <= NAMED * scale && c.fit >= (on && tidyName(under.name) ? 2 : 1)).sort((a, b) => b.fit - a.fit || a.far - b.far)[0];
  if (toX <= NAMED * scale && !(meant && meant.fit === 2 && meant.far <= toX)) return { x: x.x, y: x.y, moved: true, name: 'Close', window: hwnd };
  if (meant && meant.r === list.shutter) return { x: meant.r.x, y: meant.r.y, moved: true, name: 'Close', window: hwnd };
  if (meant) return (await there(bob, meant.r, p, scale)) || asIs;
  if (misses) throw Object.assign(new Error(`${cmd.x},${cmd.y} is the window's own X, not "${label}", so it was not clicked; \`close window\` if you mean that, or else aim again`), { missing: true, waited: true });
  if (on) return middle(under, { name: under.name }) || asIs;
  // On nothing at all, right beside a single small thing.
  const close = around.filter((c) => c.far <= ALONE * scale && !(under && !on && holds(c.r, under)));
  if (close.length === 1 && close[0].far > 0 && close[0].far <= NEAREST * scale && middle(close[0].r) && (!label || !close[0].r.name)) return (await there(bob, close[0].r, p, scale)) || asIs;
  return asIs;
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
async function there(bob, r, p, scale) {
  const pad = (size) => Math.min(size / 2, Math.max(8 * scale, size * 0.2)), into = (v, c, size) => Math.round(Math.max(c - size / 2 + pad(size), Math.min(c + size / 2 - pad(size), v)));
  const spot = { x: r.w <= SMALL * scale ? r.x : into(p.x, r.x, r.w), y: r.h <= SMALL * scale ? r.y : into(p.y, r.y, r.h) };
  const now = await bob.uia.lookAt?.(spot.x, spot.y, r);
  return now && !now.mine ? null : { ...spot, moved: beside(r, p) > 0, name: r.name };
}

module.exports = { aim, named, wantsOut, beside };
