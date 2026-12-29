'use strict';
// The only identifiers used in SQL are generated table and column numbers.
// No user or model text, including headings, is interpreted as SQL.
const { DatabaseSync, constants: sqlite } = require('node:sqlite');
const { unitName } = require('./catalog');

const OPS = { sum: 'Total', avg: 'Average', min: 'Minimum', max: 'Maximum', count: 'Rows', distinct: 'Distinct values' };
const COMPARE = { eq: '=', ne: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
const bad = () => { throw Error('The question did not match these columns. Choose a suggested question or try again.'); };
function shape(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((k) => !keys.includes(k))) bad();
}
const owner = (column) => column.split('c')[0];
const label = (f) => f.label.replace(/\s+(?:id|key|code|number|no)$/, '');
const tally = (n) => n.toLocaleString('en-US');
const close = (a, b) => a === b || (a != null && b != null && Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

function matches(tables) {
  // Only a unique reference key can supply another column without multiplying rows.
  const links = [], keys = [];
  for (const t of tables) {
    for (const [i, f] of t.fields.entries()) {
      if (!['identifier', 'text'].includes(f.kind)) continue;
      const values = new Set();
      let count = 0;
      for (const row of t.values) if (row[i] != null) { count++; values.add(row[i]); }
      if (count) keys.push({ f, count, values, unique: values.size === count });
    }
  }
  for (const l of keys) for (const r of keys) {
    if (owner(l.f.id) === owner(r.f.id)) continue;
    const same = l.f.label === r.f.label;
    if (!same && !(label(l.f) && label(l.f) === label(r.f))) continue;
    let shared = 0;
    for (const value of l.values) if (r.values.has(value)) shared++;
    if (!shared) continue;
    links.push({ left: l.f.id, right: r.f.id, shared, distinct: l.values.size, unique: r.unique });
    if (links.length > 160) throw Error('Too many possible connections. Pick just the tables needed for this question.');
  }
  return links;
}

function lock(db, tables) {
  db.exec('PRAGMA query_only=ON');
  if (typeof db.setAuthorizer !== 'function') throw Error('This version of SQLite can’t lock the query. Update Bob first.');
  const ids = new Set(tables.map((t) => t.id));
  const calls = new Set(['count', 'sum', 'avg', 'min', 'max', 'substr', 'lower']);
  db.setAuthorizer((action, first, second, source, view) => {
    if (view) return sqlite.SQLITE_DENY;
    // For COUNT(*) without a column SQLite supplies a null database name.
    if (action === sqlite.SQLITE_SELECT || (action === sqlite.SQLITE_READ && (source === 'main' || (source == null && second === '')) && ids.has(first)) ||
        (action === sqlite.SQLITE_FUNCTION && calls.has(second))) return sqlite.SQLITE_OK;
    return sqlite.SQLITE_DENY;
  });
}

function setup(tables, links) {
  const db = new DatabaseSync(':memory:', { allowExtension: false, enableDoubleQuotedStringLiterals: false, defensive: true });
  try {
    db.exec('PRAGMA temp_store=MEMORY; PRAGMA trusted_schema=OFF; PRAGMA automatic_index=OFF; BEGIN');
    for (const t of tables) {
      const list = t.fields.map((f) => f.id + (f.kind === 'number' ? ' REAL' : ' TEXT')).join(',');
      db.exec('CREATE TABLE ' + t.id + '(' + list + ') STRICT');
      const insert = db.prepare('INSERT INTO ' + t.id + ' VALUES(' + t.fields.map(() => '?').join(',') + ')');
      for (const row of t.values) insert.run(...row);
    }
    for (const id of new Set(links.filter((x) => x.unique).map((x) => x.right))) {
      db.exec('CREATE UNIQUE INDEX k' + id + ' ON ' + owner(id) + '(' + id + ')');
    }
    db.exec('COMMIT');
    lock(db, tables);
    return db;
  } catch (e) { db.close(); throw e; }
}

const schemaOf = (tables) => JSON.stringify(tables.map((t) => t.fields.map(({ label, kind, unit, name }) => [name.toLowerCase(), label, kind, unit])));
function engine({ tables, skipped }) {
  const links = matches(tables), fields = tables.flatMap((t) => t.fields);
  const field = (id) => fields.find((f) => f.id === id) || bad();
  const schema = schemaOf(tables);
  const report = { tables: tables.map(({ values, ...t }) => ({ ...t, rows: values.length })), links, skipped };
  const db = setup(tables, links);
  for (const t of tables) delete t.values;

  function answer(plan) {
    shape(plan, ['from', 'op', 'value', 'group', 'bucket', 'filters', 'order', 'limit']);
    const { from, op, bucket, filters = [], order, limit } = plan;
    const base = tables.find((t) => t.id === from);
    if (!base || typeof op !== 'string' || !Object.hasOwn(OPS, op) || !Array.isArray(filters) || filters.length > 8 ||
        ![undefined, null, 'asc', 'desc', 'label'].includes(order) ||
        (limit != null && (!Number.isInteger(limit) || limit < 1 || limit > 100))) bad();
    const value = plan.value == null ? null : field(plan.value);
    if (op !== 'count' && (!value || owner(value.id) !== from)) bad();
    if (op === 'count' && value) bad();
    const numeric = !['count', 'distinct'].includes(op);
    if (numeric && value.kind !== 'number') throw Error('Choose a numeric column. Check the decimal separator and any broken rows.');
    if (numeric && value.unit === 'mixed') throw Error('This column mixes units. Split it into separate columns before combining the values.');
    if (op === 'sum' && value.unit === '%') throw Error('Percentages can have different bases. Ask for the average or use the original amounts.');
    const group = plan.group == null ? null : field(plan.group);
    if (bucket != null && (!['year', 'month', 'day'].includes(bucket) || group?.kind !== 'date')) bad();
    if (!group && (order || limit)) bad();
    const need = new Set([from]);
    if (group) need.add(owner(group.id));
    const conditions = [], params = [], descriptions = [];
    if (value) conditions.push(value.id + ' IS NOT NULL');
    for (const filter of filters) {
      shape(filter, ['field', 'op', 'value']);
      const f = field(filter.field), v = filter.value;
      need.add(owner(f.id));
      if (filter.op === 'returns') {
        if (v != null || owner(f.id) !== from) bad();
        if (['number', 'flag'].includes(f.kind) && /^(?:returns?|returned|is returned|is return)$/.test(f.label)) {
          conditions.push(f.id + ' = ?');
          params.push(f.kind === 'number' ? 0 : 'No');
          descriptions.push(f.name + ' is ' + params.at(-1) + ' (blank flags left out)');
        } else if (f.kind === 'text' && /^(?:type|order type|transaction type|status|category|kind|action)$/.test(f.label)) {
          const kinds = ['return', 'returns', 'returned', 'refund', 'refunded'];
          const isReturn = 'lower(' + f.id + ') IN (' + kinds.map(() => '?').join(',') + ')';
          if (!db.prepare('SELECT count(*) AS n FROM ' + from + ' WHERE ' + isReturn).get(...kinds).n)
            throw Error('I found no return or refund labels in ' + f.name + '. Check how returns are marked.');
          conditions.push('NOT (' + isReturn + ')');
          params.push(...kinds);
          descriptions.push('Exclude returns, refunds and blank values in ' + f.name);
        } else bad();
      } else if (filter.op === 'year') {
        if (f.kind !== 'date' || !/^\d{4}$/.test(String(v)) || !['number', 'string'].includes(typeof v)) bad();
        conditions.push('substr(' + f.id + ',1,4)=?');
        params.push(String(v));
        descriptions.push(f.name + ' in ' + v);
      } else {
        if (typeof filter.op !== 'string' || !Object.hasOwn(COMPARE, filter.op) ||
            (typeof v !== 'string' && !Number.isFinite(v)) || String(v).length > 200 ||
            (f.kind === 'number' && !Number.isFinite(v)) || (f.kind !== 'number' && typeof v !== 'string')) bad();
        const compare = COMPARE[filter.op], clause = f.id + ' ' + compare + ' ?';
        conditions.push(filter.op === 'ne' ? '(' + clause + ' OR ' + f.id + ' IS NULL)' : clause);
        params.push(v);
        descriptions.push(f.name + ' ' + compare + ' ' + v);
      }
    }

    const used = new Set([from]), joins = [];
    let sources = ' FROM ' + from;
    const total = numeric ? 'sum(' + value.id + ')' : 'count(*)';
    const inspect = (extra = '') => db.prepare('SELECT count(*) AS n, ' + total + ' AS total' + extra + sources).get();
    for (const target of need) {
      if (used.has(target)) continue;
      if (used.size > 3) throw Error('Use at most three connections per question.');
      const options = links.filter((l) => used.has(owner(l.left)) && owner(l.right) === target);
      const safe = options.filter((x) => x.unique);
      if (safe.length > 1) throw Error('Two columns could connect these files. Keep just the matching key in the second table.');
      if (!safe.length) throw Error(options.length ? 'A lookup key repeats. This would count some rows twice. Make the lookup key unique first.' : 'I can’t find a matching column between those tables.');
      const { left, right } = safe[0], before = inspect();
      sources += ' LEFT JOIN ' + target + ' ON ' + left + '=' + right;
      const after = inspect(', count(' + right + ') AS matched');
      if (before.n !== after.n || !close(before.total, after.total)) throw Error('Adding this table changed the row count or total. I stopped before giving you a misleading number.');
      joins.push({ left, right, before, after, unmatched: after.n - after.matched });
      used.add(target);
    }
    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const scope = sources + where;
    let unit = numeric ? value.unit : '';
    if (numeric) {
      const companions = base.fields.filter((f) => /^(?:currency|currency code|units?|unit of measure|uom)$/.test(f.label) && f.kind !== 'number');
      for (const f of companions) {
        const units = db.prepare('SELECT DISTINCT ' + f.id + ' AS u' + scope + ' LIMIT 3').all(...params);
        if (units.length > 1 || units.some((x) => !x.u || x.u.length > 12 || (unit && unitName(x.u) !== unit))) {
          throw Error('There are missing or different units in ' + f.name + '. Filter to one unit first.');
        }
        if (units[0]) unit = unitName(units[0].u);
      }
    }
    const expression = op === 'distinct' ? 'count(DISTINCT ' + value.id + ')' : op + '(' + (value?.id || '*') + ')';
    const count = 'count(*) AS n, ' + expression + ' AS result';
    const all = db.prepare('SELECT ' + count + scope).get(...params);
    if (!all.n) throw Error('No rows remain with those filters and a value to measure. Try a wider question.');
    if (!Number.isFinite(all.result) || Math.abs(all.result) > Number.MAX_SAFE_INTEGER) throw Error('This number is too large to report accurately.');
    let series = [{ label: value?.name || 'Rows', ...all }], groups = 1;
    if (group) {
      const expr = bucket ? 'substr(' + group.id + ',1,' + ({ year: 4, month: 7, day: 10 })[bucket] + ')' : group.id;
      const sorted = (order || (group.kind === 'date' ? 'label' : 'desc'));
      const by = sorted === 'label' ? 'label ASC' : 'result ' + sorted + ', label ASC';
      series = db.prepare('SELECT ' + expr + ' AS label, ' + count + scope + ' GROUP BY 1 ORDER BY ' + by + ' LIMIT 501').all(...params);
      groups = series.length;
      if (groups > 500) throw Error('More than 500 groups match. Use a wider category, group dates by month or narrow the question.');
      if (series.some((x) => !Number.isFinite(x.result) || Math.abs(x.result) > Number.MAX_SAFE_INTEGER)) throw Error('A group is too large to report accurately.');
      if (series.reduce((n, x) => n + x.n, 0) !== all.n || (op === 'sum' && !close(series.reduce((n, x) => n + x.result, 0), all.result))) {
        throw Error('These groups do not add back up to the original figures.');
      }
      series = series.slice(0, limit || 500);
    }
    const fmt = (n) => (unit === '%' ? n.toLocaleString('en-US', { maximumFractionDigits: 4 }) + '%' :
      /^(USD|EUR|GBP|CAD|AUD|JPY|INR|CNY|CHF|NZD|SEK|NOK|DKK)$/.test(unit)
        ? n.toLocaleString('en-US', { style: 'currency', currency: unit, currencyDisplay: 'symbol' })
        : n.toLocaleString('en-US', { maximumSignificantDigits: 10 }) + (unit ? ' ' + unit : ''));
    series = series.map((x) => ({ ...x, label: x.label == null ? 'Unmatched or blank' : String(x.label).slice(0, 200), display: fmt(x.result) }));
    const title = OPS[op] + (value ? ' · ' + value.name : '');
    const lead = series[0], ranking = order === 'desc' || order === 'asc';
    const amount = value?.name || '', rows = tally(all.n) + (all.n === 1 ? ' row' : ' rows');
    const section = group ? ' in ' + tally(groups) + (groups === 1 ? ' group' : ' groups') : '';
    const description = op === 'sum' ? amount + ' totals ' + fmt(all.result) :
      op === 'distinct' ? 'I found ' + tally(all.result) + ' distinct ' + amount + (all.result === 1 ? ' value' : ' values') :
      'The ' + OPS[op].toLowerCase() + ' for ' + amount + ' is ' + fmt(all.result);
    const headline = group && ranking ? lead.label + ' has the ' + (order === 'asc' ? 'lowest' : 'highest') + ' value at ' + lead.display + ' across ' + tally(lead.n) + (lead.n === 1 ? ' row.' : ' rows.') :
      (op === 'count' ? 'I counted ' + rows : description + ' across ' + rows) + section + '.';
    const selected = report.tables.filter((t) => used.has(t.id));
    return { headline, title, unit, value: all.result, display: fmt(all.result), rows: all.n,
      group: bucket || group?.name, groups, series, joins, sources: selected.flatMap((t) => t.sources),
      excluded: selected.reduce((n, t) => n + t.excluded, 0), filtered: selected.find((t) => t.id === from).rows - all.n,
      filters: descriptions, issues: selected.flatMap((t) => t.issues), skipped };
  }
  return { report, answer, schema, close: () => db.close() };
}

module.exports = { engine, lock, OPS };
