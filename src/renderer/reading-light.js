// Project a literal text match without selecting, moving or copying the underlying document.
import { calm } from './ease.js';

let layer, timer;
export function readingLight(data) {
  clearTimeout(timer);
  layer?.remove();
  layer = null;
  if (!data?.boxes?.length) return;
  const { boxes, mode, index, count, ink } = data;
  const node = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
  layer = node('div', 'reading-light');
  layer.dataset.mode = mode;
  layer.dataset.ink = ink || 'gold';
  layer.setAttribute('aria-hidden', 'true');
  const focus = mode === 'focus', first = boxes[0];
  const x = Math.min(...boxes.map((r) => r.x)), y = Math.min(...boxes.map((r) => r.y));
  const right = Math.max(...boxes.map((r) => r.x + r.w)), end = Math.max(...boxes.map((r) => r.y + r.h));
  function add(cls, x, y, w, h) {
    const el = node('div', cls);
    Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    layer.append(el);
    return el;
  }
  if (focus) add('light-cut', x - 9, y - 8, right - x + 18, end - y + 16);
  boxes.forEach((r, i) => add('light-mark', r.x - 2, r.y - 1, r.w + 4, r.h + 2).style.setProperty('--delay', Math.min(i * 38, 280) + 'ms'));
  document.body.append(layer);
  if (mode !== 'all') {
    const tag = node('div', 'light-key');
    const title = node('b', '');
    title.textContent = focus ? 'Right here' : mode === 'line' ? 'Full line' : count > 1 ? (index + 1) + ' of ' + count : 'Found it';
    const next = node('span', '');
    next.textContent = data.pointer ? '“Clear spotlight”' : focus ? '“Show the whole line”' : mode === 'line' ? '“Clear spotlight”' : '“Help more”';
    tag.append(title, next);
    layer.append(tag);
    const above = y > tag.offsetHeight + 26 && (end > innerHeight * .52 || end + tag.offsetHeight + 26 > innerHeight);
    tag.style.left = Math.max(5, Math.min(innerWidth - tag.offsetWidth - 5, first.x + first.w / 2 - tag.offsetWidth / 2)) + 'px';
    tag.style.top = Math.max(3, Math.min(innerHeight - tag.offsetHeight - 3, above ? y - 21 - tag.offsetHeight : end + 21)) + 'px';
    if (tag.offsetTop < end && tag.offsetTop + tag.offsetHeight > y) tag.remove();
    else {
      tag.classList.toggle('above', above);
      tag.style.setProperty('--tip', Math.max(13, Math.min(tag.offsetWidth - 13, first.x + first.w / 2 - tag.offsetLeft)) + 'px');
    }
  }
  if (!calm()) layer.classList.add('arrive-light');
  timer = setTimeout(() => readingLight(null), 30000);
}
addEventListener('resize', () => readingLight(null));
