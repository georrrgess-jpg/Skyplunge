'use strict';
// Cards that somebody has already: a list of "term - definition", a table, or what Quizlet and Anki give out. They are read
// here on this PC, word for word and without the model, and go out again as a table that Excel and the others can open.
const PAIR = [
  { by: 'tab', re: /^([^\t]+)\t+([^\t]+?)(?:\t.*)?$/, least: 2, fit: 0.9 },
  { by: 'bars', re: /^\|?\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|?$/, least: 2, fit: 0.9 },
  { by: 'dash', re: /^(.{1,160}?)\s+(?:-{1,2}|–|—|=|→|->|=>)\s+(.+)$/, least: 2, fit: 0.85 },
  { by: 'colon', re: /^([^:]{1,60}):\s+(.+)$/, least: 3, fit: 0.95 },
];
const HEAD = /^(?:question|front|term|word|card|q|begriff)$/i, MOST = 400;
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const number = (s) => s.replace(/^\s*(?:[-•*]\s+|\(?\d{1,3}[.)]\s+)/, '');

/** The cells of a table with commas, semicolons or tabs, quotes included. */
function table(text, sep) {
  const rows = [[]];
  let cell = '', held = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (held) c !== '"' ? (cell += c) : text[i + 1] === '"' ? ((cell += '"'), i++) : (held = false);
    else if (c === '"' && !cell.trim()) (held = true), (cell = '');
    else if (c === sep) rows.at(-1).push(cell), (cell = '');
    else if (c === '\n') rows.at(-1).push(cell), (cell = ''), rows.push([]);
    else cell += c;
  }
  rows.at(-1).push(cell);
  return held ? [] : rows.map((r) => r.map(tidy)).filter((r) => r.some(Boolean));
}

/** A word and what it means: the long side is the question, so that the answer can be said. */
function carded(left, right, more = {}) {
  const l = tidy(left), r = tidy(right), long = (s) => s.split(' ').length;
  if (!l || !r) return null;
  const turned = !/\?$/.test(l) && long(r) > 8 && long(l) <= 6;
  return { q: turned ? r : l, a: turned ? l : r, topic: 'General', ...more };
}

/** @returns the cards that stand in a text ready made, or [] when it is something else, such as notes */
function parse(given) {
  const text = String(given || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!text || text.length > 400000) return [];
  // "Q: … A: …", one below the other
  const asked = [...text.matchAll(/^\s*(?:q|question|front)\s*[:.)]\s*(.+(?:\n(?!\s*(?:a|answer|back)\s*[:.)]).+)*)\n\s*(?:a|answer|back)\s*[:.)]\s*(.+(?:\n(?!\s*(?:q|question|front)\s*[:.)]|\s*\n).+)*)/gim)];
  if (asked.length >= 2) return asked.slice(0, MOST).map((m) => ({ q: tidy(m[1]), a: tidy(m[2]), topic: 'General' })).filter((c) => c.q && c.a);
  for (const sep of [',', ';', '\t']) {
    if (!text.includes(sep) || (sep !== '\t' && !/^"|"\s*[,;]/m.test(text) && !HEAD.test(tidy(text.split(sep)[0])))) continue;
    const rows = table(text, sep), wide = rows.filter((r) => r.length >= 2 && r[0] && r[1]);
    if (wide.length < 2 || wide.length < rows.length * 0.9) continue;
    const head = HEAD.test(rows[0][0]) ? rows.shift().map((x) => x.toLowerCase()) : null, at = (re) => (head ? head.findIndex((x) => re.test(x)) : -1), cell = (r, re) => r[at(re)] || '';
    return rows.slice(0, MOST).map((r) => (head ? { q: r[0], a: r[1], topic: cell(r, /topic|tag|chapter/) || 'General', hint: cell(r, /hint/), also: cell(r, /also/).split(';').map(tidy).filter(Boolean), from: cell(r, /passage|note|source/) } : carded(r[0], r[1]))).filter((c) => c?.q && c?.a);
  }
  const lines = text.split('\n').map((l) => number(l).trim()).filter(Boolean);
  for (const { re, least, fit } of PAIR) {
    const got = lines.map((l) => re.exec(l)).filter(Boolean);
    if (got.length < least || got.length < lines.length * fit) continue;
    const cards = got.filter((m) => !/^[-:\s]+$/.test(m[1]) && !HEAD.test(m[1])).slice(0, MOST).map((m) => carded(m[1], m[2])).filter(Boolean);
    // Sentences with a dash in them are notes, not a list of words.
    if (cards.length >= least && cards.filter((c) => c.a.split(' ').length <= 8).length >= cards.length * 0.6) return cards;
  }
  return [];
}

const quoted = (s) => (/[",\n;]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** What a table program would take for a formula stays words. A number with a minus is none. */
const safe = (s) => (/^[=+@\t]|^-(?!\d+(?:[.,]\d+)?$)/.test(s) ? `'${s}` : s);
const asTable = (rows) => `\uFEFF${rows.map((r) => r.map((c) => quoted(safe(String(c ?? '')))).join(',')).join('\r\n')}\r\n`;
const csv = (deck) => asTable([['Question', 'Answer', 'Also right', 'Hint', 'Topic', 'Passage'], ...deck.cards.map((c) => [c.q, c.a, c.also.join('; '), c.hint, c.topic, c.from])]);

module.exports = { parse, csv };
