'use strict';
// What makes rows of cells a sheet that somebody can hand on: a head that stands out, figures shown as what they are, a
// total that is seen as one, columns as wide as they need to be. Works out what to do; ./excel.js does it.
const INK = 0x37291f, SHADE = 0xf7f4f2, LINE = 0xc9c2bc; // blue, green and red in one number, as Excel has them
const TOTAL = /^(?:grand |sub ?|net |gross )?(?:totals?|sum|sum total|subtotal|average|mean|gesamt|summe|total général|total general)\b/i;
const MONEY = /\b(?:prices?|costs?|totals?|amount|revenue|sales|paid|spent|spend(?:ing)?|budget|fees?|salary|wages?|rent|income|expenses?|profit|balance|turnover|margin|due|per (?:night|month|year|person)|usd|eur|gbp)\b|[$€£]/i;
const CODE = /\b(?:id|no|nr|number|code|zip|postcode|phone|tel|mobile|sku|year|week|room|account|ref(?:erence)?)\b\.?$/i;
const SHARE = /%|\b(?:percent(?:age)?|share|rate|growth|change)\b/i;

const isTotal = (cells, formulas) => TOTAL.test(String(cells.find((c) => c !== null && c !== '') ?? '').trim()) || (formulas.some((f) => /^=(?:SUM|SUBTOTAL|AVERAGE)\(/i.test(String(f))) && formulas.every((f) => typeof f !== 'number'));

/** How the numbers of a column are shown best, or '' to leave them. @param all its values without the head */
function formatOf(name, all) {
  const n = all.filter((v) => typeof v === 'number');
  if (!n.length || all.some((v) => v !== null && v !== '' && typeof v !== 'number' && !v?.error) || CODE.test(name.trim())) return '';
  if (n.every((v) => Number.isInteger(v) && v >= 1900 && v <= 2100) && !MONEY.test(name)) return ''; // years
  if (SHARE.test(name) && n.every((v) => Math.abs(v) <= 1.5) && n.some((v) => v % 1)) return '0.0%';
  if (MONEY.test(name)) return n.every((v) => Number.isInteger(v)) && n.some((v) => Math.abs(v) >= 1000) ? '#,##0' : '#,##0.00';
  if (n.every(Number.isInteger)) return n.some((v) => Math.abs(v) >= 1000) ? '#,##0' : '';
  return n.some((v) => Math.abs(v) >= 1000) ? '#,##0.00' : n.some((v) => Math.round(v * 100) !== v * 100) ? '0.00' : '';
}

/**
 * @param values, formulas rows of a block of cells, with its head
 * @returns { head, total, looks: [{ rows: [from, to], cols: [from, to], looks }] } counted from one, or null when it is no table
 */
function neat(values, formulas) {
  const h = values.length, w = values[0]?.length || 0, words = (r) => r.every((v) => v === null || v === '' || (typeof v === 'string' && !/^=/.test(v)));
  if (h < 2 || w < 2) return null;
  const top = values[0].filter((v) => v !== null && v !== ''), head = words(values[0]) && top.length >= Math.max(2, w - 1) && new Set(top).size === top.length && values.slice(1).some((r) => !words(r)) || (h > 2 && w > 1 && words(values[0]) && top.length === w && top.every((t) => t.length < 40));
  if (!head) return null;
  const total = h > 2 && isTotal(values[h - 1], formulas[h - 1]), looks = [{ rows: [1, 1], cols: [1, w], looks: { 'Font.Bold': true, 'Font.Color': INK, 'Interior.Color': SHADE } }];
  for (let c = 0; c < w; c++) {
    const all = values.slice(1).map((r) => r[c]), format = formatOf(String(values[0][c] ?? ''), all);
    if (format) looks.push({ rows: [2, h], cols: [c + 1, c + 1], looks: { NumberFormat: format } });
    if (all.some((v) => typeof v === 'number') && all.every((v) => v === null || v === '' || typeof v === 'number' || v?.error)) looks.push({ rows: [1, 1], cols: [c + 1, c + 1], looks: { HorizontalAlignment: -4152 } });
  }
  if (total) looks.push({ rows: [h, h], cols: [1, w], looks: { 'Font.Bold': true } });
  return { head, total, looks };
}

/** A title for a chart that says what is in it: "Price and Sold by Item". */
function titleOf(head) {
  const [by, ...what] = head.map((c) => String(c ?? '').trim()), named = what.filter(Boolean);
  if (!named.length) return '';
  return `${named.length > 3 ? `${named.slice(0, 2).join(', ')} and ${named.length - 2} more` : named.join(', ').replace(/, ([^,]*)$/, ' and $1')}${by ? ` by ${by}` : ''}`;
}

module.exports = { neat, isTotal, titleOf, formatOf, LINE };
