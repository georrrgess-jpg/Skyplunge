// What the pages for learning are made of besides home/kit.js: covers in the colour of a subject, words with maths and drawings
// in them, answers to choose from, figures and what Bob says beside the work. Cards, worksheets and study guides share these,
// so that they look like one thing. The looks are in learn.css.
import { h, icon } from './kit.js';
import { ICONS } from '../icons.js';
import { maths, prose, rich } from './maths.js';

export { maths, prose, rich };

/** The styles of a page, there before it is drawn. @param href 'home/study.css' */
export const styled = (href) => (document.querySelector(`link[href="${href}"]`) ? null : new Promise((done) => {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
  link.setAttribute('href', href);
  document.head.append(link);
}));
await styled('home/learn.css');

const sign = (name) => icon(...ICONS[name]);
/** A drawing that came as text. What could run in it is not taken along. */
export function drawn(svg) {
  const doc = new DOMParser().parseFromString(String(svg), 'image/svg+xml'), el = doc.documentElement;
  if (el?.localName !== 'svg' || doc.querySelector('parsererror, script, foreignObject, iframe')) return null;
  el.removeAttribute('width');
  el.removeAttribute('height');
  return document.importNode(el, true);
}
/** One drawing for the dark look and one for the light; the style shows the one that fits. */
function both({ light, dark }) {
  return [['light', light], ['dark', dark]].map(([look, svg]) => {
    const el = svg && drawn(svg);
    el?.classList?.add(`on-${look}`);
    return el;
  }).filter(Boolean);
}

/** The cover of a deck, a worksheet or a guide. @param s { hue, art } from learn/look.js  @param size 'small' | '' | 'large' */
export const cover = (s, size = '') => h('span', { class: `cover hue-${s?.hue || 'amber'} ${size}`.trim(), 'aria-hidden': 'true' }, ...(s?.art ? both(s.art) : []));

/** A drawing among the words, as large as there is room; pressed, it fills the window. @param f { light, dark, w, h, title } */
export function figure(f, { caption = f?.title } = {}) {
  if (!f?.light) return null;
  const el = h('figure', { class: 'figure' }), open = h('button', { class: 'figure-open', 'aria-label': `Enlarge${f.title ? ` “${f.title}”` : ' the drawing'}`, onclick: () => large(f) }, ...both(f));
  el.style?.setProperty?.('--most', `${Math.min(900, f.w * 1.15)}px`);
  el.append(open);
  if (caption) el.append(h('figcaption', {}, ...rich(caption)));
  return el;
}
function large(f) {
  const back = document.activeElement, close = () => (box.remove(), back?.focus?.());
  const box = h('div', { class: 'figure-large', role: 'dialog', 'aria-modal': 'true', 'aria-label': f.title || 'Drawing', tabindex: '-1', onclick: close, onkeydown: (e) => {
    if (e.key === 'Tab') return e.preventDefault();
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') e.preventDefault(), e.stopPropagation(), close();
  } }, h('div', {}, ...both(f)), h('button', { class: 'icon-btn', 'aria-label': 'Close' }, sign('close')));
  document.body.append(box);
  box.focus();
}

/** One number with what it is. @param tone '' | good | bad */
export const stat = (value, label, tone = '') => h('div', { class: `stat ${tone}`.trim() }, h('b', {}, String(value)), h('span', {}, label));
export const stats = (...list) => h('div', { class: 'stats' }, ...list.filter(Boolean));

/** How much of something there is, as a large ring. @param part 0 to 1 or null  @param inside what stands in it */
export function dial(part, inside, label) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), round = 2 * Math.PI * 44;
  svg.setAttribute('viewBox', '0 0 100 100');
  for (const cls of ['way', 'far']) {
    const c = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({ cx: 50, cy: 50, r: 44, class: cls })) c.setAttribute(k, String(v));
    if (cls === 'far') c.setAttribute('stroke-dasharray', `${(part || 0) * round} ${round}`), part || c.setAttribute('opacity', '0');
    svg.append(c);
  }
  return h('div', { class: 'dial', role: 'img', 'aria-label': label }, svg, h('div', {}, inside));
}

const LETTERS = 'ABCDEFGH';
/**
 * Answers to choose from. The keys A to F and 1 to 6 choose as well, see `pick`.
 * @param o { many: several may be right, chosen: [numbers], right: [numbers] once it has been marked, onpick(i) }
 */
export function options(list, { many = false, chosen = [], right = null, onpick, label = 'Answers' } = {}) {
  const box = h('div', { class: 'options', role: many ? 'group' : 'radiogroup', 'aria-label': label });
  box.append(...list.map((words, i) => {
    const on = chosen.includes(i), state = right ? (right.includes(i) ? 'right' : on ? 'wrong' : 'other') : on ? 'on' : '';
    const b = h('button', { class: `option ${state}`.trim(), role: many ? 'checkbox' : 'radio', 'aria-checked': String(on), onclick: () => onpick?.(i) },
      h('i', { 'aria-hidden': 'true' }, state === 'right' ? sign('check') : state === 'wrong' ? sign('close') : LETTERS[i]), h('span', {}, ...rich(words)),
      state === 'right' ? h('small', {}, on ? 'Right' : 'The right one') : state === 'wrong' ? h('small', {}, 'Not this one') : null);
    b.disabled = !!right;
    return b;
  }));
  if (!many) box.addEventListener('keydown', (e) => {
    const all = [...box.children], step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) e.preventDefault(), all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  });
  return box;
}
/** Which answer a key means, or -1. Not while they are writing somewhere. */
export function pick(e, n) {
  if (e.ctrlKey || e.altKey || e.metaKey || e.target?.matches?.('input, textarea, select')) return -1;
  const i = /^[1-8]$/.test(e.key) ? Number(e.key) - 1 : /^[a-h]$/i.test(e.key) ? LETTERS.indexOf(e.key.toUpperCase()) : -1;
  return i < n ? i : -1;
}

/** What Bob says beside the work. @param kind hint | step | good | bad | note | why */
const COACH = { hint: ['bulb', 'Hint'], step: ['next', 'Next step'], good: ['check', 'Right'], bad: ['close', 'Not yet'], almost: ['forward', 'Almost'], open: ['more', 'Left open'], note: ['bulb', 'Good to know'], why: ['bulb', 'Why'] };
export function coach(kind, words, { title = COACH[kind]?.[1], more = [] } = {}) {
  return h('div', { class: `coach ${kind}` }, h('span', { class: 'mark', 'aria-hidden': 'true' }, sign(COACH[kind]?.[0] || 'bulb')), h('div', {}, title && h('b', {}, title), ...prose(words), ...more.filter(Boolean)));
}

/** Little steps of a row: done, here, still to come. @param list [{ state: 'right' | 'almost' | 'wrong' | 'done' | '', label }] */
export function dots(list, at, onpick) {
  return h('nav', { class: 'dots', 'aria-label': 'Questions' }, ...list.map((x, i) => {
    const b = h('button', { class: `${x.state || ''}${i === at ? ' here' : ''}`.trim(), 'aria-label': `${x.label || `Question ${i + 1}`}${{ right: ', right', almost: ', almost', wrong: ', not yet', done: ', answered' }[x.state] || ''}`, 'aria-current': i === at && 'step', onclick: () => onpick?.(i) }, String(i + 1));
    b.disabled = !onpick;
    return b;
  }));
}
