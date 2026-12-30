'use strict';
// Graphs for Desmos and GeoGebra from what is said: "sine of two x from zero to two pi" becomes a line that can be
// pasted, and a file that GeoGebra opens. All of it here, without the model. What could be meant in two ways, or has
// one word too many, gives null: no graph is better than a wrong one.
const { make } = require('../../rules/pages');

class Unsure extends Error {}
const unsure = (why) => { throw new Unsure(why); };

// --- words into signs. Signs that were spoken stay marked, as speech has no brackets: "x plus 1 over 2".
const [PLUS, MINUS, OVER, TIMES, TOTHE, UP] = ['⊕', '⊖', '⊘', '⊗', '⇑', '⇗'];
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const NTH = { fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const PART = { half: 2, halves: 2, third: 3, thirds: 3, quarter: 4, quarters: 4 };
const HUNDRED = `(?:${[...ONES, ...TENS].join('|')})`;

function numbers(s) {
  s = s.replace(new RegExp(`\\b(${TENS.join('|')})[ -](${ONES.slice(1, 10).join('|')})\\b`, 'g'), (_, t, o) => String(20 + 10 * TENS.indexOf(t) + ONES.indexOf(o)));
  s = s.replace(new RegExp(`\\b${HUNDRED}\\b`, 'g'), (w) => String(ONES.includes(w) ? ONES.indexOf(w) : 20 + 10 * TENS.indexOf(w)));
  s = s.replace(/\b(\d{1,2}|a) hundred(?: (?:and )?(\d{1,2}))?\b/g, (_, h, r) => String((h === 'a' ? 1 : +h) * 100 + (+r || 0)));
  s = s.replace(/\b(\d+)? ?point ((?:\d ?)+)(?=\D|$)/g, (_, a, b) => `${a || 0}.${b.replace(/ /g, '')} `);
  s = s.replace(/\b(\d+) and a half\b/g, '$1.5');
  return s.replace(/\b(a|one|1|\d+)? ?(half|halves|thirds?|quarters?)\b(?: of)?/g, (_, n, p) => ` (${/^\d/.test(n || '') ? n : 1}/${PART[p]}) `);
}

const FUNCS = 'arcsin|arccos|arctan|asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|sec|csc|cot|ln|log|exp|sqrt|cbrt|abs|floor|ceil|sign|nroot|min|max';
const SPOKEN = [
  [/\b(?:inverse |arc ?)(sine?|cos(?:ine)?|tan(?:gent)?)\b/g, (_, f) => `arc${f.slice(0, 3)}`], [/\bhyperbolic (sine?|cos(?:ine)?|tan(?:gent)?)\b/g, (_, f) => `${f.slice(0, 3)}h`],
  [/\b(?:sine|sign(?= of))\b/g, 'sin'], [/\bcosine\b/g, 'cos'], [/\btangent(?= (?:of|x|\d))/g, 'tan'], [/\bcosecant\b/g, 'csc'], [/\bsecant\b/g, 'sec'], [/\bcotangent\b/g, 'cot'],
  [/\b(?:the )?natural log(?:arithm)?\b/g, 'ln'], [/\b(?:the )?log(?:arithm)?(?: to)?(?: the)? base (\d+|e|a|b)\b/g, 'log_($1)'], [/\blogarithm\b/g, 'log'],
  [/\b(?:the )?(?:square )?root(?= of\b)/g, 'sqrt'], [/\b(?:the )?square root\b/g, 'sqrt'], [/\b(?:the )?cube (?:root|sqrt)\b/g, 'cbrt'], [/\b(?:the )?absolute value\b/g, 'abs'],
  [new RegExp(`\\b(${FUNCS}|log_\\(\\w+\\))( squared| cubed)? of\\b`, 'g'), (_, f, p) => `${f}${p ? (p === ' squared' ? '^2' : '^3') : ''} ⟶ `],
  [/ ?\bsquared\b/g, `${UP}2 `], [/ ?\bcubed\b/g, `${UP}3 `],
  [/\b(?:raised )?to the (?:power (?:of )?)?(?=[\dxytabnke(⊖-]|minus|negative|pi\b)/g, TOTHE], [/\bto the (fourth|fifth|sixth|seventh|eighth|ninth|tenth)(?: power)?\b/g, (_, n) => `^${NTH[n]} `],
  [/\b(?:open|left) (?:bracket|parenthes[ie]s|paren)s?\b/g, '('], [/\bclosed? (?:bracket|parenthes[ie]s|paren)s?\b|\bright (?:bracket|parenthes[ie]s|paren)s?\b/g, ')'],
  [/\b(?:is |are )?(?:less|smaller|lower) than or equal to\b|\b(?:is |are )?at most\b/g, '<='], [/\b(?:is |are )?(?:greater|more|bigger|larger) than or equal to\b|\b(?:is |are )?at least\b/g, '>='],
  [/\b(?:is |are )?(?:less|smaller) than\b/g, '<'], [/\b(?:is |are )?(?:greater|more|bigger|larger) than\b/g, '>'],
  [/\b(?:is )?equals?(?: to)?\b/g, '='], [/\b([yr]|f\(x\)|f of x) is\b(?! (?:between|the|a)\b)/g, '$1 ='], [/\b([fgh]) of ([xt])\b/g, '$1($2)'],
  [/\bplus\b/g, PLUS], [/\bminus\b/g, MINUS], [/\bnegative\b/g, '-'], [/\btimes\b|\bmultiplied by\b/g, TIMES], [/\bdivided by\b|\bover(?! (?:the|time|an?|\[)\b)/g, OVER],
  [/\bcomma\b/g, ','],
];
const TYPED = [[/[−–—]/g, '-'], [/[×·]/g, '*'], [/÷/g, '/'], [/²/g, '^2'], [/³/g, '^3'], [/≤|=</g, '<='], [/≥/g, '>='], [/π/g, ' pi '], [/θ/g, ' theta '], [/√/g, ' sqrt '], [/\*\*/g, '^'], [/[“”"`]/g, ' '], [/[‘’]/g, "'"], [/[?;]+\s*$|(?<=[a-z]{3})!+\s*$/g, ''], [/\bto the third(?= power|\b(?! root))(?: power)?/g, '^3 '], [/\bto the second power\b/g, '^2 ']];
const swap = (s, table) => table.reduce((t, [re, to]) => t.replace(re, to), s);
/** The words as signs, small letters, single spaces. */
const signs = (text) => swap(numbers(swap(String(text).toLowerCase(), TYPED).replace(/\s+/g, ' ')).replace(/\s+/g, ' '), SPOKEN).replace(/\s+/g, ' ').trim();

// --- LaTeX, as far as it is written here, into the plain form that the reader takes ----------------------------
function group(s, at, open = '{', close = '}') { // the text in the braces that begin at `at`, and where they end
  if (s[at] !== open) unsure('a brace is missing');
  for (let i = at, deep = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === open) deep++;
    else if (s[i] === close && !--deep) return [s.slice(at + 1, i), i + 1];
  }
  return unsure('a brace stays open');
}
const isTex = (s) => /\\|[_^]\{/.test(s);
function plain(s) {
  let out = '';
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    let m, a, b, to;
    if (rest.startsWith('\\frac{d}{dx}')) return `${out}ddx(${plain(s.slice(i + 12))})`;
    if (rest.startsWith('\\int_')) {
      [a, to] = group(s, i + 5);
      if (s[to] !== '^') unsure('an integral needs both ends');
      [b, to] = group(s, to + 1);
      const end = s.lastIndexOf('d');
      if (end <= to || !/^d[a-z]$/.test(s.slice(end))) unsure('an integral ends with dx');
      return `${out}integral((${plain(a)}),(${plain(b)}),${plain(s.slice(to, end))},${s[end + 1]})`;
    }
    if (rest.startsWith('\\frac')) {
      [a, to] = group(s, i + 5);
      [b, to] = group(s, to);
      out += `((${plain(a)})/(${plain(b)}))`;
    } else if ((m = rest.match(/^\\sqrt(\[(\d+)\])?/))) {
      [a, to] = group(s, i + m[0].length);
      out += m[2] ? `nroot((${plain(a)}),${m[2]})` : `sqrt(${plain(a)})`;
    } else if ((m = rest.match(/^\\operatorname/))) {
      [a, to] = group(s, i + m[0].length);
      out += ` ${a}`;
    } else if (rest[0] === '^' && rest[1] === '{') {
      [a, to] = group(s, i + 1);
      out += `^(${plain(a)})`;
    } else if (rest[0] === '_' && rest[1] === '{') {
      [a, to] = group(s, i + 1);
      out = /\\log$/.test(s.slice(0, i)) ? `${out}_(${plain(a)})` : `${out.replace(/([a-z])$/, ' $1')}_${a}`;
    } else if ((m = rest.match(/^\\(?:left|right)(\\[{}]|[()|[\]])/))) {
      out += m[1] === '|' ? (m[0].startsWith('\\left') ? 'abs(' : ')') : m[1].replace('\\', '');
      to = i + m[0].length;
    } else if ((m = rest.match(/^\\(cdot|times|leq?|geq?|sim|pi|theta|[a-zA-Z]+)/))) {
      const as = { cdot: '*', times: '*', le: '<=', leq: '<=', ge: '>=', geq: '>=', sim: '~' }[m[1]];
      if (!as && !/^(?:pi|theta)$/.test(m[1]) && !new RegExp(`^(?:${FUNCS})$`).test(m[1])) unsure(`Desmos does not know \\${m[1]}`);
      out += as || ` ${m[1]}${/^(?:pi|theta)$/.test(m[1]) ? ' ' : ''}`;
      to = i + m[0].length;
    } else if (/[{}\\]/.test(rest[0])) unsure(`a stray ${rest[0]}`);
    else { out += rest[0]; to = i + 1; }
    i = to;
  }
  return out;
}

// --- reading --------------------------------------------------------------------------------------------------
const num = (v) => ({ t: 'num', v }), id = (v) => ({ t: 'var', v }), bin = (op, a, b) => ({ t: 'bin', op, a, b }), neg = (a) => ({ t: 'neg', a }), call = (f, ...args) => ({ t: 'call', f, args });
const X = id('x'), Y = id('y');
const ALIAS = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', ln: 'ln', ceiling: 'ceil', log10: 'log', sgn: 'sign' };
const KNOWN = new Set([...FUNCS.split('|'), 'ddx', 'integral', 'if', 'log10', 'sgn', 'ceiling']);
const NOT_LETTERS = new Set('a an and are as at be by do go has he her him his how i if in is it its let me my no not of on one or our she so the then they this to up us was we what who with you'.split(' '));

function tokens(s) {
  const out = [];
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i);
    let m;
    if ((m = rest.match(/^\s+/))) { i += m[0].length; continue; }
    if (/^[\d.]+e\d/.test(rest)) unsure('2e3');
    if ((m = rest.match(/^(?:\d+(?:\.\d+)?|\.\d+)/))) out.push({ k: 'num', v: +m[0] });
    else if ((m = rest.match(/^(?:<=|>=|&&|[-+*/^()|,{}:<>=~[\]_⊕⊖⊘⊗⇑⇗⟶'])/))) {
      const said = '⊕⊖⊘⊗⇑'.indexOf(m[0]);
      out.push(m[0] === '⟶' ? { k: 'of' } : m[0] === UP ? { k: '^', up: true } : { k: said < 0 ? m[0] : '+-/*^'[said], said: said >= 0 });
    } else if ((m = rest.match(/^[a-z]_\d/))) out.push({ k: 'id', v: m[0] });
    else if ((m = rest.match(/^(?:nroot|log10|ddx|integral|ceiling|[a-z]+)/))) {
      let w = m[0];
      if (KNOWN.has(w)) out.push({ k: 'fn', v: ALIAS[w] || w });
      else {
        if (w.length > 1 && NOT_LETTERS.has(w)) unsure(`"${w}"`);
        const was = out.length;
        let loose = 0;
        while (w) { // "xsinx", "2pix", "ax"
          const f = w.match(new RegExp(`^(${FUNCS}|pi|theta)`));
          if (f) out.push(/^(?:pi|theta)$/.test(f[0]) ? { k: 'id', v: f[0] } : { k: 'fn', v: ALIAS[f[0]] || f[0] });
          else { out.push({ k: 'id', v: w[0] }); loose++; }
          w = w.slice(f ? f[0].length : 1);
        }
        if (loose > 2 || (loose > 1 && !out.slice(was).some((x) => 'xytabkmne'.includes(x.v)))) unsure(`"${m[0]}"`);
      }
    } else unsure(`"${rest[0]}"`);
    i += m[0].length;
  }
  return out;
}

const vars = (n, set = new Set()) => {
  if (Array.isArray(n)) n.forEach((x) => vars(x, set));
  else if (n && typeof n === 'object') { if (n.t === 'var') set.add(n.v); else Object.values(n).forEach((x) => typeof x === 'object' && vars(x, set)); }
  return set;
};
const has = (n, ...names) => { const s = vars(n); return names.some((v) => s.has(v)); };
const moving = (n) => has(n, 'x', 'y', 't', 'theta', 'r');

/** @param notes how a spoken line was read where that is worth saying  @param tex LaTeX or a line from here, where nothing is doubtful */
function read(text, { notes = [], sure = false } = {}) {
  const T = tokens(isTex(text) ? plain(text) : text);
  let i = 0;
  const at = (k) => T[i]?.k === k, take = (k) => (at(k) ? T[i++] : null), need = (k) => take(k) || unsure(`${k} is missing`);
  const starts = () => T[i] && ['num', 'id', 'fn', '('].includes(T[i].k);
  const doubt = (why) => { if (!sure) unsure(why); };
  const say = (line) => { if (!notes.includes(line)) notes.push(line); };

  function expr() {
    let a = term(false);
    while (at('+') || at('-')) {
      const op = T[i++];
      const b = term(op.said);
      a = bin(op.k, a, b);
    }
    return a;
  }
  function term(after) { // after: a spoken plus or minus stands in front of it
    if (take('-')) return neg(term(after));
    let a = power(), slash = false;
    for (;;) {
      if (at('*')) {
        const { said } = T[i++], b = take('-') ? neg(power()) : power(), last = T[i - 1].k;
        if (said && moving(a) && moving(b) && last !== ')' && b.t !== 'call' && (at('+') || at('-')) && T[i].said) doubt('"x times x minus 1"');
        a = bin('*', a, b);
        continue;
      }
      if (at('/')) {
        const { said } = T[i++], b = take('-') ? neg(power()) : power();
        if (said) {
          const whole = !moving(a) && !moving(b) && (has(a, 'pi') || (a.t === 'num' && b.t === 'num' && !after));
          if (after && !whole) doubt('what stands over what');
          if ((at('+') || at('-')) && T[i].said && moving(b)) doubt('what stands under it');
        }
        a = bin('/', a, b);
        slash = true;
        continue;
      }
      if (!starts()) return a;
      if (slash) doubt('1/2x can be two things');
      if (at('num')) unsure('a number behind something');
      a = bin('*', a, power());
    }
  }
  function power() {
    const a = atom();
    if (!at('^')) return a;
    const { said, up } = T[i++];
    if ((said || up) && at('num') && T[i - 2].k === 'num' && T[i - 3]?.said && '+-'.includes(T[i - 3].k)) doubt('"x minus 1 squared"');
    if (at('(')) return bin('^', a, atom());
    const minus = !!take('-');
    let e = power();
    if (starts() && T[i].k !== 'fn' && T[i].k !== '(') {
      if (said && !moving(a)) { while (starts() && T[i].k !== 'fn' && T[i].k !== '(') e = bin('*', e, power()); } // "e to the 2 x"
      else if (!moving(a)) doubt('how far the power goes');
    }
    if (said && !moving(a)) {
      if (at('/') || (at('*') && T[i].said && !moving(e))) doubt('how far the power goes');
      if ((at('+') || at('-')) && T[i].said) say('I ended the power before the plus or minus.');
    }
    return bin('^', a, minus ? neg(e) : e);
  }
  function args() { const list = [relation()]; while (take(',')) list.push(relation()); return list; }
  function atom() {
    if (at('num')) return num(T[i++].v);
    if (at('id')) {
      const v = T[i++].v;
      if ('fgh'.includes(v) && at("'")) { i++; need('('); const a = expr(); need(')'); return call(`${v}'`, a); }
      if ('fghpq'.includes(v) && at('(') && sure) { i++; const a = expr(); need(')'); return call(v, a); }
      if ('fgh'.includes(v) && at('(')) unsure(`what ${v} is`);
      return id(v);
    }
    if (take('(')) { const a = expr(); if (take(',')) { const b = expr(); need(')'); return { t: 'point', a, b }; } need(')'); return a; }
    if (take('|')) { const a = expr(); need('|'); return call('abs', a); }
    if (take('[')) { const list = args(); need(']'); return { t: 'list', list }; }
    if (at('{')) return braces();
    const f = take('fn');
    if (!f) return unsure('something is missing');
    let base = null, up = null;
    if (f.v === 'log' && take('_')) { if (take('(')) { base = expr(); need(')'); } else base = num(need('num').v); }
    if (at('^') && !T[i].said) {
      i++;
      up = at('(') ? atom() : take('-') ? neg(num(need('num').v)) : num(need('num').v);
      if (/^(?:sin|cos|tan)$/.test(f.v) && same(up, neg(num(1)))) { f.v = `arc${f.v}`; up = null; }
    }
    const spoken = !!take('of');
    let list;
    if (take('(')) {
      list = args();
      need(')');
      if (spoken && at('^')) doubt('what the power belongs to');
      if (spoken && starts() && T[i].k !== 'fn') doubt('how far the function goes');
    } else {
      const minus = !!take('-');
      if (!starts() || T[i].k === 'fn') {
        if (T[i]?.k !== 'fn' || !spoken) unsure('a function of nothing');
      }
      let a = at('id') && !spoken && T[i + 1]?.k === '^' && T[i + 1].up ? unsure('sine x squared') : power();
      while (starts() && T[i].k !== 'fn') a = at('num') ? unsure('a number behind something') : bin('*', a, power());
      if (at('*') && T[i].said && !moving(a)) { i++; a = bin('*', a, power()); while (starts() && T[i].k !== 'fn') a = bin('*', a, power()); }
      if (at('/') || (at('*') && T[i].said && T[i + 1]?.k !== 'fn')) doubt('how far the function goes');
      if (at('+') || at('-')) {
        if (!/^(?:arc)?(?:sin|cos|tan|sec|csc|cot)h?$/.test(f.v)) doubt('how far the function goes');
        if (T[i].said) {
          if (T[i + 1]?.k !== 'fn' && (T[i + 1]?.k !== 'num' || !(!T[i + 2] || ['+', '-', '=', '<', '>', '<=', '>=', ')'].includes(T[i + 2].k)))) doubt('how far the function goes');
          if (T[i + 1].k === 'num') say('I ended the function before the plus or minus.');
        }
      }
      list = [minus ? neg(a) : a];
    }
    let r = f.v === 'exp' ? bin('^', id('e'), list[0]) : f.v === 'cbrt' ? call('nroot', list[0], num(3)) : f.v === 'if' ? cases(list) : call(f.v, ...list);
    if (f.v === 'log' && list.length === 2) r = call('log', list[1], list[0]); // GeoGebra has the base first
    else if (base) r = call('log', list[0], base);
    return up ? bin('^', r, up) : r;
  }
  function cases(list) {
    const rows = [];
    for (let n = 0; n + 1 < list.length; n += 2) rows.push({ when: list[n], then: list[n + 1] });
    return { t: 'cases', rows, rest: list.length % 2 ? list[list.length - 1] : null };
  }
  function braces() { // {x<0: x^2, 2x}, or a limit alone
    need('{');
    const list = [];
    do { const when = relation(); list.push(...(take(':') ? [when, expr()] : [when])); } while (take(','));
    need('}');
    return cases(list);
  }
  function relation() {
    const parts = [expr()], ops = [];
    while (T[i] && ['<', '>', '<=', '>=', '=', '~'].includes(T[i].k)) { ops.push(T[i++].k); parts.push(expr()); }
    const all = ops.length ? { t: 'rel', ops, parts } : parts[0];
    if (at('{')) { const c = braces(); if (c.rows.length || !c.rest) unsure('a limit'); return { t: 'where', body: all, when: c.rest }; }
    return take('&&') ? { t: 'and', a: all, b: relation() } : all;
  }
  const all = relation();
  if (i < T.length) unsure(`"${T.slice(i).map((x) => x.v ?? x.k).join(' ')}" is left over`);
  return all;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- working it out -----------------------------------------------------------------------------------------------
const DO = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sec: (v) => 1 / Math.cos(v), csc: (v) => 1 / Math.sin(v), cot: (v) => 1 / Math.tan(v), arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  ln: Math.log, log: (v, b) => (b === undefined ? Math.log10(v) : Math.log(v) / Math.log(b)), sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, sign: Math.sign, min: Math.min, max: Math.max, nroot: (v, n) => (n % 2 && v < 0 ? -((-v) ** (1 / n)) : v ** (1 / n)) };
const OPS = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b + 1e-12, '>=': (a, b) => a >= b - 1e-12, '=': (a, b) => Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(a), Math.abs(b)) };
function value(n, at) {
  const v = (x) => value(x, at);
  switch (n.t) {
    case 'num': return n.v;
    case 'var': return n.v in at ? at[n.v] : n.v === 'pi' ? Math.PI : n.v === 'e' ? Math.E : unsure(`${n.v} has no value`);
    case 'neg': return -v(n.a);
    case 'bin': {
      const a = v(n.a), b = v(n.b);
      if (n.op === '^' && a < 0 && n.b.t === 'bin' && n.b.op === '/' && n.b.a.t === 'num' && n.b.b.t === 'num' && n.b.b.v % 2 === 1 && Number.isInteger(n.b.a.v)) return (n.b.a.v % 2 ? -1 : 1) * (-a) ** b; // x^(1/3) goes on to the left
      return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : n.op === '/' ? a / b : a ** b;
    }
    case 'cases': for (const r of n.rows) if (v(r.when)) return v(r.then); return n.rest ? v(n.rest) : NaN;
    case 'where': return v(n.when) ? v(n.body) : NaN;
    case 'and': return v(n.a) && v(n.b);
    case 'rel': return n.ops.every((op, i) => OPS[op]?.(v(n.parts[i]), v(n.parts[i + 1])));
    case 'point': return [v(n.a), v(n.b)];
    case 'list': return n.list.map(v);
    case 'call': {
      if (n.f === 'integral') {
        const [a, b] = [v(n.args[0]), v(n.args[1])], N = 2000, h = (b - a) / N, name = n.args[3].v;
        let sum = 0;
        for (let i = 0; i <= N; i++) sum += (i === 0 || i === N ? 1 : i % 2 ? 4 : 2) * value(n.args[2], { ...at, [name]: a + i * h });
        return (sum * h) / 3;
      }
      const slope = (f) => { const h = 1e-5 * Math.max(1, Math.abs(at.x ?? 0)); return (f(h) - f(-h)) / (2 * h); };
      if (n.f === 'ddx') return slope((h) => value(n.args[0], { ...at, x: at.x + h }));
      const own = at[n.f.replace("'", '')];
      if (own && own.t) return n.f.endsWith("'") ? slope((h) => value(own, { ...at, x: v(n.args[0]) + h })) : value(own, { ...at, x: v(n.args[0]) });
      return DO[n.f] ? DO[n.f](...n.args.map(v)) : unsure(`nobody knows ${n.f}`);
    }
    default: return unsure(n.t);
  }
}
const known = (n) => { try { const v = value(n, {}); return typeof v === 'number' && Number.isFinite(v) ? v : null; } catch { return null; } };

const zero = (n) => n.t === 'num' && n.v === 0, one = (n) => n.t === 'num' && n.v === 1;
/** Without "plus 0" and "times 1". */
function tidy(n) {
  if (n.t === 'neg') { const a = tidy(n.a); return a.t === 'neg' ? a.a : a.t === 'num' ? num(-a.v) : neg(a); }
  if (n.t === 'call') return { ...n, args: n.args.map(tidy) };
  if (n.t !== 'bin') return n;
  const a = tidy(n.a), b = tidy(n.b), { op } = n;
  if (a.t === 'num' && b.t === 'num' && (op !== '/' || Number.isInteger(a.v / b.v)) && (op !== '^' || Math.abs(a.v ** b.v) < 1e6)) return num(value(bin(op, a, b), {}));
  if (op === '+') return zero(a) ? b : zero(b) ? a : b.t === 'num' && b.v < 0 ? bin('-', a, num(-b.v)) : b.t === 'neg' ? bin('-', a, b.a) : bin(op, a, b);
  if (op === '-') return zero(b) ? a : zero(a) ? tidy(neg(b)) : b.t === 'num' && b.v < 0 ? bin('+', a, num(-b.v)) : b.t === 'neg' ? bin('+', a, b.a) : bin(op, a, b);
  if (op === '*') return zero(a) || zero(b) ? num(0) : one(a) ? b : one(b) ? a : a.t === 'num' && a.v === -1 ? neg(b) : b.t === 'num' && a.t !== 'num' ? tidy(bin('*', b, a)) : a.t === 'num' && b.t === 'bin' && b.op === '*' && b.a.t === 'num' ? tidy(bin('*', num(a.v * b.a.v), b.b)) : bin(op, a, b);
  if (op === '/') return zero(a) ? num(0) : one(b) ? a : bin(op, a, b);
  return zero(b) ? num(1) : one(b) ? a : bin(op, a, b);
}
const mul = (a, b) => bin('*', a, b), add = (a, b) => bin('+', a, b), sub = (a, b) => bin('-', a, b), div = (a, b) => bin('/', a, b), pow = (a, b) => bin('^', a, b);
const SLOPES = { sin: (u) => call('cos', u), cos: (u) => neg(call('sin', u)), tan: (u) => div(num(1), pow(call('cos', u), num(2))), ln: (u) => div(num(1), u), sqrt: (u) => div(num(1), mul(num(2), call('sqrt', u))), arctan: (u) => div(num(1), add(num(1), pow(u, num(2)))),
  arcsin: (u) => div(num(1), call('sqrt', sub(num(1), pow(u, num(2))))), sinh: (u) => call('cosh', u), cosh: (u) => call('sinh', u) };
/** The derivative by x, or null where it is not known in letters. */
function slope(n) {
  const go = (m) => {
    if (!has(m, 'x')) return num(0);
    if (m.t === 'var') return num(1);
    if (m.t === 'neg') return neg(go(m.a));
    if (m.t === 'call' && SLOPES[m.f]) return mul(SLOPES[m.f](m.args[0]), go(m.args[0]));
    if (m.t !== 'bin') return unsure('no derivative');
    const { op, a, b } = m;
    if (op === '+' || op === '-') return bin(op, go(a), go(b));
    if (op === '*') return add(mul(go(a), b), mul(a, go(b)));
    if (op === '/') return has(b, 'x') ? div(sub(mul(go(a), b), mul(a, go(b))), pow(b, num(2))) : div(go(a), b);
    if (!has(b, 'x')) return mul(mul(b, pow(a, tidy(sub(b, num(1))))), go(a));
    return has(a, 'x') ? unsure('no derivative') : mul(mul(m, a.v === 'e' ? num(1) : call('ln', a)), go(b));
  };
  try { return tidy(go(n)); } catch (e) { if (e instanceof Unsure) return null; throw e; }
}
const put = (n, name, by) => (n.t === 'var' ? (n.v === name ? by : n) : n.t === 'bin' ? bin(n.op, put(n.a, name, by), put(n.b, name, by)) : n.t === 'neg' ? neg(put(n.a, name, by)) : n.t === 'call' ? { ...n, args: n.args.map((a) => put(a, name, by)) } : n);
/** How high a polynomial in x and y goes; NaN for anything else. */
function degree(n) {
  if (!has(n, 'x', 'y')) return 0;
  if (n.t === 'var') return 1;
  if (n.t === 'neg') return degree(n.a);
  if (n.t !== 'bin') return NaN;
  const a = degree(n.a), b = degree(n.b);
  if (n.op === '+' || n.op === '-') return Math.max(a, b);
  if (n.op === '*') return a + b;
  if (n.op === '/') return b === 0 ? a : NaN;
  return n.b.t === 'num' && Number.isInteger(n.b.v) && n.b.v >= 0 ? a * n.b.v : NaN;
}

// --- writing: LaTeX as Desmos takes it, and GeoGebra's own way -----------------------------------------------------
const rank = (n) => (n.t === 'num' && n.v < 0 ? 1 : { bin: { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[n.op], neg: 1 }[n.t] ?? 4);
const digits = (v) => { const s = String(+v.toPrecision(12)); return s.includes('e') ? v.toFixed(12).replace(/0+$/, '').replace(/\.$/, '') : s; };
const paren = (s) => `\\left(${s}\\right)`;
const TEX_OP = { '<=': '\\le', '>=': '\\ge', '<': '<', '>': '>', '=': '=', '~': '\\sim' };
const space = (sign, next) => sign + (/^\\/.test(sign) && /^[a-zA-Z]/.test(next) ? ' ' : '');
function tex(n) {
  const in_ = (m, least) => (rank(m) < least ? paren(tex(m)) : tex(m));
  switch (n.t) {
    case 'num': return digits(n.v);
    case 'var': return n.v === 'pi' || n.v === 'theta' ? `\\${n.v}` : n.v.replace(/_(\d)/, '_{$1}');
    case 'neg': return `-${in_(n.a, 2)}`;
    case 'bin': {
      if (n.op === '/') return `\\frac{${tex(n.a)}}{${tex(n.b)}}`;
      if (n.op === '^') return `${rank(n.a) < 4 || n.a.t === 'call' ? paren(tex(n.a)) : tex(n.a)}^{${tex(n.b)}}`;
      if (n.op === '*') {
        const a = n.a.t === 'num' ? tex(n.a) : in_(n.a, 2), b = in_(n.b, 2), sign = /^[\d.]/.test(b) || /^\\frac/.test(a) && /^\\frac/.test(b) ? '\\cdot' : /\\(?:pi|theta)$/.test(a) && /^[a-z]/i.test(b) ? ' ' : '';
        return a + sign + b;
      }
      { const b = in_(n.b, 2); return `${tex(n.a)}${n.op}${b[0] === '-' ? paren(b) : b}`; }
    }
    case 'call': {
      const a = n.args.map(tex);
      if (n.f === 'sqrt') return `\\sqrt{${a[0]}}`;
      if (n.f === 'nroot') return `\\sqrt[${a[1]}]{${a[0]}}`;
      if (n.f === 'abs') return `\\left|${a[0]}\\right|`;
      if (n.f === 'log') return `\\log${a[1] ? `_{${a[1]}}` : ''}${paren(a[0])}`;
      if (n.f === 'integral') return `\\int_{${a[0]}}^{${a[1]}}${/[+-]/.test(a[2].slice(1)) && rank(n.args[2]) < 2 ? paren(a[2]) : a[2]}d${a[3]}`;
      if (n.f === 'ddx') return `\\frac{d}{dx}${a[0]}`;
      return `${/^(?:floor|ceil|sign)$/.test(n.f) ? `\\operatorname{${n.f}}` : /^.'?$/.test(n.f) ? n.f : `\\${n.f}`}${paren(a.join(','))}`;
    }
    case 'cases': return `\\left\\{${[...n.rows.map((r) => `${tex(r.when)}:${tex(r.then)}`), ...(n.rest ? [tex(n.rest)] : [])].join(',')}\\right\\}`;
    case 'where': return `${tex(n.body)}\\left\\{${tex(n.when)}\\right\\}`;
    case 'and': return `${tex(n.a)}\\right\\}\\left\\{${tex(n.b)}`;
    case 'rel': return n.parts.map(tex).reduce((s, p, i) => s + space(TEX_OP[n.ops[i - 1]], p) + p);
    case 'point': return paren(`${tex(n.a)},${tex(n.b)}`);
    default: return `\\left[${n.list.map(tex).join(',')}\\right]`;
  }
}
function ggbOf(n) {
  const in_ = (m, least) => (rank(m) < least ? `(${ggbOf(m)})` : ggbOf(m));
  switch (n.t) {
    case 'num': return digits(n.v);
    case 'var': return n.v;
    case 'neg': return `-${in_(n.a, 2)}`;
    case 'bin':
      if (n.op === '^') return `${in_(n.a, 4)}^${rank(n.b) === 4 && n.b.t !== 'call' ? ggbOf(n.b) : `(${ggbOf(n.b)})`}`;
      if (n.op === '*') return n.a.t === 'num' && n.b.t === 'var' ? `${ggbOf(n.a)}${n.b.v}` : `${n.a.t === 'num' ? ggbOf(n.a) : in_(n.a, 2)} * ${in_(n.b, 2)}`;
      if (n.op === '/') return `${in_(n.a, 3)} / ${in_(n.b, 3)}`;
      { const b = in_(n.b, 2); return `${ggbOf(n.a)} ${n.op} ${b[0] === '-' ? `(${b})` : b}`; }
    case 'call': {
      const a = n.args.map(ggbOf);
      if (!plainly && (n.f === 'min' || n.f === 'max')) return n.args.length === 2 ? `(((${a[0]}) + (${a[1]}) ${n.f === 'max' ? '+' : '-'} abs((${a[0]}) - (${a[1]}))) / 2)` : unsure('GeoGebra has no such command for functions');
      return n.f === 'log' ? (a[1] ? `log(${a[1]}, ${a[0]})` : `log10(${a[0]})`) : `${{ sign: 'sgn', arcsin: 'asin', arccos: 'acos', arctan: 'atan' }[n.f] || n.f}(${a.join(', ')})`;
    }
    case 'cases': return `If(${[...n.rows.flatMap((r) => [ggbOf(r.when), ggbOf(r.then)]), ...(n.rest ? [ggbOf(n.rest)] : [])].join(', ')})`;
    case 'where': return `If(${ggbOf(n.when)}, ${ggbOf(n.body)})`;
    case 'and': return `${ggbOf(n.a)} && ${ggbOf(n.b)}`;
    case 'rel': return n.parts.map(ggbOf).reduce((s, p, i) => `${s} ${n.ops[i - 1]} ${p}`);
    case 'point': return `(${ggbOf(n.a)}, ${ggbOf(n.b)})`;
    default: return `{${n.list.map(ggbOf).join(', ')}}`;
  }
}
/** For people: "2x^2 sin(x)". */
let plainly = false; // for people max stays max
const words = (n) => { plainly = true; try { return worded(n); } finally { plainly = false; } };
const worded = (n) => ggbOf(n).replace(/(?<!\/ )(?<![\d.])(\d+(?:\.\d+)?) \* (?=[a-z(])/g, '$1').replace(/(?<=\/ [\d.]+) \* | \* (?=\d)/g, ' · ').replace(/ \* /g, ' ').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/&&/g, 'and').replace(/theta/g, 'θ').replace(/pi(?![a-z])/g, 'π');
const rough = (v) => String(+v.toPrecision(2));
const near = (v) => String(+v.toPrecision(5));
/** A number as people write it: 0.75, 2/3, or as it is. */
function nice(v) {
  if (Math.abs(v - +v.toFixed(3)) < 1e-10) return num(+v.toFixed(3));
  for (let q = 3; q <= 400; q++) if (Math.abs(v * q - Math.round(v * q)) < 1e-9) { const f = div(num(Math.abs(Math.round(v * q))), num(q)); return v < 0 ? neg(f) : f; }
  return num(+v.toPrecision(10));
}

// --- what is asked for ---------------------------------------------------------------------------------------------
const N = '(?:[-⊖] ?)?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?: ?/ ?\\d+)?|(?:[-⊖] ?)?\\(\\d+/\\d+\\)', P = `\\(? ?(${N}) ?(?:,| ) ?(${N})(?: ?\\))?`;
const n = (s) => { const v = known(read(s)); return v === null ? unsure(`"${s}" is no number`) : v; };
const FILL = /\b(?:a|an|the|with|and|of|at|that|which|is|has|whose|having|curve|graph|function|goes?|going|pass(?:es|ing)?|on|its)\b|[,.:]/g;
/** Takes out of a sentence what is understood; what stays must mean nothing. */
class Bits {
  constructor(s) { this.s = ` ${s} `; }
  take(re) { const m = this.s.match(re); if (m) this.s = `${this.s.slice(0, m.index)} ${this.s.slice(m.index + m[0].length)}`; return m; }
  num(re) { const m = this.take(new RegExp(`${re}(?: is| of| =| at)* (${N})(?![\\w.])`)); return m ? n(m[1]) : null; }
  point(re) { const m = this.take(new RegExp(`${re} (?:the )?(?:point )?${P}(?![\\w.])`)); return m ? [n(m[1]), n(m[2])] : null; }
  done(more) { const rest = this.s.replace(FILL, ' ').replace(more || /$^/, ' ').trim(); if (rest) unsure(`"${rest}"`); }
}
const THROUGH = '\\b(?:through|contain(?:s|ing))', CENTRE = '\\bcent(?:er|re)(?:ed)?(?: is| at| on| of| =)*';

const between = (v, lo, hi) => ({ t: 'rel', ops: ['<=', '<='], parts: [lo, id(v), hi] });
/** "… from 0 to 2 pi", "… for x > 0" at the end of it: [what stands before, the limit] */
function limits(s, v = 'x') {
  const name = v === 'theta' ? 'theta' : v, ends = (m, a, b) => {
    const lo = read(a.replace(new RegExp(`^${name} ?= ?`), '')), hi = read(b.replace(new RegExp(`^${name} ?= ?`), '')), [p, q] = [known(lo), known(hi)];
    if (p === null || q === null || p >= q) unsure('from where to where');
    return [m, { when: between(v, lo, hi), lo: p, hi: q }];
  };
  const GOES = '(?:goes|going|runs|running|is|values?)', LEAD = `(?:(?:,? ?\\b(?:for|where|when|with|on|in|over|as)\\b)(?: the)?(?: interval)?(?: ${name})?(?: ${GOES})?|,? ${name} ${GOES}| the interval)?`;
  let m = s.match(new RegExp(`^(.*?\\S)${LEAD}(?:,| )+from (.+?) to (.+)$`));
  if (m) return ends(m[1], m[2], m[3]);
  m = s.match(new RegExp(`^(.*?\\S)${LEAD}(?:,| )+between (.+?) and (.+)$`));
  if (m) return ends(m[1], m[2], m[3]);
  m = s.match(new RegExp(`^(.*?\\S)${LEAD}(?:,| )+\\[ ?(.+?) ?, ?(.+?) ?\\]$`));
  if (m) return ends(m[1], m[2], m[3]);
  m = s.match(/^(.*?\S)(?:,? ?\b(?:for|where|when|if|with|only)\b(?: all)?) ([^{}]*[<>][^{}]*)$/) || s.match(/^([^{}]*\S) ?\{([^:{}]+)\}$/);
  if (m) {
    const when = read(m[2]), used = vars(when);
    if (when.t !== 'rel' || used.size > 2 || !used.has(v) || when.ops.some((o) => o === '=' || o === '~')) unsure('the limit');
    const ok = [...used].every((u) => u === v || u === 'pi' || u === 'e');
    if (!ok) unsure('the limit');
    let [lo, hi] = [null, null];
    when.ops.forEach((op, i) => {
      const l = known(when.parts[i]), r = known(when.parts[i + 1]), up = op[0] === '<';
      if (l !== null) { if (up) lo = l; else hi = l; }
      if (r !== null) { if (up) hi = r; else lo = r; }
    });
    return [m[1], { when, lo, hi }];
  }
  return [s, null];
}

const PARAMS_NOT = new Set(['x', 'y', 't', 'r', 'theta', 'pi', 'e']);
const free = (ast) => [...vars(ast)].filter((v) => !PARAMS_NOT.has(v) && !/_/.test(v));
const withLimit = (ast, d) => (d ? { t: 'where', body: ast, when: d.when } : ast);

class Sheet { // the lines that are being written
  constructor(notes, given) { Object.assign(this, { items: [], notes, given, used: new Set(), lo: null, hi: null }); }
  note(s) { if (!this.notes.includes(s)) this.notes.push(s); }
  name(asts, wish) {
    const no = new Set([...this.used, ...asts.flatMap((a) => [...vars(a)])]), got = [...(wish || ''), ...'fghpq'].find((c) => !no.has(c)) || unsure('no name left');
    this.used.add(got);
    return got;
  }
  label(base) { let i = 1; while (this.used.has(`${base}${i}`)) i++; this.used.add(`${base}${i}`); return `${base}${i}`; }
  range(d) { if (d) { if (d.lo !== null) this.lo = Math.min(this.lo ?? d.lo, d.lo); if (d.hi !== null) this.hi = Math.max(this.hi ?? d.hi, d.hi); } }
  /** y = … or f(x) = … */
  fn(ast, { d = null, named = '', what = '', left = '' } = {}) {
    const stray = [...vars(ast)].find((v) => ['y', 't', 'r', 'theta'].includes(v));
    if (stray) unsure(`${stray} in a function of x`);
    const f = this.name([ast], named), all = withLimit(ast, d);
    this.range(d);
    this.items.push({ kind: 'function', name: f, ast: all, latex: `${named || left === 'f' ? `${f}${paren('x')}` : 'y'}=${tex(all)}`, geogebra: `${f}(x) = ${ggbOf(all)}`, what: what || `y = ${words(ast)}${d ? `, only for ${words(d.when)}` : ''}`,
      xml: { type: 'function', label: f, exp: `${f}(x) = ${ggbOf(all)}` } });
    return f;
  }
  made(item) { this.items.push(item); return item; }
  /** Everything that is no function of x: circles, regions, upright lines. */
  relation(ast, d, what) {
    const over = ast.ops.some((o) => o !== '='), all = withLimit(ast, d), deg = Math.max(...ast.parts.map(degree)), v = vars(ast);
    if (over && !v.has('y')) unsure('a region of x alone');
    const label = this.label(over ? 'region' : 'eq'), g = d ? `${ggbOf(ast)} && ${ggbOf(d.when)}` : ggbOf(ast);
    if (d && !over) unsure('a part of such a curve');
    if (!Number.isFinite(deg) && !over) this.note('GeoGebra may not draw this kind of equation.');
    this.range(d);
    this.made({ kind: over ? 'region' : 'equation', ast: all, latex: tex(all), geogebra: g, what: what || `${over ? 'where ' : ''}${words(ast)}${d ? `, only for ${words(d.when)}` : ''}`,
      xml: over ? { type: 'functionnvar', label, exp: `${label}(x, y) = ${g}`, as: 'inequality' } : { type: deg === 1 ? 'line' : deg === 2 ? 'conic' : 'implicitpoly', label, exp: `${label}: ${g}` } });
  }
  sliders() { // in front of the lines that need them
    const want = [...new Set(this.items.flatMap((i) => (i.kind === 'fit' ? [] : free(i.ast))))].sort(), own = new Set(this.used);
    for (const g of Object.keys(this.given)) if (!want.includes(g)) unsure(`there is no ${g}`);
    const made = want.filter((v) => !own.has(v)).map((v) => {
      const g = this.given[v] || {}, lo = g.lo ?? Math.min(-10, 2 * (g.v ?? 0)), hi = g.hi ?? Math.max(10, 2 * (g.v ?? 0)), base = this.items.some((i) => JSON.stringify(i.ast).includes(`{"t":"bin","op":"^","a":{"t":"var","v":"${v}"}`) && !JSON.stringify(i.ast).includes(`"v":"${v}"},"b":{"t":"num"`)), val = g.v ?? (base && hi >= 2 ? 2 : lo <= 1 && hi >= 1 ? 1 : lo);
      if (g.lo !== undefined) this.note(`In Desmos, click the ends of the slider of ${v} to set them to ${near(lo)} and ${near(hi)}.`);
      return { kind: 'slider', name: v, value: val, ast: num(val), latex: `${v}=${digits(val)}`, geogebra: `${v} = Slider(${digits(lo)}, ${digits(hi)}, 0.1)`, set: `SetValue(${v}, ${digits(val)})`, what: `a slider for ${v}, now ${digits(val)}`, xml: { type: 'numeric', label: v, lo, hi, val } };
    });
    this.items.unshift(...made);
  }
}

const NOUN = /^(?:(?:the|a|an) )?(?:function|equation|curve|graph|line|parabola|circle|ellipse|relation|inequality|region|expression|formula|polar (?:curve|equation|graph)|plot)s?:? (?:of |where |with |for |is )*(?=\S*.*[=<>])/;
/** A function of x, whatever stands in front of it. */
function curve(s, notes) {
  s = s.replace(/^(?:(?:the|a) )?(?:function|curve|graph)(?: of)? /, '').trim();
  const m = s.match(/^(?:y|([fgh])\(x\)) ?= ?(.+)$/);
  s = m ? m[2] : s.replace(/^the /, '');
  if (!m && /^a /.test(s)) { const rest = s.slice(2); if (free(read(rest)).length) return read(s, { notes }); s = rest; }
  const ast = read(s, { notes });
  if (!m && !has(ast, 'x')) unsure('no x in it');
  if (['rel', 'point', 'list', 'and'].includes(ast.t)) unsure('no function');
  return ast;
}
const placeOf = (s) => { const m = s.match(new RegExp(`^(?:the )?(?:point )?(?:where )?(?:x ?= ?)?(${N}|[^,]*pi[^,]*)$`)) ; if (m) return read(m[1]); const p = s.match(new RegExp(`^(?:the )?(?:point )?${P}$`)); return p ? Object.assign(read(p[1]), { y: n(p[2]) }) : unsure('where it touches'); };

function tangent(sheet, f, ast, at) {
  const a = known(at), k = slope(ast), y0 = value(ast, a === null ? {} : { x: a });
  if (a === null || !k || !Number.isFinite(y0)) unsure('no tangent there');
  if (at.y !== undefined && Math.abs(at.y - y0) > 1e-6) unsure('that point is not on the curve');
  const m = value(k, { x: a });
  if (!Number.isFinite(m)) unsure('no tangent there');
  const neat = [m, y0 - m * a].every((v) => Math.abs(v - +v.toFixed(3)) < 1e-9), y = neat ? tidy(add(mul(num(+m.toFixed(3)), X), num(+(y0 - m * a).toFixed(3)))) : tidy(add(mul(put(k, 'x', at), sub(X, at)), put(ast, 'x', at)));
  const label = sheet.label('t');
  sheet.made({ kind: 'tangent', ast: y, latex: `y=${tex(y)}`, geogebra: `${label}: Tangent(${ggbOf(at)}, ${f})`, what: `the tangent at x = ${words(at)}, y = ${neat ? words(y) : `${near(m)}x ${y0 - m * a < 0 ? '-' : '+'} ${near(Math.abs(y0 - m * a))}`}`, xml: { type: 'line', label, cmd: 'Tangent', in: [ggbOf(at), f] } });
  const p = { t: 'point', a: at, b: num(+y0.toPrecision(10)) }, q = sheet.label('P');
  sheet.made({ kind: 'point', ast: p, latex: tex({ t: 'point', a: at, b: call(f, at) }), geogebra: `${q} = ${ggbOf(p)}`, what: 'the point where it touches', xml: { type: 'point', label: q, exp: ggbOf(p), at: [a, y0] } });
}
function derivative(sheet, f, ast) {
  const k = slope(ast) || unsure('no derivative'), label = `${f}d`, g = sheet.name([ast, k]);
  sheet.made({ kind: 'function', name: g, ast: k, latex: `${g}${paren('x')}=\\frac{d}{dx}${f}${paren('x')}`, geogebra: `${label}(x) = Derivative(${f})`, what: `its derivative, ${words(k)}`, xml: { type: 'function', label, exp: `${label}(x) = ${ggbOf(k)}` } });
}
function integral(sheet, f, ast) {
  const g = sheet.name([ast]), label = `${f}i`;
  if (!Number.isFinite(value(ast, Object.fromEntries([['x', 0], ...free(ast).map((v) => [v, 1])])))) unsure('no integral from 0');
  sheet.note('Any constant can be added to an integral. In Desmos I drew the one that is 0 at x = 0.');
  sheet.made({ kind: 'function', name: g, ast: call('integral', num(0), X, put(ast, 'x', id('t')), id('t')), latex: `${g}${paren('x')}=\\int_{0}^{x}${f}${paren('t')}dt`, geogebra: `${label}(x) = Integral(${f})`, what: 'its integral', xml: { type: 'function', label, cmd: 'Integral', in: [f] } });
}
/** The area under one curve, or between two. */
function area(sheet, [f, F], [g, G], d) {
  const under = !G, other = G || num(0), gap = (x) => value(F, { x }) - value(other, { x });
  let { lo, hi } = d || {};
  let [A, B] = [nice(lo ?? 0), nice(hi ?? 0)];
  if (d) { if (lo === null || hi === null) unsure('from where to where'); [A] = d.when.parts; B = d.when.parts[2] || B; if (d.when.ops.length !== 2) unsure('from where to where'); if (d.when.ops[0][0] === '>') [A, B] = [B, A]; }
  else {
    const roots = [];
    const STEP = 1 / 64;
    for (let x = -60; x <= 60; x += STEP) {
      const a = gap(x), b = gap(x + STEP);
      if (Math.abs(a) < 1e-12) { roots.push(x); continue; }
      if (Math.abs(b) < 1e-12 || !(a * b < 0)) continue;
      let [p, q] = [x, x + STEP];
      for (let i = 0; i < 80; i++) { const m = (p + q) / 2; if (gap(p) * gap(m) <= 0) q = m; else p = m; }
      if (Math.abs(gap(p)) < 1e-6) roots.push((p + q) / 2);
    }
    if (roots.length < 2 || roots.length > 4) unsure('they do not close in one area');
    [lo, hi] = [roots[0], roots.at(-1)];
    [A, B] = [nice(lo), nice(hi)];
  }
  const size = value(call('integral', num(lo), num(hi), call('abs', sub(F, other)), X), {}), net = value(call('integral', num(lo), num(hi), sub(F, other), X), {});
  if (!Number.isFinite(size)) unsure('the area has no size');
  const F_ = call(f, X), G_ = under ? num(0) : call(g, X), crossing = Math.abs(Math.abs(net) - size) > 1e-6 * Math.max(1, size);
  const [low, high] = crossing ? [call('min', F_, G_), call('max', F_, G_)] : net >= 0 ? [G_, F_] : [F_, G_], when = between('x', A, B);
  if (crossing) sheet.note(under ? 'The number that GeoGebra shows counts what lies below the axis as minus.' : 'The curves cross in between: the number that GeoGebra shows is the difference of the parts, not their sum.');
  sheet.range({ lo, hi });
  const label = sheet.label('area'), into = under ? [f, ggbOf(A), ggbOf(B)] : [...(net >= 0 ? [f, g] : [g, f]), ggbOf(A), ggbOf(B)];
  const ast = { t: 'where', body: { t: 'rel', ops: ['<=', '<='], parts: [low, Y, high] }, when };
  sheet.made({ kind: 'region', ast, latex: tex(ast), geogebra: `${label} = ${under ? 'Integral' : 'IntegralBetween'}(${into.join(', ')})`, what: `the area from ${words(A)} to ${words(B)}`, xml: { type: 'numeric', label, cmd: under ? 'Integral' : 'IntegralBetween', in: into } });
  const sum = call('integral', A, B, crossing ? call('abs', sub(F_, G_)) : net >= 0 ? (under ? F_ : sub(F_, G_)) : under ? neg(F_) : sub(G_, F_), X);
  sheet.made({ kind: 'value', ast: sum, value: size, latex: tex(sum), geogebra: '', what: `its size, about ${near(size)}` });
}
function points(sheet, list, fit) {
  if (!list.length || list.length > 200) unsure('no points');
  for (const [x, y] of list) sheet.range({ lo: x, hi: x, y });
  const col = (i) => ({ t: 'list', list: list.map((p) => num(p[i])) }), all = { t: 'list', list: list.map(([x, y]) => ({ t: 'point', a: num(x), b: num(y) })) }, label = sheet.label('l');
  const many = list.length > 1 && fit;
  sheet.made({ kind: 'points', ast: all, points: list, latex: many ? `x_{1}=${tex(col(0))}\ny_{1}=${tex(col(1))}\n\\left(x_{1},y_{1}\\right)` : list.map(([x, y]) => tex({ t: 'point', a: num(x), b: num(y) })).join('\n'), geogebra: `${label} = ${ggbOf(all)}`, what: list.length === 1 ? 'the point' : `${list.length} points`, xml: { type: 'list', label, exp: ggbOf(all) } });
  if (!fit) return;
  const need = { linear: 2, quadratic: 3, exponential: 2 }[fit];
  if (new Set(list.map((p) => p[0])).size < need + (list.length > need ? 0 : 0) || list.length < need) unsure('too few points');
  if (fit === 'exponential' && list.some((p) => p[1] <= 0)) unsure('an exponential curve needs values above 0');
  const w = solve(list.map(([x]) => (fit === 'quadratic' ? [x * x, x, 1] : [x, 1])), list.map((p) => (fit === 'exponential' ? Math.log(p[1]) : p[1]))), f = sheet.label(fit === 'linear' ? 'fit' : 'fit');
  const r = (v) => num(+v.toPrecision(8));
  const ast = tidy(fit === 'linear' ? add(mul(r(w[0]), X), r(w[1])) : fit === 'quadratic' ? add(add(mul(r(w[0]), pow(X, num(2))), mul(r(w[1]), X)), r(w[2])) : mul(r(Math.exp(w[1])), pow(id('e'), mul(r(w[0]), X))));
  if (fit === 'exponential') sheet.note('For an exponential curve Desmos and GeoGebra may give slightly different numbers.');
  const model = { linear: 'mx_{1}+b', quadratic: 'ax_{1}^{2}+bx_{1}+c', exponential: 'ab^{x_{1}}' }[fit], cmd = { linear: 'FitLine', quadratic: 'FitPoly', exponential: 'FitExp' }[fit], into = fit === 'quadratic' ? [label, '2'] : [label];
  sheet.made({ kind: 'fit', ast, latex: `y_{1}\\sim ${model}`, geogebra: `${fit === 'linear' ? `${f}: ` : `${f}(x) = `}${cmd}(${into.join(', ')})`, what: `the best ${fit === 'linear' ? 'line' : `${fit} curve`} through them, about y = ${words(tidy(shorter(ast)))}`, xml: { type: fit === 'linear' ? 'line' : 'function', label: f, cmd: fit === 'linear' ? 'FitLineY' : cmd, in: into } });
}
const shorter = (a) => (a.t === 'num' ? num(+a.v.toPrecision(4)) : a.t === 'bin' ? bin(a.op, shorter(a.a), shorter(a.b)) : a.t === 'neg' ? neg(shorter(a.a)) : a);
/** Least squares. */
function solve(rows, ys) {
  const k = rows[0].length, M = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)), rows.reduce((s, r, q) => s + r[i] * ys[q], 0)]);
  for (let i = 0; i < k; i++) {
    let p = i;
    for (let j = i + 1; j < k; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    [M[i], M[p]] = [M[p], M[i]];
    if (Math.abs(M[i][i]) < 1e-12) unsure('no such curve');
    for (let j = 0; j < k; j++) if (j !== i) { const q = M[j][i] / M[i][i]; for (let c = i; c <= k; c++) M[j][c] -= q * M[i][c]; }
  }
  return M.map((r, i) => r[k] / r[i]);
}

const shifted = (v, by) => tidy(sub(v, num(by)));
const square = (a) => pow(a, num(2));
// Each knows one kind of request by its first words. It either writes lines, or it is not sure.
const SHAPES = [
  // x = cos t, y = sin t
  [/^(?:the )?(?:parametric (?:curve|equations?|graph) ?(?:with|of|where|:)? ?)?\(? ?x(?:\(t\))? ?= ?(.*\bt\b.*?|[^,]*[^a-z,]t\b[^,]*?)(?: ?,(?: and)?| and| ;) ?y(?:\(t\))? ?= ?(.+)$/, (m, sheet) => {
    const [ys, d] = limits(m[2], 't'), x = read(m[1], { notes: sheet.notes }), y = read(ys, { notes: sheet.notes });
    if (has([x, y], 'x', 'y', 'r', 'theta') || !has([x, y], 't')) unsure('no curve of t');
    let [lo, hi] = d ? [d.when.parts[0], d.when.parts[2]] : [num(0), mul(num(2), id('pi'))];
    if (d && (d.when.ops.length !== 2 || d.when.ops[0][0] === '>')) unsure('from where to where');
    if (!d) {
      const at = (t) => [x, y].map((a) => value(a, { ...Object.fromEntries(free([x, y]).map((v) => [v, 1])), t }));
      if (![0.3, 1.1, 2.7].every((t) => at(t).every((v, i) => Math.abs(v - at(t + 2 * Math.PI)[i]) < 1e-9))) [lo, hi] = [num(-5), num(5)];
      sheet.note(`Nothing was said about t, so I let it go from ${words(lo)} to ${words(hi)}.`);
    }
    const whole = tidy(zero(lo) ? mul(hi, id('t')) : add(lo, mul(tidy(sub(hi, lo)), id('t')))), pt = { t: 'point', a: put(x, 't', whole), b: put(y, 't', whole) }, label = sheet.label('c');
    sheet.note('Desmos lets t go from 0 to 1, so the whole way is fitted into that.');
    sheet.made({ kind: 'parametric', ast: { t: 'point', a: x, b: y }, from: known(lo), to: known(hi), latex: tex(pt), geogebra: `${label} = Curve(${ggbOf(x)}, ${ggbOf(y)}, t, ${ggbOf(lo)}, ${ggbOf(hi)})`, what: `x = ${words(x)}, y = ${words(y)} for t from ${words(lo)} to ${words(hi)}`, xml: { type: 'curvecartesian', label, cmd: 'CurveCartesian', in: [ggbOf(x), ggbOf(y), 't', ggbOf(lo), ggbOf(hi)] } });
  }],
  // r = 1 + cos theta
  [/^(?:r(?: ?\(theta\))? ?= ?.*|(?:a |the )?cardioid|(?:a |the )?rose(?: curve)? with (\d+) (?:petals|leaves)|(?:a |the )?(?:archimedean )?spiral)$/, (m, sheet) => {
    let [s, d] = /^r/.test(m[0]) && !m[1] && /=/.test(m[0]) ? limits(m[0], 'theta') : [m[0], null];
    const petals = +m[1];
    if (petals && petals % 4 === 2) unsure('no rose has so many petals');
    if (petals === 0) unsure('no petals');
    s = petals ? `r = cos(${petals % 2 ? petals : petals / 2} theta)` : /cardioid/.test(s) ? 'r = 1 + cos(theta)' : /spiral/.test(s) ? 'r = theta' : s;
    const r = read(s.replace(/^r(?: ?\(theta\))? ?= ?/, ''), { notes: sheet.notes });
    if (has(r, 'x', 'y', 't', 'r')) unsure('no polar curve');
    if (d && (d.when.ops.length !== 2 || d.when.ops[0][0] === '>')) unsure('from where to where');
    const at = (q) => value(r, { ...Object.fromEntries(free(r).map((v) => [v, 1])), theta: q }), closed = [0.3, 1.1, 2.7].every((q) => Math.abs(at(q) - at(q + 2 * Math.PI)) < 1e-9);
    const T = id('t'), rt = put(r, 'theta', T), [lo, hi] = d ? [d.when.parts[0], d.when.parts[2]] : [num(0), mul(num(closed ? 2 : 12), id('pi'))], label = sheet.label('c'), into = [mul(rt, call('cos', T)), mul(rt, call('sin', T)), T, lo, hi].map(ggbOf);
    sheet.made({ kind: 'polar', ast: r, from: known(lo), to: known(hi), latex: `r=${tex(withLimit(r, d))}`, geogebra: `${label} = Curve(${into.join(', ')})`, what: `r = ${words(r)}${d ? ` for ${words(d.when)}` : ''}`, xml: { type: 'curvecartesian', label, cmd: 'CurveCartesian', in: into } });
  }],
  [/^(?:the |an? )?area (?:enclosed |bounded |region )?between (?:the )?(?:curves? |graphs? (?:of )?|functions? )?(.+)$/, (m, sheet) => {
    let [s, d] = limits(m[1]);
    if (!d) s = m[1];
    const cut = s.split(/ and /);
    if (cut.length !== 2) unsure('which two');
    const [F, G] = cut.map((c) => (/^(?:the )?x.axis$/.test(c) || /^y ?= ?0$/.test(c) ? null : curve(c, sheet.notes)));
    if (!F || free([F, G || num(0)]).length) unsure('which two');
    const f = sheet.fn(F, { left: 'f' });
    area(sheet, [f, F], G ? [sheet.fn(G, { left: 'f' }), G] : [], d);
  }],
  [/^(?:the |an? )?(?:area under|(?:definite )?integral of) (?:the )?(?:curve |graph )?(?:of )?(.+)$/, (m, sheet) => {
    const [s, d] = limits(m[1]);
    if (!d && /area/.test(m[0])) unsure('from where to where');
    const F = curve(s, sheet.notes), f = sheet.fn(F, { left: 'f' });
    if (!d) return integral(sheet, f, F);
    if (free(F).length) unsure('an area with sliders');
    return area(sheet, [f, F], [], d);
  }],
  [/^(?:the |an? )?(?:first )?derivative of (?:the )?(.+)$/, (m, sheet) => { const F = curve(m[1], sheet.notes); derivative(sheet, sheet.fn(F, { left: 'f' }), F); }],
  [/^(?:the |a )?tangent(?: line)? (?:to|of|on) (?:the )?(?:curve |graph (?:of )?|function )?(.+?),? (?:at|in|where) (.+)$/, (m, sheet) => {
    const F = curve(m[1], sheet.notes);
    if (free(F).length) unsure('a tangent with sliders');
    tangent(sheet, sheet.fn(F, { left: 'f' }), F, placeOf(m[2]));
  }],
  [/^(?:a |the )?(unit )?circle\b(?!.*=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[2]), mid = b.point(CENTRE) || b.point('\\bat'), c = mid || [0, 0], over = b.num('\\bdiameter');
    let r = m[1] ? 1 : b.num('\\bradius') ?? (over === null ? null : over / 2);
    const via = r === null ? b.point(THROUGH) : null;
    if (via) r = Math.hypot(via[0] - c[0], via[1] - c[1]);
    b.done();
    if (!(r > 0)) unsure('how large');
    const rr = +(r * r).toPrecision(12);
    if (!m[1] && !mid) sheet.note('Nothing was said about its centre, so it is at the origin.');
    sheet.relation({ t: 'rel', ops: ['='], parts: [add(square(shifted(X, c[0])), square(shifted(Y, c[1]))), num(rr)] }, null, `a circle around (${c.map(near).join(', ')}) with radius ${near(r)}`);
    sheet.box = [c[0] - r, c[0] + r, c[1] - r, c[1] + r];
  }],
  [/^(?:an? |the )?ellipse\b(?!.*=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[1]), c = b.point(CENTRE) || [0, 0], w = b.num('\\bwidth'), h = b.num('\\bheight'), ab = b.take(new RegExp(`\\bsemi-? ?axes (?:of )?(${N}) and (${N})`));
    b.done();
    const [p, q] = ab ? [n(ab[1]), n(ab[2])] : w && h ? [w / 2, h / 2] : unsure('how large');
    if (!(p > 0 && q > 0)) unsure('how large');
    sheet.relation({ t: 'rel', ops: ['='], parts: [add(div(square(shifted(X, c[0])), num(p * p)), div(square(shifted(Y, c[1])), num(q * q))), num(1)] }, null, `an ellipse around (${c.map(near).join(', ')}), ${near(2 * p)} wide and ${near(2 * q)} high`);
    sheet.box = [c[0] - p, c[0] + p, c[1] - q, c[1] + q];
  }],
  [/^(?:a |the )?(?:(?:simple |basic )?parabola|quadratic(?: (?:function|curve))?)\b(?!.*=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[1]);
    if (sheet.slide) { b.done(); return sheet.fn(add(add(mul(id('a'), square(X)), mul(id('b'), X)), id('c'))); }
    const vertex = b.point('\\bvertex(?: is| at| =| of| in)*'), roots = b.take(new RegExp(`\\b(?:roots|zeros|zeroes|x.intercepts)(?: at| of| are)* (?:x ?= ?)?(${N}) and (?:x ?= ?)?(${N})(?![\\w.])`)), three = !vertex && !roots && b.take(new RegExp(`${THROUGH} (?:the )?(?:points )?${P}(?: ?,(?: and)?| and) ?${P}(?: ?,(?: and)?| and) ?${P}(?![\\w.])`));
    const via = !three && b.point(THROUGH);
    b.done();
    if (three) {
      const p = [[1, 2], [3, 4], [5, 6]].map(([i, j]) => [n(three[i]), n(three[j])]);
      if (new Set(p.map((q) => q[0])).size < 3) unsure('three points');
      const w = solve(p.map(([x]) => [x * x, x, 1]), p.map((q) => q[1])).map((v) => (Math.abs(v) < 1e-10 ? 0 : v));
      if (!w[0]) unsure('they lie on a line');
      return sheet.fn(tidy(add(add(mul(nice(w[0]), square(X)), mul(nice(w[1]), X)), nice(w[2]))));
    }
    const shape = vertex ? square(shifted(X, vertex[0])) : roots ? mul(shifted(X, n(roots[1])), shifted(X, n(roots[2]))) : square(X), up = vertex ? vertex[1] : 0;
    let a = 1;
    if (via) {
      const base = value(shape, { x: via[0] });
      a = (via[1] - up) / base;
      if (Math.abs(base) < 1e-12 || !a) unsure('no such parabola');
    } else if (vertex || roots) sheet.note('Many parabolas fit that; I took the plain one that opens upwards.');
    return sheet.fn(tidy(add(mul(nice(a), shape), nice(up))));
  }],
  [/^(?:a |the )?(horizontal |vertical |straight )?line\b(?! of best)(?! ?:? ?[xy] ?=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[2]), kind = (m[1] || '').trim(), num_ = (v) => nice(+v.toPrecision(12));
    if (kind === 'horizontal' || kind === 'vertical') {
      const p = b.point(THROUGH), at = p ? p[kind === 'vertical' ? 0 : 1] : b.num(`\\b(?:at|through)(?: ${kind === 'vertical' ? 'x' : 'y'})?`);
      b.done();
      if (at === null) unsure('where');
      return kind === 'vertical' ? sheet.relation({ t: 'rel', ops: ['='], parts: [X, num(at)] }, null) : sheet.fn(num(at));
    }
    if (sheet.slide) { b.done(); return sheet.fn(add(mul(id('m'), X), id('b'))); }
    const two = b.take(new RegExp(`(?:${THROUGH}|\\bfrom|\\bbetween|\\bconnecting|\\bjoining) (?:the )?(?:points? )?${P}(?: ?,(?: and)?| and| to) ?(?:the point )?${P}(?![\\w.])`));
    if (two) {
      if (/from|between|connecting|joining/.test(two[0])) unsure('a piece of a line or all of it');
      b.done();
      const [x1, y1, x2, y2] = two.slice(1).map(n);
      if (x1 === x2) return y1 === y2 ? unsure('one point twice') : sheet.relation({ t: 'rel', ops: ['='], parts: [X, num(x1)] }, null);
      const k = (y2 - y1) / (x2 - x1);
      return sheet.fn(tidy(add(mul(num_(k), X), num_(y1 - k * x1))));
    }
    const k = b.num('\\b(?:slope|gradient)'), cut = b.num('\\b(?:y.?)?intercept'), via = cut === null ? b.point(THROUGH) : null;
    b.done();
    if (k === null || (cut === null && !via)) unsure('which line');
    return sheet.fn(tidy(add(mul(nice(k), X), num_(via ? via[1] - k * via[0] : cut))));
  }],
  [/^(?:a |the )?(sin|cos)(?:ine)? (?:wave|curve|function|graph)\b(?!.*=)(.*)$/, (m, sheet) => {
    let [s, d] = limits(`w ${m[2]}`.trim());
    if (!d) s = `w ${m[2]}`;
    const b = new Bits(s.replace(/^w/, ''));
    if (sheet.slide) { b.done(); return sheet.fn(add(mul(id('a'), call(m[1], add(mul(id('b'), X), id('c')))), id('d')), { d }); }
    const amp = b.num('\\bamplitude') ?? 1, up = b.num('\\bmidline(?: y =)?') ?? 0, p = b.take(/\bperiod(?: is| of| =)* ((?:[\d./()]+ ?)?(?:pi\b(?: ?[/⊘] ?\d+)?)?)(?=\s|,|$)/), period = p && p[1].trim() ? read(p[1]) : null;
    b.done();
    if (!(amp > 0) || (period && !(known(period) > 0))) unsure('no such wave');
    const inPi = period && known(period) / Math.PI, k = !period ? num(1) : has(period, 'pi') ? nice(2 / inPi) : div(mul(num(2), id('pi')), period);
    return sheet.fn(tidy(add(mul(num(amp), call(m[1], mul(k, X))), num(up))), { d });
  }],
  [/^(?:a |the )?(standard )?(?:normal|gauss(?:ian)?|bell)(?: curve| distribution| shaped curve)*\b(?!.*=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[2]), mean = b.num('\\bmean'), sd = b.num('\\b(?:standard deviation|sd|sigma)');
    b.done(/\bcurve|\bdistribution/g);
    if ((mean === null) !== (sd === null) || (sd !== null && !(sd > 0)) || (m[1] && sd !== null)) unsure('mean and standard deviation');
    const [M, S] = [mean ?? 0, sd ?? 1], z = tidy(div(shifted(X, M), num(S)));
    sheet.fn(tidy(mul(div(num(1), tidy(mul(num(S), call('sqrt', mul(num(2), id('pi')))))), pow(id('e'), neg(div(square(z), num(2)))))), { what: `a normal curve with mean ${near(M)} and standard deviation ${near(S)}` });
    sheet.range({ lo: M - 4 * S, hi: M + 4 * S });
  }],
  [/^(?:an? |the )?(?:exponential )?(?:function (?:of|for) )?(?:exponential )?(decay|growth)\b(?!.*=)(.*)$/, (m, sheet) => {
    const b = new Bits(m[2].replace(/ ?%/g, ' percent')), down = m[1] === 'decay', from = b.num('\\b(?:start(?:s|ing)?(?: value)?(?: at| from| with)?|beginning (?:at|with)|initial (?:value|amount))'), unit = '(?: (?:second|minute|hour|day|week|month|year)s?)?';
    const half = b.take(new RegExp(`${down ? '\\(1/2\\) ?-? ?life' : '\\bdoubl(?:es|ing)(?: time)?'}(?: is| of| every| each)* (${N})(?![\\w.])${unit}`)), pct = b.take(new RegExp(`\\b(?:${down ? 'los(?:es|ing)|decreas(?:es|ing)|decay(?:s|ing)|fall(?:s|ing)' : 'grow(?:s|ing)|increas(?:es|ing)|gain(?:s|ing)'})?(?: by| at)? (${N}) percent(?: (?:per|a|an|each|every) (?:second|minute|hour|day|week|month|year))?`)), k = half || pct ? null : b.num('\\b(?:rate|constant)');
    b.done();
    const start = from === null ? null : num(from), right = { when: { t: 'rel', ops: ['>='], parts: [X, num(0)] }, lo: 0, hi: null };
    if (!half && !pct && k === null) {
      if (start) unsure('how fast');
      return sheet.fn(mul(id('a'), pow(id('e'), down ? neg(mul(id('k'), X)) : mul(id('k'), X))), { d: right });
    }
    if (!start) unsure('where it starts');
    const speed = half ? n(half[1]) : pct ? n(pct[1]) / 100 : k;
    if (!(speed > 0) || (pct && down && speed >= 1)) unsure('how fast');
    if (k !== null) sheet.note('I took the rate as the k in e^(kx).');
    sheet.fn(mul(start, half ? pow(down ? num(0.5) : num(2), div(X, num(speed))) : pct ? pow(num(+(1 + (down ? -speed : speed)).toPrecision(12)), X) : pow(id('e'), down ? neg(mul(num(k), X)) : mul(num(k), X))), { d: right });
    return sheet.range({ lo: 0, hi: half ? 5 * speed : 5 / speed });
  }],
  [/^(?:(?:the |a |these |a scatter ?plot (?:of|with|for) )*(?:the )?(?:points?|table|data|scatter ?plot|(?:linear |quadratic |exponential )?regression|(?:straight )?line of best fit|best.fit line|trend ?line)\b|\( ?[-⊖]?[\d.]+ ?, ?[-⊖]?[\d.]+ ?\))(.*)$/, (m, sheet) => {
    const b = new Bits(m[0]), list = [], pair = new RegExp(`\\( ?(${N}) ?, ?(${N}) ?\\)`);
    for (let p; (p = b.take(pair));) list.push([n(p[1]), n(p[2])]);
    if (!list.length) {
      const row = `((?:${N})(?:(?: ?,(?: and)? ?| and | )(?:${N}))*)`, t = b.take(new RegExp(`\\bx(?: ?=| values?| is| are|:)* ${row}(?: ?,(?: and)?| and| ;)? ?y(?: ?=| values?| is| are|:)* ${row}(?![\\w.])`));
      if (t) {
        const [xs, ys] = [t[1], t[2]].map((r) => r.match(new RegExp(N, 'g')).map(n));
        if (xs.length !== ys.length) unsure('as many x as y');
        xs.forEach((x, i) => list.push([x, ys[i]]));
      } else { const one_ = b.take(new RegExp(`\\bpoint(?: at)? ${P}(?![\\w.])`)); if (one_) list.push([n(one_[1]), n(one_[2])]); }
    }
    const kind = b.take(/\b(quadratic|exponential|linear)\b/)?.[1], fit = b.take(/\b(?:regressions?|(?:straight )?line of best fit|best.fit line|trend ?line|(?:curve|line) (?:of best fit|that fits(?: best)?)|(?:line )?fit)\b/);
    if (kind && !fit) unsure('which curve');
    b.done(/\b(?:points?|table|data|scatter ?plot|for|to|through|these|values?|them|add|show|draw|find)\b/g);
    points(sheet, list, fit ? kind || 'linear' : '');
  }],
];

const PIECE = /^(?:(?:y|f\(x\)) ?= ?)?(.+?),? (?:if|when|for|where) (.+)$/, OTHER = /^(?:(?:y|f\(x\)) ?= ?)?(?:(.+?) (?:otherwise|elsewhere|everywhere else|for all other x|else)|(?:otherwise|else),? (.+))$/;
/** "x squared for x < 0, 2x otherwise" */
function pieces(s, sheet) {
  const told = /^(?:(?:a|the) )?piecewise\b/.test(s);
  const body = s.replace(/^(?:(?:a|the) )?piecewise(?: function)?(?: with| of| that is| where|:|,)* ?/, '').replace(/^(y|f\(x\)) ?= ?\{([^{}]+)\}$/, '$1 = {$2}');
  if (/\{/.test(body)) return false;
  const parts = body.split(/\s*[,;]\s*(?:and )?(?=\S)| and (?![-⊖]?\d+(?:\s*$|,))/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || !parts.every((p) => PIECE.test(p) || OTHER.test(p))) return told ? unsure('the pieces') : false;
  const rows = [];
  let rest = null;
  parts.forEach((p, i) => {
    const o = p.match(OTHER);
    if (o) { if (i !== parts.length - 1) unsure('what comes after "otherwise"'); rest = read(o[1] || o[2], { notes: sheet.notes }); return; }
    const m = p.match(PIECE), c = m[2].match(/^x (?:is )?between (.+) and (.+)$/), when = c ? between('x', read(c[1]), read(c[2])) : read(m[2]);
    if (when.t !== 'rel' || !same([...vars(when)].filter((v) => v !== 'pi' && v !== 'e'), ['x']) || when.ops.includes('=')) unsure('when');
    rows.push({ when, then: read(m[1], { notes: sheet.notes }) });
  });
  if (!rows.length) return false;
  for (let x = -20; x <= 20; x += 0.37) { // two pieces for the same x would be a guess
    const on = rows.filter((r) => value(r.when, { x }));
    if (on.length > 1) unsure('two pieces at the same place');
  }
  sheet.fn({ t: 'cases', rows, rest }, { what: `${rows.length + (rest ? 1 : 0)} pieces: ${[...rows.map((r) => `${words(r.then)} for ${words(r.when)}`), ...(rest ? [`${words(rest)} otherwise`] : [])].join(', ')}` });
  return true;
}

/** An equation, an inequality or a bare function of x. */
function formula(s, sheet) {
  const named = s.match(/^([a-z])\(([xt])\) ?= ?(.+)$/);
  if (named) {
    const [body, d] = limits(named[3], named[2]), ast = read(body, { notes: sheet.notes });
    if (named[2] === 'x') return sheet.fn(ast, { d, named: named[1] });
    if (has(ast, 'x', 'y', 'r', 'theta')) unsure('t and x');
    sheet.note('t is on the x-axis.');
    const over = d && { ...d, when: { ...d.when, parts: d.when.parts.map((p) => put(p, 't', X)) } };
    return sheet.fn(put(ast, 't', X), { d: over, named: named[1] });
  }
  if (/[=<>]/.test(s.replace(/\{.*$/, '').replace(/ (?:for|where|when|if|with|only) .*$/, ''))) {
    const [body, d] = limits(s);
    let ast = read(body, { notes: sheet.notes }), lim = d;
    if (ast.t === 'where') { if (d) unsure('two limits'); lim = { when: ast.when, lo: null, hi: null }; ast = ast.body; }
    if (ast.t !== 'rel' || ast.ops.includes('~') || (ast.ops.includes('=') && ast.ops.length > 1)) unsure('no equation');
    if (has(ast, 't', 'theta', 'r')) unsure('neither x nor y');
    let [a, b] = ast.parts;
    if (ast.ops[0] === '=') {
      if (b.t === 'var' && b.v === 'y' && !has(a, 'y')) [a, b] = [b, a];
      if (a.t === 'var' && a.v === 'y' && !has(b, 'y')) return sheet.fn(b, { d: lim });
      if (!has(ast, 'y') && !(a.t === 'var' && a.v === 'x' && !has(b, 'x'))) unsure('an equation to solve, no graph');
    }
    if (!has(ast, 'x', 'y')) unsure('neither x nor y');
    return sheet.relation(ast, lim);
  }
  const [body, d] = limits(s);
  return sheet.fn(curve(body, sheet.notes), { d });
}

const PLEASE = '(?:(?:hey |ok(?:ay)? )?bob,? )?(?:please |can you |could you |would you |will you |i want (?:you )?to |i(?:\'d| would) like (?:you )?to |i need (?:you )?to |let\'?s |now |just )*', TOOL = '(?:desmos|geo ?gebra)(?: (?:classic|graphing|calculator|suite))*';
const STARTS = [new RegExp(`^${PLEASE}(?:(?:open|go to|use) ${TOOL}(?: and(?: then)?|,)+ )?(?:(?:in|on|with|using) ${TOOL},? )?(?:(?:graph|plot|draw|sketch|shade|show|display|make|create|put|type|enter|add|give)(?: me| us)? )?(?:in ${TOOL} )?`), new RegExp(`^${TOOL}:? `)];
/** Only what is to be drawn. */
function request(s) {
  for (const re of STARTS) s = s.replace(re, '');
  s = s.replace(new RegExp(`,? ?\\b(?:in|on|into|using|with|to|onto) (?:my |the )?${TOOL}\\b`), '').replace(/(?:,? (?:please|for me|thanks|thank you|on (?:a|one|the same) graph|on (?:the )?same axes))+$/, '').trim();
  return s.replace(/^(?:me )?(?:(?:the|a) )?(?:graph|plot|picture|drawing)s? (?:of|for|with|showing) /, '').replace(/^(?:both|the functions|the curves|the equations) /, '').replace(/[.,]$/, '').trim();
}

const EXTRA = [
  [/(?:,? (?:and|with|along with|together with)(?: also)?(?: show| draw| add)?)(?: both)? (?:its|the) (?:first )?derivative$/, (sheet, f, ast) => derivative(sheet, f, ast)],
  [/(?:,? (?:and|with|along with|together with)(?: also)?(?: show| draw| add)?)(?: both)? (?:its|the) (?:integral|antiderivative)$/, (sheet, f, ast) => integral(sheet, f, ast)],
  [/(?:,? (?:and|with)(?: also)?(?: show| draw| add)?) (?:its|the|a) tangent(?: line)? (?:at|where) ((?:(?! and ).)+)$/, (sheet, f, ast, m) => tangent(sheet, f, ast, placeOf(m[1]))],
  [/(?:,? (?:and|with)(?: also)?(?: show| draw| shade| add)*) the area under (?:it|the curve)( (?:from|between) .+)$/, (sheet, f, ast, m) => { const [, d] = limits(`x${m[1]}`); area(sheet, [f, ast], [], d || unsure('from where to where')); }],
];

function sliders(s, sheet) {
  let m = s.match(/(?:,? (?:and|with|using|plus|add|including))* (?:a |some )?sliders?(?: (?:for|on|called|named) ((?:[a-z]|all)(?:(?: ?, ?(?:and )?| and | )[a-z])*))?(?: (?:from|between) (\S+) (?:to|and) (\S+))?$/);
  if (m) {
    s = s.slice(0, m.index);
    sheet.slide = true;
    const names = m[1] && m[1] !== 'all' ? m[1].split(/ ?, ?(?:and )?| and | /).filter(Boolean) : [];
    for (const v of names) {
      if (PARAMS_NOT.has(v)) unsure('no slider for that');
      sheet.given[v] = m[2] ? { lo: n(m[2]), hi: n(m[3]) } : {};
      if (m[2] && sheet.given[v].lo >= sheet.given[v].hi) unsure('from where to where');
    }
  }
  const one_ = '([a-df-qsu-wz]) ?= ?((?:[-⊖] ?)?[\\d.]+)', list = new RegExp(`(?:,? (?:with|where|for|and|if))? ${one_}(?:(?: ?,(?: and)?| and) [a-df-qsu-wz] ?= ?(?:[-⊖] ?)?[\\d.]+)*$`);
  m = s.match(list);
  if (m && m.index) {
    s = s.slice(0, m.index).replace(/,$/, '');
    for (const [, v, x] of m[0].matchAll(new RegExp(one_, 'g'))) sheet.given[v] = { ...sheet.given[v], v: n(x) };
  }
  return s;
}

const NEXT = /\s*(?:;|,(?: and)?|\band\b)\s*(?=(?:y|x|[fgh]\(x\)) ?(?:=|<|>))/;
/** @returns { items: [{ latex, geogebra, what, kind, ast }], notes: [short sentences], view: { x: [from, to], y: [from, to] } }, or null when it is not surely understood */
function expressions(text) {
  try {
    if (typeof text !== 'string' || text.length > 2000) return null;
    const notes = [], sheet = new Sheet(notes, {});
    let s = request(signs(text.replace(/\n+/g, ' ; ')).replace(/\b(?:the )?origin\b/g, '(0, 0)').replace(/^; |[ ;]+$/g, ''));
    if (!s) return null;
    s = sliders(s, sheet).trim();
    if (/\bsign of\b/i.test(text)) sheet.note('I took "sign" for "sine".');
    const extras = [];
    for (let again = true; again;) { again = false; for (const [re, what] of EXTRA) { const m = s.match(re); if (m) { s = s.slice(0, m.index); extras.unshift([what, m]); again = true; } } }
    const one = (part) => {
      part = part.trim();
      if (pieces(part, sheet)) return;
      for (const [re, what] of SHAPES) { const m = part.match(re); if (m) { what(m, sheet); return; } }
      formula(part.replace(NOUN, ''), sheet);
    };
    const curveOfT = SHAPES[0][0].test(s);
    const parts = curveOfT || /^(?:the |an? )?(?:area|tangent|(?:definite )?integral)\b/.test(s) || /\{[^}]*:/.test(s) ? [s] : s.split(NEXT);
    if (parts.length > 1 && !pieces(s, new Sheet([], {}))) parts.forEach(one);
    else {
      const two = / and /.test(s) && !/[=<>]/.test(s) && !/\b(?:between|with|through|area|radius|table|points?)\b/.test(s) ? s.split(/ ?,(?: and)? | and /) : [];
      if (two.length > 1) two.forEach(one); else one(s);
    }
    if (extras.length) {
      const f = sheet.items.filter((i) => i.kind === 'function');
      if (f.length !== 1 || sheet.items.length !== 1 || !['var', 'bin', 'neg', 'call', 'num'].includes(f[0].ast.t)) unsure('of what');
      f[0].latex = f[0].latex.replace(/^y=/, `${f[0].name}\\left(x\\right)=`);
      for (const [what, m] of extras) { if (what !== EXTRA[0][1] && what !== EXTRA[1][1] && free(f[0].ast).length) unsure('with sliders'); what(sheet, f[0].name, f[0].ast, m); }
    }
    sheet.sliders();
    if (sheet.slide && !sheet.items.some((i) => i.kind === 'slider')) return null;
    if (!sheet.items.length || check(sheet.items).length) return null;
    const view = window_(sheet);
    if (view.far) sheet.note(`It lies outside of what is shown at first: look at x from ${rough(view.x[0])} to ${rough(view.x[1])} and y from ${rough(view.y[0])} to ${rough(view.y[1])}.`);
    delete view.far;
    return { items: sheet.items, notes, view };
  } catch (e) {
    if (e instanceof Unsure || e instanceof RangeError) return null;
    throw e;
  }
}

/** The part of the plane where it can be seen. */
function window_(sheet) {
  const at = {}, ys = [], set = Object.fromEntries(sheet.items.filter((i) => i.kind === 'slider').map((i) => [i.name, i.value]));
  let [lo, hi] = [sheet.lo, sheet.hi];
  for (const i of sheet.items) if (i.name && i.kind === 'function') at[i.name] = i.ast;
  const round = sheet.items.filter((i) => i.from !== undefined && !i.points);
  if (round.length) {
    const got = round.flatMap((i) => Array.from({ length: 200 }, (_, k) => { const t = i.from + ((i.to - i.from) * k) / 199, v = value(i.ast, { ...set, t, theta: t }); return i.kind === 'polar' ? [v * Math.cos(t), v * Math.sin(t)] : v; })).filter((q) => q.every(Number.isFinite)), all = (k) => got.map((q) => q[k]);
    if (got.length) sheet.box = [Math.min(...all(0)), Math.max(...all(0)), Math.min(...all(1)), Math.max(...all(1))];
  }
  if (sheet.box) { const [a, b, c, d] = sheet.box; lo = Math.min(lo ?? a, a); hi = Math.max(hi ?? b, b); ys.push(c, d); }
  if (lo === null && hi === null) [lo, hi] = [-10, 10];
  else if (lo === null) lo = Math.min(hi - 10, -10); else if (hi === null) hi = Math.max(lo + 10, 10);
  if (hi - lo < 1e-9) [lo, hi] = [lo - 5, hi + 5];
  for (const i of sheet.items) {
    if (i.points) ys.push(...i.points.map((p) => p[1]));
    if (!['function', 'tangent', 'fit'].includes(i.kind)) continue;
    const got = [];
    for (let k = 0; k <= 200; k++) { const y = value(i.ast.t === 'call' && i.ast.f === 'integral' && k % 20 ? num(NaN) : i.ast, { ...set, ...at, x: lo + ((hi - lo) * k) / 200 }); if (Number.isFinite(y)) got.push(y); }
    got.sort((a, b) => a - b);
    if (got.length) { const steep = got.at(-1) - got[0] > 40, q = (p) => got[Math.floor(p * (got.length - 1))]; ys.push(...(steep && sheet.lo === null ? [Math.max(q(0), -10), Math.min(q(1), 10)] : [q(0), q(1)])); }
  }
  let [a, b] = ys.length ? [Math.min(...ys), Math.max(...ys)] : [-10, 10];
  const plain_ = sheet.lo === null && sheet.hi === null && !sheet.box, far = !plain_ && (lo > 10 || hi < -10 || a > 10 || b < -10 || (hi - lo) > 25 || (b - a) > 25 || (hi - lo) < 0.5 || (b - a < 0.3 && b < 0.3 && a >= 0 && hi - lo > 1));
  if (!far) [a, b] = [Math.min(a, 0), Math.max(b, 0)];
  if (b - a < 1e-9) [a, b] = [a - 1, b + 1];
  const [m, k] = [(hi - lo) * 0.08, (b - a) * 0.12];
  return { x: [lo - m, hi + m], y: [a - k, b + k], far };
}

/** What is wrong with a line for Desmos, or with all of them together: brackets, functions that are not there, letters without a value. */
function check(what, have = []) {
  if (Array.isArray(what)) {
    const names = what.flatMap((i) => (i.kind === 'slider' ? [i.name] : i.kind === 'function' ? [i.name] : i.kind === 'points' ? ['x_1', 'y_1'] : []));
    return what.flatMap((i) => (i.latex || '').split('\n').flatMap((l) => check(l, [...names, ...have])));
  }
  const line = typeof what === 'string' ? what : what?.latex || '', out = [];
  for (const [a, b] of [['(', ')'], ['[', ']'], ['{', '}'], ['\\left', '\\right']]) { const p = line.split(a).length, q = line.split(b).length; if (p !== q) out.push(`${p > q ? b : a} is missing`); }
  if (!line.trim()) return ['there is nothing in it'];
  if (out.length) return out;
  try {
    const left = line.match(/^([a-z])(?:\\left)?\(([a-z])(?:\\right)?\)=(.+)$/), own = line.match(/^([a-zA-Z](?:_\{?\d\}?)?)=(.+)$/), body = left ? left[3] : line;
    const ast = read(body, { sure: true }), names = vars(ast), fit = ast.t === 'rel' && ast.ops.includes('~');
    const calls = new Set();
    (function walk(m) { if (Array.isArray(m)) m.forEach(walk); else if (m && typeof m === 'object') { if (m.t === 'call') calls.add(m.f.replace("'", '')); Object.values(m).forEach((v) => typeof v === 'object' && walk(v)); } })(ast);
    for (const f of calls) if (!DO[f] && !['integral', 'ddx'].includes(f) && !have.includes(f)) out.push(`${f} is not a function`);
    const defined = left ? [left[1], left[2]] : own ? [own[1].replace(/[{}]/g, '')] : [];
    if (!fit) for (const v of names) if (!PARAMS_NOT.has(v) && !have.includes(v) && !defined.includes(v)) out.push(`${v} has no value: it needs a slider, ${v.replace(/_(\d)/, '_{$1}')}=1`);
    return out;
  } catch (e) { return [e instanceof Unsure ? e.message : 'it cannot be read']; }
}

/** What it is worth at x. Takes a line of LaTeX, of GeoGebra, or an item; `at` has the other letters, and functions as items.
 *  A curve of t gives [x, y]; an equation or a region gives true or false; outside of its limits it is NaN. */
function evaluate(what, x, at = {}) {
  let ast = what?.ast;
  if (typeof what === 'string') {
    const line = isTex(what) ? plain(what) : what, fx = line.match(/^\s*[a-zA-Z]\w*\(x\)\s*=\s*(.+)$/) || line.match(/^\s*[yr]\s*=\s*(.+)$/) || line.match(/^\s*[a-z]\w*:\s*(.+)$/i);
    ast = read((fx ? fx[1] : line).replace(/\bIf\(/g, 'if(').replace(/\basin\b/g, 'arcsin').replace(/\bacos\b/g, 'arccos').replace(/\batan\b/g, 'arctan'), { sure: true });
  }
  const names = Object.fromEntries(Object.entries(at).map(([k, v]) => [k, v?.ast || (typeof v === 'string' ? read(isTex(v) ? plain(v) : v, { sure: true }) : v)]));
  return value(ast, { x, t: x, theta: x, ...names });
}

/** The lines as Desmos takes them from the clipboard: one line is one expression. */
const pasteDesmos = (items) => items.map((i) => i.latex).filter(Boolean).join('\n');
/** The lines for the input bar of GeoGebra, one after the other. */
const typeGeogebra = (items) => items.flatMap((i) => [i.geogebra, i.set]).filter(Boolean);

// --- a file for GeoGebra ---------------------------------------------------------------------------------------------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const INK = [[21, 101, 192], [198, 40, 40], [46, 125, 50], [106, 27, 154], [230, 81, 0]];
const inFile = (s) => s.replace(/\be\b/g, 'ℯ').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/&&/g, '∧').replace(/\bIf\(/g, 'If(').replace(/\b(\d+(?:\.\d+)?)(?=(?:pi|[a-zℯ])\b)/g, '$1 ');
function element(i, k, row) {
  const { type, label, exp, cmd, as } = i.xml, ink = INK[k % INK.length], fill = type === 'functionnvar' ? 0.25 : cmd && type === 'numeric' ? 0.2 : 0;
  const head = cmd ? `<command name="${cmd}">\n\t<input ${i.xml.in.map((a, j) => `a${j}="${esc(inFile(a))}"`).join(' ')}/>\n\t<output a0="${label}"/>\n</command>\n` : type === 'numeric' ? '' : `<expression label="${label}" exp="${esc(inFile(exp))}"${as || ['conic', 'line', 'implicitpoly', 'point'].includes(type) ? ` type="${as || type}"` : ''}/>\n`;
  const body = [
    type === 'numeric' && !cmd ? `<value val="${i.xml.val}"/>\n\t<slider min="${i.xml.lo}" max="${i.xml.hi}" absoluteScreenLocation="true" width="180" x="30" y="${40 + 45 * row}" fixed="false" horizontal="true" showAlgebra="true"/>` : '',
    `<show object="true" label="${type !== 'list'}"/>`, `<objColor r="${ink[0]}" g="${ink[1]}" b="${ink[2]}" alpha="${fill}"/>`, '<layer val="0"/>', `<labelMode val="${type === 'numeric' ? 1 : 0}"/>`,
    type === 'numeric' && !cmd ? '<animation step="0.1" type="0" playing="false"/>' : '', type === 'point' ? `<pointSize val="5"/>\n\t<pointStyle val="0"/>\n\t<coords x="${i.xml.at[0]}" y="${i.xml.at[1]}" z="1"/>` : type === 'list' ? '<pointSize val="5"/>' : '<lineStyle thickness="5" type="0" typeHidden="1"/>',
  ].filter(Boolean).join('\n\t');
  return `${head}<element type="${type}" label="${label}">\n\t${body}\n</element>`;
}
/** A .ggb file: a zip with the construction in it. @param title its name inside of GeoGebra  @param view as from expressions() */
function ggb(items, title = '', view = window_(Object.assign(new Sheet([], {}), { items }))) {
  const [W, H] = [900, 600], [x0, x1] = view.x, [y0, y1] = view.y, xs = W / (x1 - x0);
  const round = items.some((i) => ['equation', 'polar', 'parametric'].includes(i.kind) || (i.kind === 'region' && i.xml.type === 'functionnvar' && !(i.ast.parts || []).some((p) => p.t === 'var' && p.v === 'y'))); // round stays round
  const ys = round ? Math.min(xs, H / (y1 - y0)) : H / (y1 - y0), sx = round ? ys : xs, midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;
  let k = 0, row = 0;
  const list = items.filter((i) => i.xml).map((i) => element(i, i.kind === 'slider' ? 4 : k++, i.kind === 'slider' ? row++ : 0));
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<geogebra format="5.0" xsi:noNamespaceSchemaLocation="https://www.geogebra.org/apps/xsd/ggb.xsd" xmlns="" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<gui>
	<font size="16"/>
</gui>
<euclidianView>
	<viewNumber viewNo="1"/>
	<size width="${W}" height="${H}"/>
	<coordSystem xZero="${+(W / 2 - midX * sx).toFixed(4)}" yZero="${+(H / 2 + midY * ys).toFixed(4)}" scale="${+sx.toPrecision(8)}" yscale="${+ys.toPrecision(8)}"/>
	<evSettings axes="true" grid="true" gridIsBold="false" pointCapturing="3" rightAngleStyle="1" checkboxSize="26" gridType="3"/>
	<bgColor r="255" g="255" b="255"/>
	<axesColor r="0" g="0" b="0"/>
	<gridColor r="192" g="192" b="192"/>
	<lineStyle axes="1" grid="0"/>
	<axis id="0" show="true" label="" unitLabel="" tickStyle="1" showNumbers="true"/>
	<axis id="1" show="true" label="" unitLabel="" tickStyle="1" showNumbers="true"/>
</euclidianView>
<kernel>
	<continuous val="false"/>
	<decimals val="2"/>
	<angleUnit val="degree"/>
	<algebraStyle val="0" spreadsheet="0"/>
	<coordStyle val="0"/>
</kernel>
<construction title="${esc(title)}" author="" date="">
${list.join('\n')}
</construction>
</geogebra>
`;
  return make({ 'geogebra.xml': xml });
}

const NAMED = /\bdesmos\b|\bgeo ?gebra\b/i;
const NOT_NOW = /\b(?:how (?:do|does|can|to|would)|what (?:is|are|does)|why|don'?t|do not|never|bigger|smaller|zoom|colou?r|delete|remove|clear|share|save|export|print|download|close)\b|\b(?:this|that|my) graph\b/i;
const ASKS = new RegExp(`^\\W*${PLEASE}(?:(?:open|go to|use) ${TOOL}(?: and(?: then)?|,)+ )?(?:(?:in|on|with|using) ${TOOL},? )?(graph|plot|draw|sketch|show|display|make|create|put|type|enter|add)\\b`, 'i');
/** Whether a sentence plainly asks for a graph in Desmos or GeoGebra. */
function wants(text) {
  const said = String(text || '').trim();
  if (!NAMED.test(said) || NOT_NOW.test(said)) return false;
  const verb = said.match(ASKS)?.[1]?.toLowerCase();
  if (!verb) return /^\W*(?:desmos|geo ?gebra)\s*:/i.test(said) && !!expressions(said);
  return !!expressions(said) || (/^(?:graph|plot|draw|sketch)$/.test(verb) && /\b(?:graph|plot|functions?|equations?|curves?|parabola|circle|tangent|sine?|cosine|regression|inequalit\w+)\b|[xy] ?=|\bx (?:squared|cubed)\b/i.test(said.replace(/^\W*(?:please )?(?:graph|plot)\b/i, verb === 'graph' || verb === 'plot' ? 'graph' : '')));
}

module.exports = { expressions, check, evaluate, pasteDesmos, typeGeogebra, ggb, wants };
