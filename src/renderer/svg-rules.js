// Which parts of a drawing Bob lets in. A drawing that came as text may be a model's, a file's or an old one of his own, and could
// carry scripts, looks for the whole window, or addresses on the internet. What is not on this list does not exist. One list for
// all: ../main/art/clean-svg.js goes by it with text, and drawingFrom() below with what a window has parsed.
const NUMBERS = /^[-+0-9.,eE\s%]*$/;
const FUNCTION = /^(?:\s*(?:translate|scale|rotate|skewX|skewY|matrix)\s*\([-+0-9.,eE\s]*\)(?:\s*(?:,\s*)?(?:translate|scale|rotate|skewX|skewY|matrix)\s*\([-+0-9.,eE\s]*\))*\s*,?)?$/;
const COLOUR = /^(?:#[0-9a-f]{3,8}|[a-z]{3,24}|(?:rgb|rgba|hsl|hsla)\([-+0-9.,%\s/deg]*\)|url\(#[\w-]{1,60}\))$/i;
const WORD = /^[\w\s,'"-]{0,120}$/;
const HERE = /^#[\w-]{1,60}$/;

const PAINT = { fill: COLOUR, stroke: COLOUR, 'stop-color': COLOUR, 'flood-color': COLOUR, 'lighting-color': COLOUR, color: COLOUR, 'fill-opacity': NUMBERS, 'stroke-opacity': NUMBERS, 'stop-opacity': NUMBERS, 'flood-opacity': NUMBERS, opacity: NUMBERS, 'stroke-width': NUMBERS, 'stroke-dasharray': /^(?:none|[-+0-9.,eE\s%]*)$/, 'stroke-dashoffset': NUMBERS, 'stroke-miterlimit': NUMBERS, 'stroke-linecap': /^(?:round|butt|square)$/, 'stroke-linejoin': /^(?:round|miter|bevel)$/, 'fill-rule': /^(?:evenodd|nonzero)$/, 'clip-rule': /^(?:evenodd|nonzero)$/, 'paint-order': WORD, 'mix-blend-mode': /^(?:normal|multiply|screen|overlay|darken|lighten|soft-light|hard-light|color-dodge|color-burn)$/ };
const LETTERS = { 'font-family': WORD, 'font-size': /^[0-9.]+(?:px|%|em)?$/, 'font-weight': /^(?:normal|bold|bolder|lighter|[1-9]\d{0,2}|1000)$/, 'font-style': /^(?:normal|italic)$/, 'text-anchor': /^(?:start|middle|end)$/, 'dominant-baseline': /^[a-z-]{1,20}$/, 'letter-spacing': /^-?[0-9.]+(?:px|em)?$/, 'text-decoration': /^(?:none|underline)$/ };
const LOCAL = /^url\(#[\w-]{1,60}\)$/;
const EVERY = { id: /^[\w-]{1,60}$/, transform: FUNCTION, 'clip-path': LOCAL, mask: LOCAL, filter: LOCAL, ...PAINT, ...LETTERS };
const UNITS = /^(?:userSpaceOnUse|objectBoundingBox)$/, BOX = { x: NUMBERS, y: NUMBERS, width: NUMBERS, height: NUMBERS };
const STEP = { ...BOX, in: /^[\w-]{1,40}$/, in2: /^[\w-]{1,40}$/, result: /^[\w-]{1,40}$/, 'color-interpolation-filters': /^(?:sRGB|linearRGB)$/ };
const TAGS = {
  svg: { viewBox: NUMBERS, width: /^[0-9.]+(?:px|%)?$/, height: /^[0-9.]+(?:px|%)?$/, preserveAspectRatio: /^[A-Za-z\s]{1,30}$/ },
  g: {}, defs: {}, symbol: { viewBox: NUMBERS }, title: {}, desc: {},
  path: { d: /^[MmLlHhVvCcSsQqTtAaZz0-9.,eE\s+-]*$/, pathLength: NUMBERS },
  rect: { ...BOX, rx: NUMBERS, ry: NUMBERS }, circle: { cx: NUMBERS, cy: NUMBERS, r: NUMBERS }, ellipse: { cx: NUMBERS, cy: NUMBERS, rx: NUMBERS, ry: NUMBERS },
  line: { x1: NUMBERS, y1: NUMBERS, x2: NUMBERS, y2: NUMBERS }, polyline: { points: NUMBERS }, polygon: { points: NUMBERS },
  text: { ...BOX, dx: NUMBERS, dy: NUMBERS, textLength: NUMBERS, rotate: NUMBERS }, tspan: { x: NUMBERS, y: NUMBERS, dx: NUMBERS, dy: NUMBERS },
  use: { ...BOX, href: HERE, 'xlink:href': HERE },
  linearGradient: { x1: NUMBERS, y1: NUMBERS, x2: NUMBERS, y2: NUMBERS, gradientUnits: UNITS, gradientTransform: FUNCTION, spreadMethod: /^(?:pad|reflect|repeat)$/, href: HERE, 'xlink:href': HERE },
  radialGradient: { cx: NUMBERS, cy: NUMBERS, r: NUMBERS, fx: NUMBERS, fy: NUMBERS, fr: NUMBERS, gradientUnits: UNITS, gradientTransform: FUNCTION, spreadMethod: /^(?:pad|reflect|repeat)$/, href: HERE, 'xlink:href': HERE },
  stop: { offset: NUMBERS }, clipPath: { clipPathUnits: UNITS }, mask: { ...BOX, maskUnits: UNITS, maskContentUnits: UNITS },
  pattern: { ...BOX, patternUnits: UNITS, patternContentUnits: UNITS, patternTransform: FUNCTION, viewBox: NUMBERS },
  filter: { ...BOX, filterUnits: UNITS, primitiveUnits: UNITS },
  feGaussianBlur: { ...STEP, stdDeviation: NUMBERS }, feOffset: { ...STEP, dx: NUMBERS, dy: NUMBERS }, feFlood: STEP, feBlend: { ...STEP, mode: /^[a-z-]{1,20}$/ }, feComposite: { ...STEP, operator: /^[a-z]{1,12}$/, k1: NUMBERS, k2: NUMBERS, k3: NUMBERS, k4: NUMBERS },
  feColorMatrix: { ...STEP, type: /^[A-Za-z]{1,20}$/, values: NUMBERS }, feMerge: STEP, feMergeNode: { in: /^[\w-]{1,40}$/ }, feMorphology: { ...STEP, operator: /^(?:erode|dilate)$/, radius: NUMBERS }, feDropShadow: { ...STEP, dx: NUMBERS, dy: NUMBERS, stdDeviation: NUMBERS },
  feTurbulence: { ...STEP, type: /^(?:turbulence|fractalNoise)$/, baseFrequency: NUMBERS, numOctaves: /^[1-6]$/, seed: NUMBERS, stitchTiles: /^\w+$/ }, feDisplacementMap: { ...STEP, scale: NUMBERS, xChannelSelector: /^[RGBA]$/, yChannelSelector: /^[RGBA]$/ },
};
export const HOLDS_TEXT = new Set(['text', 'tspan', 'title', 'desc']);

const REACH = 5; // times as large as the drawing is as far as a filter may reach
const within = (v, most) => Math.max(-most, Math.min(most, v));
/** What a drawing may ask for, but not without end: a blur as wide as the screen a hundred times keeps the computer busy for minutes. */
const LIMITS = {
  stdDeviation: (v, side) => v.replace(/[-+.\w]+/g, (n) => String(within(Number(n) || 0, side / 4))),
  radius: (v, side) => v.replace(/[-+.\w]+/g, (n) => String(within(Number(n) || 0, side / 20))),
  scale: (v, side) => String(within(parseFloat(v) || 0, side)),
  baseFrequency: (v) => v.replace(/[-+.\w]+/g, (n) => String(within(Number(n) || 0, 10))),
};
const FRAME = new Set(['x', 'y', 'width', 'height']);

/**
 * What stays of the attributes of one element.
 * @param given [[name, value]]  @param side the longer side of the drawing, in its own units
 * @param drop(name) is told of what was left out
 * @returns [[name, value]], or null when there is no such element here
 */
export function allowed(tag, given, { side = 1000, drop = () => {} } = {}) {
  const own = Object.hasOwn(TAGS, tag) ? TAGS[tag] : null, kept = new Map();
  if (!own) return null;
  const add = (key, value) => {
    const rule = Object.hasOwn(own, key) ? own[key] : Object.hasOwn(EVERY, key) ? EVERY[key] : null, v = value.replace(/[\t\r\n]+/g, ' ').trim();
    if (!rule || v.length > 60000 || !rule.test(v)) return void drop(key);
    if (!kept.has(key)) kept.set(key, v);
  };
  for (const [key, value] of given) {
    if (/^xmlns/.test(key)) continue;
    if (key !== 'style') add(key, value);
    // Style is taken apart; only paint and letters are known.
    else for (const rule of value.split(';')) {
      const i = rule.indexOf(':'), k = rule.slice(0, Math.max(0, i)).trim().toLowerCase();
      if (i > 0) Object.hasOwn(PAINT, k) || Object.hasOwn(LETTERS, k) ? add(k, rule.slice(i + 1).replace(/!important/i, '')) : drop('style');
    }
  }
  if (tag === 'filter' || tag.startsWith('fe')) for (const [key, v] of kept) {
    if (Object.hasOwn(LIMITS, key)) {
      const n = LIMITS[key](v, side);
      if (n.split(/[\s,]+/).map(Number).join() !== v.split(/[\s,]+/).map(Number).join()) kept.set(key, n);
    } else if (FRAME.has(key)) {
      const n = parseFloat(v) || 0, most = /%/.test(v) ? REACH * 100 : kept.get(tag === 'filter' ? 'filterUnits' : 'primitiveUnits') === 'userSpaceOnUse' || tag !== 'filter' ? REACH * side : REACH;
      if (Math.abs(n) > most) kept.set(key, `${within(n, most)}${/%/.test(v) ? '%' : ''}`);
    }
  }
  return [...kept];
}

/** One element, for tooMuch(): what it is called, what it takes from elsewhere in the drawing, and how much there is to draw in it. */
export function weighed(tag, kept, kids = []) {
  let id = '', size = tag.startsWith('fe') ? 50 : 1;
  const uses = [];
  for (const [key, v] of kept) {
    if (key === 'id') id = v;
    else if (/href$/.test(key)) uses.push(v.slice(1));
    else if (key === 'd' || key === 'points') size += v.length / 500;
    else if (v.startsWith('url(#')) uses.push(v.slice(5, -1));
  }
  return { id, uses, size, kids };
}

/**
 * Copies of copies of copies can blow up a tiny file, and so can patterns, masks and clips that are filled with one another.
 * @param root from weighed()  @returns whether it is more than anyone draws, or goes round in a circle
 */
export function tooMuch(root, most = 60000) {
  const named = new Map(), cost = new Map();
  const names = (n) => {
    if (n.id && !named.has(n.id)) named.set(n.id, n); // the first one counts, as in the browser
    n.kids.forEach(names);
  };
  const count = (n) => {
    if (cost.has(n)) return cost.get(n);
    cost.set(n, Infinity); // itself inside itself
    let sum = n.size;
    for (const k of n.kids) sum += count(k);
    for (const u of n.uses) if (named.has(u)) sum += count(named.get(u));
    cost.set(n, sum);
    return sum;
  };
  names(root);
  return !(count(root) <= most);
}

export const LIMIT = { tags: 6000, deep: 40, uses: 400 };

const SVG = 'http://www.w3.org/2000/svg';
/** A drawing that came as text, as an element for this window: built anew from what is allowed. @returns null when there is none in it */
export function drawingFrom(text) {
  const parsed = new DOMParser().parseFromString(String(text), 'image/svg+xml'), top = parsed.documentElement;
  if (top?.localName !== 'svg' || top.namespaceURI !== SVG || parsed.querySelector('parsererror, script, foreignObject, iframe')) return null; // one that brings a script is not used at all
  const box = (top.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), side = Math.max(box[2] || 0, box[3] || 0) || 1000;
  let tags = 0, uses = 0;
  const copy = (from, deep) => {
    const kept = from.namespaceURI === SVG && deep < LIMIT.deep && ++tags <= LIMIT.tags && !(deep && from.localName === 'svg') && !(from.localName === 'use' && ++uses > LIMIT.uses) && allowed(from.localName, [...from.attributes].map((a) => [a.name, a.value]), { side });
    if (!kept) return null;
    const to = document.createElementNS(SVG, from.localName), kids = [];
    for (const [k, v] of kept) k === 'xlink:href' ? to.setAttribute('href', v) : to.setAttribute(k, v);
    for (const n of from.childNodes) {
      if (n.nodeType === 1) {
        const kid = copy(n, deep + 1);
        if (kid) to.append(kid.to), kids.push(kid.weight);
      } else if (n.nodeType === 3 && HOLDS_TEXT.has(from.localName)) to.append(n.data);
    }
    return { to, weight: weighed(from.localName, kept, kids) };
  };
  const got = copy(top, 0);
  return got && !tooMuch(got.weight) ? got.to : null;
}
