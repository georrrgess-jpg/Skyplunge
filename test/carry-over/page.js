'use strict';
// A page with boxes for the tests of "Carry over": the real outline over pretend elements, and boxes that take a text from
// the inside or not. `page.pressed` stays empty for ever, as nothing may be pressed.
const { Outline } = require('../../src/main/outline');
const EDIT = 50004, COMBO = 50003, WORDS = 50020, BUTTON = 50000, PAGE = 50030, CHECK = 50002;

/** @param boxes [{ name, value, words: what stands beside it, type, password, mouse, shows: (text) => what the page makes of it, eats }] in rows of 40 dots; { heading } and { button } as well */
function page(d, boxes, { id = 21, title = 'Expense report - Google Chrome', exe = 'chrome', front = true } = {}) {
  const list = [], p = { id, boxes, pressed: [], puts: [] };
  boxes.forEach((b, i) => {
    const y = 120 + i * 40;
    if (b.heading) list.push({ type: WORDS, name: b.heading, heading: 2, x: 200, y, w: 200, h: 24 });
    else if (b.button) list.push({ type: BUTTON, name: b.button, x: 200, y, w: 80, h: 24 });
    else {
      if (b.words) list.push({ type: WORDS, name: b.words, x: 100, y, w: 120, h: 18 });
      list.push(Object.assign(b, { type: b.type || EDIT, name: b.name || '', value: b.value || '', x: 300, y, w: 200, h: 24 }));
    }
  });
  const win = { id, exe, title, front, x: 0, y: 0, w: 1000, h: 900 };
  const mine = (hwnd) => String(hwnd) === String(id), at = (t) => list.find((b) => b.type === t.type && b.x === t.x && Math.abs(b.y - t.y) < 8), was = { ...d.uia };
  Object.assign(d.uia, {
    outline: async (hwnd, o) => (mine(hwnd) ? new Outline([{ type: PAGE, name: title, x: 500, y: 450, w: 1000, h: 860 }, ...list].map((r) => ({ ...r, value: r.password ? undefined : r.value })), { hwnd, box: { x: 0, y: 0, width: 1000, height: 900, scale: 1 }, browser: exe === 'chrome', max: o?.max || 120, docs: true }) : was.outline?.(hwnd, o) || null),
    find: async (hwnd, names, { types } = {}) => { if (!mine(hwnd)) return was.find?.(hwnd, names, { types }) || null; const all = list.filter((b) => names.includes(b.name) && (!types || types.has(b.type))); return all.length > 1 ? { many: all.length } : all[0] ? { ...all[0] } : null; },
    called: async (hwnd, names) => (mine(hwnd) ? list.filter((b) => names.includes(b.name)).map((b) => ({ ...b })) : []),
    setIn: async (hwnd, target, text) => {
      if (!mine(hwnd)) return was.setIn(hwnd, target, text);
      const b = at(target);
      if (!b || b.mouse) return { needsMouse: true, x: 1, y: 1, why: 'it does not take text that way' };
      if (b.password) return { password: true };
      const before = b.value;
      p.puts.push([b.name || b.words, text]);
      b.value = b.eats && text ? '' : b.shows && text ? b.shows(text) : text;
      return { quiet: true, was: before };
    },
    pressIn: async (...a) => { p.pressed.push(a); return { quiet: true }; }, act: async (...a) => { p.pressed.push(a); return 'press'; },
    text: async (hwnd) => (mine(hwnd) ? p.text || '' : was.text?.(hwnd) || ''),
  });
  p.win = win;
  p.list = list;
  return p;
}
module.exports = { page, EDIT, COMBO, CHECK };
