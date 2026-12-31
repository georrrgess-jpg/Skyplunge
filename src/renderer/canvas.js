import { calm } from './ease.js';
import { applyTheme } from './themes.js';
import { paintStrokes } from './canvas-strokes.js';
import { endOf, headOf, paperFor, scaleFor } from './canvas-scene.js';
import { BoardView } from './canvas-lift.js';
import { Camera } from './canvas-camera.js';
import { Motion } from './canvas-motion.js';
import { Player } from './canvas-player.js';
import { openShelf } from './canvas-shelf.js';
import { Seat, clamp } from './seat.js';
import { hand } from './hand.js';
import { openSpread } from './canvas-spread.js';
import { Turn, cross } from './canvas-turn.js';
import { morph, renew, swapText, vanish } from './motion.js';
import { sheet } from './sheet.js';

const $ = (id) => document.getElementById(id);
const board = $('board'), stage = $('stage'), view = $('view'), layers = $('layers'), wait = $('wait');
const HEAD = 48, EDGE = 8, BAR = 92, FOOT = 46, TALK = 70; // the panel's own parts, and the room for Bob's bar
const TITLE = 78, SMALL = 620; // on a board narrower than this the title of a scene stands in the head, where it can be read, and not on the paper

let shown = null; // the latest message
let geo = null; // { x, y, w, h } of the panel
let size = { w: 960, h: 600 }; // natural size of what it shows
let paper = null; // of a drawing, without what stays beside it
let room = {}; // { top, left, right }: what else is on the screen and must not be covered
let floor = { w: 0, h: 0 }; // the largest it has been while this diagram was being drawn

// -------------------------------------------------------------- the panel ---
const head = $('head'), tools = head.querySelector('.tools');
const card = sheet(board, { moves: true, typed: false, free: (el) => el === stage, rows: () => [...head.children].flatMap((el) => (el.tagName === 'NAV' ? [...el.children].flatMap((k) => (k === tools ? [k, ...k.children, ...$('copy').children] : [k])) : [el])).concat($('actions'), ...$('actions').children, $('talk'), ...$('talk').children, ...$('talk').querySelectorAll('.told > *'), board.querySelector('.edge.se')), frame: (el) => el === $('talk') || el.className === 'told' || el === $('actions') || el === tools || el === $('copy') });
const turned = new Turn({
  panel: board, glass: board.querySelector(':scope > .sheet-glass'), stage, view,
  pictures: () => [...layers.children].filter((el) => el.tagName === 'IMG' || el.tagName === 'svg'),
  corners: () => [[$('waiting'), 'left bottom'], [part, 'left top'], ...[...stage.querySelectorAll('.mapped')].map((el) => [el, 'right top'])],
});
let deep = 0, stale = false; // stale: it was moved by hand since
/** Whatever changes on it: it goes there from how it is seen now. @returns what `change` returns */
function soft(change) {
  if (deep) return change();
  const seen = geo && board.animate && !board.hidden && !board.classList.contains('away');
  deep++;
  try {
    if (!seen) return change();
    if (stale) card.begin(), (stale = false);
    turned.hold();
    return card.soft(change);
  } finally {
    deep--;
    if (seen) turned.go({ pictures: !camera.plan && !stage.classList.contains('moving') });
  }
}
/** It has its new size at once, and only its picture grows there from where it was. */
function put(next, { still = false } = {}) {
  geo = next;
  board.classList.toggle('held', still || calm());
  if (still && !deep) turned.stop(), (stale = true);
  Object.assign(board.style, { left: `${geo.x}px`, top: `${geo.y}px`, width: `${geo.w}px`, height: `${geo.h}px` });
  if (board.classList.contains('narrow') !== geo.w < 520) board.classList.toggle('narrow'), talkHeight();
  lay();
  bobApi.send('canvas:rect', geo);
  layers.querySelectorAll('img').forEach(sit);
}

const headHeight = () => Math.max(HEAD, $('head').offsetHeight || 0); // with larger words it is higher
let talk = 150; // how high the words and buttons under an explanation are; its ending takes its room from the picture
/** Measured as it would be by itself: on a high board the words have more room than they need. */
function talkHeight() {
  const el = $('talk');
  if (el.hidden) return 0;
  if (player.now?.end) return talk;
  const { height } = el.style, roomy = board.classList.contains('roomy');
  el.style.height = '';
  board.classList.remove('roomy');
  talk = el.offsetHeight || talk;
  el.style.height = height;
  board.classList.toggle('roomy', roomy);
  return talk;
}
const footHeight = () => ($('actions').hidden ? 0 : $('actions').offsetHeight || FOOT) + ($('talk').hidden ? 0 : talk);
const alike = (a, b) => Math.abs((a.w / a.h) / (b.w / b.h) - 1) < 0.02;

/** What is cut off the top of the paper on a small board. */
const cutAt = (w) => (shown?.talks && drawn && w < SMALL && !camera.aside(drawn.id) ? TITLE : 0);
const chrome = () => headHeight() + EDGE + footHeight();
const seat = new Seat({
  space: () => ({ w: innerWidth, h: innerHeight, top: Math.max(BAR, room.top || 0) }),
  auto: byItself,
  high: (w) => ((w - EDGE * 2) * (size.h - cutAt(w))) / size.w + chrome(),
  wide(h) {
    const at = (cut) => ((h - chrome()) * size.w) / (size.h - cut) + EDGE * 2, w = at(0);
    return cutAt(w) ? Math.min(SMALL - 1, at(TITLE)) : w;
  },
  aspect: () => size.w / size.h,
  free: () => (shown?.talks ? [-90, 260] : null), // the words of an explanation can use more room, a picture alone can not
  get least() {
    return shown?.talks ? 380 : 300;
  },
});

/** Where it stands and how large it is as long as nobody has said otherwise. */
function byItself() {
  const { innerWidth: all, innerHeight: H } = window;
  // Beside the task list when that leaves enough of the screen.
  const beside = (room.right || all) - (room.left || 0) >= 560, L = beside ? room.left || 0 : 0, W = (beside ? room.right || all : all) - L;
  const TOP = Math.max(BAR, room.top || 0);
  const sides = EDGE * 2, foot = footHeight(), more = clamp(foot - FOOT, 0, TALK), chrome = headHeight() + EDGE + foot - more; // a second row of buttons takes nothing from the picture
  const k = scaleFor(size, { w: all, h: H, free: W, top: TOP }, { w: sides, h: shown?.talks ? chrome + more : chrome }, { diagram: shown?.kind === 'diagram', stage: !!shown?.talks, most: clamp(W / 1500, 1, 1.7) });
  let w = Math.max(400, Math.round(size.w * k) + sides), h = Math.max(260, Math.round(size.h * k) + chrome);
  // While it is being drawn, only ever larger.
  if (shown?.growing) (floor = { w: Math.max(w, floor.w), h: Math.max(h, floor.h) }), ({ w, h } = floor);
  if (room.top) h = Math.min(h, H - TOP - more - 14);
  const at = String(shown?.place || ''); // 'left', 'bottom right'
  const x = L + (/left/.test(at) ? 28 : /right/.test(at) ? W - w - 28 : (W - w) / 2);
  const y = clamp(/top/.test(at) ? TOP : /bottom/.test(at) ? H : TOP + (H - TOP - h) * 0.42, TOP, H - h - more - 14);
  h = Math.min(h + more, H - y - 12); // on a small screen the picture gives way, not the buttons
  return { x: Math.round(x), y: Math.round(y), w, h };
}

/** Sizes the panel to what it shows. */
function fit({ still = false } = {}) {
  if (!still && !deep) return soft(() => fit());
  // In another width the words need another height, so it is reckoned once more with that.
  talkHeight();
  for (let i = 0; i < 2; i++) {
    const was = talk, r = seat.rect();
    if (seat.at && room.top && r.y < room.top) (r.y = room.top), (r.h = Math.min(r.h, Math.max(240, innerHeight - r.y - 14))); // a question of Bob's goes before
    put(r, { still });
    if (Math.abs(talkHeight() - was) < 3) break;
    still = true;
  }
}

/** What the room at hand makes of it: the words get what the picture has no use for, and on a small board the title goes into the head. */
function lay() {
  const high = Math.round(((geo.w - EDGE * 2) * (size.h - cutAt(geo.w))) / size.w), over = shown?.talks && !player.now?.end ? geo.h - high - chrome() : 0, roomy = over > 26;
  board.classList.toggle('roomy', roomy);
  board.style.setProperty('--words', `${Math.min(1.5, 1 + over / 420).toFixed(3)}`);
  $('talk').style.height = roomy ? `${Math.round(talk + over)}px` : '';
  const small = !!cutAt(geo.w) && !player.now?.end;
  if (board.classList.toggle('small', small) !== !!drawn?.view.cut) drawn?.view.crop(small ? TITLE : 0);
  entitle();
}
function entitle() {
  const { words, kind } = headOf(shown || {}), s = player.now, own = board.classList.contains('small') && s?.titles?.[s.i];
  swapText($('name'), own ? `${s.n > 1 ? `${s.i + 1}. ` : ''}${own}` : words, { still: !deep });
  $('name').classList.toggle('kind', kind && !own);
  tight();
}

// Moving by the head, resizing by the edges and corners.
const grip = hand({
  panel: board, heads: [$('head')], seat, rect: () => geo,
  put: (r) => put(r, { still: true }), hold: (how) => bobApi.send('canvas:hold', how), done: () => keep(),
});
/** Said to the main process, which has it stand there again the next time. */
const keep = () => bobApi.send('canvas:kept', { kind: shown?.talks ? 'explanation' : shown?.kind, at: seat.at });
bobApi.on('canvas:hop', (p) => geo && grip.hop(p));
/** Drags what is on the paper. */
function drag(el, start, move) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button')) return;
    el.setPointerCapture(e.pointerId);
    bobApi.send('canvas:hold', true);
    const from = { x: e.screenX, y: e.screenY, ...start() };
    const onMove = (m) => move(from, m.screenX - from.x, m.screenY - from.y);
    const end = () => {
      el.removeEventListener('pointermove', onMove);
      bobApi.send('canvas:hold', false);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('lostpointercapture', end, { once: true });
  });
}

// Tell at once when the pointer leaves, so that a click beside the panel is never lost.
addEventListener('mousemove', (e) => {
  if (geo && (e.clientX < geo.x || e.clientY < geo.y || e.clientX > geo.x + geo.w || e.clientY > geo.y + geo.h)) bobApi.send('canvas:out');
});

// What a mark stands for, beside the pointer.
const tip = $('tip');
stage.addEventListener('pointermove', (e) => {
  const words = e.buttons ? '' : e.target.closest?.('[data-tip]')?.dataset.tip || '';
  tip.hidden = !words;
  if (!words) return;
  tip.textContent = words;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  tip.style.left = `${x + 16 + tip.offsetWidth > r.width ? Math.max(4, x - tip.offsetWidth - 12) : x + 16}px`;
  tip.style.top = `${clamp(y - tip.offsetHeight - 10, 4, r.height - tip.offsetHeight - 4)}px`;
});
stage.addEventListener('pointerleave', () => (tip.hidden = true));

// ------------------------------------------------------------------- zoom ---
let zoom = { k: 1, x: 0, y: 0 };
function setZoom(k, at = { x: stage.clientWidth / 2, y: stage.clientHeight / 2 }, smooth = false) {
  k = clamp(k, 1, 8);
  const { clientWidth: w, clientHeight: h } = stage;
  const x = at.x - ((at.x - zoom.x) / zoom.k) * k, y = at.y - ((at.y - zoom.y) / zoom.k) * k;
  zoom = { k, x: clamp(x, w - w * k, 0), y: clamp(y, h - h * k, 0) };
  view.style.transition = smooth && !calm() ? 'transform var(--d-move) var(--glide)' : 'none';
  view.style.transform = k === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${k})`;
  stage.classList.toggle('zoomed', k > 1);
  swapText($('percent'), `${Math.round(k * 100)}%`, { still: !smooth });
}
stage.addEventListener('wheel', (e) => {
  const r = stage.getBoundingClientRect();
  setZoom(zoom.k * Math.exp(-e.deltaY / 500), { x: e.clientX - r.left, y: e.clientY - r.top });
});
stage.addEventListener('dblclick', (e) => {
  const r = stage.getBoundingClientRect();
  setZoom(zoom.k > 1 ? 1 : 2, { x: e.clientX - r.left, y: e.clientY - r.top }, true);
});
drag(stage, () => ({ zoom: { ...zoom } }), (from, dx, dy) => {
  if (zoom.k === 1) return;
  zoom.x = from.zoom.x + dx;
  zoom.y = from.zoom.y + dy;
  setZoom(zoom.k, { x: 0, y: 0 });
});
stage.addEventListener('click', () => painting?.finish());

// ---------------------------------------------------------------- handles ---
/** Where on a handle's line the pointer is, as a value. */
function valueAt(it, e) {
  const { knob, x, k = 1 } = it.spec, m = drawn.view.root.getScreenCTM(), at = ((e.clientX - m.e) / m.a - x) / k;
  const v = knob.min + clamp(at / knob.w, 0, 1) * (knob.max - knob.min);
  return clamp(Number((Math.round((v - knob.min) / knob.step) * knob.step + knob.min).toFixed(6)), knob.min, knob.max);
}
stage.addEventListener('pointerdown', (e) => {
  const g = e.target.closest?.('[data-knob]'), id = g?.dataset.id;
  if (e.button || !id || !drawn) return;
  e.stopImmediatePropagation(); // the picture itself stays where it is
  stage.setPointerCapture(e.pointerId);
  stage.classList.add('pulling');
  bobApi.send('canvas:hold', true);
  let next = null, last = null;
  const tell = () => {
    const v = next;
    next = null;
    const it = drawn?.view.items.get(id);
    if (it && v !== last) bobApi.send('canvas:value', { id: shown?.id, name: it.spec.knob.name, value: (last = v) });
  };
  const move = (m) => {
    const it = drawn?.view.items.get(id);
    if (!it) return;
    if (next === null) requestAnimationFrame(tell);
    next = valueAt(it, m);
  };
  move(e);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('lostpointercapture', () => {
    stage.removeEventListener('pointermove', move);
    stage.classList.remove('pulling');
    bobApi.send('canvas:hold', false);
    bobApi.send('canvas:value', { id: shown?.id, done: true });
  }, { once: true });
}, true);

// ------------------------------------------------------- what is that part? ---
const part = $('part');
let names = new Map(); // by the id of an item
const hidePart = () => part.hidden || vanish(part, () => (part.hidden = true));
const known = new Map(); // by name: what the explanation says of it
function nameParts(list) {
  names = new Map((list || []).flatMap((p) => p.ids.map((id) => [id, p.name])));
  known.clear();
  (list || []).forEach((p) => known.set(p.name, p));
  const had = new Set();
  drawn?.view.items.forEach((it, id) => {
    const name = names.get(id), { knob } = it.spec, once = name && !had.has(name) && !/^(?:[el]|decor):/.test(id) && !knob;
    it.g.classList.toggle('ask', !!name);
    if (once) had.add(name);
    // Each part is reached with the Tab key once, and so is each handle.
    const set = knob ? { tabindex: 0, role: 'slider', 'aria-label': knob.name, 'aria-valuemin': knob.min, 'aria-valuemax': knob.max, 'aria-valuenow': knob.value } : once && shown?.talks ? { tabindex: 0, role: 'button', 'aria-label': name } : {};
    for (const a of ['tabindex', 'role', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow']) a in set ? it.g.setAttribute(a, set[a]) : it.g.removeAttribute(a);
  });
}
/** "This" is what the pointer is on, or was on a moment ago. */
let pointed = '';
function point(name) {
  if (name && name !== pointed) bobApi.send('canvas:point', { id: shown?.id, name });
  pointed = name || '';
}
stage.addEventListener('pointermove', (e) => !e.buttons && shown?.talks && point(names.get(e.target.closest?.('[data-id]')?.dataset.id)));
/** The card beside a part: what it is, what goes in and comes out, and what can be done with it. */
function askAt(id, name, x, y) {
  const k = known.get(name) || {}, line = (word, list) => (list?.length ? [Object.assign(document.createElement('dt'), { textContent: word }), Object.assign(document.createElement('dd'), { textContent: list.join(', ') })] : []);
  part.querySelector('b').textContent = name;
  part.setAttribute('aria-label', name);
  part.querySelector('p').textContent = k.what || '';
  part.querySelector('dl').replaceChildren(...line('In', k.takes), ...line('Out', k.gives));
  part.querySelector('p').hidden = !k.what;
  part.querySelector('dl').hidden = !k.takes?.length && !k.gives?.length;
  part.querySelector('[data-ask="what"]').hidden = !!k.what;
  part.querySelector('[data-ask="without"]').hidden = !k.away;
  part.dataset.name = name;
  stage.append(part);
  part.hidden = false;
  point(name);
  // Beside it where there is room, so that one still sees what it is about.
  const r = stage.getBoundingClientRect(), g = drawn?.view.items.get(id)?.g.getBoundingClientRect(), w = part.offsetWidth, h = part.offsetHeight, put = (left, top) => ((part.style.left = `${clamp(left, 6, Math.max(6, r.width - w - 6))}px`), (part.style.top = `${clamp(top, 6, Math.max(6, r.height - h - 6))}px`));
  if (g && g.right - r.left + 12 + w < r.width) put(g.right - r.left + 12, g.top - r.top);
  else if (g && g.left - r.left - 12 - w > 0) put(g.left - r.left - 12 - w, g.top - r.top);
  else if (g) {
    // No room beside it, on a small board with large letters: above or below, or else under the picture, over the words that were just said.
    const left = (g.left + g.right) / 2 - r.left - w / 2, hides = (top) => Math.max(0, Math.min(top + h, g.bottom - r.top) - Math.max(top, g.top - r.top)) / (g.height || 1);
    const [a, b] = [g.bottom - r.top + 8, g.top - r.top - h - 8].map((t) => clamp(t, 6, Math.max(6, r.height - h - 6))), top = hides(b) < hides(a) ? b : a;
    if (hides(top) < 0.4) put(left, top);
    else {
      const o = board.getBoundingClientRect();
      board.append(part);
      part.style.left = `${Math.max(6, (o.width - part.offsetWidth) / 2)}px`;
      part.style.top = `${Math.max(6, Math.min(r.bottom - o.top + 4, o.height - part.offsetHeight - 6))}px`;
    }
  } else put(x - r.left + 10, y - r.top + 10);
  drawn?.view.light([id], calm());
}
stage.addEventListener('focusin', (e) => e.target.dataset?.id && point(names.get(e.target.dataset.id)));
const away = (e) => {
  if (e.key !== 'Escape' || part.hidden) return false;
  e.stopPropagation();
  hidePart();
  part.from?.focus?.();
  return true;
};
part.addEventListener('keydown', away);
stage.addEventListener('keydown', (e) => {
  const g = e.target.closest?.('[data-id]'), id = g?.dataset.id, it = drawn?.view.items.get(id);
  if (away(e)) return;
  if (it?.spec.knob) {
    const { knob } = it.spec, by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key], to = e.key === 'Home' ? knob.min : e.key === 'End' ? knob.max : by ? knob.value + by * knob.step * (e.shiftKey ? 10 : 1) : null;
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    bobApi.send('canvas:value', { id: shown?.id, name: knob.name, value: clamp(Number(to.toFixed(6)), knob.min, knob.max) });
    bobApi.send('canvas:value', { id: shown?.id, done: true });
  } else if (g && names.has(id) && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.stopPropagation();
    const r = g.getBoundingClientRect();
    askAt(id, names.get(id), r.x + r.width / 2, r.y + r.height / 2);
    part.from = g;
    [...part.querySelectorAll('button')].find((b) => !b.hidden)?.focus({ preventScroll: true });
  }
});
let downAt = null;
stage.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
stage.addEventListener('click', (e) => {
  if (e.target.closest('#part')) return;
  // The paper holds the pointer while a button is down, so the click is said to be on the paper.
  const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id, name = names.get(id);
  if (!name || (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5)) return hidePart();
  askAt(id, name, e.clientX, e.clientY);
});
part.addEventListener('click', (e) => {
  const how = e.target.closest('button')?.dataset.ask;
  if (!how) return;
  bobApi.send('canvas:ask', { id: shown?.id, how, name: part.dataset.name });
  hidePart();
});

// ------------------------------------------------------------ explanations ---
const motion = new Motion();
const player = new Player({
  root: $('talk'), calm: () => calm(),
  words: (el, nodes) => (nodes[0].nodeType === 1 && nodes[0].tagName !== 'SPAN' ? renew(el, nodes) : swapText(el, nodes)),
  act: (name, i) => (name === 'ways' ? setTimeout(() => ($('ways').hidden = false)) : bobApi.send('canvas:play', { id: shown?.id, name, i })),
  light: (ids) => part.hidden && drawn?.view.light(ids, calm()),
  reach: (letter) => drawn?.view.reach(letter),
  seek: (letter, cues) => (motion.stop(), drawn?.view.seek(letter, cues)),
});
bobApi.on('canvas:talk', (s) => {
  if (s && s.id === shown?.id) soft(() => talked(s));
});
function talked(s) {
  const was = $('talk').hidden ? 0 : talk, ended = !!player.now?.end;
  $('talk').hidden = false;
  $('talk').classList.remove('soon');
  player.show(s);
  depth(s);
  if (!s.end) board.classList.remove('worded');
  if (geo) entitle();
  if (geo && !s.end && Math.abs(talkHeight() - was) > 3) fit();
  if (geo && !!s.end !== ended) s.end ? ending() : fit();
}
/** How deep it is told: in the head, where it takes no room from the picture. */
function depth(s) {
  const el = $('levels');
  el.hidden = !s || s.live === false;
  if (el.hidden) return;
  for (const b of el.children) {
    const on = Number(b.dataset.level) === s.level;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.disabled = s.more && Number(b.dataset.level) < 3;
  }
  tight();
}
/** Where it has no room there it is among what can be wanted, under "More". */
function tight() {
  const head = $('head');
  board.classList.remove('tight');
  if (!$('levels').hidden && (head.scrollWidth > head.clientWidth + 1 || $('name').scrollWidth > $('name').clientWidth + 1 || board.classList.contains('small'))) board.classList.add('tight');
}
$('levels').addEventListener('click', (e) => e.target.dataset.level && player.now && bobApi.send('canvas:play', { id: shown?.id, name: 'level', i: Number(e.target.dataset.level) }));
function ending() {
  lay();
  const talkEl = $('talk'), el = talkEl.querySelector('.finale'), top = Math.max(BAR, room.top || 0);
  const words = headHeight() + talkEl.offsetHeight - el.clientHeight + el.firstElementChild.offsetHeight + 40;
  const { h, alone } = endOf({ h: geo.h, lack: el.scrollHeight - el.clientHeight, picture: stage.clientHeight, most: innerHeight - top - 12, words });
  board.classList.toggle('worded', alone);
  if (Math.abs(h - geo.h) > 4) soft(() => put({ ...geo, h, y: clamp(seat.at?.v === 'bottom' ? geo.y + geo.h - h : geo.y, seat.at ? Math.min(geo.y, top) : top, innerHeight - h - 12) }));
}
addEventListener('keydown', (e) => shown && !$('talk').hidden && $('shelf').hidden && player.keys(e) && e.preventDefault());
/** Lights travel along the lines once the drawing stands there. */
function run(scene, { again = false } = {}) {
  motion.stop();
  if (!scene?.motion?.length || calm() || !drawn) return;
  motion.play(drawn.view, scene.motion, { loop: !!scene.loop, after: again ? 0 : scene.loop ? 900 : 1300 });
}

// ----------------------------------------------------------------- buttons ---
/** Closes what lies over the board: at once for whoever presses there, softly for the eye. */
function shut(...ids) { for (const id of ids) if (!$(id).hidden) vanish($(id), () => ($(id).hidden = true)); }
const DO = { move: () => run(shown?.scene, { again: true }), ways: () => ($('ways').hidden ? ($('ways').hidden = false) : shut('ways')), in: () => setZoom(zoom.k * 1.35, undefined, true), out: () => setZoom(zoom.k / 1.35, undefined, true), fit: () => setZoom(1, undefined, true) };
board.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!e.target.closest('#ways, #save')) shut('ways');
  if (!b || b.closest('#shelf, #talk, #part, #spread, #levels')) return;
  if (b.dataset.act && b.closest('#ways')) shut('ways');
  if (b.dataset.act === 'shelf' && !$('shelf').hidden) return shut('shelf');
  if (b.dataset.do) DO[b.dataset.do]();
  else if (b.dataset.act) bobApi.send('canvas:act', { name: b.dataset.act });
  else if (b.dataset.id) bobApi.send('canvas:act', { name: 'action', id: b.dataset.id });
});
bobApi.on('canvas:done', ({ name, ok }) => {
  const b = /^save|svg$/.test(name) ? $('save') : board.querySelector(`[data-act="${name}"]`), words = b.querySelector('span');
  clearTimeout(b.timer);
  b.classList.add(ok ? 'ok' : 'bad');
  if (words) soft(() => swapText(words, ok ? 'Copied' : 'Sorry'));
  b.timer = setTimeout(() => {
    b.classList.remove('ok', 'bad');
    if (words) soft(() => swapText(words, 'Copy'));
  }, 1500);
});

// ---------------------------------------------------------------- pictures ---
const urls = new WeakMap();
function picture({ svg, image }) {
  const img = new Image();
  img.draggable = false;
  const url = svg ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) : /^data:image\/(?:png|webp|jpeg|gif)[;,]/.test(image) ? image : '';
  if (svg) urls.set(img, url);
  img.src = url;
  return img.decode().then(() => img);
}
const forget = (el) => {
  if (urls.has(el)) URL.revokeObjectURL(urls.get(el));
  el.remove();
};

/** Whole and undistorted, but without a hairline of paper where the sizes differ by a pixel. */
function sit(img) {
  if (img.dataset.goes !== undefined) return void (img.style.objectFit = 'contain'); // the size is that of the next one already
  const ratio = ((geo.w - EDGE * 2 - 2) / (geo.h - headHeight() - EDGE - 2 - footHeight()) || 1) / (size.w / size.h);
  img.style.objectFit = Math.abs(ratio - 1) < 0.02 ? 'cover' : 'contain';
}

/** A drawing brings its own paper, which goes on to the edge of the board. */
const paperOf = (colour) => stage.style.setProperty('--paper', /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : '');

/** Whether there is a picture that is not on its way out. */
const lies = () => [...layers.children].some((n) => n.dataset.goes === undefined);

let turn = 0;
let drawn = null; // { id, view } the diagram that is there, so that it can move into its next shape
const camera = new Camera({ stage, layers, calm: () => calm(), home: () => bobApi.send('canvas:play', { id: shown?.id, name: 'home' }) });
async function draw(spec) {
  const mine = ++turn;
  if (spec.scene) {
    paper = paperFor(spec.scene, spec.growing, drawn?.id === spec.id ? paper : null);
    paperOf(spec.scene.paper);
    if (drawn?.id !== spec.id || !drawn.view.svg.isConnected) {
      const old = drawn?.view.svg.isConnected ? drawn : null;
      drawn = { id: spec.id, view: new BoardView() };
      if (!lies()) camera.clear(), layers.append(drawn.view.svg);
      else if (camera.go(old, drawn, spec.way)) [...layers.children].forEach((n) => n === old.view.svg || forget(n)), layers.append(drawn.view.svg);
      else cross(layers, drawn.view.svg, { gone: forget });
    }
    const side = camera.aside(spec.id);
    size = side ? { w: paper.w + side, h: paper.h } : paper;
    if (!painting) $('dry').style.opacity = 0;
    if (!spec.live) fit();
    drawn.view.show(spec.scene, { calm: calm(), live: spec.live, growing: spec.growing, room: paper, cues: spec.cues });
    if (!spec.live) camera.show(spec.id, { small: !!drawn.view.cut }), camera.start();
    nameParts(spec.parts);
    if (!spec.growing && !spec.live) run(spec.scene);
    return;
  }
  if (!spec.svg && !spec.image) return;
  drawn = null;
  camera.stop();
  camera.clear();
  paperOf('');
  const img = await picture(spec).catch(() => null);
  if (mine !== turn || !img) return;
  soft(() => {
    size = { w: img.naturalWidth || 960, h: img.naturalHeight || 600 };
    cross(layers, img, { covered: covers || !wait.hidden, gone: forget }); // under a painting or the waiting it is simply there: two half clear ones would let the board shine through
    if (!painting) ($('dry').style.opacity = 0), (covers = false);
    fit();
  });
}

let clear = null;
function waitFor(w) {
  clearTimeout(clear);
  stage.classList.toggle('waits', !!w);
  if (!w) { // it fades over the picture that is there already
    if (wait.hidden) return;
    wait.classList.add('over');
    clear = setTimeout(() => ((wait.hidden = true), wait.classList.remove('over'), wait.querySelector('img')?.remove()), calm() ? 0 : 320);
    return;
  }
  const seen = !wait.hidden && !wait.classList.contains('over');
  wait.hidden = false;
  wait.classList.remove('over');
  const words = String(w.title || 'Working on it'), name = () => (($('waiting').firstChild || $('waiting')).textContent = words);
  seen && $('waiting').textContent !== words ? morph($('waiting'), name, { words: true }) : name();
  wait.classList.toggle('sketch', !!w.preview);
  if (!w.preview) return void wait.querySelector('img')?.remove();
  picture(/^\s*<svg/.test(w.preview) ? { svg: w.preview } : { image: w.preview }).then((img) => {
    if (shown?.waiting !== w) return;
    const old = wait.querySelector('img');
    wait.insertBefore(img, $('waiting'));
    setTimeout(() => old?.remove(), 600);
  }, () => {});
}

bobApi.on('canvas:show', async (spec) => {
  const fresh = !shown || shown.id !== spec.id;
  const first = board.hidden || board.classList.contains('away');
  shown = spec;
  room = spec.room || {};
  const drawing = first || spec.live ? change() : soft(change);
  function change() {
  if (!spec.live) hidePart(), motion.stop(), (tip.hidden = true);
  shut('shelf', 'ways');
  if (fresh) shut('spread');
  $('talk').hidden = !spec.talks;
  if (!spec.talks) $('levels').hidden = true;
  if (fresh) $('talk').classList.toggle('soon', !!spec.growing); // its buttons have nothing to do yet
  if (!spec.talks) player.hide(), board.classList.remove('worded');
  board.querySelector('[data-do="move"]').hidden = !spec.scene?.motion?.length || !!spec.scene.loop || !!spec.growing;
  renew($('actions'), (spec.actions || []).map((a) => {
    const b = Object.assign(document.createElement('button'), { textContent: a.label });
    b.dataset.id = a.id;
    return b;
  }));
  $('actions').hidden = !spec.actions?.length && !spec.waiting?.size; // room for the buttons to come, so that nothing moves when they do
  for (const b of $('ways').children) b.hidden = !spec.hasSvg && b.dataset.act !== 'save';
  board.querySelector('[data-act="look"]').hidden = spec.kind !== 'diagram';
  if (fresh) {
    painting?.finish();
    layers.classList.remove('hush');
    setZoom(1);
    floor = { w: 0, h: 0 };
    // The one before must not stand under the new title, nor shine through while the new one is painted.
    if (spec.waiting) {
      const old = [...layers.children]; // the waiting comes up over them
      old.forEach((o) => (o.dataset.goes = ''));
      setTimeout(() => old.forEach(forget), calm() ? 0 : 420);
      drawn = null;
      $('dry').width = $('wet').width = 0;
      wait.querySelector('img')?.remove();
    }
    if (first) seat.at = spec.seat || null; // where they had put the last one of its kind
  }
  // A new picture has its shape from the first moment on.
  const sized = spec.waiting?.size && { w: spec.waiting.size[0], h: spec.waiting.size[1] };
  if (first) {
    layers.replaceChildren();
    drawn = null;
    if (spec.waiting) size = sized || { w: 960, h: 640 };
    else if (spec.scene) size = paperFor(spec.scene, spec.growing);
    board.classList.add('away', 'first');
    board.hidden = false;
    geo = null;
    fit({ still: true });
  }
  else if (fresh && sized) (size = sized), fit();
  if (spec.waiting) waitFor(spec.waiting);
  return draw(spec);
  }
  await drawing;
  if (shown !== spec) return;
  if (!spec.waiting) waitFor(null);
  if (first) {
    fit({ still: true });
    card.hide(), card.show();
    board.offsetWidth;
    board.classList.remove('away', 'held');
    setTimeout(() => board.classList.remove('first'), 450);
  }
});

// A question of Bob's has come up or has been answered, or the task list has opened, moved or closed.
bobApi.on('canvas:room', (r) => {
  const was = room;
  room = r;
  if (!shown || !geo || (was.top === r.top && was.left === r.left && was.right === r.right)) return;
  if (!seat.at || was.top !== r.top) fit(); // where it was put, only a question moves it, and only for as long as that is there
});

bobApi.on('canvas:close', () => {
  shown = null;
  turn++;
  painting?.finish();
  motion.stop();
  player.hide();
  board.classList.add('away', 'first');
  setTimeout(() => {
    if (shown) return;
    board.hidden = true;
    card.hide();
    clearTimeout(clear);
    wait.hidden = true;
    wait.classList.remove('over');
    stage.classList.remove('waits');
    wait.querySelector('img')?.remove();
    $('shelf').hidden = $('ways').hidden = $('talk').hidden = $('spread').hidden = part.hidden = true;
    [...layers.children].forEach(forget);
    drawn = null;
    tip.hidden = true;
    geo = null;
    bobApi.send('canvas:gone');
  }, 260);
});

bobApi.on('canvas:view', ({ how }) => {
  if (how === 'in' || how === 'out' || how === 'fit') return DO[how]();
  settle({ bigger: { k: 1.25 }, smaller: { k: 0.8 }, usual: { usual: true } }[how] || { place: how });
});
/** Something was said about its place or size. */
function settle(wish) {
  if (!shown || !geo) return;
  if (player.now?.end) fit({ still: true }); // the ending had more room than it was given
  seat.tell(geo, wish);
  fit();
  if (player.now?.end) ending();
}
// { n, wish }, see seat.js. It is answered with where it is now, so that Bob says what is true.
bobApi.on('canvas:seat', ({ n, wish, still = false }) => {
  const from = geo?.w;
  settle(wish);
  if (!still) keep();
  bobApi.send('canvas:seated', { n, from, rect: geo, at: seat.at });
});

// ------------------------------------------------------- a part of it, and all of it ---
/** One part of the picture larger and in front, where it stands. */
bobApi.on('canvas:part', ({ ids, k }) => {
  if (!drawn || !shown) return;
  setZoom(1, undefined, true);
  drawn.view.lift(ids || [], k, calm());
});
/** They want to go into a part of it: until that is there, the camera goes ahead. */
bobApi.on('canvas:near', ({ ids }) => drawn?.view.approach(ids || [], calm()));
bobApi.on('canvas:spread', (all) => openSpread($('spread'), all, { act: (name, i) => bobApi.send('canvas:play', { id: shown?.id, name, i }) }));

// --------------------------------------------------------- stroke by stroke ---
let painting = null, covers = false; // covers: the strokes lie on a base, so nothing shines through them

/** Paints strokes on top of the hidden picture, then lets the picture appear. */
function paint(m) {
  painting?.finish();
  const dry = $('dry'), wet = $('wet');
  dry.style.opacity = wet.style.opacity = 1;
  layers.style.transition = '';
  layers.classList.add('hush');
  covers = !!m.base;
  painting = paintStrokes({ dry, wet }, { w: stage.clientWidth, h: stage.clientHeight }, m, () => {
    painting = null;
    layers.style.transition = covers ? 'none' : '';
    layers.classList.remove('hush');
    if (lies()) (dry.style.opacity = 0), (covers = false); // the picture takes over
    bobApi.send('canvas:made', { job: m.job });
  });
}
bobApi.on('canvas:strokes', (m) => {
  if (shown?.id !== m.id) return bobApi.send('canvas:made', { job: m.job });
  // A smaller copy of the same picture is no reason for the panel to shrink.
  if (!lies() && geo && !alike(size, { w: m.width, h: m.height })) {
    size = { w: m.width, h: m.height };
    fit({ still: true });
  }
  // The first soft colours come up through the waiting, never through white.
  if (m.base && !wait.hidden) wait.classList.add('over');
  else waitFor(null);
  paint({ ...m, ms: clamp(Number(m.ms) || 2500, 200, 20000) });
});

// ----------------------------------------------------------------- exports ---
bobApi.on('canvas:export', async ({ job, svg, image, scale }) => {
  try {
    const img = await picture({ svg, image });
    const k = svg ? scale : 1;
    const c = new OffscreenCanvas(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    forget(img);
    const blob = await c.convertToBlob({ type: 'image/png' });
    bobApi.send('canvas:made', { job, data: new Uint8Array(await blob.arrayBuffer()) });
  } catch (e) {
    bobApi.send('canvas:made', { job, error: `the picture could not be made: ${e.message}` });
  }
});

bobApi.on('canvas:shelf', (all) => openShelf($('shelf'), all, (name, id) => bobApi.send('canvas:shelf', { name, id })));
bobApi.on('canvas:look', ({ dark }) => document.body.classList.toggle('dark', dark));
bobApi.on('settings', (s) => applyTheme(s.accent, s.look));
addEventListener('resize', () => shown && !board.hidden && fit({ still: true }));
bobApi.send('canvas:ready');
