// How a text reads, to choose from: its level on a scale, its dialect, and its style. The card beside a text, the typing
// controls and the Writing page all use this one. What there is to choose comes from the main process (manner/lists.js),
// never from here. Choosing something tells `pick` what changes: { level: 'simple' }, or null to leave it as it is.
import { arrive, recall, swapText } from './motion.js';

const make = (tag, props = {}, ...inside) => {
  const { attrs = {}, ...own } = props, el = Object.assign(document.createElement(tag), own);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...inside.filter((x) => x !== null && x !== undefined));
  return el;
};
const ASIS = 'As it is';
const CHANGE = [['lightly', 'Lightly', 'Only what needs it'], ['clearly', 'Clearly', 'In other words'], ['wholly', 'Wholly', 'Built anew, same facts']];
const LENGTH = [['shorter', 'Shorter', ''], ['longer', 'Longer', '']];
const FIRST = 4; // so many dialects of a language are there at once, the others behind "More"
const NAMES = { en: 'English', pt: 'Portuguese', es: 'Spanish', de: 'German', fr: 'French' };

/** "British English" is "British" where the language is clear. */
export const short = (name, tongue) => {
  const own = NAMES[tongue] || '';
  return name.replace(new RegExp(`\\s*${own}( of )?`), (_, of) => (of ? '' : ' ')).trim() || name;
};
export const nameOf = (key, offers) => [...(offers.levels || []), ...(offers.dialects || []), ...(offers.tones || [])].find((x) => x.key === key)?.name || '';
export const tongueOf = (tongue) => NAMES[tongue] || '';

/** In a group of choices the arrow keys go along, Home and End to its ends. What has the keyboard is chosen with Enter or Space, as a choice may cost something. */
function keyed(box, all) {
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], list = all().filter((b) => b.checkVisibility()), at = list.indexOf(document.activeElement);
    const to = at < 0 ? null : step ? list[(at + step + list.length) % list.length] : e.key === 'Home' ? list[0] : e.key === 'End' ? list.at(-1) : null;
    if (!to) return;
    e.preventDefault();
    for (const b of all()) b.tabIndex = b === to ? 0 : -1;
    to.focus();
  });
}
function choose(all, key) {
  const on = all.find((b) => b.dataset.v === (key || '')) || null;
  for (const b of all) b.setAttribute('aria-checked', String(b === on)), (b.tabIndex = b === (on || all[0]) ? 0 : -1);
  return on;
}
/** A row of chips of which one holds. @param named the words above it, which also name it for a screen reader */
function chips(named, pick, { bare = false } = {}) {
  const box = make('div', { className: 'mp-chips', attrs: { role: 'radiogroup', 'aria-label': named } });
  const el = make('div', { className: 'mp-group' }, bare ? null : make('b', { className: 'mp-name', textContent: named, attrs: { 'aria-hidden': 'true' } }), box);
  let all = [], made = '';
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) pick(b.dataset.v || null);
  });
  keyed(box, () => all);
  return { el, box, set(items, value) {
    const now = items.map((i) => i.join('|')).join('\n');
    if (now !== made) {
      made = now;
      all = [['', ASIS, ''], ...items].map(([v, name, line]) => make('button', { className: 'mp-chip', type: 'button', title: line || '', attrs: { role: 'radio', 'data-v': v } }, make('span', { textContent: name })));
      box.replaceChildren(...all);
    }
    choose(all, value);
  }, all: () => all };
}

/** "at about grade 9", and no grades that no school has. */
export const gradeIn = (grade) => (grade > 12.5 ? 'above grade 12' : `at about grade ${Math.max(1, Math.round(grade))}`);

/** Where a text lies on the scale, 0 to 5 and between: by its grade where there is one, else by its band. */
export function placeOn(scale, measured) {
  if (!measured) return null;
  const { grade, band } = measured, at = scale.findIndex((l) => l.key === band);
  if (!Number.isFinite(grade)) return at < 0 ? null : at;
  // The middles of the bands, one after the other; what lies between two of them stands between them.
  const mid = [3, 5.5, 8, 10.5, 13.5, 16].slice(0, scale.length);
  if (grade <= mid[0]) return 0;
  const i = mid.findIndex((m) => grade < m);
  return i < 0 ? scale.length - 1 : i - 1 + (grade - mid[i - 1]) / (mid[i] - mid[i - 1]);
}

/** The level: six steps, each higher than the one before, and the school grades below. @param look (key or null) => this one is being looked at */
function level(pick, look = () => {}) {
  const asIs = make('button', { className: 'mp-chip mp-asis', type: 'button', attrs: { role: 'radio', 'data-v': '' } }, make('span', { textContent: ASIS }));
  const steps = make('div', { className: 'mp-steps' }), dot = make('i', { className: 'mp-dot', hidden: true, attrs: { 'aria-hidden': 'true' } });
  const box = make('div', { className: 'mp-scale', attrs: { role: 'radiogroup', 'aria-label': 'Level' } }, asIs, steps);
  const name = make('b'), line = make('span'), says = make('p', { className: 'mp-says', attrs: { 'aria-hidden': 'true' } }, name, line), now = make('p', { className: 'mp-now', hidden: true });
  const grades = make('div', { className: 'mp-grades', attrs: { role: 'radiogroup', 'aria-label': 'Or a school grade. It is for readers of that grade' } });
  const el = make('div', { className: 'mp-group mp-level' }, box, says, now, make('div', { className: 'mp-grade' }, make('b', { className: 'mp-name', textContent: 'Or for readers in grade', attrs: { 'aria-hidden': 'true' } }), grades));
  let scale = [], years = [], stops = [], marks = [], value = null, made = '';
  const tell = (key) => {
    const l = [...scale, ...years].find((x) => x.key === key);
    const [a, b] = l ? [l.name, l.line] : [ASIS, 'I leave the level as it is'];
    if (name.textContent !== a) swapText(name, a), swapText(line, b);
  };
  for (const [what, back] of [['pointerover', false], ['focusin', false], ['pointerleave', true], ['focusout', true]]) el.addEventListener(what, (e) => {
    const b = back ? null : e.target.closest?.('[data-v]');
    if (back || b) tell(back ? value : b.dataset.v), look(back ? value : b.dataset.v || null);
  });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) pick(b.dataset.v || null);
  });
  keyed(box, () => [asIs, ...stops]);
  keyed(grades, () => marks);
  return { el, set({ levels, value: v, measured }) {
    const key = levels.map((l) => l.key).join();
    if (key !== made) {
      made = key;
      scale = levels.filter((l) => !l.grade);
      years = levels.filter((l) => l.grade);
      stops = scale.map((l, i) => make('button', { className: 'mp-stop', type: 'button', attrs: { role: 'radio', 'data-v': l.key, 'aria-label': `${l.name}. ${l.line}` } }, make('i'), make('span', { textContent: l.name, attrs: { 'aria-hidden': 'true' } })));
      stops.forEach((b, i) => b.style.setProperty('--i', String(i)));
      marks = years.map((l) => make('button', { className: 'mp-year', type: 'button', textContent: String(l.grade), attrs: { role: 'radio', 'data-v': l.key, 'aria-label': l.name } }));
      steps.replaceChildren(...stops, dot);
      grades.replaceChildren(...marks);
      grades.parentElement.hidden = !marks.length;
    }
    value = v || null;
    const on = choose([asIs, ...stops], years.some((y) => y.key === value) ? '-' : value), at = stops.indexOf(on);
    if (!on) for (const b of [asIs, ...stops]) b.tabIndex = b === asIs ? 0 : -1;
    choose(marks, value);
    stops.forEach((b, i) => b.classList.toggle('under', i < at));
    const here = placeOn(scale, measured);
    dot.hidden = here === null;
    if (here !== null) dot.style.setProperty('--at', String(here));
    now.hidden = here === null;
    if (here !== null) now.replaceChildren(make('i', { attrs: { 'aria-hidden': 'true' } }), `Your text reads ${Number.isFinite(measured.grade) ? gradeIn(measured.grade) : `at “${scale[Math.round(here)].name}”`} now`);
    if (!el.contains(document.activeElement) && !el.matches(':hover')) tell(value);
  } };
}

/** The dialects of one language. @param o.named says the language above it, where there are several */
export function dialect(pick, { named = '' } = {}) {
  const row = chips(named || 'Dialect', pick, { bare: !named }), more = make('button', { className: 'mp-more', type: 'button', attrs: { 'aria-expanded': 'false' } }, 'More');
  let open = false, items = [], value = null, tongue = 'en';
  const draw = () => {
    const shown = open ? items : items.filter((d, i) => i < FIRST || d.key === value);
    row.set(shown.map((d) => [d.key, short(d.name, d.tongue), d.line]), value);
    more.hidden = open || shown.length === items.length;
    row.box.append(more);
  };
  more.addEventListener('click', () => {
    const had = row.all().length;
    open = true;
    draw();
    row.all().slice(had).forEach((b) => arrive(b, { x: -6, y: 0 }));
    row.all()[had]?.focus({ preventScroll: true });
  });
  return { el: row.el, set({ dialects, value: v, tongue: t = 'en' }) {
    if (t !== tongue) open = false;
    tongue = t;
    items = dialects.filter((d) => d.tongue === t);
    value = items.some((d) => d.key === v) ? v : null;
    draw();
  } };
}

/** How it sounds, how much of it is changed, and how long it gets. @param o.only which of them: a lasting choice has no "how much" */
function style(pick, { only = ['change', 'length', 'tone'] } = {}) {
  const part = { change: chips('How much I change', (v) => pick({ change: v })), length: chips('Length', (v) => pick({ length: v })), tone: chips('Tone', (v) => pick({ tone: v })) };
  return { el: make('div', { className: 'mp-group mp-style' }, ...only.map((k) => part[k].el)), set({ tones, choice }) {
    part.change.set(CHANGE, choice.change);
    part.length.set(LENGTH, choice.length);
    part.tone.set(tones.map((t) => [t.key, t.name, t.line]), choice.tone);
  } };
}

/**
 * The groups open, one below the other: for a page.
 * @param o.look (level or null) => the pointer or the keyboard is on this one
 * @param o.only which of 'level', 'style'  @param o.style what of the style
 * @returns { el, set({ offers, choice, measured }) }
 */
export function mannerOpen({ pick, look, only = ['level', 'style'], styles }) {
  const part = { level: level((v) => pick({ level: v }), look), style: style(pick, { only: styles }) };
  return { el: make('div', { className: 'mp mp-open' }, ...only.map((k) => part[k].el)), set({ offers, choice = {}, measured }) {
    if (only.includes('level')) part.level.set({ levels: offers.levels, value: choice.level, measured });
    if (only.includes('style')) part.style.set({ tones: offers.tones, choice });
  } };
}

/**
 * A row of buttons that say what holds, each opening its own choices: for where there is little room.
 * @param o.pick   (patch) => it is chosen
 * @param o.opened (which or '') => another one is open, or none
 * @param o.change what changes the size of the place they are in: (fn) => fn()
 * @returns { row, sheet, set({ offers, choice, measured, tongue }), open(which), close() }
 */
export function mannerPills({ pick, opened = () => {}, change = (fn) => fn(), styles }) {
  const CHEVRON = 'M8 10l4 4 4-4', KINDS = { level: 'Level', dialect: 'English', style: 'Style' };
  const part = { level: level((v) => pick({ level: v })), dialect: dialect((v) => pick({ dialect: v })), style: style(pick, { only: styles }) };
  const sheet = make('div', { className: 'mp mp-sheet', hidden: true }), row = make('div', { className: 'mp-pills', attrs: { role: 'group', 'aria-label': 'How it reads' } });
  let which = '';
  const pills = Object.entries(KINDS).map(([key, name]) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', CHEVRON);
    svg.append(path);
    const words = make('span', { textContent: name }), b = make('button', { className: 'mp-pill', type: 'button', attrs: { 'aria-expanded': 'false', 'data-k': key } }, words, svg);
    b.addEventListener('click', () => api.open(which === key ? '' : key));
    row.append(b);
    return { key, b, words };
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !which) return;
    e.preventDefault();
    e.stopPropagation();
    const back = pills.find((p) => p.key === which).b;
    api.open('');
    back.focus();
  });
  const api = { row, sheet, get which() { return which; },
    open(key) {
      if (key === which) return;
      const was = which;
      which = key;
      for (const p of pills) p.b.setAttribute('aria-expanded', String(p.key === key));
      change(() => {
        if (key) sheet.replaceChildren(part[key].el);
        recall(sheet);
        sheet.hidden = !key;
      });
      if (key) arrive(part[key].el, { y: was ? 0 : -6 });
      opened(key);
    },
    close: () => api.open(''),
    set({ offers, choice = {}, measured, tongue = 'en' }) {
      part.level.set({ levels: offers.levels, value: choice.level, measured });
      part.dialect.set({ dialects: offers.dialects, value: choice.dialect, tongue });
      part.style.set({ tones: offers.tones, choice });
      const said = {
        level: nameOf(choice.level, offers), dialect: choice.dialect && offers.dialects.some((d) => d.key === choice.dialect && d.tongue === tongue) ? short(nameOf(choice.dialect, offers), tongue) : '',
        style: [choice.tone && nameOf(choice.tone, offers), choice.length && LENGTH.find((l) => l[0] === choice.length)?.[1], choice.change && CHANGE.find((c) => c[0] === choice.change)?.[1]].filter(Boolean).join(', '),
      };
      for (const p of pills) {
        const kind = p.key === 'dialect' ? NAMES[tongue] || 'Dialect' : KINDS[p.key], words = said[p.key] || kind;
        if (p.words.textContent !== words) swapText(p.words, words);
        p.b.classList.toggle('on', !!said[p.key]);
        p.b.setAttribute('aria-label', said[p.key] ? `${kind}: ${said[p.key]}` : `${kind}: as it is`);
        if (p.key === 'dialect') p.b.hidden = !offers.dialects.some((d) => d.tongue === tongue);
      }
    } };
  return api;
}
