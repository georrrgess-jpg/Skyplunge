// The ring at the mouse: six places around the pointer. The main process follows the pointer while the key is held, since
// the mouse goes through this window then, and says which place it is on; after a tap this page has the keyboard and the
// mouse itself. The places are drawn once and stay where they are: only what stands in them comes a moment later.
import { applyTheme } from './themes.js';
import { svg } from './icons.js';
import { calm, lasts } from './ease.js';
import { PLACES, NEAR, placeAt, spot, step } from './ring-turn.js';

const api = window.bobApi, $ = (id) => document.getElementById(id);
const all = $('all'), ring = $('ring'), shape = $('shape'), word = $('word'), card = $('card'), text = $('text');
const send = (what, data) => api.send(`ring:${what}`, data);
const NS = 'http://www.w3.org/2000/svg';
const FAR = 113, OUT = 157, IN = 70, GAP = 9; // of the places: their middle, their edges, and half of what lies between two
const CARD_MS = 9000, LETTER_MS = 45; // a card stays as long as reading it takes

let kind = null, on = -1, stays = false, goes = 0, k = 1;
const parts = [], buttons = [];

/** The outline of a place that points up; the others are the same, turned. */
function outline() {
  const at = (r, side) => { const a = Math.PI / 6 - GAP / r; return `${(Math.sin(a) * r * side).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; };
  return `M${at(OUT, -1)}A${OUT} ${OUT} 0 0 1 ${at(OUT, 1)}L${at(IN, 1)}A${IN} ${IN} 0 0 0 ${at(IN, -1)}Z`;
}
for (let i = 0; i < PLACES; i++) {
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', `rotate(${i * 60})`);
  for (const name of ['rim', 'at']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', outline());
    p.setAttribute('class', name);
    g.append(p);
  }
  shape.append(g);
  parts.push(g);
  const b = document.createElement('button'), { x, y } = spot(i, FAR);
  b.className = 'place blank';
  b.setAttribute('role', 'menuitem');
  b.tabIndex = -1;
  Object.assign(b.style, { left: `${170 + x}px`, top: `${170 + y}px` });
  buttons.push(b);
}
$('places').append(...buttons);
$('shut').innerHTML = svg('close');

const only = (el) => [ring, word, card].forEach((x) => (x.hidden = x !== el));
function light(i, { focus = false } = {}) {
  on = i;
  parts.forEach((g, n) => g.classList.toggle('on', n === i));
  buttons.forEach((b, n) => { b.classList.toggle('on', n === i); b.tabIndex = n === Math.max(0, i) ? 0 : -1; });
  if (focus && i >= 0) buttons[i].focus({ preventScroll: true });
}
function blank() {
  kind = null;
  $('name').textContent = '';
  $('about').textContent = '';
  for (const [i, b] of buttons.entries()) {
    b.className = 'place blank';
    b.replaceChildren();
    b.setAttribute('aria-label', `Place ${i + 1}`);
    b.removeAttribute('aria-disabled');
    parts[i].classList.remove('off');
  }
}
const show = (el) => {
  clearTimeout(goes);
  all.classList.remove('goes');
  only(el);
};

api.on('ring:look', dress);
function dress(s) {
  applyTheme(s.accent, s.look);
  document.documentElement.style.setProperty('--k', (k = s.k || 1));
}
api.on('ring:open', (s) => {
  dress(s);
  stays = false;
  blank();
  light(-1);
  ring.classList.toggle('signs', !!s.signs);
  ring.classList.remove('opens');
  show(ring);
  if (!calm()) void ring.offsetWidth, ring.classList.add('opens');
  // Once these lines have run and a frame has been drawn, it is to be seen.
  requestAnimationFrame(() => requestAnimationFrame(() => send('seen', s.no)));
});
api.on('ring:kind', (d) => {
  kind = d;
  $('name').textContent = d.name;
  $('about').textContent = d.about;
  ring.setAttribute('aria-label', `${d.name}${d.about ? `: ${d.about}` : ''}`);
  d.places.forEach((p, i) => {
    const b = buttons[i], name = document.createElement('b');
    name.textContent = p.t;
    b.className = `place fresh${p.off ? ' off' : ''}${i === on ? ' on' : ''}`;
    b.innerHTML = svg(p.icon);
    b.append(name);
    if (p.price) b.append(Object.assign(document.createElement('small'), { textContent: p.price }));
    b.setAttribute('aria-label', `${p.t}. ${p.long}${p.price ? `. Costs ${p.price}` : ''}${p.off ? `. ${p.off}` : ''}`);
    if (p.off) b.setAttribute('aria-disabled', 'true');
    parts[i].classList.toggle('off', !!p.off);
  });
  if (stays) hear();
});
api.on('ring:at', (i) => light(i));
api.on('ring:stay', (i) => {
  stays = true;
  show(ring);
  light(i, { focus: true });
  if (i < 0) focusFirst();
  if (kind) hear();
});
const focusFirst = () => buttons[0].focus({ preventScroll: true });
function hear() {
  $('live').textContent = `${kind.name}${kind.about ? `, ${kind.about}` : ''}. Six places. Use the arrow keys and Enter, or the numbers 1 to 6.`;
}

// --- after a tap: the mouse and the keyboard ----------------------------------------------------------
const from = (e) => ({ x: e.clientX / k - 170, y: e.clientY / k - 170 });
document.addEventListener('mousemove', (e) => {
  if (!stays || ring.hidden) return;
  const p = from(e), i = Math.hypot(p.x, p.y) > OUT + 8 ? -1 : placeAt(p.x, p.y, Math.max(NEAR, 53));
  if (i !== on) light(i);
});
document.addEventListener('mousedown', (e) => e.preventDefault()); // so that a click takes the focus from nothing
document.addEventListener('click', (e) => {
  if (!stays || ring.hidden || !e.detail) return; // a press of Enter comes as a click too, and is taken below
  const p = from(e), i = Math.hypot(p.x, p.y) > OUT + 8 ? -1 : placeAt(p.x, p.y, Math.max(NEAR, 53));
  i < 0 ? leave() : choose(i);
});
const choose = (i) => { light(i); stays = false; send('choose', i); };
const leave = () => { stays = false; send('leave'); };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return e.preventDefault(), leave();
  if (ring.hidden || !stays) return;
  const n = Number(e.key);
  if (n >= 1 && n <= PLACES) return e.preventDefault(), choose(n - 1);
  if (e.key === 'Enter' || e.key === ' ') return e.preventDefault(), !e.repeat && choose(on >= 0 ? on : 0);
  let to = step(on, e.key);
  if (e.key === 'Tab') to = (Math.max(on, e.shiftKey ? 0 : -1) + (e.shiftKey ? PLACES - 1 : 1)) % PLACES;
  else if (to === on && !/^(?:Arrow|Home|End)/.test(e.key)) return;
  e.preventDefault();
  light(to, { focus: true });
});
// A screen reader puts the focus where it likes.
buttons.forEach((b, i) => {
  b.addEventListener('focus', () => parts[i].classList.toggle('here', b.matches(':focus-visible')));
  b.addEventListener('blur', () => parts[i].classList.remove('here'));
  b.addEventListener('focus', () => stays && on !== i && on >= 0 && light(i));
  b.addEventListener('click', (e) => !e.detail && stays && choose(i));
});

// --- what comes of it ----------------------------------------------------------------------------------
function put(what, busy) {
  $('said').textContent = what;
  $('busy').hidden = !busy;
  word.classList.toggle('long', what.length > 26);
  show(word);
}
api.on('ring:busy', (what) => put(what, true));
api.on('ring:word', (what) => put(what, false));
let over = false, late = 0;
api.on('ring:card', (d) => {
  $('title').textContent = d.wrong ? 'That didn’t work' : d.title;
  text.textContent = d.text;
  $('acts').replaceChildren(...d.acts.map((label, i) => {
    const b = Object.assign(document.createElement('button'), { textContent: label });
    b.addEventListener('click', () => send('act', i));
    return b;
  }));
  show(card);
  text.scrollTop = 0;
  clearTimeout(late);
  const ms = lasts(Math.max(CARD_MS, d.text.length * LETTER_MS));
  const end = () => (over ? (late = setTimeout(end, 1500)) : card.hidden || leave());
  if (ms !== Infinity) late = setTimeout(end, ms);
});
card.addEventListener('mouseenter', () => (over = true));
card.addEventListener('mouseleave', () => (over = false));
$('shut').addEventListener('click', leave);
api.on('ring:close', ({ soft } = {}) => {
  stays = false;
  clearTimeout(late);
  if (soft || calm()) return only(null);
  all.classList.add('goes');
  goes = setTimeout(() => (only(null), all.classList.remove('goes')), 160);
});
send('ready');
