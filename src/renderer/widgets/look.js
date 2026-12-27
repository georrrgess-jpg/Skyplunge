// The sheet on which a widget's look is chosen: colour, typeface, size and what it is made of.
import { h, arrows } from '../home/kit.js';
import { dress } from './kinds.js';

const SWATCHES = ['red', 'orange', 'yellow', 'green', 'teal', 'sky', 'blue', 'violet', 'pink', 'brown', 'white'];
const SIZE = { s: 'Small', m: 'Medium', l: 'Large', xl: 'Huge' };
const PAPER = { '': 'Bob’s', dark: 'Dark', light: 'Light', colour: 'Filled', clear: 'Clear' };

/** A hue as the slider gives it, as light as the other colours are. */
export function hueColour(hue) {
  const s = 0.85, l = 0.66, a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + hue / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const hueOf = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(r, g, b), low = Math.min(r, g, b), d = top - low;
  return !d ? 0 : Math.round(60 * (top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4));
};

/** @param act (name, data) as the widgets have it: 'look', and for lists 'daily', 'afresh', 'sweep' */
export function lookSheet(w, { themes }, act) {
  const change = (look) => act('look', { look });
  const options = (label, cls, list, make) => {
    const box = h('div', { class: cls, role: 'radiogroup', 'aria-label': label, onkeydown: arrows });
    box.append(...list.map((v) => Object.assign(make(v), { value: v })));
    [...box.children].forEach((b) => b.setAttribute('role', 'radio'));
    return box;
  };
  // Custom colours and fonts can leave a group without a selection. It still needs a Tab stop.
  function mark(box, value) {
    const selected = [...box.children].find((b) => b.value === value);
    for (const b of box.children) {
      b.setAttribute('aria-checked', String(b === selected));
      b.tabIndex = b === (selected || box.firstElementChild) ? 0 : -1;
    }
  }

  const colours = options('Colour', 'w-swatches', ['', ...SWATCHES.map((n) => themes.colours[n])], (c) => {
    const b = h('button', { class: 'w-swatch', type: 'button', title: c ? SWATCHES.find((n) => themes.colours[n] === c) : 'Bob’s own', 'aria-label': c ? SWATCHES.find((n) => themes.colours[n] === c) : 'Bob’s own', onclick: () => change({ colour: c }) });
    b.style.setProperty('--c', c || 'conic-gradient(#ffb020, #ff6a4d, #ff3d9a, #8b4dff, #3d7bff, #17c9b8, #ffb020)');
    return b;
  });
  const hue = h('input', { class: 'w-hue', type: 'range', min: '0', max: '359', 'aria-label': 'Any other colour' });
  hue.addEventListener('input', () => dress(hue.closest('.w'), { ...now.look, colour: hueColour(Number(hue.value)) }, hue.closest('.w').dataset.paper !== 'light'));
  hue.addEventListener('change', () => change({ colour: hueColour(Number(hue.value)) }));

  const face = (font, name) => {
    const b = h('button', { class: 'w-font w-plain', type: 'button', title: name, onclick: () => change({ font }) }, name);
    b.style.fontFamily = FACE[font] || (font.startsWith('own:') ? `"${font.slice(4)}"` : 'var(--own)');
    return b;
  };
  const fonts = options('Font', 'w-fonts', ['', ...Object.keys(themes.fonts)], (f) => face(f, f ? themes.fonts[f] : 'Bob’s own'));
  const more = options('Fonts of this PC', 'w-fonts w-more', themes.windows.map((n) => `own:${n}`), (f) => face(f, f.slice(4)));
  more.hidden = !w.look.font.startsWith('own:');
  const sizes = options('Size', 'w-choices', Object.keys(SIZE), (s) => h('button', { class: 'w-choice', type: 'button', onclick: () => change({ size: s }) }, SIZE[s]));
  const papers = options('Background', 'w-choices', Object.keys(PAPER), (p) => h('button', { class: 'w-choice', type: 'button', onclick: () => change({ paper: p }) }, PAPER[p]));
  const pill = (text, onclick) => h('button', { class: 'w-pill', type: 'button', onclick }, text);
  const daily = w.kind === 'list' && pill('New every day', () => act('daily', { on: daily.getAttribute('aria-pressed') !== 'true' }));
  const expand = pill('More fonts', () => {
    more.hidden = !more.hidden;
    expand.setAttribute('aria-expanded', String(!more.hidden));
  });
  expand.setAttribute('aria-expanded', String(!more.hidden));
  expand.hidden = !more.childElementCount;

  let now = w;
  const el = h('div', { class: 'w-look' },
    h('h3', {}, 'Colour'), colours, hue, h('h3', {}, 'Font'), fonts, h('div', { class: 'w-foot', hidden: expand.hidden }, expand), more,
    h('h3', {}, 'Size'), sizes, h('h3', {}, 'Background'), papers,
    h('div', { class: 'w-foot' }, daily, w.kind === 'list' && pill('Untick all', () => act('afresh')), w.kind === 'list' && pill('Clear ticked', () => act('sweep')), pill('Use for all widgets', () => act('look', { look: {}, all: true }))));
  el.set = (next) => {
    now = next;
    const { colour, font, size, paper } = next.look;
    mark(colours, colour);
    if (colour) hue.value = String(hueOf(colour));
    mark(fonts, font);
    mark(more, font);
    mark(sizes, size);
    mark(papers, paper);
    if (daily) daily.setAttribute('aria-pressed', String(!!next.data.daily));
  };
  el.set(w);
  return el;
}
const FACE = { round: 'Nunito', hand: 'Caveat', marker: '"Permanent Marker"', serif: 'Fraunces', mono: '"JetBrains Mono"', type: '"Special Elite"', tall: 'Oswald', easy: 'Lexend' };
