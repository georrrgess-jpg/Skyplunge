// The page of the reference board: draws what the main process says is on it, and tells it what the hand does. The
// pictures come as data; this page never opens an address. refs-layout.js knows where each lies.
import { calm, onEase } from './ease.js';
import { applyTheme } from './themes.js';
import { arrive, marker, play, TIME, CURVE } from './motion.js';
import { startTips, setTip } from './tooltips.js';
import { Seat, clamp } from './seat.js';
import { hand } from './hand.js';
import { wall, next, BLANKS } from './refs-layout.js';
import { shoot } from './refs-shoot.js';

const $ = (id) => document.getElementById(id), { bobApi } = window;
const board = $('board'), BAR = 92, GAP = 10; // the room for Bob's bar
const send = (name, data) => bobApi.send(`refs:${name}`, data), act = (how, data) => send('act', { do: how, ...data });
let b = null, geo = null, room = { top: 0 }, places = [], seen = 0, hung = null; // the board, where it stands, where its pictures lie, how many of them there is room for
let open = null; // the id of the one that is large
const tiles = new Map(), images = new Map(), full = new Map(); // id -> its place, its small picture, its large one

startTips();
const text = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text')) || 1;
const el = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const sign = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; };
const PIN = 'M9 4h6l-.8 6 3.3 3.5H6.5L9.8 10ZM12 13.5V20', BIN = 'm7 7 10 10M17 7 7 17';

// --- where it stands ---
const SHAPE = 0.665;
const seat = new Seat({
  space: () => ({ w: innerWidth, h: innerHeight, top: Math.max(BAR, room.top || 0) }),
  auto() {
    const { innerWidth: W, innerHeight: H } = window, top = Math.max(BAR, room.top || 0), k = Math.min(1.5, text());
    const w = Math.round(Math.min(W - 40, clamp(W * 0.62 * k, 640, 1680))), h = Math.round(Math.min(H - top - 26, w * SHAPE + 10));
    return { x: Math.round((W - w) / 2), y: Math.round(top + (H - top - h) * 0.4), w, h };
  },
  high: (w) => w * SHAPE, wide: (h) => h / SHAPE, aspect: () => 1 / SHAPE, free: () => [-700, 900], least: 420,
});
function put(r, { still = false } = {}) {
  geo = r;
  Object.assign(board.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  send('rect', geo);
  hang({ still });
  if (open) stand();
}
function fit(o) {
  const r = seat.rect();
  if (seat.at && room.top && r.y < room.top) (r.y = room.top), (r.h = Math.min(r.h, Math.max(300, innerHeight - r.y - 14))); // a question of Bob's goes before
  put(r, o);
}
const keep = () => send('kept', { kind: 'references', at: seat.at });
const grip = hand({ panel: board, heads: [$('head')], seat, rect: () => geo, put: (r) => put(r, { still: true }), hold: (how) => send('hold', how), done: keep });
bobApi.on('refs:hop', (p) => geo && grip.hop(p));
bobApi.on('refs:seat', ({ n, wish, still = false }) => {
  if (!geo) return send('seated', { n, rect: null, at: seat.at });
  const from = geo.w;
  seat.tell(geo, wish);
  fit();
  send('seated', { n, from, rect: geo, at: seat.at });
  if (!still) keep();
});
bobApi.on('refs:room', (r) => { room = r || {}; if (b) fit(); });
addEventListener('resize', () => b && fit({ still: true }));
addEventListener('pointermove', (e) => geo && !drag && (e.clientX < geo.x || e.clientY < geo.y || e.clientX > geo.x + geo.w || e.clientY > geo.y + geo.h) && send('out'));

// --- the wall ---
const foot = () => Math.round(18 * text()) + 6;
/** The place of one, made once and then only moved. */
function tile(x) {
  const img = el('img', { alt: '', draggable: false }), face = el('button', { className: 'face', tabIndex: -1 }, img), words = el('p');
  const pin = el('button', { className: 'pin', tabIndex: -1, title: 'Pin (P)' }, sign(PIN)), away = el('button', { className: 'away', tabIndex: -1, title: 'Remove (Del)' }, sign(BIN));
  const t = el('figure', { className: 'pic still' }, face, words, el('div', { className: 'quick' }, away, pin));
  t.setAttribute('role', 'listitem');
  pin.onclick = () => act('pin', { id: t.x.id });
  away.onclick = () => act('drop', { id: t.x.id });
  face.onclick = () => !t.moved && show(t.x.id);
  face.onpointerdown = (e) => lift(e, t);
  Object.assign(t, { x, img, face, words, pin });
  return t;
}
function dress(t, x, i) {
  const fresh = t.x !== x;
  t.x = x;
  t.classList.toggle('pinned', !!x.pinned);
  t.classList.toggle('lead', i === 0);
  t.classList.toggle('blank', !!x.blank);
  t.face.disabled = !!x.blank;
  if (x.blank) return;
  t.face.setAttribute('aria-label', `${i + 1}: ${x.title}. By ${x.author}, ${x.licence}${x.pinned ? '. Pinned' : ''}`);
  t.pin.setAttribute('aria-pressed', String(!!x.pinned));
  t.pin.setAttribute('aria-label', `${x.pinned ? 'Unpin' : 'Pin'} ${x.title}`);
  setTip(t.pin, x.pinned ? 'Let go of it (P)' : 'Pin: it stays when others come (P)');
  if (fresh || t.n !== i) t.words.replaceChildren(el('b', { textContent: i + 1 }), el('span', { textContent: x.author }), el('em', { textContent: x.licence }));
  t.n = i;
  const image = images.get(x.id);
  if (image && t.img.dataset.of !== x.id) {
    t.img.dataset.of = x.id;
    t.img.src = image;
    t.img.decode().catch(() => {}).then(() => {
      if (t.img.dataset.of !== x.id) return;
      t.classList.add('has');
      t.img.classList.add('in');
      // A collection may know the size wrongly, or not at all.
      const { naturalWidth: w, naturalHeight: h } = t.img;
      if (w && h && (!(x.w > 0 && x.h > 0) || Math.abs((w / h) / (x.w / x.h) - 1) > 0.05)) Object.assign(x, { w, h }), send('size', { id: x.id, w, h }), hang();
    });
  }
}
/** Hangs all of them where they belong. Those that are there already glide to their new places. */
function hang({ still = false, enter = false } = {}) {
  if (!b || !geo) return;
  const { clientWidth: w, clientHeight: h } = $('room'), items = b.items.length ? b.items : BLANKS.map((x, i) => ({ ...x, id: `blank${i}`, blank: true }));
  const blank = !b.items.length, size = `${w}x${h}x${blank}`;
  const got = wall(items, { w, h, gap: GAP, foot: foot(), unit: clamp(Math.min(w / 860, text()), 0.72, 1.6), like: hung?.size === size ? hung : null }), there = new Set();
  places = got.places;
  hung = { size, n: got.n, cols: got.cols };
  // The empty places make room for the real ones all at once: it is the pictures that come in, one after the other.
  const filled = !blank && tiles.has('blank0');
  if (filled) for (const [id, t] of tiles) if (t.x.blank) tiles.delete(id), t.remove();
  for (const p of places) {
    const x = items[p.i], old = tiles.get(x.id), t = old || tile(x);
    there.add(x.id);
    if (!old) tiles.set(x.id, t), $('wall').append(t);
    dress(t, x, p.i);
    if (t === drag?.t) continue; // it is in their hand
    t.classList.toggle('still', !old || still || calm());
    Object.assign(t.style, { width: `${p.w}px`, translate: `${p.x}px ${p.y}px` });
    t.face.style.height = `${p.h}px`;
    t.img.style.objectPosition = x.w < x.h ? '50% 28%' : ''; // of what stands upright the head is above
    if (!old && !still && !filled) arrive(t, { y: 14, scale: 0.985, time: TIME.scene, delay: enter ? Math.min(p.i, 12) * 34 : 60 });
  }
  for (const [id, t] of tiles) if (!there.has(id)) tiles.delete(id), off(t);
  order();
  if (filled) play($('wall'), [{ opacity: 0.35 }, { opacity: 1 }], { time: TIME.scene });
  if (!b.items.length) return;
  if (seen !== got.n || b.told !== got.n) send('shown', { board: b.board, n: (b.told = seen = got.n) });
}
function off(t) {
  if (calm()) return t.remove();
  t.style.pointerEvents = 'none';
  play(t, [{ opacity: getComputedStyle(t).opacity }, { opacity: 0, scale: 0.94 }], { time: TIME.quick, curve: CURVE.in }).then(() => t.remove());
}
/** The keyboard and whoever listens go through them in their order; one of them is reached by Tab, the others by the arrows. */
let at = null;
function order() {
  const all = places.map((p) => tiles.get((b.items[p.i] || {}).id)).filter(Boolean), had = document.activeElement?.closest?.('.pic');
  if (!all.some((t) => t.x.id === at)) at = all[0]?.x.id;
  all.forEach((t, i) => { t.face.tabIndex = t.x.id === at ? 0 : -1; t.setAttribute('aria-setsize', all.length); t.setAttribute('aria-posinset', i + 1); });
  let last = null;
  for (const t of all) { if (last ? last.nextElementSibling !== t : $('wall').firstElementChild !== t) if (!had && !drag) last ? last.after(t) : $('wall').prepend(t); last = t; }
}
const focus = (id) => { const t = tiles.get(id); if (t) (at = id), order(), t.face.focus(); };

// --- moving one by hand ---
let drag = null;
function lift(e, t) {
  if (e.button || t.x.blank) return;
  t.moved = false;
  const x0 = e.clientX, y0 = e.clientY, id = t.x.id, p = places.find((q) => b.items[q.i].id === id);
  if (!p) return;
  const from = { ...p };
  t.face.setPointerCapture(e.pointerId);
  let timer = null, over = null;
  const move = (m) => {
    const dx = m.clientX - x0, dy = m.clientY - y0;
    if (!drag && Math.hypot(dx, dy) < 6) return;
    if (!drag) (drag = { t }), (t.moved = true), t.classList.add('held'), send('hold', 'drag');
    t.style.translate = `${from.x + dx}px ${from.y + dy}px`;
    const r = $('room').getBoundingClientRect(), X = m.clientX - r.left, Y = m.clientY - r.top, on = places.find((q) => X >= q.x && X <= q.x + q.w && Y >= q.y && Y <= q.y + q.h);
    const to = on && b.items[on.i].id !== id ? on.i : null;
    if (to === over) return;
    over = to;
    clearTimeout(timer);
    // Resting over a place for a moment is a wish for it; on the way across the board nothing jumps about.
    if (to !== null) timer = setTimeout(() => { const i = b.items.findIndex((x) => x.id === id), [x] = b.items.splice(i, 1); b.items.splice(to, 0, x); over = null; hang(); }, 130);
  };
  const end = () => {
    clearTimeout(timer);
    t.face.removeEventListener('pointermove', move);
    if (!drag) return;
    drag = null;
    t.classList.remove('held');
    hang();
    send('hold', false);
    act('order', { id, to: b.items.findIndex((x) => x.id === id) });
    setTimeout(() => (t.moved = false), 50);
  };
  t.face.addEventListener('pointermove', move);
  t.face.addEventListener('lostpointercapture', end, { once: true });
}

// --- one of them, large ---
const big = $('big');
const item = (id) => b?.items.find((x) => x.id === id);
/** Where the large one stands: as large as its shape and the room allow, to the left of what is told about it. */
function stand() {
  const x = item(open), { clientWidth: W, clientHeight: H } = $('frame'), r = x.w > 0 && x.h > 0 ? x.w / x.h : 1.4, w = Math.min(W, H * r), h = w / r;
  const at = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  Object.assign(big.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${w}px`, height: `${h}px` });
  return at;
}
const link = (words, how, on) => (on ? el('button', { textContent: words, title: { author: 'Their page', licence: 'What it allows', page: 'Its page in your browser' }[how], onclick: () => act(how, { id: open }) }) : words);
function tell(x) {
  $('one-title').textContent = x.title;
  $('one-about').textContent = x.about || '';
  $('credit').replaceChildren(...[['By', link(x.author, 'author', x.links?.author)], ['Licence', link(x.licence, 'licence', x.links?.licence)], ['From', link(x.from, 'page', true)]].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', {}, v)]));
  const pin = $('does').querySelector('[data-do="pin"]');
  pin.setAttribute('aria-pressed', String(!!x.pinned));
  pin.querySelector('span').textContent = x.pinned ? 'Pinned' : 'Pin';
}
/** From its place on the wall to large and back: it grows out of the very picture that was pressed. */
function flight(id) {
  const t = tiles.get(id);
  if (!t || calm()) return null;
  const a = t.face.getBoundingClientRect(), z = big.getBoundingClientRect(), k = Math.max(a.width / z.width, a.height / z.height), cx = a.left + a.width / 2 - (z.left + z.width / 2), cy = a.top + a.height / 2 - (z.top + z.height / 2);
  const sx = Math.max(0, (1 - a.width / (z.width * k)) / 2) * 100, sy = Math.max(0, (1 - a.height / (z.height * k)) / 2) * 100;
  return { transform: `translate(${cx}px, ${cy}px) scale(${k})`, clipPath: `inset(${sy}% ${sx}% round ${12 / k}px)` };
}
const REST = { transform: 'none', clipPath: 'inset(0% 0% round 16px)' };
function show(id, { quiet = false } = {}) {
  const x = item(id);
  if (!x || !images.has(id)) return;
  const first = !open, before = open;
  open = id;
  big.src = full.get(id) || images.get(id);
  big.alt = x.about || x.title;
  $('one').hidden = false;
  tell(x);
  stand();
  board.classList.add('one');
  if (first) {
    const from = flight(id);
    if (from) play(big, [from, REST], { time: TIME.scene + 40 });
    arrive($('facts'), { x: 16, y: 0, time: TIME.scene, delay: 60 });
    ($('one').contains(document.activeElement) ? null : $('back'))?.focus({ preventScroll: true });
  } else {
    const way = Math.sign(b.items.findIndex((y) => y.id === id) - b.items.findIndex((y) => y.id === before)) || 1;
    arrive(big, { x: way * 28, y: 0 });
    arrive($('facts'), { y: 6, time: TIME.quick });
  }
  send('large', { id });
  if (!quiet) act('opened', { id });
}
function shut({ quiet = false } = {}) {
  if (!open) return;
  const id = open, to = flight(id);
  open = null;
  board.classList.remove('one');
  const end = () => { if (!open) $('one').hidden = true; };
  if (to) play($('facts'), [{ opacity: 1 }, { opacity: 0 }], { time: TIME.quick }), play(big, [REST, to], { time: TIME.move, curve: 'cubic-bezier(0.4, 0, 0.2, 1)' }).then(end);
  else end();
  focus(id);
  if (!quiet) act('closed');
}
const step = (by) => { const all = places.map((p) => b.items[p.i]).filter((x) => images.has(x.id)), i = all.findIndex((x) => x.id === open); if (i >= 0) show(all[(i + by + all.length) % all.length].id); };
big.onclick = () => shut();
for (const t of document.querySelectorAll('.turn')) t.onclick = () => step(Number(t.dataset.step));

// --- keys and buttons ---
const waits = new Set();
function wait(how, on) {
  on ? waits.add(how) : waits.delete(how);
  document.querySelector(`#head [data-do="${how}"]`)?.classList.toggle('waits', on);
}
board.addEventListener('click', (e) => {
  const how = e.target.closest('[data-do]')?.dataset.do, kind = e.target.closest('[data-kind]')?.dataset.kind;
  if (kind !== undefined) return pick(kind);
  if (!how || waits.has(how)) return;
  if (how === 'back') return shut();
  if (['more', 'save', 'document'].includes(how)) wait(how, true), setTimeout(wait, how === 'more' ? 6000 : 30e3, how, false);
  if (['more', 'like'].includes(how) && open) shut();
  const id = open || (how === 'like' ? at : undefined);
  act(how, ['more', 'save', 'document', 'close'].includes(how) ? {} : { id });
});
const slide = marker($('kinds'));
function kinds(kind) {
  for (const k of $('kinds').querySelectorAll('button')) { const on = k.dataset.kind === kind; k.setAttribute('aria-checked', String(on)); k.tabIndex = on ? 0 : -1; }
  slide();
}
const pick = (kind) => (kinds(kind), act('only', { kind }));
$('kinds').addEventListener('keydown', (e) => {
  const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = [...$('kinds').querySelectorAll('button')];
  if (!by) return;
  e.preventDefault(), e.stopPropagation();
  const to = all[(all.indexOf(document.activeElement) + by + all.length) % all.length];
  to.focus();
  pick(to.dataset.kind);
});
const WAYS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return e.preventDefault(), e.stopPropagation(), open ? shut() : act('close');
  if (e.ctrlKey || e.altKey || e.metaKey || !b) return;
  const way = WAYS[e.key], t = document.activeElement?.closest?.('.pic');
  if (open) {
    if (way?.[0]) e.preventDefault(), step(way[0]);
    else if (/^p$/i.test(e.key)) act('pin', { id: open });
    else if (e.key === 'Delete') act('drop', { id: open });
    return;
  }
  if (!t) return;
  const i = b.items.indexOf(t.x);
  if (way && e.shiftKey) {
    // With Shift the picture itself goes.
    e.preventDefault();
    const to = next(places, places.findIndex((p) => p.i === i), way);
    if (to !== i) act('order', { id: t.x.id, to }), setTimeout(focus, 30, t.x.id);
  } else if (way) e.preventDefault(), focus(b.items[next(places, places.findIndex((p) => p.i === i), way)].id);
  else if (/^p$/i.test(e.key)) act('pin', { id: t.x.id });
  else if (e.key === 'Delete') {
    const after = b.items[i + 1] || b.items[i - 1];
    act('drop', { id: t.x.id });
    if (after) setTimeout(focus, 30, after.id);
  } else if (e.key === 'Home') focus(b.items[places[0].i].id);
  else if (e.key === 'End') focus(b.items[places.at(-1).i].id);
}, true);

// --- what the main process says ---
function take(now) {
  const same = b && b.board === now.board;
  b = { ...now, told: same ? b.told : 0 };
  $('title').textContent = b.title;
  if ($('line').textContent !== b.line) $('line').textContent = b.line;
  board.classList.toggle('busy', !!b.busy && b.items.length > 0);
  kinds(b.kind || '');
  // The pictures of what is no longer there go, or they would pile up.
  const here = new Set(b.items.map((x) => x.id));
  for (const m of [images, full]) for (const id of m.keys()) if (!here.has(id)) m.delete(id);
}
bobApi.on('refs:show', (s) => {
  const was = !!b && !board.classList.contains('away');
  if (open) shut({ quiet: true });
  $('wall').replaceChildren();
  tiles.clear();
  seat.at = was ? seat.at : s.seat || null;
  take(s);
  board.hidden = false;
  if (!was) board.classList.add('away');
  put(seat.rect(), { still: true });
  slide({ time: 0 });
  board.offsetWidth; // the start of its way in
  board.classList.remove('away');
  for (const p of places) { const t = $('wall').children[p.i]; if (t) arrive(t, { y: 14, scale: 0.985, time: TIME.scene, delay: 60 + p.i * 26 }); }
});
bobApi.on('refs:set', (s) => {
  if (!b || board.hidden) return;
  const blank = !b.items.length;
  take(s);
  wait('more', false);
  hang({ enter: blank || s.fresh });
  if (open) item(open) ? tell(item(open)) : shut({ quiet: true });
});
bobApi.on('refs:pic', ({ id, image, large }) => {
  if (large) {
    full.set(id, image);
    if (open !== id) return;
    // The sharp one lies down on the soft one: no blink in between.
    const sharp = new Image();
    sharp.src = image;
    return void sharp.decode().then(() => open === id && (big.src = image), () => {});
  }
  images.set(id, image);
  const t = tiles.get(id);
  if (t) dress(t, t.x, t.n);
});
bobApi.on('refs:open', ({ id }) => (id ? show(id, { quiet: true }) : shut({ quiet: true })));
bobApi.on('refs:busy', (on) => (board.classList.toggle('busy', on), on || wait('more', false)));
bobApi.on('refs:close', () => {
  board.classList.add('away');
  setTimeout(() => {
    if (!board.classList.contains('away')) return;
    if (open) shut({ quiet: true });
    board.hidden = true;
    b = geo = null;
    $('wall').replaceChildren();
    for (const m of [tiles, images, full]) m.clear();
    send('gone');
  }, calm() ? 20 : 320);
});
bobApi.on('refs:shoot', async ({ job, credits }) => {
  try {
    const items = b.items.slice(0, credits.length).map((x) => ({ ...x, src: full.get(x.id) || images.get(x.id) }));
    send('made', { job, data: await shoot({ title: b.title, items, credits }) });
  } catch (e) {
    send('made', { job, error: `the board could not be drawn: ${e.message}` });
  }
});
bobApi.on('refs:done', ({ name }) => wait(name, false));
bobApi.on('settings', (s) => applyTheme(s.accent, s.look));
onEase(() => b && fit({ still: true }));
send('ready');
