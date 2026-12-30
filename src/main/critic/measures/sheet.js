'use strict';
// A spreadsheet as the doctor sees it, see ../../doctor: numbers typed over formulas, sums that leave rows out, text that
// looks like a number, errors. On top of that what the doctor does not ask about: whether anything in it calculates at all,
// whether there are headings, and whether the numbers have a format. Nothing leaves the PC.
const { late } = require('../../late');
const fs = require('fs');
const { Session } = late(() => require('../../doctor/session'));

const MOST = 4e6, SHOWN = 7;
const GRAVE = { error: true, short: true, ring: true, links: true, typed: true };
const FIX = { typed: 'calculate it like its neighbors', odd: 'the same formula as its neighbors', short: 'let the sum take in all rows', text: 'make it a number', units: 'one unit for the whole column', dates: 'one way of writing dates', hidden: 'show it or leave it out', links: 'bring the numbers into this file', ring: 'break the circle', rounding: 'round only at the end', nearest: 'look for the exact value', error: 'mend the formula' };

/** @param made { bytes } or { files: [{ path }] } of an .xlsx */
function measure({ made = {}, request = '' }) {
  const file = (made.files || []).map((f) => f.path || f).find((f) => /\.xls[xm]$/i.test(f));
  const bytes = made.bytes || (file && fs.statSync(file).size <= MOST ? fs.readFileSync(file) : null);
  if (!bytes) return [];
  let s;
  try { s = new Session(bytes, 'xlsx', { links: [] }); } catch (e) { return [{ at: 'the file', what: `it can’t be read: ${e.message}`, fix: 'write it again', grave: true }]; }
  const { findings, counts } = s.report(), out = findings.map((f) => ({ at: `${f.sheet}, ${f.where}`, what: `${f.title.toLowerCase()}: ${f.what}`.replace(/[.\s]+$/, ''), fix: FIX[f.kind] || '', grave: !!GRAVE[f.kind] && f.level !== 'low' }));
  if (!counts.cells) return [{ at: 'the file', what: 'it is empty', fix: 'fill it', grave: true }];
  const main = s.model.sheets.map((x) => ({ name: x.name, cells: [...x.cells.values()] })).sort((a, b) => b.cells.length - a.cells.length)[0], numbers = main.cells.filter((c) => typeof c.v === 'number'), first = Math.min(...main.cells.map((c) => c.r));
  if (!counts.formulas && numbers.length > 5 && /\b(?:total|sum|budget|average|calculat|plan|cost|profit|forecast|track|invoice)/i.test(request)) out.push({ at: main.name, what: `${numbers.length} numbers and not one formula`, fix: 'let sums and results calculate themselves', grave: true });
  if (numbers.length > 3 && !main.cells.some((c) => c.r <= first + 3 && typeof c.v === 'string' && c.v.trim())) out.push({ at: main.name, what: 'no headings', fix: 'say above each column what it holds and in which unit' });
  const long = numbers.filter((c) => !Number.isInteger(c.v) && String(c.v).replace(/^.*\./, '').length > 4 && (!c.look || /^general$/i.test(c.look.code || c.look.format || String(c.look)))).length;
  if (long > 3) out.push({ at: main.name, what: `${long} numbers with a long tail of decimals`, fix: 'two decimals, and the unit' });
  return out.sort((a, b) => b.grave - a.grave).slice(0, SHOWN);
}

module.exports = { measure, rubric: 'Could somebody who did not build it find the answer within ten seconds? What happens when a row is added at the end? Which number is typed where it should calculate?' };
