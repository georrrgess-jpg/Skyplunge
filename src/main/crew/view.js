'use strict';
// How the hand sees a window: as short lines in which everything that can be used has a number, the way the background
// browser sees a page (../web/view.js, which also tells what is new). The things and their names come from ../outline.js.
const { View, tame, cut } = require('../web/view');
const { kindOf } = require('../outline');

const BUTTON = 50000, WORDS = 50020;
const ROW = 150; // letters of small things that share a line

function show(it, n, near) {
  const kind = kindOf(it.type), name = cut(tame(it.name || near || ''), 90);
  if (it.password) return `[${n} password field] ${name}`;
  if (kind === 'checkbox' || kind === 'radio') return `[${n} ${kind === 'radio' ? 'choice' : 'box'} ${it.on ? 'on' : 'off'}] ${name}`;
  if (kind === 'dropdown') return `[${n} list${it.open ? ', open' : ''}] ${name}: ${tame(it.value || '') || 'nothing'}`;
  if (kind === 'field' || kind === 'number' || kind === 'text area') return `[${n} field] ${name || 'no name'}:${it.value ? ` “${cut(tame(it.value), 100)}”` : ''}`;
  if (kind === 'button') return `[${n} button${it.on === undefined ? '' : it.on ? ' on' : ' off'}${it.open ? ', open' : ''}] ${name || 'no name'}`;
  return `[${n}${kind === 'link' ? '' : ` ${kind}`}${it.on ? ' chosen' : ''}${it.open ? ', open' : ''}] ${name}`;
}

/** What stands to the left of a field or above it, for one that does not tell its name. */
function labelOf(it, notes) {
  const left = notes.filter((n) => Math.abs(n.y - it.y) <= Math.max(8, it.h / 2) && n.x < it.x - it.w / 2 + 4).sort((a, b) => b.x - a.x)[0];
  const above = notes.filter((n) => n.y < it.y && it.y - n.y < it.h / 2 + 34 && Math.abs(n.x - it.x) < it.w / 2 + 20).sort((a, b) => b.y - a.y)[0];
  return (left || above)?.name || '';
}

/**
 * The lines of a window, with numbers. @param numbers see ../web/view.js; there `tab` is the window
 * @returns [{ text, zone, numbers }]
 */
function write({ items, headings = [], notes = [] }, numbers, tab) {
  const seen = new Map(), all = [];
  for (const it of items) {
    if (it.frame && it.type !== 50004) continue; // the browser's own buttons
    const base = `${it.type}|${it.name || labelOf(it, notes)}`, times = (seen.get(base) || 0) + 1;
    seen.set(base, times);
    const n = numbers.of(tab, `${base}|${times}`), label = it.name || labelOf(it, notes);
    numbers.things.set(n, { tab, label, kind: kindOf(it.type), item: it });
    all.push({ x: it.x, y: it.y, h: it.h, front: !!it.front, n, small: [BUTTON, 50031, 50011, 50019].includes(it.type) && label.length < 24, text: show(it, n, label) });
  }
  const names = new Set(items.map((it) => it.name));
  for (const [list, mark] of [[headings, '# '], [notes, '']]) for (const w of list) if (!names.has(w.name)) all.push({ x: w.x, y: w.y, h: w.h || 16, front: !!w.front, text: mark + tame(w.name), type: WORDS });
  // From the top down, and what lies on top first.
  all.sort((a, b) => b.front - a.front || a.y - b.y || a.x - b.x);
  const out = [];
  let row = null;
  for (const e of all) {
    const zone = e.front ? 'dialog' : '';
    if (row && e.small && row.small && row.zone === zone && Math.abs(row.y - e.y) <= Math.max(6, Math.min(row.h, e.h) / 2) && row.text.length < ROW) {
      row.text += ` · ${e.text}`;
      row.numbers.push(e.n);
    } else out.push((row = { text: e.text, zone, numbers: e.n ? [e.n] : [], small: e.small, y: e.y, h: e.h }));
  }
  return out.map(({ text, zone, numbers: ns }) => ({ text, zone, numbers: ns }));
}

class WindowView extends View {
  /** @param outline what is in the window now  @param title of it, as it may have changed */
  see(outline, title, numbers, tab) {
    this.head = { title, url: String(tab), high: 1, room: 1 };
    this.all = this.now = write(outline, numbers, tab);
  }
}

module.exports = { WindowView, write };
