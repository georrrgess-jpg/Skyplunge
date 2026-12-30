'use strict';
// Reads a formula of a spreadsheet into a tree, writes it again, and tells whether two cells hold the same one in the
// sense of "the same as the row above". The file always holds formulas in English with commas, whatever Excel shows.
const { letters, column, quoted, LAST_ROW, LAST_COLUMN } = require('./refs');

const ERRORS = /^#(?:NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A|GETTING_DATA|SPILL!|CALC!)/i;
const CELL = /^(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![\w.(])/;
const COLS = /^(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\w.(\d])/;
const ROWS = /^(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![\w.])/;
const SHEET = /^(?:'((?:[^']|'')+)'|([\p{L}_\\\[][\p{L}\d_.\\\]\[]*(?::[\p{L}_][\p{L}\d_.]*)?))!/u;
const NAME = /^[\p{L}_\\][\p{L}\d_.\\?]*/u;
const fail = (why) => Object.assign(new Error(why), { code: 'formula' });

/** @returns tokens: { t: 'num' | 'str' | 'bool' | 'err' | 'ref' | 'name' | 'fn' | 'op' | '(' | ')' | ',' | '{' | '}' | ';' } */
function tokens(text) {
  const out = [];
  let s = text, sheet = null, wide = false;
  const put = (t, more, n) => (out.push({ t, ...more, ...(sheet !== null && { sheet }), spaced: wide }), (sheet = null), (wide = false), (s = s.slice(n)));
  while (s) {
    let m;
    if ((m = /^\s+/.exec(s))) { wide = true; s = s.slice(m[0].length); continue; }
    if (sheet === null && (m = SHEET.exec(s))) { sheet = (m[1] ?? m[2]).replace(/''/g, "'"); s = s.slice(m[0].length); continue; }
    if ((m = ERRORS.exec(s))) { put('err', { v: m[0].toUpperCase() }, m[0].length); continue; }
    if ((m = COLS.exec(s)) && column(m[2]) <= LAST_COLUMN && column(m[4]) <= LAST_COLUMN) { put('ref', { a: { r: 1, c: column(m[2]), ar: true, ac: !!m[1] }, b: { r: LAST_ROW, c: column(m[4]), ar: true, ac: !!m[3] }, whole: 'c' }, m[0].length); continue; }
    if ((m = ROWS.exec(s)) && +m[2] && +m[4]) { put('ref', { a: { r: +m[2], c: 1, ar: !!m[1], ac: true }, b: { r: +m[4], c: LAST_COLUMN, ar: !!m[3], ac: true }, whole: 'r' }, m[0].length); continue; }
    if ((m = CELL.exec(s)) && column(m[2]) <= LAST_COLUMN && +m[4] >= 1 && +m[4] <= LAST_ROW) { put('ref', { a: { r: +m[4], c: column(m[2]), ar: !!m[3], ac: !!m[1] } }, m[0].length); continue; }
    if ((m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(s))) { put('num', { v: Number(m[0]), as: m[0] }, m[0].length); continue; }
    if ((m = /^"((?:[^"]|"")*)"/.exec(s))) { put('str', { v: m[1].replace(/""/g, '"') }, m[0].length); continue; }
    if ((m = NAME.exec(s))) {
      const word = m[0], next = s.slice(word.length);
      if (/^\(/.test(next)) { put('fn', { v: word.toUpperCase().replace(/^_XLFN\.(?:_XLWS\.)?/, '').replace(/^_XLWS\./, ''), as: word }, word.length); continue; }
      if (/^(?:true|false)$/i.test(word) && sheet === null) { put('bool', { v: /^t/i.test(word) }, word.length); continue; }
      const table = /^\[/.test(next) ? brackets(next) : '';
      put('name', { v: word, ...(table && { table }) }, word.length + table.length);
      continue;
    }
    if (s[0] === '[') { const table = brackets(s); put('name', { v: '', table }, table.length); continue; }
    if ((m = /^(?:<=|>=|<>|[-+*\/^&=<>%:@#])/.exec(s))) { put('op', { v: m[0] }, m[0].length); continue; }
    if ('(){},;'.includes(s[0])) { put(s[0], {}, 1); continue; }
    throw fail('a formula that I can’t read');
  }
  return out;
}
/** "[[#This Row],[Price]]" with everything inside */
function brackets(s) {
  let deep = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "'") i++;
    else if (s[i] === '[') deep++;
    else if (s[i] === ']' && !--deep) return s.slice(0, i + 1);
  }
  throw fail('a formula that I can’t read');
}

const ORDER = { '=': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '<>': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
const PLACE = new Set(['ref', 'name', 'span', 'union', 'group', 'fn', 'cross']);
/** The tree of a formula, without the sign "=" in front. Kinds: num, str, bool, err, ref, name, fn, bin, un, pct, arr, none, union, cross */
function parse(text) {
  const list = tokens(text.replace(/^=/, ''));
  let i = 0, deep = 0;
  const is = (t, v) => list[i]?.t === t && (v === undefined || list[i].v === v);
  const need = (t) => { if (!is(t)) throw fail('a formula that I can’t read'); return list[i++]; };
  function expression(least = 0) {
    if (++deep > 200) throw fail('a formula that is nested too deeply');
    let left = unary();
    while (is('op') && ORDER[list[i].v] > least) {
      const op = list[i++].v;
      left = { k: 'bin', op, a: left, b: expression(ORDER[op]) };
    }
    deep--;
    return left;
  }
  function unary() {
    if (is('op') && ['-', '+', '@'].includes(list[i].v)) { const op = list[i++].v; return { k: 'un', op, a: unary() }; }
    let v = primary();
    // A blank between two places means the cells that lie in both.
    while (PLACE.has(v.k) && list[i]?.spaced && (is('ref') || is('name') || is('fn') || (is('(') && v.k !== 'name'))) v = { k: 'cross', a: v, b: primary() };
    while (is('op', '%') || is('op', '#')) v = { k: list[i++].v === '%' ? 'pct' : 'spill', a: v };
    return v;
  }
  function primary() {
    const t = list[i++];
    if (!t) throw fail('a formula that I can’t read');
    if (t.t === 'num') return { k: 'num', v: t.v, as: t.as };
    if (t.t === 'str' || t.t === 'bool' || t.t === 'err') return { k: t.t, v: t.v, ...(t.sheet !== undefined && { sheet: t.sheet }) };
    if (t.t === 'ref' || (t.t === 'name' && !t.table && is('op', ':'))) {
      const node = t.t === 'ref' ? { k: 'ref', a: t.a, ...(t.b && { b: t.b }), ...(t.whole && { whole: t.whole }), ...(t.sheet !== undefined && { sheet: t.sheet }) } : name(t);
      if (!is('op', ':')) return node;
      i++;
      const to = primary();
      if (node.k === 'ref' && !node.b && to.k === 'ref' && !to.b && to.sheet === undefined) return { ...node, b: to.a };
      return { k: 'span', a: node, b: to };
    }
    if (t.t === 'name') return name(t);
    if (t.t === 'fn') {
      need('(');
      const args = [];
      if (!is(')')) for (;;) {
        args.push(is(',') || is(')') ? { k: 'none' } : expression());
        if (!is(',')) break;
        i++;
        if (is(')')) { args.push({ k: 'none' }); break; }
      }
      need(')');
      const node = { k: 'fn', name: t.v, args, ...(t.as.toUpperCase() !== t.v && { as: t.as }) };
      if (is('op', ':')) { i++; return { k: 'span', a: node, b: primary() }; }
      return node;
    }
    if (t.t === '(') {
      const all = [expression()];
      while (is(',')) i++, all.push(expression());
      need(')');
      return all.length > 1 ? { k: 'union', all } : { k: 'group', a: all[0] };
    }
    if (t.t === '{') {
      const rows = [[]];
      for (;;) {
        const sign = is('op', '-') ? (i++, -1) : 1, v = list[i++];
        if (!v || !['num', 'str', 'bool', 'err'].includes(v.t)) throw fail('a formula that I can’t read');
        rows.at(-1).push(v.t === 'num' ? sign * v.v : v.t === 'err' ? { e: v.v } : v.v);
        if (is(',')) i++;
        else if (is(';')) i++, rows.push([]);
        else break;
      }
      need('}');
      return { k: 'arr', rows };
    }
    throw fail('a formula that I can’t read');
  }
  const name = (t) => ({ k: 'name', v: t.v, ...(t.table && { table: t.table }), ...(t.sheet !== undefined && { sheet: t.sheet }) });
  const tree = expression();
  if (i < list.length) throw fail('a formula that I can’t read');
  return tree;
}

/** Every node, parents first. */
function walk(node, fn, up = null) {
  if (!node || fn(node, up) === false) return;
  for (const c of node.args || node.all || []) walk(c, fn, node);
  if (node.a && node.k !== 'ref') walk(node.a, fn, node);
  if (node.b && node.k !== 'ref') walk(node.b, fn, node);
}
/** The same tree with some nodes as fn wants them; what it gives nothing for stays. */
function map(node, fn) {
  const got = fn(node);
  if (got) return got;
  const out = { ...node };
  if (node.args) out.args = node.args.map((x) => map(x, fn));
  if (node.all) out.all = node.all.map((x) => map(x, fn));
  if (node.k !== 'ref') {
    if (node.a) out.a = map(node.a, fn);
    if (node.b) out.b = map(node.b, fn);
  }
  return out;
}

const cell = ({ r, c, ar, ac }) => `${ac ? '$' : ''}${letters(c)}${ar ? '$' : ''}${r}`;
const sheeted = (s) => (s === undefined ? '' : /^\[\d+\]/.test(s) || s.includes(':') ? (/^[\p{L}\d_.:\[\]]+$/u.test(s) ? `${s}!` : `'${s.replace(/'/g, "''")}'!`) : `${quoted(s)}!`);
/** A tree as the text of a formula, without "=". @param ref how a place is written, for anything else than names of cells */
function write(node, ref = refText) {
  const w = (n) => write(n, ref);
  switch (node.k) {
    case 'num': return node.as ?? String(node.v);
    case 'str': return `"${node.v.replace(/"/g, '""')}"`;
    case 'bool': return node.v ? 'TRUE' : 'FALSE';
    case 'err': return sheeted(node.sheet) + node.v;
    case 'none': return '';
    case 'ref': return sheeted(node.sheet) + ref(node);
    case 'name': return sheeted(node.sheet) + node.v + (node.table || '');
    case 'fn': return `${node.as || node.name}(${node.args.map(w).join(',')})`;
    case 'bin': return w(node.a) + node.op + w(node.b);
    case 'un': return node.op + w(node.a);
    case 'pct': return `${w(node.a)}%`;
    case 'spill': return `${w(node.a)}#`;
    case 'group': return `(${w(node.a)})`;
    case 'union': return `(${node.all.map(w).join(',')})`;
    case 'cross': return `${w(node.a)} ${w(node.b)}`;
    case 'span': return `${w(node.a)}:${w(node.b)}`;
    case 'arr': return `{${node.rows.map((r) => r.map((v) => (typeof v === 'string' ? `"${v.replace(/"/g, '""')}"` : v?.e || (v === true ? 'TRUE' : v === false ? 'FALSE' : String(v)))).join(',')).join(';')}}`;
    default: throw fail('a formula that I can’t write');
  }
}
function refText(n) {
  if (n.whole === 'c') return `${n.a.ac ? '$' : ''}${letters(n.a.c)}:${n.b.ac ? '$' : ''}${letters(n.b.c)}`;
  if (n.whole === 'r') return `${n.a.ar ? '$' : ''}${n.a.r}:${n.b.ar ? '$' : ''}${n.b.r}`;
  return cell(n.a) + (n.b ? `:${cell(n.b)}` : '');
}
/** The formula as it reads from its own place: two cells that were filled down have the same words here. */
function relative(node, r, c) {
  const one = (p) => `${p.ar ? `R${p.r}` : `r${p.r - r}`}${p.ac ? `C${p.c}` : `c${p.c - c}`}`;
  return write(node, (n) => (n.whole ? `${n.whole}${n.whole === 'c' ? [n.a, n.b].map((p) => (p.ac ? p.c : `~${p.c - c}`)) : [n.a, n.b].map((p) => (p.ar ? p.r : `~${p.r - r}`))}` : one(n.a) + (n.b ? `:${one(n.b)}` : '')));
}
/** What a formula does, without where: the functions and signs in their order. */
const shape = (node) => write(node, () => '#').replace(/\d+(?:\.\d+)?/g, '0');
/** The formula as it would be when it is filled from one cell to another. */
function moved(node, dr, dc) {
  const go = (p) => ({ ...p, r: p.ar ? p.r : p.r + dr, c: p.ac ? p.c : p.c + dc });
  return map(node, (n) => {
    if (n.k !== 'ref') return null;
    const a = go(n.a), b = n.b && go(n.b);
    if ([a, b].some((p) => p && (p.r < 1 || p.c < 1 || p.r > LAST_ROW || p.c > LAST_COLUMN))) return { k: 'err', v: '#REF!' };
    return { ...n, a, ...(b && { b }) };
  });
}
/** A place with its corners in order. */
function box(n) {
  const b = n.b || n.a;
  return { r1: Math.min(n.a.r, b.r), r2: Math.max(n.a.r, b.r), c1: Math.min(n.a.c, b.c), c2: Math.max(n.a.c, b.c) };
}
module.exports = { parse, walk, map, write, relative, shape, moved, box };
