// Small helpers for the pages of Bob's window. Everything shown goes in as text, never as HTML.

/** h('button', { class: 'btn', onclick }, 'Save') */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

/** An icon from the `d` of its lines, drawn on 24 x 24. */
export function icon(...paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')).setAttribute('d', d);
  return svg;
}

/** The head of a page, with its sign in front of a low sun. home.js knows which sign is whose. */
export const scene = (sign) => [h('span', { class: 'sun', 'aria-hidden': 'true' }, icon(...sign)), h('i', { class: 'glitter' })];
export const head = (title, text, sign) => h('header', { class: `page-head${sign ? ' sky-line' : ''}` }, h('h1', {}, title), text && h('p', {}, text), sign && scene(sign));
export const group = (title, ...children) => h('section', { class: 'group' }, title && h('h2', {}, title), h('div', { class: 'card' }, ...children));
/** @param row { mark: icon, title, sub, acts: [elements] } */
export const row = ({ mark, title, sub, acts = [] }) => h('div', { class: 'row' }, mark && h('span', { class: 'mark' }, mark), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub && h('div', { class: 'sub' }, sub)), h('div', { class: 'acts' }, ...acts));
export const button = (text, onclick, kind = '') => h('button', { class: `btn ${kind}`.trim(), onclick }, text);
/** Nothing here yet: what would be, and at most one thing to do about it. @param more { mark: icon, act: button } */
export const empty = (title, text, { mark, act } = {}) => h('div', { class: 'empty' }, mark && h('span', { class: 'mark' }, mark), h('b', {}, title), text, act && h('div', {}, act));
/** A box with its name above it. */
export const labelled = (label, box, help) => h('label', { class: 'labelled' }, h('span', {}, label), box, help && h('small', {}, help));
/** Steps close together. @param list [[text or element]] */
export const steps = (list) => h('ol', { class: 'steps-in' }, ...list.map((x) => h('li', {}, x)));
/** fn(on) is called with the new state; when it fails, the switch goes back. */
export function toggle(on, label, fn) {
  const el = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label });
  el.addEventListener('click', async () => {
    const next = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(next));
    try {
      await fn(next);
    } catch {
      el.setAttribute('aria-checked', String(!next));
    }
  });
  return el;
}

/** The keys of a shortcut, such as "Control+Shift+Space" */
export const keys = (combo) => h('span', { class: 'combo' }, ...String(combo || '').replace('Control', 'Ctrl').split('+').flatMap((k, i) => [i ? ' ' : null, h('kbd', {}, k)]));
/** A sentence that Bob does when it is clicked. @param mark an icon */
export const say = (mark, text, onclick) => h('button', { class: 'say', onclick }, mark, h('span', {}, text), icon('M9.5 6l6 6-6 6'));
/** One of a few. @param choices [[value, text]] */
export function seg(label, choices, value, fn) {
  const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const pick = (v) => [...box.children].forEach((b, i) => (b.setAttribute('aria-checked', String(choices[i][0] === v)), (b.tabIndex = choices[i][0] === v ? 0 : -1)));
  box.append(...choices.map(([v, text]) => h('button', { role: 'radio', onclick: () => (pick(v), fn(v)) }, text)));
  box.addEventListener('keydown', arrows);
  pick(value);
  return box;
}
/** In a group of choices the arrow keys move along, as they do everywhere else. */
export function arrows(e) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...e.currentTarget.children], at = all.indexOf(document.activeElement);
  if (!step || at < 0) return;
  e.preventDefault();
  const next = all[(at + step + all.length) % all.length];
  next.focus();
  next.click();
}
/** An offer that can be waved away. */
export const tile = ({ mark, title, text, act, onhide }) => h('div', { class: 'tile' }, h('span', { class: 'mark' }, mark), h('div', { class: 'title' }, title), h('p', {}, text), act,
  onhide && h('button', { class: 'icon-btn', title: 'Not for me', 'aria-label': `Hide: ${title}`, onclick: onhide }, icon('M7 7l10 10', 'M17 7L7 17')));

let hiding;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(hiding);
  hiding = setTimeout(() => (el.hidden = true), 3200);
}
