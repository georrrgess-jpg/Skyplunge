// Small helpers for the pages of Bob's window. Everything shown goes in as text, never as HTML.
import { arrive, glide, leave, recall } from '../motion.js';
import { lasts } from '../ease.js';
import { say as tell } from '../live.js';
import { ICONS } from '../icons.js';

export { arrive, glide, leave, marker, play, swap } from '../motion.js';
export { calm } from '../ease.js';
export { tell };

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

/** The sign of a page, as its head wears it. home.js knows which sign is whose. */
export const scene = (sign) => [h('span', { class: 'emblem', 'aria-hidden': 'true' }, icon(...sign))];
/** The head of a page: its sign, its name, one line on what it is for, and what to do first (a button, or acts()). */
export const head = (title, text, sign, act) => h('header', { class: 'page-head' }, sign && scene(sign), h('h1', { tabindex: '-1' }, title), text && h('p', {}, text), act && (act.className === 'acts' ? act : h('div', { class: 'acts' }, act)));
/** Buttons side by side, everywhere in the one order: what leads away, what else there is, and last the one that is meant.
 *  Each is a button, a list of them, or nothing. @param away stands at the other end */
export const acts = ({ away, quiet, other, main } = {}) => {
  const far = [away].flat().filter(Boolean);
  far.forEach((b) => b.classList.add('away'));
  return h('div', { class: 'acts' }, ...far, ...[quiet, other, main].flat().filter(Boolean));
};
/** While something is under way the button that began it shows so, and cannot be pressed again. @returns what came of it */
export async function busy(button, work) {
  button.setAttribute('aria-busy', 'true');
  try {
    return await (typeof work === 'function' ? work() : work);
  } finally {
    button.removeAttribute('aria-busy');
  }
}
export const group = (title, ...children) => {
  const all = children.flat().filter(Boolean), many = all.length > 1 && all.every((x) => /(?:^| )row(?: |$)/.test(x.className || ''));
  if (many) all.forEach((x) => x.setAttribute('role', 'listitem')); // so that it can be told how many there are
  return h('section', { class: 'group' }, title && h('h2', {}, title), h('div', { class: 'card', role: many ? 'list' : null }, ...all));
};
/** What is only to be read: side by side and without a sheet, so that it does not look like something to set. @param list [[icon, title, text]] */
export const notes = (title, list) => h('section', { class: 'group notes' }, title && h('h2', {}, title), h('div', {}, ...list.filter(Boolean).map(([sign, name, text]) => h('div', {}, sign, h('div', {}, h('b', {}, name), h('p', {}, text))))));
/** @param row { time: words, mark: icon, title, sub, acts: [elements] } */
export function row({ time, mark, title, sub, acts = [] }) {
  const el = h('div', { class: 'row' }, time && h('time', {}, time), mark && h('span', { class: 'mark' }, mark), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub && h('div', { class: 'sub' }, sub)), h('div', { class: 'acts' }, ...acts));
  for (const b of el.lastChild.querySelectorAll('button')) named(b, el);
  return el;
}
/** By ear, "Forget" eight times over says nothing: each is called by its row as well, "Forget: My sister is Anna". */
function named(b, at) {
  const title = at?.querySelector('.title')?.textContent.trim(), text = b.textContent.trim();
  if (title && text && !b.getAttribute('aria-label')) b.setAttribute('aria-label', `${text}: ${title}`);
}
export const button = (text, onclick, kind = '') => h('button', { class: `btn ${kind}`.trim(), onclick }, text);
/** A button that a key presses while its row has the keyboard: "Enter", "Delete", "F2". See rows(). */
export const keyed = (key, b) => (b.setAttribute('aria-keyshortcuts', key), b);
/** Nothing here yet: what would be, and what to do about it.
 *  @param more { mark: icon, act: button, ghost: [[icon, text]] for a shadow of the real rows, says: [say(...)] up to three examples } */
export const empty = (title, text, { mark, act, ghost, says } = {}) => h('div', { class: 'empty' },
  ghost ? h('div', { class: 'ghost', 'aria-hidden': 'true' }, ...ghost.slice(0, 3).map(([sign, words]) => h('div', {}, sign, h('span', {}, words)))) : mark && h('span', { class: 'mark' }, mark),
  h('b', {}, title), text, act && h('div', {}, act), says?.length && h('div', { class: 'says' }, ...says.slice(0, 3)));
/** Something could not be read or done: what it was, what is safe, and what to do next.
 *  @param again tries once more  @param acts other buttons  @param details the message, for whoever wants to pass it on */
export function trouble({ what, means = 'Nothing is lost.', again, acts: more = [], details }) {
  const box = h('div', { class: 'trouble', role: 'group' }, icon(...ICONS.warn), h('b', {}, what), h('p', {}, means));
  const words = details && h('pre', { tabindex: '0' }, String(details)), copy = details && button('Copy details', () => navigator.clipboard.writeText(String(details)).then(() => toast('Copied.'), () => {}), 'quiet');
  if (words) words.hidden = copy.hidden = true;
  const open = words && button('Show details', () => ((words.hidden = copy.hidden = !words.hidden), (open.textContent = words.hidden ? 'Show details' : 'Hide details')), 'quiet');
  const retry = again && button('Try again', () => busy(retry, again), 'main');
  box.append(acts({ quiet: [copy, open], other: more, main: retry }), words || '');
  tell(what, true);
  return box;
}
let warned = '';
/** A fault that has to be seen among the rows of a page that works otherwise: what it is, what it means, and the ways out as buttons.
 *  @param acts buttons, the best one last */
export function notice({ what, means, acts: ways = [] }) {
  const said = `${what}. ${means}`;
  if (said !== warned) tell(said, true); // once, however often the page is drawn
  warned = said;
  return h('div', { class: 'notice', role: 'group', 'aria-label': what }, icon(...ICONS.warn), h('div', { class: 'grow' }, h('b', {}, what), h('p', {}, means)), h('div', { class: 'acts' }, ...ways));
}
/** The first letter of a site, a service or a program, in a colour that is always the same for it. */
export function letter(name) {
  const text = String(name || '').replace(/^(?:https?:\/\/)?(?:www\.)?/, ''), first = [...text].find((c) => /[\p{L}\p{N}]/u.test(c)) || '?';
  const el = h('span', { class: 'letter', 'aria-hidden': 'true' }, first.toUpperCase());
  el.style?.setProperty?.('--hue', String([...text.toLowerCase()].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 7)));
  return el;
}
const kinds = new Map(); // what a kind of file looks like on this PC
/** The sign that Windows itself has for a kind of file. Until that is known, and where there is none, the drawing stands there. */
export function kind(name, drawing) {
  const end = /\.([a-z\d]{1,8})$/i.exec(name || '')?.[1]?.toLowerCase(), box = h('span', { class: 'kindof' }, drawing);
  const show = (src) => src && box.replaceChildren(h('img', { class: 'kind', src, alt: '' }));
  if (!end || typeof bobApi === 'undefined') return drawing;
  if (!kinds.has(end)) kinds.set(end, Promise.resolve(bobApi.invoke('home:call', { page: 'files', name: 'kind', data: end })).then((r) => (r?.ok ? r.value : ''), () => ''));
  kinds.get(end).then((src) => typeof src === 'string' && src.startsWith('data:image/') && show(src));
  return box;
}
/** How much of something is there, from 0 to 1, as a ring with the number in it; null when nobody knows yet. */
export function ring(part, label) {
  const n = part === null ? 0 : Math.round(part * 100), el = h('span', { class: `ring${part === null ? ' unknown' : ''}`, role: 'img', 'aria-label': `${label}: ${part === null ? 'not known yet' : `${n} percent`}` }, h('span', {}, part === null ? 'New' : String(n)));
  el.style?.setProperty?.('--part', String(n));
  return el;
}
/** Rows that are on their way, for what takes longer than a moment. They stand still. */
export const bones = (n = 4) => h('div', { class: 'bones', 'aria-hidden': 'true' }, ...Array.from({ length: n }, () => h('div', {}, h('i', {}), h('i', {}), h('i', {}))));

const FIELDS = 'button, input, select, textarea, summary, a[href]';
const kept = new WeakMap(), nones = new WeakMap();
/** What stands in a list of which nothing is left. */
const bare = (box) => box && !box.children.length && nones.has(box) && (box.removeAttribute('role'), box.append(nones.get(box)()));
/** Rows that stay the same elements for as long as they are there: they slide to new places, a new one comes in, and the
 *  keyboard stays where it was. Only what has changed is drawn again.
 *  @param key (item) => something that is its own  @param draw (item) => element  @param none () => what stands there when nothing is left  @returns the elements by their keys */
export function list(box, items, key, draw, none) {
  if (none) nones.set(box, none);
  const was = kept.get(box) || new Map(), next = new Map(), first = !kept.has(box), active = document.activeElement;
  const at = [...was.values()].findIndex((r) => r.el.contains(active)), nth = at < 0 ? -1 : [...[...was.values()][at].el.querySelectorAll(FIELDS)].indexOf(active);
  for (const x of items) {
    const id = key(x), sig = JSON.stringify(x), old = was.get(id);
    next.set(id, old?.sig === sig ? old : { sig, el: draw(x), fresh: !old && !first });
  }
  /** Only what is out of place is moved, so the keyboard stays where it is; a line with the way back (undone) keeps its place. */
  const put = () => {
    const want = [...next.values()].map((r) => r.el);
    for (const el of [...box.children]) if (!want.includes(el) && !el.classList.contains('undone')) el.remove();
    let here = box.firstElementChild;
    for (const el of want) {
      while (here?.classList.contains('undone')) here = here.nextElementSibling;
      if (here === el) here = el.nextElementSibling;
      else box.insertBefore(el, here || null);
      el.getAttribute('role') || el.setAttribute('role', 'listitem');
    }
    box.setAttribute('role', 'list');
    bare(box);
  };
  if (first) put();
  else glide(box, put, new Map([...next].map(([id, r]) => [r.el, was.get(id)?.el])));
  rows(box);
  for (const r of next.values()) if (r.fresh) r.el.classList.add('fresh-row'), (r.fresh = false);
  kept.set(box, next);
  // Whoever was on a row that is gone goes on with the one that took its place.
  if (at >= 0 && !box.contains(document.activeElement)) {
    const to = (next.get([...was.keys()][at]) || [...next.values()][Math.min(at, next.size - 1)])?.el;
    ((nth < 0 ? to : to?.querySelectorAll(FIELDS)[nth]) || to?.querySelector(FIELDS) || box.closest('#page')?.querySelector('h1'))?.focus({ preventScroll: true });
  }
  return new Map([...next].map(([id, r]) => [id, r.el]));
}
const moved = new WeakMap(); // box -> which rows it has
/** One stop of the Tab key for a whole list, however long: up and down go from row to row, Home and End to its ends, Tab into
 *  what the row has to press, and Enter, Delete and F2 press what is keyed() so. Call it again after rows have changed.
 *  @param sel which children are rows, when they lie deeper */
export function rows(box, sel = ':scope > :not(.undone)') {
  const all = () => [...box.querySelectorAll(sel)].filter((r) => !r.hidden);
  const put = (at) => all().forEach((r) => {
    r.tabIndex = r === at ? 0 : -1;
    const title = r.querySelector('.title');
    if (title && !r.getAttribute('aria-label')) r.setAttribute('aria-label', title.textContent);
    for (const f of r.querySelectorAll(FIELDS)) if (f.getAttribute('role') !== 'radio') f.tabIndex = r === at ? 0 : -1;
  });
  const list = all(), here = list.find((r) => r.contains(document.activeElement)) || list.find((r) => r.tabIndex === 0) || list[0];
  if (here) put(here);
  if (moved.has(box)) return;
  moved.set(box, sel);
  box.addEventListener('focusin', (e) => {
    const r = all().find((x) => x.contains(e.target));
    if (r && r.tabIndex !== 0) put(r);
  });
  box.addEventListener('keydown', (e) => {
    const have = all(), i = have.findIndex((r) => r.contains(e.target)), typing = /^(?:INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (i < 0 || typing || e.ctrlKey || e.altKey || e.metaKey) return;
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: have.length - 1 }[e.key];
    if (to !== undefined && e.target.getAttribute('role') !== 'radio') {
      if (!have[to]) return;
      e.preventDefault();
      put(have[to]);
      have[to].focus();
      return have[to].scrollIntoView({ block: 'nearest' });
    }
    const b = [...have[i].querySelectorAll('[aria-keyshortcuts]')].find((x) => x.getAttribute('aria-keyshortcuts').split(' ').includes(e.key));
    if (!b || b.disabled || (e.key === 'Enter' && e.target !== have[i])) return; // on a button, Enter presses that button
    e.preventDefault();
    b.click();
  });
}
let newest = null;
/** In the place of a row that was taken away: what went, and the way back. It goes by itself once nobody is at it.
 *  @param back brings it back; false when that did not work */
export function undone(row, text, back, { ms = 8000 } = {}) {
  const undo = button('Undo', async () => {
    if ((await busy(undo, back)) === false) return;
    const next = line.nextElementSibling || line.previousElementSibling, box = line.parentElement;
    line.remove(); // the row is there again
    (box?.querySelector('.fresh-row') || next)?.focus?.({ preventScroll: true });
  }), line = h('div', { class: 'undone' }, h('span', {}, text), undo);
  const held = row.contains(document.activeElement);
  newest?.remove(); // what keeps the last thing deleted keeps only that one
  newest = line;
  row.replaceWith(line);
  arrive(line, { y: 0 });
  tell(text);
  if (held) undo.focus();
  const go = () => {
    if (!line.isConnected) return;
    if (line.matches(':hover') || line.contains(document.activeElement)) return void setTimeout(go, 1500);
    const box = line.parentElement;
    leave(line, () => glide(box || line, () => (line.remove(), bare(box))));
  };
  if (lasts(ms) !== Infinity) setTimeout(go, lasts(ms));
  return line;
}

/** A list of things to do, at the button that opens it. @param items [{ text, icon, key, run, danger, off, current } or null for a line] */
export function menu(at, items) {
  const label = at.getAttribute('aria-label') || at.textContent.trim() || at.title;
  const box = h('div', { class: 'menu', role: 'menu', 'aria-label': label, popover: 'auto' }, ...items.map((x) => (x ? h('button', {
    role: 'menuitem', class: x.danger ? 'danger' : '', disabled: !!x.off, 'aria-current': x.current && 'page',
    onclick: () => (away(), x.run()),
  }, x.icon || h('span', {}), h('span', {}, x.text), x.key && keys(x.key)) : h('hr', {}))));
  const list = [...box.querySelectorAll('button:not(:disabled)')];
  function away() {
    box.hidePopover?.();
    box.remove();
    at.setAttribute('aria-expanded', 'false');
    at.focus({ preventScroll: true });
  }
  document.body.append(box);
  box.showPopover?.();
  // Long deck names and large text can take more room than either side of the button.
  const r = at.getBoundingClientRect(), above = r.top - 14, under = innerHeight - r.bottom - 14;
  const below = box.offsetHeight <= under || under >= above;
  box.style.maxHeight = `${Math.min(innerHeight - 16, Math.max(80, below ? under : above))}px`;
  const s = box.getBoundingClientRect();
  const x = Math.max(8, Math.min(innerWidth - s.width - 8, r.right - s.width));
  const y = Math.max(8, Math.min(innerHeight - s.height - 8, below ? r.bottom + 6 : r.top - s.height - 6));
  Object.assign(box.style, { left: `${x}px`, top: `${y}px`, transformOrigin: below ? '100% 0' : '100% 100%' });
  arrive(box, { y: below ? -4 : 4, scale: 0.98, time: 140 });
  at.setAttribute('aria-haspopup', 'menu');
  at.setAttribute('aria-expanded', 'true');
  // Native light dismissal should leave focus on the newly clicked control.
  box.addEventListener('beforetoggle', (e) => {
    if (e.newState === 'closed') at.setAttribute('aria-expanded', 'false');
  });
  box.addEventListener('toggle', (e) => { if (e.newState === 'closed') box.remove(); });
  box.addEventListener('keydown', (e) => {
    const i = list.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
    if (e.key === 'Escape') return e.preventDefault(), e.stopPropagation(), away();
    if (e.key === 'Tab') return away(); // continue from the opener in the usual tab order
    if (to === undefined || !list.length) return;
    e.preventDefault();
    list.at(to % list.length).focus();
  });
  list[0]?.focus();
  return away;
}

/** Something over all else, with a question or more to see. Escape and a click beside it close it, and the keyboard goes back.
 *  @param body elements  @param acts (close) => acts({ … })  @param first the safe initial control or 'heading' for long reading material */
export function dialog({ title, text, body = [], acts: foot, first, wide = false, immediate = false, onclose }) {
  const back = document.activeElement, id = `d${Math.random().toString(36).slice(2, 8)}`;
  const heading = h('h2', { id }, title);
  if (first === 'heading') {
    heading.tabIndex = -1;
    heading.autofocus = true;
    first = heading;
  }
  const box = h('dialog', { class: `dialog${wide ? ' wide' : ''}`, 'aria-labelledby': id }, heading, text && h('p', {}, text), ...[body].flat());
  let going = false;
  const close = (value) => {
    if (going) return;
    going = true;
    const finish = () => { box.close(); box.remove(); back?.isConnected && back.focus(); onclose?.(value); };
    if (immediate) finish(); // Sensitive previews must be gone before the page releases screen protection.
    else leave(box, finish, { scale: 0.985 });
  };
  const row = foot?.(close);
  if (row) box.append(row);
  box.addEventListener('cancel', (e) => (e.preventDefault(), close()));
  // Padding, scrollbars and the backdrop all report the dialog as their target.
  const outside = (e) => {
    const r = box.getBoundingClientRect();
    return e.target === box && (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom);
  };
  let backdrop = false;
  box.addEventListener('pointerdown', (e) => { backdrop = outside(e); });
  box.addEventListener('click', (e) => { if (backdrop && outside(e)) close(); });
  document.body.append(box);
  box.showModal();
  arrive(box, { y: 10, scale: 0.98, time: 220 });
  (first || box.querySelector('.acts button, input') || box).focus?.();
  return close;
}
/** A box with its name above it. */
export const labelled = (label, box, help) => h('label', { class: 'labelled' }, h('span', {}, label), box, help && h('small', {}, help));
/** Steps close together. @param list [[text or element]] */
export const steps = (list) => h('ol', { class: 'steps-in' }, ...list.map((x) => h('li', {}, x)));
/** fn(on) is called with the new state; when it fails, the switch goes back and says why. */
export function toggle(on, label, fn) {
  const el = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label });
  el.addEventListener('click', async () => {
    const next = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(next));
    try {
      await fn(next);
    } catch (e) {
      el.setAttribute('aria-checked', String(!next));
      if (e?.message) toast(e.message); // none when it has been said already
    }
  });
  return el;
}

/** The keys of a shortcut, such as "Control+Shift+Space" */
export const keys = (combo) => h('span', { class: 'combo' }, ...String(combo || '').replace('Control', 'Ctrl').split('+').flatMap((k, i) => [i ? ' ' : null, h('kbd', {}, k)]));
/** A sentence that Bob does when it is clicked. @param mark an icon  @param why a word on why it is offered, or what comes of it */
export const say = (mark, text, onclick, why = '') => h('button', { class: 'say', onclick }, mark, h('span', {}, text, why && h('small', {}, why)), icon('M9.5 6l6 6-6 6'));
/** How far something has come, from 0 to 1. */
export function meter(label, part = 0) {
  const fill = h('i', {}), el = h('div', { class: 'fill', role: 'progressbar', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  el.set = (n) => (el.setAttribute('aria-valuenow', String(Math.round(n * 100))), (fill.style.scale = `${Math.max(0.02, n)} 1`));
  el.set(part);
  return el;
}
/** Two pages that belong together, below the head of either. @param all [[page, title]]  @param here the page this is  @param go as the page got it */
export const tabs = (label, all, here, go) => h('nav', { class: 'seg tabs', 'aria-label': label }, ...all.map(([page, title]) => h('button', { 'aria-current': page === here ? 'page' : null, onclick: () => page !== here && go(page) }, title)));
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

/** Columns from one line up, for a few numbers in a row. The last one is now.
 *  @param list [{ name, long, value, text, run }]: with run, a column is a button that leads to what it counts */
export function columns(label, list) {
  const most = Math.max(...list.map((x) => x.value)), top = list.findLastIndex((x) => x.value === most), press = list.some((x) => x.run);
  return h('div', { class: `cols${list.length > 12 ? ' many' : ''}`, role: press ? 'group' : 'img', 'aria-label': press ? label : `${label}: ${list.map((x) => `${x.long} ${x.text}`).join(', ')}` }, ...list.map((x, i) => {
    const bar = h('i', {});
    bar.style.height = `${x.value > 0 ? Math.max(6, (x.value / most) * 100) : 0}%`;
    const inside = [h('div', { class: 'track' }, bar, h('b', {}, x.text)), h('span', {}, x.name)], name = `col${i === list.length - 1 ? ' now' : ''}${i === top && x.value > 0 ? ' top' : ''}`;
    return press ? h('button', { class: name, disabled: !x.value, 'aria-label': `${x.long}: ${x.text}`, onclick: x.run }, ...inside) : h('div', { class: name }, ...inside);
  }));
}

/** Bars beside each other's names, the longest first. @param list [{ name, value, text }] */
export const bars = (list) => list.map((x) => {
  const bar = h('i', {});
  bar.style.width = `${Math.max(2, (x.value / list[0].value) * 100)}%`;
  return h('div', {}, h('span', {}, x.name), h('span', { class: 'share', 'aria-hidden': 'true' }, bar), h('b', {}, x.text));
});

/** Something that cannot be taken back takes a second press. The first asks, in the words below the title where there are any,
 *  and Escape, another press or a few seconds of waiting leave everything as it is.
 *  @param text on the button  @param ask what will be lost  @param yes what the second button says */
export function sure(text, ask, yes, fn, { kind = 'danger', no = 'Keep it' } = {}) {
  const box = h('span', { class: 'sure' });
  let timer = null, sub = null, was = [];
  const rest = (focus) => {
    clearTimeout(timer);
    sub?.replaceChildren(...was);
    sub = null;
    const b = button(text, asks, kind);
    named(b, box.closest('.row'));
    box.replaceChildren(b);
    if (focus) b.focus();
  };
  /** Nobody is hurried: while the mouse or the keyboard is at it, the question stays. */
  const wait = () => lasts(1) !== Infinity && (timer = setTimeout(() => (box.contains(document.activeElement) && document.hasFocus?.() !== false || box.matches?.(':hover') ? wait() : rest()), lasts(8000)));
  function asks() {
    sub = box.closest('.row')?.querySelector('.sub') || null;
    was = sub ? [...sub.childNodes] : [];
    sub?.replaceChildren(ask);
    const go = button(yes, async () => (rest(), await fn()), 'danger'), stay = button(no, () => rest(true));
    box.replaceChildren(...(sub ? [] : [h('small', {}, ask)]), go, stay); // where the first button was stands the harmless one, for whoever pressed twice
    stay.focus();
    wait();
  }
  box.addEventListener('keydown', (e) => e.key === 'Escape' && box.children.length > 1 && (e.stopPropagation(), rest(true)));
  rest();
  return box;
}

const DAY = 864e5, clock = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** When something was, in the words that every page uses: "Just now", "12 min ago", "9:14 AM", "Yesterday, 9:14 AM", "3 Dec" */
export function ago(at, now = Date.now()) {
  const min = Math.round((now - at) / 60e3), day = new Date(now).setHours(0, 0, 0, 0);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  return at >= day ? clock(at) : at >= day - DAY ? `Yesterday, ${clock(at)}` : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' });
}

let hiding;
/** A word at the lower edge, for as long as it takes to read, and longer while the mouse or the keyboard is on it.
 *  @param act [text, fn] one thing to do about it */
export function toast(text, act) {
  const el = document.getElementById('toast'), words = String(text ?? ''), was = el.hidden;
  const away = () => (clearTimeout(hiding), leave(el, () => (el.hidden = true), { y: 10 }));
  const due = lasts(Math.max(3200, 1400 + words.length * 65) + (act ? 4000 : 0)), forever = due === Infinity;
  const later = (ms) => (hiding = setTimeout(() => (el.matches?.(':hover') || el.contains?.(document.activeElement) ? later(1200) : away()), ms));
  el.replaceChildren(h('span', {}, words), act ? h('button', { onclick: () => (away(), act[1]()) }, act[0]) : '', forever ? h('button', { class: 'shut', 'aria-label': 'Close', onclick: away }, icon('M7 7l10 10', 'M17 7L7 17')) : '');
  recall(el);
  el.hidden = false;
  if (was) arrive(el, { y: 12 });
  tell(words);
  clearTimeout(hiding);
  if (!forever) later(due);
}
