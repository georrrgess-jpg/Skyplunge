// Both the editor and the overlay use the same drawing. The SVG's (0,0)
// is the hotspot, including during a click and at non-integer display scales.
const ns = 'http://www.w3.org/2000/svg';
const node = (tag, attrs) => {
  const el = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};
const shapes = {
  prism: 'M0 0 27 13 15 16 10 29Z',
  classic: 'M0 0 23 18 14 18 19 28 13 31 8 21 1 27Z',
  pen: 'M0 0 11 3 29 21 Q31 23 29 25 L25 29 Q23 31 21 29 L3 11Z',
  scope: 'M-7-11A13 13 0 0 1 7-11M11-7A13 13 0 0 1 11 7M7 11A13 13 0 0 1-7 11M-11 7A13 13 0 0 1-11-7M-18 0H-7M7 0H18M0-18V-7M0 7V18',
};
export function drawPointer(el, style) {
  el.classList.add('bob-pointer');
  el.classList.toggle('halo', style.halo);
  el.style.setProperty('--magnify', { small: 0.78, normal: 1, large: 1.45 }[style.scale]);
  if (el.dataset.shape === style.pointer) return;
  el.dataset.shape = style.pointer;
  const svg = node('svg', { viewBox: '0 0 36 36', 'aria-hidden': 'true' });
  const id = 'beam-' + el.id;
  const gradient = node('linearGradient', { id, x1: 0.2, y1: 0, x2: 0.8, y2: 1 });
  ['--bob', '--bob-2', '--bob-3'].forEach((color, i) => gradient.append(node('stop', { offset: i / 2, 'stop-color': 'var(' + color + ')' })));
  const scope = style.pointer === 'scope';
  const path = { d: shapes[style.pointer], 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
  svg.append(gradient,
    node('path', { ...path, stroke: '#121424', 'stroke-width': 4, fill: 'none' }),
    node('path', { ...path, stroke: scope ? 'var(--bob)' : '#fff', 'stroke-width': 2, fill: scope ? 'none' : 'url(#' + id + ')' }));
  if (scope) svg.append(node('circle', { r: 2.6, fill: '#fff', stroke: '#161923', 'stroke-width': 1.6 }));
  if (style.pointer === 'prism') svg.append(node('path', { d: 'M2.6 2.5 23 12.6 14 14.9Z', fill: '#fff', opacity: 0.65 }));
  if (style.pointer === 'pen') svg.append(
    node('path', { d: 'M1 1 10 3.5 3.5 10Z', fill: '#fff' }),
    node('path', { d: 'M0 0 4 1.2 1.2 4Z', fill: '#121424' }),
    node('path', { d: 'M17.5 25.5 25.5 17.5M7 9 20 22', stroke: '#fff', 'stroke-width': 1.7, opacity: .85 }));
  el.replaceChildren(svg);
}
