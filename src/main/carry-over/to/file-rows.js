'use strict';
// The way back for rows in a closed sheet of which no copy could be kept: each is known by a print of what stands in it, and
// goes again as long as it stands at the end of the list just as he put it there. No value is written into the history.
const Sheet = require('../../rules/sheet');
const { hashOf, clear } = require('./common');

const print = (cells) => hashOf(cells.map((c) => clear(c?.date || c))).slice(0, 12);
const short = (s) => (s.length > 40 ? `${s.slice(0, 39).trimEnd()}…` : s);

/** @param it { file, sheet }  @param at the numbers of the rows that were put in */
async function step({ file, sheet }, name, at) {
  const { rows } = await Sheet.table(file, { sheet }), ids = at.map((n) => rows.find((r) => r.n === n)).filter(Boolean).map((r) => ({ is: print(r.cells) }));
  return { op: 'added', to: 'file', id: file, sheet, ids, n: ids.length, name };
}

/** For ../../undo/back: { act } or { why } or { skip } */
async function way(s) {
  const name = `“${short(s.name)}”`, closed = { why: `${name} is open, so close it and undo this once more` };
  let now;
  try { now = await Sheet.table(s.id, { sheet: s.sheet }); } catch (e) { return e.held ? closed : { why: `I can’t read ${name} any more` }; }
  if (now.open) return closed;
  const last = now.rows.slice(-s.ids.length), mine = last.length === s.ids.length && last.every((r, i) => print(r.cells) === s.ids[i].is);
  if (!mine) return s.ids.some((x) => now.rows.some((r) => print(r.cells) === x.is)) ? { why: `${name} has been changed since, so I left ${s.ids.length === 1 ? 'the row' : 'the rows'} in it` } : { why: `${s.ids.length === 1 ? 'the row is' : 'the rows are'} not in ${name} any more as I put ${s.ids.length === 1 ? 'it' : 'them'} there` };
  return { act: async () => { await Sheet.cutEnd(s.id, last.map((r) => r.n), { hash: now.hash, sheet: s.sheet }); return {}; } };
}
module.exports = { step, way };
