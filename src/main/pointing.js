'use strict';
// Reads where the pointer has to go, as the model writes it: at a position, at a number of the last list or at a name,
// for one end or for two, and which keys are held meanwhile. A key that is held changes what a click does, so one that
// is written anywhere on the line counts, and what cannot be read is turned down instead of being left out.

const KEYS = { ctrl: 'ctrl', control: 'ctrl', strg: 'ctrl', cmd: 'ctrl', command: 'ctrl', shift: 'shift', umschalt: 'shift', alt: 'alt', option: 'alt', win: 'win' };
const KEY = Object.keys(KEYS).join('|');
const FRONT = new RegExp(`^\\s*\\+\\s?(${KEY})\\b[\\s,]*`, 'i'), BACK = new RegExp(`(?:^|\\s)\\+\\s?(${KEY})((?:\\+(?:${KEY}))*)\\s*$`, 'i');
const HELD = new RegExp(`(?:^|\\s+)(?:with|while holding|holding)\\s+(${KEY})((?:\\s*(?:\\+|and)\\s*(?:${KEY}))*)(?:\\s+key)?\\s+(?:held|pressed|down)(?:\\s+down)?\\s*$`, 'i');
const PLACE = '-?\\d+(?:\\.\\d+)?\\s*(?:[,;]\\s*|\\s+)-?\\d+(?:\\.\\d+)?';

/** "+ctrl" in front of a name or behind it. @returns { mods, text } */
function pullKeys(line) {
  const front = [], behind = [];
  let text = String(line);
  for (let m; (m = FRONT.exec(text)); ) front.push(m[1]), (text = text.slice(m[0].length));
  for (let m; (m = BACK.exec(text) || HELD.exec(text)); ) {
    behind.unshift(m[1], ...m[2].split(/\s*(?:\+|\band\b)\s*/i).filter(Boolean));
    text = text.slice(0, m.index);
  }
  return { mods: [...new Set([...front, ...behind].map((k) => KEYS[k.toLowerCase()]))], text: text.trim() };
}

const unquoted = (s) => s.trim().replace(/^["'“]|["'”]$/g, '').trim();

/** One end of a drag: { x, y }, { id } or { name }. Null when there is nothing. */
function endOf(text) {
  const s = unquoted(text.replace(/^\s*(?:from|at)\s+(?=[#\d(-])/i, ''));
  if (!s) return null;
  const at = new RegExp(`^[([]?\\s*(${PLACE})\\s*[)\\]]?$`).exec(s);
  if (at) {
    const [x, y] = at[1].split(/[\s,;]+/).map(Number);
    return { x, y };
  }
  const n = /^#(\d{1,3})(?:\s+\S.*)?$/.exec(s);
  return n ? { id: Number(n[1]), name: s } : /[\p{L}\p{N}]/u.test(s) ? { name: s } : null;
}

const JOINTS = /\s+(?:on ?to|to|into|->|→|=>|above|before|below|after|under)\s+|\s*(?:->|→|=>)\s*/gi;
const edge = (joint) => (/above|before/i.test(joint) ? 'above' : /below|after|under/i.test(joint) ? 'below' : '');

/** Every way to cut "Letter to landlord.docx to Archive" in two, the likeliest first: names seldom hold the word near their end. */
function cuts(text) {
  const ways = [];
  for (const m of text.matchAll(JOINTS)) {
    const from = endOf(text.slice(0, m.index)), to = endOf(text.slice(m.index + m[0].length).replace(/^(?:the\s+)(?=\S)/i, ''));
    if (from && to) ways.push({ from, to, ...(edge(m[0]) ? { edge: edge(m[0]) } : {}) });
  }
  return ways.reverse().sort((a, b) => !!a.edge - !!b.edge);
}

/**
 * "drag 10 20 300 40 Offer to Archive", "drag Offer.pdf to Archive", "drag #3 to #5 +ctrl", "drag 10 20 to Archive".
 * @returns { x, y, x2, y2, label, mods } by position, or { ways, label, mods } where a name or a number has to be found first
 */
function drag(rest) {
  const { mods, text } = pullKeys(rest), line = text.replace(/^\s*from\s+(?=\S)/i, '');
  const four = new RegExp(`^\\s*[([]?\\s*(${PLACE})\\s*[)\\]]?\\s*(?:to|->|→|,|;)?\\s*[([]?\\s*(${PLACE})\\s*[)\\]]?(?=\\s|$)[:,]?\\s*(.*)$`, 'is').exec(line);
  if (four) {
    const [x, y] = four[1].split(/[\s,;]+/).map(Number), [x2, y2] = four[2].split(/[\s,;]+/).map(Number);
    const more = pullKeys(four[3]);
    return { x, y, x2, y2, label: unquoted(more.text), mods: [...new Set([...mods, ...more.mods])] };
  }
  const two = /^\s*(#\d{1,3})\s+(#\d{1,3})\s*$/.exec(line), ways = two ? [{ from: endOf(two[1]), to: endOf(two[2]) }] : cuts(line);
  if (!ways.length) throw new Error('drag needs two ends, each a position, a number or a name: drag X Y X2 Y2, drag NAME to NAME');
  return { ways, label: line.trim(), mods };
}

const WHOLE = /^(?:the |this )?(?:page|window|list|document|site|screen|text|view|here)$/i; // no name: the middle of the window
/** "scroll in Messages 5", "scroll #4 down 5", "scroll down 5 in Messages" as { names or id, way, n }, or null when it says no thing. */
function scrolled(rest) {
  const m = /^\s*(?:(up|down|left|right)\s+)?(?:(\d{1,2})\s+(?:notches\s+)?)?(?:(?:in|inside|within|over)\s+(?:the\s+)?(?=\S)|(?=#\d))(.+?)\s*$/i.exec(rest);
  if (!m) return null;
  let name = m[3], way = m[1], n = m[2];
  const tail = /^(.*?)(?:\s+(up|down|left|right))?(?:\s+(-?\d{1,2}))?(?:\s+(?:notches|times))?$/i.exec(name);
  if (tail?.[1] && (tail[2] || tail[3])) (name = tail[1]), (way ||= tail[2]), (n ||= tail[3]);
  name = unquoted(name);
  const id = /^#(\d{1,3})\b/.exec(name)?.[1], back = /^(?:up|left)$/i.test(way || '');
  const amount = (back ? -1 : 1) * (way ? Math.abs(Number(n || 5)) : Number(n || 5));
  return { ...(id ? { id: Number(id), names: [name] } : WHOLE.test(name) ? {} : { names: [name] }), amount, horizontal: /^(?:left|right)$/i.test(way || '') };
}

module.exports = { pullKeys, endOf, cuts, drag, scrolled };
