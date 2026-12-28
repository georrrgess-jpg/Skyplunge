'use strict';
// The finished table on its way out: Excel, CSV, or Google Sheets by way of the clipboard. Each row says where it was read
// and when. What a page wrote never becomes a formula, in none of the three.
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
const nameOf = (s) => String(s).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70).replace(/[. ]+$/, '') || 'Website table';
/** Into Documents\Bob, never over a file that is there. */
async function file(cells, { name, as, dir }) {
  // Excel keeps texts as texts, so nothing needs a mark there.
  const bytes = as === 'csv' ? writeCsv(cells.map((r) => r.map(guard))) : writeXlsx([{ name: nameOf(name), rows: cells }]);
  await require('node:fs/promises').mkdir(dir, { recursive: true });
  return (await saveNew(path.join(dir, `${nameOf(name)}.${as}`), bytes)).file;
}
module.exports = { grid, forPaste, file, guard, day };
