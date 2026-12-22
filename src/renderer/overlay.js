import { applyTheme } from './themes.js';
import { paintStrokes } from './canvas-strokes.js';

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
const items = []; // { spec, nodes }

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

function path(d, cls, set = {}) {
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  p.setAttribute('class', cls);
  Object.assign(p.style, set);
  marks.append(p);
  return p;
}

/** A line with a pale rim, so that it stands out on any background. */
function stroke(spec, d, { delay = 0, time = 0.6, closed = false } = {}) {
  const colour = colourOf(spec), width = 6 * (spec.thick || 1);
  const out = [];
  for (const [cls, w, c] of [['edge-line', width + 4, bright(colour) > 0.82 ? 'rgba(36,17,56,.6)' : 'rgba(255,255,255,.92)'], ['ink', width, colour]]) {
    const p = path(d, cls, { stroke: c, strokeWidth: w, animationDelay: `${delay}ms` });
    p.style.setProperty('--draw', `${time}s`);
    p.setAttribute('pathLength', 1);
    out.push(p);
    // Solid in a picture, see-through around something worth reading
    if (cls === 'edge-line' && spec.fill && closed) out.push(path(d, 'fill', { fill: colour, fillOpacity: spec.label ? 0.28 : 1 }));
  }
  return out;
}

// A slightly loose loop reads as drawn by hand rather than stamped.
function loop(cx, cy, rx, ry) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = -2.3 + (i / 40) * Math.PI * 2.16;
    const wob = 1 + 0.028 * Math.sin(a * 2.3) + (i / 40) * 0.05;
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob]);
  }
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L');
}

/** A smooth curve through every point. */
function curve(pts) {
  const f = (v) => v.toFixed(1);
  const closed = pts.length > 3 && Math.hypot(pts[0].x - pts.at(-1).x, pts[0].y - pts.at(-1).y) < 6;
  const p = (i) => (closed ? pts[(i + pts.length - 1) % (pts.length - 1)] : pts[Math.max(0, Math.min(pts.length - 1, i))]);
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    d += `C${f(b.x + (c.x - a.x) / 6)} ${f(b.y + (c.y - a.y) / 6)} ${f(c.x - (e.x - b.x) / 6)} ${f(c.y - (e.y - b.y) / 6)} ${f(c.x)} ${f(c.y)}`;
  }
  return { d: closed ? `${d}Z` : d, closed };
}

const TOP = 88; // keep clear of Bob's bar
const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));

/** Words in a coloured bubble. With a tail it points at x,y; without one it sits next to it. */
function bubble(spec, x, y, { tail = true, gap = 0, prefer = 'above' } = {}) {
  if (!spec.label) return [];
  const colour = colourOf(spec), size = sizeOf(spec);
  const el = document.createElement('div');
  el.className = 'bubble';
  el.textContent = spec.label;
  el.style.fontSize = `${size}px`;
  el.style.maxWidth = `${Math.min(innerWidth * 0.7, Math.max(260, size * 15))}px`;
  for (const [k, v] of Object.entries({ fill: colour, lit: blend(colour, [255, 255, 255], 0.28), on: whiteReads(colour) ? '#fff' : DARK })) el.style.setProperty(`--${k}`, v);
  tags.append(el);
  const { offsetWidth: w, offsetHeight: h } = el;
  const reach = tail ? Math.max(20, size * 0.95) : 14;
  const above = y - gap - reach - h, below = y + gap + reach;
  const fits = (t) => t >= TOP && t + h <= innerHeight - 14;
  const rows = prefer === 'above' ? [above, below, above - h * 0.7, below + h * 0.7] : [below, above, below + h * 0.7, above - h * 0.7];
  const taken = [...tags.querySelectorAll('.bubble, .words')].filter((o) => o !== el && !o.classList.contains('leaving')).map((o) => ({ l: o.offsetLeft, t: o.offsetTop, r: o.offsetLeft + o.offsetWidth, b: o.offsetTop + o.offsetHeight }));
  taken.push({ l: innerWidth / 2 - 235, r: innerWidth / 2 + 235, t: 0, b: 84 }); // Bob's own bar
  // The first spot that is on the screen and hides no other words; failing that, the one that hides least.
  let best = null;
  for (const row of rows) {
    for (const share of tail ? [0.32, 0.78, 0.12, 0.5] : [0.5, 0.2, 0.8]) {
      const top = clamp(row, TOP, innerHeight - h - 14), left = clamp(x - w * share, 14, innerWidth - w - 14);
      let bad = fits(row) ? 0 : 1e5;
      for (const q of taken) bad += Math.max(0, Math.min(left + w, q.r) - Math.max(left, q.l) + 8) * Math.max(0, Math.min(top + h, q.b) - Math.max(top, q.t) + 8);
      if (!best || bad < best.bad) best = { bad, top, left };
    }
    if (best.bad === 0) break;
  }
  const { top, left } = best;
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  const tx = x - left, ty = y - top;
  el.style.setProperty('--ox', `${clamp(tx, 0, w)}px`);
  el.style.setProperty('--oy', `${clamp(ty, 0, h)}px`);
  // The tail, unless the point ended up underneath the bubble.
  if (tail && (ty < -6 || ty > h + 6)) {
    const down = ty > h, base = down ? h - 5 : 5, root = clamp(tx, size * 0.9 + 14, w - size * 0.9 - 14), half = Math.min(size * 0.55, w * 0.2);
    const svg = document.createElementNS(NS, 'svg');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', `M${root - half} ${base}Q${root - half * 0.2} ${base + (ty - base) * 0.55} ${tx} ${ty}Q${root + half * 0.75} ${base + (ty - base) * 0.45} ${root + half} ${base}Z`);
    Object.assign(p.style, { fill: down ? 'var(--fill)' : 'var(--lit)', stroke: '#fff', strokeWidth: 6, strokeLinejoin: 'round', paintOrder: 'stroke' });
    svg.append(p);
    el.append(svg);
  }
  return [el];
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

const DRAW = {
  circle: (s) => {
    const r = Math.max(18, s.r);
    return [...stroke(s, loop(s.x, s.y, r * 1.12, r), { closed: true }), ...bubble(s, s.x, s.y, { tail: false, gap: r, prefer: 'below' })];
  },
  box: (s) => {
    const p = 5, x = s.x - p, y = s.y - p, w = s.w + p * 2, h = s.h + p * 2, c = Math.min(14, w / 3, h / 3);
    const d = `M${x + c} ${y}H${x + w - c}Q${x + w} ${y} ${x + w} ${y + c}V${y + h - c}Q${x + w} ${y + h} ${x + w - c} ${y + h}H${x + c}Q${x} ${y + h} ${x} ${y + h - c}V${y + c}Q${x} ${y} ${x + c} ${y}Z`;
    return [...stroke(s, d, { closed: true }), ...bubble(s, s.x + s.w / 2, s.y + s.h / 2, { tail: false, gap: s.h / 2 + p, prefer: 'below' })];
  },
  highlight: (s) => {
    const { x, y, w, h } = s, e = Math.min(6, h * 0.2);
    const d = `M${x - 5} ${y + e}Q${x + w / 2} ${y - e} ${x + w + 6} ${y}L${x + w + 3} ${y + h - e}Q${x + w / 2} ${y + h + e} ${x - 6} ${y + h}Z`;
    return [path(d, 'marker', { fill: s.color || look.colour || '#FFE14D' }), ...bubble(s, x + w / 2, y + h / 2, { tail: false, gap: h / 2, prefer: 'below' })];
  },
  line: (s) => [...stroke(s, `M${s.x} ${s.y}L${s.x2} ${s.y2}`, { time: 0.4 }), ...bubble(s, (s.x + s.x2) / 2, (s.y + s.y2) / 2, { tail: false, prefer: 'below' })],
  arrow: (s) => {
    const dx = s.x2 - s.x, dy = s.y2 - s.y, len = Math.hypot(dx, dy) || 1;
    const bend = Math.min(60, len * 0.18);
    const mx = (s.x + s.x2) / 2 - (dy / len) * bend, my = (s.y + s.y2) / 2 + (dx / len) * bend;
    const a = Math.atan2(s.y2 - my, s.x2 - mx), head = Math.min(30, len / 3) * Math.max(1, (s.thick || 1) * 0.8);
    const wing = (o) => `${s.x2 - Math.cos(a + o) * head} ${s.y2 - Math.sin(a + o) * head}`;
    return [
      ...stroke(s, `M${s.x} ${s.y}Q${mx} ${my} ${s.x2} ${s.y2}`),
      ...stroke(s, `M${wing(0.5)}L${s.x2} ${s.y2}L${wing(-0.5)}`, { delay: 260 }),
      ...bubble(s, s.x, s.y, { tail: false, prefer: dy > 0 ? 'above' : 'below' }),
    ];
  },
  pen: (s) => {
    const { d, closed } = curve(s.points);
    let len = 0;
    for (let i = 1; i < s.points.length; i++) len += Math.hypot(s.points[i].x - s.points[i - 1].x, s.points[i].y - s.points[i - 1].y);
    return [...stroke(s, d, { closed, time: Math.min(1.4, 0.25 + len / 1600) }), ...(s.label ? bubble(s, s.points.at(-1).x, s.points.at(-1).y, { tail: false, prefer: 'below' }) : [])];
  },
  bubble: (s) => bubble(s, s.x, s.y),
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
  item.nodes = DRAW[item.spec.op](item.spec);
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
