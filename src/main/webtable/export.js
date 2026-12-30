'use strict';
// The finished table on its way out: Excel, CSV, or Google Sheets by way of the clipboard. Each row says where it was read
// and when. A number is written as the page means it, or stays a text. What a page wrote never becomes a formula, in none of the three.
const path = require('node:path');
const { writeCsv, writeXlsx, commaOf } = require('../toolkit/sheets');
const { saveNew } = require('../save-once');

const two = (n) => String(n).padStart(2, '0');
const day = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
// A signed figure, with its currency or unit: "-12.50 €", "-$5", "-20 °C". And a phone number that no spreadsheet can work
// out, since a bracket follows a figure: "+1 (555) 010-0123". "+1-555-0100" would become -654, so that one is marked too.
const FIGURE = /^\s*[+-]?\s?[€$£¥]?\s?(?:\d[\d.,\s]*|[.,]\d+)%?\s?(?:[€$£¥]|[a-z°]{1,3})?$/i, PHONE = /^\s*\+\d{1,4}\s*\(\d{1,5}\)[\d\s./-]*$/;
/** A cell that a spreadsheet would work out. */
const guard = (s) => { const v = String(s ?? '').replace(/[\t\r\n]+/g, ' '); return /^\s*[=@+\-|%＝＠＋－]/.test(v) && !FIGURE.test(v) && !PHONE.test(v) ? `'${v}` : v; };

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
