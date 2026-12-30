'use strict';
// Cards that somebody has already: a list of "term - definition", a table, or what Quizlet and Anki give out. They are read
// here on this PC, word for word and without the model, and go out again as a table that Excel and the others can open.
const PAIR = [
  { by: 'bars', re: /^\|?\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|?$/, least: 2, fit: 0.9 },
  { by: 'dash', re: /^(.{1,160}?)\s+(?:-{1,2}|–|—|=|→|->|=>)\s+(.+)$/, least: 2, fit: 0.85 },
  { by: 'colon', re: /^([^:]{1,60}):\s+(.+)$/, least: 3, fit: 0.95 },
];
const HEAD = /^(?:question|front|term|word|card|q|begriff)$/i, MOST = 400;
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const number = (s) => s.replace(/^\s*(?:[-•*]\s+|\(?\d{1,3}[.)]\s+)/, '');

/** The cells of a table with commas, semicolons or tabs. A quote only holds a cell together where it is closed at the end of one: `"Hi" he said` keeps its own. */
function table(text, sep) {
  const rows = [[]], end = sep === '\t' ? '\\t' : sep === '|' ? '\\|' : sep, HELD = new RegExp(`[^\\S\\n${end}]*"((?:[^"]|"")*)"[^\\S\\n${end}]*(?=${end}|\\n|$)`, 'y'), OPEN = new RegExp(`[^${end}\\n]*`, 'y');
  for (let i = 0; i <= text.length; i++) {
    HELD.lastIndex = OPEN.lastIndex = i;
    const held = HELD.exec(text), cell = held ? held[1].replace(/""/g, '"') : OPEN.exec(text)[0];
    rows.at(-1).push(cell);
    i += held ? held[0].length : cell.length;
    if (text[i] === '\n') rows.push([]);
  }
  return rows.map((r) => r.map(unmarked)).filter((r) => r.some(Boolean));
}

const SIGNS = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const TAG = /<(?:br|hr|img)\b[^<>]*>|<(b|i|u|s|em|strong|div|span|p|font|sub|sup|ul|ol|li|a|h[1-6]|code|pre|small|big|center|table|tbody|tr|td|th)\b[^<>]*>(?=[\s\S]*<\/\1>)|<\/(?:b|i|u|s|em|strong|div|span|p|font|sub|sup|ul|ol|li|a|h[1-6]|code|pre|small|big|center|table|tbody|tr|td|th)>/gi;
/** The words of a cell without what only sets them: Anki keeps its cards as pieces of a web page. A card that is about "<b>" itself stays. */
function unmarked(s) {
  if (s.length > 5000 || !/<[a-z/]|&(?:#\d+|[a-z]+);|\[sound:/i.test(s)) return tidy(s);
  const up = (d) => [...d].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join(''), low = (d) => [...d].map((c) => '₀₁₂₃₄₅₆₇₈₉'[c]).join('');
  const words = s.replace(/<sup>(\d+)<\/sup>/gi, (_, d) => up(d)).replace(/<sub>(\d+)<\/sub>/gi, (_, d) => low(d)).replace(/\[sound:[^\]]*\]/gi, ' ').replace(TAG, (t) => (/^<\/?(?:b|i|u|s|em|strong|span|font|sub|sup|a|code|small|big)\b/i.test(t) ? '' : ' '))
    .replace(/&(?:#(\d+)|([a-z]+));/gi, (all, n, name) => (n ? (n < 0x110000 ? String.fromCodePoint(n) : all) : SIGNS[name.toLowerCase()] ?? all));
  return tidy(words) || tidy(s);
}

const SEPARATORS = { tab: '\t', comma: ',', semicolon: ';', pipe: '|', colon: ':', space: ' ' };
/** The lines that Anki puts above its cards, "#separator:tab" and the like. @returns { sep, drop: columns that are no side of a card, tags, body } or null */
function anki(text) {
  const m = /^(?:#[a-z ]+:[^\n]*\n)+/i.exec(text), of = (key) => new RegExp(`^#${key}:(.*)$`, 'im').exec(m[0])?.[1].trim();
  if (!m || !/^#(?:separator|html|(?:tags|deck|notetype|guid) column|columns|tags|deck|notetype):/im.test(m[0])) return null;
  const column = (key) => Number(of(`${key} column`)) - 1, name = of('separator') || '', body = text.slice(m[0].length);
  return { sep: SEPARATORS[name.toLowerCase()] || (name.length === 1 ? name : body.includes('\t') ? '\t' : ','), drop: ['guid', 'notetype', 'deck', 'tags'].map(column).filter((n) => n >= 0), tags: column('tags'), body };
}
/** Whether lines with commas and nothing else to go by are cards: always one of them, short on both sides, and more than numbers. */
function bareTable(rows, text, sep) {
  if (rows.some((r) => r.length !== 2 || !r[0] || !r[1] || r.some((c) => c.split(' ').length > 8 || /[.!:;]$/.test(c)))) return false;
  if (rows.filter((r) => r.some((c) => !/\p{L}/u.test(c)) && r.every((c) => /^[\d\s.,:/%$€£-]+$/.test(c))).length) return false;
  // Behind the comma of a sentence there is a space, and in a table none.
  return !new RegExp(`${sep}[^\\S\\n]`).test(text) || (sep === ';' && rows.length > 2 && rows.every((r) => r.every((c) => c.split(' ').length <= 4)));
}

/** A word and what it means: the long side is the question, so that the answer can be said. */
function carded(left, right, more = {}) {
  const l = tidy(left), r = tidy(right), long = (s) => s.split(' ').length;
  if (!l || !r) return null;
  const turned = !/\?$/.test(l) && long(r) > 8 && long(l) <= 6;
  return { q: turned ? r : l, a: turned ? l : r, topic: 'General', ...more };
}

/** The last part of the first tag: "biology::cell_division other" */
const topicOf = (tags) => { const name = tidy(String(tags || '').split(' ')[0].split('::').at(-1).replace(/_/g, ' ')); return name ? { topic: name.slice(0, 60) } : {}; };

/** @returns the cards that stand in a text ready made, or [] when it is something else, such as notes */
function parse(given) {
  const text = String(given || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!text || text.length > 400000) return [];
  // "Q: … A: …", one below the other
  const asked = [...text.matchAll(/^\s*(?:q|question|front)\s*[:.)]\s*(.+(?:\n(?!\s*(?:a|answer|back)\s*[:.)]).+)*)\n\s*(?:a|answer|back)\s*[:.)]\s*(.+(?:\n(?!\s*(?:q|question|front)\s*[:.)]|\s*\n).+)*)/gim)];
  if (asked.length >= 2) return asked.slice(0, MOST).map((m) => ({ q: tidy(m[1]), a: tidy(m[2]), topic: 'General' })).filter((c) => c.q && c.a);
  const out = anki(text);
  if (out) {
    const cards = table(out.body, out.sep).map((r) => { const [q, a] = r.filter((_, i) => !out.drop.includes(i)); return carded(q, a, topicOf(r[out.tags])); }).filter(Boolean);
    return cards.slice(0, MOST);
  }
  // A tab is never part of a word, a comma often is: what Quizlet gives out has both.
  for (const sep of ['\t', ',', ';']) {
    if (!text.includes(sep)) continue;
    let rows = table(text, sep);
    const headed = HEAD.test(rows[0]?.[0]) && rows[0].length > 1, wide = rows.filter((r) => r.length >= 2 && r[0] && r[1]);
    if (sep === '\t') {
      if (wide.length < 2 || !rows[0][1] || wide.length < rows.length * 0.5) continue;
      // A meaning of several lines goes on without a tab.
      rows = rows.reduce((all, r) => (r.length === 1 && all.length && !headed ? all.at(-1).splice(1, 1, `${all.at(-1)[1]} ${r[0]}`) : all.push(r), all), []);
      // The numbers of a list are no side of a card.
      if (!headed && rows.every((r) => r.length > 2 && r[2] && /^(?:\(?\d{1,3}[.)]|[-•*])$/.test(r[0]))) rows = rows.map((r) => r.slice(1));
    } else if (wide.length < (headed ? 1 : 2) + headed || wide.length < rows.length * 0.9 || (!headed && !/^"|"\s*[,;]/m.test(text) && !bareTable(rows, text, sep))) continue;
    const head = headed ? rows.shift().map((x) => x.toLowerCase()) : null, at = (re) => (head ? head.findIndex((x) => re.test(x)) : -1), cell = (r, re) => r[at(re)] || '';
    return rows.map((r) => (head ? { q: r[0], a: r[1], topic: cell(r, /topic|tag|chapter/) || 'General', hint: cell(r, /hint/), also: cell(r, /also/).split(';').map(tidy).filter(Boolean), from: cell(r, /passage|note|source/) } : carded(r[0], r[1]))).filter((c) => c?.q && c?.a).slice(0, MOST);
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
