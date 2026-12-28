// Draws the six places of the ring: for the window at the mouse (ring.js) and for Settings (settings-ring.js).
import { svg } from './icons.js';
import { PLACES, spot } from './ring-turn.js';

const NS = 'http://www.w3.org/2000/svg', HALF = 170;
export const FAR = 113, OUT = 157, IN = 70; // of the places: their middle and their edges
const GAP = 9; // half of what lies between two

/** The outline of a place that points up; the others are the same, turned. */
function outline() {
  const at = (r, side) => { const a = Math.PI / 6 - GAP / r; return `${(Math.sin(a) * r * side).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`; };
  return `M${at(OUT, -1)}A${OUT} ${OUT} 0 0 1 ${at(OUT, 1)}L${at(IN, 1)}A${IN} ${IN} 0 0 0 ${at(IN, -1)}Z`;
}

/** @param shape the drawing they go into  @returns { parts, buttons }, clockwise from the top */
export function drawPlaces(shape) {
  const parts = [], buttons = [];
  for (let i = 0; i < PLACES; i++) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `rotate(${i * 60})`);
    for (const name of ['rim', 'at']) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', outline());
      p.setAttribute('class', name);
      g.append(p);
    }
    shape.append(g);
    parts.push(g);
    const b = document.createElement('button'), { x, y } = spot(i, FAR);
    b.type = 'button';
    b.className = 'place blank';
    Object.assign(b.style, { left: `${HALF + x}px`, top: `${HALF + y}px` });
    buttons.push(b);
  }
  return { parts, buttons };
}

/** @param p { icon, t, price } */
export function fill(b, p) {
  const name = document.createElement('b');
  name.textContent = p.t;
  b.innerHTML = svg(p.icon);
  b.append(name);
  if (p.price) b.append(Object.assign(document.createElement('small'), { textContent: p.price }));
}
