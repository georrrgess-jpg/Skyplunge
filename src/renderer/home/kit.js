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

/** The head of a page: its sign on a tile, and the aurora of its colours behind. home.js knows which sign is whose. */
export const scene = (sign) => [h('span', { class: 'emblem', 'aria-hidden': 'true' }, icon(...sign)), h('i', { class: 'rays' })];
export const head = (title, text, sign) => h('header', { class: `page-head${sign ? ' sky-line rim' : ''}` }, sign && scene(sign), h('h1', {}, title), text && h('p', {}, text));
export const group = (title, ...children) => h('section', { class: 'group' }, title && h('h2', {}, title), h('div', { class: 'card' }, ...children));
/** What is only to be read: side by side and without a sheet, so that it does not look like something to set. @param list [[icon, title, text]] */
export const notes = (title, list) => h('section', { class: 'group notes' }, title && h('h2', {}, title), h('div', {}, ...list.filter(Boolean).map(([sign, name, text]) => h('div', {}, sign, h('div', {}, h('b', {}, name), h('p', {}, text))))));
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

/** How far a job with stages has come. @param plan { steps, at } */
export const path = ({ steps: all, at }) => h('div', { class: 'path', role: 'img', 'aria-label': `Step ${at} of ${all.length}` }, ...all.map((_, i) => h('i', { class: i + 1 < at ? 'on' : i + 1 === at ? 'at' : '' })));

/** Columns from one line up, for a few numbers in a row. The last one is now. @param list [{ name, long, value, text }] */
export function columns(label, list) {
  const most = Math.max(...list.map((x) => x.value)), top = list.findLastIndex((x) => x.value === most);
  return h('div', { class: 'cols', role: 'img', 'aria-label': `${label}: ${list.map((x) => `${x.long} ${x.text}`).join(', ')}` }, ...list.map((x, i) => {
    const bar = h('i', { class: x.value > 0 ? '' : 'none' });
    bar.style.height = `${x.value > 0 ? Math.max(6, (x.value / most) * 100) : 0}%`;
    return h('div', { class: `col${i === list.length - 1 ? ' now' : ''}${i === top && x.value > 0 ? ' top' : ''}` }, h('div', { class: 'track' }, bar, h('b', {}, x.text)), h('span', {}, x.name));
  }));
}

/** Bars beside each other's names, the longest first. @param list [{ name, value, text }] */
export const bars = (list) => list.map((x) => {
  const bar = h('i', {});
  bar.style.width = `${Math.max(2, (x.value / list[0].value) * 100)}%`;
  return h('div', {}, h('span', {}, x.name), h('span', { class: 'share', 'aria-hidden': 'true' }, bar), h('b', {}, x.text));
});

let hiding;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(hiding);
  hiding = setTimeout(() => (el.hidden = true), 3200);
}
