'use strict';
// Geometry for scanned forms. OCR supplies letters, not the positions of empty
// boxes. Match printed rules and rectangles to a nearby caption on this PC.
const { decode } = require('../ocr/pixels');
const { blockedReason, checkboxAllowed, HIDDEN } = require('./security');
const { labels: details } = require('./labels');
const { isSecret } = require('../memory/secrets');

const fail = (message) => { throw Object.assign(new Error(message), { shown: true }); };
const dense = () => fail('Too many shapes on this page. Try a clearer scan or a simpler form.');
const center = (r) => r.y + r.h / 2;
const right = (r) => r.x + r.w;
const bottom = (r) => r.y + r.h;
const overlaps = (a, b) => Math.max(0, Math.min(right(a), right(b)) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y));
const middle = (values, otherwise) => values.sort((a, b) => a - b)[values.length >> 1] || otherwise;
const clipped = (x, a, b) => Math.max(a, Math.min(b, x));
const notLabel = /^(?:(?:text|textbox|box|check|checkbox|input|field|txt|button)(?: ?field)? ?\d*|\d+|untitled|unnamed)$/i;
const clean = (s) => s.replace(/[_\s]+/g, ' ').replace(/^[\s:*.|]+|[\s:*.|]+$/g, '');
const keyOf = (s) => {
  const part = s.split('.').at(-1).replace(/\[\d+\]/g, '');
  return Object.hasOwn(details, part) ? details[part] : clean(part.replace(/([a-z])([A-Z])/g, '$1 $2'));
};
// OCR can swap letters and digits. Apply the correction only as an extra
// exclusion, never as permission to fill a box or text to show or send.
const lookalikes = (s) => s.toLowerCase().replaceAll('0', 'o').replaceAll('1', 'i').replaceAll('5', 's')
  .replaceAll('slgn', 'sign').replaceAll('lnitial', 'initial').replaceAll('deciar', 'declar');
const risk = (s) => blockedReason(s) || blockedReason(lookalikes(s));
const personal = blockedReason('Signature');
function warning({ text }) {
  const why = risk(text);
  // A heading can include both a private number label and a declaration.
  // The former takes precedence in the shared classifier for a single box.
  return why === personal || (why && text.split(/\s+/).some((s) => risk(s) === personal));
}
function nearby(b, l, em, boxes, label) {
  // Include warnings above, below and on either side, irrespective of which
  // caption is closest. Limit the combined gap to avoid crossing columns
  // diagonally into the signature area of an unrelated row.
  const dx = Math.max(0, b.x - right(l), l.x - right(b));
  const dy = Math.max(0, b.y - bottom(l), l.y - bottom(b));
  if (dx > 3.5 * em || dy > 4 * em || dx + dy > 4.5 * em) return false;
  // A heading beneath a separate, ordinary address row can start its own
  // section. Keep the boxes in that section manual, including a name even
  // if the instruction appears underneath the name.
  if (l.y - bottom(b) >= 1.9 * em && /^(?:street|address|city|town|postal code|zip|country|state|province)$/i.test(label) &&
      boxes.some((o) => !o.hidden && o.y >= bottom(l) && o.y - bottom(l) <= 4 * em && right(o) > l.x && o.x < right(l))) return false;
  return true;
}
const exposed = (s) => HIDDEN.test(s) || isSecret(s) || /@|\d(?:[ .-]*\d){3,}|[:=]\s*\S/.test(s) || s.length > 90;
const safe = (s) => !exposed(s) && !notLabel.test(s) && /\p{L}/u.test(s);

// Words may arrive in columns or in reading order. Join only neighbours on
// the same baseline. A row of underscores in a PDF text run is a blank.
function captions(words, width, height) {
  if (words.length > 12000) dense();
  const readable = [];
  for (const word of words) {
    let { x, y, w, h, text } = word;
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h < 3 || x < -1 || y < -1 ||
        x >= width || y >= height || typeof text !== 'string' || !/\p{L}|\d/u.test(text)) continue;
    if (text.length > 500) dense();
    const line = text.search(/_{3,}/);
    // A signature or declaration can be printed at the other end of a
    // blank in one PDF text run. Never shorten a warning into a safe label.
    if (line !== -1 && !risk(text.replace(/_{3,}/g, ' '))) {
      w *= line / text.length;
      text = text.slice(0, line);
    }
    if (w > 0 && text.trim()) readable.push({ x, y, w, h, text: text.trim() });
  }
  const typical = clipped(middle(readable.map((r) => r.h), width / 65), 8, 66);
  const rows = [];
  for (const r of readable.sort((a, b) => center(a) - center(b))) {
    let row = rows.at(-1);
    if (!row || Math.abs(center(r) - row.base) > 0.47 * Math.min(typical, r.h)) {
      rows.push((row = { base: center(r), words: [] }));
    }
    row.words.push(r);
  }
  const labels = [];
  for (const { words: items } of rows) {
    let last = null;
    for (const r of items.sort((a, b) => a.x - b.x)) {
      if (last && r.x - right(last) < typical * 1.45 && !/[:：]$/.test(last.text)) {
        if (last.text.length + r.text.length > 1024) dense();
        last.text += ' ' + r.text;
        last.w = Math.max(right(last), right(r)) - last.x;
        const b = Math.max(bottom(last), bottom(r));
        last.y = Math.min(last.y, r.y);
        last.h = b - last.y;
      } else labels.push((last = { ...r }));
    }
  }
  return { labels, typical };
}

// A border often occupies two or three rows. Treat these as one line. Allow
// a small break so resampling a thin line does not destroy the whole box.
function rules({ gray, w, h }, typical) {
  const lines = [], minimum = Math.max(8, Math.floor(typical * 0.7));
  for (let y = 0; y < h; y++) {
    let start = -1, end = -1;
    for (let x = 0; x <= w; x++) {
      if (x < w && gray[y * w + x] < 215) {
        if (start < 0) start = x;
        end = x;
      } else if (start >= 0 && (x === w || x - end > 1)) {
        if (end - start + 1 >= minimum) {
          let prior;
          for (let j = lines.length - 1; j >= 0 && lines[j].y >= y - 10; j--) {
            const p = lines[j];
            if (p.last === y - 1 && Math.abs(p.start - start) <= 4 && Math.abs(p.end - end) <= 4) {
              prior = p;
              break;
            }
          }
          if (prior) prior.last = y;
          else lines.push({ start, end, y, last: y });
          if (lines.length > 4500) dense();
        }
        start = end = -1;
      }
    }
  }
  return lines.filter((l) => l.last - l.y <= Math.max(3, typical * 0.35));
}

// Look for vertical strokes joining two horizontal rules. Interior strokes
// split a shared border into separate boxes on a grid.
function blanks(pixels, typical) {
  const { w, h, gray } = pixels, lines = rules(pixels, typical), boxes = [];
  let budget = 48e6;
  for (const [i, top] of lines.entries()) {
    for (let j = i + 1; j < lines.length; j++) {
      const base = lines[j], high = base.y - top.last;
      if (high > typical * 4.5) break;
      if (high < typical * 0.65 || high < 7) continue;
      const left = Math.max(top.start, base.start), last = Math.min(top.end, base.end);
      if (last - left < 7) continue;
      if ((budget -= high * (last - left)) < 0) dense();
      const sides = [];
      for (let x = left; x <= last; x++) {
        let ink = 0;
        for (let y = top.last + 1; y < base.y; y++) ink += gray[y * w + x] < 215;
        if (ink < (high - 1) * 0.72) continue;
        if (sides.length && sides.at(-1).end >= x - 2) sides.at(-1).end = x;
        else sides.push({ start: x, end: x });
      }
      for (let k = 1; k < sides.length; k++) {
        const x = sides[k - 1].end, wide = sides[k].start - x;
        if (wide < 7 || wide < high * 0.65 || wide > w * 0.97) continue;
        const kind = wide < high * 1.5 ? 'checkbox' : 'text';
        if (kind === 'checkbox' && high > 2.6 * typical) continue;
        // Do not join the first and third rule of a stack of adjacent rows.
        if (boxes.some((b) => b.y >= top.last && bottom(b) <= base.y && overlaps(b, { x, y: top.last, w: wide, h: high }) > b.w * b.h * 0.5)) continue;
        boxes.push({ x, y: top.last, w: wide, h: high, kind });
        top.used = base.used = true;
        if (boxes.length > 400) dense();
      }
    }
  }
  for (const { start, end, y, used } of lines) {
    const wide = end - start, high = Math.round(typical * 1.55);
    if (used || wide < typical * 2 || wide > w * 0.9 || y < high || y >= h - 1) continue;
    const box = { x: start, y: y - high, w: wide, h: high, kind: 'text', line: true };
    if (!boxes.some((b) => overlaps(b, box) > 0.25 * wide * high)) boxes.push(box);
    if (boxes.length > 600) dense();
  }
  return boxes;
}

// Refuse handwriting and other existing marks even if OCR saw no words.
function occupied(box, { gray, w, h }) {
  const margin = Math.max(2, Math.round(Math.min(box.w, box.h) * 0.12));
  const x0 = Math.max(0, Math.ceil(box.x) + margin), y0 = Math.max(0, Math.ceil(box.y) + margin);
  const x1 = Math.min(w, Math.floor(right(box)) - margin), y1 = Math.min(h, Math.floor(bottom(box)) - margin);
  const area = (x1 - x0) * (y1 - y0);
  if (x0 >= x1 || y0 >= y1) return true;
  const max = Math.max(2, Math.min(10, area * 0.002));
  let ink = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) if (gray[y * w + x] < 180 && ++ink > max) return true;
  }
  return false;
}

function beside(b, labels, em) {
  const matches = [];
  for (const l of labels) {
    const across = b.x - right(l), up = b.y - bottom(l), dy = Math.abs(center(l) - center(b));
    let score = Infinity;
    if (dy < Math.max(em * 0.68, b.h * 0.55)) {
      if (across >= -em * 0.2 && across < em * 10) score = Math.max(0, across) * 0.55 + dy;
      const gap = l.x - right(b);
      if (b.kind === 'checkbox' && gap >= -em * 0.15 && gap < em * 2) score = Math.max(0, gap) * 0.35 + dy;
    }
    if (up >= -em * 0.2 && up < 1.8 * em && l.x < right(b) && right(l) > b.x) {
      score = Math.min(score, Math.max(0, up) + Math.abs(b.x - l.x) * 0.35);
    }
    if (Number.isFinite(score)) matches.push({ ...l, score });
  }
  return matches.sort((a, b) => a.score - b.score);
}

function locate({ image, width, height, scale, words, native, scanned }) {
  const pixels = decode(image);
  if (!pixels || pixels.w !== width || pixels.h !== height) fail('I couldn’t verify the preview. Try another scan.');
  const { labels, typical } = captions(words, width, height);
  const statements = labels.filter(warning);
  const widgets = (native || []).map((f) => ({
    ...f, x: f.x * scale, y: f.y * scale, w: f.w * scale, h: f.h * scale,
  }));
  // A partially converted form can include a few printed blanks right beside
  // native widgets. Reserve every widget's area, even if hidden or read-only.
  const boxes = [...widgets];
  if (!widgets.length || labels.length) {
    for (const b of blanks(pixels, typical)) {
      if (widgets.some((f) => overlaps(f, b))) continue;
      boxes.push({ ...b, printed: true });
    }
  }
  const found = [];
  for (const box of boxes) {
    if (box.hidden) continue;
    const { x, y, w, h, index, kind } = box;
    const near = beside(box, labels, typical), visible = clean(near[0]?.text || '');
    if ((box.line || (box.printed && widgets.length)) && (!visible || near[0].score > typical * 5.6)) continue;
    const tooltip = clean(box.title || ''), key = keyOf(box.key || '');
    const label = [visible, tooltip, key].find(safe) || 'Unlabeled box';
    const guess = box.printed || [visible, tooltip, key].some((s) => s && s.toLowerCase() !== label.toLowerCase());
    let blocked = box.blocked || risk(visible) || risk(label) || risk(tooltip) || risk(key);
    if (!blocked && scanned && !visible) blocked = 'I couldn’t verify the printed label.';
    if (!blocked && (label === 'Unlabeled box' || exposed(visible) || exposed(tooltip) || exposed(key))) blocked = 'Check this box yourself.';
    if (!blocked && statements.some((l) => nearby(box, l, typical, boxes, label))) blocked = personal;
    if (!blocked && near.some((l) => l.score <= near[0].score + typical * 0.5 && risk(l.text))) blocked = 'Check this box yourself.';
    if (!blocked && kind === 'checkbox' && !checkboxAllowed(label)) blocked = 'Choose this yourself.';
    if (!blocked && (boxes.some((other) => other !== box && overlaps(box, other) > Math.min(w * h, other.w * other.h) * 0.3))) blocked = 'These boxes overlap.';
    if (!blocked && (occupied(box, pixels) || labels.some((l) => overlaps(box, l) > l.w * l.h * 0.5))) blocked = 'Already filled or marked.';
    if (box.line && blocked === 'Already filled or marked.') continue;
    found.push({ x, y, w, h, kind, label, index, ...(box.line && { line: true }), ...(blocked && { blocked }), ...(guess && { guess: true }) });
  }
  return found.sort((a, b) => a.y - b.y || a.x - b.x);
}

module.exports = { locate };
