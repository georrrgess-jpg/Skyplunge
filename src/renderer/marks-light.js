// The marks over a window that is no linked tab: two calm colors on the words, a small sign beside each, and "3 of 14" at the
// edge. Only to be looked at: a press goes through to the window under it.
import { calm } from './ease.js';

const NS = 'http://www.w3.org/2000/svg';
// The same four signs as in a linked page (browser-extension/marks.js) and in a PDF.
export const SIGNS = [['M8 3.2l1.5 3 3.3.5-2.4 2.3.6 3.3L8 10.7l-3 1.6.6-3.3L3.2 6.7l3.3-.5z', true], ['M6.7 3.5 5.7 12.5M10.3 3.5 9.3 12.5M3.5 6.3h9M3.2 9.7h9'], ['M3.7 8.3l2.9 2.9 5.7-6.2'], ['M8 3.8v5M8 11.7v.3']];
export function sign(kind) {
  const el = document.createElement('i'), svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  el.className = 'mk-sign';
  svg.setAttribute('viewBox', '0 0 16 16');
  path.setAttribute('d', SIGNS[kind][0]);
  if (SIGNS[kind][1]) path.setAttribute('class', 'mk-full');
  svg.append(path);
  el.append(svg);
  return el;
}

let layer = null;
/** @param data { marks: [{ kind 0 to 3, night, now, left: where its line begins, boxes: [{ x, y, w, h }] }], count: { at, of, x, y, night } } or null */
export function marksLight(data) {
  const fresh = !layer;
  layer?.remove();
  layer = null;
  if (!data) return;
  const node = (cls, css = {}) => { const el = document.createElement('div'); el.className = cls; Object.assign(el.style, css); return el; }, px = (n) => `${Math.round(n)}px`;
  layer = node('marks-light');
  layer.setAttribute('aria-hidden', 'true');
  const taken = [];
  for (const m of data.marks) {
    const group = node(`mk ${m.kind === 3 ? 'against' : 'main'}${m.night ? ' night' : ''}${m.now ? ' now' : ''}`), [first] = m.boxes;
    for (const b of m.boxes) group.append(node('mk-words', { left: px(b.x - 2), top: px(b.y - 2), width: px(b.w + 4), height: px(b.h + 4) }));
    const s = sign(m.kind);
    // In the margin beside its line, or on the corner of the first word where there is none.
    let x = (m.left ?? first.x) - 22, y = first.y + first.h / 2 - 8;
    if (x < 2) x = first.x - 8, y = first.y - 11;
    while (taken.some(([a, b]) => Math.abs(a - x) < 15 && Math.abs(b - y) < 17)) y += 18;
    taken.push([x, y]);
    Object.assign(s.style, { left: px(x), top: px(y) });
    group.append(s);
    layer.append(group);
  }
  if (data.count) {
    const { at, of, x, y, night } = data.count, box = node(`mk-count${night ? ' night' : ''}`), big = document.createElement('b'), small = document.createElement('span'), keys = document.createElement('small');
    big.textContent = at || of;
    small.textContent = at ? `of ${of}` : of === 1 ? 'mark' : 'marks';
    keys.textContent = '↑ ↓ Esc';
    box.append(big, small, keys);
    layer.append(box);
    document.body.append(layer);
    box.style.left = px(Math.max(4, Math.min(innerWidth, x) - box.offsetWidth - 22)); // beside the scroll bar, not on it
    box.style.top = px(Math.max(4, Math.min(innerHeight - box.offsetHeight - 4, y - box.offsetHeight / 2)));
  }
  document.body.append(layer);
  if (fresh && !calm()) layer.classList.add('mk-arrive');
}
