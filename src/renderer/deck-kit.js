// What the strip under the bar, the full view and the Workshop are made of: a small Bob in the colour of his job, a key
// with its sign, and the line with its stages. Everything that is shown goes in as text, never as HTML.
import { Bob } from './bob.js';
import { svg } from './icons.js';
import { calm } from './ease.js';
import { isLight } from './themes.js';
import { DEEP, faceOf, hueOf } from './deck-logic.js';
import { arrive, flow, place, renew, swapText, vanish } from './motion.js';

/** el('button', { class: 'dk-key', onclick }, 'Copy') */
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return node;
}
export const sign = (name) => {
  const box = el('i', { class: 'dk-sign', 'aria-hidden': 'true' });
  box.innerHTML = svg(name); // from our own list
  return box;
};
/** Only touches the page when something is different. */
export const put = (node, text) => node.textContent !== text && (node.textContent = text);
/** The same for an attribute: written anew with the value it has, a large drawing would be painted again all the same. */
export const set = (node, name, value) => node.getAttribute(name) !== value && node.setAttribute(name, value);
export const hide = (node, away) => node.hidden !== !!away && (node.hidden = !!away);

/** A key with a sign, and its word unless it is `bare`. */
export function key(name, word, onclick, { kind = '', bare = false, label = word } = {}) {
  const b = el('button', { class: `dk-key ${kind}${bare ? ' bare' : ''}`.trim(), type: 'button', 'aria-label': label, title: bare ? label : undefined }, el('span', { class: 'dk-signs' }, name && sign(name)), !bare && el('span', {}, word));
  b.act = onclick;
  b.addEventListener('click', (e) => b.act(e));
  return b;
}
/** Nobody can have read a question within a quarter of a second: a press with the pointer was meant for what stood there. @param since when the question came */
export const unread = (e, since) => !!e?.detail && performance.now() - since < 250;
/** Other keys in a row, each made with key() and with its data-what. One that was there already stays the one it is, with its new word and sign: it keeps the keyboard, and nobody misses it. @param card what the row lies in */
export function keys(row, next, card) {
  if (!row.animate || !row.children.length) return row.replaceChildren(...next);
  const old = new Map([...row.children].map((b) => [b.dataset.what, b]));
  flow(row, () => place(row, next.map((n) => {
    const b = old.get(n.dataset.what);
    if (!b || !n.dataset.what) return n;
    if (b.className !== n.className) b.className = n.className;
    set(b, 'aria-label', n.getAttribute('aria-label'));
    b.act = n.act;
    renew(b.firstElementChild, [...n.firstElementChild.children]);
    if (n.children[1] && b.children[1]) swapText(b.children[1], n.children[1].textContent);
    return b;
  })), { within: card });
}
/** Words that are not always there. @returns whether they are there now */
export function words(node, text, there = !!text) {
  if (!there && !node.hidden) vanish(node, () => (node.hidden = true), { y: 0 });
  else if (there) node.hidden ? (put(node, text), (node.hidden = false), arrive(node, { y: 0 })) : swapText(node, text);
  return there;
}

/** The colour of a thing as writing or as a line, on this glass. */
export const inkOf = (id) => (isLight() ? DEEP[hueOf(id)] || hueOf(id) : hueOf(id));

/**
 * A small Bob for one thing that goes on. He moves while there is something to see and draws nothing afterwards.
 * @returns { el, show(thread), stop(), poke() }
 */
export function little(id, size = 46, body = 0.66) {
  const canvas = el('canvas', { class: 'dk-bob', 'aria-hidden': 'true' }), bob = new Bob(canvas, { accent: hueOf(id), size, body, above: 1.5 });
  let told = '', resting = null;
  const rest = (ms) => {
    clearTimeout(resting);
    resting = setTimeout(() => bob.stop(), ms);
  };
  return {
    el: canvas,
    bob,
    show(t) {
      const { mood, doing } = faceOf(t), way = doing ? { ...doing } : null, now = JSON.stringify([mood, way?.name]);
      if (now === told) return;
      told = now;
      clearTimeout(resting);
      bob.start();
      bob.setState(mood);
      bob.setDoing(way);
      // Whoever has finished or only waits holds his face, and costs nothing any more.
      if (['done', 'error', 'muted'].includes(mood)) rest(calm() ? 60 : 1900);
      else if (t.state === 'waiting') rest(calm() ? 60 : 1600);
    },
    wake(ms = 1600) {
      bob.start();
      if (['done', 'error', 'muted', 'ready'].includes(JSON.parse(told || '["ready"]')[0])) rest(ms);
    },
    stop() {
      clearTimeout(resting);
      bob.stop();
    },
  };
}
