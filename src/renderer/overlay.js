import { workFrame } from './work-frame.js';
import { calm, onEase } from './ease.js';
import { styleOf } from './appearance.js';
import { drawPointer } from './pointer.js';
import { applyTheme } from './themes.js';
import { paintStrokes } from './canvas-strokes.js';
import { play, TIME } from './motion.js';
import { clearSpot, restyleSpot, showSpot } from './overlay-spot.js';
import { clearHere, showHere, restyleHere } from './here.js';
import { ARROW, PEN, arrow, boxPath, curve, lengthOf, loop, path, placeLabels, reach, ribbon, ringPath, stopAt, sweep, tail } from './marks.js';

const $ = (id) => document.getElementById(id);
const cursor = $('cursor'), marks = $('marks'), tags = $('tags');
const NS = 'http://www.w3.org/2000/svg';

let pos = { x: innerWidth / 2, y: innerHeight / 2 };
let anim = null, release, ring, style = styleOf(), destination;
const marker = $('touchpoint');
const frame = workFrame($('glow'));
drawPointer(cursor, style);
const place = () => (cursor.style.transform = `translate(${pos.x}px, ${pos.y}px)`);
place();
function stopClick() {
  clearTimeout(release);
  ring?.cancel();
  ring = null;
  marker.hidden = true;
  cursor.classList.remove('press');
}
function land(point) {
  cancelAnimationFrame(anim);
  anim = destination = null;
  pos = point;
  place();
}
onEase(() => {
  if (!calm()) return;
  stopClick();
  if (destination) land(destination);
});

// Same easing as the real pointer, so the two move as one.
bobApi.on('glide', ({ x, y, ms }) => {
  frame.aim(x, y);
  cancelAnimationFrame(anim);
  cursor.classList.add('on');
  if (calm() || !ms || (pos.x === x && pos.y === y)) return land({ x, y });
  destination = { x, y };
  const from = { ...pos }, t0 = performance.now();
  const step = (now) => {
    const t = Math.max(0, (now - t0) / ms);
    if (t >= 1) return land({ x, y });
    const e = 1 - (1 - t) ** 3;
    pos = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e };
    place();
    anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
});

bobApi.on('click', ({ x, y }) => {
  // A native click can beat the last animation frame, especially on a busy
  // desktop. The confirmed point takes precedence over the intended glide.
  land({ x, y });
  stopClick();
  cursor.classList.add('press');
  release = setTimeout(() => {
    cursor.classList.remove('press');
    if (!ring) marker.hidden = true;
  }, 140);
  if (!style.rings) return;
  marker.hidden = false;
  Object.assign(marker.style, { left: x + 'px', top: y + 'px' });
  if (calm() || document.body.classList.contains('still')) return;
  const effect = ring = marker.animate([{ transform: 'scale(.28)', opacity: 1 }, { transform: 'scale(1.12)', opacity: 0 }],
    { duration: 360, easing: 'cubic-bezier(.16,.7,.24,1)', fill: 'both' });
  effect.onfinish = () => { if (ring === effect) stopClick(); };
});

bobApi.on('working', (on) => {
  $('glow').classList.toggle('on', on);
  frame.show(on);
  if (!on) {
    cursor.classList.remove('on');
    cancelAnimationFrame(anim);
    anim = destination = null;
    stopClick();
  }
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

/** Lets ink flow along its line. The shape itself grows, as masks over a whole screen are slow. */
function flow(paths, line, width, shape, seconds) {
  const long = lengthOf(line), to = (n) => {
    const d = ribbon(line.slice(0, n), width, shape, long);
    paths.forEach((p) => p.setAttribute('d', d));
  };
  if (calmly || calm() || line.length < 3) return to(line.length);
  let start = 0;
  const step = (now) => {
    start ||= now;
    const t = Math.min(1, (now - start) / (seconds * 1000)), e = t * t * (3 - 2 * t);
    to(Math.max(2, Math.round(e * line.length)));
    if (t < 1 && paths[0].isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const RIM = 1.3; // pixels of rim on each side
let inks = 0;

/** His own three colours along the mark, unless it was to have one: then that one, with light on it. */
function inkOf(spec, { x, y, w, h }, into) {
  const own = spec.color || look.colour, id = `ink${++inks}`;
  const g = add('linearGradient', '', { id, gradientUnits: 'userSpaceOnUse', x1: x, y1: y, x2: x + w, y2: y + h }, into);
  const stops = own ? [[0, blend(own, [255, 255, 255], 0.24)], [0.6, own], [1, blend(own, [20, 10, 40], 0.1)]] : [[0, 'var(--bob)'], [0.55, 'var(--bob-2)'], [1, 'var(--bob-3)']];
  for (const [at, c] of stops) add('stop', '', { offset: at }, g).style.stopColor = c;
  return `url(#${id})`;
}
const around = (line) => {
  const xs = line.map((p) => p.x), ys = line.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x || 1, h: Math.max(...ys) - y || 1 };
};
/** A little of its light on what is around it. Not for the parts of a picture. */
const glows = (spec, g) => (g.style.filter = `drop-shadow(0 0 7px ${spec.color || look.colour ? `rgb(${rgb(colourOf(spec)).join(' ')} / 0.5)` : 'color-mix(in srgb, var(--bob-2) 55%, transparent)'}) drop-shadow(0 3px 7px rgba(10, 8, 24, 0.28))`);

/** Solid in a picture, see-through around something worth reading. It lies on the rim and under the ink. */
const filled = (spec, d, g) => spec.fill && d && add('path', 'fill', { d, fill: colourOf(spec), 'fill-opacity': spec.label ? 0.24 : 1 }, g);

/** A line of ink whose width changes along the way. */
function inked(spec, line, width, shape, { time = 0.6, area = '', lit = false } = {}) {
  const colour = colourOf(spec), g = add('g', 'mark'), ink = lit ? inkOf(spec, around(line), g) : colour;
  if (lit) {
    g.dataset.ink = ink;
    glows(spec, g);
  }
  const shade = add('path', 'shade', { 'stroke-width': RIM * 2 + 5 }, g), rim = add('path', '', { stroke: rimOf(colour), fill: rimOf(colour), 'stroke-width': RIM * 2 }, g);
  filled(spec, area, g);
  flow([shade, rim, add('path', '', { fill: ink }, g)], line, width, shape, time);
  return g;
}

/** An even line of light, for circles and boxes. */
function lined(spec, d, width, time, area) {
  const colour = colourOf(spec), g = add('g', 'mark'), ink = inkOf(spec, area, g);
  glows(spec, g);
  const put = (cls, set) => (add('path', `ink ${cls}`, { d, pathLength: 1, ...set }, g).style.animationDuration = `${time}s`);
  put('', { stroke: rimOf(colour), 'stroke-width': width + RIM * 2 });
  filled(spec, d, g);
  put('', { stroke: ink, 'stroke-width': width });
  for (const wait of [time * 0.8, time * 0.8 + 0.75]) {
    const wave = add('path', 'wave', { d, stroke: ink, 'stroke-width': 2 }, g);
    Object.assign(wave.style, { animationDelay: `${wait}s`, transformOrigin: `${area.x + area.w / 2}px ${area.y + area.h / 2}px` });
    wave.style.setProperty('--sx', 1 + 40 / Math.max(40, area.w));
    wave.style.setProperty('--sy', 1 + 40 / Math.max(40, area.h));
  }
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
  el.className = spec.color || look.colour ? 'bubble' : 'bubble glass';
  el.append(Object.assign(document.createElement('span'), { textContent: spec.label }));
  el.style.fontSize = `${size}px`;
  el.style.maxWidth = `${Math.min(innerWidth * 0.7, Math.max(260, size * 15))}px`;
  if (spec.color || look.colour) for (const [k, v] of Object.entries({ fill: colour, lit: blend(colour, [255, 255, 255], 0.2), on: whiteReads(colour) ? '#fff' : DARK })) el.style.setProperty(`--${k}`, v);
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

const still = () => calm() || document.body.classList.contains('still');
/** A label goes from the box it is seen in to its new one, as a picture. It grows from the point that it shows. */
function travel(el, from, to) {
  const s = from.width / to.w, [ox, oy] = ['--ox', '--oy'].map((k) => parseFloat(el.style.getPropertyValue(k)) || 0);
  const x = from.left - to.x - ox * (1 - s), y = from.top - to.y - oy * (1 - s);
  if (Math.abs(x) + Math.abs(y) > 1 || Math.abs(s - 1) > 0.01) play(el, [{ transform: `translate(${x}px, ${y}px) scale(${s})` }, { transform: 'none' }]);
}

/** Finds a place for all labels together; those that are in the way of a new one step aside. */
function arrange() {
  const own = items.filter((i) => i.about?.el);
  const free = items.filter((i) => i.spec.op === 'text').flatMap((i) => i.nodes.map((n) => ({ x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight })));
  const spots = placeLabels(own.map((i) => ({ id: i, ...i.about })), { w: innerWidth, h: innerHeight, keep: [bar(), ...free], busy, lines: items.flatMap((i) => i.about?.lines || []) });
  for (const i of own) {
    const { el, target: t, w, h } = i.about, { x, y, apart } = spots.get(i);
    if (i.spot && i.spot.x === x && i.spot.y === y && el.dataset.set) continue;
    if (i.spot && !el.dataset.set) el.classList.add('settled');
    const from = i.about.seen || (el.dataset.set ? el.getBoundingClientRect() : null);
    i.about.seen = null;
    i.spot = i.about.was = { x, y };
    el.dataset.set = 1;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px` });
    const end = reach(t, { x, y, w, h }), to = { x: end.x - x, y: end.y - y };
    el.style.setProperty('--ox', `${clamp(to.x, 0, w)}px`);
    el.style.setProperty('--oy', `${clamp(to.y, 0, h)}px`);
    if (from && !still()) travel(el, from, { x, y, w, h });
    el.querySelector('svg')?.remove();
    const d = i.spec.op === 'bubble' || apart ? tail({ w, h }, to, sizeOf(i.spec)) : '';
    if (!d) continue;
    const svg = document.createElementNS(NS, 'svg'), p = add('path', '', { d }, svg);
    Object.assign(p.style, { fill: to.y < 0 ? 'var(--lit)' : 'var(--fill)', stroke: 'var(--hem)', strokeWidth: 2.6, strokeLinejoin: 'round', paintOrder: 'stroke' });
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
    const r = Math.max(18, s.r), rx = r * (s.fill ? 1.12 : 1.05);
    const line = s.fill && loop(s.x, s.y, rx, r), area = { x: s.x - rx, y: s.y - r, w: rx * 2, h: r * 2 };
    return [s.fill ? inked(s, line, widthOf(s, 6), PEN, { time: time(line), area: path(line, true) }) : lined(s, ringPath(s.x, s.y, rx, r), widthOf(s, 4), Math.min(0.9, 0.4 + r / 420), area), ...bubble(item, { x: s.x - rx - 6, y: s.y - r - 6, w: rx * 2 + 12, h: r * 2 + 12, round: true })];
  },
  box: (s, item) => {
    const p = 5, area = { x: s.x - p, y: s.y - p, w: s.w + p * 2, h: s.h + p * 2 };
    return [lined(s, boxPath(area), widthOf(s, 4), Math.min(0.9, 0.35 + (s.w + s.h) / 2400), area), ...bubble(item, { x: area.x - 4, y: area.y - 4, w: area.w + 8, h: area.h + 8 })];
  },
  highlight: (s, item) => [add('path', 'marker', { d: sweep(s), fill: s.color || look.colour || '#FFE14D' }), ...bubble(item, s, { gap: 10 })],
  line: (s, item) => {
    const line = curve([{ x: s.x, y: s.y }, { x: s.x2, y: s.y2 }]).line, w = widthOf(s), flat = Math.abs(s.x2 - s.x) > Math.abs(s.y2 - s.y);
    const mid = { x: (s.x + s.x2) / 2, y: (s.y + s.y2) / 2 };
    return [inked(s, line, w, () => 1, { time: time(line) }), ...bubble(item, { x: mid.x - 2, y: mid.y - 2, w: 4, h: 4 }, { gap: 14, lines: line.filter((_, i) => i % 4 === 0), sides: flat ? ['below', 'above', 'right', 'left'] : ['right', 'left', 'below', 'above'] })];
  },
  arrow: (s, item) => {
    const tip = stopAt({ x: s.x, y: s.y }, { x: s.x2, y: s.y2 }, s.words), w = widthOf(s, 6.5), a = arrow({ x: s.x, y: s.y }, tip, w), took = time(a.line), colour = colourOf(s);
    const g = inked(s, a.line, w, ARROW, { time: took, lit: true }), ink = g.dataset.ink;
    const head = add('g', 'head', {}, g);
    Object.assign(head.style, { transformOrigin: `${a.tip.x}px ${a.tip.y}px`, animationDelay: `${took * 800}ms` });
    const round = Math.min(4, w * 0.6);
    add('path', '', { d: a.head, stroke: rimOf(colour), fill: rimOf(colour), 'stroke-width': round + RIM * 2 }, head);
    // The rim of the head must not cut through the line.
    add('path', '', { d: ribbon(a.line.slice(-5), w, () => 1), fill: ink }, head);
    add('path', '', { d: a.head, stroke: ink, fill: ink, 'stroke-width': round }, head);
    const dx = s.x2 - s.x, dy = s.y2 - s.y, back = [dy < 0 ? 'below' : 'above', dx < 0 ? 'right' : 'left'];
    if (Math.abs(dx) > Math.abs(dy)) back.reverse();
    return [g, ...bubble(item, { x: s.x - 2, y: s.y - 2, w: 4, h: 4 }, { gap: 8, lines: [...a.line.filter((_, i) => i % 3 === 1), tip, tip, tip], sides: [...back, ...['below', 'above', 'right', 'left'].filter((x) => !back.includes(x))] })];
  },
  pen: (s, item) => {
    const { line, closed } = curve(s.points), w = widthOf(s, 6), xs = line.map((p) => p.x), ys = line.map((p) => p.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return [inked(s, line, w, closed ? () => 1 : PEN, { time: time(line), area: closed ? path(line, true) : '' }), ...bubble(item, { x: x - 4, y: y - 4, w: Math.max(...xs) - x + 8, h: Math.max(...ys) - y + 8 })];
  },
  // The words must leave free what the point is on: if that is not known, about the size of a line of text or a button.
  bubble: (s, item) => bubble(item, s.words ? { ...s.words, off: 7 } : { x: s.x - 3, y: s.y - 3, w: 6, h: 6 }, { gap: s.words ? Math.max(21, sizeOf(s)) : Math.max(26, sizeOf(s) * 1.1), sides: ['above', 'below', 'right', 'left'] }),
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
  const old = item.nodes || [], soft = settled && !still();
  const after = old.filter((n) => n.parentNode === marks).at(-1)?.nextSibling;
  const seen = soft && item.about?.el?.isConnected ? item.about.el.getBoundingClientRect() : null;
  if (soft) setTimeout(() => old.forEach((n) => n.remove()), 220); // it fades where it stands, under the new look that comes up
  else old.forEach((n) => n.remove());
  calmly = settled;
  item.nodes = DRAW[item.spec.op](item.spec, item);
  calmly = false;
  if (!settled) return;
  item.nodes.forEach((n) => n.classList.add('settled'));
  if (soft) for (const n of item.nodes) n.animate([{ opacity: 0 }, {}], TIME.quick);
  if (item.about) item.about.seen = seen;
  // Keep its place in the pile, so a restyled background stays in the background.
  if (after) for (const n of item.nodes) if (n.parentNode === marks) marks.insertBefore(n, after);
}

// Strokes that arrive together make up one picture.
let group = 0, lastDraw = 0, busy = null; // busy: where the screen is full of words
bobApi.on('draw', (spec) => {
  if (spec.op === 'here') return showHere(spec);
  if (spec.op === 'spot') return showSpot(spec, look.size);
  if (!Object.hasOwn(DRAW, spec.op)) return;
  if (spec.label) busy = spec.busy || null;
  delete spec.busy;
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
  clearHere();
  clearSpot();
  const old = [...marks.children, ...tags.children];
  items.length = 0;
  old.forEach((e) => e.classList.add('leaving'));
  setTimeout(() => old.forEach((e) => e.remove()), 220);
});

bobApi.on('settings', (s) => {
  applyTheme(s.accent, s.look);
  style = styleOf(s.styleKit);
  drawPointer(cursor, style);
  $('glow').hidden = !style.edges;
  frame.settings(style);
  if (!style.rings) stopClick();
  Object.assign(look, { accent: s.accent, size: s.inkSize, colour: s.inkColour });
  document.body.classList.toggle('still', !!s.visible); // an overlay that the camera can see must hold still
  restyleHere();
  restyleSpot();
});
bobApi.send('overlay:ready');
