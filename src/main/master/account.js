'use strict';
// Two questions about a taught job that is done with other values, so that nothing of a wish falls under the table.
// Before he begins: has every name, number, date, file and quoted word of it its place in the job? And before he says that
// it is done: does what was to go in stand where it was put? All of it is worked out on this PC.
const fs = require('fs');
const path = require('path');
const { dates } = require('../teach/dates');
const { gaps: gapsOf } = require('../teach/lines');
const rows = require('./rows');

const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const digits = (s) => String(s).replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1').replace(/^0+(?=\d)/, '').replace(/[.,:]0+$/, '');
const numbers = (s) => String(s ?? '').match(/\d+(?:[.,:]\d+)*/g) || [];
const MONTH = /^(?:january|february|march|april|may|june|july|august|september|october|november|december)$/i;
const DAY = /^(?:mon|tues|wednes|thurs|fri|satur|sun)days?$/i;
/** “Miller fence is starting on Monday” tells about it. “Do it on Monday” does not, and stays a question. */
const ABOUT = /\b(?:is|are|was|were|starts?|starting|begins?|beginning|opens?|opening|due|coming)\s+(?:\w+\s+){0,2}?(?:on\s+|next\s+|this\s+|in\s+)*$/i;
const EDIT = 50004; // a box that takes text; an empty one comes without a value
/** Words that are written large and name nothing that could go into a job. */
const EMPTY = /^(?:i|i['’]\w+|bob|ok|okay|hey|hi|hello|please|thanks|mr|mrs|ms|dr|the|a|an|and|or|pc|windows|english|german|french|spanish)$/i;

/** The things of a wish that have to land somewhere. @returns [{ text, kind }] */
function pieces(wish) {
  let s = String(wish).replace(/(\d)(?:st|nd|rd|th)\b/gi, '$1').replace(/\s+/g, ' ');
  const out = [], take = (re, kind, pick = (m) => m[0]) => { s = s.replace(re, (...m) => { const text = pick(m); if (text) out.push({ text, kind }); return ' · '; }); };
  take(/["“”]([^"“”]{2,200})["“”]/g, 'words', (m) => m[1].trim());
  take(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, 'mail');
  for (const d of dates(s)) { out.push({ text: d.text, kind: 'date', date: d.date, month: d.month }); s = s.replace(d.text, ' · '); }
  take(/\b[\w-]+\.(?:pdf|docx?|xlsx?|csv|txt|jpe?g|png|zip|pptx?|odt|ods)\b/gi, 'file');
  // "B12", "12-B" and "No. 1042"
  take(/(?<![\p{L}\p{N}])(?=[\p{L}\p{N}-]*\d)(?=[\p{L}\p{N}-]*\p{L})[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*(?![\p{L}\p{N}])/gu, 'code');
  take(/\d+(?:[.,:]\d+)*/g, 'number');
  for (const part of s.split(/[·,;:.!?]+/)) for (const m of part.matchAll(/\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*)*/gu)) {
    const words = m[0].split(/\s+/).filter((w) => !EMPTY.test(w) && w.length > 1);
    // The first word of a sentence is written large whatever it is.
    if (!part.slice(0, m.index).trim() && words.length === 1 && m[0].split(/\s+/).length === 1 && s.trimStart().startsWith(m[0])) continue;
    if (words.length) out.push({ text: words.join(' '), kind: words.every((w) => MONTH.test(w) || DAY.test(w)) ? 'day' : 'name' });
  }
  return out;
}

/**
 * @param values what goes into the job  @param more what else was understood of the wish, such as "all files in Downloads"
 * @returns the pieces of the wish that have no place in it
 */
function loose(wish, skill, values, more = null) {
  const put = Object.entries(values).filter(([, v]) => v !== undefined && v !== '').map(([, v]) => String(v)), all = put.join(' · '), said = JSON.stringify(more || {});
  const words = ` ${plain([all, skill.name, skill.about, ...(skill.wordings || []), ...skill.params.map((p) => p.label), ...skill.lines, said].join(' '))} `;
  const whole = plain(all), nums = [...numbers(all), ...numbers(said), ...numbers(skill.name), ...skill.lines.flatMap(numbers)].map(digits), days = put.flatMap((v) => dates(v)).map((d) => d.date.getTime());
  return pieces(wish).filter(({ text, kind, date, month }) => {
    const p = plain(text);
    if (!p || words.includes(` ${p} `) || whole.includes(p)) return false;
    // Of “the fifth of March 2027” only the month is written so that it can be read here.
    if (kind === 'date') return !days.some((d) => d === date.getTime() || (month && new Date(d).getMonth() === date.getMonth() && new Date(d).getFullYear() === date.getFullYear()));
    // Which day "March 5" is was worked out when the value was taken; here it is enough that there is a date at all.
    if (kind === 'day') return !days.length && !skill.params.some((x) => x.kind === 'date') && !ABOUT.test(String(wish).slice(0, String(wish).indexOf(text)));
    if (kind === 'number') return !nums.includes(digits(text)) && !days.length;
    return !p.split(' ').every((w) => words.includes(` ${w} `) || whole.includes(w));
  }).map((x) => x.text).filter((t, i, a) => a.indexOf(t) === i).slice(0, 3);
}

/** Where such a piece could go: the values that nobody has said anything about, the likeliest first. */
function places(piece, skill, given) {
  const mail = /@/.test(piece), number = /^\d/.test(piece), date = dates(piece).length > 0;
  const fits = (p) => (mail ? /@/.test(p.value || '') : date ? p.kind === 'date' : number ? /\d/.test(p.value || '') : p.kind !== 'date' && !/@/.test(p.value || '') && !/^[\d.,:]+$/.test(p.value || ''));
  return skill.params.filter((p) => !p.of && !p.made && p.kind !== 'file' && given[p.key] === undefined && fits(p)).sort((a, b) => !!a.ask - !!b.ask);
}

/** "March instead of February, Kim instead of Dana": what is another one than in the lesson. */
function changes(skill, items) {
  const cut = (s) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > 40 ? `${t.slice(0, 39)}…` : t; };
  if (items.length > 1) return `${items.length} times`;
  const { values } = items[0];
  return skill.params.filter((p) => !p.of && p.value && values[p.key] !== undefined && plain(values[p.key]) !== plain(p.value)).slice(0, 4).map((p) => `${cut(values[p.key])} instead of ${cut(p.value)}`).join(', ');
}

// --- afterwards ---------------------------------------------------------------------------------------------------------
/** What is written in a file, as plain words, or null where he can't read it. */
async function wordsIn(file) {
  try {
    if (rows.LIST.test(file)) { const t = await rows.table(file); return t ? [t.head, ...t.rows].flat().join(' · ') : ''; }
    const { size } = await fs.promises.stat(file);
    if (size > 2e6) return null;
    if (/\.docx$/i.test(file)) { const bytes = await fs.promises.readFile(file); return bytes.toString('latin1', 0, 2) === 'PK' ? require('../templates/office').textOf(bytes, path.basename(file)).text : bytes.toString('utf8'); }
    if (/\.(?:txt|md|csv|html?|json|rtf)$/i.test(file)) return await fs.promises.readFile(file, 'utf8');
  } catch { /* it may be locked by its program */ }
  return null;
}

// A field is the whole answer. A word in a document may be surrounded by
// other words, but a different amount, sign or recipient is not a match.
const normal = (s) => String(s ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
const decimal = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;
function equal(value, text, cell = false) {
  const v = normal(value), t = normal(text);
  if (v === t) return true;
  if (cell && decimal.test(v) && decimal.test(t)) {
    const trim = (s) => s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
    return trim(v) === trim(t);
  }
  if (!/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(v) || !/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(t)) return false;
  const a = dates(v)[0], b = dates(t)[0];
  return !!a && !!b && a.date.getTime() === b.date.getTime();
}
function stands(value, text) {
  const v = normal(value).toLowerCase(), t = normal(text).toLowerCase();
  if (!v) return false;
  if (decimal.test(v)) return (t.match(/[-+]?\d+(?:[.,:]\d+)*/g) || []).some((x) => equal(v, x, true));
  const word = /[\p{L}\p{N}_]/u;
  for (let i = t.indexOf(v); i !== -1; i = t.indexOf(v, i + 1)) {
    if (!(word.test(v[0]) && word.test(t[i - 1] || '')) && !(word.test(v.at(-1)) && word.test(t[i + v.length] || ''))) return true;
  }
  return /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(v) && (t.match(/\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b/g) || []).some((s) => equal(v, s));
}

// Only use a cell address when the lesson explicitly selects it. A different
// row can contain exactly the same figures, especially on an invoice.
function cells(lines, values, free) {
  const expected = new Map();
  for (let i = 0; i < lines.length - 1; i++) {
    const hit = /^cell ([A-Z]{1,3})([1-9]\d*)$/i.exec(lines[i]);
    if (!hit || !/^(?:type|write|paste) /.test(lines[i + 1])) continue;
    const col = [...hit[1].toUpperCase()].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0) - 1;
    const row = (free && col === 0 ? free : Number(hit[2])) - 1;
    const line = lines[i + 1].replace(/^\w+ /, '').replace(/\\(n|t|\\)/g, (_, c) => c === 'n' ? '\n' : c === 't' ? '\t' : c)
      .replace(/\{([a-z][a-z0-9_]*)\}/g, (s, k) => values[k] ?? s);
    line.replace(/\r?\n$/, '').split(/\r?\n/).forEach((s, r) => s.split('\t').forEach((v, c) => {
      if (v.trim()) expected.set((row + r) + ':' + (col + c), { row: row + r, col: col + c, value: v });
    }));
  }
  return [...expected.values()];
}

async function checkCells(file, expected) {
  const t = await rows.table(file, { positions: true }).catch(() => null);
  if (!t) return null;
  const data = [t.head, ...t.rows];
  for (const { row, col, value } of expected) {
    if (equal(value, data[row]?.[col], true)) continue;
    let name = '';
    for (let n = col + 1; n; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
    return 'the saved value in ' + name + (row + 1) + ' is missing or different';
  }
  return '';
}

/** The values that a stage writes into a page or a sheet, in the order of its lines. @returns [{ key, value }] */
const written = (lines, values) => lines.filter((l) => /^(?:type|write|paste|set (?:"replace with:?"|replace with))\b/i.test(l)).flatMap(gapsOf).filter((k, i, a) => a.indexOf(k) === i && String(values[k] ?? '').trim()).map((key) => ({ key, value: String(values[key]) }));

/** @returns { missing: [value], seen } for a file that values were written into; seen is false when he can't read it */
async function inFile(file, wants) {
  const text = await wordsIn(file);
  return text === null ? { missing: [], seen: false } : { missing: wants.filter((w) => !String(w.value).split('\n').filter((l) => l.trim()).every((l) => stands(l, text))).map((w) => w.value), seen: true };
}

/**
 * The boxes that were filled in, looked at just before the button that sends them off.
 * @param wants [{ box, value }]  @param items of the scene
 * @returns { wrong: [{ box, value, holds }], seen: [box], blind: [box] }
 */
function inBoxes(wants, items) {
  const out = { wrong: [], seen: [], blind: [] }, shows = items.some((x) => wants.some((w) => plain(x.name) === plain(w.box) && String(x.value ?? '').trim()));
  for (const { box, value } of wants) {
    const it = items.find((x) => plain(x.name) === plain(box) && (x.value !== undefined || x.type === EDIT)), holds = String(it?.value ?? '');
    // An empty box is only known to be empty where the others show what is in them.
    if (!it || (!holds.trim() && !shows)) { out.blind.push(box); continue; }
    // What belongs into another box and stands behind it was typed into the wrong one.
    const stray = wants.some((o) => o.box !== box && plain(o.value).length > 4 && plain(holds).includes(plain(o.value)) && !plain(value).includes(plain(o.value)));
    if (holds.length >= 200 && value.length > holds.length && value.startsWith(holds)) { out.blind.push(box); continue; }
    if (!equal(value, holds) || stray) out.wrong.push({ box, value, holds }); else out.seen.push(box);
  }
  return out;
}

module.exports = { cells, checkCells, pieces, loose, places, changes, written, inFile, inBoxes, stands };
