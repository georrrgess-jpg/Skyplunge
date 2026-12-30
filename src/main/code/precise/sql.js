'use strict';
// SQL by its words: what every database would refuse, what only one of them knows, and a DELETE or UPDATE that would hit
// every row. Where SQLite is built in, a schema and its queries are also really tried, in memory and never in a file.
const { at, liner, near } = require('./common');

const set = (s) => new Set(s.split(' '));
const START = 'select insert update delete create alter drop with begin commit rollback truncate replace merge explain pragma set use grant revoke start savepoint release analyze vacuum call exec execute declare show describe desc values reindex attach detach copy do comment if go print lock unlock end refresh cluster listen notify deallocate prepare return reset optimize load rename handler while discard security import checkpoint raise else delimiter source table'.split(' ');
const KEYWORD = set('select from where group order by having limit offset join left right inner outer full cross natural on using union all intersect except as and or not in is null like between exists case when then else end distinct asc desc set into values insert update delete create table with top fetch next rows row only returning over partition window for interval default primary key references unique check constraint collate cast lateral apply filter within tablesample recursive straight_join force ignore index use pivot unpivot qualify separator range preceding following unbounded current nulls first last if escape glob regexp match rlike similar to ilike any some materialized conflict do nothing duplicate temporary temp div mod xor binary');
const AGGREGATE = set('count sum avg min max total group_concat string_agg array_agg json_agg jsonb_agg stddev variance bool_and bool_or every listagg json_group_array');
const DIALECT = { postgresql: 'postgres', psql: 'postgres', pg: 'postgres', mariadb: 'mysql', sqlserver: 'mssql', tsql: 'mssql', sqlite3: 'sqlite' };

function guess(sql) {
  const s = sql.replace(/'(?:[^']|'')*'/g, '\'\'');
  if (/\bAUTOINCREMENT\b|\bPRAGMA\s+\w|\bWITHOUT\s+ROWID\b|\bsqlite_master\b/i.test(s)) return 'sqlite';
  if (/\bAUTO_INCREMENT\b|\bENGINE\s*=|\bDELIMITER\b|\bON\s+DUPLICATE\s+KEY\b/i.test(s) || /`\w+`/.test(s)) return 'mysql';
  if (/\bIDENTITY\s*\(|\bNVARCHAR\b|\bGETDATE\s*\(|^[ \t]*GO[ \t]*$|\bSELECT\s+(DISTINCT\s+)?TOP\b|\bdbo\./im.test(s)) return 'mssql';
  if (/\b(BIG|SMALL)?SERIAL\b|::\w|\bJSONB\b|\bTIMESTAMPTZ\b|\$\$|\bILIKE\b|\bplpgsql\b|\bCREATE\s+EXTENSION\b/i.test(s)) return 'postgres';
  return '';
}

function tokens(sql, dialect) {
  const out = [], bad = [];
  let i = 0;
  const n = sql.length, WORD = /[\p{L}_@#$][\p{L}\p{N}_@#$]*/uy, NUM = /\d[\w.]*|\.\d+/y;
  const until = (q, from, slash) => { let k = from; for (;;) { while (k < n && sql[k] !== q) k += slash && sql[k] === '\\' ? 2 : 1; if (k >= n) return -1; if (sql[k + 1] === q) { k += 2; continue; } return k + 1; } };
  while (i < n) {
    const c = sql[i], pos = i;
    if (/\s/.test(c)) { i++; continue; }
    if ((c === '-' && sql[i + 1] === '-') || (c === '#' && dialect === 'mysql')) { const e = sql.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '/' && sql[i + 1] === '*') { const e = sql.indexOf('*/', i + 2); if (e < 0) { bad.push({ pos, what: 'This comment is never closed. Write */ at its end.' }); break; } i = e + 2; continue; }
    if (c === '$' && /^\$(\w*)\$/.test(sql.slice(i, i + 40))) { const tag = /^\$\w*\$/.exec(sql.slice(i, i + 40))[0], e = sql.indexOf(tag, i + tag.length); if (e < 0) { bad.push({ pos, what: `The text that begins with ${tag} never ends.` }); break; } i = e + tag.length; out.push({ t: 'text', s: tag, pos }); continue; }
    if (c === '\'' || c === '"' || c === '`' || (c === '[' && /^\[[\p{L}_][^\]\n]*\]/u.test(sql.slice(i, i + 130)) && dialect !== 'postgres')) {
      const e = c === '[' ? sql.indexOf(']', i) + 1 : until(c, i + 1, dialect === 'mysql' || (c === '\'' && /(^|\W)E$/i.test(sql.slice(Math.max(0, i - 2), i))));
      if (e < 0) { bad.push({ pos, what: `This text is not closed. A ${c} is missing at its end${c === '\'' ? ', or a \' inside of it has to be written twice' : ''}.` }); break; }
      i = e;
      out.push({ t: c === '\'' || (c === '"' && dialect === 'mysql') ? 'text' : 'name', s: sql.slice(pos + 1, e - 1), q: c, pos });
      continue;
    }
    WORD.lastIndex = i;
    let m = WORD.exec(sql);
    if (m) { i += m[0].length; out.push({ t: 'word', s: m[0], w: m[0].toLowerCase(), pos }); continue; }
    NUM.lastIndex = i;
    m = NUM.exec(sql);
    if (m) { i += m[0].length; out.push({ t: 'number', s: m[0], pos }); continue; }
    const two = /^(<>|!=|<=|>=|\|\||::|->>?)/.exec(sql.slice(i, i + 3))?.[0] || c;
    i += two.length;
    out.push({ t: 'sign', s: two, pos });
  }
  return { list: out, bad };
}

/** One list of tokens for each statement. The body of a trigger or procedure stays in one piece, since ; stands inside. */
function statements(list) {
  const out = [];
  let now = [], blocks = 0, body = false;
  list.forEach((t, k) => {
    if (!now.length) { blocks = 0; body = false; }
    if (t.w && /^(create|alter)$/.test(now[0]?.w) && /^(trigger|procedure|proc|function|event|package)$/.test(t.w) && now.length < 6) body = true;
    if (/^(declare|do)$/.test(now[0]?.w || t.w)) body = true;
    if (body && (t.w === 'begin' || t.w === 'case')) blocks++;
    if (body && t.w === 'end' && !/^(if|loop|while|repeat)$/.test(list[k + 1]?.w || '')) blocks = Math.max(0, blocks - 1);
    if ((t.s === ';' && t.t === 'sign' && !blocks) || (t.w === 'go' && !now.length)) { if (now.length) out.push(Object.assign(now, { body })); now = []; return; }
    now.push(t);
  });
  if (now.length) out.push(Object.assign(now, { body, last: true }));
  return out;
}

const is = (t, ...w) => !!t && t.t === 'word' && w.includes(t.w);
const sign = (t, s) => !!t && t.t === 'sign' && t.s === s;
const named = (t) => !!t && (t.t === 'name' || (t.t === 'word' && !KEYWORD.has(t.w)));

function one(st, dialect, tell) {
  const first = st[0];
  if (first.t === 'word' && !START.includes(first.w)) { const m = near(first.w, START.slice(0, 20)); if (m) tell(first, `“${first.s}” is no command. Write ${m.toUpperCase()}.`); return; }
  // Brackets, and at each depth the order of the clauses.
  const ORDER = { from: 1, where: 2, group: 3, having: 4, order: 5, limit: 6 }, open = [], place = [{ rank: 0 }];
  let broken = false;
  st.forEach((t, k) => {
    const nxt = st[k + 1], prev = st[k - 1];
    if (sign(t, '(')) { open.push(t); place.push({ rank: 0 }); return; }
    if (sign(t, ')')) {
      if (sign(prev, ',')) tell(prev, 'The comma before ) is one too many.');
      if (!open.length) { if (!broken) tell(t, 'This ) closes nothing.'); broken = true; return; }
      open.pop(); place.pop();
      return;
    }
    if (sign(t, ',') && is(nxt, 'from', 'where', 'group', 'order', 'having') && !(is(nxt, 'group', 'order') && !is(st[k + 2], 'by'))) tell(t, `The comma before ${nxt.s.toUpperCase()} is one too many.`);
    if (sign(t, ',') && sign(nxt, ',')) tell(t, 'There are two commas with nothing between them.');
    if (st.body || t.t !== 'word') return;
    const p = place.at(-1);
    if (is(t, 'union', 'intersect', 'except', 'select', 'merge')) { p.rank = 0; p.select = t.w === 'select' || p.select; }
    let r = p.select ? ORDER[t.w] : 0;
    if (r && (t.w === 'group' || t.w === 'order') && !is(nxt, 'by')) { if (named(nxt) && !is(prev, 'as') && !sign(prev, '.') && r > p.rank && p.rank && st[k + 2]) tell(t, `Write ${t.s.toUpperCase()} BY.`); r = 0; }
    if (r && (sign(prev, '.') || is(prev, 'as', 'distinct') || sign(nxt, '.') || sign(nxt, '('))) r = t.w === 'from' && sign(nxt, '(') ? r : t.w === 'where' && sign(nxt, '(') ? r : 0;
    if (r) { if (r < p.rank && !(dialect === 'postgres' && r >= 5)) tell(t, `${t.s.toUpperCase()} stands too late. The order is SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT.`); p.rank = Math.max(p.rank, r); }
  });
  if (open.length) { tell(open.at(-1), 'This ( is never closed. A ) is missing.'); broken = true; }
  if (broken || st.body) return;
  const depth = []; { let d = 0; for (const t of st) { if (sign(t, ')')) d--; depth.push(d); if (sign(t, '(')) d++; } }
  const top = (w) => st.findIndex((t, k) => depth[k] === 0 && is(t, w));

  if (is(first, 'delete') || is(first, 'update')) {
    const table = st.slice(1, 4).find(named);
    if (is(first, 'update') && top('set') < 0) tell(first, 'UPDATE needs SET: UPDATE table SET column = value WHERE …');
    else if (top('where') < 0 && top('limit') < 0 && !(top('join') >= 0 || top('using') >= 0) && !(is(first, 'update') && top('from') > 0)) tell(first, `Careful: this ${first.w.toUpperCase()} has no WHERE and ${is(first, 'delete') ? 'empties the whole table' : 'changes every row of'}${table ? ` “${table.s}”` : ''}. Add WHERE …, if not all rows are meant.`);
  }
  let clause = '';
  const at0 = [''];
  st.forEach((t, k) => {
    const prev = st[k - 1], nxt = st[k + 1];
    if (sign(t, '(')) { at0.push(is(prev, 'values') ? 'values' : clause); return; }
    if (sign(t, ')')) { clause = at0.pop() || ''; return; }
    if (is(t, 'select', 'from', 'where', 'having', 'on', 'set', 'group', 'order', 'values', 'returning', 'when', 'default')) clause = t.w;
    if (t.t === 'sign' && /^(=|<>|!=)$/.test(t.s) && is(nxt, 'null') && /^(where|having|on|when)$/.test(clause)) tell(t, `Nothing is ever ${t.s} NULL. Write IS ${t.s === '=' ? '' : 'NOT '}NULL.`);
    if (is(t, 'null') && clause === 'where' && !is(prev, 'is', 'not') && named(prev)) tell(t, `Write ${prev.s} IS NULL.`);
    if (t.w && AGGREGATE.has(t.w) && sign(nxt, '(') && clause === 'where' && !sign(prev, '.') && !/^(min|max)$/.test(t.w)) tell(t, `${t.s.toUpperCase()}() cannot stand in WHERE. Put this condition into HAVING, after GROUP BY.`);
    if (dialect === 'mssql' && is(t, 'limit') && nxt?.t === 'number') tell(t, `SQL Server has no LIMIT. Write SELECT TOP ${nxt.s} …, or ORDER BY … OFFSET 0 ROWS FETCH NEXT ${nxt.s} ROWS ONLY.`);
    if (dialect && dialect !== 'mssql') {
      if (is(t, 'top') && is(prev, 'select', 'distinct') && (nxt?.t === 'number' || sign(nxt, '('))) tell(t, `TOP is only for SQL Server. Write LIMIT ${nxt.t === 'number' ? nxt.s : 'n'} at the end.`);
      if (is(t, 'getdate') && sign(nxt, '(')) tell(t, 'GETDATE() is only for SQL Server. Write CURRENT_TIMESTAMP.');
    }
    if (dialect && dialect !== 'postgres' && is(t, 'ilike')) tell(t, 'ILIKE is only for PostgreSQL. Write LIKE with LOWER(…) on both sides.');
    if (dialect && dialect !== 'mysql' && is(t, 'auto_increment')) tell(t, `AUTO_INCREMENT is only for MySQL. ${{ sqlite: 'INTEGER PRIMARY KEY counts by itself.', postgres: 'Write GENERATED ALWAYS AS IDENTITY.', mssql: 'Write IDENTITY(1,1).' }[dialect]}`);
    if ((dialect === 'mysql' || dialect === 'postgres') && is(t, 'autoincrement')) tell(t, `AUTOINCREMENT is only for SQLite. Write ${dialect === 'mysql' ? 'AUTO_INCREMENT' : 'GENERATED ALWAYS AS IDENTITY'}.`);
    if ((dialect === 'postgres' || dialect === 'mssql') && t.q === '`') tell(t, `Backticks are only for MySQL. Write ${dialect === 'postgres' ? `"${t.s}"` : `[${t.s}]`}.`);
    if (dialect === 'sqlite' && is(t, 'now') && sign(nxt, '(')) tell(t, 'SQLite has no NOW(). Write CURRENT_TIMESTAMP or datetime(\'now\').');
    if (dialect === 'postgres' && t.q === '"' && t.t === 'name' && sign(prev, '=') && /\s|@|^\d/.test(t.s)) tell(t, `In PostgreSQL " " stands around names. Write '${t.s}'.`);
    if (is(t, 'joins', 'form', 'wehre', 'were', 'whre', 'gruop', 'oder', 'odrer', 'selct') && k && depth[k] === 0 && named(nxt) && named(prev) && !is(prev, 'as') && !sign(nxt, '.')) tell(t, `“${t.s}” should probably be ${{ joins: 'JOIN', form: 'FROM', wehre: 'WHERE', were: 'WHERE', whre: 'WHERE', gruop: 'GROUP', oder: 'ORDER', odrer: 'ORDER', selct: 'SELECT' }[t.w]}.`);
  });
  if (is(first, 'insert', 'replace')) {
    const v = st.findIndex((t, k) => depth[k] === 0 && is(t, 'values', 'value')), from = st.findIndex((t) => sign(t, '('));
    const items = (a) => { let k = a + 1, d = 0, n = 1; for (; k < st.length; k++) { if (sign(st[k], '(')) d++; else if (sign(st[k], ')')) { if (!d--) break; } else if (sign(st[k], ',') && !d) n++; } return [k === a + 1 ? 0 : n, k]; };
    if (v > 0 && from > 0 && from < v) {
      const [cols] = items(from);
      for (let k = v + 1; k < st.length && sign(st[k], '('); k++) { const [n, e] = items(k); if (n !== cols) { tell(st[k], `There are ${cols} columns, but ${n} values.`); break; } k = e; if (!sign(st[k + 1], ',')) { if (sign(st[k + 1], '(')) tell(st[k + 1], 'A comma is missing between the rows.'); break; } k++; }
    }
  }
  if (!is(first, 'select', 'with', 'update', 'delete')) return;
  // x.column where nothing in the statement is called x.
  const names = new Set(['excluded', 'new', 'old', 'inserted', 'deleted', 'pg_catalog', 'information_schema', 'sys', 'dbo', 'public', 'main', 'temp', 'values']);
  st.forEach((t, k) => { if ((t.t === 'word' || t.t === 'name') && !sign(st[k + 1], '.')) names.add(t.s.toLowerCase()); });
  const told = new Set();
  st.forEach((t, k) => {
    const low = t.s.toLowerCase();
    if (!named(t) || !sign(st[k + 1], '.') || sign(st[k - 1], '.') || names.has(low) || told.has(low) || t.s[0] === '@') return;
    if (sign(st[k + 3], '.') || sign(st[k + 3], '(') || is(st[k - 1], 'from', 'join', 'update', 'into', 'using', 'as', 'table', 'delete') || sign(st[k - 1], '::') || sign(st[k - 1], ',')&& inFrom(st, k)) return;
    told.add(low);
    const m = near(low, [...names].filter((x) => x.length > 2));
    tell(t, `“${t.s}” is used, but no table or alias here is called so.${m ? ` Did you mean ${m}?` : ''}`);
  });
  // One SELECT after the other, at each depth.
  st.forEach((t, s) => {
    if (!is(t, 'select')) return;
    const d = depth[s], same = (k) => depth[k] === d;
    let end = s + 1;
    while (end < st.length && depth[end] >= d && !(same(end) && is(st[end], 'union', 'intersect', 'except'))) end++;
    const find = (w, from = s) => { for (let k = from; k < end; k++) if (same(k) && is(st[k], w) && !sign(st[k - 1], '.')) return k; return -1; };
    const from = find('from'), group = st.findIndex((x, k) => k > s && k < end && same(k) && is(x, 'group') && is(st[k + 1], 'by'));
    if (from < 0) return;
    const items = [[]];
    for (let k = s + 1; k < from; k++) { if (same(k) && sign(st[k], ',')) items.push([]); else items.at(-1).push(k); }
    for (const it of items) {
      const l = it.filter((k) => same(k)).map((k) => st[k]);
      for (let k = 0; k + 2 < l.length; k++) if (l.length === it.length && named(l[k]) && named(l[k + 1]) && named(l[k + 2]) && !sign(l[k - 1], '.')) { tell(l[k + 1], `A comma is missing between “${l[k].s}” and “${l[k + 1].s}”.`); break; }
    }
    const isAgg = (it) => it.some((k) => st[k].w && AGGREGATE.has(st[k].w) && sign(st[k + 1], '('));
    const window = (it) => it.some((k) => is(st[k], 'over')), nested = (it) => it.some((k) => is(st[k], 'select'));
    const bare = (it) => { const l = it.map((k) => st[k]); const a = l.findIndex((x) => is(x, 'as')), c = a >= 0 ? l.slice(0, a) : l; if (c.length === 3 && named(c[0]) && sign(c[1], '.') && named(c[2])) return c[2]; if (c.length === 1 && named(c[0]) || (c.length === 2 && named(c[0]) && named(c[1]))) return c[0]; return null; };
    if (is(st[s + 1], 'distinct', 'top', 'all')) return;
    const aggs = items.filter((it) => isAgg(it) && !window(it) && !nested(it));
    if (!aggs.length) return;
    const onlyMinMax = aggs.every((it) => it.every((k) => !st[k].w || !AGGREGATE.has(st[k].w) || /^(min|max)$/.test(st[k].w)));
    const lone = items.map(bare).filter(Boolean);
    if (group < 0) { if (lone.length && !(onlyMinMax && dialect !== 'postgres' && dialect !== 'mssql') && !lone[0].s.startsWith('@')) tell(lone[0], `“${lone[0].s}” stands beside ${st[aggs[0].find((k) => st[k].w && AGGREGATE.has(st[k].w))].s.toUpperCase()}(), so a GROUP BY ${lone.map((x) => x.s).join(', ')} is missing.`); return; }
    if (!['postgres', 'mssql', ''].includes(dialect)) return;
    const by = [];
    for (let k = group + 2; k < end && !(same(k) && is(st[k], 'having', 'order', 'limit', 'window', 'offset', 'fetch')); k++) by.push(st[k]);
    // By a key everything else of its row is allowed, and a number or an alias may stand there as well.
    if (by.some((x) => x.t === 'number' || /(^|_)(id|key|uuid|code)$/i.test(x.s) || is(x, 'rollup', 'cube', 'grouping', 'all'))) return;
    const has = new Set(by.map((x) => x.s.toLowerCase()));
    const miss = items.map((it) => { const c = bare(it), al = st[it.at(-1)]; return c && !has.has(c.s.toLowerCase()) && !has.has(al.s.toLowerCase()) ? c : null; }).find(Boolean);
    if (miss) tell(miss, `“${miss.s}” is neither in GROUP BY nor counted together. Add it to GROUP BY, or use MAX(${miss.s}).`);
  });
  // Joins without their condition.
  const joins = new Map();
  st.forEach((t, k) => {
    const d = depth[k], j = joins.get(d) || [];
    if (is(t, 'join') && !is(st[k - 1], 'cross', 'natural') && !is(st[k - 2], 'natural') && !is(st[k - 3], 'natural') && !is(st[k + 1], 'lateral', 'unnest', 'json_table')) joins.set(d, [...j, t]);
    else if (is(t, 'on', 'using') && j.length) joins.set(d, j.slice(0, -1));
    else if (is(t, 'where', 'group', 'order', 'union', 'limit', 'set') || (sign(t, ')') && joins.get(d + 1)?.length)) for (const e of sign(t, ')') ? [d + 1] : [d]) { if (joins.get(e)?.length) tell(joins.get(e)[0], 'This JOIN has no ON, so each row is put beside each other row. Add ON a.id = b.a_id.'); joins.set(e, []); }
  });
  for (const j of joins.values()) if (j.length) tell(j[0], 'This JOIN has no ON, so each row is put beside each other row. Add ON a.id = b.a_id.');
}
/** Whether a comma belongs to a list of tables. */
function inFrom(st, k) { let d = 0; for (let i = k - 1; i >= 0; i--) { if (sign(st[i], ')')) d++; else if (sign(st[i], '(')) { if (!d--) return false; } else if (!d && is(st[i], 'from')) return true; else if (!d && is(st[i], 'select', 'where', 'on', 'by', 'set')) return false; } return false; }

/** @param opts { dialect: 'sqlite' | 'postgres' | 'mysql' | 'mssql' } — guessed when it is not said */
function check(text, { dialect = '' } = {}) {
  const sql = String(text), kind = DIALECT[dialect.toLowerCase()] || dialect.toLowerCase() || guess(sql), line = liner(sql);
  if (/\{\{|\{%/.test(sql)) return [];
  const clean = sql.replace(/^[ \t]*(\\\w.*|\.(?!\d)\w+.*|DELIMITER\b.*)$/gim, (m) => m.replace(/[^\n]/g, ' ')); // commands of the shells
  const { list, bad } = tokens(clean, kind), found = [];
  const tell = (t, what) => found.push({ pos: t.pos, what });
  if (!/^[ \t]*DELIMITER\b/im.test(sql)) for (const st of statements(list)) one(st, kind, tell);
  const out = [...found.filter((f) => !bad.length || f.pos < bad[0].pos - 200), ...bad].sort((a, b) => a.pos - b.pos).map((f) => at(line(f.pos), f.what));
  if (kind === 'sqlite' && !out.some((o) => !/Careful:/.test(o))) { const t = tryOut(sql); if (t.error && /^\s*create\s/im.test(sql)) out.push(at(t.line || 1, `SQLite says: ${t.error}`)); }
  return out;
}

let sqlite;
function builtIn() {
  if (sqlite !== undefined) return sqlite;
  const { emitWarning } = process;
  try { process.emitWarning = () => {}; sqlite = require('node:sqlite').DatabaseSync; } catch { sqlite = null; } finally { process.emitWarning = emitWarning; } // it would warn each user that it is new
  return sqlite;
}
const FORBIDDEN = /\b(attach|detach|vacuum|load_extension|writefile|readfile|zeroblob|randomblob|fts3_tokenizer|temp_store_directory|data_store_directory)\b/i;

/**
 * Really runs statements in a database that only lives in memory. Nothing in them can reach a file.
 * @returns { error, line, rows: rows of the last query } or { skipped: why }
 */
function tryOut(sql, { rows: most = 50 } = {}) {
  const Database = builtIn();
  if (!Database) return { skipped: 'SQLite is not built in here.' };
  const text = String(sql), { list, bad } = tokens(text, 'sqlite');
  if (bad.length) return { error: bad[0].what, line: liner(text)(bad[0].pos) };
  if (list.some((t) => t.t !== 'text' && FORBIDDEN.test(t.s)) || text.length > 300000) return { skipped: 'It holds a command that is not tried out.' };
  const line = liner(text), all = statements(list);
  let db, rows = [], where = 1;
  try {
    try { db = new Database(':memory:', { allowExtension: false }); } catch { db = new Database(':memory:'); }
    for (let k = 0; k < all.length; k++) {
      const st = all[k], from = st[0].pos, end = all[k + 1]?.[0].pos ?? text.length, code = text.slice(from, end);
      where = line(from);
      if (is(st[0], 'pragma') && !/^pragma\s+(foreign_keys|user_version|table_info|table_xinfo|index_list|index_info|foreign_key_list|foreign_key_check|integrity_check|encoding|synchronous|journal_mode)\b/i.test(code)) continue;
      // What counts up without an end would stop Bob himself, so it is only read and not run.
      const long = st.some((t) => is(t, 'recursive', 'generate_series')) || st.filter((t) => is(t, 'join')).length > 6 || (is(st[0], 'with') && !/\bnot\s+materialized\b/i.test(code) && /\bunion\b/i.test(code));
      if (is(st[0], 'select', 'with', 'values', 'explain') || long || st.some((t) => is(t, 'returning'))) {
        const q = db.prepare(code), bound = /[?]|[:@$][a-z_]\w*/i.test(code.replace(/'(?:[^']|'')*'/g, ''));
        if (!long && !bound) rows = q.all().slice(0, most);
      } else if (/[?]|[:@$][a-z_]\w*/i.test(code.replace(/'(?:[^']|'')*'|--.*/g, '')) && !is(st[0], 'create')) db.prepare(code);
      else db.exec(code);
    }
    return { rows };
  } catch (e) {
    const word = /near "([^"]+)"/.exec(e.message)?.[1], st = all.find((x) => line(x[0].pos) === where), t = word && st?.find((x) => x.s === word);
    return { error: `${e.message[0].toUpperCase()}${e.message.slice(1)}.`.replace(/\.\.$/, '.'), line: t ? line(t.pos) : where };
  } finally { try { db?.close(); } catch {} }
}

module.exports = { check, tryOut, guess, tokens, statements };
