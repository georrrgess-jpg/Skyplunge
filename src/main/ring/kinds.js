'use strict';
// What is under the pointer: one of twelve kinds. First from what Windows says about the thing (../uia-worker.js, `under`),
// and only when that says nothing from the letters that stand there (../ocr). Everything here is worked out from what those
// two bring; nothing is asked and nothing leaves the PC.
const { valueAt, colourOf } = require('./values');
const { kindOfFile } = require('../toolkit/kinds');

const KINDS = ['text', 'picture', 'file', 'link', 'date', 'address', 'phone', 'amount', 'table', 'colour', 'window', 'empty'];
/** What each is called: in the middle of the ring, and in Settings. */
const NAMES = {
  text: ['Text', 'Words you point at or have selected'], picture: ['Picture', 'On a page, or a picture file'], file: ['File', 'In File Explorer or on the desktop'], link: ['Link', 'A web or mail address'], date: ['Date', 'With or without a time'],
  address: ['Address', 'A street, with or without a town'], phone: ['Phone number', 'To call or keep'], amount: ['Amount', 'A price or a sum of money'], table: ['Table', 'On a page, in a mail or in Excel'], colour: ['Color', 'A code or a field in a palette'],
  window: ['Window', 'Its title bar, or a control in it'], empty: ['Empty space', 'The desktop, or where nothing is'],
};

// The control types of Windows.
const T = { button: 50000, check: 50002, combo: 50003, edit: 50004, link: 50005, picture: 50006, item: 50007, list: 50008, menu: 50009, menubar: 50010, menuitem: 50011, progress: 50012, radio: 50013, scrollbar: 50014, slider: 50015, spinner: 50016, status: 50017, tabs: 50018, tab: 50019, text: 50020, toolbar: 50021, tip: 50022, tree: 50023, leaf: 50024, custom: 50025, group: 50026, thumb: 50027, grid: 50028, row: 50029, document: 50030, split: 50031, window: 50032, pane: 50033, header: 50034, headed: 50035, table: 50036, title: 50037, line: 50038 };
const CONTROLS = new Set([T.button, T.check, T.combo, T.menu, T.menubar, T.menuitem, T.progress, T.radio, T.scrollbar, T.slider, T.spinner, T.status, T.tabs, T.tab, T.toolbar, T.tip, T.thumb, T.split, T.title]);
const TABLES = new Set([T.grid, T.table]);
const SPREAD = /^(?:excel|soffice(?:\.bin)?|scalc|et)$/i;
const DESKTOP = /^(?:Progman|WorkerW)$/;
const SMALL = 40; // a picture smaller than that is a sign on a button
const BAR = 34; // the title bar where a program draws its own, in pixels at 100 percent

const words = (s) => (String(s || '').match(/[\p{L}\p{N}]+/gu) || []).length;
const clean = (s) => String(s || '').replace(/[​‎‏­]/g, '').replace(/\s+/g, ' ').trim();

/** Whether a folder or file of the Explorer is meant, and its name there. */
function itemOf(chain, win) {
  if (!/^explorer$/i.test(win?.exe || '')) return '';
  const item = chain.find((e) => (e.type === T.item || e.type === T.row) && e.name);
  return item ? item.name : '';
}

/**
 * @param seen { el: { type, name, x, y, w, h, href, cls }, chain: what it is in, nearest first, line: { text, at }, para, selected, password,
 *   win: { exe, title, cls, x, y, w, h, scale }, at: { x, y } }
 * @returns { kind, value, text, name, box, sure }, or null when that tells nothing and somebody has to look
 */
function kindOf(seen) {
  const { el, chain = [], win = null, at = null } = seen || {};
  if (!seen) return null;
  if (seen.password) return { kind: 'window', closed: 'password' }; // nothing of it is read
  const all = el ? [el, ...chain] : chain, has = (...types) => all.some((e) => types.includes(e.type)), box = el && el.w > 0 ? { x: el.x, y: el.y, w: el.w, h: el.h } : null;

  const item = itemOf(all, win);
  if (item) return { kind: kindOfFile(item) === 'picture' ? 'picture' : 'file', name: item, value: '', box };
  if (DESKTOP.test(win?.cls || '')) return { kind: 'empty', desktop: true };
  if (has(T.title)) return { kind: 'window' };

  // Words that are selected are what is meant, when the pointer is on them.
  const chosen = clean(seen.selected), line = seen.line?.text ? seen.line : null;
  if (chosen && (seen.onSelection ?? inPart(line, seen.selected))) {
    const v = valueAt(chosen);
    return v ? { ...v, text: chosen, box } : { kind: 'text', text: String(seen.selected).trim(), value: '', selected: true, box };
  }

  const href = all.slice(0, 4).find((e) => e.type === T.link)?.href || el?.href || '', table = has(...[...TABLES]) || SPREAD.test(win?.exe || '');
  const hit = line ? valueAt(line.text, line.at ?? null) : null;
  // A number in a table is about the table; a link or a date in it is about itself.
  if (hit && !(table && hit.kind === 'amount')) return { ...hit, text: clean(seen.para || line.text), box, ...(hit.kind === 'link' && href && { value: href, text: hit.value }) };
  if (el && el.type === T.picture && Math.min(el.w, el.h) >= SMALL) return { kind: 'picture', name: el.name, value: '', box, href };
  if (href || has(T.link)) {
    const name = clean(all.find((e) => e.type === T.link)?.name || el?.name);
    return { kind: 'link', value: href, text: name, box };
  }
  // The name of a text box is what stands beside it, such as “Address”, and not what is written in it.
  const label = el?.type === T.edit ? '' : clean(el?.name), alone = label && !line ? valueAt(label) : null;
  if (alone && !(table && alone.kind === 'amount')) return { ...alone, text: label, box };
  // The field of a palette is a button or an item with the name of its colour.
  const swatch = el && [T.button, T.item, T.radio, T.custom, T.row, T.menuitem].includes(el.type) && Math.max(el.w, el.h) <= 72 * (win?.scale || 1) ? colourOf(label) : '';
  if (swatch) return { kind: 'colour', value: swatch, text: label, box };
  if (table) return { kind: 'table', text: clean(line?.text || label), box: tableBox(all) || box };
  if (el && CONTROLS.has(el.type)) return { kind: 'window', name: label, box };
  if (line && words(line.text)) return { kind: 'text', text: clean(seen.para || line.text), value: '', box };
  if (el && [T.text, T.header, T.headed].includes(el.type) && words(label)) return { kind: 'text', text: label, value: '', box };
  // A list item or a group with words of its own, such as a mail in a list or a card on a page
  if (el && [T.item, T.leaf, T.group, T.custom, T.row].includes(el.type) && words(label) >= 3) return { kind: 'text', text: label, value: '', box };
  if (at && win && !el?.name && at.y - win.y < BAR * (win.scale || 1) && at.y >= win.y) return { kind: 'window' };
  if (/^explorer$/i.test(win?.exe || '') && (has(T.list) || el?.type === T.pane)) return { kind: 'empty', folder: true };
  // An empty page of a text program says nothing, and neither does one that draws itself: that has to be looked at.
  return line && !line.text.trim() && seen.blank ? { kind: 'empty' } : null;
}
/** Whether the pointer lies in that part of the line which is selected, by one of the lines of the selection. */
function inPart(line, chosen) {
  if (!line) return false;
  const text = clean(line.text);
  return chosen.split('\n').map(clean).some((part) => {
    if (!part) return false;
    if (part.includes(text)) return true;
    const from = line.text.indexOf(part);
    return from >= 0 && line.at != null && line.at >= from - 1 && line.at <= from + part.length + 1;
  });
}
const tableBox = (all) => { const t = all.find((e) => TABLES.has(e.type) && e.w > 0); return t ? { x: t.x, y: t.y, w: t.w, h: t.h } : null; };

/**
 * The same from letters that were read out of the picture around the pointer.
 * @param read { lines: [{ text, x, y, w, h, words: [{ text, x, y, w, h }] }] }  @param p the pointer in that picture
 * @param look { flat, coloured } of the picture there: whether it is one plain colour, or has the many of a photograph
 */
function kindFromLetters(read, p, look = {}, about = {}) {
  const near = (read?.lines || []).filter((l) => p.x >= l.x - l.h && p.x <= l.x + l.w + l.h && p.y >= l.y - l.h * 0.4 && p.y <= l.y + l.h * 1.4).sort((a, b) => Math.abs(a.y + a.h / 2 - p.y) - Math.abs(b.y + b.h / 2 - p.y));
  const line = near[0];
  if (line && words(line.text)) {
    let at = null, text = line.text;
    if (line.words?.length) {
      text = line.words.map((w) => w.text).join(' ');
      let n = 0;
      for (const w of line.words) {
        if (p.x <= w.x + w.w + line.h * 0.3) { at = n + (p.x < w.x ? 0 : Math.round(((p.x - w.x) / Math.max(1, w.w)) * w.text.length)); break; }
        n += w.text.length + 1;
      }
      at ??= text.length;
    }
    const hit = valueAt(text, at);
    if (hit) return { ...hit, text, read: true };
    // The lines of the same paragraph: close above and below, and beginning at the same place
    const para = [line];
    const rest = read.lines.filter((l) => l !== line && Math.abs(l.h - line.h) < line.h * 0.45 && Math.abs(l.x - line.x) < line.h * 2.5).sort((a, b) => a.y - b.y);
    for (const l of rest.filter((r) => r.y > line.y)) if (l.y - (para.at(-1).y + para.at(-1).h) < line.h * 0.9) para.push(l);
    for (const l of rest.filter((r) => r.y < line.y).reverse()) if (para[0].y - (l.y + l.h) < line.h * 0.9) para.unshift(l);
    return { kind: 'text', text: clean(para.map((l) => l.text).join(' ')), value: '', read: true };
  }
  if (look.coloured) return { kind: 'picture', value: '', read: true, box: about.box || null };
  return { kind: 'empty', read: true };
}

module.exports = { KINDS, NAMES, T, kindOf, kindFromLetters, clean };
