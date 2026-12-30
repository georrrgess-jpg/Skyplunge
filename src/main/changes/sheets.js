'use strict';
// Align columns by header and records by an unambiguous key. A sort or a
// different column order must not make every figure look like a new value.
const { heldBack, codeColumn, secretText } = require('../evidence/sensitive');
const norm = (s) => s.trim().normalize('NFC').toLowerCase();
const title = (s) => s.replace(/^sheet /i, '') || 'Table';
function prepare(table) {
  const records = table.rows.map((cells, i) => ({ cells, line: table.rowNumbers?.[i] || i + 1 })).filter((r) => r.cells.some(Boolean));
  const header = records.shift()?.cells || [];
  const width = records.reduce((n, r) => Math.max(n, r.cells.length), header.length);
  if (!width) throw Error('A sheet has no readable cells.');
  const names = Array.from({ length: width }, (_, i) => header[i] || 'Column ' + (i + 1));
  const cols = new Map(names.map((name, i) => [norm(name), i]));
  if (cols.size !== names.length) throw Error('Give each column a different heading in the first row.');
  const cell = (r, name) => r?.cells[cols.get(norm(name))] || '';
  const unique = (name) => {
    if (!cols.has(norm(name))) return false;
    const values = new Set(records.map((r) => cell(r, name)));
    return values.size === records.length && !values.has('');
  };
  // Test the real headers before any are rearranged, collapsed into a label,
  // or chosen as a row key. A neighbouring cell can carry a secret too.
  const sensitive = names.map((s) => codeColumn(s)), personal = names.map((s) => !!heldBack(s));
  const privateRow = (r) => r.cells.some((value, i) => value && (sensitive[i] || secretText(names[i] + ': ' + value))) ||
    secretText(r.cells.join('\t'));
  // Somebody's date of birth in a row does not make its price private, unless the row goes by it.
  const personalRow = (r) => r.cells.some((value, i) => value && personal[i]);
  return { names, cols, unique, records, cell, privateRow, personalRow, personal: new Set(names.filter((_, i) => personal[i])), name: title(table.name) };
}
function sheets(left, right, selected, kindOf) {
  const rows = [], warnings = ['In tables I take the first row that has something in it as the headings, and I compare the values, not the formulas. Hidden sheets are left out.'];
  const a = left.map(prepare), b = right.map(prepare);
  const one = a.length === 1 && b.length === 1;
  const byName = new Map(a.map((sheet) => [norm(sheet.name), sheet]));
  const pairs = b.map((sheet) => {
    const old = one ? a[0] : byName.get(norm(sheet.name));
    if (old) byName.delete(norm(old.name));
    return [old, sheet];
  });
  for (const sheet of byName.values()) pairs.push([sheet, null]);
  let keys, key;
  const prefer = /^(?:id|sku|key|code|reference|.*[ _-]id)$/i;
  for (const [old, next] of pairs) {
    const source = next || old;
    const common = source.names.filter((name) => source.unique(name) && (!old || old.unique(name)));
    // A unique price or quantity can be an accident. Prefer a named ID, then
    // whichever nonempty column has the most values in common across versions.
    const scored = common.map((name) => {
      const left = new Set(old?.records.map((r) => old.cell(r, name)));
      const same = next?.records.filter((r) => left.has(next.cell(r, name))).length || 0;
      return { name, score: (prefer.test(name) ? 1e6 : 0) + same + (/^(?:name|item)$/i.test(name) ? 0.5 : 0) };
    });
    const choice = (selected && common.find((s) => norm(s) === norm(selected))) || scored.sort((a,b) => b.score - a.score)[0]?.name;
    if (old && next && !choice) throw Error('Each sheet needs a shared column with a unique, nonempty value on every row.');
    if (one) {
      keys = common;
      key = choice;
      if (selected && !common.includes(selected)) throw Error('Choose a unique row key from the list.');
    }
    const name = choice || source.names[0], columns = source.names.filter((s) => s !== name);
    if (old && next) for (const s of old.names) if (!next.cols.has(norm(s))) columns.push(s);
    const missing = new Map(old?.records.map((r) => [old.cell(r, name), r]));
    const block = (sheet, r, value) => r && ({ where: title(sheet.name) + ' · row ' + r.line + ' · ' + name + ' ' + value,
      index: r.line, sheetRow: r.line, sensitive: sheet.privateRow(r) || sheet.personal.has(name), personal: sheet.personalRow(r) });
    function pair(x, y) {
      const value = (y ? next.cell(y, name) : old.cell(x, name));
      const a = block(old, x, value), b = block(next, y, value);
      const parts = [];
      if (!x || !y) {
        const sheet = x ? old : next;
        const text = sheet.names.map((s) => s + '  ' + sheet.cell(x || y, s)).join('\n');
        parts.push({ a: x ? text : '', b: y ? text : '', kind: x ? 'removed' : 'added' });
      } else {
        const header = name + '  ' + value;
        parts.push({ a: header, b: header });
        for (const column of columns) {
          const left = old.cell(x, column), right = next.cell(y, column);
          const inOld = old.cols.has(norm(column)), inNew = next.cols.has(norm(column));
          const label = '\n' + column + '  ';
          if (inOld && inNew) {
            parts.push({ a: label, b: label });
            parts.push({ a: left, b: right, column, kind: left !== right ? kindOf(left, right, column) : undefined });
          } else parts.push({ a: inOld ? label + left : '', b: inNew ? label + right : '', column, kind: inOld ? 'removed' : 'added' });
        }
      }
      if (a) a.text = parts.map((p) => p.a).join('');
      if (b) b.text = parts.map((p) => p.b).join('');
      rows.push({ a, b, parts });
    }
    for (const y of next?.records || []) {
      const value = next.cell(y, name);
      pair(missing.get(value), y);
      missing.delete(value);
    }
    if (!next) for (const x of old.records) pair(x, null);
    else for (const x of missing.values()) pair(x, null);
  }
  const held = [...new Set([...a, ...b].flatMap((sheet) => [...sheet.personal]))];
  if (held.length) warnings.push('What stands under ' + held.slice(0, 6).map((s) => '“' + s + '”').join(', ') + (held.length > 6 ? ' and ' + (held.length - 6) + ' more' : '') +
    ' looks private. You see it here, but I leave it out of the message about the changes and out of what goes to OpenAI.');
  if (!rows.length) throw Error('Choose sheets with at least one record under the headings.');
  return { rows, keys, key, warnings };
}
module.exports = { sheets };
