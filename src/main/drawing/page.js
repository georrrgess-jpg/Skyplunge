'use strict';
// What all visuals share: the title, the margins, the small print, icons, arrows and legends.
const { rect, path, circle, text, words, wrap, widthOf } = require('./scene');
const { ICONS } = require('./icons');

const MARGIN = 34;
const EDGE = 1.9;

/** An icon in a square of `size` around a middle. */
const icon = (name, x, y, size, colour, { sw = 2 } = {}) => path(ICONS[name], { stroke: colour, sw, k: [Number((x - size / 2).toFixed(2)), Number((y - size / 2).toFixed(2)), Number((size / 24).toFixed(4))] });

/** The soft shadow under something that lies on the paper: a few faint sheets, as a blur is slow to move and lost in some programs. */
const lift = (t, x, y, w, h, r, k = 1) => [[7, 9, 0.022], [3.5, 5, 0.035], [1, 2, 0.06]].map(([by, down, o]) => rect(x - by, y - by + down, w + by * 2, h + by * 2, r + by, { fill: t.shade, o: Number((o * k * (t.dark ? 4 : 1)).toFixed(3)) }));

/** A colour with light on it: a touch paler at the top left. @param c as for theme.colour  @param deep dark enough for white words */
function sheen(scene, c, { deep = false, down = false } = {}) {
  const t = scene.theme, base = deep ? t.deep(c) : t.chip(c), name = `sheen${deep ? 'd' : ''}${down ? 'v' : ''}${base.slice(1)}`;
  return scene.gradient(name, [t.mix(base, '#ffffff', deep ? 0.08 : 0.16), base], down ? { x2: 0, y2: 1 } : { x2: 1, y2: 1 });
}

/** A line through points, with round corners. */
function route(points, r = 10) {
  const f = (v) => Number(v.toFixed(1));
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const p = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const k = Math.min(r, p / 2, q / 2);
    if (k < 0.5) {
      d += `L${f(b[0])} ${f(b[1])}`;
      continue;
    }
    const s = [b[0] + ((a[0] - b[0]) / p) * k, b[1] + ((a[1] - b[1]) / p) * k], e = [b[0] + ((c[0] - b[0]) / q) * k, b[1] + ((c[1] - b[1]) / q) * k];
    d += `L${f(s[0])} ${f(s[1])}Q${f(b[0])} ${f(b[1])} ${f(e[0])} ${f(e[1])}`;
  }
  const z = points.at(-1);
  return `${d}L${f(z[0])} ${f(z[1])}`;
}

/** The head of an arrow whose tip is at x,y. */
function head(x, y, angle, colour, size = 10.5) {
  const p = (back, side) => `${(x - Math.cos(angle) * back - Math.sin(angle) * side).toFixed(1)} ${(y - Math.sin(angle) * back + Math.cos(angle) * side).toFixed(1)}`;
  return path(`M${p(0, 0)}L${p(size, size * 0.46)}Q${p(size * 0.76, 0)} ${p(size, -size * 0.46)}Z`, { fill: colour, stroke: colour, sw: 1.2 });
}

/** A line with a head at its end, and at its start if asked. It ends a little before the box. */
function arrow(points, colour, { sw = EDGE, dash, from = false, to = true, r = 10, off = 2.5, size = 10.5 } = {}) {
  const pts = points.map((p) => [...p]);
  const cut = (i, j, by) => {
    const [a, b] = [pts[i], pts[j]], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k = Math.min(by, d * 0.8);
    pts[i] = [a[0] + ((b[0] - a[0]) / d) * k, a[1] + ((b[1] - a[1]) / d) * k];
    return Math.atan2(a[1] - b[1], a[0] - b[0]);
  };
  const out = [];
  const end = pts.length - 1;
  if (to) {
    const angle = cut(end, end - 1, off);
    out.push(head(...pts[end], angle, colour, size));
    cut(end, end - 1, size * 0.76);
  }
  if (from) {
    const angle = cut(0, 1, off);
    out.push(head(...pts[0], angle, colour, size));
    cut(0, 1, size * 0.76);
  }
  return [path(route(pts, r), { stroke: colour, sw, ...(dash ? { dash } : {}) }), ...out];
}

/** Names of series with their colours, in rows. @returns the height it takes */
function legend(scene, names, colours, { x = 0, y = 0, max = 640, mark = 'dot', center = false } = {}) {
  const t = scene.theme, s = 13.5, rows = [[]];
  let at = 0;
  names.forEach((n, i) => {
    const w = 18 + widthOf(n, s, 600);
    if (at && at + w > max) rows.push([]), (at = 0);
    rows.at(-1).push({ n, c: colours[i], x: at, w });
    at += w + 20;
  });
  rows.forEach((row, r) => {
    const last = row.at(-1), dx = center ? (max - (last.x + last.w)) / 2 : 0;
    for (const k of row) {
      const cy = y + 10 + r * 22;
      scene.item(`key:${k.n}`, { x: x + dx + k.x, y: cy }, [mark === 'line' ? path('M0 0H11', { stroke: k.c, sw: 3.2 }) : rect(0, -5.5, 11, 11, 3.5, { fill: k.c }), text(k.n, 18, 0, s, { a: 'start', b: 600, fill: t.soft })]);
    }
  });
  return rows.length * 22;
}

/**
 * Puts a title above and the small print below what has been drawn, and margins around it all.
 * @param area { w, h } of the drawing, which starts at 0,0
 */
function finish(scene, { title = '', sub = '', source = '', w, h, min = 0 }) {
  const t = scene.theme, body = scene.items.length;
  if (source && !/^(?:sources?|data|from|by|©|quelle)\b/i.test(source)) source = `Source: ${source}`;
  const width = Math.max(w, min, Math.min(widthOf(title, 25, 720), 620), source ? Math.min(widthOf(source, 12.5, 520), 420) : 0);
  let y = MARGIN;
  if (title) {
    const block = wrap(title, { max: Math.max(width, 300), size: 25, weight: 720, lines: 2, lead: 1.2 });
    scene.item('title', { x: MARGIN, y, enter: 'fade' }, [rect(0, 0, 36, 5, 2.5, { fill: scene.gradient('lead', [t.hues[0], t.mix(t.hues[0], t.hues[4] || t.hues[1], 0.75)]) }), ...words(block, 0, 14 + block.h / 2, { a: 'start', fill: t.ink })]);
    y += 14 + block.h;
    if (sub) {
      const small = wrap(sub, { max: Math.max(width, 300), size: 14.5, weight: 520, lines: 2 });
      scene.item('sub', { x: MARGIN, y: y + 5 }, words(small, 0, small.h / 2, { a: 'start', fill: t.soft }));
      y += 5 + small.h;
    }
    y += 22;
  }
  // The drawing itself moves below the title. The title items were added last, so they stay.
  const dx = MARGIN + (width - w) / 2, heading = scene.items.splice(body);
  scene.shift(dx, y);
  scene.items.unshift(...heading);
  y += h;
  if (source) {
    y += 20;
    const small = wrap(source, { max: width, size: 12.5, weight: 520, lines: 2 });
    scene.item('source', { x: MARGIN, y }, words(small, 0, small.h / 2, { a: 'start', fill: t.soft }));
    y += small.h - 4;
  }
  return { w: Math.ceil(width + MARGIN * 2), h: Math.ceil(y + MARGIN - 2), paper: t.paper, title, items: scene.items, fills: scene.fills, ...(scene.motion.length ? { motion: scene.motion } : {}) };
}

/** Colours that run from one to another, for things that follow each other. */
const RAMPS = { coral: ['coral', 'pink', 'violet'], pink: ['pink', 'violet', 'blue'], violet: ['violet', 'blue', 'teal'], blue: ['blue', 'teal', 'green'], teal: ['teal', 'blue', 'violet'], gold: ['gold', 'coral', 'pink'] };
const ramp = (t, i, n) => {
  const [a, b, c] = RAMPS[t.order[0]].map((h) => t.colour(h)), k = n > 1 ? (i / (n - 1)) * 2 : 0;
  return k <= 1 ? t.mix(a, b, k) : t.mix(b, c, k - 1);
};

const LESS = /\b(?:costs?|expenses?|rent|bills?|prices?|fees?|time|commute|debt|stress|errors?|bugs?|waste|wait(?:ing)?|delays?|steps|clicks|emissions?|co2|minutes|hours|noise|risks?|churn|losses|loss|complaints?|returns?|refunds?|accidents?|downtime|unemployment|absences?)\b/i;
const MORE = /\b(?:revenue|sales|turnover|profits?|orders|customers|clients|savings?|scores?|speed|users|visitors|visits|income|subscribers|followers|ratings?|members|sign-?ups|margin|growth|reach|sleep|battery|accuracy|quality|retention|attendance|productivity|completion|success|engagement|efficiency|conversion|satisfaction|wages?|salary|grades?|output)\b/i;
/** Is it good news when this goes up or down? null where that is not known. */
const better = (name, change) => {
  const plain = name.replace(/\b(?:on|free|family|spare|quality|up)[ -]?time\b/gi, 'output'); // of these more is better
  return LESS.test(plain) ? change < 0 : MORE.test(plain) ? change > 0 : null;
};

module.exports = { better, lift, sheen, ramp, MARGIN, EDGE, icon, route, head, arrow, legend, finish, rect, path, circle, text, words, wrap, widthOf };
