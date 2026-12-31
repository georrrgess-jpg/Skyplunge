'use strict';
// The rows of a list: "for every row in customers.csv", and the sheet that somebody copied from while they showed him a
// form. The head of a column says which value it is for. Everything is read on this PC, and nothing is written.
const fs = require('fs');
const path = require('path');
const { readCsv, readXlsx } = require('../toolkit/sheets');

const LIST = /\.(?:csv|tsv|xlsx|xlsm)$/i, MOST_BYTES = 12e6;
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** @returns { head: [], rows: [[]] } with everything as the text it reads as, or null */
async function table(file, { positions = false } = {}) {
  if (!LIST.test(file)) return null;
  const { size } = await fs.promises.stat(file);
  if (size > MOST_BYTES) throw new Error('That list is too large for me.');
  const bytes = await fs.promises.readFile(file), text = /\.(?:csv|tsv)$/i.test(file) || bytes.toString('latin1', 0, 2) !== 'PK'; // some programs only call it .xlsx
  const got = text ? readCsv(bytes) : readXlsx(bytes);
  // A cell address alone does not identify a sheet. Reading the first
  // tab of a multi-sheet workbook could certify a different tab's value.
  if (positions && !text && (got.length !== 1 || got[0]?.hidden)) return null;
  const sheet = Array.isArray(got) && Array.isArray(got[0]) ? got : got?.[0]?.rows || got?.sheets?.[0]?.rows || got?.rows || [];
  const rows = sheet.map((r) => r.map((c) => (c && typeof c === 'object' && !(c instanceof Date) ? String(c.text ?? c.value ?? c.v ?? '') : c instanceof Date ? c.toISOString().slice(0, 10) : String(c ?? '')).trim())).filter((r) => positions || r.some(Boolean));
  return rows.length ? { head: rows[0], rows: rows.slice(1) } : null;
}

/** Which column goes into which value. @param params of a skill  @returns { key: number of the column } */
function columns(head, params) {
  const out = {}, heads = head.map(plain);
  for (const p of params) {
    const want = [p.src?.column, p.label, p.key].filter(Boolean).map(plain);
    let i = heads.findIndex((h) => h && want.includes(h));
    if (i < 0) i = heads.findIndex((h, k) => h.length > 2 && !Object.values(out).includes(k) && want.some((w) => w.length > 2 && (w.split(' ').includes(h) || h.split(' ').includes(w))));
    if (i >= 0 && !Object.values(out).includes(i)) out[p.key] = i;
  }
  return out;
}

/** @returns [{ key: value }] for each row, or throws with words for the user */
function given(list, params) {
  const by = columns(list.head, params), named = Object.keys(by);
  if (!named.length) throw new Error(`None of the columns (${list.head.filter(Boolean).slice(0, 6).join(', ')}) fits ${params.map((p) => `“${p.label}”`).slice(0, 4).join(', ')}.`);
  return list.rows.map((r) => Object.fromEntries(named.filter((k) => r[by[k]]).map((k) => [k, r[by[k]]]))).filter((v) => Object.keys(v).length);
}

/** Where a value that was pasted came from. @returns { file, column, row } or null */
async function origin(value, title, places) {
  const name = /[^\\/:*?"<>|]+?\.(?:csv|tsv|xlsx|xlsm)\b/i.exec(title || '')?.[0]?.trim(), file = name && (await places.find(name));
  const list = file && (await table(file).catch(() => null));
  if (!list) return null;
  for (const [n, r] of list.rows.entries()) {
    const i = r.findIndex((c) => c && c === String(value).trim());
    if (i >= 0 && list.head[i]) return { file: places.short(file), column: list.head[i].slice(0, 60), row: n };
  }
  return null;
}

/** Whether a row that was typed went below the last one. @param n its number in the sheet  @returns the heads of the columns, or null */
async function below(file, n, parts) {
  const t = await table(file).catch(() => null);
  // The last row of all, and what stands there is what was typed: then the next one belongs under it.
  if (!t || n < 2 || t.rows.length + 1 !== n) return null;
  const last = t.rows.at(-1), same = parts.filter((p, i) => plain(p) === plain(last[i])).length;
  return same * 2 >= parts.length ? t.head : null;
}
/** The number of the first free row. */
async function next(file) { const t = await table(file).catch(() => null); return t ? t.rows.length + 2 : 0; }

/** What a cell is about: the word at the left of its row, where the first column holds words. */
async function beside(file, column, n) {
  if (/^a$/i.test(column)) return '';
  const t = await table(file).catch(() => null), side = t && (n === 1 ? t.head : t.rows[n - 2])?.[0];
  return side && /\p{L}{2}/u.test(side) && side.length <= 40 ? side : '';
}

module.exports = { beside, below, next, table, columns, given, origin, LIST, name: (f) => path.basename(f) };
