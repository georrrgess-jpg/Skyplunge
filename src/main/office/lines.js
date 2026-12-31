'use strict';
// The table on a sheet, found by what stands in it and never by the cell that somebody has clicked, and rows that are
// put at its end. `tablesIn` works on plain cells, so that ../rules/sheet.js finds the same table in a closed file.
// `jobs(tools)` gives ./excel.js its jobs `lines`, `append` and `goto`, and what it takes to undo the second one.
const { createHash } = require('node:crypto');
const { ComError } = require('./com-error');
const { isTotal } = require('./neat');
const { roleOf } = require('../carry-over/labels');

const KNOWN = 5000, WIDE = 40, LOOKED = 60, TOP = 60, STEP = 500; // rows, columns of a table and of a sheet, rows at the top, rows read at once
const GAP = 5; // that many empty rows do not end a list, as long as it goes on in the same way
const TOTAL = /^(?:∑|σ|(?:grand |sub|gesamt|zwischen|end)?(?:total(?:e|es|en|s)?|totaal|totaux|summe|suma|somma|somme|saldo|balance)\b|insgesamt|gesamtbetrag|(?:grand|net|overall|sum) total)[\s:.)]*(?:\p{L}+ ?){0,3}[:.]?\s*$/iu;
const SUM = /^=(?:SUM|SUBTOTAL|AVERAGE)\((?:\d+,)?\$?([A-Z]{1,3})\$?\d+:\$?\1\$?\d+\)$/i;
const DATA = /^[-+(]?\s?[$€£]?\s?\d[\d.,' ]*\s?(?:[%$€£)]|[A-Z]{3})?$|^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|@\w|^https?:/;

const blank = (v) => v === null || v === undefined || v === '';
const isFormula = (f) => typeof f === 'string' && f.startsWith('=');
const sort = (v) => (v?.date ? 'date' : typeof v === 'string' && DATA.test(v.trim()) ? 'data' : typeof v);

/**
 * @param values, formulas rows of cells: a text, a number, a yes or { date }; what is a formula begins with "="
 * @returns [{ top: the row of headings or -1, first, last: of what is filled in (last < first when nothing is), left, right,
 *   foot: the next row with something in it, or -1, total: whether that is a sum, ready: rows after the last one that wait
 *   with nothing but formulas in them, room: rows that can be filled before something has to move, weak }], counted from nought
 */
function tablesIn(values, formulas = []) {
  const wide = Math.max(0, ...values.map((r) => r.length)), out = [];
  const f = (i, j) => isFormula(formulas[i]?.[j]), has = (i, j) => !blank(values[i]?.[j]) && !f(i, j), any = (i, j) => has(i, j) || f(i, j);
  const blocks = [];
  for (let j = 0; j < wide; j++) if (values.some((_, i) => any(i, j))) blocks.at(-1)?.[1] === j - 1 ? (blocks.at(-1)[1] = j) : blocks.push([j, j]);
  for (const [a, z] of blocks) {
    const cols = Array.from({ length: z - a + 1 }, (_, i) => a + i), kind = values.map((_, i) => (cols.some((j) => has(i, j)) ? 'data' : cols.some((j) => f(i, j)) ? 'bare' : ''));
    const row = (i) => cols.map((j) => values[i]?.[j]), sums = (i) => cols.map((j) => formulas[i]?.[j] ?? ''), count = (i) => cols.filter((j) => any(i, j)).length;
    const alike = (i, k) => { const both = cols.filter((j) => any(i, j) && any(k, j)); return both.length >= Math.ceil(Math.max(count(i), 1) / 2) && both.every((j) => sort(values[i][j]) === sort(values[k][j])); };
    const headAt = (i) => {
      const cells = row(i), filled = cells.filter((v) => !blank(v)), under = [];
      if (kind[i] !== 'data' || cols.some((j) => f(i, j)) || filled.some((v) => typeof v !== 'string' || v.trim().length > 60 || DATA.test(v.trim())) || new Set(filled.map((v) => v.trim().toLowerCase())).size < filled.length) return false;
      for (let k = i + 1; k < values.length && under.length < 8 && k < i + 14; k++) if (kind[k]) under.push(k);
      const next = under.length ? Math.max(...under.map(count)) : 0, named = filled.filter((v) => roleOf(v).role).length;
      if (filled.length < Math.max(cols.length > 1 ? 2 : 1, Math.ceil(next * 0.6))) return false;
      if (!under.length) return named > 0 || (filled.length > 1 && kind.filter(Boolean).length === 1); // a list that has only its headings yet
      if (named * 2 >= filled.length) return named > 1 || cols.length === 1 || !under.every((k) => alike(i, k)) || filled.length === cells.length;
      // Words above figures, days or addresses.
      return cols.some((j) => has(i, j) && under.length && under.filter((k) => any(k, j) && sort(values[k][j]) !== 'string').length * 2 > under.length);
    };
    const totalAt = (i, before) => {
      const cells = row(i), forms = sums(i), adds = forms.some((x) => SUM.test(String(x)));
      if (cells.some((v, j) => v?.date && !isFormula(forms[j]))) return false; // a day of its own: an entry
      if (adds) return !cells.some((v, j) => typeof v === 'number' && !isFormula(forms[j])) || TOTAL.test(String(cells.find((v) => !blank(v)) ?? '').trim());
      const first = String(cells.find((v) => !blank(v)) ?? '').trim();
      if (!TOTAL.test(first) && !isTotal([first], [])) return false;
      // A firm may be called Total. Its row is as full as the others.
      if (cols.length < 3 && first.split(/\s+/).length > 1 && kind[i + 1] === 'data' && alike(i, i + 1)) return false; // it goes on as before
      return cols.length < 3 || before < 0 || cols.some((j) => any(before, j) && !any(i, j)) || forms.some(isFormula);
    };
    /** "As of 3 May" under a list of days and sums is no entry. */
    const note = (i, sample) => sample >= 0 && count(sample) > 2 && count(i) === 1 && typeof row(i).find((v) => !blank(v)) === 'string' && sort(row(i).find((v) => !blank(v))) === 'string' && cols.some((j) => has(i, j) && any(sample, j) && sort(values[sample][j]) !== 'string');
    for (let i = 0; i < values.length; ) {
      if (kind[i] !== 'data') { i++; continue; }
      let top = -1, end = i;
      while (kind[end] === 'data') end++;
      for (let k = i; k < Math.min(end, i + 6) && top < 0; k++) if (headAt(k)) top = k;
      // What only stands there by itself, such as a title, begins no table.
      if (top < 0 && (cols.length < 2 ? end - i < 2 : end - i < 2 || Math.max(count(i), count(i + 1)) < 2)) { i = end; continue; }
      const first = top < 0 ? i : top + 1;
      let last = first - 1, foot = -1, total = false, none = 0, k = first;
      const next = (from) => { for (let n = from; n < values.length; n++) if (kind[n] && !(kind[n] === 'bare' && !totalAt(n, last))) return n; return -1; };
      for (; k < values.length; k++) {
        if (!kind[k]) { none++; continue; }
        const mine = totalAt(k, last >= first ? last : -1);
        if (kind[k] === 'bare' && !mine) { none = 0; continue; } // rows that were made ready: their formulas wait for an entry
        if (mine) {
          const on = next(k + 1);
          if (last >= first && on > 0 && on - k <= 1 && !totalAt(on, last) && alike(last, on)) { last = on; k = on; none = 0; continue; } // one of several sums within the list
          [foot, total] = [k, true];
          break;
        }
        if (last >= first && ((none && (none > GAP || headAt(k) || !alike(last, k))) || note(k, last))) { foot = k; break; }
        if (last < first && top >= 0 && none > GAP) { foot = k; break; }
        last = k;
        none = 0;
      }
      const inUse = [top, first, Math.max(first, last)].filter((n) => n >= 0), span = foot < 0 ? Infinity : foot - Math.max(last, first - 1) - 1, from = Math.max(last, first - 1) + 1;
      let ready = 0;
      while (kind[from + ready] === 'bare' && from + ready !== foot) ready++;
      const used = cols.filter((j) => inUse.some((n) => any(n, j)) || values.slice(first, last + 1).some((_, n) => any(first + n, j)));
      out.push({ top, first, last, left: used[0], right: used.at(-1), foot, total, ready, room: span === Infinity || ready === span ? span : Math.max(ready, span - 1), weak: cols.length < 2 || (top < 0 && last - first < 1) });
      i = foot > 0 ? foot + (total ? 1 : 0) : values.length;
      if (foot < 0) break;
    }
  }
  return out;
}
/** The one that is meant when nobody says which: with headings, and the longest. */
const best = (all) => [...all].sort((a, b) => !!a.weak - !!b.weak || (a.top < 0) - (b.top < 0) || (b.last - b.first) * (b.right - b.left + 1) - (a.last - a.first) * (a.right - a.left + 1))[0] || null;
const plain = (s) => String(s ?? '').replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase();
const sameHeads = (a, b) => a.length === b.length && a.every((h, i) => plain(h) === plain(b[i]));
/** Columns that a sheet works out by itself: most of the last rows have a formula there that looks at other cells. "=12+5" is a sum that somebody typed. */
const worked = (rows, w) => Array.from({ length: w }, (_, j) => { const f = rows.slice(-12).map((r) => r[j]).filter((x) => !blank(x)); return f.length > 0 && f.filter((x) => isFormula(x) && /[A-Z]{1,3}\$?\d|\[/i.test(x)).length * 2 >= f.length; });

const MONTHS = /^(?:jan|feb|fev|fév|mar|mär|maa|apr|avr|abr|may|mai|mag|maj|mei|jun|jui|giu|jul|lug|aug|aou|aoû|ago|sep|set|oct|okt|out|ott|nov|dec|dez|déc|dic|ene|gen)/i;
/** A text as it is written into a cell so that it stays one: "1/2" would become a day, "=1" be worked out, 0042 lose its noughts. */
function safe(v, format = '') {
  const s = String(v);
  if (/^\s*[=+\-@']/.test(s)) return `'${s}`;
  if (format === '@') return s;
  return /^\s*(?:true|false|wahr|falsch|vrai|faux|verdadero|falso|vero|waar|onwaar)\s*$/i.test(s) || (/\d/.test(s) && (/^\s*[\d.,(#$€£%]/.test(s) || (MONTHS.test(s.trim()) && s.length < 24))) ? `'${s}` : s;
}

function jobs(tools) {
  const { used, sheetOf, grid, formulas, setFormulas, size, address, quoted, letters, number, plainCells, quietly, show } = tools;
  const DOWNWARDS = -4121, UPWARDS = -4162, LOOKS_ONLY = 3;

  /** A sheet with looks far below its last entry says that all of it is in use. */
  function filledTo(sheet, all, rows) {
    if (rows <= KNOWN + TOP) return rows;
    const cell = quietly(() => sheet.get('Cells').get('Find', '*', undefined, -4123, 2, 1, 2)); // xlFormulas, xlPart, xlByRows, xlPrevious
    return cell ? Math.max(1, Math.min(rows, cell.get('Row') - all.get('Row') + 1)) : rows;
  }

  function read(ctx, name) {
    const sheet = sheetOf(ctx.doc, name), all = used(sheet), top = all.get('Row'), left = all.get('Column'), [h, wide] = size(all), rows = filledTo(sheet, all, h), w = Math.min(wide, LOOKED);
    const values = [], f = [], at = [];
    const take = (from, to) => {
      for (let i = from; i < to; i += STEP) {
        const n = Math.min(STEP, to - i), r = sheet.get('Range', `${letters(left)}${top + i}`).get('Resize', n, w);
        values.push(...grid(r.get('Value')));
        f.push(...formulas(r));
        for (let k = 0; k < n; k++) at.push(top + i + k);
      }
    };
    if (rows <= KNOWN + TOP) take(0, rows);
    else take(0, TOP), take(rows - KNOWN, rows);
    return { sheet, values, f, at, left, more: rows > KNOWN + TOP };
  }

  /** Tables that were made as such in Excel say themselves where they end. */
  function made(it) {
    const { sheet, values, f, at, left } = it, lists = quietly(() => sheet.get('ListObjects')), out = [];
    for (let i = 1, n = Math.min(lists?.get('Count') || 0, 30); i <= n; i++) {
      const list = lists.get('Item', i), r = list.get('Range'), [h, w] = size(r), top = at.indexOf(r.get('Row')), c = r.get('Column') - left;
      if (top < 0 || c < 0) continue;
      const sum = quietly(() => list.get('ShowTotals')) === true, end = r.get('Row') + h - 1 - (sum ? 1 : 0), first = top + 1, mine = (k) => values[k].slice(c, c + w).some((v, j) => !blank(v) && !isFormula(f[k][c + j]));
      let last = at.findLastIndex((x) => x <= end);
      const stop = last;
      while (last >= first && !mine(last)) last--;
      let ready = 0;
      while (last + 1 + ready <= stop && f[last + 1 + ready].slice(c, c + w).some(isFormula)) ready++;
      out.push({ top, first, last, left: c, right: c + w - 1, foot: -1, total: false, ready, room: stop - last, list, name: list.get('Name'), foots: sum ? end + 1 : 0 });
    }
    return out;
  }

  /** @param at a cell of the table  @param heads what must stand over it */
  function find(ctx, name, at = '', heads = null) {
    const it = read(ctx, name), lists = made(it), apart = (t) => !lists.some((l) => t.left <= l.right && t.right >= l.left && t.first <= Math.max(l.last, l.first) && Math.max(t.last, t.first) >= l.top);
    let all = [...lists, ...tablesIn(it.values, it.f).filter(apart)];
    const headsOf = (t) => (t.top < 0 ? Array(Math.min(WIDE, t.right - t.left + 1)).fill('') : it.values[t.top].slice(t.left, Math.min(t.right + 1, t.left + WIDE)).map(show));
    if (heads) all = all.filter((t) => sameHeads(headsOf(t), heads));
    const holds = (t, r, c) => { const from = it.at[Math.max(0, t.top < 0 ? t.first : t.top)], to = t.foot < 0 ? Infinity : it.at[t.foot]; return c >= it.left + t.left && c <= it.left + t.right && r >= from && r <= to; };
    const cell = /^\$?([A-Z]{1,3})\$?(\d+)/i.exec(at), said = cell && all.filter((t) => holds(t, Number(cell[2]), number(cell[1])));
    let table = said?.length ? best(said) : at && !heads ? null : best(all);
    if (!said?.length && all.filter((t) => !t.weak).length > 1) {
      // Several of them: only then the cell in use helps to tell which one is meant.
      const here = quietly(() => (ctx.doc.get('ActiveSheet.Name') === it.sheet.get('Name') ? ctx.win?.get('ActiveCell') || (ctx.app.get('ActiveWorkbook.Name') === ctx.doc.get('Name') ? ctx.app.get('ActiveCell') : null) : null));
      if (here) table = all.find((t) => holds(t, here.get('Row'), here.get('Column'))) || table;
    }
    if (!table) return { ...it, table: null };
    const w = Math.min(WIDE, table.right - table.left + 1), body = (g) => g.slice(table.first, table.last + 1).map((r) => r.slice(table.left, table.left + w)), form = body(it.f);
    const f = worked([...form, ...it.f.slice(table.last + 1, table.last + 1 + Math.min(table.ready, 3)).map((r) => r.slice(table.left, table.left + w))], w);
    // What Excel works out changes by itself; only what somebody has typed tells that the table is another one now.
    const stamp = createHash('sha1').update(JSON.stringify([table.name || '', headsOf(table), it.at[table.last] ?? 0, table.foot < 0 ? 0 : it.at[table.foot] - it.at[Math.max(0, table.last)], form.map((r) => r.map((x) => (isFormula(x) ? '=' : x)))])).digest('hex').slice(0, 20);
    return { ...it, table, w, heads: headsOf(table), works: f, stamp, others: all.filter((t) => t !== table && !t.weak).length };
  }
  const columnAt = (it, j) => letters(it.left + it.table.left + j);
  /** The row on the sheet after which the next entry goes. */
  const lastRow = (it) => it.at[Math.max(it.table.last, it.table.first - 1)] ?? it.at[0] - 1;

  const cellOf = (v) => (v?.date ? (/^18(?:99|00)-/.test(v.date) ? /\d\d:\d\d/.exec(v.date)?.[0] || '' : { date: v.date }) : v?.error || typeof v === 'boolean' ? show(v) : v ?? '');

  function lines(ctx, { sheet = '', at = '' } = {}) {
    const it = find(ctx, sheet, at), { table: t } = it;
    if (!t) return { sheet: it.sheet.get('Name'), table: '', at: '', heads: [], rows: [], formats: [], formulas: [], total: 0, next: 0, more: false, others: 0, stamp: '' };
    const rows = [], last = lastRow(it), end = Math.max(last, it.at[Math.max(t.top, 0)]);
    for (let i = t.first; i <= t.last; i++) if (it.values[i].slice(t.left, t.left + it.w).some((v) => !blank(v))) rows.push({ n: it.at[i], cells: it.values[i].slice(t.left, t.left + it.w).map(cellOf) });
    const like = it.sheet.get('Range', `${columnAt(it, 0)}${rows.length ? last : last + 1}`).get('Resize', 1, it.w), formats = Array.from({ length: it.w }, (_, j) => like.get('Cells').get('Item', 1, j + 1).get('NumberFormat') || '');
    return {
      sheet: it.sheet.get('Name'), table: t.name || '', at: `${columnAt(it, 0)}${it.at[Math.max(0, t.top < 0 ? t.first : t.top)]}:${columnAt(it, it.w - 1)}${end}`, heads: it.heads, rows: rows.slice(-KNOWN), formats, formulas: it.works,
      total: t.total ? it.at[t.foot] : t.foots || 0, next: last + 1, more: it.more, others: it.others, stamp: it.stamp, ...(quietly(() => it.sheet.get('ProtectContents')) === true && { locked: true }), ...(quietly(() => it.sheet.get('FilterMode')) === true && { filtered: true }),
    };
  }

  const RANGE = /(?<![!\w'\]$])(\$?([A-Z]{1,3})\$?)(\d+)(:\$?\2\$?)(\d+)(?![\d(])/gi;
  /** Sums under and over the table that went as far as its last row go as far as the new one. */
  function reach(it, from, to, moved) {
    const { sheet, table: t, at } = it, out = [], left = it.left + t.left, w = it.w, head = at[Math.max(0, t.top < 0 ? t.first : t.top)], first = at[0];
    const rows = [...Array.from({ length: Math.min(12, head - first) }, (_, i) => head - 1 - i), ...(t.foot < 0 && !t.foots ? [] : Array.from({ length: 4 }, (_, i) => (t.foot < 0 ? t.foots : at[t.foot]) + moved + i))];
    for (const n of rows.filter((x) => x > 0)) {
      const r = sheet.get('Range', `${letters(left)}${n}`).get('Resize', 1, w), f = formulas(r)[0];
      f.forEach((x, j) => {
        if (!isFormula(x)) return;
        const next = x.replace(RANGE, (all, a, col, b, mid, z) => (number(col) >= left && number(col) < left + w && +b >= head && +b <= from + 1 && +z >= from && +z < to ? `${a}${b}${mid}${to}` : all));
        if (next === x) return;
        const cell = `${letters(left + j)}${n}`;
        setFormulas(sheet.get('Range', cell), [[next]]);
        out.push({ cell, from: x, to: next });
      });
    }
    return out;
  }

  /** @param rows cells in the order of `heads`: a text, a number, { date: 'YYYY-MM-DD' }, { time: 'HH:MM' } or nothing  @param stamp from `lines`, when nothing may have changed since */
  function append(ctx, { sheet: name = '', at = '', heads, rows, stamp = '' }) {
    const it = find(ctx, name, at, heads), { table: t, sheet, w } = it;
    if (!t || (stamp && stamp !== it.stamp)) throw new ComError('changed', `the table in “${ctx.doc.get('Name')}” is not the same any more`);
    if (rows.length > 200 || rows.some((r) => r.length > w)) throw new ComError('nothing', 'that is too much for this table');
    const from = lastRow(it), m = rows.length, fill = Math.min(m, t.room), more = m - fill, col = columnAt(it, 0), block = () => sheet.get('Range', `${col}${from + 1}`).get('Resize', m, w), body = t.last >= t.first;
    if (more && !t.list && quietly(() => sheet.get('FilterMode')) === true) throw new ComError('nothing', 'some rows are hidden by a filter; show them all first');
    const spot = sheet.get('Range', `${col}${from + 1 + fill}`).get('Resize', Math.max(1, more), w);
    if (more && !t.list && !plainCells(spot)) throw new ComError('nothing', 'what stands under the table can’t be moved');
    const had = fill ? formulas(sheet.get('Range', `${col}${from + 1}`).get('Resize', fill, w)) : [], ready = Math.min(t.ready, fill);
    const up = body ? sheet.get('Range', `${col}${from}`).get('Resize', 1, w) : null, own = up ? grid(up.get('FormulaR1C1'))[0] : [], formats = Array.from({ length: w }, (_, j) => up?.get('Cells').get('Item', 1, j + 1).get('NumberFormat') || '');
    const carry = it.works.map((yes, j) => (yes && isFormula(own[j]) ? own[j] : '')), added = [];
    let inserted = false, touched = false;
    try {
      if (more && t.list) for (let i = 0; i < more; i++) added.push(t.list.get('ListRows').get('Add', undefined, true).get('Index'));
      else if (more) spot.get('Insert', DOWNWARDS, body || fill ? 0 : 1), (inserted = true);
      const r = block();
      touched = true;
      if (up && fill > ready && !t.list) quietly(() => up.get('AutoFill', up.get('Resize', 1 + fill, w), LOOKS_ONLY));
      const texts = [];
      setFormulas(r, rows.map((cells, i) => Array.from({ length: w }, (_, j) => {
        const v = cells[j];
        if (i < ready && isFormula(had[i][j])) return had[i][j];
        if (blank(v) || carry[j]) return '';
        if (typeof v === 'string') texts.push([i, j, v]);
        return v.date || v.time ? v.date || v.time : typeof v === 'number' ? v : safe(v, formats[j]);
      })));
      if (m > ready) carry.forEach((f, j) => f && r.get('Cells').get('Item', ready + 1, j + 1).get('Resize', m - ready, 1).set('FormulaR1C1', f));
      // A day brings its own look along; it gets that of the days above it.
      for (let j = 0; j < w; j++) if (formats[j] && !/^(?:general|@)$/i.test(formats[j]) && rows.some((c) => c[j]?.date)) r.get('Columns').get('Item', j + 1).set('NumberFormat', formats[j]);
      const seen = grid(r.get('Value'));
      for (const [i, j, v] of texts) if (typeof seen[i][j] !== 'string' || seen[i][j] !== v) { const c = r.get('Cells').get('Item', i + 1, j + 1); c.set('NumberFormat', '@'); setFormulas(c, [[v]]); } // Excel took it for something else
    } catch (e) {
      ctx.com.tidy(() => {
        if (inserted) sheet.get('Range', `${col}${from + 1 + fill}`).get('Resize', more, w).get('Delete', UPWARDS);
        for (const n of added.reverse()) t.list.get('ListRows').get('Item', n).get('Delete');
        if (touched && fill) setFormulas(sheet.get('Range', `${col}${from + 1}`).get('Resize', fill, w), had);
      });
      throw /protected|read-only/i.test(e.message) ? new ComError('protected', 'the sheet is protected') : e;
    }
    const sums = quietly(() => reach(it, from, from + m, inserted || t.list ? more : 0)) || [], now = block(), after = formulas(now);
    const step = {
      kind: 'lines', at: `${quoted(sheet.get('Name'))}!`, left: it.left + t.left, w, table: t.name || '', sums,
      rows: after.map((f, i) => ({ n: from + 1 + i, how: i >= fill ? (t.list ? 'list' : 'insert') : i < ready || t.foot >= 0 || t.list ? 'fill' : 'below', after: f, ...(i < ready && { was: had[i] }) })),
      args: { sheet: sheet.get('Name'), at: `${col}${it.at[Math.max(0, t.top < 0 ? t.first : t.top)]}`, heads, rows },
    };
    return { sheet: sheet.get('Name'), at: step.rows.map((r) => r.n), rows: grid(now.get('Value')).map((cells, i) => ({ n: from + 1 + i, cells: cells.map(cellOf) })), carried: carry.filter(Boolean).length, sums: sums.length, undo: step };
  }

  /** @param only the numbers of the rows that go, when not all of them do */
  function undo(ctx, { step, redo }) {
    if (redo) {
      const it = find(ctx, step.args.sheet, step.args.at, step.args.heads);
      if (!it.table) throw new ComError('nothing', `the table in “${ctx.doc.get('Name')}” is not there any more`);
      append(ctx, step.args);
      return { done: true };
    }
    const name = /^(?:'((?:[^']|'')+)'|([^!']+))!$/.exec(step.at), sheet = sheetOf(ctx.doc, name[1]?.replace(/''/g, "'") || name[2]), col = letters(step.left), line = (n) => sheet.get('Range', `${col}${n}`).get('Resize', 1, step.w);
    const all = used(sheet), end = all.get('Row') + all.get('Rows.Count') - 1, start = all.get('Row');
    const typed = (f) => f.map((x) => (isFormula(x) ? '=' : String(x ?? ''))), same = (a, b) => a.every((x, j) => x === b[j]), filled = (a) => a.filter((x) => x && x !== '=').length;
    const near = Math.max(start, Math.min(...step.rows.map((r) => r.n)) - 1500), grid2 = end >= near ? formulas(sheet.get('Range', `${col}${near}`).get('Resize', Math.min(3000, end - near + 1), step.w)).map(typed) : [], at = (n) => grid2[n - near] || Array(step.w).fill('');
    const gone = new Set(), out = [], left = [];
    for (const r of [...step.rows].reverse()) {
      const mine = typed(r.after);
      let n = same(at(r.n), mine) && !gone.has(r.n) ? r.n : 0;
      if (!n) {
        // Sorted or moved since: it is found again by what stands in it, when there is only one like it.
        const there = grid2.map((x, i) => near + i).filter((x) => !gone.has(x) && same(at(x), mine));
        if (there.length === 1 && filled(mine) > 1) [n] = there;
      }
      if (n) gone.add(n), out.push({ ...r, n, moved: n !== r.n });
      // One that is not there at all has been taken out already; one that is still partly the same has been changed.
      else if (at(r.n).filter((x, j) => x && x !== '=' && x === mine[j]).length * 2 >= Math.max(1, filled(mine))) left.push(r.n);
    }
    for (const s of step.sums) if (out.length === step.rows.length) quietly(() => { const c = sheet.get('Range', s.cell); if (String(formulas(c)[0][0]) === s.to) setFormulas(c, [[s.from]]); });
    out.sort((a, b) => b.n - a.n);
    const list = step.table ? quietly(() => sheet.get('ListObjects').get('Item', step.table)) : null;
    for (const r of out) {
      const spot = line(r.n), under = at(r.n + 1).some((x, j) => x && !out.some((o) => o.n === r.n + 1) && j >= 0);
      if (list && r.how === 'list') list.get('ListRows').get('Item', r.n - list.get('Range.Row')).get('Delete');
      else if (r.how === 'insert' || (r.how === 'below' && (under || r.moved || !grid2.slice(r.n + 1 - near).some((x, i) => x.some(Boolean) && !out.some((o) => o.n === r.n + 1 + i))))) spot.get('Delete', UPWARDS);
      else setFormulas(spot, [r.was || Array(step.w).fill('')]);
    }
    if (left.length) {
      const which = left.length === 1 ? `row ${left[0]} of “${ctx.doc.get('Name')}” has` : `rows ${left.sort((a, b) => a - b).slice(0, 6).join(', ')} of “${ctx.doc.get('Name')}” have`;
      const why = `${which} been changed since, so I left ${left.length === 1 ? 'it' : 'them'}`;
      if (!out.length) throw new ComError('nothing', why);
      return { done: true, stays: why, note: `the other ${out.length === 1 ? 'row is' : `${out.length} rows are`} out of “${ctx.doc.get('Name')}” again` };
    }
    return { done: true };
  }

  /** The row comes into view with its cells selected. Nothing is written. */
  function goto(ctx, { sheet: name = '', at, w = 1 }) {
    const sheet = sheetOf(ctx.doc, name);
    ctx.app.get('Goto', sheet.get('Range', at).get('Resize', 1, Math.max(1, w)), false);
    return {};
  }

  return { lines, append, undo, goto };
}

module.exports = { jobs, tablesIn, best, sameHeads, worked, safe, blank, isFormula, KNOWN, WIDE };
