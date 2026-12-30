'use strict';
// The calculations behind good slides: places and sizes, shades of a colour, what differs between two texts, and what an
// expert would find wrong with a deck. Nothing here speaks to PowerPoint, so all of it can be tested anywhere.
const { color } = require('./looks');

const CM = 28.3465, SMALLEST = 14, NOTE = 10; // in points: smaller cannot be read from the back, but a source at the foot may be
const MOST_WORDS = 70, MOST_FONTS = 2;
const FOOT = new Set(['number', 'footer', 'date']), SYMBOLS = /^(?:wingdings|webdings|symbol|segoe (?:ui )?(?:mdl2|symbol|emoji|fluent)|material|font ?awesome)/i;

/** "2 cm", "120", "1.5in" in points, or NaN. */
function points(s) {
  const m = /^(-?\d+(?:[.,]\d+)?) ?(cm|mm|in|inch(?:es)?|"|pt|points?)?$/i.exec(String(s).trim());
  if (!m) return NaN;
  const u = (m[2] || 'pt').toLowerCase(), k = u === 'cm' ? CM : u === 'mm' ? CM / 10 : u === '"' || u.startsWith('in') ? 72 : 1;
  return Math.round(Number(m[1].replace(',', '.')) * k * 100) / 100;
}

// --- places -------------------------------------------------------------------------------------------
const right = (b) => b.x + b.w, bottom = (b) => b.y + b.h;
const middle = (all) => { const s = [...all].sort((a, b) => a - b); return s[s.length >> 1]; };
/** The one that most have, within a point or so. */
function usual(values, near = 1.5) {
  let best = null;
  for (const v of values) {
    const n = values.filter((x) => Math.abs(x - v) <= near).length;
    if (!best || n > best.n) best = { v, n };
  }
  return best;
}

/** Equal gaps along one axis. The outer two stay where they are; when the boxes do not fit between them, they go on with a gap of `least`. */
function spread(boxes, at, size, least = 0) {
  const all = [...boxes].sort((a, b) => a[at] - b[at]), last = all[all.length - 1], first = all[0];
  const gap = (last[at] + last[size] - first[at] - all.reduce((sum, b) => sum + b[size], 0)) / Math.max(1, all.length - 1);
  let to = first[at];
  for (const b of all) (b[at] = to), (to += b[size] + Math.max(least, gap));
}

/**
 * @param boxes [{ x, y, w, h }]  @param how left, center, right, top, middle, bottom, across, down, size, row, column, grid or tidy
 * @param page { w, h }: with one box alone it is lined up with the slide  @returns the boxes with their new places
 */
function arrange(boxes, how, page) {
  const all = boxes.map((b) => ({ ...b })), one = all.length === 1;
  const box = one ? { x: 0, y: 0, w: page.w, h: page.h } : { x: Math.min(...all.map((b) => b.x)), y: Math.min(...all.map((b) => b.y)) };
  if (!one) (box.w = Math.max(...all.map(right)) - box.x), (box.h = Math.max(...all.map(bottom)) - box.y);
  const each = (fn) => all.forEach(fn), size = () => { const w = middle(all.map((b) => b.w)), h = middle(all.map((b) => b.h)); each((b) => Object.assign(b, { w, h })); };
  // Where most edges are already, so that as little as possible moves.
  const row = () => { const y = usual(all.map((b) => b.y + b.h / 2)).v; each((b) => (b.y = y - b.h / 2)); if (all.length > 1) spread(all, 'x', 'w', 6); };
  const column = () => { const x = usual(all.map((b) => b.x)).v; each((b) => (b.x = x)); if (all.length > 1) spread(all, 'y', 'h', 6); };
  switch (how) {
    case 'left': each((b) => (b.x = box.x)); break;
    case 'right': each((b) => (b.x = right(box) - b.w)); break;
    case 'center': each((b) => (b.x = box.x + (box.w - b.w) / 2)); break;
    case 'top': each((b) => (b.y = box.y)); break;
    case 'bottom': each((b) => (b.y = bottom(box) - b.h)); break;
    case 'middle': each((b) => (b.y = box.y + (box.h - b.h) / 2)); break;
    case 'across': spread(all, 'x', 'w'); break;
    case 'down': spread(all, 'y', 'h'); break;
    case 'size': size(); break;
    case 'row': row(); break;
    case 'column': column(); break;
    case 'grid': each((b) => { for (const k of ['x', 'y', 'w', 'h']) b[k] = Math.max(k === 'w' || k === 'h' ? 6 : -Infinity, Math.round(b[k] / 6) * 6); }); break;
    default: { // tidy: as they lie, only exact
      const near = (k) => Math.max(...all.map((b) => b[k])) - Math.min(...all.map((b) => b[k])) <= 0.25 * middle(all.map((b) => b[k]));
      if (all.length > 1 && near('w') && near('h')) size();
      const wide = Math.max(...all.map((b) => b.x + b.w / 2)) - Math.min(...all.map((b) => b.x + b.w / 2)), high = Math.max(...all.map((b) => b.y + b.h / 2)) - Math.min(...all.map((b) => b.y + b.h / 2));
      // Several rows of several: each row by itself, and the columns under one another.
      const rows = lanes(all);
      if (rows.length > 1 && rows.every((r) => r.length === rows[0].length) && rows[0].length > 1) {
        const [top, ...rest] = rows;
        rowOf(top);
        for (const r of rest) rowOf(r), r.forEach((b, i) => (b.x = top[i].x));
      } else if (wide >= high) row();
      else column();
    }
  }
  return all.map((b) => ({ ...b, x: tenth(b.x), y: tenth(b.y), w: tenth(b.w), h: tenth(b.h) }));
}
function rowOf(r) {
  const y = usual(r.map((b) => b.y)).v;
  r.forEach((b) => (b.y = y));
  spread(r, 'x', 'w', 6);
}
/** Boxes as rows, each from left to right. */
function lanes(all) {
  const rows = [];
  for (const b of [...all].sort((a, c) => a.y - c.y)) {
    const r = rows.find((l) => b.y + b.h / 2 > l[0].y && b.y + b.h / 2 < bottom(l[0]));
    r ? r.push(b) : rows.push([b]);
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x));
}
const tenth = (n) => Math.round(n * 10) / 10;

// --- colours --------------------------------------------------------------------------------------------
const parts = (c) => [c & 255, (c >> 8) & 255, (c >> 16) & 255]; // as Office has them: blue, green, red from the top
const whole = ([r, g, b]) => Math.round(r) | (Math.round(g) << 8) | (Math.round(b) << 16);
const hex = (c) => `#${parts(c).map((n) => n.toString(16).padStart(2, '0')).join('')}`;
function hsl(c) {
  const [r, g, b] = parts(c).map((n) => n / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l };
}
function fromHsl({ h, s, l }) {
  const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return whole([f(0), f(8), f(4)]);
}
const HUES = { red: [346, 14], orange: [14, 44], yellow: [44, 70], green: [70, 165], teal: [160, 195], turquoise: [160, 195], blue: [185, 255], purple: [255, 300], violet: [255, 300], pink: [300, 346] };
const NAMES = { teal: '#0f766e', turquoise: '#14b8a6', violet: '#6d28d9', navy: '#1e3a5f' };
const colour = (name) => { const n = String(name).trim().toLowerCase(); return color(NAMES[n] ? NAMES[n].slice(1) : n); };

/**
 * One colour for another. "blue" means every blue there is: the light ones become a light green and the dark ones a dark one,
 * so that everything can still be read. #1f5fbf means exactly that one.
 * @returns a function: a colour as Office has it => the new one, or null when it is not meant
 */
function swap(from, to) {
  const name = String(from).trim().toLowerCase(), aim = colour(to), exact = /^#?[0-9a-f]{6}$/.test(name) ? color(name) : null;
  if (aim === null) throw new Error(`I don’t know the colour “${to}”`);
  if (exact !== null) return (c) => (parts(c).every((n, i) => Math.abs(n - parts(exact)[i]) <= 4) ? aim : null);
  const grey = { black: (x) => x.l < 0.12, white: (x) => x.l > 0.96, gray: (x) => x.l >= 0.12 && x.l <= 0.96, grey: (x) => x.l >= 0.12 && x.l <= 0.96 }[name], shade = /^(light|dark) (\w+)$/.exec(name);
  if (grey) return (c) => { const x = hsl(c); return (x.s < 0.12 || x.l < 0.04 || x.l > 0.985) && grey(x) ? aim : null; };
  const range = HUES[shade ? shade[2] : name];
  if (!range) throw new Error(`I don’t know the colour “${from}”`);
  const [a, z] = range, goal = hsl(aim);
  return (c) => {
    const x = hsl(c);
    if (x.s < 0.18 || x.l < 0.06 || x.l > 0.975 || !(a > z ? x.h >= a || x.h < z : x.h >= a && x.h < z)) return null;
    if (shade && (shade[1] === 'light' ? x.l < 0.6 : x.l > 0.4)) return null;
    return shade || Math.abs(x.l - goal.l) < 0.13 ? aim : fromHsl({ h: goal.h, s: goal.s < 0.12 ? goal.s : Math.min(1, Math.max(goal.s, x.s * 0.8)), l: x.l });
  };
}

// --- text ------------------------------------------------------------------------------------------------
/** What differs between two lines, without what they share at both ends. */
function between(was, is, at) {
  if (was === is) return [];
  // “Speed: 40 %” keeps its bold “Speed”, even when both halves are new.
  const a = /^([^:]{1,40}): /.exec(was), b = /^([^:]{1,40}): /.exec(is);
  if (a && b) return [...between(was.slice(a[1].length), is.slice(b[1].length), at + a[1].length), ...(a[1] === b[1] ? [] : [{ at, n: a[1].length, by: b[1] }])];
  let head = 0, tail = 0;
  while (head < was.length && head < is.length && was[head] === is[head]) head++;
  if (head && /[\ud800-\udbff]/.test(was[head - 1])) head--; // half a letter
  while (tail < was.length - head && tail < is.length - head && was[was.length - 1 - tail] === is[is.length - 1 - tail]) tail++;
  if (tail && /[\udc00-\udfff]/.test(was[was.length - tail])) tail--;
  return [{ at: at + head, n: was.length - head - tail, by: is.slice(head, is.length - tail) }];
}

/**
 * The fewest changes that turn one text into another, so that the letters that stay keep their looks. Paragraphs end with \r.
 * @returns [{ at, n, by }], the last place first: n letters from `at` (counted from 0) become `by`
 */
function edits(was, is) {
  const a = was.split('\r'), b = is.split('\r'), out = [];
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const starts = [];
  a.reduce((at, l) => (starts.push(at), at + l.length + 1), 0);
  const mine = a.length - tail, theirs = b.length - tail, both = Math.min(mine, theirs);
  for (let i = head; i < both; i++) out.push(...between(a[i], b[i], starts[i]).reverse());
  if (theirs > mine) {
    const extra = b.slice(mine, theirs);
    out.push(mine ? { at: starts[mine - 1] + a[mine - 1].length, n: 0, by: `\r${extra.join('\r')}` } : { at: 0, n: 0, by: `${extra.join('\r')}\r` });
  } else if (mine > theirs) {
    const from = starts[theirs], to = starts[mine - 1] + a[mine - 1].length;
    out.push(theirs ? { at: from - 1, n: to - from + 1, by: '' } : { at: from, n: Math.min(was.length, to + 1) - from, by: '' });
  }
  return out.sort((x, y) => y.at - x.at || (y.n ? 1 : -1));
}

// --- what an expert would find -------------------------------------------------------------------------
/** The place that the letters themselves take, or the whole of a picture; null for what is only there to look good. */
const ink = (s) => (s.kind === 'line' || s.empty ? null : s.text ? s.ink || s : ['picture', 'chart', 'table', 'media', 'SmartArt'].includes(s.kind) ? s : null);
const within = (a, b, by = 3) => a.x >= b.x - by && a.y >= b.y - by && right(a) <= right(b) + by && bottom(a) <= bottom(b) + by;

function overlap(a, b) {
  const p = ink(a), q = ink(b);
  if (!p || !q) return 0;
  const w = Math.min(right(p), right(q)) - Math.max(p.x, q.x), h = Math.min(bottom(p), bottom(q)) - Math.max(p.y, q.y);
  if (w < 6 || h < 6) return 0;
  if (!a.text !== !b.text) { // words on a picture are meant to be there when they lie in front of it and on nothing else
    const [words, other] = a.text ? [a, b] : [b, a];
    if (other.kind === 'picture' && within(ink(words), other) && words.z > other.z) return 0;
  }
  return Math.round(Math.min(w, h));
}

const overflow = (s) => (s.text && s.high && !s.grows ? Math.round(s.high - s.h) : 0);
const outside = (s, page) => Math.round(Math.max(-s.x, -s.y, right(s) - page.w, bottom(s) - page.h));
const isNote = (s, page) => FOOT.has(s.kind) || (s.y > page.h * 0.86 && s.text.length < 160);
const tooSmall = (s, page) => s.text && s.sizes.some((n) => n > 0 && n < (isNote(s, page) ? NOTE : SMALLEST) - 0.4);

/** Where the title stands on most slides with the same layout. @returns Map layout -> { x, y, w, h } */
function homes(deck) {
  const by = new Map(), out = new Map();
  for (const s of deck.slides) {
    const t = s.shapes.find((x) => x.kind === 'title');
    if (t && !t.empty) by.set(s.layout, [...(by.get(s.layout) || []), t]);
  }
  for (const [layout, all] of by) {
    const x = usual(all.map((t) => t.x)), y = usual(all.map((t) => t.y));
    // Two that differ do not say which one is right.
    if (all.length > 2 && x.n > all.length / 2 && y.n > all.length / 2) out.set(layout, { x: x.v, y: y.v });
  }
  return out;
}

/** @param deck { w, h, slides: [{ n, layout, title, shapes }] }, see read in ./slides-shapes.js  @returns [{ n, what, kind, shape }] */
function findings(deck) {
  const out = [], page = deck, home = homes(deck), fonts = new Map();
  const add = (s, kind, what, shape) => out.push({ n: s.n, kind, what, shape: shape?.id });
  for (const s of deck.slides) {
    const at = (x) => `#${x.z} “${x.name}”`, title = s.shapes.find((x) => x.kind === 'title');
    if (!title || title.empty) add(s, 'notitle', 'has no title', title);
    else if (home.has(s.layout) && (Math.abs(title.x - home.get(s.layout).x) > 3 || Math.abs(title.y - home.get(s.layout).y) > 3)) add(s, 'place', 'the title stands somewhere else than on the other slides', title);
    let words = 0;
    for (const x of s.shapes) {
      if (x.empty && x.kind !== 'title') add(s, 'empty', `${at(x)} is empty`, x);
      if (x.empty) continue;
      if (overflow(x) > 3) add(s, 'overflow', `the text of ${at(x)} runs ${overflow(x)} pt out of its box`, x);
      if (tooSmall(x, page)) add(s, 'small', `${at(x)} has text of ${Math.min(...x.sizes.filter((n) => n > 0))} pt, too small to read`, x);
      if (outside(x, page) > 3 && (x.text || ink(x))) add(s, 'outside', `${at(x)} reaches ${outside(x, page)} pt out of the slide`, x);
      if (['picture', 'chart', 'table', 'media', 'SmartArt', 'group'].includes(x.kind) && !x.alt) add(s, 'alt', `${at(x)} has no description for people who cannot see it`, x);
      if (x.text && !FOOT.has(x.kind)) for (const f of x.fonts) if (f && !SYMBOLS.test(f)) fonts.set(f, (fonts.get(f) || 0) + x.text.length);
      if (x.kind !== 'title' && x.kind !== 'table' && !FOOT.has(x.kind)) words += (x.text.match(/\S+/g) || []).length;
    }
    if (words > MOST_WORDS) add(s, 'words', `has ${words} words; say more and show less, or make two of it`);
    for (let i = 0; i < s.shapes.length; i++) for (let j = i + 1; j < s.shapes.length; j++) {
      const by = overlap(s.shapes[i], s.shapes[j]);
      if (by) add(s, 'overlap', `${at(s.shapes[i])} and ${at(s.shapes[j])} lie on each other by ${by} pt`, s.shapes[j]);
    }
  }
  if (fonts.size > MOST_FONTS) out.push({ n: 0, kind: 'fonts', what: `there are ${fonts.size} fonts: ${[...fonts].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 6).join(', ')}` });
  return out;
}

module.exports = { points, arrange, usual, swap, colour, hex, hsl, edits, findings, homes, overflow, outside, tooSmall, isNote, FOOT, SYMBOLS, SMALLEST, NOTE };
