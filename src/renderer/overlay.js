import { applyTheme } from './themes.js';
import { paintStrokes } from './canvas-strokes.js';
import { ARROW, PEN, arrow, boxPath, curve, lengthOf, loop, path, placeLabels, ribbon, sweep, tail } from './marks.js';

const $ = (id) => document.getElementById(id);
const cursor = $('cursor'), marks = $('marks'), tags = $('tags');
const NS = 'http://www.w3.org/2000/svg';

let pos = { x: innerWidth / 2, y: innerHeight / 2 };
let anim = null;
const place = () => (cursor.style.transform = `translate(${pos.x}px, ${pos.y}px)`);
place();

// Same easing as the real pointer, so the two move as one.
bobApi.on('glide', ({ x, y, ms }) => {
  cancelAnimationFrame(anim);
  cursor.classList.add('on');
  const from = { ...pos }, t0 = performance.now();
  const step = (now) => {
    const t = ms ? Math.min(1, (now - t0) / ms) : 1;
    const e = 1 - (1 - t) ** 3;
    pos = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
    place();
    if (t < 1) anim = requestAnimationFrame(step);
  };
  step(t0);
});

bobApi.on('click', ({ x, y }) => {
  cursor.classList.add('press');
  setTimeout(() => cursor.classList.remove('press'), 110);
  for (const delay of [0, 70]) {
    const r = document.createElement('div');
    r.className = 'ripple';
    Object.assign(r.style, { left: `${x}px`, top: `${y}px`, animationDelay: `${delay}ms`, animationFillMode: 'both' });
    r.onanimationend = () => r.remove();
    document.body.append(r);
  }
});

bobApi.on('working', (on) => {
  $('glow').classList.toggle('on', on);
  if (!on) cursor.classList.remove('on');
});

// -------------------------------------------------------------- drawings ---
const look = { size: 21, colour: '', accent: '#FFB020' }; // what applies when a drawing names no style of its own
const items = []; // { spec, nodes, about: its label and what that is about, spot: where the label stands }
let calmly = false; // drawing something again that is already there

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (hex, to, t) => `rgb(${rgb(hex).map((v, i) => Math.round(v + (to[i] - v) * t)).join(' ')})`;
const bright = (hex) => {
  const [r, g, b] = rgb(hex);
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
};
const DARK = '#241138';
/** Is bold white text clear enough on this colour? */
const whiteReads = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.04 ? v / 255 / 12.9 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3;
};

const colourOf = (spec) => spec.color || look.colour || look.accent;
const sizeOf = (spec) => spec.size || look.size;

/** Ink on the screen: a rim that sets it off from any background, and the colour itself on top. */
const rimOf = (colour) => (bright(colour) > 0.82 ? 'rgba(36,17,56,.62)' : 'rgba(255,255,255,.95)');

function add(tag, cls, set = {}, into = marks) {
  const e = document.createElementNS(NS, tag);
  if (cls) e.setAttribute('class', cls);
  for (const [k, v] of Object.entries(set)) e.setAttribute(k, v);
  return into.appendChild(e);
}

/** Lets a shape appear along its middle line, as if it were being drawn. The mask goes as soon as it is done. */
let masks = 0;
function reveal(g, line, width, { delay = 0, time }) {
  if (calmly) return;
  const id = `reveal${++masks}`, mask = add('mask', '', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: innerWidth, height: innerHeight }, g);
  const p = add('path', 'reveal', { d: line, pathLength: 1 }, mask);
  Object.assign(p.style, { strokeWidth: `${width}px`, animationDuration: `${time}s`, animationDelay: `${delay}ms` });
  const body = g.querySelector('.body');
  body.setAttribute('mask', `url(#${id})`);
  p.addEventListener('animationend', () => (body.removeAttribute('mask'), mask.remove()), { once: true });
}

const RIM = 2.4; // pixels of rim on each side

/** An outline with ink in it. */
function inked(spec, d, middle, width, { delay = 0, time = 0.6, area = '' } = {}) {
  const colour = colourOf(spec), g = add('g', 'mark');
  if (spec.fill && area) add('path', 'fill', { d: area, fill: colour, 'fill-opacity': spec.label ? 0.24 : 1 }, g); // solid in a picture, see-through around something worth reading
  const body = add('g', 'body', {}, g);
  add('path', 'shade', { d, 'stroke-width': RIM * 2 + 5 }, body);
  add('path', 'rim', { d, stroke: rimOf(colour), fill: rimOf(colour), 'stroke-width': RIM * 2 }, body);
  add('path', '', { d, fill: colour }, body);
  reveal(g, middle, width * 1.5 + RIM * 2 + 10, { delay, time });
  return g;
}

/** An even line, for boxes. */
function lined(spec, d, width, time) {
  const colour = colourOf(spec), g = add('g', 'mark');
  if (spec.fill) add('path', 'fill', { d, fill: colour, 'fill-opacity': spec.label ? 0.24 : 1 }, g);
  const body = add('g', 'body', { fill: 'none' }, g);
  add('path', 'shade', { d, 'stroke-width': width + RIM * 2 + 5 }, body);
  add('path', '', { d, stroke: rimOf(colour), 'stroke-width': width + RIM * 2 }, body);
  add('path', '', { d, stroke: colour, 'stroke-width': width }, body);
  reveal(g, d, width + RIM * 2 + 12, { time });
  return g;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
const widthOf = (spec, usual = 5) => usual * (spec.thick || 1);

// ------------------------------------------------------------------ labels ---
/** Words in a coloured bubble, about something on the screen. Its place is found by arrange(). */
function bubble(item, target, { gap = 12, sides, lines = [] } = {}) {
  const spec = item.spec;
  if (!spec.label) return (item.about = lines.length ? { lines } : null), [];
  const colour = colourOf(spec), size = sizeOf(spec);
  const el = document.createElement('div');
  el.className = 'bubble';
  el.append(Object.assign(document.createElement('span'), { textContent: spec.label }));
  el.style.fontSize = `${size}px`;
  el.style.maxWidth = `${Math.min(innerWidth * 0.7, Math.max(260, size * 15))}px`;
  for (const [k, v] of Object.entries({ fill: colour, lit: blend(colour, [255, 255, 255], 0.28), on: whiteReads(colour) ? '#fff' : DARK })) el.style.setProperty(`--${k}`, v);
  tags.append(el);
  snug(el);
  item.about = { el, target, gap, sides, lines, w: el.offsetWidth, h: el.offsetHeight, was: item.spot };
  return [el];
}

/** A text on two lines leaves its box too wide; make it fit the words. */
function snug(el) {
  const words = document.createRange();
  words.selectNodeContents(el.firstChild);
  const rects = [...words.getClientRects()];
  if (rects.length < 2) return;
  const own = el.getBoundingClientRect(), k = own.width / el.offsetWidth || 1; // it may be growing just now
  const pad = parseFloat(getComputedStyle(el).paddingLeft) * 2;
  el.style.width = `${Math.ceil((Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))) / k + pad) + 1}px`;
}

/** Bob's own bar, as far as it hangs down when he talks. */
const bar = () => ({ x: innerWidth / 2 - 235, y: 0, w: 470, h: 84 });

/** Finds a place for all labels together; those that are in the way of a new one step aside. */
function arrange() {
  const own = items.filter((i) => i.about?.el);
  const free = items.filter((i) => i.spec.op === 'text').flatMap((i) => i.nodes.map((n) => ({ x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight })));
  const spots = placeLabels(own.map((i) => ({ id: i, ...i.about })), { w: innerWidth, h: innerHeight, keep: [bar(), ...free], lines: items.flatMap((i) => i.about?.lines || []) });
  for (const i of own) {
    const { el, target: t, w, h } = i.about, { x, y, apart } = spots.get(i);
    if (i.spot && i.spot.x === x && i.spot.y === y && el.dataset.set) continue;
    if (i.spot && !el.dataset.set) el.classList.add('settled');
    i.spot = i.about.was = { x, y };
    el.dataset.set = 1;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px` });
    // Point at the nearest edge of the thing, or right at the spot.
    const to = { x: clamp(x + w / 2, t.x + Math.min(18, t.w / 2), t.x + t.w - Math.min(18, t.w / 2)) - x, y: clamp(y + h / 2, t.y + Math.min(14, t.h / 2), t.y + t.h - Math.min(14, t.h / 2)) - y };
    el.style.setProperty('--ox', `${clamp(to.x, 0, w)}px`);
    el.style.setProperty('--oy', `${clamp(to.y, 0, h)}px`);
    el.querySelector('svg')?.remove();
    const d = i.spec.op === 'bubble' || apart ? tail({ w, h }, to, sizeOf(i.spec)) : '';
    if (!d) continue;
    const svg = document.createElementNS(NS, 'svg'), p = add('path', '', { d }, svg);
    Object.assign(p.style, { fill: to.y < 0 ? 'var(--lit)' : 'var(--fill)', stroke: '#fff', strokeWidth: 6, strokeLinejoin: 'round', paintOrder: 'stroke' });
    el.append(svg);
  }
}

function words(spec) {
  const colour = colourOf(spec), size = spec.size || Math.max(34, look.size * 1.6);
  const el = document.createElement('div');
  el.className = 'words';
  el.textContent = spec.label;
  el.style.fontSize = `${size}px`;
  el.style.maxWidth = `${innerWidth * 0.86}px`;
  el.style.setProperty('--fill', colour);
  el.style.setProperty('--rim', bright(colour) > 0.82 ? DARK : '#fff');
  tags.append(el);
  el.style.left = `${clamp(spec.x - el.offsetWidth / 2, 12, innerWidth - el.offsetWidth - 12)}px`;
  el.style.top = `${clamp(spec.y - el.offsetHeight / 2, 12, innerHeight - el.offsetHeight - 12)}px`;
  return [el];
}

const time = (line) => Math.min(1.3, 0.28 + lengthOf(line) / 1700);

const DRAW = {
  circle: (s, item) => {
    const r = Math.max(18, s.r), rx = r * 1.12, line = loop(s.x, s.y, rx, r), w = widthOf(s, 6);
    return [inked(s, ribbon(line, w), path(line), w, { time: time(line), area: path(line, true) }), ...bubble(item, { x: s.x - rx - 6, y: s.y - r - 6, w: rx * 2 + 12, h: r * 2 + 12 })];
  },
  box: (s, item) => {
    const p = 5, area = { x: s.x - p, y: s.y - p, w: s.w + p * 2, h: s.h + p * 2 };
    return [lined(s, boxPath(area), widthOf(s, 4), Math.min(0.9, 0.35 + (s.w + s.h) / 2400)), ...bubble(item, { x: area.x - 4, y: area.y - 4, w: area.w + 8, h: area.h + 8 })];
  },
  highlight: (s, item) => [add('path', 'marker', { d: sweep(s), fill: s.color || look.colour || '#FFE14D' }), ...bubble(item, s, { gap: 10 })],
  line: (s, item) => {
    const line = curve([{ x: s.x, y: s.y }, { x: s.x2, y: s.y2 }]).line, w = widthOf(s), flat = Math.abs(s.x2 - s.x) > Math.abs(s.y2 - s.y);
    const mid = { x: (s.x + s.x2) / 2, y: (s.y + s.y2) / 2 };
    return [inked(s, ribbon(line, w, () => 1), path(line), w, { time: time(line) }), ...bubble(item, { x: mid.x - 2, y: mid.y - 2, w: 4, h: 4 }, { gap: 14, lines: line.filter((_, i) => i % 4 === 0), sides: flat ? ['below', 'above', 'right', 'left'] : ['right', 'left', 'below', 'above'] })];
  },
  arrow: (s, item) => {
    const w = widthOf(s, 7), a = arrow({ x: s.x, y: s.y }, { x: s.x2, y: s.y2 }, w), took = time(a.line), colour = colourOf(s);
    const g = inked(s, ribbon(a.line, w, ARROW), path(a.line), w, { time: took });
    const head = add('g', 'head', {}, g);
    Object.assign(head.style, { transformOrigin: `${a.tip.x}px ${a.tip.y}px`, animationDelay: `${took * 620}ms` });
    const round = Math.min(4, w * 0.6);
    add('path', 'shade', { d: a.head, 'stroke-width': round + RIM * 2 + 5 }, head);
    add('path', '', { d: a.head, stroke: rimOf(colour), fill: rimOf(colour), 'stroke-width': round + RIM * 2 }, head);
    // The rim of the head must not cut through the line.
    add('path', '', { d: ribbon(a.line.slice(-5), w, () => 1), fill: colour }, head);
    add('path', '', { d: a.head, stroke: colour, fill: colour, 'stroke-width': round }, head);
    const dx = s.x2 - s.x, dy = s.y2 - s.y, back = [dy < 0 ? 'below' : 'above', dx < 0 ? 'right' : 'left'];
    if (Math.abs(dx) > Math.abs(dy)) back.reverse();
    const tip = { x: s.x2, y: s.y2 };
    return [g, ...bubble(item, { x: s.x - 2, y: s.y - 2, w: 4, h: 4 }, { gap: 8, lines: [...a.line.filter((_, i) => i % 3 === 1), tip, tip, tip], sides: [...back, ...['below', 'above', 'right', 'left'].filter((x) => !back.includes(x))] })];
  },
  pen: (s, item) => {
    const { line, closed } = curve(s.points), w = widthOf(s, 6), xs = line.map((p) => p.x), ys = line.map((p) => p.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return [inked(s, ribbon(line, w, closed ? () => 1 : PEN), path(line), w, { time: time(line), area: closed ? path(line, true) : '' }), ...bubble(item, { x: x - 4, y: y - 4, w: Math.max(...xs) - x + 8, h: Math.max(...ys) - y + 8 })];
  },
  // The words must leave free what the point is on: about the size of a line of text or a button.
  bubble: (s, item) => bubble(item, { x: s.x - 3, y: s.y - 3, w: 6, h: 6 }, { gap: Math.max(26, sizeOf(s) * 1.1), sides: ['above', 'below', 'right', 'left'] }),
  text: words,
  picture: (s) => sketch(s),
};

/** A picture lying loose on the screen, painted stroke by stroke first if there are strokes. */
function sketch(s) {
  const el = document.createElement('div');
  el.className = 'picture';
  Object.assign(el.style, { left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px` });
  const img = new Image();
  const own = s.svg ? URL.createObjectURL(new Blob([s.svg], { type: 'image/svg+xml' })) : '';
  if (own) img.onload = () => URL.revokeObjectURL(own);
  if (own || /^data:image\/(?:png|webp|jpeg);/.test(s.image)) img.src = own || s.image;
  el.append(img);
  tags.prepend(el); // words stay on top of it
  const strokes = Array.isArray(s.strokes) ? { strokes: s.strokes } : s.strokes;
  if (strokes?.strokes?.length && !s.painted) {
    s.painted = true; // once is enough, a new style must not paint it again
    const [dry, wet] = [0, 1].map(() => el.appendChild(document.createElement('canvas')));
    el.classList.add('hush');
    paintStrokes({ dry, wet }, { w: s.w, h: s.h }, { width: s.w, height: s.h, ms: 2500, ...strokes }, () => {
      if (!img.src) return;
      el.classList.remove('hush');
      dry.style.opacity = 0;
      setTimeout(() => (dry.remove(), wet.remove()), 700);
    });
  }
  return [el];
}

/** @param settled true to swap in a new look without playing the drawing again */
function render(item, settled = false) {
  const old = item.nodes || [];
  const after = old.filter((n) => n.parentNode === marks).at(-1)?.nextSibling;
  old.forEach((n) => n.remove());
  calmly = settled;
  item.nodes = DRAW[item.spec.op](item.spec, item);
  calmly = false;
  if (!settled) return;
  item.nodes.forEach((n) => n.classList.add('settled'));
  // Keep its place in the pile, so a restyled background stays in the background.
  if (after) for (const n of item.nodes) if (n.parentNode === marks) marks.insertBefore(n, after);
}

// Strokes that arrive together make up one picture.
let group = 0, lastDraw = 0;
bobApi.on('draw', (spec) => {
  if (!Object.hasOwn(DRAW, spec.op)) return;
  const now = performance.now();
  if (now - lastDraw > 2500 || spec.label) group++;
  lastDraw = now;
  const item = { spec, group };
  if (spec.label) group++;
  items.push(item);
  render(item);
  arrange();
});

/** The points of a shape, as [object, x name, y name], and its lengths. */
const cornersOf = (s) => (s.points ? s.points.map((p) => [p, 'x', 'y']) : [[s, 'x', 'y'], ...(s.op === 'line' || s.op === 'arrow' ? [[s, 'x2', 'y2']] : [])]);

function grow(shapes, k) {
  const all = shapes.flatMap(cornersOf);
  const mid = (axis) => {
    const v = all.map((c) => c[0][c[axis]]);
    return (Math.min(...v) + Math.max(...v)) / 2;
  };
  const mx = mid(1), my = mid(2);
  for (const [o, x, y] of all) [o[x], o[y]] = [mx + (o[x] - mx) * k, my + (o[y] - my) * k];
  for (const s of shapes) for (const len of ['r', 'w', 'h']) if (s[len]) s[len] *= k;
}

/** @param which 'last' drawing, everything with 'words', or 'all' */
bobApi.on('style', ({ which, color, size, scale }) => {
  const newest = items.at(-1)?.group;
  const chosen = items.filter((i) => (which === 'all' ? true : which === 'words' ? i.spec.label : i.group === newest));
  const text = chosen.filter((i) => i.spec.label).map((i) => i.spec);
  const shapes = chosen.filter((i) => !i.spec.label).map((i) => i.spec);
  if (color) {
    text.forEach((s) => (s.color = color));
    // In a picture of several colours, only the main one changes, or the eyes would vanish into the face.
    const count = new Map();
    for (const s of shapes) count.set(colourOf(s), (count.get(colourOf(s)) || 0) + (s.fill ? 10 : 1));
    const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
    shapes.filter((s) => colourOf(s) === main).forEach((s) => (s.color = color));
  }
  for (const s of text) {
    if (size) s.size = size;
    else if (scale) s.size = Math.round(clamp((s.size || (s.op === 'text' ? Math.max(34, look.size * 1.6) : look.size)) * scale, 10, 200));
  }
  if (shapes.length && (scale || size)) grow(shapes, scale || clamp(size / 21, 0.6, 3));
  // Take all of them away first, so that none makes room for an old copy of another.
  chosen.forEach((i) => i.nodes.forEach((n) => n.classList.add('leaving')));
  chosen.forEach((i) => render(i, true));
  arrange();
});

bobApi.on('clear', () => {
  const old = [...marks.children, ...tags.children];
  items.length = 0;
  old.forEach((e) => e.classList.add('leaving'));
  setTimeout(() => old.forEach((e) => e.remove()), 220);
});

bobApi.on('settings', (s) => {
  applyTheme(s.accent);
  Object.assign(look, { accent: s.accent, size: s.inkSize, colour: s.inkColour });
  document.body.classList.toggle('still', !!s.visible); // an overlay that the camera can see must hold still
});
bobApi.send('overlay:ready');
