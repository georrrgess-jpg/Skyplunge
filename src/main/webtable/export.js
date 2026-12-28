'use strict';
// The finished table on its way out: Excel, CSV, or Google Sheets by way of the clipboard. Each row says where it was read
// and when. A number is written as the page means it, or stays a text. What a page wrote never becomes a formula, in none of the three.
const path = require('node:path');
const { writeCsv, writeXlsx } = require('../toolkit/sheets');
const { saveNew } = require('../save-once');

const two = (n) => String(n).padStart(2, '0');
const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/** A cell that a spreadsheet would work out. Signed figures and phone numbers are none, but "+1+cmd|…" is. */
const guard = (s) => { const v = String(s ?? '').replace(/[\t\r\n]+/g, ' '); return /^\s*[=@+\-|%]/.test(v) && !/^\s*[+-]?[\d.,\s()/-]*%?\s?(?:[€$£¥]|[a-z°]{1,3})?$/i.test(v) ? `'${v}` : v; };

/** @param t { recipe, rows, diff } @returns [[head], [cells]] with what is new in front when there is something to compare with */
function grid({ recipe, rows, diff, gone = [] }) {
  const names = recipe.columns.map((c) => c.name), fresh = diff && new Set(diff.fresh);
  const was = (i) => diff.changed.get(i).map((c) => `${c.name} was ${c.was || 'empty'}`).join('; ');
  const head = [...(diff ? ['What is new'] : []), ...names, 'Source', 'Date read'];
  return [head, ...rows.map((r, i) => [...(diff ? [fresh.has(i) ? 'New' : diff.changed.has(i) ? `Changed: ${was(i)}` : ''] : []), ...r.cells, r.from, day(r.at)]),
    ...(diff?.sure ? gone.map((cells) => ['Gone', ...cells, '', '']) : [])];
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const forPaste = (cells) => {
  const safe = cells.map((r) => r.map(guard));
  return { text: safe.map((r) => r.join('\t')).join('\n'), html: `<table>${safe.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join('')}</tr>`).join('')}</table>` };
};
const COMMAS = new Set(['de', 'fr', 'es', 'it', 'nl', 'pt', 'pl', 'da', 'sv', 'nb', 'nn', 'no', 'fi', 'cs', 'sk', 'hu', 'ro', 'bg', 'hr', 'sl', 'el', 'tr', 'ru', 'uk', 'id']);
/**
 * How the numbers of a column are written: by its own values first, "1.299,00" and "12,50", then by the language of the page.
 * @returns true for 1.234,56, false for 1,234.56, null when "1.299" can be read in two ways and nothing tells which
 */
function commaOf(values, lang = '') {
  let comma = 0, dot = 0, either = 0, high = 0;
  for (const v of values) {
    const s = String(v ?? '').trim();
    if (s.length > 24 || !/^[-−+(]?\s?[€$£]?\s?[-−]?\d[\d.,' \u00a0\u202f]*[)%€$£ ]*$/.test(s)) continue;
    const n = s.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    if (/\.\d{3},|,\d{1,2}$|,\d{4,}$|\.\d{3}\.|^0,\d/.test(n)) comma++;
    else if (/,\d{3}\.|\.\d{1,2}$|\.\d{4,}$|,\d{3},|^0\.\d/.test(n)) dot++;
    else if (/^\d{1,3}\.\d{3}$/.test(n)) either++;
    else if (/^\d{1,3},\d{3}$/.test(n)) high++;
  }
  if (comma && dot) return null;
  if (comma || dot) return comma > 0;
  if (!either && !high) return COMMAS.has(lang);
  if (either && high) return null;
  // Groups of three and nothing else: 1.299 is a thousand where a comma is written before the cents, and 1,299 where a point is.
  return either ? (COMMAS.has(lang) ? true : null) : COMMAS.has(lang) ? null : false;
}
const nameOf = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70).replace(/[. ]+$/, '') || 'Website table';
/** Into Documents\Bob, never over a file that is there. */
async function file(cells, { name, as, dir, lang }) {
  // Excel keeps texts as texts, so nothing needs a mark there.
  const bytes = as === 'csv' ? writeCsv(cells.map((r) => r.map(guard))) : writeXlsx([{ name: nameOf(name), rows: cells, comma: unsure(cells, lang).comma }]);
  await require('node:fs/promises').mkdir(dir, { recursive: true });
  return (await saveNew(path.join(dir, `${nameOf(name)}.${as}`), bytes)).file;
}
/** @returns { comma: one for each column, names: of those that stay text, since they can be read in two ways, sample } */
function unsure(cells, lang) {
  const [head, ...rows] = cells, comma = head.map((_, x) => commaOf(rows.map((r) => r[x]), lang)), at = comma.flatMap((c, x) => (c === null ? [x] : []));
  return { comma, names: at.map((x) => head[x]), sample: at.length ? rows.map((r) => r[at[0]]).find((v) => /\d[.,]\d{3}/.test(v)) || '' : '' };
}
module.exports = { grid, forPaste, file, guard, day, commaOf, unsure };
