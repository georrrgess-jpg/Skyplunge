'use strict';
// Where a click by position really has to go. The model reads its positions off a picture that is smaller than
// the screen, so it is often a few pixels beside a small thing. What it says that it clicks and what Windows
// says is there are put together here, before the mouse goes down.
const { fresh, workIn, missing, barePart, tellApart } = require('./aim');
const { choose, called, mark, pointed, texted } = require('./which');
const { FIELDS, holds, isCloser, plain, nearby, PRESSABLE, tidyName, short } = require('./outline');
const { named, wantsOut, stands, telling, bare } = require('./agree');
const { doing, piece, among } = require('./parts-of');
const { labelRisk } = require('./risk');
const { sleep } = require('./input');

const OUT = /^(?:x|×|remove|clear|close|delete|dismiss|entfernen|loschen|schließen|supprimer|retirer|fermer|eliminar|quitar|cerrar|rimuovi|chiudi|verwijderen|sluiten)(?: .*)?$/;
const SMALL = 60; // up to this size a thing is hit in its middle
const NAMED = 48; // so far beside a thing with the very name of the label, it is that one which is meant
const NEAREST = 9; // so far beside the only thing around, when its name does not speak against it
const ALONE = 16; // and there must be nothing else within this
const FIELD = 50004, ITEMS = new Set([50002, 50003, 50004, 50007, 50013, 50015, 50016, 50019, 50024, 50029]);
const isThing = (r) => !!r && (PRESSABLE.has(r.type) || ITEMS.has(r.type));

/** How far a point is from the edge of something; 0 when it is on it. */
const beside = (r, p) => Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.w / 2), Math.max(0, Math.abs(p.y - r.y) - r.h / 2));

const AGAIN_MS = 30e3; // a click that was held back and comes again in the next reply is meant
const SETTLES_MS = 400; // so long a browser may be behind with what lies at a point after its page has moved
const NEAR_PART = 28; // so far beside the only part of a row that has no name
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

/** Whether the picture shows nothing at all around a point: one even patch. */
function blank(bob, p, ratio) {
  const { shot } = bob.batch || {}, was = shot?.plain || shot?.look, b = shot?.bounds;
  if (!was || !b?.width) return false;
  const cols = 384, rows = was.length / cols, cx = Math.floor(((p.x - b.x) / b.width) * cols), cy = Math.floor(((p.y - b.y) / b.height) * rows), wide = Math.ceil((14 * ratio * cols) / b.width), high = Math.ceil((10 * ratio * rows) / b.height);
  let low = 255, top = 0;
  for (let y = Math.max(0, cy - high); y <= Math.min(rows - 1, cy + high); y++) for (let x = Math.max(0, cx - wide); x <= Math.min(cols - 1, cx + wide); x++) (low = Math.min(low, was[y * cols + x])), (top = Math.max(top, was[y * cols + x]));
  return top - low <= 5;
}

const CHECK = 50002, GROUPS = new Set([50026, 50032, 50033]), PAGE = 50030, BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc)$/;
const PARTS = [
  [/\b(?:check ?box|tick ?box|tick|untick|check ?mark)\b/, (r) => r.type === CHECK],
  [/^(?:close|x|cross)\b|\b(?:close button|x (?:of|on|in))\b/, (r) => isCloser(r.name) || /^close\b/.test(plain(r.name))],
  [/\b(?:dots|ellipsis|kebab|more|options|actions|menu|overflow|arrow|chevron|caret)\b/, (r) => /^(?:more|options|actions|menu|open menu|show menu|overflow)\b|\b(?:options|actions|menu)$/.test(plain(r.name))],
];
/** The checkbox, the X or the dots on a row or tab, when the label is about that and the point only on the row. */
function partOf(label, under, spots) {
  const said = plain(label), is = PARTS.find(([re]) => re.test(said))?.[1];
  if (!is || is(under)) return null;
  const some = spots.filter((r) => is(r) && !r.off && r.w * r.h < under.w * under.h && Math.abs(r.y - under.y) <= under.h / 2 && Math.abs(r.x - under.x) <= under.w / 2);
  return some.length === 1 ? some[0] : null;
}

/** The star, the bell or the arrow of the row that a label names: "star of Landlord rent", with the point on the star of the row above it. */
async function ofRow(bob, hwnd, label, spots, p, ratio, level = false) {
  const some = among(label, spots), where = some.length ? besides(label.replace(doing(label).re, ' '), '') : '';
  const all = where ? await bob.uia.surroundings?.(hwnd) : null, many = all ? all.items.filter((r) => some.some((s) => s.type === r.type && s.name === r.name)) : [];
  const one = many.length ? choose(bob, hwnd, many, all, { where }) : null;
  return one && (beside(one.item, p) <= ROW * ratio || (level && Math.abs(one.item.y - p.y) <= one.item.h / 2 + 6 * ratio)) ? { ...one.item, mark: one.mark } : null;
}

/** Something that is there several times: whether the one that was aimed at is the one that is meant. @param doubt whether it need not be, as the picture is old or the point between two of them */
async function ofTwins(bob, hwnd, it, list, p, ratio, doubt) {
  const { uia } = bob, all = await uia.surroundings?.(hwnd), some = all && called(all, it.name, { exact: true });
  if (!some || some.many.length < 2) return doubt ? null : it;
  const texts = texted(all), wish = pointed(bob.wish || '', some.many, texts, false), mine = some.many.find((r) => holds(r, it) || holds(it, r));
  if (wish && (!mine || wish.item !== mine)) return beside(wish.item, p) <= (doubt ? ROW : NAMED) * ratio ? { ...wish.item, mark: mark(wish.item, some.many, texts) } : null;
  if (doubt && !wish) throw missing(`${some.many.length} things are called "${short(it.name, 40)}" and it is not certain which one is at ${p.said}, so nothing was clicked: ${tellApart(bob, all, some.many)}. Press the right one by its number`, { waited: true });
  return { ...(mine || it), mark: mark(mine || it, some.many, texts) };
}

/** What stands closest to a point and what comes closest to a name, for telling the model what there is instead. */
function instead(bob, list, label, p, ratio) {
  if (!list) return '';
  const by = nearby(list.items, [label], 3).filter((r) => telling(label).some((w) => plain(r.name).split(' ').includes(w)));
  const close = list.items.filter((r) => r.name && !r.frame && !by.includes(r)).map((r) => ({ r, far: beside(r, p) })).filter((c) => c.far <= ROW * ratio).sort((a, b) => a.far - b.far).slice(0, 5 - by.length).map((c) => c.r);
  const some = [...by, ...close];
  if (!some.length) return '';
  bob.uia.numbered = list; // these numbers now count
  return `. Here ${some.length > 1 ? 'are' : 'is'} ${some.map((r) => `#${r.id} ${short(r.name, 40)}`).join(', ')}`;
}

/** The parts of a row, with their numbers where they have one. */
function listed(bob, list, parts, ratio) {
  const some = parts.map((s) => list.items.find((r) => r.type === s.type && r.name === s.name && Math.hypot(r.x - s.x, r.y - s.y) <= 3 * ratio)).filter(Boolean);
  if (!some.length) return '';
  bob.uia.numbered = list; // these numbers now count
  return `. It has ${some.slice(0, 6).map((r) => `#${r.id} ${short(r.name, 30)}`).join(', ')}`;
}

/** A click that does not go with what is there is held back once. Whoever says it again in the next reply means it. */
function holdBack(bob, label, p, why, more) {
  bob.held = { label, at: Date.now(), x: p.x, y: p.y, batch: bob.batch };
  throw missing(`${why}, so nothing was clicked${more}. Press the right one by name or number; the same click again goes ahead`, { waited: true });
}
function insists(bob, label, p, ratio) {
  const h = bob.held;
  if (!h || h.batch === bob.batch || Date.now() - h.at > AGAIN_MS || Math.hypot(h.x - p.x, h.y - p.y) > (h.label === label ? NAMED : 8) * ratio) return false;
  const exe = bob.input.foregroundExe?.() || '';
  if (!h.used) (h.used = true), ((bob.odd ||= {})[exe] = (bob.odd[exe] || 0) + 1);
  return true;
}
const ANY = { has: () => true };
/** The one message, line or card that says what the label says, whatever Windows takes it for. Null when there is none, or several. */
async function saying(bob, hwnd, label) {
  const it = await bob.uia.find?.(hwnd, [label], { exact: true, types: ANY }) || (telling(label).length > 1 && (await bob.uia.find?.(hwnd, [label], { types: ANY }))) || null;
  return it && !it.many && !it.away && !PRESSABLE.has(it.type) ? it : null; // for a button there are rules of their own below
}

const ODD = 2; // after so many the names in this program say little, such as those in another language

/**
 * Goes over a click that was aimed by eye.
 * @param cmd { op, label }  @param p where it would go, in physical pixels  @param anew the last list turned out to be old
 * @returns { x, y, moved, name, window, hit, mark }: where to click, whether that is somewhere else than it was aimed at and what
 *          is there; `hit` is the thing itself; `window` is the one to close when it is a window's own X that is meant
 */
async function aim(bob, cmd, p, anew = false) {
  const { uia, input } = bob, label = tidyName(cmd.label), asIs = { x: p.x, y: p.y, moved: false }, plainClick = cmd.op === 'click' && !cmd.mods?.length;
  p = { ...p, said: `${cmd.x},${cmd.y}` };
  let misses = false; // it would close the whole window, which is not what the label says
  if (plainClick) {
    const window = input.closerAt?.(p.x, p.y);
    if (window && (!label || wantsOut(label))) return { ...asIs, name: 'Close', window };
    misses = !!window;
  }
  const under = await uia.at?.(p.x, p.y);
  const hwnd = windowFor(bob, p), scale = input.windowInfo?.(hwnd)?.scale || 1, { shot } = bob.batch || {};
  const ratio = Math.max(scale, shot?.bounds?.width ? shot.bounds.width / shot.w : 1); // one pixel of the picture may be three of a large screen
  const middle = (r, more) => (r.w <= SMALL * scale && r.h <= SMALL * scale ? { x: r.x, y: r.y, moved: false, hit: r, ...more } : null);
  const known = () => {
    const now = fresh(bob);
    return (now && String(now.hwnd) === String(hwnd) && now) || (lasting(bob, hwnd) ? uia.seen : null);
  };
  const seen = async (patience = under ? 260 : 1100) => known() || (await uia.outline?.(hwnd, { patience })) || null;
  // On the right thing, or on one that nothing speaks against.
  const on = isThing(under), fit = label ? named(label, under?.name) || named(label, under?.button) : 0;
  const same = (r) => r.type === under.type && holds(r, under) && holds(under, r) && tidyName(r.name) === tidyName(under.name);
  if (on && (fit || !label)) {
    if (plainClick && (known()?.grey || []).some(same)) await greyed(bob, hwnd, under, same);
    if (!label || !under.name) return middle(under, { name: under.name }) || { ...asIs, hit: under };
    const more = besides(label, under.name), list = more || fit < 2 ? await seen(fit < 2 && !more ? 120 : undefined) : known();
    const part = more ? piece(label, under, list?.spots || [], (r) => beside(r, p) <= NEAR_PART * ratio) : null;
    if (part?.many && plainClick && !insists(bob, label, p, ratio)) holdBack(bob, label, p, `"${short(under.name, 40)}" is at ${p.said}, and it is not certain which part of it is meant`, listed(bob, list, part.many, ratio));
    const other = part?.item || partOf(label, under, list?.spots || []) || (more ? await neighbour(bob, hwnd, under, label, list, p, ratio) : null);
    if (other && !same(other)) return (await there(bob, other, other, scale, true)) || asIs;
    // Save is meant, and the point is on Save as beside it.
    const exact = fit < 2 && under.type !== FIELD && (list?.spots || []).filter((r) => r.name && !same(r) && named(label, r.name) === 2 && beside(r, p) <= NAMED * ratio);
    const to = exact?.length === 1 ? await there(bob, exact[0], p, scale) : null;
    if (to) return { ...to, moved: true };
    let it = under;
    if (cmd.op !== 'middle' && !other && (list?.spots || []).filter((r) => r.name === under.name && r.type === under.type).length > 1) {
      const doubt = await outdated(bob, under, p, ratio);
      if (doubt || labelRisk(under.name)) it = await ofTwins(bob, hwnd, under, list, p, ratio, doubt);
      if (!it) holdBack(bob, label, p, `"${short(under.name, 40)}" is there several times, and the one at ${p.said} is not the one that they asked about`, instead(bob, list, label, p, ratio));
      if (it !== under && !same(it)) return (await there(bob, it, it, scale, true)) || asIs;
    }
    return { ...(middle(under, { name: under.name }) || { ...asIs, hit: under }), ...(it.mark ? { mark: it.mark } : {}) };
  }
  // On the words of a row, and it is the button at the end of that row which is meant: "remove Ben Berg" on the name.
  if (plainClick && !insists(bob, label, p, ratio) && under?.type === 50020 && doing(label) && !doing(label).lax && named(label.replace(doing(label).re, ' '), under.name)) {
    const it = await ofRow(bob, hwnd, label, (await seen())?.spots || [], p, ratio, true), to = it && (await there(bob, it, it, scale, true));
    if (to) return to;
  }
  if (!on && fit) return asIs; // the words of a button
  // A list of messages moves on while he thinks: the words that lie there now are not those that were meant, and those have gone elsewhere.
  if (!on && under && tidyName(under.name) && telling(label).length > 1 && stands(label, under.name) === 'other' && !insists(bob, label, p, ratio)) {
    const it = await saying(bob, hwnd, label), to = it && beside(it, p) > 0 ? await there(bob, it, p, scale, true) : null;
    if (to) return to;
    if (!it && (await changedAt(bob, p, ratio))) holdBack(bob, label, p, `the page has moved since you looked: “${short(tidyName(under.name), 60)}” is at ${p.said} now and not "${short(label, 60)}"`, instead(bob, await seen(), label, p, ratio));
  }
  if (under?.type === FIELD && stands(label, under.name) !== 'other') return { ...asIs, hit: under };

  const out = cmd.op === 'click' && wantsOut(label), says = stands(label, tidyName(under?.name) || under?.button || '');
  // A window that has only just opened takes a moment to tell what is in it, and that is no reason to click blindly.
  const list = await seen();
  const inBox = on && under.type === FIELD; // a click into a box that is called something else is only wrong when the right box is there as well
  const around = (list?.spots || []).filter((r) => !inBox || FIELDS.has(r.type)).map((r) => ({ r, far: beside(r, p), fit: label ? named(label, r.name) : 0 })).sort((a, b) => b.fit - a.fit || a.far - b.far);
  const x = out && input.closeSpot?.(hwnd), toX = x ? beside(x, p) : Infinity;
  // Another button with a name of its own only gives way to one that is called just what was said, unless it can't be the one.
  const close = around.filter((c) => c.far <= NAMED * ratio), least = !on || !tidyName(under.name) ? 1 : says !== 'other' ? 2 : close.filter((c) => c.fit).length === 1 ? 1 : 2;
  // Of the two arrows on a number box it is the other one, when that is the only button there with a word of the label.
  const kin = says === 'other' && least === 2 ? close.filter((c) => c.fit && c.r.type === under.type) : [];
  const [meant, second] = kin.length === 1 && !close.some((c) => c.fit === 2) ? kin : close.filter((c) => c.fit >= least);
  // Something small without a name, in a row that has the name: the row only says whose it is.
  if (meant && on && !tidyName(under.name) && meant.r.w * meant.r.h > under.w * under.h * 1.5 && holds(meant.r, under) && besides(label, meant.r.name)) {
    return { ...(middle(under) || { ...asIs, hit: under }), name: `${doing(label)?.say || 'part'} of ${short(meant.r.name, 40)}`, mark: '' };
  }
  // The X of a name, with the point right on it: the name only says whose X it is, and a press on that would open it.
  if (meant && on && tidyName(under.name) && OUT.test(plain(under.name)) && (wantsOut(label) || doing(label)) && !same(meant.r) && meant.r.w * meant.r.h > under.w * under.h * 1.5 && holds(meant.r, under)) {
    return { ...(middle(under) || { ...asIs, hit: under }), name: under.name, mark: `of “${short(tidyName(meant.r.name), 40)}”` };
  }
  if (toX <= NAMED * ratio && !(meant && meant.fit === 2 && meant.far <= toX)) return { x: x.x, y: x.y, moved: true, name: 'Close', window: hwnd };
  if (meant && meant.r === list.shutter) return { x: meant.r.x, y: meant.r.y, moved: true, name: 'Close', window: hwnd };
  if (meant) {
    let other = meant.r.name ? await neighbour(bob, hwnd, meant.r, label, list, p, ratio) : null;
    // Between two of one name, the nearest is no better a guess than the other.
    if (!other && meant.r.name && second?.fit === meant.fit && second.r.name === meant.r.name && !holds(second.r, meant.r) && !holds(meant.r, second.r) && (second.far < meant.far * 2 + 6 * ratio || (await outdated(bob, meant.r, p, ratio)))) other = await ofTwins(bob, hwnd, meant.r, list, p, ratio, true);
    if (other) return (await there(bob, other, other, scale, true)) || asIs;
    const to = await there(bob, meant.r, p, scale);
    if (to) return to;
    // Something lies on top of it. Where that has not the name either, a click would go to the wrong thing.
    const spot = meant.far === 0 || meant.r.name ? await barePart(bob, meant.r) : null;
    if (spot && meant.fit === 2) return { ...spot, moved: true, name: meant.r.name, hit: meant.r };
    const now = await uia.lookAt?.(p.x, p.y, meant.r);
    if (now?.mine) return asIs;
    // It may only have moved since that list was made.
    if (now && Date.now() - list.at > 30 && !anew) return (uia.seen = null), aim(bob, cmd, p, true);
    if (cmd.op === 'click' && now && !named(label, now.name || now.button)) throw missing(`"${short(meant.r.name, 60)}" is covered by "${short(tidyName(now.button || now.name) || 'something else', 60)}", so nothing was clicked; deal with that first`);
    return asIs;
  }
  if (misses) throw Object.assign(new Error(`${cmd.x},${cmd.y} is the window's own X, not "${label}", so it was not clicked; \`close window\` if you mean that, or else aim again`), { missing: true, waited: true });
  const against = label.length > 1 && says !== 'open' ? says : '', again = insists(bob, label, p, ratio);
  if (!(on && !tidyName(under.name)) && label.length > 2 && cmd.op === 'click' && !again) {
    // There is only one thing with that very name, and it is elsewhere: the page has moved since the picture was taken, or the point is wrong.
    const alone = around.filter((c) => c.fit === 2 && !c.r.off && !c.r.frame && plain(c.r.name) === bare(label)), one = alone.length === 1 && !(list.spots || []).some((r) => r !== alone[0].r && r.name === alone[0].r.name) ? alone[0] : null;
    const changed = (one || on || !under) && (bob.batch?.slid || (await changedAt(bob, p, ratio)));
    const sure = one && (changed || (!labelRisk(one.r.name) && !isCloser(one.r.name) && (on ? against === 'other' : blank(bob, p, ratio))));
    const to = sure ? await there(bob, one.r, p, scale) : null;
    if (to) return to;
    // Something else is there now than when the picture was taken. Whoever says it twice means it.
    if (changed && !inBox && (on || bob.batch?.slid) && against !== 'part' && telling(label).length) holdBack(bob, label, p, `the page has moved since you looked: ${on ? `"${short(tidyName(under.name), 60)}" is at ${p.said} now and not` : `at ${p.said} there is no longer`} "${short(label, 60)}"`, instead(bob, list, label, p, ratio));
    if (one && on && !inBox && against === 'other') holdBack(bob, label, p, `"${short(tidyName(under.name), 60)}" is at ${p.said}, and "${short(one.r.name, 60)}" is elsewhere`, instead(bob, list, label, p, ratio));
  }
  // What is there has a name, and it is another one. That is held against the words written around it before anything is said.
  if (on && !inBox && against === 'other' && plainClick && !again) {
    const star = await ofRow(bob, hwnd, label, list?.spots || [], p, ratio), to = star && (await there(bob, star, star, scale, true));
    if (to) return to;
    const lax = (bob.odd?.[input.foregroundExe?.() || ''] || 0) >= ODD && !labelRisk(under.name) && !isCloser(under.name);
    if (!lax && !(await written(bob, hwnd, label, under, p, ratio))) holdBack(bob, label, p, `"${short(tidyName(under.name), 60)}" is at ${p.said}, not "${short(label, 60)}"`, instead(bob, list, label, p, ratio));
  }
  if (on) return middle(under, { name: under.name }) || { ...asIs, hit: under };
  // On nothing at all, right beside a single small thing, or beside one that is much nearer than the next.
  const nearBy = around.filter((c) => c.far <= ALONE * scale && !(under && !on && holds(c.r, under))).sort((a, b) => a.far - b.far);
  const [near, next] = nearBy;
  if (near && near.far > 0 && near.far <= NEAREST * scale && (!next || next.far > Math.max(6 * scale, near.far * 2.5)) && middle(near.r) && (!label || !near.r.name)) return (await there(bob, near.r, p, scale)) || asIs;
  // A name that is nowhere, on a spot where there is nothing: he has made it up.
  if (plainClick && !again && telling(label).length && under && (GROUPS.has(under.type) || (under.type === PAGE && BROWSERS.test(input.foregroundExe?.() || ''))) && !under.button) {
    const beyond = near && stands(label, near.r.name) === 'other' && blank(bob, p, 0.3);
    if ((beyond || ((list?.spots.length || 0) >= 4 && blank(bob, p, ratio))) && !(await written(bob, hwnd, label, null, p, ratio))) holdBack(bob, label, p, `there is nothing at ${p.said}, and nothing there is called "${short(label, 60)}"`, instead(bob, list, label, p, ratio));
  }
  return asIs;
}

/** Whether the words of a label are written at the point, on a thing that tells of another name. */
async function written(bob, hwnd, label, under, p, ratio) {
  const it = await bob.uia.find?.(hwnd, [...new Set([label, bare(label)])], { exact: true }).catch(() => null);
  return !!it && !it.many && !it.away && (beside(it, p) <= 12 * ratio || (!!under && holds(under, it, 8)));
}

/** Whether what is at a point need not be what the model saw there: the wheel was turned since, or it looks different and was not there in the list it was given. */
async function outdated(bob, it, p, ratio) {
  if (bob.batch?.slid) return true;
  const { numbered } = bob.uia, was = numbered && numbered.at <= (bob.input.injectedAt || 0) && numbered.items.some((r) => r.name === it.name && r.type === it.type && Math.hypot(r.x - it.x, r.y - it.y) <= 6);
  return !was && !!(await changedAt(bob, p, ratio));
}

/** It was greyed out when the list was made. If it still is, a click would do nothing. */
async function greyed(bob, hwnd, it, same) {
  const now = Date.now() - bob.uia.seen.at < 300 ? bob.uia.seen : await bob.uia.outline(hwnd, { patience: 400 });
  if (now?.grey?.some(same)) throw missing(`"${short(tidyName(it.name), 60)}" is greyed out, so nothing was clicked: something has to be filled in, ticked or chosen first, or it is still busy`, { waited: true });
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
  let now = await bob.uia.lookAt?.(spot.x, spot.y, r);
  // A page has just moved it there. For a moment longer than its list the browser says that there is only the page.
  for (const end = Date.now() + SETTLES_MS; now && !now.mine && now.type === PAGE && far && Date.now() < end && BROWSERS.test(bob.input.foregroundExe?.() || ''); ) {
    await sleep(50);
    now = await bob.uia.lookAt(spot.x, spot.y, r);
  }
  return now && !now.mine ? null : { ...spot, moved: far, name: r.name, hit: r, ...(r.mark ? { mark: r.mark } : {}) };
}

module.exports = { ANY, aim, hold, named, wantsOut, beside, windowFor };
