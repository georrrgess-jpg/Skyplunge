'use strict';
// The one question to the model: a plain sentence for each finding, on what it is and what it changes. It gets the
// headings, the shape of the sheet and the cells around a finding, never the whole sheet.
const { name, spot } = require('./refs');
const { secretText, heldBack } = require('../evidence/sensitive');
const { legible } = require('../outside');

const MOST = 12;
const INSTRUCTIONS = [
  'Each item is a finding in a spreadsheet, with the sheet, its headings, the cells around it and what was measured on the PC.',
  'For each item write one plain English sentence, at most 35 words, for somebody who is no expert in spreadsheets: what it is and what it changes in this sheet.',
  'Use the names from the headings. Take amounts only from the item; never work out or invent one.',
  'Never say that a sheet or a formula is correct, and do not say what to do.',
  'Return {"lines":[{"id":number,"text":string}]} with one entry for each item, in the same order.',
].join(' ');

/** The row with the headings over a cell. In a column of names the nearest words above are the name before, not a heading. */
function headRow({ labels }, { n, r, c }) { return labels.column(n, c).words.findLast(([y]) => y < r)?.[0] || 0; }
/** The private columns of a sheet as they are headed at a row: column -> why. */
function privateColumns({ model, labels }, n, r, row = 0) {
  const out = new Map();
  for (let c = 1; c <= Math.min(model.sheets[n].w, 400); c++) {
    const heads = [row && labels.words(n, row, c), ...labels.column(n, c).words.slice(0, 3).map(([, s]) => s), labels.head(n, r, c)].filter(Boolean);
    for (const h of new Set(heads)) { const why = heldBack(h) || (secretText(h) ? 'a private number or code' : ''); if (why) { out.set(c, { name: h, why }); break; } }
  }
  return out;
}
/** The sentence of a finding without what stands in private columns: the name at the front of a row can come from one. */
function sentence(session, f, view, hide, keep) {
  // Of a private cell itself only the kind of finding is told, as everything else describes its value.
  const own = f.cells.find((c) => hide.has(c.c));
  if (own) { keep(hide.get(own.c)); return view.title + '.'; }
  let text = `${view.title}. ${view.what} ${view.effect}`;
  const at = [...f.cells.slice(0, 60), ...(f.near || []).slice(0, 60), ...(f.top ? [f.top.c] : []), ...(f.share ? [f.share] : [])];
  const said = new Map();
  for (const x of at) for (const [c, why] of x.n === f.n ? hide : privateColumns(session, x.n, x.r)) {
    const cell = session.model.cell(x.n, x.r, c);
    if (cell && cell.v !== null) for (const s of [String(cell.v?.e ?? cell.v).replace(/\s+/g, ' ').trim().slice(0, 60), session.shown(cell)]) if (s.length > 1) said.set(s, why);
  }
  for (const [s, why] of [...said].sort((a, b) => b[0].length - a[0].length)) if (text.includes(s)) { text = text.split(s).join('(left out)'); keep(why); }
  return text;
}
/** What would be sent, for the page to show first and for the request itself. @returns also `held`, the private columns whose values stay here */
function packet(session, ids) {
  const { model, labels } = session, items = [], held = new Map(), keep = ({ name, why }) => held.set(name, why);
  for (const id of (ids?.length ? ids : session.found.map((f) => f.id)).slice(0, MOST)) {
    const f = session.finding(id), first = f.cells[0], sheet = model.sheets[f.n], heads = [], around = [];
    const row = headRow(session, first), hide = privateColumns(session, f.n, first.r, row);
    for (let c = Math.max(1, first.c - 4); c <= Math.min(sheet.w, first.c + 4); c++) { const h = (row && labels.words(f.n, row, c)) || (labels.column(f.n, c).words.length ? '' : labels.head(f.n, first.r, c)); if (h) heads.push(h); }
    for (let r = Math.max(1, first.r - 2); r <= first.r + 2; r++) for (let c = Math.max(1, first.c - 2); c <= first.c + 2; c++) {
      const cell = sheet.cells.get(spot(r, c));
      if (cell && hide.has(c)) keep(hide.get(c));
      if (!cell || hide.has(c)) continue;
      const text = cell.f !== undefined ? `=${cell.f} -> ${session.shown(cell)}` : session.shown(cell);
      if (!secretText(text)) around.push([name(r, c), legible(text).slice(0, 90)]);
    }
    const v = session.view(f);
    items.push({ id: f.id, sheet: legible(sheet.name), rows: sheet.h, headings: heads.map((h) => legible(h).slice(0, 40)), cells: v.where, finding: legible(sentence(session, f, v, hide, keep)), cellsThatDepend: v.count, around });
  }
  return { items, instructions: INSTRUCTIONS, held: [...held].map(([name, why]) => ({ name: legible(name).slice(0, 40), why })) };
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
