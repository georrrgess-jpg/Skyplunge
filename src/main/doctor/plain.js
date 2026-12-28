'use strict';
// The one question to the model: a plain sentence for each finding, on what it is and what it changes. It gets the
// headings, the shape of the sheet and the cells around a finding, never the whole sheet.
const { name, spot } = require('./refs');
const { secretText, secretColumn } = require('../evidence/sensitive');
const { legible } = require('../outside');

const MOST = 12;
const INSTRUCTIONS = [
  'Each item is a finding in a spreadsheet, with the sheet, its headings, the cells around it and what was measured on the PC.',
  'For each item write one plain English sentence, at most 35 words, for somebody who is no expert in spreadsheets: what it is and what it changes in this sheet.',
  'Use the names from the headings. Take amounts only from the item; never work out or invent one.',
  'Never say that a sheet or a formula is correct, and do not say what to do.',
  'Return {"lines":[{"id":number,"text":string}]} with one entry for each item, in the same order.',
].join(' ');

/** What would be sent, for the page to show first and for the request itself. */
function packet(session, ids) {
  const { model, labels } = session, items = [];
  for (const id of (ids?.length ? ids : session.found.map((f) => f.id)).slice(0, MOST)) {
    const f = session.finding(id), first = f.cells[0], sheet = model.sheets[f.n], heads = [], around = [];
    const hide = new Set();
    for (let c = Math.max(1, first.c - 4); c <= Math.min(sheet.w, first.c + 4); c++) { const h = labels.head(f.n, first.r, c); if (h) heads.push(h); if (secretColumn(h) || secretText(h)) hide.add(c); }
    for (let r = Math.max(1, first.r - 2); r <= first.r + 2; r++) for (let c = Math.max(1, first.c - 2); c <= first.c + 2; c++) {
      const cell = sheet.cells.get(spot(r, c));
      if (!cell || hide.has(c)) continue;
      const text = cell.f !== undefined ? `=${cell.f} -> ${session.shown(cell)}` : session.shown(cell);
      if (!secretText(text)) around.push([name(r, c), legible(text).slice(0, 90)]);
    }
    const v = session.view(f);
    items.push({ id: f.id, sheet: legible(sheet.name), rows: sheet.h, headings: heads.map((h) => legible(h).slice(0, 40)), cells: v.where, finding: legible(`${v.title}. ${v.what} ${v.effect}`), cellsThatDepend: v.count, around });
  }
  return { items, instructions: INSTRUCTIONS };
}
/** Only what fits the question comes back to the page. */
function checked(answer, items) {
  const { lines } = answer || {}, ok = Array.isArray(lines) && lines.length === items.length && lines.every((l, i) => l?.id === items[i].id && typeof l.text === 'string' && l.text.trim() && l.text.length < 400);
  if (!ok) return null;
  return lines.map(({ id, text }, i) => {
    const clean = legible(text).replace(/\s+/g, ' ').trim(), given = JSON.stringify(items[i]).replace(/[, ]/g, '');
    // An amount that nobody measured is no explanation, and neither is a clean bill of health.
    const made = (clean.match(/\d[\d.,]*\d|\d/g) || []).some((n) => !given.includes(n.replace(/,/g, '').replace(/\.$/, '').replace(/\.0+$/, '')));
    return made || secretText(clean) || /\b(?:is|are|looks?|seems?) (?:all )?(?:correct|error-free|fine|right)\b/i.test(clean) ? null : { id, text: clean };
  }).filter(Boolean);
}
module.exports = { packet, checked, INSTRUCTIONS };
