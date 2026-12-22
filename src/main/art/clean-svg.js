'use strict';
// A drawing that a model wrote is not to be trusted: it could carry scripts or
// fetch things from the internet. This reads it, keeps only plain shapes from
// a short list, and writes a new file. What is not on the list does not exist.
const NUMBERS = /^[-+0-9.,eE\s%]*$/;
const FUNCTION = /^(?:\s*(?:translate|scale|rotate|skewX|skewY|matrix)\s*\([-+0-9.,eE\s]*\)\s*,?)*$/;
const COLOUR = /^(?:#[0-9a-f]{3,8}|[a-z]{3,24}|(?:rgb|rgba|hsl|hsla)\([-+0-9.,%\s/deg]*\)|url\(#[\w-]{1,60}\))$/i;
const WORD = /^[\w\s,'"-]{0,120}$/;
const HERE = /^#[\w-]{1,60}$/;

const PAINT = { fill: COLOUR, stroke: COLOUR, 'stop-color': COLOUR, 'flood-color': COLOUR, 'lighting-color': COLOUR, color: COLOUR, 'fill-opacity': NUMBERS, 'stroke-opacity': NUMBERS, 'stop-opacity': NUMBERS, 'flood-opacity': NUMBERS, opacity: NUMBERS, 'stroke-width': NUMBERS, 'stroke-dasharray': /^(?:none|[-+0-9.,eE\s%]*)$/, 'stroke-dashoffset': NUMBERS, 'stroke-miterlimit': NUMBERS, 'stroke-linecap': /^(?:round|butt|square)$/, 'stroke-linejoin': /^(?:round|miter|bevel)$/, 'fill-rule': /^(?:evenodd|nonzero)$/, 'clip-rule': /^(?:evenodd|nonzero)$/, 'paint-order': WORD, 'mix-blend-mode': /^(?:normal|multiply|screen|overlay|darken|lighten|soft-light|hard-light|color-dodge|color-burn)$/ };
const LETTERS = { 'font-family': WORD, 'font-size': /^[0-9.]+(?:px|%|em)?$/, 'font-weight': /^(?:normal|bold|[1-9]00)$/, 'font-style': /^(?:normal|italic)$/, 'text-anchor': /^(?:start|middle|end)$/, 'dominant-baseline': /^[a-z-]{1,20}$/, 'letter-spacing': /^-?[0-9.]+(?:px|em)?$/, 'text-decoration': /^(?:none|underline)$/ };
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
const HOLDS_TEXT = new Set(['text', 'tspan', 'title', 'desc']);
const LONGEST = 400000, MOST_TAGS = 6000, DEEPEST = 40, MOST_USES = 400;

/**
 * Splits markup into tags and the words between them, reading it once from left
 * to right: hostile text must not be able to keep us busy.
 */
function* pieces(s, from) {
  for (let i = from; i < s.length; ) {
    if (s[i] !== '<') {
      const end = s.indexOf('<', i), to = end < 0 ? s.length : end;
      yield { words: s.slice(i, to) };
      i = to;
      continue;
    }
    let j = i + 1;
    const closing = s[j] === '/';
    if (closing) j++;
    const start = j;
    while (j < s.length && /[\w:.-]/.test(s[j])) j++;
    const name = s.slice(start, j);
    if (!/^[A-Za-z]/.test(name)) { i++; continue; }
    const attributes = [];
    let selfClosing = false;
    while (j < s.length && s[j] !== '>') {
      if (s[j] === '/' && s[j + 1] === '>') { selfClosing = true; j++; break; }
      if (/[\s/]/.test(s[j])) { j++; continue; }
      const k = j;
      while (j < s.length && !/[\s=>/]/.test(s[j])) j++;
      const key = s.slice(k, j);
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] !== '=') { if (j === k) j++; continue; }
      j++;
      while (j < s.length && /\s/.test(s[j])) j++;
      let value;
      if (s[j] === '"' || s[j] === "'") {
        const end = s.indexOf(s[j], j + 1);
        if (end < 0) return; // never closed: nothing after it can be trusted
        value = s.slice(j + 1, end);
        j = end + 1;
      } else {
        const v = j;
        while (j < s.length && !/[\s>]/.test(s[j])) j++;
        value = s.slice(v, j);
      }
      if (attributes.length < 60) attributes.push([key, value]);
    }
    if (j >= s.length) return;
    yield { name, closing, selfClosing, attributes };
    i = j + 1;
  }
}

/** Without comments and declarations, again in one pass each. */
function bare(s) {
  for (const [a, b] of [['<!--', '-->'], ['<![CDATA[', ']]>']]) {
    let out = '', i = 0;
    for (let j; (j = s.indexOf(a, i)) >= 0; ) {
      out += s.slice(i, j);
      const end = s.indexOf(b, j + a.length);
      if (end < 0) return out;
      i = end + b.length;
    }
    s = out + s.slice(i);
  }
  return s;
}

const plain = (s) => s.replace(/&#(?:x([0-9a-f]{1,6})|(\d{1,7}));?/gi, (_, h, d) => { const n = parseInt(h || d, h ? 16 : 10); return n > 8 && n < 0x110000 ? String.fromCodePoint(n) : ''; }).replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]);
const safe = (s) => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * @returns { svg, width, height, dropped } or null when there is no drawing in the text
 */
function cleanSvg(text) {
  const s = bare(String(text).slice(0, LONGEST));
  const start = s.search(/<svg[\s>]/i);
  if (start < 0) return null;
  const out = [], open = [], dropped = new Set();
  let size = null, tags = 0, uses = 0, skip = 0, skipping = '';
  for (const { words, name, closing, selfClosing, attributes } of pieces(s, start)) {
    if (words !== undefined) {
      if (!skip && HOLDS_TEXT.has(open.at(-1))) out.push(safe(plain(words)));
      continue;
    }
    if (skip) {
      // Everything inside something forbidden goes with it.
      if (name.toLowerCase() === skipping) skip += closing ? -1 : selfClosing ? 0 : 1;
      continue;
    }
    const allowed = Object.hasOwn(TAGS, name) ? TAGS[name] : null;
    if (closing) {
      if (allowed && open.includes(name)) {
        for (let t; (t = open.pop()); ) { out.push(`</${t}>`); if (t === name) break; }
        if (!open.length) break; // the drawing ends with its first svg
      }
      continue;
    }
    if (!allowed || (name === 'svg' && open.length) || open.length >= DEEPEST || ++tags > MOST_TAGS || (name === 'use' && ++uses > MOST_USES)) {
      dropped.add(name);
      if (!selfClosing) (skip = 1), (skipping = name.toLowerCase());
      continue;
    }
    const kept = [];
    const add = (key, value) => {
      const rule = Object.hasOwn(allowed, key) ? allowed[key] : Object.hasOwn(EVERY, key) ? EVERY[key] : null;
      const v = plain(value).replace(/[\t\r\n]+/g, ' ').trim();
      if (!rule || v.length > 60000 || !rule.test(v)) return void dropped.add(key);
      if (!kept.some(([k]) => k === key)) kept.push([key, v]);
    };
    for (const [key, value] of attributes) {
      if (/^xmlns/.test(key)) continue;
      // Style is taken apart; only paint and letters are known.
      if (key === 'style') for (const rule of plain(value).split(';')) { const i = rule.indexOf(':'); if (i > 0) { const k = rule.slice(0, i).trim().toLowerCase(); if (Object.hasOwn(PAINT, k) || Object.hasOwn(LETTERS, k)) add(k, rule.slice(i + 1).replace(/!important/i, '')); else dropped.add('style'); } }
      else add(key, value);
    }
    if (name === 'svg') {
      size = measure(Object.fromEntries(kept));
      kept.splice(0, kept.length, ...kept.filter(([k]) => !['width', 'height', 'viewBox'].includes(k)), ['viewBox', size.box.join(' ')], ['width', size.width], ['height', size.height]);
    }
    out.push(`<${name}${name === 'svg' ? ' xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"' : ''}${kept.map(([k, v]) => ` ${k}="${safe(v)}"`).join('')}${selfClosing ? '/>' : '>'}`);
    if (!selfClosing) open.push(name);
    else if (name === 'svg') break;
  }
  while (open.length) out.push(`</${open.pop()}>`);
  if (!size) return null;
  const svg = out.join('');
  return loops(svg) ? null : { svg, width: size.width, height: size.height, dropped: [...dropped] };
}

/** The frame, never larger than a poster, so that a small file cannot ask for a giant picture. */
function measure({ viewBox, width, height }) {
  let box = (viewBox || '').split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6) || box[2] <= 0 || box[3] <= 0) box = [0, 0, parseFloat(width) > 0 && !/%/.test(width) ? Math.min(1e5, parseFloat(width)) : 1200, parseFloat(height) > 0 && !/%/.test(height) ? Math.min(1e5, parseFloat(height)) : 800];
  const ratio = Math.max(0.2, Math.min(5, box[2] / box[3])), long = 1536;
  return { box, width: Math.round(ratio >= 1 ? long : long * ratio), height: Math.round(ratio >= 1 ? long / ratio : long) };
}

/** Copies of copies of copies can blow up a tiny file: only copies of plain things are fine. */
function loops(svg) {
  const uses = (svg.match(/<use\b/g) || []).length;
  if (!uses) return false;
  const inside = [...svg.matchAll(/<(g|symbol|defs|pattern|clipPath|mask)( [^<>]*)?>/g)].map((m) => ({ index: m.index, tag: m[1], id: / id="([\w-]+)"/.exec(m[2] || '')?.[1] }));
  let weight = 0;
  const grown = new Map();
  const count = (id, deep) => {
    if (deep > 4) return 1e6;
    if (grown.has(id)) return grown.get(id);
    const at = inside.find((m) => m.id === id);
    if (!at) return 1;
    grown.set(id, 1e6); // itself inside itself
    const body = within(svg, at.index, at.tag);
    let n = 1 + (body.match(/<\w/g) || []).length;
    for (const u of body.matchAll(/<use [^<>]*?href="#([\w-]+)"/g)) n += count(u[1], deep + 1);
    grown.set(id, n);
    return n;
  };
  for (const u of svg.matchAll(/<use [^<>]*?href="#([\w-]+)"/g)) weight += count(u[1], 0);
  return weight > 60000;
}
function within(svg, from, tag) {
  const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, 'g');
  re.lastIndex = from;
  let level = 0;
  for (let m; (m = re.exec(svg)); ) {
    if (m[1]) level--;
    else if (!m[2]) level++;
    if (!level) return svg.slice(from + 1, m.index);
  }
  return svg.slice(from + 1);
}

module.exports = { cleanSvg };
