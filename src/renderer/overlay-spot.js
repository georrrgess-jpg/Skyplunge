// "Show me how": a soft light on the one thing to press, a card beside it that says what to do
// and how far along they are, and a pointer that glides there and shows the click. Once they have
// done it the light turns green, goes out, and comes up on the next thing. The screen underneath stays usable.
//
// It is told { op: 'spot', ... } with one of
//   n, total, act, label, x, y, w, h   a new step. act: click double right type press look; text: what to type; keys: what to press
//   total                              how many there are, once that is known
//   move: true, x, y, w, h             the thing has moved
//   done / miss / again: true          they did it, they clicked beside it, show it once more
//   ways / late                        how to go on without doing it, and the same once nothing has happened for a while
//   end: true, count                   all of it is done
//   off: true                          away with it
// Everything moves for a moment and then stands still: a light that never rests would have the
// whole screen put together again for every frame.
import { calm, ease, onEase } from './ease.js';
import { bow, cardBeside, lightOn } from './overlay-place.js';
import { MOVE, TIME, renew, swapText } from './motion.js';
import { sheet } from './sheet.js';

const style = document.createElement('style');
style.textContent = `
@property --turn { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
.guide { position: fixed; opacity: 0; pointer-events: none; }
.guide.on { opacity: 1; }
:is(#veil, .veil) { z-index: 3; box-shadow: 0 0 1px 200vmax rgba(8, 8, 15, 0.56); transition: opacity var(--d-scene) var(--out); }
:root[data-look='light'] :is(#veil, .veil) { box-shadow: 0 0 1px 200vmax rgba(22, 20, 30, 0.44); }
#veil.gone { opacity: 0; }

/* The ring: his three colours all the way round, between two hairs of white, with their light falling outwards */
#spot { z-index: 4; transition: opacity var(--d-move) var(--out); }
#spot i { position: absolute; inset: 0; border-radius: inherit; }
#spot .halo { box-shadow: 0 0 0 1px rgba(255,255,255,.65), 0 0 0 2px rgba(0,0,0,.24), 0 0 16px 2px color-mix(in srgb, var(--bob) 42%, transparent), 0 0 38px 6px color-mix(in srgb, var(--bob-2) 22%, transparent); }
#spot .ring { padding: 3.5px; background: conic-gradient(from -50deg, var(--bob), var(--bob-2) 26%, var(--bob-3) 50%, var(--bob-2) 74%, var(--bob)); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
#spot .edge2 { inset: 3.5px; border-radius: calc(var(--r) - 3.5px); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.78); }
#spot .glint { padding: 3.5px; background: conic-gradient(from var(--turn), transparent 0 58%, rgba(255, 255, 255, 0.95) 88%, transparent 89%); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); opacity: 0; }
#spot .wave { border: 2px solid var(--bob); opacity: 0; }
/* It closes in on the thing like the ring of a lens */
#spot.fresh i { animation: closein var(--d-scene) var(--out) backwards; }
@keyframes closein { from { transform: scale(calc(1 + 90 / var(--w)), calc(1 + 90 / var(--h))); opacity: 0; } }
#spot.show .glint { animation: turn 1.2s var(--glide) .18s; }
@keyframes turn { from { --turn: 0deg; opacity: 0; } 14% { opacity: 1; } 85% { opacity: 1; } to { --turn: 400deg; opacity: 0; } }
#spot.tap .wave { animation: wave 0.85s var(--glide); }
@keyframes wave { 0% { opacity: 0; transform: none; } 12% { opacity: 0.95; } 100% { opacity: 0; transform: scale(calc(1 + 44 / var(--w)), calc(1 + 44 / var(--h))); } }
/* Done: all of it turns green, and a wave of it runs out */
#spot.done .ring { background: var(--yes); }
#spot.done .halo { box-shadow: 0 0 0 1px white, 0 0 18px 3px color-mix(in srgb, var(--yes) 48%, transparent); }
#spot.done .wave { border-color: var(--yes); animation: wave 0.7s var(--glide); }
.guide { --yes: var(--mint); }

/* An opaque surface keeps the instruction legible over busy windows. */
#note {
  --ground: var(--ink-2); --ground-2: var(--ink-2); --tone: var(--tint);
  z-index: 5; width: max-content; max-width: min(calc(420px * var(--text)), calc(100vw - 32px)); min-width: min(282px, calc(100vw - 32px));
  padding: 17px 18px 14px; border-radius: 19px; color: var(--cream);
  isolation: isolate; letter-spacing: -0.011em; transition: opacity var(--d-move) var(--out);
}
/* Its look lies on a sheet of its own, which grows and shrinks while the words stand still (sheet.js). */
#note .sheet-glass { position: absolute; z-index: -1; inset: 0; border-radius: inherit; background: var(--ground); box-shadow: var(--lift), 0 0 0 1px var(--line-2); transform-origin: 0 0; }
#note > .parting { position: absolute; } /* the card itself travels, and what leaves goes with it */
#note.fresh { animation: rise var(--d-scene) var(--out) 0.09s backwards; }
@keyframes rise { from { opacity: 0; transform: translate(var(--fx, 0), var(--fy, 12px)) scale(0.96); } }
#note .beak { position: absolute; width: 17px; height: 17px; margin: -8.5px; background: var(--ground); transform: rotate(45deg); transition: opacity var(--d-quick); }
#note[data-side='below'] .beak { clip-path: polygon(0 0, 112% 0, 0 112%); top: 1px; border-top-left-radius: 5px; box-shadow: inset 1px 1px 0 color-mix(in srgb, var(--cream) 22%, transparent); }
#note[data-side='above'] .beak { clip-path: polygon(100% 100%, -12% 100%, 100% -12%); top: calc(100% - 1px); background: var(--ground-2); border-bottom-right-radius: 5px; box-shadow: inset -1px -1px 0 color-mix(in srgb, var(--cream) 12%, transparent); }
#note[data-side='right'] .beak { clip-path: polygon(0 100%, 0 -12%, 112% 100%); left: 1px; border-bottom-left-radius: 5px; box-shadow: inset 1px -1px 0 color-mix(in srgb, var(--cream) 14%, transparent); }
#note[data-side='left'] .beak { clip-path: polygon(100% 0, 100% 112%, -12% 0); left: calc(100% - 1px); border-top-right-radius: 5px; box-shadow: inset -1px 1px 0 color-mix(in srgb, var(--cream) 14%, transparent); }
#note[data-side='in'] .beak, #note[data-side='alone'] .beak { display: none; }
#note.end .beak { opacity: 0; }
#note .row { position: relative; display: flex; align-items: center; gap: 13px; }
#note .sign {
  position: relative; flex: none; align-self: flex-start; width: 44px; height: 44px; border-radius: 13px;
  color: var(--tone); background: color-mix(in srgb, var(--bob) 13%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--bob) 28%, transparent);
}
#note .sign svg { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 2.3; stroke-linecap: round; stroke-linejoin: round; }
#note .sign .lit { fill: currentColor; stroke: none; }
#note .sign .dim { opacity: 0.55; }
#note.tap .lit { animation: lit 0.42s ease-out; }
#note.tap.twice .lit { animation: lit 0.24s ease-out 2; }
@keyframes lit { 0% { opacity: 1; } 35% { opacity: 0.15; } 100% { opacity: 1; } }
#note .say { min-width: 0; }
#note small { display: flex; align-items: center; gap: .6em; flex-wrap: wrap; min-height: 1.35em; margin-bottom: 3px; color: var(--dust); font-size: var(--t-2); font-weight: 550; line-height: 1.35; letter-spacing: 0; font-variant-numeric: tabular-nums; }
#note small em { font-style: normal; font-weight: 670; color: var(--tone); }
#note small b { font-weight: inherit; }
#note small em:not(:only-child)::before { content: ''; display: inline-block; height: .85em; margin-right: .6em; border-left: 1px solid var(--edge); vertical-align: -.045em; }
#note.miss small { color: var(--amber); }
#note span { display: block; font-weight: 610; line-height: 1.34; overflow-wrap: anywhere; text-wrap: pretty; }
/* What to type, as it will stand there, and the keys to press */
#note .what { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin: 9px 0 1px; }
#note .what:empty { display: none; }
#note .what q { quotes: none; max-width: 100%; padding: 6px 11px 7px; border-radius: 10px; background: var(--fill-2); box-shadow: inset 0 0 0 1px var(--line-2); font-size: var(--t-3); font-weight: 560; line-height: 1.35; overflow-wrap: anywhere; white-space: pre-wrap; }
#note .what q::after { content: ''; display: inline-block; width: 2px; height: 1.05em; margin: 0 0 -0.17em 3px; border-radius: 2px; background: var(--bob); }
#note kbd {
  display: grid; place-items: center; min-width: calc(36px * var(--text)); min-height: calc(35px * var(--text)); max-width: 100%; overflow-wrap: anywhere;
  padding: 0 10px 2px; border-radius: var(--r-1); background: var(--fill-2); box-shadow: inset 0 0 0 1px var(--line-2), inset 0 -3px 0 var(--line-2);
  color: var(--cream); font: 640 var(--t-3) var(--round);
}
#note.tap kbd { animation: key 0.36s ease-out; }
@keyframes key { 40% { transform: translateY(2px) scale(0.97); } }
#note .plus { font-style: normal; color: var(--dust); font-size: var(--t-3); font-weight: 600; }
/* Completed steps, the taller current step and those left to do. */
#note .road { display: flex; align-items: center; gap: 5px; margin-top: 15px; height: 6px; }
#note .road:empty { display: none; }
#note .road i { --ground: var(--fill-3); --ground-shade: none; flex: 1; height: 4px; border-radius: 4px; }
#note .road i::before { transition: background-color var(--d-move) var(--out); }
#note .road i.now { height: 6px; --ground: var(--bob); }
#note .road i.past { --ground: var(--yes); }
#note .ways { margin-top: 11px; color: var(--dust); font-size: var(--t-2); font-weight: 500; line-height: 1.42; overflow-wrap: anywhere; }
#note .road:empty + .ways { padding-top: 11px; margin-top: 14px; border-top: 1px solid var(--line); }
#note.late .ways { color: var(--cream); font-weight: var(--w-2); }
#note.done .ways { visibility: hidden; }
#note.end .ways { display: none; }
#note.done { --tone: var(--yes); }
#note.done .sign { background: color-mix(in srgb, var(--yes) 13%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--yes) 30%, transparent); animation: yes .32s var(--spring); }
#note.done .sign svg { stroke-width: 3.4; }
#note.done .sign path { stroke-dasharray: 1; animation: draw .29s .04s ease-out backwards; }
@keyframes yes { 30% { transform: scale(.88); } }
@keyframes draw { from { stroke-dashoffset: 1; } }

/* At larger type sizes, leave the whole width to keyboard chords and typed text. */
@media (max-width: 480px) {
  #note { padding: 14px 15px 12px; }
  #note .row { gap: 10px; }
  #note .sign { width: 38px; height: 38px; }
  #note .what { margin-left: -48px; }
  :root[data-text='large'] #note .sign { display: none; }
  :root[data-text='large'] #note .what { margin-left: 0; }
}
:root[data-contrast='high'] #note { --tone: var(--cream); }
:root[data-contrast='high'] #note .sheet-glass { box-shadow: 0 0 0 2px var(--cream), 0 0 0 4px var(--ink); }
:root[data-contrast='high'] #note :is(small, .ways, .plus) { color: var(--cream); }
:root[data-contrast='high'] #note :is(.what q, kbd, .sign) { box-shadow: inset 0 0 0 2px var(--cream); }
:root[data-contrast='high'] #note .road i.now { --ground: var(--cream); }
/* Seen on every program, dark or light: one ring in white and one in black */
:root[data-contrast='high'] #spot .ring { padding: 4px; background: #fff; }
:root[data-contrast='high'] #spot .halo { box-shadow: 0 0 0 4px #000, 0 0 0 6px #fff; }
:root[data-contrast='high'] #spot :is(.glint, .edge2) { display: none; }
#hand { left: 0; top: 0; z-index: 6; width: 44px; height: 44px; filter: drop-shadow(0 1px 1px rgba(6, 7, 12, 0.4)) drop-shadow(0 6px 10px rgba(6, 7, 12, 0.5)); }
#hand svg { width: 44px; height: 44px; margin: -5px 0 0 -5px; }
#tap { left: 0; top: 0; z-index: 5; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%; border: 2.5px solid #fff; box-shadow: 0 0 0 1.5px var(--bob-2), inset 0 0 14px color-mix(in srgb, var(--bob) 70%, transparent); }
.still .guide, .still .guide *, :root[data-motion='less'] :is(.guide, .guide *) { animation: none !important; transition: none !important; }`;
document.head.append(style);

// The signs, on a field of 48: a mouse with the button lit that is meant, a keyboard, an eye for "look here", a tick.
const MOUSE = '<rect x="15" y="10" width="18" height="28" rx="9"/><path class="dim" d="M24 10.500v10.500M15.500 21h17"/>';
const SIGNS = {
  click: `<path class="lit" d="M23 11.200v8.800h-6.900v-1a7.900 7.900 0 0 1 6.900-7.800z"/>${MOUSE}`,
  right: `<path class="lit" d="M25 11.200v8.800h6.900v-1a7.900 7.900 0 0 0-6.900-7.800z"/>${MOUSE}`,
  type: '<rect x="9.500" y="15" width="29" height="18" rx="4.500"/><path d="M15 20.500h.01M20 20.500h.01M25 20.500h.01M30 20.500h.01M33.500 20.500h.01M15 24.500h.01M20 24.500h.01M25 24.500h.01M30 24.500h.01M33.500 24.500h.01"/><path class="bar" d="M18.500 28.700h11"/>',
  look: '<path d="M10.500 24S15.500 15.500 24 15.500 37.500 24 37.500 24 32.500 32.500 24 32.500 10.500 24 10.500 24z"/><circle class="lit" cx="24" cy="24" r="4.300"/>',
  done: '<path pathLength="1" d="M15.500 24.800l6 6 11.500-13"/>',
};
SIGNS.double = `${SIGNS.click}<path d="M10.500 13.500 8 11M9.500 18.500H6.200"/>`;
SIGNS.press = SIGNS.type;
const KINDS = { click: 'Click', double: 'Double-click', right: 'Right-click', type: 'Type', press: 'Press', look: 'Look here' };
const KEYS = { ctrl: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', enter: 'Enter', tab: 'Tab', esc: 'Esc', escape: 'Esc', space: 'Space', backspace: 'Backspace', delete: 'Del', del: 'Del', insert: 'Ins', pageup: 'Page Up', pagedown: 'Page Down', printscreen: 'Prt Sc', up: '↑', down: '↓', left: '←', right: '→', plus: '+' };
const keyName = (k) => KEYS[k] || (k.length === 1 || /^f\d+$/.test(k) ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));

const el = (tag, cls = '', ...kids) => {
  const e = Object.assign(document.createElement(tag), { className: cls });
  e.append(...kids);
  return e;
};
const quiet = () => calm() || document.body.classList.contains('still');

let ui = null; // the elements, once there was something to show
let step = null; // the one that is shown: what was told, and `light`, where it is lit
let tip = null; // where the pointer was last
let timers = [];

const later = (fn, ms) => timers.push(setTimeout(fn, ms));
/** Whatever was still to come does not. The pointer goes out from where it is; @returns where that was, when it was seen */
const settle = () => {
  timers.forEach(clearTimeout);
  timers = [];
  let at = null;
  for (const e of ui ? [ui.hand, ui.tap] : []) {
    const all = e.getAnimations(), { transform, opacity } = getComputedStyle(e);
    all.forEach((a) => a.cancel());
    if (!all.length || Number(opacity) < 0.05 || quiet()) continue;
    e.animate([{ transform, opacity }, { transform, opacity: 0 }], { duration: TIME.quick });
    if (e === ui.hand) at = { x: new DOMMatrix(transform).e, y: new DOMMatrix(transform).f, o: Number(opacity) };
  }
  return at;
};
/** Plays an animation of the style sheet from its beginning. */
const replay = (e, ...names) => {
  e.classList.remove(...names);
  void e.offsetWidth;
  e.classList.add(...names);
};

function build() {
  const part = (cls) => el('i', cls);
  const veil = el('div', 'guide'), spot = el('div', 'guide', part('halo'), part('ring'), part('edge2'), part('glint'), part('wave'));
  const beak = part('beak'), sign = el('div', 'sign'), small = el('small'), words = el('span'), what = el('div', 'what'), road = el('div', 'road'), ways = el('div', 'ways');
  const note = el('div', 'guide', beak, el('div', 'row', sign, el('div', 'say', small, words, what)), road, ways);
  const hand = el('div', 'guide', document.querySelector('#cursor svg').cloneNode(true)), tap = el('div', 'guide');
  Object.assign(veil, { id: 'veil' });
  Object.assign(spot, { id: 'spot' });
  Object.assign(note, { id: 'note' });
  note.setAttribute('role', 'status');
  note.setAttribute('aria-atomic', 'true');
  road.setAttribute('aria-hidden', 'true');
  Object.assign(hand, { id: 'hand' });
  Object.assign(tap, { id: 'tap' });
  document.body.append(veil, spot, note, tap, hand);
  // The card goes to its next place and takes its next size in one, and what it says changes in it.
  const card = sheet(note, { moves: true, typed: false, free: (e) => e === beak, rows: () => [sign, small, words, what, road, ...road.children, ways], frame: (e) => e === road });
  ui = { veil, spot, note, beak, sign, small, words, what, road, ways, hand, tap, card };
}

const GLIDE = { duration: MOVE.time, easing: MOVE.curve };
const middle = (e) => {
  const b = e.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
};
/** Only the picture of a thing moves, never its place: it stands at the end of its way at once and is drawn from where it was.
    The dark around the light is as large as the screen, so it does not move at all. It fades from one place to the next. */
function glide(fn) {
  if (quiet()) return write(fn);
  const { veil, spot } = ui, was = middle(spot), old = veil.cloneNode();
  [spot, veil].forEach((e) => e.getAnimations().forEach((a) => a.id === 'way' && a.cancel()));
  write(fn);
  const clip = (k) => Math.max(0.6, Math.min(1.6, k)); // a ring that is pulled any longer has thick sides
  const now = middle(spot), dx = was.x - now.x, dy = was.y - now.y;
  if (now.w && was.w && (Math.abs(dx) >= 1 || Math.abs(dy) >= 1)) spot.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${clip(was.w / now.w)}, ${clip(was.h / now.h)})` }, { transform: 'none' }], { ...GLIDE, id: 'way' });
  if (!veil.classList.contains('on') || (old.style.left === veil.style.left && old.style.top === veil.style.top && old.style.width === veil.style.width)) return;
  old.removeAttribute('id');
  old.className = 'guide veil';
  veil.before(old);
  const turn = { duration: GLIDE.duration, easing: 'linear' }; // the light goes on where the ring is going once it is nearly there
  veil.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1, offset: 0.9 }, { opacity: 1 }], { ...turn, id: 'way' });
  old.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0, offset: 0.9 }, { opacity: 0 }], turn).onfinish = () => old.remove();
}

/** Whatever changes in the card or its size. The point at its side goes along its edge, or comes up at another one. */
function write(fn) {
  const { note, beak, card } = ui, was = { side: note.dataset.side, x: beak.offsetLeft, y: beak.offsetTop, seen: beak.offsetWidth > 0 };
  if (quiet()) return fn(), card.begin();
  card.soft(fn);
  if (!was.seen || !beak.offsetWidth) return;
  const dx = was.x - beak.offsetLeft, dy = was.y - beak.offsetTop;
  if (was.side !== note.dataset.side) beak.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], GLIDE);
  else if (Math.abs(dx) + Math.abs(dy) > 1) beak.animate([{ transform: `translate(${dx}px, ${dy}px) rotate(45deg)` }, { transform: 'rotate(45deg)' }], GLIDE);
}

const box = (e, r, by = 0) => Object.assign(e.style, { left: `${r.x - by}px`, top: `${r.y - by}px`, width: `${r.w + by * 2}px`, height: `${r.h + by * 2}px`, borderRadius: `${r.r + by}px` });

function place() {
  const { veil, spot, note, beak } = ui, c = { w: note.offsetWidth, h: note.offsetHeight }, room = { w: innerWidth, h: innerHeight, bar: 44 + 80 * ease().text, half: 280 * ease().text }; // the bar holds the buttons of the guide
  if (!step.light) {
    note.dataset.side = 'alone';
    const y = Math.max(16, Math.min(room.h - c.h - 16, Math.round(room.h * 0.74 - c.h / 2)));
    Object.assign(note.style, { left: `${(room.w - c.w) / 2}px`, top: `${y}px` });
    return;
  }
  const r = step.light, at = cardBeside(r, c, room), flat = at.side === 'below' || at.side === 'above';
  box(veil, r, -1.5); // its edge lies under the ring
  box(spot, r);
  spot.style.setProperty('--r', `${r.r}px`);
  spot.style.setProperty('--w', Math.max(30, r.w));
  spot.style.setProperty('--h', Math.max(24, r.h));
  note.dataset.side = at.side;
  // When no side has room, a large-font card still has to fit on the display.
  const top = at.side === 'in' ? Math.max(16, Math.min(at.y, room.h - c.h - 16)) : at.y;
  Object.assign(note.style, { left: `${at.x}px`, top: `${top}px` });
  Object.assign(beak.style, { left: flat ? `${at.beak}px` : '', top: flat ? '' : `${at.beak}px` });
  const away = { below: [0, 14], above: [0, -14], right: [14, 0], left: [-14, 0], in: [0, 14] }[at.side];
  note.style.setProperty('--fx', `${away[0]}px`);
  note.style.setProperty('--fy', `${away[1]}px`);
}

/** The sign for what to do. The same one just stays. */
function draw(act) {
  const { sign } = ui;
  if (sign.dataset.act === act) return;
  sign.dataset.act = act;
  const box = el('div');
  box.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${SIGNS[act]}</svg>`;
  renew(sign, [box.firstChild]);
}

/** "Step 2 of 5", and its road. How many there are may turn out only while the first ones are shown. */
function count() {
  const { small, road } = ui, { n, total } = step, kind = KINDS[step.act] || KINDS.click;
  swapText(small, [...(n > 1 || total > 1 ? [el('b', '', `Step ${n}${total ? ` of ${total}` : ''}`)] : []), el('em', '', kind)], { still: !ui.note.classList.contains('on') });
  const many = total > 1 && total <= 12 ? total : 0;
  while (road.children.length > many) road.lastChild.remove();
  while (road.children.length < many) road.append(el('i'));
  [...road.children].forEach((i, k) => (i.className = `ground ${k < n - 1 ? 'past' : k === n - 1 ? 'now' : ''}`));
}

/** The pointer glides there in a bow and shows the click, once or twice. */
function point(times = 2) {
  const { hand, tap, spot, note } = ui, seen = settle();
  const beat = () => {
    replay(note, 'tap');
    if (step?.light) replay(spot, 'tap');
  };
  if (!step.light || step.act === 'look') {
    if (!quiet()) for (let i = 0; i < times; i++) later(beat, 700 + i * 1500);
    return hints();
  }
  const r = step.light, to = { x: r.x + r.w * (r.w > 260 ? 0.5 : 0.66), y: r.y + r.h * (r.h > 160 ? 0.5 : 0.66) }, from = seen || tip || { x: innerWidth / 2, y: Math.max(innerHeight * 0.62, 120) };
  tip = to;
  if (quiet()) return;
  const long = Math.hypot(to.x - from.x, to.y - from.y), go = Math.min(1050, 420 + long * 0.55), CLICK = 1150, twice = step.act === 'double';
  const at = (q, k = 1) => `translate(${q.x}px, ${q.y}px) scale(${k})`, all = go + times * CLICK + 260, frames = [{ transform: at(from), opacity: seen?.o || 0, offset: 0 }];
  bow(from, to).forEach((q, i, l) => {
    const t = i / (l.length - 1), eased = t < 0.5 ? (t * 2) ** (1 / 2.4) / 2 : 1 - ((1 - t) * 2) ** (1 / 2.4) / 2; // slow at both ends
    frames.push({ transform: at(q), opacity: Math.min(1, Math.max(seen?.o || 0, eased * 6)), offset: Math.min(1, (40 + eased * (go - 40)) / all) });
  });
  for (let i = 0; i < times; i++) {
    for (const k of twice ? [0, 190] : [0]) {
      const t = go + 130 + i * CLICK + k;
      frames.push({ transform: at(to), opacity: 1, offset: t / all }, { transform: at(to, 0.8), opacity: 1, offset: (t + 75) / all }, { transform: at(to), opacity: 1, offset: (t + 180) / all });
      later(() => {
        tap.animate([{ transform: `${at(to, 0.2)}`, opacity: 1 }, { opacity: 0.75, offset: 0.5 }, { transform: at(to), opacity: 0 }], { duration: 460, easing: MOVE.curve });
        if (!k) beat();
      }, t + 60);
    }
  }
  const end = frames.at(-1).offset;
  frames.push({ transform: at(to), opacity: 1, offset: Math.min(0.999, Math.max(end, 1 - 260 / all)) }, { transform: at(to), opacity: 0, offset: 1 });
  hand.animate(frames, { duration: all });
  hints();
}

/** Nothing happens for a while: it is shown once more, and later a last time. */
function hints() {
  if (quiet() || step.hinted > 1) return;
  later(() => {
    step.hinted = (step.hinted || 0) + 1;
    again(1);
  }, step.hinted ? 21000 : 13000);
}

/** The same once more, from close by. */
function again(times = 2) {
  if (step.light) replay(ui.spot, 'show');
  tip = tip && { x: tip.x + 90, y: tip.y + 70 };
  point(times);
}

function off() {
  if (!ui) return;
  settle();
  for (const e of [ui.veil, ui.spot, ui.note]) e.classList.remove('on');
  ui.note.setAttribute('aria-hidden', 'true');
  step = tip = null;
}

function show(s, size) {
  const { veil, spot, note, words, what } = ui;
  const has = [s.x, s.y, s.w, s.h].every(Number.isFinite), act = KINDS[s.act] ? s.act : 'click', first = !step || step.over === 'end', unlit = first || !step.light;
  step = { ...s, act, light: has ? lightOn(s, { w: innerWidth, h: innerHeight }) : null };
  note.classList.remove('done', 'end', 'miss', 'tap', 'fresh');
  note.removeAttribute('aria-hidden');
  note.classList.toggle('twice', act === 'double');
  spot.classList.remove('done', 'tap', 'show', 'fresh');
  veil.classList.remove('gone');
  const say = () => {
    draw(act);
    swapText(words, s.label || { type: 'Type here', press: 'Press this', look: 'Here it is', double: 'Double-click here', right: 'Right-click here' }[act] || 'Click here', { still: first });
    words.style.fontSize = `calc(${Math.max(15, Math.min(26, size * 0.82))}px * var(--text))`;
    renew(what, (s.text ? [el('q', '', s.text)] : (s.keys || []).flatMap((k, i) => [...(i ? [el('i', 'plus', '+')] : []), el('kbd', '', keyName(k))])));
    swapText(ui.ways, s.ways || 'Say next, back or stop', { still: first });
    note.classList.remove('late');
    if (first) ui.road.replaceChildren();
    count();
    place();
  };
  if (first) ui.card.hide(), say();
  else glide(say);
  veil.classList.toggle('on', has);
  spot.classList.toggle('on', has);
  note.classList.add('on');
  if (unlit && has) replay(spot, 'fresh');
  if (first) replay(note, 'fresh'), ui.card.show();
  spot.classList.add('show');
  point();
}

/** They did it. The light goes out soon after, so that what came up can be seen; the card waits for the next step. */
function done() {
  const { veil, spot, note, sign, road } = ui;
  settle();
  step.over = 'done';
  note.classList.remove('miss', 'tap');
  spot.classList.remove('tap', 'fresh');
  spot.classList.add('done');
  write(() => {
    note.classList.add('done');
    draw('done');
    road.children[step.n - 1]?.setAttribute('class', 'ground past');
  });
  later(() => veil.classList.add('gone'), 420); // not at all when the next step comes at once
  later(() => spot.classList.remove('on'), 620);
}

function end(s) {
  const { note, small, words, what, road } = ui;
  if (!step) return;
  if (step.over !== 'done') done();
  step.over = 'end';
  const n = s.count || step.n;
  write(() => {
    swapText(small, n > 1 ? `All ${n} steps` : 'Step by step');
    swapText(words, 'That’s it. Well done.');
    what.replaceChildren();
    for (const i of road.children) i.className = 'ground past';
    note.classList.add('end');
    place();
  });
  later(off, 2600);
}

export function clearSpot() {
  if (step) off();
}

export function showSpot(s, size = 21) {
  if (s.off) return off();
  if (!ui) build();
  if (s.end) return end(s);
  if (s.n) return show(s, size);
  if (!step || step.over) return;
  if (s.done) done();
  else if (s.late) write(() => (swapText(ui.ways, s.late), ui.note.classList.add('late'), place()));
  else if (s.miss) {
    write(() => (ui.note.classList.add('miss'), swapText(ui.small, 'Not quite. It’s this one'), place()));
    again(1);
    later(() => step && !step.over && write(() => (ui.note.classList.remove('miss'), count(), place())), 3200);
  } else if (s.again) again(); else if (s.move && [s.x, s.y, s.w, s.h].every(Number.isFinite)) {
    Object.assign(step, { x: s.x, y: s.y, w: s.w, h: s.h, light: lightOn(s, { w: innerWidth, h: innerHeight }) });
    settle();
    tip = null;
    glide(place);
    hints();
  } else if (s.total) {
    step.total = s.total;
    write(() => (count(), place()));
  }
}

export function restyleSpot() {
  if (!step) return;
  if (quiet()) {
    // A live change to reduced motion should stop the pointer as well as CSS.
    // Keep the dismissal timers of the final card.
    if (!step.over) {
      settle();
      if (ui.note.classList.contains('miss')) {
        ui.note.classList.remove('miss');
        count();
      }
    }
    for (const e of [ui.spot, ui.note, ui.beak, ui.veil]) e.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    for (const old of document.querySelectorAll('.guide.veil')) old.remove();
  }
  write(place);
}
onEase(restyleSpot);
document.fonts?.addEventListener?.('loadingdone', () => { if (step) write(place); });
addEventListener('resize', () => step && (place(), ui.card.begin())); // it has gone to another monitor
