'use strict';
// What the tests of "Carry over" share: a sheet of expenses as Excel gives it, sources out of plain text, and a pretend
// `from` and `to` that keep everything in memory.
const { fieldsOf } = require('../../src/main/carry-over/match');
const { Trouble } = require('../../src/main/carry-over/types');
const { same } = require('../../src/main/carry-over/shape');
const Values = require('../../src/main/carry-over/values');
const Plan = require('../../src/main/carry-over/plan');

const NOW = Date.parse('2026-06-01T09:00:00Z');
const HEADS = ['Date', 'Supplier', 'Invoice no.', 'Net', 'VAT', 'Total', 'Category'];
const EUR = '#,##0.00 "€"';
const ROWS = [
  [{ date: '2026-01-03' }, 'Harbour Print GmbH', 1001, 100, 19, 119, 'Print'],
  [{ date: '2026-01-09' }, 'Harbour Print GmbH', 1012, 50, 9.5, 59.5, 'Print'],
  [{ date: '2026-02-01' }, 'Blue Lamp', 77, 10, 2, 12, 'Office'],
  [{ date: '2026-02-03' }, 'Harbour Print GmbH', 1033, 10, 1.9, 11.9, 'Print'],
];
function sheet({ heads = HEADS, rows = ROWS, formats = ['dd.mm.yyyy', '', '', EUR, EUR, EUR, ''], formulas = [], ...more } = {}) {
  return { id: 't1', kind: 'excel', name: 'Expenses', place: `below row ${rows.length + 1}`, key: 'expenses.xlsx|date supplier', many: true, stamp: String(rows.length), note: '', ...fieldsOf({ heads, rows: rows.map((cells, i) => ({ n: i + 2, cells })), formats, formulas }), ...more };
}
let made = 0;
const text = (t, more = {}) => ({ id: `s${++made}`, kind: 'file', name: 'paper.pdf', what: '', file: '/papers/paper.pdf', stamp: '1', passages: [{ where: 'page 1', text: t }], tables: [], fields: [], unsure: [], scanned: false, cut: '', held: 0, ...more });
/** An invoice of the usual supplier, wholly sure except for the category that is taken over. */
const invoice = (n = 1043, { date = '14.03.2026', net = '190,00', tax = '36,10', total = '226,10', who = 'Harbour Print GmbH', more = '' } = {}) => `${who}\nRechnungsnummer: ${n}\nRechnungsdatum: ${date}\nNettobetrag ${net} €\nMwSt. 19% ${tax} €\nGesamtbetrag ${total} €${more && `\n${more}`}`;
const plan = (source, target = sheet(), more = {}) => Plan.make(source, Values.find(source, { want: more.want || 'one', near: '2026-06-01' }), target, { now: NOW, ...more });
const cell = (p, label, row = 0) => p.rows[row].cells.find((c) => c.label === label);
const key = (p, label) => p.rows[0].cells.find((c) => c.label === label).key;

/** A sheet in memory: { from, to, rows, log }. `papers` is { name: text or Source or Error }. */
function world(papers, { target = {}, before = [] } = {}) {
  const w = { rows: [...ROWS, ...before], log: [], wrong: new Set(), lose: 0, crash: 0, reads: 0, most: 0, opened: 0, moved: 0 };
  const refs = Object.keys(papers).map((name, i) => ({ id: `r${i}`, kind: 'file', name, file: `/papers/${name}` }));
  w.refs = refs;
  w.from = {
    async find(wish) { return w.sources ? w.sources(wish) : refs.slice(0, 1); },
    async read(ref, { signal } = {}) {
      w.reads++;
      w.most = Math.max(w.most, w.reads);
      w.log.push(`read ${ref.name}`);
      await new Promise((r) => setTimeout(r, w.slow || 1));
      w.reads--;
      signal?.throwIfAborted();
      const p = papers[ref.name];
      if (p instanceof Error) throw p;
      return typeof p === 'string' ? text(p, { name: ref.name, file: ref.file }) : { ...text(''), name: ref.name, file: ref.file, ...p };
    },
    async files() { return { folder: '/papers', name: 'March', refs, left: {} }; },
  };
  const now = () => sheet({ rows: w.rows, stamp: `${w.rows.length}/${w.moved}`, ...target });
  const cells = (r, t) => t.fields.map((f) => { const c = r.cells.find((x) => x.key === f.key); return !c ? '' : c.typed.t === 'd' ? { date: c.typed.v } : c.typed.t === 'n' ? Number(c.typed.v) : c.typed.v; });
  w.to = {
    async find(wish) { return w.targets ? w.targets(wish) : [{ id: 't1', kind: 'excel', name: 'Expenses' }]; },
    async open() { w.opened++; return now(); },
    async write(t, rows) {
      w.log.push(`write ${rows.map((r) => r.id).join()}`);
      w.beforeWrite?.();
      if (t.stamp !== now().stamp) throw new Trouble('It has changed.', 'changed');
      if (w.locked) throw new Trouble('Somebody else has it open.', 'open-elsewhere');
      const out = [];
      for (const r of rows) {
        if (w.crash && !--w.crash) { w.dead = true; throw new Error('gone'); }
        const at = r.how === 'update' ? r.at : w.rows.length + 2;
        if (r.how === 'update') w.rows = w.rows.map((x, i) => (i + 2 === r.at ? x.map((v, k) => cells(r, t)[k] || v) : x));
        else w.rows.push(cells(r, t));
        const total = r.cells.find((c) => c.key === 'c6')?.value, bad = w.wrong.has(total);
        out.push({ id: r.id, at, ok: !bad, wrong: bad ? [{ key: 'c6', wanted: total, found: '0.00' }] : [] });
      }
      if (w.lose && !--w.lose) throw new Error('the answer was lost');
      w.noted?.();
      return { rows: out, by: w.by || 'cells', said: '' };
    },
    async takeOut(t, rows) { w.log.push(`out ${rows.map((r) => r.at).join()}`); for (const n of rows.map((r) => r.at).sort((a, b) => b - a)) w.rows.splice(n - 2, 1); },
    async has(t, rows) { const known = now().known; return new Set(rows.filter((r) => known.some((k) => r.cells.every((c) => same(k.cells[c.key] || '', c.value, t.fields.find((f) => f.key === c.key).type)))).map((r) => r.id)); },
    async show(t, at) { w.log.push(`show ${at}`); },
  };
  return w;
}
/** A record as daily/common.js gives it, in memory. */
function record({ broken = false } = {}) {
  let data = null;
  return { read: () => structuredClone(data) || {}, put: (v) => { if (broken) throw new Error('no encryption here'); data = JSON.parse(JSON.stringify(v)); }, list: () => (data ? [{ id: 'all' }] : []), drop: () => { data = null; }, get data() { return data; } };
}
module.exports = { NOW, HEADS, ROWS, sheet, text, invoice, plan, cell, key, world, record };
