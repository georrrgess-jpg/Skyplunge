'use strict';
// Reads the part of C++ that Arduino sketches are written in, as a tree. Nothing is ever run as JavaScript: ./simulate.js walks
// the tree. What is not understood is an error that names it (`unknown: true`), so that nobody is told something made up.
//
//   parse(text) => { defines: {}, includes: [], items: [ … ] }
//   Expressions: num str chr name call member index un post bin assign cond cast list      Statements: var block if for while do switch break continue return expr

const TYPE = new Set('void bool boolean byte char int word long short float double String uint8_t int8_t uint16_t int16_t uint32_t int32_t size_t unsigned signed auto uint64_t int64_t'.split(' '));
const MODS = new Set('const static volatile constexpr inline extern register PROGMEM IRAM_ATTR ICACHE_RAM_ATTR'.split(' '));

class NotKnown extends Error { constructor(what, line) { super(what); this.unknown = true; this.line = line; } }

function lex(text) {
  const out = [], defines = new Map(), includes = [];
  let line = 1, i = 0;
  const lines = text.replace(/\\\n/g, ' ');
  const s = lines;
  const push = (kind, v, more) => out.push({ kind, v, line, ...more });
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); if (e < 0) throw err('A comment /* is not closed.', line); line += s.slice(i, e).split('\n').length - 1; i = e + 2; continue; }
    if (c === '#') {
      const e = s.indexOf('\n', i), l = s.slice(i, e < 0 ? s.length : e).replace(/\/\/.*$|\/\*.*?\*\//g, '').trim();
      i = e < 0 ? s.length : e;
      let m;
      if ((m = /^#\s*include\s*[<"]([^>"]+)[>"]/.exec(l))) includes.push(m[1]);
      else if ((m = /^#\s*define\s+(\w+)(\()?\s*(.*)$/.exec(l))) { if (m[2]) throw new NotKnown(`the macro ${m[1]}(…)`, line); defines.set(m[1], { text: m[3], line }); } else if (/^#\s*(?:pragma|undef)/.test(l)) { /* nothing to do */ } else throw new NotKnown(`the line “${l.slice(0, 40)}”`, line);
      continue;
    }
    let m;
    const rest = s.slice(i, i + 400);
    if ((m = /^(?:0[xX][\da-fA-F]+|0[bB][01]+)[uUlL]*/.exec(rest))) { const t = m[0].replace(/[uUlL]+$/, ''); push('num', Number(t), { long: /l/i.test(m[0].slice(t.length)), unsigned: true }); } else if ((m = /^B[01]{1,8}\b/.exec(rest))) push('num', parseInt(m[0].slice(1), 2));
    else if ((m = /^(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)[fFuUlL]*/.exec(rest))) { const t = m[0].replace(/[fFuUlL]+$/, ''), tail = m[0].slice(t.length); push('num', /^0\d+$/.test(t) ? parseInt(t, 8) : Number(t), { float: /[.eE]/.test(t) || /f/i.test(tail), long: /l/i.test(tail), unsigned: /u/i.test(tail) }); } else if ((m = /^[A-Za-z_]\w*/.exec(rest))) push('id', m[0]);
    else if (c === '"' || c === '\'') {
      let v = '', k = i + 1;
      for (; s[k] !== c; k++) {
        if (k >= s.length || s[k] === '\n') throw err(`A ${c} is not closed.`, line);
        if (s[k] !== '\\') { v += s[k]; continue; }
        const x = s[++k];
        if (x === 'x') { const h = /^[\da-fA-F]{1,2}/.exec(s.slice(k + 1, k + 3)); v += String.fromCharCode(parseInt(h?.[0] || '0', 16)); k += h?.[0].length || 0; } else if (/[0-7]/.test(x)) { const o = /^[0-7]{1,3}/.exec(s.slice(k, k + 3))[0]; v += String.fromCharCode(parseInt(o, 8)); k += o.length - 1; } else v += { n: '\n', t: '\t', r: '\r', b: '\b' }[x] ?? x;
      }
      push(c === '"' ? 'str' : 'chr', v);
      i = k + 1;
      continue;
    } else if ((m = /^(?:<<=|>>=|\+\+|--|->|::|&&|\|\||[=!<>+\-*/%&|^]=|<<|>>|[-+*/%=<>!~&|^?:;,.(){}[\]])/.exec(rest))) push('op', m[0]);
    else throw err(`“${c}” does not belong here.`, line);
    i += m[0].length;
  }
  out.push({ kind: 'end', v: 'the end of the sketch', line });
  return { tokens: out, defines, includes };
}

const err = (what, line) => Object.assign(new Error(`${what}`), { mend: true, line });

function parse(text) {
  const { tokens, defines, includes } = lex(text), types = new Set(TYPE), structs = new Set();
  // Constants from #define are put in as if they had been written there.
  const T = [];
  const put = (t, deep) => {
    if (t.kind === 'id' && defines.has(t.v) && deep < 8) { const d = lex(defines.get(t.v).text).tokens.slice(0, -1); if (d.length > 1) T.push({ kind: 'op', v: '(', line: t.line }); for (const x of d) put({ ...x, line: t.line }, deep + 1); if (d.length > 1) T.push({ kind: 'op', v: ')', line: t.line }); } else T.push(t);
  };
  for (const t of tokens) put(t, 0);
  let i = 0;
  const now = () => T[i], is = (v) => T[i].v === v && T[i].kind !== 'str' && T[i].kind !== 'chr', isId = () => T[i].kind === 'id';
  const eat = (v) => { if (is(v)) { i++; return true; } return false; };
  const need = (v, why = '') => { if (!eat(v)) { const at = T[i - 1] || T[i]; throw err(`“${v}” is missing after “${at.v}”${why}.`, at.line); } };
  const ident = () => { if (!isId()) throw err(`A name is missing before “${now().v}”.`, now().line); return T[i++].v; };

  /** A type begins here? Names of classes count when a name follows: Servo door; */
  function typeAhead() {
    let k = i;
    while (T[k].kind === 'id' && MODS.has(T[k].v)) k++;
    if (T[k].kind !== 'id') return false;
    if (types.has(T[k].v) || T[k].v === 'struct' || T[k].v === 'enum') return T[k + 1].v !== '(' && T[k + 1].v !== '.' || k > i;
    let j = k + 1;
    while (T[j].v === '*' || T[j].v === '&') j++;
    return T[j].kind === 'id' && !['return', 'else', 'case', 'new', 'goto', 'delete'].includes(T[k].v);
  }
  function type() {
    const t = { base: '', const: false, static: false, line: now().line }, w = [];
    while (isId() && (MODS.has(now().v) || types.has(now().v) || now().v === 'struct' || (!w.length && !t.base))) {
      const v = T[i++].v;
      if (v === 'const' || v === 'constexpr') t.const = true; else if (v === 'static') t.static = true; else if (MODS.has(v) || v === 'struct') { /* no difference here */ } else { w.push(v); if (!TYPE.has(v)) break; }
    }
    if (is('<')) throw new NotKnown(`the type ${w.join(' ')}<…>`, now().line);
    while (is('::')) { i++; w[0] += `::${ident()}`; }
    if (eat('const')) t.const = true;
    t.base = w.join(' ') || 'int';
    while (is('*') || is('&')) t[T[i++].v === '*' ? 'pointer' : 'ref'] = true;
    if (eat('const')) t.const = true;
    return t;
  }

  function program() {
    const items = [];
    while (now().kind !== 'end') { if (eat(';')) continue; items.push(...top()); }
    return { items, includes, defines: Object.fromEntries([...defines].map(([k, d]) => [k, d.text])), structs };
  }
  function top() {
    const line = now().line;
    if (is('struct') && T[i + 2].v === '{') {
      i++;
      const name = ident(), fields = [];
      need('{');
      while (!eat('}')) { const t = type(); do { const f = { name: ident(), type: t, dims: [] }; while (eat('[')) { f.dims.push(expr()); need(']'); } if (is('(')) throw new NotKnown('functions inside a struct', line); if (eat('=')) f.init = initial(); fields.push(f); } while (eat(',')); need(';'); }
      types.add(name); structs.add(name);
      const out = [{ kind: 'struct', name, fields, line }];
      if (isId()) out.push(...vars({ base: name, line }));
      need(';');
      return out;
    }
    if (is('enum')) {
      i++;
      if (is('class')) i++;
      const name = isId() ? ident() : '', list = [];
      if (eat(':')) type();
      need('{');
      while (!eat('}')) { const n = ident(); list.push([n, eat('=') ? cond() : null]); if (!is('}')) need(','); }
      if (name) types.add(name);
      const out = [{ kind: 'enum', name, list, line }];
      if (isId()) out.push(...vars({ base: 'int', line }));
      need(';');
      return out;
    }
    if (is('typedef') || is('class') || is('template') || is('namespace') || is('using')) throw new NotKnown(`“${now().v}”`, line);
    if (!typeAhead()) {
      if (isId() && T[i + 1].v === '(') throw err(`“${now().v}(…)” stands outside of any function. Put it into setup() or loop().`, line);
      throw err(`“${now().v}” does not belong outside of a function${is('}') ? ': there is one } too many' : ''}.`, line);
    }
    const t = type(), save = i;
    if (isId() && T[i + 1].v === '(') {
      // A function, or an object that is made with values: Servo x(9);
      const name = ident();
      i++;
      if (is(')') ? ['{', ';'].includes(T[i + 1].v) : typeAhead() || (is('void') && T[i + 1].v === ')')) {
        const params = [];
        if (is('void') && T[i + 1].v === ')') i++;
        while (!eat(')')) { const p = type(), q = { type: p, name: isId() ? ident() : '', dims: [] }; while (eat('[')) { q.dims.push(is(']') ? null : expr()); need(']'); q.array = true; } if (eat('=')) q.init = cond(); params.push(q); if (!is(')')) need(','); }
        if (eat(';')) return [{ kind: 'proto', name }];
        return [{ kind: 'func', name, type: t, params, body: block(), line }];
      }
      i = save;
    }
    const v = vars(t);
    need(';');
    return v;
  }
  function vars(t) {
    const out = [];
    do {
      const own = { ...t };
      while (is('*') || is('&')) own[T[i++].v === '*' ? 'pointer' : 'ref'] = true;
      const v = { kind: 'var', type: own, line: now().line, name: ident(), dims: [], init: null, args: null };
      while (eat('[')) { v.dims.push(is(']') ? null : expr()); need(']'); }
      if (eat('=')) v.init = initial();
      else if (is('(')) { i++; v.args = args(); } else if (is('{')) v.init = initial();
      out.push(v);
    } while (eat(','));
    return out;
  }
  const initial = () => { if (!is('{')) return cond(); const line = now().line, list = []; i++; while (!eat('}')) { list.push(initial()); if (!is('}')) need(','); } return { kind: 'list', list, line }; };
  function args() { const a = []; while (!eat(')')) { a.push(is('{') ? initial() : assign()); if (!is(')')) need(','); } return a; }

  function block() {
    const line = now().line, list = [];
    need('{');
    while (!eat('}')) { if (now().kind === 'end') throw err('A { is never closed: one } is missing.', line); list.push(...statement()); }
    return { kind: 'block', list, line };
  }
  const one = () => { const s = statement(); return s.length === 1 ? s[0] : { kind: 'block', list: s, line: now().line }; };
  function statement() {
    const { line, v, kind } = now();
    if (is('{')) return [block()];
    if (eat(';')) return [];
    if (kind === 'id') switch (v) {
      case 'if': { i++; if (is('constexpr')) i++; need('('); const test = expr(); need(')'); const then = one(); return [{ kind: 'if', test, then, other: eat('else') ? one() : null, line }]; }
      case 'while': { i++; need('('); const test = expr(); need(')'); return [{ kind: 'while', test, body: one(), line }]; }
      case 'do': { i++; const body = one(); if (!eat('while')) throw err('“while” is missing after do { … }.', now().line); need('('); const test = expr(); need(')'); need(';'); return [{ kind: 'do', test, body, line }]; }
      case 'for': {
        i++; need('(');
        let init = [];
        if (!eat(';')) { if (typeAhead()) { init = vars(type()); if (is(':')) throw new NotKnown('a for loop over a list (for x : list)', line); } else init = [{ kind: 'expr', e: expr(), line }]; need(';'); }
        const test = is(';') ? null : expr(); need(';');
        const step = is(')') ? null : expr(); need(')');
        return [{ kind: 'for', init, test, step, body: one(), line }];
      }
      case 'switch': {
        i++; need('('); const on = expr(); need(')'); need('{');
        const cases = [];
        while (!eat('}')) {
          if (eat('case')) { cases.push({ test: cond(), list: [], line: now().line }); need(':'); } else if (eat('default')) { need(':'); cases.push({ test: null, list: [], line: now().line }); } else if (!cases.length) throw err('“case” is missing at the beginning of the switch.', now().line);
          else if (now().kind === 'end') throw err('A { is never closed: one } is missing.', line);
          else cases[cases.length - 1].list.push(...statement());
        }
        return [{ kind: 'switch', on, cases, line }];
      }
      case 'break': case 'continue': i++; need(';'); return [{ kind: v, line }];
      case 'return': { i++; const e = is(';') ? null : expr(); need(';'); return [{ kind: 'return', e, line }]; }
      case 'goto': case 'try': case 'throw': case 'asm': case 'new': case 'delete': throw new NotKnown(`“${v}”`, line);
      default:
    }
    if (typeAhead()) { const out = vars(type()); need(';'); return out; }
    const e = expr();
    need(';');
    return [{ kind: 'expr', e, line }];
  }

  function expr() { let a = assign(); while (is(',')) { const { line } = T[i++]; a = { kind: 'comma', a, b: assign(), line }; } return a; }
  function assign() {
    const a = cond(), { v, line } = now();
    if (now().kind === 'op' && /^(?:<<|>>|[-+*/%&|^])?=$/.test(v)) { i++; if (!['name', 'index', 'member'].includes(a.kind)) throw err('The left side of “=” can’t be changed.', line); return { kind: 'assign', op: v.slice(0, -1), a, b: is('{') ? initial() : assign(), line }; }
    return a;
  }
  function cond() { const a = binary(0), { line } = now(); if (!eat('?')) return a; const b = assign(); need(':'); return { kind: 'cond', test: a, a: b, b: assign(), line }; }
  const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
  function binary(l) {
    if (l === LEVELS.length) return unary();
    let a = binary(l + 1);
    while (now().kind === 'op' && LEVELS[l].includes(now().v)) { const { v, line } = T[i++]; a = { kind: 'bin', op: v, a, b: binary(l + 1), line }; }
    return a;
  }
  function unary() {
    const { v, line, kind } = now();
    if (kind === 'op' && ['-', '+', '!', '~', '++', '--', '&', '*'].includes(v)) { i++; return { kind: 'un', op: v, a: unary(), line }; }
    if (is('(') && T[i + 1].kind === 'id' && (types.has(T[i + 1].v) || T[i + 1].v === 'const')) { // (int)x
      let k = i + 1;
      while (T[k].kind === 'id' || T[k].v === '*') k++;
      if (T[k].v === ')') { i++; const t = type(); need(')'); return { kind: 'cast', type: t, a: unary(), line }; }
    }
    if (kind === 'id' && v === 'sizeof') { i++; need('('); const e = types.has(now().v) ? { kind: 'type', type: type() } : expr(); need(')'); return { kind: 'sizeof', a: e, line }; }
    if (kind === 'id' && v === 'new') throw new NotKnown('“new”', line);
    return postfix(primary());
  }
  function postfix(a) {
    for (;;) {
      const { line } = now();
      if (is('(')) { i++; a = { kind: 'call', f: a, args: args(), line }; } else if (is('[') && a.kind !== 'num') { if (T[i + 1].v === ']') throw new NotKnown('a function inside a function', line); i++; a = { kind: 'index', a, i: expr(), line }; need(']'); } else if (is('.') || is('->')) { i++; a = { kind: 'member', a, name: ident(), line }; } else if (is('++') || is('--')) a = { kind: 'post', op: T[i++].v, a, line };
      else return a;
    }
  }
  function primary() {
    const t = now(), { line } = t;
    i++;
    if (t.kind === 'num') return { kind: 'num', v: t.v, float: t.float, long: t.long, unsigned: t.unsigned, line };
    if (t.kind === 'str') { let v = t.v; while (now().kind === 'str') v += T[i++].v; return { kind: 'str', v, line }; }
    if (t.kind === 'chr') return { kind: 'chr', v: t.v, line };
    if (t.v === '(' && t.kind === 'op') { const e = expr(); need(')'); return e; }
    if (t.v === '[' && t.kind === 'op') throw new NotKnown('a function inside a function', line);
    if (t.kind === 'id') {
      if (t.v === 'static_cast') throw new NotKnown('static_cast', line);
      if (types.has(t.v) && !structs.has(t.v)) {
        i--;
        const ty = type();
        if (eat('(')) { const a = args(); return { kind: 'cast', type: ty, a: a[0] || { kind: 'num', v: 0, line }, more: a.slice(1), line }; }
        throw err(`“${t.v}” can’t stand here.`, line);
      }
      let name = t.v;
      while (is('::')) { i++; name += `::${ident()}`; }
      return { kind: 'name', name, line };
    }
    throw err(t.kind === 'end' ? 'The sketch stops in the middle: a } or ; is missing.' : `“${t.v}” does not belong here${T[i - 2] ? `, after “${T[i - 2].v}”` : ''}.`, line);
  }
  return program();
}

module.exports = { parse, NotKnown };
