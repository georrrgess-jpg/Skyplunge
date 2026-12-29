'use strict';
// All rectangles here are physical screen pixels, measured from the upper
// left. UI Automation reports centres, OCR reports pixels in a scaled frame.
const { isSecret } = require('../memory/secrets');
const { CREDENTIAL } = require('../translation/target');

const valid = (r) => !!r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w >= 2 && r.h >= 2;
const inside = (a, b) => valid(b) && b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h + 1;
const intersects = (a, b) => a.w > 0 && a.h > 0 && a.x < b.x + b.w && a.y < b.y + b.h && a.x + a.w > b.x && a.y + a.h > b.y;
const contains = (r, p) => !!p && p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
const corner = ({ x, y, w, h }) => ({ x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h });
const plain = (s) => typeof s === 'string' ? s.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const allowed = (name) => name && name.length <= 320 && !isSecret(name) && !CREDENTIAL.test(name);
const roles = { 50000: 'button', 50002: 'checkbox', 50003: 'combobox', 50004: 'textbox', 50005: 'link', 50006: 'picture', 50013: 'radio', 50015: 'slider', 50019: 'tab', 50020: 'text' };

// Decide uniqueness before clipping, sorting or imposing a prompt budget.
function unique(items) {
  const seen = new Map();
  for (const it of items) seen.set(it.key, seen.has(it.key) ? null : it);
  return new Map([...seen].filter(([, item]) => item));
}

function controls(raw, area, linked) {
  if (!Array.isArray(raw) || raw.length >= 2000) return [];
  const items = [];
  const edits = raw.filter((r) => r.password || r.type === 50004).map(corner);
  for (const r of raw) {
    if (r.password || r.type === 50030 || r.type === 50032 || r.away || r.hidden) continue;
    const box = corner(r), kind = roles[r.type] || 'control';
    const name = plain(r.name) || (r.type === 50006 ? 'Picture' : '');
    if (!allowed(name) || !inside(area, box) || edits.some((e) => intersects(e, box))) continue;
    const matches = linked?.elements.filter((e) => e.role === kind && plain(e.name) === name);
    if (matches?.length > 1) continue;
    const doc = matches?.length ? linked.doc : '';
    items.push({ name, kind, ...box, via: 'uia', key: JSON.stringify(['uia', doc, r.type, name, r.automationId || '', r.runtime || '']) });
  }
  return items;
}

function excel(cells, area) {
  return cells.flatMap(({ ref, sheet, x, y, w, h, formula, value }) => {
    const name = ref + (formula ? ' ' + formula : '') + ' shows ' + value;
    if (!inside(area, { x, y, w, h }) || !allowed(name)) return [];
    return [{ x, y, w, h, name, ref, kind: formula ? 'Excel formula' : 'Excel cell', via: 'excel', key: JSON.stringify(['excel', sheet, ref, formula, value]) }];
  });
}
function physical(box, frame, area) {
  const sx = area.w / frame.w, sy = area.h / frame.h;
  return { x: area.x + box.x * sx, y: area.y + box.y * sy, w: box.w * sx, h: box.h * sy };
}

function linesOf(lines, frame, area) {
  const items = [];
  for (const line of lines) {
    if (!line.length || line.some((r) => r.unsure || !inside({ ...frame, x: 0, y: 0 }, r))) continue;
    const name = plain(line.map((word) => word.text).join(' '));
    if (!allowed(name)) continue;
    const x = Math.max(0, Math.floor(Math.min(...line.map((r) => r.x)))), y = Math.max(0, Math.floor(Math.min(...line.map((r) => r.y))));
    const w = Math.min(frame.w, Math.ceil(Math.max(...line.map((r) => r.x + r.w)))) - x;
    const h = Math.min(frame.h, Math.ceil(Math.max(...line.map((r) => r.y + r.h)))) - y;
    const box = { x, y, w, h };
    items.push({ ...physical(box, frame, area), box, name, via: 'ocr', kind: 'line of text', key: JSON.stringify(['ocr', name]) });
  }
  return items;
}

// A scrolling page can move a line by hundreds of pixels between two reads.
// Re-find its exact glyphs anywhere, checking every row and rejecting twins.
// A DPI/font change invalidates the sample and requires a new OCR reading.
function sample(frame, { x, y, w, h }) {
  const src = Buffer.from(frame.bits.buffer, frame.bits.byteOffset, frame.bits.byteLength);
  const bytes = Buffer.alloc(w * h * 4);
  let best = 0, changes = 0;
  for (let j = 0; j < h; j++) {
    const start = ((y + j) * frame.w + x) * 4;
    src.copy(bytes, j * w * 4, start, start + w * 4);
    let n = 0;
    for (let i = start + 4; i < start + w * 4; i += 4) if (Math.abs(src[i] - src[i - 4]) > 24) n++;
    if (n > changes) best = j, changes = n;
  }
  if (changes < 3) return null;
  // A flat white prefix is a poor search key. Start at the first edge.
  const row = bytes.subarray(best * w * 4, (best + 1) * w * 4);
  let offset = 0;
  while (offset + 4 < row.length && Math.abs(row[offset] - row[offset + 4]) <= 24) offset += 4;
  return { bytes, needle: row.subarray(offset), offset, best, w, h };
}
function locate(frame, patch) {
  if (!patch) return null;
  const { bytes, needle, offset, best, w, h } = patch;
  const src = Buffer.from(frame.bits.buffer, frame.bits.byteOffset, frame.bits.byteLength);
  let at = -1, box = null, tried = 0;
  while ((at = src.indexOf(needle, at + 1)) >= 0) {
    if (++tried > 128) return null;
    if (at % 4 || at < offset) continue;
    const start = (at - offset) / 4, x = start % frame.w, y = Math.floor(start / frame.w) - best;
    if (x + w > frame.w || y < 0 || y + h > frame.h) continue;
    let row = 0;
    for (; row < h; row++) {
      const i = ((y + row) * frame.w + x) * 4;
      if (src.compare(bytes, row * w * 4, (row + 1) * w * 4, i, i + w * 4)) break;
    }
    if (row !== h) continue;
    if (box) return null;
    box = { x, y, w, h };
  }
  return box;
}

function choices(items, point) {
  const all = [...unique(items).values()].map((item) => ({ ...item, pointed: contains(item, point) }));
  // Different local IDs can have indistinguishable names in the prompt.
  // Only the pointer can disambiguate those without guessing.
  const names = unique(all.map((r) => ({ key: JSON.stringify([r.kind, r.name, r.pointed]) })));
  const out = all.filter((r) => names.has(JSON.stringify([r.kind, r.name, r.pointed])));
  return out.sort((a, b) => b.pointed - a.pointed || (b.via === 'excel') - (a.via === 'excel') ||
    (a.pointed ? a.w * a.h - b.w * b.h : 0) || a.y - b.y).slice(0, 160);
}

module.exports = { choices, controls, excel, linesOf, sample, locate, physical, unique, contains, inside, intersects, valid };
