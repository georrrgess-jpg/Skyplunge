// The way one has come through Bob's window: which pages, in what order, and how each of them was left (how far down, what
// was in its search, what had the keyboard). Back and forward go along it. The buttons for that and the name of the page
// stand in the strip over the sheet.
import { h, icon } from './kit.js';
import { ICONS } from '../icons.js';
import { arrive, held, part, renew } from '../motion.js';

const MOST = 40;
const FIELDS = 'button, input, select, textarea, a[href], [tabindex]';
const nameOf = (el) => (el.getAttribute('aria-label') || el.dataset?.tip || el.textContent || el.id || '').trim();

/** What had the keyboard, in words that find it again once the page has been drawn anew. */
export function spotOf(room, el) {
  if (!el || el === room || !room.contains(el)) return null;
  const same = [...room.querySelectorAll(FIELDS)].filter((x) => x.tagName === el.tagName && nameOf(x) === nameOf(el));
  return { tag: el.tagName, name: nameOf(el), nth: same.indexOf(el) };
}
export const spotIn = (room, spot) => (spot ? [...room.querySelectorAll(FIELDS)].filter((x) => x.tagName === spot.tag && nameOf(x) === spot.name)[spot.nth] || null : null);

/** The way itself. An entry is { name, detail?, key?, close?, open?, keep? }; the last three belong to something open on a page. */
export class Trail {
  constructor() {
    this.all = [];
    this.at = -1;
  }

  get here() {
    return this.all[this.at] || null;
  }

  /** Somewhere new: what lay ahead is forgotten, as in every browser. */
  add(entry) {
    const { here } = this;
    if (here && here.name === entry.name && (here.key ?? null) === (entry.key ?? null)) return here;
    this.all.splice(this.at + 1);
    this.all.push(entry);
    if (this.all.length > MOST) this.all.shift();
    this.at = this.all.length - 1;
    return entry;
  }

  peek(by) {
    return this.all[this.at + by] || null;
  }

  step(by) {
    if (this.peek(by)) this.at += by;
    return this.here;
  }
}

/**
 * The strip over the sheet: back, forward, and where one is.
 * @param step (by) => goes along the way  @param title (entry) => its name in words  @param up () => to what a detail belongs to
 */
export function strip(el, { trail, step, title, up }) {
  const arrow = (sign, by) => h('button', {
    class: 'icon-btn', 'aria-keyshortcuts': by < 0 ? 'Alt+ArrowLeft' : 'Alt+ArrowRight', onclick: () => step(by),
  }, icon(...ICONS[sign]));
  const back = arrow('back', -1), on = arrow('chevron', 1), path = h('div', { class: 'where' });
  el.append(back, on, path);
  const say = (b, by, word, keys) => {
    const to = trail.peek(by), label = to ? `${word} to ${title(to)}` : word;
    const words = to ? `${label} (${keys})` : word;
    b.disabled = !to;
    b.setAttribute('aria-label', label);
    if (b.dataset.tip !== undefined) b.dataset.tip = words;
    else b.title = words;
  };
  /** @param parts the names from the outside in; the last one is where one is  @param deep it is worth reading at once */
  return function draw(parts, deep = false) {
    say(back, -1, 'Back', 'Alt+Left');
    say(on, 1, 'Forward', 'Alt+Right');
    el.classList.toggle('deep', deep);
    // With a third name the first has no room in a narrow window: it is there still, and goes out of sight like one that is not.
    const had = parts.length > 2 || path.children.length > 3 ? [...path.children].map((x) => [x, held(x)]) : [];
    renew(path, parts.flatMap((words, i) => [
      i > 0 && icon(...ICONS.chevron),
      i < parts.length - 1
        ? h('button', { onclick: () => up(i), tabindex: deep ? 0 : -1, title: 'Up to ' + words, 'aria-label': 'Up to ' + words },
          icon(...ICONS.up), h('span', {}, words))
        : h('b', { 'aria-current': 'page', title: deep && words }, words),
    ]).filter(Boolean));
    for (const [x, was] of had) if (x.isConnected && !!was !== x.checkVisibility()) was ? part(was) : arrive(x, { y: 0 });
  };
}
