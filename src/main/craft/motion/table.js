'use strict';
// The numbers of a race out of a table that was given: thousands of rows need not go through the model, which only names the
// columns. Two shapes of table are understood: a line for each name and moment, or a line for each name and a column for each moment.
const fs = require('fs');
const path = require('path');
const { late } = require('../../late');
const sheets = late(() => require('../../toolkit/sheets'));

const LARGEST = 30e6, MOMENTS = 400, NAMES = 24;
const low = (s) => String(s ?? '').trim().toLowerCase();

function rowsOf(file) {
  if (fs.statSync(file).size > LARGEST) throw new Error('too large');
  const bytes = fs.readFileSync(file);
  return /\.xlsx$/i.test(file) ? (sheets.readXlsx(bytes).find((s) => !s.hidden && s.rows.length > 1) || { rows: [] }).rows : sheets.readCsv(bytes).rows;
}
const value = (s, comma) => (String(s ?? '').trim() ? sheets.number(String(s).trim().replace(/^[$€£]\s*|\s*[$€£%]$/g, ''), comma)?.v ?? NaN : 0);

/** Months and days sort by time, years and plain numbers by size, anything else stays in the order of the file. */
function order(moments) {
  const as = moments.map((m) => (/^-?\d+(?:\.\d+)?$/.test(m) ? Number(m) : Date.parse(m)));
  return as.every(Number.isFinite) ? moments.map((m, i) => [as[i], m]).sort((a, b) => a[0] - b[0]).map(([, m]) => m) : moments;
}

/** Fills the races that name a table.  @returns what is wrong, in words for the model */
function fill(film, inputs = []) {
  const wrong = [];
  film.scenes.forEach((s, i) => {
    if (s.kind !== 'race' || !s.data.table) return;
    const say = (t) => wrong.push(`scene ${i + 1} (race), table: ${t}`), [name, ...cols] = s.data.table.split('|').map((x) => x.trim()), tables = inputs.filter((x) => /\.(?:csv|tsv|txt|xlsx)$/i.test(x.name || x.path));
    s.rows = []; s.years = [];
    const given = tables.find((x) => low(x.name) === low(name)) || tables.find((x) => low(path.parse(x.name || x.path).name) === low(path.parse(name).name));
    if (!given) return say(`there is no table “${name}” among what was given${tables.length ? `, only ${tables.map((x) => x.name).join(', ')}` : ''}`);
    let rows;
    try { rows = rowsOf(given.path).filter((r) => r.some((c) => String(c ?? '').trim())); } catch (e) { return say(`${given.name} can not be read (${e.message.slice(0, 60)})`); }
    const heads = (rows.shift() || []).map((h) => String(h ?? '').trim()), at = cols.map((c) => heads.findIndex((h) => low(h) === low(c))), body = rows.slice(0, 2e5), sum = new Map();
    if (cols.length && at.includes(-1)) return say(`there is no column “${cols[at.indexOf(-1)]}”; the columns are ${heads.slice(0, 20).join(', ')}`);
    if (cols.length && cols.length !== 3) return say('write “table: FILE | name column | time column | value column”, or only the file when each moment is a column');
    const comma = sheets.commaOf(body.slice(0, 500).flatMap((r) => (cols.length ? [r[at[2]]] : r.slice(1))).filter(Boolean).map(String)) ?? false;
    let bad = 0;
    const put = (who, when, v) => { if (!who || !when) return; if (!Number.isFinite(v)) { bad++; return; } if (!sum.has(who)) sum.set(who, new Map()); const m = sum.get(who); m.set(when, (m.get(when) || 0) + v); };
    if (cols.length) for (const r of body) put(String(r[at[0]] ?? '').trim(), String(r[at[1]] ?? '').trim(), value(r[at[2]], comma));
    else for (const r of body) heads.slice(1).forEach((h, k) => put(String(r[0] ?? '').trim(), h, value(r[k + 1], comma)));
    const moments = order([...new Set([...sum.values()].flatMap((m) => [...m.keys()]))]);
    if (sum.size < 2 || moments.length < 2) return say(`${sum.size} names and ${moments.length} moments are too few for a race${bad ? `; ${bad} cells hold no number` : ''}`);
    if (moments.length > MOMENTS) return say(`${moments.length} moments are too many; choose a column with years or months`);
    // Only who is ever among the first is worth a bar.
    const best = [...sum].map(([who, m]) => ({ name: who, art: '', v: moments.map((x) => m.get(x) || 0) }));
    s.years = moments;
    s.rows = best.sort((a, b) => Math.max(...b.v) - Math.max(...a.v)).slice(0, NAMES);
  });
  return wrong;
}

module.exports = { fill };
