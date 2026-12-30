'use strict';
// What a finished diagram consists of: named items at a place, each made of a few
// simple shapes. The board draws and moves the items; toSvg makes a file of them.
//
//   item: { id, x, y, els: [...], enter, tip, turn }
//   els:  { t: 'rect', x, y, w, h, r } | { t: 'path', d } | { t: 'circle', x, y, r } | { t: 'text', x, y, s, v }
//         each with fill, stroke, sw, dash, o; text also with b (weight), a (start, middle, end), mono (letters of one width)
//         { t: 'g', x, y, k, turn, els, o, move } is a picture of its own inside an item. move: { how, ms, by, at, wait }
//         clip: an outline outside of which nothing of it is seen. move
//         says how it moves by itself on the board: 'spin', 'sway', 'beat', 'rise', 'flow', 'glow', 'bob' or 'push'
//   k (size, 1), dim (how clear, 1) and knob ({ name, ... }, a handle that can be dragged) belong to an item as a whole
//   enter: how it appears: 'pop', 'fade', 'draw', 'up' or 'right' (grows from its base)
const { wrap, widthOf, small } = require('./text');

const f = (n) => (Number.isFinite(n) ? Number(n.toFixed(2)) : 0);
const FONT = "Onest, 'Segoe UI', sans-serif", MONO = "'Cascadia Mono', Consolas, 'DejaVu Sans Mono', monospace";

class Scene {
  constructor(theme, prefix = '') {
    this.theme = theme;
    this.prefix = prefix; // keeps names apart when several drawings share a page
    this.items = [];
    this.fills = {}; // gradients by name
    this.ids = new Map();
    this.motion = []; // what travels, see moves()
  }

  /**
   * Something travels along a line of the drawing, and the things at its ends light up when it leaves and arrives.
   * @param on the item in whose own place `d` is drawn  @param from, to items  @param at which moves go together, and in what order
   */
  moves(on, d, { from, to, at = 0 } = {}) {
    const own = (id) => (id === undefined ? undefined : this.prefix + id);
    this.motion.push({ on: own(on), d, from: own(from), to: own(to), at });
  }

  /** @returns the item, to which shapes can be added */
  item(id, { x = 0, y = 0, enter = 'fade', tip = '' } = {}, els = []) {
    // The same name twice would make two things move as one.
    const n = (this.ids.get(id) || 0) + 1;
    this.ids.set(id, n);
    id = this.prefix + id;
    const it = { id: n > 1 ? `${id}~${n}` : id, x: f(x), y: f(y), enter, els: [] };
    if (tip) it.tip = tip;
    els.flat().forEach((e) => e && it.els.push(e));
    this.items.push(it);
    return it;
  }

  /** Light on something round, from its upper left. @param stops colours from the middle outwards, each a colour or [colour, how solid] */
  light(name, stops, { cx = 0.36, cy = 0.3, r = 0.78 } = {}) {
    name = this.prefix + name;
    this.fills[name] = { stops, cx, cy, r };
    return `url(#${name})`;
  }

  /** @param user [from, to] where it begins and ends across, for a level line, which has no height of its own */
  gradient(name, stops, { x1 = 0, y1 = 0, x2 = 1, y2 = 0, user } = {}) {
    name = this.prefix + name;
    this.fills[name] = { stops, x1, y1, x2, y2, ...(user ? { user } : {}) };
    return `url(#${name})`;
  }

  /** Puts another drawing into this one. */
  add(other, dx, dy) {
    other.shift(dx, dy);
    this.items.push(...other.items);
    Object.assign(this.fills, other.fills);
    this.motion.push(...(other.motion || []));
  }

  /** Moves everything, for a title above it or a margin around it. */
  shift(dx, dy, from = 0) {
    for (const it of this.items.slice(from)) {
      it.x = f(it.x + dx);
      it.y = f(it.y + dy);
    }
  }
}

const rect = (x, y, w, h, r, set) => ({ t: 'rect', x: f(x), y: f(y), w: f(Math.max(0, w)), h: f(Math.max(0, h)), r: f(Math.min(r, w / 2, h / 2)), ...set });
const path = (d, set) => ({ t: 'path', d, fill: 'none', ...set });
const circle = (x, y, r, set) => ({ t: 'circle', x: f(x), y: f(y), r: f(r), ...set });
/** One line of words; y is its middle. */
const text = (v, x, y, s, set = {}) => ({ t: 'text', v: set.mono ? String(v) : small(v), x: f(x), y: f(y + s * 0.352), s, b: 600, a: 'middle', ...set });
/** Several lines around a middle, from wrap(). */
const words = (block, x, y, set = {}) => {
  const { lines, size, weight, lead } = block, step = size * lead;
  return lines.map((l, i) => text(l, x, y + (i - (lines.length - 1) / 2) * step, size, { b: weight, ...set }));
};

const group = (els, { x = 0, y = 0, k = 1, ...set } = {}) => ({ t: 'g', x: f(x), y: f(y), k: Number(k.toFixed(4)), els, ...set });

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '');

/** The same outline has the same name, wherever it stands on a page. */
const clipId = (d) => `cut${[...d].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36)}`;

// A colour, a path or a number may come from what somebody wrote, so nothing goes in without being escaped, not only the words.
function shape(e) {
  if (e.t === 'g') return `<g transform="translate(${esc(e.x)} ${esc(e.y)})${e.turn ? ` rotate(${esc(e.turn)})` : ''}${e.k !== 1 ? ` scale(${esc(e.k)})` : ''}"${e.o !== undefined ? ` opacity="${esc(e.o)}"` : ''}>${e.clip ? `<clipPath id="${clipId(e.clip)}"><path d="${esc(e.clip)}"/></clipPath><g clip-path="url(#${clipId(e.clip)})">${e.els.map(shape).join('')}</g>` : e.els.map(shape).join('')}</g>`;
  const paint = `${e.fill !== undefined ? ` fill="${esc(e.fill)}"` : ''}${e.stroke ? ` stroke="${esc(e.stroke)}" stroke-width="${esc(e.sw || 1.5)}"` : ''}${e.dash ? ` stroke-dasharray="${esc(e.dash)}"` : ''}${e.o !== undefined ? ` opacity="${esc(e.o)}"` : ''}`;
  if (e.t === 'rect') return `<rect x="${esc(e.x)}" y="${esc(e.y)}" width="${esc(e.w)}" height="${esc(e.h)}" rx="${esc(e.r || 0)}"${paint}/>`;
  if (e.t === 'circle') return `<circle cx="${esc(e.x)}" cy="${esc(e.y)}" r="${esc(e.r)}"${paint}/>`;
  if (e.t === 'path') return `<path d="${esc(e.d)}"${paint}${e.stroke ? ' stroke-linecap="round" stroke-linejoin="round"' : ''}${e.k ? ` transform="translate(${esc(e.k[0])} ${esc(e.k[1])}) scale(${esc(e.k[2])})"` : ''}/>`;
  if (e.t === 'image') return `<image x="${esc(e.x)}" y="${esc(e.y)}" width="${esc(e.w)}" height="${esc(e.h)}" href="${esc(e.href)}" preserveAspectRatio="xMidYMid meet"/>`;
  return `<text x="${esc(e.x)}" y="${esc(e.y)}" font-size="${esc(e.s)}" font-weight="${esc(e.b)}" text-anchor="${esc(e.a)}"${e.mono ? ` font-family="${MONO}"` : e.s >= 20 ? ' letter-spacing="-0.02em"' : ''}${paint}>${esc(e.v)}</text>`;
}

function toSvg({ w, h, paper, items, fills = {}, title = '' }) {
  const defs = Object.entries(fills).map(([id, g]) => {
    const stops = g.stops.map((c, i) => `<stop offset="${f(i / (g.stops.length - 1))}" ${Array.isArray(c) ? `stop-color="${esc(c[0])}" stop-opacity="${esc(c[1])}"` : `stop-color="${esc(c)}"`}/>`).join('');
    if (g.r) return `<radialGradient id="${esc(id)}" cx="${esc(g.cx)}" cy="${esc(g.cy)}" r="${esc(g.r)}">${stops}</radialGradient>`;
    return `<linearGradient id="${esc(id)}" ${g.user ? `gradientUnits="userSpaceOnUse" x1="${f(g.user[0])}" y1="0" x2="${f(g.user[1])}" y2="0"` : `x1="${esc(g.x1)}" y1="${esc(g.y1)}" x2="${esc(g.x2)}" y2="${esc(g.y2)}"`}>${stops}</linearGradient>`;
  }).join('');
  const body = items.map((it) => `<g${it.x || it.y || it.k ? ` transform="translate(${esc(it.x)} ${esc(it.y)})${it.k ? ` scale(${esc(it.k)})` : ''}${it.turn ? ` rotate(${esc(it.turn)})` : ''}"` : ''}${it.dim !== undefined ? ` opacity="${esc(it.dim)}"` : ''}>${it.els.map(shape).join('')}</g>`).join('');
  // Scenery goes over the edge, which a page of another shape would show.
  const edge = items.some((it) => /^back/.test(it.id)) ? `page${Math.round(w)}x${Math.round(h)}` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${esc(w)} ${esc(h)}" width="${esc(w)}" height="${esc(h)}" font-family="${FONT}">${title ? `<title>${esc(title)}</title>` : ''}${defs || edge ? `<defs>${defs}${edge ? `<clipPath id="${edge}"><rect width="${w}" height="${h}"/></clipPath>` : ''}</defs>` : ''}<rect width="${w}" height="${h}" fill="${esc(paper)}"/>${edge ? `<g clip-path="url(#${edge})">${body}</g>` : body}</svg>`;
}

module.exports = { Scene, rect, path, circle, group, text, words, toSvg, wrap, widthOf, f, esc };
