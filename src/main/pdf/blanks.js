'use strict';
// Where something is to be written on a page that has no fields: lines, rows of dots, empty boxes, little squares, and the
// words beside them that say what belongs there. Also for finding where to sign.
const { Walker, every, bounds } = require('./walk');
const { frame } = require('./frame');
const { runs, flows } = require('./lines');

const LONG = 34, right = (r) => r.x + r.w, foot = (r) => r.y + r.h;
const cover = (a, b) => Math.max(0, Math.min(right(a), right(b)) - Math.max(a.x, b.x));
const clean = (s) => s.replace(/[_.…·]{3,}/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:*|)(,;-]+|[\s:*|(,;-]+$/g, '').trim();

/** The lines of text on a page as they are seen: [{ x, y, w, h, text }]; rows of dots and dashes on their own. */
function textOf(node, f) {
  const words = [], blanks = [];
  for (const r of runs([...every(node, 'glyphs')].filter((g) => g.text && Number.isFinite(g.quad[0][0]) && Number.isFinite(g.quad[2][1])))) {
    let part = [];
    const put = (glyphs, blank) => {
      if (!glyphs.length) return;
      const b = f.rectToView(bounds(glyphs.flatMap((g) => g.quad))), text = flows(glyphs)[0]?.text || '';
      if (blank) blanks.push({ x: b.x, y: b.y + b.h * 0.8, w: b.w, h: 0.5, how: 'line', size: b.h });
      else if (text.trim()) words.push({ ...b, text: text.trim() });
    };
    // "Name: ________ Date: ________" is one run of letters.
    let i = 0;
    while (i < r.glyphs.length) {
      let k = i;
      while (k < r.glyphs.length && /^[_.…·\s]$/.test(r.glyphs[k].text)) k++;
      const marks = r.glyphs.slice(i, k).filter((g) => g.text.trim());
      if (marks.length >= 5 || (marks.length >= 2 && marks[0].text === '…')) { put(part, false); part = []; put(marks, true); i = k; } else { part.push(...r.glyphs.slice(i, Math.max(k, i + 1))); i = Math.max(k, i + 1); }
    }
    put(part, false);
  }
  return { words, blanks };
}

/** Straight lines and boxes that are drawn. */
function drawn(node, f) {
  const lines = [], boxes = [], up = [];
  for (const p of every(node, 'paths')) {
    if (p.clip && !p.fill && !p.stroke) continue;
    // A dark bar is no room to write in: something was blacked out there, or it is an ornament.
    const dark = p.fill && !p.pattern && ((p.color >> 16) & 255) + ((p.color >> 8) & 255) + (p.color & 255) < 240;
    for (const s of p.subs) {
      if (s.curves) continue;
      const b = f.rectToView(bounds(s.points));
      if (b.w >= LONG && b.h <= 2.2) lines.push({ ...b, h: Math.max(b.h, 0.5), how: 'line' });
      else if (b.h >= 7 && b.w <= 2.2) up.push(b);
      else if ((s.rect || s.points.length >= 4) && b.w >= 6 && b.h >= 6 && b.h <= 90 && b.w < f.w * 0.96 && (p.stroke || p.fill) && !dark) boxes.push({ ...b, how: b.w < 22 && b.h < 22 && Math.abs(b.w - b.h) < 4 ? 'check' : 'box' });
    }
  }
  return { lines, boxes, up };
}

/** What stands beside a blank. */
function labelOf(b, words, blanks) {
  const mid = b.how === 'line' ? b.y - 4 : b.y + b.h / 2, em = 11;
  const free = (a, c) => !blanks.some((o) => o !== b && o.x < Math.max(a, c) - 1 && right(o) > Math.min(a, c) + 1 && Math.abs(foot(o) - foot(b)) < 6);
  const left = words.filter((w) => right(w) <= b.x + 3 && w.y - 3 < mid && foot(w) + 5 > mid && b.x - right(w) < 160 && free(right(w), b.x)).sort((p, q) => right(q) - right(p))[0];
  const inside = b.how === 'box' ? words.filter((w) => w.x >= b.x - 1 && right(w) <= right(b) + 1 && w.y >= b.y - 1 && foot(w) <= b.y + b.h * 0.55) : [];
  const after = b.how === 'check' ? words.filter((w) => w.x >= right(b) - 1 && w.x - right(b) < 24 && w.y - 3 < mid && foot(w) + 3 > mid).sort((p, q) => p.x - q.x)[0] : null;
  const under = words.filter((w) => w.y >= foot(b) - 3 && w.y - foot(b) < em * 1.3 && cover(w, b) > Math.min(w.w, b.w) * 0.5 && w.x > b.x - 12).sort((p, q) => p.y - q.y)[0];
  const over = words.filter((w) => foot(w) <= b.y + 2 && b.y - foot(w) < em * (b.how === 'line' ? 2.4 : 1.2) && cover(w, b) > Math.min(w.w, b.w) * 0.4 && Math.abs(w.x - b.x) < 60).sort((p, q) => q.y - p.y)[0];
  if (after) return [after, 'after'];
  if (inside.length) return [inside[0], 'inside'];
  if (left && (b.x - right(left) < 60 || !under)) return [left, 'left'];
  if (under && b.how === 'line') return [under, 'under'];
  return [left || over || under || null, left ? 'left' : over ? 'over' : 'under'];
}

/** @returns [{ x, y, w, h, how: 'line' | 'box' | 'check', label, side }], the room to write in, as it is seen */
function blanks(page, walker = new Walker(page.doc)) {
  const f = frame(page), node = walker.page(page), { words, blanks: dots } = textOf(node, f), { lines, boxes, up } = drawn(node, f), out = [];
  const taken = (r) => words.some((w) => cover(w, r) > 2 && Math.min(foot(w), foot(r)) - Math.max(w.y, r.y) > Math.min(w.h, r.h) * 0.45);
  for (const b of boxes) if (!taken({ ...b, y: b.y + b.h * 0.45, h: b.h * 0.55 }) && !out.some((o) => Math.abs(o.x - b.x) < 3 && Math.abs(o.y - b.y) < 3 && Math.abs(o.w - b.w) < 4)) out.push(b);
  // A drawn line in parts, or drawn twice, is one line.
  const joined = [];
  for (const l of [...lines, ...dots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const same = joined.find((o) => Math.abs(o.y - l.y) < 2 && l.x <= right(o) + 2 && right(l) >= o.x - 2);
    if (same) { const x = Math.min(same.x, l.x); (same.w = Math.max(right(same), right(l)) - x), (same.x = x); } else joined.push({ ...l });
  }
  for (const l of joined) {
    const tall = Math.min(22, Math.max(12, l.size || 14)), above = { x: l.x + 1, w: l.w - 2, y: l.y - tall * 0.8, h: tall * 0.7 };
    if (l.w > f.w * 0.93 || taken(above)) continue; // a line across the page, or one under a word
    if (boxes.some((b) => l.x >= b.x - 2 && right(l) <= right(b) + 2 && (Math.abs(l.y - b.y) < 2 || Math.abs(l.y - foot(b)) < 2))) continue;
    // The upper edge of a box, a cell of a table.
    if (up.some((u) => Math.abs(u.x - l.x) < 3 && u.y <= l.y + 3 && foot(u) >= l.y + 6) && up.some((u) => Math.abs(u.x - right(l)) < 3 && foot(u) >= l.y + 6)) continue;
    out.push({ x: l.x, y: l.y - tall, w: l.w, h: tall, how: 'line' });
  }
  for (const b of out) {
    const [w, side] = labelOf({ ...b, y: b.how === 'line' ? foot(b) : b.y, h: b.how === 'line' ? 0.5 : b.h }, words, out.map((o) => (o.how === 'line' ? { ...o, y: foot(o), h: 0.5 } : o)));
    Object.assign(b, { label: w ? clean(w.text) : '', side, at: w });
  }
  return { blanks: out.sort((a, b) => a.y - b.y || a.x - b.x).slice(0, 400), words, f };
}

module.exports = { blanks, clean, textOf };
