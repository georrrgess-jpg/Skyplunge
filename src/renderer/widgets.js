// The window that holds the widgets of one monitor: their frame, their place, how they are
// moved about, and the sheet on which their look is chosen. What is in them is in ./widgets/kinds.js.
import { applyTheme, isLight } from './themes.js';
import { h } from './home/kit.js';
import { chime } from './chime.js';
import { ease, lasts, onEase } from './ease.js';
import { say } from './live.js';
import { play, swapText } from './motion.js';
import { sheet as glassy } from './sheet.js';
import { dress, fit, frame, icon, zoomOf } from './widgets/kinds.js';
import { lookSheet } from './widgets/look.js';
import { GAP, EDGE, COLUMN, meet, snapped, onGrid, clear, columns, pulled } from './widgets/places.js';

const room = document.getElementById('room'), back = document.getElementById('back');
const send = (channel, data) => bobApi.send(`widgets:${channel}`, data);
const BAR = { half: 270, height: 84 }; // Bob's bar has the middle of the top
// What is in these is set anew when they get wider or higher. The others are figures, which only get larger.
const FLOWS = new Set(['list', 'note', 'habits', 'day', 'table', 'cards', 'clips', 'convert', 'month', 'quick']), TALL = new Set(['list', 'note', 'clips']);

const cards = new Map(); // id -> card
let env = { h12: true, themes: { colours: {}, fonts: {}, windows: [] } }, over = false, moving = null;
let top = 1; // the one used last lies on top
let byKeys = false; // they came with the keyboard, so it stays here until Escape
let wantsKeys = ''; // the widget the user is about to type into

/** The window gets the keyboard only for a field. Until it has it, pages hear nothing of a focus, so this asks for it. */
function typeInto(field) {
  field.focus();
  send('type', { on: true });
}
document.addEventListener('focusout', () => setTimeout(() => {
  if (!byKeys && !document.activeElement?.matches('input:not([type=range]), textarea')) send('type', { on: false });
}, 30));

// ------------------------------------------------------------------------ a card ---
function make(w) {
  const tool = (name, label, fn, cls = '') => h('button', { class: `icon-btn ${cls}`.trim(), type: 'button', title: label, 'aria-label': label, onclick: fn }, icon(name));
  const act = (name, data) => send('act', { id: w.id, act: name, ...data });
  const fold = tool('fold', 'Fold it up', () => act('fold', { on: !card.w.folded }), 'w-fold');
  const paint = tool('palette', 'Color and font', () => sheet(), 'w-paint');
  paint.setAttribute('aria-expanded', 'false');
  const { el, head, title, kind } = frame(w.kind, {
    act, h12: () => env.h12, type: typeInto, cheer: () => chime('all', 0.5),
    tools: [paint, fold, tool('close', 'Close', close)],
    more: ['l', 'r'].map((side) => h('span', { class: `w-pull ${side}`, title: 'Pull to resize, double-click for the usual size', 'aria-hidden': 'true', onpointerdown: (e) => e.button === 0 && pull(card, side, e), ondblclick: () => act('fit') })),
  });
  title.title = 'Double-click or press F2 to rename';
  head.setAttribute('aria-keyshortcuts', 'F2');
  el.classList.add('coming');
  const card = { el, kind, w, timer: 0, open: null, ...soft(el, w.kind) };
  const raise = () => (el.style.zIndex = String(++top));
  raise();
  el.addEventListener('pointerdown', raise, true);

  function close() {
    const { kind: what } = card.w;
    act('close');
    if (!['score', 'music', 'timer', 'weather'].includes(what) && (what !== 'pick' || card.w.data.stay)) offer(`${card.w.title} is put away`, card.w.id);
  }
  function sheet() {
    move(() => {
      if (card.open) {
        card.open.remove();
        card.open = null;
      } else {
        card.open = lookSheet(card.w, env, act);
        head.after(card.open);
      }
      again(card);
    });
    paint.setAttribute('aria-expanded', String(!!card.open));
    report();
  }
  el.addEventListener('keydown', (e) => {
    if (!card.open || e.key !== 'Escape' || e.isComposing || !(card.open.contains(e.target) || e.target === paint)) return;
    e.preventDefault();
    e.stopPropagation();
    sheet();
    paint.focus();
  });
  function rename() {
    const box = h('input', { class: 'w-field w-title', type: 'text', maxlength: '80', 'aria-label': 'Name' });
    box.value = card.w.title;
    title.replaceWith(box);
    typeInto(box);
    box.select();
    box.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') box.value = card.w.title;
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        box.blur();
        if (byKeys) head.focus();
      }
    });
    box.addEventListener('blur', () => {
      box.replaceWith(title);
      if (box.value.trim() && box.value !== card.w.title) act('title', { title: box.value });
    }, { once: true });
  }
  title.addEventListener('dblclick', rename);
  head.addEventListener('pointerdown', (e) => e.button === 0 && !e.target.closest('button, input') && grab(card, e));
  // With the keyboard (F6 comes here, see main/reach.js): arrows on its head move it, Escape gives the keyboard back.
  head.tabIndex = 0;
  head.setAttribute('role', 'group');
  head.addEventListener('keydown', (e) => {
    if (e.target === head && e.key === 'F2' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) return e.preventDefault(), rename();
    const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] || [];
    if (x === undefined || e.target !== head) return;
    e.preventDefault();
    const { width, height } = size(el), by = e.shiftKey ? 48 : 12;
    stand(card, Math.max(4, Math.min(innerWidth - width - 4, card.x + x * by)), Math.max(4, Math.min(innerHeight - height - 4, card.y + y * by)));
    send('drop', { id: card.w.id, keys: true, ...box(card) });
    report();
  });

  card.run = () => {
    clearTimeout(card.timer);
    const wait = kind.tick?.();
    if (wait) card.timer = setTimeout(card.run, wait);
  };
  card.set = (next) => {
    card.w = next;
    swapText(title, next.title, { still: !card.placed });
    el.setAttribute('aria-label', next.title);
    head.setAttribute('aria-label', `${next.title}. The arrow keys move it. F2 renames it.`);
    dress(el, next.look, !isLight());
    if (pulling !== card) fit(el, next.fit, ease().text);
    el.classList.toggle('folded', next.folded);
    if (next.folded && card.open) sheet();
    paint.hidden = !!next.folded;
    fold.title = next.folded ? 'Unfold it' : 'Fold it up';
    fold.setAttribute('aria-label', fold.title);
    if (next.data.ringing && !el.classList.contains('ringing')) say(`${next.title} is ringing`, true, 'answer');
    el.classList.toggle('ringing', !!next.data.ringing);
    kind.set(next);
    card.open?.set(next);
    card.run();
  };
  if (w.kind === 'pick' && !w.data.stay && lasts(14000) < Infinity) card.leave = setTimeout(function go() {
    if (el.matches('.near')) return void (card.leave = setTimeout(go, 4000));
    act('close');
  }, lasts(14000));
  return card;
}

// --------------------------------------------------------------------- in motion ---
/** What of a card moves by itself. The lines of a list slide apart and together; of the others the content is one thing. */
function soft(el, kind) {
  const body = el.querySelector('.w-body'), LINES = { list: '.w-bar, .w-items > li, .w-add', habits: '.w-body > div > *, .w-body > div > * > li', clips: '.w-clips > *' }[kind] || '.w-body > div > *';
  const panel = glassy(el, {
    moves: true, loose: [body, ...body.querySelectorAll('.w-items, .w-clips')], typed: false, frame: (x) => x.matches('.w-head, .w-body'), row: (x) => !x.matches('.w-look'),
    rows: () => [...el.querySelectorAll(`.w-head, .w-mark, .w-title, .w-look, .w-body, ${LINES}`)],
  });
  return { panel };
}
let changing = false;
/** Whatever may change the size or the place of a card is done in here: they all go there together, and what is in them with them. */
function move(change) {
  if (changing) return change();
  changing = true;
  const all = [...cards.values()].filter((c) => c.up && !c.gone && c !== moving?.card && c !== pulling);
  try {
    for (const c of all) c.panel.hold();
    const before = all.map((c) => [zoomOf(c.el), c.el.getBoundingClientRect()]), out = change();
    all.forEach((c, i) => {
      if (c.gone || !c.el.isConnected) return;
      const [z, r] = before[i], now = zoomOf(c.el);
      if (z === now) return c.panel.go();
      c.panel.begin(); // larger or smaller as a whole, letters and all: like a picture that is brought nearer
      const to = c.el.getBoundingClientRect(), origin = { transformOrigin: '0 0' };
      play(c.el, [{ ...origin, transform: `translate(${(r.x - to.x) / now}px, ${(r.y - to.y) / now}px) scale(${r.width / to.width}, ${r.height / to.height})` }, { ...origin, transform: 'none' }]);
    });
    return out;
  } finally {
    changing = false;
    for (const c of cards.values()) c.was = sizeNow(c.el);
  }
}
const sizeNow = (el) => `${el.offsetWidth} ${el.offsetHeight} ${zoomOf(el)}`;
/** It is as large as it is now: its place, and room for it. */
const again = (card) => card.placed && (place(card), makeRoom(card));

// ------------------------------------------------------------------------- places ---
const size = (el) => ({ width: el.offsetWidth * zoomOf(el), height: el.offsetHeight * zoomOf(el) });
const box = (card) => ({ x: card.x, y: card.y, ...size(card.el) });
const bar = () => ({ x: innerWidth / 2 - BAR.half, y: 0, width: BAR.half * 2, height: BAR.height });
const space = () => ({ width: innerWidth, height: innerHeight });
const others = (card) => [...cards.values()].filter((c) => c !== card && c.placed && !c.gone).map(box);

function stand(card, x, y) {
  card.x = Math.round(x);
  card.y = Math.round(y);
  const z = zoomOf(card.el); // zoom counts for the place as well
  card.el.style.left = `${card.x / z}px`;
  card.el.style.top = `${card.y / z}px`;
}

/** A free spot: along the right edge from the top, then the next column. @param corner where to begin, "bottom left" */
function free(card, corner) {
  corner ||= card.w.startCorner || 'top right';
  const { width, height } = size(card.el), all = others(card).concat(bar());
  const [v, side] = corner.split(' ');
  // Columns: from the edge inwards, each right beside what is there already.
  const xs = side === 'left' ? [EDGE, ...all.map((o) => o.x + o.width + GAP)].sort((p, q) => p - q)
    : side === 'middle' ? [(innerWidth - width) / 2, ...all.flatMap((o) => [o.x - GAP - width, o.x + o.width + GAP])].sort((p, q) => Math.abs(p - (innerWidth - width) / 2) - Math.abs(q - (innerWidth - width) / 2))
      : [innerWidth - EDGE - width, ...all.map((o) => o.x - GAP - width)].sort((p, q) => q - p);
  const down = v === 'bottom' ? innerHeight - EDGE - height : v === 'middle' ? (innerHeight - height) / 2 : EDGE;
  for (const x of xs) {
    if (x < 4 || x + width > innerWidth - 4) continue;
    // In a column only the places right after something else are worth a look.
    const tries = [down, ...all.filter((o) => o.x < x + width && x < o.x + o.width).map((o) => (v === 'bottom' ? o.y - height - GAP : o.y + o.height + GAP))].filter((y) => y >= 4 && y + height <= innerHeight - 4);
    tries.sort((a, b) => Math.abs(a - down) - Math.abs(b - down));
    const y = tries.find((t) => !all.some((o) => meet({ x, y: t, width, height }, o, GAP - 1)));
    if (y !== undefined) return { x, y };
  }
  return null;
}

const hangs = (card, { x, y }, corner = card.corner) => {
  const { width, height } = size(card.el), right = x + width / 2 > innerWidth / 2, low = /^bottom/.test(corner || '');
  send('settled', { id: card.w.id, h: right ? 'r' : 'l', v: low ? 'b' : 't', x: right ? innerWidth - x - width : x, y: low ? innerHeight - y - height : y });
};
/** No room as they stand. Those that nobody has put where they are line up again, and as few as will do are folded to their title,
    the oldest first. Never does one lie on another's figures. */
function roomFor(card, corner) {
  const at = free(card, corner);
  if (at) return at;
  const all = [...cards.values()].filter((c) => !c.gone && (c === card || (c.placed && c.auto))), walls = [...cards.values()].filter((c) => !c.gone && c.placed && !all.includes(c)).map(box).concat(bar());
  const side = / left$/.test(corner || '') ? 'left' : 'right', may = all.filter((c) => c !== card && !c.w.folded);
  all.forEach((c) => c.el.classList.remove('tight'));
  let spots = [];
  for (let n = 0; n <= may.length + 1; n++) {
    if (n) (may[n - 1] || card).el.classList.add('tight');
    spots = columns(all.map((c) => size(c.el)), walls, space(), side);
    if (spots.every(Boolean)) break;
  }
  all.forEach((c, i) => {
    if (!spots[i] || c === card) return;
    stand(c, spots[i].x, spots[i].y);
    hangs(c, spots[i]);
  });
  const own = spots[all.indexOf(card)];
  return own || { x: EDGE, y: innerHeight - EDGE - size(card.el).height }; // a screen full of cards that were put there by hand
}

/** One has gone: whoever was folded for want of room and has it now unfolds again. */
function loosen() {
  for (const c of cards.values()) {
    if (!c.el.classList.contains('tight')) continue;
    c.el.classList.remove('tight');
    if (others(c).concat(bar()).some((o) => meet(box(c), o))) c.el.classList.add('tight');
  }
}

/** To a free spot. It hangs from the edge it was put along, so that it grows away from that. */
/** Right where they said, or null when that does not fit. The top middle is under Bob's bar. */
function exact(card, corner) {
  const { width, height } = size(card.el), [v, side] = (corner || '').split(' ');
  if (!side || corner === 'top middle' || width > innerWidth - 8 || height > innerHeight - 8) return null;
  return { x: { left: EDGE, right: innerWidth - EDGE - width }[side] ?? (innerWidth - width) / 2, y: { top: EDGE, bottom: innerHeight - EDGE - height }[v] ?? (innerHeight - height) / 2 };
}
/** @param yields it is in the way of one that was asked there */
function settle(card, corner = card.corner, yields = false) {
  const spot = yields ? null : exact(card, corner), under = spot ? [...cards.values()].filter((c) => c !== card && c.placed && !c.gone && meet({ ...spot, ...size(card.el) }, box(c), GAP - 1)) : [];
  // However full the screen is, it goes where they said: what only happens to be there makes way. What they sent to the same
  // corner before stays, and this one stands beside it. In the middle there is room for one.
  const takes = !!spot && (corner === 'middle middle' || under.every((c) => c.auto && c.corner !== corner)), { x, y } = takes ? spot : roomFor(card, corner);
  stand(card, x, y);
  card.corner = corner;
  hangs(card, { x, y });
  if (takes && under.length) {
    card.placed = true;
    card.auto = false; // so that nobody moves it while they look for another place
    card.el.style.zIndex = ++top;
    for (const c of under) if (c.auto) settle(c, c.corner, true);
  }
  card.auto = true;
}

/** Puts a card where it belongs. */
function place(card) {
  const p = card.w.place;
  if (moving?.card === card) return;
  if (pulling === card) return;
  if (p && Number.isFinite(p.x)) {
    const { width, height } = size(card.el);
    const x = p.h === 'r' ? innerWidth - p.x - width : p.x, y = p.v === 'b' ? innerHeight - p.y - height : p.y;
    stand(card, Math.max(4, Math.min(innerWidth - Math.min(width, innerWidth) - 4, x)), Math.max(4, Math.min(innerHeight - Math.min(height, innerHeight) - 4, y)));
    card.auto = !!p.auto;
    // Something else has taken its place while it was away, or it grew: the closest free one will do.
    if (!card.placed && !card.w.folded && !p.loose) {
      const open = clear(box(card), others(card), space());
      if (open) stand(card, open.x, open.y);
    }
  } else if (!card.placed || p?.corner) settle(card, p?.corner); // only until it has said where it stands now: the same place once more, in another size, is a new spot
  card.placed = true;
}

let lined = ''; // 'right' or 'left' as long as they stand the way they were lined up
/** One has grown over its neighbours: those that nobody has put where they are line up again, in the order they are in. */
function makeRoom(card) {
  if (!card.placed || card.gone || moving || card.el.classList.contains('tight')) return;
  const all = [...cards.values()].filter((c) => c.placed && !c.gone), under = all.filter((c) => c !== card && meet(box(c), box(card)));
  if (!under.length) return;
  if (lined) return arrange(lined);
  if (!card.auto && !under.some((c) => c.auto)) return pulling !== card && !card.w.place?.loose && makeWay(under.filter((c) => !c.w.place?.loose));
  const right = (c) => c.x + size(c.el).width;
  const loose = all.filter((c) => c.auto).sort((a, b) => (Math.abs(right(a) - right(b)) < 40 ? a.y - b.y : right(b) - right(a)));
  loose.forEach((c) => (c.placed = false));
  loose.forEach((c) => (settle(c), (c.placed = true)));
}

let told = '';
/** Tells the main process which parts of the window are real. */
function report() {
  const rects = [...cards.values()].filter((c) => c.placed && !c.gone).map((c) => ({ id: c.w.id, ...box(c) }));
  if (back.classList.contains('up')) rects.push((({ x, y, width, height }) => ({ x, y, width, height }))(back.getBoundingClientRect()));
  const now = JSON.stringify(rects);
  if (now !== told) send('rects', { rects: JSON.parse((told = now)) });
}
const sizes = new ResizeObserver((all) => {
  for (const { target } of all) {
    const card = [...cards.values()].find((c) => c.el === target);
    if (card?.placed && card.was !== sizeNow(target)) move(() => again(card)); // it grew by itself: words that were typed, a picture that came
  }
  report();
});

// ---------------------------------------------------------------------- moving one ---
const guides = [0, 1].map(() => room.appendChild(h('i', { class: 'w-guide' })));
/** The lines that show with what it lines up. */
function guide(list = []) {
  guides.forEach((g, i) => {
    const l = list[i];
    g.classList.toggle('on', !!l);
    if (!l) return;
    const across = l.axis === 'y';
    g.style.cssText = across ? `left:${l.from}px;top:${l.at}px;width:${l.to - l.from}px;height:1px` : `left:${l.at}px;top:${l.from}px;width:1px;height:${l.to - l.from}px`;
  });
}

function grab(card, e) {
  const from = { x: e.clientX, y: e.clientY, cx: card.x, cy: card.y };
  moving = { card, moved: false };
  card.el.setPointerCapture(e.pointerId);
  send('grab');
  const beside = others(card), { width, height } = size(card.el);
  let loose = false, held = {};
  const follow = (m) => {
    if (!moving.moved && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 4) return;
    moving.moved = true;
    card.el.classList.add('moving');
    const at = { x: from.cx + m.clientX - from.x, y: from.cy + m.clientY - from.y, width, height };
    loose = m.altKey; // anywhere, also on top of another
    held = loose ? { ...at, guides: [] } : snapped(at, beside, space());
    guide(held.guides);
    stand(card, held.x, held.y);
  };
  const end = () => {
    card.el.removeEventListener('pointermove', follow);
    card.el.classList.remove('moving');
    guide();
    const { moved } = moving;
    moving = null;
    if (moved) lined = '';
    if (moved && !loose && inRoom(card)) {
      // What lines up with nothing lines up with the grid, and what lies on another makes way.
      const even = onGrid(box(card), space()), at = clear({ ...even, x: held.onx ? card.x : even.x, y: held.ony ? card.y : even.y }, beside, space());
      card.panel.begin();
      if (at) move(() => stand(card, at.x, at.y));
    } else card.panel.begin();
    moved ? send('drop', { id: card.w.id, ...box(card), loose }) : send('let');
    report();
  };
  card.el.addEventListener('pointermove', follow);
  card.el.addEventListener('lostpointercapture', end, { once: true });
}
/** Whether it was let go on this monitor and not on its way to the next one. */
const inRoom = (card) => {
  const b = box(card);
  return b.x + b.width / 2 > 0 && b.x + b.width / 2 < innerWidth && b.y + b.height / 2 > 0 && b.y + b.height / 2 < innerHeight;
};

/** Those that something has grown over move, each by as little as possible. */
function makeWay(under) {
  move(() => {
    for (const c of under) {
      const at = clear(box(c), others(c), space());
      if (at) stand(c, at.x, at.y), send('drop', { id: c.w.id, ...box(c), here: true });
    }
  });
}

let pulling = null;
/** By a lower corner to another size. The other side stays where it is. */
function pull(card, side, e) {
  e.stopPropagation();
  e.preventDefault();
  const flows = FLOWS.has(card.w.kind), z = zoomOf(card.el), from = { ...box(card), scale: z }, x = e.clientX, y = e.clientY, right = from.x + from.width;
  const widths = [COLUMN * z, (COLUMN * 2 + GAP) * z, ...others(card).map((o) => o.width)];
  let to = card.w.fit || null, any = false;
  pulling = card;
  lined = '';
  send('grab');
  const handle = e.currentTarget;
  handle.setPointerCapture(e.pointerId);
  card.el.classList.add('pulling');
  const follow = (m) => {
    const dx = (m.clientX - x) * (side === 'l' ? -1 : 1), dy = m.clientY - y;
    if (!any && Math.hypot(dx, dy) < 4) return;
    any = true;
    to = pulled(from, dx, dy, { flows, lines: widths });
    if (to.scale) to.scale /= ease().text;
    if (flows && !TALL.has(card.w.kind)) delete to.height; // as high as what is in it
    fit(card.el, to, ease().text);
    stand(card, side === 'l' ? right - size(card.el).width : from.x, from.y);
  };
  handle.addEventListener('pointermove', follow);
  handle.addEventListener('lostpointercapture', () => {
    handle.removeEventListener('pointermove', follow);
    card.el.classList.remove('pulling');
    pulling = null;
    card.panel.begin();
    card.was = sizeNow(card.el);
    if (!any) return void send('let');
    send('act', { id: card.w.id, act: 'fit', ...to });
    send('drop', { id: card.w.id, ...box(card), here: true });
    makeWay([...cards.values()].filter((o) => o !== card && o.placed && !o.gone && meet(box(o), box(card))));
    report();
  }, { once: true });
}

/** "Line up my widgets": tidy columns from the right edge, the tallest kinds of one width together. */
function arrange(side = 'right') {
  const all = [...cards.values()].filter((c) => c.placed && !c.gone).sort((a, b) => Math.round((b.x - a.x) / 80) || a.y - b.y);
  const spots = columns(all.map((c) => size(c.el)), [bar()], space(), side);
  move(() => all.forEach((c, i) => {
    if (!spots[i]) return;
    stand(c, spots[i].x, spots[i].y);
    send('drop', { id: c.w.id, ...box(c), here: true });
  }));
  lined = side;
  report();
}
const near = (on) => {
  for (const c of cards.values()) c.el.classList.toggle('near', c.el === on || moving?.card === c || !!c.open || c.el.contains(document.activeElement));
};
document.addEventListener('pointermove', (e) => near(over && e.target.closest?.('.w')));

// -------------------------------------------------------------------------- the rest ---
let offering = 0;
function offer(text, id) {
  back.firstElementChild.textContent = text;
  back.inert = false;
  back.classList.add('up');
  say(`${text}. Undo is at the bottom right.`);
  const hide = () => { back.inert = true; back.classList.remove('up'); report(); };
  back.lastElementChild.onclick = () => { clearTimeout(offering); send('undo', { id }); hide(); };
  clearTimeout(offering);
  if (lasts(6000) < Infinity) offering = setTimeout(function expire() {
    if (back.matches(':focus-within, :hover')) offering = setTimeout(expire, 1500);
    else hide();
  }, lasts(6000));
  setTimeout(report, 300);
}

const on = (channel, fn) => bobApi.on(`widgets:${channel}`, fn);
on('env', (e) => (env = e));
on('list', ({ items }) => {
  const here = new Set(items.map((w) => w.id));
  for (const [id, c] of cards) {
    if (here.has(id) || c.gone) continue;
    c.gone = true;
    clearTimeout(c.timer);
    clearTimeout(c.leave);
    c.el.classList.add('going');
    setTimeout(() => (sizes.unobserve(c.el), c.el.remove(), cards.get(id) === c && cards.delete(id), move(loosen)), 180);
  }
  const fresh = [];
  move(() => {
    for (const w of items) {
      let c = cards.get(w.id);
      if (c?.gone) c.el.remove(), sizes.unobserve(c.el), cards.delete(w.id), (c = null);
      if (!c) {
        cards.set(w.id, (c = make(w)));
        room.append(c.el);
        fresh.push(c);
      }
      c.set(w);
      if (!c.placed || !w.place?.corner) place(c);
    }
    for (const w of items) if (w.place?.corner) place(cards.get(w.id)); // one that is sent somewhere comes last: others make way for it
    for (const c of cards.values()) if (c.up && !c.gone && c.was !== sizeNow(c.el)) makeRoom(c);
  });
  if (fresh.length) requestAnimationFrame(() => requestAnimationFrame(() => fresh.forEach((c) => (c.el.classList.remove('coming'), (c.up = true), c.panel.show(), (c.was = sizeNow(c.el)), sizes.observe(c.el)))));
  report();
  if (wantsKeys) write(wantsKeys);
});
function write(id) {
  const c = cards.get(id);
  wantsKeys = c ? '' : id;
  if (c) setTimeout(() => c.kind.write?.(), 40);
}
on('write', ({ id }) => write(id));
on('hover', (now) => {
  over = now;
  if (!now) near(null);
});
on('arrange', ({ side } = {}) => arrange(side));
on('typed', () => ((byKeys = false), document.activeElement?.blur(), near(null)));
on('keys', () => {
  byKeys = true;
  const last = [...cards.values()].filter((c) => !c.gone).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)[0];
  last?.el.querySelector('.w-head').focus();
});
document.addEventListener('focusin', (e) => byKeys && near(e.target.closest?.('.w')));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !byKeys || e.target.matches?.('input:not([type=range]), textarea')) return;
  byKeys = false;
  send('type', { on: false });
});
on('room', () => setTimeout(() => (cards.forEach(place), settled()), 50));
on('chime', (kind) => chime(kind));
on('settings', (s) => {
  applyTheme(s.accent, s.look);
  cards.forEach((c) => dress(c.el, c.w.look, !isLight()));
});
/** The screen itself is another one: they stand where they belong, without a way there. */
const settled = () => cards.forEach((c) => c.up && !c.gone && (c.panel.begin(), (c.was = sizeNow(c.el))));
onEase(() => (cards.forEach((c) => (fit(c.el, c.w.fit, ease().text), place(c))), settled()));
addEventListener('resize', () => (cards.forEach(place), settled()));
document.fonts.addEventListener?.('loadingdone', () => move(() => cards.forEach((c) => c.placed && place(c))));
send('ready');
