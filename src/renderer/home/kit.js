// What the pages of Bob's window are made of, one function for each part, so that no page builds a second kind of its own.
// Everything shown goes in as text, never as HTML. All of them stand on one page to look at: test/kit-page.js.
import { arrive, held, leave, part, recall, swap, swapText } from '../motion.js';
import { flow, glide, reshape } from './ground.js';
import { calm, lasts } from '../ease.js';
import { say as tell } from '../live.js';
import { ICONS } from '../icons.js';

export { arrive, leave, marker, play, swap } from '../motion.js';
export { flow, glide } from './ground.js';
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

let count = 0;
/** A name for an element that another one speaks of. */
const idOf = (el) => (el.id ||= `kit-${++count}`);
const LABELABLE = /^(?:INPUT|SELECT|TEXTAREA|METER|PROGRESS|OUTPUT)$/;

// ------------------------------------------------------------------------------ a page, its parts and their sheets ---
/** The sign of a page, as its head wears it. home.js knows which sign is whose. */
export const scene = (sign) => [h('span', { class: 'emblem', 'aria-hidden': 'true' }, icon(...sign))];
/** The head of a page: its sign, its name, one line on what it is for, and at most one button of 'flow' to begin with (or acts()).
 *  A page gets it as head(title, text, act): home.js puts the sign in. */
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
const isRow = (x) => /(?:^| )row(?: |$)/.test(x.className || '');
const sheet = (all, kind = 'card') => {
  const many = all.length > 1 && all.every(isRow);
  if (many) all.forEach((x) => x.setAttribute('role', 'listitem')); // so that it can be told how many there are
  return h('div', { class: kind, role: many ? 'list' : null }, ...all);
};
/** A sheet for things that belong together. Rows go to its edges; anything else gets room on all sides. */
export const card = (...children) => {
  const all = children.flat().filter(Boolean);
  return sheet(all, all.length && all.every(isRow) ? 'card' : 'card k-free');
};
/** A part of a page: its name and one sheet with what is in it, mostly rows. */
export const group = (title, ...children) => h('section', { class: 'group' }, title && h('h2', {}, title), sheet(children.flat().filter(Boolean)));
/** A part of a page without a sheet round it, for tools, says, stats, several cards or a reader.
 *  @param more { text: one line below the name, act: something quiet to press at the right } */
export const section = (title, { text, act } = {}, ...children) => h('section', { class: 'group' }, h('header', { class: 'k-over' }, h('h2', {}, title), act, text && h('p', {}, text)), ...children);
/** What is only to be read: side by side and without a sheet, so that it does not look like something to set. @param list [[icon, title, text]] */
export const notes = (title, list) => h('section', { class: 'group notes' }, title && h('h2', {}, title), h('div', {}, ...list.filter(Boolean).map(([sign, name, text]) => h('div', {}, sign, h('div', {}, h('b', {}, name), h('p', {}, text))))));
/** What only some want to know or to set, folded away below its name: "How it works", "More". */
export const fold = (title, ...body) => h('details', { class: 'k-fold' }, h('summary', {}, h('span', {}, title), icon(...ICONS.chevron)), ...body);
/** @param row { time: words, mark: icon, title, sub, acts: [elements] } */
export function row({ time, mark, title, sub, acts = [] }) {
  const el = h('div', { class: 'row' }, time && h('time', {}, time), mark && h('span', { class: 'mark' }, mark), h('div', { class: 'grow' }, h('div', { class: 'title' }, title), sub && h('div', { class: 'sub' }, sub)), h('div', { class: 'acts' }, ...acts));
  for (const b of el.lastChild.querySelectorAll('button')) named(b, el);
  return el;
}
/** A row that is switched on or off. A press on its words does it as well, since a switch is a small thing to hit.
 *  @param change (on) => anything; when it throws, the switch goes back and says why  @returns the row, with its switch as .knob */
export function switchRow({ mark, title, sub, on, change, acts: more = [] }) {
  const knob = toggle(on, title, change), el = row({ mark, title, sub, acts: [...more, knob] }), small = el.querySelector('.sub');
  if (small) knob.setAttribute('aria-describedby', idOf(small));
  el.classList.add('k-switch');
  el.querySelector('.grow').addEventListener('click', (e) => e.target.closest('a, button, input, select') || getSelection()?.toString() || knob.click());
  return Object.assign(el, { knob });
}
/** By ear, "Forget" eight times over says nothing: each is called by its row as well, "Forget: My sister is Anna". */
function named(b, at) {
  const title = at?.querySelector('.title')?.textContent.trim(), text = b.textContent.trim();
  if (title && text && !b.getAttribute('aria-label')) b.setAttribute('aria-label', `${text}: ${title}`);
}
export const button = (text, onclick, kind = '') => h('button', { class: `btn ${kind}`.trim(), onclick }, text);
/** A button that a key presses while its row has the keyboard: "Enter", "Delete", "F2". See rows(). */
export const keyed = (key, b) => (b.setAttribute('aria-keyshortcuts', key), b);
/** One ready example on an empty page. All of it can be pressed, and it opens without a key and without cost.
 *  @param art a small picture of what one gets, or an icon  @param open () => shows it */
export const example = ({ art, title, text, tag = 'Example', open }) => h('button', { class: 'k-example', onclick: open },
  h('span', { class: art?.tagName === 'svg' ? 'k-art k-sign' : 'k-art', 'aria-hidden': 'true' }, art), h('span', { class: 'grow' }, h('small', {}, tag), h('b', {}, title), text && h('span', {}, text)), icon(...ICONS.next));
/** Nothing here yet: what would be, and what to do about it.
 *  @param more { mark: icon, act: button, example: example({ … }), ghost: [[icon, text]] for a shadow of the real rows, says: [say(...)] up to three examples } */
export const empty = (title, text, { mark, act, ghost, says, example: ready } = {}) => h('div', { class: 'empty' },
  ghost ? h('div', { class: 'ghost', 'aria-hidden': 'true' }, ...ghost.slice(0, 3).map(([sign, words]) => h('div', {}, sign, h('span', {}, words)))) : mark && h('span', { class: 'mark' }, mark),
  h('b', {}, title), text, act && h('div', {}, act), ready, says?.length && h('div', { class: 'says' }, ...says.slice(0, 3)));
const NOTES = { safe: 'shield', good: 'check', bad: 'warn', wait: 'clock', tip: 'bulb', cost: 'money' };
/** Small print: one sentence on what happens to their things, or how something stands. Without a kind it is words alone.
 *  @param kind 'safe' (what stays here and what goes out), 'good', 'bad', 'wait', 'tip' or 'cost'  @param act a link() to go with it */
export const note = (text, kind = '', act) => h('p', { class: `note${kind && ` signed ${kind}`}` }, NOTES[kind] && icon(...ICONS[NOTES[kind]]), h('span', {}, text, act && ' ', act));
/** Something to press in the middle of words. */
export const link = (text, onclick) => h('button', { class: 'inline-link', type: 'button', onclick }, text);
/** Something could not be read or done: what it was, what is safe, and what to do next.
 *  @param again tries once more  @param acts other buttons  @param details the message, for whoever wants to pass it on */
export function trouble({ what, means = 'Nothing is lost.', again, acts: more = [], details }) {
  const box = h('div', { class: 'trouble', role: 'group' }, icon(...ICONS.warn), h('b', {}, what), h('p', {}, means));
  const words = details && h('pre', { tabindex: '0' }, String(details)), copy = details && button('Copy details', () => navigator.clipboard.writeText(String(details)).then(() => toast('Copied.'), () => {}), 'quiet');
  if (words) words.hidden = copy.hidden = true;
  const open = words && button('Show details', () => flow(box, () => {
    words.hidden = copy.hidden = !words.hidden;
    swapText(open, words.hidden ? 'Show details' : 'Hide details');
  }), 'quiet');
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
  else {
    // A row that says something else is the same row: what is in it still stays and moves up, a line that is new comes in.
    const same = new Map(), drawn = new Set(), inside = (el) => [...el.querySelectorAll(':scope > .grow > *, :scope > .acts > *')], what = (x) => `${x.className} ${x.textContent}`;
    for (const [id, { el }] of next) {
      const old = was.get(id)?.el;
      same.set(el, old);
      if (!old || old === el) continue;
      drawn.add(el).add(old);
      const had = inside(old);
      for (const x of inside(el)) { const o = had.find((o) => what(o) === what(x)); if (o) had.splice(had.indexOf(o), 1), same.set(x, o); }
    }
    flow(box, put, { same, rows: () => [...box.children].flatMap((el) => (drawn.has(el) ? [el, ...inside(el)] : [el])) });
  }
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
    flow(box || line, () => line.remove()); // the row is there again
    (box?.querySelector('.fresh-row') || next)?.focus?.({ preventScroll: true });
  }), line = h('div', { class: 'undone' }, h('span', {}, text), undo);
  const held = row.contains(document.activeElement);
  flow(row.parentElement || row, () => {
    newest?.remove(); // what keeps the last thing deleted keeps only that one
    newest = line;
    row.replaceWith(line);
  });
  tell(text);
  if (held) undo.focus();
  const go = () => {
    if (!line.isConnected) return;
    if (line.matches(':hover') || line.contains(document.activeElement)) return void setTimeout(go, 1500);
    const box = line.parentElement;
    glide(box, () => (line.remove(), bare(box)));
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
    if (e.newState !== 'closed') return;
    at.setAttribute('aria-expanded', 'false');
    // It is gone at once, for clicks and for the keyboard. What is still seen of it for a moment is only a picture.
    const was = held(box);
    for (const a of ['popover', 'role']) was?.copy?.node.removeAttribute(a); // Escape asks whether a menu is open: this one is not
    part(was, { y: below ? -4 : 4, time: 90 });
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

/** Every window over the page comes up, and goes, in this one way, and the dark behind it with it. @param gone closes it and takes it away */
export const rise = (box) => (box.showModal(), arrive(box, { y: 10, scale: 0.98, time: 220 }));
export const shut = (box, gone) => (box.classList.add('going'), leave(box, gone, { scale: 0.985 }));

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
    else shut(box, finish);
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
  hush();
  document.body.append(box);
  rise(box);
  (first || box.querySelector('.acts button, input') || box).focus?.();
  return close;
}

// ------------------------------------------------------------------------------------------------ things to fill in ---
/** One line to write in, and several. Everything that an <input> takes goes into props. */
export const input = (props = {}) => h('input', { type: 'text', ...props, class: `input ${props.class || ''}`.trim() });
/** It grows with what is written, up to a third of the window. */
export function area({ value = '', ...props } = {}) {
  const box = h('textarea', { rows: 3, ...props, class: `input k-grows ${props.class || ''}`.trim() });
  box.value = value;
  return box;
}
/** A drop-down. @param choices [[value, words, one more line]] or words alone  @param fn (value) with the value as it was given, not as text */
export function select(label, choices, value, fn, props = {}) {
  const all = choices.map((c) => (Array.isArray(c) ? c : [c, c]));
  const box = h('select', { 'aria-label': label, ...props, class: `input ${props.class || ''}`.trim() }, all.some((c) => c[2]) && h('button', { type: 'button' }, h('selectedcontent')), ...all.map(([v, words, more]) => h('option', { value: String(v), selected: v === value }, words, more && h('small', {}, more))));
  if (fn) box.addEventListener('change', () => fn(all[box.selectedIndex]?.[0]));
  return box;
}
/** A drop-down that is shut goes on by one with the arrow keys, as it does everywhere in Windows. Space, or Alt and an arrow, opens it. */
globalThis.document?.addEventListener?.('keydown', (e) => {
  const box = e.target, step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || box.tagName !== 'SELECT' || box.multiple || box.matches(':open')) return;
  e.preventDefault();
  let i = box.selectedIndex + step;
  while (box.options[i]?.disabled) i += step;
  if (!box.options[i]) return;
  box.selectedIndex = i;
  for (const type of ['input', 'change']) box.dispatchEvent(new Event(type, { bubbles: true }));
});
/** A box with its name above it and a word of help below. Only what may stay empty says so: "Name (if you like)".
 *  @param box an input, area, select, seg or anything else to set
 *  @returns the field; .wrong('Say which day.') shows what is not right yet, and .wrong('') takes it back */
export function field(label, box, help) {
  const own = LABELABLE.test(box.tagName || ''), name = h('span', {}, label), small = h('small', { hidden: !help }, help || ''), el = h(own ? 'label' : 'div', { class: 'labelled' }, name, box, small);
  if (own) box.removeAttribute?.('aria-label'); // its name can be seen, and need not be said twice
  else box.getAttribute?.('aria-label') || box.setAttribute?.('aria-labelledby', idOf(name));
  if (help) box.setAttribute?.('aria-describedby', idOf(small));
  el.wrong = (words) => {
    if (small.hidden !== !(words || help) || small.textContent !== (words || help || '')) {
      small.replaceChildren(...(words ? [icon(...ICONS.warn), words] : [help || '']));
      small.hidden = !(words || help);
    }
    el.classList.toggle('k-wrong', !!words);
    words ? box.setAttribute('aria-invalid', 'true') : box.removeAttribute('aria-invalid');
    if (words || help) box.setAttribute('aria-describedby', idOf(small));
    if (words) tell(words, true), box.focus?.();
  };
  return el;
}
/** The older name of field(). */
export const labelled = (label, box, help) => h('label', { class: 'labelled' }, h('span', {}, label), box, help && h('small', {}, help));
/** Several fields side by side where there is room. Give a field the class "k-whole" to let it have the line for itself. */
export const fields = (...all) => h('div', { class: 'k-fields' }, ...all);

const kindOf = (name) => /\.[a-z\d]{1,8}$/i.exec(name || '')?.[0].toLowerCase() || '';
/** Where files go in: dropped, or chosen with the button. One area serves the whole page when `over` is the page's element.
 *  @param title what to put here  @param text what is read, and how large it may be  @param accept ['.pdf', '.docx']
 *  @param take (files) => work with them; until it is through the area shows that it is busy. When it throws, that is said here
 *  @param pick () => opens the window of Windows to choose from, for pages that must not see the file itself; else an <input> does it
 *  @param small one line, for a page that has something already  @returns the area, with .say(text, 'bad') */
export function drop({ title = 'Drop a file here', text, sign = ICONS.page, accept = [], many = false, most = 0, choose = many ? 'Choose files' : 'Choose a file', take, pick, acts: more = [], over, small = false }) {
  const box = pick ? null : h('input', { type: 'file', multiple: many, accept: accept.join(','), hidden: true, onchange: () => (go([...box.files]), (box.value = '')) });
  const words = h('b', {}, title), line = h('p', { role: 'status' }, text || ''), press = button(choose, () => (pick ? work(pick) : box.click()));
  const el = h('div', { class: `k-drop${small ? ' k-small' : ''}`, role: 'group', 'aria-label': title }, h('span', { class: 'mark' }, icon(...sign)), h('div', { class: 'grow' }, words, line), h('div', { class: 'acts' }, ...more, press), box);
  let busyNow = false;
  el.say = (said = text || '', tone = '') => (line.replaceChildren(said), (line.className = tone));
  async function work(fn) {
    if (busyNow) return;
    busyNow = true;
    el.say();
    el.setAttribute('aria-busy', 'true');
    try {
      await busy(press, fn);
    } catch (e) {
      if (e?.message) el.say(e.message, 'bad');
    }
    el.removeAttribute('aria-busy');
    busyNow = false;
  }
  function go(files) {
    const good = files.filter((f) => !accept.length || accept.includes(kindOf(f.name))), fit = good.filter((f) => !most || f.size <= most);
    if (!files.length) return;
    if (!good.length) return el.say(`I can’t read ${kindOf(files[0].name) || 'that'} here. What works: ${accept.join(', ').replaceAll('.', '')}.`, 'bad');
    if (!fit.length) return el.say(`${good[0].name} is too large for me. ${Math.round(most / 1048576)} MB is the most.`, 'bad');
    work(() => take(many ? fit : fit.slice(0, 1)));
  }
  const room = over || el, lit = (on) => {
    if (el.classList.contains('k-lit') === on) return;
    el.classList.toggle('k-lit', on);
    words.textContent = on ? 'Let go, and I have it' : title;
  };
  const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  room.addEventListener('dragover', (e) => files(e) && el.isConnected && (e.preventDefault(), (e.dataTransfer.dropEffect = busyNow || pick ? 'none' : 'copy'), lit(!busyNow && !pick)));
  room.addEventListener('dragleave', (e) => room.contains(e.relatedTarget) || lit(false));
  room.addEventListener('drop', (e) => files(e) && el.isConnected && (e.preventDefault(), lit(false), pick || go([...e.dataTransfer.files])));
  return el;
}

// --------------------------------------------------------------------------------------- where one is, and which way ---
/** Steps of something, close together. @param list [text or element]
 *  @param at which one is being done, from 1: those before it are ticked  @param across side by side, for the stages of a page */
export const steps = (list, { at = 0, across = false } = {}) => h('ol', { class: `steps-in${across ? ' k-across' : ''}${at ? ' k-going' : ''}` }, ...list.map((x, i) => h('li', { class: at && i + 1 < at ? 'k-done' : at === i + 1 ? 'k-now' : null, 'aria-current': at === i + 1 ? 'step' : null }, across ? h('span', {}, x) : x, at && i + 1 < at ? h('span', { class: 'only-read' }, ' (done)') : null)));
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
/** The sides of one page, or a few pages that belong together, below the head. For something to set, take seg().
 *  @param all [[id, title, how many]]  @param here the one that is shown  @param go (id) shows another
 *  @returns the row; .set(id) when another one is shown without a press */
export function tabs(label, all, here, go) {
  const el = h('nav', { class: 'seg tabs', 'aria-label': label }, ...all.map(([id, title, n]) => h('button', { onclick: () => here !== id && (el.set(id), go(id)) }, h('span', {}, title), n !== undefined && h('small', {}, String(n)))));
  el.set = (id) => ((here = id), [...el.children].forEach((b, i) => (all[i][0] === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'))));
  el.set(here);
  return el;
}
/** One of a few, all of them in sight. With more than four, or long words, take select(). @param choices [[value, text]] */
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
/** When a tool was last used, in as few words as will do. */
export function lately(at, now = Date.now()) {
  if (!at) return '';
  const day = new Date(now).setHours(0, 0, 0, 0);
  return `Used ${at >= day ? 'today' : at >= day - DAY ? 'yesterday' : at >= day - 6 * DAY ? new Date(at).toLocaleDateString([], { weekday: 'long' }) : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
/** A tool on an overview: its sign, its name, one line on what it does, and when it was last used.
 *  @param area the page it leads to, whose colour it wears  @param used a time, or words of its own ("12 cards for today")
 *  @param pin { on, set: (on) => … } to keep it in the list at the left */
export function tool({ area: name, sign, title, text, used, open, pin }) {
  const last = typeof used === 'number' ? lately(used) : used;
  const el = h('div', { class: 'k-tool', 'data-area': name }, h('button', { onclick: open }, h('span', { class: 'mark' }, icon(...sign)), h('b', {}, title), h('span', {}, text), last && h('small', {}, last)));
  if (!pin) return el;
  const b = h('button', { class: 'icon-btn', onclick: () => set(!pin.on, pin.set(!pin.on)) }, icon(...ICONS.pin));
  const set = (on) => ((pin.on = on), b.setAttribute('aria-pressed', String(on)), b.setAttribute('aria-label', `Keep in the list: ${title}`), (b.title = on ? 'Take out of the list' : 'Keep in the list'));
  set(!!pin.on);
  el.append(b);
  return el;
}
/** The tools of an overview, side by side. */
export const tools = (...all) => h('div', { class: 'k-tools' }, ...all.flat().filter(Boolean));
/** A few numbers in one line. Three or four at the most, the one that counts first.
 *  @param list [{ value, label, tone: 'good' or 'bad' }] */
export const stats = (list) => h('dl', { class: 'k-stats' }, ...list.filter(Boolean).map((x) => h('div', { class: x.tone || null }, h('dt', {}, x.label), h('dd', {}, String(x.value)))));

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
  /** The question takes the place of the button and goes again. Where it needs another line, the row grows. */
  const put = (words, buttons) => flow(box.closest('.row') || box, () => {
    if (sub) swapText(sub, words);
    if (box.isConnected) swap(box, () => box.replaceChildren(...buttons), { y: 0 });
    else box.replaceChildren(...buttons);
  }, { rows: () => [...(box.parentElement?.children || [])].filter((x) => x !== box) }); // the buttons beside it make room
  const rest = (focus) => {
    clearTimeout(timer);
    const b = button(text, asks, kind);
    named(b, box.closest('.row'));
    put(was, [b]);
    sub = null;
    if (focus) b.focus();
  };
  /** Nobody is hurried: while the mouse or the keyboard is at it, the question stays. */
  const wait = () => lasts(1) !== Infinity && (timer = setTimeout(() => (box.contains(document.activeElement) && document.hasFocus?.() !== false || box.matches?.(':hover') ? wait() : rest()), lasts(8000)));
  function asks() {
    sub = box.closest('.row')?.querySelector('.sub') || null;
    was = sub ? [...sub.childNodes] : [];
    const go = button(yes, async () => (rest(), await fn()), 'danger'), stay = button(no, () => rest(true));
    put([ask], [...(sub ? [] : [h('small', {}, ask)]), go, stay]); // where the first button was stands the harmless one, for whoever pressed twice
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
/** Away with the word at the lower edge, at once: it would lie over a dialog that opens. */
export function hush() {
  const el = document.getElementById('toast');
  clearTimeout(hiding);
  if (el && !el.hidden) el.hidden = true;
}
/** A word at the lower edge, for as long as it takes to read, and longer while the mouse or the keyboard is on it.
 *  @param act [text, fn] one thing to do about it */
export function toast(text, act) {
  const el = document.getElementById('toast'), words = String(text ?? ''), was = el.hidden;
  const away = () => (clearTimeout(hiding), leave(el, () => (el.hidden = true), { y: 10 }));
  const due = lasts(Math.max(3200, 1400 + words.length * 65) + (act ? 4000 : 0)), forever = due === Infinity;
  const later = (ms) => (hiding = setTimeout(() => (el.matches?.(':hover') || el.contains?.(document.activeElement) ? later(1200) : away()), ms));
  const put = () => el.replaceChildren(h('span', {}, words), act ? h('button', { onclick: () => (away(), act[1]()) }, act[0]) : '', forever ? h('button', { class: 'shut', 'aria-label': 'Close', onclick: away }, icon('M7 7l10 10', 'M17 7L7 17')) : '');
  const goes = el.leaving; // called back on its way out
  recall(el);
  if (was || goes) put(), (el.hidden = false), arrive(el, { y: 12 });
  else reshape(el, put);
  tell(words);
  clearTimeout(hiding);
  if (!forever) later(due);
}

/** A document to read: its name and what is known about it, then its text on a sheet of paper. Long ones cost no more than short ones.
 *  @param blocks [{ id, as: 'title', 'head', 'item' or 'quote'; none is a paragraph, text, tone: 'good', 'bad' or 'wait', note: a word beside it, run }]
 *  @returns the reader, with .go(id), .find(words) => how many, .next(1 or -1) => which one that is */
export function reader({ title, text, acts: more = [], blocks, tall = false }) {
  const TAGS = { title: 'h3', head: 'h4', quote: 'blockquote' };
  const at = new Map(), page = h('div', { class: 'k-leaf' }, ...blocks.map((b) => {
    const el = h('div', { class: `k-bit${b.as ? ` k-${b.as}` : ''}${b.tone ? ` k-${b.tone}` : ''}` }, h(TAGS[b.as] || 'p', {}, b.text), b.note && (b.run ? h('button', { class: 'k-aside', onclick: b.run }, b.note) : h('small', { class: 'k-aside' }, b.note)));
    if (b.id !== undefined) at.set(b.id, el);
    return el;
  }));
  const room = h('div', { class: 'k-desk', tabindex: '0', role: 'region', 'aria-label': title }, page), key = globalThis.Highlight && globalThis.CSS?.highlights;
  let hits = [], nth = -1;
  const el = h('section', { class: `k-reader${tall ? ' k-tall' : ''}` }, h('header', {}, h('div', { class: 'grow' }, h('b', {}, title), text && h('small', {}, text)), more.length ? h('div', { class: 'acts' }, ...more) : null), room);
  const show = (part) => part?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  el.go = (id) => {
    const bit = at.get(id);
    if (!bit) return false;
    show(bit);
    bit.classList.remove('k-lit');
    void bit.offsetWidth; // so that the light begins anew when one comes twice
    bit.classList.add('k-lit');
    return true;
  };
  el.next = (step = 1) => {
    if (!hits.length) return 0;
    nth = (nth + step + hits.length) % hits.length;
    key?.set('kit-here', new Highlight(hits[nth]));
    show(hits[nth].startContainer.parentElement);
    return nth + 1;
  };
  el.find = (words) => {
    const want = String(words || '').trim().toLowerCase(), walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest('.k-aside') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    (hits = []), (nth = -1);
    for (let n; want && hits.length < 2000 && (n = walk.nextNode());) for (let i = n.data.toLowerCase().indexOf(want); i >= 0; i = n.data.toLowerCase().indexOf(want, i + want.length)) {
      const r = document.createRange();
      if (i + want.length > n.length) break; // letters that grow when they are made small
      r.setStart(n, i);
      r.setEnd(n, i + want.length);
      hits.push(r);
    }
    key?.delete('kit-here');
    hits.length ? key?.set('kit-found', new Highlight(...hits)) : key?.delete('kit-found');
    if (hits.length) el.next();
    return hits.length;
  };
  return el;
}
