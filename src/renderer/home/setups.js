// A setup in small: its screens as they stand on the desk, with every window where it belongs.
import { h, icon } from './kit.js';
import { ICONS } from '../icons.js';

// The colour one knows a program by.
const COLOURS = {
  chrome: '#4c8bf5', msedge: '#1ba6b8', firefox: '#ff7a3c', brave: '#fb5b2e', winword: '#2f6fd6', excel: '#1f8f56', powerpnt: '#d6532f', outlook: '#2487d8', olk: '#2487d8', onenote: '#8a3fb5', explorer: '#f0b429', code: '#2b8fe0', notepad: '#5aa9d6',
  spotify: '#1fbf5b', discord: '#5b6bf0', slack: '#a5427f', 'ms-teams': '#5f63c9', teams: '#5f63c9', zoom: '#2d8cff', obsidian: '#8b6cef', notion: '#8a8f98', acrobat: '#d8352a', vlc: '#f28a1b', windowsterminal: '#6a7384', calculatorapp: '#5b7fa8', figma: '#f2603c', whatsapp: '#25b85a', steam: '#3f6f9e',
};
const OTHERS = ['#e0698b', '#d98a3a', '#7d9b3c', '#2fa39a', '#4f86c9', '#8d72d6', '#b9678f', '#6f8794'];
export function colourOf(item) {
  if (Object.hasOwn(COLOURS, item.exe)) return COLOURS[item.exe];
  let n = 7;
  for (const c of item.name) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return OTHERS[n % OTHERS.length];
}

/** The program's own picture where Windows gave it, else its first letter in its colour. */
export function badge(item) {
  if (item.icon) return h('img', { class: 'su-prog', src: item.icon, alt: '' });
  const el = h('span', { class: 'su-prog', 'aria-hidden': 'true' }, item.exe === 'explorer' ? icon(...ICONS.folder) : (item.name || '?').charAt(0).toUpperCase());
  el.style.setProperty('--own', colourOf(item));
  return el;
}

/** What the inside of a window looks like from afar. */
function inside(item) {
  const n = item.kind === 'browser' ? 5 : item.kind === 'folder' ? 6 : 4;
  return h('span', { class: `su-in ${item.kind}` }, ...Array.from({ length: n }, () => h('i')));
}

/**
 * @param s { screens, items }: items from front to back, each with its place on its screen
 * @param wide, high  the room for the picture, in pixels
 */
export function miniature(s, { wide = 320, high = 170 } = {}) {
  const screens = s.screens.length ? s.screens : [{ x: 0, y: 0, w: 1920, h: 1080, work: { x: 0, y: 0, w: 1920, h: 1040 }, main: true }];
  const left = Math.min(...screens.map((r) => r.x)), top = Math.min(...screens.map((r) => r.y));
  const w = Math.max(...screens.map((r) => r.x + r.w)) - left, tall = Math.max(...screens.map((r) => r.y + r.h)) - top;
  const gap = 10, k = Math.min((wide - gap * (screens.length - 1)) / w, (high - 16) / tall);
  const rank = [...screens].sort((a, b) => a.x - b.x);
  const el = h('div', { class: 'su-desk', role: 'img', 'aria-label': `${s.items.length} windows on ${screens.length} screen${screens.length === 1 ? '' : 's'}` });
  // Screens stand a little apart, as they do on a desk.
  const px = (n) => `${Math.round(n * 10) / 10}px`, off = (r) => rank.filter((o) => o !== r && o.x + o.w <= r.x + 1).length * gap;
  el.style.width = px(w * k + gap * (screens.length - 1));
  el.style.height = px(tall * k + 16);
  screens.forEach((r, i) => {
    const mon = h('div', { class: 'su-mon' }), glass = h('div', { class: 'su-glass' });
    Object.assign(mon.style, { left: px((r.x - left) * k + off(r)), top: px((r.y - top) * k), width: px(r.w * k), height: px(r.h * k) });
    const mine = s.items.filter((it) => it.screen === i), away = mine.filter((it) => it.state === 'min');
    mine.filter((it) => it.state !== 'min' && it.at).reverse().forEach((it) => { // the front one last, on top
      const at = it.state === 'max' ? { x: 0, y: 0, w: r.work.w, h: r.work.h } : it.at;
      const ww = Math.max(at.w * k, 14), hh = Math.max(at.h * k, 11);
      const win = h('div', { class: `su-win${ww < 44 || hh < 34 ? ' small' : ''}`, title: it.title || it.name }, h('b'), inside(it), badge(it), ww > 74 && hh > 58 && h('span', { class: 'su-tag' }, it.name));
      win.style.setProperty('--own', colourOf(it));
      Object.assign(win.style, { left: px((r.work.x - r.x + at.x) * k), top: px((r.work.y - r.y + at.y) * k), width: px(ww - 1), height: px(hh - 1) });
      glass.append(win);
    });
    glass.append(h('div', { class: 'su-bar' }, ...[...new Map([...mine.filter((it) => !it.at && it.state !== 'min'), ...away].map((it) => [it.name, it])).values()].slice(0, 6).map((it) => {
      const dot = h('i', { title: it.name });
      dot.style.background = colourOf(it);
      return dot;
    })));
    mon.append(glass);
    el.append(mon);
  });
  return el;
}
